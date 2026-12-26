// EDDY nodes: system dynamics elements, CLD concepts, notation (notes, frames).
'use strict';
(() => {
  const R = E.R,
    sd = E.sd;
  const val = n => (n._nm && n._nm in sd.vals ? sd.vals[n._nm] : NaN);
  const histY = n => sd.hist[n._nm]?.y;

  E.reg('stock', {
    label: 'Stock',
    group: 'MODEL',
    w: 150,
    h: 78,
    key: 's',
    help: 'Accumulation. d(stock)/dt = Σ inflows − Σ outflows.',
    props: {
      name: { def: 'stock', kind: 'text' },
      init: { def: '100', kind: 'text', label: 'initial value (expr)' },
      nonneg: { def: true, kind: 'bool', label: 'non-negative' },
      short: { def: 'share', kind: 'sel', opts: ['share', 'in order'], label: 'outflows when it runs dry' },
      unit: { def: '', kind: 'text' }
    },
    series: n => sd.series(n),
    draw(ctx, n, rt, w, h) {
      const v = val(n),
        ys = histY(n);
      const [lo, hi] = R.range([ys || [v], [0]], 0);
      R.ditherFill(
        ctx,
        0,
        h - h * Math.max(0, Math.min(1, (v - Math.min(0, lo)) / (hi - Math.min(0, lo) || 1))),
        w,
        h,
        0.25
      );
      R.text(ctx, E.fmt(v), 8, 22, 17, { w: 700 });
      if (n.props.unit) R.text(ctx, n.props.unit, 10 + ctx.measureText(E.fmt(v)).width, 22, 9);
      R.spark(ctx, ys, 8, 30, w - 16, h - 36);
    }
  });
  E.reg('flow', {
    label: 'Flow',
    group: 'MODEL',
    w: 120,
    h: 54,
    key: 'f',
    help: 'Rate moving material between stocks (☁ = outside the boundary). Link flow → stock to set its target.',
    props: {
      name: { def: 'flow', kind: 'text' },
      eq: { def: '0', kind: 'code', label: 'rate =' },
      from: { def: '', kind: 'stock', label: 'from stock' },
      to: { def: '', kind: 'stock', label: 'to stock' },
      unit: { def: '', kind: 'text', label: 'unit (optional, e.g. people/year)' }
    },
    series: n => sd.series(n),
    draw(ctx, n, rt, w, h) {
      // valve glyph
      const cx = 16,
        cy = h / 2;
      ctx.save();
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy - 8);
      ctx.lineTo(cx + 8, cy + 8);
      ctx.lineTo(cx + 8, cy - 8);
      ctx.lineTo(cx - 8, cy + 8);
      ctx.closePath();
      ctx.fillStyle = '#000';
      ctx.fill();
      ctx.restore();
      R.text(ctx, E.fmt(val(n)), 32, cy - 3, 13, { w: 700 });
      ctx.font = R.font(8);
      R.text(ctx, R.clipText(ctx, n.props.eq, w - 36), 32, cy + 11, 8);
    }
  });
  E.reg('var', {
    label: 'Variable',
    group: 'MODEL',
    w: 130,
    h: 50,
    key: 'v',
    help: 'Auxiliary: computed each step from its equation.',
    props: {
      name: { def: 'var', kind: 'text' },
      eq: { def: '1', kind: 'code', label: 'value =' },
      unit: { def: '', kind: 'text' }
    },
    series: n => sd.series(n),
    draw(ctx, n, rt, w, h) {
      R.text(ctx, E.fmt(val(n)), 6, 15, 12, { w: 700 });
      ctx.font = R.font(8);
      R.text(ctx, R.clipText(ctx, n.props.eq, w - 12), 6, 27, 8);
      R.spark(ctx, histY(n), w * 0.55, 4, w * 0.42, 14);
    }
  });
  // graph function (Vensim "lookup", Stella "graphical function"): output = table(input)
  E.reg('lookup', {
    label: 'Lookup table',
    group: 'MODEL',
    w: 170,
    h: 120,
    help: 'Graph function: output = curve(input). Type the curve as x:y points, or drag a point on the curve. Use it for nonlinear effects you know only as a shape (effect of crowding on births, price vs scarcity).',
    props: {
      name: { def: 'effect', kind: 'text' },
      input: { def: 't', kind: 'code', label: 'input x =' },
      pts: { def: '0:0, 0.25:0.1, 0.5:0.5, 0.75:0.9, 1:1', kind: 'text', label: 'points x:y, x:y …' },
      unit: { def: '', kind: 'text' }
    },
    series: n => sd.series(n),
    view(n, w, h) {
      const P = E.getRt(n).pts || E.parsePts(n.props.pts);
      if (P.length < 2) return null;
      const xs = P.map(p => p[0]),
        ys = P.map(p => p[1]);
      let y0 = Math.min(...ys),
        y1 = Math.max(...ys);
      if (y1 === y0) {
        y0 -= 1;
        y1 += 1;
      }
      const x0 = xs[0],
        x1 = xs[xs.length - 1] === x0 ? x0 + 1 : xs[xs.length - 1];
      const L = 8,
        T = 30,
        W = w - 16,
        H = h - T - 16;
      return {
        P,
        x0,
        x1,
        y0,
        y1,
        X: x => L + ((x - x0) / (x1 - x0)) * W,
        Y: y => T + H - ((y - y0) / (y1 - y0)) * H,
        iX: px => x0 + ((px - L) / W) * (x1 - x0),
        iY: py => y0 + ((T + H - py) / H) * (y1 - y0),
        L,
        T,
        W,
        H
      };
    },
    draw(ctx, n, rt, w, h) {
      R.text(ctx, E.fmt(val(n)), 6, 15, 12, { w: 700 });
      ctx.font = R.font(8);
      R.text(ctx, R.clipText(ctx, 'x = ' + n.props.input, w - 70), w - 6, 15, 8, { a: 'right' });
      const V = E.types.lookup.view(n, w, h);
      if (!V) {
        R.text(ctx, 'need two x:y points', 6, 40, 8);
        return;
      }
      ctx.save();
      ctx.lineWidth = 0.6;
      ctx.setLineDash([2, 2]);
      ctx.strokeRect(V.L, V.T, V.W, V.H);
      ctx.setLineDash([]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      V.P.forEach((p, i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, V.X(p[0]), V.Y(p[1])));
      ctx.stroke();
      for (const p of V.P) {
        ctx.fillStyle = '#fff';
        ctx.fillRect(V.X(p[0]) - 2.5, V.Y(p[1]) - 2.5, 5, 5);
        ctx.strokeRect(V.X(p[0]) - 2.5, V.Y(p[1]) - 2.5, 5, 5);
      }
      // live operating point
      let x = NaN;
      try {
        if (rt.inFn) {
          const W = Object.assign({}, sd.vals);
          x = +rt.inFn(W, sd.t, E.doc.sim.dt);
        }
      } catch (e) {}
      if (Number.isFinite(x)) {
        const cx = Math.max(V.x0, Math.min(V.x1, x)),
          cy = val(n);
        ctx.fillStyle = '#000';
        ctx.beginPath();
        ctx.arc(V.X(cx), V.Y(cy), 3.5, 0, 7);
        ctx.fill();
      }
      ctx.restore();
      R.text(ctx, E.fmt(V.x0), V.L, h - 4, 7);
      R.text(ctx, E.fmt(V.x1), V.L + V.W, h - 4, 7, { a: 'right' });
    },
    press(n, x, y) {
      const V = E.types.lookup.view(n, n.w, n.h);
      if (!V || y < V.T - 6) return false;
      let k = -1,
        bd = 12;
      V.P.forEach((p, i) => {
        const d = Math.abs(V.X(p[0]) - x);
        if (d < bd) {
          bd = d;
          k = i;
        }
      });
      if (k < 0) return false;
      E.getRt(n).dragK = k;
      E.getRt(n).dragV = V;
      return true;
    },
    drag(n, x, y) {
      const rt = E.getRt(n),
        V = rt.dragV,
        k = rt.dragK;
      if (!V || k == null || y == null) return;
      const P = V.P.map(p => p.slice());
      P[k][1] = +V.iY(Math.max(V.T, Math.min(V.T + V.H, y))).toPrecision(3);
      n.props.pts = P.map(p => p[0] + ':' + p[1]).join(', ');
      E.touch();
    }
  });
  E.reg('param', {
    label: 'Parameter',
    group: 'MODEL',
    w: 140,
    h: 44,
    key: 'p',
    help: 'Constant you can drag live. Drag inside the body to change it.',
    props: {
      name: { def: 'k', kind: 'text' },
      value: { def: 1, kind: 'num', live: true },
      min: { def: 0, kind: 'num' },
      max: { def: 2, kind: 'num' },
      unc: { def: '', kind: 'text', label: 'uncertainty: 10%, 0.5 or 2 to 8' },
      unit: { def: '', kind: 'text', label: 'unit (optional)' }
    },
    series: n => sd.series(n),
    draw(ctx, n, rt, w, h) {
      const p = n.props,
        f = Math.max(0, Math.min(1, (p.value - p.min) / (p.max - p.min || 1)));
      ctx.save();
      ctx.lineWidth = 1;
      ctx.strokeRect(6, 14, w - 12, 8);
      ctx.fillStyle = '#000';
      ctx.fillRect(6, 14, (w - 12) * f, 8);
      ctx.restore();
      R.text(ctx, E.fmt(+p.value), 6, 10, 9, { w: 700 });
      R.text(ctx, E.fmt(+p.min), 6, h - 4, 7);
      R.text(ctx, E.fmt(+p.max), w - 6, h - 4, 7, { a: 'right' });
    },
    press(n, x, y) {
      return y > E.R.TB;
    },
    drag(n, x) {
      const p = n.props,
        f = Math.max(0, Math.min(1, (x - 6) / (n.w - 12)));
      p.value = +(p.min + f * (p.max - p.min)).toPrecision(4);
      E.touch();
    }
  });

  const KIND = { pipeline: 'pipeline · exact lag', smooth1: '1st-order smooth', smooth3: '3rd-order smooth' };
  E.reg('delay', {
    label: 'Delay',
    group: 'MODEL',
    w: 160,
    h: 62,
    help: 'Lags its input by a delay time D. Pipeline returns exactly input(t − D). Smooth delays spread the lag (1st order = exponential, 3rd order = the S-shaped material delay). A delay breaks algebraic loops, so a decision can use its own delayed result.',
    props: {
      name: { def: 'delayed', kind: 'text' },
      input: { def: '0', kind: 'code', label: 'input =' },
      time: { def: '3', kind: 'text', label: 'delay time D (expr)' },
      kind: { def: 'smooth3', kind: 'sel', opts: ['pipeline', 'smooth1', 'smooth3'], label: 'type' },
      init: { def: '', kind: 'text', label: 'initial output (blank = input at t 0)' }
    },
    series: n => sd.series(n),
    title: n => 'DELAY · ' + n.props.name,
    draw(ctx, n, rt, w, h) {
      // an arrow through as many boxes as the delay has stages
      const st = n.props.kind === 'smooth3' ? 3 : n.props.kind === 'smooth1' ? 1 : 0;
      ctx.save();
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(6, 12);
      ctx.lineTo(30, 12);
      ctx.stroke();
      E.R.arrowHead(ctx, 32, 12, 0, 4);
      ctx.fillStyle = '#fff';
      for (let i = 0; i < st; i++) {
        const x = 17 - st * 3.5 + i * 7;
        ctx.fillRect(x, 8, 5, 8);
        ctx.strokeRect(x, 8, 5, 8);
      }
      ctx.restore();
      R.text(ctx, E.fmt(val(n)), 38, 16, 13, { w: 700 });
      ctx.font = R.font(8);
      R.text(ctx, R.clipText(ctx, `${n.props.input}  ·  D = ${n.props.time}`, w - 12), 6, 28.5, 8);
      R.text(ctx, KIND[n.props.kind] || '', 6, 38.5, 7.5, { c: '#555' });
      R.spark(ctx, histY(n), w * 0.62, 4, w * 0.35, 16);
    }
  });
  E.reg('noise', {
    label: 'Noise',
    group: 'MODEL',
    w: 150,
    h: 58,
    help: 'Random input with a seed, so runs repeat. white = new draw each step; pink = correlated (Ornstein–Uhlenbeck, correlation time τ); walk = Brownian random walk; uniform = flat. Output = mean + sd · noise.',
    props: {
      name: { def: 'noise', kind: 'text' },
      kind: { def: 'pink', kind: 'sel', opts: ['white', 'pink', 'walk', 'uniform'], label: 'type' },
      mean: { def: 0, kind: 'num', live: true },
      sd: { def: 1, kind: 'num', min: 0, live: true, label: 'sd' },
      tau: { def: 1, kind: 'num', min: 0.01, label: 'τ (pink only)' },
      seed: { def: 1, kind: 'num', label: 'seed' }
    },
    series: n => sd.series(n),
    title: n => 'NOISE · ' + n.props.name,
    draw(ctx, n, rt, w, h) {
      R.text(ctx, E.fmt(val(n)), 6, 15, 12, { w: 700 });
      R.text(ctx, `${n.props.kind} · μ ${E.fmt(+n.props.mean)} · σ ${E.fmt(+n.props.sd)}`, 6, 27, 8);
      R.spark(ctx, histY(n), 6, 32, w - 12, h - 36);
    },
    actions: [
      {
        label: 'NEW SEED',
        fn: n => {
          n.props.seed = (Math.random() * 1e6) | 0;
          delete sd.aux[n._nm];
          E.touch();
          E.commit();
        }
      }
    ]
  });

  E.reg('concept', {
    label: 'Concept',
    group: 'MODEL',
    w: 96,
    h: 96,
    bare: true,
    key: 'c',
    help: 'Qualitative CLD node (LOOPY style). Press ▲ / ▼ to send a signal around the loops. The fill shows its level.',
    props: {
      name: { def: 'concept', kind: 'text' },
      init: { def: 0.5, kind: 'num', min: 0, max: 1 },
      decay: { def: 0.85, kind: 'num', min: 0, max: 1, label: 'signal decay' }
    },
    init: n => ({ level: n.props.init }),
    draw(ctx, n, rt, w, h, st) {
      const r = w / 2,
        cx = r,
        cy = r,
        lv = rt.level ?? n.props.init;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, 7);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.clip();
      R.ditherFill(ctx, 0, h * (1 - lv), w, h * lv, 0.3 + 0.3 * (rt.flash || 0));
      ctx.restore();
      ctx.save();
      ctx.lineWidth = st.sel ? 3 : 1.8;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, 7);
      ctx.stroke();
      ctx.restore();
      ctx.font = R.font(11, 700);
      const words = String(n.props.name).split(/\s+/);
      let lines = [],
        cur = '';
      for (const wd of words) {
        const t = cur ? cur + ' ' + wd : wd;
        if (ctx.measureText(t).width > w - 18 && cur) {
          lines.push(cur);
          cur = wd;
        } else cur = t;
      }
      lines.push(cur);
      lines.forEach((s, i) =>
        R.text(ctx, s, cx, cy - 6 + (i - (lines.length - 1) / 2) * 13, 11, { w: 700, a: 'center', b: 'middle' })
      );
      R.text(ctx, '▲', cx - 14, h - 14, 11, { a: 'center', b: 'middle' });
      R.text(ctx, '▼', cx + 14, h - 14, 11, { a: 'center', b: 'middle' });
    },
    press(n, x, y) {
      const h = n.h;
      if (Math.abs(y - (h - 14)) < 9) {
        if (Math.abs(x - (n.w / 2 - 14)) < 9) {
          E.signals.fire(n.id, 1);
          return 'done';
        }
        if (Math.abs(x - (n.w / 2 + 14)) < 9) {
          E.signals.fire(n.id, -1);
          return 'done';
        }
      }
      return false;
    },
    actions: [
      { label: '▲ FIRE +', fn: n => E.signals.fire(n.id, 1) },
      { label: '▼ FIRE −', fn: n => E.signals.fire(n.id, -1) },
      {
        label: 'RESET LEVEL',
        fn: n => {
          E.getRt(n).level = n.props.init;
        }
      }
    ]
  });

  E.reg('note', {
    label: 'Note',
    group: 'NOTATION',
    w: 220,
    h: 90,
    bare: true,
    noLinks: false,
    key: 'n',
    help: 'Text. Lines starting with # are headings, ▸ bullets work, $…$ is kept literally.',
    props: {
      text: { def: '# NOTE\nwrite here', kind: 'code' },
      size: { def: 10, kind: 'num', min: 6, max: 40 },
      box: { def: true, kind: 'bool' }
    },
    draw(ctx, n, rt, w, h, st) {
      if (n.props.box) {
        ctx.save();
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, w, h);
        ctx.setLineDash([3, 3]);
        ctx.lineWidth = 1;
        ctx.strokeRect(0, 0, w, h);
        ctx.restore();
      }
      const px = +n.props.size || 10;
      let y = 6 + px;
      for (const raw of String(n.props.text).split('\n')) {
        const head = raw.startsWith('#'),
          s = raw.replace(/^#+\s*/, ''),
          sz = head ? px * 1.25 : px;
        ctx.font = R.font(sz, head ? 700 : 400);
        let line = '';
        for (const wd of s.split(' ')) {
          const t = line ? line + ' ' + wd : wd;
          if (ctx.measureText(t).width > w - 14 && line) {
            R.text(ctx, line, 7, y, sz, { w: head ? 700 : 400 });
            y += sz * 1.35;
            line = wd;
          } else line = t;
        }
        R.text(ctx, line, 7, y, sz, { w: head ? 700 : 400 });
        y += sz * 1.35;
      }
    }
  });
  // ---------- image: a picture on the canvas (file pick, drag-drop or paste) ----------
  const imgCache = new Map();
  E.imgOf = src => {
    if (!src) return null;
    let im = imgCache.get(src);
    if (!im) {
      im = new Image();
      im.onload = () => E.touch && E.touch();
      im.src = src;
      imgCache.set(src, im);
    }
    return im.complete && im.naturalWidth ? im : null;
  };
  // read a file into a data URL, downscaled so documents stay small
  E.readImage = (file, max = 1600) =>
    new Promise((ok, bad) => {
      const fr = new FileReader();
      fr.onerror = bad;
      fr.onload = () => {
        const im = new Image();
        im.onerror = bad;
        im.onload = () => {
          const k = Math.min(1, max / Math.max(im.width, im.height));
          if (k === 1 && fr.result.length < 1.5e6) return ok({ src: fr.result, w: im.width, h: im.height });
          const c = document.createElement('canvas');
          c.width = Math.round(im.width * k);
          c.height = Math.round(im.height * k);
          c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
          const png = /png|gif|svg/.test(file.type);
          ok({ src: c.toDataURL(png ? 'image/png' : 'image/jpeg', 0.88), w: c.width, h: c.height });
        };
        im.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  E.imageNode = async (file, x, y) => {
    const r = await E.readImage(file),
      k = Math.min(1, 360 / Math.max(r.w, r.h));
    const n = E.addNode('image', x - (r.w * k) / 2, y - (r.h * k) / 2);
    n.w = Math.max(40, Math.round(r.w * k));
    n.h = Math.max(30, Math.round(r.h * k));
    n.props.src = r.src;
    n.props.caption = '';
    E.sel.clear();
    E.sel.add(n.id);
    E.touch();
    E.commit();
    E.ui.refresh();
    return n;
  };
  E.reg('image', {
    label: 'Image',
    group: 'NOTATION',
    w: 240,
    h: 160,
    bare: true,
    help: 'A picture: a figure, micrograph, photo of a whiteboard or a diagram to annotate. Drop or paste an image onto the canvas, or choose one here. Link it to concepts like any other node.',
    props: {
      src: { def: '', kind: 'image', label: 'image' },
      fit: { def: 'contain', kind: 'sel', opts: ['contain', 'cover', 'stretch'] },
      caption: { def: '', kind: 'text' },
      border: { def: true, kind: 'bool' },
      opacity: { def: 1, kind: 'num', min: 0.1, max: 1, step: 0.05 },
      round: { def: 4, kind: 'num', min: 0, max: 60, label: 'corner radius' }
    },
    draw(ctx, n, rt, w, h, st) {
      const P = n.props,
        cap = P.caption ? 14 : 0,
        ih = h - cap,
        im = E.imgOf(P.src);
      ctx.save();
      R.rrect(ctx, 0, 0, w, ih, +P.round || 0);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.clip();
      if (im) {
        let dw = w,
          dh = ih,
          dx = 0,
          dy = 0;
        const ar = im.naturalWidth / im.naturalHeight;
        if (P.fit !== 'stretch') {
          const s =
            P.fit === 'cover'
              ? Math.max(w / im.naturalWidth, ih / im.naturalHeight)
              : Math.min(w / im.naturalWidth, ih / im.naturalHeight);
          dw = im.naturalWidth * s;
          dh = im.naturalHeight * s;
          dx = (w - dw) / 2;
          dy = (ih - dh) / 2;
        }
        ctx.globalAlpha = +P.opacity || 1;
        // the dark theme inverts the whole canvas; pre-invert pictures so they come out true (R.themed: an export that is inverted too)
        if (document.documentElement.classList.contains('dark') && (!st.export || E.R.themed))
          ctx.filter = 'invert(1) hue-rotate(180deg)';
        ctx.drawImage(im, dx, dy, dw, dh);
        ctx.filter = 'none';
        void ar;
      } else {
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = '#999';
        ctx.strokeRect(6, 6, w - 12, ih - 12);
        ctx.setLineDash([]);
        R.text(ctx, P.src ? 'loading…' : 'drop, paste or choose an image', w / 2, ih / 2, 9, {
          a: 'center',
          b: 'middle',
          c: '#888'
        });
      }
      ctx.restore();
      if (P.border) {
        ctx.save();
        R.rrect(ctx, 0, 0, w, ih, +P.round || 0);
        ctx.lineWidth = st.sel ? 2 : 1;
        ctx.strokeStyle = '#000';
        ctx.stroke();
        ctx.restore();
      }
      if (cap) {
        ctx.font = R.font(9);
        R.text(ctx, R.clipText(ctx, P.caption, w - 4), w / 2, h - 3, 9, { a: 'center' });
      }
    },
    actions: [
      { label: 'CHOOSE IMAGE', fn: n => E.pickImage(n) },
      {
        label: 'NATURAL SIZE',
        fn: n => {
          const im = E.imgOf(n.props.src);
          if (!im) return;
          const k = Math.min(1, 600 / Math.max(im.naturalWidth, im.naturalHeight));
          n.w = Math.round(im.naturalWidth * k);
          n.h = Math.round(im.naturalHeight * k) + (n.props.caption ? 14 : 0);
          E.touch();
          E.commit();
        }
      }
    ]
  });
  E.pickImage = n => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/*';
    inp.onchange = async () => {
      const f = inp.files[0];
      if (!f) return;
      const r = await E.readImage(f);
      n.props.src = r.src;
      const k = n.w / r.w;
      n.h = Math.max(30, Math.round(r.h * k)) + (n.props.caption ? 14 : 0);
      E.touch();
      E.commit();
      E.ui.refresh();
    };
    inp.click();
  };

  // ---------- text label: free typography on the canvas ----------
  E.reg('text', {
    label: 'Text label',
    group: 'NOTATION',
    w: 200,
    h: 40,
    bare: true,
    help: 'A free-standing label or heading. Set size, weight, alignment, colour and an optional background pill. Links from a label act as annotations.',
    props: {
      text: { def: 'Label', kind: 'code' },
      size: { def: 16, kind: 'num', min: 6, max: 120 },
      weight: { def: 'bold', kind: 'sel', opts: ['light', 'regular', 'bold', 'black'] },
      align: { def: 'left', kind: 'sel', opts: ['left', 'center', 'right'] },
      style: { def: 'plain', kind: 'sel', opts: ['plain', 'caps', 'italic', 'pill', 'underline'] },
      ink: { def: 'black', kind: 'sel', opts: ['black', 'grey', 'accent', 'blue', 'red', 'green', 'orange', 'purple'] }
    },
    draw(ctx, n, rt, w, h) {
      const P = n.props,
        px = +P.size || 16,
        wt = { light: 300, regular: 400, bold: 700, black: 900 }[P.weight] || 700;
      const col =
        {
          black: '#000',
          grey: '#777',
          accent: E.colorOf(n),
          blue: '#0072B2',
          red: '#C0392B',
          green: '#009E73',
          orange: '#D55E00',
          purple: '#8E44AD'
        }[P.ink] || '#000';
      let lines = String(P.text).split('\n');
      if (P.style === 'caps') lines = lines.map(s => s.toUpperCase());
      ctx.save();
      ctx.font = (P.style === 'italic' ? 'italic ' : '') + R.font(px, wt);
      const lh = px * 1.25,
        x = P.align === 'center' ? w / 2 : P.align === 'right' ? w - 4 : 4,
        y0 = (h - lh * lines.length) / 2 + lh / 2;
      if (P.style === 'pill') {
        R.rrect(ctx, 0, 0, w, h, Math.min(h / 2, 14));
        ctx.fillStyle = col;
        ctx.fill();
      }
      ctx.fillStyle = P.style === 'pill' ? '#fff' : col;
      ctx.textAlign = P.align;
      ctx.textBaseline = 'middle';
      lines.forEach((s, i) => {
        const yy = y0 + i * lh;
        ctx.fillText(s, x + (P.style === 'pill' && P.align === 'left' ? 8 : 0), yy);
        if (P.style === 'underline') {
          const tw = ctx.measureText(s).width,
            sx = P.align === 'center' ? x - tw / 2 : P.align === 'right' ? x - tw : x;
          ctx.fillRect(sx, yy + px * 0.55, tw, Math.max(1, px / 12));
        }
      });
      ctx.restore();
    },
    actions: [
      {
        label: 'FIT TO TEXT',
        fn: n => {
          const c = document.createElement('canvas').getContext('2d'),
            P = n.props;
          c.font = R.font(+P.size || 16, 700);
          const L = String(P.text).split('\n');
          n.w = Math.ceil(
            Math.max(...L.map(s => c.measureText(P.style === 'caps' ? s.toUpperCase() : s).width)) +
              (P.style === 'pill' ? 24 : 10)
          );
          n.h = Math.ceil(L.length * (+P.size || 16) * 1.25 + 8);
          E.touch();
          E.commit();
        }
      }
    ]
  });

  E.reg('frame', {
    label: 'Frame',
    group: 'NOTATION',
    w: 520,
    h: 360,
    bare: true,
    noLinks: true,
    key: 'g',
    help: 'Figure frame. Moves what sits inside it; export it alone as a PNG figure.',
    props: {
      fig: { def: 'FIG 1', kind: 'text' },
      title: { def: 'TITLE', kind: 'text' },
      caption: { def: '', kind: 'code' }
    },
    draw(ctx, n, rt, w, h, st) {
      ctx.save();
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, w, h);
      ctx.lineWidth = st.sel ? 2.5 : 1.5;
      ctx.strokeRect(0, 0, w, h);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, w, 20);
      R.text(ctx, n.props.fig, 8, 10.5, 10, { w: 700, c: '#fff', b: 'middle' });
      R.text(ctx, String(n.props.title).toUpperCase(), w - 8, 10.5, 10, { w: 700, c: '#fff', b: 'middle', a: 'right' });
      if (n.props.caption) {
        ctx.font = R.font(9);
        R.text(ctx, R.clipText(ctx, n.props.caption, w - 16), 8, h - 8, 9);
      }
      ctx.restore();
    },
    actions: [{ label: 'PNG FIGURE', fn: n => E.io.pngFrame(n) }]
  });
})();
