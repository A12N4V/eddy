// EDDY templates: worked models, each a plain document built in code (same shape as exported JSON).
'use strict';
(() => {
  let ids = 0;
  const B = () => {
    const doc = { nodes: [], links: [], sim: { dt: 0.05, method: 'rk4', speed: 1 } };
    const N = (type, x, y, props = {}, w, h) => {
      if (type === 'note' && props && props.text) h = noteH(props, w || E.defOf(type).w);
      const t = E.defOf(type),
        id = 'n' + (++ids).toString(36) + Math.random().toString(36).slice(2, 5);
      doc.nodes.push({
        id,
        type: t.family || type,
        x,
        y,
        w: w || t.w,
        h: h || t.h,
        props: Object.assign(E.defaults(type, props), props)
      });
      return id;
    };
    const L = (a, b, sign = '+', o = {}) => {
      const to = doc.nodes.find(n => n.id === b);
      doc.links.push(
        Object.assign(
          {
            id: 'l' + (++ids).toString(36),
            from: a,
            to: b,
            sign: E.types[to.type].sink ? '' : sign,
            delay: false,
            bend: E.types[to.type].sink ? 0 : 0.12
          },
          o
        )
      );
    };
    const F = (x, y, name, eq, from, to) => N('flow', x, y, { name, eq, from: from || '', to: to || '' });
    return { doc, N, L, F };
  };
  E.tplB = B;
  // the height a note's text takes, wrapped as the note node wraps it (the font is monospaced: 0.6 em a character)
  function noteH(props, w) {
    const px = +props.size || 10;
    let y = 6 + px;
    for (const raw of props.text.split('\n')) {
      const sz = raw.startsWith('#') ? px * 1.25 : px,
        most = Math.floor((w - 14) / (sz * 0.6));
      let len = 0,
        lines = 1;
      for (const wd of raw.replace(/^#+\s*/, '').split(' ')) {
        const n = [...wd].length;
        if (len && len + 1 + n > most) {
          lines++;
          len = n;
        } else len += (len ? 1 : 0) + n;
      }
      y += lines * sz * 1.35;
    }
    return Math.ceil((y - px * 0.75) / 5) * 5;
  }
  const T = (E.templates = []);
  const add = (group, name, note, build, extra = {}) => T.push(Object.assign({ group, name, note, build }, extra));

  // ================= STOCK & FLOW =================
  add('STOCK & FLOW', 'Logistic growth', 'one stock, births vs crowding', () => {
    const { doc, N, L, F } = B();
    const P = N('stock', 260, 120, { name: 'P', init: '10' });
    const b = F(80, 132, 'births', 'r * P * (1 - P / K)', '', P);
    const r = N('param', 40, 240, { name: 'r', value: 0.5, min: 0, max: 2 }),
      K = N('param', 220, 240, { name: 'K', value: 100, min: 10, max: 300 });
    L(r, b);
    L(K, b, '-');
    L(P, b, '+', { bend: -0.35 });
    const pl = N('plot', 470, 80, { legend: true });
    L(P, pl);
    L(b, pl);
    N(
      'note',
      40,
      320,
      {
        text: '# LOGISTIC\ndP/dt = r P (1 − P/K)\nR loop: P → births → P.  B loop: crowding through K.\nDrag r and K; press SPACE.'
      },
      400,
      80
    );
    doc.sim.T = 40;
    return doc;
  });
  add('STOCK & FLOW', 'Predator–prey', 'Lotka–Volterra as two stocks', () => {
    const { doc, N, L, F } = B();
    const H = N('stock', 240, 80, { name: 'prey', init: '40' }),
      W = N('stock', 240, 300, { name: 'pred', init: '9' });
    const hb = F(60, 92, 'prey_births', 'a * prey', '', H),
      hd = F(450, 92, 'predation', 'b * prey * pred', H, '');
    const wb = F(60, 312, 'pred_births', 'c * prey * pred', '', W),
      wd = F(450, 312, 'pred_deaths', 'd * pred', W, '');
    const a = N('param', 40, 180, { name: 'a', value: 0.6, min: 0, max: 2 }),
      b = N('param', 430, 180, { name: 'b', value: 0.025, min: 0, max: 0.1 });
    const c = N('param', 40, 400, { name: 'c', value: 0.01, min: 0, max: 0.05 }),
      d = N('param', 430, 400, { name: 'd', value: 0.4, min: 0, max: 2 });
    L(a, hb);
    L(H, hb, '+', { bend: 0.3 });
    L(b, hd);
    L(W, hd, '+');
    L(c, wb);
    L(H, wb, '+');
    L(d, wd);
    L(W, wd, '+', { bend: -0.3 });
    const pl = N('plot', 660, 40);
    L(H, pl);
    L(W, pl);
    const ph = N(
      'phase',
      660,
      270,
      { xv: 'prey', yv: 'pred', field: false, nullclines: false, fixed: false },
      300,
      280
    );
    L(H, ph);
    L(W, ph);
    doc.sim.dt = 0.05;
    return doc;
  });
  // Hudson's Bay Company pelt counts in thousands, 1900-1920 (via P. Howard, Texas A&M; also the Stan case study)
  add(
    'STOCK & FLOW',
    'Lynx and hare: fitted to data',
    'Lotka–Volterra with parameters estimated from 21 years of pelts',
    () => {
      const { doc, N, L, F } = B();
      const H = N('stock', 240, 80, { name: 'hare', init: '30' }),
        W = N('stock', 240, 300, { name: 'lynx', init: '4' });
      const hb = F(60, 92, 'hare_births', 'a * hare', '', H),
        hd = F(450, 92, 'predation', 'b * hare * lynx', H, '');
      const wb = F(60, 312, 'lynx_births', 'c * hare * lynx', '', W),
        wd = F(450, 312, 'lynx_deaths', 'd * lynx', W, '');
      const a = N('param', 40, 180, { name: 'a', value: 0.8, min: 0, max: 2 }),
        b = N('param', 430, 180, { name: 'b', value: 0.05, min: 0, max: 0.1 });
      const c = N('param', 40, 400, { name: 'c', value: 0.02, min: 0, max: 0.1 }),
        d = N('param', 430, 400, { name: 'd', value: 0.5, min: 0, max: 2 });
      L(a, hb);
      L(H, hb, '+', { bend: 0.3 });
      L(b, hd);
      L(W, hd, '+');
      L(c, wb);
      L(H, wb, '+');
      L(d, wd);
      L(W, wd, '+', { bend: -0.3 });
      L(H, N('fit', 660, 40, {}, 380, 230));
      L(W, N('fit', 660, 300, {}, 380, 230));
      doc.sim.dt = 0.05;
      const hare = [
          30, 47.2, 70.2, 77.4, 36.3, 20.6, 18.1, 21.4, 22, 25.4, 27.1, 40.3, 57, 76.6, 52.3, 19.5, 11.2, 7.6, 14.6,
          16.2, 24.7
        ],
        lynx = [
          4, 6.1, 9.8, 35.2, 59.4, 41.7, 19, 13, 8.3, 9.1, 7.4, 8, 12.3, 19.5, 45.7, 51.1, 29.7, 15.8, 9.7, 10.1, 8.6
        ];
      doc.fit = {
        csv: 'year,hare,lynx\n' + hare.map((v, i) => [1900 + i, v, lynx[i]].join(',')).join('\n'),
        map: { hare: 'hare', lynx: 'lynx' },
        free: { a: [0, 2], b: [0, 0.1], c: [0, 0.1], d: [0, 2], hare: [5, 100], lynx: [1, 50] },
        t0: 1900,
        weight: 'relative'
      };
      return doc;
    }
  );
  add('STOCK & FLOW', 'Bass diffusion', 'adoption via advertising + word of mouth', () => {
    const { doc, N, L, F } = B();
    const Pp = N('stock', 40, 120, { name: 'potential', init: 'M' }),
      A = N('stock', 440, 120, { name: 'adopters', init: '0' });
    const ad = F(260, 132, 'adoption', 'potential * (p + q * adopters / M)', Pp, A);
    const p = N('param', 140, 260, { name: 'p', value: 0.03, min: 0, max: 0.2 }),
      q = N('param', 300, 260, { name: 'q', value: 0.38, min: 0, max: 1 }),
      M = N('param', 460, 260, { name: 'M', value: 1000, min: 100, max: 5000 });
    L(p, ad);
    L(q, ad);
    L(A, ad, '+', { bend: 0.4 });
    L(Pp, ad, '+');
    const pl = N('plot', 660, 60);
    L(A, pl);
    L(ad, pl);
    N(
      'note',
      40,
      340,
      {
        text: '# BASS MODEL\nadoption = P (p + q A / M)\np innovation, q imitation. S-curve of adopters, bell of adoption.'
      },
      460,
      70
    );
    doc.sim.T = 30;
    return doc;
  });
  add('STOCK & FLOW', 'Noisy demand, delayed supply', 'delay + noise + sweep over the delay time', () => {
    const { doc, N, L, F } = B();
    const S = N('stock', 320, 60, { name: 'inventory', init: '40' });
    const arr = F(100, 72, 'arrivals', 'supply', '', S),
      sales = F(560, 72, 'sales', 'demand', S, '');
    const dm = N('var', 560, 200, { name: 'demand', eq: 'max(0, 10 + shock)' });
    const nz = N('noise', 560, 320, { name: 'shock', kind: 'pink', sd: 2, tau: 3, seed: 7 });
    const pd = N('delay', 340, 330, { name: 'perceived', input: 'demand', time: '2', kind: 'smooth1' });
    const od = N('var', 120, 200, { name: 'orders', eq: 'max(0, perceived + (goal - inventory) / adj)' });
    const sp = N('delay', 100, 330, { name: 'supply', input: 'orders', time: 'D', kind: 'smooth3', init: '10' });
    const g = N('param', 40, 470, { name: 'goal', value: 40, min: 0, max: 80 }),
      adj = N('param', 220, 470, { name: 'adj', value: 2, min: 0.5, max: 10 }),
      D = N('param', 400, 470, { name: 'D', value: 4, min: 0.5, max: 10 });
    L(nz, dm);
    L(dm, sales);
    L(dm, pd);
    L(pd, od);
    L(g, od);
    L(S, od, '-');
    L(adj, od, '-');
    L(od, sp);
    L(D, sp);
    L(sp, arr);
    const pl = N('plot', 800, 40);
    L(S, pl);
    L(dm, pl);
    L(sp, pl);
    N(
      'sweep',
      800,
      280,
      { param: 'D', from: '0.5', to: '10', runs: 10, T: 60, out: 'inventory', show: 'trajectories' },
      340,
      230
    );
    N(
      'note',
      800,
      530,
      {
        text: '# DELAY + NOISE\nSupply arrives through a 3rd-order delay of D. Pink noise drives demand.\nThe sweep reruns the model for D from 0.5 to 10: switch show to range to see where it starts to swing.'
      },
      340,
      80
    );
    doc.sim.T = 80;
    return doc;
  });
  add('STOCK & FLOW', 'Goal seeking with delay', 'inventory control, oscillation', () => {
    const { doc, N, L, F } = B();
    const S = N('stock', 300, 60, { name: 'inventory', init: '20' }),
      O = N('stock', 300, 260, { name: 'pipeline', init: '0' });
    const ord = F(80, 272, 'orders', 'max(0, demand + (goal - inventory - pipeline * w) / tau)', '', O);
    const arr = F(300, 170, 'arrivals', 'pipeline / delay', O, S);
    const sh = F(540, 72, 'shipments', 'demand', S, '');
    const g = N('param', 40, 140, { name: 'goal', value: 60, min: 0, max: 120 }),
      tau = N('param', 40, 370, { name: 'tau', value: 2, min: 0.5, max: 10 }),
      dl = N('param', 520, 260, { name: 'delay', value: 4, min: 0.5, max: 12 });
    const w = N('param', 220, 370, { name: 'w', value: 0, min: 0, max: 1 }),
      dm = N('var', 560, 170, { name: 'demand', eq: '10 + (t > 20 ? 5 : 0)' });
    L(g, ord);
    L(S, ord, '-', { bend: 0.3 });
    L(tau, ord, '-');
    L(O, ord, '-');
    L(w, ord, '-');
    L(dl, arr, '-');
    L(dm, sh);
    L(dm, ord);
    const pl = N('plot', 760, 40);
    L(S, pl);
    L(O, pl);
    L(ord, pl);
    N(
      'note',
      760,
      280,
      {
        text: '# SUPPLY LINE\nw = 0 ignores the pipeline → overshoot and ringing.\nRaise w toward 1 to damp it (Sterman’s beer game lesson).'
      },
      340,
      80
    );
    doc.sim.T = 80;
    return doc;
  });

  // ================= CAUSAL LOOPS =================
  add('CAUSAL LOOPS', 'Limits to growth', 'archetype, fire signals around loops', () => {
    const { doc, N, L } = B();
    const e = N('concept', 60, 140, { name: 'effort' }),
      p = N('concept', 260, 40, { name: 'performance' }),
      s = N('concept', 460, 140, { name: 'slowing' }),
      c = N('concept', 260, 260, { name: 'constraint', init: 0.3 });
    L(e, p);
    L(p, e, '+', { bend: 0.25 });
    L(p, s);
    L(c, s);
    L(s, p, '-', { bend: 0.25 });
    N(
      'note',
      40,
      400,
      {
        text: '# LIMITS TO GROWTH\nR1: effort ↔ performance.  B1: performance → slowing ⊣ performance.\nClick ▲ / ▼ on a concept to fire a signal; watch it travel and decay.'
      },
      520,
      80
    );
    return doc;
  });
  add('CAUSAL LOOPS', 'Shifting the burden', 'symptomatic vs fundamental fix', () => {
    const { doc, N, L } = B();
    const pr = N('concept', 260, 160, { name: 'problem', init: 0.7 }),
      sy = N('concept', 60, 40, { name: 'quick fix' }),
      fu = N('concept', 460, 40, { name: 'real fix' }),
      se = N('concept', 260, 340, { name: 'side effect' });
    L(pr, sy);
    L(sy, pr, '-', { bend: 0.25 });
    L(pr, fu, '+', { delay: true });
    L(fu, pr, '-', { bend: 0.25, delay: true });
    L(sy, se);
    L(se, fu, '-');
    N(
      'note',
      560,
      220,
      {
        text: '# SHIFTING THE BURDEN\nB1 quick, B2 delayed ‖, R via side effect.\nThe R loop erodes the fundamental solution.'
      },
      300,
      90
    );
    return doc;
  });
  add('CAUSAL LOOPS', 'Viable System Model', 'Beer’s S1–S5 as a notated figure', () => {
    const { doc, N, L } = B();
    const f = N(
      'frame',
      0,
      0,
      {
        fig: 'FIG 1',
        title: 'VIABLE SYSTEM MODEL',
        caption: 'Stafford Beer. S1 operations, S2 coordination, S3 control, S3* audit, S4 intelligence, S5 policy.'
      },
      760,
      520
    );
    const s5 = N('concept', 320, 40, { name: 'S5 policy' }),
      s4 = N('concept', 160, 140, { name: 'S4 future' }),
      s3 = N('concept', 480, 140, { name: 'S3 control' });
    const s2 = N('concept', 320, 260, { name: 'S2 coord' }),
      a = N('concept', 140, 370, { name: 'S1 op A' }),
      b = N('concept', 320, 390, { name: 'S1 op B' }),
      c = N('concept', 500, 370, { name: 'S1 op C' });
    L(s4, s5);
    L(s3, s5);
    L(s4, s3);
    L(s3, s4);
    L(s5, s3, '-');
    L(s3, s2);
    L(s2, a, '-');
    L(s2, b, '-');
    L(s2, c, '-');
    L(a, s3);
    L(b, s3);
    L(c, s3);
    L(s3, a, '-');
    N('note', 600, 260, { text: '# VARIETY\nV(controller) ≥ V(system)\n(Ashby).', box: false }, 150, 70);
    void f;
    return doc;
  });

  // ================= CONTINUOUS DYNAMICS =================
  add(
    'CONTINUOUS',
    'Lorenz attractor',
    'chaos, strange attractor',
    () => {
      const { doc, N, L } = B();
      const o = N('ode', 40, 60);
      const ph = N(
        'phase',
        320,
        40,
        { xv: 'x', yv: 'z', field: false, nullclines: false, fixed: false, trail: 4000 },
        360,
        340
      );
      L(o, ph);
      const pl = N('plot', 720, 40, { window: 30 }, 380, 200);
      L(o, pl);
      const sp = N('spectrum', 720, 270, { var: 'x' });
      L(o, sp);
      const rc = N('recur', 40, 290, { N: 300 }, 240, 260);
      L(o, rc);
      N(
        'note',
        320,
        410,
        {
          text: '# LORENZ 1963\nẋ = σ(y − x), ẏ = x(ρ − z) − y, ż = xy − βz\nρ > 24.74 → chaos. Drag ρ in the inspector.\nLyapunov exponent λ₁ ≈ 0.9.'
        },
        380,
        80
      );
      return doc;
    },
    { start: true, play: true }
  );
  add(
    'CONTINUOUS',
    'Lorenz in 3D',
    'the butterfly, rotated in perspective',
    () => {
      const { doc, N, L } = B();
      const o = N('ode', 40, 60, { spf: 6 });
      const v = N('proj3d', 320, 40, { trail: 5000, spin: 10 }, 420, 420);
      L(o, v);
      const r = N('ode', 40, 300, {
        eqs: 'dx/dt = -y - z\ndy/dt = x + a*y\ndz/dt = b + z*(x - c)',
        params: 'a = 0.2 [0, 0.4]\nb = 0.2 [0, 2]\nc = 5.7 [1, 12]',
        init: 'x=1, y=1, z=0',
        dt: 0.02,
        spf: 6
      });
      const v2 = N('proj3d', 780, 40, { trail: 5000, spin: -8 }, 380, 420);
      L(r, v2);
      N(
        'note',
        40,
        520,
        {
          text: '# THREE DIMENSIONS\nA 2-D projection crosses itself; the 3-D flow never does (uniqueness of solutions).\nLeft: Lorenz. Right: Rössler, one fold per loop. Drag a view to rotate it; raise c in Rössler for period doubling.'
        },
        420,
        100
      );
      return doc;
    },
    { play: true }
  );
  add(
    'CONTINUOUS',
    'Van der Pol',
    'limit cycle, nullclines, fixed point',
    () => {
      const { doc, N, L } = B();
      const o = N('ode', 40, 60, {
        eqs: 'dx/dt = y\ndy/dt = mu*(1 - x^2)*y - x',
        params: 'mu = 1.5 [0, 5]',
        init: 'x=0.5, y=0',
        dt: 0.02
      });
      const ph = N('phase', 320, 40, { range: '-3, 3, -5, 5' }, 340, 340);
      L(o, ph);
      const pl = N('plot', 700, 40);
      L(o, pl);
      const sp = N('spectrum', 700, 280, { var: 'x' });
      L(o, sp);
      N(
        'note',
        40,
        300,
        {
          text: '# VAN DER POL\nμ > 0: unstable spiral at 0, stable limit cycle.\nClick the phase plane to drop seeds; shift-click moves the state.'
        },
        260,
        120
      );
      return doc;
    },
    { play: true }
  );
  add(
    'CONTINUOUS',
    'Pitchfork bifurcation',
    '1-D normal form with potential',
    () => {
      const { doc, N, L } = B();
      const o = N('ode', 40, 60, {
        eqs: 'dx/dt = r*x - x^3',
        params: 'r = 0.5 [-1, 1]',
        init: 'x=0.05',
        dt: 0.02,
        spf: 2
      });
      const pt = N('potential', 320, 40, { range: '-1.6, 1.6' });
      L(o, pt);
      const bf = N('bifur', 660, 40, { var: 'x', keep: 1 });
      L(o, bf);
      const pl = N('plot', 320, 310);
      L(o, pl);
      N(
        'note',
        40,
        280,
        {
          text: '# PITCHFORK\nẋ = r x − x³,  V(x) = −r x²/2 + x⁴/4\nr < 0: one well. r > 0: two wells, symmetry breaks.\nDrag across the bifurcation diagram to set r.'
        },
        260,
        120
      );
      return doc;
    },
    { play: true }
  );
  add(
    'CONTINUOUS',
    'Hopf: Brusselator',
    'supercritical Hopf, chemical oscillator',
    () => {
      const { doc, N, L } = B();
      const o = N('ode', 40, 60, {
        eqs: 'dx/dt = a - (b + 1)*x + x^2*y\ndy/dt = b*x - x^2*y',
        params: 'a = 1 [0.2, 3]\nb = 2.5 [0, 5]',
        init: 'x=1, y=1',
        dt: 0.02
      });
      const ph = N('phase', 320, 40, { range: '0, 4, 0, 5' }, 340, 340);
      L(o, ph);
      const bf = N('bifur', 700, 40, { param: 'b', var: 'x' });
      L(o, bf);
      N(
        'note',
        40,
        300,
        {
          text: '# BRUSSELATOR\nFixed point (a, b/a) loses stability at b = 1 + a².\nWatch the classification flip from spiral to cycle.'
        },
        260,
        110
      );
      return doc;
    },
    { play: true }
  );

  // ================= COMPUTATIONAL BIOLOGY =================
  // each loads a system from the ODE model library (js/lib.js) and wires the views that show its point
  const bio = (name, model, note, views, extra = {}) =>
    add(
      'BIOLOGY',
      name,
      note,
      () => {
        const { doc, N, L } = B(),
          m = E.ODE_LIB[model];
        const o = N(
          'ode',
          40,
          60,
          { model, eqs: m.eqs, params: m.params, init: m.init, dt: m.dt, spf: extra.spf || 4 },
          250,
          230
        );
        const vp = (id, v) => {
          doc.nodes.find(q => q.id === id).vp = v;
          return id;
        };
        views({ N, L, o, vp });
        N(
          'note',
          40,
          320,
          { text: '# ' + model.toUpperCase() + '\n' + m.note + (extra.tip ? '\n' + extra.tip : '') },
          250,
          150
        );
        return doc;
      },
      { play: true }
    );
  bio(
    'Repressilator',
    'Repressilator',
    'synthetic gene oscillator, 3-gene ring',
    ({ N, L, o, vp }) => {
      L(
        o,
        vp(N('plot', 330, 40, { vars: 'p1 p2 p3', window: 60, legend: true }, 400, 220), {
          title: 'Repressor proteins',
          xl: 'time',
          yl: 'protein',
          color: true
        })
      );
      L(o, N('phase', 330, 290, { xv: 'p1', yv: 'p2', field: false, nullclines: false, trail: 3000 }, 260, 240));
      L(
        o,
        vp(N('bifur', 610, 290, { param: 'n', var: 'p1', lo: '1', hi: '3' }, 300, 240), {
          title: 'Hill coefficient n',
          xl: 'n',
          yl: 'p1 extrema'
        })
      );
    },
    { tip: 'Lower n toward 1 or a below ~15 and the ring stops oscillating.' }
  );
  bio(
    'Genetic toggle switch',
    'Toggle switch',
    'bistable memory from mutual repression',
    ({ N, L, o, vp }) => {
      L(
        o,
        vp(N('phase', 330, 40, { xv: 'u', yv: 'v', range: '0, 4, 0, 4' }, 340, 330), {
          title: 'Two stable states',
          xl: 'repressor u',
          yl: 'repressor v'
        })
      );
      L(
        o,
        vp(N('bifur', 700, 40, { param: 'a1', var: 'u', lo: '0', hi: '6' }, 320, 230), {
          title: 'Hysteresis in a1',
          xl: 'a1',
          yl: 'u'
        })
      );
      L(o, N('plot', 700, 300, { legend: true }, 320, 180));
    },
    { tip: 'Click the phase plane on either side of the separatrix: each seed falls into a different state.' }
  );
  bio(
    'Circadian clock (Goodwin)',
    'Goodwin clock',
    'negative feedback loop, Hill n > 8',
    ({ N, L, o, vp }) => {
      L(
        o,
        vp(N('plot', 330, 40, { window: 200, legend: true }, 400, 220), {
          title: 'mRNA, protein, repressor',
          xl: 'time (h)',
          color: true
        })
      );
      L(
        o,
        vp(N('bifur', 330, 290, { param: 'n', var: 'z', lo: '4', hi: '16' }, 320, 240), {
          title: 'Onset of rhythm',
          xl: 'Hill n',
          yl: 'z'
        })
      );
      L(o, N('spectrum', 670, 290, { var: 'z' }, 280, 240));
    },
    { spf: 8 }
  );
  bio('Neuron: FitzHugh–Nagumo', 'FitzHugh–Nagumo', 'excitable spikes, cubic nullcline', ({ N, L, o, vp }) => {
    L(
      o,
      vp(N('phase', 330, 40, { xv: 'v', yv: 'w', range: '-2.5, 2.5, -1, 2.5' }, 340, 330), {
        xl: 'voltage v',
        yl: 'recovery w'
      })
    );
    L(
      o,
      vp(N('plot', 700, 40, { vars: 'v w', window: 120, legend: true }, 340, 200), {
        title: 'Spike train',
        color: true
      })
    );
    L(
      o,
      vp(N('bifur', 700, 270, { param: 'I', var: 'v', lo: '0', hi: '1.5' }, 340, 220), {
        title: 'Hopf in input current',
        xl: 'I',
        yl: 'v'
      })
    );
  });
  bio(
    'Neuron: Hodgkin–Huxley',
    'Hodgkin–Huxley',
    'action potentials from Na⁺ and K⁺ gates',
    ({ N, L, o, vp }) => {
      L(
        o,
        vp(N('plot', 330, 40, { vars: 'V', window: 60, legend: false }, 420, 200), {
          title: 'Membrane potential',
          xl: 'time (ms)',
          yl: 'V (mV)'
        })
      );
      L(
        o,
        vp(N('plot', 330, 270, { vars: 'm h n', window: 60, legend: true }, 420, 200), {
          title: 'Gating variables',
          xl: 'time (ms)',
          color: true
        })
      );
      L(
        o,
        vp(
          N(
            'phase',
            780,
            40,
            { xv: 'V', yv: 'n', field: false, nullclines: false, range: '-80, 50, 0.2, 0.8' },
            300,
            280
          ),
          { xl: 'V', yl: 'n' }
        )
      );
    },
    { spf: 20, tip: 'Drop I below ~6 to silence it; around 6–9 it is bistable (rest and spiking).' }
  );
  bio('Enzyme kinetics', 'Michaelis–Menten (mass action)', 'S + E ⇌ C → P, quasi-steady state', ({ N, L, o, vp }) => {
    L(
      o,
      vp(N('plot', 330, 40, { legend: true }, 420, 260), {
        title: 'Substrate to product',
        xl: 'time',
        yl: 'concentration',
        color: true
      })
    );
    L(
      o,
      vp(N('phase', 330, 330, { xv: 'S', yv: 'C', field: false, range: '0, 10, 0, 1' }, 300, 240), {
        xl: 'substrate S',
        yl: 'complex C'
      })
    );
  });
  bio('Glycolytic oscillations', 'Sel’kov glycolysis', 'Sel’kov model, Hopf in b', ({ N, L, o, vp }) => {
    L(o, vp(N('phase', 330, 40, { xv: 'x', yv: 'y', range: '0, 3, 0, 3' }, 340, 330), { xl: 'ADP x', yl: 'F6P y' }));
    L(
      o,
      vp(N('bifur', 700, 40, { param: 'b', var: 'x', lo: '0.1', hi: '1.2' }, 320, 240), {
        title: 'Oscillations between two Hopf points',
        xl: 'b',
        yl: 'x'
      })
    );
  });
  bio(
    'Viral infection in a host',
    'Within-host virus (TIV)',
    'target cells, infected cells, virus; R₀',
    ({ N, L, o, vp }) => {
      L(
        o,
        vp(N('plot', 330, 40, { logy: true, legend: true }, 440, 260), {
          title: 'Acute infection',
          xl: 'time (days)',
          yl: 'count (log)',
          color: true,
          leg: 'br'
        })
      );
      L(o, N('phase', 330, 330, { xv: 'T', yv: 'V', field: false, nullclines: false }, 300, 240));
    },
    { tip: 'Halve beta or p (a drug) and watch the peak shrink and arrive later.' }
  );
  bio('Chemostat', 'Chemostat (Monod)', 'bacteria on a limiting nutrient, washout', ({ N, L, o, vp }) => {
    L(
      o,
      vp(N('phase', 330, 40, { xv: 'S', yv: 'X', range: '0, 10, 0, 5' }, 320, 300), {
        xl: 'nutrient S',
        yl: 'biomass X'
      })
    );
    L(
      o,
      vp(N('bifur', 680, 40, { param: 'D', var: 'X', lo: '0', hi: '1.2' }, 320, 240), {
        title: 'Washout',
        xl: 'dilution D',
        yl: 'X'
      })
    );
    L(o, N('plot', 680, 310, { legend: true }, 320, 180));
  });
  bio(
    'Tumour growth under therapy',
    'Gompertz tumour + therapy',
    'Gompertz growth, pulsed dosing',
    ({ N, L, o, vp }) => {
      L(
        o,
        vp(N('plot', 330, 40, { legend: false }, 460, 260), { title: 'Tumour size', xl: 'time (days)', yl: 'cells' })
      );
      L(
        o,
        vp(N('bifur', 330, 330, { param: 'kill', var: 'N', lo: '0', hi: '1', cols: 120, lyap: false }, 460, 240), {
          title: 'Dose response: long-run tumour peaks',
          xl: 'kill rate',
          yl: 'N peaks'
        })
      );
    },
    { tip: 'Change period and duty at the same total dose; the outcome differs.' }
  );
  bio('Tumour–immune dormancy', 'Tumour–immune (Kuznetsov)', 'bistable: dormancy vs escape', ({ N, L, o, vp }) => {
    L(
      o,
      vp(N('phase', 330, 40, { xv: 'T', yv: 'Ef', range: '0, 500, 0, 4' }, 360, 330), {
        xl: 'tumour T',
        yl: 'effector cells E'
      })
    );
    L(o, vp(N('plot', 720, 40, { logy: true, legend: true }, 320, 220), { color: true }));
  });
  bio(
    'Epidemic with vaccination',
    'SEIR with vaccination',
    'SEIR, births, herd immunity',
    ({ N, L, o, vp }) => {
      L(
        o,
        vp(N('plot', 330, 40, { legend: true }, 440, 260), {
          title: 'SEIR',
          xl: 'time (days)',
          yl: 'people',
          color: true
        })
      );
      L(o, N('phase', 330, 330, { xv: 'S', yv: 'I', field: false, nullclines: false }, 300, 240));
    },
    { tip: 'Raise p past 1 − 1/R₀ (R₀ = β/γ = 5 here, so 0.8) and the epidemic fails.' }
  );

  add(
    'BIOLOGY',
    'Stochastic vs deterministic SIR',
    'Gillespie ensemble against the ODE',
    () => {
      const { doc, N, L } = B(),
        vp = (id, v) => {
          doc.nodes.find(q => q.id === id).vp = v;
          return id;
        };
      const g = N('gillespie', 40, 40, { runs: 12, init: 'S = 198, I = 2, R = 0' }, 340, 260);
      const m = E.ODE_LIB.SIR,
        o = N(
          'ode',
          40,
          330,
          {
            model: 'SIR',
            eqs: m.eqs,
            params: 'beta = 0.3 [0, 1]\ngamma = 0.1 [0.01, 0.5]\nN = 200 [10, 2000]',
            init: 'S=198, I=2, R=0',
            dt: 0.05,
            spf: 2
          },
          250,
          200
        );
      L(
        o,
        vp(N('plot', 420, 330, { vars: 'I', legend: true }, 360, 200), {
          title: 'ODE: always an epidemic',
          xl: 'days',
          yl: 'infected'
        })
      );
      L(
        g,
        vp(N('plot', 420, 40, { vars: '⟨I⟩ I', legend: true }, 360, 260), {
          title: 'Mean of runs vs one run',
          xl: 'days',
          yl: 'infected',
          color: true
        })
      );
      N(
        'note',
        820,
        40,
        {
          text: '# DEMOGRAPHIC NOISE\nSame β, γ, N on both sides. The ODE always takes off when R₀ > 1; with 2 first cases, about (1/R₀)² ≈ 11% of runs die out.\nThe mean of the runs peaks lower and later than the ODE. NEW SEED reruns.'
        },
        300,
        190
      );
      return doc;
    },
    { play: true }
  );
  add(
    'BIOLOGY',
    'Agent-based epidemic',
    'local contacts, distancing as a parameter',
    () => {
      const { doc, N, L } = B(),
        vp = (id, v) => {
          doc.nodes.find(q => q.id === id).vp = v;
          return id;
        };
      const a = N('agents', 40, 40, {}, 330, 300),
        b = N('agents', 40, 380, { still: 0.7 }, 330, 300);
      L(
        a,
        vp(N('plot', 410, 40, { legend: true }, 380, 300), {
          title: 'Everyone moving',
          xl: 'time',
          yl: 'agents',
          color: true
        })
      );
      L(
        b,
        vp(N('plot', 410, 380, { legend: true }, 380, 300), {
          title: '70% stay home',
          xl: 'time',
          yl: 'agents',
          color: true
        })
      );
      N(
        'note',
        830,
        40,
        {
          text: '# AGENTS, NOT AVERAGES\nEach dot walks and infects within its contact radius. Bottom: 70% never move.\nCompare the peak and the final size R. Click a dot to infect it.'
        },
        300,
        170
      );
      return doc;
    },
    { play: true }
  );
  add(
    'BIOLOGY',
    'Gene expression bursts',
    'mRNA and protein noise, telegraph-free',
    () => {
      const { doc, N, L } = B(),
        vp = (id, v) => {
          doc.nodes.find(q => q.id === id).vp = v;
          return id;
        };
      const g = N(
        'gillespie',
        40,
        40,
        {
          rx: '0 -> M : km\nM -> 0 : dm*M\nM -> M + P : kp*M\nP -> 0 : dp*P',
          params: 'km = 0.4 [0, 2]\ndm = 0.2 [0.01, 1]\nkp = 4 [0, 20]\ndp = 0.02 [0.001, 0.2]',
          init: 'P = 0, M = 0',
          runs: 1,
          rate: 60
        },
        340,
        260
      );
      L(
        g,
        vp(N('plot', 420, 40, { vars: 'P M', legend: true }, 380, 260), {
          title: 'One cell',
          xl: 'time (min)',
          yl: 'molecules',
          color: true
        })
      );
      L(
        g,
        vp(N('hist', 420, 330, { scale: 'linear', bins: 30, last: 4000 }, 380, 220), {
          title: 'Protein copy number',
          xl: 'P',
          yl: 'count'
        })
      );
      N(
        'note',
        40,
        330,
        {
          text: '# BURSTS\nEach mRNA makes about kp/dm = 20 proteins before it decays, so protein arrives in bursts.\nMean P = km·kp/(dm·dp) = 400; Fano factor ≈ 1 + kp/(dm + dp) ≈ 19, far above Poisson.\nRaise dm and lower km·kp together: same mean, less noise.'
        },
        340,
        150
      );
      return doc;
    },
    { play: true }
  );

  // ================= DISCRETE MAPS =================
  add(
    'MAPS',
    'Logistic map',
    'period doubling, Feigenbaum, Lyapunov',
    () => {
      const { doc, N, L } = B();
      const m = N('map', 40, 60, { rate: 12 });
      const cw = N('cobweb', 300, 40);
      L(m, cw);
      const bf = N('bifur', 610, 40, { lyap: true }, 420, 320);
      L(m, bf);
      const pl = N('plot', 300, 380, { window: 60 });
      L(m, pl);
      N(
        'note',
        40,
        260,
        {
          text: '# LOGISTIC MAP\nxₙ₊₁ = r xₙ(1 − xₙ)\nPeriod doubling at r ≈ 3, 3.449, 3.544 …  δ ≈ 4.669.\nλ > 0 strip = chaos. Click the diagram to set r.'
        },
        240,
        140
      );
      return doc;
    },
    { play: true }
  );
  add(
    'MAPS',
    'Hénon map',
    '2-D strange attractor',
    () => {
      const { doc, N, L } = B();
      const m = N('map', 40, 60, {
        eqs: "x' = 1 - a*x^2 + y\ny' = b*x",
        params: 'a = 1.4 [1, 1.4]\nb = 0.3 [0, 0.4]',
        init: 'x=0.1, y=0.1',
        rate: 200
      });
      const ph = N(
        'phase',
        300,
        40,
        { range: '-1.5, 1.5, -0.45, 0.45', field: false, nullclines: false, trail: 6000 },
        380,
        320
      );
      L(m, ph);
      const bf = N('bifur', 720, 40, { param: 'a', var: 'x' });
      L(m, bf);
      return doc;
    },
    { play: true }
  );

  // ================= NETWORKS & AGENTS =================
  add(
    'NETWORKS',
    'SIS epidemic on scale-free',
    'threshold β/γ vs ⟨k²⟩/⟨k⟩',
    () => {
      const { doc, N, L } = B();
      const nw = N('network', 40, 40, { gen: 'ba', N: 200, dyn: 'sis', beta: 0.3, gamma: 0.5 }, 340, 320);
      const h = N('hist', 420, 40, { scale: 'ccdf' });
      L(nw, h);
      const pl = N('plot', 420, 290);
      L(nw, pl);
      N(
        'note',
        40,
        380,
        {
          text: '# SIS ON BA GRAPH\nHubs keep the infection alive: threshold λc = ⟨k⟩/⟨k²⟩ → 0 as N grows.\nDegree CCDF on the right: P(K ≥ k) ~ k^−2 for BA.'
        },
        360,
        90
      );
      return doc;
    },
    { play: true }
  );
  add(
    'NETWORKS',
    'Kuramoto sync on small world',
    'phase locking above Kc',
    () => {
      const { doc, N, L } = B();
      const nw = N(
        'network',
        40,
        40,
        { gen: 'ws', N: 120, k: 6, p: 0.1, dyn: 'kuramoto', K: 2.5, spread: 0.6 },
        340,
        320
      );
      const pl = N('plot', 420, 40);
      L(nw, pl);
      const sp = N('hist', 420, 290, { bins: 24, scale: 'linear' });
      doc.nodes.find(q => q.id === sp).vp = { title: 'Phase distribution', xl: 'phase θ (rad)', yl: 'nodes' };
      L(nw, sp);
      N(
        'note',
        40,
        380,
        {
          text: '# KURAMOTO\nθ̇ᵢ = ωᵢ + (K/kᵢ) Σⱼ sin(θⱼ − θᵢ)\nOrder r = |⟨e^{iθ}⟩|. One sharp peak in the phase histogram = locked; flat = incoherent. Drag K below about 1 to lose sync.'
        },
        360,
        80
      );
      return doc;
    },
    { play: true }
  );
  add(
    'NETWORKS',
    'Voter model on grid',
    'coarsening, consensus',
    () => {
      const { doc, N, L } = B();
      const nw = N('network', 40, 40, { gen: 'grid', N: 225, dyn: 'voter' }, 340, 320);
      const pl = N('plot', 420, 40);
      L(nw, pl);
      return doc;
    },
    { play: true }
  );

  // ================= AUTOMATA / SOC =================
  add(
    'AUTOMATA',
    'Rule 110',
    'Turing-complete elementary CA',
    () => {
      const { doc, N } = B();
      N('ca', 40, 40, { mode: 'eca', rule: 110, W: 200, H: 150 }, 420, 340);
      N(
        'note',
        480,
        40,
        {
          text: '# WOLFRAM CLASSES\n30: chaos   90: Sierpinski\n110: localized structures (class IV)\n184: traffic. Change the rule in the inspector.'
        },
        280,
        100
      );
      return doc;
    },
    { play: true }
  );
  add(
    'AUTOMATA',
    'Sandpile (SOC)',
    'avalanche sizes, power law',
    () => {
      const { doc, N, L } = B();
      const ca = N('ca', 40, 40, { mode: 'sandpile', W: 80, H: 80, rate: 60 }, 320, 320);
      const h = N('hist', 400, 40, { scale: 'loglog' });
      L(ca, h);
      const pl = N('plot', 400, 290);
      L(ca, pl);
      N(
        'note',
        40,
        380,
        {
          text: '# BAK–TANG–WIESENFELD\nSlowly driven, fast relaxing → criticality without tuning.\nP(s) ~ s^−τ, τ ≈ 1.1 in 2-D. Let it run to fill the histogram.'
        },
        340,
        80
      );
      return doc;
    },
    { play: true }
  );
  add(
    'AUTOMATA',
    'Game of Life',
    'click cells to draw',
    () => {
      const { doc, N, L } = B();
      const ca = N('ca', 40, 40, { mode: 'life', W: 120, H: 90, start: 'random', rate: 15 }, 420, 340);
      const pl = N('plot', 500, 40);
      L(ca, pl);
      return doc;
    },
    { play: true }
  );

  // ================= AI / NN =================
  add(
    'AI / NN',
    'RNN edge of chaos',
    'gain g crosses 1: order → chaos',
    () => {
      const { doc, N, L } = B();
      const r = N('rnn', 40, 40, { g: 1.5 }, 320, 240);
      const pl = N('plot', 400, 40, { window: 40 });
      L(r, pl);
      const sp = N('spectrum', 400, 280, { var: 'mean |h|' });
      L(r, sp);
      N(
        'note',
        40,
        320,
        {
          text: '# RANDOM RNN\nh ← tanh(g W h), Wᵢⱼ ~ N(0, 1/N)\ng < 1: fades (ordered). g > 1: chaotic (λ > 0).\nTrainability peaks near g ≈ 1 (Sompolinsky et al. 1988).'
        },
        320,
        110
      );
      return doc;
    },
    { play: true }
  );
  add(
    'AI / NN',
    'RNN attractor in 3D',
    'three neurons of a chaotic network',
    () => {
      const { doc, N, L } = B();
      const r = N('rnn', 40, 40, { g: 1.8, N: 80 }, 320, 220);
      L(r, N('proj3d', 400, 40, { vars: 'h1 h2 h3', trail: 2000, spin: 8 }, 380, 380));
      L(r, N('info', 820, 40, { mode: 'MI' }, 300, 300));
      N(
        'note',
        40,
        300,
        {
          text: '# HIGH-DIMENSIONAL CHAOS\nThree of 80 neurons, seen in 3-D. Each is a shadow of one 80-D trajectory.\nDrop g below 1 and the cloud collapses to the origin.'
        },
        320,
        110
      );
      return doc;
    },
    { play: true }
  );
  add(
    'AI / NN',
    'Reservoir computer forecasts Lorenz',
    'echo state network, online readout',
    () => {
      const { doc, N, L } = B(),
        vp = (id, v) => {
          doc.nodes.find(q => q.id === id).vp = v;
          return id;
        };
      const o = N('ode', 40, 40, { spf: 2 });
      const e = N('esn', 320, 40, { var: 'x', ahead: 5, N: 150 }, 380, 240);
      L(o, e);
      L(
        e,
        vp(N('plot', 320, 310, { vars: 'error', window: 40 }, 380, 200), {
          title: 'Forecast error',
          xl: 't',
          yl: 'x − x̂'
        })
      );
      N(
        'note',
        40,
        260,
        {
          text: '# RESERVOIR COMPUTING\nA fixed random network echoes x; a linear readout learns to predict it five samples ahead.\nWatch NRMSE fall. Turn learning off: it keeps forecasting. Push ahead to 300 (about 2.7 Lyapunov times) and it fails.'
        },
        250,
        200
      );
      return doc;
    },
    { play: true }
  );
  add(
    'AI / NN',
    'Gradient descent landscape',
    'Rosenbrock, stability η λmax < 2',
    () => {
      const { doc, N, L } = B();
      const l = N('landscape', 40, 40, {}, 340, 340);
      const pl = N('plot', 420, 40, { logy: true, vars: 'loss' });
      doc.nodes.find(n => n.id === pl).vp = { title: 'Loss: Rosenbrock' };
      L(l, pl);
      const l2 = N(
        'landscape',
        420,
        290,
        { L: 'x^2 + 10*y^2', range: '-2, 2, -2, 2', start: '-1.8, 1.5', lr: 0.09, opt: 'gd' },
        300,
        300
      );
      const p2 = N('plot', 760, 290, { logy: true, vars: 'loss' });
      doc.nodes.find(n => n.id === p2).vp = { title: 'Loss: quadratic bowl' };
      L(l2, p2);
      N(
        'note',
        40,
        420,
        {
          text: '# GD AS A MAP\nθₙ₊₁ = θₙ − η ∇L.  Stable iff η λmax(H) < 2.\nSecond panel: η = 0.09 on λ = 20 → oscillation. Try 0.11. Click a landscape to restart there.'
        },
        360,
        110
      );
      return doc;
    },
    { play: true }
  );
  add(
    'AI / NN',
    'Hopfield-like energy',
    'double well as memory attractors',
    () => {
      const { doc, N, L } = B();
      const o = N('ode', 40, 60, {
        eqs: 'dx/dt = -x + tanh(w*x + h)',
        params: 'w = 2 [0, 4]\nh = 0 [-1, 1]',
        init: 'x=0.1',
        dt: 0.05,
        spf: 2
      });
      const pt = N('potential', 320, 40, { range: '-2, 2' });
      L(o, pt);
      const bf = N('bifur', 660, 40, { param: 'h', var: 'x', keep: 1 });
      L(o, bf);
      N(
        'note',
        40,
        280,
        {
          text: '# BISTABLE NEURON\nẋ = −x + tanh(w x + h)\nw > 1: two attractors = one bit of memory.\nSweep h: hysteresis (fold–fold).'
        },
        260,
        110
      );
      return doc;
    },
    { play: true }
  );

  // ================= COMPLEXITY =================
  const cx = (name, note, f) =>
    add(
      'COMPLEXITY',
      name,
      note,
      () => {
        const b = B();
        f(b);
        return b.doc;
      },
      { play: true }
    );
  cx('Turing patterns', 'Gray–Scott reaction–diffusion → entropy', ({ N, L }) => {
    const r = N('rd', 40, 60, { preset: 'mitosis' }, 300, 300),
      pl = N('plot', 400, 40, {}, 300, 170),
      en = N('entropy', 400, 240, {}, 300, 190);
    L(r, pl);
    L(r, en);
    N(
      'note',
      40,
      460,
      {
        text: '# SELF-ORGANISATION\nNo blueprint: local reaction + diffusion at two rates make global form (Turing 1952).\nSwitch preset, drag F and k, click the dish to seed.'
      },
      420,
      80
    );
  });
  cx('Ising criticality', 'phase transition at Tc ≈ 2.269', ({ N, L }) => {
    const i = N('ising', 40, 60, { T: 2.27 }, 300, 300),
      pl = N('plot', 400, 40, { legend: true }, 320, 200),
      en = N('entropy', 400, 270, {}, 320, 190);
    L(i, pl);
    L(i, en);
    N(
      'note',
      40,
      490,
      {
        text: '# CRITICALITY\nT < Tc: order (|m| → 1).  T > Tc: disorder.  T ≈ Tc: fractal clusters, diverging correlation length, slow fluctuations.\nDrag T across 2.27 and watch |m|.'
      },
      440,
      90
    );
  });
  cx('Flocking', 'boids: local rules → global order', ({ N, L }) => {
    const b = N('boids', 40, 60, {}, 360, 280),
      pl = N('plot', 440, 60, {}, 300, 200);
    L(b, pl);
    N(
      'note',
      40,
      380,
      {
        text: '# EMERGENCE\nEach bird sees only neighbours within its vision radius. Raise noise past a threshold and polarisation φ collapses (Vicsek transition).'
      },
      420,
      80
    );
  });
  cx('Kuramoto synchrony', 'coupling K vs frequency spread', ({ N, L }) => {
    const k = N('kuramoto', 40, 60, { K: 1.8 }, 280, 280),
      pl = N('plot', 360, 60, {}, 320, 200);
    L(k, pl);
    N(
      'note',
      40,
      380,
      {
        text: '# SYNCHRONISATION\nFor Cauchy frequencies of width γ, Kc = 2γ. Below it r ≈ 0; above it a coherent cluster forms and r grows as √(1 − Kc/K).'
      },
      420,
      80
    );
  });
  cx('Rock–paper–scissors', 'replicator cycles on the simplex', ({ N, L }) => {
    const r = N('replicator', 40, 60, {}, 300, 280),
      pl = N('plot', 380, 60, { legend: true }, 320, 200);
    L(r, pl);
    N(
      'note',
      40,
      380,
      {
        text: '# COEVOLUTION\nNo strategy wins: each beats one and loses to another. ε > 0 spirals in to coexistence, ε < 0 spirals out to the edges. Click the simplex to restart.'
      },
      420,
      80
    );
  });
  cx('Associative memory', 'Hopfield net recalls from a noisy cue', ({ N, L }) => {
    const h = N('hopfield', 40, 60, {}, 300, 240),
      pl = N('plot', 380, 40, { legend: true }, 320, 220);
    L(h, pl);
    N(
      'note',
      40,
      340,
      {
        text: '# MEMORY AS ATTRACTOR\nStored patterns are minima of E = −½ sᵀWs. Click cells to corrupt; NEXT CUE in the inspector. Store more patterns to see spurious mixtures.'
      },
      420,
      80
    );
  });

  // ================= BLANK =================
  add('START', 'Blank canvas', 'empty', () => ({ nodes: [], links: [], title: 'untitled' }));
})();
