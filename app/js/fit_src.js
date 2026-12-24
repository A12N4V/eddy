// EDDY fit sources: what a fit can adjust, and how to run it away from the canvas.
// A source is the stock-and-flow model or one block that makes a time series (doc.fit.of = its id):
//   { id, label, names, knobs, dt, steps(T), run(over, T, outs, at), signature(free), problem(), restart() }
//   knob = { nm, kind: 'param' | 'start', v, lo, hi, set(v) }
'use strict';
(() => {
  const F = E.fit,
    constant = s => String(s).trim() !== '' && Number.isFinite(+s),
    speed = () => (+E.doc.sim.speed > 0 ? +E.doc.sim.speed : 1),
    step = () => E.sd.dt();
  const without = (o, keys) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));
  const slider = (p, key) => ({
    v: +p[key],
    set: v => {
      p.value = v;
      if (v < +p.min) p.min = v;
      if (v > +p.max) p.max = v;
    }
  });

  // ---------- the stock-and-flow model ----------
  const model = () => {
    E.sd.compile();
    const nodes = E.sd.nodes;
    return {
      id: '',
      label: 'stock-and-flow model',
      names: nodes.filter(n => n._nm && n.type !== 'param' && n.type !== 'noise').map(n => n._nm),
      knobs: nodes.flatMap(n => {
        const p = n.props;
        if (!n._nm) return [];
        if (n.type === 'param')
          return [
            {
              nm: n._nm,
              kind: 'param',
              lo: +p.min,
              hi: +p.max,
              ...slider(p, 'value'),
              ...(n.virt ? { set: v => E.sub.put(n, 'value', v) } : {})
            }
          ];
        if (n.type === 'stock' && constant(p.init))
          return [{ nm: n._nm, kind: 'start', v: +p.init, set: v => E.sub.put(n, 'init', String(v)) }];
        return [];
      }),
      dt: step(),
      steps: T => Math.ceil(T / step()),
      run: (over, T, outs, at) => E.sd.run(over, T, outs, 0, Math.ceil(T / step()), at),
      problem: () => {
        const bad = nodes.find(n => E.getRt(n).err);
        return bad ? `Fix ${bad.props.name} first: ${E.getRt(bad).err}` : '';
      },
      // the freed values themselves do not make a finished fit out of date; anything else does
      signature: free => {
        E.sd.compile();
        return JSON.stringify([
          E.doc.sim.dt,
          E.doc.sim.method,
          E.sd.nodes.map(n => [
            n.id,
            n.type,
            without(n.props, free ? ['min', 'max', 'unc', ...(n._nm in free ? ['value', 'init'] : [])] : [])
          ])
        ]);
      },
      notes: () => {
        const o = [],
          eq = new Set(
            E.sd.nodes.flatMap(n => E.idents([n.props.eq, n.props.input, n.props.init].filter(Boolean).join(' ')))
          );
        if (E.sd.nodes.some(n => n.type === 'noise'))
          o.push('Noise uses one fixed random run, so the fit follows that run.');
        for (const n of E.sd.cells)
          if (n.type === 'queue' || n.type === 'population' || E.getRt(n).cell?.noisy)
            o.push(`${E.nameOf(n)} is random: the fit follows one fixed random run.`);
        for (const q of E.sd.held || [])
          if (eq.has(q.k))
            o.push(
              `${q.k} comes from ${E.nameOf(q.n)}, which keeps its own clock: the fit holds its present value still.`
            );
        return o;
      },
      restart: () => E.sd.restart()
    };
  };

  // ---------- blocks ----------
  // values recorded at uneven times, read at the times asked for; NaN outside the run.
  // Some blocks record their first value one step after the start: it stands for the start too.
  const read = (t, y, at) => {
    let i = 0;
    return at.map(a => {
      while (i < t.length - 1 && t[i + 1] < a - 1e-9) i++;
      if (a < 0 || !t.length) return NaN;
      if (i >= t.length - 1) return a <= t[i] + 1e-6 * (1 + Math.abs(a)) ? y[i] : NaN;
      const u = Math.min(1, Math.max(0, (a - t[i]) / (t[i + 1] - t[i] || 1)));
      return y[i] + u * (y[i + 1] - y[i]);
    });
  };
  const paramKnobs = n =>
    E.parseParams(n.props.params).map(q => ({
      nm: q.name,
      kind: 'param',
      v: q.v,
      lo: q.lo,
      hi: q.hi,
      set: v => {
        const ps = E.parseParams(n.props.params),
          p = ps.find(x => x.name === q.name);
        Object.assign(p, { v, lo: Math.min(p.lo, v), hi: Math.max(p.hi, v) });
        n.props.params = E.writeParams(ps);
      }
    }));
  const writeInit = (text, name, v) => {
    const parts = String(text || '')
        .split(/[,;\n]/)
        .map(s => s.trim())
        .filter(Boolean),
      i = parts.findIndex(s => s.split('=')[0].trim() === name);
    if (i < 0) parts.push(`${name}=${v}`);
    else parts[i] = `${name}=${v}`;
    return parts.join(', ');
  };
  const strip = (text, free) => E.parseParams(text).map(p => (p.name in free ? p.name : [p.name, p.v]));

  // equations: integrated here, at the block's own step
  const equations = n => {
    const map = n.type === 'map',
      p = n.props,
      ps = E.parseParams(p.params),
      S = E.sys(p.eqs, ps),
      vars = S.vars.slice(0, 64),
      x0 = S.start(p.init),
      mem = {},
      settle = (x, P, t) => (S.post ? S.post(x, P, t, h) : x),
      h = map ? 1 : +p.dt || 0.01,
      next = map
        ? (x, P, t) => settle(S.f(x, P, t, 1), P, t + 1)
        : (x, P, t) => {
            E.wn.begin(h);
            const y = E.advance((x, P, t) => S.f(x, P, t, h), x, P, t, h, mem);
            E.wn.h = 0;
            return settle(y, P, t + h);
          };
    if (S.ext.length) throw new Error(`it reads ${S.ext[0]} from the model, so fit the stock-and-flow model instead`);
    return {
      names: vars,
      knobs: [
        ...paramKnobs(n),
        ...vars.map((nm, i) => ({
          nm,
          kind: 'start',
          v: x0[i],
          set: v => (p.init = writeInit(p.init, nm, v))
        }))
      ],
      dt: h,
      steps: T => Math.ceil(T / h),
      run: (over, T, outs, at) => {
        const P = ps.map(q => over?.[q.name] ?? q.v),
          rs = E.rngState(),
          ix = outs.map(o => vars.indexOf(o)),
          ys = outs.map(() => []);
        E.seedRng(E.docSeed());
        mem.h = 0;
        let x = x0.map((v, i) => over?.[S.vars[i]] ?? v),
          i = 0,
          k = 0;
        for (; k < at.length && at[k] <= 0; k++) ix.forEach((q, j) => ys[j].push(at[k] < 0 ? NaN : x[q]));
        while (k < at.length) {
          const b = next(x, P, i * h);
          if (!b.every(v => Math.abs(v) < 1e12)) break;
          for (; k < at.length && at[k] <= (i + 1) * h + 1e-9 * h; k++) {
            const u = Math.min(1, at[k] / h - i);
            ix.forEach((q, j) => ys[j].push(x[q] + u * (b[q] - x[q])));
          }
          x = b;
          i++;
        }
        for (; k < at.length; k++) ys.forEach(y => y.push(NaN));
        E.rngState(rs);
        return Object.fromEntries(outs.map((o, j) => [o, { t: at, y: ys[j] }]));
      },
      sig: free => [
        map || [h, E.doc.sim.method],
        p.eqs,
        free ? strip(p.params, free) : p.params,
        free ? vars.map((v, i) => (v in free ? v : [v, x0[i]])) : p.init
      ]
    };
  };

  // Blocks with their own step: a copy that is never on the canvas is run from its start.
  //   knobs(p) names the settings that shape the series; reps > 1 averages seeded runs of a random block
  const TICK = 1 / 60;
  const LIVE = {
    gillespie: {
      reps: 1,
      noisy: true, // one copy already averages its ensemble
      names: rt => rt.S,
      series: s => s.filter(q => q.name[0] === '⟨').map(q => ({ ...q, name: q.name.slice(1, -1) })),
      setup: (p, T) => Object.assign(p, { runs: 40, rate: T / 200 / (0.1 * speed()) }),
      tick: () => Infinity,
      steps: () => 200,
      note: 'The fit compares the data with the average of 40 random runs.'
    },
    agents: {
      reps: 4,
      noisy: true,
      knobs: () => ['beta', 'gamma', 'radius', 'speed', 'still', 'wane'],
      setup: p => (p.rate = 1),
      tick: () => 1,
      steps: T => T * 10,
      note: 'The fit compares the data with the average of 4 random runs.'
    },
    network: {
      reps: 6,
      noisy: p => p.dyn === 'sis',
      knobs: p => ({ sis: ['beta', 'gamma'], kuramoto: ['K', 'spread'] })[p.dyn] || [],
      // the same network and first infections each time; only the later chances differ
      begin: (rt, k) => ((rt.heat = 0), (rt.r = E.rng(7919 * (k + 1)))),
      steps: T => T / Math.min(0.1 * speed(), TICK),
      note: p =>
        p.dyn === 'sis'
          ? 'The fit compares the data with the average of 6 random runs on this network.'
          : 'The natural frequencies and first phases are one fixed random draw. The ranges do not cover other draws.'
    },
    kuramoto: {
      reps: 4,
      noisy: true,
      knobs: () => ['K', 'spread'],
      steps: T => T / (2 * Math.min(0.05 * speed(), TICK)),
      note: 'The fit compares the data with the average of 4 draws of the natural frequencies and first phases.'
    },
    replicator: {
      knobs: p => (p.game === 'rock-paper-scissors' ? ['eps'] : []),
      steps: T => T / Math.min(0.05 * speed(), TICK)
    }
  };
  const block = n => {
    const L = LIVE[n.type],
      t = E.type(n),
      p = n.props,
      noisy = typeof L.noisy === 'function' ? L.noisy(p) : !!L.noisy,
      reps = noisy ? L.reps : 1,
      rows = s => (L.series ? L.series(s) : s);
    const once = (props, T, k) => {
      const c = {
        id: '~fit',
        type: n.type,
        props: { ...props, seed: n.type === 'network' ? props.seed : (props.seed | 0) + k }
      };
      if (L.setup && T) L.setup(c.props, T);
      try {
        const rt = t.init(c);
        E.rt.set(c.id, rt);
        if (rt.err) throw new Error(rt.err);
        if (L.begin) L.begin(rt, k);
        const dt = L.tick ? L.tick() : TICK;
        const end = L.tick ? T - 1e-9 : T && T + 4 * TICK; // the last value lands just past the end
        for (let i = 0; rt.t < end && i < 60000; i++) {
          t.tick(c, rt, dt);
          if (rt.capped) throw new Error('Too many events. Shorten the data or lower the counts.');
        }
        return rows(t.series(c)).map(s => ({ name: s.name, t: s.t, y: s.y }));
      } finally {
        E.rt.delete(c.id);
      }
    };
    return {
      names: once({ ...p }, 0, 0).map(s => s.name),
      knobs: L.knobs
        ? L.knobs(p).map(nm => ({
            nm,
            kind: 'param',
            v: +p[nm],
            lo: t.props[nm].min,
            hi: t.props[nm].max,
            set: v => (p[nm] = v)
          }))
        : paramKnobs(n),
      noisy,
      dt: 1 / L.steps(1),
      steps: T => Math.ceil(L.steps(T)),
      run: (over, T, outs, at) => {
        const props = { ...p };
        if (L.knobs) Object.assign(props, over || {});
        else if (over)
          props.params = E.parseParams(p.params)
            .map(q => `${q.name} = ${over[q.name] ?? q.v}`)
            .join('\n');
        const sum = outs.map(() => at.map(() => 0));
        for (let k = 0; k < reps; k++) {
          const s = once(props, T, k);
          outs.forEach((o, j) => {
            const q = s.find(x => x.name === o);
            read(q.t, q.y, at).forEach((v, i) => (sum[j][i] += v / reps));
          });
        }
        return Object.fromEntries(outs.map((o, j) => [o, { t: at, y: sum[j] }]));
      },
      sig: free => [
        speed(),
        L.knobs || !free
          ? without(p, ['rate', ...(free ? Object.keys(free) : [])])
          : { ...without(p, ['rate']), params: strip(p.params, free) }
      ],
      notes: () => (L.note ? [typeof L.note === 'function' ? L.note(p) : L.note] : [])
    };
  };

  const canFit = (F.canFit = n =>
    n.type === 'ode' ||
    n.type === 'map' ||
    (n.type in LIVE && (!LIVE[n.type].knobs || LIVE[n.type].knobs(n.props).length > 0)));
  const fromBlock = n => {
    let s;
    try {
      s = LIVE[n.type] ? block(n) : equations(n);
    } catch (e) {
      s = {
        names: [],
        knobs: [],
        steps: () => 0,
        sig: () => [e.message],
        problem: () => `Fix ${E.nameOf(n)} first: ${e.message}`
      };
    }
    return Object.assign({ problem: () => '', notes: () => [] }, s, {
      id: n.id,
      label: E.nameOf(n),
      signature: free => {
        const m = E.byId(n.id);
        if (!m) return 'gone';
        if (!free) return JSON.stringify([m.type, E.doc.sim.method, speed(), m.props]);
        return JSON.stringify([m.id, m.type, s.sig(free)]);
      },
      restart: () => E.resetNode(n)
    });
  };

  // every source in the document, the stock-and-flow model first
  F.sources = () => {
    const m = model(),
      o = m.knobs.length && m.names.length ? [{ id: '', label: m.label }] : [];
    return o.concat(E.doc.nodes.filter(canFit).map(n => ({ id: n.id, label: E.nameOf(n) })));
  };
  // the source a fit names; with none named, the model, or the first block when there is no model
  F.source = f => {
    if (f && f.of === ' model') return model(); // the optimiser always wants the model
    const id = (f && f.of) || '';
    if (id) {
      const n = E.byId(id);
      if (n && canFit(n)) return fromBlock(n);
    }
    const s = F.sources()[0];
    return s && s.id ? fromBlock(E.byId(s.id)) : model();
  };
})();
