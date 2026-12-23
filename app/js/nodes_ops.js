// EDDY operator blocks: signal-flow (block diagram) primitives for control and cybernetic loops,
// plus cybernetic notation symbols. Operators read the live value of every node linked into them
// (a − link negates it), compute one output, and keep its history as a series.
'use strict';
(() => {
  const R = E.R,
    TAU = Math.PI * 2;

  // live value of any node: an operator's own output, else the last point of its first series
  E.sig = m => {
    const t = E.type(m);
    if (!t) return 0;
    if (t.out) return t.out(m);
    const s = t.series && t.series(m)[0];
    return s && s.y.length ? s.y[s.y.length - 1] : 0;
  };
  const inLinks = n =>
    E.doc.links
      .filter(l => l.to === n.id)
      .map(l => ({ l, m: E.byId(l.from) }))
      .filter(r => r.m);
  const ins = n => inLinks(n).map(r => (r.l.sign === '-' ? -1 : 1) * E.sig(r.m));

  const SPARK = 240;
  const SOLO = new Set(['source', 'pid']); // the rest are kinds of one Operator node
  const op = (name, def) =>
    (SOLO.has(name) ? E.reg : (k, d) => E.variant('math', k, d))(
      name,
      Object.assign(
        {
          group: 'OPERATORS',
          w: 170,
          h: 118,
          inDesc: 'any node with a value (stock, flow, ODE, operator, agents…). A − link negates it.',
          outDesc: 'one signal y(t)',
          init: n => ({ t: 0, y: +(n.props.y0 || 0) || 0, h: new E.Hist(), sp: [], s: {} }),
          out: n => E.getRt(n).y,
          series: n => {
            const rt = E.getRt(n);
            return [{ name: n.props.name || name, t: rt.h.t, y: rt.h.y }];
          },
          tick(n, rt, dt) {
            if (n.paused) return;
            // with stocks on the canvas, follow the stock-flow clock (so pausing, T and reset stay in step); else run on wall time
            let h = dt;
            if (E.doc.nodes.some(E.sd.isEl)) {
              const st = E.sd.t;
              if (rt.sdT == null || st < rt.sdT - 1e-9) {
                Object.assign(rt, E.type(n).init(n));
                rt.sdT = st;
                return;
              }
              h = st - rt.sdT;
              rt.sdT = st;
              if (h <= 0) return;
            }
            const u = ins(n),
              k = Math.min(40, Math.ceil(h / 0.05)),
              hs = Math.max(1e-4, h / k);
            for (let i = 0; i < k; i++) {
              rt.t += hs;
              const y = def.f(n, rt, u, hs);
              rt.y = Number.isFinite(y) ? y : 0;
            }
            rt.u = u;
            rt.h.push(rt.t, rt.y);
            rt.sp.push(rt.y);
            if (rt.sp.length > SPARK) rt.sp.shift();
          },
          badge: (n, rt) => 'y ' + E.fmt(rt.y),
          draw(ctx, n, rt, w, h) {
            // left: the block symbol; right: inputs → output; bottom: output sparkline
            const S = Math.min(56, h - 40),
              cx = 10 + S / 2,
              cy = 8 + S / 2;
            ctx.save();
            ctx.strokeStyle = '#000';
            ctx.fillStyle = '#000';
            ctx.lineWidth = 1.4;
            def.sym(ctx, n, rt, cx, cy, S / 2);
            ctx.restore();
            const u = rt.u || [],
              x0 = S + 20;
            ctx.font = R.font(8.5);
            const lines = def.read
              ? def.read(n, rt, u)
              : [u.length ? 'in ' + u.map(v => E.fmt(v)).join(', ') : 'no input', 'y = ' + E.fmt(rt.y)];
            lines.slice(0, 4).forEach((s, i) =>
              R.text(ctx, R.clipText(ctx, s, w - x0 - 6), x0, 16 + i * 12, 8.5, {
                c: i === lines.length - 1 ? '#000' : '#555',
                w: i === lines.length - 1 ? 700 : 400
              })
            );
            const sy = h - 26,
              sh = 20;
            ctx.strokeStyle = '#ddd';
            ctx.lineWidth = 1;
            ctx.strokeRect(6, sy, w - 12, sh);
            if (rt.sp.length > 1) {
              let lo = Infinity,
                hi = -Infinity;
              for (const v of rt.sp) {
                if (v < lo) lo = v;
                if (v > hi) hi = v;
              }
              if (hi - lo < 1e-9) {
                lo -= 1;
                hi += 1;
              }
              ctx.strokeStyle = '#000';
              ctx.lineWidth = 1.1;
              ctx.beginPath();
              rt.sp.forEach((v, i) => {
                const x = 7 + ((w - 14) * i) / (SPARK - 1),
                  y = sy + sh - 2 - ((v - lo) / (hi - lo)) * (sh - 4);
                i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
              });
              ctx.stroke();
              R.text(ctx, E.fmt(hi), w - 8, sy - 2, 7, { a: 'right', c: '#888' });
            }
          }
        },
        def
      )
    );

  // ---------- symbol drawing helpers ----------
  const circ = (ctx, x, y, r) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.stroke();
  };
  const box = (ctx, x, y, r) => {
    ctx.fillStyle = '#fff';
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    ctx.strokeRect(x - r, y - r, 2 * r, 2 * r);
  };
  const glyph = (ctx, s, x, y, px) => R.text(ctx, s, x, y, px, { a: 'center', b: 'middle', w: 700 });

  // ---------- SOURCE ----------
  op('source', {
    label: 'Signal source',
    w: 180,
    help: 'Test input for a loop: constant, step, ramp, sine, square, pulse or noise. Wire it into a SUM as the setpoint or a disturbance.',
    inDesc: 'nothing (it is an origin)',
    outDesc: 'u(t): the chosen waveform',
    props: {
      name: { def: 'u', kind: 'text' },
      wave: { def: 'step', kind: 'sel', opts: ['const', 'step', 'ramp', 'sine', 'square', 'pulse', 'noise'] },
      amp: { def: 1, kind: 'num', live: true, label: 'amplitude' },
      offset: { def: 0, kind: 'num', live: true },
      period: { def: 10, kind: 'num', min: 0.1, max: 200, live: true },
      t0: { def: 2, kind: 'num', live: true, label: 'start t₀' }
    },
    noIn: true,
    f(n, rt) {
      const p = n.props,
        t = rt.t,
        A = +p.amp,
        o = +p.offset,
        T = Math.max(0.01, +p.period),
        on = t >= +p.t0;
      switch (p.wave) {
        case 'const':
          return o + A;
        case 'step':
          return o + (on ? A : 0);
        case 'ramp':
          return o + (on ? (A * (t - p.t0)) / T : 0);
        case 'sine':
          return o + A * Math.sin((TAU * t) / T);
        case 'square':
          return o + (Math.sin((TAU * t) / T) >= 0 ? A : -A);
        case 'pulse':
          return o + (on && t - p.t0 < T * 0.1 ? A : 0);
        default:
          rt.s.r = rt.s.r || E.rng(7);
          return o + A * E.gaussR(rt.s.r);
      }
    },
    sym(ctx, n, rt, x, y, r) {
      circ(ctx, x, y, r * 0.8);
      ctx.beginPath();
      for (let i = 0; i <= 20; i++) {
        const a = x - r * 0.55 + (i / 20) * r * 1.1,
          b = y - Math.sin((i / 20) * TAU) * r * 0.35;
        i ? ctx.lineTo(a, b) : ctx.moveTo(a, b);
      }
      ctx.stroke();
    },
    read: (n, rt) => [n.props.wave + ' · amp ' + E.fmt(+n.props.amp), 't = ' + E.fmt(rt.t), 'u = ' + E.fmt(rt.y)]
  });

  // ---------- SUM / COMPARATOR ----------
  op('sum', {
    label: 'Sum / comparator',
    w: 170,
    help: 'Σ of its inputs. Make a link − (inspector, polarity button) to subtract: setpoint + and measurement − gives the error e = r − y. The comparator of every feedback loop.',
    outDesc: 'Σ ± inputs (the error, when one input is −)',
    props: { name: { def: 'e', kind: 'text' } },
    f: (n, rt, u) => u.reduce((a, b) => a + b, 0),
    sym(ctx, n, rt, x, y, r) {
      circ(ctx, x, y, r * 0.8);
      glyph(ctx, 'Σ', x, y + 1, r * 0.9);
      const L = inLinks(n);
      L.slice(0, 4).forEach((q, i) => {
        const a = Math.PI * (0.75 + i * 0.25);
        R.text(ctx, q.l.sign === '-' ? '−' : '+', x + Math.cos(a) * r * 1.05, y + Math.sin(a) * r * 1.05, 10, {
          a: 'center',
          b: 'middle',
          w: 700
        });
      });
    },
    read: (n, rt, u) => [
      inLinks(n)
        .map((q, i) => (q.l.sign === '-' ? '− ' : '+ ') + E.nameOf(q.m))
        .join(' ') || 'no input',
      'y = ' + E.fmt(rt.y)
    ]
  });

  // ---------- GAIN ----------
  op('gain', {
    label: 'Gain',
    w: 160,
    help: 'y = K · Σu. An amplifier (K > 1), attenuator (0 < K < 1) or inverter (K < 0). In a loop, the loop gain decides stability.',
    props: {
      name: { def: 'k', kind: 'text' },
      K: { def: 2, kind: 'num', min: -10, max: 10, live: true, label: 'gain K' }
    },
    f: (n, rt, u) => +n.props.K * u.reduce((a, b) => a + b, 0),
    sym(ctx, n, rt, x, y, r) {
      ctx.beginPath();
      ctx.moveTo(x - r * 0.8, y - r * 0.8);
      ctx.lineTo(x + r * 0.8, y);
      ctx.lineTo(x - r * 0.8, y + r * 0.8);
      ctx.closePath();
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.stroke();
      glyph(ctx, 'K', x - r * 0.25, y + 1, r * 0.6);
    },
    read: (n, rt, u) => ['K = ' + E.fmt(+n.props.K), 'in ' + E.fmt(u.reduce((a, b) => a + b, 0)), 'y = ' + E.fmt(rt.y)]
  });

  // ---------- INTEGRATOR ----------
  op('integ', {
    label: 'Integrator',
    w: 170,
    help: 'y = y₀ + ∫ Σu dt. Accumulates: a stock in block form, the I in PID, memory of past error. Optional limits clamp it (saturating tank).',
    props: {
      name: { def: 'x', kind: 'text' },
      y0: { def: 0, kind: 'num', label: 'initial y₀' },
      lo: { def: '', kind: 'text', label: 'lower limit (blank = none)' },
      hi: { def: '', kind: 'text', label: 'upper limit (blank = none)' }
    },
    f(n, rt, u, h) {
      let y = rt.y + h * u.reduce((a, b) => a + b, 0);
      const lo = parseFloat(n.props.lo),
        hi = parseFloat(n.props.hi);
      if (Number.isFinite(lo)) y = Math.max(lo, y);
      if (Number.isFinite(hi)) y = Math.min(hi, y);
      return y;
    },
    sym(ctx, n, rt, x, y, r) {
      box(ctx, x, y, r * 0.8);
      glyph(ctx, '∫', x, y + 1, r * 1.1);
    },
    read: (n, rt, u) => [
      'rate ' + E.fmt(u.reduce((a, b) => a + b, 0)),
      'y₀ = ' + E.fmt(+n.props.y0),
      'y = ' + E.fmt(rt.y)
    ]
  });

  // ---------- DIFFERENTIATOR ----------
  op('deriv', {
    label: 'Differentiator',
    w: 170,
    help: 'y ≈ d(Σu)/dt, smoothed with time constant τ so noise is not amplified without bound. Anticipation: reacts to the trend, not the level.',
    props: {
      name: { def: 'dx', kind: 'text' },
      tau: { def: 0.2, kind: 'num', min: 0.01, max: 5, live: true, label: 'smoothing τ' }
    },
    f(n, rt, u, h) {
      const v = u.reduce((a, b) => a + b, 0),
        p = rt.s.p ?? v;
      rt.s.p = v;
      const d = (v - p) / h,
        a = h / (h + Math.max(0.001, +n.props.tau));
      return rt.y + a * (d - rt.y);
    },
    sym(ctx, n, rt, x, y, r) {
      box(ctx, x, y, r * 0.8);
      R.text(ctx, 'd', x, y - r * 0.25, r * 0.6, { a: 'center', b: 'middle', w: 700 });
      ctx.beginPath();
      ctx.moveTo(x - r * 0.4, y);
      ctx.lineTo(x + r * 0.4, y);
      ctx.stroke();
      R.text(ctx, 'dt', x, y + r * 0.35, r * 0.55, { a: 'center', b: 'middle', w: 700 });
    }
  });

  // ---------- PRODUCT ----------
  op('product', {
    label: 'Product / ratio',
    w: 170,
    help: 'Π inputs (multiply) or the first input divided by the rest (ratio). Interaction terms like contact × infectivity, price × quantity, effort × skill.',
    props: { name: { def: 'p', kind: 'text' }, mode: { def: 'multiply', kind: 'sel', opts: ['multiply', 'divide'] } },
    f(n, rt, u) {
      if (!u.length) return 0;
      if (n.props.mode === 'divide') {
        let y = u[0];
        for (const v of u.slice(1)) y = Math.abs(v) < 1e-12 ? 0 : y / v;
        return y;
      }
      return u.reduce((a, b) => a * b, 1);
    },
    sym(ctx, n, rt, x, y, r) {
      circ(ctx, x, y, r * 0.8);
      glyph(ctx, n.props.mode === 'divide' ? '÷' : '×', x, y + 1, r);
    }
  });

  // ---------- SATURATION ----------
  op('sat', {
    label: 'Saturation',
    w: 170,
    help: 'Clamps Σu to [lo, hi]. Every real actuator saturates: budgets, capacity, max dose. Saturation inside a loop breaks linear predictions (windup, limit cycles).',
    props: {
      name: { def: 's', kind: 'text' },
      lo: { def: -1, kind: 'num', live: true, label: 'lower' },
      hi: { def: 1, kind: 'num', live: true, label: 'upper' }
    },
    f: (n, rt, u) =>
      Math.max(
        +n.props.lo,
        Math.min(
          +n.props.hi,
          u.reduce((a, b) => a + b, 0)
        )
      ),
    sym(ctx, n, rt, x, y, r) {
      box(ctx, x, y, r * 0.8);
      ctx.beginPath();
      ctx.moveTo(x - r * 0.65, y + r * 0.35);
      ctx.lineTo(x - r * 0.3, y + r * 0.35);
      ctx.lineTo(x + r * 0.3, y - r * 0.35);
      ctx.lineTo(x + r * 0.65, y - r * 0.35);
      ctx.stroke();
    }
  });

  // ---------- RELAY (THERMOSTAT) ----------
  op('relay', {
    label: 'Relay / thermostat',
    w: 180,
    help: 'On/off switch with hysteresis: switches on when input falls below "on below", off when it rises above "off above". The thermostat: bang-bang control that cycles inside the band.',
    props: {
      name: { def: 'heater', kind: 'text' },
      onBelow: { def: 19, kind: 'num', live: true, label: 'on below' },
      offAbove: { def: 21, kind: 'num', live: true, label: 'off above' },
      onVal: { def: 1, kind: 'num', live: true, label: 'output when on' },
      offVal: { def: 0, kind: 'num', live: true, label: 'output when off' }
    },
    f(n, rt, u) {
      const v = u.reduce((a, b) => a + b, 0);
      if (v < +n.props.onBelow) rt.s.on = true;
      else if (v > +n.props.offAbove) rt.s.on = false;
      return rt.s.on ? +n.props.onVal : +n.props.offVal;
    },
    sym(ctx, n, rt, x, y, r) {
      box(ctx, x, y, r * 0.8);
      const a = r * 0.55,
        b = r * 0.2;
      ctx.beginPath();
      ctx.moveTo(x - a, y + a * 0.6);
      ctx.lineTo(x + b, y + a * 0.6);
      ctx.lineTo(x + b, y - a * 0.6);
      ctx.lineTo(x + a, y - a * 0.6);
      ctx.moveTo(x + b, y - a * 0.6);
      ctx.lineTo(x - b, y - a * 0.6);
      ctx.lineTo(x - b, y + a * 0.6);
      ctx.stroke();
    },
    read: (n, rt, u) => [
      'in ' + E.fmt(u.reduce((a, b) => a + b, 0)),
      'band ' + E.fmt(+n.props.onBelow) + '…' + E.fmt(+n.props.offAbove),
      (rt.s.on ? 'ON' : 'OFF') + ' · y = ' + E.fmt(rt.y)
    ]
  });

  // ---------- FIRST-ORDER LAG (PLANT) ----------
  op('lag', {
    label: 'First-order lag',
    w: 180,
    help: 'τ ẏ = K·Σu − y. The simplest plant: a room warming, a team learning, inventory catching up. Reaches 63% of the step in τ.',
    props: {
      name: { def: 'y', kind: 'text' },
      K: { def: 1, kind: 'num', min: -10, max: 10, live: true, label: 'gain K' },
      tau: { def: 3, kind: 'num', min: 0.05, max: 100, live: true, label: 'time constant τ' },
      y0: { def: 0, kind: 'num', label: 'initial y₀' }
    },
    f(n, rt, u, h) {
      const tau = Math.max(0.01, +n.props.tau);
      return rt.y + (h * (+n.props.K * u.reduce((a, b) => a + b, 0) - rt.y)) / tau;
    },
    sym(ctx, n, rt, x, y, r) {
      box(ctx, x, y, r * 0.8);
      R.text(ctx, 'K', x, y - r * 0.3, r * 0.5, { a: 'center', b: 'middle', w: 700 });
      ctx.beginPath();
      ctx.moveTo(x - r * 0.55, y);
      ctx.lineTo(x + r * 0.55, y);
      ctx.stroke();
      R.text(ctx, 'τs+1', x, y + r * 0.33, r * 0.38, { a: 'center', b: 'middle', w: 700 });
    }
  });

  // ---------- DEAD TIME ----------
  op('deadtime', {
    label: 'Dead time',
    w: 170,
    help: 'y(t) = Σu(t − D): a pure transport delay. Shipping, reporting lags, policy taking effect. Delay inside a balancing loop is the usual cause of oscillation and overshoot.',
    props: {
      name: { def: 'late', kind: 'text' },
      D: { def: 3, kind: 'num', min: 0, max: 100, live: true, label: 'delay D' }
    },
    f(n, rt, u) {
      const q = (rt.s.q = rt.s.q || []);
      q.push([rt.t, u.reduce((a, b) => a + b, 0)]);
      const T = rt.t - Math.max(0, +n.props.D);
      while (q.length > 1 && q[1][0] <= T) q.shift();
      return q[0][0] <= T ? q[0][1] : 0;
    },
    sym(ctx, n, rt, x, y, r) {
      box(ctx, x, y, r * 0.8);
      ctx.beginPath();
      ctx.moveTo(x - r * 0.15, y - r * 0.55);
      ctx.lineTo(x - r * 0.15, y + r * 0.55);
      ctx.moveTo(x + r * 0.15, y - r * 0.55);
      ctx.lineTo(x + r * 0.15, y + r * 0.55);
      ctx.stroke();
    },
    read: (n, rt, u) => ['in ' + E.fmt(u.reduce((a, b) => a + b, 0)), 'D = ' + E.fmt(+n.props.D), 'y = ' + E.fmt(rt.y)]
  });

  // ---------- PID ----------
  op('pid', {
    label: 'PID controller',
    w: 190,
    h: 128,
    help: 'u = Kp·e + Ki∫e dt + Kd·de/dt on the error e (wire it from a SUM: setpoint + , measurement −). P reacts, I removes steady error, D damps. Output limits with anti-windup.',
    outDesc: 'control action u(t)',
    props: {
      name: { def: 'ctrl', kind: 'text' },
      Kp: { def: 1, kind: 'num', min: 0, max: 20, live: true },
      Ki: { def: 0.2, kind: 'num', min: 0, max: 5, live: true },
      Kd: { def: 0, kind: 'num', min: 0, max: 10, live: true },
      lo: { def: -10, kind: 'num', live: true, label: 'output min' },
      hi: { def: 10, kind: 'num', live: true, label: 'output max' }
    },
    f(n, rt, u, h) {
      const p = n.props,
        e = u.reduce((a, b) => a + b, 0),
        pe = rt.s.pe ?? e;
      rt.s.pe = e;
      const d = (e - pe) / h;
      rt.s.d = (rt.s.d || 0) + ((d - (rt.s.d || 0)) * h) / (h + 0.05);
      const I = (rt.s.I || 0) + e * h,
        raw = +p.Kp * e + +p.Ki * I + +p.Kd * rt.s.d,
        y = Math.max(+p.lo, Math.min(+p.hi, raw));
      if (y === raw || Math.sign(e) !== Math.sign(raw)) rt.s.I = I; // anti-windup: stop integrating into a saturated output
      rt.s.e = e;
      return y;
    },
    sym(ctx, n, rt, x, y, r) {
      box(ctx, x, y, r * 0.8);
      glyph(ctx, 'PID', x, y + 1, r * 0.42);
    },
    read: (n, rt) => [
      'e = ' + E.fmt(rt.s.e || 0),
      'P ' + E.fmt(+n.props.Kp * (rt.s.e || 0)) + '  I ' + E.fmt(+n.props.Ki * (rt.s.I || 0)),
      'D ' + E.fmt(+n.props.Kd * (rt.s.d || 0)),
      'u = ' + E.fmt(rt.y)
    ]
  });

  // ---------- FUNCTION ----------
  op('fn', {
    label: 'Function',
    w: 190,
    help: 'y = f(a, b, c, d, t): any expression of up to four inputs, in link order. Use it for switches (b > 0 ? a : c), nonlinearities, ratios, policies.',
    inDesc: 'up to four values, named a, b, c, d in link order (a − link negates it)',
    props: {
      name: { def: 'f', kind: 'text' },
      expr: { def: 'a * (1 - a)', kind: 'text', label: 'y = f(a, b, c, d, t)' }
    },
    f(n, rt, u) {
      if (rt.s.src !== n.props.expr) {
        rt.s.src = n.props.expr;
        rt.s.fn = E.mkfn(['a', 'b', 'c', 'd', 't'], 'return ' + E.prep(String(n.props.expr)));
      }
      return rt.s.fn(u[0] || 0, u[1] || 0, u[2] || 0, u[3] || 0, rt.t);
    },
    sym(ctx, n, rt, x, y, r) {
      box(ctx, x, y, r * 0.8);
      glyph(ctx, 'f(·)', x, y + 1, r * 0.5);
    },
    read: (n, rt, u) => [
      String(n.props.expr),
      inLinks(n)
        .slice(0, 4)
        .map((q, i) => 'abcd'[i] + '=' + E.nameOf(q.m))
        .join(' ') || 'no input',
      'y = ' + E.fmt(rt.y)
    ]
  });

  // ---------- CYBERNETIC SYMBOLS (notation, no dynamics) ----------
  const SYM = {
    'reinforcing loop R': 'R',
    'balancing loop B': 'B',
    'delay ‖': '‖',
    'cloud (source / sink)': '☁',
    'variety amplifier': 'amp',
    'variety attenuator': 'att',
    sensor: 'sen',
    comparator: 'cmp',
    effector: 'eff',
    'black box': 'bb',
    homeostat: 'hom',
    'algedonic signal': 'alg'
  };
  E.reg('symbol', {
    label: 'Cybernetic symbol',
    group: 'NOTATION',
    w: 120,
    h: 110,
    help: 'Notation for loop diagrams: R / B loop markers, delay marks, clouds, and Beer’s variety amplifier and attenuator, sensor, comparator, effector, black box, homeostat and algedonic (alarm) signal. Drawing only: no dynamics.',
    inDesc: 'anything (the link is drawn, nothing is computed)',
    outDesc: 'nothing computed: notation only',
    props: {
      kind: { def: 'reinforcing loop R', kind: 'sel', opts: Object.keys(SYM) },
      caption: { def: '', kind: 'text', label: 'caption' },
      dir: { def: 'clockwise', kind: 'sel', opts: ['clockwise', 'anticlockwise'], label: 'loop direction' }
    },
    title: n => n.props.kind.toUpperCase(),
    draw(ctx, n, rt, w, h) {
      const k = SYM[n.props.kind],
        x = w / 2,
        y = (h - (n.props.caption ? 14 : 0)) / 2,
        r = Math.min(w, h - 16) * 0.32;
      ctx.save();
      ctx.strokeStyle = '#000';
      ctx.fillStyle = '#000';
      ctx.lineWidth = 1.6;
      const arrowArc = cw => {
        const a0 = cw ? -2.4 : 2.4 + Math.PI * 0,
          a1 = cw ? 2.0 : -2.0 + Math.PI * 0;
        ctx.beginPath();
        ctx.arc(
          x,
          y,
          r,
          cw ? -Math.PI * 0.85 : Math.PI * 0.85 * -1 + Math.PI * 2,
          cw ? Math.PI * 0.55 : Math.PI * 0.45,
          !cw
        );
        ctx.stroke();
        const e = cw ? Math.PI * 0.55 : Math.PI * 0.45,
          ex = x + Math.cos(e) * r,
          ey = y + Math.sin(e) * r,
          tx = cw ? -Math.sin(e) : Math.sin(e),
          ty = cw ? Math.cos(e) : -Math.cos(e);
        ctx.beginPath();
        ctx.moveTo(ex + tx * 7, ey + ty * 7);
        ctx.lineTo(ex - ty * 4, ey + tx * 4);
        ctx.lineTo(ex + ty * 4, ey - tx * 4);
        ctx.closePath();
        ctx.fill();
        void a0;
        void a1;
      };
      const cw = n.props.dir !== 'anticlockwise';
      if (k === 'R' || k === 'B') {
        arrowArc(cw);
        R.text(ctx, k, x, y + 1, r * 0.9, { a: 'center', b: 'middle', w: 700 });
      } else if (k === '‖') {
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(x - 5, y - r);
        ctx.lineTo(x - 5, y + r);
        ctx.moveTo(x + 5, y - r);
        ctx.lineTo(x + 5, y + r);
        ctx.stroke();
      } else if (k === '☁') {
        ctx.beginPath();
        [
          [-0.5, 0.1, 0.42],
          [0, -0.2, 0.5],
          [0.5, 0.1, 0.42],
          [0, 0.25, 0.42]
        ].forEach(([a, b, c]) => {
          ctx.moveTo(x + a * r + c * r, y + b * r);
          ctx.arc(x + a * r, y + b * r, c * r, 0, TAU);
        });
        ctx.fillStyle = '#fff';
        ctx.fill();
        ctx.stroke();
      } else if (k === 'amp' || k === 'att') {
        // Beer: a triangle widening (amplifier) or narrowing (attenuator) the bundle of variety
        const s = k === 'amp' ? 1 : -1;
        ctx.beginPath();
        ctx.moveTo(x - s * r, y - r * 0.25);
        ctx.lineTo(x + s * r, y - r * 0.9);
        ctx.lineTo(x + s * r, y + r * 0.9);
        ctx.lineTo(x - s * r, y + r * 0.25);
        ctx.closePath();
        ctx.fillStyle = '#fff';
        ctx.fill();
        ctx.stroke();
        ctx.lineWidth = 0.9;
        for (let i = -2; i <= 2; i++) {
          ctx.beginPath();
          ctx.moveTo(x - s * r * 0.8, y + i * r * 0.07);
          ctx.lineTo(x + s * r * 0.8, y + i * r * 0.3);
          ctx.stroke();
        }
      } else if (k === 'sen') {
        ctx.beginPath();
        ctx.arc(x, y, r * 0.75, 0, TAU);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, y, r * 0.3, 0, TAU);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(x - r, y);
        ctx.lineTo(x - r * 0.75, y);
        ctx.stroke();
      } else if (k === 'cmp') {
        ctx.beginPath();
        ctx.arc(x, y, r * 0.8, 0, TAU);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x - r * 0.56, y - r * 0.56);
        ctx.lineTo(x + r * 0.56, y + r * 0.56);
        ctx.moveTo(x + r * 0.56, y - r * 0.56);
        ctx.lineTo(x - r * 0.56, y + r * 0.56);
        ctx.stroke();
        R.text(ctx, '+', x - r * 1.05, y - r * 0.2, 11, { a: 'center', w: 700 });
        R.text(ctx, '−', x - r * 0.2, y + r * 1.3, 11, { a: 'center', w: 700 });
      } else if (k === 'eff') {
        ctx.strokeRect(x - r * 0.8, y - r * 0.55, r * 1.2, r * 1.1);
        ctx.beginPath();
        ctx.moveTo(x + r * 0.4, y - r * 0.3);
        ctx.lineTo(x + r, y);
        ctx.lineTo(x + r * 0.4, y + r * 0.3);
        ctx.stroke();
      } else if (k === 'bb') {
        ctx.fillRect(x - r * 0.8, y - r * 0.6, r * 1.6, r * 1.2);
        R.text(ctx, '?', x, y + 1, r * 0.8, { a: 'center', b: 'middle', w: 700, c: '#fff' });
      } else if (k === 'hom') {
        ctx.strokeRect(x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6);
        ctx.beginPath();
        ctx.arc(x, y + r * 0.3, r * 0.55, Math.PI, 0);
        ctx.stroke();
        const a = Math.PI * 1.35;
        ctx.beginPath();
        ctx.moveTo(x, y + r * 0.3);
        ctx.lineTo(x + Math.cos(a) * r * 0.6, y + r * 0.3 + Math.sin(a) * r * 0.6);
        ctx.stroke();
      } else if (k === 'alg') {
        ctx.beginPath();
        ctx.moveTo(x - r * 0.2, y - r);
        ctx.lineTo(x - r * 0.55, y + r * 0.1);
        ctx.lineTo(x + r * 0.1, y + r * 0.1);
        ctx.lineTo(x - r * 0.15, y + r);
        ctx.lineTo(x + r * 0.55, y - r * 0.2);
        ctx.lineTo(x - r * 0.05, y - r * 0.2);
        ctx.lineTo(x + r * 0.2, y - r);
        ctx.closePath();
        ctx.fill();
      }
      if (n.props.caption)
        R.text(ctx, R.clipText(ctx, n.props.caption, w - 8), w / 2, h - 8, 9, { a: 'center', c: '#333' });
      ctx.restore();
    }
  });
})();
