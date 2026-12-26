// EDDY ui: node library, side panel views (inspect, outline, theory), command field, theme, import/export.
'use strict';
(() => {
  const $ = s => document.querySelector(s),
    h = (tag, attrs = {}, ...kids) => {
      const el = document.createElement(tag);
      for (const k in attrs) {
        if (k === 'on') for (const ev in attrs.on) el.addEventListener(ev, attrs.on[ev]);
        else if (k === 'cls') el.className = attrs[k];
        else if (k in el && k !== 'list') el[k] = attrs[k];
        else el.setAttribute(k, attrs[k]);
      }
      for (const c of kids.flat()) if (c != null) el.append(c.nodeType ? c : document.createTextNode(c));
      return el;
    };
  const ui = (E.ui = { mods: { alt: false, shift: false, meta: false }, syncers: [] });
  ui.h = h;

  // ---------- toast / status ----------
  let toastT = 0;
  ui.toast = msg => {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('on'), 2600);
  };

  // ---------- node library (left) ----------
  const GROUPS = ['MODEL', 'DYNAMICS', 'SYSTEMS', 'OPERATORS', 'FLOWCHART', 'AI / NN', 'VIEWS', 'NOTATION'];
  // groups start collapsed except MODEL and VIEWS; the choice is remembered
  const shut = new Set(
    (() => {
      try {
        const v = JSON.parse(localStorage.getItem('eddy.palShut'));
        if (Array.isArray(v)) return v;
      } catch (e) {
        /* default */
      }
      return GROUPS.filter(g => g !== 'MODEL' && g !== 'VIEWS');
    })()
  );
  const saveShut = () => {
    try {
      localStorage.setItem('eddy.palShut', JSON.stringify([...shut]));
    } catch (e) {
      /* ignore */
    }
  };
  const recents = (() => {
    try {
      return JSON.parse(localStorage.getItem('eddy.recent')) || [];
    } catch (e) {
      return [];
    }
  })();
  const noteRecent = name => {
    const i = recents.indexOf(name);
    if (i >= 0) recents.splice(i, 1);
    recents.unshift(name);
    recents.length = Math.min(recents.length, 6);
    try {
      localStorage.setItem('eddy.recent', JSON.stringify(recents));
    } catch (e) {
      /* ignore */
    }
  };
  let palQ = '';
  const chip = g => h('span', { cls: 'chip', style: 'background:' + (E.cat[g] || E.cat.NOTATION) });
  ui.buildPalette = () => {
    const pal = $('#pal');
    pal.innerHTML = '';
    const q = h('input', {
      type: 'text',
      placeholder: 'Filter nodes  ( / )',
      'aria-label': 'Filter nodes',
      value: palQ,
      spellcheck: false,
      on: {
        input: e => {
          palQ = e.target.value.toLowerCase();
          fill();
        },
        keydown: e => {
          if (e.key === 'Enter') {
            const f = body.querySelector('.pi');
            if (f) f.click();
          }
        }
      }
    });
    pal.append(sideHead('add'), h('label', { cls: 'filt' }, iconEl('search', 12), q));
    const body = h('div');
    pal.append(body);
    const fill = () => {
      body.innerHTML = '';
      const pi = (t, g) => {
        const it = h(
          'div',
          { cls: 'pi', title: t.help || '', draggable: true },
          h('span', { cls: 'glyph', style: 'color:' + E.cat[g] }, glyph(t.name)),
          t.label,
          t.key ? h('span', { cls: 'key' }, t.key.toUpperCase()) : ''
        );
        it.addEventListener('click', () => {
          noteRecent(t.name);
          ui.addAtCenter(t.name);
        });
        it.addEventListener('dragstart', e => {
          noteRecent(t.name);
          e.dataTransfer.setData('text/eddy-type', t.name);
          e.dataTransfer.effectAllowed = 'copy';
        });
        return it;
      };
      const rec = palQ ? [] : recents.map(n => E.defOf(n)).filter(t => t && E.shown(t));
      if (rec.length) {
        const inner = h('div');
        for (const t of rec) inner.append(pi(t, t.group));
        body.append(h('div', { cls: 'pg open' }, iconEl('undo', 10), 'RECENT'), h('div', { cls: 'pgl' }, inner));
      }
      for (const g of GROUPS) {
        const ts = E.palette(palQ).filter(t => t.group === g);
        if (!ts.length) continue;
        const open = palQ || !shut.has(g);
        const head = h('div', { cls: 'pg' + (open ? ' open' : ''), title: E.catNote[g] || '' }),
          list = h('div', { cls: 'pgl' + (open ? '' : ' shut') }),
          inner = h('div');
        head.append(iconEl('chevron', 10), chip(g), g, h('span', { cls: 'n' }, String(ts.length)));
        list.append(inner);
        head.onclick = () => {
          shut.has(g) ? shut.delete(g) : shut.add(g);
          saveShut();
          head.classList.toggle('open');
          list.classList.toggle('shut');
        };
        body.append(head, list);
        for (const t of ts) inner.append(pi(t, g));
      }
    };
    fill();
  };
  ui.addAtCenter = type => {
    ui.keepView = true;
    return addC(type);
  };
  const addC = type => {
    const t = E.defOf(type),
      c = E.view.center();
    const n = E.addNode(type, c[0] - t.w / 2 + (Math.random() - 0.5) * 60, c[1] - t.h / 2 + (Math.random() - 0.5) * 60);
    E.sel.clear();
    E.sel.add(n.id);
    E.commit();
    ui.refresh();
    return n;
  };
  const iconEl = (name, sz = 13) => {
    const s = h('span', { cls: 'icw' });
    s.innerHTML = E.icon(name, sz);
    return s.firstChild || s;
  };
  // node type icon (svg), falling back to a letter for types without one
  const glyph = name => {
    const svg = E.typeIcon(name, 14);
    if (!svg) return (E.defOf(name)?.label || '?')[0];
    const s = document.createElement('span');
    s.className = 'gi';
    s.innerHTML = svg;
    return s;
  };
  ui.glyph = glyph;
  const nameOf = n => E.nameOf(n);

  // ---------- inspector ----------
  const field = (label, input, note) =>
    h('label', { cls: 'fld' }, h('span', { cls: 'fl' }, label), input, note ? h('span', { cls: 'fn' }, note) : null);
  const commitSoon = (() => {
    let t;
    return () => {
      clearTimeout(t);
      t = setTimeout(E.commit, 400);
    };
  })();
  const setProp = (n, k, v, def) => {
    n.props[k] = v;
    if (!E.sd.isEl(n) && !def.live && E.type(n).init) E.resetNode(n);
    E.touch();
    commitSoon();
  };
  const propInput = (n, k, def) => {
    const v = n.props[k],
      lab = def.label || k;
    if (def.kind === 'bool') {
      const c = h('input', {
        type: 'checkbox',
        checked: !!v,
        on: { change: e => setProp(n, k, e.target.checked, def) }
      });
      return h('label', { cls: 'fld chk' }, c, h('span', {}, lab));
    }
    if (def.kind === 'image') {
      const th = h('div', { cls: 'imth' });
      if (v) th.style.backgroundImage = `url("${v}")`;
      else th.textContent = 'no image';
      return h(
        'div',
        { cls: 'fld' },
        h('span', {}, lab),
        th,
        h(
          'div',
          { cls: 'vrow', style: 'padding:4px 0 0' },
          h('button', { cls: 'lk', on: { click: () => E.pickImage(n) } }, 'choose…'),
          v
            ? h(
                'button',
                {
                  cls: 'lk',
                  on: {
                    click: () => {
                      setProp(n, k, '', def);
                      ui.refresh();
                    }
                  }
                },
                'clear'
              )
            : null,
          v
            ? h(
                'span',
                { cls: 'dim', style: 'margin-left:auto;font-size: 11px' },
                Math.round((v.length * 0.75) / 1024) + ' KB'
              )
            : null
        )
      );
    }
    if (def.kind === 'sel') {
      const opts = typeof def.opts === 'function' ? def.opts() : def.opts,
        names = def.names && def.names();
      const s = h(
        'select',
        {
          on: {
            change: e => {
              setProp(n, k, typeof def.def === 'number' ? +e.target.value : e.target.value, def);
              if (def.apply) {
                def.apply(n, e.target.value);
                E.resetNode(n);
                E.commit();
                ui.refresh();
              }
            }
          }
        },
        opts.map(o => h('option', { value: o, selected: String(o) === String(v) }, String((names && names[o]) || o)))
      );
      return field(lab, s);
    }
    if (def.kind === 'stock') {
      const stocks = E.sub.nodes().filter(m => m.type === 'stock');
      const s = h(
        'select',
        { on: { change: e => setProp(n, k, e.target.value, def) } },
        h('option', { value: '' }, '☁ outside (cloud)'),
        stocks.map(m => h('option', { value: m.id, selected: m.id === v }, m.props.name))
      );
      return field(lab, s);
    }
    if (def.kind === 'code' || def.kind === 'params') {
      const ta = h('textarea', {
        value: v,
        rows: Math.min(8, Math.max(2, String(v).split('\n').length + 1)),
        spellcheck: false,
        on: {
          input: e => setProp(n, k, e.target.value, def),
          change: () => {
            // a finished expression: undefined names get sliders
            if (k === 'exprs' && E.calcSliders(n)) E.commit();
            if (k === 'exprs') ui.refresh();
          }
        }
      });
      ui.syncers.push(() => {
        if (document.activeElement !== ta && ta.value !== n.props[k]) ta.value = n.props[k];
      });
      const wrap = field(lab, ta);
      if (def.kind === 'params') wrap.append(paramSliders(n, k));
      return wrap;
    }
    if (def.kind === 'num') {
      const inp = h('input', {
        type: 'number',
        value: v,
        step: 'any',
        on: {
          input: e => {
            const x = parseFloat(e.target.value);
            if (Number.isFinite(x)) {
              setProp(n, k, x, def);
              if (rg) rg.value = x;
            }
          }
        }
      });
      let rg = null;
      const row = h('div', { cls: 'row' }, inp);
      const lo = def.min ?? (n.type === 'param' && k === 'value' ? n.props.min : null),
        hi = def.max ?? (n.type === 'param' && k === 'value' ? n.props.max : null);
      if (lo != null && hi != null) {
        rg = h('input', {
          type: 'range',
          min: lo,
          max: hi,
          step: (hi - lo) / 500,
          value: v,
          on: {
            input: e => {
              setProp(n, k, +e.target.value, def);
              inp.value = e.target.value;
            }
          }
        });
        row.prepend(rg);
      }
      ui.syncers.push(() => {
        if (document.activeElement !== inp && +inp.value !== n.props[k]) {
          inp.value = n.props[k];
          if (rg) rg.value = n.props[k];
        }
      });
      return field(lab, row);
    }
    // names are identifiers in equations: on commit, a clash is suffixed (two variables must not become one)
    const inp = h('input', {
      type: 'text',
      value: v,
      spellcheck: false,
      on: {
        input: e => setProp(n, k, e.target.value, def),
        change: e => {
          const x = e.target.value;
          if (k === 'name' && x && E.doc.nodes.some(o => o !== n && o.props && o.props.name === x)) {
            const f = E.freeName(x);
            setProp(n, k, f, def);
            e.target.value = f;
            ui.toast('“' + x + '” is taken: renamed to ' + f);
          }
        }
      }
    });
    ui.syncers.push(() => {
      if (document.activeElement !== inp && inp.value !== String(n.props[k])) inp.value = n.props[k];
    });
    return field(lab, inp);
  };
  const paramSliders = (n, k) => {
    const box = h('div', { cls: 'psl' });
    let ps;
    try {
      ps = E.parseParams(n.props[k]);
    } catch (e) {
      return box;
    }
    ps.forEach((p, i) => {
      const val = h('span', { cls: 'pv' }, E.fmt(p.v));
      const rg = h('input', {
        type: 'range',
        min: p.lo,
        max: p.hi,
        step: (p.hi - p.lo) / 1000 || 0.001,
        value: p.v,
        on: {
          input: e => {
            const cur = E.parseParams(n.props[k]);
            if (!cur[i]) return;
            cur[i].v = +e.target.value;
            n.props[k] = E.writeParams(cur);
            val.textContent = E.fmt(cur[i].v);
            E.touch();
            commitSoon();
          }
        }
      });
      ui.syncers.push(() => {
        try {
          const cur = E.parseParams(n.props[k])[i];
          if (cur && document.activeElement !== rg && +rg.value !== cur.v) {
            rg.value = cur.v;
            val.textContent = E.fmt(cur.v);
          }
        } catch (e) {}
      });
      box.append(h('div', { cls: 'prow' }, h('span', { cls: 'pn' }, p.name), rg, val));
    });
    return box;
  };
  // the lines of a calculator graph as typeset maths, each with its colour
  const linesBox = n => {
    const box = h('div', { cls: 'mls' });
    let sig = null;
    const put = (r, hex) => {
      n.props.exprs = E.calc.setColor(n.props.exprs, r.line, hex);
      E.touch();
      commitSoon();
    };
    const fill = () => {
      if (E.kind(n) !== 'calc' || box.contains(document.activeElement)) return;
      const L = E.calcLines(n),
        s = JSON.stringify(L);
      if (s === sig) return;
      sig = s;
      box.textContent = '';
      for (const r of L) {
        const m = h('span', { cls: 'tex', title: r.label });
        m.innerHTML = r.html;
        box.append(
          h(
            'div',
            { cls: 'ml' },
            r.color
              ? h('input', {
                  type: 'color',
                  value: r.color,
                  title: 'line colour',
                  'aria-label': 'colour of line ' + (r.line + 1),
                  on: { input: e => put(r, e.target.value), change: e => (e.target.blur(), fill()) }
                })
              : h('span'),
            m,
            r.own
              ? h(
                  'button',
                  {
                    title: 'back to the automatic colour',
                    on: { click: e => (e.target.blur(), put(r, null), fill()) }
                  },
                  '×'
                )
              : null
          )
        );
      }
    };
    fill();
    ui.syncers.push(fill);
    return box;
  };
  // values, fits, errors and special points of a calculator graph, live
  const reportBox = n => {
    const box = h('div', { cls: 'rep' });
    let sig = null;
    const fill = () => {
      const t = E.type(n);
      if (!t.report) return;
      const rows = t.report(n),
        pts = n.props.poi ? E.getRt(n).geo?.poi || [] : [],
        s = JSON.stringify([rows, pts]);
      if (s === sig) return;
      sig = s;
      box.textContent = '';
      for (const r of rows)
        box.append(h('div', { cls: 'rr' + (r.err ? ' bad' : '') }, h('span', {}, r.k), h('b', {}, r.v)));
      for (const p of pts.slice(0, 14))
        box.append(
          h(
            'div',
            { cls: 'rr', title: p.of },
            h('span', {}, p.kind),
            h('b', {}, `(${+p.x.toPrecision(5)}, ${+p.y.toPrecision(5)})`)
          )
        );
      if (pts.length > 14) box.append(h('div', { cls: 'rr' }, h('span', {}, `and ${pts.length - 14} more in the CSV`)));
    };
    fill();
    ui.syncers.push(fill);
    return box;
  };
  const btn = (ui.btn = (label, fn, cls, icon) => {
    const b = h('button', { cls: cls || '', on: { click: fn } });
    if (icon !== false && !/^[+−-]$|^none$/.test(label)) b.innerHTML = E.icon(icon || E.iconFor(label), 13);
    b.append(label);
    return b;
  });

  // ---------- side panel (right): Inspect / Outline / Theory ----------
  ui.view = 'inspect';
  const setAccent = col => {
    const r = document.documentElement.style;
    if (col) {
      r.setProperty('--acc', col);
      r.setProperty('--accs', E.R.alpha(col, 0.12));
    } else {
      r.removeProperty('--acc');
      r.removeProperty('--accs');
    }
  };
  ui.showSide = on => {
    const app = $('#app');
    app.classList.toggle('noside', !on);
    if (ui.view === 'templates' && on && innerWidth > 760) {
      const cur = parseFloat(getComputedStyle(app).getPropertyValue('--sw')) || 288;
      if (cur < 400) {
        ui.swBefore = app.style.getPropertyValue('--sw') || '-';
        app.style.setProperty('--sw', '400px');
      }
    } else if (ui.swBefore && ui.view !== 'templates') {
      if (ui.swBefore === '-') app.style.removeProperty('--sw');
      else app.style.setProperty('--sw', ui.swBefore);
      ui.swBefore = null;
    }
    $('#side').dataset.view = ui.view;
    ui.syncHeader();
    ui.refresh();
  };
  // drag the grip to resize the side bar (width on desktop, height on phones); double-click resets
  (() => {
    const g = $('#sgrip'),
      app = $('#app');
    if (!g) return;
    g.addEventListener('pointerdown', e => {
      e.preventDefault();
      g.setPointerCapture(e.pointerId);
      app.classList.add('sizing');
      const mob = innerWidth <= 720,
        sr = $('#side').getBoundingClientRect();
      const mv = ev => {
        if (mob) {
          const hgt = Math.max(120, Math.min(innerHeight - 200, sr.bottom - ev.clientY));
          app.style.setProperty('--sh', hgt + 'px');
        } else {
          const w = Math.max(220, Math.min(Math.min(640, innerWidth - 360), ev.clientX - sr.left));
          app.style.setProperty('--sw', w + 'px');
        }
      };
      const up = () => {
        app.classList.remove('sizing');
        g.removeEventListener('pointermove', mv);
        g.removeEventListener('pointerup', up);
        g.removeEventListener('pointercancel', up);
      };
      g.addEventListener('pointermove', mv);
      g.addEventListener('pointerup', up);
      g.addEventListener('pointercancel', up);
    });
    g.addEventListener('dblclick', () => {
      app.style.removeProperty('--sw');
      app.style.removeProperty('--sh');
    });
  })();
  ui.setView = v => {
    const open = !$('#app').classList.contains('noside');
    if (open && v === ui.view) return ui.showSide(false);
    ui.view = v;
    ui.showSide(true);
    if (v === 'add') setTimeout(() => $('#pal .filt input')?.focus(), 60);
  };
  const VIEWS = {
    add: 'ADD NODES',
    inspect: 'INSPECTOR',
    outline: 'OUTLINE',
    map: 'SYSTEM MAP',
    versions: 'VERSIONS',
    theory: 'THEORY',
    templates: 'TEMPLATES'
  };
  const sideHead = (v = ui.view) => {
    const ib = (icon, tip, fn) => {
      const b = h('button', { cls: 'ib', 'data-tip': tip, on: { click: fn } });
      b.innerHTML = E.icon(icon, 13);
      return b;
    };
    return h(
      'div',
      { cls: 'sh' },
      h('span', {}, VIEWS[v]),
      h('span', { style: 'flex:1' }),
      v === 'theory'
        ? h(
            'a',
            {
              cls: 'docs',
              href: 'docs/',
              target: '_blank',
              rel: 'noopener',
              'data-tip': 'Tutorials, theory and the full guide'
            },
            'DOCS'
          )
        : null,
      v === 'inspect' && E.sel.size
        ? ib('x', 'Deselect', () => {
            E.sel.clear();
            E.selLink = null;
            ui.refresh();
          })
        : null,
      v !== 'add' ? ib('plus', 'Add nodes', () => ui.setView('add')) : null,
      ib('panelL', 'Hide side bar  ⌘B', () => ui.showSide(false))
    );
  };
  let selKey = '';
  // screen-reader mirror of the canvas: every node, its kind, and which are selected
  const a11y = () => {
    const box = document.getElementById('a11y');
    if (!box) return;
    const name = n => {
      const t = E.type(n) || {};
      return n.label || (t.title ? t.title(n) : (t.label || n.type) + (n.props.name ? ' ' + n.props.name : ''));
    };
    const sel = [...E.sel].map(E.byId).filter(Boolean);
    const sig = E.doc.nodes.length + '|' + E.doc.links.length + '|' + sel.map(n => n.id).join();
    if (box.dataset.sig === sig) return;
    box.dataset.sig = sig;
    const live = document.getElementById('a11ysel');
    if (live) live.textContent = sel.length ? 'Selected ' + sel.map(name).join(', ') : '';
    box.textContent = '';
    const head = document.createElement('p');
    head.textContent =
      `${E.doc.title || 'untitled'}: ${E.doc.nodes.length} nodes, ${E.doc.links.length} links. ` +
      (sel.length ? 'Selected: ' + sel.map(name).join(', ') + '.' : 'Nothing selected.');
    box.append(head);
    const ul = document.createElement('ul');
    for (const n of E.doc.nodes) {
      const li = document.createElement('li');
      const tp = E.type(n);
      li.textContent =
        name(n) +
        (tp && tp.label && !n.label ? '' : ' (' + ((tp && tp.label) || n.type) + ')') +
        (E.sel.has(n.id) ? ', selected' : '');
      ul.append(li);
    }
    box.append(ul);
  };
  ui.refresh = () => {
    try {
      a11y();
    } catch (e) {}
    // an element inside a copy of a submodel is selected as the copy
    for (const id of [...E.sel]) if (String(id).includes('/')) E.sel.delete(id) && E.sel.add(id.split('/')[0]);
    E.sub.bar();
    const sel = [...E.sel].map(E.byId).filter(Boolean),
      key = [...E.sel].join() + '|' + (E.selLink || '');
    if (key !== selKey) {
      selKey = key;
      if (ui.view === 'add' && (sel.length || E.selLink) && !ui.keepView) {
        ui.view = 'inspect';
        $('#side').dataset.view = 'inspect';
        ui.syncHeader();
      }
    }
    ui.keepView = false;
    const ins = $('#insp');
    ui.syncers = [];
    ins.innerHTML = '';
    ins.append(sideHead());
    setAccent(
      sel.length === 1
        ? E.colorOf(sel[0])
        : sel.length > 1 && new Set(sel.map(E.colorOf)).size === 1
          ? E.colorOf(sel[0])
          : null
    );
    if (ui.view === 'add') return;
    if (ui.view === 'outline') return outlinePanel(ins);
    if (ui.view === 'map') return E.sysmap.panel(ins, ui);
    if (ui.view === 'versions') return E.share.panel(ins, ui);
    if (ui.view === 'templates') return E.gallery.panel(ins);
    if (ui.view === 'theory') return theoryPanel(ins, sel.length === 1 ? sel[0] : null);
    if (E.selLink) {
      const l = E.linkById(E.selLink);
      if (l) return linkPanel(ins, l);
    }
    if (sel.length === 1) return nodePanel(ins, sel[0]);
    if (sel.length > 1) {
      ins.append(h('div', { cls: 'ih' }, h('span', { cls: 'ttl' }, `${sel.length} SELECTED`)));
      ins.append(
        h(
          'div',
          { cls: 'btns' },
          btn('SUBMODEL', () => E.sub.groupSel(), 'pri', 'sub'),
          btn('FRAME', () => E.view.frameSel()),
          btn('PNG', () => E.io.pngSel(), '', 'image'),
          btn('COPY JSON', () => E.io.copySel()),
          btn(
            'DELETE',
            () => {
              E.delNodes(sel.map(n => n.id));
              E.sel.clear();
              E.commit();
              ui.refresh();
            },
            'warn'
          )
        )
      );
      return;
    }
    docPanel(ins);
  };
  const playBtn = n => {
    const on = E.isRunning(n);
    return h(
      'button',
      {
        cls: 'tb pb',
        'data-tip': on ? 'Pause this node' : 'Run this node',
        on: {
          click: e => {
            e.stopPropagation();
            E.togglePause(n);
            E.commit();
            ui.refresh();
          }
        }
      },
      iconEl(on ? 'pause' : 'play', 13)
    );
  };
  const pill = m =>
    h(
      'span',
      {
        cls: 'pill',
        on: {
          click: () => {
            E.sel.clear();
            E.sel.add(m.id);
            E.view.fit([m]);
            ui.refresh();
          }
        }
      },
      h('span', { cls: 'chip', style: 'background:' + E.colorOf(m) }),
      nameOf(m)
    );
  const nodePanel = (ins, n) => {
    const t = E.type(n);
    const nm = h('input', {
      cls: 'rn',
      type: 'text',
      value: n.label || '',
      placeholder: t.title ? t.title(n) : t.label.toUpperCase(),
      spellcheck: false,
      title: 'Rename this node',
      on: {
        input: e => {
          n.label = e.target.value.trim() || undefined;
          if (!n.label) delete n.label;
          E.touch();
          commitSoon();
        },
        keydown: e => {
          if (e.key === 'Enter' || e.key === 'Escape') e.target.blur();
        }
      }
    });
    ui.syncers.push(() => {
      if (document.activeElement !== nm) nm.placeholder = t.title ? t.title(n) : t.label.toUpperCase();
    });
    const head = h(
      'div',
      { cls: 'ih' },
      h('span', { cls: 'chip', style: 'background:' + E.colorOf(n) }),
      nm,
      h('span', { cls: 'tag' }, t.label.toLowerCase())
    );
    if (E.animated(n)) head.append(h('span', { cls: 'id' }), playBtn(n));
    else head.append(h('span', { cls: 'id' }, n.id));
    ins.append(head);
    if (t.help) ins.append(h('p', { cls: 'help' }, t.help));
    for (const k in t.props || {}) {
      const d = t.props[k];
      if (d.show && !d.show(n)) continue;
      ins.append(propInput(n, k, d));
      if (d.note) ins.append(h('p', { cls: 'help' }, d.note));
      if (k === 'exprs' && t.report) ins.append(linesBox(n), reportBox(n));
    }
    if (n.type === 'sub') ins.append(E.sub.panel(n));
    if (E.R.axCache.has(n)) ins.append(viewportBox(n));
    ins.append(connBox(n));
    if (E.sysmap.isPart(n)) ins.append(E.sysmap.registerBox(n, ui));
    ins.append(accentBox(n));
    // any type with csv(n) -> rows of arrays gets a CSV button (views: phase, hist, spectrum, recurrence, info, …)
    const csvAct =
      t.csv && !(t.actions || []).some(a => a.label === 'CSV')
        ? [
            {
              label: 'CSV',
              fn: n => {
                const rows = t.csv(n);
                if (!rows || rows.length < 2) return ui.toast('nothing to export yet (press ▶)');
                E.io.download(
                  'eddy_' + (n.props.name || n.type) + '.csv',
                  rows.map(r => r.join(',')).join('\n'),
                  'text/csv'
                );
              }
            }
          ]
        : [];
    const acts = [...(t.actions || []), ...csvAct].map(a =>
      btn(
        a.label,
        () => {
          a.fn(n);
          ui.refreshSoon();
        },
        'pri'
      )
    );
    const solo = E.solo && E.solo.id === n.id,
      maxd = E.view.max && E.view.max.id === n.id,
      recd = E.view.rec && E.view.rec.n === n;
    const runBtns =
      t.group === 'NOTATION' && !t.draw
        ? []
        : [
            btn(
              solo ? 'END SOLO' : 'SOLO RUN',
              () => {
                E.setSolo(solo ? null : n);
                if (!solo) {
                  if (E.sd.isEl(n) || E.solo.sd) E.doc.sim.sdPaused = false;
                  for (const id of E.solo.keep) {
                    const m = E.byId(id);
                    if (m && m.type !== 'stock') m.paused = false;
                  }
                }
                ui.refresh();
              },
              solo ? 'pri' : ''
            ),
            btn(maxd ? 'RESTORE SIZE' : 'MAXIMISE', () => E.view.maximise(maxd ? null : n)),
            btn(recd ? '■ STOP VIDEO' : '● VIDEO 12 s', () => (recd ? E.view.recStop() : E.view.recStart(n, 12)))
          ];
    ins.append(h('div', { cls: 'btns' }, runBtns));
    ins.append(
      h(
        'div',
        { cls: 'btns' },
        acts,
        btn('RESET', () => {
          if (E.sd.isEl(n)) E.sd.restart();
          else E.resetNode(n);
        }),
        btn('DUPLICATE', () => E.view.duplicate()),
        btn('PNG', () => E.io.pngIds([n.id]), '', 'image'),
        E.theory.types[E.kind(n)] ? btn('THEORY', () => ui.setView('theory'), '', 'book') : null,
        btn(
          'DELETE',
          () => {
            E.delNodes([n.id]);
            E.sel.clear();
            E.commit();
            ui.refresh();
          },
          'warn'
        )
      )
    );
  };
  // ---------- connections: drawn links, stock pipes and equation dependencies, with live values ----------
  const connBox = n => {
    const box = h('div', { cls: 'cx' }),
      sd = E.sd,
      rows = [];
    const live = m => {
      const v = m._nm && sd.vals ? sd.vals[m._nm] : undefined;
      return Number.isFinite(v) ? E.fmt(v) : '';
    };
    const row = (kind, m, extra = {}) => rows.push({ kind, m, ...extra });
    const linksIn = E.doc.links.filter(l => l.to === n.id),
      linksOut = E.doc.links.filter(l => l.from === n.id);
    for (const l of linksIn) row('in', E.byId(l.from), { l });
    for (const l of linksOut) row('out', E.byId(l.to), { l });
    if (n.type === 'stock')
      for (const f of E.doc.nodes.filter(f => f.type === 'flow' && (f.props.to === n.id || f.props.from === n.id)))
        row(f.props.to === n.id ? 'inflow' : 'outflow', f);
    if (n.type === 'flow') {
      if (n.props.from) row('drains', E.byId(n.props.from));
      if (n.props.to) row('fills', E.byId(n.props.to));
    }
    // names used in this node's equation that have no drawn link, and nodes whose equations use this one
    const linked = new Set(rows.map(r => r.m && r.m.id));
    if (E.sd.isEl(n) && sd.byName) {
      for (const d of E.getRt(n).deps || []) {
        const m = sd.byName[d];
        if (m && !linked.has(m.id)) row('uses', m);
      }
      for (const m of sd.nodes || [])
        if (m !== n && (E.getRt(m).deps || []).includes(n._nm) && !linked.has(m.id)) row('used by', m);
    }
    const LBL = {
      in: '→ in',
      out: 'out →',
      inflow: 'inflow',
      outflow: 'outflow',
      drains: 'drains',
      fills: 'fills',
      uses: 'uses',
      'used by': 'used by'
    };
    // what this block can take in and send out
    const io = E.ioOf(n),
      chips = arr =>
        h(
          'div',
          { cls: 'ioc' },
          arr.slice(0, 10).map(x => h('span', { cls: 'chip' }, x)),
          arr.length > 10
            ? h('span', { cls: 'chip', title: arr.slice(10).join(', ') }, '+' + (arr.length - 10) + ' more')
            : null
        );
    box.append(
      h('div', { cls: 'ih sub' }, 'INPUT / OUTPUT'),
      h(
        'div',
        { cls: 'iob' },
        h('div', { cls: 'ior' }, h('span', { cls: 'ik' }, 'takes'), h('span', {}, io.inp)),
        io.takesFrom && io.takesFrom.length ? chips(io.takesFrom) : null,
        h('div', { cls: 'ior' }, h('span', { cls: 'ik' }, 'sends'), h('span', {}, io.out)),
        io.sendsTo.length ? h('div', { cls: 'ior' }, h('span', { cls: 'ik' }, 'views'), chips(io.sendsTo)) : null
      )
    );
    box.append(
      h('div', { cls: 'ih sub' }, 'CONNECTIONS', h('span', { cls: 'id' }, String(rows.filter(r => r.m).length)))
    );
    const list = h('div', { cls: 'cxl' });
    for (const r of rows) {
      if (!r.m) continue;
      const v = h('span', { cls: 'cv' }, live(r.m));
      if (r.m._nm)
        ui.syncers.push(() => {
          v.textContent = live(r.m);
        });
      const sign =
        r.l && r.l.sign
          ? h(
              'button',
              {
                cls: 'sg',
                'data-tip': 'Flip polarity',
                on: {
                  click: () => {
                    r.l.sign = r.l.sign === '+' ? '-' : '+';
                    E.touch();
                    E.commit();
                    ui.refresh();
                  }
                }
              },
              r.l.sign === '-' ? '−' : '+'
            )
          : h('span', { cls: 'sg off' }, r.kind === 'uses' || r.kind === 'used by' ? '·' : '');
      const del = r.l
        ? h(
            'button',
            {
              cls: 'x',
              'data-tip': 'Remove link',
              on: {
                click: () => {
                  E.doc.links = E.doc.links.filter(q => q !== r.l);
                  E.touch();
                  E.commit();
                  ui.refresh();
                }
              }
            },
            '×'
          )
        : h('span', { cls: 'x' });
      list.append(
        h('div', { cls: 'cxr' + (r.l ? '' : ' imp') }, h('span', { cls: 'ck' }, LBL[r.kind]), sign, pill(r.m), v, del)
      );
    }
    if (!list.children.length)
      list.append(
        h(
          'p',
          { cls: 'help', style: 'margin:2px 0' },
          'Not connected. Drag from the ○ handle on the right edge, or pick a target below.'
        )
      );
    box.append(list);
    // quick link, both directions: pull an input from another node
    const srcs = E.doc.nodes.filter(m => !linksIn.some(l => l.from === m.id) && E.canLink(m, n));
    if (srcs.length) {
      const sel = h(
        'select',
        {
          on: {
            change: e => {
              const r = E.addLink(e.target.value, n.id);
              if (r) {
                E.commit();
                ui.toast('linked from ' + nameOf(E.byId(e.target.value)));
              }
              ui.refresh();
            }
          }
        },
        h('option', { value: '' }, '← link input from…'),
        srcs.map(m => h('option', { value: m.id }, `${nameOf(m)}  ·  ${E.type(m).label.toLowerCase()}`))
      );
      box.append(h('div', { cls: 'vrow' }, sel));
    } else if (!E.type(n).noIn && E.type(n).sink)
      box.append(
        h(
          'p',
          { cls: 'help', style: 'margin:2px 0' },
          'Nothing on the canvas can feed this view yet. Add one of the sources above.'
        )
      );
    // quick link: send this node's output into another node
    if (!E.type(n).sink) {
      const cands = E.doc.nodes.filter(m => !linksOut.some(l => l.to === m.id) && E.canLink(n, m));
      if (cands.length) {
        const sel = h(
          'select',
          {
            on: {
              change: e => {
                const r = E.addLink(n.id, e.target.value);
                if (r) {
                  E.commit();
                  ui.toast('linked to ' + nameOf(E.byId(e.target.value)));
                }
                ui.refresh();
              }
            }
          },
          h('option', { value: '' }, 'link output to… →'),
          cands.map(m => h('option', { value: m.id }, `${nameOf(m)}  ·  ${E.type(m).label.toLowerCase()}`))
        );
        box.append(h('div', { cls: 'vrow' }, sel));
      }
      // create a new block already fed by this one (views that can draw it, and operators)
      const probe = q => ({ id: '__probe', type: q.name, props: E.defaults(q.name) });
      const kinds = Object.values(E.types).filter(
        q => E.shown(q) && (q.sink || q.group === 'OPERATORS') && !q.noIn && !q.noLinks && E.canLink(n, probe(q))
      );
      if (kinds.length && E.type(n).group !== 'NOTATION') {
        const mk = e => {
          const q = E.types[e.target.value];
          if (!q) return;
          const m = E.addNode(q.name, n.x + n.w + 60, n.y);
          E.addLink(n.id, m.id);
          E.commit();
          E.sel.clear();
          E.sel.add(m.id);
          ui.refresh();
          ui.toast('added ' + q.label.toLowerCase() + ' fed by ' + nameOf(n));
        };
        const sel = h(
          'select',
          { on: { change: mk } },
          h('option', { value: '' }, '+ new block fed by this…'),
          h(
            'optgroup',
            { label: 'views' },
            kinds.filter(q => q.sink).map(q => h('option', { value: q.name }, q.label))
          ),
          h(
            'optgroup',
            { label: 'operators' },
            kinds.filter(q => !q.sink).map(q => h('option', { value: q.name }, q.label))
          )
        );
        box.append(h('div', { cls: 'vrow' }, sel));
      }
    }
    return box;
  };
  // per-node accent colour (header tint, selection, label accent); blank = group colour
  const ACC = ['#2f6fde', '#d5562b', '#0f9d6e', '#b8458f', '#d99a00', '#6b5bd6', '#1b9aaa', '#555555'];
  const accentBox = n => {
    const row = h('div', { cls: 'vrow sw' }, h('span', { cls: 'ax' }, 'tint'));
    const mk = c =>
      h(
        'button',
        {
          cls: 'swc' + ((n.accent || '') === c ? ' on' : ''),
          style: c ? 'background:' + c : '',
          'data-tip': c ? c : 'group colour',
          on: {
            click: () => {
              if (c) n.accent = c;
              else delete n.accent;
              E.touch();
              E.commit();
              ui.refresh();
            }
          }
        },
        c ? '' : '×'
      );
    row.append(
      mk(''),
      ...ACC.map(mk),
      h('input', {
        type: 'color',
        value: n.accent || '#2f6fde',
        title: 'custom colour',
        on: {
          change: e => {
            n.accent = e.target.value;
            E.touch();
            E.commit();
            ui.refresh();
          }
        }
      })
    );
    return row;
  };
  // per-node viewport: limits, grid, log axes; empty = auto
  const viewportBox = n => {
    const vp = n.vp || {},
      box = h('div', { cls: 'vp' }),
      A = E.R.axCache.get(n);
    const set = (k, v) => {
      n.vp = Object.assign({}, n.vp, { [k]: v });
      if (v === '' || v === false || v == null) delete n.vp[k];
      if (!Object.keys(n.vp).length) delete n.vp;
      E.touch();
      commitSoon();
    };
    const pair = axis => {
      const k = axis + 'lim',
        cur = E.R.lim(vp[k]),
        auto = A ? (axis === 'x' ? A.xr : A.yr) : [0, 1];
      const inp = j =>
        h('input', {
          type: 'text',
          value: cur ? E.fmt(cur[j]) : '',
          placeholder: E.fmt(auto[j]),
          spellcheck: false,
          on: {
            change: () => {
              const a = lo.value.trim(),
                b = hi.value.trim();
              set(k, a !== '' && b !== '' ? a + ',' + b : '');
            }
          }
        });
      const lo = inp(0),
        hi = inp(1);
      ui.syncers.push(() => {
        const B = E.R.axCache.get(n);
        if (B) {
          const r = axis === 'x' ? B.xr : B.yr;
          lo.placeholder = E.fmt(r[0]);
          hi.placeholder = E.fmt(r[1]);
        }
      });
      return h(
        'div',
        { cls: 'vrow' },
        h('span', { cls: 'ax' }, axis),
        lo,
        h('span', { cls: 'dim' }, '→'),
        hi,
        h(
          'label',
          { cls: 'tg', title: 'log ' + axis },
          h('input', {
            type: 'checkbox',
            checked: !!vp['log' + axis],
            on: { change: e => set('log' + axis, e.target.checked) }
          }),
          h('span', {}, 'log')
        )
      );
    };
    box.append(
      h(
        'div',
        { cls: 'ih sub' },
        'VIEWPORT',
        h('span', { cls: 'id' }, n.vp && (n.vp.xlim || n.vp.ylim) ? 'fixed' : 'auto')
      ),
      pair('x'),
      pair('y')
    );
    box.append(
      h(
        'div',
        { cls: 'vrow' },
        h(
          'label',
          { cls: 'tg' },
          h('input', {
            type: 'checkbox',
            checked: E.kind(n) === 'calc' ? !vp.nogrid : !!vp.grid, // the calculator starts with its grid on
            on: {
              change: e => (E.kind(n) === 'calc' ? set('nogrid', !e.target.checked) : set('grid', e.target.checked))
            }
          }),
          h('span', {}, 'grid')
        ),
        h('span', { style: 'flex:1' }),
        h(
          'button',
          {
            cls: 'lk',
            'data-tip': 'Freeze the current ranges',
            on: {
              click: () => {
                const B = E.R.axCache.get(n);
                if (!B) return;
                const f = v => +v.toPrecision(4);
                n.vp = Object.assign({}, n.vp, {
                  xlim: f(B.xr[0]) + ',' + f(B.xr[1]),
                  ylim: f(B.yr[0]) + ',' + f(B.yr[1])
                });
                E.touch();
                E.commit();
                ui.refresh();
              }
            }
          },
          'lock'
        ),
        h(
          'button',
          {
            cls: 'lk',
            'data-tip': 'Back to automatic ranges',
            on: {
              click: () => {
                if (n.vp) {
                  delete n.vp.xlim;
                  delete n.vp.ylim;
                }
                E.touch();
                E.commit();
                ui.refresh();
              }
            }
          },
          'auto'
        )
      )
    );
    // labels and legend
    const txt = (k, ph) =>
      h('input', {
        type: 'text',
        value: vp[k] || '',
        placeholder: ph,
        spellcheck: false,
        on: {
          change: e => {
            set(k, e.target.value.trim());
            E.touch();
          }
        }
      });
    box.append(
      h('div', { cls: 'ih sub' }, 'LABELS'),
      h('div', { cls: 'vrow' }, h('span', { cls: 'ax' }, 'title'), txt('title', 'none')),
      h('div', { cls: 'vrow' }, h('span', { cls: 'ax' }, 'x'), txt('xl', 'x axis label, e.g. time (days)')),
      h('div', { cls: 'vrow' }, h('span', { cls: 'ax' }, 'y'), txt('yl', 'y axis label, e.g. cells / mL'))
    );
    const legSel = h(
      'select',
      { on: { change: e => set('leg', e.target.value) } },
      [
        ['', 'freest corner'],
        ['tr', 'top right'],
        ['tl', 'top left'],
        ['br', 'bottom right'],
        ['bl', 'bottom left'],
        ['off', 'hidden']
      ].map(([v, l]) => h('option', { value: v, selected: (vp.leg || '') === v }, l))
    );
    box.append(
      h(
        'div',
        { cls: 'vrow' },
        h('span', { cls: 'ax' }, 'key'),
        legSel,
        h(
          'label',
          { cls: 'tg', title: 'Colour each series (dash styles stay, so it still prints in B&W)' },
          h('input', {
            type: 'checkbox',
            checked: E.R.colorOn(n),
            on: { change: e => set('color', e.target.checked) }
          }),
          h('span', {}, 'colour')
        )
      )
    );
    box.append(
      h(
        'p',
        { cls: 'help', style: 'margin-top:2px' },
        'Select the graph, then scroll in it to zoom and drag to pan (⇧ scroll: x only). Double-click resets. ⌥ does the same without selecting.'
      )
    );
    return box;
  };
  ui.renameInline = n => {
    const sc = E.view.toScreen(n.x, n.y),
      z = E.cam.z,
      wr = $('#wrap').getBoundingClientRect();
    const inp = h('input', { cls: 'rn-float', type: 'text', value: nameOf(n), spellcheck: false });
    Object.assign(inp.style, {
      left: wr.left + sc[0] + 16 * z + 'px',
      top: wr.top + sc[1] + 'px',
      width: Math.max(80, (n.w - 30) * z) + 'px',
      height: E.R.TB * z + 'px',
      fontSize: Math.max(10, 9.5 * z) + 'px'
    });
    document.body.append(inp);
    inp.focus();
    inp.select();
    const done = ok => {
      if (!inp.isConnected) return;
      if (ok) {
        const v = inp.value.trim();
        const auto = (E.type(n).title ? E.type(n).title(n) : '').trim();
        if (!v || v === auto) delete n.label;
        else n.label = v;
        E.touch();
        E.commit();
      }
      inp.remove();
      ui.refresh();
    };
    inp.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Enter') done(true);
      if (e.key === 'Escape') done(false);
    });
    inp.addEventListener('blur', () => done(true));
  };
  const linkPanel = (ins, l) => {
    const a = E.byId(l.from),
      b = E.byId(l.to),
      data = E.linkKind(a, b) === 'data';
    setAccent(E.colorOf(a));
    ins.append(
      h(
        'div',
        { cls: 'ih' },
        h('span', { cls: 'chip', style: 'background:' + E.colorOf(a) }),
        h('span', { cls: 'ttl' }, E.type(a).fc && E.type(b).fc ? 'FLOW ARROW' : data ? 'DATA LINK' : 'CAUSAL LINK')
      )
    );
    ins.append(h('div', { cls: 'conn' }, pill(a), '→', pill(b)));
    const fcl = E.type(a).fc && E.type(b).fc;
    if (fcl) {
      ins.append(
        h(
          'p',
          { cls: 'help' },
          a.type === 'fc_decision'
            ? 'The token takes this arrow when the test is ' + (l.sign === '-' ? 'false (no).' : 'true (yes).')
            : 'Control flow: the token takes the first solid arrow out of a block.'
        )
      );
      if (a.type === 'fc_decision')
        ins.append(
          h(
            'div',
            { cls: 'seg' },
            [
              ['+', 'yes'],
              ['-', 'no']
            ].map(([s, t]) =>
              btn(
                t,
                () => {
                  l.sign = s;
                  E.touch();
                  E.commit();
                  ui.refresh();
                },
                (l.sign === '-') === (s === '-') ? 'on' : ''
              )
            )
          )
        );
      ins.append(
        h(
          'label',
          { cls: 'fld chk' },
          h('input', {
            type: 'checkbox',
            checked: !!l.dash,
            on: {
              change: e => {
                l.dash = e.target.checked;
                E.touch();
                E.commit();
              }
            }
          }),
          h('span', {}, 'dashed: drawn only (a residual or data path the token skips)')
        )
      );
    }
    if (!data && !fcl) {
      ins.append(h('p', { cls: 'help' }, '+ moves with, − moves against. Keys + / − / D.'));
      ins.append(
        h(
          'div',
          { cls: 'seg' },
          ['+', '-', ''].map(s =>
            btn(
              s === '-' ? '−' : s || 'none',
              () => {
                l.sign = s;
                E.touch();
                E.commit();
                ui.refresh();
              },
              l.sign === s ? 'on' : ''
            )
          )
        )
      );
      ins.append(
        h(
          'label',
          { cls: 'fld chk' },
          h('input', {
            type: 'checkbox',
            checked: !!l.delay,
            on: {
              change: e => {
                l.delay = e.target.checked;
                E.touch();
                E.commit();
              }
            }
          }),
          h('span', {}, 'delay ‖')
        )
      );
    }
    if (!E.R.portLink(a, b))
      ins.append(
        field(
          'curvature',
          h('input', {
            type: 'range',
            min: -0.6,
            max: 0.6,
            step: 0.01,
            value: l.bend || 0,
            on: {
              input: e => {
                l.bend = +e.target.value;
                E.touch();
                commitSoon();
              }
            }
          })
        )
      );
    ins.append(
      h(
        'div',
        { cls: 'btns' },
        btn('REVERSE', () => {
          [l.from, l.to] = [l.to, l.from];
          E.touch();
          E.commit();
          ui.refresh();
        }),
        btn(
          'DELETE',
          () => {
            E.doc.links = E.doc.links.filter(x => x !== l);
            E.selLink = null;
            E.touch();
            E.commit();
            ui.refresh();
          },
          'warn'
        )
      )
    );
  };
  const docPanel = ins => {
    const d = E.doc,
      s = d.sim;
    ins.append(
      h(
        'div',
        { cls: 'ih' },
        h('span', { cls: 'ttl' }, 'MODEL'),
        h('span', { cls: 'id' }, `${d.nodes.length} nodes · ${d.links.length} links`)
      )
    );
    ins.append(
      field(
        'title',
        h('input', {
          type: 'text',
          value: d.title,
          on: {
            input: e => {
              d.title = e.target.value;
              $('#title').value = d.title;
              commitSoon();
            }
          }
        })
      )
    );
    ins.append(
      h('div', { cls: 'ih sub' }, 'SIMULATION', h('span', { cls: 'id' }, E.anyRunning() ? 'running' : 'paused'))
    );
    const num = (lab, key, min, def = 0) =>
      field(
        lab,
        h('input', {
          type: 'number',
          value: s[key] ?? def,
          step: 'any',
          on: {
            input: e => {
              const v = parseFloat(e.target.value);
              if (Number.isFinite(v) && v >= min) {
                s[key] = v;
                commitSoon();
              }
            }
          }
        })
      );
    const sel = (lab, key, opts, cast) =>
      field(
        lab,
        h(
          'select',
          {
            on: {
              change: e => {
                s[key] = cast(e.target.value);
                E.commit();
              }
            }
          },
          opts.map(o => h('option', { value: o, selected: String(o) === String(s[key]) }, String(o)))
        )
      );
    ins.append(
      h('div', { cls: 'two' }, num('step dt', 'dt', 1e-6), sel('method', 'method', ['euler', 'rk4', 'stiff'], String))
    );
    ins.append(
      h(
        'div',
        { cls: 'two' },
        sel(
          'speed',
          'speed',
          [...new Set([0.25, 0.5, 1, 2, 4, 8, 16, 32, 64, +s.speed || 1])].sort((a, b) => a - b),
          Number
        ),
        num('stop at t (0 = never)', 'T', 0)
      )
    );
    ins.append(
      h(
        'div',
        { cls: 'two' },
        num('random seed', 'seed', -1e9, 1),
        field(
          'accuracy',
          btn(
            'CHECK dt',
            () => {
              const r = E.sd.dtCheck();
              if (!r) return ui.toast('nothing to check: add a stock or an equation block first');
              ui.toast(
                r.ok
                  ? `dt = ${r.h} looks fine: halving it changes ${r.nm} by ${(r.rel * 100).toFixed(2)}% over t = ${r.T}`
                  : `dt = ${r.h} is too large: halving it changes ${r.nm} by ${Number.isFinite(r.rel) ? (r.rel * 100).toFixed(1) + '%' : 'everything (it blows up)'}. Try dt = ${+(r.h / 2).toPrecision(2)}${s.method !== 'rk4' ? ' or RK4' : ''}.`
              );
            },
            '',
            'check'
          )
        )
      )
    );
    ins.append(
      h(
        'div',
        { cls: 'two' },
        field(
          'time unit',
          h('input', {
            type: 'text',
            value: s.timeUnit || '',
            placeholder: 'e.g. year',
            spellcheck: false,
            on: {
              change: e => {
                s.timeUnit = e.target.value.trim();
                if (!s.timeUnit) delete s.timeUnit;
                E.commit();
              }
            }
          })
        ),
        field(
          'units',
          btn(
            'CHECK units',
            () => {
              const r = E.units.check();
              if (!E.sub.nodes().some(n => n.props && n.props.unit))
                return ui.toast('no units set: give stocks, flows and parameters a unit to check them');
              if (!r.length) return ui.toast('units are consistent');
              E.sel.clear();
              E.sel.add(r[0].id);
              ui.refresh();
              ui.toast(r[0].msg + (r.length > 1 ? ` (and ${r.length - 1} more)` : ''));
            },
            '',
            'check'
          )
        )
      )
    );
    ins.append(
      h(
        'div',
        { cls: 'btns' },
        btn(
          E.anyRunning() ? 'PAUSE ALL' : 'RUN ALL',
          () => {
            E.setAllRunning(!E.anyRunning());
            ui.refresh();
          },
          'pri',
          E.anyRunning() ? 'pause' : 'play'
        ),
        s.T > 0 ? btn('RUN TO ' + E.fmt(s.T), () => E.view.runToEnd(), '', 'play') : null,
        btn('RESTART', () => E.view.resetAll(), '', 'reset'),
        btn(
          'CLEAR',
          () => {
            io.load({ nodes: [], links: [], title: 'untitled' });
            ui.toast('cleared · ⌘Z to undo');
          },
          'warn',
          'trash'
        )
      )
    );
    ins.append(h('div', { cls: 'ih sub' }, 'DISPLAY'));
    ins.append(
      h(
        'label',
        { cls: 'fld chk' },
        h('input', {
          type: 'checkbox',
          checked: s.implicit !== false,
          on: {
            change: e => {
              s.implicit = e.target.checked;
              E.commit();
            }
          }
        }),
        h('span', {}, 'equation links')
      )
    );
    ins.append(
      h(
        'label',
        { cls: 'fld chk' },
        h('input', {
          type: 'checkbox',
          checked: s.loopLabels !== false,
          on: {
            change: e => {
              s.loopLabels = e.target.checked;
              E.commit();
            }
          }
        }),
        h('span', {}, 'loop labels R / B')
      )
    );
    ins.append(
      h(
        'label',
        { cls: 'fld chk' },
        h('input', {
          type: 'checkbox',
          checked: s.caption !== false,
          on: {
            change: e => {
              s.caption = e.target.checked;
            }
          }
        }),
        h('span', {}, 'caption on PNG')
      )
    );
    E.loops.update();
    const L = E.loops.list;
    if (L.length) {
      ins.append(
        h(
          'div',
          { cls: 'ih sub' },
          'FEEDBACK LOOPS',
          h('span', { cls: 'id' }, `${L.filter(l => l.sign > 0).length} R · ${L.filter(l => l.sign < 0).length} B`)
        )
      );
      const box = h('div', { cls: 'loops' });
      L.slice(0, 60).forEach((lp, i) =>
        box.append(
          h(
            'div',
            {
              cls: 'lp' + (E.loops.sel === i ? ' on' : ''),
              on: {
                click: () => {
                  E.loops.select(E.loops.sel === i ? -1 : i);
                  ui.refresh();
                }
              }
            },
            h('b', {}, lp.label),
            ' ' +
              lp.nodes
                .map(id => {
                  const m = E.byId(id);
                  return m ? nameOf(m) : '?';
                })
                .join(' → ') +
              ' ↺'
          )
        )
      );
      ins.append(box);
    }
    const every = d === E.doc ? E.sub.nodes() : d.nodes,
      sdn = every.filter(E.sd.isEl),
      cells = every.filter(n => E.getRt(n).cell);
    if (sdn.length || cells.length) {
      ins.append(h('div', { cls: 'ih sub' }, 'EQUATIONS'));
      const lines = [];
      for (const n of sdn.filter(n => n.type === 'stock')) {
        const inf = sdn.filter(f => f.type === 'flow' && f.props.to === n.id).map(f => f.props.name),
          out = sdn.filter(f => f.type === 'flow' && f.props.from === n.id).map(f => f.props.name);
        lines.push(
          `d${n.props.name}/dt = ${[...inf, ...out.map(o => '−' + o)].join(' + ').replace(/\+ −/g, '− ') || '0'}    ${n.props.name}(0) = ${n.props.init}`
        );
      }
      for (const n of sdn.filter(n => n.type === 'flow' || n.type === 'var' || n.type === 'lookup'))
        lines.push(
          n.type === 'lookup'
            ? `${n.props.name} = table(${n.props.input}; ${n.props.pts})`
            : `${n.props.name} = ${n.props.eq}`
        );
      for (const n of sdn.filter(n => n.type === 'delay'))
        lines.push(
          `${n.props.name} = ${n.props.kind === 'pipeline' ? `(${n.props.input})(t − ${n.props.time})` : `${n.props.kind === 'smooth3' ? 'DELAY3' : 'SMOOTH'}(${n.props.input}, ${n.props.time})`}`
        );
      for (const n of sdn.filter(n => n.type === 'noise'))
        lines.push(
          `${n.props.name} = ${n.props.mean} + ${n.props.sd}·${n.props.kind}(seed ${n.props.seed}${n.props.kind === 'pink' ? ', τ ' + n.props.tau : ''})`
        );
      for (const n of sdn.filter(n => n.type === 'param')) lines.push(`${n.props.name} = ${n.props.value}`);
      for (const n of cells) lines.push(...E.blockLines(n));
      ins.append(
        h('pre', { cls: 'eqs' }, lines.join('\n')),
        h(
          'div',
          { cls: 'btns' },
          btn(
            'COPY',
            () => {
              navigator.clipboard?.writeText(lines.join('\n'));
              ui.toast('equations copied');
            },
            '',
            'copy'
          )
        )
      );
    }
    if (!d.nodes.length)
      ins.append(
        h(
          'p',
          { cls: 'help' },
          'Empty canvas. Press ⌘K, drag from the library, or open the Theory view for a guided start.'
        )
      );
  };

  // outline: every node, grouped by category, with run / focus / delete
  let outQ = '';
  const outlinePanel = ins => {
    const q = h('input', {
      type: 'text',
      placeholder: 'Filter',
      value: outQ,
      spellcheck: false,
      on: {
        input: e => {
          outQ = e.target.value.toLowerCase();
          fill();
        }
      }
    });
    ins.append(
      h(
        'div',
        { cls: 'ih' },
        h('span', { cls: 'ttl' }, 'OUTLINE'),
        h('span', { cls: 'id' }, String(E.doc.nodes.length))
      ),
      h('label', { cls: 'filt' }, iconEl('search', 12), q)
    );
    const body = h('div');
    ins.append(body);
    E.sub.outline(ins);
    const fill = () => {
      body.innerHTML = '';
      if (!E.doc.nodes.length) return body.append(h('p', { cls: 'help' }, 'No nodes yet.'));
      for (const g of GROUPS) {
        const ns = E.doc.nodes.filter(
          n => E.type(n).group === g && (!outQ || (nameOf(n) + ' ' + n.type).toLowerCase().includes(outQ))
        );
        if (!ns.length) continue;
        body.append(
          h('div', { cls: 'pg open', style: 'cursor:default' }, chip(g), g, h('span', { cls: 'n' }, String(ns.length)))
        );
        for (const n of ns) {
          const anim = E.animated(n),
            run = anim && E.isRunning(n);
          const row = h(
            'div',
            { cls: 'on-row' + (E.sel.has(n.id) ? ' sel' : ''), title: 'click: select · double-click name: rename' },
            h('span', { cls: 'glyph', style: 'color:' + E.colorOf(n) }, glyph(E.kind(n))),
            h('span', { cls: 'nm' }, nameOf(n)),
            n.props.name !== undefined || n.props.title !== undefined
              ? h('span', { cls: 'dim' }, E.type(n).label.toLowerCase())
              : null
          );
          const ib = (icon, tip, fn, keep) => {
            const b = h('button', {
              cls: 'ib' + (keep ? ' keep' : ''),
              'data-tip': tip,
              on: {
                click: e => {
                  e.stopPropagation();
                  fn();
                }
              }
            });
            b.innerHTML = E.icon(icon, 12);
            return b;
          };
          if (anim)
            row.append(
              ib(
                run ? 'pause' : 'play',
                run ? 'Pause' : 'Run',
                () => {
                  E.togglePause(n);
                  E.commit();
                  ui.refresh();
                },
                !run
              )
            );
          row.append(
            ib('target', 'Zoom to', () => E.view.fit([n])),
            ib('trash', 'Delete', () => {
              E.delNodes([n.id]);
              E.sel.delete(n.id);
              E.commit();
              ui.refresh();
            })
          );
          row.onclick = e => {
            if (!e.shiftKey) E.sel.clear();
            E.sel.has(n.id) ? E.sel.delete(n.id) : E.sel.add(n.id);
            E.selLink = null;
            ui.refresh();
          };
          row.ondblclick = e => {
            const nmEl = row.querySelector('.nm');
            if (e.target !== nmEl) return E.view.fit([n]);
            const inp = h('input', { cls: 'rn', type: 'text', value: nameOf(n), spellcheck: false });
            nmEl.replaceWith(inp);
            inp.focus();
            inp.select();
            const fin = ok => {
              if (ok) {
                const v = inp.value.trim();
                if (v && v !== nameOf(n)) n.label = v;
                else if (!v) delete n.label;
                E.touch();
                E.commit();
              }
              ui.refresh();
            };
            inp.onkeydown = ev => {
              ev.stopPropagation();
              if (ev.key === 'Enter') fin(true);
              if (ev.key === 'Escape') fin(false);
            };
            inp.onblur = () => fin(true);
          };
          body.append(row);
        }
      }
    };
    fill();
  };

  // theory: notes for the selected node, else the complexity map
  const theoryPanel = (ins, n) => {
    const TH = E.theory;
    if (n && TH.types[E.kind(n)]) {
      const t = E.type(n),
        x = TH.types[E.kind(n)];
      ins.append(
        h(
          'div',
          { cls: 'ih' },
          h('span', { cls: 'chip', style: 'background:' + E.colorOf(n) }),
          h('span', { cls: 'ttl' }, t.label.toUpperCase()),
          h('span', { cls: 'tag' }, 'THEORY')
        )
      );
      const box = h('div', { cls: 'th' });
      box.append(h('p', {}, h('b', {}, x.idea)));
      if (x.eq) box.append(h('div', { cls: 'eq' }, x.eq));
      if (x.fig) {
        const f = h('div', { cls: 'tfw' });
        try {
          f.innerHTML = x.fig();
        } catch (e) {
          f.textContent = '';
        }
        box.append(h('h4', {}, 'FIGURE'), f);
        if (x.cap) box.append(h('p', { cls: 'cap' }, x.cap));
      }
      if (x.read) box.append(h('h4', {}, 'HOW TO READ IT'), h('p', {}, x.read));
      if (x.try) box.append(h('h4', {}, 'TRY'), h('p', {}, x.try));
      const rel = TH.concepts.filter(c => c.nodes.includes(E.kind(n)));
      if (rel.length)
        box.append(
          h('h4', {}, 'SHOWS'),
          h(
            'div',
            { cls: 'conn', style: 'margin:0' },
            rel.map(c =>
              h(
                'span',
                {
                  cls: 'pill',
                  on: {
                    click: () => {
                      E.sel.clear();
                      ui.refresh();
                    }
                  }
                },
                h('span', { cls: 'chip', style: 'background:' + E.cat[c.col] }),
                c.name
              )
            )
          )
        );
      if (x.ref) box.append(h('h4', {}, 'READ'), h('p', { cls: 'ref' }, x.ref));
      if (x.math && E.tex) {
        const m = h('div', { cls: 'tex' });
        m.innerHTML = E.tex(x.math);
        box.append(h('h4', {}, 'MATH FORMULATION'), m);
        if (['stock', 'flow', 'var', 'delay', 'ode'].includes(n.type)) {
          const sm = E.doc.sim,
            h0 = n.type === 'ode' && !E.getRt(n).joined ? +n.props.dt || 0.01 : +sm.dt || 0.05;
          box.append(
            h(
              'p',
              { cls: 'cap' },
              `In this model: Δt = ${h0}, ${(sm.method || 'rk4').toUpperCase()}.` +
                (n.type === 'stock'
                  ? ' A non-negative stock never goes below 0: when its outflows would empty it within a step, they are scaled down together, and the receiving stocks get only what actually left.'
                  : '')
            )
          );
        }
      }
      ins.append(box);
      return;
    }
    ins.append(
      h(
        'div',
        { cls: 'ih' },
        h('span', { cls: 'ttl' }, 'COMPLEXITY'),
        h('span', { cls: 'id' }, 'select a node for its notes')
      )
    );
    const map = h('div', { cls: 'map' });
    map.innerHTML = TH.mapSVG();
    ins.append(map);
    ins.append(
      h(
        'p',
        { cls: 'help' },
        'Complex systems live between order and noise. Each card: one idea, its nodes, a worked model.'
      )
    );
    for (const c of TH.concepts) {
      const tpl = E.templates.find(t => t.name === c.tpl && E.shownTpl(t));
      const cn = c.nodes.filter(tp => E.defOf(tp) && E.shown(E.defOf(tp)));
      if (!cn.length) continue;
      ins.append(
        h(
          'div',
          { cls: 'cc' },
          h('div', { cls: 'hd' }, h('span', { cls: 'chip', style: 'background:' + E.cat[c.col] }), c.name),
          h('div', { cls: 'q' }, c.q + ' ' + c.d),
          h(
            'div',
            { cls: 'nodes' },
            cn.map(tp =>
              h(
                'span',
                { cls: 'pill', title: 'add ' + E.defOf(tp).label, on: { click: () => ui.addAtCenter(tp) } },
                h('span', { cls: 'glyph', style: 'color:' + E.cat[E.defOf(tp).group] }, glyph(tp)),
                E.defOf(tp).label
              )
            ),
            tpl
              ? h(
                  'span',
                  { cls: 'pill', style: 'margin-left:auto', on: { click: () => E.io.loadTemplate(tpl) } },
                  iconEl('play', 10),
                  'open model'
                )
              : null
          )
        )
      );
    }
  };
  let rs = 0;
  ui.refreshSoon = () => {
    cancelAnimationFrame(rs);
    rs = requestAnimationFrame(ui.refresh);
  };
  // the header button shows what a press will do
  let playing = null;
  ui.playState = () => {
    const on = E.anyRunning();
    if (on === playing) return;
    playing = on;
    const b = $('#playb'),
      word = on ? 'Pause' : 'Play';
    b.innerHTML = E.icon(on ? 'pause' : 'play') + `<span class="lbl">${word}</span>`;
    b.setAttribute('aria-label', word);
  };
  // the record button: its icon writes a trace for as long as something is being recorded
  ui.recState = () => {
    const b = $('#recv'),
      on = !!E.view.rec,
      tip = on ? 'Stop and save the video' : 'Record a video of the whole net';
    b.classList.toggle('rec', on);
    b.dataset.tip = tip;
    b.setAttribute('aria-label', tip);
    b.setAttribute('aria-pressed', on);
  };
  ui.sync = () => {
    ui.playState();
    for (const f of ui.syncers) f();
  };

  // ---------- quick-add menu ----------
  ui.quickAdd = (sx, sy, wx, wy, fromId, cmd) => {
    const m = $('#menu');
    m.innerHTML = '';
    m.style.left = sx + 'px';
    m.style.top = sy + 'px';
    m.style.bottom = 'auto';
    m.style.maxHeight = '';
    m.classList.add('on');
    const q = h('input', { type: 'text', placeholder: fromId ? 'add + link…' : 'add node…', spellcheck: false });
    const list = h('div', { cls: 'ml' });
    const src = fromId && E.byId(fromId);
    const types = [
      ...E.palette(''),
      ...Object.values(E.kinds).map(k => ({ ...k, label: E.types[k.family].label + ' · ' + k.label, sub: true }))
    ]
      .filter(t => E.shown(t) && (!src || !t.accepts || t.accepts(src)))
      .map(t => ({
        kind: 'node',
        t,
        deep: !!t.sub, // a kind of a family: listed only when something is typed
        label: t.label,
        sub: t.group,
        col: E.cat[t.group],
        g: glyph(t.name),
        hay: (t.label + ' ' + t.name + ' ' + t.group + ' ' + (t.help || '')).toLowerCase()
      }));
    if (src) types.sort((a, b) => (b.t.sink ? 1 : 0) - (a.t.sink ? 1 : 0));
    const live = cmd
      ? E.doc.nodes.map(n => ({
          kind: 'live',
          n,
          label: nameOf(n),
          sub: E.type(n).label.toLowerCase() + (E.animated(n) ? (E.isRunning(n) ? ' · running' : ' · paused') : ''),
          col: E.colorOf(n),
          g: glyph(E.kind(n)),
          hay: (nameOf(n) + ' ' + n.type + ' ' + E.type(n).label).toLowerCase()
        }))
      : [];
    const tpls = cmd
      ? E.templates
          .filter(t => t.group !== 'START' && E.shownTpl(t))
          .map(t => ({
            kind: 'tpl',
            tpl: t,
            label: t.name,
            sub: t.group.toLowerCase(),
            hay: (t.name + ' ' + t.group + ' ' + (t.note || '')).toLowerCase()
          }))
      : [];
    const HEAD = { node: 'ADD NODE', live: 'ON CANVAS', tpl: 'MODELS' };
    let idx = 0,
      items = [];
    const render = () => {
      const s = q.value.toLowerCase().trim(),
        f = a => a.filter(x => !s || x.hay.includes(s));
      items =
        cmd && !s
          ? [...types.filter(x => !x.deep), ...live]
          : [...f(types).filter(x => s || !x.deep), ...f(live), ...f(tpls)];
      idx = Math.max(0, Math.min(idx, items.length - 1));
      list.innerHTML = '';
      let last = '';
      items.forEach((x, i) => {
        if (cmd && x.kind !== last) {
          last = x.kind;
          list.append(
            h(
              'div',
              { cls: 'mh' },
              HEAD[x.kind],
              h('span', { cls: 'n' }, String(items.filter(y => y.kind === x.kind).length))
            )
          );
        }
        const el = h(
          'div',
          {
            cls: 'mi' + (i === idx ? ' on' : ''),
            on: {
              mousedown: e => {
                e.preventDefault();
                pick(x);
              },
              mousemove: () => {
                if (idx !== i) {
                  idx = i;
                  for (const c of list.querySelectorAll('.mi')) c.classList.toggle('on', c === el);
                }
              }
            }
          },
          x.kind === 'tpl' ? iconEl('grid', 12) : h('span', { cls: 'glyph', style: 'color:' + x.col }, x.g),
          x.kind === 'node' ? x.label.toUpperCase() : x.label,
          h('span', { cls: 'mg' }, x.sub)
        );
        list.append(el);
      });
      if (!items.length)
        list.append(h('div', { cls: 'mh', style: 'font-weight:400;letter-spacing:0' }, 'nothing matches'));
      list.querySelector('.mi.on')?.scrollIntoView({ block: 'nearest' });
    };
    const pick = x => {
      ui.closeMenu();
      if (!x) return;
      if (x.kind === 'tpl') return E.io.loadTemplate(x.tpl);
      if (x.kind === 'live') {
        E.sel.clear();
        E.sel.add(x.n.id);
        E.selLink = null;
        E.view.fit([x.n]);
        if (ui.view === 'add') ui.view = 'inspect';
        return ui.showSide(true);
      }
      const t = x.t,
        n = E.addNode(t.name, wx - (fromId ? 0 : t.w / 2), wy - t.h / 2);
      if (fromId) E.addLink(fromId, n.id);
      ui.keepView = true;
      E.sel.clear();
      E.sel.add(n.id);
      E.commit();
      ui.refresh();
    };
    q.addEventListener('input', () => {
      idx = 0;
      render();
    });
    q.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') {
        idx = Math.min(items.length - 1, idx + 1);
        render();
        e.preventDefault();
      } else if (e.key === 'ArrowUp') {
        idx = Math.max(0, idx - 1);
        render();
        e.preventDefault();
      } else if (e.key === 'Enter') pick(items[idx]);
      else if (e.key === 'Escape') ui.closeMenu();
      e.stopPropagation();
    });
    q.addEventListener('blur', () => setTimeout(ui.closeMenu, 120));
    m.append(q, list);
    render();
    q.focus();
    const r = m.getBoundingClientRect();
    if (r.bottom > innerHeight) m.style.top = Math.max(0, innerHeight - r.height - 8) + 'px';
    if (r.right > innerWidth) m.style.left = innerWidth - r.width - 8 + 'px';
  };
  ui.openCmd = () => {
    const r = $('#cmd').getBoundingClientRect(),
      c = E.view.center();
    ui.quickAdd(r.left, r.bottom + 6, c[0], c[1], null, true);
    const m = $('#menu');
    m.classList.add('wide');
    m.style.left =
      Math.max(6, Math.min(innerWidth - m.offsetWidth - 6, r.left + r.width / 2 - m.offsetWidth / 2)) + 'px';
    m.querySelector('input').placeholder = 'Search nodes and models';
  };
  ui.closeMenu = () => {
    $('#menu').classList.remove('wide');
  };
  {
    const c = ui.closeMenu;
    ui.closeMenu = () => {
      c();
      $('#menu').classList.remove('on');
      $('#tpl')?.classList.remove('on');
    };
  }

  // ---------- templates menu ----------
  ui.templatesMenu = btnEl => {
    const m = $('#menu');
    m.innerHTML = '';
    const r = btnEl.getBoundingClientRect();
    m.style.left = Math.max(8, Math.min(r.left, innerWidth - 410)) + 'px';
    const up = r.top > innerHeight * 0.6;
    m.style.top = up ? 'auto' : r.bottom + 4 + 'px';
    m.style.bottom = up ? innerHeight - r.top + 6 + 'px' : 'auto';
    m.style.maxHeight = (up ? r.top - 16 : innerHeight - r.bottom - 16) + 'px';
    m.style.overflowY = 'auto';
    m.classList.add('on');
    let g = '';
    const list = h('div', { cls: 'ml tl' });
    for (const t of E.templates.filter(E.shownTpl)) {
      if (t.group !== g) {
        g = t.group;
        list.append(h('div', { cls: 'mh' }, g));
      }
      list.append(
        h(
          'div',
          {
            cls: 'mi',
            title: t.note || '',
            on: {
              mousedown: e => {
                e.preventDefault();
                ui.closeMenu();
                E.io.loadTemplate(t);
              }
            }
          },
          t.name,
          h('span', { cls: 'mg' }, t.note || '')
        )
      );
    }
    const close = h('input', {
      type: 'text',
      cls: 'ghost',
      on: {
        blur: () => setTimeout(ui.closeMenu, 120),
        keydown: e => {
          if (e.key === 'Escape') ui.closeMenu();
        }
      }
    });
    m.append(close, list);
    close.focus();
  };

  // ---------- overflow menu: header actions hidden at narrow widths ----------
  ui.moreMenu = btnEl => {
    const m = $('#menu');
    m.innerHTML = '';
    const r = btnEl.getBoundingClientRect();
    m.style.left = Math.max(8, Math.min(r.right - 220, innerWidth - 228)) + 'px';
    m.style.top = r.bottom + 4 + 'px';
    m.style.bottom = 'auto';
    m.style.maxHeight = '';
    m.style.width = '220px';
    m.classList.add('on');
    const list = h('div', { cls: 'ml', role: 'menu' });
    for (const [id, lab, k] of [
      ['undo', 'Undo', '⌘Z'],
      ['redo', 'Redo', '⌘⇧Z'],
      ['imp', 'Open a model file', '⌘O'],
      ['exp', 'Export JSON', '⌘S'],
      ['pngv', 'PNG of the whole net', ''],
      ['recv', E.view.rec ? 'Stop and save the video' : 'Video of the whole net', ''],
      ['view', 'PNG of the view', '⌘⇧E'],
      ['sheet', 'All graphs as one figure', ''],
      ['show', 'Guided tour', '']
    ])
      list.append(
        h(
          'div',
          {
            cls: 'mi',
            role: 'menuitem',
            on: {
              mousedown: e => {
                e.preventDefault();
                ui.closeMenu();
                m.style.width = '';
                id === 'sheet' ? E.io.sheetAll() : id === 'view' ? E.io.pngView() : $('#' + id).click();
              }
            }
          },
          lab,
          h('span', { cls: 'mg' }, k)
        )
      );
    const close = h('input', {
      type: 'text',
      cls: 'ghost',
      'aria-label': 'close menu',
      on: {
        blur: () =>
          setTimeout(() => {
            ui.closeMenu();
            m.style.width = '';
          }, 120),
        keydown: e => {
          if (e.key === 'Escape') ui.closeMenu();
        }
      }
    });
    m.append(close, list);
    close.focus();
  };

  // ---------- help ----------
  ui.toggleHelp = on => {
    const el = $('#help');
    el.classList.toggle('on', on ?? !el.classList.contains('on'));
    $('#hlp')?.classList.toggle('on', el.classList.contains('on'));
  };

  // ---------- import / export ----------
  const io = (E.io = {});
  io.download = (name, data, mime) => {
    const a = document.createElement('a');
    a.href =
      typeof data === 'string' && data.startsWith('data:')
        ? data
        : URL.createObjectURL(new Blob([data], { type: mime || 'application/octet-stream' }));
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    if (!a.href.startsWith('data:')) setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const slug = s =>
    String(s || 'eddy')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || 'eddy';
  io.exportJSON = () => {
    io.download(slug(E.doc.title) + '.eddy.json', JSON.stringify(E.share.file(), null, 1), 'application/json');
    ui.toast('exported JSON');
  };
  io.validate = d => {
    if (!d || !Array.isArray(d.nodes)) throw new Error('not an EDDY file (no nodes)');
    d = E.migrate(E.sub.closed(d));
    if (d.newer) setTimeout(() => ui.toast('this file was made by a newer EDDY: some parts may not load'), 1200);
    const part = q => {
      const nodes = q.nodes.filter(n => n && E.types[n.type] && n.id);
      for (const n of nodes) {
        n.props = Object.assign(E.defaults(n.type, n.props), n.props || {});
        const t = E.defOf(n.props[E.types[n.type].selector]) || E.types[n.type];
        n.w = +n.w || t.w;
        n.h = +n.h || t.h;
        n.x = +n.x || 0;
        n.y = +n.y || 0;
      }
      const ids = new Set(nodes.map(n => n.id));
      const links = (q.links || [])
        .filter(l => l && ids.has(l.from) && ids.has(l.to))
        .map(l => Object.assign({ id: E.uid('l'), sign: '+', bend: 0.12, delay: false }, l));
      return { nodes, links };
    };
    const { nodes, links } = part(d),
      skipped = d.nodes.length - nodes.length,
      subs = {};
    for (const [k, q] of Object.entries(d.subs || {}))
      if (q && Array.isArray(q.nodes)) subs[k] = { ...q, ...part(E.migrate({ v: d.v, ...q })) };
    return {
      subs,
      nodes,
      links,
      skipped,
      title: d.title,
      sim: d.sim,
      scen: E.sysmap.cleanScen(d.scen),
      fit: E.fit.clean(d.fit),
      opt: E.opt.clean(d.opt),
      versions: E.share.cleanVersions(d.versions)
    };
  };
  io.load = (d, name) => {
    const v = io.validate(d);
    E.view?.recStop?.(); // a video is of one model
    E.commit();
    E.doc = {
      v: E.FORMAT,
      title: v.title || name || 'imported',
      nodes: v.nodes,
      links: v.links,
      sim: Object.assign({ dt: 0.05, method: 'rk4', speed: 1 }, v.sim || {})
    };
    if (Object.keys(v.subs).length) E.doc.subs = v.subs;
    if (v.scen.length) E.doc.scen = v.scen;
    if (v.fit) E.doc.fit = v.fit;
    if (v.opt) E.doc.opt = v.opt;
    E.doc.hist = E.uid('h');
    if (v.versions.length) E.share.setVersions(v.versions);
    E.trace = null;
    E.rt.clear();
    E.sel.clear();
    E.selLink = null;
    E.sd.reset();
    E.signals.list = [];
    E.loops.sel = -1;
    E.touch();
    E.commit();
    $('#title').value = E.doc.title;
    ui.syncHeader();
    ui.refresh();
    E.view.fit();
    ui.toast(`loaded ${v.nodes.length} nodes` + (v.skipped ? ` (${v.skipped} unknown skipped)` : ''));
  };
  io.merge = d => {
    const v = io.validate(d.nodes ? d : { nodes: [] });
    if (!v.nodes.length) return;
    E.sub.merge(v.subs, v.nodes);
    const map = {},
      b = E.R.bounds(v.nodes),
      c = E.view.center();
    for (const n of v.nodes) {
      map[n.id] = E.uid();
      n.id = map[n.id];
      n.x += c[0] - b.x - b.w / 2;
      n.y += c[1] - b.y - b.h / 2;
    }
    for (const n of v.nodes)
      if (n.type === 'flow')
        for (const k of ['from', 'to']) {
          const [a, ...rest] = String(n.props[k] || '').split('/');
          n.props[k] = map[a] ? [map[a], ...rest].join('/') : '';
        }
    for (const l of v.links) {
      l.from = map[l.from];
      l.to = map[l.to];
      l.id = E.uid('l');
    }
    for (const n of v.nodes)
      if ('name' in n.props && E.doc.nodes.some(m => m.props.name === n.props.name))
        n.props.name = E.freeName(n.props.name);
    E.doc.nodes.push(...v.nodes);
    E.doc.links.push(...v.links);
    E.sel.clear();
    v.nodes.forEach(n => E.sel.add(n.id));
    E.touch();
    E.commit();
    ui.refresh();
    ui.toast(`pasted ${v.nodes.length} nodes`);
  };
  io.selJSON = () => {
    const ids = new Set(E.sel);
    for (const id of [...ids]) {
      const n = E.byId(id);
      if (n && n.type === 'frame') E.view.inFrame(n).forEach(x => ids.add(x));
    }
    const nodes = E.doc.nodes.filter(n => ids.has(n.id)),
      subs = E.sub.used(nodes);
    return {
      eddy: 1,
      v: E.FORMAT,
      ...(Object.keys(subs).length ? { subs } : {}),
      nodes,
      links: E.doc.links.filter(l => ids.has(l.from) && ids.has(l.to))
    };
  };
  io.copySel = () => {
    if (!E.sel.size) return;
    const s = JSON.stringify(io.selJSON());
    navigator.clipboard?.writeText(s).then(
      () => ui.toast('copied ' + E.sel.size + ' nodes as JSON'),
      () => ui.toast('clipboard blocked')
    );
  };
  io.readFile = file => {
    const r = new FileReader();
    r.onload = () => {
      try {
        const s = E.imp.text(r.result);
        if (E.imp.EXT.test(file.name)) {
          const m = E.imp.read(s, file.name);
          io.load(m.doc);
          const k = m.notes.length;
          ui.toast(
            `${Object.values(m.count).reduce((a, b) => a + b, 0)} elements from ${m.from}` +
              (k ? `. ${k} ${k > 1 ? 'things' : 'thing'} to check: see the import note` : '')
          );
        } else io.load(JSON.parse(s), file.name.replace(/\.(eddy\.)?json$/, ''));
      } catch (e) {
        ui.toast('import failed: ' + e.message);
      }
    };
    r.readAsArrayBuffer(file);
  };
  io.loadTemplate = t => {
    try {
      const d = t.build();
      d.title = d.title || t.name;
      io.load(d);
      E.setAllRunning(!!t.play);
      ui.refresh();
    } catch (e) {
      console.error(e);
      ui.toast('template failed: ' + e.message);
    }
  };

  // ---------- PNG ----------
  const caption = () => `${E.doc.title} · t = ${E.fmt(E.sd.t)} · EDDY`;
  io.render = (bx, scale, only) => {
    const cap = E.doc.sim.caption !== false,
      ch = cap ? 18 : 0;
    const c = document.createElement('canvas');
    c.width = Math.ceil(bx.w * scale);
    c.height = Math.ceil((bx.h + ch) * scale);
    const g = c.getContext('2d');
    g.fillStyle = '#fafafa';
    g.fillRect(0, 0, c.width, c.height);
    g.save();
    g.scale(scale, scale);
    g.translate(-bx.x, -bx.y);
    E.R.initDither(g);
    E.R.still = true;
    try {
      E.R.themed = true;
      E.R.drawScene(g, { export: true, only });
    } finally {
      E.R.themed = false;
      E.R.still = false;
    }
    g.restore();
    if (cap) {
      g.save();
      g.scale(scale, scale);
      g.fillStyle = '#000';
      g.fillRect(8, bx.h + 2, bx.w - 16, 0.8);
      E.R.text(g, caption(), 8, bx.h + 13, 8);
      g.restore();
    }
    E.R.initDither(E.view.ctx);
    return c;
  };
  // export in the theme on screen: dark mode applies the same invert + hue-rotate(180) + brightness(.92) as the CSS on #cv
  io.themed = c => {
    if (!document.documentElement.classList.contains('dark')) return c;
    const x = c.getContext('2d'),
      im = x.getImageData(0, 0, c.width, c.height),
      d = im.data,
      k = 0.92;
    for (let i = 0; i < d.length; i += 4) {
      const r = 255 - d[i],
        g = 255 - d[i + 1],
        b = 255 - d[i + 2];
      d[i] = Math.max(0, Math.min(255, (-0.574 * r + 1.43 * g + 0.144 * b) * k));
      d[i + 1] = Math.max(0, Math.min(255, (0.426 * r + 0.43 * g + 0.144 * b) * k));
      d[i + 2] = Math.max(0, Math.min(255, (0.426 * r + 1.43 * g - 0.856 * b) * k));
    }
    x.putImageData(im, 0, 0);
    return c;
  };
  // pixels per canvas unit for a drawing: sharp when small, within what a browser can hold when large
  const fine = (w, h) => Math.min(Math.max(2, Math.min(4, 2400 / w)), 12000 / Math.max(w, h));
  io.pngNodes = (ids, name) => {
    const set = new Set(ids),
      nodes = E.doc.nodes.filter(n => set.has(n.id));
    if (!nodes.length) return ui.toast('nothing selected');
    const b = E.R.drawnBounds(nodes),
      pad = 24,
      bx = { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 };
    const k = fine(bx.w, bx.h);
    savePng(io.themed(io.render(bx, k, set)), name, 'diagram exported', 96 * k);
  };
  // ---------- figures: what a node shows, without its frame, with a title, axis names and a caption ----------
  const wrap = (g, s, w, max) => {
    const out = [];
    let cur = '';
    for (const word of String(s).split(' ')) {
      if (cur && g.measureText(cur + ' ' + word).width > w) {
        out.push(cur);
        cur = word;
      } else cur = cur ? cur + ' ' + word : word;
    }
    if (cur) out.push(cur);
    if (out.length > max) {
      out.length = max;
      out[max - 1] += ' …';
    }
    return out.map(l => E.R.clipText(g, l, w));
  };
  // title and caption: which model, with which parameters, at what time
  io.figText = n => {
    const t = E.type(n),
      k = E.kind(n),
      src = E.inputs(n),
      nm = m => m.label || m.props.name || E.type(m).label,
      doc = E.doc.title,
      names = src.slice(0, 4).map(nm).join(', '),
      // a source nobody named says nothing: the model's title says more
      about = src.some(m => m.label || m.props.name) ? names : doc;
    const exprs = () =>
      String(n.props.exprs || '')
        .split('\n')
        .filter(l => !/=\s*\[/.test(l)) // table rows name nothing
        .map(l => (l.split('//')[1] || l).trim())
        .filter(Boolean)
        .slice(0, 3)
        .join(',  ');
    const plain = () => {
      if (k === 'calc') return exprs() || doc;
      if (k === 'plot') {
        const many = E.doc.nodes.filter(m => E.kind(m) === 'plot' && !m.label && !(m.vp && m.vp.title)).length > 1;
        return many && names ? `${doc}: ${names}` : doc;
      }
      return src.length || n.type === 'graph' ? `${t.label}: ${about.replace(': ', ', ')}` : n.props.name || t.label;
    };
    const title = (n.vp && n.vp.title) || n.label || plain();
    const pars = [];
    for (const m of src.length ? src : [n]) {
      if (typeof m.props.params !== 'string') continue;
      try {
        for (const p of E.parseParams(m.props.params)) pars.push(`${p.name}\u00a0=\u00a0${E.fmt(p.v)}`);
      } catch (e) {
        /* the node shows the parameter error itself */
      }
    }
    if ([n, ...src].some(m => E.sd.isEl(m)))
      for (const p of E.doc.nodes)
        if (p.type === 'param' && p._nm) pars.push(`${p._nm}\u00a0=\u00a0${E.fmt(+p.props.value)}`);
    const time = E.sd.t > 0 && [n, ...src].some(m => E.sd.isEl(m)) ? `t\u00a0=\u00a0${E.fmt(E.sd.t)}` : '';
    return {
      title,
      sub: [title.includes(doc) ? '' : doc, [...new Set(pars)].join(', '), time].filter(Boolean).join(' · ')
    };
  };
  // every figure is one journal column wide: 89 mm at 600 dpi, on white in either theme
  const FIG = 360, // width of the drawing; its type sizes are in the same units
    PAD = 8,
    COLUMN = 2100, // pixels
    DPI = 600;
  // draw what a node shows, then report its size and how to paint it with its title, legend and caption
  const layout = (n, tag, px) => {
    const R = E.R,
      t = E.type(n),
      h0 = n.h - R.TB,
      graph = n.type === 'graph',
      fixed = ['dsm', 'info', 'influence', 'scen', 'fit'].includes(E.kind(n)),
      W = !graph ? Math.max(n.w, 280) : fixed ? Math.max(FIG, n.w) : FIG,
      H = !graph ? h0 : fixed ? Math.max(h0, 200) : Math.max(150, Math.min(480, (h0 * FIG) / n.w)),
      FW = W + PAD * 2,
      s = px / FW,
      { title, sub } = io.figText(n);
    const body = document.createElement('canvas'),
      g = body.getContext('2d');
    body.width = Math.ceil(W * s);
    body.height = Math.ceil(H * s);
    g.fillStyle = '#fff';
    g.fillRect(0, 0, body.width, body.height);
    g.scale(s, s);
    const ax = R.axCache.get(n),
      tr = R.trCache.get(n),
      rt = E.getRt(n),
      held = ['A', 'g', 'geo'].map(k => [k, rt[k]]), // where the node on the canvas takes its clicks
      fig = (R.fig = []);
    fig.items = [];
    fig.notes = [];
    R.initDither(g);
    R.cur = n;
    R._clips = 0;
    try {
      t.draw(g, n, rt, W, H);
    } catch (e) {
      R.err(g, n, e);
    } finally {
      R.fig = null;
      R.cur = null;
      for (const [k, v] of held) v === undefined ? delete rt[k] : (rt[k] = v);
      ax ? R.axCache.set(n, ax) : R.axCache.delete(n);
      tr ? R.trCache.set(n, tr) : R.trCache.delete(n);
      R.initDither(E.view.ctx);
    }
    // plots that draw their own frame name their axes through axes(n)
    if (fig.length === 1 && t.axes) {
      const [x, y] = t.axes(n);
      if (!(n.vp && n.vp.xl)) fig[0].xl = fig[0].xl || x;
      if (!(n.vp && n.vp.yl)) fig[0].yl = fig[0].yl || y;
    }
    const q = document.createElement('canvas').getContext('2d'),
      inner = FW - PAD * 2;
    q.font = R.font(13, 700);
    const head = wrap(q, (tag ? `(${tag})  ` : '') + title, inner, 2);
    // legend: a wrapped row above the plot; a single line the title already names needs none
    q.font = R.font(10);
    const left = fig.length ? Math.min(...fig.map(a => a.q.e / s + a.m.l)) : 0,
      room = inner - left,
      items = fig.items.length === 1 && title.includes(fig.items[0].name) ? [] : fig.items,
      rows = [];
    let x = Infinity;
    for (const it of items) {
      const tex = it.tex ? E.mathset.box(q, it.tex, 11) : null,
        ok = tex && tex.w < room - 28;
      q.font = R.font(10);
      const name = ok ? it.name : R.clipText(q, it.name, room - 28),
        w = 26 + (ok ? tex.w : q.measureText(name).width);
      if (x + w > room) (rows.push({ h: 14, l: [] }), (x = 0));
      const r = rows[rows.length - 1];
      r.l.push({ it, x, name, tex: ok && tex });
      if (ok) r.h = Math.max(r.h, tex.up + tex.dn + 4);
      x += w + 14;
    }
    q.font = R.font(9);
    const foot = [
        ...(fig.notes.length ? wrap(q, fig.notes.join(' · '), inner, 4) : []),
        ...(E.doc.sim.caption !== false && sub ? wrap(q, sub, inner, 4) : [])
      ],
      legH = rows.reduce((a, r) => a + r.h, 0),
      top = PAD + head.length * 16 + (legH ? legH + 4 : 2),
      named = fig.some(a => a.xl),
      bot = (named ? 16 : 4) + (foot.length ? foot.length * 12 + 4 : 0) + PAD;
    // `at` is where the drawing starts, so the plots in one row of a sheet line up
    const paint = (q, ox, oy, at = top) => {
      q.save();
      q.drawImage(body, Math.round(ox + PAD * s), Math.round(oy + at * s));
      q.translate(ox, oy);
      q.scale(s, s);
      q.fillStyle = '#000';
      q.textAlign = 'left';
      q.textBaseline = 'middle';
      q.font = R.font(13, 700);
      head.forEach((l, i) => q.fillText(l, PAD, PAD + 8 + i * 16));
      let y = at - legH - 2;
      for (const r of rows) {
        const mid = y + r.h / 2;
        for (const o of r.l) {
          const x0 = PAD + left + o.x;
          R.legKey(q, o.it, o.it.i, x0, mid, n);
          q.fillStyle = '#000';
          if (o.tex) E.mathset.draw(q, o.tex, x0 + 26, mid + (o.tex.up - o.tex.dn) / 2);
          else {
            q.font = R.font(10);
            q.textAlign = 'left';
            q.textBaseline = 'middle';
            q.fillText(o.name, x0 + 26, mid);
          }
        }
        y += r.h;
      }
      q.setLineDash([]);
      q.fillStyle = '#000';
      q.textBaseline = 'middle';
      q.textAlign = 'center';
      for (const a of fig) {
        const x0 = PAD + a.q.e / s,
          y0 = at + a.q.f / s;
        for (const [name, len, up] of [
          [a.xl, a.W - a.m.l - a.m.r, 0],
          [a.yl, a.H - a.m.t - a.m.b, 1]
        ]) {
          if (!name) continue;
          let px = 11; // a long name shrinks a little before it is cut
          for (q.font = R.font(px); px > 8 && q.measureText(name).width > len; ) q.font = R.font(--px);
          q.save();
          if (up) q.translate(x0 + a.m.l - (a.tick || 20) - 16, y0 + a.m.t + len / 2);
          else q.translate(x0 + a.m.l + len / 2, y0 + a.H - a.m.b + 24);
          if (up) q.rotate(-Math.PI / 2);
          q.fillText(R.clipText(q, name, len), 0, 0);
          q.restore();
        }
      }
      q.textAlign = 'left';
      q.font = R.font(9);
      q.fillStyle = '#444';
      const y1 = at + H + (named ? 16 : 4) + 8;
      foot.forEach((l, i) => q.fillText(l, PAD, y1 + i * 12));
      q.restore();
    };
    return { s, top, under: H + bot, empty: fig.empty, paint };
  };
  const page = (w, h) => {
    const c = document.createElement('canvas'),
      q = c.getContext('2d');
    c.width = w;
    c.height = Math.ceil(h);
    q.fillStyle = '#fff';
    q.fillRect(0, 0, c.width, c.height);
    return c;
  };
  io.figure = (n, tag) => {
    const L = layout(n, tag, COLUMN),
      c = page(COLUMN, (L.top + L.under) * L.s);
    L.paint(c.getContext('2d'), 0, 0);
    c.empty = L.empty;
    return c;
  };
  // several figures on one page, lettered, one journal column each; the plots in a row line up
  io.sheet = nodes => {
    const full = nodes.filter(n => !layout(n, '', 400).empty),
      k = full.length;
    if (!k) return null;
    const cols = k <= 3 ? k : Math.ceil(Math.sqrt(k)),
      gap = 60,
      CW = Math.min(COLUMN, Math.floor((9000 - (cols - 1) * gap) / cols)),
      figs = full.map((n, i) => layout(n, k < 2 ? '' : i < 26 ? String.fromCharCode(97 + i) : String(i + 1), CW)),
      rows = [];
    for (let i = 0; i < k; i += cols) {
      const l = figs.slice(i, i + cols),
        top = Math.max(...l.map(f => f.top * f.s));
      rows.push({ l, top, h: top + Math.max(...l.map(f => f.under * f.s)) });
    }
    const c = page(cols * CW + (cols - 1) * gap, rows.reduce((a, r) => a + r.h, 0) + (rows.length - 1) * gap),
      q = c.getContext('2d');
    let y = 0;
    for (const r of rows) {
      r.l.forEach((f, i) => f.paint(q, i * (CW + gap), y, r.top / f.s));
      y += r.h + gap;
    }
    c.figures = k;
    return c;
  };
  // PNG files say how large they print: a pHYs chunk after the 33 bytes of signature and header
  const withDpi = async (blob, dpi) => {
    const src = new Uint8Array(await blob.arrayBuffer()),
      ch = new Uint8Array(21),
      v = new DataView(ch.buffer),
      ppm = Math.round(dpi / 0.0254);
    v.setUint32(0, 9);
    ch.set([112, 72, 89, 115], 4);
    v.setUint32(8, ppm);
    v.setUint32(12, ppm);
    ch[16] = 1;
    let crc = -1;
    for (let i = 4; i < 17; i++) {
      crc ^= ch[i];
      for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    v.setUint32(17, ~crc >>> 0);
    return new Blob([src.subarray(0, 33), ch, src.subarray(33)], { type: 'image/png' });
  };
  io.pngBlob = (c, dpi) => new Promise(ok => c.toBlob(b => (b ? withDpi(b, dpi).then(ok) : ok(null)), 'image/png'));
  const savePng = async (c, name, msg, dpi = DPI) => {
    const b = await io.pngBlob(c, dpi);
    if (!b) return ui.toast('this figure is too large to export');
    const a = h('a', { href: URL.createObjectURL(b), download: slug(name) + '.png' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    ui.toast(`${msg} · ${c.width} × ${c.height} px`);
  };
  const hasFig = n => {
    const t = E.type(n);
    return !!t && !t.bare && !!t.draw;
  };
  const byPlace = l => l.slice().sort((a, b) => (Math.abs(a.y - b.y) > 60 ? a.y - b.y : a.x - b.x));
  const saveSheet = nodes => {
    const c = io.sheet(byPlace(nodes));
    if (!c) return ui.toast('nothing to export yet: press Space to run the model');
    savePng(c, E.doc.title + '_figures', c.figures > 1 ? c.figures + ' figures on one page' : 'figure exported');
  };
  // nodes that show something export what they show; frames and diagram symbols export the drawing
  io.pngIds = ids => {
    const nodes = ids.map(E.byId).filter(Boolean);
    if (nodes.length === 1 && hasFig(nodes[0])) {
      const c = io.figure(nodes[0]);
      if (c.empty) return ui.toast('nothing to export yet: ' + c.empty);
      return savePng(c, io.figText(nodes[0]).title, 'figure exported');
    }
    if (nodes.length > 1 && nodes.every(n => hasFig(n) && E.type(n).group !== 'MODEL')) return saveSheet(nodes);
    const set = new Set(ids);
    for (const n of nodes) if (n.type === 'frame') E.view.inFrame(n).forEach(x => set.add(x));
    io.pngNodes([...set], nodes.length === 1 ? E.nameOf(nodes[0]) : E.doc.title + '_diagram');
  };
  io.sheetAll = () => {
    const g = E.doc.nodes.filter(n => n.type === 'graph');
    if (!g.length) return ui.toast('no Graph nodes yet: press T to add one');
    saveSheet(g);
  };
  io.pngFrame = n => {
    io.pngNodes(E.view.inFrame(n).concat(n.id), n.props.fig + '_' + n.props.title);
  };
  io.pngView = () => {
    const v = E.view,
      z = E.cam.z,
      bx = { x: E.cam.x, y: E.cam.y, w: v.W / z, h: v.H / z };
    const k = Math.min(fine(v.W, v.H), 4);
    savePng(io.themed(io.render(bx, k * z, null)), E.doc.title + '_view', 'view exported', 96 * k);
  };
  // the box around everything drawn, found by looking: labels and loop marks reach past the blocks and wires
  io.inkBox = () => {
    const b = E.R.drawnBounds(E.doc.nodes),
      m = 160,
      w = b.w + m * 2,
      ht = b.h + m * 2,
      k = Math.min(1, 3000 / Math.max(w, ht)),
      c = document.createElement('canvas');
    c.width = Math.ceil(w * k);
    c.height = Math.ceil(ht * k);
    const g = c.getContext('2d', { willReadFrequently: true });
    g.scale(k, k);
    g.translate(m - b.x, m - b.y);
    E.R.still = true;
    try {
      E.R.drawScene(g, { export: true });
    } finally {
      E.R.still = false;
    }
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width,
      y0 = c.height,
      x1 = -1,
      y1 = -1;
    for (let y = 0, i = 3; y < c.height; y++)
      for (let x = 0; x < c.width; x++, i += 4)
        if (d[i] > 8) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          y1 = y;
        }
    if (x1 < 0) return b;
    return { x: b.x - m + x0 / k, y: b.y - m + y0 / k, w: (x1 + 1 - x0) / k, h: (y1 + 1 - y0) / k };
  };
  // the whole net as drawn on the canvas, wherever the view is
  io.netCanvas = () => {
    const b = io.inkBox(),
      pad = 32,
      bx = { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 },
      k = Math.min(fine(bx.w, bx.h), Math.sqrt(4e7 / (bx.w * bx.h)));
    const c = io.themed(io.render(bx, k, null));
    c.dpi = 96 * k;
    return c;
  };
  io.pngNet = () => {
    if (!E.doc.nodes.length) return ui.toast('the canvas is empty');
    const c = io.netCanvas();
    savePng(c, E.doc.title + '_net', 'whole net exported', c.dpi);
  };
  io.pngAuto = () => (E.sel.size ? io.pngSel() : io.pngNet());
  io.pngSel = () => {
    if (!E.sel.size) return ui.toast('select nodes first (shift-drag)');
    io.pngIds([...E.sel]);
  };

  // ---------- header ----------
  ui.syncHeader = () => {
    const open = !$('#app').classList.contains('noside');
    $('#tgs')?.classList.toggle('on', open);
    for (const b of document.querySelectorAll('#act [data-view]'))
      b.classList.toggle('on', open && b.dataset.view === ui.view);
  };
  ui.setTheme = dark => {
    document.documentElement.classList.toggle('dark', dark);
    $('#theme')?.setAttribute('data-tip', dark ? 'Light theme' : 'Dark theme');
  };
  // VS Code style tooltip with shortcut chip
  const tipInit = () => {
    const tip = $('#tip');
    let tm = 0,
      cur = null;
    const hide = () => {
      clearTimeout(tm);
      tip.classList.remove('on');
      cur = null;
    };
    document.addEventListener('pointerover', e => {
      const el = e.target.closest?.('[data-tip]');
      if (el === cur) return;
      hide();
      if (!el) return;
      cur = el;
      tm = setTimeout(() => {
        tip.innerHTML = '';
        tip.append(el.dataset.tip);
        if (el.dataset.k) tip.append(h('kbd', {}, el.dataset.k));
        const r = el.getBoundingClientRect(),
          up = r.top > innerHeight / 2;
        tip.classList.add('on');
        const w = tip.offsetWidth;
        tip.style.left = Math.max(6, Math.min(innerWidth - w - 6, r.left + r.width / 2 - w / 2)) + 'px';
        tip.style.top = (up ? r.top - tip.offsetHeight - 6 : r.bottom + 6) + 'px';
      }, 380);
    });
    document.addEventListener('pointerdown', hide);
  };
  ui.initHeader = () => {
    for (const b of document.querySelectorAll('[data-i]')) {
      b.innerHTML = E.icon(b.dataset.i) + (b.dataset.l ? `<span class="lbl">${b.dataset.l}</span>` : '');
      b.setAttribute('aria-label', b.dataset.tip);
    }
    tipInit();
    const after = () => {
      E.ui.syncHeader();
      ui.refresh();
    };
    $('#undo').onclick = () => {
      E.undo();
      after();
    };
    $('#redo').onclick = () => {
      E.redo();
      after();
    };
    const V = () => E.view;
    $('#zin').onclick = () => V().zoomAt(V().W / 2, V().H / 2, 1.2);
    $('#zout').onclick = () => V().zoomAt(V().W / 2, V().H / 2, 1 / 1.2);
    $('#zval').onclick = () => V().zoomAt(V().W / 2, V().H / 2, 1 / E.cam.z);
    $('#fitb').onclick = () => V().fit();
    $('#cmd').onclick = () => ui.openCmd();
    // light until the reader picks dark, and then the pick is kept
    let saved = null;
    try {
      saved = localStorage.getItem('eddy.theme');
    } catch {
      // private windows may refuse storage: start light
    }
    ui.setTheme(saved === 'dark');
    $('#theme').onclick = () => {
      const dark = !document.documentElement.classList.contains('dark');
      ui.setTheme(dark);
      try {
        localStorage.setItem('eddy.theme', dark ? 'dark' : 'light');
      } catch {
        // the choice then lasts for this visit
      }
    };
    $('#tgs').onclick = () => ui.showSide($('#app').classList.contains('noside'));
    for (const b of document.querySelectorAll('#act [data-view]')) b.onclick = () => ui.setView(b.dataset.view);
    $('#title').oninput = e => {
      E.doc.title = e.target.value;
      commitSoon();
    };
    $('#tpl').onclick = () => {
      E.gallery.open = null;
      ui.setView('templates');
    };
    $('#imp').onclick = () => $('#file').click();
    $('#more').onclick = e => ui.moreMenu(e.currentTarget);
    $('#tut').onclick = () => E.guide.start();
    $('#playb').onclick = () => {
      const on = !E.anyRunning();
      E.setAllRunning(on);
      ui.playState();
      ui.refresh();
      if (on && !E.anyRunning()) ui.toast('nothing here moves yet: add a block that runs');
    };
    $('#learn').onclick = () => {
      ui.toggleHelp(false);
      E.guide.start();
    };
    $('#file').onchange = e => {
      const f = e.target.files[0];
      if (f) io.readFile(f);
      e.target.value = '';
    };
    $('#exp').onclick = io.exportJSON;
    $('#pngv').onclick = io.pngNet;
    $('#recv').onclick = () => E.view.recNet();
    ui.recState();
    $('#hlp').onclick = () => ui.toggleHelp();
    $('#help').onclick = e => {
      if (e.target.id === 'help') ui.toggleHelp(false);
    };
    ui.syncHeader();
  };
})();
