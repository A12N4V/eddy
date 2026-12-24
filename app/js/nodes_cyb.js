// EDDY cybernetic and social models: Ashby's homeostat (ultrastability) and bounded-confidence opinion dynamics.
'use strict';
(() => {
  const R = E.R;

  // ---------- ASHBY HOMEOSTAT ----------
  // Each unit is a damped needle driven by a weighted sum of all needles. When a needle leaves its
  // limits, that unit's uniselector steps: its row of weights is re-drawn at random. The machine keeps
  // stepping until it finds weights under which every needle stays inside: ultrastability.
  const randRow = (r, N) => Array.from({ length: N }, () => (r() * 2 - 1) * 1.2);
  E.reg('homeostat', {
    label: 'Ashby homeostat',
    group: 'SYSTEMS',
    w: 360,
    h: 230,
    help: 'Ashby (1948): four units, each a needle pushed by all the others. If a needle leaves its limits its uniselector steps to new random weights. The machine searches blindly until it finds a stable configuration: adaptation without a designer. Disturb it, or reverse a unit’s polarity, and it searches again.',
    inDesc: 'optional: one value, added to unit 1 as an external disturbance',
    outDesc: 'series: x1…xN (needle positions), steps (uniselector steps so far)',
    props: {
      units: { def: 4, kind: 'num', min: 2, max: 6, label: 'units' },
      damping: { def: 1.2, kind: 'num', min: 0.1, max: 4, live: true },
      limit: { def: 1, kind: 'num', min: 0.2, max: 3, live: true, label: 'needle limit' },
      dwell: { def: 0.6, kind: 'num', min: 0, max: 5, live: true, label: 'time at limit before stepping' },
      locked: { def: 0, kind: 'num', min: 0, max: 5, label: 'units with uniselector locked' },
      seed: { def: 3, kind: 'num' }
    },
    init(n) {
      const N = Math.max(2, Math.min(6, +n.props.units | 0)),
        r = E.rng(+n.props.seed || 1);
      const W = Array.from({ length: N }, () => randRow(r, N));
      return {
        N,
        r,
        W,
        x: Array.from({ length: N }, () => (r() - 0.5) * 0.6),
        v: new Array(N).fill(0),
        at: new Array(N).fill(0),
        stepsN: new Array(N).fill(0),
        total: 0,
        t: 0,
        lastStep: 0,
        flip: new Array(N).fill(1),
        hs: Array.from({ length: N }, () => new E.Hist()),
        hk: new E.Hist(),
        trail: []
      };
    },
    tick(n, rt, dt) {
      if (n.paused) return;
      const p = n.props,
        N = rt.N,
        lim = +p.limit,
        ext = E.inputs(n).reduce((a, m) => a + (E.sig ? E.sig(m) : 0), 0);
      const H = 0.01,
        k = Math.min(400, Math.ceil(Math.min(0.1, dt) / H));
      for (let s = 0; s < k; s++) {
        rt.t += H;
        const a = rt.x.map((_, i) => {
          let u = 0;
          for (let j = 0; j < N; j++) u += rt.W[i][j] * rt.x[j] * rt.flip[j];
          return u - +p.damping * rt.v[i] + (i === 0 ? ext : 0);
        });
        for (let i = 0; i < N; i++) {
          rt.v[i] += H * a[i];
          rt.x[i] += H * rt.v[i];
          if (Math.abs(rt.x[i]) >= lim) {
            rt.x[i] = Math.sign(rt.x[i]) * lim;
            rt.v[i] = 0;
            rt.at[i] += H;
          } else rt.at[i] = 0;
          if (rt.at[i] > +p.dwell && i >= (+p.locked | 0)) {
            rt.W[i] = randRow(rt.r, N);
            rt.stepsN[i]++;
            rt.total++;
            rt.at[i] = 0;
            rt.lastStep = rt.t;
            rt.x[i] *= 0.5;
          }
        }
      }
      for (let i = 0; i < N; i++) rt.hs[i].push(rt.t, rt.x[i]);
      rt.hk.push(rt.t, rt.total);
    },
    series: n => {
      const rt = E.getRt(n);
      return rt.hs
        .map((h, i) => ({ name: 'x' + (i + 1), t: h.t, y: h.y }))
        .concat([{ name: 'steps', t: rt.hk.t, y: rt.hk.y }]);
    },
    badge: (n, rt) => (rt.t - rt.lastStep > 8 ? 'stable ' : 'searching ') + rt.total,
    actions: [
      {
        label: 'DISTURB',
        fn: n => {
          const rt = E.getRt(n);
          const i = (E.rand() * rt.N) | 0;
          rt.v[i] += (E.rand() < 0.5 ? -1 : 1) * 3;
        }
      },
      {
        label: 'REVERSE UNIT 1',
        fn: n => {
          const rt = E.getRt(n);
          rt.flip[0] *= -1;
        }
      },
      {
        label: 'NEW WEIGHTS',
        fn: n => {
          const rt = E.getRt(n);
          rt.W = rt.W.map(() => randRow(rt.r, rt.N));
          rt.lastStep = rt.t;
        }
      }
    ],
    press(n, x, y) {
      const rt = E.getRt(n),
        cw = (n.w - 12) / rt.N,
        i = Math.max(0, Math.min(rt.N - 1, ((x - 6) / cw) | 0));
      rt.v[i] += 3;
      return true;
    },
    draw(ctx, n, rt, w, h) {
      const N = rt.N,
        lim = +n.props.limit,
        cw = (w - 12) / N,
        dh = Math.min(cw * 0.62, h * 0.42);
      for (let i = 0; i < N; i++) {
        const cx = 6 + cw * (i + 0.5),
          cy = 14 + dh,
          r = Math.min(cw * 0.42, dh);
        // dial: the arc is the permitted range; the shaded ends are where the uniselector will fire
        ctx.lineWidth = 1;
        ctx.strokeStyle = '#000';
        ctx.beginPath();
        ctx.arc(cx, cy, r, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#bbb';
        ctx.beginPath();
        ctx.arc(cx, cy, r, Math.PI * 1.1, Math.PI * 1.17);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, cy, r, Math.PI * 1.83, Math.PI * 1.9);
        ctx.stroke();
        const ang = Math.PI * 1.5 + (rt.x[i] / lim) * Math.PI * 0.35,
          hot = rt.at[i] > 0;
        ctx.lineWidth = hot ? 2.6 : 1.8;
        ctx.strokeStyle = hot ? '#d5562b' : '#000';
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(ang) * r * 0.95, cy + Math.sin(ang) * r * 0.95);
        ctx.stroke();
        ctx.fillStyle = '#000';
        ctx.beginPath();
        ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
        ctx.fill();
        R.text(
          ctx,
          'unit ' + (i + 1) + (i < (+n.props.locked | 0) ? ' (locked)' : rt.flip[i] < 0 ? ' (reversed)' : ''),
          cx,
          cy + 12,
          8.5,
          { a: 'center', w: 700 }
        );
        R.text(ctx, 'x ' + E.fmt(rt.x[i]) + ' · steps ' + rt.stepsN[i], cx, cy + 24, 8, { a: 'center', c: '#555' });
      }
      // weight matrix: what the uniselectors have currently chosen
      const top = 14 + dh + 34,
        cs = Math.max(6, Math.min(14, (h - top - 10) / N));
      R.text(ctx, 'weights wᵢⱼ', 8, top - 2, 8, { c: '#555' });
      for (let i = 0; i < N; i++)
        for (let j = 0; j < N; j++) {
          const v = Math.max(-1, Math.min(1, rt.W[i][j] / 1.2));
          ctx.fillStyle = v >= 0 ? `rgba(0,0,0,${v * 0.85})` : `rgba(213,86,43,${-v * 0.85})`;
          ctx.fillRect(8 + j * cs, top + 4 + i * cs, cs - 1, cs - 1);
        }
      const sx = 8 + N * cs + 14,
        st = rt.t - rt.lastStep,
        stable = st > 8;
      R.text(ctx, stable ? 'STABLE' : 'SEARCHING', sx, top + 10, 11, { w: 700, c: stable ? '#0f9d6e' : '#d5562b' });
      R.text(ctx, `${rt.total} uniselector steps · ${E.fmt(st)} s since last`, sx, top + 24, 8.5, { c: '#333' });
      R.text(ctx, 'black + , orange − · click a dial to kick it', sx, top + 36, 8, { c: '#888' });
    }
  });

  // ---------- BOUNDED-CONFIDENCE OPINION DYNAMICS ----------
  E.reg('opinion', {
    label: 'Opinion dynamics',
    group: 'SYSTEMS',
    w: 380,
    h: 240,
    help: 'Bounded confidence (Deffuant–Weisbuch): two random people talk; if their opinions differ by less than ε they move toward each other by μ. Large ε gives consensus; small ε fragments into about 1/(2ε) camps. Stubborn extremists and a media pull can drag or split the crowd.',
    inDesc: 'optional: one value in 0…1 sets where the media pulls opinions',
    outDesc: 'series: clusters, spread (sd of opinions), mean; samples: every opinion',
    props: {
      N: { def: 300, kind: 'num', min: 20, max: 2000 },
      eps: { def: 0.2, kind: 'num', min: 0.02, max: 1, live: true, label: 'confidence ε' },
      mu: { def: 0.3, kind: 'num', min: 0.01, max: 0.5, live: true, label: 'convergence μ' },
      rate: { def: 600, kind: 'num', min: 10, max: 5000, live: true, label: 'meetings / s' },
      stubborn: { def: 0, kind: 'num', min: 0, max: 0.3, label: 'stubborn extremists (fraction)' },
      media: { def: 0, kind: 'num', min: 0, max: 0.05, live: true, label: 'media pull strength' },
      mpos: { def: 0.8, kind: 'num', min: 0, max: 1, live: true, label: 'media position' },
      seed: { def: 2, kind: 'num' }
    },
    init(n) {
      const N = Math.max(20, +n.props.N | 0),
        r = E.rng(+n.props.seed || 1),
        ns = Math.round(N * (+n.props.stubborn || 0));
      const o = new Float32Array(N),
        fix = new Uint8Array(N);
      for (let i = 0; i < N; i++) o[i] = r();
      for (let i = 0; i < ns; i++) {
        o[i] = i % 2 ? 0.02 : 0.98;
        fix[i] = 1;
      }
      return { N, r, o, fix, t: 0, acc: 0, cols: [], hc: new E.Hist(), hs: new E.Hist(), hm: new E.Hist(), stat: {} };
    },
    tick(n, rt, dt) {
      if (n.paused) return;
      const p = n.props,
        eps = +p.eps,
        mu = +p.mu,
        N = rt.N,
        o = rt.o;
      const inp = E.inputs(n);
      const mpos = inp.length && E.sig ? Math.max(0, Math.min(1, E.sig(inp[0]))) : +p.mpos;
      rt.acc += dt * +p.rate;
      let k = Math.min(20000, rt.acc | 0);
      rt.acc -= k;
      while (k-- > 0) {
        const i = (rt.r() * N) | 0,
          j = (rt.r() * N) | 0;
        if (i === j) continue;
        const d = o[j] - o[i];
        if (Math.abs(d) < eps) {
          if (!rt.fix[i]) o[i] += mu * d;
          if (!rt.fix[j]) o[j] -= mu * d;
        }
        if (+p.media > 0 && !rt.fix[i] && Math.abs(mpos - o[i]) < eps) o[i] += +p.media * (mpos - o[i]);
      }
      rt.t += dt;
      rt.mpos = mpos;
      // histogram column for the history raster, every 0.1 s
      rt.ct = (rt.ct || 0) + dt;
      if (rt.ct >= 0.1) {
        rt.ct = 0;
        const B = 50,
          hgm = new Float32Array(B);
        let m = 0,
          s2 = 0;
        for (let i = 0; i < N; i++) {
          hgm[Math.min(B - 1, (o[i] * B) | 0)]++;
          m += o[i];
        }
        m /= N;
        for (let i = 0; i < N; i++) s2 += (o[i] - m) ** 2;
        // clusters: runs of occupied bins separated by empty gaps of at least ε/2
        let cl = 0,
          gap = 1e9;
        const gapB = Math.max(1, Math.round((eps / 2) * B));
        for (let b = 0; b < B; b++) {
          if (hgm[b] > N * 0.01) {
            if (gap >= gapB) cl++;
            gap = 0;
          } else gap++;
        }
        rt.cols.push(hgm);
        if (rt.cols.length > 300) rt.cols.shift();
        rt.stat = { cl, sd: Math.sqrt(s2 / N), m };
        rt.hc.push(rt.t, cl);
        rt.hs.push(rt.t, rt.stat.sd);
        rt.hm.push(rt.t, m);
      }
    },
    series: n => {
      const rt = E.getRt(n);
      return [
        { name: 'clusters', t: rt.hc.t, y: rt.hc.y },
        { name: 'spread', t: rt.hs.t, y: rt.hs.y },
        { name: 'mean', t: rt.hm.t, y: rt.hm.y }
      ];
    },
    samples: n => Array.from(E.getRt(n).o),
    sampleName: 'opinion',
    badge: (n, rt) => (rt.stat.cl || 0) + (rt.stat.cl === 1 ? ' camp' : ' camps'),
    actions: [
      {
        label: 'SHUFFLE OPINIONS',
        fn: n => {
          const rt = E.getRt(n);
          for (let i = 0; i < rt.N; i++) if (!rt.fix[i]) rt.o[i] = rt.r();
          rt.cols = [];
        }
      }
    ],
    draw(ctx, n, rt, w, h) {
      // left: opinion density over time (time →, opinion ↑); right: today's histogram
      const L = 30,
        Rw = 70,
        T = 8,
        Bm = 26,
        pw = w - L - Rw - 8,
        ph = h - T - Bm,
        B = 50,
        C = rt.cols;
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 1;
      ctx.strokeRect(L, T, pw, ph);
      if (C.length) {
        const cw = pw / 300,
          bh = ph / B;
        C.forEach((col, x) => {
          let mx = 1;
          for (const v of col) if (v > mx) mx = v;
          for (let b = 0; b < B; b++)
            if (col[b]) {
              ctx.fillStyle = `rgba(0,0,0,${Math.min(1, 0.15 + (3 * col[b]) / rt.N)})`;
              ctx.fillRect(L + (x + 300 - C.length) * cw, T + ph - (b + 1) * bh, cw + 0.5, bh + 0.5);
            }
        });
        const last = C[C.length - 1];
        let mx = 1;
        for (const v of last) if (v > mx) mx = v;
        const hx = L + pw + 8;
        for (let b = 0; b < B; b++) {
          const len = ((Rw - 10) * last[b]) / mx;
          ctx.fillStyle = '#000';
          ctx.fillRect(hx, T + ph - (b + 1) * bh, len, bh - 0.5);
        }
      }
      if (+n.props.media > 0 || E.inputs(n).length) {
        const my = T + ph * (1 - (rt.mpos ?? +n.props.mpos));
        ctx.strokeStyle = '#d5562b';
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(L, my);
        ctx.lineTo(L + pw, my);
        ctx.stroke();
        ctx.setLineDash([]);
        R.text(ctx, 'media', L + pw - 2, my - 3, 8, { a: 'right', c: '#d5562b' });
      }
      R.text(ctx, '1', L - 4, T + 6, 8, { a: 'right', c: '#555' });
      R.text(ctx, '0', L - 4, T + ph, 8, { a: 'right', c: '#555' });
      ctx.save();
      ctx.translate(10, T + ph / 2);
      ctx.rotate(-Math.PI / 2);
      R.text(ctx, 'opinion', 0, 0, 8.5, { a: 'center', c: '#555' });
      ctx.restore();
      const note = `sd ${E.fmt(rt.stat.sd || 0)} · ε ${E.fmt(+n.props.eps)} (≈ ${Math.max(1, Math.floor(1 / (2 * +n.props.eps)))} expected)`;
      // monospace: 0.62 em a character; the axis note gives way when the node is narrow
      if (w - 6 - L > (note.length + 14) * 8.5 * 0.62) R.text(ctx, 'last 30 s →', L, h - 12, 8.5, { c: '#555' });
      R.text(ctx, note, w - 6, h - 12, 8.5, { a: 'right', w: 700 });
    }
  });
})();
