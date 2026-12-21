// EDDY nodes: continuous ODE systems and discrete maps.
'use strict';
(() => {
  const R = E.R;
  // shared: parse system + params, keep live state
  const build = (n, discrete) => {
    const rt = { err: null, t: 0, hist: [], P: [], params: [] };
    try {
      rt.eqs = E.parseSys(n.props.eqs);
      rt.vars = rt.eqs.map(e => e.v);
      rt.params = E.parseParams(n.props.params);
      rt.P = rt.params.map(p => p.v);
      rt.f = E.compileSys(rt.eqs, rt.params);
      rt.x = E.parseInit(n.props.init, rt.vars);
      rt.x0 = rt.x.slice();
      rt.hist = rt.vars.map(() => new E.Hist(discrete ? 3000 : 5000));
      rt.vars.forEach((v, i) => rt.hist[i].push(0, rt.x[i]));
      const test = rt.f(rt.x, rt.P, 0);
      if (!Array.isArray(test) || test.some(v => typeof v !== 'number')) throw new Error('equations must give numbers');
    } catch (e) {
      rt.err = e.message;
      rt.f = null;
    }
    rt.pkey = n.props.params;
    return rt;
  };
  const syncParams = (n, rt) => {
    if (rt.pkey === n.props.params || !rt.f) return;
    try {
      const ps = E.parseParams(n.props.params);
      if (ps.map(p => p.name).join() === rt.params.map(p => p.name).join()) {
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
  E.dyn = { syncParams };
  const seriesOf = (n, rt) => (rt.f ? rt.vars.map((v, i) => ({ name: v, t: rt.hist[i].t, y: rt.hist[i].y })) : []);
  const drawSys = (ctx, n, rt, w, h, discrete) => {
    let y = 13;
    ctx.font = R.font(9);
    for (const e of rt.eqs || []) {
      R.text(ctx, R.clipText(ctx, (discrete ? `${e.v}' = ` : `d${e.v}/dt = `) + e.expr, w - 12), 6, y, 9);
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
        if (rt.vars.length >= 2) {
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
    help: 'Continuous system ẋ = f(x; θ), RK4. Wire it to PHASE, PLOT, POTENTIAL or BIFURCATION.',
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
      if (!rt.f) return;
      // shared clock: spf steps per 1/60 s of (speed-scaled) wall time, so 120 Hz screens and slow speeds behave
      rt.acc = Math.min(400, (rt.acc || 0) + (dt || 1 / 60) * 60 * Math.max(0.01, +n.props.spf || 1));
      const h = +n.props.dt || 0.01,
        k = Math.floor(rt.acc);
      rt.acc -= k;
      for (let i = 0; i < k; i++) {
        rt.x = E.doc.sim.method === 'euler' ? E.euler(rt.f, rt.x, rt.P, rt.t, h) : E.rk4(rt.f, rt.x, rt.P, rt.t, h);
        rt.t += h;
        if (rt.x.some(v => !Number.isFinite(v) || Math.abs(v) > 1e12)) {
          rt.err = 'diverged at t=' + E.fmt(rt.t) + ' (reset ⟲)';
          rt.f = null;
          return;
        }
        for (let j = 0; j < rt.x.length; j++) rt.hist[j].push(rt.t, rt.x[j]);
      }
    },
    badge: (n, rt) => 't=' + E.fmt(rt.t),
    draw: (ctx, n, rt, w, h) => drawSys(ctx, n, rt, w, h, false),
    setState(n, x) {
      const rt = E.getRt(n);
      if (!rt.f) return;
      rt.x = x.slice();
      for (let j = 0; j < x.length; j++) rt.hist[j].push(rt.t, x[j]);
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
      if (!rt.f) return;
      rt.acc += dt * (+n.props.rate || 10);
      let k = 0;
      while (rt.acc >= 1 && k++ < 500) {
        rt.acc -= 1;
        rt.x = rt.f(rt.x, rt.P, rt.t);
        rt.t += 1;
        if (rt.x.some(v => !Number.isFinite(v) || Math.abs(v) > 1e12)) {
          rt.err = 'escaped to ∞ at n=' + rt.t;
          rt.f = null;
          return;
        }
        for (let j = 0; j < rt.x.length; j++) rt.hist[j].push(rt.t, rt.x[j]);
      }
    },
    badge: (n, rt) => 'n=' + rt.t,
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
        A = R.axes(ctx, w, h - 12, tr, R.settle(rt, 'y', R.range(all.concat([[0]]), 0.04)), {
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
      R.text(
        ctx,
        R.clipText(
          ctx,
          `${rt.runs.length} run${rt.runs.length > 1 ? 's' : ''} · ${rt.rx.length} reactions · ${rt.ext} absorbed${rt.capped ? ' · event cap hit' : ''}`,
          w - 12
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
