// EDDY complexity nodes: reaction–diffusion, Ising, boids, Kuramoto, replicator, Hopfield, entropy meter.
'use strict';
(() => {
  const R = E.R,
    TAU = Math.PI * 2;
  const hint = (ctx, w, h, s) => {
    R.empty(s);
    R.text(ctx, s, w / 2, h / 2, 9, { a: 'center', b: 'middle', c: '#888' });
  };
  const steps = (n, rt, dt, cap = 60) => {
    rt.acc = (rt.acc || 0) + dt * (+n.props.rate || 10);
    let k = 0;
    while (rt.acc >= 1 && k < cap) {
      rt.acc -= 1;
      k++;
    }
    if (k >= cap) rt.acc = 0;
    return k;
  };
  const fitImg = (ctx, cv, W, H, w, h) => {
    ctx.imageSmoothingEnabled = false;
    const s = Math.min(w / W, h / H),
      dw = W * s,
      dh = H * s;
    ctx.drawImage(cv, (w - dw) / 2, (h - dh) / 2, dw, dh);
    ctx.imageSmoothingEnabled = true;
    return { s, ox: (w - dw) / 2, oy: (h - dh) / 2 };
  };
  const cellAt = (n, rt, x, y) => {
    const w = n.w,
      h = n.h - R.TB,
      s = Math.min(w / rt.W, h / rt.H),
      ox = (w - rt.W * s) / 2,
      oy = (h - rt.H * s) / 2;
    const cx = ((x - ox) / s) | 0,
      cy = ((y - R.TB - oy) / s) | 0;
    return cx >= 0 && cy >= 0 && cx < rt.W && cy < rt.H ? [cx, cy] : null;
  };

  // ================= GRAY–SCOTT REACTION–DIFFUSION =================
  const GS = {
    spots: [0.035, 0.065],
    mitosis: [0.0367, 0.0649],
    coral: [0.0545, 0.062],
    waves: [0.014, 0.054],
    maze: [0.029, 0.057]
  };
  E.reg('rd', {
    label: 'Reaction–diffusion',
    group: 'SYSTEMS',
    w: 240,
    h: 240,
    key: 'y',
    help: 'Gray–Scott: u + 2v → 3v. Two diffusing chemicals self-organise into spots, stripes and dividing cells (Turing patterns). Click to seed.',
    props: {
      preset: { def: 'mitosis', kind: 'sel', opts: Object.keys(GS) },
      F: { def: 0.0367, kind: 'num', min: 0.005, max: 0.08, live: true, label: 'feed F' },
      k: { def: 0.0649, kind: 'num', min: 0.04, max: 0.075, live: true, label: 'kill k' },
      N: { def: 110, kind: 'num', label: 'grid' },
      rate: { def: 400, kind: 'num', live: true, label: 'steps / s' }
    },
    init(n) {
      const W = Math.max(32, Math.min(220, n.props.N | 0)),
        H = W,
        u = new Float32Array(W * H).fill(1),
        v = new Float32Array(W * H),
        r = E.rng(5);
      const seed = (cx, cy, rad) => {
        for (let y = -rad; y <= rad; y++)
          for (let x = -rad; x <= rad; x++) {
            const i = ((cy + y + H) % H) * W + ((cx + x + W) % W);
            u[i] = 0.5;
            v[i] = 0.25 + r() * 0.02;
          }
      };
      seed(W >> 1, H >> 1, 5);
      for (let i = 0; i < 6; i++) seed((r() * W) | 0, (r() * H) | 0, 3);
      const p = GS[n.props.preset];
      if (p && n.props._pre !== n.props.preset) {
        n.props.F = p[0];
        n.props.k = p[1];
        n.props._pre = n.props.preset;
      }
      return {
        W,
        H,
        u,
        v,
        u2: new Float32Array(W * H),
        v2: new Float32Array(W * H),
        t: 0,
        hist: new E.Hist(),
        cv: document.createElement('canvas'),
        seed
      };
    },
    series: n => {
      const rt = E.getRt(n);
      return [{ name: 'mean v', t: rt.hist.t, y: rt.hist.y }];
    },
    tick(n, rt, dt) {
      if (n.paused) return;
      const k = steps(n, rt, dt, 40),
        { W, H } = rt,
        F = +n.props.F,
        K = +n.props.k,
        Du = 0.2097,
        Dv = 0.105;
      for (let s = 0; s < k; s++) {
        const { u, v, u2, v2 } = rt;
        for (let y = 0; y < H; y++) {
          const ym = ((y - 1 + H) % H) * W,
            yp = ((y + 1) % H) * W,
            yc = y * W;
          for (let x = 0; x < W; x++) {
            const xm = (x - 1 + W) % W,
              xp = (x + 1) % W,
              i = yc + x,
              a = u[i],
              b = v[i];
            const lu = u[yc + xm] + u[yc + xp] + u[ym + x] + u[yp + x] - 4 * a,
              lv = v[yc + xm] + v[yc + xp] + v[ym + x] + v[yp + x] - 4 * b,
              r = a * b * b;
            u2[i] = a + Du * lu - r + F * (1 - a);
            v2[i] = b + Dv * lv + r - (F + K) * b;
          }
        }
        rt.u = u2;
        rt.v = v2;
        rt.u2 = u;
        rt.v2 = v;
        rt.t++;
      }
      if (k) {
        let m = 0;
        for (let i = 0; i < W * H; i += 7) m += rt.v[i];
        rt.hist.push(rt.t, m / ((W * H) / 7));
      }
    },
    badge: (n, rt) => 'F ' + E.fmt(+n.props.F) + ' k ' + E.fmt(+n.props.k),
    draw(ctx, n, rt, w, h) {
      const { W, H } = rt;
      R.grayImage(
        rt.v.map(x => Math.min(1, x * 3)),
        W,
        H,
        rt.cv
      );
      fitImg(ctx, rt.cv, W, H, w, h);
    },
    press(n, x, y) {
      if (y < R.TB) return false;
      const rt = E.getRt(n),
        c = cellAt(n, rt, x, y);
      if (c) rt.seed(c[0], c[1], 3);
      return 'done';
    }
  });

  // ================= ISING MODEL =================
  E.reg('ising', {
    label: 'Ising model',
    group: 'SYSTEMS',
    w: 240,
    h: 240,
    key: 'i',
    help: 'Spins ±1 on a lattice, Metropolis dynamics at temperature T. Below T꜀ ≈ 2.269 domains order; at T꜀ clusters of every size appear (criticality). Wire to PLOT for |m| and energy.',
    props: {
      T: { def: 2.27, kind: 'num', min: 0.5, max: 5, live: true, label: 'temperature T' },
      h: { def: 0, kind: 'num', min: -1, max: 1, live: true, label: 'field h' },
      L: { def: 96, kind: 'num', label: 'lattice L' },
      start: { def: 'hot', kind: 'sel', opts: ['hot', 'cold'] },
      rate: { def: 20, kind: 'num', live: true, label: 'sweeps / s' }
    },
    init(n) {
      const L = Math.max(16, Math.min(256, n.props.L | 0)),
        s = new Int8Array(L * L),
        r = E.rng(9);
      for (let i = 0; i < L * L; i++) s[i] = n.props.start === 'cold' ? 1 : r() < 0.5 ? 1 : -1;
      return { W: L, H: L, L, s, t: 0, m: new E.Hist(), e: new E.Hist(), cv: document.createElement('canvas') };
    },
    series: n => {
      const rt = E.getRt(n);
      return [
        { name: '|m|', t: rt.m.t, y: rt.m.y },
        { name: 'energy / spin', t: rt.e.t, y: rt.e.y }
      ];
    },
    tick(n, rt, dt) {
      if (n.paused) return;
      const k = steps(n, rt, dt, 10),
        { L, s } = rt,
        T = Math.max(0.01, +n.props.T),
        hf = +n.props.h,
        N = L * L,
        ex = [];
      for (let d = -8; d <= 8; d++) ex[d + 8] = Math.exp(-d / T);
      for (let q = 0; q < k; q++) {
        for (let it = 0; it < N; it++) {
          const i = (E.rand() * N) | 0,
            x = i % L,
            y = (i / L) | 0;
          const nb =
            s[y * L + ((x + 1) % L)] +
            s[y * L + ((x - 1 + L) % L)] +
            s[((y + 1) % L) * L + x] +
            s[((y - 1 + L) % L) * L + x];
          const dE = 2 * s[i] * (nb + hf);
          if (dE <= 0 || E.rand() < (hf ? Math.exp(-dE / T) : ex[(dE | 0) + 8])) s[i] = -s[i];
        }
        rt.t++;
      }
      if (k) {
        let M = 0,
          En = 0;
        for (let y = 0; y < L; y++)
          for (let x = 0; x < L; x++) {
            const v = s[y * L + x];
            M += v;
            En -= v * (s[y * L + ((x + 1) % L)] + s[((y + 1) % L) * L + x]) + hf * v;
          }
        rt.m.push(rt.t, Math.abs(M) / N);
        rt.e.push(rt.t, En / N);
      }
    },
    badge: (n, rt) => 'T ' + E.fmt(+n.props.T) + (Math.abs(n.props.T - 2.269) < 0.05 ? ' ≈ T꜀' : ''),
    draw(ctx, n, rt, w, h) {
      R.grayImage(
        Float32Array.from(rt.s, v => (v > 0 ? 1 : 0)),
        rt.L,
        rt.L,
        rt.cv
      );
      fitImg(ctx, rt.cv, rt.L, rt.L, w, h);
    }
  });

  // ================= BOIDS (flocking) =================
  E.reg('boids', {
    label: 'Flock (boids)',
    group: 'SYSTEMS',
    w: 280,
    h: 220,
    key: 'x',
    help: 'Reynolds boids: separation, alignment, cohesion. Three local rules, one global flock. Polarisation φ = |mean heading| is the order parameter (0 disorder, 1 a single direction).',
    props: {
      N: { def: 140, kind: 'num' },
      align: { def: 1, kind: 'num', min: 0, max: 3, live: true },
      cohesion: { def: 0.6, kind: 'num', min: 0, max: 3, live: true },
      separation: { def: 1.4, kind: 'num', min: 0, max: 3, live: true },
      noise: { def: 0.15, kind: 'num', min: 0, max: 1.5, live: true },
      radius: { def: 22, kind: 'num', min: 5, max: 60, live: true, label: 'vision radius' }
    },
    init(n) {
      const N = Math.max(5, Math.min(600, n.props.N | 0)),
        r = E.rng(4),
        b = [];
      for (let i = 0; i < N; i++) {
        const a = r() * TAU;
        b.push({ x: r() * 280, y: r() * 200, vx: Math.cos(a), vy: Math.sin(a) });
      }
      return { b, t: 0, phi: new E.Hist(), W: 280, H: 200 };
    },
    series: n => {
      const rt = E.getRt(n);
      return [{ name: 'polarisation φ', t: rt.phi.t, y: rt.phi.y }];
    },
    tick(n, rt, dt) {
      if (n.paused) return;
      const p = n.props,
        W = (rt.W = n.w),
        H = (rt.H = n.h - R.TB),
        B = rt.b,
        rad = +p.radius,
        r2 = rad * rad,
        sp = 60,
        h = Math.min(0.05 * E.doc.sim.speed, dt);
      for (const a of B) {
        let ax = 0,
          ay = 0,
          cx = 0,
          cy = 0,
          sx = 0,
          sy = 0,
          c = 0;
        for (const o of B) {
          if (o === a) continue;
          let dx = o.x - a.x,
            dy = o.y - a.y;
          if (dx > W / 2) dx -= W;
          else if (dx < -W / 2) dx += W;
          if (dy > H / 2) dy -= H;
          else if (dy < -H / 2) dy += H;
          const d2 = dx * dx + dy * dy;
          if (d2 > r2) continue;
          c++;
          ax += o.vx;
          ay += o.vy;
          cx += dx;
          cy += dy;
          if (d2 < r2 * 0.25) {
            sx -= dx / (d2 + 1);
            sy -= dy / (d2 + 1);
          }
        }
        if (c) {
          a.nvx = a.vx + (p.align * (ax / c - a.vx) + (p.cohesion * cx) / c / rad + p.separation * sx * 6) * h * 4;
          a.nvy = a.vy + (p.align * (ay / c - a.vy) + (p.cohesion * cy) / c / rad + p.separation * sy * 6) * h * 4;
        } else {
          a.nvx = a.vx;
          a.nvy = a.vy;
        }
        const ang = Math.atan2(a.nvy, a.nvx) + (E.rand() - 0.5) * p.noise;
        a.nvx = Math.cos(ang);
        a.nvy = Math.sin(ang);
      }
      let mx = 0,
        my = 0;
      for (const a of B) {
        a.vx = a.nvx;
        a.vy = a.nvy;
        a.x = (a.x + a.vx * sp * h + W) % W;
        a.y = (a.y + a.vy * sp * h + H) % H;
        mx += a.vx;
        my += a.vy;
      }
      rt.t += h;
      if ((rt.k = (rt.k || 0) + 1) % 3 === 0) rt.phi.push(rt.t, Math.hypot(mx, my) / B.length);
    },
    badge: (n, rt) => 'φ ' + E.fmt(rt.phi.y[rt.phi.y.length - 1] ?? 0),
    draw(ctx, n, rt, w, h) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.clip();
      ctx.fillStyle = '#111';
      for (const a of rt.b) {
        const c = a.vx,
          s = a.vy;
        ctx.beginPath();
        ctx.moveTo(a.x + c * 5, a.y + s * 5);
        ctx.lineTo(a.x - c * 3 - s * 2.4, a.y - s * 3 + c * 2.4);
        ctx.lineTo(a.x - c * 3 + s * 2.4, a.y - s * 3 - c * 2.4);
        ctx.fill();
      }
      ctx.restore();
    }
  });

  // ================= AGENT-BASED SIR =================
  // agents random-walk in a box; S catches it from any I within the contact radius at rate β per contact
  E.reg('agents', {
    label: 'Agent epidemic',
    group: 'SYSTEMS',
    w: 300,
    h: 260,
    help: 'Agent-based SIR. Each agent wanders; a susceptible within the contact radius of an infected one catches it at rate β per contact, and the infected recover at rate γ. Unlike the ODE, spread is local and noisy: lower the speed and outbreaks crawl as fronts. Click an agent to infect it.',
    props: {
      N: { def: 500, kind: 'num', label: 'agents' },
      I0: { def: 3, kind: 'num', label: 'initially infected' },
      radius: { def: 0.03, kind: 'num', min: 0.005, max: 0.1, live: true, label: 'contact radius' },
      beta: { def: 0.5, kind: 'num', min: 0, max: 3, live: true, label: 'β per contact' },
      gamma: { def: 0.08, kind: 'num', min: 0, max: 0.5, live: true, label: 'γ recovery' },
      wane: { def: 0, kind: 'num', min: 0, max: 0.05, live: true, label: 'waning immunity R→S' },
      speed: { def: 0.01, kind: 'num', min: 0, max: 0.05, live: true, label: 'step length' },
      still: { def: 0, kind: 'num', min: 0, max: 1, live: true, label: 'fraction staying home' },
      rate: { def: 12, kind: 'num', live: true, label: 'time / s' },
      seed: { def: 5, kind: 'num' }
    },
    init(n) {
      const N = Math.max(10, Math.min(3000, n.props.N | 0)),
        r = E.rng(n.props.seed | 0 || 5);
      const x = new Float64Array(N),
        y = new Float64Array(N),
        st = new Uint8Array(N),
        home = new Float64Array(N);
      for (let i = 0; i < N; i++) {
        x[i] = r();
        y[i] = r();
        home[i] = r();
      }
      for (let k = 0; k < Math.min(N, Math.max(0, n.props.I0 | 0)); k++) st[(r() * N) | 0] = 1;
      return {
        N,
        x,
        y,
        st,
        home,
        r,
        t: 0,
        acc: 0,
        hS: new E.Hist(),
        hI: new E.Hist(),
        hR: new E.Hist(),
        c: [0, 0, 0],
        peak: 0
      };
    },
    series(n) {
      const rt = E.getRt(n);
      return [
        { name: 'S', t: rt.hS.t, y: rt.hS.y },
        { name: 'I', t: rt.hI.t, y: rt.hI.y },
        { name: 'R', t: rt.hR.t, y: rt.hR.y }
      ];
    },
    tick(n, rt, dt) {
      if (n.paused) return;
      const p = n.props,
        h = 0.1;
      rt.acc += dt * (+p.rate || 10);
      let k = 0;
      const { N, x, y, st, home, r } = rt,
        rad = Math.max(0.002, +p.radius),
        G = Math.max(1, Math.min(60, Math.floor(1 / rad))),
        cell = new Int32Array(N),
        head = new Int32Array(G * G);
      while (rt.acc >= h && k++ < 40) {
        rt.acc -= h;
        rt.t += h;
        const sp = +p.speed,
          still = +p.still;
        for (let i = 0; i < N; i++) {
          if (home[i] < still) continue;
          const a = r() * 6.2832;
          x[i] = (x[i] + Math.cos(a) * sp + 1) % 1;
          y[i] = (y[i] + Math.sin(a) * sp + 1) % 1;
        }
        // spatial hash of infected agents
        head.fill(-1);
        for (let i = 0; i < N; i++)
          if (st[i] === 1) {
            const c = (((x[i] * G) | 0) % G) + G * (((y[i] * G) | 0) % G);
            cell[i] = head[c];
            head[c] = i;
          }
        const pI = 1 - Math.exp(-+p.beta * h),
          pR = 1 - Math.exp(-+p.gamma * h),
          pW = 1 - Math.exp(-+p.wane * h),
          r2 = rad * rad,
          next = st.slice();
        for (let i = 0; i < N; i++) {
          if (st[i] === 0) {
            const cx = (x[i] * G) | 0,
              cy = (y[i] * G) | 0;
            let m = 0;
            for (let dy = -1; dy <= 1; dy++)
              for (let dx = -1; dx <= 1; dx++) {
                const c = ((cx + dx + G) % G) + G * ((cy + dy + G) % G);
                for (let j = head[c]; j >= 0; j = cell[j]) {
                  let ex = Math.abs(x[j] - x[i]),
                    ey = Math.abs(y[j] - y[i]);
                  if (ex > 0.5) ex = 1 - ex;
                  if (ey > 0.5) ey = 1 - ey;
                  if (ex * ex + ey * ey < r2) m++;
                }
              }
            if (m && r() < 1 - Math.pow(1 - pI, m)) next[i] = 1;
          } else if (st[i] === 1) {
            if (r() < pR) next[i] = 2;
          } else if (pW && r() < pW) next[i] = 0;
        }
        st.set(next);
        const c = [0, 0, 0];
        for (let i = 0; i < N; i++) c[st[i]]++;
        rt.c = c;
        rt.peak = Math.max(rt.peak, c[1]);
        rt.hS.push(rt.t, c[0]);
        rt.hI.push(rt.t, c[1]);
        rt.hR.push(rt.t, c[2]);
      }
    },
    badge: (n, rt) => `I ${rt.c[1]} · peak ${rt.peak}`,
    draw(ctx, n, rt, w, h) {
      const ph = h - 22,
        col = R.colorOn(n),
        { N, x, y, st } = rt;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, ph);
      ctx.clip();
      const fill = [col ? '#fff' : '#fff', col ? R.SER[1] : '#000', col ? R.SER[0] : '#9a9a9a'];
      for (const s of [2, 0, 1]) {
        ctx.fillStyle = fill[s];
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        for (let i = 0; i < N; i++)
          if (st[i] === s) {
            const px = 3 + x[i] * (w - 6),
              py = 3 + y[i] * (ph - 6),
              rr = s === 1 ? 3 : 2.2;
            ctx.moveTo(px + rr, py);
            ctx.arc(px, py, rr, 0, 6.2832);
          }
        ctx.fill();
        if (s === 0) ctx.stroke();
      }
      ctx.restore();
      // stacked S | I | R bar
      let x0 = 0;
      const c = rt.c;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, ph, w, 0.8);
      [1, 2, 0].forEach(s => {
        const ww = (c[s] / N) * w;
        ctx.fillStyle = fill[s];
        ctx.fillRect(x0, ph + 3, ww, 8);
        x0 += ww;
      });
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 0.6;
      ctx.strokeRect(0.5, ph + 3, w - 1, 8);
      R.text(ctx, `S ${c[0]}  I ${c[1]}  R ${c[2]}   t=${E.fmt(rt.t)}`, 6, h - 2, 8, { w: 700 });
    },
    press(n, px, py) {
      const rt = E.getRt(n),
        w = n.w,
        ph = n.h - R.TB - 22,
        X = (px - 3) / (w - 6),
        Y = (py - R.TB - 3) / (ph - 6);
      let b = -1,
        bd = 0.003;
      for (let i = 0; i < rt.N; i++) {
        const d = (rt.x[i] - X) ** 2 + (rt.y[i] - Y) ** 2;
        if (d < bd) {
          bd = d;
          b = i;
        }
      }
      if (b >= 0) {
        rt.st[b] = 1;
        return 'done';
      }
    },
    csv(n) {
      const rt = E.getRt(n);
      return [['t', 'S', 'I', 'R'], ...rt.hS.t.map((t, i) => [t, rt.hS.y[i], rt.hI.y[i], rt.hR.y[i]])];
    },
    actions: [
      {
        label: 'INFECT 5',
        fn: n => {
          const rt = E.getRt(n);
          for (let k = 0; k < 5; k++) {
            const i = (E.rand() * rt.N) | 0;
            if (rt.st[i] === 0) rt.st[i] = 1;
          }
        }
      }
    ]
  });

  // ================= KURAMOTO OSCILLATORS =================
  E.reg('kuramoto', {
    label: 'Kuramoto oscillators',
    group: 'DYNAMICS',
    w: 240,
    h: 240,
    key: 'z',
    help: 'dθᵢ/dt = ωᵢ + (K/N) Σ sin(θⱼ − θᵢ). Fireflies, neurons, power grids: above a critical coupling K꜀ = 2/(πg(0)) the crowd synchronises. r = |⟨e^{iθ}⟩| measures coherence.',
    props: {
      N: { def: 80, kind: 'num' },
      K: { def: 1.8, kind: 'num', min: 0, max: 5, live: true, label: 'coupling K' },
      spread: { def: 1, kind: 'num', min: 0, max: 3, live: true, label: 'frequency spread γ' }
    },
    init(n) {
      const N = Math.max(2, Math.min(500, n.props.N | 0)),
        r = E.rng(7);
      const th = Float64Array.from({ length: N }, () => r() * TAU),
        w0 = Float64Array.from({ length: N }, () => Math.tan(Math.PI * (r() - 0.5)) * 0.5);
      return { th, w0, N, t: 0, r: new E.Hist() };
    },
    series: n => {
      const rt = E.getRt(n);
      return [{ name: 'coherence r', t: rt.r.t, y: rt.r.y }];
    },
    tick(n, rt, dt) {
      if (n.paused) return;
      const { th, w0, N } = rt,
        K = +n.props.K,
        g = +n.props.spread,
        h = Math.min(0.05 * E.doc.sim.speed, dt) * 2;
      let C = 0,
        S = 0;
      for (let i = 0; i < N; i++) {
        C += Math.cos(th[i]);
        S += Math.sin(th[i]);
      }
      C /= N;
      S /= N;
      const r = Math.hypot(C, S),
        psi = Math.atan2(S, C);
      for (let i = 0; i < N; i++)
        th[i] = (th[i] + (Math.max(-20, Math.min(20, w0[i] * g)) + K * r * Math.sin(psi - th[i])) * h) % TAU;
      rt.t += h;
      rt.psi = psi;
      rt.rr = r;
      if ((rt.k = (rt.k || 0) + 1) % 2 === 0) rt.r.push(rt.t, r);
    },
    badge: (n, rt) => 'r ' + E.fmt(rt.rr ?? 0),
    draw(ctx, n, rt, w, h) {
      const cx = w / 2,
        cy = h / 2,
        R0 = Math.min(w, h) / 2 - 16;
      ctx.strokeStyle = '#ccc';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, R0, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = '#000';
      for (let i = 0; i < rt.N; i++) {
        const a = rt.th[i];
        ctx.beginPath();
        ctx.arc(cx + R0 * Math.cos(a), cy + R0 * Math.sin(a), 2.6, 0, TAU);
        ctx.fill();
      }
      const r = rt.rr || 0,
        a = rt.psi || 0;
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#000';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + R0 * r * Math.cos(a), cy + R0 * r * Math.sin(a));
      ctx.stroke();
      R.text(ctx, 'r = ' + E.fmt(r), cx, cy + 14, 9, { a: 'center', c: '#666' });
    }
  });

  // ================= REPLICATOR DYNAMICS =================
  const GAMES = {
    'rock-paper-scissors': '0 -1 1\n1 0 -1\n-1 1 0',
    'hawk-dove-retaliator': '-1 2 -1\n0 1 0.9\n-1 1.1 1',
    'stag hunt (2)': '4 0\n3 3',
    'prisoner’s dilemma (2)': '3 0\n5 1'
  };
  E.reg('replicator', {
    label: 'Replicator dynamics',
    group: 'DYNAMICS',
    w: 250,
    h: 230,
    key: 'j',
    help: 'ẋᵢ = xᵢ((Ax)ᵢ − xᵀAx). Strategies grow when they beat the population average: evolutionary game theory. Three strategies are drawn on the simplex.',
    props: {
      game: { def: 'rock-paper-scissors', kind: 'sel', opts: Object.keys(GAMES) },
      A: { def: GAMES['rock-paper-scissors'], kind: 'code', label: 'payoff matrix A' },
      eps: { def: 0.15, kind: 'num', min: -0.5, max: 0.5, live: true, label: 'diagonal ε (RPS)' }
    },
    init(n) {
      if (n.props._g !== n.props.game) {
        n.props.A = GAMES[n.props.game];
        n.props._g = n.props.game;
      }
      const A = String(n.props.A)
          .trim()
          .split('\n')
          .map(r =>
            r
              .trim()
              .split(/[\s,]+/)
              .map(Number)
          ),
        k = A.length;
      if (!k || A.some(r => r.length !== k || r.some(v => !Number.isFinite(v))))
        throw new Error('A must be a square numeric matrix');
      const x = Float64Array.from({ length: k }, (_, i) => (i + 1) / ((k * (k + 1)) / 2));
      return { A, k, x, t: 0, h: Array.from({ length: k }, () => new E.Hist()), trail: [] };
    },
    series: n => {
      const rt = E.getRt(n);
      return rt.h.map((q, i) => ({ name: 'x' + (i + 1), t: q.t, y: q.y }));
    },
    tick(n, rt, dt) {
      if (n.paused) return;
      const { A, k, x } = rt,
        h = Math.min(0.05 * E.doc.sim.speed, dt),
        e = n.props.game === 'rock-paper-scissors' ? +n.props.eps : 0;
      for (let s = 0; s < 4; s++) {
        const f = A.map((r, i) => r.reduce((a, v, j) => a + (v + (i === j ? e : 0)) * x[j], 0)),
          fb = f.reduce((a, v, i) => a + v * x[i], 0);
        let sum = 0;
        for (let i = 0; i < k; i++) {
          x[i] = Math.max(1e-9, x[i] + (h / 4) * x[i] * (f[i] - fb));
          sum += x[i];
        }
        for (let i = 0; i < k; i++) x[i] /= sum;
      }
      rt.t += h;
      rt.h.forEach((q, i) => q.push(rt.t, x[i]));
      if (k === 3) {
        rt.trail.push([x[0], x[1], x[2]]);
        if (rt.trail.length > 1500) rt.trail.shift();
      }
    },
    badge: (n, rt) => Array.from(rt.x, v => E.fmt(v)).join(' · '),
    draw(ctx, n, rt, w, h) {
      if (rt.k !== 3) {
        const bw = w / rt.k - 10;
        rt.x.forEach((v, i) => {
          R.ditherFill(ctx, 6 + i * (bw + 10), h - 20 - (h - 40) * v, bw, (h - 40) * v, 0.6);
          R.text(ctx, 'x' + (i + 1) + ' ' + E.fmt(v), 6 + i * (bw + 10), h - 6, 9);
        });
        return;
      }
      const s = Math.min(w - 40, (h - 32) / 0.87),
        P = [
          [w / 2, 12],
          [w / 2 - s / 2, 12 + s * 0.866],
          [w / 2 + s / 2, 12 + s * 0.866]
        ];
      const pt = x => [
        x[0] * P[0][0] + x[1] * P[1][0] + x[2] * P[2][0],
        x[0] * P[0][1] + x[1] * P[1][1] + x[2] * P[2][1]
      ];
      ctx.strokeStyle = '#bbb';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(...P[0]);
      ctx.lineTo(...P[1]);
      ctx.lineTo(...P[2]);
      ctx.closePath();
      ctx.stroke();
      // flow field: direction of ẋ at a barycentric grid, so the simplex shows where every mixture goes, not just the one trail
      const e = n.props.game === 'rock-paper-scissors' ? +n.props.eps : 0,
        A = rt.A,
        G = 9;
      const vel = x => {
        const f = A.map((r, i) => r.reduce((a, v, j) => a + (v + (i === j ? e : 0)) * x[j], 0)),
          fb = f.reduce((a, v, i) => a + v * x[i], 0);
        return x.map((v, i) => v * (f[i] - fb));
      };
      ctx.strokeStyle = '#aaa';
      ctx.lineWidth = 0.8;
      for (let i = 1; i < G; i++)
        for (let j = 1; i + j < G; j++) {
          const x = [i / G, j / G, (G - i - j) / G],
            v = vel(x),
            a = pt(x),
            b = pt([x[0] + v[0], x[1] + v[1], x[2] + v[2]]),
            dx = b[0] - a[0],
            dy = b[1] - a[1],
            L = Math.hypot(dx, dy);
          if (L < 1e-6) continue;
          const ux = (dx / L) * 7,
            uy = (dy / L) * 7;
          ctx.beginPath();
          ctx.moveTo(a[0] - ux / 2, a[1] - uy / 2);
          ctx.lineTo(a[0] + ux / 2, a[1] + uy / 2);
          ctx.lineTo(a[0] + ux / 2 - ux * 0.35 + uy * 0.25, a[1] + uy / 2 - uy * 0.35 - ux * 0.25);
          ctx.moveTo(a[0] + ux / 2, a[1] + uy / 2);
          ctx.lineTo(a[0] + ux / 2 - ux * 0.35 - uy * 0.25, a[1] + uy / 2 - uy * 0.35 + ux * 0.25);
          ctx.stroke();
        }
      // vertices are pure strategies (fixed points); interior Nash point when it exists
      P.forEach(q => {
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = '#000';
        ctx.beginPath();
        ctx.arc(q[0], q[1], 2.5, 0, TAU);
        ctx.fill();
        ctx.stroke();
      });
      if (n.props.game === 'rock-paper-scissors') {
        const c = pt([1 / 3, 1 / 3, 1 / 3]);
        ctx.beginPath();
        ctx.arc(c[0], c[1], 3, 0, TAU);
        ctx.fillStyle = e > 0 ? '#000' : '#fff';
        ctx.fill();
        ctx.stroke();
        R.text(ctx, e > 0 ? 'stable mix' : e < 0 ? 'unstable mix' : 'centre', c[0], c[1] + 13, 8, {
          a: 'center',
          c: '#666'
        });
      }
      (n.props.game === 'rock-paper-scissors' ? ['rock', 'paper', 'scissors'] : ['S1', 'S2', 'S3']).forEach((l, i) =>
        R.text(ctx, l, P[i][0] + [7, -14, 14][i], P[i][1] + (i ? 14 : 4), 9, {
          a: i === 2 ? 'right' : 'left',
          c: '#444'
        })
      );
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      rt.trail.forEach((x, i) => {
        const p = pt(x);
        i ? ctx.lineTo(...p) : ctx.moveTo(...p);
      });
      ctx.stroke();
      const p = pt(rt.x);
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.arc(p[0], p[1], 3.5, 0, TAU);
      ctx.fill();
    },
    press(n, x, y) {
      if (y < R.TB || E.getRt(n).k !== 3) return false;
      const rt = E.getRt(n),
        w = n.w,
        h = n.h - R.TB,
        s = Math.min(w - 40, (h - 32) / 0.87),
        P = [
          [w / 2, 12],
          [w / 2 - s / 2, 12 + s * 0.866],
          [w / 2 + s / 2, 12 + s * 0.866]
        ],
        py = y - R.TB;
      const d = (P[1][1] - P[2][1]) * (P[0][0] - P[2][0]) + (P[2][0] - P[1][0]) * (P[0][1] - P[2][1]),
        a = ((P[1][1] - P[2][1]) * (x - P[2][0]) + (P[2][0] - P[1][0]) * (py - P[2][1])) / d,
        b = ((P[2][1] - P[0][1]) * (x - P[2][0]) + (P[0][0] - P[2][0]) * (py - P[2][1])) / d,
        c = 1 - a - b;
      if (a > 0 && b > 0 && c > 0) {
        rt.x[0] = a;
        rt.x[1] = b;
        rt.x[2] = c;
        rt.trail = [];
      }
      return 'done';
    }
  });

  // ================= HOPFIELD MEMORY =================
  const GL = [
    '0111001000010000100001110',
    '1111110001100011000111111',
    '1000101010001000101010001',
    '0010001110111110111000100'
  ];
  E.reg('hopfield', {
    label: 'Hopfield memory',
    group: 'AI / NN',
    w: 260,
    h: 220,
    help: 'Associative memory: Hebbian weights Wᵢⱼ = Σ ξᵢξⱼ store patterns as energy minima. A corrupted cue rolls downhill to the nearest memory. Capacity ≈ 0.14 N. Click cells to corrupt.',
    props: {
      patterns: { def: 3, kind: 'num', min: 1, max: 4, label: 'stored patterns' },
      noise: { def: 0.3, kind: 'num', min: 0, max: 0.5, label: 'cue noise' },
      T: { def: 0, kind: 'num', min: 0, max: 1, live: true, label: 'temperature' },
      rate: { def: 40, kind: 'num', live: true, label: 'updates / s (×N/10)' }
    },
    init(n) {
      const S = 5,
        Z = 3,
        W = S * Z,
        N = W * W,
        P = Math.max(1, Math.min(4, n.props.patterns | 0)),
        r = E.rng(2);
      const pats = GL.slice(0, P).map(g => {
        const v = new Int8Array(N);
        for (let y = 0; y < W; y++)
          for (let x = 0; x < W; x++) v[y * W + x] = g[((y / Z) | 0) * S + ((x / Z) | 0)] === '1' ? 1 : -1;
        return v;
      });
      const Wt = new Float32Array(N * N);
      for (const p of pats)
        for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (i !== j) Wt[i * N + j] += (p[i] * p[j]) / N;
      const s = Int8Array.from(pats[0], v => (r() < +n.props.noise ? -v : v));
      return {
        W,
        H: W,
        N,
        Wt,
        pats,
        s,
        t: 0,
        ov: pats.map(() => new E.Hist()),
        en: new E.Hist(),
        cv: document.createElement('canvas'),
        cue: 0
      };
    },
    series: n => {
      const rt = E.getRt(n);
      return rt.ov
        .map((q, i) => ({ name: 'overlap m' + (i + 1), t: q.t, y: q.y }))
        .concat([{ name: 'energy', t: rt.en.t, y: rt.en.y }]);
    },
    tick(n, rt, dt) {
      if (n.paused) return;
      const k = steps(n, rt, dt, 60),
        { N, Wt, s } = rt,
        T = +n.props.T;
      for (let q = 0; q < k * Math.max(1, (N / 10) | 0); q++) {
        const i = (E.rand() * N) | 0;
        let hsum = 0;
        for (let j = 0; j < N; j++) hsum += Wt[i * N + j] * s[j];
        s[i] = T > 0 ? (E.rand() < 1 / (1 + Math.exp((-2 * hsum) / T)) ? 1 : -1) : hsum >= 0 ? 1 : -1;
      }
      if (k) {
        rt.t++;
        rt.pats.forEach((p, a) => {
          let m = 0;
          for (let i = 0; i < N; i++) m += p[i] * s[i];
          rt.ov[a].push(rt.t, m / N);
        });
        let e = 0;
        for (let i = 0; i < N; i += 1) for (let j = 0; j < N; j += 1) e -= 0.5 * Wt[i * N + j] * s[i] * s[j];
        rt.en.push(rt.t, e);
      }
    },
    actions: [
      {
        label: 'NEXT CUE',
        fn: n => {
          const rt = E.getRt(n);
          rt.cue = (rt.cue + 1) % rt.pats.length;
          const p = rt.pats[rt.cue];
          for (let i = 0; i < rt.N; i++) rt.s[i] = E.rand() < +n.props.noise ? -p[i] : p[i];
        }
      }
    ],
    badge: (n, rt) => {
      const m = rt.ov.map(q => q.y[q.y.length - 1] ?? 0),
        b = m.reduce((a, v, i) => (Math.abs(v) > Math.abs(m[a]) ? i : a), 0);
      return 'm' + (b + 1) + ' ' + E.fmt(m[b]);
    },
    draw(ctx, n, rt, w, h) {
      const { W } = rt,
        side = Math.min(h - 8, w * 0.6);
      R.grayImage(
        Float32Array.from(rt.s, v => (v > 0 ? 1 : 0)),
        W,
        W,
        rt.cv
      );
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(rt.cv, 4, (h - side) / 2, side, side);
      ctx.imageSmoothingEnabled = true;
      const x0 = side + 14,
        ps = Math.min(28, (h - 10) / rt.pats.length - 6);
      rt.pats.forEach((p, a) => {
        const c = document.createElement('canvas');
        R.grayImage(
          Float32Array.from(p, v => (v > 0 ? 1 : 0)),
          W,
          W,
          c
        );
        const y = 4 + a * (ps + 6);
        ctx.imageSmoothingEnabled = false;
        ctx.globalAlpha = 0.85;
        ctx.drawImage(c, x0, y, ps, ps);
        ctx.globalAlpha = 1;
        ctx.imageSmoothingEnabled = true;
        const m = rt.ov[a].y[rt.ov[a].y.length - 1] ?? 0;
        ctx.fillStyle = '#000';
        ctx.fillRect(x0 + ps + 4, y + ps / 2 - 2, Math.max(0, m) * (w - x0 - ps - 8), 4);
      });
    },
    press(n, x, y) {
      if (y < R.TB) return false;
      const rt = E.getRt(n),
        h = n.h - R.TB,
        side = Math.min(h - 8, n.w * 0.6),
        cx = (((x - 4) / side) * rt.W) | 0,
        cy = (((y - R.TB - (h - side) / 2) / side) * rt.W) | 0;
      if (cx >= 0 && cy >= 0 && cx < rt.W && cy < rt.W)
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const X = cx + dx,
              Y = cy + dy;
            if (X >= 0 && Y >= 0 && X < rt.W && Y < rt.W) rt.s[Y * rt.W + X] *= -1;
          }
      return 'done';
    }
  });

  // ================= ENTROPY / INFORMATION METER =================
  // ================= INFORMATION FLOW: mutual information and transfer entropy =================
  // plug-in estimators on equal-width bins over a sliding window; bias is ~ (bins−1)²/(2N ln2) bits
  const binIdx = (y, B) => {
    let lo = Infinity,
      hi = -Infinity;
    for (const v of y) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    const w = hi - lo || 1;
    return y.map(v => Math.min(B - 1, Math.max(0, (((v - lo) / w) * B) | 0)));
  };
  const Hc = (counts, N) => {
    let h = 0;
    for (const c of counts.values())
      if (c) {
        const p = c / N;
        h -= p * Math.log2(p);
      }
    return h;
  };
  const cnt = keys => {
    const m = new Map();
    for (const k of keys) m.set(k, (m.get(k) || 0) + 1);
    return m;
  };
  E.info = {
    mi: (a, b, B, lag = 0) => {
      const N = Math.min(a.length, b.length) - lag;
      if (N < 8) return NaN;
      const x = [],
        y = [];
      for (let i = 0; i < N; i++) {
        x.push(a[i]);
        y.push(b[i + lag]);
      }
      return Hc(cnt(x), N) + Hc(cnt(y), N) - Hc(cnt(x.map((v, i) => v * B + y[i])), N);
    },
    // T(X→Y) = H(Y'|Y) − H(Y'|Y,X) with one-step histories
    te: (x, y, B) => {
      const N = Math.min(x.length, y.length) - 1;
      if (N < 8) return NaN;
      const y1 = [],
        yy = [],
        yx = [],
        yyx = [];
      for (let i = 0; i < N; i++) {
        y1.push(y[i]);
        yy.push(y[i + 1] * B + y[i]);
        yx.push(y[i] * B + x[i]);
        yyx.push((y[i + 1] * B + y[i]) * B + x[i]);
      }
      return Hc(cnt(yy), N) - Hc(cnt(y1), N) - Hc(cnt(yyx), N) + Hc(cnt(yx), N);
    },
    binIdx
  };
  E.variant('graph', 'info', {
    label: 'Information flow',
    group: 'VIEWS',
    w: 320,
    h: 280,
    sink: true,
    help: "How much knowing one series tells you about another. MI matrix: shared information in bits (symmetric, catches nonlinear links that correlation misses). TE matrix: transfer entropy row → column, the directed flow (does the past of X improve the prediction of Y beyond Y's own past?). Lagged MI: MI(x(t), x(t+τ)); its first minimum is a good embedding delay.",
    accepts: s => !!E.type(s).series,
    title: n =>
      'INFORMATION ← ' +
      (E.inputs(n)
        .map(s => s.label || s.props.name || s.type)
        .join(', ') || '…'),
    props: {
      mode: { def: 'MI', kind: 'sel', opts: ['MI', 'TE', 'lagged MI'] },
      window: { def: 1000, kind: 'num', label: 'window N' },
      bins: { def: 8, kind: 'num', min: 2, max: 32, label: 'bins per axis' },
      every: { def: 1, kind: 'num', label: 'use every k-th sample' },
      lags: { def: 60, kind: 'num', label: 'lagged MI: max τ (samples)' }
    },
    init: () => ({ k: 0 }),
    draw(ctx, n, rt, w, h) {
      const R = E.R,
        S = E.views.allSeries(n).slice(0, 6),
        p = n.props,
        B = Math.max(2, Math.min(32, p.bins | 0)),
        ev = Math.max(1, p.every | 0);
      const msg = s => {
        R.empty(s);
        ctx.font = R.font(9);
        R.text(ctx, s, w / 2, h / 2, 9, { a: 'center' });
      };
      if (!S.length) return msg('link series (ODE, map, stocks, …)');
      if (S[0].y.length < 40) return msg('collecting samples… (press ▶)');
      if (rt.k++ % 8 === 0 || !rt.M) {
        const N = Math.max(40, p.window | 0),
          L = Math.min(...S.map(s => s.y.length)),
          X = S.map(s =>
            binIdx(
              s.y.slice(-Math.min(L, N * ev)).filter((_, i) => i % ev === 0),
              B
            )
          );
        rt.names = S.map(s => s.name);
        rt.N = X[0].length;
        rt.mode = p.mode;
        if (p.mode === 'lagged MI') {
          const T = Math.max(2, Math.min((rt.N / 2) | 0, p.lags | 0));
          rt.lag = [];
          for (let t = 0; t <= T; t++) rt.lag.push(E.info.mi(X[0], X[0], B, t));
          rt.lmin = rt.lag.findIndex(
            (v, i) => i > 0 && i < rt.lag.length - 1 && v < rt.lag[i - 1] && v <= rt.lag[i + 1]
          );
        } else
          rt.M = X.map((a, i) =>
            X.map((b, j) => (p.mode === 'TE' ? (i === j ? NaN : E.info.te(a, b, B)) : E.info.mi(a, b, B)))
          );
        rt.bias = (B - 1) ** 2 / (2 * rt.N * Math.LN2);
      }
      if (p.mode === 'lagged MI') {
        if (!rt.lag) return msg('…');
        const xs = rt.lag.map((_, i) => i * ev),
          A = R.axes(ctx, w, h, [0, xs[xs.length - 1]], R.settle(rt, 'lag', [0, Math.max(...rt.lag) * 1.08]), {
            xl: 'τ (samples)',
            yl: 'MI (bits)',
            b: 30
          });
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = R.serCol(n, 0);
        R.poly(ctx, xs, rt.lag, A.X, A.Y);
        ctx.strokeStyle = '#000';
        if (rt.lmin > 0) {
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(A.X(xs[rt.lmin]), A.m.t);
          ctx.lineTo(A.X(xs[rt.lmin]), A.m.t + A.ph);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.font = R.font(8);
        R.note(
          ctx,
          R.clipText(
            ctx,
            `${rt.names[0]} · N=${rt.N} · first minimum τ=${rt.lmin > 0 ? xs[rt.lmin] : '–'}`,
            R.fig ? 1e9 : w - 12
          ),
          6,
          h - 4,
          8,
          { w: 700 }
        );
        return;
      }
      if (!rt.M || rt.mode !== p.mode) return msg('…');
      const K = rt.M.length,
        fs = R.fig ? 9 : 8,
        long = (ctx.font = R.font(fs)) && Math.max(...rt.names.map(q => ctx.measureText(q).width)),
        // a figure makes room for the whole names, sloped above the columns
        left = R.fig ? Math.min(w * 0.3, long + 8) : 56,
        top = R.fig ? Math.min(h * 0.3, long * 0.6 + 14) : 24,
        side = R.fig ? Math.min(60, long * 0.83 + 4) : 10,
        cell = Math.max(14, Math.min((w - left - side) / K, (h - top - (R.fig ? 4 : 30)) / K));
      let mx = 0;
      rt.M.forEach(r =>
        r.forEach(v => {
          if (Number.isFinite(v) && v > mx) mx = v;
        })
      );
      for (let i = 0; i < K; i++) {
        ctx.font = R.font(fs);
        R.text(ctx, R.clipText(ctx, rt.names[i], left - 6), left - 4, top + i * cell + cell / 2 + 3, fs, {
          a: 'right'
        });
        ctx.save();
        ctx.translate(left + i * cell + cell / 2 + 3, top - 3);
        ctx.rotate(-0.6);
        R.text(ctx, R.clipText(ctx, rt.names[i], R.fig ? w * 0.3 : 50), 0, 0, fs);
        ctx.restore();
        for (let j = 0; j < K; j++) {
          const v = rt.M[i][j],
            x = left + j * cell,
            y = top + i * cell;
          if (Number.isFinite(v)) {
            ctx.fillStyle = R.shade(Math.max(0, v) / (mx || 1), n);
            ctx.fillRect(x, y, cell, cell);
          }
          ctx.lineWidth = 0.6;
          ctx.strokeRect(x, y, cell, cell);
          if (cell > 26 && Number.isFinite(v)) {
            const f = Math.max(0, v) / (mx || 1);
            ctx.fillStyle = f > (R.colorOn(n) ? 0.6 : 0.5) ? '#fff' : '#000';
            ctx.font = R.font(fs);
            ctx.textAlign = 'center';
            ctx.fillText(E.fmt(+v.toPrecision(3)), x + cell / 2, y + cell / 2 + 3);
            ctx.textAlign = 'left';
          }
        }
      }
      ctx.fillStyle = '#000';
      ctx.font = R.font(8);
      R.note(
        ctx,
        R.clipText(
          ctx,
          `${p.mode === 'TE' ? 'row → column, bits' : 'bits, diagonal = entropy H'} · N=${rt.N} · bias ≈ ${E.fmt(rt.bias)}`,
          R.fig ? 1e9 : w - 12
        ),
        6,
        h - 4,
        8,
        { w: 700 }
      );
    },
    csv: n => {
      const rt = E.getRt(n);
      if (rt.mode === 'lagged MI' && rt.lag)
        return [['tau', 'MI_bits'], ...rt.lag.map((v, i) => [i * Math.max(1, n.props.every | 0), v])];
      if (!rt.M) return null;
      return [
        [rt.mode === 'TE' ? 'from\\to' : '', ...rt.names],
        ...rt.M.map((r, i) => [rt.names[i], ...r.map(v => (Number.isFinite(v) ? v : ''))])
      ];
    }
  });

  E.variant('graph', 'entropy', {
    label: 'Entropy meter',
    group: 'VIEWS',
    w: 290,
    h: 200,
    sink: true,
    help: 'Information in a signal. Shannon H of the value distribution (bits) and permutation entropy of ordinal patterns (Bandt–Pompe): ≈0 for periodic, ≈1 for noise, in between for chaos and complexity.',
    accepts: s => !!(E.type(s).series || E.type(s).samples),
    title: n => {
      const s = E.inputs(n)[0];
      return 'ENTROPY' + (s ? ' · ' + (s.label || (s.props.name || E.type(s).label).toUpperCase()) : '');
    },
    props: {
      window: { def: 400, kind: 'num', label: 'window N' },
      bins: { def: 16, kind: 'num' },
      order: { def: 4, kind: 'num', min: 3, max: 6, label: 'pattern order d' }
    },
    init: () => ({ H: [], P: [], last: 0 }),
    tick(n, rt) {
      const s = E.inputs(n)[0];
      if (!s) return;
      const t = E.type(s),
        now = E.fixedBudget ? ((rt.f = (rt.f || 0) + 1) * 1000) / 60 : performance.now();
      if (now - rt.last < 120) return;
      rt.last = now;
      const v = (t.series ? (t.series(s)[0] || { y: [] }).y : t.samples(s))
        .slice(-Math.max(20, n.props.window | 0))
        .filter(Number.isFinite);
      if (v.length < 20) return;
      let lo = Infinity,
        hi = -Infinity;
      for (const x of v) {
        if (x < lo) lo = x;
        if (x > hi) hi = x;
      }
      const B = Math.max(2, n.props.bins | 0),
        c = new Array(B).fill(0);
      for (const x of v) c[hi > lo ? Math.min(B - 1, (((x - lo) / (hi - lo)) * B) | 0) : 0]++;
      let H = 0;
      for (const k of c)
        if (k) {
          const p = k / v.length;
          H -= p * Math.log2(p);
        }
      const d = Math.max(3, Math.min(6, n.props.order | 0)),
        pm = new Map();
      let tot = 0;
      for (let i = 0; i + d <= v.length; i++) {
        const key = [...Array(d).keys()].sort((a, b) => v[i + a] - v[i + b]).join('');
        pm.set(key, (pm.get(key) || 0) + 1);
        tot++;
      }
      let P = 0;
      for (const k of pm.values()) {
        const p = k / tot;
        P -= p * Math.log2(p);
      }
      let f = 1;
      for (let i = 2; i <= d; i++) f *= i;
      rt.H.push(H / Math.log2(B));
      rt.P.push(P / Math.log2(f));
      if (rt.H.length > 300) {
        rt.H.shift();
        rt.P.shift();
      }
      rt.cur = { H, Hn: H / Math.log2(B), P: P / Math.log2(f) };
    },
    series: n => {
      const rt = E.getRt(n),
        t = rt.H.map((_, i) => i);
      return [
        { name: 'Shannon H (norm.)', t, y: rt.H },
        { name: 'permutation entropy', t, y: rt.P }
      ];
    },
    badge: (n, rt) => (rt.cur ? 'H ' + E.fmt(rt.cur.H) + ' bits' : ''),
    draw(ctx, n, rt, w, h) {
      if (!E.inputs(n)[0]) return hint(ctx, w, h, 'link any animated node');
      if (!rt.cur) return hint(ctx, w, h, 'collecting…');
      const bar = (y, lab, v) => {
        R.text(ctx, lab, 10, y, 9, { c: '#555' });
        ctx.fillStyle = '#eee';
        ctx.fillRect(10, y + 4, w - 70, 8);
        R.ditherFill(ctx, 10, y + 4, (w - 70) * v, 8, 0.85);
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 0.8;
        ctx.strokeRect(10, y + 4, w - 70, 8);
        R.text(ctx, E.fmt(v), w - 52, y + 12, 10, { w: 700 });
      };
      bar(16, 'Shannon H / Hmax', rt.cur.Hn);
      bar(48, 'permutation entropy', rt.cur.P);
      // history on a 0–1 scale with the three regimes shaded, so the line reads as ordered / complex / random
      const top = 72,
        L0 = 30,
        ph = h - top - 20,
        pw = w - L0 - 10,
        Y = v => top + ph - v * ph;
      ctx.fillStyle = '#f3f3f3';
      ctx.fillRect(L0, Y(0.3), pw, Y(0) - Y(0.3));
      ctx.fillRect(L0, Y(1), pw, Y(0.92) - Y(1));
      R.text(ctx, 'ordered', L0 + pw - 4, Y(0) - 4, 8, { a: 'right', c: '#888' });
      R.text(ctx, 'random', L0 + pw - 4, Y(1) + 9, 8, { a: 'right', c: '#888' });
      R.text(ctx, 'complex', L0 + pw - 4, Y(0.61) + 3, 8, { a: 'right', c: '#888' });
      ctx.strokeStyle = '#999';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(L0, top, pw, ph);
      [0, 0.5, 1].forEach(v => R.text(ctx, String(v), L0 - 4, Y(v) + 3, 8, { a: 'right', c: '#666' }));
      R.text(ctx, 'last ' + rt.H.length + ' readings', L0, top + ph + 12, 8, { c: '#666' });
      if (R.fig)
        R.legend(
          ctx,
          [
            { name: 'permutation entropy', c: '#000', dash: [], i: 0 },
            { name: 'Shannon entropy', c: '#999', dash: [3, 3], i: 1 }
          ],
          { m: { l: L0, t: top }, pw, ph }
        );
      else R.text(ctx, '— perm.   - - Shannon', L0 + pw, top + ph + 12, 8, { a: 'right', c: '#666' });
      [
        [rt.H, '#999', [3, 3]],
        [rt.P, '#000', []]
      ].forEach(([a, c, d]) => {
        ctx.strokeStyle = c;
        ctx.setLineDash(d);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        a.forEach((v, i) => {
          const x = L0 + (pw * i) / 299,
            y = Y(v);
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        });
        ctx.stroke();
      });
      ctx.setLineDash([]);
    }
  });
})();
