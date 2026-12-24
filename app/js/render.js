// EDDY render: scene drawing shared by the live canvas and PNG export. Black ink on white.
'use strict';
(() => {
  const R = (E.R = {});
  const F = E.FONT;
  R.font = (px, w) => `${w || 400} ${px}px ${F}`;
  R.TB = 20; // title bar height

  // Bayer 4x4 dither patterns, 17 levels (0 = white, 16 = black)
  const B4 = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5]
  ];
  R.dither = [];
  R.initDither = ctx => {
    for (let lv = 0; lv <= 16; lv++) {
      const c = document.createElement('canvas');
      c.width = c.height = 4;
      const g = c.getContext('2d'),
        im = g.createImageData(4, 4);
      for (let y = 0; y < 4; y++)
        for (let x = 0; x < 4; x++) {
          const on = B4[y][x] < lv,
            k = (y * 4 + x) * 4;
          im.data[k] = im.data[k + 1] = im.data[k + 2] = on ? 0 : 255;
          im.data[k + 3] = 255;
        }
      g.putImageData(im, 0, 0);
      R.dither[lv] = ctx.createPattern(c, 'repeat');
    }
  };
  R.ditherFill = (ctx, x, y, w, h, frac) => {
    const lv = Math.max(0, Math.min(16, Math.round(frac * 16)));
    if (!lv) return;
    ctx.save();
    ctx.fillStyle = R.dither[lv];
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  };
  // threshold an array of values in [0,1] into a B&W dithered image
  R.ditherImage = (vals, W, H) => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d'),
      im = g.createImageData(W, H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const v = vals[y * W + x],
          on = v * 16 > B4[y & 3][x & 3] + 0.5,
          k = (y * W + x) * 4;
        im.data[k] = im.data[k + 1] = im.data[k + 2] = on ? 0 : 255;
        im.data[k + 3] = 255;
      }
    g.putImageData(im, 0, 0);
    return c;
  };
  R.grayImage = (vals, W, H, c, clear) => {
    // clear: ink on transparent, so it sits on the node in either theme
    c = c || document.createElement('canvas');
    if (c.width !== W || c.height !== H) {
      c.width = W;
      c.height = H;
    }
    const g = c.getContext('2d'),
      im = g.createImageData(W, H);
    for (let i = 0; i < W * H; i++) {
      const v = (255 - Math.max(0, Math.min(255, vals[i] * 255))) | 0,
        k = i * 4;
      if (clear) {
        im.data[k] = im.data[k + 1] = im.data[k + 2] = 17;
        im.data[k + 3] = 255 - v;
      } else {
        im.data[k] = im.data[k + 1] = im.data[k + 2] = v;
        im.data[k + 3] = 255;
      }
    }
    g.putImageData(im, 0, 0);
    return c;
  };

  R.text = (ctx, s, x, y, px, opt = {}) => {
    ctx.font = R.font(px, opt.w);
    ctx.fillStyle = opt.c || '#000';
    ctx.textAlign = opt.a || 'left';
    ctx.textBaseline = opt.b || 'alphabetic';
    ctx.fillText(s, x, y);
  };
  R.clipText = (ctx, s, maxW) => {
    if (ctx.measureText(s).width <= maxW) return s;
    while (s.length > 1 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1);
    return s + '…';
  };
  // text on top of curves: a white halo, kept inside the box A = { m, pw, ph }
  R.label = (ctx, s, x, y, px, A, opt = {}) => {
    if (R.fig) px = Math.max(px, 9);
    ctx.save();
    ctx.setLineDash([]);
    ctx.font = R.font(px, opt.w);
    const w = ctx.measureText(s).width;
    let l = opt.a === 'right' ? x - w : opt.a === 'center' ? x - w / 2 : x;
    if (A) {
      const lo = A.m.l + 3,
        hi = A.m.l + A.pw - 3 - w;
      if (l > hi && opt.flip) l = x - w - opt.flip;
      l = Math.max(lo, Math.min(hi, l));
      y = Math.max(A.m.t + px + 1, Math.min(A.m.t + A.ph - 4, y));
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#fff';
    ctx.strokeText(s, l, y);
    ctx.fillStyle = opt.c || '#000';
    ctx.fillText(s, l, y);
    ctx.restore();
  };
  // a line of information about the plot: on the canvas in the app, under the axis in a figure
  R.note = (ctx, s, x, y, px, opt) => {
    if (!R.fig) return R.text(ctx, s, x, y, px, opt);
    s = String(s)
      .trim()
      .replace(/([^\s=<>≥≤])=(?=[^\s=])/g, '$1 = ')
      .replace(/\s{2,}/g, ' · ')
      .replace(/(^|[\s=(,])-(?=[\d.])/g, '$1−');
    if (s && !R.fig.notes.includes(s)) R.fig.notes.push(s);
  };
  // nothing to show yet: said in the app, and stops a figure export
  R.empty = s => {
    if (R.fig) R.fig.empty = s;
  };
  // numbers beside an axis in a figure: 10 with a raised exponent instead of 1e4
  R.tickParts = (v, log, wide) => {
    const s = E.fmtTick(v);
    if (log && wide && v > 0) {
      const e = Math.floor(Math.log10(v) + 1e-9),
        k = +(v / Math.pow(10, e)).toPrecision(3);
      return { b: (k === 1 ? '' : k + '×') + '10', e: String(e).replace('-', '−') };
    }
    const q = s.match(/^(.*)e(.*)$/);
    return q ? { b: q[1] + '×10', e: q[2].replace('-', '−') } : { b: s.replace('-', '−'), e: '' };
  };
  R.tickW = (ctx, p, px) => {
    ctx.font = R.font(px);
    let w = ctx.measureText(p.b).width;
    if (p.e) {
      ctx.font = R.font(px * 0.72);
      w += ctx.measureText(p.e).width + 0.5;
    }
    return w;
  };
  R.tickDraw = (ctx, p, x, y, px) => {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = R.font(px);
    ctx.fillText(p.b, x, y);
    if (!p.e) return;
    const w = ctx.measureText(p.b).width;
    ctx.font = R.font(px * 0.72);
    ctx.fillText(p.e, x + w + 0.5, y - px * 0.36);
  };
  R.arrowHead = (ctx, x, y, ang, sz, hollow) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-sz, -sz * 0.45);
    ctx.lineTo(-sz, sz * 0.45);
    ctx.closePath();
    if (hollow) {
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = '#000';
      ctx.fill();
    }
    ctx.restore();
  };
  R.cloud = (ctx, x, y) => {
    ctx.save();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = '#000';
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x - 6, y + 1, 6, Math.PI * 0.5, Math.PI * 1.5);
    ctx.arc(x, y - 4, 7, Math.PI, 0);
    ctx.arc(x + 7, y + 1, 6, Math.PI * 1.5, Math.PI * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };

  // ---------- geometry ----------
  R.center = n => (n.type === 'concept' ? [n.x + n.w / 2, n.y + n.h / 2] : [n.x + n.w / 2, n.y + n.h / 2]);
  R.inside = (n, x, y, pad = 0) => {
    const ty = E.type(n);
    if (ty && ty.inside) return ty.inside(n, x, y, pad);
    if (n.type === 'concept') {
      const [cx, cy] = R.center(n);
      return Math.hypot(x - cx, y - cy) <= n.w / 2 + pad;
    }
    return x >= n.x - pad && x <= n.x + n.w + pad && y >= n.y - pad && y <= n.y + n.h + pad;
  };
  R.bez = (p0, c, p1, t) => {
    const u = 1 - t;
    return [u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1]];
  };
  R.bezTan = (p0, c, p1, t) =>
    Math.atan2(
      2 * (1 - t) * (c[1] - p0[1]) + 2 * t * (p1[1] - c[1]),
      2 * (1 - t) * (c[0] - p0[0]) + 2 * t * (p1[0] - c[0])
    );
  R.cub = (p0, c1, c2, p1, t) => {
    const u = 1 - t;
    return [
      u * u * u * p0[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p1[0],
      u * u * u * p0[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p1[1]
    ];
  };
  R.outPort = n => (E.type(n).bare ? [n.x + n.w + 9, n.y + n.h / 2] : [n.x + n.w, n.y + n.h / 2]);
  R.inPort = n => [n.x, n.y + n.h / 2];
  // boxed → boxed links run port to port (n8n style); causal and stock-flow diagrams keep centre curves
  R.portLink = (a, b) => !E.type(a).bare && !E.type(b).bare && !(E.sd.isEl(a) && E.sd.isEl(b));
  R.linkGeom = l => {
    const a = E.byId(l.from),
      b = E.byId(l.to);
    if (!a || !b) return null;
    if (R.portLink(a, b)) {
      const p0 = R.outPort(a),
        p1 = R.inPort(b),
        dx = p1[0] - p0[0],
        dy = p1[1] - p0[1];
      const k = dx > 0 ? Math.max(30, dx * 0.5) : Math.max(80, Math.min(220, -dx * 0.6 + Math.abs(dy) * 0.25));
      const c1 = [p0[0] + k, p0[1]],
        c2 = [p1[0] - k, p1[1]];
      const at = t => R.cub(p0, c1, c2, p1, t);
      const tan = t => {
        const q = at(Math.max(0, t - 0.01)),
          r = at(Math.min(1, t + 0.01));
        return Math.atan2(r[1] - q[1], r[0] - q[0]);
      };
      return { port: true, p0, p1, c1, c2, at, tan, t0: 0, t1: 1, L: Math.hypot(dx, dy) + k };
    }
    const p0 = R.center(a),
      p1 = R.center(b),
      dx = p1[0] - p0[0],
      dy = p1[1] - p0[1],
      L = Math.hypot(dx, dy) || 1;
    const bend = l.bend || 0,
      c = [(p0[0] + p1[0]) / 2 - dy * bend, (p0[1] + p1[1]) / 2 + dx * bend];
    // clip parameter range to node boundaries
    let t0 = 0,
      t1 = 1,
      lo,
      hi;
    lo = 0;
    hi = 0.5;
    for (let i = 0; i < 18; i++) {
      const m = (lo + hi) / 2,
        p = R.bez(p0, c, p1, m);
      if (R.inside(a, p[0], p[1], 3)) lo = m;
      else hi = m;
    }
    t0 = hi;
    lo = 0.5;
    hi = 1;
    for (let i = 0; i < 18; i++) {
      const m = (lo + hi) / 2,
        p = R.bez(p0, c, p1, m);
      if (R.inside(b, p[0], p[1], 4)) hi = m;
      else lo = m;
    }
    t1 = lo;
    return { p0, c, p1, t0, t1, L, at: t => R.bez(p0, c, p1, t), tan: t => R.bezTan(p0, c, p1, t) };
  };
  R.linkDist = (l, x, y) => {
    const g = R.linkGeom(l);
    if (!g) return 1e9;
    let d = 1e9;
    for (let i = 0; i <= 32; i++) {
      const p = g.at(g.t0 + ((g.t1 - g.t0) * i) / 32);
      d = Math.min(d, Math.hypot(p[0] - x, p[1] - y));
    }
    return d;
  };
  const alpha = (hex, a) => {
    const v = parseInt(hex.slice(1), 16);
    return `rgba(${v >> 16},${(v >> 8) & 255},${v & 255},${a})`;
  };
  R.alpha = alpha;
  R.flowing = a => (E.animated(a) ? E.isRunning(a) : E.sd.isEl(a) && !E.doc.sim.sdPaused);

  // ---------- links ----------
  R.drawLink = (ctx, l, st = {}) => {
    const g = R.linkGeom(l);
    if (!g) return;
    const a = E.byId(l.from),
      b = E.byId(l.to),
      data = E.linkKind(a, b) === 'data';
    const col = st.implicit ? '#9ca3af' : E.type(a).fc && E.type(b).fc ? '#374151' : E.colorOf(a);
    const path = () => {
      ctx.beginPath();
      const N = 36;
      for (let i = 0; i <= N; i++) {
        const p = g.at(g.t0 + ((g.t1 - g.t0) * i) / N);
        i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]);
      }
    };
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (st.sel || st.hi) {
      path();
      ctx.strokeStyle = alpha(col, 0.22);
      ctx.lineWidth = 9;
      ctx.stroke();
    }
    path();
    ctx.strokeStyle = st.implicit ? col : alpha(col, g.port ? 0.55 : 0.85);
    ctx.lineWidth = st.implicit ? 1 : st.hi ? 3 : g.port ? 2 : 1.6;
    if (st.implicit) ctx.setLineDash([1.5, 3.5]);
    else if (l.dash) ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    // flowing particles while the source runs
    if (!st.implicit && !st.export && R.now && R.flowing(a)) {
      path();
      ctx.strokeStyle = col;
      ctx.lineWidth = g.port ? 3.2 : 2.6;
      ctx.setLineDash([0.1, 13]);
      ctx.lineDashOffset = E.reduced ? 0 : -R.now / (data ? 40 : 28);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.strokeStyle = col;
    if (!g.port) {
      const pe = g.at(g.t1),
        ang = g.tan(g.t1);
      ctx.fillStyle = col;
      ctx.save();
      ctx.translate(pe[0], pe[1]);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-9, -4.2);
      ctx.lineTo(-9, 4.2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    const fcL = E.type(a).fc && E.type(b).fc;
    if (fcL && E.fcRun) {
      const k = E.fcRun.token(l);
      if (k >= 0) {
        const q = g.at(g.t0 + (g.t1 - g.t0) * k);
        ctx.fillStyle = '#4f46e5';
        ctx.beginPath();
        ctx.arc(q[0], q[1], 5.5, 0, 7);
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.strokeStyle = col;
      }
    }
    if (fcL) {
      if (a.type === 'fc_decision') {
        const s = l.sign === '-' ? 'no' : 'yes',
          q = g.at(g.t0 + (g.t1 - g.t0) * 0.32);
        ctx.font = R.font(9, 700);
        const tw = ctx.measureText(s).width + 10;
        ctx.fillStyle = '#fff';
        rrect(ctx, q[0] - tw / 2, q[1] - 8, tw, 16, 8);
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = col;
        ctx.stroke();
        R.text(ctx, s, q[0], q[1] + 0.5, 9, {
          a: 'center',
          b: 'middle',
          w: 700,
          c: l.sign === '-' ? '#b91c1c' : '#047857'
        });
      }
    } else if (!data && l.sign) {
      const tt = g.port ? 0.5 : Math.max(g.t0, g.t1 - 0.1),
        q = g.at(tt),
        ang = g.tan(tt),
        nx = -Math.sin(ang),
        ny = Math.cos(ang);
      const px = q[0] + nx * (g.port ? 0 : 11),
        py = q[1] + ny * (g.port ? 0 : 11);
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(px, py, 7, 0, 7);
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.stroke();
      R.text(ctx, l.sign === '-' ? '−' : '+', px, py + 0.5, 11, { w: 700, a: 'center', b: 'middle', c: col });
    }
    if (l.delay) {
      const tm = (g.t0 + g.t1) / 2 + (l.sign && g.port ? 0.12 : 0),
        m = g.at(tm),
        an = g.tan(tm);
      ctx.save();
      ctx.translate(m[0], m[1]);
      ctx.rotate(an);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-3, -7);
      ctx.lineTo(-1, 7);
      ctx.moveTo(3, -7);
      ctx.lineTo(5, 7);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  };
  R.drawPipe = (ctx, f, end, other) => {
    // double-line pipe between the flow valve and a stock (or a cloud)
    const [vx, vy] = R.center(f);
    let tx,
      ty,
      stock = other ? E.byId(other) : null;
    if (stock) {
      [tx, ty] = R.center(stock);
    } else {
      tx = vx + (end === 'from' ? -70 : 70);
      ty = vy;
    }
    // clip at stock boundary
    const clip = (n, x0, y0, x1, y1) => {
      let lo = 0,
        hi = 1;
      for (let i = 0; i < 16; i++) {
        const m = (lo + hi) / 2;
        if (R.inside(n, x0 + (x1 - x0) * m, y0 + (y1 - y0) * m, 1)) hi = m;
        else lo = m;
      }
      return [x0 + (x1 - x0) * lo, y0 + (y1 - y0) * lo];
    };
    const vs = clip(f, tx, ty, vx, vy); // point at the valve edge... reversed below
    const vEdge = [vs[0], vs[1]];
    const sEdge = stock ? clip(stock, vx, vy, tx, ty) : [tx, ty];
    const [ax, ay] = end === 'from' ? sEdge : vEdge,
      [bx, by] = end === 'from' ? vEdge : sEdge;
    const L = Math.hypot(bx - ax, by - ay) || 1,
      nx = (-(by - ay) / L) * 3,
      ny = ((bx - ax) / L) * 3;
    ctx.save();
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(ax + nx, ay + ny);
    ctx.lineTo(bx + nx, by + ny);
    ctx.moveTo(ax - nx, ay - ny);
    ctx.lineTo(bx - nx, by - ny);
    ctx.stroke();
    if (end === 'to') R.arrowHead(ctx, bx, by, Math.atan2(by - ay, bx - ax), 11);
    if (!stock) R.cloud(ctx, tx + (end === 'from' ? -4 : 4), ty);
    ctx.restore();
  };

  // ---------- node chrome ----------
  const rrect = (ctx, x, y, w, h, r) => {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
  };
  R.rrect = rrect;
  R.drawNode = (ctx, n, st = {}) => {
    const t = E.type(n);
    if (!t) return;
    const col = E.colorOf(n),
      TB = R.TB;
    ctx.save();
    ctx.translate(n.x, n.y);
    if (!t.bare) {
      if (st.sel && !st.export) {
        rrect(ctx, -4, -4, n.w + 8, n.h + 8, 11);
        ctx.fillStyle = alpha(col, 0.16);
        ctx.fill();
      }
      ctx.save();
      if (!st.export) {
        ctx.shadowColor = 'rgba(0,0,0,0.07)';
        ctx.shadowBlur = 10;
        ctx.shadowOffsetY = 2;
      }
      rrect(ctx, 0, 0, n.w, n.h, 8);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.restore();
      ctx.save();
      rrect(ctx, 0, 0, n.w, n.h, 8);
      ctx.clip();
      ctx.fillStyle = alpha(col, 0.09);
      ctx.fillRect(0, 0, n.w, TB);
      ctx.fillStyle = alpha(col, 0.22);
      ctx.fillRect(0, TB - 1, n.w, 1);
      ctx.restore();
      const anim = E.animated(n),
        run = anim && E.isRunning(n);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(10, TB / 2, 3, 0, 7);
      ctx.fill();
      ctx.font = R.font(9.5, 700);
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      const right = t.badge ? t.badge(n, E.getRt(n)) : '';
      const pw = anim ? 20 : 0,
        rw = right ? ctx.measureText(right).width + 10 : 0;
      ctx.fillStyle = col;
      ctx.fillText(
        R.clipText(
          ctx,
          n.label ? n.label : t.title ? t.title(n) : t.label.toUpperCase() + (n.props.name ? ' · ' + n.props.name : ''),
          n.w - 24 - rw - pw
        ),
        19,
        TB / 2 + 0.5
      );
      if (right) {
        ctx.font = R.font(9, 400);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#777';
        ctx.fillText(right, n.w - 7 - pw, TB / 2 + 0.5);
      }
      if (anim && !st.export) {
        const cx = n.w - 11,
          cy = TB / 2;
        if (st.hoverPlay || !run) {
          ctx.fillStyle = st.hoverPlay ? alpha(col, 0.2) : alpha(col, 0.12);
          ctx.beginPath();
          ctx.arc(cx, cy, 7.5, 0, 7);
          ctx.fill();
        }
        ctx.fillStyle = col;
        if (run) {
          ctx.fillRect(cx - 3, cy - 3.5, 2.2, 7);
          ctx.fillRect(cx + 0.8, cy - 3.5, 2.2, 7);
        } else {
          ctx.beginPath();
          ctx.moveTo(cx - 2.2, cy - 4);
          ctx.lineTo(cx + 4, cy);
          ctx.lineTo(cx - 2.2, cy + 4);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, TB, n.w, n.h - TB);
      ctx.clip();
      ctx.translate(0, TB);
      R.cur = n;
      R._clips = 0;
      try {
        t.draw(ctx, n, E.getRt(n), n.w, n.h - TB);
      } catch (e) {
        R.err(ctx, n, e);
      }
      while (R._clips > 0) {
        ctx.restore();
        R._clips--;
      }
      R.cur = null;
      ctx.restore();
      if (anim && !run && !st.export) {
        ctx.save();
        rrect(ctx, 0, TB, n.w, n.h - TB, [0, 0, 8, 8]);
        ctx.fillStyle = 'rgba(250,250,250,0.35)';
        ctx.fill();
        ctx.restore();
      }
      rrect(ctx, 0.5, 0.5, n.w - 1, n.h - 1, 8);
      ctx.strokeStyle = st.sel ? col : st.hover ? alpha(col, 0.6) : 'rgba(0,0,0,0.14)';
      ctx.lineWidth = st.sel ? 1.6 : 1;
      ctx.stroke();
      // ports
      if (!st.export && !t.noLinks) {
        const port = (x, out) => {
          ctx.beginPath();
          ctx.arc(x, n.h / 2, out ? 5 : 4, 0, 7);
          ctx.fillStyle = out && (st.hover || st.sel) ? col : '#fff';
          ctx.fill();
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = out ? col : 'rgba(0,0,0,0.35)';
          ctx.stroke();
        };
        port(0, false);
        if (!t.sink) port(n.w, true);
      }
    } else {
      try {
        t.draw(ctx, n, E.getRt(n), n.w, n.h, st);
      } catch (e) {
        R.err(ctx, n, e);
      }
    }
    const rt = E.rt.get(n.id);
    if (rt && rt.err) {
      ctx.font = R.font(9, 700);
      const s = '! ' + rt.err,
        w = Math.min(n.w, ctx.measureText(s).width + 10);
      rrect(ctx, 0, n.h + 4, w, 15, 4);
      ctx.fillStyle = '#dc2626';
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(R.clipText(ctx, s, w - 8), 5, n.h + 11.5);
    }
    // target band from the register: red outline and tag while the value is outside it
    const tgt = n.meta && !st.export && E.sysmap ? E.sysmap.status(n) : null;
    if (tgt === 'low' || tgt === 'high') {
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 2;
      rrect(ctx, -1.5, -1.5, n.w + 3, n.h + 3, 9);
      ctx.stroke();
      R.text(ctx, tgt === 'low' ? '▼ below target' : '▲ above target', 2, -8, 9, { c: '#dc2626', w: 700, b: 'middle' });
    }
    // open comments on this node
    const notes = !st.export && E.share ? E.share.count(n.id) : 0;
    if (notes) {
      ctx.fillStyle = '#d97706';
      rrect(ctx, n.w - 9, -9, 18, 14, 4);
      ctx.fill();
      R.text(ctx, String(notes), n.w, -2, 9, { c: '#fff', w: 700, a: 'center', b: 'middle' });
    }
    if (st.sel && !st.export) {
      if (t.bare) {
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = col;
        ctx.lineWidth = 1;
        ctx.strokeRect(-5, -5, n.w + 10, n.h + 10);
        ctx.setLineDash([]);
      }
      if (!t.fixedSize) {
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(n.w + 3, n.h - 6);
        ctx.lineTo(n.w + 3, n.h + 3);
        ctx.lineTo(n.w - 6, n.h + 3);
        ctx.stroke();
      }
    }
    if (t.bare && (st.hover || st.sel) && !st.export && !t.sink && !t.noLinks) {
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(n.w + 9, n.h / 2, 5, 0, 7);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(n.w + 6, n.h / 2);
      ctx.lineTo(n.w + 12, n.h / 2);
      ctx.stroke();
    }
    ctx.restore();
  };
  R.err = (ctx, n, e) => {
    const rt = E.getRt(n);
    rt.err = String(e.message || e).slice(0, 80);
  };

  // ---------- plotting helpers (inside node body) ----------
  // returns a mapper for a plot area with margins
  // per-node viewport: n.vp = { xlim, ylim, logx, logy, grid } overrides any view that draws axes
  R.lim = s => {
    if (s == null || s === '' || s === 'auto') return null;
    const v = String(s).split(',').map(E.evalConst);
    return v.length === 2 && v.every(Number.isFinite) && v[0] !== v[1] ? (v[0] < v[1] ? v : [v[1], v[0]]) : null;
  };
  R.axCache = new WeakMap();
  R.trCache = new WeakMap(); // what the last draw of a node put on its axes, for the hover trace
  R._clips = 0;
  R.axes = (ctx, W, H, xr, yr, opt = {}) => {
    const nd = R.cur,
      vp = nd && nd.vp;
    let clip = false;
    if (vp) {
      const px = R.lim(vp.xlim),
        py = R.lim(vp.ylim);
      if (px) {
        xr = px;
        clip = true;
      }
      if (py) {
        yr = py;
        clip = true;
      }
      opt = Object.assign({}, opt, { logx: opt.logx || !!vp.logx, logy: opt.logy || !!vp.logy, grid: !!vp.grid });
      if (opt.logx && xr[0] <= 0) xr = [Math.max(1e-9, xr[1] * 1e-4), xr[1]];
      if (opt.logy && yr[0] <= 0) yr = [Math.max(1e-9, yr[1] * 1e-4), yr[1]];
    }
    const m = { l: opt.l ?? 40, r: opt.r ?? 8, t: opt.t ?? 8, b: opt.b ?? 20 };
    const lx = opt.logx,
      ly = opt.logy,
      FT = 9; // tick size in a figure
    const tx = v => (lx ? Math.log10(Math.max(v, 1e-300)) : v),
      ty = v => (ly ? Math.log10(Math.max(v, 1e-300)) : v);
    const x0 = tx(xr[0]),
      x1 = tx(xr[1]),
      y0 = ty(yr[0]),
      y1 = ty(yr[1]);
    // log axes: one tick per decade, thinned to at most n so labels never stack; 2 and 5 join in when decades are few
    const tick = (lo, hi, log, n) => {
      if (!log) return E.niceTicks(lo, hi, n);
      const o = [],
        a = Math.ceil(lo - 1e-9),
        b = Math.floor(hi + 1e-9),
        st = Math.max(1, Math.ceil((b - a + 1) / Math.max(2, n)));
      for (let e = a; e <= b; e += st) o.push(Math.pow(10, e));
      if (o.length > 1) return o;
      const p = [];
      for (let e = Math.floor(lo); e <= b + 1; e++)
        for (const k of [1, 2, 5]) {
          const v = +(k * Math.pow(10, e)).toPrecision(3),
            q = Math.log10(v);
          if (q >= lo - 1e-9 && q <= hi + 1e-9) p.push(v);
        }
      return p.length > 1 ? p : E.niceTicks(Math.pow(10, lo), Math.pow(10, hi), n).filter(v => v > 0);
    };
    const wide = (lo, hi) => lo < -3 || hi >= 4;
    let yTicks = null,
      tickMax = 0;
    if (R.fig && !opt.noFrame) {
      m.r = Math.max(m.r, 12);
      m.b = Math.min(m.b, 20);
      yTicks = tick(y0, y1, ly, Math.max(2, ((H - m.t - m.b) / 34) | 0)).map(v => [
        v,
        R.tickParts(v, ly, wide(y0, y1))
      ]);
      tickMax = Math.max(0, ...yTicks.map(p => R.tickW(ctx, p[1], FT)));
      m.l = Math.max(m.l, 46, Math.ceil(tickMax) + 6 + 17);
    }
    // titles and axis labels from the viewport settings (override the view's own short labels)
    const ttl = vp && vp.title,
      uxl = vp && vp.xl,
      uyl = vp && vp.yl;
    if (R.fig && nd && !opt.noFrame) {
      const q = ctx.getTransform();
      R.fig.push({ m, W, H, q, xl: uxl || opt.xl, yl: uyl || opt.yl, tick: tickMax });
    }
    if (!opt.noFrame && !R.fig) {
      if (ttl) m.t += 13;
      if (uxl) m.b += 11;
      if (uyl) m.l += 11;
    }
    const pw = W - m.l - m.r,
      ph = H - m.t - m.b;
    const X = v => m.l + ((tx(v) - x0) / (x1 - x0 || 1)) * pw,
      Y = v => m.t + ph - ((ty(v) - y0) / (y1 - y0 || 1)) * ph;
    if (nd) {
      R.axCache.set(nd, { xr: xr.slice(), yr: yr.slice(), m, pw, ph, lx, ly, nf: !!opt.noFrame });
      R.trCache.set(nd, { c: [], poi: [], names: {}, X, Y });
    }
    R._si = 0;
    const clipTo = () => {
      if (clip) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(m.l, m.t, pw, ph);
        ctx.clip();
        R._clips++;
      }
      return { X, Y, m, pw, ph };
    };
    if (opt.noFrame) return { X, Y, m, pw, ph };
    ctx.save();
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1;
    ctx.strokeRect(m.l, m.t, pw, ph);
    if (opt.grid) {
      ctx.save();
      ctx.strokeStyle = 'rgba(0,0,0,0.09)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      const gt = (lo, hi, log, k) =>
        log
          ? (() => {
              const o = [];
              for (let e = Math.ceil(lo); e <= Math.floor(hi); e++) o.push(Math.pow(10, e));
              return o;
            })()
          : E.niceTicks(lo, hi, k);
      for (const v of gt(x0, x1, lx, Math.max(2, (pw / 60) | 0))) {
        const x = Math.round(X(v)) + 0.5;
        if (x > m.l + 1 && x < m.l + pw - 1) {
          ctx.moveTo(x, m.t);
          ctx.lineTo(x, m.t + ph);
        }
      }
      for (const v of gt(y0, y1, ly, Math.max(2, (ph / 30) | 0))) {
        const y = Math.round(Y(v)) + 0.5;
        if (y > m.t + 1 && y < m.t + ph - 1) {
          ctx.moveTo(m.l, y);
          ctx.lineTo(m.l + pw, y);
        }
      }
      ctx.stroke();
      ctx.restore();
    }
    ctx.font = R.font(8);
    ctx.fillStyle = '#000';
    if (R.fig) {
      const base = m.t + ph;
      let last = -1e9;
      for (const v of tick(x0, x1, lx, Math.max(2, (pw / 60) | 0))) {
        const x = X(v);
        if (x < m.l - 1 || x > m.l + pw + 1) continue;
        ctx.beginPath();
        ctx.moveTo(x, base);
        ctx.lineTo(x, base + 3);
        ctx.stroke();
        const p = R.tickParts(v, lx, wide(x0, x1)),
          tw = R.tickW(ctx, p, FT),
          l = Math.min(x - tw / 2, W - tw - 1);
        if (l < last + 5) continue;
        R.tickDraw(ctx, p, l, base + 5 + FT * 0.8, FT);
        last = l + tw;
      }
      for (const [v, p] of yTicks) {
        const y = Y(v);
        if (y < m.t - 1 || y > base + 1) continue;
        ctx.beginPath();
        ctx.moveTo(m.l - 3, y);
        ctx.lineTo(m.l, y);
        ctx.stroke();
        R.tickDraw(ctx, p, m.l - 6 - R.tickW(ctx, p, FT), y + FT * 0.36, FT);
      }
      // titles and axis names go outside the plot (io.figure)
      ctx.restore();
      return clipTo();
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    let lastR = -1e9;
    for (const v of tick(x0, x1, lx, Math.max(2, (pw / 60) | 0))) {
      const x = X(v);
      if (x < m.l - 1 || x > m.l + pw + 1) continue;
      ctx.beginPath();
      ctx.moveTo(x, m.t + ph);
      ctx.lineTo(x, m.t + ph + 3);
      ctx.stroke();
      const s = E.fmtTick(v),
        tw = ctx.measureText(s).width;
      if (x - tw / 2 < lastR + 4) continue;
      ctx.fillText(s, x, m.t + ph + 4);
      lastR = x + tw / 2;
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    let lastY = 1e9;
    for (const v of tick(y0, y1, ly, Math.max(2, (ph / 30) | 0))) {
      const y = Y(v);
      if (y < m.t - 1 || y > m.t + ph + 1) continue;
      ctx.beginPath();
      ctx.moveTo(m.l - 3, y);
      ctx.lineTo(m.l, y);
      ctx.stroke();
      if (Math.abs(lastY - y) < 10) continue;
      ctx.fillText(R.clipText(ctx, E.fmtTick(v), m.l - 7 - (uyl ? 11 : 0)), m.l - 5, y);
      lastY = y;
    }
    if (uxl) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(uxl, m.l + pw / 2, H - 2);
    } else if (opt.xl) {
      ctx.textAlign = 'right';
      // in the row of numbers when the last one leaves room, clear of the curves; else inside the corner
      const below = lastR + 6 + ctx.measureText(opt.xl).width < m.l + pw;
      ctx.textBaseline = below ? 'top' : 'bottom';
      ctx.fillText(opt.xl, m.l + pw - (below ? 0 : 2), m.t + ph + (below ? 4 : -2));
    }
    if (uyl) {
      ctx.save();
      ctx.translate(9, m.t + ph / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(uyl, 0, 0);
      ctx.restore();
    } else if (opt.yl) {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(opt.yl, m.l + 3, m.t + 2);
    }
    if (ttl) {
      ctx.font = R.font(9.5, 700);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(R.clipText(ctx, ttl, W - 16), W / 2, 3);
    }
    ctx.restore();
    return clipTo();
  };
  R.DASH = [[], [6, 3], [1.5, 2.5], [8, 3, 1.5, 3], [3, 3], [12, 4]];
  // colour series (Okabe–Ito, colour-blind safe). Dashes are kept so a B&W print still separates the lines.
  R.SER = ['#0072B2', '#D55E00', '#009E73', '#CC79A7', '#E69F00', '#56B4E9', '#7a5c00', '#444444'];
  // graphs are in colour unless switched off; other nodes only when asked
  R.colorOn = n => !!n && (n.vp && 'color' in n.vp ? !!n.vp.color : n.type === 'graph');
  // colours the reader chose for single lines: node → {series: '#rrggbb'}
  const tint = new WeakMap();
  R.setTint = (n, map) => tint.set(n, map);
  R.serCol = (n, i) => (!R.colorOn(n) ? '#000000' : (tint.get(n) || {})[i] || R.SER[i % R.SER.length]);
  // style series i of the node being drawn: dash always, colour when the viewport asks for it
  R.serie = (ctx, i, n = R.cur) => {
    R._si = i;
    ctx.setLineDash(R.DASH[i % R.DASH.length]);
    ctx.strokeStyle = n ? R.serCol(n, i) : '#000';
  };
  // sequential ramp for ordered families (sweeps): light → dark grey, or dark blue → orange in colour, even steps to the eye
  const blend = (S, f, a) => {
    const q = Math.max(0, Math.min(1, f)) * (S.length - 1),
      i = Math.min(S.length - 2, Math.floor(q)),
      c = S[i].map((v, k) => Math.round(v + (S[i + 1][k] - v) * (q - i)));
    return `rgba(${c},${a})`;
  };
  R.ramp = (f, n = R.cur, a = 1) =>
    R.colorOn(n)
      ? blend([[13, 8, 135], [126, 3, 168], [204, 71, 120], [240, 135, 60]], f, a) // prettier-ignore
      : `rgba(0,0,0,${(0.18 + 0.82 * f).toFixed(2)})`;
  // one hue, light → dark: the cells of a matrix
  R.shade = (f, n = R.cur) =>
    blend(R.colorOn(n) ? [[240, 246, 251], [107, 174, 214], [8, 69, 148]] : [[250, 250, 250], [0, 0, 0]], f, 1); // prettier-ignore
  // legend box; position from n.vp.leg (tr, tl, br, bl, off), or the corner that hides the least of the curves
  const legAt = new WeakMap();
  // skip = a corner that is already taken; at = where the last choice is remembered
  const corner = (n, T, def, A, w, hh, skip, at0 = legAt) => {
    if (!T || !T.c.length || !T.X) return def;
    const cost = { tr: 0, tl: 0, br: 0, bl: 0 },
      xl = A.m.l + 4 + w,
      xr = A.m.l + A.pw - 4 - w,
      yt = A.m.t + 4 + hh,
      yb = A.m.t + A.ph - 4 - hh;
    for (const c of T.c) {
      const s = Math.max(1, (c.xs.length / 300) | 0);
      let k = 0,
        hit = { tr: 0, tl: 0, br: 0, bl: 0 };
      for (let i = 0; i < c.xs.length; i += s, k++) {
        const x = T.X(c.xs[i]),
          y = T.Y(c.ys[i]);
        if (!(y >= A.m.t && y <= A.m.t + A.ph)) continue;
        const v = y <= yt ? 't' : y >= yb ? 'b' : '';
        if (!v) continue;
        if (x <= xl) hit[v + 'l']++;
        if (x >= xr) hit[v + 'r']++;
      }
      for (const q in cost) cost[q] += hit[q] / Math.max(1, k);
    }
    // stay put while the plot moves, unless another corner is clearly freer
    let at = at0.get(n) || def;
    if (skip) cost[skip] = Infinity;
    for (const q in cost) if (cost[q] < cost[at] - 0.03) at = q;
    at0.set(n, at);
    return at;
  };
  // top left of a w × hh box in the freest corner the legend left over
  const boxAt = new WeakMap();
  R.boxAt = (A, w, hh, n = R.cur, def = 'bl') => {
    const T = R.trCache.get(n),
      pos = corner(n, T, def, A, w, hh, T && T.leg, boxAt);
    return [pos[1] === 'r' ? A.m.l + A.pw - 4 - w : A.m.l + 4, pos[0] === 't' ? A.m.t + 4 : A.m.t + A.ph - 4 - hh];
  };
  // the sample beside a legend name: a line, or a dot for measured data
  R.legKey = (ctx, s, i, x, y, n) => {
    ctx.save();
    R.serie(ctx, i, n);
    if (s.dash) ctx.setLineDash(s.dash);
    if (s.c) ctx.strokeStyle = s.c;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (s.dot) {
      ctx.setLineDash([]);
      ctx.fillStyle = s.hollow ? '#fff' : ctx.strokeStyle;
      if (!s.hollow) ctx.strokeStyle = '#fff';
      ctx.lineWidth = s.hollow ? 1.4 : 1;
      ctx.arc(x + 10, y, 3.2, 0, 7);
      ctx.fill();
    } else {
      ctx.moveTo(x, y);
      ctx.lineTo(x + 20, y);
    }
    ctx.stroke();
    ctx.restore();
  };
  R.legend = (ctx, items, A, n = R.cur, def = 'tr') => {
    const T = n && R.trCache.get(n);
    if (T) items.forEach((s, i) => (T.names[s.i ?? i] = s.name));
    const set = n && n.vp && n.vp.leg;
    if (set === 'off' || !items.length) return;
    // a figure lists its lines above the plot, clear of the curves, unless a corner was chosen
    if (R.fig && !set) {
      items.forEach((s, i) => {
        if (!R.fig.items.some(q => q.name === s.name)) R.fig.items.push({ ...s, i: s.i ?? i });
      });
      return;
    }
    ctx.save();
    ctx.font = R.font(8);
    // an item with tex, a tree from E.mathset, is drawn as typeset maths
    const box = items.map(s => (s.tex ? E.mathset.box(ctx, s.tex, 10) : null)),
      wide = box.map(b => b && b.w > Math.max(60, A.pw * 0.6)), // too long: clipped text instead
      tall = items.map((s, i) => (box[i] && !wide[i] ? Math.max(11, box[i].up + box[i].dn + 2) : 11)),
      top = tall.map((_, i) => tall.slice(0, i).reduce((a, b) => a + b, 2));
    const w = Math.max(...items.map((s, i) => (box[i] && !wide[i] ? box[i].w : ctx.measureText(s.name).width))) + 34,
      hh = tall.reduce((a, b) => a + b, 4),
      pos = set || corner(n, T, def, A, w, hh);
    if (T) T.leg = pos;
    const x = pos[1] === 'r' ? A.m.l + A.pw - 4 - w : A.m.l + 4,
      y = pos[0] === 't' ? A.m.t + 4 : A.m.t + A.ph - 4 - hh;
    ctx.fillStyle = '#fff';
    ctx.fillRect(x, y, w, hh);
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(x, y, w, hh);
    items.forEach((s, i) => {
      const mid = y + top[i] + tall[i] / 2;
      R.legKey(ctx, s, s.i ?? i, x + 4, mid, n);
      const b = box[i];
      if (b && !wide[i]) E.mathset.draw(ctx, b, x + 28, mid + (b.up - b.dn) / 2);
      else R.text(ctx, s.name, x + 28, mid + 3, 8);
    });
    ctx.restore();
  };
  R.range = (arrs, pad = 0.06) => {
    let lo = Infinity,
      hi = -Infinity;
    for (const a of arrs)
      for (const v of a)
        if (Number.isFinite(v)) {
          if (v < lo) lo = v;
          if (v > hi) hi = v;
        }
    if (!Number.isFinite(lo)) return [0, 1];
    if (hi - lo < 1e-12) {
      const d = Math.abs(lo) * 0.1 || 1;
      lo -= d;
      hi += d;
    }
    const d = (hi - lo) * pad;
    return [lo - d, hi + d];
  };
  // range of a log axis: positive values only, padded in decades, at most `dec` decades deep
  R.logRange = (arrs, dec = 10) => {
    const r = R.range(
      arrs.map(a => Array.from(a, v => (v > 0 && Number.isFinite(v) ? Math.log10(v) : NaN))),
      0
    );
    if (r[0] === 0 && r[1] === 1 && !arrs.some(a => a.some(v => v > 0))) return [1e-3, 1];
    const hi = r[1],
      lo = Math.max(r[0], hi - dec),
      d = Math.max(0.05, (hi - lo) * 0.04);
    return [Math.pow(10, lo - d), Math.pow(10, hi + d)];
  };
  R.trace = (n, o) => {
    const T = n && R.trCache.get(n);
    if (T && T.c.length < 40) T.c.push(o);
  };
  R.tracePoi = (n, poi) => {
    const T = R.trCache.get(n);
    if (T) T.poi = poi;
  };
  // hover read-out at body coordinates (mx, my): a special point if one is near, else the nearest curve;
  // curves that share an ordered x (time series) are read together at the pointer's x
  R.drawTrace = (ctx, n, mx, my) => {
    const T = R.trCache.get(n),
      A = R.axCache.get(n);
    if (!T || !A || A.nf || !(T.c.length || T.poi.length)) return;
    if (mx < A.m.l || my < A.m.t || mx > A.m.l + A.pw || my > A.m.t + A.ph) return;
    const f = v => (Number.isFinite(v) ? String(+v.toPrecision(5)) : '–'),
      lab = (E.type(n).axes && E.type(n).axes(n)) || [];
    let rows = null,
      px = 0,
      py = 0,
      line = false;
    let best = 11;
    for (const p of T.poi) {
      const d = Math.hypot(T.X(p.x) - mx, T.Y(p.y) - my);
      if (d < best) {
        best = d;
        px = T.X(p.x);
        py = T.Y(p.y);
        rows = [p.kind + '  (' + f(p.x) + ', ' + f(p.y) + ')', p.of];
      }
    }
    if (!rows) {
      const ord = c => {
        if (c.loose || c.xs.length < 2) return false;
        if (c.ord === undefined) {
          c.ord = true;
          for (let i = 1, s = Math.max(1, c.xs.length >> 9); i < c.xs.length; i += s)
            if (!(c.xs[i] >= c.xs[i - 1])) return (c.ord = false);
        }
        return c.ord;
      };
      let hit = null;
      best = 1e9;
      const read = [];
      for (const c of T.c) {
        if (ord(c)) {
          // binary search, then linear between samples
          let lo = 0,
            hi = c.xs.length - 1;
          while (hi - lo > 1) {
            const m = (lo + hi) >> 1;
            T.X(c.xs[m]) <= mx ? (lo = m) : (hi = m);
          }
          const a = T.X(c.xs[lo]),
            b = T.X(c.xs[hi]);
          if (mx < a - 3 || mx > b + 3) continue;
          const u = b > a ? Math.max(0, Math.min(1, (mx - a) / (b - a))) : 0,
            x = c.xs[lo] + u * (c.xs[hi] - c.xs[lo]),
            y = c.ys[lo] + u * (c.ys[hi] - c.ys[lo]);
          if (!Number.isFinite(y)) continue;
          read.push([c, y]);
          const d = Math.abs(T.Y(y) - my);
          if (d < best) {
            best = d;
            hit = { c, x, y };
          }
        } else {
          for (let i = 0, s = Math.max(1, Math.floor(c.xs.length / 4000)); i < c.xs.length; i += s) {
            const d = Math.hypot(T.X(c.xs[i]) - mx, T.Y(c.ys[i]) - my);
            if (d < best && d < 26) {
              best = d;
              hit = { c, x: c.xs[i], y: c.ys[i] };
            }
          }
        }
      }
      if (!hit) return;
      px = T.X(hit.x);
      py = T.Y(hit.y);
      line = ord(hit.c);
      if (E.kind(n) === 'plot' && read.length > 1)
        rows = [
          (lab[0] || 'x') + ' = ' + f(hit.x),
          ...read.slice(0, 9).map(([c, y]) => (T.names[c.i] || 'series') + ' = ' + f(y))
        ];
      else {
        rows = [`(${f(hit.x)}, ${f(hit.y)})`];
        if (T.names[hit.c.i]) rows.push(T.names[hit.c.i]);
      }
    }
    ctx.save();
    ctx.translate(n.x, n.y + R.TB);
    ctx.save();
    ctx.beginPath();
    ctx.rect(A.m.l, A.m.t, A.pw, A.ph);
    ctx.clip();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    if (line) {
      ctx.moveTo(px, A.m.t);
      ctx.lineTo(px, A.m.t + A.ph);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(px, py, 3.4, 0, 7);
    ctx.fillStyle = '#111';
    ctx.fill();
    ctx.restore();
    ctx.font = R.font(9, 600);
    rows = rows.map(s => R.clipText(ctx, s, 230));
    const tw = Math.max(...rows.map(s => ctx.measureText(s).width)) + 12,
      th = rows.length * 12 + 6;
    let x = px + 10,
      y = Math.max(0, Math.min(py - th - 6, A.m.t + A.ph - th));
    if (x + tw > n.w) x = px - tw - 10;
    ctx.fillStyle = 'rgba(17,17,17,0.92)';
    rrect(ctx, x, y, tw, th, 4);
    ctx.fill();
    rows.forEach((s, i) => R.text(ctx, s, x + 6, y + 12.5 + i * 12, 9, { c: '#fff', w: i ? 400 : 600 }));
    ctx.restore();
  };
  R.poly = (ctx, xs, ys, X, Y) => {
    if (R.cur && xs.length > 1) {
      const T = R.trCache.get(R.cur);
      if (T && T.X === X && T.c.length < 40) T.c.push({ i: R._si, xs, ys });
    }
    ctx.beginPath();
    let pen = false;
    for (let i = 0; i < xs.length; i++) {
      const x = X(xs[i]),
        y = Y(ys[i]);
      if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(y) > 1e6) {
        pen = false;
        continue;
      }
      pen ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      pen = true;
    }
    ctx.stroke();
  };
  R.spark = (ctx, ys, x, y, w, h) => {
    if (!ys || ys.length < 2) return;
    const [lo, hi] = R.range([ys], 0);
    ctx.save();
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#000';
    ctx.beginPath();
    const n = ys.length,
      s = Math.max(1, (n / w) | 0);
    for (let i = 0; i < n; i += s) {
      const px = x + (i / (n - 1)) * w,
        py = y + h - ((ys[i] - lo) / (hi - lo || 1)) * h;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.stroke();
    ctx.restore();
  };
  // marching squares contour of grid g (gx*gy) at lvl, mapped to pixels via fx, fy.
  // The cell pieces are joined into whole lines, so a dash runs along the curve
  R.contour = (ctx, g, gx, gy, lvl, fx, fy) => {
    const at = new Map(), // grid edge → [x, y]
      nb = new Map(); // grid edge → the edges it is joined to
    const join = (p, q) => {
      nb.has(p) ? nb.get(p).push(q) : nb.set(p, [q]);
      nb.has(q) ? nb.get(q).push(p) : nb.set(q, [p]);
    };
    for (let j = 0; j < gy - 1; j++)
      for (let i = 0; i < gx - 1; i++) {
        const k = j * gx + i,
          a = g[k] - lvl,
          b = g[k + 1] - lvl,
          c = g[k + gx + 1] - lvl,
          d = g[k + gx] - lvl;
        const ps = [];
        const e = (v0, v1, x0, y0, x1, y1, key) => {
          if (v0 > 0 !== v1 > 0 && Number.isFinite(v0) && Number.isFinite(v1)) {
            const t = v0 / (v0 - v1);
            at.set(key, [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
            ps.push(key);
          }
        };
        e(a, b, i, j, i + 1, j, 2 * k);
        e(b, c, i + 1, j, i + 1, j + 1, 2 * (k + 1) + 1);
        e(d, c, i, j + 1, i + 1, j + 1, 2 * (k + gx));
        e(a, d, i, j, i, j + 1, 2 * k + 1);
        for (let q = 0; q + 1 < ps.length; q += 2) join(ps[q], ps[q + 1]);
      }
    const done = new Set();
    ctx.beginPath();
    const walk = k0 => {
      let k = k0,
        p = at.get(k);
      ctx.moveTo(fx(p[0]), fy(p[1]));
      done.add(k);
      for (;;) {
        const nx = nb.get(k).find(q => !done.has(q));
        if (nx === undefined) break;
        k = nx;
        done.add(k);
        p = at.get(k);
        ctx.lineTo(fx(p[0]), fy(p[1]));
      }
      if (k !== k0 && nb.get(k).length > 1 && nb.get(k).includes(k0)) ctx.closePath();
    };
    for (const [k, l] of nb) if (l.length === 1 && !done.has(k)) walk(k);
    for (const k of nb.keys()) if (!done.has(k)) walk(k);
    ctx.stroke();
  };

  // ---------- scene ----------
  R.drawScene = (ctx, opt = {}) => {
    const doc = E.doc,
      ex = !!opt.export,
      only = opt.only; // only: Set of node ids
    const vis = n => !only || only.has(n.id);
    // cull: skip nodes wholly outside the viewport (world coords, with a margin for ports, labels and errors)
    const vr = opt.view,
      inView = n => !vr || (n.x + n.w > vr.x0 - 60 && n.x < vr.x1 + 60 && n.y + n.h > vr.y0 - 40 && n.y < vr.y1 + 40);
    // hovering a node fades the links that do not touch it, so its own links read through a tangle
    const hv = !ex && opt.hover,
      touches = l => l.from === hv || l.to === hv,
      fadeL = hv && doc.links.some(touches);
    for (const n of doc.nodes)
      if (n.type === 'frame' && vis(n)) R.drawNode(ctx, n, { sel: !ex && E.sel.has(n.id), export: ex });
    // pipes
    for (const f of doc.nodes)
      if (f.type === 'flow' && vis(f)) {
        R.drawPipe(ctx, f, 'from', f.props.from);
        R.drawPipe(ctx, f, 'to', f.props.to);
      }
    // implicit equation links
    if (doc.sim.implicit !== false)
      for (const l of E.loops.implicit || []) {
        if (vis(E.byId(l.from) || {}) && vis(E.byId(l.to) || {})) R.drawLink(ctx, l, { implicit: true });
      }
    const hiE = E.loops.hiEdges || new Set();
    for (const l of doc.links) {
      const a = E.byId(l.from),
        b = E.byId(l.to);
      if (!a || !b || !vis(a) || !vis(b)) continue;
      if (
        (vr && Math.max(a.x + a.w, b.x + b.w) < vr.x0 - 60) ||
        (vr && Math.min(a.x, b.x) > vr.x1 + 60) ||
        (vr && Math.max(a.y + a.h, b.y + b.h) < vr.y0 - 40) ||
        (vr && Math.min(a.y, b.y) > vr.y1 + 40)
      )
        continue;
      const fade = fadeL && !touches(l) && E.selLink !== l.id;
      if (fade) {
        ctx.save();
        ctx.globalAlpha *= 0.22;
      }
      R.drawLink(ctx, l, { sel: !ex && E.selLink === l.id, hi: hiE.has(l.from + '>' + l.to), export: ex });
      if (fade) ctx.restore();
    }
    for (const n of doc.nodes)
      if (n.type !== 'frame' && vis(n) && inView(n))
        R.drawNode(ctx, n, {
          sel: !ex && E.sel.has(n.id),
          hover: !ex && opt.hover === n.id,
          hoverPlay: !ex && opt.hoverPlay === n.id,
          export: ex
        });
    if (doc.sim.loopLabels !== false) E.loops.drawLabels(ctx, vis);
    E.signals.draw(ctx);
  };
  R.bounds = nodes => {
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity;
    for (const n of nodes) {
      x0 = Math.min(x0, n.x);
      y0 = Math.min(y0, n.y);
      x1 = Math.max(x1, n.x + n.w);
      y1 = Math.max(y1, n.y + n.h + (E.rt.get(n.id)?.err ? 16 : 0));
    }
    for (const f of nodes.filter(n => n.type === 'flow')) {
      x0 = Math.min(x0, f.x - 90);
      x1 = Math.max(x1, f.x + f.w + 90);
    }
    return Number.isFinite(x0) ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : { x: 0, y: 0, w: 400, h: 300 };
  };
  // the box around nodes and the wires between them: a wire that loops back runs outside its nodes
  R.drawnBounds = nodes => {
    const b = R.bounds(nodes),
      ids = new Set(nodes.map(n => n.id));
    let x0 = b.x,
      y0 = b.y,
      x1 = b.x + b.w,
      y1 = b.y + b.h;
    const imp = E.doc.sim.implicit !== false ? E.loops.implicit || [] : [];
    for (const l of E.doc.links.concat(imp)) {
      const g = ids.has(l.from) && ids.has(l.to) && R.linkGeom(l);
      if (!g) continue;
      for (let i = 0; i <= 24; i++) {
        const [x, y] = g.at(g.t0 + ((g.t1 - g.t0) * i) / 24);
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
    }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  };
  // settle-then-freeze auto range: grows at once (with headroom), shrinks only after the data
  // has used under 40% of the span for ~90 frames, so live views stop breathing on every frame
  R.settle = (rt, key, r, log) => {
    if (!r || !(r[1] >= r[0])) return r;
    const f = log ? v => Math.log10(Math.max(v, 1e-300)) : v => v,
      g = log ? v => Math.pow(10, v) : v => v;
    const a = f(r[0]),
      b = f(r[1]),
      S = rt._settle || (rt._settle = {}),
      o = S[key];
    if (!o) {
      S[key] = { lo: a, hi: b, n: 0 };
      return r;
    }
    const pad = (b - a || Math.abs(a) || 1) * 0.06;
    if (a < o.lo) o.lo = a - pad;
    if (b > o.hi) o.hi = b + pad;
    const used = (b - a) / (o.hi - o.lo || 1);
    if (used < 0.4) {
      if (++o.n > 90 || used < 0.02) {
        o.lo = a;
        o.hi = b;
        o.n = 0;
      }
    } else o.n = 0;
    return [g(o.lo), g(o.hi)];
  };
})();
