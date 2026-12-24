#!/usr/bin/env node
// EDDY MCP server: lets an agent read the node catalogue and templates, build and check EDDY documents,
// run them headless, save them as .eddy.json and open them in the app.
// No dependencies: it speaks MCP (JSON-RPC 2.0 over stdio, one message per line) and runs the app's own
// engine scripts in a Node vm, so what it simulates is exactly what the browser simulates.
import fs from 'fs';
import vm from 'vm';
import path from 'path';
import os from 'os';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const APP = path.resolve(HERE, '../app');
const ORDER = [
  'core',
  'sys',
  'icons',
  'lib',
  'render',
  'sd',
  'nodes_model',
  'nodes_dyn',
  'nodes_sys',
  'nodes_view',
  'nodes_cx',
  'nodes_pop',
  'nodes_ops',
  'nodes_sub',
  'calc',
  'typeset',
  'calc3d',
  'nodes_graph',
  'sysmap',
  'fit',
  'fit_src',
  'opt',
  'share',
  'import',
  'nodes_cyb',
  'nodes_fc',
  'theory',
  'theory_math',
  'units',
  'templates',
  'templates_cyb',
  'templates_fc',
  'templates_biz',
  'templates_x',
  'tpl_info'
];
const APP_URL = process.env.EDDY_URL || 'http://localhost:8766/';

// ---------- engine: the app's scripts in a sandbox with just enough browser ----------
const noop = () => {};
const ctx2d = new Proxy(
  {},
  {
    get: (t, k) =>
      k === 'measureText'
        ? () => ({ width: 5 })
        : k === 'getImageData' || k === 'createImageData'
          ? () => ({ data: new Uint8ClampedArray(4) })
          : k in t
            ? t[k]
            : noop,
    set: (t, k, v) => ((t[k] = v), true)
  }
);
const el = () => ({
  getContext: () => ctx2d,
  style: {},
  classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
  addEventListener: noop,
  append: noop,
  appendChild: noop,
  setAttribute: noop,
  querySelector: () => null,
  querySelectorAll: () => [],
  dataset: {},
  width: 0,
  height: 0
});
const box = {
  console: { log: noop, warn: noop, error: noop, info: noop },
  Math,
  Date,
  JSON,
  setTimeout,
  clearTimeout,
  performance: { now: () => Number(process.hrtime.bigint() / 1000n) / 1000 },
  requestAnimationFrame: noop,
  devicePixelRatio: 1,
  innerWidth: 1400,
  innerHeight: 900,
  addEventListener: noop,
  matchMedia: () => ({ matches: false, addEventListener: noop }),
  localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
  location: { hash: '', search: '', href: 'http://localhost/' },
  history: { replaceState: noop },
  document: {
    createElement: el,
    getElementById: el,
    querySelector: () => el(),
    querySelectorAll: () => [],
    documentElement: el(),
    body: el(),
    addEventListener: noop,
    fonts: { ready: Promise.resolve() }
  },
  navigator: {},
  TextDecoder,
  Image: function () {},
  Path2D: function () {},
  OffscreenCanvas: function () {
    return el();
  }
};
box.window = box;
box.globalThis = box;
box.self = box;
vm.createContext(box);
const loadErrors = [];
for (const f of ORDER) {
  try {
    vm.runInContext(fs.readFileSync(path.join(APP, 'js', f + '.js'), 'utf8'), box, { filename: f + '.js' });
  } catch (e) {
    loadErrors.push(f + ': ' + e.message);
  }
}
const E = box.E;
E.fixedBudget = true; // work per frame by count, not by wall clock, so headless runs repeat exactly

// ---------- helpers ----------
const plain = v => JSON.parse(JSON.stringify(v ?? null));
const findTpl = name => {
  const q = String(name || '').toLowerCase();
  return E.templates.find(t => t.name.toLowerCase() === q) || E.templates.find(t => t.name.toLowerCase().includes(q));
};
const theoryOf = type => {
  const x = (E.theory.types || {})[type];
  return x ? { idea: x.idea, eq: x.eq, read: x.read, try: x.try, ref: x.ref, math: x.math } : null;
};
const propSpec = type =>
  Object.fromEntries(
    Object.entries(
      E.types[type]
        ? E.types[type].selector
          ? Object.assign({}, E.types[type].props, E.types[type].common)
          : E.types[type].props || {}
        : E.kinds[type].props
    ).map(([k, p]) => [k, Object.fromEntries(Object.entries(p).filter(([, v]) => typeof v !== 'function'))])
  );

// node fields besides props that a document may carry: title, plot window, register entry, colour, paused
const KEEP = ['label', 'vp', 'meta', 'color', 'accent', 'paused'];
// nodes and links of a document or of one submodel; `at` says which, in the problems it reports
const parts = (d, at, problems) => {
  const nodes = [],
    links = [];
  for (const n of d.nodes) {
    if (!n || !n.id) {
      problems.push(at + 'a node has no id');
      continue;
    }
    if (!E.types[n.type]) {
      problems.push(`${at}node ${n.id}: unknown type "${n.type}" (see eddy_list_types)`);
      continue;
    }
    const props = Object.assign(E.defaults(n.type, n.props), n.props || {}),
      t = E.kinds[props[E.types[n.type].selector]] || E.types[n.type],
      can = E.propsOf(n.type, props);
    for (const k of Object.keys(n.props || {}))
      if (!(k in can) && !['name', 'text'].includes(k))
        problems.push(
          `${at}node ${n.id} (${n.type}): prop "${k}" is not one of ${Object.keys(can).join(', ') || 'none'}`
        );
    const o = { id: String(n.id), type: n.type, x: +n.x || 0, y: +n.y || 0, w: +n.w || t.w, h: +n.h || t.h, props };
    for (const k of KEEP) if (n[k] !== undefined) o[k] = n[k];
    nodes.push(o);
  }
  const ids = new Map(nodes.map(n => [n.id, n]));
  for (const l of d.links || []) {
    const a = ids.get(l && l.from),
      b = ids.get(l && l.to);
    if (!a || !b) {
      problems.push(`${at}link ${l && l.from} → ${l && l.to}: missing endpoint`);
      continue;
    }
    if (!E.canLink(a, b))
      problems.push(`${at}link ${a.id} (${a.type}) → ${b.id} (${b.type}) is not allowed by EDDY's link rules`);
    links.push(Object.assign({ id: l.id || 'l' + links.length, sign: '+', bend: 0.12, delay: false }, l));
  }
  for (const n of nodes)
    if (n.type === 'flow')
      // an end inside a copy of a submodel ("copy/stock") is checked when the model compiles
      for (const k of ['from', 'to'])
        if (n.props[k] && !ids.has(String(n.props[k]).split('/')[0]))
          problems.push(`${at}flow ${n.id}: props.${k} = "${n.props[k]}" is not a node id`);
  return { nodes, links };
};
// same rules as the app's importer (ui.js io.validate) plus the link rules and an engine dry run
const normalise = d => {
  d = E.sub.closed(d);
  if (!d || !Array.isArray(d.nodes)) throw new Error('not an EDDY document: it needs a nodes array');
  if (d.nodes.length > 2000) throw new Error(`too many nodes (${d.nodes.length}): the limit is 2000`);
  if (Array.isArray(d.links) && d.links.length > 8000)
    throw new Error(`too many links (${d.links.length}): the limit is 8000`);
  d = E.migrate(Object.assign({}, d));
  const problems = [];
  const { nodes, links } = parts(d, '', problems);
  const doc = {
    v: E.FORMAT,
    title: d.title || 'untitled',
    nodes,
    links,
    sim: Object.assign({ dt: 0.05, method: 'rk4', speed: 1 }, d.sim || {})
  };
  const subs = Object.entries(d.subs || {}).filter(([, q]) => q && Array.isArray(q.nodes));
  if (subs.length)
    doc.subs = Object.fromEntries(
      subs.map(([k, q]) => [k, { ...q, ...parts(E.migrate({ v: d.v, ...q }), `submodel ${k}: `, problems) }])
    );
  const scen = E.sysmap.cleanScen(d.scen);
  if (scen.length) doc.scen = scen;
  const fit = E.fit.clean(d.fit);
  if (fit) doc.fit = fit;
  const opt = E.opt.clean(d.opt);
  if (opt) doc.opt = opt;
  const comments = E.share.cleanComments(d.comments),
    versions = E.share.cleanVersions(d.versions);
  if (comments.length) doc.comments = comments;
  if (versions.length) doc.versions = versions;
  return { doc, problems };
};

// the app's own frame step (sd.js E.simStep), not a copy
const step = dt => E.simStep(dt);
const install = doc => {
  E.doc = doc;
  E.rt.clear();
  E.sel.clear();
  E.selLink = null;
  E.sd.reset();
  E.signals.list = [];
  E.loops.sel = -1;
  E.simReset();
  E.setAllRunning(true);
  E.touch();
};
const thin = (t, y, k) => {
  const n = Math.min(t.length, y.length);
  if (n <= k) return { t: Array.from(t).slice(0, n), y: Array.from(y).slice(0, n) };
  const o = { t: [], y: [] };
  for (let i = 0; i < k; i++) {
    const j = Math.round((i * (n - 1)) / (k - 1));
    o.t.push(t[j]);
    o.y.push(y[j]);
  }
  return o;
};
// summary of a series so an agent need not read arrays: settled (the last 20% moves < 1% of the full range),
// trend (slope over the last 30%, per unit of t) and period (mean spacing of upward mean crossings in the second half)
const summary = (t, y) => {
  const n = Math.min(t.length, y.length);
  if (n < 10) return {};
  const fin = y.filter(Number.isFinite);
  if (fin.length < n) return { settled: false };
  const lo = Math.min(...fin),
    hi = Math.max(...fin),
    R = hi - lo || Math.abs(hi) || 1;
  const tail = y.slice(Math.floor(n * 0.8)),
    settled = Math.max(...tail) - Math.min(...tail) < 0.01 * R;
  const a = Math.floor(n * 0.7),
    m = n - a;
  let st = 0,
    sy = 0,
    stt = 0,
    sty = 0;
  for (let i = a; i < n; i++) {
    st += t[i];
    sy += y[i];
    stt += t[i] * t[i];
    sty += t[i] * y[i];
  }
  const den = m * stt - st * st,
    trend = den ? (m * sty - st * sy) / den : 0;
  const h = Math.floor(n / 2),
    mean = y.slice(h).reduce((s, v) => s + v, 0) / (n - h),
    up = [];
  for (let i = h + 1; i < n; i++) if (y[i - 1] < mean && y[i] >= mean) up.push(t[i]);
  const period = !settled && up.length >= 3 ? (up[up.length - 1] - up[0]) / (up.length - 1) : null;
  return { settled, trend: r4(trend), period: period === null ? null : r4(period) };
};
const r4 = v => (typeof v === 'number' && isFinite(v) ? +v.toPrecision(5) : v);
// limit: how long a call may compute, in ms, so an agent is not left waiting
const run = (doc, seconds, points, only, limit = 20000) => {
  install(doc);
  const frames = Math.max(1, Math.round(seconds * 60)),
    t0 = Date.now();
  let ran = 0;
  for (; ran < frames && Date.now() - t0 < limit; ran++) {
    try {
      step(1 / 60);
    } catch (e) {
      return { error: 'engine: ' + e.message, ran };
    }
  }
  const out = { wallSeconds: ran / 60, sdTime: r4(E.sd.t), errors: [], nodes: [] };
  if (E.sd.err) out.errors.push('stock & flow: ' + E.sd.err);
  try {
    const u = E.units.check();
    if (u.length) out.unitWarnings = u.map(x => x.msg);
  } catch (e) {
    /* units are optional */
  }
  if (E.sd.blowup) out.errors.push('paused, unstable: ' + E.sd.blowup.msg);
  if (ran < frames) out.errors.push(`stopped after ${ran} of ${frames} frames (${limit / 1000} s compute budget)`);
  const want = only && only.length ? new Set(only.map(String)) : null;
  for (const n of E.doc.nodes) {
    const t = E.type(n),
      rt = E.getRt(n),
      name = n.props.name || '';
    if (rt.err) out.errors.push(`${n.id} (${n.type}${name ? ' ' + name : ''}): ${rt.err}`);
    // calculator graphs: value, error and fit of every line, plus zeros, extrema and crossings
    if (t.report) {
      try {
        const rec = { id: n.id, type: E.kind(n), name, series: [], report: plain(t.report(n)) };
        if (t.points) rec.points = plain(t.points(n));
        out.nodes.push(rec);
      } catch (e) {
        out.errors.push(`${n.id}: ${e.message}`);
      }
      continue;
    }
    if (!t.series) continue;
    let ser;
    try {
      ser = t.series(n) || [];
    } catch (e) {
      continue;
    }
    if (!ser.length) continue;
    const rec = { id: n.id, type: n.type, name, badge: '' };
    try {
      rec.badge = t.badge ? t.badge(n, rt) || '' : '';
    } catch (e) {
      /* ignore */
    }
    rec.series = ser
      .filter(s => !want || want.has(s.name) || want.has(name) || want.has(n.id))
      .map(s => {
        const y = Array.from(s.y || []),
          last = y[y.length - 1];
        const fin = y.filter(Number.isFinite),
          o = {
            name: s.name,
            last: r4(last),
            min: r4(fin.length ? Math.min(...fin) : NaN),
            max: r4(fin.length ? Math.max(...fin) : NaN),
            n: y.length
          };
        Object.assign(o, summary(Array.from(s.t || y.map((_, i) => i)), y));
        if (points > 0) {
          const th = thin(s.t || y.map((_, i) => i), y, points);
          o.t = th.t.map(r4);
          o.y = th.y.map(r4);
        }
        return o;
      });
    if (rec.series.length) out.nodes.push(rec);
  }
  return out;
};

// compact builder: nodes by key, links by key, automatic grid layout for nodes without x/y
const place = (list, problems, at = '') => {
  const nodes = [],
    ids = {};
  let col = 0,
    row = 0;
  for (const [i, s] of (list || []).entries()) {
    const key = s.key || s.id || s.props?.name || 'n' + i;
    if (!E.defOf(s.type)) {
      problems.push(`${at}node ${key}: unknown type "${s.type}"`);
      continue;
    }
    const t = E.defOf(s.type),
      id = 'n' + (i + 1).toString(36) + '_' + String(key).replace(/[^\w]/g, '').slice(0, 12);
    ids[key] = id;
    let x = s.x,
      y = s.y;
    if (x == null || y == null) {
      x = 40 + col * 300;
      y = 40 + row * 240;
      if (++col >= 4) {
        col = 0;
        row++;
      }
    }
    nodes.push(
      Object.assign(
        E.unalias({ id, type: s.type, x, y, w: s.w || t.w, h: s.h || t.h, props: Object.assign({}, s.props || {}) }),
        Object.fromEntries(KEEP.filter(k => s[k] !== undefined).map(k => [k, s[k]]))
      )
    );
  }
  return { nodes, ids };
};
const build = spec => {
  const problems = [],
    { nodes, ids: keyToId } = place(spec.nodes, problems),
    subs = Object.fromEntries(
      Object.entries(spec.subs || {}).map(([k, d]) => [k, { d, ...place(d.nodes, problems, `submodel ${k}: `) }])
    );
  // a key, or a path into a copy of a submodel: "north/backlog"
  const refIn = (nodes, ids) => k => {
    const [a, ...more] = String(k).split('/'),
      id = ids[a] || a;
    if (!more.length) return id;
    const sub = subs[nodes.find(n => n.id === id)?.props.of];
    return id + '/' + (sub ? refIn(sub.nodes, sub.ids)(more.join('/')) : more.join('/'));
  };
  const wire = (nodes, ids, list) => {
    const ref = refIn(nodes, ids);
    for (const n of nodes)
      if (n.type === 'flow') for (const k of ['from', 'to']) if (n.props[k]) n.props[k] = ref(n.props[k]);
    return (list || []).map((l, i) => Object.assign({}, l, { id: 'l' + i, from: ref(l.from), to: ref(l.to) }));
  };
  const ref = refIn(nodes, keyToId),
    links = wire(nodes, keyToId, spec.links),
    defs = Object.fromEntries(
      Object.entries(subs).map(([k, q]) => [k, { nodes: q.nodes, links: wire(q.nodes, q.ids, q.d.links) }])
    );
  const fit = spec.fit && spec.fit.of ? { ...spec.fit, of: ref(spec.fit.of) } : spec.fit;
  const comments = (spec.comments || []).map((c, i) => ({
    id: 'c' + i,
    at: Date.now(),
    ...c,
    node: c.node ? ref(c.node) : ''
  }));
  const v = normalise({
    title: spec.title,
    sim: spec.sim,
    scen: spec.scen,
    fit,
    opt: spec.opt,
    comments,
    nodes,
    links,
    subs: defs
  });
  v.problems.unshift(...problems);
  v.ids = keyToId;
  return v;
};

const docFrom = a => {
  if (a.template) {
    const t = findTpl(a.template);
    if (!t) throw new Error(`no template matching "${a.template}" (see eddy_list_templates)`);
    const d = t.build();
    d.title = d.title || t.name;
    return normalise(plain(d));
  }
  if (a.spec) return build(a.spec);
  if (a.doc) return normalise(typeof a.doc === 'string' ? JSON.parse(a.doc) : plain(a.doc));
  if (a.path) {
    const p = path.resolve(a.path.replace(/^~/, os.homedir()));
    if (!E.imp.EXT.test(p)) return normalise(JSON.parse(fs.readFileSync(p, 'utf8')));
    const m = E.imp.read(E.imp.text(fs.readFileSync(p)), path.basename(p)),
      v = normalise(plain(m.doc));
    return Object.assign(v, { imported: { from: m.from, elements: m.count, time: m.time, notes: m.notes } });
  }
  throw new Error('give one of: template, spec, doc, path');
};
const b64url = s =>
  Buffer.from(s, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

// ---------- tools ----------
const SRC = {
  template: { type: 'string', description: 'template name (exact or substring)' },
  spec: { type: 'object', description: 'compact spec, as eddy_build takes' },
  doc: { type: ['object', 'string'], description: 'a full EDDY document {title, nodes, links, sim}' },
  path: {
    type: 'string',
    description: 'path to a .eddy.json file, or a Vensim .mdl, Stella .stmx/.itmx or XMILE .xmile model'
  }
};
const TOOLS = [
  {
    name: 'eddy_list_types',
    description:
      'List EDDY node types (the blocks you can put on the canvas), grouped by category, with a one-line help each. Start here.',
    inputSchema: {
      type: 'object',
      properties: {
        group: {
          type: 'string',
          description:
            'only this category, e.g. MODEL, DYNAMICS, SYSTEMS, AI / NN, VIEWS, OPERATORS, NOTATION, FLOWCHART'
        }
      }
    },
    run: a => {
      const out = {};
      for (const [k, t] of Object.entries(E.types)) {
        if (!E.shown(t) || (a.group && t.group !== a.group)) continue;
        (out[t.group] ||= []).push(`${k}: ${(t.help || t.label || '').split('. ')[0]}`);
      }
      const kinds = {};
      for (const k of Object.values(E.kinds))
        (kinds[k.family] ||= []).push(`${k.name}: ${(k.help || k.label || '').split('. ')[0]}`);
      return {
        groups: E.cat,
        types: out,
        kinds,
        note: 'graph (prop view) and math (prop op) are families. A kind name also works as a type: {type:"phase"} is {type:"graph", props:{view:"phase"}}.'
      };
    }
  },
  {
    name: 'eddy_describe_type',
    description:
      'Everything about one node type: props with defaults, ranges and choices, what it takes in and sends out, size, and the theory notes (idea, equation, math formulation).',
    inputSchema: { type: 'object', properties: { type: { type: 'string' } }, required: ['type'] },
    run: a => {
      const t = E.defOf(a.type);
      if (!t) throw new Error(`unknown type "${a.type}"`);
      return {
        type: a.type,
        label: t.label,
        group: t.group,
        help: t.help,
        size: [t.w, t.h],
        sink: !!t.sink,
        flowchart: !!t.fc,
        inputs: t.inDesc || '',
        outputs: t.outDesc || (t.series ? 'series' : ''),
        props: propSpec(a.type),
        theory: theoryOf(a.type)
      };
    }
  },
  {
    name: 'eddy_list_templates',
    description:
      'List the worked models that ship with EDDY (stock & flow, dynamics, complexity, cybernetics, biology, business case studies, flowcharts, algorithms, neural architectures).',
    inputSchema: {
      type: 'object',
      properties: {
        group: { type: 'string' },
        query: { type: 'string', description: 'filter by words in name or note' }
      }
    },
    run: a =>
      E.templates
        .filter(
          t =>
            (!a.group || t.group === a.group) &&
            (!a.query ||
              (t.name + ' ' + (t.note || '') + ' ' + (t.desc || '')).toLowerCase().includes(a.query.toLowerCase()))
        )
        .map(t => ({ group: t.group, name: t.name, note: t.note || '' }))
  },
  {
    name: 'eddy_get_template',
    description:
      'One template as a full EDDY document plus its description. Use it as a worked example of how a model is wired before building your own.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        withDoc: { type: 'boolean', description: 'include the document (default true)' }
      },
      required: ['name']
    },
    run: a => {
      const t = findTpl(a.name);
      if (!t) throw new Error(`no template matching "${a.name}"`);
      const o = {
        group: t.group,
        name: t.name,
        note: t.note,
        desc: t.desc || '',
        look: t.look || '',
        facts: t.facts || null,
        source: t.source || ''
      };
      if (a.withDoc !== false) o.doc = normalise(plain(t.build())).doc;
      return o;
    }
  },
  {
    name: 'eddy_build',
    description:
      'Build an EDDY document from a compact spec. Nodes: [{key, type, props, x?, y?, w?, h?}] (no x/y = automatic grid). Links: [{from: key, to: key, sign?: "+"|"-", delay?: bool}]. Flow props from/to may name stock keys. Parts used many times: subs {name: {nodes, links}}, and copies of them as nodes of type sub with props {name, of, set}. Returns the document and any problems (unknown types or props, links EDDY would refuse).',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        nodes: { type: 'array', items: { type: 'object' } },
        links: { type: 'array', items: { type: 'object' } },
        subs: {
          type: 'object',
          description:
            'submodels: {firm: {nodes, links}}. A copy is {key, type: "sub", props: {name: "a", of: "firm", set: "input = value or equation" (one per line)}}; read its values as a_<element>; a flow end may be "copyKey/stockKey"'
        },
        sim: {
          type: 'object',
          description: '{dt, method: rk4|euler|stiff (fast and slow rates together), speed, T, seed}'
        },
        scen: { type: 'array', items: { type: 'object' }, description: 'scenarios, as eddy_map describes them' },
        opt: {
          type: 'object',
          description: '{goal, sense, limits, free, whole, T, runs, sure}, as eddy_optimise describes them'
        },
        comments: {
          type: 'array',
          items: { type: 'object' },
          description: '[{node: key, by, text}], shown in the Review panel; no node = about the whole model'
        }
      },
      required: ['nodes']
    },
    run: a => {
      const v = build(a);
      return { ok: !v.problems.length, problems: v.problems, ids: v.ids, doc: v.doc };
    }
  },
  {
    name: 'eddy_import',
    description:
      'Read a Vensim (.mdl), Stella (.stmx, .itmx) or XMILE (.xmile, .xml) model file. Returns the EDDY document with `notes`, the parts that were not carried over exactly (tell the user about them), and `errors`, elements that cannot be computed. For a large model give `to`: the document is saved there and left out of the reply. Other tools also take such a file as `path`.',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'the model file' },
        to: { type: 'string', description: 'optional .eddy.json path to save the document to' }
      },
      required: ['path']
    },
    run: a => {
      if (!E.imp.EXT.test(a.path || '')) throw new Error('path must end in .mdl, .stmx, .itmx, .xmile or .xml');
      const v = docFrom({ path: a.path }),
        r = run(v.doc, 0.2, 0),
        o = Object.assign({ title: v.doc.title }, v.imported, {
          errors: v.problems.concat(r.error ? [r.error] : r.errors)
        });
      if (a.to) {
        o.saved = path.resolve(a.to.replace(/^~/, os.homedir()));
        if (!/\.json$/.test(o.saved)) throw new Error('to must end in .json');
        fs.mkdirSync(path.dirname(o.saved), { recursive: true });
        fs.writeFileSync(o.saved, JSON.stringify(Object.assign({ eddy: 1 }, v.doc, { v: E.FORMAT }), null, 1));
      } else o.doc = v.doc;
      return o;
    }
  },
  {
    name: 'eddy_compare',
    description:
      'List what changed from one EDDY file to another (nodes, links, settings), or combine two people\'s copies. With `combine: true` the result starts from `a` ("mine"), takes what only `b` ("theirs") changed since the newest version both files hold, keeps `a` where both changed the same thing and lists those as `conflicts` (tell the user). Comments from both are kept. Give `to` to save the combined file.',
    inputSchema: {
      type: 'object',
      properties: {
        a: { type: 'string', description: 'path of the first .eddy.json file' },
        b: { type: 'string', description: 'path of the second .eddy.json file' },
        combine: { type: 'boolean' },
        to: { type: 'string', description: 'path for the combined file (.json)' }
      },
      required: ['a', 'b']
    },
    run: a => {
      const A = docFrom({ path: a.a }).doc,
        B = docFrom({ path: a.b }).doc;
      if (!a.combine) return { changes: E.share.diff(A, B) };
      const base = E.share.common(A.versions, B.versions),
        r = E.share.merge(base && base.doc, A, B),
        all = new Map([...(A.versions || []), ...(B.versions || [])].map(v => [v.id, v])),
        o = { since: base ? base.name : null, changes: E.share.diff(A, r.doc), conflicts: r.conflicts };
      if (!base) o.note = 'The files share no version, so nothing was deleted and every difference is a conflict.';
      if (r.twice.length) o.sameName = r.twice;
      const v = normalise({ ...plain(r.doc), versions: [...all.values()].sort((p, q) => p.at - q.at) });
      if (v.problems.length) o.problems = v.problems;
      if (a.to) {
        o.saved = path.resolve(a.to.replace(/^~/, os.homedir()));
        if (!/\.json$/.test(o.saved)) throw new Error('to must end in .json');
        fs.mkdirSync(path.dirname(o.saved), { recursive: true });
        fs.writeFileSync(o.saved, JSON.stringify(Object.assign({ eddy: 1 }, v.doc, { v: E.FORMAT }), null, 1));
      } else o.doc = v.doc;
      return o;
    }
  },
  {
    name: 'eddy_validate',
    description:
      'Check a document: schema, unknown types and props, link rules, then a short headless run that reports equation and runtime errors per node.',
    inputSchema: { type: 'object', properties: SRC },
    run: a => {
      const v = docFrom(a);
      const r = run(v.doc, 1, 0);
      const errs = v.problems.concat(r.error ? [r.error] : r.errors);
      return { ok: !errs.length, nodes: v.doc.nodes.length, links: v.doc.links.length, problems: errs };
    }
  },
  {
    name: 'eddy_simulate',
    description:
      'Run a document headless for some seconds of app time (60 frames a second, same engine as the browser) and return every series-producing node with last/min/max, settled (stopped changing), trend (slope near the end) and period (null if not oscillating), and optionally sampled points. Use it to check that a model behaves before showing it.',
    inputSchema: {
      type: 'object',
      properties: Object.assign(
        {
          seconds: { type: 'number', description: 'app seconds to run (default 10, max 120)' },
          points: { type: 'number', description: 'samples per series to return (default 0 = summary only, max 200)' },
          only: { type: 'array', items: { type: 'string' }, description: 'series names, node names or ids to keep' }
        },
        SRC
      )
    },
    run: a => {
      const v = docFrom(a);
      const r = run(
        v.doc,
        Math.min(120, Math.max(0.1, +a.seconds || 10)),
        Math.min(200, Math.max(0, +a.points || 0)),
        a.only
      );
      if (v.problems.length) r.problems = v.problems;
      return r;
    }
  },
  {
    name: 'eddy_map',
    description:
      'Map a whole system: every element with its role (driver, relay, outcome, local, isolated), how much of the system it reaches and is reached by, its loop count, owner, status and target; feedback groups; loops; the dependency matrix as CSV; and, with T, a comparison of the saved scenarios (doc.scen) from t = 0 to T. A scenario is {name, over, eqs, off}: over = {name: number} for parameters and stock starting values; eqs = {name: text} replaces the equation of a flow or variable, the start of a stock, the points of a table or the input of a delay; off = [names] switches a flow off, or holds a variable, table or delay at its starting value so the feedback through it is cut. With runs > 1 each scenario is run that many times over the uncertainty set on the parameters (param prop unc: "10%", "0.5" or "2 to 8") and the noise, giving lo, mid, hi (5th, 50th, 95th percentile of the final value) and chance (share of runs ending inside the target). Targets come from node.meta = {lo, hi, owner, status, conf, tags, note}.',
    inputSchema: {
      type: 'object',
      properties: Object.assign(
        {
          T: { type: 'number', description: 'run scenarios to this time (omit to skip them)' },
          runs: {
            type: 'number',
            description: 'runs per scenario for uncertainty ranges, 20 to 1000 (omit for one run each)'
          },
          strength: {
            type: 'boolean',
            description:
              'with T: nudge every stock-and-flow element in test runs and report how strongly it moves the others (% change per 1% nudge, average over the run): `influence` and `dependence` per element, and the 40 strongest effects'
          },
          matrix: { type: 'boolean', description: 'include the dependency matrix (default false)' }
        },
        SRC
      )
    },
    run: a => {
      const v = docFrom(a);
      install(v.doc);
      step(1 / 60);
      const M = E.sysmap.analyse(),
        nm = i => M.rows[i].name;
      const o = {
        elements: M.N,
        dependencies: M.links,
        propagation: r4(M.propagation),
        loops: E.loops.list
          .slice(0, 40)
          .map(l => ({ label: l.label, sign: l.sign, nodes: l.nodes.map(id => E.nameOf(E.byId(id))) })),
        feedbackGroups: M.groups.map(g => g.map(nm)),
        register: E.sysmap
          .registerRows()
          .map(r => r.join(','))
          .join('\n')
      };
      if (a.matrix)
        o.matrix = E.sysmap
          .matrixRows()
          .map(r => r.join(','))
          .join('\n');
      if (a.T > 0) {
        let job = null;
        if (a.runs > 1) {
          job = E.sysmap.ensemble(
            +a.T,
            E.sysmap.watch().map(n => n._nm),
            a.runs
          );
          job.step(Infinity);
        }
        o.scenarios = plain(E.sysmap.compare(+a.T, job));
        if (job && job.N < 2)
          o.scenarios.note =
            'nothing varies: no parameter has an uncertainty and the model has no noise, so each scenario was run once';
      }
      if (a.strength) {
        if (!(a.T > 0)) throw new Error('strength needs T, the time to run to');
        const J = E.sysmap.strength(+a.T);
        J.step(Infinity);
        const nm1 = id => E.nameOf(E.byId(id));
        o.strength = {
          elements: [...J.ids]
            .map(id => ({
              name: nm1(id),
              influence: J.out(id) === null ? null : r4(J.out(id)),
              dependence: r4(J.in(id))
            }))
            .sort((x, y) => y.influence - x.influence),
          effects: [...J.ids]
            .flatMap(id => J.effects(id).map(e => ({ from: nm1(id), to: nm1(e.id), size: r4(e.size), sign: e.sign })))
            .sort((x, y) => y.size - x.size)
            .slice(0, 40)
        };
      }
      if (v.problems.length) o.problems = v.problems;
      return o;
    }
  },
  {
    name: 'eddy_fit',
    description:
      "Estimate a model's parameters (and starting values) from measured data by bounded least squares from several starts. The model is the stock-and-flow one, or one block: ode, map, gillespie, agents, network (sis or kuramoto), kuramoto, replicator. Random blocks are fitted by the average of seeded runs, which takes longer. Returns each value with a 95% range (found by refitting along each value and widened when neighbouring errors are linked; carry = that link per column) and a flag when the data does not fix it, R2 and error per column, a held-back test, notes on fit problems, and the document with the fitted values applied. Report the flags and notes with the numbers: a high R2 alone does not show the model is right. A fit saved in doc.fit is used for anything left out here.",
    inputSchema: {
      type: 'object',
      properties: Object.assign(
        {
          csv: {
            type: 'string',
            description: 'data: time (or YYYY-MM-DD) first, then one column per series; blank = missing'
          },
          csvPath: { type: 'string', description: 'path to the CSV file, instead of csv' },
          block: {
            type: 'string',
            description:
              'key, id or label of the block to fit; leave out for the stock-and-flow model (or the only block). Its elements are its variables or series'
          },
          map: { type: 'object', description: '{column: element name}; same names match by themselves' },
          free: {
            type: 'object',
            description:
              '{name: [low, high]} to fit: parameters, or stocks and variables (their starting value). null instead of limits takes the slider range. Default: every parameter'
          },
          t0: {
            type: 'number',
            description: 'data time at which the model starts (default 0, or the first row for years)'
          },
          hold: { type: 'number', description: 'percent of the latest times to hold back as a test' },
          weight: {
            type: 'string',
            enum: ['absolute', 'relative'],
            description: 'relative = percentage errors (data > 0)'
          },
          includeDoc: { type: 'boolean', description: 'return the fitted document (default true)' }
        },
        SRC
      )
    },
    run: a => {
      const v = docFrom(a);
      install(v.doc);
      E.sd.compile();
      const f = Object.assign({ map: {}, free: {} }, plain(v.doc.fit || {}));
      if (a.csvPath) f.csv = fs.readFileSync(path.resolve(a.csvPath.replace(/^~/, os.homedir())), 'utf8');
      for (const k of ['csv', 'map', 't0', 'hold', 'weight']) if (a[k] !== undefined) f[k] = a[k];
      if (a.block) {
        const id = v.ids?.[a.block] || a.block,
          n = E.byId(id) || E.doc.nodes.find(q => q.label === a.block);
        if (!n) throw new Error(`block: no node "${a.block}"`);
        if (!E.fit.canFit(n)) throw new Error(`block: a ${n.type} block has no time series that can be fitted`);
        if (f.of !== n.id) f.free = {};
        f.of = n.id;
      }
      const src = E.fit.source(f),
        knobs = src.knobs;
      if (src.problem()) throw new Error(src.problem());
      if (a.free || !Object.keys(f.free).length)
        f.free = Object.fromEntries(
          (a.free ? Object.entries(a.free) : knobs.filter(k => k.kind === 'param').map(k => [k.nm, null])).map(
            ([nm, b]) => {
              const k = knobs.find(q => q.nm === nm);
              if (b && !(Array.isArray(b) && b.length === 2 && b.every(Number.isFinite)))
                throw new Error(`free.${nm} must be [low, high] or null`);
              if (!k) throw new Error(`free.${nm}: no parameter or starting value has that name`);
              return [nm, b || E.fit.bounds(k)];
            }
          )
        );
      E.doc.fit = E.fit.clean(f);
      const r = E.fit.now(E.doc.fit),
        num = o => JSON.parse(JSON.stringify(o, (_, x) => (typeof x === 'number' ? +x.toPrecision(5) : x)));
      E.fit.apply(r);
      const o = num({
        fitted: src.label,
        values: r.est,
        columns: r.cols,
        notes: r.notes,
        startsThatAgree: `${r.agree} of ${r.starts}`,
        modelRuns: r.runs
      });
      if (a.includeDoc !== false) o.doc = plain(E.doc);
      if (v.problems.length) o.problems = v.problems;
      return o;
    }
  },
  {
    name: 'eddy_optimise',
    description:
      'Find the parameter values (or starting values) that make a goal of a stock-and-flow model as large or as small as possible, within limits: least cost, best policy, cheapest staffing. The goal and limits are equations over run summaries end(x), mean(x), peak(x), low(x), total(x) (area over time) and parameter names, x being one element name. With chance in the model (queues, populations, noise, uncertain parameters) every choice is judged on the same seeded runs, the goal is their average, limits must hold in `sure` percent of them, and the winner is tested on new runs: report those figures, not the search ones. Returns the best values, the span of each that is as good within 1%, flags for values stuck at a search limit or that hardly matter, limits met or broken, whether two separate searches agree, and the document with the best values applied. A goal saved in doc.opt is used for anything left out here.',
    inputSchema: {
      type: 'object',
      properties: Object.assign(
        {
          goal: { type: 'string', description: 'e.g. total(cost), end(profit), mean(queue_waiting) + 0.1*staff' },
          sense: { type: 'string', enum: ['min', 'max'], description: 'default min' },
          limits: {
            type: 'array',
            items: { type: 'string' },
            description: 'e.g. ["peak(waiting) <= 20", "end(cash) >= 0"]'
          },
          free: {
            type: 'object',
            description: '{name: [low, high]} to decide; null instead of limits takes the slider range'
          },
          whole: { type: 'array', items: { type: 'string' }, description: 'decisions that must be whole numbers' },
          T: { type: 'number', description: 'model time to run to (default 50)' },
          runs: { type: 'number', description: 'runs per choice when there is chance (default 50)' },
          sure: { type: 'number', description: 'percent of runs in which every limit must hold (default 90)' },
          includeDoc: { type: 'boolean', description: 'return the document with the best values (default true)' }
        },
        SRC
      )
    },
    run: a => {
      const v = docFrom(a);
      install(v.doc);
      E.sd.compile();
      const f = { runs: 50, ...plain(v.doc.opt || {}) },
        knobs = E.opt.model().knobs;
      for (const k of ['goal', 'sense', 'limits', 'whole', 'T', 'runs', 'sure']) if (a[k] !== undefined) f[k] = a[k];
      if (a.free)
        f.free = Object.fromEntries(
          Object.entries(a.free).map(([nm, b]) => {
            const k = knobs.find(q => q.nm === nm);
            if (!k) throw new Error(`free.${nm}: no parameter or starting value has that name`);
            if (b && !(Array.isArray(b) && b.length === 2 && b.every(Number.isFinite)))
              throw new Error(`free.${nm} must be [low, high] or null`);
            return [nm, b || E.fit.bounds(k)];
          })
        );
      const lost = (f.whole || []).filter(k => !(k in (f.free || {})));
      if (lost.length) throw new Error(`whole: ${lost.join(', ')} not among the settings in free`);
      E.doc.opt = E.opt.clean(f);
      const r = E.opt.now(E.doc.opt);
      E.opt.apply(r);
      const o = JSON.parse(
        JSON.stringify(
          {
            goal: `${r.sense} ${r.goalText}`,
            feasible: r.ok,
            values: r.est,
            best: r.goal,
            before: r.now,
            limits: r.limits,
            newRuns: r.check || undefined,
            method: r.method,
            searchesAgree: r.agree ?? undefined,
            notes: r.notes,
            modelRuns: r.runs
          },
          (_, x) => (typeof x === 'number' ? +x.toPrecision(5) : x)
        )
      );
      if (a.includeDoc !== false) o.doc = plain(E.doc);
      if (v.problems.length) o.problems = v.problems;
      return o;
    }
  },
  {
    name: 'eddy_save',
    description: 'Write a document to a .eddy.json file that EDDY imports (header Import button or drag and drop).',
    inputSchema: {
      type: 'object',
      properties: Object.assign(
        { out: { type: 'string', description: 'output path; .eddy.json is added if missing' } },
        SRC
      ),
      required: ['out']
    },
    run: a => {
      const v = docFrom(a);
      let p = path.resolve(a.out.replace(/^~/, os.homedir()));
      if (!/\.json$/.test(p)) p += '.eddy.json';
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, JSON.stringify(Object.assign({ eddy: 1 }, v.doc, { v: E.FORMAT }), null, 1));
      return { path: p, nodes: v.doc.nodes.length, links: v.doc.links.length, problems: v.problems };
    }
  },
  {
    name: 'eddy_open_url',
    description:
      'A link that opens the document (or a template) in the EDDY app. The document travels in the URL hash, so nothing is uploaded. Set EDDY_URL if the app is not at http://localhost:8766/.',
    inputSchema: {
      type: 'object',
      properties: Object.assign({ run: { type: 'boolean', description: 'start running on open (default true)' } }, SRC)
    },
    run: a => {
      const go = a.run === false ? '' : '&run=1';
      if (a.template && !a.spec && !a.doc && !a.path) {
        const t = findTpl(a.template);
        if (!t) throw new Error(`no template matching "${a.template}"`);
        return { url: APP_URL + '#tpl=' + encodeURIComponent(t.name) + go };
      }
      const v = docFrom(a);
      const url = APP_URL + '#load=' + b64url(JSON.stringify(v.doc)) + go;
      return {
        url,
        chars: url.length,
        problems: v.problems,
        note: url.length > 60000 ? 'long URL: prefer eddy_save and import the file' : undefined
      };
    }
  },
  {
    name: 'eddy_theory',
    description: 'Theory notes for one type, or the whole complexity map (which types sit in which theory area).',
    inputSchema: { type: 'object', properties: { type: { type: 'string' } } },
    run: a =>
      a.type
        ? theoryOf(a.type) || { none: true }
        : Object.fromEntries(Object.keys(E.theory.types).map(k => [k, E.theory.types[k].idea]))
  }
];

// ---------- JSON-RPC over stdio ----------
const send = m => process.stdout.write(JSON.stringify(m) + '\n');
const handle = msg => {
  const { id, method, params } = msg;
  if (method === 'initialize')
    return send({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: params?.protocolVersion || '2025-06-18',
        capabilities: { tools: {} },
        serverInfo: { name: 'eddy', version: '1.0.0' },
        instructions:
          'EDDY is a canvas workbench for complex systems, cybernetics, flowcharts and neural architectures. Learn the blocks with eddy_list_types and eddy_describe_type, copy wiring from eddy_get_template, build with eddy_build, check with eddy_validate and eddy_simulate, then hand the user eddy_open_url or an eddy_save file.' +
          (loadErrors.length ? ' Engine load warnings: ' + loadErrors.join('; ') : '')
      }
    });
  if (method === 'notifications/initialized' || (method || '').startsWith('notifications/')) return;
  if (method === 'ping') return send({ jsonrpc: '2.0', id, result: {} });
  if (method === 'tools/list') return send({ jsonrpc: '2.0', id, result: { tools: TOOLS.map(({ run, ...t }) => t) } });
  if (method === 'tools/call') {
    const tool = TOOLS.find(t => t.name === params?.name);
    if (!tool) return send({ jsonrpc: '2.0', id, error: { code: -32602, message: 'unknown tool ' + params?.name } });
    try {
      const r = tool.run(params.arguments || {});
      return send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(r, null, 1) }] } });
    } catch (e) {
      return send({
        jsonrpc: '2.0',
        id,
        result: { isError: true, content: [{ type: 'text', text: String(e.message || e) }] }
      });
    }
  }
  if (id != null) send({ jsonrpc: '2.0', id, error: { code: -32601, message: 'method not found: ' + method } });
};
export { E, install, step, TOOLS, run, build, docFrom, loadErrors };
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
let buf = '';
if (isMain) {
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', d => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      try {
        handle(JSON.parse(line));
      } catch (e) {
        send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } });
      }
    }
  });
  process.stdin.on('end', () => process.exit(0));
}
