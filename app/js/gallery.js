// EDDY: the TEMPLATES side-bar view. A grid of cards with rendered previews; a card opens a detail page
// with a live preview, the description, what is inside, and USE at the end.
// Previews come from a hidden copy of EDDY in an iframe (index.html?thumb=1): it builds each template,
// runs it for a few seconds of model time and renders it. Thumbnails are cached in localStorage.
'use strict';
(() => {
  // ---------- engine side (runs inside the hidden iframe) ----------
  E.tplPrep = name => {
    const t = E.templates.find(x => x.name === name);
    if (!t) return false;
    const v = E.io.validate(t.build());
    E.doc = {
      v: E.FORMAT,
      title: v.title || t.name,
      nodes: v.nodes,
      links: v.links,
      sim: Object.assign({ dt: 0.05, method: 'rk4', speed: 1 }, v.sim || {})
    };
    for (const k of ['subs', 'fit', 'scen', 'opt']) if (v[k] && Object.keys(v[k]).length) E.doc[k] = v[k];
    E.doc.sim.caption = false;
    E.doc.tpl = name;
    E.rt.clear();
    E.sel.clear();
    E.selLink = null;
    E.sd.reset();
    E.signals.list = [];
    E.loops.sel = -1;
    E.setAllRunning(true);
    if (E.simReset) E.simReset();
    E.touch();
    return true;
  };
  E.tplAdvance = (steps, budget) => {
    const t0 = performance.now();
    while (steps-- > 0 && performance.now() - t0 < budget) E.simStep(1 / 60);
  };
  // hero = the largest visual on the canvas (plots, phase portraits, grids …); cards frame it, detail shows everything
  const SKIP = new Set(['NOTATION', 'MODEL', 'FLOWCHART']);
  E.tplHero = () => {
    let best = null,
      a = 0;
    for (const n of E.doc.nodes) {
      const g = (E.type(n) || {}).group;
      if (SKIP.has(g) || n.type === 'note' || n.type === 'text' || n.type === 'frame') continue;
      const s = n.w * n.h;
      if (s > a) {
        a = s;
        best = n;
      }
    }
    return best;
  };
  E.tplShot = (W, H, hero) => {
    const fc = E.doc.nodes.some(n => n.type === 'fc_start'),
      hn = hero && !fc ? E.tplHero() : null;
    let b = hn ? { x: hn.x, y: hn.y, w: hn.w, h: hn.h } : E.R.bounds(E.doc.nodes);
    const p = hn ? 10 : 24;
    b = { x: b.x - p, y: b.y - p, w: b.w + 2 * p, h: b.h + 2 * p };
    if (hn) {
      const r = W / H;
      if (b.w / b.h < r) {
        const nw = b.h * r;
        b.x -= (nw - b.w) / 2;
        b.w = nw;
      } else {
        const nh = b.w / r;
        b.y -= (nh - b.h) / 2;
        b.h = nh;
      }
    }
    return E.io.render(b, Math.min(W / b.w, H / b.h, 2.5));
  };
  if (E.headless) return;

  // ---------- app side ----------
  const ui = E.ui,
    h = ui.h,
    $ = s => document.querySelector(s);
  const G = (E.gallery = { q: '', grp: 'ALL', open: null });
  const THUMB_V = 4,
    TW = 440,
    TH = 275;
  const hash = s => {
    let x = 5381;
    for (let i = 0; i < s.length; i++) x = (x * 33 + s.charCodeAt(i)) | 0;
    return (x >>> 0).toString(36);
  };
  const key = t => 'eddy.thumb.' + THUMB_V + '.' + hash(t.name + t.build.toString());
  const mem = new Map();
  // thumbnails live in IndexedDB (not localStorage, which they used to fill): loaded once into memory,
  // and entries for templates or versions that no longer exist are deleted on boot
  const cached = t => mem.get(key(t)) || null;
  let db = null;
  const idb = () =>
    new Promise(res => {
      try {
        const r = indexedDB.open('eddy', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('thumbs');
        r.onsuccess = () => res(r.result);
        r.onerror = () => res(null);
      } catch (e) {
        res(null);
      }
    });
  const tx = (mode, f) => {
    if (!db) return;
    try {
      f(db.transaction('thumbs', mode).objectStore('thumbs'));
    } catch (e) {}
  };
  const store = (t, url) => {
    const k = key(t);
    mem.set(k, url);
    if (url) tx('readwrite', o => o.put(url, k));
  };
  const loaded = (async () => {
    const live = new Set((E.templates || []).map(key));
    try {
      for (const k of Object.keys(localStorage))
        if (k.startsWith('eddy.thumb.')) {
          const v = localStorage.getItem(k);
          if (live.has(k) && v) mem.set(k, v);
          localStorage.removeItem(k);
        }
    } catch (e) {}
    db = await idb();
    if (!db) return;
    await new Promise(res =>
      tx('readonly', o => {
        const r = o.openCursor();
        r.onsuccess = () => {
          const c = r.result;
          if (!c) return res();
          if (live.has(c.key)) {
            if (!mem.has(c.key)) mem.set(c.key, c.value);
          } else c.delete && tx('readwrite', w => w.delete(c.key));
          c.continue();
        };
        r.onerror = () => res();
      })
    );
    for (const [k, v] of mem) if (v) tx('readwrite', o => o.put(v, k));
  })();

  let frame = null,
    ready = null;
  const engine = () =>
    ready ||
    (ready = new Promise((res, rej) => {
      frame = document.createElement('iframe');
      frame.src = 'index.html?thumb=1';
      frame.tabIndex = -1;
      frame.setAttribute('aria-hidden', 'true');
      frame.title = 'preview engine';
      Object.assign(frame.style, {
        position: 'fixed',
        left: '-20000px',
        top: '0',
        width: '1200px',
        height: '800px',
        border: '0',
        visibility: 'hidden',
        pointerEvents: 'none'
      });
      frame.onload = () => {
        let k = 0;
        const wait = () => {
          const W = frame.contentWindow;
          if (W.E && W.E.tplShot && W.E.io && W.E.io.render) res(W);
          else if (k++ < 200) setTimeout(wait, 50);
          else rej(new Error('preview engine did not start'));
        };
        wait();
      };
      document.body.append(frame);
    }));

  // thumbnail queue: one template at a time, in display order, yielding between them
  const queue = [];
  let busy = false,
    liveName = null;
  const want = t => {
    if (!cached(t) && !queue.includes(t)) queue.push(t);
    pump();
  };
  const pump = async () => {
    if (busy || !queue.length) return;
    busy = true;
    try {
      await loaded;
      const W = await engine();
      while (queue.length) {
        const t = queue.shift();
        if (cached(t)) {
          for (const im of document.querySelectorAll('img[data-tpl]'))
            if (im.dataset.tpl === t.name) {
              im.src = cached(t);
              im.parentNode.classList.remove('wait');
            }
          continue;
        }
        try {
          W.E.tplPrep(t.name);
          W.E.tplAdvance(t.group === 'ALGORITHMS' || t.group === 'ARCHITECTURES' ? 900 : 480, 380);
          const c = W.E.tplShot(TW, TH, true),
            o = document.createElement('canvas');
          o.width = TW;
          o.height = TH;
          const g = o.getContext('2d');
          g.fillStyle = '#fafafa';
          g.fillRect(0, 0, TW, TH);
          g.drawImage(c, (TW - c.width) / 2, (TH - c.height) / 2);
          let url = o.toDataURL('image/webp', 0.78);
          if (!url.startsWith('data:image/webp')) url = o.toDataURL('image/jpeg', 0.8);
          store(t, url);
          for (const im of document.querySelectorAll('img[data-tpl]'))
            if (im.dataset.tpl === t.name) {
              im.src = url;
              im.parentNode.classList.remove('wait');
            }
        } catch (e) {
          console.warn('thumbnail failed', t.name, e);
          store(t, '');
        }
        if (liveName) W.E.doc.tpl = null; // the live preview must rebuild after a thumbnail used the engine
        await new Promise(r => setTimeout(r, 16));
      }
    } catch (e) {
      console.warn(e);
    }
    busy = false;
  };

  const shown = () => E.templates.filter(E.shownTpl);
  const groups = () => {
    const s = [];
    for (const t of shown()) if (t.group !== 'START' && !s.includes(t.group)) s.push(t.group);
    return s;
  };
  const match = t => {
    if (G.grp !== 'ALL' && t.group !== G.grp) return false;
    const q = G.q.trim().toLowerCase();
    if (!q) return true;
    return [t.name, t.note, t.group, t.desc].join(' ').toLowerCase().includes(q);
  };
  const thumbBox = (t, big) => {
    const url = cached(t),
      box = h('div', { cls: 'gth' + (url ? '' : ' wait') + (big ? ' big' : '') });
    const im = h('img', { alt: '', 'data-tpl': t.name, draggable: 'false' });
    if (url) im.src = url;
    box.append(im);
    if (!url) want(t);
    return box;
  };
  const ihead = (label, extra) =>
    h(
      'div',
      { cls: 'sh' },
      label,
      h('span', { style: 'flex:1' }),
      extra || null,
      (() => {
        const b = h('button', { cls: 'ib', 'data-tip': 'Hide side bar  ⌘B', on: { click: () => ui.showSide(false) } });
        b.innerHTML = E.icon('panelL', 13);
        return b;
      })()
    );

  // ---------- grid ----------
  const grid = ins => {
    const list = shown(),
      vis = list.filter(match);
    ins.append(ihead(h('span', {}, 'TEMPLATES'), h('span', { cls: 'gcount' }, vis.length + ' / ' + list.length)));
    const q = h('input', {
      type: 'search',
      placeholder: 'search models, ideas, companies…',
      value: G.q,
      spellcheck: false,
      on: {
        input: e => {
          G.q = e.target.value;
          const p = e.target.selectionStart;
          G.focus = p;
          ui.refresh();
        }
      }
    });
    ins.append(h('div', { cls: 'fld gq' }, q));
    if (G.focus != null) {
      setTimeout(() => {
        q.focus();
        q.setSelectionRange(G.focus, G.focus);
        G.focus = null;
      }, 0);
    }
    const chips = h('div', { cls: 'gchips' });
    for (const g of ['ALL', ...groups()])
      chips.append(
        h(
          'button',
          {
            cls: 'gchip' + (G.grp === g ? ' on' : ''),
            on: {
              click: () => {
                G.grp = g;
                ui.refresh();
              }
            }
          },
          g.toLowerCase()
        )
      );
    ins.append(chips);
    const box = h('div', { cls: 'ggrid' });
    for (const t of vis) {
      const card = h(
        'button',
        {
          cls: 'gcard',
          title: t.note || '',
          on: {
            click: () => {
              G.open = t;
              G.scroll = $('#insp').scrollTop;
              ui.refresh();
              $('#insp').scrollTop = 0;
            }
          }
        },
        thumbBox(t),
        h(
          'div',
          { cls: 'gtx' },
          h('b', {}, t.name),
          h('span', { cls: 'gn' }, t.note || ''),
          h('span', { cls: 'gg' }, t.group.toLowerCase())
        )
      );
      box.append(card);
    }
    if (!vis.length) box.append(h('p', { cls: 'help' }, 'Nothing matches. Clear the search or pick another group.'));
    ins.append(box);
  };

  // ---------- detail ----------
  const inside = t => {
    let d;
    try {
      d = t.build();
    } catch (e) {
      return [];
    }
    const c = new Map();
    for (const n of d.nodes) {
      if (!E.defOf(n.type) || n.type === 'note' || n.type === 'text') continue;
      const sel = E.types[n.type] && E.types[n.type].selector,
        k = sel && E.kinds[n.props[sel]] ? n.props[sel] : n.type;
      c.set(k, (c.get(k) || 0) + 1);
    }
    return [...c].sort((a, b) => b[1] - a[1]).map(([ty, k]) => ({ ty, k, n: { type: ty, props: E.defaults(ty) } }));
  };
  const live = async (t, cv) => {
    let W;
    try {
      W = await engine();
    } catch (e) {
      return;
    }
    liveName = t.name;
    let last = 0,
      frames = 0;
    if (E.reduced && G.paused === undefined) G.paused = true;
    const loop = now => {
      if (!cv.isConnected || G.open !== t) {
        if (liveName === t.name) liveName = null;
        return;
      }
      if (now - last > 50 && !busy) {
        last = now;
        if (W.E.doc.tpl !== t.name) {
          W.E.tplPrep(t.name);
          W.E.tplAdvance(90, 120);
        }
        if (!G.paused) W.E.tplAdvance(3, 25);
        const c = W.E.tplShot(cv.width, cv.height, G.hero),
          g = cv.getContext('2d');
        g.fillStyle = '#fafafa';
        g.fillRect(0, 0, cv.width, cv.height);
        g.drawImage(c, (cv.width - c.width) / 2, (cv.height - c.height) / 2);
        if (!frames++) cv.parentNode.classList.remove('wait');
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  };
  const detail = (ins, t) => {
    const back = h('button', {
      cls: 'gback',
      'data-tip': 'Back to all templates  Esc',
      on: {
        click: () => {
          G.open = null;
          ui.refresh();
          $('#insp').scrollTop = G.scroll || 0;
        }
      }
    });
    back.innerHTML = E.icon('arrowL', 13) || '';
    back.append('BACK');
    ins.append(
      h('div', { cls: 'sh gsh' }, back, h('span', { style: 'flex:1' }), h('span', { cls: 'gg' }, t.group.toLowerCase()))
    );
    const W = Math.max(240, Math.round(($('#insp').clientWidth || 300) - 24)),
      Hh = Math.round(W * 0.66),
      dpr = Math.min(2, devicePixelRatio || 1);
    const cv = h('canvas', {
      width: Math.round(W * dpr),
      height: Math.round(Hh * dpr),
      style: `width:${W}px;height:${Hh}px`
    });
    const pv = h('div', { cls: 'gth big wait' }, cv);
    const pp = h(
      'button',
      {
        cls: 'gpp',
        'data-tip': 'Pause or run the preview',
        on: {
          click: () => {
            G.paused = !G.paused;
            pp.textContent = G.paused ? '▶ run' : '❚❚ live';
          }
        }
      },
      G.paused ? '▶ run' : '❚❚ live'
    );
    const fz = h(
      'button',
      {
        cls: 'gpp gfz',
        'data-tip': 'Switch between the whole model and its main view',
        on: {
          click: () => {
            G.hero = !G.hero;
            fz.textContent = G.hero ? 'whole model' : 'main view';
          }
        }
      },
      G.hero ? 'whole model' : 'main view'
    );
    pv.append(pp, fz);
    ins.append(pv);
    live(t, cv);
    const body = h('div', { cls: 'gdet' });
    body.append(h('h2', {}, t.name), h('p', { cls: 'gnote' }, t.note || ''));
    if (t.desc) body.append(h('p', {}, t.desc));
    if (t.look) body.append(h('h4', {}, 'LOOK FOR'), h('p', {}, t.look));
    if (t.facts)
      body.append(
        h('h4', {}, 'KEY NUMBERS'),
        h(
          'ul',
          { cls: 'gfacts' },
          t.facts.map(f => h('li', {}, f))
        )
      );
    if (t.source) body.append(h('h4', {}, 'SOURCES'), h('p', { cls: 'gsrc' }, t.source));
    const parts = inside(t);
    if (parts.length)
      body.append(
        h('h4', {}, 'INSIDE'),
        h(
          'div',
          { cls: 'conn gin' },
          parts.map(p =>
            h(
              'span',
              { cls: 'pill' },
              h('span', { cls: 'chip', style: 'background:' + E.colorOf(p.n) }),
              p.k + ' × ' + E.defOf(p.ty).label.toLowerCase()
            )
          )
        )
      );
    const newTab = () => window.open(location.pathname + '#tpl=' + encodeURIComponent(t.name), '_blank', 'noopener');
    const use = h(
      'button',
      {
        cls: 'guse',
        on: {
          click: e => {
            if (e.metaKey || e.ctrlKey || e.shiftKey) return newTab();
            G.open = null;
            E.io.loadTemplate(t);
            ui.toast('loaded “' + t.name + '” · ⌘Z to undo');
          }
        }
      },
      'USE'
    );
    const tab = h('button', { cls: 'guse ghost', on: { click: newTab } }, 'OPEN IN NEW TAB');
    body.append(
      use,
      tab,
      h(
        'p',
        { cls: 'help', style: 'margin:6px 0 0;text-align:center' },
        'USE replaces the canvas (undo brings your model back; it is also autosaved). ⌘-click or the second button keeps this canvas and opens the model in a new tab.'
      )
    );
    ins.append(body);
  };

  G.panel = ins => {
    ins.innerHTML = '';
    if (G.open && shown().includes(G.open)) detail(ins, G.open);
    else {
      G.open = null;
      grid(ins);
    }
  };
  G.openByName = name => {
    const t = E.templates.find(x => x.name === name);
    if (!t) return;
    G.open = t;
    if (ui.view !== 'templates' || $('#app').classList.contains('noside')) ui.setView('templates');
    else ui.refresh();
  };
  G.prewarm = () => {
    for (const t of shown()) want(t);
  };
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && ui.view === 'templates' && G.open && !e.target.closest('input,textarea')) {
      G.open = null;
      ui.refresh();
    }
  });
})();
