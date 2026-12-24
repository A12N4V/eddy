// EDDY nodes: networks, cellular automata / sandpile, random RNN (edge of chaos), loss landscapes.
'use strict';
(() => {
  const R = E.R;

  // ================= NETWORK =================
  const genGraph = p => {
    const N = Math.max(3, Math.min(600, p.N | 0)),
      r = E.rng(p.seed | 0 || 7),
      k = Math.max(1, +p.k || 4),
      adj = Array.from({ length: N }, () => new Set());
    const add = (a, b) => {
      if (a !== b) {
        adj[a].add(b);
        adj[b].add(a);
      }
    };
    if (p.gen === 'er') {
      const q = k / (N - 1);
      for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) if (r() < q) add(i, j);
    } else if (p.gen === 'ws' || p.gen === 'ring') {
      const h = Math.max(1, Math.round(k / 2));
      for (let i = 0; i < N; i++) for (let d = 1; d <= h; d++) add(i, (i + d) % N);
      if (p.gen === 'ws')
        for (let i = 0; i < N; i++)
          for (let d = 1; d <= h; d++) {
            const j = (i + d) % N;
            if (r() < +p.p && adj[i].has(j)) {
              let t = (r() * N) | 0,
                g = 0;
              while ((t === i || adj[i].has(t)) && g++ < 50) t = (r() * N) | 0;
              if (g < 50) {
                adj[i].delete(j);
                adj[j].delete(i);
                add(i, t);
              }
            }
          }
    } else if (p.gen === 'ba') {
      const m = Math.max(1, Math.round(k / 2)),
        pool = [];
      for (let i = 0; i <= m; i++)
        for (let j = 0; j < i; j++) {
          add(i, j);
          pool.push(i, j);
        }
      for (let i = m + 1; i < N; i++) {
        const tg = new Set();
        let g = 0;
        while (tg.size < m && g++ < 1000) tg.add(pool[(r() * pool.length) | 0]);
        for (const t of tg) {
          add(i, t);
          pool.push(i, t);
        }
      }
    } else if (p.gen === 'grid') {
      const s = Math.ceil(Math.sqrt(N));
      for (let i = 0; i < N; i++) {
        if ((i + 1) % s && i + 1 < N) add(i, i + 1);
        if (i + s < N) add(i, i + s);
      }
    } else if (p.gen === 'tree') {
      for (let i = 1; i < N; i++) add(i, ((i - 1) / 2) | 0);
    }
    return adj.map(s => [...s]);
  };
  const netStats = adj => {
    const N = adj.length;
    let E2 = 0,
      kmax = 0,
      C = 0;
    for (let i = 0; i < N; i++) {
      const nb = adj[i],
        k = nb.length;
      E2 += k;
      kmax = Math.max(kmax, k);
      if (k > 1) {
        const s = new Set(nb);
        let t = 0;
        for (const a of nb) for (const b of adj[a]) if (s.has(b)) t++;
        C += t / (k * (k - 1));
      }
    }
    let Ls = 0,
      Lc = 0,
      src = Math.min(N, 40);
    for (let q = 0; q < src; q++) {
      const s = (q * 7919) % N,
        d = new Int32Array(N).fill(-1);
      d[s] = 0;
      const Q = [s];
      for (let h = 0; h < Q.length; h++)
        for (const v of adj[Q[h]])
          if (d[v] < 0) {
            d[v] = d[Q[h]] + 1;
            Q.push(v);
            Ls += d[v];
            Lc++;
          }
    }
    let x = new Float64Array(N).fill(1),
      lam = 0;
    for (let it = 0; it < 60; it++) {
      const y = new Float64Array(N);
      for (let i = 0; i < N; i++) for (const j of adj[i]) y[i] += x[j];
      let nr = 0;
      for (const v of y) nr += v * v;
      nr = Math.sqrt(nr) || 1;
      lam = nr / (Math.sqrt(x.reduce((a, v) => a + v * v, 0)) || 1);
      x = y.map(v => v / nr);
    }
    return { N, E: E2 / 2, k: E2 / N, kmax, C: C / N, L: Lc ? Ls / Lc : NaN, lam };
  };
  // the layout spreads as it settles: scale it back so that every node stays inside the block
  const netFit = (pos, w, h) => {
    const axis = (k, from, len) => {
      const lo = Math.min(0, ...pos.map(p => p[k])),
        hi = Math.max(1, ...pos.map(p => p[k]));
      return v => from + ((v - lo) / (hi - lo)) * len;
    };
    return [axis(0, 8, w - 16), axis(1, 6, h - 10)];
  };
  E.reg('network', {
    label: 'Network',
    group: 'SYSTEMS',
    w: 300,
    h: 280,
    key: 'k',
    help: 'Graph generator + dynamics on it. ER, Watts–Strogatz, Barabási–Albert, ring, grid, tree. Dynamics: SIS epidemic, Kuramoto sync, voter model. Click a node to seed it.',
    props: {
      gen: { def: 'ba', kind: 'sel', opts: ['er', 'ws', 'ba', 'ring', 'grid', 'tree'], label: 'generator' },
      N: { def: 150, kind: 'num' },
      k: { def: 4, kind: 'num', label: '⟨k⟩ target' },
      p: { def: 0.1, kind: 'num', label: 'rewire p (WS)' },
      seed: { def: 7, kind: 'num' },
      dyn: { def: 'sis', kind: 'sel', opts: ['none', 'sis', 'kuramoto', 'voter'], label: 'dynamics' },
      beta: { def: 0.6, kind: 'num', min: 0, max: 3, live: true, label: 'β infection' },
      gamma: { def: 0.5, kind: 'num', min: 0, max: 3, live: true, label: 'γ recovery' },
      K: { def: 1.5, kind: 'num', min: 0, max: 10, live: true, label: 'K coupling' },
      spread: { def: 0.5, kind: 'num', min: 0, max: 3, live: true, label: 'ω spread' }
    },
    init(n) {
      const p = n.props,
        adj = genGraph(p),
        N = adj.length,
        r = E.rng(p.seed | 0 || 7);
      const rt = {
        adj,
        stats: netStats(adj),
        pos: adj.map((_, i) => [
          Math.cos((i / N) * 6.283) * 0.4 + 0.5 + (r() - 0.5) * 0.1,
          Math.sin((i / N) * 6.283) * 0.4 + 0.5 + (r() - 0.5) * 0.1
        ]),
        vel: adj.map(() => [0, 0]),
        heat: 1,
        t: 0,
        hist: new E.Hist(),
        r
      };
      rt.s = new Float64Array(N);
      rt.om = new Float64Array(N);
      for (let i = 0; i < N; i++) {
        rt.s[i] = p.dyn === 'kuramoto' ? r() * 6.283 : p.dyn === 'voter' ? (r() < 0.5 ? 1 : 0) : r() < 0.05 ? 1 : 0;
        rt.om[i] = E.gaussR(r) * p.spread;
      }
      return rt;
    },
    samples: n => {
      const rt = E.getRt(n);
      return n.props.dyn === 'kuramoto'
        ? Array.from(rt.s, v => ((v % 6.2832) + 6.2832) % 6.2832)
        : rt.adj.map(a => a.length);
    },
    sampleName: n => (n.props.dyn === 'kuramoto' ? 'phase θ (rad)' : 'degree k'),
    series(n) {
      const rt = E.getRt(n);
      const nm = { sis: 'infected ρ', kuramoto: 'order r', voter: 'fraction 1' }[n.props.dyn] || 'none';
      return [{ name: nm, t: rt.hist.t, y: rt.hist.y }];
    },
    tick(n, rt, dt) {
      const N = rt.adj.length,
        P = rt.pos;
      if (rt.heat > 0.02) {
        // force layout
        const k = 1 / Math.sqrt(N),
          F = P.map(() => [0, 0]);
        for (let i = 0; i < N; i++)
          for (let j = i + 1; j < N; j++) {
            const dx = P[i][0] - P[j][0],
              dy = P[i][1] - P[j][1],
              d2 = dx * dx + dy * dy + 1e-4,
              f = ((k * k) / d2) * 0.02;
            F[i][0] += dx * f;
            F[i][1] += dy * f;
            F[j][0] -= dx * f;
            F[j][1] -= dy * f;
          }
        for (let i = 0; i < N; i++)
          for (const j of rt.adj[i])
            if (j > i) {
              const dx = P[i][0] - P[j][0],
                dy = P[i][1] - P[j][1],
                d = Math.hypot(dx, dy) + 1e-6,
                f = (d - k * 0.9) * 0.08;
              F[i][0] -= (dx / d) * f;
              F[i][1] -= (dy / d) * f;
              F[j][0] += (dx / d) * f;
              F[j][1] += (dy / d) * f;
            }
        for (let i = 0; i < N; i++) {
          const fx = F[i][0] + (0.5 - P[i][0]) * 0.01,
            fy = F[i][1] + (0.5 - P[i][1]) * 0.01,
            m = Math.min(0.02, Math.hypot(fx, fy)) * rt.heat,
            l = Math.hypot(fx, fy) || 1;
          P[i][0] += (fx / l) * m;
          P[i][1] += (fy / l) * m;
        }
        rt.heat *= 0.995;
      }
      if (n.paused) return;
      const p = n.props,
        h = Math.min(0.1 * E.doc.sim.speed, dt),
        s = rt.s,
        r = rt.r;
      if (p.dyn === 'sis') {
        const nx = new Float64Array(N);
        for (let i = 0; i < N; i++) {
          if (s[i]) nx[i] = r() < p.gamma * h ? 0 : 1;
          else {
            let m = 0;
            for (const j of rt.adj[i]) m += s[j];
            nx[i] = m && r() < 1 - Math.pow(1 - Math.min(1, p.beta * h), m) ? 1 : 0;
          }
        }
        rt.s = nx;
        let c = 0;
        for (const v of nx) c += v;
        rt.hist.push(rt.t, c / N);
      } else if (p.dyn === 'kuramoto') {
        const d = new Float64Array(N);
        for (let i = 0; i < N; i++) {
          let a = 0;
          for (const j of rt.adj[i]) a += Math.sin(s[j] - s[i]);
          d[i] = rt.om[i] + (rt.adj[i].length ? (p.K * a) / rt.adj[i].length : 0);
        }
        let cx = 0,
          cy = 0;
        for (let i = 0; i < N; i++) {
          s[i] += h * d[i];
          cx += Math.cos(s[i]);
          cy += Math.sin(s[i]);
        }
        rt.hist.push(rt.t, Math.hypot(cx, cy) / N);
      } else if (p.dyn === 'voter') {
        for (let q = 0; q < N * h * 5; q++) {
          const i = (r() * N) | 0,
            nb = rt.adj[i];
          if (nb.length) s[i] = s[nb[(r() * nb.length) | 0]];
        }
        let c = 0;
        for (const v of s) c += v;
        rt.hist.push(rt.t, c / N);
      }
      rt.t += h;
    },
    badge: (n, rt) => n.props.gen.toUpperCase() + ' · N=' + rt.adj.length,
    draw(ctx, n, rt, w, h) {
      const P = rt.pos,
        [X, Y] = netFit(P, w, h - 26),
        dyn = n.props.dyn;
      ctx.save();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      for (let i = 0; i < P.length; i++)
        for (const j of rt.adj[i])
          if (j > i) {
            ctx.moveTo(X(P[i][0]), Y(P[i][1]));
            ctx.lineTo(X(P[j][0]), Y(P[j][1]));
          }
      ctx.stroke();
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 1;
      for (let i = 0; i < P.length; i++) {
        const rr = 1.8 + Math.sqrt(rt.adj[i].length) * 0.9,
          x = X(P[i][0]),
          y = Y(P[i][1]);
        ctx.beginPath();
        ctx.arc(x, y, rr, 0, 7);
        if (dyn === 'kuramoto') {
          ctx.fillStyle = '#fff';
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + Math.cos(rt.s[i]) * (rr + 3), y + Math.sin(rt.s[i]) * (rr + 3));
          ctx.stroke();
        } else {
          ctx.fillStyle = (dyn === 'sis' || dyn === 'voter') && rt.s[i] ? '#000' : '#fff';
          ctx.fill();
          ctx.stroke();
        }
      }
      const st = rt.stats;
      ctx.fillStyle = '#000';
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, h - 22, w, 22);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, h - 22, w, 0.8);
      ctx.font = R.font(8);
      R.text(ctx, `E=${st.E}  ⟨k⟩=${E.fmt(st.k)}  kmax=${st.kmax}  C=${E.fmt(st.C)}`, 6, h - 12, 8);
      R.text(
        ctx,
        `L=${E.fmt(st.L)}  λmax(A)=${E.fmt(st.lam)}  ${dyn === 'sis' ? 'β/γ=' + E.fmt(n.props.beta / n.props.gamma) + ' vs 1/λ=' + E.fmt(1 / st.lam) : ''}`,
        6,
        h - 3,
        8
      );
      ctx.restore();
    },
    press(n, x, y) {
      if (y < R.TB) return false;
      const rt = E.getRt(n),
        [X, Y] = netFit(rt.pos, n.w, n.h - R.TB - 26);
      let best = -1,
        bd = 12;
      rt.pos.forEach((p, i) => {
        const d = Math.hypot(X(p[0]) - x, R.TB + Y(p[1]) - y);
        if (d < bd) {
          bd = d;
          best = i;
        }
      });
      if (best >= 0) {
        rt.s[best] = n.props.dyn === 'kuramoto' ? rt.s[best] + Math.PI : rt.s[best] ? 0 : 1;
        return 'done';
      }
      return false;
    },
    actions: [
      {
        label: 'SEED 5%',
        fn: n => {
          const rt = E.getRt(n);
          for (let i = 0; i < rt.s.length; i++) if (rt.r() < 0.05) rt.s[i] = 1;
        }
      },
      {
        label: 'SHAKE LAYOUT',
        fn: n => {
          E.getRt(n).heat = 1;
        }
      }
    ]
  });

  // ================= CELLULAR AUTOMATA =================
  E.reg('ca', {
    label: 'Cellular automaton',
    group: 'SYSTEMS',
    w: 260,
    h: 220,
    key: 'a',
    help: 'Elementary CA (Wolfram rule), Game of Life, or Bak–Tang–Wiesenfeld sandpile (self-organised criticality → wire to HISTOGRAM, log-log).',
    props: {
      mode: { def: 'eca', kind: 'sel', opts: ['eca', 'life', 'sandpile'] },
      rule: { def: 110, kind: 'num', label: 'rule 0–255 (eca)' },
      W: { def: 160, kind: 'num', label: 'width' },
      H: { def: 120, kind: 'num', label: 'height' },
      start: { def: 'single', kind: 'sel', opts: ['single', 'random'] },
      rate: { def: 30, kind: 'num', label: 'steps / s', live: true }
    },
    init(n) {
      const p = n.props,
        W = Math.max(8, Math.min(400, p.W | 0)),
        H = Math.max(8, Math.min(300, p.H | 0)),
        r = E.rng(11);
      const rt = {
        W,
        H,
        g: new Float32Array(W * H),
        row: 0,
        t: 0,
        acc: 0,
        aval: [],
        hist: new E.Hist(),
        cv: document.createElement('canvas')
      };
      if (p.mode === 'eca') {
        if (p.start === 'single') rt.g[W >> 1] = 1;
        else for (let i = 0; i < W; i++) rt.g[i] = r() < 0.5 ? 1 : 0;
        rt.row = 1;
      }
      if (p.mode === 'life') for (let i = 0; i < W * H; i++) rt.g[i] = r() < 0.3 ? 1 : 0;
      // sandpile starts near the critical density (mean 2 grains) so avalanches appear at once instead of after minutes of filling
      if (p.mode === 'sandpile') for (let i = 0; i < W * H; i++) rt.g[i] = 1 + ((r() * 3) | 0);
      return rt;
    },
    samples: n => E.getRt(n).aval,
    sampleName: 'avalanche size s',
    series(n) {
      const rt = E.getRt(n);
      return [{ name: n.props.mode === 'sandpile' ? 'avalanche s' : 'density', t: rt.hist.t, y: rt.hist.y }];
    },
    tick(n, rt, dt) {
      if (n.paused) return;
      rt.acc += dt * (+n.props.rate || 10);
      let k = 0;
      const { W, H, g } = rt,
        mode = n.props.mode;
      while (rt.acc >= 1 && k++ < 200) {
        rt.acc -= 1;
        rt.t++;
        if (mode === 'eca') {
          const rule = n.props.rule & 255,
            prev = ((rt.row - 1 + H) % H) * W,
            cur = (rt.row % H) * W;
          let c = 0;
          for (let x = 0; x < W; x++) {
            const l = g[prev + ((x - 1 + W) % W)],
              m = g[prev + x],
              r = g[prev + ((x + 1) % W)];
            const v = (rule >> (l * 4 + m * 2 + r)) & 1;
            g[cur + x] = v;
            c += v;
          }
          rt.row++;
          rt.hist.push(rt.t, c / W);
        } else if (mode === 'life') {
          const nx = new Float32Array(W * H);
          let c = 0;
          for (let y = 0; y < H; y++)
            for (let x = 0; x < W; x++) {
              let s = 0;
              for (let dy = -1; dy <= 1; dy++)
                for (let dx = -1; dx <= 1; dx++) if (dx || dy) s += g[((y + dy + H) % H) * W + ((x + dx + W) % W)];
              const a = g[y * W + x];
              nx[y * W + x] = s === 3 || (a && s === 2) ? 1 : 0;
              c += nx[y * W + x];
            }
          rt.g = nx;
          rt.hist.push(rt.t, c / (W * H));
        } else {
          const i0 = ((E.rand() * W) | 0) + ((E.rand() * H) | 0) * W;
          g[i0] += 1;
          let size = 0;
          const st = [i0];
          while (st.length) {
            const i = st.pop();
            if (g[i] < 4) continue;
            g[i] -= 4;
            size++;
            if (g[i] >= 4) st.push(i);
            const x = i % W,
              y = (i / W) | 0;
            for (const [dx, dy] of [
              [1, 0],
              [-1, 0],
              [0, 1],
              [0, -1]
            ]) {
              const X = x + dx,
                Y = y + dy;
              if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
              const j = Y * W + X;
              g[j] += 1;
              if (g[j] >= 4) st.push(j);
            }
          }
          if (size) {
            rt.aval.push(size);
            if (rt.aval.length > 50000) rt.aval.shift();
          }
          rt.hist.push(rt.t, size);
        }
      }
    },
    badge: (n, rt) =>
      (n.props.mode === 'eca' ? 'RULE ' + (n.props.rule & 255) : n.props.mode.toUpperCase()) + ' · ' + rt.t,
    draw(ctx, n, rt, w, h) {
      const { W, H } = rt;
      let vals = rt.g;
      if (n.props.mode === 'eca') {
        vals = new Float32Array(W * H);
        const top = rt.row % H;
        for (let y = 0; y < H; y++) {
          const src = rt.row < H ? y : (top + y) % H;
          vals.set(rt.g.subarray(src * W, src * W + W), y * W);
        }
      }
      if (n.props.mode === 'sandpile') vals = rt.g.map(v => Math.min(3, v) / 3);
      R.grayImage(vals, W, H, rt.cv);
      ctx.imageSmoothingEnabled = false;
      const s = Math.min(w / W, h / H),
        dw = W * s,
        dh = H * s;
      ctx.drawImage(rt.cv, (w - dw) / 2, (h - dh) / 2, dw, dh);
      ctx.imageSmoothingEnabled = true;
    },
    press(n, x, y) {
      if (y < R.TB || n.props.mode !== 'life') return false;
      const rt = E.getRt(n),
        w = n.w,
        h = n.h - R.TB,
        s = Math.min(w / rt.W, h / rt.H),
        ox = (w - rt.W * s) / 2,
        oy = (h - rt.H * s) / 2;
      const cx = ((x - ox) / s) | 0,
        cy = ((y - R.TB - oy) / s) | 0;
      if (cx >= 0 && cy >= 0 && cx < rt.W && cy < rt.H) rt.g[cy * rt.W + cx] = 1 - rt.g[cy * rt.W + cx];
      return 'done';
    }
  });

  // ================= RANDOM RNN (edge of chaos) =================
  E.reg('rnn', {
    label: 'RNN',
    group: 'AI / NN',
    w: 280,
    h: 200,
    key: 'r',
    help: 'hₜ₊₁ = tanh(g·W hₜ), Wᵢⱼ ~ N(0, 1/N). Order for g < 1, chaos for g > 1. Live Lyapunov λ from a twin trajectory.',
    props: {
      N: { def: 120, kind: 'num' },
      g: { def: 1.5, kind: 'num', min: 0, max: 3, live: true, label: 'gain g' },
      seed: { def: 3, kind: 'num' },
      rate: { def: 30, kind: 'num', live: true, label: 'steps / s' }
    },
    init(n) {
      const N = Math.max(4, Math.min(400, n.props.N | 0)),
        r = E.rng(n.props.seed | 0 || 3),
        W = new Float64Array(N * N);
      for (let i = 0; i < N * N; i++) W[i] = E.gaussR(r) / Math.sqrt(N);
      const h = new Float64Array(N).map(() => E.gaussR(r) * 0.5),
        u = new Float64Array(N).map(() => E.gaussR(r));
      const nu = Math.hypot(...u);
      const hp = h.map((v, i) => v + (1e-7 * u[i]) / nu);
      return {
        N,
        W,
        h,
        hp,
        T: 200,
        ras: new Float32Array(N * 200),
        col: 0,
        t: 0,
        acc: 0,
        lam: 0,
        lsum: 0,
        lc: 0,
        hl: new E.Hist(),
        hm: new E.Hist(),
        hn: [0, 1, 2].map(() => new E.Hist()),
        cv: document.createElement('canvas')
      };
    },
    series(n) {
      const rt = E.getRt(n);
      return [
        { name: 'λ (Lyapunov)', t: rt.hl.t, y: rt.hl.y },
        { name: 'mean |h|', t: rt.hm.t, y: rt.hm.y },
        ...rt.hn.map((q, i) => ({ name: 'h' + (i + 1), t: q.t, y: q.y }))
      ];
    },
    tick(n, rt, dt) {
      if (n.paused) return;
      rt.acc += dt * (+n.props.rate || 10);
      let k = 0;
      const { N, W } = rt,
        g = +n.props.g;
      const step = h => {
        const o = new Float64Array(N);
        for (let i = 0; i < N; i++) {
          let s = 0;
          const r = i * N;
          for (let j = 0; j < N; j++) s += W[r + j] * h[j];
          o[i] = Math.tanh(g * s);
        }
        return o;
      };
      while (rt.acc >= 1 && k++ < 50) {
        rt.acc -= 1;
        rt.t++;
        const a = step(rt.h),
          b = step(rt.hp);
        let d = 0;
        for (let i = 0; i < N; i++) d += (b[i] - a[i]) ** 2;
        d = Math.sqrt(d) || 1e-300;
        const eps = 1e-7;
        rt.lsum += Math.log(d / eps);
        rt.lc++;
        rt.lam = rt.lam * 0.98 + Math.log(d / eps) * 0.02;
        rt.h = a;
        rt.hp = a.map((v, i) => v + ((b[i] - v) * eps) / d);
        let m = 0;
        for (let i = 0; i < N; i++) {
          m += Math.abs(a[i]);
          rt.ras[i * rt.T + rt.col] = (a[i] + 1) / 2;
        }
        rt.col = (rt.col + 1) % rt.T;
        rt.hl.push(rt.t, rt.lam);
        rt.hm.push(rt.t, m / N);
        rt.hn.forEach((q, i) => q.push(rt.t, a[i % N]));
      }
    },
    badge: (n, rt) => 'g=' + E.fmt(+n.props.g),
    draw(ctx, n, rt, w, h) {
      const { N, T } = rt,
        vals = new Float32Array(N * T);
      for (let i = 0; i < N; i++) for (let c = 0; c < T; c++) vals[i * T + c] = rt.ras[i * T + ((rt.col + c) % T)];
      R.grayImage(vals, T, N, rt.cv);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(rt.cv, 0, 0, w, h - 24);
      ctx.imageSmoothingEnabled = true;
      const lam = rt.lam,
        regime = lam > 0.02 ? 'CHAOTIC' : lam < -0.02 ? 'ORDERED' : 'CRITICAL';
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, h - 24, w, 24);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, h - 24, w, 0.8);
      R.text(ctx, `λ ≈ ${E.fmt(lam)}  ·  ${regime}`, 6, h - 9, 10, { w: 700 });
      R.text(ctx, 'neurons ↓  time →', w - 6, h - 9, 8, { a: 'right' });
    },
    actions: [
      {
        label: 'KICK STATE',
        fn: n => {
          const rt = E.getRt(n);
          rt.h = rt.h.map(() => E.rand() - 0.5);
        }
      }
    ]
  });

  // ================= RESERVOIR COMPUTER (echo state network) =================
  // a fixed random recurrent net driven by a linked series; only the linear readout learns (online RLS)
  E.reg('esn', {
    label: 'Reservoir computer',
    group: 'AI / NN',
    w: 300,
    h: 220,
    help: 'Echo state network. Feed it any series: a fixed random reservoir echoes the input, and only the linear readout learns, online, to predict the next value. Spectral radius near 1 gives long memory; leak sets its time scale.',
    accepts: s => !!E.type(s).series,
    props: {
      var: { def: '', kind: 'text', label: 'input series (blank = first)' },
      N: { def: 120, kind: 'num', label: 'reservoir size' },
      rho: { def: 0.9, kind: 'num', min: 0.1, max: 1.5, label: 'spectral radius ρ' },
      leak: { def: 0.5, kind: 'num', min: 0.05, max: 1, live: true, label: 'leak rate α' },
      ahead: { def: 1, kind: 'num', label: 'predict k samples ahead' },
      learn: { def: true, kind: 'bool', label: 'learning on' },
      seed: { def: 7, kind: 'num' }
    },
    init(n) {
      const N = Math.max(10, Math.min(300, n.props.N | 0)),
        r = E.rng(n.props.seed | 0 || 7),
        W = new Float64Array(N * N),
        Win = new Float64Array(N);
      for (let i = 0; i < N * N; i++) if (r() < 0.1) W[i] = E.gaussR(r);
      for (let i = 0; i < N; i++) Win[i] = r() * 2 - 1;
      // scale to spectral radius by power iteration
      let v = new Float64Array(N).fill(1),
        lam = 1;
      for (let it = 0; it < 60; it++) {
        const o = new Float64Array(N);
        for (let i = 0; i < N; i++) {
          let s = 0;
          for (let j = 0; j < N; j++) s += W[i * N + j] * v[j];
          o[i] = s;
        }
        lam = Math.hypot(...o) / (Math.hypot(...v) || 1);
        v = o.map(x => x / (Math.hypot(...o) || 1));
      }
      const sc = (+n.props.rho || 0.9) / (lam || 1);
      for (let i = 0; i < N * N; i++) W[i] *= sc;
      const M = N + 1,
        Pm = new Float64Array(M * M);
      for (let i = 0; i < M; i++) Pm[i * M + i] = 100;
      return {
        N,
        W,
        Win,
        x: new Float64Array(N),
        w: new Float64Array(M),
        Pm,
        lastT: -Infinity,
        buf: [],
        u: new E.Hist(),
        yh: new E.Hist(),
        er: new E.Hist(),
        se: 0,
        sv: 0,
        k: 0,
        cnt: 0
      };
    },
    series(n) {
      const rt = E.getRt(n);
      return [
        { name: 'input', t: rt.u.t, y: rt.u.y },
        { name: 'prediction', t: rt.yh.t, y: rt.yh.y },
        { name: 'error', t: rt.er.t, y: rt.er.y }
      ];
    },
    tick(n, rt) {
      const src = E.views.allSeries(n),
        s = src.find(q => q.name === n.props.var || q.name.endsWith('.' + n.props.var)) || src[0];
      if (!s) return;
      rt.name = s.name;
      let i = s.t.length;
      while (i > 0 && s.t[i - 1] > rt.lastT) i--;
      if (s.t.length - i > 400) i = s.t.length - 400;
      const { N, W, Win } = rt,
        M = N + 1,
        a = +n.props.leak || 0.5,
        K = Math.max(1, n.props.ahead | 0);
      for (; i < s.t.length; i++) {
        const raw = s.y[i],
          t = s.t[i];
        rt.lastT = t;
        if (!Number.isFinite(raw)) continue;
        if (!rt.r) rt.r = [raw - 1e-9, raw + 1e-9];
        if (raw < rt.r[0]) rt.r[0] = raw;
        if (raw > rt.r[1]) rt.r[1] = raw;
        const lo = rt.r[0],
          sp = rt.r[1] - rt.r[0] || 1,
          u = (2 * (raw - lo)) / sp - 1;
        // learn: the state from K steps ago should have predicted u now
        if (n.props.learn && rt.buf.length >= K) {
          const z = rt.buf[rt.buf.length - K],
            Pz = new Float64Array(M);
          let zPz = 0;
          for (let p = 0; p < M; p++) {
            let q = 0;
            for (let j = 0; j < M; j++) q += rt.Pm[p * M + j] * z[j];
            Pz[p] = q;
            zPz += z[p] * q;
          }
          const lamF = 0.999,
            g = 1 / (lamF + zPz);
          let yz = 0;
          for (let p = 0; p < M; p++) yz += rt.w[p] * z[p];
          const e = u - yz;
          for (let p = 0; p < M; p++) rt.w[p] += g * Pz[p] * e;
          for (let p = 0; p < M; p++)
            for (let j = 0; j < M; j++) rt.Pm[p * M + j] = (rt.Pm[p * M + j] - g * Pz[p] * Pz[j]) / lamF;
        }
        // drive the reservoir
        const x = rt.x,
          nx = new Float64Array(N);
        for (let p = 0; p < N; p++) {
          let q = Win[p] * u;
          for (let j = 0; j < N; j++) q += W[p * N + j] * x[j];
          nx[p] = (1 - a) * x[p] + a * Math.tanh(q);
        }
        rt.x = nx;
        const z = new Float64Array(M);
        z.set(nx);
        z[N] = 1;
        rt.buf.push(z);
        if (rt.buf.length > K + 2) rt.buf.shift();
        let yh = 0;
        for (let p = 0; p < M; p++) yh += rt.w[p] * z[p];
        const pred = lo + ((yh + 1) / 2) * sp,
          past = rt.yhq || [];
        past.push(pred);
        rt.yhq = past;
        if (past.length > K + 1) past.shift();
        const due = past.length > K ? past[0] : NaN; // prediction made K samples ago for now
        rt.u.push(t, raw);
        rt.yh.push(t, due);
        const err = Number.isFinite(due) ? raw - due : NaN;
        rt.er.push(t, err);
        if (Number.isFinite(err)) {
          rt.se = rt.se * 0.995 + err * err * 0.005;
          rt.sv = rt.sv * 0.995 + (raw - (lo + sp / 2)) ** 2 * 0.005;
        }
        rt.cnt++;
      }
    },
    badge: (n, rt) => (rt.cnt ? 'NRMSE ' + E.fmt(Math.sqrt(rt.se / (rt.sv || 1))) : ''),
    draw(ctx, n, rt, w, h) {
      const R = E.R;
      if (!rt.u.t.length) {
        R.empty('link a series (ODE, map, stock, …)');
        ctx.font = R.font(9);
        R.text(ctx, 'link a series (ODE, map, stock, …)', w / 2, h / 2, 9, { a: 'center' });
        return;
      }
      const L = 300,
        t = rt.u.t.slice(-L),
        u = rt.u.y.slice(-L),
        p = rt.yh.y.slice(-L);
      const A = R.axes(
        ctx,
        w,
        R.fig ? h : h - 14,
        R.range([t], 0),
        R.settle(rt, 'v', R.range([u.concat(p.filter(Number.isFinite))])),
        { xl: 't', b: 22 }
      );
      ctx.save();
      ctx.beginPath();
      ctx.rect(A.m.l, A.m.t, A.pw, A.ph);
      ctx.clip();
      ctx.lineWidth = 1.3;
      R.serie(ctx, 0, n);
      R.poly(ctx, t, u, A.X, A.Y);
      ctx.lineWidth = 1.3;
      R.serie(ctx, 1, n);
      R.poly(
        ctx,
        t,
        p.map(v => (Number.isFinite(v) ? v : NaN)),
        A.X,
        A.Y
      );
      ctx.restore();
      R.legend(ctx, [{ name: 'input ' + (rt.name || '') }, { name: 'prediction' }], A, n);
      ctx.setLineDash([]);
      ctx.font = R.font(8);
      R.note(
        ctx,
        R.clipText(
          ctx,
          `N=${rt.N} · NRMSE ${E.fmt(Math.sqrt(rt.se / (rt.sv || 1)))} · ${n.props.learn ? 'learning' : 'frozen'} · ${n.props.ahead | 0 || 1} ahead`,
          R.fig ? 1e9 : w - 12
        ),
        6,
        h - 4,
        8,
        { w: 700 }
      );
    },
    actions: [
      {
        label: 'FORGET READOUT',
        fn: n => {
          const rt = E.getRt(n),
            M = rt.N + 1;
          rt.w = new Float64Array(M);
          rt.Pm = new Float64Array(M * M);
          for (let i = 0; i < M; i++) rt.Pm[i * M + i] = 100;
          rt.se = 0;
        }
      }
    ]
  });

  // ================= LOSS LANDSCAPE =================
  E.reg('landscape', {
    label: 'Loss landscape',
    group: 'AI / NN',
    w: 280,
    h: 280,
    key: 'l',
    help: 'Optimiser on L(x, y). GD θ ← θ − η∇L, momentum, Adam. Stable while η·λmax(∇²L) < 2. Click to restart from a point.',
    props: {
      L: { def: '(1 - x)^2 + 5*(y - x^2)^2', kind: 'code', label: 'L(x, y) =' },
      range: { def: '-2, 2, -1, 3', kind: 'text', label: 'xmin, xmax, ymin, ymax' },
      opt: { def: 'gd', kind: 'sel', opts: ['gd', 'momentum', 'adam'], label: 'optimiser' },
      lr: { def: 0.02, kind: 'num', min: 0, max: 0.3, live: true, label: 'η learning rate' },
      beta: { def: 0.9, kind: 'num', min: 0, max: 0.999, live: true, label: 'β momentum' },
      start: { def: '-1.5, 2.5', kind: 'text' },
      rate: { def: 20, kind: 'num', live: true, label: 'steps / s' }
    },
    init(n) {
      const rt = { path: [], t: 0, acc: 0, hist: new E.Hist(), hx: new E.Hist(), hy: new E.Hist(), hg: new E.Hist() };
      try {
        rt.f = E.mkfn(['x', 'y'], `return (${E.prep(n.props.L)});`);
        rt.f(0.1, 0.2);
        const r = n.props.range.split(',').map(E.evalConst);
        if (r.length !== 4 || r.some(v => !Number.isFinite(v))) throw new Error('range needs 4 numbers');
        rt.r = r;
        const s = n.props.start.split(',').map(E.evalConst);
        rt.p = [s[0] || 0, s[1] || 0];
        rt.v = [0, 0];
        rt.m2 = [0, 0];
        rt.path.push(rt.p.slice());
        const G = 120,
          vals = new Float32Array(G * G),
          raw = new Float32Array(G * G);
        let lo = Infinity,
          hi = -Infinity;
        for (let j = 0; j < G; j++)
          for (let i = 0; i < G; i++) {
            const x = r[0] + ((r[1] - r[0]) * i) / (G - 1),
              y = r[3] - ((r[3] - r[2]) * j) / (G - 1),
              v = rt.f(x, y);
            raw[j * G + i] = v;
            if (Number.isFinite(v)) {
              lo = Math.min(lo, v);
              hi = Math.max(hi, v);
            }
          }
        for (let i = 0; i < G * G; i++)
          vals[i] = (Math.log1p(Math.max(0, raw[i] - lo)) / Math.log1p(hi - lo || 1)) * 0.55;
        rt.img = R.ditherImage(vals, G, G);
        rt.raw = raw;
        rt.G = G;
        rt.lo = lo;
        rt.hi = hi;
      } catch (e) {
        rt.err = e.message;
        rt.f = null;
      }
      return rt;
    },
    series(n) {
      const rt = E.getRt(n);
      return [
        { name: 'loss', t: rt.hist.t, y: rt.hist.y },
        { name: 'θx', t: rt.hx.t, y: rt.hx.y },
        { name: 'θy', t: rt.hy.t, y: rt.hy.y },
        { name: '|∇L|', t: rt.hg.t, y: rt.hg.y }
      ];
    },
    grad: (f, x, y) => {
      const h = 1e-5;
      return [(f(x + h, y) - f(x - h, y)) / (2 * h), (f(x, y + h) - f(x, y - h)) / (2 * h)];
    },
    hessMax(f, x, y) {
      const h = 1e-3,
        fxx = (f(x + h, y) - 2 * f(x, y) + f(x - h, y)) / (h * h),
        fyy = (f(x, y + h) - 2 * f(x, y) + f(x, y - h)) / (h * h),
        fxy = (f(x + h, y + h) - f(x + h, y - h) - f(x - h, y + h) + f(x - h, y - h)) / (4 * h * h);
      return Math.max(
        ...E.eig([
          [fxx, fxy],
          [fxy, fyy]
        ]).map(e => e[0])
      );
    },
    tick(n, rt, dt) {
      if (n.paused || !rt.f || rt.dead) return;
      rt.acc += dt * (+n.props.rate || 10);
      let k = 0;
      const T = E.types.landscape,
        p = n.props,
        lr = +p.lr,
        b = +p.beta;
      while (rt.acc >= 1 && k++ < 200) {
        rt.acc -= 1;
        rt.t++;
        const g = T.grad(rt.f, rt.p[0], rt.p[1]);
        if (p.opt === 'gd') {
          rt.p[0] -= lr * g[0];
          rt.p[1] -= lr * g[1];
        } else if (p.opt === 'momentum') {
          for (let i = 0; i < 2; i++) {
            rt.v[i] = b * rt.v[i] + g[i];
            rt.p[i] -= lr * rt.v[i];
          }
        } else {
          for (let i = 0; i < 2; i++) {
            rt.v[i] = b * rt.v[i] + (1 - b) * g[i];
            rt.m2[i] = 0.999 * rt.m2[i] + 0.001 * g[i] * g[i];
            const mh = rt.v[i] / (1 - Math.pow(b, rt.t)),
              vh = rt.m2[i] / (1 - Math.pow(0.999, rt.t));
            rt.p[i] -= (lr * mh) / (Math.sqrt(vh) + 1e-8);
          }
        }
        const L = rt.f(rt.p[0], rt.p[1]);
        if (!Number.isFinite(L) || Math.abs(rt.p[0]) > 1e6) {
          rt.dead = true;
          rt.err = 'diverged: η too large for the curvature';
          return;
        }
        rt.path.push(rt.p.slice());
        if (rt.path.length > 3000) rt.path.shift();
        rt.hist.push(rt.t, L);
        rt.hx.push(rt.t, rt.p[0]);
        rt.hy.push(rt.t, rt.p[1]);
        rt.hg.push(rt.t, Math.hypot(g[0], g[1]));
      }
    },
    badge: (n, rt) => n.props.opt.toUpperCase() + ' · step ' + rt.t,
    draw(ctx, n, rt, w, h) {
      if (!rt.f) return;
      const ph = h - 24,
        r = rt.r,
        X = x => ((x - r[0]) / (r[1] - r[0])) * w,
        Y = y => ((r[3] - y) / (r[3] - r[2])) * ph;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(rt.img, 0, 0, w, ph);
      ctx.imageSmoothingEnabled = true;
      ctx.save();
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 0.7;
      const G = rt.G,
        lv = 9;
      for (let q = 1; q <= lv; q++) {
        const L = rt.lo + Math.expm1((Math.log1p(rt.hi - rt.lo) * q) / (lv + 1));
        R.contour(
          ctx,
          rt.raw,
          G,
          G,
          L,
          i => (i / (G - 1)) * w,
          j => (j / (G - 1)) * ph
        );
      }
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#fff';
      R.poly(
        ctx,
        rt.path.map(p => p[0]),
        rt.path.map(p => p[1]),
        X,
        Y
      );
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = '#000';
      R.poly(
        ctx,
        rt.path.map(p => p[0]),
        rt.path.map(p => p[1]),
        X,
        Y
      );
      const c = rt.path[rt.path.length - 1];
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.arc(X(c[0]), Y(c[1]), 4, 0, 7);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, ph, w, 24);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, ph, w, 0.8);
      const lm = E.types.landscape.hessMax(rt.f, c[0], c[1]),
        q = +n.props.lr * lm;
      R.text(
        ctx,
        `L=${E.fmt(rt.f(c[0], c[1]))}  η·λmax(H)=${E.fmt(q)} ${n.props.opt === 'gd' ? (q < 2 ? '< 2 stable' : '> 2 UNSTABLE') : ''}`,
        6,
        ph + 15,
        9,
        { w: 700 }
      );
      ctx.restore();
    },
    press(n, x, y) {
      if (y < R.TB) return false;
      const rt = E.getRt(n);
      if (!rt.f) return false;
      const ph = n.h - R.TB - 24,
        r = rt.r,
        px = r[0] + (x / n.w) * (r[1] - r[0]),
        py = r[3] - ((y - R.TB) / ph) * (r[3] - r[2]);
      n.props.start = `${+px.toFixed(3)}, ${+py.toFixed(3)}`;
      rt.p = [px, py];
      rt.v = [0, 0];
      rt.m2 = [0, 0];
      rt.path = [[px, py]];
      rt.t = 0;
      rt.hist.clear();
      rt.dead = false;
      rt.err = null;
      E.ui.refresh();
      return 'done';
    }
  });
})();
