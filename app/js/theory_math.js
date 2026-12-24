// EDDY theory, part 2: math formulations (TeX-lite, rendered by E.tex), generated figures, and flowchart entries.
'use strict';
(() => {
  const TY = E.theory.types;

  // ---------- TeX-lite → HTML ----------
  const SYM = {
    alpha: 'α',
    beta: 'β',
    gamma: 'γ',
    delta: 'δ',
    epsilon: 'ϵ',
    varepsilon: 'ε',
    zeta: 'ζ',
    eta: 'η',
    theta: 'θ',
    iota: 'ι',
    kappa: 'κ',
    lambda: 'λ',
    mu: 'μ',
    nu: 'ν',
    xi: 'ξ',
    pi: 'π',
    rho: 'ρ',
    sigma: 'σ',
    tau: 'τ',
    phi: 'ϕ',
    varphi: 'φ',
    chi: 'χ',
    psi: 'ψ',
    omega: 'ω',
    Gamma: 'Γ',
    Delta: 'Δ',
    Theta: 'Θ',
    Lambda: 'Λ',
    Xi: 'Ξ',
    Pi: 'Π',
    Sigma: 'Σ',
    Phi: 'Φ',
    Psi: 'Ψ',
    Omega: 'Ω',
    partial: '∂',
    nabla: '∇',
    infty: '∞',
    cdot: '·',
    cdots: '⋯',
    ldots: '…',
    dots: '…',
    times: '×',
    le: '≤',
    leq: '≤',
    ge: '≥',
    geq: '≥',
    ne: '≠',
    neq: '≠',
    approx: '≈',
    sim: '∼',
    simeq: '≃',
    equiv: '≡',
    propto: '∝',
    in: '∈',
    notin: '∉',
    subset: '⊂',
    subseteq: '⊆',
    cup: '∪',
    cap: '∩',
    to: '→',
    mapsto: '↦',
    leftarrow: '←',
    gets: '←',
    rightarrow: '→',
    Rightarrow: '⇒',
    Leftrightarrow: '⇔',
    iff: '⇔',
    forall: '∀',
    exists: '∃',
    neg: '¬',
    land: '∧',
    lor: '∨',
    pm: '±',
    mp: '∓',
    circ: '∘',
    otimes: '⊗',
    oplus: '⊕',
    odot: '⊙',
    top: '⊤',
    ell: 'ℓ',
    mid: ' | ',
    langle: '⟨',
    rangle: '⟩',
    lVert: '‖',
    rVert: '‖',
    Vert: '‖',
    '{': '{',
    '}': '}',
    ',': '\u2009',
    ';': '\u2005',
    ':': '\u2005',
    '!': '',
    quad: '\u2003',
    qquad: '\u2003\u2003',
    ' ': ' ',
    '|': '‖',
    '%': '%',
    '#': '#',
    '&': '&amp;',
    _: '_'
  };
  const BIG = { sum: '∑', prod: '∏', int: '∫', oint: '∮', iint: '∬' };
  const FN = [
    'sin',
    'cos',
    'tan',
    'tanh',
    'sinh',
    'cosh',
    'exp',
    'log',
    'ln',
    'min',
    'max',
    'arg',
    'lim',
    'sup',
    'inf',
    'det',
    'sgn',
    'Re',
    'Im',
    'Pr',
    'var',
    'mod'
  ];
  const BB = { R: 'ℝ', N: 'ℕ', Z: 'ℤ', Q: 'ℚ', C: 'ℂ', E: '𝔼', P: 'ℙ' };
  const CAL = { N: '𝒩', A: '𝒜', U: '𝒰', L: 'ℒ', O: '𝒪', H: 'ℋ', F: 'ℱ', S: '𝒮', P: '𝒫', B: 'ℬ' };
  const ACC = { dot: '\u0307', ddot: '\u0308', hat: '\u0302', bar: '\u0304', tilde: '\u0303', vec: '\u20d7' };
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  E.tex = src => {
    let i = 0;
    const s = String(src);
    const group = () => {
      // {…} or one token
      while (s[i] === ' ') i++;
      if (s[i] === '{') {
        i++;
        const o = seq('}');
        i++;
        return o;
      }
      return atom();
    };
    const raw = () => {
      if (s[i] === '{') {
        const j = s.indexOf('}', i);
        const r = s.slice(i + 1, j);
        i = j + 1;
        return r;
      }
      return s[i++] || '';
    };
    const atom = () => {
      const c = s[i];
      if (c === undefined) return '';
      if (c === '\\') {
        i++;
        if (s[i] === '\\') {
          i++;
          return '\n';
        }
        const m = /^[A-Za-z]+/.exec(s.slice(i));
        const cmd = m ? m[0] : s[i];
        i += cmd.length;
        if (cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac') {
          const a = group(),
            b = group();
          return `<span class="fr"><span>${a}</span><span>${b}</span></span>`;
        }
        if (cmd === 'sqrt') {
          const a = group();
          return `√<span class="rt">${a}</span>`;
        }
        if (cmd === 'text' || cmd === 'mathrm' || cmd === 'operatorname' || cmd === 'textrm')
          return `<span class="up">${esc(raw())}</span>`;
        if (cmd === 'mathbf' || cmd === 'boldsymbol') return `<b>${group()}</b>`;
        if (cmd === 'mathbb') {
          const r = raw();
          return `<span class="up">${[...r].map(ch => BB[ch] || ch).join('')}</span>`;
        }
        if (cmd === 'mathcal') {
          const r = raw();
          return `<span class="up">${[...r].map(ch => CAL[ch] || ch).join('')}</span>`;
        }
        if (ACC[cmd]) {
          const a = group();
          return a.replace(/^(<i>)?(.)/, (q, t, ch) => (t || '') + ch + ACC[cmd]);
        }
        if (cmd === 'overset' || cmd === 'stackrel') {
          const a = group(),
            b = group();
          return `<span class="os"><span>${a}</span><span>${b}</span></span>`;
        }
        if (
          cmd === 'left' ||
          cmd === 'right' ||
          cmd === 'big' ||
          cmd === 'Big' ||
          cmd === 'bigg' ||
          cmd === 'displaystyle'
        ) {
          if (/^[()[\]|.]/.test(s[i])) {
            const d = s[i++];
            return d === '.' ? '' : d;
          }
          return '';
        }
        if (cmd === 'llbracket') return '⟦';
        if (cmd === 'rrbracket') return '⟧';
        if (BIG[cmd]) return `<span class="op">${BIG[cmd]}</span>`;
        if (FN.includes(cmd)) return `<span class="up">${cmd}</span>`;
        return SYM[cmd] ?? esc(cmd);
      }
      if (c === '^' || c === '_') {
        i++;
        const a = group();
        return c === '^' ? `<sup>${a}</sup>` : `<sub>${a}</sub>`;
      }
      if (/[A-Za-z]/.test(c)) {
        i++;
        return `<i>${c}</i>`;
      }
      if (c === '\n') {
        i++;
        return '\n';
      }
      if (c === '&') {
        i++;
        return '';
      }
      if (c === '-') {
        i++;
        return '−';
      }
      if (c === "'") {
        i++;
        return '′';
      }
      if (c === '*') {
        i++;
        return '*';
      }
      if (/[=<>+]/.test(c) && s[i + 1] !== '=') {
        i++;
        return `<span class="rel">${esc(c)}</span>`;
      }
      i++;
      return esc(c);
    };
    const seq = end => {
      let o = '';
      while (i < s.length && s[i] !== end) o += atom();
      return o;
    };
    const out = seq(undefined);
    return out
      .split('\n')
      .map(l => `<span class="ln">${l}</span>`)
      .join('');
  };

  // ---------- figures: tiny SVG plots generated from code ----------
  // One frame for all: y name and legend above the plot, x name and end values below it.
  const W = 270,
    H = 134,
    M = { l: 10, r: 10, t: 22, b: 20 };
  const CH = 4.8; // width of one label character
  const len = t => [...t.replace(/<[^>]*>/g, '')].length * CH;
  const sub = t => `<tspan dy="2" font-size="6">${t}</tspan>`;
  const text = (x, y, t, a = 'start') =>
    `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${a}" class="tl">${t}</text>`;
  const num = x => String(+x.toPrecision(2)).replace('-', '−');
  const svg = (inner, xl, yl, range) =>
    `<svg viewBox="0 0 ${W} ${H}" class="tfig"><path d="M${M.l},${M.t}V${H - M.b}H${W - M.r}" stroke="currentColor" fill="none" opacity=".28"/>${inner}` +
    (xl ? text(W / 2, H - 7, xl, 'middle') : '') +
    (yl ? text(M.l, 12, yl) : '') +
    (range ? text(M.l, H - 7, num(range[0])) + text(W - M.r, H - 7, num(range[1]), 'end') : '') +
    '</svg>';
  const scale = (x0, x1, y0, y1) => [
    x => M.l + ((x - x0) / (x1 - x0)) * (W - M.l - M.r),
    y => H - M.b - ((y - y0) / (y1 - y0)) * (H - M.t - M.b)
  ];
  // a gap (non-finite value) lifts the pen
  const path = (pts, sx, sy) => {
    let pen = false,
      d = '';
    for (const [x, y] of pts) {
      if (Number.isFinite(y)) d += (pen ? 'L' : 'M') + sx(x).toFixed(1) + ',' + sy(y).toFixed(1);
      pen = Number.isFinite(y);
    }
    return d;
  };
  const STY = ['', 'stroke-dasharray="5 3"', 'stroke-dasharray="1.5 2.5"', 'opacity=".45"'];
  const legend = items => {
    let x = W - M.r,
      g = '';
    for (const [l, st] of items.slice().reverse()) {
      x -= len(l);
      g += text(x, 12, l);
      if (items.length > 1) {
        x -= 17;
        g += `<path d="M${x.toFixed(1)},9.5h13" stroke="currentColor" fill="none" stroke-width="1.4" ${st}/>`;
      }
      x -= 9;
    }
    return g;
  };
  // curves: [[f, label, style?]], x range, y range; a curve is cut where it leaves the frame
  const curves = (cs, x0, x1, y0, y1, xl, yl, extra = () => '', more = []) => {
    const [sx, sy] = scale(x0, x1, y0, y1);
    let g = '';
    const key = [];
    cs.forEach(([f, l, style], k) => {
      const pts = [],
        N = 480,
        st = style || STY[k % 4];
      for (let j = 0; j <= N; j++) {
        const x = x0 + ((x1 - x0) * j) / N,
          y = f(x);
        pts.push([x, y < y0 - 1e-9 || y > y1 + 1e-9 ? NaN : y]);
      }
      g += `<path d="${path(pts, sx, sy)}" stroke="currentColor" fill="none" stroke-width="1.4" stroke-linejoin="round" ${st}/>`;
      if (l) key.push([l, st]);
    });
    return svg(g + legend(key.concat(more)) + extra(sx, sy), xl, yl, [x0, x1]);
  };
  // series of points fitted to the frame: [[[x,y],…],…], drawn as lines or dots
  const series = (S, xl, yl, { dots, names = [] } = {}) => {
    let x0 = Infinity,
      x1 = -Infinity,
      y0 = Infinity,
      y1 = -Infinity;
    for (const [x, y] of S.flat()) {
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
    const py = (y1 - y0) * 0.05 || 1;
    const [sx, sy] = scale(x0, x1, y0 - py, y1 + py);
    const g = S.map((P, k) =>
      dots
        ? `<path d="${P.map(([x, y]) => `M${sx(x).toFixed(1)},${sy(y).toFixed(1)}h.8`).join('')}" stroke="currentColor" stroke-width=".8"/>`
        : `<path d="${path(P, sx, sy)}" stroke="currentColor" fill="none" stroke-width="1.1" stroke-linejoin="round" ${['', 'opacity=".45"'][k]}/>`
    ).join('');
    return svg(g + legend(names.map((l, k) => [l, ['', 'opacity=".45"'][k]])), xl, yl, [x0, x1]);
  };
  const pts2 = (P, xl, yl, dots) => series([P], xl, yl, { dots });
  const grid = (nx, ny, on, square) => {
    const gh = H - 2 * M.l,
      gw = square ? gh : W - 2 * M.l,
      left = (W - gw) / 2,
      cw = gw / nx,
      ch = gh / ny;
    let d = '';
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        if (!on(x, y)) continue;
        let e = x + 1;
        while (e < nx && on(e, y)) e++;
        const w = ((e - x) * cw).toFixed(2);
        d += `M${(left + x * cw).toFixed(2)},${(M.l + y * ch).toFixed(2)}h${w}v${(ch + 0.15).toFixed(2)}h-${w}z`;
        x = e;
      }
    return `<svg viewBox="0 0 ${W} ${H}" class="tfig"><path d="${d}" fill="currentColor"/></svg>`;
  };
  const rk = (f, x, dt, n, every = 1) => {
    const out = [x.slice()];
    for (let k = 0; k < n; k++) {
      const a = f(x),
        b = f(x.map((v, j) => v + (dt / 2) * a[j])),
        c = f(x.map((v, j) => v + (dt / 2) * b[j])),
        d = f(x.map((v, j) => v + dt * c[j]));
      x = x.map((v, j) => v + (dt / 6) * (a[j] + 2 * b[j] + 2 * c[j] + d[j]));
      if (k % every === 0) out.push(x.slice());
    }
    return out;
  };
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());

  const FIG = {
    stock: () =>
      curves(
        [
          [t => 10 * (1 - Math.exp(-t / 2)), 'from 0'],
          [t => 10 + 8 * Math.exp(-t / 2), 'from 18']
        ],
        0,
        10,
        0,
        19,
        't',
        'S'
      ),
    flow: () =>
      curves(
        [
          [t => Math.exp(-0.5 * t), 'k = 0.5'],
          [t => Math.exp(-1.2 * t), 'k = 1.2'],
          [t => Math.exp(0.15 * t) / 4.5, 'growth']
        ],
        0,
        8,
        0,
        1.05,
        't',
        'S'
      ),
    lookup: () =>
      curves(
        [
          [
            x =>
              x < 0.2
                ? 0.05
                : x < 0.5
                  ? 0.05 + ((x - 0.2) / 0.3) * 0.5
                  : x < 0.8
                    ? 0.55 + ((x - 0.5) / 0.3) * 0.4
                    : 0.95,
            'linear between points'
          ]
        ],
        0,
        1,
        0,
        1.05,
        'x',
        'y',
        (sx, sy) =>
          [
            [0, 0.05],
            [0.2, 0.05],
            [0.5, 0.55],
            [0.8, 0.95],
            [1, 0.95]
          ]
            .map(([x, y]) => `<circle cx="${sx(x)}" cy="${sy(y)}" r="2.3" fill="currentColor"/>`)
            .join('')
      ),
    delay: () =>
      curves(
        [
          [t => (t >= 1 ? 1 : 0), 'input'],
          [t => (t >= 3 ? 1 : 0), 'pipeline'],
          [
            t => {
              const u = Math.max(0, (3 * (t - 1)) / 2);
              return 1 - Math.exp(-u) * (1 + u + (u * u) / 2);
            },
            'smooth'
          ]
        ],
        0,
        8,
        0,
        1.1,
        't',
        'y'
      ),
    noise: () => {
      seed = 11;
      let w = 0,
        o = 0;
      const P = [],
        Q = [];
      for (let k = 0; k < 220; k++) {
        w += gauss() * 0.2;
        o += -o * 0.08 + gauss() * 0.25;
        P.push([k, w]);
        Q.push([k, o]);
      }
      return series([P, Q], 'step', 'value', { names: ['walk', 'OU'] });
    },
    sweep: () =>
      curves(
        [0.3, 0.5, 0.8, 1.2, 2].map((r, k) => [
          t => 100 / (1 + 99 * Math.exp(-r * t)),
          k === 0 ? 'r = 0.3' : k === 4 ? 'r = 2' : '',
          `opacity="${0.35 + 0.16 * k}"`
        ]),
        0,
        20,
        0,
        105,
        't',
        'P'
      ),
    ode: () => {
      const P = rk(([x, y]) => [y, 1.5 * (1 - x * x) * y - x], [0.1, 0], 0.02, 2400, 2);
      return pts2(
        P.map(([x, y]) => [x, y]),
        'x',
        'ẋ'
      );
    },
    phase: () => FIG.ode(),
    map: () => FIG.bifur(),
    bifur: () => {
      const P = [];
      for (let r = 2.8; r <= 4; r += 0.005) {
        let x = 0.5;
        for (let k = 0; k < 300; k++) x = r * x * (1 - x);
        for (let k = 0; k < 40; k++) {
          x = r * x * (1 - x);
          P.push([r, x]);
        }
      }
      return pts2(P, 'r', 'x*', true);
    },
    cobweb: () => {
      const r = 3.3,
        [sx, sy] = scale(0, 1, 0, 1);
      let x = 0.1,
        d = `M${sx(x)},${sy(0)}`;
      for (let k = 0; k < 24; k++) {
        const y = r * x * (1 - x);
        d += `L${sx(x)},${sy(y)}L${sx(y)},${sy(y)}`;
        x = y;
      }
      const f = [];
      for (let j = 0; j <= 100; j++) f.push([j / 100, ((r * j) / 100) * (1 - j / 100)]);
      return svg(
        `<path d="${path(f, sx, sy)}" stroke="currentColor" fill="none" stroke-width="1.4"/><path d="M${sx(0)},${sy(0)}L${sx(1)},${sy(1)}" stroke="currentColor" opacity=".4"/><path d="${d}" stroke="currentColor" fill="none" stroke-width=".8" opacity=".75"/>`,
        'xₙ',
        'xₙ₊₁',
        [0, 1]
      );
    },
    ca: () => {
      const n = 101,
        rows = 50,
        rule = 30;
      let s = Array(n).fill(0);
      s[50] = 1;
      const R = [s];
      for (let t = 1; t < rows; t++) {
        const p = R[t - 1];
        R.push(p.map((_, i) => (rule >> ((p[(i + n - 1) % n] << 2) | (p[i] << 1) | p[(i + 1) % n])) & 1));
      }
      return grid(n, rows, (x, y) => R[y][x]);
    },
    rnn: () =>
      curves(
        [
          [x => Math.tanh(0.8 * x), 'g = 0.8'],
          [x => Math.tanh(1.5 * x), 'g = 1.5'],
          [x => x, '']
        ],
        -3,
        3,
        -1.2,
        1.2,
        'h',
        'tanh(g h)'
      ),
    landscape: () => {
      const f = x => x * x;
      const [sx, sy] = scale(-2, 2, 0, 4);
      let x = -1.9,
        g = '';
      for (let k = 0; k < 8; k++) {
        const nx = x - 0.8 * 2 * x;
        g += `<path d="M${sx(x)},${sy(f(x))}L${sx(nx)},${sy(f(nx))}" stroke="currentColor" opacity=".7" stroke-dasharray="3 2"/><circle cx="${sx(x)}" cy="${sy(f(x))}" r="2.2" fill="currentColor"/>`;
        x = nx;
      }
      return curves([[f, 'L = θ², η = 0.8']], -2, 2, 0, 4, 'θ', 'L', () => g);
    },
    ising: () =>
      curves(
        [[T => (T < 2.269 ? Math.pow(1 - Math.pow(Math.sinh(2 / T), -4), 1 / 8) : 0), 'exact, 2-D']],
        0.5,
        4,
        0,
        1.05,
        'T',
        '|m|',
        (sx, sy) =>
          `<path d="M${sx(2.269)},${sy(0)}V${sy(1.05)}" stroke="currentColor" opacity=".35" stroke-dasharray="2 2"/>` +
          text(sx(2.269) + 5, sy(0.9), `T${sub('c')}<tspan dy="-2"> ≈ 2.27</tspan>`)
      ),
    kuramoto: () => curves([[K => (K > 1 ? Math.sqrt(1 - 1 / K) : 0), '']], 0, 5, 0, 1, `K / K${sub('c')}`, 'r'),
    boids: () => curves([[e => 1 / (1 + Math.exp((e - 0.5) / 0.07)), '']], 0, 1, 0, 1.05, 'noise η', 'polarisation φ'),
    replicator: () => {
      const P = rk(([x]) => [x * (1 - x) * (2 * x - 0.6)], [0.32], 0.05, 200).map((v, k) => [k * 0.05, v[0]]);
      const Q = rk(([x]) => [x * (1 - x) * (2 * x - 0.6)], [0.28], 0.05, 200).map((v, k) => [k * 0.05, v[0]]);
      return series([P, Q], 't', 'share of stag', { names: ['from 0.32', 'from 0.28'] });
    },
    hopfield: () =>
      curves(
        [
          [x => x ** 4 / 4 - (x * x) / 2, 'no cue'],
          [x => x ** 4 / 4 - (x * x) / 2 - 0.2 * x, 'with cue']
        ],
        -1.6,
        1.6,
        -0.5,
        0.6,
        'overlap m',
        'E'
      ),
    potential: () =>
      curves(
        [
          [x => x ** 4 / 4 - (x * x) / 2, 'h = 0'],
          [x => x ** 4 / 4 - (x * x) / 2 - 0.385 * x, 'h at the fold']
        ],
        -1.7,
        1.7,
        -0.75,
        0.6,
        'x',
        'V'
      ),
    hist: () =>
      curves(
        [
          [x => Math.exp(-((x - 3) ** 2) / 2) / Math.sqrt(2 * Math.PI), 'Gaussian'],
          [x => 0.8 * Math.pow(x + 0.6, -2), 'power law']
        ],
        0,
        10,
        0,
        0.45,
        'x',
        'p(x)'
      ),
    spectrum: () =>
      curves(
        [
          [f => 1 / (1 + ((f - 3) / 0.25) ** 2) + 0.02, 'oscillation'],
          [f => 0.5 / (f + 0.3), '1/f']
        ],
        0,
        8,
        0,
        1.05,
        'f',
        'power'
      ),
    recur: () => {
      const x = k => [Math.sin(k * 0.4) + 0.3 * Math.sin(k * 0.247), Math.cos(k * 0.4) + 0.3 * Math.cos(k * 0.247)];
      return grid(110, 110, (i, j) => Math.hypot(x(i)[0] - x(109 - j)[0], x(i)[1] - x(109 - j)[1]) < 0.3, true);
    },
    entropy: () =>
      curves(
        [[p => (p <= 0 || p >= 1 ? 0 : -p * Math.log2(p) - (1 - p) * Math.log2(1 - p)), '']],
        0,
        1,
        0,
        1.05,
        'p',
        'entropy of a coin, bits'
      ),
    info: () =>
      curves([[r => -0.5 * Math.log2(1 - r * r), '']], 0, 0.99, 0, 3, 'correlation ρ', 'mutual information, bits'),
    proj3d: () => {
      const P = rk(([x, y, z]) => [10 * (y - x), x * (28 - z) - y, x * y - (8 / 3) * z], [1, 1, 1], 0.005, 6000, 3);
      return pts2(
        P.map(([x, , z]) => [x, z]),
        'x',
        'z'
      );
    },
    queue: () =>
      curves(
        [
          [r => (r * r) / (1 - r), 'random service'],
          [r => (r * r) / (2 - 2 * r), 'fixed']
        ],
        0,
        0.95,
        0,
        18,
        'load ρ',
        'mean waiting'
      ),
    population: () => FIG.agents(),
    series: () => curves([[t => 2 + Math.sin(t) + 0.5 * Math.sin(3.1 * t)]], 0, 12, 0, 4, 't', 'measured'),
    agents: () => {
      const P = rk(([s, i]) => [-0.5 * s * i, 0.5 * s * i - 0.15 * i], [0.99, 0.01], 0.1, 600, 2);
      const sx = k => k * 0.2;
      return curves(
        [
          [t => P[Math.min(P.length - 1, Math.round(t / 0.2))][0], 'S'],
          [t => P[Math.min(P.length - 1, Math.round(t / 0.2))][1], 'I'],
          [
            t =>
              1 - P[Math.min(P.length - 1, Math.round(t / 0.2))][0] - P[Math.min(P.length - 1, Math.round(t / 0.2))][1],
            'R'
          ]
        ],
        0,
        100,
        0,
        1.02,
        't',
        'share'
      );
    },
    gillespie: () => {
      seed = 4321;
      let x = 0,
        t = 0;
      const P = [[0, 0]];
      while (t < 30) {
        const a1 = 4,
          a2 = 0.2 * x,
          a0 = a1 + a2;
        t += -Math.log(rnd() + 1e-12) / a0;
        P.push([t, x]);
        x += rnd() * a0 < a1 ? 1 : -1;
        P.push([t, x]);
      }
      return curves(
        [[t => 20 * (1 - Math.exp(-0.2 * t)), 'mean']],
        0,
        30,
        0,
        32,
        't',
        'n',
        (sx, sy) =>
          `<path d="${path(
            P.filter(p => p[0] <= 30),
            sx,
            sy
          )}" stroke="currentColor" fill="none" stroke-width=".9" opacity=".45"/>`,
        [['one run', 'opacity=".45"']]
      );
    },
    esn: () => FIG.rnn(),
    source: () =>
      curves(
        [
          [t => (t >= 2 ? 1 : 0), 'step'],
          [t => 0.5 + 0.5 * Math.sin((2 * Math.PI * t) / 4), 'sine'],
          [t => (Math.sin((2 * Math.PI * t) / 4) > 0 ? 1.1 : 0.1), 'square']
        ],
        0,
        10,
        0,
        1.25,
        't',
        'u'
      ),
    gain: () =>
      curves(
        [
          [x => 0.5 * x, 'K = ½'],
          [x => 2 * x, 'K = 2']
        ],
        0,
        4,
        0,
        4,
        'u',
        'y'
      ),
    integ: () =>
      curves(
        [
          [t => (t >= 1 ? 1 : 0), 'u'],
          [t => Math.max(0, t - 1) / 4, '∫u']
        ],
        0,
        8,
        0,
        1.9,
        't',
        ''
      ),
    deriv: () =>
      curves(
        [
          [t => Math.sin(t), 'u = sin t'],
          [t => Math.cos(t), 'du/dt']
        ],
        0,
        9,
        -1.1,
        1.1,
        't',
        ''
      ),
    sat: () => curves([[u => Math.max(-1, Math.min(1, u)), '']], -3, 3, -1.5, 1.5, 'u', 'y'),
    relay: () => {
      const [sx, sy] = scale(16, 24, -0.2, 1.2);
      const d = `M${sx(16.5)},${sy(1)}H${sx(21)}V${sy(0)}H${sx(23.5)}M${sx(23.5)},${sy(0)}H${sx(19)}V${sy(1)}`;
      return svg(
        `<path d="${d}" stroke="currentColor" fill="none" stroke-width="1.4"/>` +
          text(sx(19) - 5, sy(0.45), 'on below 19', 'end') +
          text(sx(21) + 5, sy(0.45), 'off above 21'),
        'input',
        'output',
        [16, 24]
      );
    },
    lag: () =>
      curves(
        [
          [t => 1 - Math.exp(-t / 1), 'τ = 1'],
          [t => 1 - Math.exp(-t / 3), 'τ = 3']
        ],
        0,
        10,
        0,
        1.05,
        't',
        'y / K',
        (sx, sy) =>
          `<path d="M${sx(0)},${sy(0.632)}H${sx(1)}V${sy(0)}" stroke="currentColor" fill="none" opacity=".35" stroke-dasharray="2 2"/>` +
          text(sx(1) + 5, sy(0.12), '63% at t = τ')
      ),
    deadtime: () =>
      curves(
        [
          [t => (t >= 1 ? 1 - Math.exp(-(t - 1)) : 0), 'u'],
          [t => (t >= 3.5 ? 1 - Math.exp(-(t - 3.5)) : 0), 'u(t − D)']
        ],
        0,
        10,
        0,
        1.05,
        't',
        'y'
      ),
    pid: () => {
      const z = 0.3,
        w = 1.6,
        wd = w * Math.sqrt(1 - z * z);
      return curves(
        [
          [
            t => 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + (z / Math.sqrt(1 - z * z)) * Math.sin(wd * t)),
            'ζ = 0.3'
          ],
          [t => 1 - Math.exp(-1 * w * t) * (1 + w * t), 'ζ = 1'],
          [() => 1, '', 'opacity=".3"']
        ],
        0,
        10,
        0,
        1.45,
        't',
        'y'
      );
    },
    homeostat: () => {
      seed = 1009;
      const P = [];
      let x = 0.3,
        wt = 1.9;
      for (let t = 0; t < 200; t++) {
        x += (wt - 1) * x * 0.12 + gauss() * 0.03;
        if (Math.abs(x) > 1) {
          P.push([t, Math.sign(x)], [t, NaN]);
          // new weights: often still unstable, at last a stable set
          wt = P.length < 130 ? 1.4 + rnd() * 0.6 : 0.2;
          x = -Math.sign(x) * 0.25;
        }
        P.push([t, x]);
      }
      return curves(
        [
          [() => 1, 'dashed: limit', STY[1]],
          [() => -1, '', STY[1]]
        ],
        0,
        200,
        -1.2,
        1.2,
        'time',
        'needle',
        (sx, sy) => `<path d="${path(P, sx, sy)}" stroke="currentColor" fill="none" stroke-width="1"/>`
      );
    },
    opinion: () => {
      seed = 9;
      const n = 60,
        X = Array.from({ length: n }, () => rnd());
      const P = [];
      for (let s = 0; s <= 2400; s++) {
        if (s % 40 === 0) X.forEach(x => P.push([s, x]));
        const i = (rnd() * n) | 0,
          j = (rnd() * n) | 0;
        if (Math.abs(X[i] - X[j]) < 0.2) {
          const d = X[j] - X[i];
          X[i] += 0.3 * d;
          X[j] -= 0.3 * d;
        }
      }
      return pts2(P, 'encounters', 'opinion', true);
    },
    rd: () => {
      const n = 90,
        m = 40;
      return grid(
        n,
        m,
        (x, y) => Math.sin(x * 0.45) + Math.sin(y * 0.5 + Math.sin(x * 0.12) * 2) + Math.sin((x + y) * 0.21) > 0.6
      );
    },
    network: () => {
      seed = 21;
      const n = 26,
        P = Array.from({ length: n }, (_, k) => [
          W / 2 + Math.cos((k / n) * 6.283) * 95,
          H / 2 + Math.sin((k / n) * 6.283) * 54
        ]);
      let g = '';
      for (let k = 0; k < n; k++)
        for (const d of [1, 2]) g += `<path d="M${P[k]}L${P[(k + d) % n]}" stroke="currentColor" opacity=".35"/>`;
      for (let r = 0; r < 4; r++) {
        const a = (rnd() * n) | 0,
          b = (rnd() * n) | 0;
        g += `<path d="M${P[a]}L${P[b]}" stroke="currentColor" stroke-width="1.3"/>`;
      }
      g += P.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="2.6" fill="currentColor"/>`).join('');
      return `<svg viewBox="0 0 ${W} ${H}" class="tfig">${g}</svg>`;
    }
  };
  const CAP = {
    stock: 'Accumulation toward equilibrium, where inflow = outflow.',
    flow: 'Outflow ∝ stock gives exponential decay; inflow ∝ stock gives growth.',
    lookup: 'A table function: linear between the points, flat past the ends.',
    delay: 'A step through a pipeline arrives intact and late; through smooth₃ it arrives spread out.',
    noise: 'A random walk wanders without limit; Ornstein–Uhlenbeck noise is pulled back to 0.',
    sweep: 'One run per value of r: a family of logistic curves.',
    ode: 'A limit cycle: every nearby start spirals onto the same closed orbit.',
    phase: 'A limit cycle in the phase plane (Van der Pol).',
    map: 'Logistic map bifurcation diagram: period doubling into chaos.',
    bifur: 'Period doubling accumulates at r ≈ 3.5699, then chaos with periodic windows.',
    cobweb: 'Graphical iteration at r = 3.3 settles on a 2-cycle.',
    ca: 'Rule 30 from a single cell: simple rule, random-looking output.',
    rnn: 'The gain g sets the slope at the origin: g > 1 makes the zero state unstable.',
    landscape: 'With η above 1/λ the steps overshoot and alternate sides, but still converge while η < 2/λ.',
    ising: 'Spontaneous magnetisation vanishes at T꜀ (exact 2-D solution).',
    kuramoto: 'Mean-field synchrony grows as a square root past the critical coupling.',
    boids: 'The order parameter collapses as noise rises: a kinetic phase transition.',
    replicator: 'Two starting shares either side of the unstable point end at different equilibria.',
    hopfield: 'Stored patterns sit at energy minima; a cue tilts the landscape.',
    potential: 'Tilting a double well: at h꜀ one minimum vanishes in a fold, a tipping point.',
    hist: 'A heavy tail decays as a power, so extremes are far likelier than under a Gaussian.',
    spectrum: 'An oscillation is a peak; a 1/f slope means correlations at all scales.',
    recur: 'A quasi-periodic signal: diagonal lines mean the trajectory repeats itself.',
    entropy: 'Entropy is greatest when outcomes are equally likely.',
    info: 'For Gaussian signals mutual information depends only on the correlation.',
    proj3d: 'The Lorenz attractor projected on (x, z).',
    queue: 'One server: waiting explodes near full load, and steady service halves it.',
    population: 'The smooth limit of many well-mixed agents: S → I → R.',
    series: 'A measured input, joined by straight lines between rows.',
    agents: 'Mean-field SIR: the epidemic peaks when S falls to 1/R₀.',
    gillespie: 'One exact birth–death path, noisy around the deterministic mean.',
    esn: 'Reservoir units saturate through tanh; the spectral radius sets the memory.',
    source: 'Three standard test signals.',
    gain: 'A static gain scales the input.',
    integ: 'Integrating a step gives a ramp: the integrator remembers.',
    deriv: 'The derivative leads the signal by a quarter period.',
    sat: 'Saturation: linear in the middle, flat at the limits.',
    relay: 'Hysteresis: the switching point depends on the direction of approach.',
    lag: 'A first-order lag reaches 63% of its final value after one time constant.',
    deadtime: 'Dead time shifts the response without changing its shape.',
    pid: 'Closed-loop step responses: less damping means faster rise and more overshoot.',
    homeostat: 'Ultrastability: each time a needle hits a limit the weights jump, until a stable set is found.',
    opinion: 'With confidence bound ε = 0.2 the crowd splits into a few camps.',
    rd: 'Turing patterns: stripes and spots set by the diffusion ratio (schematic).',
    network: 'A ring lattice with a few shortcuts: a small world.'
  };

  // ---------- math formulations ----------
  const MATH = {
    stock:
      'S(t) = S(t_0) + \\int_{t_0}^{t} \\Big( \\sum_i q^{in}_i(s) - \\sum_j q^{out}_j(s) \\Big)\\, ds \\\\ \\dot{S} = \\sum_i q^{in}_i - \\sum_j q^{out}_j, \\quad S \\ge 0 \\text{ (non-negative stocks)}',
    flow: 'q = f(S, v, p, t) \\\\ \\text{Euler: } S_{k+1} = S_k + \\Delta t\\,(q^{in}_k - q^{out}_k) \\\\ \\text{RK4: } S_{k+1} = S_k + \\frac{\\Delta t}{6}(k_1 + 2k_2 + 2k_3 + k_4)',
    var: 'v(t) = g\\big(S(t), p, t\\big) \\quad \\text{(algebraic: no state of its own)}',
    lookup:
      '\\ell(x) = y_i + \\frac{y_{i+1} - y_i}{x_{i+1} - x_i}(x - x_i), \\quad x_i \\le x < x_{i+1} \\\\ \\ell(x) = y_1 \\text{ for } x < x_1, \\quad \\ell(x) = y_n \\text{ for } x > x_n',
    param: 'p \\in [p_{min}, p_{max}] \\subset \\mathbb{R}, \\quad \\dot{p} = 0',
    delay:
      '\\text{pipeline: } y(t) = u(t - D) \\\\ \\text{smooth}_k: \\dot{x}_1 = \\frac{k}{D}(u - x_1), \\; \\dot{x}_i = \\frac{k}{D}(x_{i-1} - x_i), \\; y = x_k \\\\ h(t) = \\frac{(k/D)^k\\, t^{k-1} e^{-kt/D}}{(k-1)!} \\quad \\text{(Erlang impulse response, mean } D)',
    noise:
      '\\text{white: } \\xi_t \\sim \\mathcal{N}(0, \\sigma^2) \\text{ i.i.d.} \\\\ \\text{OU: } dx = -\\frac{x}{\\tau}\\,dt + \\sigma\\sqrt{\\frac{2}{\\tau}}\\,dW_t \\\\ \\text{walk: } x_{k+1} = x_k + \\sigma\\sqrt{\\Delta t}\\,\\xi_k',
    sweep:
      'p_j = p_0 + \\frac{j}{m-1}(p_1 - p_0), \\quad j = 0, \\ldots, m-1 \\\\ \\{\\, x(t; p_j) : t \\in [0, T] \\,\\} \\\\ \\text{ensemble: } \\bar{x}(t) = \\frac{1}{m} \\sum_j x^{(j)}(t)',
    concept:
      '\\text{loop } L = (v_1 \\to v_2 \\to \\cdots \\to v_1) \\\\ \\text{polarity}(L) = \\prod_{e \\in L} \\text{sign}(e) \\\\ +1 \\Rightarrow R \\text{ (reinforcing)}, \\quad -1 \\Rightarrow B \\text{ (balancing)}',
    ode: '\\dot{x} = f(x, \\theta), \\quad x \\in \\mathbb{R}^n \\\\ f(x^*) = 0, \\quad J = \\frac{\\partial f}{\\partial x}\\Big|_{x^*} \\\\ x^* \\text{ stable if } \\max_i \\operatorname{Re}\\, \\lambda_i(J) < 0',
    map: "x_{n+1} = f(x_n) \\\\ x^* = f(x^*) \\text{ stable if } |f'(x^*)| < 1 \\\\ \\lambda = \\lim_{N \\to \\infty} \\frac{1}{N} \\sum_{n=0}^{N-1} \\ln |f'(x_n)|",
    network:
      'G = (V, E), \\quad A_{ij} \\in \\{0, 1\\}, \\quad k_i = \\sum_j A_{ij} \\\\ \\dot{x}_i = f(x_i) + \\sigma \\sum_j A_{ij}\\, g(x_i, x_j) \\\\ \\text{SIS threshold: } \\frac{\\beta}{\\gamma} > \\frac{\\langle k \\rangle}{\\langle k^2 \\rangle}',
    ca: "s_i^{t+1} = \\phi(s_{i-1}^t, s_i^t, s_{i+1}^t), \\quad s \\in \\{0, 1\\} \\\\ \\text{rule } R = \\sum_{a=0}^{7} 2^a\\, \\phi(a) \\\\ \\text{Life: } s' = 1 \\iff n = 3 \\lor (s = 1 \\land n = 2)",
    rnn: 'h_{t+1} = \\tanh(g W h_t + u_t), \\quad W_{ij} \\sim \\mathcal{N}(0, 1/N) \\\\ \\lambda = \\lim_{T \\to \\infty} \\frac{1}{T} \\sum_t \\ln \\frac{\\lVert \\delta h_{t+1} \\rVert}{\\lVert \\delta h_t \\rVert} \\\\ \\text{chaos for } g > 1 \\text{ as } N \\to \\infty',
    landscape:
      '\\theta_{k+1} = \\theta_k - \\eta \\nabla L(\\theta_k) \\\\ \\text{momentum: } v_{k+1} = \\mu v_k - \\eta \\nabla L(\\theta_k), \\; \\theta_{k+1} = \\theta_k + v_{k+1} \\\\ \\text{quadratic } L: \\text{ stable iff } 0 < \\eta < 2 / \\lambda_{max}(\\nabla^2 L)',
    rd: '\\partial_t u = D_u \\nabla^2 u - u v^2 + F(1 - u) \\\\ \\partial_t v = D_v \\nabla^2 v + u v^2 - (F + k) v \\\\ \\nabla^2 u_{ij} \\approx u_{i+1,j} + u_{i-1,j} + u_{i,j+1} + u_{i,j-1} - 4 u_{ij}',
    ising:
      'H(s) = -J \\sum_{\\langle ij \\rangle} s_i s_j - h \\sum_i s_i, \\quad s_i = \\pm 1 \\\\ P(s) = \\frac{e^{-H(s)/T}}{Z}, \\quad P(\\text{flip}) = \\min(1, e^{-\\Delta E / T}) \\\\ T_c = \\frac{2J}{\\ln(1 + \\sqrt{2})} \\approx 2.269 J',
    boids:
      'v_i \\leftarrow v_i + w_a(\\bar{v}_{N_i} - v_i) + w_c(\\bar{x}_{N_i} - x_i) - w_s \\sum_{j \\in N_i} \\frac{x_j - x_i}{|x_j - x_i|^2} + \\eta\\, \\xi \\\\ \\varphi = \\frac{1}{N} \\Big| \\sum_i \\frac{v_i}{|v_i|} \\Big|',
    kuramoto:
      '\\dot{\\theta}_i = \\omega_i + \\frac{K}{N} \\sum_{j=1}^{N} \\sin(\\theta_j - \\theta_i) \\\\ r e^{i\\psi} = \\frac{1}{N} \\sum_j e^{i\\theta_j} \\\\ K_c = \\frac{2}{\\pi g(0)} = 2\\gamma \\text{ (Lorentzian } g \\text{, width } \\gamma)',
    replicator:
      '\\dot{x}_i = x_i \\big[ (Ax)_i - x^{\\top} A x \\big], \\quad \\sum_i x_i = 1 \\\\ \\text{ESS } x^*: \\; x^{*\\top} A x^* > y^{\\top} A x^* \\text{ or } (= \\text{ and } x^{*\\top} A y > y^{\\top} A y)',
    hopfield:
      'W = \\frac{1}{N} \\sum_{\\mu=1}^{P} \\xi^{\\mu} (\\xi^{\\mu})^{\\top}, \\quad W_{ii} = 0 \\\\ s_i \\leftarrow \\operatorname{sgn}\\Big( \\sum_j W_{ij} s_j \\Big), \\quad E = -\\frac{1}{2} s^{\\top} W s \\\\ \\text{capacity } P_{max} \\approx 0.138\\, N',
    plot: 'y_k = x(t_k), \\quad t_k = t_0 + k \\Delta t, \\quad k = 0, \\ldots, n',
    phase:
      '\\gamma = \\{ (x(t), y(t)) : t \\in [t_0, t_1] \\} \\subset \\mathbb{R}^2 \\\\ \\text{nullclines: } \\dot{x} = 0, \\; \\dot{y} = 0 \\\\ \\text{fixed points at their crossings}',
    bifur:
      '\\mathcal{A}(\\mu) = \\omega\\text{-limit set of } x(t; \\mu) \\\\ \\text{saddle-node } \\dot{x} = \\mu - x^2 \\quad \\text{pitchfork } \\dot{x} = \\mu x - x^3 \\\\ \\text{Hopf } \\dot{z} = (\\mu + i\\omega) z - |z|^2 z \\\\ \\text{Feigenbaum } \\delta = \\lim \\frac{\\mu_n - \\mu_{n-1}}{\\mu_{n+1} - \\mu_n} \\approx 4.669',
    cobweb:
      "(x_n, x_n) \\to (x_n, f(x_n)) \\to (x_{n+1}, x_{n+1}) \\\\ \\text{converges to } x^* \\text{ when } |f'(x^*)| < 1",
    hist: '\\hat{p}(b) = \\frac{\\#\\{ x_i \\in b \\}}{n\\, |b|} \\\\ \\text{power law: } P(X > x) \\sim x^{-\\alpha} \\Rightarrow \\log P \\text{ linear in } \\log x',
    potential:
      "\\dot{x} = -V'(x), \\quad V(x) = \\frac{x^4}{4} - \\frac{a x^2}{2} - h x \\\\ \\text{fold where } V' = V'' = 0: \\; h_c = \\pm \\frac{2 a^{3/2}}{3\\sqrt{3}}",
    spectrum:
      'X(f) = \\sum_{t=0}^{N-1} x_t\\, e^{-2\\pi i f t / N} \\\\ S(f) = \\frac{1}{N} |X(f)|^2 \\quad \\text{(periodogram)}',
    recur:
      'R_{ij} = \\Theta\\big( \\varepsilon - \\lVert x_i - x_j \\rVert \\big) \\\\ RR = \\frac{1}{N^2} \\sum_{i,j} R_{ij}',
    entropy:
      'H(X) = -\\sum_x p(x) \\log_2 p(x) \\\\ h = \\lim_{L \\to \\infty} \\frac{H(X_1, \\ldots, X_L)}{L} \\quad \\text{(entropy rate)}',
    info: 'I(X; Y) = \\sum_{x,y} p(x, y) \\log_2 \\frac{p(x, y)}{p(x)\\, p(y)} \\\\ T_{X \\to Y} = \\sum p(y_{t+1}, y_t, x_t) \\log_2 \\frac{p(y_{t+1} \\mid y_t, x_t)}{p(y_{t+1} \\mid y_t)}',
    proj3d: "(x', y', z') = R_x(\\theta) R_y(\\phi)\\, (x, y, z) \\\\ (X, Y) = \\frac{f}{f + z'}\\, (x', y')",
    queue:
      '\\rho = \\frac{\\lambda s}{c}, \\quad L = \\lambda W \\\\ L_q = \\frac{\\rho^2 (1 + c_v^2)}{2(1 - \\rho)} \\quad \\text{(one server)}',
    population: 'P(\\Delta t) = 1 - e^{-r \\Delta t}, \\quad r = f(n_X, n_X / k, N_X, \\theta)',
    series: 'u(t) = u_k + (u_{k+1} - u_k) \\frac{t - t_k}{t_{k+1} - t_k}',
    agents:
      'S + I \\overset{\\beta}{\\to} 2I, \\quad I \\overset{\\gamma}{\\to} R \\\\ \\dot{S} = -\\beta S I / N, \\; \\dot{I} = \\beta S I / N - \\gamma I, \\; \\dot{R} = \\gamma I \\\\ R_0 = \\beta / \\gamma',
    gillespie:
      'a_0 = \\sum_j a_j(x), \\quad \\tau = \\frac{1}{a_0} \\ln \\frac{1}{r_1} \\\\ j: \\; \\sum_{i<j} a_i < r_2 a_0 \\le \\sum_{i \\le j} a_i, \\quad x \\leftarrow x + \\nu_j',
    esn: 'x_{t+1} = (1 - a) x_t + a \\tanh(W x_t + W_{in} u_t), \\quad \\rho(W) < 1 \\\\ y_t = W_{out} x_t, \\quad W_{out} = Y X^{\\top} (X X^{\\top} + \\lambda I)^{-1}',
    source:
      '\\text{step } u = c + A\\, H(t - t_0) \\\\ \\text{sine } u = c + A \\sin(2\\pi t / T) \\\\ \\text{square } u = c + A\\, \\operatorname{sgn} \\sin(2\\pi t / T)',
    sum: 'e = \\sum_i s_i u_i, \\quad s_i \\in \\{+1, -1\\} \\quad (e = r - y)',
    gain: 'y = K u \\\\ \\text{closed loop: } \\frac{Y}{R} = \\frac{G}{1 + G H}, \\quad L = \\prod_{\\text{loop}} K_i',
    integ: 'y(t) = y_0 + \\int_0^t u(s)\\, ds \\quad \\Leftrightarrow \\quad Y(s) = \\frac{1}{s} U(s)',
    deriv:
      'y = \\frac{du}{dt} \\approx \\frac{u_k - u_{k-1}}{\\Delta t} \\quad \\Leftrightarrow \\quad Y(s) = s\\, U(s)',
    product: 'y = \\prod_i u_i',
    sat: 'y = \\min\\big( \\max(u, u_{lo}), u_{hi} \\big)',
    relay:
      'y_k = \\text{on if } u_k < a; \\quad \\text{off if } u_k > b; \\quad y_{k-1} \\text{ otherwise} \\quad (a < b)',
    lag: '\\tau \\dot{y} = K u - y \\quad \\Leftrightarrow \\quad G(s) = \\frac{K}{\\tau s + 1} \\\\ \\text{step response: } y(t) = K\\big(1 - e^{-t/\\tau}\\big)',
    deadtime:
      'y(t) = u(t - D) \\quad \\Leftrightarrow \\quad G(s) = e^{-sD} \\\\ |G(i\\omega)| = 1, \\quad \\arg G(i\\omega) = -\\omega D',
    pid: 'u(t) = K_p\\, e(t) + K_i \\int_0^t e(s)\\, ds + K_d \\frac{de}{dt} \\\\ C(s) = K_p + \\frac{K_i}{s} + K_d s',
    fn: 'y = f(u_1, \\ldots, u_n)',
    homeostat:
      '\\dot{x}_i = -x_i + \\sum_j w_{ij} x_j \\\\ |x_i| > b \\Rightarrow w_{i\\cdot} \\leftarrow \\mathcal{U}(-1, 1)^n \\quad \\text{(step change: ultrastability)}',
    opinion:
      '\\text{pick } i, j: \\; |x_i - x_j| < \\varepsilon \\Rightarrow \\\\ x_i \\leftarrow x_i + \\mu (x_j - x_i), \\quad x_j \\leftarrow x_j + \\mu (x_i - x_j) \\\\ \\text{clusters} \\approx \\frac{1}{2\\varepsilon}',
    fc_start:
      '\\sigma_0 = \\varnothing, \\quad pc \\leftarrow \\text{start} \\\\ \\text{a run is a sequence } (pc_0, \\sigma_0) \\to (pc_1, \\sigma_1) \\to \\cdots',
    fc_end: 'pc = \\text{end} \\Rightarrow \\text{halt with final state } \\sigma',
    fc_process:
      '\\sigma \\leftarrow \\llbracket s \\rrbracket(\\sigma), \\quad pc \\leftarrow \\text{next}(pc) \\\\ \\text{Hoare: } \\{P[e/x]\\}\\; x := e \\;\\{P\\}',
    fc_decision:
      'pc \\leftarrow \\text{yes if } \\llbracket c \\rrbracket(\\sigma) \\ne 0, \\text{ else no} \\\\ \\{P \\land c\\}\\; S_{yes} \\;\\{Q\\}, \\quad \\{P \\land \\neg c\\}\\; S_{no} \\;\\{Q\\} \\\\ \\text{loop: invariant } I \\text{ with } \\{I \\land c\\}\\, S\\, \\{I\\} \\Rightarrow \\{I\\}\\, \\text{while } c \\,\\{I \\land \\neg c\\}',
    fc_io: '\\text{out} \\leftarrow \\text{out} \\cdot \\llbracket e \\rrbracket(\\sigma)',
    fc_sub: '\\sigma \\leftarrow F(\\sigma) \\quad \\text{where } F = \\llbracket \\text{subchart} \\rrbracket',
    fc_store: 'M \\leftarrow \\llbracket s \\rrbracket(M, \\sigma) \\quad \\text{(state that persists across steps)}',
    fc_join: '\\text{merge: } pc \\leftarrow \\text{next} \\quad \\text{residual: } y = x + F(x)',
    fc_watch: '\\sigma = \\{ x_1 \\mapsto v_1, \\ldots, x_n \\mapsto v_n \\}'
  };

  // ---------- flowchart blocks: notes ----------
  const FC = {
    fc_start: {
      idea: 'Where a program begins. A token leaves Start and walks the arrows; every block it reaches runs once.',
      eq: 'state σ = {}, token at Start',
      read: 'A flowchart is a state machine: the token is the program counter and the variables are the state. Only one block runs at a time.',
      try: 'Open Bubble sort and slow the rate: the token shows which comparison is running.',
      ref: 'Goldstine and von Neumann (1947), Planning and Coding of Problems for an Electronic Computing Instrument; ISO 5807 (1985) flowchart symbols'
    },
    fc_end: {
      idea: 'The program halts here. Any variables left are its result.',
      eq: 'halt with σ',
      read: 'A chart with no path from Start to End can loop forever. Whether an arbitrary program halts cannot be decided in general (Turing 1936).',
      try: 'Remove the exit arrow from a loop and watch the step count grow.',
      ref: 'Turing (1936), On computable numbers'
    },
    fc_process: {
      idea: 'One statement acting on the shared variables.',
      eq: 'σ ← ⟦s⟧(σ)',
      read: 'Process boxes in a row compose: the state after the chain is f₃(f₂(f₁(σ))).',
      try: 'Write "x = x * 2" in a loop and plot x: exponential growth from a two-block program.',
      ref: 'Hoare (1969), An axiomatic basis for computer programming'
    },
    fc_decision: {
      idea: 'A yes/no branch. With an arrow back upstream it becomes a loop.',
      eq: 'yes if c(σ) else no',
      read: 'Böhm and Jacopini (1966): sequence, selection and iteration are enough for any computable function. Every loop needs an invariant that holds each time round, and a measure that shrinks toward exit.',
      try: 'In Binary search, the invariant is "target is between lo and hi": check it in the Watch panel each step.',
      ref: 'Böhm and Jacopini (1966), Flow diagrams, Turing machines and languages with only two formation rules'
    },
    fc_io: {
      idea: 'Data entering or leaving the program.',
      eq: 'out ← out · e',
      read: 'Inputs and outputs are where a program touches the world: everything else is internal state.',
      try: 'Add print() calls to trace a loop.',
      ref: 'ISO 5807 (1985)'
    },
    fc_sub: {
      idea: 'A named sub-procedure: detail hidden behind one box.',
      eq: 'σ ← F(σ)',
      read: 'Abstraction: a subroutine is a black box with a contract. In an architecture diagram the boxes are layers.',
      try: 'Open the Transformer: each block hides an attention or MLP sub-network.',
      ref: 'Wheeler (1952), The use of sub-routines in programmes'
    },
    fc_store: {
      idea: 'Persistent data: a table, a cache, a set of weights.',
      eq: 'M ← ⟦s⟧(M, σ)',
      read: 'Stores are the stocks of software: state that outlives a single step.',
      try: 'Use a store to keep a running maximum.',
      ref: 'ISO 5807 (1985)'
    },
    fc_join: {
      idea: 'A merge point, or a ⊕: two paths add together.',
      eq: 'y = x + F(x)',
      read: 'In neural architectures the ⊕ is a residual connection: the block learns a correction to the identity, which keeps gradients flowing through deep stacks.',
      try: 'In the Transformer, follow the dashed residual arrows around each block.',
      ref: 'He et al. (2016), Deep residual learning for image recognition'
    },
    fc_watch: {
      idea: 'A live view of a running program’s variables, arrays and printed log.',
      eq: 'σ = {x₁ ↦ v₁, …}',
      read: 'Arrays draw as bars with index variables marked, so sorting and searching are visible as they happen.',
      try: 'Set "only" to the few variables you care about.',
      ref: 'Knuth, The Art of Computer Programming vol. 3 (sorting and searching)'
    }
  };
  for (const [k, v] of Object.entries(FC)) if (!TY[k]) TY[k] = v;
  for (const [k, m] of Object.entries(MATH)) if (TY[k]) TY[k].math = m;
  for (const [k, f] of Object.entries(FIG))
    if (TY[k]) {
      TY[k].fig = f;
      TY[k].cap = CAP[k] || '';
    }
})();
