// EDDY submodels in the app: the inspector of a copy, the bar shown while a submodel is open, grouping, and the
// list of submodels in the outline. What they do is in nodes_sub.js.
(() => {
  const E = window.E,
    S = E.sub,
    ui = E.ui,
    { h, btn } = ui;
  const done = msg => {
    E.commit();
    ui.refresh();
    if (msg) ui.toast(msg);
  };
  const only = n => {
    E.sel.clear();
    E.sel.add(n.id);
    E.selLink = null;
  };

  // ---------- group, ungroup, open ----------
  S.groupSel = () => {
    const frames = [...E.sel].map(E.byId).filter(n => n && n.type === 'frame'),
      ids = new Set(E.sel);
    for (const f of frames) for (const id of E.view.inFrame(f)) ids.add(id);
    E.commit();
    try {
      const n = S.group([...ids], frames.length === 1 ? frames[0].props.title : '');
      only(n);
      done(`made the submodel “${n.props.of}”. Duplicate this copy to use it again`);
    } catch (e) {
      ui.toast(e.message);
    }
  };
  S.ungroupSel = n => {
    E.commit();
    try {
      const nodes = S.ungroup(n);
      E.sel.clear();
      for (const m of nodes) E.sel.add(m.id);
      done(`${nodes.length} elements, no longer tied to the submodel`);
    } catch (e) {
      ui.toast(e.message);
    }
  };
  S.enter = name => {
    E.commit();
    if (!S.open(name)) return;
    done();
    E.view.fit();
  };
  S.leave = all => {
    const from = E.doc.at;
    if (!S.close(all)) return;
    const n = E.doc.nodes.find(q => q.type === 'sub' && q.props.of === from);
    if (n) only(n);
    done();
    E.view.fit();
  };

  // ---------- the bar over the canvas while a submodel is open ----------
  S.bar = () => {
    const el = document.getElementById('crumb');
    if (!el) return;
    const at = E.doc.at;
    el.hidden = !at;
    el.innerHTML = '';
    if (!at) return;
    const trail = E.doc.trail || [at],
      k = S.count(at);
    el.append(btn('BACK', () => S.leave(), '', 'undo'));
    if (trail.length > 1) el.append(h('button', { cls: 'lk', on: { click: () => S.leave(true) } }, 'whole model'));
    el.append(
      h('span', {}, 'submodel ', h('b', {}, trail.join(' › '))),
      h('span', { cls: 'dim' }, `changes reach ${k === 1 ? 'its 1 copy' : `all ${k} copies`}`)
    );
  };

  // ---------- inspector of a copy ----------
  let more = false;
  S.panel = n => {
    const box = h('div'),
      names = S.list().filter(k => k !== E.doc.at),
      of = n.props.of,
      set = Object.fromEntries(S.setOf(n).map(q => [q.name, q.src]));
    box.append(
      h(
        'label',
        { cls: 'fld' },
        h('span', { cls: 'fl' }, 'copy of'),
        h(
          'select',
          {
            on: {
              change: e => {
                n.props.of = e.target.value;
                E.resetNode(n);
                E.touch();
                done();
              }
            }
          },
          of && names.includes(of) ? null : h('option', { value: of, selected: true }, of ? of + ' (missing)' : '–'),
          names.map(k => h('option', { value: k, selected: k === of }, k))
        )
      )
    );
    if (!names.length)
      box.append(
        h(
          'p',
          { cls: 'help' },
          'This model has no submodels yet. Select some elements and choose SUBMODEL to make one.'
        )
      );
    if (!names.includes(of)) return box;
    const err = h('p', { cls: 'help err' }),
      sync = () => {
        err.textContent = S.problem(n) || '';
        err.hidden = !err.textContent;
      };
    ui.syncers.push(sync);
    const row = q =>
      h(
        'label',
        { cls: 'fld subin' + (q.name in set ? ' on' : ''), title: q.kind },
        h('span', { cls: 'fl' }, q.name + (q.unit ? ` (${q.unit})` : '')),
        h('input', {
          type: 'text',
          value: set[q.name] ?? '',
          placeholder: q.src,
          spellcheck: false,
          on: {
            change: e => {
              S.setValue(n, q.name, e.target.value.trim());
              E.sd.compile();
              e.target.closest('.fld').classList.toggle('on', !!e.target.value.trim());
              E.commit();
              sync();
            },
            keydown: e => e.key === 'Enter' && e.target.blur()
          }
        })
      );
    const { inputs, other } = S.inputs(of),
      starts = inputs.filter(q => q.kind === 'start'),
      pars = inputs.filter(q => q.kind !== 'start'),
      known = new Set([...inputs, ...other].map(q => q.name)),
      lost = Object.keys(set).filter(k => !known.has(k));
    const sec = (t, qs) => {
      if (qs.length) box.append(h('div', { cls: 'ih sub' }, t), ...qs.map(row));
    };
    box.append(err);
    sec('INPUTS', pars);
    sec('STARTING VALUES', starts);
    if (pars.length + starts.length)
      box.append(
        h(
          'p',
          { cls: 'help' },
          'Leave a field blank for the submodel’s own value. An equation reads the model around this copy.'
        )
      );
    if (lost.length)
      sec(
        'NOT IN THE SUBMODEL ANY MORE',
        lost.map(name => ({ name, src: 'clear to remove', kind: 'unknown' }))
      );
    if (other.length)
      box.append(
        h(
          'details',
          { cls: 'reg', open: more || other.some(q => q.name in set), on: { toggle: e => (more = e.target.open) } },
          h('summary', {}, 'REPLACE AN EQUATION IN THIS COPY'),
          ...other.map(row)
        )
      );
    const k = S.count(of);
    box.append(
      h(
        'div',
        { cls: 'btns' },
        btn('OPEN', () => S.enter(of), 'pri', 'sub'),
        k > 1
          ? btn(
              'MAKE SEPARATE',
              () => {
                const nm = S.fork(n);
                done(`this copy now has its own submodel, “${nm}”`);
              },
              '',
              false
            )
          : null,
        btn('UNGROUP', () => S.ungroupSel(n), '', false)
      )
    );
    sync();
    return box;
  };

  // ---------- outline ----------
  S.outline = ins => {
    const L = S.list();
    if (!L.length) return;
    ins.append(h('div', { cls: 'ih sub' }, 'SUBMODELS', h('span', { cls: 'id' }, String(L.length))));
    for (const k of L) {
      const c = S.count(k),
        nm = h('input', {
          cls: 'rn',
          type: 'text',
          value: k,
          spellcheck: false,
          'aria-label': 'name of submodel ' + k,
          on: {
            change: e => {
              S.renameDef(k, e.target.value);
              done();
            },
            keydown: e => e.key === 'Enter' && e.target.blur()
          }
        });
      ins.append(
        h(
          'div',
          { cls: 'vrow subdef' },
          nm,
          h('span', { cls: 'dim' }, c === 1 ? '1 copy' : c + ' copies'),
          E.doc.at === k ? null : btn('OPEN', () => S.enter(k), '', 'sub'),
          btn(
            'ADD COPY',
            () => {
              const at = E.view.center(),
                n = E.addNode('sub', at[0] - 120, at[1] - 75, { of: k, name: E.freeName(E.ident(k)) });
              only(n);
              done();
            },
            '',
            'plus'
          ),
          c || (E.doc.trail || []).includes(k)
            ? null
            : btn(
                'DELETE',
                () => {
                  S.delDef(k);
                  done(`deleted the submodel “${k}”`);
                },
                'warn'
              )
        )
      );
    }
  };
})();
