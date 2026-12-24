// EDDY share: working on one model with other people, without a server.
//   doc.comments = [{ id, node, to, by, at, text, done }]   node = '' for the whole model, to = the comment answered
//   versions     = [{ id, name, by, at, doc }]              kept beside the document and saved in its file
// A link or file carries the last version both sides had, so two people's changes can be combined.
'use strict';
(() => {
  const H = (E.share = {});
  const MAX = 50;
  const list = v => (Array.isArray(v) ? v : []),
    str = (v, n) => String(v ?? '').slice(0, n),
    copy = v => JSON.parse(JSON.stringify(v)),
    json = v => JSON.stringify(v, (k, x) => (x && x.constructor === Object ? sorted(x) : x)),
    sorted = o =>
      Object.fromEntries(
        Object.keys(o)
          .sort()
          .map(k => [k, o[k]])
      ),
    eq = (a, b) => a === b || json(a) === json(b);

  // ---------- clean what a file or link brings ----------
  H.cleanComments = v => {
    const seen = new Set();
    return list(v)
      .filter(c => c && c.id && typeof c.text === 'string' && c.text.trim() && !seen.has(c.id) && seen.add(c.id))
      .slice(0, 2000)
      .map(c => ({
        id: str(c.id, 40),
        node: str(c.node, 80),
        ...(c.to ? { to: str(c.to, 40) } : {}),
        by: str(c.by, 60),
        at: +c.at || 0,
        text: c.text.slice(0, 4000),
        ...(c.done ? { done: true } : {})
      }));
  };
  H.cleanVersions = v =>
    list(v)
      .filter(q => q && q.id && q.doc && Array.isArray(q.doc.nodes))
      .slice(-MAX)
      .map(q => ({
        id: str(q.id, 40),
        name: str(q.name, 120),
        by: str(q.by, 60),
        at: +q.at || 0,
        doc: H.strip(q.doc)
      }));
  // the model alone: what a version keeps and what two models are compared by
  H.strip = d => {
    d = E.sub.closed(d);
    const o = { v: d.v || E.FORMAT, title: d.title, nodes: d.nodes, links: list(d.links), sim: d.sim };
    if (list(d.scen).length) o.scen = d.scen;
    if (d.fit) o.fit = d.fit;
    if (d.opt) o.opt = d.opt;
    if (d.subs && Object.keys(d.subs).length) o.subs = d.subs;
    return copy(o);
  };

  // ---------- who is writing ----------
  H.me = () => {
    try {
      return localStorage.getItem('eddy.me') || '';
    } catch (e) {
      return '';
    }
  };
  H.setMe = s => {
    try {
      localStorage.setItem('eddy.me', s.trim().slice(0, 60));
    } catch (e) {
      /* storage blocked */
    }
  };

  // ---------- comments ----------
  H.comments = () => E.doc.comments || [];
  // always a new array, so counts can be kept per array
  const put = a => (a.length ? (E.doc.comments = a) : delete E.doc.comments);
  H.comment = (text, node = '', to) => {
    if (!text.trim()) return null;
    const c = H.cleanComments([{ id: E.uid('c'), node, to, by: H.me(), at: Date.now(), text: text.trim() }])[0];
    put([...H.comments(), c]);
    return c;
  };
  H.resolve = (id, done = true) => {
    put(H.comments().map(c => (c.id === id ? { ...c, done } : c)));
  };
  H.removeComment = id => put(H.comments().filter(c => c.id !== id && c.to !== id));
  const counts = new WeakMap();
  H.count = id => {
    const a = E.doc.comments;
    if (!a) return 0;
    if (!counts.has(a)) {
      const m = {};
      for (const c of a) if (!c.done && !c.to && c.node) m[c.node] = (m[c.node] || 0) + 1;
      counts.set(a, m);
    }
    return counts.get(a)[id] || 0;
  };

  // ---------- versions ----------
  // kept by document (doc.hist), so undoing "open another model" brings its versions back too
  const sets = new Map();
  H.versions = () => sets.get(E.doc.hist || '') || [];
  H.setVersions = v => sets.set(E.doc.hist || '', v);
  H.save = name => {
    const v = {
      id: E.uid('v'),
      name: str(name, 120).trim() || 'version ' + (H.versions().length + 1),
      by: H.me(),
      at: Date.now(),
      doc: H.strip(E.doc)
    };
    H.setVersions([...H.versions(), v].slice(-MAX));
    if (E.autosave) E.autosave(JSON.stringify(E.doc));
    return v;
  };
  H.removeVersion = id => {
    H.setVersions(H.versions().filter(v => v.id !== id));
    if (E.autosave) E.autosave(JSON.stringify(E.doc));
  };
  // the version that holds the model as it is now, saved when there is none yet
  H.mark = name => {
    const last = H.versions()[H.versions().length - 1];
    return last && !H.diff(last.doc, E.doc).length ? last : H.save(name);
  };
  const swap = d => {
    const { hist, comments } = E.doc;
    E.commit();
    E.doc = { sim: { dt: 0.05, method: 'rk4', speed: 1 }, ...copy(d), v: E.FORMAT };
    if (hist) E.doc.hist = hist;
    if (d.comments === undefined && comments) E.doc.comments = comments;
    E.trace = null;
    E.rt.clear();
    E.sel.clear();
    E.selLink = null;
    E.sd.reset();
    E.touch();
    E.commit();
  };
  H.restore = v => swap(full(v.doc));
  // the whole file: the model, its comments and its versions
  H.file = () => {
    const d = Object.assign({ eddy: 1 }, E.sub.closed(E.doc), { v: E.FORMAT });
    delete d.hist;
    if (H.versions().length) d.versions = H.versions();
    return d;
  };

  // ---------- compare ----------
  // props a file leaves out count as their defaults, so an old file and a new one compare fairly
  const full = d => {
    d = E.migrate(copy(E.sub.closed(d)));
    return {
      ...d,
      nodes: list(d.nodes)
        .filter(n => n && n.id && E.types[n.type])
        .map(n => ({ ...n, props: { ...E.defaults(n.type, n.props), ...n.props } })),
      links: list(d.links),
      sim: { dt: 0.05, method: 'rk4', speed: 1, ...d.sim }
    };
  };
  // one flat record per thing: 'props.K' → value
  const SKIP = new Set(['id', 'paused']);
  const flat = o => {
    const r = {};
    for (const k in o) {
      if (SKIP.has(k) || k[0] === '_' || o[k] === undefined) continue;
      if (k === 'props' || k === 'meta') for (const q in o[k]) r[k + '.' + q] = o[k][q];
      else r[k] = o[k];
    }
    return r;
  };
  const unflat = (r, id) => {
    const o = { id };
    for (const k in r) {
      if (r[k] === undefined) continue;
      const i = k.indexOf('.');
      if (i < 0) o[k] = r[k];
      else (o[k.slice(0, i)] ||= {})[k.slice(i + 1)] = r[k];
    }
    return o;
  };
  // a submodel with every prop filled in, so old and new files compare fairly
  const bare = q => ({
    ...q,
    ...(({ nodes, links }) => ({ nodes, links }))(full({ v: E.FORMAT, nodes: q.nodes, links: q.links }))
  });
  const settings = d => {
    const o = { title: d.title };
    for (const k in d.sim || {}) if (k !== 'sdPaused') o['sim.' + k] = d.sim[k];
    for (const s of list(d.scen)) o['scenario ' + s.name] = s;
    if (d.fit) o.fit = d.fit;
    if (d.opt) o.goal = d.opt;
    for (const k in d.subs || {}) o['submodel ' + k] = bare(d.subs[k]);
    return o;
  };
  const PLACE = new Set(['x', 'y', 'w', 'h', 'bend']);
  const label = n => n.label || n.props?.name || n.props?.text?.slice?.(0, 40) || E.nameOf(n) || n.type;
  const namer = (...docs) => {
    const m = new Map();
    for (const d of docs) for (const n of d.nodes) if (!m.has(n.id)) m.set(n.id, label(n));
    return id => m.get(id) || id;
  };
  const table = d => ({
    node: new Map(d.nodes.map(n => [n.id, n])),
    link: new Map(d.links.map(l => [l.id, l]))
  });
  // what turns a into b: [{ kind, what, id, name, fields: [{ key, from, to }] }]
  H.diff = (a, b) => {
    a = full(a);
    b = full(b);
    const out = [],
      nm = namer(b, a),
      A = table(a),
      B = table(b);
    const fields = (p, q) =>
      [...new Set([...Object.keys(p), ...Object.keys(q)])]
        .filter(k => !eq(p[k], q[k]))
        .map(key => ({ key, from: p[key], to: q[key] }));
    for (const what of ['node', 'link']) {
      const name = o => (what === 'node' ? nm(o.id) : `${nm(o.from)} → ${nm(o.to)}`);
      for (const [id, o] of B[what]) {
        const was = A[what].get(id);
        if (!was) {
          out.push({ kind: 'added', what, id, name: name(o), type: o.type, fields: [] });
          continue;
        }
        const f = fields(flat(was), flat(o));
        if (!f.length) continue;
        const real = f.filter(q => !PLACE.has(q.key));
        out.push({ kind: real.length ? 'changed' : 'moved', what, id, name: name(o), type: o.type, fields: real });
      }
      for (const [id, o] of A[what])
        if (!B[what].has(id)) out.push({ kind: 'removed', what, id, name: name(o), type: o.type, fields: [] });
    }
    for (const f of fields(settings(a), settings(b)))
      out.push({ kind: 'changed', what: 'setting', id: f.key, name: f.key, fields: [f] });
    return out;
  };

  // ---------- combine ----------
  // Three-way: what only one side changed is taken; where both changed the same thing, mine stays and it is listed.
  // Without a common version, everything the two disagree on is listed and nothing is deleted.
  H.merge = (base, mine, theirs) => {
    const none = { nodes: [], links: [], sim: {} },
      known = !!base,
      O = known ? full(base) : none,
      M = full(mine),
      T = full(theirs),
      nm = namer(M, T, O),
      conflicts = [];
    const three = (o, m, t, at) => {
      const r = {};
      for (const k of new Set([...Object.keys(m), ...Object.keys(t), ...Object.keys(o)])) {
        if (eq(m[k], t[k]) || eq(t[k], o[k])) r[k] = m[k];
        else if (eq(m[k], o[k])) r[k] = t[k];
        else {
          r[k] = m[k];
          // two people moving the same box is not worth a question
          if (!PLACE.has(k)) conflicts.push({ ...at, key: k, mine: m[k], theirs: t[k] });
        }
      }
      return r;
    };
    const tO = table(O),
      tM = table(M),
      tT = table(T),
      res = {};
    for (const what of ['node', 'link']) {
      const out = [];
      for (const id of new Set([...tM[what].keys(), ...tT[what].keys()])) {
        const o = tO[what].get(id),
          m = tM[what].get(id),
          t = tT[what].get(id),
          any = m || t,
          at = { what, id, name: what === 'node' ? nm(id) : `${nm(any.from)} → ${nm(any.to)}` };
        if (m && t) out.push(unflat(three(flat(o || {}), flat(m), flat(t), at), id));
        else if (!o) out.push(any);
        else {
          // one side deleted it: that stands unless the other side changed it since
          const same = H.sameThing(o, any);
          if (same) continue;
          out.push(any);
          conflicts.push({ ...at, key: '', gone: m ? 'theirs' : 'mine' });
        }
      }
      res[what] = out;
    }
    const S = three(settings(O), settings(M), settings(T), { what: 'setting', id: '', name: 'model' });
    const doc = { v: E.FORMAT, title: S.title, nodes: res.node, links: [], sim: {} };
    for (const k in S) {
      if (S[k] === undefined) continue;
      if (k.startsWith('sim.')) doc.sim[k.slice(4)] = S[k];
      else if (k.startsWith('scenario ')) (doc.scen ||= []).push(S[k]);
      else if (k === 'fit') doc.fit = S[k];
      else if (k === 'goal') doc.opt = S[k];
      else if (k.startsWith('submodel ')) (doc.subs ||= {})[k.slice(9)] = S[k];
    }
    // a link or flow end whose node is gone goes too
    const ids = new Set(doc.nodes.map(n => n.id));
    doc.links = res.link.filter(l => ids.has(l.from) && ids.has(l.to));
    for (const n of doc.nodes)
      if (n.type === 'flow')
        for (const k of ['from', 'to']) if (n.props[k] && !ids.has(String(n.props[k]).split('/')[0])) n.props[k] = '';
    // comments: both sets; one that either side resolved stays resolved
    const cs = new Map();
    for (const c of [...H.cleanComments(mine.comments), ...H.cleanComments(theirs.comments)]) {
      const p = cs.get(c.id);
      cs.set(c.id, p ? { ...p, ...(p.done || c.done ? { done: true } : {}) } : c);
    }
    doc.comments = [...cs.values()].sort((a, b) => a.at - b.at);
    // two elements with one name cannot both be used in equations
    const names = {},
      twice = new Set();
    for (const n of doc.nodes) {
      const k = E.sd.isEl(n) && n.props.name && E.ident(n.props.name);
      if (k) names[k] ? twice.add(n.props.name) : (names[k] = 1);
    }
    return { doc, conflicts, twice: [...twice], known };
  };
  H.sameThing = (a, b) => {
    const p = flat(a),
      q = flat(b);
    return [...new Set([...Object.keys(p), ...Object.keys(q)])].every(k => PLACE.has(k) || eq(p[k], q[k]));
  };
  // the newest version that both sides have
  H.common = (a, b) => {
    const ids = new Set(list(b).map(v => v.id));
    return [...list(a)].reverse().find(v => ids.has(v.id)) || null;
  };
  // combine a file into the open model; returns what happened
  H.combine = d => {
    const theirs = H.cleanVersions(d.versions),
      mine = H.versions(),
      base = H.common(mine, theirs);
    H.mark('before combining');
    const r = H.merge(base && base.doc, { ...H.strip(E.doc), comments: E.doc.comments }, d);
    const before = E.doc,
      was = H.diff(before, r.doc),
      heard = r.doc.comments.length - H.comments().length;
    if (before.sim?.sdPaused !== undefined) r.doc.sim.sdPaused = before.sim.sdPaused;
    swap(r.doc);
    if (!E.doc.comments.length) delete E.doc.comments;
    const all = new Map([...H.versions(), ...theirs].map(v => [v.id, v]));
    H.setVersions([...all.values()].sort((a, b) => a.at - b.at).slice(-MAX));
    H.save('combined');
    return { ...r, base: base && base.name, changes: was, heard };
  };
  // settle one conflict the other way
  H.takeTheirs = c => {
    E.sub.close(true);
    if (c.gone) {
      if (c.what === 'node') E.delNodes([c.id]);
      else E.doc.links = E.doc.links.filter(l => l.id !== c.id);
    } else if (c.what === 'setting') {
      const d = E.doc;
      if (c.key === 'title') d.title = c.theirs;
      else if (c.key === 'goal') c.theirs ? (d.opt = c.theirs) : delete d.opt;
      else if (c.key === 'fit') c.theirs ? (d.fit = c.theirs) : delete d.fit;
      else if (c.key.startsWith('sim.')) d.sim[c.key.slice(4)] = c.theirs;
      else if (c.key.startsWith('submodel ')) {
        const k = c.key.slice(9);
        if (c.theirs) (d.subs ||= {})[k] = c.theirs;
        else if (d.subs) delete d.subs[k];
      } else {
        const rest = list(d.scen).filter(s => 'scenario ' + s.name !== c.key);
        d.scen = c.theirs ? [...rest, c.theirs] : rest;
        if (!d.scen.length) delete d.scen;
      }
    } else {
      const o = (c.what === 'node' ? E.doc.nodes : E.doc.links).find(q => q.id === c.id);
      if (!o) return;
      const i = c.key.indexOf('.'),
        [at, k] = i < 0 ? [o, c.key] : [(o[c.key.slice(0, i)] ||= {}), c.key.slice(i + 1)];
      c.theirs === undefined ? delete at[k] : (at[k] = c.theirs);
      E.rt.delete(c.id);
    }
    E.sd.reset();
    E.touch();
  };

  // ---------- links ----------
  const b64 = u8 => {
    let s = '';
    for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  const pipe = async (u8, T) =>
    new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(T)).arrayBuffer());
  H.pack = async v => {
    const { doc, ...tag } = v;
    const s = JSON.stringify({ ...doc, comments: E.doc.comments, tag });
    return b64(await pipe(new TextEncoder().encode(s), new CompressionStream('deflate-raw')));
  };
  // a link holds one version; the reader's copy starts from it
  H.unpack = async z => {
    const u8 = Uint8Array.from(atob(z.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)),
      d = JSON.parse(new TextDecoder().decode(await pipe(u8, new DecompressionStream('deflate-raw'))));
    if (d.tag) d.versions = [{ ...d.tag, doc: H.strip(d) }];
    delete d.tag;
    return d;
  };
  // an address only this computer can open
  H.local = () => /^(file:|app:)/.test(location.protocol) || /^(localhost|127\.|\[::1\])/.test(location.hostname);

  // ---------- panel ----------
  const when = t => {
    const d = new Date(t),
      day = d.toDateString() === new Date().toDateString();
    return !t ? '' : d.toLocaleString([], day ? { timeStyle: 'short' } : { dateStyle: 'medium', timeStyle: 'short' });
  };
  const show = v => {
    if (v === undefined || v === '') return 'nothing';
    if (Array.isArray(v?.nodes)) return v.nodes.length + ' elements: ' + v.nodes.map(E.nameOf).join(', ').slice(0, 60);
    const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
    return s.length > 70 ? s.slice(0, 68) + '…' : s;
  };
  const word = k => k.replace(/^props\.|^meta\./, '');
  let resolved = false,
    replyTo = null,
    seen = null, // the version compared with the model
    report = null; // the last combine
  H.panel = (ins, ui) => {
    const { h, btn } = ui,
      sel = E.sel.size === 1 ? E.byId([...E.sel][0]) : null,
      done = () => (E.commit(), ui.refresh()),
      sub = (t, r) => ins.append(h('div', { cls: 'ih sub' }, t, h('span', { cls: 'id' }, r || ''))),
      help = t => ins.append(h('p', { cls: 'help' }, t)),
      row = (...b) => ins.append(h('div', { cls: 'btns' }, b)),
      goto = id => {
        const n = E.byId(id);
        if (!n) return;
        E.sel.clear();
        E.sel.add(id);
        E.view.fit([n]);
        ui.refresh();
      };
    const write = (hint, send) => {
      const t = h('textarea', { rows: 2, placeholder: hint, style: 'white-space:pre-wrap', 'aria-label': hint });
      const go = () => {
        if (!t.value.trim()) return t.focus();
        send(t.value);
        done();
      };
      t.addEventListener('keydown', e => {
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) go();
      });
      return [h('label', { cls: 'fld' }, t), go];
    };
    const changes = D => {
      const ul = h('div', { cls: 'chg' });
      for (const c of D.slice(0, 200))
        ul.append(
          h(
            'div',
            {
              cls: 'ch ' + c.kind + (E.byId(c.id) ? ' clk' : ''),
              on: { click: () => c.what === 'node' && goto(c.id) }
            },
            h('b', {}, `${c.kind} `),
            c.what === 'link' ? 'link ' + c.name : c.what === 'setting' ? word(c.name) : c.name,
            c.fields.map(f => h('div', { cls: 'cf' }, `${word(f.key)}: ${show(f.from)} → ${show(f.to)}`))
          )
        );
      if (D.length > 200) ul.append(h('div', { cls: 'cf' }, `and ${D.length - 200} more`));
      ins.append(ul);
    };

    // the last combine
    if (report) {
      sub('COMBINED', report.base ? 'since ' + report.base : '');
      help(
        `${report.changes.length} ${report.changes.length === 1 ? 'change' : 'changes'} and ${report.heard} new ${report.heard === 1 ? 'comment' : 'comments'} came in.` +
          (report.known
            ? ''
            : ' The two files share no version, so nothing was deleted and every difference is listed below.')
      );
      if (report.twice.length) help('Two elements now share a name, rename one: ' + report.twice.join(', ') + '.');
      for (const c of report.conflicts) {
        ins.append(
          h(
            'div',
            { cls: 'cm' },
            h(
              'div',
              { cls: 'ct clk', on: { click: () => goto(c.id) } },
              c.gone
                ? `${c.name}: ${c.gone === 'mine' ? 'you deleted it, they changed it' : 'they deleted it, you changed it'}. It was kept.`
                : `${c.name}, ${word(c.key)}: yours is ${show(c.mine)}, theirs is ${show(c.theirs)}. Yours was kept.`
            ),
            h(
              'div',
              { cls: 'btns' },
              btn(c.gone ? 'DELETE IT' : 'TAKE THEIRS', () => {
                H.takeTheirs(c);
                report.conflicts = report.conflicts.filter(q => q !== c);
                done();
              }),
              btn('KEEP', () => {
                report.conflicts = report.conflicts.filter(q => q !== c);
                ui.refresh();
              })
            )
          )
        );
      }
      changes(report.changes);
      row(btn('DONE', () => ((report = null), ui.refresh()), 'pri', 'check'));
    }

    // comments
    const all = H.comments(),
      open = all.filter(c => !c.to && !c.done),
      shut = all.filter(c => !c.to && c.done);
    sub('COMMENTS', `${open.length} open`);
    const me = h('input', {
      type: 'text',
      value: H.me(),
      placeholder: 'Shown on your comments and versions',
      on: { change: e => H.setMe(e.target.value) }
    });
    ins.append(h('label', { cls: 'fld' }, h('span', { cls: 'fl' }, 'your name'), me));
    const [box, send] = write(sel ? 'Comment on ' + E.nameOf(sel) : 'Comment on the whole model', t =>
      H.comment(t, sel ? sel.id : '')
    );
    ins.append(box);
    row(btn('COMMENT', send, 'pri', 'plus'));
    if (!all.length) help('Select a node to comment on it.');
    for (const c of resolved ? [...open, ...shut] : open) {
      const n = c.node && E.byId(c.node);
      const kids = all.filter(q => q.to === c.id);
      const el = h(
        'div',
        { cls: 'cm' + (c.done ? ' done' : '') },
        h(
          'div',
          { cls: 'cw' + (n ? ' clk' : ''), on: { click: () => n && goto(n.id) } },
          h('b', {}, c.node ? (n ? E.nameOf(n) : 'deleted node') : 'Whole model'),
          ` · ${c.by || 'no name'} · ${when(c.at)}`
        ),
        h('div', { cls: 'ct' }, c.text),
        kids.map(k =>
          h(
            'div',
            { cls: 'cr' },
            h('div', { cls: 'cw' }, `${k.by || 'no name'} · ${when(k.at)}`),
            h('div', { cls: 'ct' }, k.text)
          )
        )
      );
      if (replyTo === c.id) {
        const [b, go] = write('Reply', t => ((replyTo = null), H.comment(t, c.node, c.id)));
        el.append(
          b,
          h(
            'div',
            { cls: 'btns' },
            btn('SEND', go, 'pri', 'check'),
            btn('CANCEL', () => ((replyTo = null), ui.refresh()), '', 'x')
          )
        );
        setTimeout(() => b.querySelector('textarea').focus(), 0);
      } else
        el.append(
          h(
            'div',
            { cls: 'btns' },
            btn('REPLY', () => ((replyTo = c.id), ui.refresh()), '', 'undo'),
            btn(c.done ? 'REOPEN' : 'RESOLVE', () => (H.resolve(c.id, !c.done), done()), '', 'check'),
            btn('DELETE', () => (H.removeComment(c.id), done()), 'warn')
          )
        );
      ins.append(el);
    }
    if (shut.length)
      row(
        btn(
          resolved ? 'HIDE RESOLVED' : `SHOW ${shut.length} RESOLVED`,
          () => ((resolved = !resolved), ui.refresh()),
          '',
          'check'
        )
      );

    // versions
    const V = H.versions();
    sub('VERSIONS', V.length ? String(V.length) : '');
    const nm = h('input', {
      type: 'text',
      placeholder: 'What changed, e.g. added recovery',
      on: { keydown: e => e.key === 'Enter' && keep() }
    });
    const keep = () => {
      H.save(nm.value);
      ui.refresh();
      ui.toast('version saved');
    };
    ins.append(h('label', { cls: 'fld' }, h('span', { cls: 'fl' }, 'name'), nm));
    row(btn('SAVE VERSION', keep, 'pri', 'plus'));
    if (!V.length)
      help('A version keeps the model as it is now, to compare with or go back to. Files carry all versions.');
    for (const v of [...V].reverse()) {
      const on = seen === v.id;
      ins.append(
        h(
          'div',
          { cls: 'cm' },
          h('div', { cls: 'ct' }, h('b', {}, v.name)),
          h('div', { cls: 'cw' }, [v.by, when(v.at), v.doc.nodes.length + ' nodes'].filter(Boolean).join(' · ')),
          h(
            'div',
            { cls: 'btns' },
            btn(
              on ? 'HIDE CHANGES' : 'CHANGES SINCE',
              () => ((seen = on ? null : v.id), ui.refresh()),
              on ? 'pri' : '',
              'swap'
            ),
            btn(
              'GO BACK TO THIS',
              () => {
                H.restore(v);
                E.view.fit();
                document.getElementById('title').value = E.doc.title;
                ui.refresh();
                ui.toast(`back to "${v.name}". Undo returns to where you were`);
              },
              '',
              'undo'
            ),
            btn('DELETE', () => (H.removeVersion(v.id), ui.refresh()), 'warn')
          )
        )
      );
      if (on) {
        const D = H.diff(v.doc, E.doc);
        D.length ? changes(D) : help('Nothing has changed since this version.');
      }
    }

    // sharing
    sub('SHARE');
    row(
      btn('COPY LINK', () => H.copyLink(ui), 'pri', 'link'),
      btn('SAVE FILE', () => E.io.exportJSON(), '', 'export'),
      btn('COMBINE WITH A FILE', () => pickFile(ui), '', 'import')
    );
    help(
      'A link holds the model and its comments. A file also holds every version. Send either one, then combine the file that comes back: changes made on one side are taken, and where both sides changed the same thing you choose.'
    );
    if (H.local())
      help('This copy of EDDY runs on your computer, so its links open only here. Send the file to other people.');
  };
  H.copyLink = async ui => {
    try {
      const v = H.mark('shared'),
        url = location.href.split('#')[0] + '#z=' + (await H.pack(v));
      await navigator.clipboard.writeText(url);
      ui.refresh();
      ui.toast(
        url.length > 8000
          ? `link copied: ${Math.round(url.length / 1000)}k characters, too long for some apps. A file is safer`
          : 'link copied'
      );
    } catch (e) {
      ui.toast('could not copy the link: ' + e.message);
    }
  };
  const pickFile = ui => {
    const f = document.createElement('input');
    f.type = 'file';
    f.accept = '.json,application/json';
    f.onchange = async () => {
      if (!f.files[0]) return;
      try {
        const d = JSON.parse(await f.files[0].text());
        E.io.validate(copy(d));
        report = H.combine(d);
        document.getElementById('title').value = E.doc.title;
        ui.refresh();
        ui.toast(
          report.conflicts.length
            ? `combined. ${report.conflicts.length} to decide`
            : `combined: ${report.changes.length} changes`
        );
      } catch (e) {
        ui.toast('could not combine: ' + e.message);
      }
    };
    f.click();
  };
  // the box in the inspector
  H.nodeBox = (n, ui) => {
    const k = H.count(n.id);
    return ui.h(
      'div',
      { cls: 'btns' },
      ui.btn(
        k ? `${k} ${k === 1 ? 'COMMENT' : 'COMMENTS'}` : 'COMMENT',
        () => ui.setView('review'),
        k ? 'pri' : '',
        'review'
      )
    );
  };
})();
