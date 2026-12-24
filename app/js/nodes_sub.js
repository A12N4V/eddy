// EDDY submodels: a part built once and used many times. doc.subs[name] = {nodes, links}; a Submodel node is one
// copy of it, with its own numbers. The engine runs every copy as ordinary elements named <copy>_<element>.
'use strict';
(() => {
  const R = E.R;
  const S = (E.sub = {});
  // blocks that advance with the model can live inside a submodel; other blocks and views stay outside
  const CELL = new Set(['queue', 'population', 'series', 'ode', 'map']);
  const TEXT = {
    stock: ['init'],
    flow: ['eq'],
    var: ['eq'],
    lookup: ['input'],
    delay: ['input', 'time', 'init'],
    queue: ['arrivals', 'servers', 'service', 'room', 'patience', 'onward'],
    population: ['rules', 'attrs', 'init'],
    ode: ['eqs', 'init'],
    map: ['eqs', 'init']
  };
  const FIELDS = ['nodes', 'links', 'comments', 'scen', 'fit', 'opt'];
  const isCell = n => CELL.has(n.type);
  const isPart = n => E.sd.isEl(n) || isCell(n);
  S.isPart = n => isPart(n) || n.type === 'sub';
  const clone = x => JSON.parse(JSON.stringify(x));
  const keep = x => E.RESERVED.has(x) || E.CALLABLE.has(x) || x === 'PI';
  // every free name in an equation, given a new spelling by f (undefined = leave it)
  const names = (src, f) => String(src ?? '').replace(/(?<![\w.$])[A-Za-z_]\w*/g, x => f(x) ?? x);
  const number = s => /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(String(s).trim());

  // ---------- the values a copy is given:  lead = 4   demand = customers * 0.2 ----------
  S.parseSet = text => {
    const out = [];
    for (const raw of String(text || '').split('\n')) {
      const line = raw.replace(/#.*$/, '').trim();
      if (!line) continue;
      const m = line.match(/^([A-Za-z_]\w*)\s*=\s*(.+)$/);
      if (!m) throw new Error('write each value as name = value, not ' + line);
      const at = out.findIndex(q => q.name === m[1]);
      if (at >= 0) out.splice(at, 1);
      out.push({ name: m[1], src: m[2].trim() });
    }
    return out;
  };
  const writeSet = list => list.map(q => `${q.name} = ${q.src}`).join('\n');
  S.setOf = n => {
    try {
      return S.parseSet(n.props.set);
    } catch (e) {
      return [];
    }
  };
  // src empty: back to the submodel's own value
  S.setValue = (n, name, src) => {
    const list = S.setOf(n),
      at = list.findIndex(q => q.name === name),
      s = String(src ?? '').trim();
    if (!s) at >= 0 && list.splice(at, 1);
    else if (at >= 0) list[at].src = s;
    else list.push({ name, src: s });
    n.props.set = writeSet(list);
    E.touch();
  };

  // ---------- expanding a copy into elements ----------
  // the names an equation block takes from the model (its own variables and parameters are not renamed)
  const exts = new Map();
  const extOf = (type, props) => {
    const k = type + JSON.stringify(props);
    if (!exts.has(k)) {
      if (exts.size > 400) exts.clear();
      const was = E.rngState();
      let ext = [];
      try {
        const rt = E.type({ id: '~probe', type, props }).init({ id: '~probe', type, props });
        ext = rt.cell ? [...rt.cell.ext] : [];
      } catch (e) {}
      E.rngState(was);
      exts.set(k, ext);
    }
    return exts.get(k);
  };
  const free = n => {
    if (n.type === 'sub') return S.setOf(n).flatMap(q => E.idents(q.src).filter(x => !keep(x)));
    if (isCell(n)) return extOf(n.type, n.props);
    return (TEXT[n.type] || []).flatMap(k =>
      String(n.props[k] ?? '').trim() ? E.idents(String(n.props[k])).filter(x => !keep(x)) : []
    );
  };
  // rename what a node reads; f(name) → new name or undefined
  const reread = (n, f) => {
    if (n.type === 'sub') {
      n.props.set = writeSet(S.setOf(n).map(q => ({ name: q.name, src: names(q.src, x => (keep(x) ? x : f(x))) })));
      return;
    }
    const ext = isCell(n) ? new Set(extOf(n.type, n.props)) : null,
      g = x => (ext ? (ext.has(x) ? f(x) : x) : keep(x) ? x : f(x));
    for (const k of TEXT[n.type] || []) if (n.props[k] != null) n.props[k] = names(n.props[k], g);
  };
  const nameIn = n =>
    isCell(n) ? (n.label || n.props.name ? E.ident(n.label || n.props.name) : '') : E.ident(n.props.name);
  const cellParam = (n, name) => {
    if (!isCell(n) || !('params' in n.props)) return false;
    try {
      return E.parseParams(n.props.params).find(p => p.name === name) || false;
    } catch (e) {
      return false;
    }
  };
  const setCellParam = (n, name, src) => {
    n.props.params = String(n.props.params)
      .split(/\n|;/)
      .map(l => {
        const m = l.replace(/#.*$/, '').match(/^\s*([A-Za-z_]\w*)\s*=/);
        if (!m || m[1] !== name) return l;
        if (src == null) return '';
        const p = cellParam(n, name);
        return `${name} = ${src} [${Math.min(p.lo, +src)}, ${Math.max(p.hi, +src)}]`;
      })
      .filter(l => l.trim())
      .join('\n');
  };
  // the part of a list that a value is for: an element by its name, or a parameter inside an equation block
  const target = (items, name) => {
    const el = items.find(q => !isCell(q) && q.nm === name);
    if (el) return { q: el };
    const cs = items.filter(isCell);
    for (const q of cs)
      if (q.nm && name.startsWith(q.nm + '_') && cellParam(q, name.slice(q.nm.length + 1)))
        return { q, p: name.slice(q.nm.length + 1) };
    const hit = cs.filter(q => name.startsWith(q.scope) && cellParam(q, name.slice(q.scope.length)));
    return hit.length === 1 ? { q: hit[0], p: name.slice(hit[0].scope.length) } : null;
  };
  const VAR = () => E.defaults('var', {});
  // give one part its value. Expressions are written in the names of the model around the copy.
  const give = (items, name, src) => {
    const hit = target(items, name);
    if (!hit) return false;
    const { q, p } = hit;
    if (p) {
      if (number(src)) setCellParam(q, p, src);
      else {
        // the block now reads the value from the model, under a name of its own
        const nm = name;
        setCellParam(q, p, null);
        for (const k of TEXT[q.type]) q.props[k] = names(q.props[k], x => (x === p ? nm : x));
        items.push({ id: q.id + '~' + p, nm, scope: q.scope, type: 'var', props: { ...VAR(), name: nm, eq: src } });
      }
      return true;
    }
    const P = q.props;
    if (q.type === 'param' && number(src)) {
      P.value = +src;
      P.min = Math.min(+P.min, +src);
      P.max = Math.max(+P.max, +src);
    } else if (q.type === 'stock') P.init = src;
    else if (q.type === 'flow' || q.type === 'var') P.eq = src;
    else {
      q.type = 'var';
      q.props = { ...VAR(), name: P.name, unit: P.unit || '', eq: src };
    }
    return true;
  };

  let memo = new Map();
  const defOf = name =>
    E.doc.at === name ? E.doc : E.doc.subs && Object.hasOwn(E.doc.subs, name) ? E.doc.subs[name] : null;
  S.defOf = defOf;
  S.list = () => Object.keys(E.doc.subs || {});
  // a definition as a flat list of parts, copies inside it included: {items, links, errs}
  const expand = (name, stack) => {
    if (memo.has(name)) return memo.get(name);
    const out = { items: [], links: [], errs: [] },
      def = defOf(name);
    for (const n of def.nodes) {
      if (n.type === 'sub') {
        const c = copy(n, [...stack, name]);
        out.errs.push(...c.errs.map(e => `${E.nameOf(n)}: ${e}`));
        out.items.push(...c.items);
        out.links.push(...c.links);
      } else if (isPart(n)) {
        const nm = nameIn(n);
        if (E.sd.isEl(n) && (E.RESERVED.has(nm) || /[^\w\s]/.test(String(n.props.name || '').trim())))
          out.errs.push(`"${n.props.name}" cannot be used as a name: open the submodel and rename it`);
        out.items.push({ id: n.id, nm, scope: '', type: n.type, props: { ...n.props } });
      }
    }
    for (const l of def.links) out.links.push({ from: l.from, to: l.to, sign: l.sign });
    memo.set(name, out);
    return out;
  };
  const copy = (n, stack) => {
    const of = n.props.of,
      none = e => ({ items: [], links: [], errs: [e] });
    if (!of) return none('choose which submodel this is a copy of');
    if (!defOf(of)) return none(`there is no submodel called "${of}" in this file`);
    if (stack.includes(of)) return none(`"${of}" would contain itself`);
    const base = expand(of, stack),
      pre = E.ident(n.props.name) + '_',
      errs = [...base.errs];
    const items = base.items.map(q => {
      const c = { ...q, props: { ...q.props }, id: n.id + '/' + q.id, scope: pre + q.scope };
      reread(c, x => pre + x);
      c.nm = isCell(q) && !q.nm ? '' : pre + q.nm;
      if (E.sd.isEl(q)) c.props.name = c.nm;
      for (const k of ['from', 'to']) if (q.type === 'flow' && q.props[k]) c.props[k] = n.id + '/' + q.props[k];
      return c;
    });
    let list = [];
    try {
      list = S.parseSet(n.props.set);
    } catch (e) {
      errs.push(e.message);
    }
    for (const { name, src } of list)
      if (!give(items, pre + name, src)) errs.push(`"${of}" has nothing called ${name} to set`);
    return {
      items,
      errs,
      links: base.links.map(l => ({ ...l, from: n.id + '/' + l.from, to: n.id + '/' + l.to }))
    };
  };

  // ---------- the whole model as the engine sees it ----------
  // the elements of a copy exist only here. They keep their identity from one edit to the next, so a running
  // model keeps its state; on the canvas they stand where their copy stands.
  const box = {};
  for (const k of ['x', 'y', 'w', 'h'])
    Object.defineProperty(box, k, {
      get() {
        return this.virt.host[k];
      }
    });
  let F = { doc: null, ver: -1, all: [], links: [], errs: new Map(), kids: new Map(), ids: new Map() };
  const hash = s => {
    let h = 7;
    for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 1000003;
    return h;
  };
  const drop = v => {
    E.rt.delete(v.id);
    delete E.sd.vals['@' + v.id];
  };
  S.flat = () => {
    if (F.doc === E.doc && F.ver === E.version) return F;
    const was = F.doc === E.doc || F.ids.size ? F.ids : new Map(),
      subs = E.doc.nodes.filter(n => n.type === 'sub');
    F = {
      doc: E.doc,
      ver: E.version,
      all: E.doc.nodes,
      links: E.doc.links,
      errs: new Map(),
      kids: new Map(),
      ids: new Map()
    };
    memo = new Map();
    const more = [],
      wires = [];
    for (const n of subs) {
      const c = copy(n, E.doc.at ? [E.doc.at] : []),
        kids = [];
      for (const q of c.items) {
        const p = q.props;
        // copies of a random part draw different numbers
        if ('seed' in p && Number.isFinite(+p.seed)) p.seed = +p.seed + hash(q.scope);
        let v = was.get(q.id);
        if (v && v.type !== q.type) {
          drop(v);
          v = null;
        }
        if (v && isCell(v) && JSON.stringify(v.props) !== JSON.stringify(p)) drop(v);
        if (!v) {
          v = Object.create(box);
          v.id = q.id;
          v.type = q.type;
        }
        v.props = p;
        v.virt = { host: n, scope: q.scope, nm: q.nm, local: q.nm.slice(E.ident(n.props.name).length + 1) };
        v.label = isCell(v) ? q.nm || q.scope + q.type : '';
        kids.push(v);
        F.ids.set(v.id, v);
      }
      if (c.errs.length) F.errs.set(n.id, c.errs);
      F.kids.set(n.id, kids);
      more.push(...kids);
      wires.push(...c.links);
    }
    for (const [id, v] of was) if (!F.ids.has(id)) drop(v);
    if (more.length) {
      F.all = E.doc.nodes.concat(more);
      F.links = E.doc.links.concat(wires);
    }
    return F;
  };
  S.nodes = () => S.flat().all;
  S.links = () => S.flat().links;
  S.byId = id => S.flat().ids.get(id);
  S.kids = n => S.flat().kids.get(n.id) || [];
  S.host = n => (n && n.virt ? n.virt.host : n);
  S.problem = n => {
    const F = S.flat(),
      own = F.errs.get(n.id);
    if (own) return own[0];
    const pre = E.ident(n.props.name) + '_';
    for (const v of F.kids.get(n.id) || []) {
      const e = E.rt.get(v.id)?.err;
      if (e) return `${v.virt.local || v.type}: ${e.replaceAll(pre, '')}`;
    }
    return null;
  };
  // write a value back: into the element itself, or into the copy it belongs to
  S.put = (n, k, v) => {
    if (!n.virt) {
      n.props[k] = v;
      return;
    }
    n.props[k] = v;
    S.setValue(n.virt.host, n.virt.local, String(v));
  };

  // ---------- what a copy can be given ----------
  // inputs: parameters (its own and those inside blocks) and starting values; other: everything else by name
  S.inputs = of => {
    if (!defOf(of)) return { inputs: [], other: [] };
    S.flat();
    const { items } = expand(of, E.doc.at ? [E.doc.at] : []),
      inputs = [],
      stocks = [],
      other = [];
    for (const q of items) {
      if (isCell(q)) {
        if (!('params' in q.props)) continue;
        try {
          for (const p of E.parseParams(q.props.params)) {
            const bare = q.scope + p.name;
            const nm = target(items, bare)?.p === p.name && target(items, bare).q === q ? bare : q.nm + '_' + p.name;
            inputs.push({ name: nm, src: String(p.v), kind: q.type + ' parameter' });
          }
        } catch (e) {}
      } else if (q.type === 'param')
        inputs.push({ name: q.nm, src: String(q.props.value), unit: q.props.unit, kind: 'param' });
      else if (q.type === 'stock')
        stocks.push({ name: q.nm, src: String(q.props.init), unit: q.props.unit, kind: 'start' });
      else other.push({ name: q.nm, src: String(q.props.eq ?? q.props.input ?? ''), unit: q.props.unit, kind: q.type });
    }
    return { inputs: inputs.concat(stocks), other };
  };
  // a link drawn from an element to a copy: the input of the same name now follows that element
  S.bind = (a, n) => {
    const nm = E.sd.isEl(a) && E.ident(a.props.name),
      { inputs } = S.inputs(n.props.of),
      hit = nm && inputs.find(q => q.name === nm);
    if (!hit) {
      E.ui.toast(
        `${E.nameOf(n)} has no input called ${nm || E.nameOf(a)}: select it and write the name next to an input`
      );
      return false;
    }
    S.setValue(n, nm, nm);
    E.ui.toast(`${E.nameOf(n)}: ${nm} now follows ${nm}`);
    return true;
  };

  // ---------- open and close a definition ----------
  const stash = () => Object.fromEntries(FIELDS.filter(k => E.doc[k] !== undefined).map(k => [k, E.doc[k]]));
  const lay = o => {
    for (const k of FIELDS) {
      if (o[k] === undefined) delete E.doc[k];
      else E.doc[k] = o[k];
    }
    E.doc.nodes ||= [];
    E.doc.links ||= [];
  };
  const store = () => {
    const d = stash();
    for (const k of ['comments', 'scen', 'fit']) {
      const v = d[k];
      if (v && !(Array.isArray(v) ? v.length : Object.keys(v).length)) delete d[k];
    }
    return d;
  };
  const moved = () => {
    E.sel.clear();
    E.selLink = null;
    E.rt.clear();
    E.sd.reset();
    E.touch();
  };
  S.open = name => {
    if (!defOf(name) || E.doc.at === name) return false;
    const d = E.doc;
    if (d.at) d.subs[d.at] = store();
    else d.root = stash();
    d.trail = (d.trail || []).includes(name) ? d.trail.slice(0, d.trail.indexOf(name) + 1) : [...(d.trail || []), name];
    d.at = name;
    lay(d.subs[name]);
    moved();
    return true;
  };
  // one level up, or all the way out
  S.close = all => {
    const d = E.doc;
    if (!d.at) return false;
    d.subs[d.at] = store();
    const up = all ? null : d.trail[d.trail.length - 2];
    if (up && defOf(up)) {
      d.trail = d.trail.slice(0, -1);
      d.at = up;
      lay(d.subs[up]);
    } else {
      lay(d.root);
      delete d.at;
      delete d.trail;
      delete d.root;
    }
    moved();
    return true;
  };
  // the same document with no definition open: what is saved, shared and compared
  S.closed = doc => {
    if (!doc || !doc.at || !doc.root) return doc;
    const { at, trail, root, ...rest } = doc,
      def = {};
    for (const k of FIELDS) {
      const v = doc[k];
      delete rest[k];
      if (k === 'nodes' || k === 'links' || (v && (Array.isArray(v) ? v.length : Object.keys(v).length))) def[k] = v;
    }
    return { ...rest, ...root, subs: { ...rest.subs, [at]: def } };
  };

  // ---------- definitions: names, use, copies ----------
  const everyList = () => {
    const d = E.doc,
      o = [d.nodes];
    if (d.root) o.push(d.root.nodes);
    for (const k of S.list()) if (k !== d.at) o.push(d.subs[k].nodes);
    return o;
  };
  S.count = name => everyList().reduce((s, L) => s + L.filter(n => n.type === 'sub' && n.props.of === name).length, 0);
  S.freeDef = base => {
    const used = new Set(S.list());
    if (!used.has(base)) return base;
    let i = 2;
    while (used.has(`${base} ${i}`)) i++;
    return `${base} ${i}`;
  };
  S.renameDef = (from, to) => {
    to = String(to || '').trim();
    if (!to || to === from || !defOf(from)) return false;
    to = S.freeDef(to);
    E.doc.subs = Object.fromEntries(Object.entries(E.doc.subs).map(([k, v]) => [k === from ? to : k, v]));
    for (const L of everyList()) for (const n of L) if (n.type === 'sub' && n.props.of === from) n.props.of = to;
    if (E.doc.at === from) E.doc.at = to;
    if (E.doc.trail) E.doc.trail = E.doc.trail.map(x => (x === from ? to : x));
    E.touch();
    return to;
  };
  S.delDef = name => {
    if (S.count(name) || E.doc.at === name || (E.doc.trail || []).includes(name)) return false;
    delete E.doc.subs[name];
    E.touch();
    return true;
  };
  // give this copy a definition of its own, so changes to it leave the others alone
  S.fork = n => {
    const def = defOf(n.props.of);
    if (!def) return null;
    const nm = S.freeDef(n.props.of);
    E.doc.subs[nm] = clone({ nodes: def.nodes, links: def.links });
    n.props.of = nm;
    E.touch();
    return nm;
  };
  // the definitions a set of nodes needs, those inside other definitions included
  S.used = (nodes, subs = E.doc.subs || {}) => {
    const out = {};
    const walk = ns => {
      for (const n of ns)
        if (n.type === 'sub' && Object.hasOwn(subs, n.props.of) && !Object.hasOwn(out, n.props.of)) {
          out[n.props.of] = subs[n.props.of];
          walk(subs[n.props.of].nodes);
        }
    };
    walk(nodes);
    return out;
  };
  // bring in definitions from another file or a paste; one with the same name but other contents is renamed.
  // Returns the names that changed; `nodes` are the pasted nodes, updated to match.
  S.merge = (subs, nodes) => {
    if (!subs || !Object.keys(subs).length) return {};
    E.doc.subs ||= {};
    const as = {},
      add = {};
    for (const [k, v] of Object.entries(subs)) {
      const have = defOf(k),
        same = have && JSON.stringify([have.nodes, have.links]) === JSON.stringify([v.nodes, v.links]);
      if (same) continue;
      let nm = k,
        i = 2;
      while (Object.hasOwn(E.doc.subs, nm) || Object.hasOwn(add, nm)) nm = `${k} ${i++}`;
      if (nm !== k) as[k] = nm;
      add[nm] = clone(v);
    }
    for (const L of [nodes, ...Object.values(add).map(d => d.nodes)])
      for (const n of L) if (n.type === 'sub' && Object.hasOwn(as, n.props.of)) n.props.of = as[n.props.of];
    Object.assign(E.doc.subs, add);
    return as;
  };

  // ---------- group and ungroup ----------
  // Turn the selected parts into a submodel with one copy of it in their place. The model gives the same numbers:
  // what the parts read from outside becomes an input, and equations outside read the new names.
  S.group = (ids, title) => {
    const doc = E.doc,
      sel = new Set(ids);
    E.sd.compile();
    let inside = doc.nodes.filter(n => sel.has(n.id) && S.isPart(n));
    const has = id => inside.some(n => n.id === String(id).split('/')[0]);
    // a flow with an end outside stays outside and is piped to the copy
    for (let k = -1; k !== inside.length; ) {
      k = inside.length;
      inside = inside.filter(n => n.type !== 'flow' || ['from', 'to'].every(e => !n.props[e] || has(n.props[e])));
    }
    if (!inside.length) throw new Error('select stocks, flows, variables, parameters, blocks or submodels to group');
    const In = new Set(inside.map(n => n.id));
    for (const l of doc.links) {
      const a = E.byId(l.from),
        b = E.byId(l.to);
      if (a?.type === 'queue' && b?.type === 'queue' && In.has(a.id) !== In.has(b.id))
        throw new Error(`${E.nameOf(a)} sends customers to ${E.nameOf(b)}: select both queues`);
    }
    const bad = inside.map(n => [n, E.getRt(n).err]).find(q => q[1]);
    if (bad) throw new Error(`${E.nameOf(bad[0])} has a problem to fix first: ${bad[1]}`);
    // names the group provides, and names it needs
    const giver = x =>
        S.host(E.sd.byName[x]) || E.sd.ext.find(q => q[0] === x)?.[1] || S.host(E.sd.pub.find(q => q.k === x)?.n),
      mine = x => {
        const g = giver(x);
        return !!g && In.has(g.id);
      };
    const need = new Set(inside.flatMap(free).filter(x => !mine(x) && giver(x)));
    const base = String(title || '').trim() || 'part',
      of = S.freeDef(base),
      nodes = clone(inside).map(({ _nm, ...n }) => n),
      b = R.bounds(inside),
      set = [];
    let i = 0;
    for (const x of need) {
      const g = E.sd.byName[x],
        v = +E.sd.vals[x] || 0,
        P = g && g.type === 'param' ? g.props : null;
      const p = E.defaults('param', {});
      Object.assign(p, { name: x, value: P ? P.value : +v.toPrecision(6), unit: (g && g.props.unit) || '' });
      p.min = P ? P.min : Math.min(0, 2 * p.value);
      p.max = P ? P.max : Math.max(1, 2 * p.value);
      const t = E.types.param;
      nodes.push({
        id: E.uid(),
        type: 'param',
        x: Math.round(b.x) + i++ * (t.w + 20),
        y: Math.round(b.y) - t.h - 60,
        w: t.w,
        h: t.h,
        props: p
      });
      set.push({ name: x, src: x });
    }
    const T = E.types.sub,
      name = E.freeName(E.ident(base).toLowerCase()),
      pre = E.ident(name) + '_';
    const inst = {
      id: E.uid(),
      type: 'sub',
      x: Math.round(b.x + b.w / 2 - T.w / 2),
      y: Math.round(b.y + b.h / 2 - T.h / 2),
      w: T.w,
      h: T.h,
      props: { ...E.defaults('sub', {}), name, of, set: writeSet(set) }
    };
    const rest = doc.nodes.filter(n => !In.has(n.id));
    for (const n of rest) {
      if (S.isPart(n)) reread(n, x => (mine(x) ? pre + x : undefined));
      if (n.type === 'flow')
        for (const k of ['from', 'to']) if (n.props[k] && has(n.props[k])) n.props[k] = inst.id + '/' + n.props[k];
    }
    const inner = doc.links.filter(l => In.has(l.from) && In.has(l.to)),
      outer = [],
      seen = new Set();
    for (const l of doc.links) {
      const a = In.has(l.from),
        z = In.has(l.to);
      if (a && z) continue;
      if (!a && !z) {
        outer.push(l);
        continue;
      }
      // views of a grouped part now show the copy; the other arrows are drawn from the equations
      const to = E.byId(l.to);
      if (a && to && E.type(to).sink && !seen.has(l.to)) {
        seen.add(l.to);
        outer.push({ ...l, from: inst.id });
      }
    }
    // saved scenarios set values by name
    const moveKeys = o => {
      for (const k of Object.keys(o || {}))
        if (mine(k)) {
          o[pre + k] = o[k];
          delete o[k];
        }
    };
    for (const s of doc.scen || []) {
      for (const k in s.eqs || {}) s.eqs[k] = names(s.eqs[k], x => (mine(x) ? pre + x : undefined));
      moveKeys(s.over);
      moveKeys(s.eqs);
    }
    doc.subs = { ...(doc.subs || {}), [of]: { nodes, links: clone(inner) } };
    doc.nodes = [...rest, inst];
    doc.links = outer;
    for (const n of inside) E.rt.delete(n.id);
    E.touch();
    return inst;
  };
  // put the parts of a copy back on the canvas, named <copy>_<part>, with the values it was given
  S.ungroup = inst => {
    const def = defOf(inst.props.of);
    if (!def) throw new Error('this copy has no submodel to take apart');
    const pre = E.ident(inst.props.name) + '_',
      map = new Map(),
      nodes = clone(def.nodes),
      links = clone(def.links),
      b = nodes.length ? R.bounds(nodes) : inst,
      dx = Math.round(inst.x + inst.w / 2 - b.x - b.w / 2),
      dy = Math.round(inst.y + inst.h / 2 - b.y - b.h / 2);
    for (const n of nodes) {
      const id = E.uid();
      map.set(n.id, id);
      n.id = id;
    }
    const re = id => {
      const [a, ...more] = String(id).split('/');
      return map.has(a) ? [map.get(a), ...more].join('/') : '';
    };
    for (const n of nodes) {
      n.x += dx;
      n.y += dy;
      if (S.isPart(n)) {
        reread(n, x => pre + x);
        if (isCell(n)) n.label = pre + (nameIn(n) || n.type);
        else n.props.name = pre + E.ident(n.props.name);
      }
      if (n.type === 'flow') for (const k of ['from', 'to']) if (n.props[k]) n.props[k] = re(n.props[k]);
    }
    const parts = nodes.filter(isPart).map(n => ({
        n,
        id: n.id,
        type: n.type,
        props: n.props,
        scope: pre,
        nm: isCell(n) ? E.ident(n.label) : E.ident(n.props.name)
      })),
      was = parts.length;
    for (const { name, src } of S.setOf(inst)) {
      if (give(parts, pre + name, src)) continue;
      const s = nodes.find(n => n.type === 'sub' && (pre + name).startsWith(E.ident(n.props.name) + '_'));
      if (s) S.setValue(s, (pre + name).slice(E.ident(s.props.name).length + 1), src);
    }
    for (const q of parts.slice(0, was)) {
      q.n.type = q.type;
      q.n.props = q.props;
    }
    for (const q of parts.slice(was)) {
      const t = E.types.var;
      nodes.push({ id: E.uid(), type: 'var', x: inst.x, y: inst.y - t.h - 20, w: t.w, h: t.h, props: q.props });
    }
    for (const l of links) {
      l.id = E.uid('l');
      l.from = map.get(l.from);
      l.to = map.get(l.to);
    }
    const d = E.doc,
      shown = nodes.filter(n => n.type === 'stock');
    for (const l of d.links)
      if (l.from === inst.id) for (const s of shown) links.push({ ...l, id: E.uid('l'), from: s.id });
    for (const n of d.nodes)
      if (n.type === 'flow')
        for (const k of ['from', 'to'])
          if (String(n.props[k] || '').startsWith(inst.id + '/')) n.props[k] = re(n.props[k].slice(inst.id.length + 1));
    d.nodes = d.nodes.filter(n => n !== inst).concat(nodes);
    d.links = d.links.filter(l => l.from !== inst.id && l.to !== inst.id).concat(links.filter(l => l.from && l.to));
    E.rt.delete(inst.id);
    E.touch();
    return nodes;
  };

  // ---------- the node ----------
  // what a copy shows: the names asked for, else its stocks, else what its blocks give, else its variables
  const outputs = n => {
    const kids = S.kids(n),
      pre = E.ident(n.props.name) + '_',
      all = () =>
        kids.flatMap(v => {
          if (E.sd.isEl(v)) return v._nm ? E.sd.series(v) : [];
          const rt = E.getRt(v);
          return rt.err
            ? []
            : (E.type(v).series(v) || []).map(q => ({
                ...q,
                name: (v.virt.nm ? v.virt.nm + '_' : v.virt.scope) + q.name
              }));
        });
    const want = String(n.props.show || '')
      .split(/[,\s]+/)
      .filter(Boolean);
    if (want.length) {
      const have = all();
      return want
        .map(
          w => have.find(q => q.name === pre + w) || have.find(q => q.name.startsWith(pre) && q.name.endsWith('_' + w))
        )
        .filter(Boolean);
    }
    for (const pick of [v => v.type === 'stock', isCell, v => v.type === 'var' || v.type === 'flow']) {
      const vs = kids.filter(pick);
      if (vs.length)
        return all()
          .filter(q => vs.some(v => (E.sd.isEl(v) ? q.name === v._nm : q.name.startsWith(v.virt.nm || v.virt.scope))))
          .slice(0, 6);
    }
    return [];
  };
  S.outputs = outputs;
  E.reg('sub', {
    label: 'Submodel',
    group: 'MODEL',
    w: 240,
    h: 150,
    help: 'A part of a model that is built once and used many times. Select some elements and choose SUBMODEL to make one, then add copies of it: each copy keeps its own numbers. Elsewhere, write copy_element to read a value from inside. Double-click to open the submodel; a change there changes every copy.',
    inDesc: 'each input takes a number or an equation of the model around it',
    outDesc: 'every value inside, as <copy>_<element>, in any equation; link to a graph to plot what the copy shows',
    props: {
      name: { def: 'part', kind: 'text', label: 'name of this copy' },
      of: { def: '', kind: 'text', label: 'copy of', show: () => false },
      set: { def: '', kind: 'code', label: 'values: name = value or equation', show: () => false },
      show: { def: '', kind: 'text', label: 'show and plot (names inside, blank = its stocks)' }
    },
    // problems inside a copy are the copy's problems
    init(n) {
      let own = null;
      return {
        get err() {
          return own || S.problem(n);
        },
        set err(v) {
          own = v;
        }
      };
    },
    series: n => outputs(n),
    badge: n => n.props.of || '',
    draw(ctx, n, rt, w, h) {
      const pre = E.ident(n.props.name) + '_',
        list = outputs(n),
        rows = Math.min(list.length, Math.max(1, Math.floor((h - 6) / 26)));
      if (!list.length) {
        R.text(ctx, n.props.of ? `${S.kids(n).length} parts` : 'choose one in the inspector', 6, 14, 9);
        return;
      }
      const rh = (h - 4) / rows;
      for (let i = 0; i < rows; i++) {
        const q = list[i],
          y = 2 + i * rh,
          nm = q.name.startsWith(pre) ? q.name.slice(pre.length) : q.name,
          v = q.y.length ? q.y[q.y.length - 1] : NaN;
        R.text(ctx, R.clipText(ctx, nm, 84), 6, y + rh / 2 - 1, 8);
        R.text(ctx, E.fmt(v), 6, y + rh / 2 + 9, 9, { w: 700 });
        R.spark(ctx, q.y, 96, y + 3, w - 102, Math.max(8, rh - 7));
      }
    }
  });
})();
