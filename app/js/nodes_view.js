// EDDY views: sinks fed by dashed data links. Plot, phase portrait, bifurcation, cobweb, histogram, potential, spectrum, recurrence.
'use strict';
(() => {
  const R = E.R,
    TB = R.TB;
  const DYN = new Set(['ode', 'map']);
  const sysOf = s => {
    if (!s || !DYN.has(s.type)) return null;
    const rt = E.getRt(s);
    return rt.f ? { n: s, rt, f: rt.f, P: rt.P, vars: rt.vars, discrete: s.type === 'map' } : null;
  };
  const firstSys = n => {
    for (const s of E.inputs(n)) {
      const q = sysOf(s);
      if (q) return q;
    }
    return null;
  };
  const allSeries = n => {
    const srcs = E.inputs(n),
      out = [];
    for (const s of srcs) {
      const t = E.type(s);
      if (!t.series) continue;
      for (const q of t.series(s))
        out.push(
          Object.assign({}, q, {
            name: (srcs.length > 1 && s.props.name && s.props.name !== q.name ? s.props.name + '.' : '') + q.name,
            src: s
          })
        );
    }
    return out;
  };
  const pickVars = (spec, vars) => {
    const want = String(spec || '')
      .split(/[,\s]+/)
      .filter(Boolean);
    return want.length ? vars.filter(v => want.some(w => v === w || v.endsWith('.' + w))) : vars;
  };
  const hint = (ctx, w, h, s) => {
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.restore();
    ctx.font = R.font(9);
    R.text(ctx, R.clipText(ctx, s, w - 24), w / 2, h / 2, 9, { a: 'center', b: 'middle' });
  };
  const setState = (s, idx, v) => {
    const rt = E.getRt(s);
    if (!rt.f) return;
    const x = rt.x.slice();
    x[idx] = v;
    E.type(s).setState ? E.type(s).setState(s, x) : (E.sd.put(s, x), E.dyn.log(rt));
  };
  const parseRange = (s, k) => {
    const v = String(s || '')
      .split(',')
      .map(E.evalConst);
    return v.length === k && v.every(Number.isFinite) ? v : null;
  };
  const srcTitle = (lab, n) =>
    lab +
    ' ← ' +
    (E.inputs(n)
      .map(s => s.label || s.props.name || s.type)
      .join(', ') || '…');
  E.solve = (A, b) => {
    const n = b.length,
      M = A.map((r, i) => [...r, b[i]]);
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      [M[c], M[p]] = [M[p], M[c]];
      if (Math.abs(M[c][c]) < 1e-14) return null;
      for (let r = 0; r < n; r++)
        if (r !== c) {
          const k = M[r][c] / M[c][c];
          for (let j = c; j <= n; j++) M[r][j] -= k * M[c][j];
        }
    }
    return M.map((r, i) => r[n] / r[i]);
  };
  E.views = { sysOf, firstSys, allSeries, setState };

  // ================= PLOT (time series) =================
  E.variant('graph', 'plot', {
    label: 'Plot',
    group: 'VIEWS',
    w: 340,
    h: 210,
    sink: true,
    key: 't',
    help: 'Time series of everything linked into it. Each series gets its own dash style (print-safe B&W).',
    accepts: s => !!E.type(s).series,
    title: n => srcTitle('PLOT', n),
    props: {
      vars: { def: '', kind: 'text', label: 'only these series (blank = the main ones, all = every one)' },
      window: { def: 0, kind: 'num', label: 'time window (0 = all)' },
      logy: { def: false, kind: 'bool', label: 'log y' },
      ylim: { def: 'auto', kind: 'text', label: 'y range  (auto or lo, hi)' },
      legend: { def: true, kind: 'bool' },
      obs: { def: '', kind: 'text', label: 'observed data, drawn as dots  (label | t:v, t:v, …)' }
    },
    data(n) {
      const want = String(n.props.vars || '')
        .split(/[,\s]+/)
        .filter(Boolean);
      const every = want.length === 1 && want[0].toLowerCase() === 'all';
      let S = allSeries(n).filter(
        s => every || (want.length ? false : !s.minor) || want.some(w => s.name === w || s.name.endsWith('.' + w))
      );
      const win = +n.props.window;
      if (win > 0)
        S = S.map(s => {
          const T = s.t[s.t.length - 1];
          let k = s.t.length;
          while (k > 0 && s.t[k - 1] >= T - win) k--;
          return Object.assign({}, s, { t: s.t.slice(k), y: s.y.slice(k) });
        });
      return S;
    },
    draw(ctx, n, rt, w, h) {
      const S = E.kinds.plot.data(n);
      if (!S.length || !S.some(s => s.t.length))
        return hint(
          ctx,
          w,
          h,
          S.length || E.doc.links.some(l => l.to === n.id)
            ? 'no data yet: press SPACE to run'
            : 'link sources here (drag from a ○ handle)'
        );
      const O = E.kinds.plot.obs(n),
        Ot = O ? [O.t] : [],
        Oy = O ? [n.props.logy ? O.y.filter(v => v > 0) : O.y] : [];
      const xr = R.range(S.map(s => s.t).concat(Ot), 0),
        yl = parseRange(n.props.ylim, 2);
      let yr = yl || R.range(S.map(s => (n.props.logy ? s.y.filter(v => v > 0) : s.y)).concat(Oy));
      if (n.props.logy && !yl) yr = [Math.max(yr[0], 1e-9), yr[1]];
      const A = R.axes(ctx, w, h, xr, yr, { logy: n.props.logy, xl: 't' });
      ctx.save();
      ctx.beginPath();
      ctx.rect(A.m.l, A.m.t, A.pw, A.ph);
      ctx.clip();
      ctx.lineWidth = 1.3;
      S.forEach((s, i) => {
        R.serie(ctx, i);
        R.poly(ctx, s.t, s.y, A.X, A.Y);
      });
      if (O) {
        ctx.setLineDash([]);
        ctx.fillStyle = '#c2410c';
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1;
        for (let i = 0; i < O.t.length; i++) {
          ctx.beginPath();
          ctx.arc(A.X(O.t[i]), A.Y(O.y[i]), 3.2, 0, 7);
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
      if (n.props.legend) R.legend(ctx, S.slice(0, 8), A);
      if (O) {
        ctx.fillStyle = '#c2410c';
        ctx.beginPath();
        ctx.arc(A.m.l + 8, A.m.t + A.ph - 8, 3, 0, 7);
        ctx.fill();
        R.text(ctx, O.label, A.m.l + 15, A.m.t + A.ph - 5, 9, { c: '#c2410c', w: 600 });
      }
    },
    // observed data: "label | t:v, t:v". Plain points, never simulated, so they show how far the model is from the record
    obs(n) {
      const s = String(n.props.obs || '').trim();
      if (!s) return null;
      const [lab, pts] = s.includes('|') ? s.split('|') : ['data', s];
      const t = [],
        y = [];
      for (const p of pts.split(',')) {
        const m = p.split(':').map(Number);
        if (m.length === 2 && m.every(Number.isFinite)) {
          t.push(m[0]);
          y.push(m[1]);
        }
      }
      return t.length ? { label: lab.trim() || 'data', t, y } : null;
    },
    actions: [
      {
        label: 'CSV',
        fn: n => {
          const S = E.kinds.plot.data(n);
          if (!S.length) return;
          const rows = ['t,' + S.map(s => s.name).join(',')],
            L = Math.max(...S.map(s => s.t.length)),
            base = S.reduce((a, s) => (s.t.length === L ? s : a), S[0]);
          for (let i = 0; i < base.t.length; i++) {
            const t = base.t[i];
            rows.push(
              t +
                ',' +
                S.map(s => {
                  let k = s.t.length && s.t === base.t ? i : nearest(s.t, t);
                  return k < 0 ? '' : s.y[k];
                }).join(',')
            );
          }
          E.io.download('eddy_series.csv', rows.join('\n'), 'text/csv');
        }
      }
    ]
  });
  const nearest = (ts, t) => {
    let lo = 0,
      hi = ts.length - 1;
    if (hi < 0) return -1;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (ts[m] < t) lo = m + 1;
      else hi = m;
    }
    return lo;
  };

  // ================= PHASE PORTRAIT =================
  E.variant('graph', 'phase', {
    label: 'Phase portrait',
    group: 'VIEWS',
    w: 320,
    h: 320,
    sink: true,
    key: 'h',
    help: 'Phase plane of a system: vector field, nullclines (ẋ=0 solid, ẏ=0 dashed), fixed points classified by the Jacobian. Click = new trajectory, shift-click = move the system state there.',
    accepts: s => DYN.has(s.type) || !!E.type(s).series,
    title: n => srcTitle('PHASE', n),
    props: {
      xv: { def: '', kind: 'text', label: 'x variable' },
      yv: { def: '', kind: 'text', label: 'y variable' },
      range: { def: 'auto', kind: 'text', label: 'range  (auto or x0, x1, y0, y1)' },
      field: { def: true, kind: 'bool', label: 'vector field' },
      nullclines: { def: true, kind: 'bool' },
      fixed: { def: true, kind: 'bool', label: 'fixed points' },
      trail: { def: 3000, kind: 'num', label: 'trail length' }
    },
    init: () => ({ seeds: [], key: '', rng: null, fp: [] }),
    tick(n, rt, dt) {
      const S = firstSys(n);
      if (!S || !rt.seeds.length) return;
      rt.acc = Math.min(400, (rt.acc || 0) + (dt || 1 / 60) * 60 * (S.discrete ? 1 : 6));
      const h = +S.n.props.dt || 0.01,
        k = Math.floor(rt.acc);
      rt.acc -= k;
      if (!k) return;
      for (const sd of rt.seeds) {
        if (sd.pts.length > 2500) continue;
        for (let i = 0; i < k; i++) {
          sd.x = S.discrete ? S.f(sd.x, S.P, 0) : E.rk4(S.f, sd.x, S.P, 0, h);
          if (sd.x.some(v => !Number.isFinite(v) || Math.abs(v) > 1e9)) {
            sd.pts.length = 1e9;
            break;
          }
          sd.pts.push(sd.x.slice());
        }
      }
    },
    draw(ctx, n, rt, w, h) {
      const p = n.props,
        srcs = E.inputs(n),
        S = firstSys(n);
      // two scalar sources: trajectory of one against the other
      if (!S) {
        const ser = allSeries(n);
        if (ser.length < 2) return hint(ctx, w, h, 'link an ODE / MAP, or two series');
        const a = ser[0],
          b = ser[1],
          L = Math.min(a.y.length, b.y.length),
          xs = a.y.slice(-L),
          ys = b.y.slice(-L);
        const A = R.axes(ctx, w, h, R.range([xs]), R.range([ys]), { xl: a.name, yl: b.name });
        ctx.save();
        ctx.beginPath();
        ctx.rect(A.m.l, A.m.t, A.pw, A.ph);
        ctx.clip();
        ctx.lineWidth = 1.2;
        R.poly(ctx, xs, ys, A.X, A.Y);
        if (L) {
          ctx.beginPath();
          ctx.arc(A.X(xs[L - 1]), A.Y(ys[L - 1]), 3.5, 0, 7);
          ctx.fill();
        }
        ctx.restore();
        rt.A = null;
        return;
      }
      const vars = S.vars,
        ix = Math.max(0, vars.indexOf(p.xv || vars[0])),
        iy = vars.length > 1 ? Math.max(0, vars.indexOf(p.yv || vars[1])) : -1;
      if (iy < 0 || iy === ix) {
        if (vars.length < 2) return hint(ctx, w, h, '1-D system: use POTENTIAL or COBWEB');
      }
      const H = S.rt.hist,
        X = H[ix].y,
        Y = H[iy].y;
      // range
      const fixed = parseRange(p.range, 4);
      if (fixed) rt.rng = fixed;
      else if (!rt.rng || rt.rngFor !== S.n.id + ix + iy) {
        if (X.length < 30 && !rt.early) {
          rt.early = true;
        }
        const k0 = Math.max(0, X.length - 4000),
          xr = R.range([X.slice(k0), [S.rt.x[ix]]], 0.25),
          yr = R.range([Y.slice(k0), [S.rt.x[iy]]], 0.25);
        const sx = Math.max(xr[1] - xr[0], 2),
          sy = Math.max(yr[1] - yr[0], 2),
          cx = (xr[0] + xr[1]) / 2,
          cy = (yr[0] + yr[1]) / 2;
        rt.rng = [cx - sx / 2, cx + sx / 2, cy - sy / 2, cy + sy / 2];
        rt.rngFor = S.n.id + ix + iy;
        rt.autoAt = X.length;
      }
      if (!fixed && rt.rng) {
        const cx = S.rt.x[ix],
          cy = S.rt.x[iy],
          q = rt.rng;
        if ((rt.autoAt < 60 && X.length > 200) || cx < q[0] || cx > q[1] || cy < q[2] || cy > q[3]) {
          rt.rng = null;
          rt.rngFor = '';
        }
      }
      if (!rt.rng) {
        const k0 = Math.max(0, X.length - 4000),
          xr = R.range([X.slice(k0), [S.rt.x[ix]]], 0.25),
          yr = R.range([Y.slice(k0), [S.rt.x[iy]]], 0.25);
        const sx = Math.max(xr[1] - xr[0], 2),
          sy = Math.max(yr[1] - yr[0], 2),
          cx = (xr[0] + xr[1]) / 2,
          cy = (yr[0] + yr[1]) / 2;
        rt.rng = [cx - sx / 2, cx + sx / 2, cy - sy / 2, cy + sy / 2];
        rt.rngFor = S.n.id + ix + iy;
        rt.autoAt = X.length;
      }
      const g = rt.rng || [-2, 2, -2, 2];
      const A = R.axes(ctx, w, h, [g[0], g[1]], [g[2], g[3]], { xl: vars[ix], yl: vars[iy], b: 30 });
      rt.A = A;
      rt.ix = ix;
      rt.iy = iy;
      rt.g = g;
      ctx.save();
      ctx.beginPath();
      ctx.rect(A.m.l, A.m.t, A.pw, A.ph);
      ctx.clip();
      const base = S.rt.x.slice(),
        at = (x, y) => {
          const s = base.slice();
          s[ix] = x;
          s[iy] = y;
          return s;
        };
      const F = s => (S.discrete ? S.f(s, S.P, 0).map((v, i) => v - s[i]) : S.f(s, S.P, S.rt.t));
      // vector field
      if (p.field && !S.discrete) {
        const G = 17;
        ctx.lineWidth = 0.7;
        ctx.strokeStyle = '#000';
        for (let j = 0; j < G; j++)
          for (let i = 0; i < G; i++) {
            const x = g[0] + ((i + 0.5) / G) * (g[1] - g[0]),
              y = g[2] + ((j + 0.5) / G) * (g[3] - g[2]),
              v = F(at(x, y)),
              px = A.X(x),
              py = A.Y(y);
            const vx = (v[ix] / (g[1] - g[0])) * A.pw,
              vy = (-v[iy] / (g[3] - g[2])) * A.ph,
              m = Math.hypot(vx, vy);
            if (!(m > 0)) continue;
            const L = (Math.min(A.pw, A.ph) / G) * 0.42,
              ux = (vx / m) * L,
              uy = (vy / m) * L;
            ctx.beginPath();
            ctx.moveTo(px - ux, py - uy);
            ctx.lineTo(px + ux, py + uy);
            ctx.stroke();
            R.arrowHead(ctx, px + ux, py + uy, Math.atan2(uy, ux), 3.2);
          }
      }
      // nullclines + fixed points (cached on a key)
      const key = [
        S.n.props.eqs,
        S.P.join(),
        g.join(),
        ix,
        iy,
        vars.length > 2 ? base.map(v => v.toFixed(1)).join() : ''
      ].join('|');
      if (key !== rt.key) {
        rt.key = key;
        const G = 64,
          gx = new Float32Array(G * G),
          gy = new Float32Array(G * G);
        for (let j = 0; j < G; j++)
          for (let i = 0; i < G; i++) {
            const v = F(at(g[0] + (i / (G - 1)) * (g[1] - g[0]), g[3] - (j / (G - 1)) * (g[3] - g[2])));
            gx[j * G + i] = v[ix];
            gy[j * G + i] = v[iy];
          }
        rt.nc = { G, gx, gy };
        rt.fp = fixedPoints(S, F, g, ix, iy, at);
      }
      if (p.nullclines && rt.nc) {
        const { G, gx, gy } = rt.nc,
          fx = i => A.m.l + (i / (G - 1)) * A.pw,
          fy = j => A.m.t + (j / (G - 1)) * A.ph;
        ctx.lineWidth = 1.6;
        R.contour(ctx, gx, G, G, 0, fx, fy);
        ctx.setLineDash([5, 3]);
        R.contour(ctx, gy, G, G, 0, fx, fy);
        ctx.setLineDash([]);
      }
      // seeded trajectories
      ctx.lineWidth = 1;
      for (const sd of rt.seeds) {
        if (S.discrete) {
          for (const q of sd.pts) ctx.fillRect(A.X(q[ix]) - 0.6, A.Y(q[iy]) - 0.6, 1.2, 1.2);
        } else
          R.poly(
            ctx,
            sd.pts.map(q => q[ix]),
            sd.pts.map(q => q[iy]),
            A.X,
            A.Y
          );
        const q = sd.pts[0];
        if (q) {
          ctx.beginPath();
          ctx.arc(A.X(q[ix]), A.Y(q[iy]), 2.5, 0, 7);
          ctx.stroke();
        }
      }
      // live trail of the system
      const T = Math.max(10, +p.trail | 0),
        k0 = Math.max(0, X.length - T);
      ctx.lineWidth = 1.4;
      if (S.discrete) for (let k = k0; k < X.length; k++) ctx.fillRect(A.X(X[k]) - 0.8, A.Y(Y[k]) - 0.8, 1.6, 1.6);
      else R.poly(ctx, X.slice(k0), Y.slice(k0), A.X, A.Y);
      ctx.beginPath();
      ctx.arc(A.X(S.rt.x[ix]), A.Y(S.rt.x[iy]), 4.5, 0, 7);
      ctx.fillStyle = '#000';
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.strokeStyle = '#000';
      // fixed points
      if (p.fixed)
        for (const q of rt.fp) {
          const px = A.X(q.x[ix]),
            py = A.Y(q.x[iy]);
          ctx.lineWidth = 1.4;
          ctx.fillStyle = '#fff';
          ctx.beginPath();
          ctx.arc(px, py, 5, 0, 7);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#000';
          if (q.cls.startsWith('stable')) {
            ctx.beginPath();
            ctx.arc(px, py, 5, 0, 7);
            ctx.fill();
          } else if (q.cls === 'saddle') {
            ctx.beginPath();
            ctx.arc(px, py, 5, Math.PI / 2, Math.PI * 1.5);
            ctx.fill();
          } else if (q.cls === 'center') {
            ctx.beginPath();
            ctx.arc(px, py, 1.6, 0, 7);
            ctx.fill();
          }
          R.text(ctx, q.cls, px + 8, py - 6, 7.5);
        }
      ctx.restore();
      ctx.font = R.font(8);
      R.text(
        ctx,
        R.clipText(
          ctx,
          `${p.nullclines ? '— ' + vars[ix] + '̇=0  - - ' + vars[iy] + '̇=0   ' : ''}● stable  ○ unstable  ◐ saddle   click: trajectory · ⇧click: set state`,
          w - 12
        ),
        6,
        h - 4,
        8
      );
    },
    press(n, x, y) {
      const rt = E.getRt(n),
        A = rt.A,
        S = firstSys(n);
      if (!A || !S || y < TB) return false;
      const by = y - TB;
      if (x < A.m.l || x > A.m.l + A.pw || by < A.m.t || by > A.m.t + A.ph) return false;
      const g = rt.g,
        dx = g[0] + ((x - A.m.l) / A.pw) * (g[1] - g[0]),
        dy = g[3] - ((by - A.m.t) / A.ph) * (g[3] - g[2]);
      if (E.ui.mods.shift) {
        const s = S.rt.x.slice();
        s[rt.ix] = dx;
        s[rt.iy] = dy;
        E.sd.put(S.n, s);
        E.dyn.log(S.rt);
        return 'done';
      }
      const s = S.rt.x.slice();
      s[rt.ix] = dx;
      s[rt.iy] = dy;
      rt.seeds.push({ x: s, pts: [s.slice()] });
      if (rt.seeds.length > 16) rt.seeds.shift();
      return 'done';
    },
    actions: [
      {
        label: 'CLEAR SEEDS',
        fn: n => {
          E.getRt(n).seeds = [];
        }
      },
      {
        label: 'FIT RANGE',
        fn: n => {
          const rt = E.getRt(n);
          rt.rng = null;
          rt.rngFor = '';
          n.props.range = 'auto';
          E.ui.refresh();
        }
      },
      {
        label: 'SEED GRID',
        fn: n => {
          const rt = E.getRt(n),
            S = firstSys(n);
          if (!S || !rt.g) return;
          const g = rt.g;
          rt.seeds = [];
          for (let j = 0; j < 4; j++)
            for (let i = 0; i < 4; i++) {
              const s = S.rt.x.slice();
              s[rt.ix] = g[0] + ((i + 0.5) / 4) * (g[1] - g[0]);
              s[rt.iy] = g[2] + ((j + 0.5) / 4) * (g[3] - g[2]);
              rt.seeds.push({ x: s, pts: [s.slice()] });
            }
        }
      }
    ]
  });
  function fixedPoints(S, F, g, ix, iy, at) {
    const out = [],
      n = S.rt.x.length,
      sx = g[1] - g[0],
      sy = g[3] - g[2];
    for (let j = 0; j < 7; j++)
      for (let i = 0; i < 7; i++) {
        let x = at(g[0] + ((i + 0.5) / 7) * sx, g[2] + ((j + 0.5) / 7) * sy),
          ok = false;
        for (let it = 0; it < 40; it++) {
          const f = F(x);
          if (f.some(v => !Number.isFinite(v))) break;
          if (Math.hypot(...f) < 1e-10) {
            ok = true;
            break;
          }
          const Jf = E.jac((s, P, t) => F(s), x, S.P, 0),
            dx = E.solve(
              Jf,
              f.map(v => -v)
            );
          if (!dx) break;
          x = x.map((v, k) => v + dx[k]);
        }
        if (!ok) continue;
        if (
          x[ix] < g[0] - sx * 0.02 ||
          x[ix] > g[1] + sx * 0.02 ||
          x[iy] < g[2] - sy * 0.02 ||
          x[iy] > g[3] + sy * 0.02
        )
          continue;
        if (out.some(q => Math.abs(q.x[ix] - x[ix]) < sx * 1e-3 && Math.abs(q.x[iy] - x[iy]) < sy * 1e-3)) continue;
        let cls;
        if (S.discrete) {
          const ev = E.eig(E.jac(S.f, x, S.P, 0)).map(e => Math.hypot(e[0], e[1]));
          const a = ev.filter(m => m < 1 - 1e-9).length,
            b = ev.filter(m => m > 1 + 1e-9).length;
          cls = a && b ? 'saddle' : b ? 'unstable' : a ? 'stable' : 'neutral';
        } else cls = E.classify(E.eig(E.jac(S.f, x, S.P, 0)));
        out.push({ x, cls });
        if (out.length > 24) return out;
      }
    return out;
  }

  // ================= BIFURCATION =================
  E.variant('graph', 'bifur', {
    label: 'Bifurcation',
    group: 'VIEWS',
    w: 380,
    h: 280,
    sink: true,
    key: 'b',
    help: 'Sweeps one parameter: long-run values of a variable (maps: iterates; ODEs: local maxima). Lyapunov exponent strip for 1-D maps. Click to set the parameter on the source.',
    accepts: s => DYN.has(s.type),
    title: n => srcTitle('BIFURCATION', n),
    props: {
      param: { def: '', kind: 'text', label: 'parameter (blank = first)' },
      lo: { def: '', kind: 'text', label: 'from (blank = slider min)' },
      hi: { def: '', kind: 'text', label: 'to (blank = slider max)' },
      var: { def: '', kind: 'text', label: 'variable' },
      cols: { def: 300, kind: 'num', label: 'columns' },
      transient: { def: 0, kind: 'num', label: 'transient (0 = auto)' },
      keep: { def: 0, kind: 'num', label: 'recorded (0 = auto)' },
      lyap: { def: true, kind: 'bool', label: 'Lyapunov strip' }
    },
    init: () => ({ cols: [], lyap: [], i: 0, key: '' }),
    setup(n, rt, S) {
      const p = n.props,
        pi = Math.max(
          0,
          S.rt.params.findIndex(q => q.name === (p.param || S.rt.params[0]?.name))
        );
      const prm = S.rt.params[pi];
      if (!prm) return null;
      const lo = p.lo !== '' ? E.evalConst(p.lo) : prm.lo,
        hi = p.hi !== '' ? E.evalConst(p.hi) : prm.hi;
      const vi = Math.max(0, S.vars.indexOf(p.var || S.vars[0]));
      const others = S.P.filter((v, i) => i !== pi).join();
      const key = [S.n.id, S.n.props.eqs, others, pi, lo, hi, vi, p.cols, p.transient, p.keep, S.n.props.dt].join('|');
      return { pi, lo, hi, vi, key, prm };
    },
    tick(n, rt) {
      const S = firstSys(n);
      if (!S) return;
      const c = E.kinds.bifur.setup(n, rt, S);
      if (!c) return;
      if (c.key !== rt.key) {
        Object.assign(rt, { cols: [], lyap: [], i: 0, key: c.key, x: S.rt.x0.slice(), ylo: Infinity, yhi: -Infinity });
      }
      // 8 ms of columns a frame in the app; a fixed 6 a frame headless (E.fixedBudget), so two runs give the same picture
      rt.c = c;
      const N = Math.max(10, Math.min(1200, n.props.cols | 0)),
        t0 = performance.now(),
        i0 = rt.i;
      while (rt.i < N && (E.fixedBudget ? rt.i - i0 < 6 : performance.now() - t0 < 8)) {
        const r = c.lo + ((c.hi - c.lo) * rt.i) / (N - 1),
          P = S.P.slice();
        P[c.pi] = r;
        let x = rt.x.slice(),
          pts = [],
          ly = 0,
          bad = false;
        if (S.discrete) {
          const tr = n.props.transient || 400,
            kp = n.props.keep || 150,
            d1 = S.vars.length === 1;
          for (let k = 0; k < tr + kp; k++) {
            if (d1 && k >= tr) {
              const hh = 1e-7,
                a = S.f([x[0] + hh], P, 0)[0],
                b = S.f([x[0] - hh], P, 0)[0];
              ly += Math.log(Math.abs((a - b) / (2 * hh)) || 1e-300);
            }
            x = S.f(x, P, k);
            if (x.some(v => !Number.isFinite(v) || Math.abs(v) > 1e9)) {
              bad = true;
              break;
            }
            if (k >= tr) pts.push(x[c.vi]);
          }
          rt.lyap[rt.i] = d1 && !bad ? ly / kp : NaN;
        } else {
          const h = +S.n.props.dt || 0.01,
            tr = n.props.transient || 40,
            kp = n.props.keep || 60,
            steps = Math.min(40000, ((tr + kp) / h) | 0),
            trs = (tr / h) | 0;
          let y0 = x[c.vi],
            y1 = y0;
          for (let k = 0; k < steps; k++) {
            x = E.rk4(S.f, x, P, 0, h);
            if (x.some(v => !Number.isFinite(v) || Math.abs(v) > 1e9)) {
              bad = true;
              break;
            }
            const y2 = x[c.vi];
            if (k > trs && y1 > y0 && y1 >= y2) pts.push(y1);
            y0 = y1;
            y1 = y2;
          }
          if (!pts.length && !bad) pts.push(x[c.vi]);
        }
        if (bad) x = S.rt.x0.slice();
        else rt.x = x;
        if (pts.length > 400) pts = pts.slice(-400);
        for (const v of pts) {
          if (v < rt.ylo) rt.ylo = v;
          if (v > rt.yhi) rt.yhi = v;
        }
        rt.cols[rt.i++] = { r, pts };
      }
    },
    badge: (n, rt) => (rt.c ? `${rt.i}/${n.props.cols}` : ''),
    draw(ctx, n, rt, w, h) {
      const S = firstSys(n);
      if (!S) return hint(ctx, w, h, 'link a MAP or ODE here');
      const c = rt.c;
      if (!c) return hint(ctx, w, h, 'source has no parameters');
      const showL = n.props.lyap && S.discrete && S.vars.length === 1,
        lh = showL ? Math.max(50, h * 0.26) : 0;
      const yr = Number.isFinite(rt.ylo) ? R.range([[rt.ylo, rt.yhi]], 0.04) : [0, 1];
      ctx.save();
      ctx.translate(0, 0);
      const A = R.axes(ctx, w, h - lh, [c.lo, c.hi], yr, { xl: c.prm.name, yl: S.vars[c.vi], b: showL ? 14 : 20 });
      rt.A = A;
      ctx.save();
      ctx.beginPath();
      ctx.rect(A.m.l, A.m.t, A.pw, A.ph);
      ctx.clip();
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      for (const col of rt.cols)
        if (col) {
          const px = A.X(col.r);
          for (const v of col.pts) ctx.fillRect(px - 0.5, A.Y(v) - 0.5, 1, 1);
        }
      const cur = S.P[c.pi];
      ctx.strokeStyle = '#000';
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(A.X(cur), A.m.t);
      ctx.lineTo(A.X(cur), A.m.t + A.ph);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      R.text(ctx, `${c.prm.name}=${E.fmt(cur)}`, A.X(cur) + 3, A.m.t + 10, 8, { w: 700 });
      if (showL) {
        ctx.translate(0, h - lh);
        const ls = rt.lyap.filter(Number.isFinite),
          lr = R.range([ls.length ? ls : [-1, 1], [0]], 0.05),
          B = R.axes(ctx, w, lh, [c.lo, c.hi], [Math.max(lr[0], -4), lr[1]], { yl: 'λ', t: 4, b: 18 });
        ctx.save();
        ctx.beginPath();
        ctx.rect(B.m.l, B.m.t, B.pw, B.ph);
        ctx.clip();
        ctx.setLineDash([2, 2]);
        ctx.beginPath();
        ctx.moveTo(B.m.l, B.Y(0));
        ctx.lineTo(B.m.l + B.pw, B.Y(0));
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.lineWidth = 1;
        R.poly(
          ctx,
          rt.cols.map(q => q && q.r),
          rt.lyap,
          B.X,
          B.Y
        );
        // shade chaotic columns
        ctx.fillStyle = R.dither[5];
        rt.cols.forEach((q, i) => {
          if (q && rt.lyap[i] > 0) ctx.fillRect(B.X(q.r) - 0.6, B.Y(rt.lyap[i]), 1.2, B.Y(0) - B.Y(rt.lyap[i]));
        });
        ctx.restore();
      }
      ctx.restore();
    },
    press(n, x, y) {
      const rt = E.getRt(n),
        A = rt.A,
        S = firstSys(n),
        c = rt.c;
      if (!A || !S || !c || y < TB) return false;
      if (x < A.m.l || x > A.m.l + A.pw) return false;
      const r = c.lo + ((x - A.m.l) / A.pw) * (c.hi - c.lo),
        ps = S.rt.params.map(q => Object.assign({}, q));
      ps[c.pi].v = +r.toPrecision(5);
      S.n.props.params = E.writeParams(ps);
      E.touch();
      E.ui.refresh();
      return 'drag';
    },
    drag(n, x, y) {
      E.kinds.bifur.press(n, x, Math.max(y, TB + 1));
    },
    actions: [
      {
        label: 'RECOMPUTE',
        fn: n => {
          E.getRt(n).key = '';
        }
      }
    ]
  });

  // ================= COBWEB =================
  E.variant('graph', 'cobweb', {
    label: 'Cobweb',
    group: 'VIEWS',
    w: 280,
    h: 280,
    sink: true,
    key: 'w',
    help: 'Graphical iteration of a 1-D map: y = fᵏ(x), the diagonal y = x, and the staircase of recent iterates. Fixed points: ● |f′| < 1 stable, ○ unstable. Click sets x₀.',
    accepts: s => s.type === 'map',
    title: n => srcTitle('COBWEB', n),
    props: {
      k: { def: 1, kind: 'num', label: 'iterate fᵏ' },
      steps: { def: 40, kind: 'num', label: 'cobweb steps' },
      range: { def: 'auto', kind: 'text', label: 'x range (auto or lo, hi)' }
    },
    draw(ctx, n, rt, w, h) {
      const S = firstSys(n);
      if (!S) return hint(ctx, w, h, 'link a MAP here');
      const H = S.rt.hist[0].y,
        k = Math.max(1, Math.min(8, n.props.k | 0)),
        base = S.rt.x.slice();
      const fk = x => {
        let s = base.slice();
        s[0] = x;
        for (let i = 0; i < k; i++) s = S.f(s, S.P, 0);
        return s[0];
      };
      let g = parseRange(n.props.range, 2);
      if (!g) {
        const r0 = R.range([H.slice(-500), [S.rt.x0[0]]], 0.15);
        g = [Math.min(r0[0], 0), Math.max(r0[1], 1)];
        if (Math.abs(r0[1] - r0[0]) > 5) g = r0;
      }
      const A = R.axes(ctx, w, h, g, g, { xl: 'xₙ', yl: 'xₙ₊' + k });
      rt.A = A;
      rt.g = g;
      ctx.save();
      ctx.beginPath();
      ctx.rect(A.m.l, A.m.t, A.pw, A.ph);
      ctx.clip();
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(A.X(g[0]), A.Y(g[0]));
      ctx.lineTo(A.X(g[1]), A.Y(g[1]));
      ctx.stroke();
      ctx.setLineDash([]);
      const xs = [],
        ys = [];
      for (let i = 0; i <= 400; i++) {
        const x = g[0] + ((g[1] - g[0]) * i) / 400;
        xs.push(x);
        ys.push(fk(x));
      }
      ctx.lineWidth = 1.8;
      R.poly(ctx, xs, ys, A.X, A.Y);
      // staircase
      const m = Math.max(2, Math.min(400, n.props.steps | 0)),
        tail = H.slice(-(m * k + 1)),
        it = [];
      for (let i = 0; i < tail.length; i += k) it.push(tail[i]);
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      for (let i = 0; i + 1 < it.length; i++) {
        const a = it[i],
          b = it[i + 1];
        if (!i) ctx.moveTo(A.X(a), A.Y(a));
        ctx.lineTo(A.X(a), A.Y(b));
        ctx.lineTo(A.X(b), A.Y(b));
      }
      ctx.stroke();
      // fixed points of f^k
      for (let i = 0; i < 400; i++) {
        const a = ys[i] - xs[i],
          b = ys[i + 1] - xs[i + 1];
        if (!(Number.isFinite(a) && Number.isFinite(b)) || a > 0 === b > 0) continue;
        const x = xs[i] - (a * (xs[i + 1] - xs[i])) / (b - a),
          d = (fk(x + 1e-6) - fk(x - 1e-6)) / 2e-6,
          st = Math.abs(d) < 1;
        ctx.beginPath();
        ctx.arc(A.X(x), A.Y(x), 4.5, 0, 7);
        ctx.fillStyle = st ? '#000' : '#fff';
        ctx.fill();
        ctx.lineWidth = 1.3;
        ctx.stroke();
        R.text(ctx, `x*=${E.fmt(x)}  f′=${E.fmt(d)}`, A.X(x) + 7, A.Y(x) + 12, 7.5);
      }
      ctx.restore();
    },
    press(n, x, y) {
      const rt = E.getRt(n),
        A = rt.A,
        S = firstSys(n);
      if (!A || !S || y < TB) return false;
      const v = rt.g[0] + ((x - A.m.l) / A.pw) * (rt.g[1] - rt.g[0]);
      setState(S.n, 0, v);
      return 'done';
    }
  });

  // ================= HISTOGRAM / DISTRIBUTION =================
  E.variant('graph', 'hist', {
    label: 'Histogram',
    group: 'VIEWS',
    w: 300,
    h: 230,
    sink: true,
    key: 'd',
    help: 'Distribution of samples (degrees, avalanche sizes) or of a series. log-log bins and CCDF fit a power-law slope: heavy tails mark scale-free / critical systems.',
    accepts: s => !!(E.type(s).samples || E.type(s).series),
    title: n => srcTitle('DISTRIBUTION', n),
    props: {
      scale: { def: 'loglog', kind: 'sel', opts: ['linear', 'loglog', 'ccdf'] },
      bins: { def: 30, kind: 'num' },
      last: { def: 3000, kind: 'num', label: 'series: last N values' }
    },
    data(n) {
      const s = E.inputs(n)[0];
      if (!s) return null;
      const t = E.type(s);
      if (t.samples)
        return {
          v: t.samples(s).filter(Number.isFinite),
          name: (typeof t.sampleName === 'function' ? t.sampleName(s) : t.sampleName) || 'value'
        };
      const q = t.series(s)[0];
      return q ? { v: q.y.slice(-Math.max(10, n.props.last | 0)).filter(Number.isFinite), name: q.name } : null;
    },
    draw(ctx, n, rt, w, h) {
      const d = E.kinds.hist.data(n);
      if (!d || d.v.length < 3)
        return hint(ctx, w, h, d ? 'waiting for samples… (press ▶)' : 'link NETWORK, AUTOMATON or any series');
      const v = d.v,
        sc = n.props.scale,
        B = Math.max(4, Math.min(200, n.props.bins | 0)),
        N = v.length;
      let lo = Infinity,
        hi = -Infinity;
      for (const x of v) {
        if (x < lo) lo = x;
        if (x > hi) hi = x;
      }
      const fit = (xs, ys) => {
        const P = xs
          .map((x, i) => [Math.log10(x), Math.log10(ys[i])])
          .filter(p => Number.isFinite(p[0]) && Number.isFinite(p[1]));
        if (P.length < 3) return null;
        const mx = P.reduce((a, p) => a + p[0], 0) / P.length,
          my = P.reduce((a, p) => a + p[1], 0) / P.length;
        let sxy = 0,
          sxx = 0;
        for (const p of P) {
          sxy += (p[0] - mx) * (p[1] - my);
          sxx += (p[0] - mx) ** 2;
        }
        const b = sxy / sxx;
        return { b, a: my - b * mx };
      };
      let info = `N=${N}  mean=${E.fmt(v.reduce((a, b) => a + b, 0) / N)}  max=${E.fmt(hi)}`;
      if (sc === 'linear') {
        const bw = (hi - lo) / B || 1,
          c = new Array(B).fill(0);
        for (const x of v) c[Math.min(B - 1, ((x - lo) / bw) | 0)]++;
        rt.out = [
          [d.name + '_bin_lo', d.name + '_bin_hi', 'count'],
          ...c.map((k, i) => [lo + i * bw, lo + (i + 1) * bw, k])
        ];
        const A = R.axes(
          ctx,
          w,
          h,
          R.settle(rt, 'x', [lo, hi + (hi === lo ? 1 : 0)]),
          R.settle(rt, 'y', [0, Math.max(...c) * 1.08]),
          { xl: d.name, yl: 'count', b: 30 }
        );
        for (let i = 0; i < B; i++) {
          const x0 = A.X(lo + i * bw),
            x1 = A.X(lo + (i + 1) * bw),
            y = A.Y(c[i]);
          R.ditherFill(ctx, x0, y, x1 - x0, A.Y(0) - y, 0.4);
          ctx.lineWidth = 0.8;
          ctx.strokeRect(x0, y, x1 - x0, A.Y(0) - y);
        }
      } else {
        const pos = v.filter(x => x > 0);
        if (pos.length < 3) return hint(ctx, w, h, 'log scale needs positive values');
        let xs = [],
          ys = [];
        if (sc === 'loglog') {
          const l0 = Math.log10(Math.min(...pos)),
            l1 = Math.log10(Math.max(...pos)) + 1e-9,
            c = new Array(B).fill(0);
          for (const x of pos) c[Math.min(B - 1, (((Math.log10(x) - l0) / (l1 - l0)) * B) | 0)]++;
          for (let i = 0; i < B; i++)
            if (c[i]) {
              const a = Math.pow(10, l0 + ((l1 - l0) * i) / B),
                b = Math.pow(10, l0 + ((l1 - l0) * (i + 1)) / B);
              xs.push(Math.sqrt(a * b));
              ys.push(c[i] / (pos.length * (b - a)));
            }
        } else {
          const s = pos.slice().sort((a, b) => a - b),
            step = Math.max(1, (s.length / 400) | 0);
          for (let i = 0; i < s.length; i += step) {
            xs.push(s[i]);
            ys.push(1 - i / s.length);
          }
        }
        rt.out = [[d.name, sc === 'ccdf' ? 'P(X>=x)' : 'p(x)'], ...xs.map((x, i) => [x, ys[i]])];
        const A = R.axes(
          ctx,
          w,
          h,
          R.settle(
            rt,
            sc + 'x',
            R.range([xs], 0).map((q, i) => (i ? q * 1.5 : q / 1.5)),
            true
          ),
          R.settle(
            rt,
            sc + 'y',
            R.range([ys], 0).map((q, i) => (i ? q * 2 : q / 2)),
            true
          ),
          { logx: true, logy: true, xl: d.name, yl: sc === 'ccdf' ? 'P(X ≥ x)' : 'p(x)', b: 30 }
        );
        ctx.save();
        ctx.beginPath();
        ctx.rect(A.m.l, A.m.t, A.pw, A.ph);
        ctx.clip();
        for (let i = 0; i < xs.length; i++) {
          if (sc === 'loglog') {
            ctx.fillStyle = '#fff';
            ctx.fillRect(A.X(xs[i]) - 3, A.Y(ys[i]) - 3, 6, 6);
            ctx.lineWidth = 1.1;
            ctx.strokeRect(A.X(xs[i]) - 3, A.Y(ys[i]) - 3, 6, 6);
          }
        }
        if (sc === 'ccdf') {
          ctx.lineWidth = 1.4;
          R.poly(ctx, xs, ys, A.X, A.Y);
        }
        const k = sc === 'ccdf' ? Math.floor(xs.length * 0.3) : 1,
          F = fit(xs.slice(k), ys.slice(k));
        if (F) {
          const x0 = xs[k],
            x1 = xs[xs.length - 1];
          ctx.setLineDash([6, 3]);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(A.X(x0), A.Y(Math.pow(10, F.a + F.b * Math.log10(x0))));
          ctx.lineTo(A.X(x1), A.Y(Math.pow(10, F.a + F.b * Math.log10(x1))));
          ctx.stroke();
          ctx.setLineDash([]);
          info += `   slope ${sc === 'ccdf' ? '(tail) ' : ''}= ${E.fmt(F.b)}${sc === 'ccdf' ? '  ⇒ α≈' + E.fmt(1 - F.b) : ''}`;
        }
        ctx.restore();
      }
      ctx.font = R.font(8);
      R.text(ctx, R.clipText(ctx, info, w - 12), 6, h - 4, 8, { w: 700 });
    }
  });

  // ================= POTENTIAL (1-D gradient systems) =================
  E.variant('graph', 'potential', {
    label: 'Potential well',
    group: 'VIEWS',
    w: 300,
    h: 240,
    sink: true,
    key: 'u',
    help: 'For ẋ = f(x): V(x) = −∫f dx. Minima are stable states, maxima tipping points. The ball is the live state; the phase line below shows the flow direction. Click to drop the ball.',
    accepts: s => s.type === 'ode',
    title: n => srcTitle('POTENTIAL', n),
    props: {
      var: { def: '', kind: 'text', label: 'variable' },
      range: { def: '-2, 2', kind: 'text', label: 'x range (lo, hi)' }
    },
    draw(ctx, n, rt, w, h) {
      const S = firstSys(n);
      if (!S) return hint(ctx, w, h, 'link an ODE (1-D works best)');
      const vi = Math.max(0, S.vars.indexOf(n.props.var || S.vars[0])),
        g = parseRange(n.props.range, 2) || [-2, 2],
        base = S.rt.x.slice();
      const f = x => {
        const s = base.slice();
        s[vi] = x;
        return S.f(s, S.P, S.rt.t)[vi];
      };
      const M = 300,
        xs = [],
        fs = [],
        V = [0];
      for (let i = 0; i <= M; i++) {
        const x = g[0] + ((g[1] - g[0]) * i) / M;
        xs.push(x);
        fs.push(f(x));
      }
      for (let i = 1; i <= M; i++) V.push(V[i - 1] - ((fs[i] + fs[i - 1]) / 2) * (xs[i] - xs[i - 1]));
      const lh = 26,
        A = R.axes(ctx, w, h - lh, g, R.range([V], 0.12), { xl: S.vars[vi], yl: 'V', b: 16 });
      rt.A = A;
      rt.g = g;
      rt.vi = vi;
      rt.out = [[S.vars[vi], 'f', 'V'], ...xs.map((x, i) => [x, fs[i], V[i]])];
      ctx.save();
      ctx.beginPath();
      ctx.rect(A.m.l, A.m.t, A.pw, A.ph);
      ctx.clip();
      ctx.lineWidth = 2;
      R.poly(ctx, xs, V, A.X, A.Y);
      const x = base[vi],
        k = Math.max(0, Math.min(M, Math.round(((x - g[0]) / (g[1] - g[0])) * M)));
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.arc(A.X(x), A.Y(V[k]) - 7, 7, 0, 7);
      ctx.fill();
      ctx.restore();
      // phase line
      const py = h - 10;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(A.m.l, py);
      ctx.lineTo(A.m.l + A.pw, py);
      ctx.stroke();
      for (let i = 0; i < M; i++) {
        if (fs[i] > 0 !== fs[i + 1] > 0) {
          const st = fs[i] > 0;
          ctx.beginPath();
          ctx.arc(A.X(xs[i]), py, 4, 0, 7);
          ctx.fillStyle = st ? '#000' : '#fff';
          ctx.fill();
          ctx.stroke();
        }
        if (i % 30 === 15 && Math.abs(fs[i]) > 1e-9)
          R.arrowHead(ctx, A.X(xs[i]) + (fs[i] > 0 ? 5 : -5), py, fs[i] > 0 ? 0 : Math.PI, 7);
      }
      R.text(ctx, 'phase line', A.m.l - 4, py + 3, 7, { a: 'right' });
    },
    press(n, x, y) {
      const rt = E.getRt(n),
        A = rt.A,
        S = firstSys(n);
      if (!A || !S || y < TB) return false;
      setState(S.n, rt.vi, rt.g[0] + ((x - A.m.l) / A.pw) * (rt.g[1] - rt.g[0]));
      return 'done';
    }
  });

  // ================= SPECTRUM =================
  const fft = (re, im) => {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let b = n >> 1;
      for (; j & b; b >>= 1) j ^= b;
      j ^= b;
      if (i < j) {
        [re[i], re[j]] = [re[j], re[i]];
        [im[i], im[j]] = [im[j], im[i]];
      }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const a = (-2 * Math.PI) / len,
        wr = Math.cos(a),
        wi = Math.sin(a);
      for (let i = 0; i < n; i += len) {
        let cr = 1,
          ci = 0;
        for (let k = 0; k < len / 2; k++) {
          const ur = re[i + k],
            ui = im[i + k],
            vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci,
            vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
          re[i + k] = ur + vr;
          im[i + k] = ui + vi;
          re[i + k + len / 2] = ur - vr;
          im[i + k + len / 2] = ui - vi;
          const t = cr * wr - ci * wi;
          ci = cr * wi + ci * wr;
          cr = t;
        }
      }
    }
  };
  E.variant('graph', 'spectrum', {
    label: 'Power spectrum',
    group: 'VIEWS',
    w: 300,
    h: 210,
    sink: true,
    key: 'q',
    help: 'Power spectrum |X(f)|² of the last N samples (Hann window). Sharp peaks = periodic, broadband = chaos or noise, 1/f slopes = long memory.',
    accepts: s => !!E.type(s).series,
    title: n => srcTitle('SPECTRUM', n),
    props: {
      var: { def: '', kind: 'text', label: 'series (blank = first)' },
      N: { def: 1024, kind: 'sel', opts: [256, 512, 1024, 2048] },
      logf: { def: false, kind: 'bool', label: 'log frequency' }
    },
    init: () => ({ k: 0 }),
    draw(ctx, n, rt, w, h) {
      const all = allSeries(n),
        s = all.find(q => q.name === n.props.var || q.name.endsWith('.' + n.props.var)) || all[0];
      if (!s) return hint(ctx, w, h, 'link a source with series');
      const N = +n.props.N || 1024;
      if (s.y.length < 32) return hint(ctx, w, h, 'collecting samples…');
      if (rt.k++ % 10 === 0 || !rt.P) {
        const M = Math.min(N, 1 << Math.floor(Math.log2(s.y.length))),
          y = s.y.slice(-M),
          t = s.t.slice(-M),
          mu = y.reduce((a, b) => a + b, 0) / M;
        const re = y.map((v, i) => (v - mu) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (M - 1)))),
          im = new Array(M).fill(0);
        fft(re, im);
        const dt = (t[M - 1] - t[0]) / (M - 1) || 1;
        rt.P = [];
        rt.F = [];
        for (let k = 1; k < M / 2; k++) {
          rt.F.push(k / (M * dt));
          rt.P.push(Math.max(1e-20, (re[k] ** 2 + im[k] ** 2) / M));
        }
        let b = 0;
        rt.P.forEach((p, i) => {
          if (p > rt.P[b]) b = i;
        });
        rt.peak = b;
        rt.M = M;
        rt.name = s.name;
      }
      const A = R.axes(
        ctx,
        w,
        h,
        R.range([rt.F], 0),
        R.settle(
          rt,
          'p',
          R.range([rt.P], 0).map((q, i) => (i ? q * 3 : q / 3)),
          true
        ),
        { logy: true, logx: n.props.logf, xl: 'f', yl: '|X|²', b: 30 }
      );
      ctx.save();
      ctx.beginPath();
      ctx.rect(A.m.l, A.m.t, A.pw, A.ph);
      ctx.clip();
      ctx.lineWidth = 1.1;
      R.poly(ctx, rt.F, rt.P, A.X, A.Y);
      const pf = rt.F[rt.peak],
        pp = rt.P[rt.peak];
      ctx.beginPath();
      ctx.arc(A.X(pf), A.Y(pp), 4, 0, 7);
      ctx.stroke();
      ctx.restore();
      ctx.font = R.font(8);
      R.text(
        ctx,
        R.clipText(ctx, `${rt.name} · N=${rt.M} · peak f=${E.fmt(pf)} (period ${E.fmt(1 / pf)})`, w - 12),
        6,
        h - 4,
        8,
        { w: 700 }
      );
    }
  });

  // ================= RECURRENCE PLOT =================
  E.variant('graph', 'recur', {
    label: 'Recurrence plot',
    group: 'VIEWS',
    w: 260,
    h: 280,
    sink: true,
    key: 'e',
    help: 'Recurrence plot Rᵢⱼ = 1 if ‖xᵢ − xⱼ‖ < ε. Diagonal lines = determinism / periodicity, isolated dots = noise, blocks = laminar states.',
    accepts: s => !!E.type(s).series,
    title: n => srcTitle('RECURRENCE', n),
    props: {
      N: { def: 200, kind: 'num', label: 'last N samples' },
      eps: { def: 0.1, kind: 'num', min: 0.005, max: 0.5, live: true, label: 'ε (fraction of range)' },
      every: { def: 1, kind: 'num', label: 'use every k-th sample' }
    },
    init: () => ({ k: 0, cv: document.createElement('canvas') }),
    draw(ctx, n, rt, w, h) {
      const S = allSeries(n).slice(0, 3);
      if (!S.length || S[0].y.length < 20) return hint(ctx, w, h, 'link a source with series');
      if (rt.k++ % 6 === 0 || !rt.img) {
        const N = Math.max(20, Math.min(400, n.props.N | 0)),
          ev = Math.max(1, n.props.every | 0);
        const pts = S.map((s, si) => {
          const y = s.y.slice(-N * ev).filter((_, i) => i % ev === 0),
            r = R.settle(rt, 'r' + si, R.range([y], 0));
          return y.map(v => (v - r[0]) / (r[1] - r[0] || 1));
        });
        const M = Math.min(...pts.map(p => p.length)),
          e2 = (+n.props.eps) ** 2 * S.length,
          vals = new Float32Array(M * M);
        let rr = 0;
        for (let i = 0; i < M; i++)
          for (let j = 0; j < M; j++) {
            let d = 0;
            for (const p of pts) d += (p[i] - p[j]) ** 2;
            const on = d < e2 ? 1 : 0;
            vals[(M - 1 - j) * M + i] = on;
            rr += on;
          }
        rt.img = R.grayImage(vals, M, M, rt.cv, true);
        rt.M = M;
        rt.vals = vals;
        rt.rr = rr / (M * M);
      }
      const s = Math.min(w - 12, h - 24),
        ox = (w - s) / 2;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(rt.img, ox, 4, s, s);
      ctx.imageSmoothingEnabled = true;
      ctx.lineWidth = 1;
      ctx.strokeRect(ox, 4, s, s);
      ctx.font = R.font(8);
      R.text(
        ctx,
        R.clipText(ctx, `${S.map(q => q.name).join(', ')} · N=${rt.M} · RR=${E.fmt(rt.rr)}`, w - 12),
        6,
        h - 5,
        8,
        { w: 700 }
      );
    }
  });

  // ---------- parameter sweep / ensemble over the stock-and-flow model ----------
  const sdNames = type => (E.sd.nodes || []).filter(n => n._nm && (!type || n.type === type)).map(n => n._nm);
  const METRIC = {
    final: y => y[y.length - 1],
    mean: y => y.reduce((a, b) => a + b, 0) / y.length,
    max: y => Math.max(...y),
    min: y => Math.min(...y),
    range: y => Math.max(...y) - Math.min(...y)
  };
  E.variant('graph', 'sweep', {
    label: 'Parameter sweep',
    group: 'VIEWS',
    w: 340,
    h: 230,
    noLinks: true,
    help: 'Reruns the stock-and-flow model from t = 0 for a range of one parameter and draws every run (trajectories) or one number per run (final, mean, max, min, range). Leave the parameter blank for a Monte Carlo ensemble: same parameters, a new noise seed each run.',
    props: {
      param: {
        def: '',
        kind: 'sel',
        label: 'parameter (blank = ensemble)',
        get opts() {
          return [''].concat(sdNames('param'));
        }
      },
      from: { def: 'min', kind: 'text', label: 'from (number or min)' },
      to: { def: 'max', kind: 'text', label: 'to (number or max)' },
      runs: { def: 12, kind: 'num', min: 2, max: 60 },
      T: { def: 40, kind: 'num', min: 0.1, label: 'run length T' },
      out: {
        def: '',
        kind: 'sel',
        label: 'watch',
        get opts() {
          return [''].concat(sdNames());
        }
      },
      show: { def: 'trajectories', kind: 'sel', opts: ['trajectories', 'final', 'mean', 'max', 'min', 'range'] },
      seeds: { def: 'same', kind: 'sel', opts: ['same', 'vary'], label: 'noise seeds per run' }
    },
    title: n =>
      'SWEEP · ' +
      (n.props.out || E.sd.stocks()[0]?._nm || '…') +
      (n.props.param ? ' vs ' + n.props.param : ' · ensemble'),
    setup(n) {
      E.sd.compile();
      const p = n.props,
        out = p.out || E.sd.stocks()[0]?._nm || sdNames()[0];
      if (!out) return null;
      const pn = p.param && E.sd.byName?.[p.param],
        runs = Math.max(2, Math.min(60, +p.runs | 0)),
        T = Math.max(0.1, +p.T || 40);
      const lim = (v, d) =>
        v === 'min'
          ? +pn.props.min
          : v === 'max'
            ? +pn.props.max
            : Number.isFinite(E.evalConst(v))
              ? E.evalConst(v)
              : d;
      const lo = pn ? lim(String(p.from).trim(), +pn.props.min) : 0,
        hi = pn ? lim(String(p.to).trim(), +pn.props.max) : 0;
      return { out, pn, runs, T, lo, hi, ens: !pn };
    },
    compute(n) {
      const S = this.setup(n);
      if (!S) return null;
      const t0 = performance.now(),
        R2 = { S, xs: [], runs: [] };
      for (let i = 0; i < S.runs; i++) {
        const x = S.ens ? i + 1 : S.lo + ((S.hi - S.lo) * i) / (S.runs - 1);
        const over = S.pn ? { [S.pn._nm]: x } : null,
          seed = S.ens || n.props.seeds === 'vary' ? i + 1 : 0;
        const r = E.sd.run(over, S.T, [S.out], seed)[S.out];
        R2.xs.push(x);
        R2.runs.push(r);
        if (!E.fixedBudget && performance.now() - t0 > 900) break; // keep the UI responsive
      }
      return R2;
    },
    series(n) {
      const r = E.getRt(n).res;
      if (!r || n.props.show === 'trajectories') return [];
      const f = METRIC[n.props.show];
      return [{ name: `${n.props.show}(${r.S.out})`, t: r.xs, y: r.runs.map(q => f(q.y.filter(Number.isFinite))) }];
    },
    draw(ctx, n, rt, w, h) {
      if (!(E.sd.nodes || []).some(m => m.type === 'stock'))
        return hint(ctx, w, h, 'needs a stock-and-flow model on the canvas');
      const key = [E.version, JSON.stringify(n.props), E.sd.dt(), E.doc.sim.method].join('|'),
        now = performance.now();
      if (key !== rt.key) {
        if (rt.want !== key) {
          rt.want = key;
          rt.at = now;
        }
        if (now - rt.at > 250 || !rt.res) {
          rt.key = key;
          try {
            rt.res = this.compute(n);
            rt.err = null;
          } catch (e) {
            rt.err = String(e.message || e).slice(0, 80);
            rt.res = null;
          }
        }
      }
      const r = rt.res;
      if (!r || !r.runs.length) return hint(ctx, w, h, 'pick a parameter and a variable to watch');
      const S = r.S,
        pend = key !== rt.key;
      if (n.props.show === 'trajectories') {
        const xr = [0, S.T],
          yr = R.range(r.runs.map(q => q.y.filter(Number.isFinite)));
        const A = R.axes(ctx, w, h, xr, yr, { xl: 't' });
        ctx.save();
        ctx.beginPath();
        ctx.rect(A.m.l, A.m.t, A.pw, A.ph);
        ctx.clip();
        ctx.lineWidth = 1.1;
        r.runs.forEach((q, i) => {
          const f = r.runs.length > 1 ? i / (r.runs.length - 1) : 1;
          ctx.strokeStyle = R.ramp(f);
          R.poly(ctx, q.t, q.y, A.X, A.Y);
        });
        if (S.ens) {
          // ensemble mean
          const L = Math.min(...r.runs.map(q => q.y.length)),
            m = [];
          for (let k = 0; k < L; k++) m.push(r.runs.reduce((a, q) => a + q.y[k], 0) / r.runs.length);
          ctx.strokeStyle = '#000';
          ctx.lineWidth = 2.2;
          ctx.setLineDash([6, 3]);
          R.poly(ctx, r.runs[0].t.slice(0, L), m, A.X, A.Y);
        }
        ctx.restore();
        R.text(
          ctx,
          S.ens
            ? `${r.runs.length} runs · dashed = mean`
            : `${S.pn._nm} ${E.fmt(S.lo)} (light) → ${E.fmt(S.hi)} (dark)`,
          A.m.l + 4,
          A.m.t + 9,
          8
        );
      } else {
        const f = METRIC[n.props.show],
          ys = r.runs.map(q => f(q.y.filter(Number.isFinite)));
        const xr = S.ens ? [1, Math.max(2, r.xs.length)] : [Math.min(S.lo, S.hi), Math.max(S.lo, S.hi) || 1],
          yr = R.range([ys]);
        const A = R.axes(ctx, w, h, xr, yr, { xl: S.ens ? 'run' : S.pn._nm });
        ctx.save();
        ctx.beginPath();
        ctx.rect(A.m.l, A.m.t, A.pw, A.ph);
        ctx.clip();
        ctx.lineWidth = 1.3;
        if (!S.ens) R.poly(ctx, r.xs, ys, A.X, A.Y);
        ctx.fillStyle = '#000';
        r.xs.forEach((x, i) => {
          if (Number.isFinite(ys[i])) {
            ctx.beginPath();
            ctx.arc(A.X(x), A.Y(ys[i]), 2.2, 0, 7);
            ctx.fill();
          }
        });
        if (!S.ens) {
          const cur = +S.pn.props.value,
            X = A.X(cur);
          ctx.setLineDash([3, 3]);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(X, A.m.t);
          ctx.lineTo(X, A.m.t + A.ph);
          ctx.stroke();
          ctx.setLineDash([]);
          R.text(ctx, 'now', X + 3, A.m.t + 9, 7.5);
        }
        ctx.restore();
        R.text(ctx, `${n.props.show}(${S.out}) over t ∈ [0, ${E.fmt(S.T)}]`, A.m.l + 4, A.m.t + 9, 8);
      }
      if (pend) R.text(ctx, 'updating…', w - 8, h - 4, 7.5, { a: 'right', c: '#777' });
    },
    actions: [
      {
        label: 'RERUN',
        fn: n => {
          E.getRt(n).key = null;
        }
      },
      {
        label: 'CSV',
        fn: n => {
          const r = E.getRt(n).res;
          if (!r) return;
          const S = r.S,
            rows = [];
          if (n.props.show === 'trajectories') {
            rows.push('t,' + r.xs.map(x => (S.ens ? 'run' : S.pn._nm + '=') + E.fmt(x)).join(','));
            const L = Math.min(...r.runs.map(q => q.t.length));
            for (let k = 0; k < L; k++) rows.push(r.runs[0].t[k] + ',' + r.runs.map(q => q.y[k]).join(','));
          } else {
            const f = METRIC[n.props.show];
            rows.push((S.ens ? 'run' : S.pn._nm) + ',' + n.props.show + '_' + S.out);
            r.xs.forEach((x, i) => rows.push(x + ',' + f(r.runs[i].y.filter(Number.isFinite))));
          }
          E.io.download('eddy_sweep.csv', rows.join('\n'), 'text/csv');
        }
      }
    ]
  });
  // ---------- CSV for every view (ui adds the button for any type with csv) ----------
  const hdr = S => ['t', ...S.vars];
  const sysRows = S => {
    const H = S.rt.hist,
      L = Math.min(...H.map(q => q.t.length));
    const rows = [hdr(S)];
    for (let i = 0; i < L; i++) rows.push([H[0].t[i], ...H.map(q => q.y[i])]);
    return rows;
  };
  E.kinds.phase.csv = n => {
    const S = firstSys(n);
    if (S) return sysRows(S);
    const a = allSeries(n);
    if (a.length < 2) return null;
    const L = Math.min(a[0].y.length, a[1].y.length);
    return [[a[0].name, a[1].name], ...a[0].y.slice(-L).map((v, i) => [v, a[1].y.slice(-L)[i]])];
  };
  E.kinds.bifur.csv = n => {
    const rt = E.getRt(n);
    if (!rt.cols) return null;
    const rows = [['param', 'value', 'lyapunov']];
    rt.cols.forEach((c, i) => {
      if (c) for (const v of c.pts) rows.push([c.r, v, rt.lyap ? rt.lyap[i] : '']);
    });
    return rows;
  };
  E.kinds.hist.csv = n => E.getRt(n).out;
  E.kinds.potential.csv = n => E.getRt(n).out;
  E.kinds.spectrum.csv = n => {
    const rt = E.getRt(n);
    return rt.F ? [['f', 'power'], ...rt.F.map((f, i) => [f, rt.P[i]])] : null;
  };
  E.kinds.recur.csv = n => {
    const rt = E.getRt(n),
      M = rt.M;
    if (!rt.vals) return null;
    const rows = [['i', 'j']];
    for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) if (rt.vals[(M - 1 - j) * M + i]) rows.push([i, j]);
    return rows;
  };
  E.kinds.cobweb.csv = n => {
    const S = firstSys(n);
    return S ? sysRows(S) : null;
  };

  // ================= 3D PROJECTION =================
  // three series (or the first three variables of a system) drawn in perspective; drag to rotate
  E.variant('graph', 'proj3d', {
    label: '3D view',
    group: 'VIEWS',
    w: 320,
    h: 320,
    sink: true,
    help: "Perspective view of a trajectory in three variables. Drag to rotate, or let it spin. Near segments are dark and thick, far ones pale: depth is how you read a strange attractor's folds.",
    accepts: s => !!E.type(s).series,
    title: n => srcTitle('3D', n),
    props: {
      vars: { def: '', kind: 'text', label: 'x, y, z  (blank = first three)' },
      trail: { def: 3000, kind: 'num', label: 'points shown' },
      spin: { def: 12, kind: 'num', min: -90, max: 90, live: true, label: 'spin  °/s' },
      persp: { def: 0.35, kind: 'num', min: 0, max: 0.8, live: true, label: 'perspective' },
      box: { def: true, kind: 'bool', label: 'bounding box' }
    },
    init: () => ({ yaw: 0.7, pitch: 0.35, drag: null }),
    tick(n, rt, dt) {
      if (!rt.drag) rt.yaw += (((+n.props.spin || 0) * Math.PI) / 180) * (dt || 0);
    },
    pick(n) {
      const all = allSeries(n),
        want = String(n.props.vars || '')
          .split(/[,\s]+/)
          .filter(Boolean);
      const S = want.length
        ? want.map(w => all.find(q => q.name === w || q.name.endsWith('.' + w))).filter(Boolean)
        : all.slice(0, 3);
      if (S.length < 3) return null;
      const L = Math.min(S[0].y.length, S[1].y.length, S[2].y.length),
        k = Math.max(0, L - Math.max(10, n.props.trail | 0 || 3000));
      const off = S.map(q => q.y.length - L);
      return { S, t: S[0].t.slice(off[0] + k, off[0] + L), c: S.map((q, i) => q.y.slice(off[i] + k, off[i] + L)) };
    },
    draw(ctx, n, rt, w, h) {
      const D = E.kinds.proj3d.pick(n);
      if (!D) return hint(ctx, w, h, 'link a source with 3+ series (Lorenz, Rössler, RNN…)');
      const rg = D.c.map((a, i) => R.settle(rt, 'a' + i, R.range([a], 0.02))),
        cy = Math.cos(rt.yaw),
        sy = Math.sin(rt.yaw),
        cp = Math.cos(rt.pitch),
        sp = Math.sin(rt.pitch);
      const sc = Math.min(w, h - 16) * 0.36,
        ps = +n.props.persp || 0,
        cx0 = w / 2,
        cy0 = (h - 16) / 2 + 4;
      const nrm = (v, i) => ((v - rg[i][0]) / (rg[i][1] - rg[i][0] || 1)) * 2 - 1;
      const P = (x, y, z) => {
        const x1 = x * cy - y * sy,
          y1 = x * sy + y * cy,
          z1 = z * cp - y1 * sp,
          d = y1 * cp + z * sp,
          f = 1 / (1 + ps * d * 0.5);
        return [cx0 + x1 * sc * f, cy0 - z1 * sc * f, d];
      };
      ctx.save();
      if (n.props.box) {
        ctx.strokeStyle = '#000';
        ctx.globalAlpha = 0.25;
        ctx.lineWidth = 0.7;
        ctx.setLineDash([2, 3]);
        const V = [-1, 1];
        for (const a of V)
          for (const b of V)
            for (const [p, q] of [
              [
                [-1, a, b],
                [1, a, b]
              ],
              [
                [a, -1, b],
                [a, 1, b]
              ],
              [
                [a, b, -1],
                [a, b, 1]
              ]
            ]) {
              const u = P(...p),
                v = P(...q);
              ctx.beginPath();
              ctx.moveTo(u[0], u[1]);
              ctx.lineTo(v[0], v[1]);
              ctx.stroke();
            }
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
        ctx.font = R.font(9, 700);
        const ax = [
          [1.12, -1, -1],
          [-1, 1.12, -1],
          [-1, -1, 1.12]
        ];
        D.S.forEach((q, i) => {
          const u = P(...ax[i]);
          R.text(ctx, q.name, u[0], u[1] + 3, 9, { a: 'center', w: 700 });
        });
      }
      const xs = D.c[0],
        ys = D.c[1],
        zs = D.c[2],
        N = xs.length,
        pts = new Array(N);
      for (let i = 0; i < N; i++) pts[i] = P(nrm(xs[i], 0), nrm(ys[i], 1), nrm(zs[i], 2));
      const col = R.colorOn(n) ? R.SER[0] : '#000';
      ctx.strokeStyle = col;
      ctx.lineCap = 'round';
      // bucket segments by depth so far ones are drawn first and paler
      const B = 6,
        buckets = Array.from({ length: B }, () => []);
      for (let i = 1; i < N; i++) {
        const d = (pts[i][2] + pts[i - 1][2]) / 2,
          b = Math.max(0, Math.min(B - 1, (((d + 1.8) / 3.6) * B) | 0));
        buckets[b].push(i);
      }
      for (let b = B - 1; b >= 0; b--) {
        ctx.globalAlpha = 0.22 + (0.78 * (B - 1 - b)) / (B - 1);
        ctx.lineWidth = 0.6 + (1.2 * (B - 1 - b)) / (B - 1);
        ctx.beginPath();
        for (const i of buckets[b]) {
          const u = pts[i - 1],
            v = pts[i];
          ctx.moveTo(u[0], u[1]);
          ctx.lineTo(v[0], v[1]);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if (N) {
        const e = pts[N - 1];
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(e[0], e[1], 3.5, 0, 7);
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.restore();
      ctx.font = R.font(8);
      R.text(
        ctx,
        `yaw ${Math.round((rt.yaw * 180) / Math.PI) % 360}°  pitch ${Math.round((rt.pitch * 180) / Math.PI)}°${R.fig ? '' : '  ·  drag to rotate'}`,
        6,
        h - 5,
        8
      );
    },
    press(n, x, y) {
      const rt = E.getRt(n);
      rt.drag = [x, y];
      return true;
    },
    drag(n, x, y) {
      const rt = E.getRt(n);
      if (!rt.drag) {
        rt.drag = [x, y];
        return;
      }
      rt.yaw -= (x - rt.drag[0]) * 0.01;
      rt.pitch = Math.max(-1.5, Math.min(1.5, rt.pitch + (y - rt.drag[1]) * 0.01));
      rt.drag = [x, y];
      clearTimeout(rt.dt_);
      rt.dt_ = setTimeout(() => {
        rt.drag = null;
      }, 400);
    },
    csv(n) {
      const D = E.kinds.proj3d.pick(n);
      return D ? [['t', ...D.S.map(q => q.name)], ...D.t.map((t, i) => [t, D.c[0][i], D.c[1][i], D.c[2][i]])] : null;
    },
    actions: [
      {
        label: 'RESET ANGLE',
        fn: n => {
          const rt = E.getRt(n);
          rt.yaw = 0.7;
          rt.pitch = 0.35;
        }
      }
    ]
  });
})();
