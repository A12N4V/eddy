// Draws the cover of each tutorial subject: a real system, dithered in one bit, as app/docs/img/g-<subject>.svg.
// node scripts/covers.mjs
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const W = 200,
  H = 116, // the figure, in cells of 2 units
  OUT = join(resolve(import.meta.dirname, '..'), 'app/docs/img');
let seed = 7;
const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;

// points and lines gather in a grid; tone() turns the counts into brightness
const field = () => new Float64Array(W * H);
const dot = (g, x, y, v = 1) => {
  const i = Math.round(x),
    j = Math.round(y);
  if (i >= 0 && j >= 0 && i < W && j < H) g[j * W + i] += v;
};
const line = (g, x0, y0, x1, y1, v = 1) => {
  const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))) || 1;
  for (let k = 0; k < n; k++) dot(g, x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n, v);
};
const tone = (g, gamma = 0.6) => {
  const top = [...g].filter(v => v > 0).sort((a, b) => a - b),
    max = top[Math.floor(top.length * 0.97)] || 1;
  return g.map(v => Math.min(1, v / max) ** gamma);
};
const run = (step, state, n, draw) => {
  for (let k = 0; k < n; k++) {
    const next = step(state);
    draw(state, next, k);
    state = next;
  }
};
const flow = (f, dt) => s => {
  const a = f(s),
    b = f(s.map((v, i) => v + (dt / 2) * a[i]));
  return s.map((v, i) => v + dt * b[i]);
};

const FIGURES = {
  basics: [
    'DAMPED FEEDBACK',
    'x″ + c x′ + k x = 0',
    () => {
      const g = field();
      for (let a = 0; a < 6; a++) {
        const th = (a * Math.PI) / 3;
        run(
          flow(([x, v]) => [v, -x - 0.16 * v], 0.02),
          [Math.cos(th), Math.sin(th)],
          2400,
          (p, q) => line(g, 100 + p[0] * 88, 58 - p[1] * 54, 100 + q[0] * 88, 58 - q[1] * 54)
        );
      }
      return tone(g, 0.45);
    }
  ],
  business: [
    'BULLWHIP, FOUR STAGES',
    'order = gap / τ',
    () => {
      const g = field();
      for (let stage = 0; stage < 4; stage++) {
        const base = 22 + stage * 28;
        for (let x = 4; x < W - 4; x++) {
          const t = Math.max(0, x - 30 - stage * 12),
            y = base - (3 + stage * 4.2) * Math.sin(t / 9) * Math.exp(-t / 130);
          for (let d = 0; d < 16; d++) dot(g, x, y + d, d < 2 ? 1 : 0.55 * (1 - d / 16));
        }
      }
      return g.map(v => Math.min(1, v));
    }
  ],
  software: [
    'GRADIENT DESCENT',
    'w ← w − η ∇L(w)',
    () => {
      const L = (x, y) => (x * x + y - 11) ** 2 + (x + y * y - 7) ** 2,
        X = i => (i - 100) / 20,
        Y = j => (j - 58) / 12;
      const g = field();
      for (let j = 0; j < H; j++)
        for (let i = 0; i < W; i++) g[j * W + i] = 0.5 * Math.max(0, Math.cos(Math.log(L(X(i), Y(j)) + 1) * 7)) ** 3;
      for (let a = 0; a < 14; a++) {
        let x = 4.8 * Math.cos(a * 0.449),
          y = 4.6 * Math.sin(a * 0.449);
        for (let k = 0; k < 500; k++) {
          const dx = 4 * x * (x * x + y - 11) + 2 * (x + y * y - 7),
            dy = 2 * (x * x + y - 11) + 4 * y * (x + y * y - 7),
            s = Math.min(0.08, 0.002 * Math.hypot(dx, dy)) / (Math.hypot(dx, dy) || 1),
            nx = x - s * dx,
            ny = y - s * dy;
          line(g, 100 + x * 20, 58 + y * 12, 100 + nx * 20, 58 + ny * 12, 1);
          x = nx;
          y = ny;
        }
      }
      return g.map(v => Math.min(1, v));
    }
  ],
  health: [
    'EPIDEMIC PHASE PLANE',
    'dI/dt = β S I − γ I',
    () => {
      const g = field();
      for (let a = 1; a <= 13; a++) {
        const i0 = a / 200,
          s0 = 1 - i0 - (a % 2) * 0.02;
        run(
          flow(([s, i]) => [-3.2 * s * i, 3.2 * s * i - 0.7 * i], 0.02),
          [s0, i0 + (13 - a) * 0.022],
          1400,
          (p, q) => line(g, 6 + p[0] * 188, 110 - p[1] * 150, 6 + q[0] * 188, 110 - q[1] * 150)
        );
      }
      return tone(g, 0.5);
    }
  ],
  mind: [
    'FITZHUGH–NAGUMO NEURON',
    'v′ = v − v³/3 − w + I',
    () => {
      const g = field(),
        at = ([v, w]) => [100 + v * 42, 80 - w * 44];
      for (let a = 0; a < 46; a++)
        run(
          flow(([v, w]) => [v - (v * v * v) / 3 - w + 0.5, 0.08 * (v + 0.7 - 0.8 * w)], 0.08),
          [rnd() * 4.4 - 2.2, rnd() * 2.4 - 0.7],
          900,
          (p, q) => line(g, ...at(p), ...at(q))
        );
      return tone(g, 0.25);
    }
  ],
  physics: [
    'AIZAWA ATTRACTOR',
    'CHAOS IN THREE STATES',
    () => {
      const g = field();
      run(
        flow(
          ([x, y, z]) => [
            (z - 0.7) * x - 3.5 * y,
            3.5 * x + (z - 0.7) * y,
            0.6 + 0.95 * z - z ** 3 / 3 - (x * x + y * y) * (1 + 0.25 * z) + 0.1 * z * x ** 3
          ],
          0.008
        ),
        [0.1, 0, 0],
        90000,
        ([x, , z]) => dot(g, 100 + x * 60, 88 - z * 46)
      );
      return tone(g, 0.5);
    }
  ],
  earth: [
    'GRAY–SCOTT PATTERN',
    '∂v/∂t = Dv∇²v + uv² − (F+k)v',
    () => {
      let u = field().fill(1),
        v = field(),
        u2 = field(),
        v2 = field();
      for (let s = 0; s < 9; s++) {
        const x = 20 + Math.floor(rnd() * 160),
          y = 15 + Math.floor(rnd() * 85);
        for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) v[(y + j) * W + x + i] = 0.5;
      }
      for (let k = 0; k < 4200; k++) {
        for (let j = 0; j < H; j++) {
          const up = ((j + H - 1) % H) * W,
            dn = ((j + 1) % H) * W,
            row = j * W;
          for (let i = 0; i < W; i++) {
            const l = (i + W - 1) % W,
              r = (i + 1) % W,
              c = row + i,
              uvv = u[c] * v[c] * v[c];
            u2[c] =
              u[c] + 0.16 * (u[row + l] + u[row + r] + u[up + i] + u[dn + i] - 4 * u[c]) - uvv + 0.0545 * (1 - u[c]);
            v2[c] = v[c] + 0.08 * (v[row + l] + v[row + r] + v[up + i] + v[dn + i] - 4 * v[c]) + uvv - 0.1165 * v[c];
          }
        }
        [u, u2, v, v2] = [u2, u, v2, v];
      }
      return v.map(x => Math.min(1, Math.max(0, x * 3)));
    }
  ],
  society: [
    'BOUNDED CONFIDENCE',
    'LISTEN ONLY TO THOSE NEARBY',
    () => {
      const g = field();
      let x = Array.from({ length: 170 }, rnd);
      for (let t = 0; t < 14; t++) {
        const next = x.map(a => {
          const near = x.filter(b => Math.abs(a - b) < 0.13),
            mean = near.reduce((s, b) => s + b, 0) / near.length;
          return a + 0.55 * (mean - a);
        });
        x.forEach((a, i) => line(g, 4 + t * 13.8, 6 + a * 104, 4 + (t + 1) * 13.8, 6 + next[i] * 104));
        x = next;
      }
      return tone(g, 0.5);
    }
  ]
};

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const dither = g => {
  let d = '';
  for (let j = 0; j < H; j++)
    for (let i = 0, from = -1; i <= W; i++) {
      const on = i < W && g[j * W + i] > (BAYER[(j % 4) * 4 + (i % 4)] + 0.5) / 16;
      if (on && from < 0) from = i;
      if (!on && from >= 0) {
        d += `M${from * 2} ${34 + j * 2}h${(i - from) * 2}v1.7h-${(i - from) * 2}z`;
        from = -1;
      }
    }
  return d;
};

Object.entries(FIGURES).forEach(([key, [name, law, draw]], n) => {
  // dark ink on nothing, so the page shows through; the dark theme inverts it in docs.css
  const text = (x, y, s, anchor = 'start', fill = '#62625e') =>
    `<text x="${x}" y="${y}" text-anchor="${anchor}" fill="${fill}">${s}</text>`;
  writeFileSync(
    join(OUT, `g-${key}.svg`),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300">` +
      `<path d="M14 28H386M14 272H386" stroke="#141412" stroke-opacity=".3" fill="none"/>` +
      `<path d="${dither(draw())}" fill="#141412"/>` +
      `<g font-family="ui-monospace,Menlo,Consolas,monospace" font-size="11" letter-spacing="1">` +
      text(14, 19, 'EDDY // ' + key.toUpperCase()) +
      text(386, 19, 'FIG. 0' + (n + 1), 'end') +
      text(14, 289, name, 'start', '#141412') +
      text(386, 289, law.length > 24 ? '' : law, 'end') +
      `</g></svg>\n`
  );
});
console.log('drew', Object.keys(FIGURES).length, 'covers');
