// The documentation's own script: theme button, enlarged pictures and the small live figures.
(() => {
  const root = document.documentElement;
  const demos = [];
  document.querySelector('.theme').onclick = () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try {
      localStorage.setItem('eddy-docs-theme', root.dataset.theme);
    } catch {
      // private windows may refuse storage: the choice then lasts for this page
    }
    demos.forEach(d => d());
  };

  const box = document.createElement('dialog');
  box.setAttribute('aria-label', 'Enlarged picture');
  box.onclick = () => box.close();
  document.body.append(box);
  document.querySelectorAll('.shot img').forEach(img => {
    img.tabIndex = 0;
    img.setAttribute('role', 'button');
    img.onclick = () => {
      box.replaceChildren(Object.assign(new Image(), { src: img.src, alt: img.alt }));
      box.showModal();
    };
    img.onkeydown = e => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      img.onclick();
    };
  });

  /* ---- live figures ---- */
  const css = name => getComputedStyle(root).getPropertyValue(name).trim();
  const fmt = v => (Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(2));
  // plot([x0, x1], [y0, y1]) draws the frame and returns line(points, colour, dash) and dot(x, y)
  const plotter = (c, w, h) => (xr, yr, xl, yl) => {
    const L = 46,
      B = 34,
      T = 10,
      X = x => L + ((x - xr[0]) / (xr[1] - xr[0])) * (w - L - 10),
      Y = y => h - B - ((y - yr[0]) / (yr[1] - yr[0])) * (h - B - T);
    c.font = '11px "JetBrains Mono", monospace';
    c.fillStyle = css('--mute');
    c.strokeStyle = css('--line');
    c.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = yr[0] + ((yr[1] - yr[0]) * i) / 4,
        x = xr[0] + ((xr[1] - xr[0]) * i) / 4;
      c.beginPath();
      c.moveTo(L, Y(y));
      c.lineTo(w - 10, Y(y));
      c.stroke();
      c.textAlign = 'right';
      c.fillText(+y.toFixed(2), L - 7, Y(y) + 4);
      c.textAlign = i === 4 ? 'right' : 'center';
      c.fillText(+x.toFixed(2), X(x), h - B + 15);
    }
    c.textAlign = 'center';
    c.fillText(xl, (w + L) / 2, h - 4);
    c.save();
    c.translate(10, (h - B) / 2);
    c.rotate(-Math.PI / 2);
    c.fillText(yl, 0, 0);
    c.restore();
    return {
      line(points, colour = '--ink', dash = []) {
        c.save();
        c.beginPath();
        c.rect(L, T - 4, w - L - 8, h - B - T + 6);
        c.clip();
        c.beginPath();
        points.forEach(([x, y], i) => (i ? c.lineTo(X(x), Y(y)) : c.moveTo(X(x), Y(y))));
        c.setLineDash(dash);
        c.strokeStyle = css(colour);
        c.lineWidth = 2;
        c.lineJoin = 'round';
        c.stroke();
        c.restore();
      },
      dots(points, colour = '--ink', r = 0.6) {
        c.fillStyle = css(colour);
        for (const [x, y] of points) c.fillRect(X(x) - r, Y(y) - r, 2 * r, 2 * r);
      },
      text(x, y, s, colour = '--ink') {
        c.fillStyle = css(colour);
        c.textAlign = 'left';
        c.fillText(s, X(x) + 6, Y(y) - 6);
      }
    };
  };
  const rk4 = (f, s, dt) => {
    const at = (k, m) => s.map((v, i) => v + k[i] * m),
      a = f(s),
      b = f(at(a, dt / 2)),
      c = f(at(b, dt / 2)),
      d = f(at(c, dt));
    return s.map((v, i) => v + (dt / 6) * (a[i] + 2 * b[i] + 2 * c[i] + d[i]));
  };

  // each figure: sliders [key, label, from, to, step, start] and draw(plot, values) => one line of text
  const FIGS = {
    growth: {
      set: [['g', 'growth rate', 0.05, 0.5, 0.01, 0.25]],
      draw(plot, { g }) {
        const t = Array.from({ length: 241 }, (_, i) => i / 8),
          p = plot([0, 30], [0, 100], 'time', 'stock');
        p.line(
          t.map(x => [x, 5 * Math.exp(g * x)]),
          '--b',
          [6, 4]
        );
        p.line(
          t.map(x => [x, 100 / (1 + 19 * Math.exp(-g * x))]),
          '--ink'
        );
        p.line(
          t.map(x => [x, 100 - 95 * Math.exp(-g * x)]),
          '--a',
          [2, 3]
        );
        return `Dashed: reinforcing, doubles every ${fmt(Math.LN2 / g)}. Dotted: balancing, 95% of the gap closed by ${fmt(3 / g)}. Solid: both.`;
      }
    },
    delay: {
      set: [
        ['g', 'gain g', 0.05, 2, 0.01, 0.6],
        ['tau', 'delay τ', 0, 4, 0.05, 2]
      ],
      draw(plot, { g, tau }) {
        const dt = 0.01,
          lag = Math.round(tau / dt),
          y = [1];
        for (let i = 0; i < 4000; i++) {
          const past = i < lag ? 1 : y[i - lag];
          y.push(Math.max(-1e6, Math.min(1e6, y[i] - dt * g * past)));
        }
        const p = plot([0, 40], [-2, 2], 'time', 'error');
        p.line(
          y.filter((_, i) => i % 5 === 0).map((v, i) => [i * 5 * dt, v]),
          '--ink'
        );
        const k = g * tau;
        return `g × τ = ${fmt(k)}: ${k <= 1 / Math.E ? 'settles without overshoot' : k < Math.PI / 2 ? 'overshoots, then settles' : 'swings that grow'}. The limits are 0.37 and 1.57.`;
      }
    },
    logistic: {
      set: [['r', 'r', 2.5, 4, 0.005, 3.2]],
      draw(plot, { r }) {
        const pts = [];
        for (let i = 0; i <= 600; i++) {
          const q = 2.5 + (1.5 * i) / 600;
          let x = 0.4;
          for (let k = 0; k < 300; k++) x = q * x * (1 - x);
          for (let k = 0; k < 70; k++) pts.push([q, (x = q * x * (1 - x))]);
        }
        const p = plot([2.5, 4], [0, 1], 'r', 'values visited');
        p.dots(pts, '--mute', 0.4);
        let x = 0.4;
        const seen = [];
        for (let k = 0; k < 3000; k++) x = r * x * (1 - x);
        for (let k = 0; k < 256; k++) seen.push((x = r * x * (1 - x)));
        p.line(
          [
            [r, 0],
            [r, 1]
          ],
          '--b'
        );
        p.dots(
          seen.map(v => [r, v]),
          '--b',
          2
        );
        const per = [1, 2, 3, 4, 5, 6, 7, 8, 12, 16].find(n => seen.every((v, i) => i < n || Math.abs(v - seen[i - n]) < 1e-4));
        return `r = ${r.toFixed(3)}: ${per === 1 ? 'one steady value' : per ? `a cycle of ${per} values` : 'no short cycle, most likely chaos'}.`;
      }
    },
    lorenz: {
      set: [['e', 'start differs by 10^', -8, -1, 1, -4]],
      draw(plot, { e }) {
        const f = ([x, y, z]) => [10 * (y - x), x * (28 - z) - y, x * y - (8 / 3) * z];
        let a = [1, 1, 1];
        for (let i = 0; i < 1000; i++) a = rk4(f, a, 0.01);
        let b = [a[0] + 10 ** e, a[1], a[2]],
          split = 0;
        const A = [],
          Bs = [];
        for (let i = 0; i <= 4000; i++) {
          A.push([i / 100, a[0]]);
          Bs.push([i / 100, b[0]]);
          if (!split && Math.hypot(...a.map((v, k) => v - b[k])) > 5) split = i / 100;
          a = rk4(f, a, 0.01);
          b = rk4(f, b, 0.01);
        }
        const p = plot([0, 40], [-22, 22], 'time', 'x');
        p.line(A, '--a');
        p.line(Bs, '--b', [5, 4]);
        return split ? `The two runs part at about t = ${split.toFixed(1)}. Ten times more precision buys about 2.5 time units.` : 'The two runs stay together for this whole window.';
      }
    },
    sir: {
      set: [['R', 'R₀', 0.5, 6, 0.1, 3]],
      draw(plot, { R }) {
        let s = [0.999, 0.001];
        const S = [],
          I = [];
        for (let i = 0; i <= 1500; i++) {
          if (i % 5 === 0) {
            S.push([i / 50, s[0]]);
            I.push([i / 50, s[1]]);
          }
          s = rk4(([a, b]) => [-R * a * b, R * a * b - b], s, 0.02);
        }
        const p = plot([0, 30], [0, 1], 'time, in infectious periods', 'share of people');
        p.line(S, '--a');
        p.line(I, '--b');
        const peak = Math.max(...I.map(v => v[1]));
        return R <= 1 ? 'R₀ is at or below 1: the outbreak fades.' : `Peak ${(peak * 100).toFixed(0)}% ill at once. ${((1 - 1 / R) * 100).toFixed(0)}% immune stops it from growing.`;
      }
    },
    kuramoto: {
      set: [['K', 'coupling K', 0, 5, 0.05, 1.5]],
      draw(plot, { K }) {
        // the exact mean-field curve for a Lorentzian spread of width 1, for which the threshold is 2
        const p = plot([0, 5], [0, 1], 'coupling K', 'synchrony r');
        const r = k => (k > 2 ? Math.sqrt(1 - 2 / k) : 0);
        p.line(
          Array.from({ length: 501 }, (_, i) => [i / 100, r(i / 100)]),
          '--ink'
        );
        p.dots([[K, r(K)]], '--b', 5);
        return K <= 2 ? `r = 0. Below K = 2 every clock keeps its own time.` : `r = ${fmt(r(K))}. Above K = 2 a group locks together and pulls in more.`;
      }
    },
    queue: {
      set: [['p', 'load ρ', 0.05, 0.98, 0.01, 0.8]],
      draw(plot, { p: load }) {
        const p = plot([0, 1], [0, 20], 'load ρ', 'wait ÷ service time'),
          f = v => v / (1 - v);
        p.line(
          Array.from({ length: 198 }, (_, i) => [i / 200, f(i / 200)]),
          '--ink'
        );
        p.dots([[load, Math.min(20, f(load))]], '--b', 5);
        return `At ${(load * 100).toFixed(0)}% load a job waits ${fmt(f(load))} times its own service time.`;
      }
    }
  };

  document.querySelectorAll('[data-demo]').forEach(fig => {
    const def = FIGS[fig.dataset.demo],
      canvas = fig.querySelector('canvas'),
      ctl = fig.querySelector('.ctl'),
      say = Object.assign(document.createElement('p'), { className: 'say' }),
      val = {};
    let seen = false,
      queued = 0;
    const draw = () => {
      queued = 0;
      if (!seen) return;
      const w = canvas.clientWidth,
        h = canvas.clientHeight,
        k = Math.min(3, devicePixelRatio || 1),
        c = canvas.getContext('2d');
      canvas.width = w * k;
      canvas.height = h * k;
      c.scale(k, k);
      say.textContent = def.draw(plotter(c, w, h), val);
    };
    const ask = () => {
      queued ||= requestAnimationFrame(draw);
    };
    for (const [key, name, min, max, step, value] of def.set) {
      const label = document.createElement('label'),
        input = Object.assign(document.createElement('input'), { type: 'range', min, max, step, value }),
        out = document.createElement('output');
      val[key] = value;
      out.textContent = value;
      input.oninput = () => {
        val[key] = +input.value;
        out.textContent = input.value;
        ask();
      };
      label.append(name, input, out);
      ctl.append(label);
    }
    ctl.append(say);
    new IntersectionObserver(
      (e, o) => {
        if (!e.some(v => v.isIntersecting)) return;
        seen = true;
        o.disconnect();
        ask();
      },
      { rootMargin: '300px' }
    ).observe(canvas);
    new ResizeObserver(ask).observe(canvas);
    demos.push(ask);
  });
  document.fonts?.ready.then(() => demos.forEach(d => d()));
})();
