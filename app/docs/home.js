// The front page figure: thousands of points following one chaotic system, dithered to one bit.
// Every so often the equations change, and the same points flow into the next shape.
(() => {
  const cv = document.querySelector('.field'),
    hold = document.querySelector('#hold');
  if (!cv || !hold) return;
  const g = cv.getContext('2d'),
    calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const CELL = 2,
    N = 9000,
    LINES = 26,
    HOLD = 780,
    BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(b => (b + 0.5) / 16);
  const between = (a, b) => a + Math.random() * (b - a);
  // rate(x, y, z) writes the three rates to D; mid and half are the middle and half width of the shape
  const D = [0, 0, 0];
  const SYSTEMS = [
    function lorenz(r = between(26, 42)) {
      return {
        dt: 0.006,
        mid: [0, 0, r - 1],
        half: r,
        tilt: 0,
        rate: (x, y, z) => ((D[0] = 10 * (y - x)), (D[1] = x * (r - z) - y), (D[2] = x * y - (8 / 3) * z))
      };
    },
    function thomas(b = between(0.14, 0.2)) {
      return {
        dt: 0.05,
        mid: [0, 0, 0],
        half: 4.6,
        tilt: 0.5,
        rate: (x, y, z) => ((D[0] = Math.sin(y) - b * x), (D[1] = Math.sin(z) - b * y), (D[2] = Math.sin(x) - b * z))
      };
    },
    function halvorsen(a = between(1.4, 1.8)) {
      return {
        dt: 0.007,
        mid: [-2.5, -2.5, -2.5],
        half: 11,
        tilt: 0.4,
        rate: (x, y, z) => (
          (D[0] = -a * x - 4 * y - 4 * z - y * y),
          (D[1] = -a * y - 4 * z - 4 * x - z * z),
          (D[2] = -a * z - 4 * x - 4 * y - x * x)
        )
      };
    },
    function aizawa(d = between(3.2, 3.7)) {
      return {
        dt: 0.014,
        mid: [0, 0, 0.65],
        half: 1.5,
        tilt: 0.35,
        rate: (x, y, z) => (
          (D[0] = (z - 0.7) * x - d * y),
          (D[1] = d * x + (z - 0.7) * y),
          (D[2] = 0.6 + 0.95 * z - (z * z * z) / 3 - (x * x + y * y) * (1 + 0.25 * z) + 0.1 * z * x * x * x)
        )
      };
    },
    function rossler(c = between(4.5, 7)) {
      return {
        dt: 0.025,
        mid: [0, 0, 1.4 * c],
        half: 2.7 * c,
        tilt: 0.7,
        rate: (x, y, z) => ((D[0] = -y - z), (D[1] = x + 0.2 * y), (D[2] = 0.2 + z * (x - c)))
      };
    },
    function dadras(q = between(2.5, 3)) {
      return {
        dt: 0.011,
        mid: [0, 0, 0],
        half: 12,
        tilt: 0.3,
        rate: (x, y, z) => ((D[0] = y - 3 * x + q * y * z), (D[1] = 1.7 * y - x * z + z), (D[2] = 2 * x * y - 9 * z))
      };
    }
  ];
  const P = new Float32Array(N * 3),
    last = new Float32Array(LINES * 2);
  let W = 0,
    H = 0,
    cx = 0,
    cy = 0,
    scale = 1,
    glow = null,
    line = null,
    img = null,
    ink = [0, 0, 0],
    which = 0,
    now = SYSTEMS[0](28),
    tilt = 0,
    age = 0,
    drawn = 0,
    turn = 0,
    gain = 0.1,
    seen = true,
    frame = 0;

  const seed = i => {
    for (let k = 0; k < 3; k++) P[i + k] = now.mid[k] + between(-0.8, 0.8) * now.half;
  };
  const step = () => {
    const { dt, rate, mid, half } = now,
      far = half * 2.5;
    for (let i = 0; i < P.length; i += 3) {
      const x = P[i],
        y = P[i + 1],
        z = P[i + 2];
      rate(x, y, z);
      rate(x + (dt / 2) * D[0], y + (dt / 2) * D[1], z + (dt / 2) * D[2]);
      P[i] = x + dt * D[0];
      P[i + 1] = y + dt * D[1];
      P[i + 2] = z + dt * D[2];
      // a point that this system throws away starts again (the test also catches NaN)
      if (!(Math.abs(P[i] - mid[0]) + Math.abs(P[i + 1] - mid[1]) + Math.abs(P[i + 2] - mid[2]) < far)) seed(i);
    }
    for (let k = 0; k < 3; k++) seed(Math.floor(Math.random() * N) * 3);
  };
  // another system with random settings; every point keeps its place on the screen and moves on from there
  const change = () => {
    const was = now;
    which = (which + 1 + Math.floor(Math.random() * (SYSTEMS.length - 1))) % SYSTEMS.length;
    now = SYSTEMS[which]();
    for (let i = 0; i < P.length; i++) P[i] = now.mid[i % 3] + ((P[i] - was.mid[i % 3]) / was.half) * now.half;
    age = 0;
  };
  const splat = () => {
    // sway, and lean towards the angle that shows this shape best
    tilt += (now.tilt - tilt) * 0.02;
    const a = 0.25 + 0.55 * Math.sin(turn),
      u = scale / now.half,
      c = Math.cos(a) * u,
      s = Math.sin(a) * u,
      up = Math.cos(tilt) * u,
      lean = Math.sin(tilt),
      [mx, my, mz] = now.mid;
    for (let i = 0; i < glow.length; i++) {
      glow[i] *= 0.93;
      line[i] *= 0.982;
    }
    for (let i = 0; i < P.length; i += 3) {
      const x = P[i] - mx,
        y = P[i + 1] - my,
        X = Math.round(cx + x * c + y * s),
        Y = Math.round(cy - (P[i + 2] - mz) * up - (y * c - x * s) * lean);
      if (X >= 0 && Y >= 0 && X < W && Y < H) glow[Y * W + X] += gain;
    }
    // a few of the points leave a solid line behind them
    for (let k = 0; k < LINES; k++) {
      const i = k * 3,
        x0 = P[i] - mx,
        y0 = P[i + 1] - my,
        X = cx + x0 * c + y0 * s,
        Y = cy - (P[i + 2] - mz) * up - (y0 * c - x0 * s) * lean,
        dx = X - last[k * 2],
        dy = Y - last[k * 2 + 1],
        n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)));
      last[k * 2] = X;
      last[k * 2 + 1] = Y;
      // a point that has just been put back somewhere else starts a new line
      if (n > 24) continue;
      for (let j = 1; j <= n; j++) {
        const x = Math.round(X - (dx * j) / n),
          y = Math.round(Y - (dy * j) / n);
        if (x >= 0 && y >= 0 && x < W && y < H) line[y * W + x] = 1;
      }
    }
  };
  const paint = () => {
    const d = img.data;
    for (let y = 0, i = 0; y < H; y++)
      for (let x = 0; x < W; x++, i++) d[i * 4 + 3] = Math.min(glow[i], 0.55) + line[i] > BAYER[(y & 3) * 4 + (x & 3)] ? 255 : 0;
    g.putImageData(img, 0, 0);
  };
  const tick = () => {
    if (++age > HOLD) change();
    step();
    turn += 0.004;
    splat();
  };
  const still = () => {
    for (let k = 0; k < 260; k++) tick();
    paint();
  };
  const moving = () => !calm && seen && !document.hidden && hold.getAttribute('aria-pressed') === 'false';
  const loop = t => {
    frame = 0;
    if (!moving()) return;
    // the same pace on a 120 Hz screen
    if (t - drawn > 13) {
      drawn = t;
      tick();
      paint();
    }
    frame = requestAnimationFrame(loop);
  };
  const wake = () => {
    if (!frame) frame = requestAnimationFrame(loop);
  };

  const colour = () => {
    const c = getComputedStyle(document.body).color.match(/\d+/g).map(Number);
    ink = c.slice(0, 3);
    if (!img) return;
    for (let i = 0; i < img.data.length; i += 4) img.data.set(ink, i);
    paint();
  };
  const size = () => {
    const box = cv.getBoundingClientRect(),
      narrow = innerWidth <= 940,
      w = Math.ceil(box.width / CELL),
      h = Math.ceil(box.height / CELL);
    if (!w || !h || (w === W && h === H)) return;
    W = cv.width = w;
    H = cv.height = h;
    // beside the words when there is room, else above them
    const foot = narrow ? document.querySelector('.p-index .lead').getBoundingClientRect().top - box.top : box.height;
    cx = narrow ? W / 2 : W * 0.7;
    cy = foot / 2 / CELL;
    scale = Math.min(foot / CELL / 2.15, (narrow ? W : W * 0.6) / 2);
    // the same ink on a small screen as on a large one
    gain = (0.022 * scale * scale) / N;
    glow = new Float32Array(W * H);
    line = new Float32Array(W * H);
    last.fill(1e6);
    img = g.createImageData(W, H);
    colour();
    for (let k = 0; k < 120; k++) tick();
    paint();
    if (!moving()) still();
  };

  hold.addEventListener('click', () => {
    const on = hold.getAttribute('aria-pressed') !== 'true';
    hold.setAttribute('aria-pressed', on);
    hold.setAttribute('aria-label', on ? 'Play the drawing' : 'Pause the drawing');
    wake();
  });
  hold.hidden = calm;
  for (let i = 0; i < P.length; i += 3) seed(i);
  for (let k = 0; k < 900; k++) step();
  size();
  new ResizeObserver(size).observe(cv);
  new IntersectionObserver(([e]) => {
    seen = e.isIntersecting;
    wake();
  }).observe(cv);
  new MutationObserver(colour).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  document.addEventListener('visibilitychange', wake);
  wake();
})();
