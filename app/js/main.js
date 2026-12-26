// EDDY main: camera, loop, pointer + keyboard. Everything lives in this tab.
'use strict';
(() => {
  const R = E.R,
    cv = document.getElementById('cv'),
    ctx = cv.getContext('2d');
  const view = (E.view = { ctx, W: 0, H: 0, dpr: 1, hover: null, mouse: [0, 0] });
  E.cam = E.cam || { x: 0, y: 0, z: 1 };

  // ---------- camera ----------
  let lastL = null,
    lastT = null;
  const resize = () => {
    const r = cv.parentElement.getBoundingClientRect(),
      dpr = devicePixelRatio || 1;
    // keep nodes still on screen while the side bar slides
    if (lastL !== null && E.cam) {
      E.cam.x -= (r.left - lastL) / E.cam.z;
      E.cam.y -= (r.top - lastT) / E.cam.z;
    }
    lastL = r.left;
    lastT = r.top;
    const bw = Math.round(r.width * dpr),
      bh = Math.round(r.height * dpr),
      same = cv.width === bw && cv.height === bh && view.dpr === dpr;
    view.dpr = dpr;
    view.W = r.width;
    view.H = r.height;
    if (!same) {
      cv.width = bw;
      cv.height = bh;
      cv.style.width = r.width + 'px';
      cv.style.height = r.height + 'px';
      if (!view.dither) {
        R.initDither(ctx);
        view.dither = 1;
      }
    }
    if (view.ready) paint(performance.now());
  };
  const toWorld = (sx, sy) => [E.cam.x + sx / E.cam.z, E.cam.y + sy / E.cam.z];
  view.toWorld = toWorld;
  view.toScreen = (x, y) => [(x - E.cam.x) * E.cam.z, (y - E.cam.y) * E.cam.z];
  view.center = () => toWorld(view.W / 2, view.H / 2);
  const zoomAt = (view.zoomAt = (sx, sy, f) => {
    const [wx, wy] = toWorld(sx, sy);
    E.cam.z = Math.max(0.15, Math.min(4, E.cam.z * f));
    E.cam.x = wx - sx / E.cam.z;
    E.cam.y = wy - sy / E.cam.z;
  });
  view.fit = nodes => {
    nodes = nodes || E.doc.nodes;
    if (!nodes.length) {
      E.cam = { x: -view.W / 2, y: -view.H / 2, z: 1 };
      return;
    }
    const b = R.drawnBounds(nodes),
      pad = Math.max(40, Math.min(90, Math.min(view.W, view.H) * 0.07));
    let z = Math.max(0.2, Math.min(1.5, Math.min(view.W / (b.w + pad * 2), view.H / (b.h + pad * 2))));
    // a small model should be readable: never shrink a few nodes below 100% if they fit at 100% with a thin margin
    if (nodes.length <= 8 && z < 1 && b.w + 64 <= view.W && b.h + 64 <= view.H) z = 1;
    E.cam = { z, x: b.x + b.w / 2 - view.W / 2 / z, y: b.y + b.h / 2 - view.H / 2 / z };
  };
  // pan just enough to bring a node on screen
  view.reveal = n => {
    if (!n) return;
    const z = E.cam.z,
      W = view.W / z,
      H = view.H / z,
      p = 24 / z;
    if (n.x < E.cam.x || n.x + n.w > E.cam.x + W) E.cam.x = n.w > W ? n.x - p : n.x + n.w / 2 - W / 2;
    if (n.y < E.cam.y || n.y + n.h > E.cam.y + H) E.cam.y = n.h > H ? n.y - p : n.y + n.h / 2 - H / 2;
  };
  view.inFrame = f =>
    E.doc.nodes
      .filter(
        n =>
          n !== f && n.type !== 'frame' && n.x >= f.x && n.y >= f.y && n.x + n.w <= f.x + f.w && n.y + n.h <= f.y + f.h
      )
      .map(n => n.id);
  view.frameSel = () => {
    const nodes = [...E.sel].map(E.byId).filter(n => n && n.type !== 'frame');
    if (!nodes.length) return E.ui.toast('select nodes to frame');
    const b = R.bounds(nodes),
      k = E.doc.nodes.filter(n => n.type === 'frame').length + 1;
    const f = E.addNode('frame', b.x - 24, b.y - 44, { fig: 'FIG ' + k, title: E.doc.title });
    f.w = b.w + 48;
    f.h = b.h + 80;
    E.doc.nodes.splice(E.doc.nodes.indexOf(f), 1);
    E.doc.nodes.unshift(f);
    E.sel.clear();
    E.sel.add(f.id);
    E.touch();
    E.commit();
    E.ui.refresh();
  };
  view.duplicate = () => {
    if (!E.sel.size) return;
    const d = JSON.parse(JSON.stringify(E.io.selJSON()));
    for (const n of d.nodes) {
      n.x += 30;
      n.y += 30;
    }
    const c = view.center();
    const b = R.bounds(d.nodes); // merge recenters; offset back to near originals
    E.io.merge(d);
    const added = [...E.sel].map(E.byId);
    const nb = R.bounds(added);
    for (const n of added) {
      n.x += b.x - nb.x;
      n.y += b.y - nb.y;
    }
    E.touch();
    void c;
  };
  // the rest of the run in slices, so the page stays live and the graphs grow as it goes
  view.runToEnd = () => {
    const sim = E.doc.sim,
      doc = E.doc;
    if (!(sim.T > 0)) return E.ui.toast('set a stop time first');
    if (E.sd.t >= sim.T - sim.dt / 2) view.resetAll();
    E.setAllRunning(true);
    const t0 = performance.now();
    const slice = () => {
      const a = performance.now();
      while (performance.now() - a < 30 && E.doc === doc && !sim.sdPaused) E.simStep(1 / 30);
      if (E.doc !== doc) return;
      if (!sim.sdPaused) return void setTimeout(slice);
      E.setAllRunning(false);
      E.ui.refresh();
      if (E.sd.t >= sim.T - sim.dt)
        E.ui.toast(`ran to t = ${E.fmt(E.sd.t)} in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
    };
    E.sd.compile();
    if (!E.sd.nodes.length && !E.sd.cells.length) return E.ui.toast('nothing here runs on the model clock');
    slice();
  };
  view.resetAll = () => {
    E.sd.restart();
    for (const n of E.doc.nodes) if (!E.sd.isEl(n)) E.resetNode(n);
    E.signals.list = [];
    E.ui.toast('reset to t = 0');
  };

  // ---------- hit tests ----------
  const frameHead = (f, x, y) => x >= f.x && x <= f.x + f.w && y >= f.y && y <= f.y + 20;
  const frameEdge = (f, x, y) => R.inside(f, x, y, 4) && !R.inside(f, x, y, -5);
  const hitNode = (x, y) => {
    const ns = E.doc.nodes;
    for (let i = ns.length - 1; i >= 0; i--) {
      const n = ns[i];
      if (n.type !== 'frame' && R.inside(n, x, y)) return n;
    }
    for (let i = ns.length - 1; i >= 0; i--) {
      const n = ns[i];
      if (
        n.type === 'frame' &&
        (frameHead(n, x, y) || frameEdge(n, x, y) || (E.sel.has(n.id) && R.inside(n, x, y) && hitResize(n, x, y)))
      )
        return n;
    }
    return null;
  };
  const hitResize = (n, x, y) =>
    !E.type(n).fixedSize && x >= n.x + n.w - 8 && x <= n.x + n.w + 8 && y >= n.y + n.h - 8 && y <= n.y + n.h + 8;
  const hitHandle = (n, x, y) => {
    const t = E.type(n);
    if (t.sink || t.noLinks) return false;
    const [px, py] = R.outPort(n);
    return Math.hypot(x - px, y - py) < 9;
  };
  const hitPlay = (n, x, y) =>
    E.animated(n) && !E.type(n).bare && x >= n.x + n.w - 22 && x <= n.x + n.w && y >= n.y && y <= n.y + R.TB;
  const hitLink = (x, y) => {
    let best = null,
      bd = 6 / E.cam.z;
    for (const l of E.doc.links) {
      if (!E.byId(l.from) || !E.byId(l.to)) continue;
      const d = R.linkDist(l, x, y);
      if (d < bd) {
        bd = d;
        best = l;
      }
    }
    return best;
  };

  // ---------- pointer ----------
  let drag = null; // {mode, ...}
  const mods = e => {
    E.ui.mods.alt = e.altKey;
    E.ui.mods.shift = e.shiftKey;
    E.ui.mods.meta = e.metaKey || e.ctrlKey;
  };
  // ⌥ wheel / ⌥ drag inside a plot edits that node's viewport limits
  const plotAt = (x, y) => {
    for (const n of [...E.doc.nodes].reverse()) {
      const A = R.axCache.get(n);
      if (!A || A.nf) continue;
      const px = x - n.x - A.m.l,
        py = y - n.y - R.TB - A.m.t;
      if (px >= 0 && py >= 0 && px <= A.pw && py <= A.ph && x <= n.x + n.w && y <= n.y + n.h)
        return { n, A, u: px / A.pw, v: 1 - py / A.ph };
    }
    return null;
  };
  const fw = (v, lg) => (lg ? Math.log10(Math.max(v, 1e-300)) : v),
    bw = (v, lg) => (lg ? Math.pow(10, v) : v);
  const fmtLim = (a, b) => +a.toPrecision(5) + ',' + +b.toPrecision(5);
  const setLims = (n, xr, yr) => {
    n.vp = Object.assign({}, n.vp, { xlim: fmtLim(xr[0], xr[1]), ylim: fmtLim(yr[0], yr[1]) });
    E.touch();
  };
  const zoomPlot = (P, f, xOnly) => {
    const { A, u, v } = P,
      zx = r => {
        const a = fw(r[0], A.lx),
          b = fw(r[1], A.lx),
          c = a + u * (b - a);
        return [bw(c + (a - c) * f, A.lx), bw(c + (b - c) * f, A.lx)];
      };
    const zy = r => {
      const a = fw(r[0], A.ly),
        b = fw(r[1], A.ly),
        c = a + v * (b - a);
      return [bw(c + (a - c) * f, A.ly), bw(c + (b - c) * f, A.ly)];
    };
    setLims(P.n, zx(A.xr), xOnly ? A.yr : zy(A.yr));
  };
  // ---------- fingers: two pinch and pan, one tap on a node opens a bar of actions beside it ----------
  const fingers = new Map(); // pointerId -> [sx, sy]
  const span = () => {
    const [a, b] = [...fingers.values()];
    return { d: Math.max(12, Math.hypot(a[0] - b[0], a[1] - b[1])), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 };
  };
  // the first finger may have begun a drag: put that back before the pinch takes over
  const startPinch = () => {
    const d = drag;
    if (d?.mode === 'move') for (const [m, x0, y0] of d.start) ((m.x = x0), (m.y = y0));
    else if (d?.mode === 'resize') ((d.n.w = d.w), (d.n.h = d.h));
    else if (d?.mode === 'vpan') setLims(d.P.n, d.xr, d.yr);
    else if (d?.mode === 'body') {
      E.type(d.n).release?.(d.n);
      E.commit();
    }
    view.hover = null;
    drag = { mode: 'pinch', ...span() };
  };
  const pinch = () => {
    const s = span();
    E.cam.x -= (s.x - drag.x) / E.cam.z;
    E.cam.y -= (s.y - drag.y) / E.cam.z;
    zoomAt(s.x, s.y, s.d / drag.d);
    Object.assign(drag, s);
  };
  const nact = document.getElementById('nact');
  let nactKey = '',
    linkFrom = null;
  const linkTo = n => {
    const from = linkFrom;
    linkFrom = null;
    if (!n || n.id === from || n.type === 'frame' || !E.byId(from)) return;
    if (!E.addLink(from, n.id)) return;
    E.commit();
    E.ui.refresh();
  };
  const placeBar = () => {
    const n = view.touch && E.sel.size === 1 && !view.max && E.byId([...E.sel][0]),
      busy = drag && (drag.mode !== 'move' || drag.moved);
    if (!n || busy) {
      if (!n) linkFrom = null;
      nact.hidden = true;
      return;
    }
    const runs = E.animated(n),
      key = [n.id, runs && E.isRunning(n), linkFrom, document.getElementById('app').className].join();
    if (key !== nactKey) {
      nactKey = key;
      nact.textContent = '';
      const add = (icon, label, fn) => {
        const b = document.createElement('button');
        b.className = 'tb';
        b.setAttribute('aria-label', label);
        b.innerHTML = E.icon(icon, 18);
        b.onclick = fn;
        nact.append(b);
      };
      if (linkFrom) {
        const s = document.createElement('span');
        s.textContent = 'Tap the node to link to';
        nact.append(s);
        add('x', 'Cancel link', () => (linkFrom = null));
      } else {
        const open = E.ui.view === 'inspect' && !document.getElementById('app').classList.contains('noside');
        add('sliders', open ? 'Close settings' : 'Settings', () => {
          E.ui.setView('inspect');
          resize();
          view.reveal(n);
        });
        if (runs)
          add(E.isRunning(n) ? 'pause' : 'play', E.isRunning(n) ? 'Pause' : 'Run', () => {
            E.togglePause(n);
            E.commit();
            E.ui.refresh();
          });
        if (n.type !== 'frame') add('link', 'Link to another node', () => (linkFrom = n.id));
        add('copy', 'Duplicate', () => view.duplicate());
        add('trash', 'Delete', () => {
          E.delNodes([n.id]);
          E.sel.clear();
          E.touch();
          E.commit();
          E.ui.refresh();
        });
      }
    }
    nact.hidden = false;
    const [x, y] = view.toScreen(n.x, n.y),
      w = nact.offsetWidth,
      h = nact.offsetHeight,
      below = y + n.h * E.cam.z + 10,
      top = y - h - 10 >= 6 ? y - h - 10 : below + h <= view.H - 6 ? below : 6;
    nact.style.transform = `translate(${Math.round(Math.max(6, Math.min(view.W - w - 6, x + (n.w * E.cam.z - w) / 2)))}px, ${Math.round(Math.min(top, view.H - h - 6))}px)`;
  };
  cv.addEventListener('pointerdown', e => {
    mods(e);
    E.ui.closeMenu();
    cv.setPointerCapture(e.pointerId);
    const r = cv.getBoundingClientRect(),
      sx = e.clientX - r.left,
      sy = e.clientY - r.top,
      [x, y] = toWorld(sx, sy);
    view.touch = e.pointerType === 'touch';
    if (view.touch) {
      if (fingers.size < 2) fingers.set(e.pointerId, [sx, sy]);
      if (drag?.mode === 'pinch') return;
      if (fingers.size === 2) return startPinch();
      if (linkFrom) return linkTo(hitNode(x, y));
    }
    if (e.button === 1 || (e.button === 0 && view.space)) {
      drag = { mode: 'pan', sx, sy, cx: E.cam.x, cy: E.cam.y };
      return;
    }
    if (e.altKey && e.button === 0) {
      const P = plotAt(x, y);
      if (P) {
        drag = { mode: 'vpan', P, x, y, xr: P.A.xr.slice(), yr: P.A.yr.slice() };
        if (!E.sel.has(P.n.id)) {
          E.sel.clear();
          E.sel.add(P.n.id);
          E.ui.refresh();
        }
        return;
      }
    }
    // output handle of hovered / selected nodes
    for (const n of [...E.doc.nodes].reverse())
      if ((view.hover === n.id || E.sel.has(n.id)) && hitHandle(n, x, y)) {
        drag = { mode: 'link', from: n.id, x, y, sx, sy };
        return;
      }
    const n = hitNode(x, y);
    if (n) {
      E.selLink = null;
      if (E.sel.has(n.id) && hitResize(n, x, y)) {
        drag = { mode: 'resize', n, w: n.w, h: n.h, x, y };
        return;
      }
      const t = E.type(n),
        lx = x - n.x,
        ly = y - n.y;
      if (hitPlay(n, x, y)) {
        E.togglePause(n);
        E.commit();
        if (!E.sel.has(n.id)) {
          E.sel.clear();
          E.sel.add(n.id);
        }
        E.ui.refresh();
        return;
      }
      // a selected graph pans by dragging in its plot, unless the view uses the drag itself
      const claims = t.press && (!t.grabs || t.grabs(n, lx, ly - R.TB)); // grabs: only some places take the drag
      const P = !e.shiftKey && !claims && n.type === 'graph' && E.sel.has(n.id) && ly > R.TB && plotAt(x, y);
      if (P && P.n === n) {
        drag = { mode: 'vpan', P, x, y, xr: P.A.xr.slice(), yr: P.A.yr.slice() };
        return;
      }
      if (!e.shiftKey && claims && (t.bare || ly > R.TB || n.type === 'param')) {
        const res = t.press(n, lx, ly);
        if (res === 'done') {
          E.touch();
          E.commit();
          if (!E.sel.has(n.id)) {
            E.sel.clear();
            E.sel.add(n.id);
            E.ui.refresh();
          } else E.ui.sync();
          return;
        }
        if (res) {
          drag = { mode: 'body', n };
          if (!E.sel.has(n.id)) {
            E.sel.clear();
            E.sel.add(n.id);
            E.ui.refresh();
          }
          return;
        }
      }
      if (e.shiftKey) {
        E.sel.has(n.id) ? E.sel.delete(n.id) : E.sel.add(n.id);
        E.ui.refresh();
        return;
      }
      if (!E.sel.has(n.id)) {
        E.sel.clear();
        E.sel.add(n.id);
        E.ui.refresh();
      }
      const ids = new Set(E.sel);
      for (const id of [...ids]) {
        const m = E.byId(id);
        if (m?.type === 'frame') view.inFrame(m).forEach(i => ids.add(i));
      }
      drag = {
        mode: 'move',
        x,
        y,
        start: [...ids].map(id => {
          const m = E.byId(id);
          return [m, m.x, m.y];
        }),
        moved: false
      };
      return;
    }
    const l = hitLink(x, y);
    if (l) {
      E.sel.clear();
      E.selLink = l.id;
      E.ui.refresh();
      return;
    }
    if (e.shiftKey) {
      drag = { mode: 'marquee', x0: x, y0: y, x, y, keep: new Set(E.sel) };
      return;
    }
    E.sel.clear();
    E.selLink = null;
    E.loops.select(-1);
    E.ui.refresh();
    drag = { mode: 'pan', sx, sy, cx: E.cam.x, cy: E.cam.y };
  });
  cv.addEventListener('pointermove', e => {
    mods(e);
    const r = cv.getBoundingClientRect(),
      sx = e.clientX - r.left,
      sy = e.clientY - r.top,
      [x, y] = toWorld(sx, sy);
    view.mouse = [x, y];
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [sx, sy]);
    if (drag?.mode === 'pinch') {
      if (fingers.size === 2) pinch();
      return;
    }
    if (!drag) {
      const n = hitNode(x, y);
      let hv = n ? n.id : null;
      if (!hv)
        for (const m of E.doc.nodes) if ((view.hover === m.id || E.sel.has(m.id)) && hitHandle(m, x, y)) hv = m.id;
      view.hover = hv;
      const resz = n && E.sel.has(n.id) && hitResize(n, x, y),
        handle = hv && hitHandle(E.byId(hv), x, y);
      view.hoverPlay = n && hitPlay(n, x, y) ? n.id : null;
      cv.style.cursor = view.space
        ? 'grab'
        : resz
          ? 'nwse-resize'
          : handle
            ? 'crosshair'
            : view.hoverPlay
              ? 'pointer'
              : n
                ? n.type === 'frame' || y - n.y < R.TB || E.type(n).bare
                  ? 'move'
                  : 'default'
                : hitLink(x, y)
                  ? 'pointer'
                  : 'default';
      return;
    }
    if (drag.mode === 'vpan') {
      const { A, n } = drag.P,
        dx = (x - drag.x) / A.pw,
        dy = (y - drag.y) / A.ph;
      const sh = (r, d, lg) => {
        const a = fw(r[0], lg),
          b = fw(r[1], lg),
          k = (b - a) * d;
        return [bw(a - k, lg), bw(b - k, lg)];
      };
      setLims(n, sh(drag.xr, dx, A.lx), sh(drag.yr, -dy, A.ly));
      cv.style.cursor = 'grabbing';
      return;
    }
    if (drag.mode === 'pan') {
      E.cam.x = drag.cx - (sx - drag.sx) / E.cam.z;
      E.cam.y = drag.cy - (sy - drag.sy) / E.cam.z;
      cv.style.cursor = 'grabbing';
    } else if (drag.mode === 'move') {
      const dx = x - drag.x,
        dy = y - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 1) drag.moved = true;
      const snap = e.altKey ? 1 : 4;
      for (const [m, x0, y0] of drag.start) {
        m.x = Math.round((x0 + dx) / snap) * snap;
        m.y = Math.round((y0 + dy) / snap) * snap;
      }
    } else if (drag.mode === 'resize') {
      const n = drag.n;
      n.w = Math.max(n.type === 'concept' ? 50 : 90, Math.round(drag.w + x - drag.x));
      n.h = Math.max(n.type === 'concept' ? 50 : 40, Math.round(drag.h + y - drag.y));
      if (n.type === 'concept') n.h = n.w;
    } else if (drag.mode === 'body') {
      const t = E.type(drag.n);
      if (t.drag) {
        t.drag(drag.n, x - drag.n.x, y - drag.n.y);
        E.touch();
        E.ui.sync();
      }
    } else if (drag.mode === 'link') {
      drag.x = x;
      drag.y = y;
      const n = hitNode(x, y);
      view.hover = n ? n.id : null;
    } else if (drag.mode === 'marquee') {
      drag.x = x;
      drag.y = y;
      const x0 = Math.min(drag.x0, x),
        x1 = Math.max(drag.x0, x),
        y0 = Math.min(drag.y0, y),
        y1 = Math.max(drag.y0, y);
      E.sel = new Set(drag.keep);
      for (const n of E.doc.nodes) if (n.x >= x0 && n.x + n.w <= x1 && n.y >= y0 && n.y + n.h <= y1) E.sel.add(n.id);
    }
  });
  const up = e => {
    fingers.delete(e.pointerId);
    if (drag?.mode === 'pinch') {
      // the finger that stays keeps panning
      const [f] = fingers.values();
      if (fingers.size < 2) drag = f ? { mode: 'pan', sx: f[0], sy: f[1], cx: E.cam.x, cy: E.cam.y } : null;
      return;
    }
    if (!drag) return;
    const d = drag;
    drag = null;
    cv.style.cursor = 'default';
    if (d.mode === 'move' && d.moved) E.commit();
    else if (d.mode === 'resize') {
      E.touch();
      E.commit();
    } else if (d.mode === 'vpan') {
      E.commit();
      E.ui.refresh();
    } else if (d.mode === 'body') {
      const t = E.type(d.n);
      if (t.release) t.release(d.n);
      E.commit();
      E.ui.refresh();
    } else if (d.mode === 'marquee') E.ui.refresh();
    else if (d.mode === 'link') {
      const t = hitNode(d.x, d.y),
        r = cv.getBoundingClientRect();
      if (t && t.id !== d.from && t.type !== 'frame') {
        const res = E.addLink(d.from, t.id);
        if (res) {
          E.commit();
          if (res !== 'pipe') {
            E.sel.clear();
            E.selLink = res.id;
          }
          E.ui.refresh();
        }
      } else if (!t) {
        const s = [(d.x - E.cam.x) * E.cam.z + r.left, (d.y - E.cam.y) * E.cam.z + r.top];
        E.ui.quickAdd(s[0], s[1], d.x + 10, d.y, d.from);
      }
    }
  };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  cv.addEventListener('dblclick', e => {
    const r = cv.getBoundingClientRect(),
      [x, y] = toWorld(e.clientX - r.left, e.clientY - r.top);
    const n = hitNode(x, y);
    if (!n || (n.type === 'frame' && !frameHead(n, x, y))) E.ui.quickAdd(e.clientX, e.clientY, x, y);
    else if (n.type === 'graph' && n.vp && (n.vp.xlim || n.vp.ylim) && plotAt(x, y)?.n === n) {
      delete n.vp.xlim;
      delete n.vp.ylim;
      E.touch();
      E.commit();
      E.ui.refresh();
    } else if (y - n.y < R.TB && n.type !== 'frame' && !E.type(n).bare) E.ui.renameInline(n);
    else if (n.type === 'sub' && n.props.of) E.sub.enter(n.props.of);
    else {
      const f = document.querySelector('#insp .row textarea, #insp .row input[type=text]');
      if (f) {
        f.focus();
        f.select?.();
      }
    }
  });
  cv.addEventListener(
    'wheel',
    e => {
      e.preventDefault();
      const r = cv.getBoundingClientRect();
      const at = toWorld(e.clientX - r.left, e.clientY - r.top),
        P = plotAt(at[0], at[1]);
      if (P && (e.altKey || (P.n.type === 'graph' && E.sel.size === 1 && E.sel.has(P.n.id)))) {
        // on a Mac, shift turns a vertical wheel into a horizontal one
        const d = e.shiftKey ? e.deltaY || e.deltaX : e.deltaY;
        {
          zoomPlot(P, Math.exp(d * (e.ctrlKey ? 0.012 : 0.004)), e.shiftKey);
          clearTimeout(view._vpT);
          view._vpT = setTimeout(() => {
            E.commit();
            E.ui.refresh();
          }, 300);
          return;
        }
      }
      if (e.ctrlKey || e.metaKey) zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.01));
      else {
        E.cam.x += e.deltaX / E.cam.z;
        E.cam.y += e.deltaY / E.cam.z;
      }
    },
    { passive: false }
  );
  cv.addEventListener('pointerleave', () => {
    if (!drag) view.hover = null;
  });

  // drop: palette drag, JSON files
  const wrap = cv.parentElement;
  wrap.addEventListener('dragover', e => {
    e.preventDefault();
    wrap.classList.add('drop');
  });
  wrap.addEventListener('dragleave', () => wrap.classList.remove('drop'));
  wrap.addEventListener('drop', e => {
    e.preventDefault();
    wrap.classList.remove('drop');
    const r = cv.getBoundingClientRect(),
      [x, y] = toWorld(e.clientX - r.left, e.clientY - r.top);
    const tn = e.dataTransfer.getData('text/eddy-type');
    if (tn && E.defOf(tn)) {
      const t = E.defOf(tn),
        n = E.addNode(tn, x - t.w / 2, y - t.h / 2);
      E.ui.keepView = true;
      E.sel.clear();
      E.sel.add(n.id);
      E.commit();
      E.ui.refresh();
      return;
    }
    const f = e.dataTransfer.files[0];
    if (!f) return;
    if (/^image\//.test(f.type)) {
      E.imageNode(f, x, y)
        .then(() => E.ui.toast('image added'))
        .catch(() => E.ui.toast('could not read that image'));
      return;
    }
    E.io.readFile(f);
  });

  // paste an image from the clipboard: new image node at the view centre
  addEventListener('paste', e => {
    const a = document.activeElement;
    if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) return;
    const it = [...(e.clipboardData?.items || [])].find(i => i.kind === 'file' && /^image\//.test(i.type));
    if (!it) return;
    e.preventDefault();
    const [x, y] = toWorld(view.W / 2, view.H / 2);
    E.imageNode(it.getAsFile(), x, y).then(() => E.ui.toast('image pasted'));
  });

  // ---------- keyboard ----------
  const typing = () => {
    const a = document.activeElement;
    return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable);
  };
  addEventListener('keydown', e => {
    mods(e);
    if (typing()) {
      if (e.key === 'Escape') document.activeElement.blur();
      return;
    }
    const k = e.key,
      cmd = e.metaKey || e.ctrlKey;
    if (k === '/' && !cmd) {
      e.preventDefault();
      if (E.ui.view !== 'add' || document.getElementById('app').classList.contains('noside')) E.ui.setView('add');
      setTimeout(() => document.querySelector('#pal .filt input')?.focus(), 70);
      return;
    }
    if (k === ' ') {
      e.preventDefault();
      if (!e.repeat) {
        const on = !E.anyRunning();
        E.setAllRunning(on);
        E.ui.toast(on ? 'all running' : 'all paused');
        E.ui.refresh();
      }
      return;
    }
    if (cmd && k.toLowerCase() === 'b') {
      e.preventDefault();
      E.ui.showSide(document.getElementById('app').classList.contains('noside'));
      return;
    }
    if (cmd && k.toLowerCase() === 'k') {
      e.preventDefault();
      E.ui.openCmd();
      return;
    }
    if (cmd && k.toLowerCase() === 'z') {
      e.preventDefault();
      e.shiftKey ? E.redo() : E.undo();
      E.ui.syncHeader();
      return;
    }
    if (cmd && k.toLowerCase() === 'y') {
      e.preventDefault();
      E.redo();
      return;
    }
    if (cmd && k.toLowerCase() === 'd') {
      e.preventDefault();
      view.duplicate();
      return;
    }
    if (cmd && k.toLowerCase() === 'a') {
      e.preventDefault();
      E.doc.nodes.forEach(n => E.sel.add(n.id));
      E.ui.refresh();
      return;
    }
    if (cmd && k.toLowerCase() === 's') {
      e.preventDefault();
      E.io.exportJSON();
      return;
    }
    if (cmd && k.toLowerCase() === 'e') {
      e.preventDefault();
      e.shiftKey ? E.io.pngView() : E.io.pngAuto();
      return;
    }
    if (cmd && k.toLowerCase() === 'o') {
      e.preventDefault();
      document.getElementById('file').click();
      return;
    }
    if (cmd && k.toLowerCase() === 'c' && E.sel.size) {
      E.io.copySel();
      return;
    }
    if (cmd) return;
    if (k === 'Delete' || k === 'Backspace') {
      if (E.selLink) {
        E.doc.links = E.doc.links.filter(l => l.id !== E.selLink);
        E.selLink = null;
      } else if (E.sel.size) {
        E.delNodes([...E.sel]);
        E.sel.clear();
      } else return;
      E.touch();
      E.commit();
      E.ui.refresh();
      e.preventDefault();
      return;
    }
    if (k === 'Escape' && E.trace) {
      E.trace = null;
      E.ui.refresh();
      return;
    }
    if (k === 'Escape' && (view.max || E.solo || view.rec)) {
      if (view.rec) view.recStop();
      else if (view.max) view.maximise(null);
      else {
        E.setSolo(null);
        E.ui.refresh();
      }
      return;
    }
    if (k === 'Escape') {
      E.sel.clear();
      E.selLink = null;
      E.loops.select(-1);
      E.ui.closeMenu();
      E.ui.toggleHelp(false);
      E.ui.refresh();
      return;
    }
    if (E.selLink) {
      const l = E.linkById(E.selLink);
      if (l && (k === '+' || k === '=' || k === '-' || k === 'd' || k === '0')) {
        if (k === 'd') l.delay = !l.delay;
        else l.sign = k === '0' ? '' : k === '-' ? '-' : '+';
        E.touch();
        E.commit();
        E.ui.refresh();
        return;
      }
    }
    if (k === '?') return E.ui.toggleHelp();
    if ((k === ']' || k === '[') && E.doc.nodes.length) {
      // keyboard walk through nodes, in reading order
      const L = [...E.doc.nodes].sort((a, b) => a.y - b.y || a.x - b.x),
        cur = L.findIndex(n => E.sel.has(n.id));
      const n = L[(cur < 0 ? (k === ']' ? 0 : L.length - 1) : cur + (k === ']' ? 1 : -1) + L.length) % L.length];
      E.sel.clear();
      E.sel.add(n.id);
      E.selLink = null;
      const z = E.cam.z,
        r = { x: E.cam.x, y: E.cam.y, w: view.W / z, h: view.H / z };
      if (n.x < r.x || n.y < r.y || n.x + n.w > r.x + r.w || n.y + n.h > r.y + r.h)
        E.cam = { z, x: n.x + n.w / 2 - r.w / 2, y: n.y + n.h / 2 - r.h / 2 };
      e.preventDefault();
      E.ui.refresh();
      return;
    }
    if (k === 'Enter' && E.sel.size && document.activeElement === cv) {
      E.ui.showSide(true);
      const f = document.querySelector('#insp input, #insp select, #insp button');
      if (f) f.focus();
      e.preventDefault();
      return;
    }
    if (k === 'f' || k === 'F') return view.fit(E.sel.size ? [...E.sel].map(E.byId) : null);
    if (k === 'G' || (k === 'g' && E.sel.size)) return view.frameSel();
    if (k === 'R' && e.shiftKey) return view.resetAll();
    if (k === '0') {
      zoomAt(view.W / 2, view.H / 2, 1 / E.cam.z);
      return;
    }
    if (k === '=' || k === '+') return zoomAt(view.W / 2, view.H / 2, 1.2);
    if (k === '-') return zoomAt(view.W / 2, view.H / 2, 1 / 1.2);
    if (k === 'Tab') {
      e.preventDefault();
      const r = cv.getBoundingClientRect(),
        [x, y] = view.mouse;
      E.ui.quickAdd((x - E.cam.x) * E.cam.z + r.left, (y - E.cam.y) * E.cam.z + r.top, x, y);
      return;
    }
    // single-letter add at cursor
    if (k.length === 1 && !e.altKey) {
      const t = [...Object.values(E.types), ...Object.values(E.kinds)].find(t => t.key === k && E.shown(t));
      if (!t) return;
      const [x, y] = view.mouse,
        n = E.addNode(t.name, x - t.w / 2, y - t.h / 2);
      const src = [...E.sel].map(E.byId).find(m => m && !E.type(m).sink && !E.type(m).noLinks);
      if (src && E.sel.size === 1) E.addLink(src.id, n.id);
      E.sel.clear();
      E.sel.add(n.id);
      E.commit();
      E.ui.refresh();
    }
  });
  addEventListener('keyup', mods);

  // paste JSON from clipboard
  addEventListener('paste', e => {
    if (typing()) return;
    const s = e.clipboardData.getData('text');
    if (!s) return;
    try {
      const d = JSON.parse(s);
      if (d.nodes) {
        e.preventDefault();
        E.io.merge(d);
      }
    } catch (er) {}
  });

  // ---------- maximise one node to fill the canvas (its real size changes, so plots render at full resolution) ----------
  view.max = null;
  view.maximise = n => {
    if (view.max) {
      const m = E.byId(view.max.id);
      if (m) Object.assign(m, view.max.box);
      Object.assign(E.cam, view.max.cam);
      view.max = null;
    }
    if (n) {
      view.max = { id: n.id, box: { x: n.x, y: n.y, w: n.w, h: n.h }, cam: { x: E.cam.x, y: E.cam.y, z: E.cam.z } };
      const pad = 24;
      E.cam.z = 1;
      n.w = Math.max(n.w, Math.round(view.W - 2 * pad));
      n.h = Math.max(n.h, Math.round(view.H - 2 * pad - 30));
      E.cam.x = n.x - pad;
      E.cam.y = n.y - pad - 30;
    }
    E.touch();
    E.ui.refresh();
  };
  // ---------- video: one node, or the whole net (mp4 where the browser can encode it, else webm) ----------
  view.rec = null;
  // capture: draw(cx) paints one frame of W x H; secs is the longest it runs
  const capture = ({ n, W, H, secs, name, draw, what }) => {
    const mime =
      typeof MediaRecorder !== 'undefined' &&
      ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(m =>
        MediaRecorder.isTypeSupported(m)
      );
    if (!mime) return E.ui.toast('video recording is not supported in this browser');
    const ext = mime.startsWith('video/mp4') ? 'mp4' : 'webm',
      c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const cx = c.getContext('2d'),
      rec = new MediaRecorder(c.captureStream(30), { mimeType: mime, videoBitsPerSecond: 8e6 }),
      chunks = [];
    rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    // the encoder can also stop by itself: keep what it has and free the button
    rec.onstop = () => {
      if (view.rec && view.rec.rec === rec) view.recStop();
      if (!chunks.length) return E.ui.toast('the video came out empty: try a longer one');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(chunks, { type: mime.split(';')[0] }));
      a.download = name + '.' + ext;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      E.ui.toast('saved ' + a.download);
    };
    const t0 = performance.now();
    let next = 0;
    view.rec = {
      n,
      rec,
      draw() {
        const now = performance.now();
        if (now - t0 > secs * 1000) return view.recStop();
        if (now < next) return;
        next = now + 28; // the video is 30 frames a second, whatever the screen is
        R.still = true;
        try {
          draw(cx);
        } finally {
          R.still = false;
        }
      }
    };
    view.rec.draw();
    rec.start(250);
    E.ui.toast('recording ' + what);
    E.ui.recState();
    E.ui.refresh();
  };
  const scene = (cx, W, H, S, x, y, only) => {
    cx.setTransform(1, 0, 0, 1, 0, 0);
    cx.fillStyle = '#fafafa';
    cx.fillRect(0, 0, W, H);
    cx.setTransform(S, 0, 0, S, -x * S, -y * S);
    R.drawScene(cx, { export: true, live: true, only });
  };
  view.recStart = (n, secs = 12) => {
    if (view.rec) return;
    const S = 2,
      W = Math.round(n.w * S) & ~1,
      H = Math.round(n.h * S) & ~1,
      only = new Set([n.id]);
    capture({
      n,
      W,
      H,
      secs,
      name: 'eddy_' + E.ident(E.nameOf(n) || n.type),
      what: secs + ' s of ' + E.nameOf(n),
      draw: cx => scene(cx, W, H, S, n.x, n.y, only)
    });
  };
  // the whole net, in the theme on screen, until the button is pressed again
  view.recNet = () => {
    if (view.rec) return view.recStop();
    if (!E.doc.nodes.length) return E.ui.toast('the canvas is empty');
    const b = E.io.inkBox(),
      pad = 32,
      w = b.w + pad * 2,
      h = b.h + pad * 2,
      S = Math.min(2, 2560 / Math.max(w, h), Math.sqrt(2.6e6 / (w * h))),
      W = Math.max(2, Math.round(w * S) & ~1),
      H = Math.max(2, Math.round(h * S) & ~1),
      buf = document.createElement('canvas');
    buf.width = W;
    buf.height = H;
    const bx = buf.getContext('2d');
    capture({
      n: null,
      W,
      H,
      secs: 300,
      name: 'eddy_' + E.ident(E.doc.title || 'net'),
      what: 'the whole net: press the button again to save',
      draw: cx => {
        const dark = document.documentElement.classList.contains('dark'),
          quick = typeof cx.filter === 'string';
        R.themed = true;
        try {
          scene(bx, W, H, S, b.x - pad, b.y - pad);
        } finally {
          R.themed = false;
        }
        if (dark && !quick) E.io.themed(buf);
        cx.filter = dark && quick ? 'invert(1) hue-rotate(180deg) brightness(.92)' : 'none';
        cx.drawImage(buf, 0, 0);
      }
    });
    // a still net makes a still video: set it going, from the first frame on
    if (view.rec && !E.anyRunning()) {
      E.setAllRunning(true);
      E.ui.playState();
      E.ui.refresh();
    }
  };
  view.recStop = () => {
    if (!view.rec) return;
    const r = view.rec;
    view.rec = null;
    if (r.rec.state !== 'inactive') r.rec.stop();
    E.ui.recState();
    E.ui.refresh();
  };

  // ---------- loop ----------
  let last = performance.now(),
    fpsA = 60,
    statT = 0;
  // the step itself lives in sd.js (E.simStep), shared with the MCP server; here only the user-facing side of a blowup
  E.onBlowup = b => {
    E.ui.toast('paused: ' + b.msg);
    E.ui.refresh();
  };
  const frame = now => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    fpsA = fpsA * 0.95 + (1 / Math.max(dt, 1e-3)) * 0.05;
    if (E.headless) return requestAnimationFrame(frame);
    E.simStep(dt);
    paint(now);
    placeBar();
    if (now - statT > 200) {
      statT = now;
      E.ui.sync();
      const tv = document.getElementById('tval');
      if (tv) {
        const sdOn = E.doc.nodes.some(E.sd.isEl);
        tv.style.display = sdOn ? '' : 'none';
        tv.textContent = 't ' + E.fmt(E.sd.t);
      }
      document.getElementById('zval').textContent = Math.round(E.cam.z * 100) + '%';
    }
    requestAnimationFrame(frame);
  };
  // drawing only: also called straight after a resize so the canvas is never shown blank
  const paint = now => {
    const z = E.cam.z,
      dpr = view.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#fafafa';
    ctx.fillRect(0, 0, view.W, view.H);
    drawGrid();
    ctx.setTransform(dpr * z, 0, 0, dpr * z, -E.cam.x * z * dpr, -E.cam.y * z * dpr);
    const mx = view.max && E.byId(view.max.id);
    R.now = now;
    R.drawScene(ctx, {
      hover: view.hover,
      hoverPlay: view.hoverPlay,
      only: mx ? new Set([mx.id]) : null,
      view: mx ? null : { x0: E.cam.x, y0: E.cam.y, x1: E.cam.x + view.W / z, y1: E.cam.y + view.H / z }
    });
    // trace: read values off the curve under the pointer
    const tn = !drag && view.hover && view.mouse && E.byId(view.hover);
    if (tn && !tn.fc) R.drawTrace(ctx, tn, view.mouse[0] - tn.x, view.mouse[1] - tn.y - R.TB);
    if (E.trace && !E.byId(E.trace.id)) E.trace = null;
    const dim = E.solo || E.trace;
    if (dim && !mx) {
      ctx.save();
      ctx.fillStyle = 'rgba(250,250,250,.72)';
      for (const m of E.doc.nodes)
        if (!dim.keep.has(m.id) && m.type !== 'frame') ctx.fillRect(m.x - 2, m.y - 2, m.w + 4, m.h + 4);
      ctx.restore();
    }
    if (view.rec) view.rec.draw();
    if (drag?.mode === 'link') {
      // show which blocks can take this output: green ring = valid, faded = refuses
      const a0 = E.byId(drag.from);
      if (a0) {
        ctx.save();
        for (const m of E.doc.nodes) {
          if (m === a0 || m.type === 'frame') continue;
          const ok = E.canLink(a0, m);
          ctx.lineWidth = (ok ? 2 : 1) / z;
          ctx.setLineDash(ok ? [] : [3 / z, 3 / z]);
          ctx.strokeStyle = ok ? 'rgba(15,157,110,.85)' : 'rgba(0,0,0,.18)';
          ctx.strokeRect(m.x - 4 / z, m.y - 4 / z, m.w + 8 / z, m.h + 8 / z);
          if (!ok && view.hover === m.id) {
            ctx.fillStyle = 'rgba(0,0,0,.06)';
            ctx.fillRect(m.x, m.y, m.w, m.h);
          }
        }
        ctx.restore();
      }
      const a = E.byId(drag.from);
      if (a) {
        const [px, py] = R.outPort(a),
          k = Math.max(40, Math.abs(drag.x - px) * 0.5);
        ctx.save();
        ctx.strokeStyle = E.colorOf(a);
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 5]);
        ctx.lineDashOffset = -now / 30;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.bezierCurveTo(px + k, py, drag.x - k, drag.y, drag.x, drag.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = E.colorOf(a);
        ctx.beginPath();
        ctx.arc(drag.x, drag.y, 4, 0, 7);
        ctx.fill();
        ctx.restore();
      }
    }
    if (drag?.mode === 'marquee') {
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1 / z;
      ctx.strokeStyle = '#000';
      ctx.strokeRect(drag.x0, drag.y0, drag.x - drag.x0, drag.y - drag.y0);
      ctx.restore();
    }
    if (!E.doc.nodes.length) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      emptyHint();
    }
    if (E.solo || mx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const sn = E.byId((E.solo || view.max).id);
      const msg =
        (E.solo ? 'SOLO RUN: ' + (sn ? E.nameOf(sn) : '') + '   ' : '') + (mx ? 'MAXIMISED   ' : '') + 'Esc to exit';
      ctx.font = '600 10px ' + (R.mono || 'monospace');
      const tw = ctx.measureText(msg).width + 20;
      ctx.fillStyle = '#111';
      ctx.fillRect(view.W / 2 - tw / 2, 10, tw, 22);
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(msg, view.W / 2, 21);
      ctx.textAlign = 'left';
    }
  };
  view.paint = () => paint(performance.now());
  const drawGrid = () => {
    const z = E.cam.z;
    let step = 40;
    while (step * z < 18) step *= 2;
    const x0 = Math.floor(E.cam.x / step) * step,
      y0 = Math.floor(E.cam.y / step) * step;
    ctx.fillStyle = '#c8c8c8';
    for (let x = x0; x < E.cam.x + view.W / z; x += step)
      for (let y = y0; y < E.cam.y + view.H / z; y += step)
        ctx.fillRect((x - E.cam.x) * z - 0.5, (y - E.cam.y) * z - 0.5, 1, 1);
  };
  const emptyHint = () => {
    const cx = view.W / 2,
      cy = view.H / 2;
    R.text(ctx, 'double-click to add a node', cx, cy - 4, 12, { w: 600, a: 'center', c: '#333' });
    R.text(ctx, '⌘K  search nodes and models', cx, cy + 16, 10, { a: 'center', c: '#999' });
  };

  // ---------- boot ----------
  addEventListener('resize', resize);
  addEventListener('keydown', e => {
    if (e.key === ' ' && e.altKey) view.space = true;
  });
  if (innerWidth < 720) {
    document.getElementById('app').classList.add('noside');
    E.ui.syncHeader();
  }
  E.ui.buildPalette();
  E.ui.initHeader();
  resize();
  const start = E.templates && E.templates.find(t => t.start);
  // #tpl=<name> or #load=<base64url JSON> (links made by the EDDY MCP server); &run=1 starts it running
  const fromHash = () => {
    const h = new URLSearchParams(location.hash.slice(1));
    let ok = false;
    try {
      if (h.get('z')) {
        // packed links unpack in the background, then open like any other
        E.share
          .unpack(h.get('z'))
          .then(d => {
            aFlush(); // work not yet saved goes first
            E.io.load(d);
            E.setAllRunning(h.get('run') === '1');
            setBase();
          })
          .catch(e => {
            if (!E.doc.nodes.length) restoreSaved();
            E.ui.toast('could not open link: ' + e.message);
          });
        history.replaceState(null, '', location.pathname + location.search);
        return true;
      } else if (h.get('load')) {
        const b = h.get('load').replace(/-/g, '+').replace(/_/g, '/');
        E.io.load(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b), c => c.charCodeAt(0)))));
        ok = true;
      } else if (h.has('learn')) {
        setTimeout(() => E.guide.start(), 0);
        ok = true;
      } else if (h.get('tpl')) {
        const t = E.templates.find(x => x.name === h.get('tpl'));
        if (t) {
          E.io.loadTemplate(t);
          ok = true;
        } else E.ui.toast('no template ' + h.get('tpl'));
      }
    } catch (e) {
      E.ui.toast('could not open link: ' + e.message);
    }
    if (ok) {
      E.setAllRunning(h.get('run') === '1');
      history.replaceState(null, '', location.pathname + location.search);
    }
    return ok;
  };
  addEventListener('hashchange', fromHash);
  // autosave: every committed change is kept in this browser and the last session comes back on reload.
  // Opening a template or link counts as a fresh start, so only work that differs from what was opened is kept.
  const AKEY = 'eddy.autosave.v1';
  let aTimer = 0,
    aPend = null,
    aBase = null,
    aVers = '',
    aRestored = false, // the session came from the save, so it is never cleared as "just opened"
    aMine = false; // aMine: this tab wrote the save, so it may clear it
  const versKey = () =>
    E.share
      .versions()
      .map(v => v.id)
      .join();
  const setBase = () => {
    aBase = JSON.stringify(E.doc);
    aVers = versKey();
    aRestored = false;
    clearTimeout(aTimer);
    aPend = null;
  };
  const aFlush = () => {
    clearTimeout(aTimer);
    if (aPend == null) return;
    try {
      const versions = E.share.versions();
      if (aPend === aBase && versKey() === aVers && !aRestored) {
        if (aMine) localStorage.removeItem(AKEY);
      } else {
        const save = o => localStorage.setItem(AKEY, JSON.stringify({ at: Date.now(), doc: aPend, ...o }));
        try {
          save({ versions });
        } catch (e) {
          save({}); // the browser's space is limited: the model itself comes first
          E.ui.toast('no room to keep the versions in this browser: save a file to keep them');
        }
        aMine = true;
      }
    } catch (e) {
      /* storage full or blocked */
    }
    aPend = null;
  };
  const autosaveOn = () => {
    if (!aRestored) setBase();
    E.autosave = s => {
      aPend = s;
      clearTimeout(aTimer);
      aTimer = setTimeout(aFlush, 800);
    };
  };
  addEventListener('pagehide', aFlush);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) aFlush();
  });
  const restoreSaved = () => {
    let v;
    try {
      v = JSON.parse(localStorage.getItem(AKEY) || 'null');
    } catch (e) {
      v = null;
    }
    if (!v || !v.doc) return false;
    try {
      E.io.load({ ...JSON.parse(v.doc), versions: v.versions });
      aRestored = true;
    } catch (e) {
      return false;
    }
    const mins = Math.round((Date.now() - v.at) / 60000);
    E.ui.toast(
      'restored your last session (' +
        (mins < 1 ? 'just now' : mins < 90 ? mins + ' min ago' : Math.round(mins / 60) + ' h ago') +
        ')'
    );
    return true;
  };
  if (E.headless) {
    view.fit();
    E.commit();
  } else if (fromHash()) {
    /* opened from a link */
  } else if (restoreSaved()) {
    /* last session */
  } else if (start) {
    // warm up past the transient before the first paint, so the opening screen shows the attractor
    E.io.loadTemplate(start);
    E.setAllRunning(true);
    const t0 = performance.now();
    for (let i = 0; i < 600 && performance.now() - t0 < 250; i++) E.simStep(1 / 60);
  } else {
    view.fit();
    E.commit();
  }
  new ResizeObserver(() => {
    resize();
    if (performance.now() < 4000) view.fit();
  }).observe(document.getElementById('wrap'));
  if (!E.headless) autosaveOn();
  E.ui.refresh();
  view.ready = true;
  requestAnimationFrame(frame);
})();
