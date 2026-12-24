// EDDY Graph and Operator families, and the calculator kind of Graph.
// Graph is the one view node: left on "auto" it looks at what is linked in and picks the drawing; the view menu
// overrides it. Operator is the one signal block; its op menu picks the arithmetic.
'use strict';
(() => {
  const R = E.R,
    { firstSys } = E.views;
  const has = s => String(s || '').trim() !== '';
  const labels = () => Object.fromEntries(Object.values(E.kinds).map(k => [k.name, k.label]));
  const kindsOf = fam =>
    Object.values(E.kinds)
      .filter(k => k.family === fam)
      .map(k => k.name);

  E.reg('graph', {
    label: 'Graph',
    group: 'VIEWS',
    selector: 'view',
    w: 340,
    h: 240,
    sink: true,
    key: 't',
    help: 'One graph for everything. Type expressions (y = x^2, x^2 + y^2 = 9, r = cos(3 theta), y1 ~ m x1 + b), or link any model and it picks the right drawing: time series, phase portrait, 3D orbit, cobweb or histogram. Choose the view yourself for bifurcation, sweep, spectrum, potential, recurrence, entropy and information.',
    inDesc: 'any model or signal: ODE, map, stock, flow, operator, network, agents…',
    accepts: s =>
      s.type === 'param' || !!(E.type(s).series || E.type(s).samples) || s.type === 'ode' || s.type === 'map',
    props: {
      view: {
        def: 'auto',
        kind: 'sel',
        label: 'view',
        live: true,
        opts: () => ['auto', ...kindsOf('graph')],
        names: () => Object.assign(labels(), { auto: 'Auto (from what is linked)' }),
        apply: n => dropLimits(n)
      }
    },
    common: {
      exprs: {
        def: '',
        kind: 'code',
        live: true,
        label: 'expressions, one per line',
        note: "y = x^2   ·   y > 2x + 1   ·   x^2 + y^2 = 9   ·   (cos(t), sin(t))   ·   r = 2 cos(3 theta)   ·   f(x) = x^3, then f'(x)   ·   x1 = [1, 2, 3]   ·   (x1, y1)   ·   y1 ~ m x1 + b   ·   y = x^2 {0 < x < 2}   ·   z = sin(x) cos(y)   ·   (cos(t), sin(t), t/5)   ·   // name for the legend",
        show: n => n.props.view === 'auto' || n.props.view === 'calc'
      }
    },
    pick(n) {
      if (has(n.props.exprs)) return 'calc';
      const src = E.inputs(n);
      if (!src.length) return 'calc';
      const sys = firstSys(n);
      if (sys && src.length === 1) {
        const k = sys.vars.length;
        if (sys.discrete) return k === 1 ? 'cobweb' : k === 2 ? 'phase' : 'plot';
        return k === 2 ? 'phase' : k === 3 ? 'proj3d' : 'plot';
      }
      if (src.every(s => s.type === 'param')) return 'calc';
      if (!src.some(s => E.type(s).series) && src.some(s => E.type(s).samples)) return 'hist';
      return 'plot';
    }
  });
  // limits set by zooming one view mean nothing in another
  const dropLimits = n => {
    if (!n.vp) return;
    delete n.vp.xlim;
    delete n.vp.ylim;
  };

  E.reg('math', {
    label: 'Operator',
    group: 'OPERATORS',
    selector: 'op',
    w: 170,
    h: 118,
    help: 'One signal block: sum, gain, integrate, differentiate, multiply, limit, relay, lag, dead time or your own function of the inputs. Pick the operation in the inspector. A − link negates its input.',
    inDesc: 'any node with a value (stock, flow, ODE, operator, agents…). A − link negates it.',
    outDesc: 'one signal y(t)',
    accepts: s => !!(E.type(s).series || E.type(s).out),
    props: {
      op: { def: 'sum', kind: 'sel', label: 'operation', opts: () => kindsOf('math'), names: labels, apply: () => 0 }
    },
    common: {},
    pick: () => 'sum'
  });

  // ================= CALCULATOR =================
  const ident = s =>
    String(s)
      .replace(/[^A-Za-z0-9_]+/g, '_')
      .replace(/^(\d)/, '_$1');
  const linked = n => {
    const scalars = {},
      lists = {};
    let key = '';
    for (const s of E.inputs(n)) {
      if (s.type === 'param') {
        scalars[ident(s.props.name)] = +s.props.value;
        key += s.props.name + s.props.value;
        continue;
      }
      const t = E.type(s);
      for (const q of t.series ? t.series(s) : []) {
        const id = ident(q.name);
        if (!q.y.length || id in lists) continue;
        lists[id] = Array.from(q.y);
        lists['t_' + id] = Array.from(q.t);
        scalars[id] = q.y[q.y.length - 1];
        key += id + q.y.length + ':' + scalars[id];
      }
      if (t.samples && !t.series) {
        const v = t.samples(s).filter(Number.isFinite),
          id = ident(s.props.name || s.type);
        lists[id] = v;
        key += id + v.length + ':' + v[0] + v[v.length - 1];
      }
    }
    return { scalars, lists, key };
  };
  const compiled = (n, rt) => {
    const p = n.props,
      own = p.exprs + '\u0001' + p.params + '\u0001' + p.deg;
    if (rt.own === own && rt.P) {
      const now = performance.now();
      if (!E.fixedBudget && now - rt.at < 120) return rt.P; // live data: refit at most 8 times a second
      rt.at = now;
    }
    const L = linked(n);
    if (rt.P && rt.own === own && rt.lkey === L.key) return rt.P;
    let params = [];
    try {
      params = E.parseParams(p.params);
    } catch (e) {}
    rt.P = E.calc.compile(p.exprs, { params, lists: L.lists, scalars: L.scalars, deg: !!p.deg, warm: rt.warm });
    rt.warm = Object.fromEntries(rt.P.items.filter(i => i.fit).map(i => [i.src, i.fit.p]));
    rt.own = own;
    rt.lkey = L.key;
    rt.at = performance.now();
    rt.rev = (rt.rev || 0) + 1;
    return rt.P;
  };
  // free names become sliders once the line is finished (blur), as "add slider: a" does on a graphing calculator
  E.calcSliders = n => {
    if (E.kind(n) !== 'calc') return false;
    const free = compiled(n, E.getRt(n)).free;
    if (!free.length) return false;
    const cur = String(n.props.params || '').trim();
    n.props.params = (cur ? cur + '\n' : '') + free.map(q => `${q} = 1 [-10, 10]`).join('\n');
    return true;
  };
  const num = v => (Number.isFinite(v) ? String(+v.toPrecision(6)) : 'undefined');
  const report = n => {
    const rt = E.getRt(n),
      P = compiled(n, rt),
      rows = [];
    for (const it of P.items) {
      if (it.err) rows.push({ k: 'line ' + (it.line + 1), v: it.err, err: true });
      else if (it.kind === 'value') rows.push({ k: it.set ? it.set.name : it.label || it.src, v: num(it.value) });
      else if (it.kind === 'fit') {
        it.fit.names.forEach((q, i) => rows.push({ k: q, v: num(it.fit.p[i]) }));
        rows.push({ k: 'R²', v: num(it.fit.r2) }, { k: 'RMSE', v: num(it.fit.rmse) });
      }
    }
    return rows;
  };
  const geometry = (n, rt, P, xr, yr, pw, ph) => {
    const key = [rt.rev, xr, yr, pw | 0, ph | 0, n.props.poi].join();
    if (rt.gkey !== key) {
      rt.geo = E.calc.geometry(P, xr, yr, pw, ph, n.props.poi);
      rt.gkey = key;
    }
    return rt.geo;
  };
  // square units around the origin; tables and scatter set the window; a curve that misses it moves the y range
  // the window the user set wins over the automatic one, also before the first draw
  const autoWindow = (n, P, pw, ph) => {
    const held = E.getRt(n).held; // the window stands still while a point is dragged
    if (held) return held;
    const A = fitWindow(P, pw, ph),
      vp = n.vp || {};
    return { xr: R.lim(vp.xlim) || A.xr, yr: R.lim(vp.ylim) || A.yr };
  };
  const fitWindow = (P, pw, ph) => {
    let b = E.calc.bounds(P),
      xr = [-10, 10],
      yr = [(-10 * ph) / pw, (10 * ph) / pw];
    // a few marked points on a drawing of curves are not data: they keep the usual window when it holds them
    if (
      b &&
      P.items.some(i => ['y', 'rel', 'x', 'param', 'polar'].includes(i.kind) && !i.err) &&
      P.items.every(i => !i.pts || (i.grip && i.pts.length <= 4)) &&
      b[0] >= xr[0] &&
      b[1] <= xr[1] &&
      b[2] >= yr[0] &&
      b[3] <= yr[1]
    )
      b = null;
    if (b) {
      xr = R.range([[b[0], b[1]]], 0.1);
      yr = R.range([[b[2], b[3]]], 0.12);
    }
    const fs = P.items.filter(i => !i.err && i.kind === 'y' && i.f);
    if (fs.length && !b && !P.items.some(i => ['rel', 'x', 'param', 'polar'].includes(i.kind))) {
      const ys = fs.map(i => Array.from({ length: 201 }, (_, k) => i.f(xr[0] + ((xr[1] - xr[0]) * k) / 200)));
      const seen = ys.some(a => a.filter(v => v > yr[0] && v < yr[1]).length >= 5);
      if (!seen) {
        const v = ys
          .flat()
          .filter(Number.isFinite)
          .sort((p, q) => p - q);
        if (v.length)
          yr = R.range([[v[(v.length * 0.05) | 0], v[Math.min(v.length - 1, (v.length * 0.95) | 0)]]], 0.15);
      }
    }
    return { xr, yr };
  };
  // ---------- colours, draggable points, 3D ----------
  // series number → item, in the order the geometry numbers them
  const shown = P =>
    P.items.filter(it =>
      E.calc3d.is(P)
        ? ['surf', 'psurf', 'curve3', 'pts3'].includes(it.kind)
        : ['y', 'x', 'rel', 'param', 'polar', 'points'].includes(it.kind) || (it.kind === 'fit' && it.f)
    );
  const paint = (n, P) => R.setTint(n, Object.fromEntries(shown(P).map((it, i) => [i, it.color])));
  const texOf = (P, it) => (it.tex = it.tex || E.mathset.line(it.src, P.env));
  // rows for the inspector: the line typeset, its colour and whether it draws anything
  E.calcLines = n => {
    const P = compiled(n, E.getRt(n)),
      S = shown(P);
    paint(n, P);
    return P.items
      .filter(it => !it.err)
      .map(it => {
        const i = S.indexOf(it);
        return {
          line: it.line,
          html: E.mathset.html(texOf(P, it)),
          label: it.label,
          color: i < 0 ? null : R.serCol(n, i),
          own: !!it.color
        };
      });
  };
  const solid = (n, P) => {
    const rt = E.getRt(n),
      key = rt.rev + String(n.props.span3 || '');
    if (rt.skey !== key) {
      rt.solid = E.calc3d.build(P, n.props.span3);
      rt.skey = key;
    }
    return rt.solid;
  };
  // the value a drag of this coordinate sets, or null when the coordinate is computed
  const target = (n, g) => {
    if (!g) return null;
    if (g.num) return { num: true };
    if (E.calc.setValue(n.props.exprs, g.name, 0) !== null) return { own: g.name };
    try {
      const p = E.parseParams(n.props.params).find(q => q.name === g.name);
      if (p) return { slider: g.name, lo: p.lo, hi: p.hi };
    } catch (e) {
      return null;
    }
    const s = E.inputs(n).find(q => q.type === 'param' && ident(q.props.name) === g.name);
    return s ? { node: s, lo: Math.min(s.props.min, s.props.max), hi: Math.max(s.props.min, s.props.max) } : null;
  };
  const grips = (n, P) => {
    const out = [];
    if (E.calc3d.is(P)) return out;
    for (const it of P.items)
      if (it.grip)
        it.grip.forEach((g, k) => {
          const to = g.map(q => target(n, q));
          if (to[0] || to[1]) out.push({ line: it.line, k, to, at: it.pts[k] });
        });
    return out;
  };
  const gripAt = (n, x, y) => {
    const T = R.trCache.get(n);
    if (!T || !T.X) return null;
    let best = null,
      d0 = 11;
    for (const g of grips(n, compiled(n, E.getRt(n)))) {
      const d = Math.hypot(T.X(g.at[0]) - x, T.Y(g.at[1]) - y);
      if (d < d0) {
        d0 = d;
        best = g;
      }
    }
    return best;
  };
  // move a point: snapped to a round step of about a pixel
  E.calcMove = (n, g, v, step = [0, 0]) => {
    const p = n.props,
      put = [null, null];
    g.to.forEach((t, i) => {
      if (!t || !Number.isFinite(v[i])) return;
      let q = step[i] ? Math.round(v[i] / step[i]) * step[i] : v[i];
      if (t.lo !== undefined && t.hi > t.lo) q = Math.max(t.lo, Math.min(t.hi, q));
      q = +q.toPrecision(5) + 0;
      if (t.num) put[i] = q;
      else if (t.own) p.exprs = E.calc.setValue(p.exprs, t.own, q);
      else if (t.slider)
        p.params = E.writeParams(E.parseParams(p.params).map(s => (s.name === t.slider ? { ...s, v: q } : s)));
      else E.sub.put(t.node, 'value', q);
    });
    if (put[0] !== null || put[1] !== null) p.exprs = E.calc.movePoint(p.exprs, g.line, g.k, put);
    E.touch();
  };
  E.calcGrips = n => grips(n, compiled(n, E.getRt(n)));

  E.variant('graph', 'calc', {
    label: 'Calculator',
    group: 'VIEWS',
    w: 360,
    h: 280,
    sink: true,
    help: 'Graphing calculator: functions, relations, inequalities, parametric and polar curves, tables, regression, derivatives and integrals. Undefined names become sliders. Points typed as numbers or as sliders can be dragged. z = f(x, y), (x, y, z) points, space curves in t and surfaces in u and v are drawn in 3D: drag to turn. Linked parameters and series are usable by name; a series P also gives the lists P and t_P.',
    accepts: s => s.type === 'param' || !!(E.type(s).series || E.type(s).samples),
    title: n => {
      const ls = String(n.props.exprs || '')
          .split('\n')
          .filter(has),
        l = ls.find(q => !/=\s*\[/.test(q)) || ls[0]; // a table row names nothing
      return 'GRAPH' + (l ? ' · ' + l.replace(/\/\/.*/, '').trim() : '');
    },
    props: {
      params: { def: '', kind: 'params', live: true, label: 'sliders  (a = 1 [-10, 10])' },
      deg: { def: false, kind: 'bool', live: true, label: 'angles in degrees' },
      poi: { def: true, kind: 'bool', live: true, label: 'mark zeros, extrema and intersections' },
      span3: {
        def: '',
        kind: 'text',
        live: true,
        label: '3D box  (x = -5 to 5, y = -5 to 5, z = 0 to 1)',
        show: n => E.calc3d.is(compiled(n, E.getRt(n)))
      }
    },
    init: () => ({}),
    grabs(n, x, y) {
      const P = compiled(n, E.getRt(n));
      return E.calc3d.is(P) || !!gripAt(n, x, y);
    },
    press(n, x, y) {
      const rt = E.getRt(n);
      y -= R.TB;
      if (E.calc3d.is(compiled(n, rt))) rt.drag = { at: [x, y] };
      else {
        const g = gripAt(n, x, y),
          A = R.axCache.get(n);
        if (!g || !A) return false;
        rt.drag = { g, A };
        rt.held = { xr: A.xr.slice(), yr: A.yr.slice() };
      }
      return true;
    },
    drag(n, x, y) {
      const rt = E.getRt(n),
        D = rt.drag;
      if (!D) return;
      y -= R.TB;
      if (D.at) {
        E.calc3d.turn(n, x - D.at[0], y - D.at[1]);
        D.at = [x, y];
        return;
      }
      const { A, g } = D,
        back = (u, r, lg) => (lg ? r[0] * Math.pow(r[1] / r[0], u) : r[0] + (r[1] - r[0]) * u),
        unit = (r, px, lg) => (lg ? 0 : Math.pow(10, Math.floor(Math.log10((r[1] - r[0]) / px) + 0.7))),
        cl = v => Math.max(0, Math.min(1, v));
      E.calcMove(
        n,
        g,
        [back(cl((x - A.m.l) / A.pw), A.xr, A.lx), back(cl(1 - (y - A.m.t) / A.ph), A.yr, A.ly)],
        [unit(A.xr, A.pw, A.lx), unit(A.yr, A.ph, A.ly)]
      );
    },
    release(n) {
      const rt = E.getRt(n);
      rt.drag = rt.held = null;
    },
    axes: () => ['x', 'y'],
    compiled: n => compiled(n, E.getRt(n)),
    report,
    points(n) {
      const rt = E.getRt(n),
        P = compiled(n, rt);
      if (E.calc3d.is(P)) return [];
      const A = R.axCache.get(n),
        w = A || autoWindow(n, P, 300, 200);
      return E.calc.geometry(P, w.xr, w.yr, 300, 200, true).poi;
    },
    draw(ctx, n, rt, w, h) {
      const P = compiled(n, rt);
      if (!P.items.length) {
        R.axCache.delete(n);
        ctx.font = R.font(9);
        const S = ['Type an expression in the inspector,', 'or link a model to graph it.'];
        S.forEach((s, i) => R.text(ctx, s, w / 2, h / 2 - 6 + i * 13, 9, { a: 'center', b: 'middle' }));
        return;
      }
      paint(n, P);
      if (E.calc3d.is(P)) {
        R.axCache.delete(n);
        R.trCache.delete(n);
        const S = solid(n, P),
          A3 = { m: { l: 2, t: 2 }, pw: w - 4, ph: h - 4 };
        E.calc3d.draw(ctx, n, S, w, h, o => (R.colorOn(n) ? R.serCol(n, o.i) : '#8a8a8a'));
        R.legend(
          ctx,
          S.parts.slice(0, 8).map(o => ({ name: o.name, i: o.i, dash: [], tex: o.it.label ? null : texOf(P, o.it) })),
          A3
        );
        const flat = P.items.filter(i => ['y', 'x', 'rel', 'param', 'polar', 'points'].includes(i.kind)).length,
          bad = P.items.find(i => i.err);
        if (bad) R.text(ctx, `line ${bad.line + 1}: ${bad.err}`, 6, h - 6, 8.5, { w: 600, c: '#b91c1c' });
        else if (flat) R.note(ctx, `${flat} flat line${flat > 1 ? 's' : ''} not shown in 3D`, 6, h - 6, 8);
        return;
      }
      const pw = w - (R.fig ? 58 : 48),
        ph = h - 28,
        W = autoWindow(n, P, pw, ph);
      const A = R.axes(ctx, w, h, W.xr, W.yr),
        ax = R.axCache.get(n) || W,
        { xr, yr } = ax;
      ctx.save();
      ctx.beginPath();
      ctx.rect(A.m.l, A.m.t, A.pw, A.ph);
      ctx.clip();
      // grid, then the two axes
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(0,0,0,0.08)';
      ctx.beginPath();
      const grid = !(n.vp && n.vp.nogrid);
      if (grid && !ax.lx)
        for (const v of E.niceTicks(xr[0], xr[1], Math.max(4, (A.pw / 30) | 0))) {
          ctx.moveTo(A.X(v), A.m.t);
          ctx.lineTo(A.X(v), A.m.t + A.ph);
        }
      if (grid && !ax.ly)
        for (const v of E.niceTicks(yr[0], yr[1], Math.max(4, (A.ph / 30) | 0))) {
          ctx.moveTo(A.m.l, A.Y(v));
          ctx.lineTo(A.m.l + A.pw, A.Y(v));
        }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.beginPath();
      if (!ax.lx && xr[0] < 0 && xr[1] > 0) {
        ctx.moveTo(A.X(0), A.m.t);
        ctx.lineTo(A.X(0), A.m.t + A.ph);
      }
      if (!ax.ly && yr[0] < 0 && yr[1] > 0) {
        ctx.moveTo(A.m.l, A.Y(0));
        ctx.lineTo(A.m.l + A.pw, A.Y(0));
      }
      ctx.stroke();
      const G = geometry(n, rt, P, xr, yr, A.pw, A.ph),
        col = i => R.serCol(n, i),
        dashOf = it => (it && it.ops ? (it.strict ? [5, 4] : []) : R.colorOn(n) ? [] : null);
      for (const o of G.curves) {
        if (o.i < 0) continue;
        if (o.runs) {
          ctx.fillStyle = R.alpha(col(o.i), 0.16);
          ctx.beginPath();
          for (const [a, b, c, d] of o.runs) ctx.rect(A.X(a), A.Y(d), A.X(b) - A.X(a), A.Y(c) - A.Y(d) + 0.3);
          ctx.fill();
        }
        R.serie(ctx, o.i);
        ctx.lineWidth = 1.8;
        const it = o.it;
        const dash = dashOf(it);
        if (dash) ctx.setLineDash(dash);
        if (o.xs) R.poly(ctx, o.xs, o.ys, A.X, A.Y);
        if (o.seg) {
          ctx.beginPath();
          const tx = [],
            ty = [];
          for (const [a, b, c, d] of o.seg) {
            ctx.moveTo(A.X(a), A.Y(b));
            ctx.lineTo(A.X(c), A.Y(d));
            tx.push(a);
            ty.push(b);
          }
          ctx.stroke();
          R.trace(n, { i: o.i, xs: tx, ys: ty, loose: true });
        }
        if (o.pts) {
          ctx.setLineDash([]);
          ctx.fillStyle = col(o.i);
          const step = Math.max(1, Math.ceil(o.pts.length / 4000));
          for (let i = 0; i < o.pts.length; i += step) {
            ctx.beginPath();
            ctx.arc(A.X(o.pts[i][0]), A.Y(o.pts[i][1]), o.pts.length > 200 ? 1.6 : 3, 0, 7);
            ctx.fill();
          }
          R.trace(n, { i: o.i, xs: o.pts.map(p => p[0]), ys: o.pts.map(p => p[1]), loose: true });
        }
      }
      ctx.setLineDash([]);
      // points that can be dragged carry a halo, off in exported figures
      if (!R.fig)
        for (const g of grips(n, P)) {
          const i = shown(P).findIndex(it => it.line === g.line);
          ctx.beginPath();
          ctx.arc(A.X(g.at[0]), A.Y(g.at[1]), 7.5, 0, 7);
          ctx.fillStyle = R.alpha(col(i), 0.22);
          ctx.fill();
        }
      for (const q of G.poi) {
        ctx.beginPath();
        ctx.arc(A.X(q.x), A.Y(q.y), 2.6, 0, 7);
        ctx.fillStyle = '#fff';
        ctx.fill();
        ctx.strokeStyle = '#666';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.restore();
      const drawn = G.curves.filter(o => o.i >= 0);
      R.tracePoi(n, G.poi);
      R.legend(
        ctx,
        drawn.slice(0, 8).map(o => ({
          name: o.name.length > 34 && !R.fig ? o.name.slice(0, 33) + '…' : o.name,
          i: o.i,
          dash: dashOf(o.it),
          tex: o.it.label ? null : texOf(P, o.it)
        })),
        A
      );
      // values, fits and errors: the freest corner left
      const rows = report(n).slice(0, 8);
      if (R.fig) for (const r of rows) R.note(ctx, r.k + (r.err ? ': ' : ' = ') + r.v);
      else if (rows.length) {
        ctx.save();
        ctx.font = R.font(8.5, 600);
        const S = rows.map(r => R.clipText(ctx, r.k + (r.err ? ': ' : ' = ') + r.v, A.pw - 16)),
          bw = Math.max(...S.map(s => ctx.measureText(s).width)) + 10,
          bh = S.length * 11 + 5,
          [x0, y0] = R.boxAt(A, bw, bh, n);
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.fillRect(x0, y0, bw, bh);
        S.forEach((s, i) =>
          R.text(ctx, s, x0 + 5, y0 + 11 + i * 11, 8.5, { w: 600, c: rows[i].err ? '#b91c1c' : '#000' })
        );
        ctx.restore();
      }
    },
    csv(n) {
      const rt = E.getRt(n),
        P = compiled(n, rt);
      if (E.calc3d.is(P)) return E.calc3d.csv(solid(n, P));
      const A = R.axCache.get(n) || autoWindow(n, P, 300, 200),
        G = E.calc.geometry(P, A.xr, A.yr, 300, 200, true),
        q = s => '"' + String(s).replace(/"/g, '""') + '"',
        rows = [['curve', 'x', 'y']];
      for (const o of G.curves) {
        if (o.pts) o.pts.forEach(p => rows.push([q(o.name), p[0], p[1]]));
        else if (o.seg) o.seg.forEach(s => rows.push([q(o.name), s[0], s[1]]));
        else if (o.xs) o.xs.forEach((x, i) => Number.isFinite(o.ys[i]) && rows.push([q(o.name), x, o.ys[i]]));
      }
      G.poi.forEach(p => rows.push([q(p.kind + ': ' + p.of), p.x, p.y]));
      return rows;
    }
  });
})();
