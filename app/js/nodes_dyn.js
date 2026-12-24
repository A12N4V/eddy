// EDDY nodes: continuous ODE systems and discrete maps.
'use strict';
(() => {
  const R = E.R;
  // shared: compile the system, keep live state. A system that reads names from the model, or is read by it,
  // is advanced by the model (sd.js) and only keeps its record here.
  const SHOWN = 64;
  const build = (n, discrete) => {
    const rt = { err: null, t: 0, hist: [], P: [], params: [], mem: {} };
    try {
      rt.params = E.parseParams(n.props.params);
      rt.P = rt.params.map(p => p.v);
      const S = (rt.sys = E.sys(n.props.eqs, rt.params));
      rt.eqs = S.lines;
      rt.vars = S.vars.slice(0, SHOWN);
      rt.x = S.start(n.props.init);
      rt.ext = S.ext;
      rt.f = (x, P, t, h = 0) => S.f(x, P, t, h, E.sd.vals);
      rt.x0 = rt.x.slice();
      const H = () => new E.Hist(discrete ? 3000 : 5000);
      rt.hist = rt.vars.map(H);
      rt.more = S.aux.map(H);
      rt.means = S.arrays.filter(q => q.dims.length).map(q => ({ nm: 'mean_' + q.v, off: q.off, n: q.n, h: H() }));
      rt.cell = {
        ext: rt.ext,
        named: S.named,
        noisy: S.noisy,
        start: X => S.start(n.props.init, rt.P, X),
        read: (x, X, t) => {
          let L = null;
          return e =>
            e.i != null
              ? x[e.i]
              : e.mean
                ? x.slice(e.mean[0], e.mean[0] + e.mean[1]).reduce((a, b) => a + b, 0) / e.mean[1]
                : (L ||= S.look(x, rt.P, t, E.sd.h, X))[e.look];
        },
        deriv: discrete ? null : (x, X, t, h) => S.part(x, rt.P, t, h, X),
        // a map takes its next value each time the clock passes a whole number
        hop: discrete
          ? (x, X, t, h) => {
              for (let k = Math.floor(t + 1e-9) + 1; k <= t + h + 1e-9; k++) {
                x = S.f(x, rt.P, k - 1, 1, X);
                if (S.post) x = S.post(x, rt.P, k, 1, X);
              }
              return x;
            }
          : S.post && ((x, X, t, h, next) => S.post(x, rt.P, t + h, h, next)),
        show: (x, t) => {
          rt.x = x;
          log(rt);
        }
      };
      if (!rt.ext.length) {
        const test = S.f(rt.x, rt.P, 0);
        if (test.some(v => typeof v !== 'number')) throw new Error('equations must give numbers');
        log(rt);
      }
    } catch (e) {
      rt.err = e.message;
      rt.f = rt.cell = null;
    }
    rt.pkey = n.props.params;
    return rt;
  };
  const log = rt => {
    const { sys, x, t } = rt;
    for (let j = 0; j < rt.hist.length; j++) rt.hist[j].push(t, x[j]);
    if (rt.more.length) sys.look(x, rt.P, t, 0, E.sd.vals).forEach((v, j) => rt.more[j].push(t, v));
    for (const m of rt.means) {
      let s = 0;
      for (let i = 0; i < m.n; i++) s += x[m.off + i];
      m.h.push(t, s / m.n);
    }
    // a list over time is drawn as a strip of columns, thinned like a history when it fills up
    if (rt.means.length) {
      const F = (rt.film ||= { cols: [], every: 1, k: 0 });
      if (F.k++ % F.every === 0) {
        const m = rt.means[0],
          rows = Math.min(m.n, 64);
        F.cols.push(Float32Array.from({ length: rows }, (_, r) => x[(m.off + (r * m.n) / rows) | 0]));
        if (F.cols.length >= 300) {
          F.cols = F.cols.filter((_, i) => !(i & 1));
          F.every *= 2;
        }
      }
    }
  };
  const syncParams = (n, rt) => {
    if (rt.pkey === n.props.params || !rt.f) return;
    try {
      const ps = E.parseParams(n.props.params);
      const was = new Map(rt.params.map(p => [p.name, p.v]));
      if (
        ps.map(p => p.name).join() === rt.params.map(p => p.name).join() &&
        !ps.some(p => rt.sys.statics.has(p.name) && p.v !== was.get(p.name))
      ) {
        rt.params = ps;
        rt.P = ps.map(p => p.v);
        rt.pkey = n.props.params;
        rt.cache = null;
      } else {
        E.resetNode(n);
      }
    } catch (e) {
      rt.err = e.message;
    }
  };
  E.dyn = { syncParams, log };
  // scalars and short lists in full; of a long list its mean and first eight; then intermediate values
  const seriesOf = (n, rt) => {
    if (!rt.f) return [];
    const S = rt.sys,
      row = (name, h) => ({ name, t: h.t, y: h.y }),
      out = [];
    for (const q of S.arrays) {
      const m = rt.means.find(m => m.off === q.off),
        k = q.n > 12 ? 8 : q.n;
      if (m) out.push(row(m.nm, m.h));
      for (let i = q.off; i < Math.min(q.off + k, rt.hist.length); i++) out.push(row(rt.vars[i], rt.hist[i]));
    }
    return out.concat(S.aux.map((v, i) => row(v, rt.more[i])));
  };
  const diverged = v => !(Math.abs(v) <= 1e12);
  const drawSys = (ctx, n, rt, w, h, discrete) => {
    let y = 13;
    ctx.font = R.font(9);
    const L = rt.eqs || [],
      fit = Math.max(1, Math.floor((h - 90) / 12)),
      cut = L.length > fit ? fit - 1 : L.length;
    for (const e of L.slice(0, cut)) {
      R.text(ctx, R.clipText(ctx, e.src, w - 12), 6, y, 9);
      y += 12;
    }
    if (cut < L.length) {
      R.text(ctx, `+ ${L.length - cut} more lines`, 6, y, 9);
      y += 12;
    }
    y += 2;
    ctx.fillStyle = '#000';
    ctx.fillRect(6, y - 6, w - 12, 0.6);
    if (rt.f) {
      const s = rt.vars.map((v, i) => `${v}=${E.fmt(rt.x[i])}`).join('  ');
      R.text(ctx, R.clipText(ctx, s, w - 12), 6, y + 6, 9, { w: 700 });
      const ps = rt.params.map((p, i) => `${p.name}=${E.fmt(rt.P[i])}`).join('  ');
      R.text(ctx, R.clipText(ctx, ps, w - 12), 6, y + 18, 8);
      // mini trail of first two variables (or x vs t)
      const top = y + 26,
        hh = h - top - 4;
      if (hh > 20) {
        ctx.save();
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 0.8;
        ctx.strokeRect(6, top, w - 12, hh);
        ctx.beginPath();
        ctx.rect(6, top, w - 12, hh);
        ctx.clip();
        if (rt.film) {
          const C = rt.film.cols,
            all = C.length
              ? R.range(
                  C.map(c => [Math.min(...c), Math.max(...c)]),
                  0
                )
              : [0, 1],
            cw = (w - 12) / Math.max(C.length, 1);
          C.forEach((c, i) => {
            const rh = hh / c.length;
            for (let r = 0; r < c.length; r++) {
              ctx.globalAlpha = Math.max(0, Math.min(1, (c[r] - all[0]) / (all[1] - all[0] || 1)));
              ctx.fillRect(6 + i * cw, top + r * rh, cw + 0.4, rh + 0.4);
            }
          });
          ctx.globalAlpha = 1;
        } else if (rt.vars.length >= 2) {
          const a = rt.hist[0].y,
            b = rt.hist[1].y,
            k0 = Math.max(0, a.length - 800),
            xs = a.slice(k0),
            ys = b.slice(k0);
          const xr = R.range([xs]),
            yr = R.range([ys]);
          R.poly(
            ctx,
            xs,
            ys,
            v => 6 + ((v - xr[0]) / (xr[1] - xr[0])) * (w - 12),
            v => top + hh - ((v - yr[0]) / (yr[1] - yr[0])) * hh
          );
          const px = 6 + ((rt.x[0] - xr[0]) / (xr[1] - xr[0])) * (w - 12),
            py = top + hh - ((rt.x[1] - yr[0]) / (yr[1] - yr[0])) * hh;
          ctx.beginPath();
          ctx.arc(px, py, 3, 0, 7);
          ctx.fill();
        } else R.spark(ctx, rt.hist[0].y.slice(-600), 6, top + 3, w - 12, hh - 6);
        ctx.restore();
      }
    }
  };
  const sysProps = (eqs, params, init, discrete) => ({
    eqs: { def: eqs, kind: 'code', label: discrete ? "map  (x' = f(x))" : 'system  (dx/dt = …)' },
    params: { def: params, kind: 'params', label: 'parameters  name = v [min, max]' },
    init: { def: init, kind: 'text', label: 'initial state' }
  });

  E.reg('ode', {
    label: 'ODE system',
    group: 'DYNAMICS',
    w: 240,
    h: 190,
    key: 'o',
    help: 'Rates of change, one per line: dx/dt = … . Any value in the model can be used by name, and any equation can read x. Also: i = 1..5 with dx[i]/dt and sum(j, W[i,j]*x[j]) for lists; C = [1, 2; 3, 4] for tables; const W[i,j] = gauss() worked out once; y = x^2 for values in between; S(u) = 1/(1 + exp(-u)) for your own functions; when v > 1: v = 0 for events; whitenoise() for noise. For rates that differ hugely, set the method to stiff under SIMULATION (the inspector with nothing selected).',
    props: Object.assign(
      {
        model: {
          def: 'custom',
          kind: 'sel',
          opts: () => ['custom', ...Object.keys(E.ODE_LIB)],
          label: 'model library',
          apply: (n, v) => {
            const m = E.ODE_LIB[v];
            if (!m) return;
            Object.assign(n.props, { eqs: m.eqs, params: m.params, init: m.init, dt: m.dt || n.props.dt });
          }
        }
      },
      sysProps(
        'dx/dt = s*(y - x)\ndy/dt = x*(r - z) - y\ndz/dt = x*y - b*z',
        's = 10 [0, 20]\nr = 28 [0, 60]\nb = 2.667 [0, 5]',
        'x=1, y=1, z=1'
      ),
      {
        dt: { def: 0.01, kind: 'num', label: 'dt' },
        spf: { def: 4, kind: 'num', label: 'steps per 1/60 s', live: true }
      }
    ),
    init: n => build(n, false),
    series: n => seriesOf(n, E.getRt(n)),
    tick(n, rt, dt) {
      syncParams(n, rt);
      if (!rt.f || rt.joined || rt.ext.length) return;
      // shared clock: spf steps per 1/60 s of (speed-scaled) wall time, so 120 Hz screens and slow speeds behave
      rt.acc = Math.min(400, (rt.acc || 0) + (dt || 1 / 60) * 60 * Math.max(0.01, +n.props.spf || 1));
      const h = +n.props.dt || 0.01,
        k = Math.floor(rt.acc);
      rt.acc -= k;
      for (let i = 0; i < k; i++) {
        E.wn.begin(h);
        rt.x = E.advance((x, P, t) => rt.f(x, P, t, h), rt.x, rt.P, rt.t, h, rt.mem);
        rt.t += h;
        if (rt.sys.post) rt.x = rt.sys.post(rt.x, rt.P, rt.t, h);
        E.wn.h = 0;
        if (rt.x.some(diverged)) {
          rt.err =
            'diverged at t=' +
            E.fmt(rt.t) +
            (E.doc.sim.method === 'stiff' ? '' : ': try a smaller dt, or the stiff method under SIMULATION') +
            ' (reset ⟲)';
          rt.f = null;
          return;
        }
        log(rt);
      }
    },
    badge: (n, rt) => 't=' + E.fmt(rt.t),
    draw: (ctx, n, rt, w, h) => drawSys(ctx, n, rt, w, h, false),
    setState(n, x) {
      const rt = E.getRt(n);
      if (!rt.f) return;
      E.sd.put(n, x);
      log(rt);
    }
  });

  E.reg('map', {
    label: 'Discrete map',
    group: 'DYNAMICS',
    w: 230,
    h: 170,
    key: 'm',
    help: 'Discrete map xₙ₊₁ = f(xₙ; θ). Wire it to COBWEB, BIFURCATION, PLOT.',
    props: Object.assign(sysProps("x' = r*x*(1 - x)", 'r = 3.7 [2.5, 4]', 'x=0.2', true), {
      rate: { def: 20, kind: 'num', label: 'iterations / s', live: true }
    }),
    init: n => Object.assign(build(n, true), { acc: 0 }),
    series: n => seriesOf(n, E.getRt(n)),
    tick(n, rt, dt) {
      syncParams(n, rt);
      if (!rt.f || rt.joined || rt.ext.length) return;
      rt.acc += dt * (+n.props.rate || 10);
      let k = 0;
      while (rt.acc >= 1 && k++ < 500) {
        rt.acc -= 1;
        rt.x = rt.f(rt.x, rt.P, rt.t, 1);
        rt.t += 1;
        if (rt.sys.post) rt.x = rt.sys.post(rt.x, rt.P, rt.t, 1);
        if (rt.x.some(diverged)) {
          rt.err = 'escaped to ∞ at n=' + rt.t;
          rt.f = null;
          return;
        }
        log(rt);
      }
    },
    badge: (n, rt) => 'n=' + +rt.t.toFixed(3),
    draw: (ctx, n, rt, w, h) => drawSys(ctx, n, rt, w, h, true)
  });

  // ================= GILLESPIE STOCHASTIC SIMULATION =================
  // exact SSA: next reaction time ~ Exp(Σa), which reaction ∝ its propensity a_j
  const parseRx = (text, P, pref = []) => {
    const rx = [],
      sp = new Set(),
      term = side =>
        side
          .split('+')
          .map(q => q.trim())
          .filter(q => q && q !== '0' && q !== '∅')
          .map(q => {
            const m = q.match(/^(\d*)\s*([A-Za-z_]\w*)$/);
            if (!m) throw new Error('bad species term: ' + q);
            sp.add(m[2]);
            return [m[2], m[1] ? +m[1] : 1];
          });
    for (const raw of String(text || '').split('\n')) {
      const line = raw.replace(/#.*$/, '').trim();
      if (!line) continue;
      const m = line.match(/^(.*?)(?:->|→)(.*?):(.*)$/);
      if (!m) throw new Error('need "A + B -> C : rate"  in: ' + line);
      rx.push({ lhs: term(m[1]), rhs: term(m[2]), expr: m[3].trim(), label: line.split(':')[0].trim() });
    }
    if (!rx.length) throw new Error('no reactions');
    const S = [...new Set([...pref.filter(q => sp.has(q)), ...sp])]; // the order of the initial counts wins
    for (const r of rx) {
      r.d = S.map(() => 0);
      for (const [s, k] of r.lhs) r.d[S.indexOf(s)] -= k;
      for (const [s, k] of r.rhs) r.d[S.indexOf(s)] += k;
      r.f = E.mkfn([...S, ...P.map(p => p.name)], `return (${E.prep(r.expr)});`);
    }
    return { rx, S };
  };
  E.reg('gillespie', {
    label: 'Stochastic reactions',
    group: 'DYNAMICS',
    w: 300,
    h: 220,
    help: "Gillespie's exact algorithm. Reactions fire one molecule (or person) at a time: the wait is exponential with rate Σaⱼ, the choice proportional to aⱼ. With small counts you see what the ODE hides: early extinction, noise-driven switching, spread between runs.",
    props: {
      rx: { def: 'S + I -> 2 I : beta*S*I/N\nI -> R : gamma*I', kind: 'code', label: 'reactions  (A + B -> C : rate)' },
      params: {
        def: 'beta = 0.3 [0, 1]\ngamma = 0.1 [0, 0.5]\nN = 200 [10, 2000]',
        kind: 'params',
        label: 'parameters'
      },
      init: { def: 'S = 195, I = 5, R = 0', kind: 'text', label: 'initial counts' },
      runs: { def: 8, kind: 'num', label: 'ensemble runs' },
      rate: { def: 10, kind: 'num', live: true, label: 'time / s' },
      seed: { def: 1, kind: 'num' }
    },
    init(n) {
      const rt = { t: 0, acc: 0, err: null };
      try {
        rt.P = E.parseParams(n.props.params);
        const pref = String(n.props.init || '')
            .split(/[,;\n]/)
            .map(q => q.split('=')[0].trim())
            .filter(Boolean),
          { rx, S } = parseRx(n.props.rx, rt.P, pref);
        rt.rx = rx;
        rt.S = S;
        const x0 = E.parseInit(n.props.init, S).map(v => Math.max(0, Math.round(v || 0)));
        const R0 = Math.max(1, Math.min(50, n.props.runs | 0));
        rt.runs = Array.from({ length: R0 }, (_, k) => ({
          x: x0.slice(),
          t: 0,
          r: E.rng((n.props.seed | 0) * 7919 + k + 1),
          dead: false,
          h: S.map(() => new E.Hist(1500))
        }));
        rt.mean = S.map(() => new E.Hist(3000));
        rt.first = S.map(() => new E.Hist(5000));
        rt.ext = 0;
        rt.runs.forEach(u => u.h.forEach((q, j) => q.push(0, u.x[j])));
        S.forEach((_, j) => {
          rt.first[j].push(0, x0[j]);
          rt.mean[j].push(0, x0[j]);
        });
        rt.pv = rt.P.map(p => p.v);
        rx.forEach(r => {
          const a = r.f(...x0, ...rt.pv);
          if (typeof a !== 'number') throw new Error('rate must be a number: ' + r.expr);
        });
      } catch (e) {
        rt.err = e.message;
        rt.rx = null;
      }
      return rt;
    },
    series(n) {
      const rt = E.getRt(n);
      if (!rt.rx) return [];
      return [
        ...rt.S.map((s, j) => ({ name: s, t: rt.first[j].t, y: rt.first[j].y })),
        ...rt.S.map((s, j) => ({ name: '⟨' + s + '⟩', t: rt.mean[j].t, y: rt.mean[j].y }))
      ];
    },
    tick(n, rt, dt) {
      if (n.paused || !rt.rx) return;
      if (n.props.params !== rt.pkey) {
        try {
          const ps = E.parseParams(n.props.params);
          if (ps.length === rt.P.length) {
            rt.P = ps;
            rt.pv = ps.map(p => p.v);
          }
        } catch (e) {
          /* keep last */
        }
        rt.pkey = n.props.params;
      }
      const T = rt.t + Math.min(0.1 * E.doc.sim.speed, dt) * (+n.props.rate || 10),
        M = rt.rx.length,
        a = new Float64Array(M),
        pv = rt.pv;
      let budget = 200000;
      rt.runs.forEach((u, k) => {
        while (u.t < T && budget-- > 0) {
          let a0 = 0;
          for (let j = 0; j < M; j++) {
            const v = rt.rx[j].f(...u.x, ...pv);
            a[j] = v > 0 && Number.isFinite(v) ? v : 0;
            a0 += a[j];
          }
          if (a0 <= 0) {
            if (!u.dead) {
              u.dead = true;
              rt.ext++;
            }
            u.t = T;
            break;
          }
          const tau = -Math.log(u.r() || 1e-12) / a0;
          if (u.t + tau > T) {
            u.t = T;
            break;
          }
          u.t += tau;
          let q = u.r() * a0,
            j = 0;
          while (j < M - 1 && (q -= a[j]) > 0) j++;
          const d = rt.rx[j].d;
          for (let s = 0; s < d.length; s++) u.x[s] = Math.max(0, u.x[s] + d[s]);
          if (k === 0) for (let s = 0; s < d.length; s++) rt.first[s].push(u.t, u.x[s]);
        }
        u.h.forEach((q, s) => q.push(T, u.x[s]));
      });
      rt.t = T;
      rt.capped = budget <= 0;
      rt.S.forEach((_, s) => {
        let m = 0;
        for (const u of rt.runs) m += u.x[s];
        rt.mean[s].push(T, m / rt.runs.length);
        if (rt.first[s].t[rt.first[s].t.length - 1] !== T) rt.first[s].push(T, rt.runs[0].x[s]);
      });
    },
    badge: (n, rt) => (rt.rx ? 't=' + E.fmt(rt.t) + (rt.ext ? ' · ' + rt.ext + ' absorbed' : '') : ''),
    draw(ctx, n, rt, w, h) {
      if (!rt.rx) return;
      const all = [];
      rt.runs.forEach(u => u.h.forEach(q => all.push(q.y)));
      const tr = [0, Math.max(rt.t, 1e-9)],
        A = R.axes(ctx, w, R.fig ? h : h - 12, tr, R.settle(rt, 'y', R.range(all.concat([[0]]), 0.04)), {
          xl: 't',
          yl: 'count',
          b: 22
        });
      ctx.save();
      ctx.beginPath();
      ctx.rect(A.m.l, A.m.t, A.pw, A.ph);
      ctx.clip();
      rt.S.forEach((s, j) => {
        R.serie(ctx, j, n);
        ctx.setLineDash([]);
        ctx.globalAlpha = rt.runs.length > 1 ? 0.22 : 1;
        ctx.lineWidth = 0.8;
        rt.runs.forEach(u => R.poly(ctx, u.h[j].t, u.h[j].y, A.X, A.Y));
        if (rt.runs.length > 1) {
          ctx.globalAlpha = 1;
          R.serie(ctx, j, n);
          ctx.lineWidth = 2;
          R.poly(ctx, rt.mean[j].t, rt.mean[j].y, A.X, A.Y);
        }
      });
      ctx.restore();
      ctx.globalAlpha = 1;
      R.legend(
        ctx,
        rt.S.map((s, i) => ({ name: rt.runs.length > 1 ? '⟨' + s + '⟩' : s })),
        A,
        n
      );
      ctx.setLineDash([]);
      ctx.font = R.font(8);
      R.note(
        ctx,
        R.clipText(
          ctx,
          `${rt.runs.length} run${rt.runs.length > 1 ? 's' : ''} · ${rt.rx.length} reactions · ${rt.ext} absorbed${rt.capped ? ' · event cap hit' : ''}`,
          R.fig ? 1e9 : w - 12
        ),
        6,
        h - 4,
        8,
        { w: 700 }
      );
    },
    csv(n) {
      const rt = E.getRt(n);
      if (!rt.rx) return null;
      return [
        ['run', 't', ...rt.S],
        ...rt.runs.flatMap((u, k) => u.h[0].t.map((t, i) => [k, t, ...u.h.map(q => q.y[i])]))
      ];
    },
    actions: [
      {
        label: 'NEW SEED',
        fn: n => {
          n.props.seed = (n.props.seed | 0) + 1;
          E.resetNode(n);
          E.commit();
          E.ui.refresh();
        }
      }
    ]
  });
})();
