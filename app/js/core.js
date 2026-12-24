// EDDY core: document, registry, compiler, history buffers, undo. No storage of any kind.
'use strict';
const E = (window.E = {});
E.FONT = '"JetBrainsMono Nerd Font","JetBrains Mono",Menlo,monospace';
// file format: every saved document carries v; io.load runs the migrations from its v up to E.FORMAT
E.FORMAT = 3;
E.MIGRATIONS = {
  1: d => d // 1 → 2: same shape; speed now scales each node once (it was applied twice to some nodes) and ODE steps follow sim time
  // 2 → 3: the view nodes became kinds of Graph, the small operators kinds of Operator; E.unalias below does the renaming
};
E.migrate = d => {
  let v = Math.max(1, +d.v || 1);
  if (v > E.FORMAT) d.newer = true;
  while (v < E.FORMAT) {
    d = (E.MIGRATIONS[v] || (x => x))(d) || d;
    v++;
  }
  d.v = Math.max(v, E.FORMAT);
  if (Array.isArray(d.nodes)) d.nodes = d.nodes.map(E.unalias);
  return d;
};
E.doc = { v: E.FORMAT, title: 'untitled', nodes: [], links: [], sim: { dt: 0.05, method: 'rk4', speed: 1 } };
E.types = {}; // type registry
E.rt = new Map(); // runtime state per node id (never serialized)
E.sel = new Set(); // selected node ids
E.selLink = null; // selected link id
E.cam = { x: 0, y: 0, z: 1 };
E.playing = false;
E.version = 0; // bumps on any document change
E.touch = () => {
  E.version++;
};
E.uid = p => (p || 'n') + Math.random().toString(36).slice(2, 8);
// an id with a slash is an element inside a copy of a submodel (nodes_sub.js)
E.byId = id =>
  E.sub && typeof id === 'string' && id.includes('/') ? E.sub.byId(id) : E.doc.nodes.find(n => n.id === id);
E.linkById = id => E.doc.links.find(l => l.id === id);
// ---------- families ----------
// A family is one node type with several kinds, chosen by one prop: Graph (view) and Operator (op).
// E.type(n) returns the definition of the kind that is active, so the rest of the app needs no special case.
E.kinds = {}; // kind name → definition (def.family = the node type it belongs to)
E.variant = (family, name, def) => {
  def.name = name;
  def.family = family;
  E.kinds[name] = def;
};
E.defOf = name => E.types[name] || E.kinds[name];
// {type:'phase'} (files before format 3, templates, MCP specs) → {type:'graph', props:{view:'phase'}}
E.unalias = n => {
  const k = n && !E.types[n.type] && E.kinds[n.type];
  if (!k) return n;
  const fam = E.types[k.family];
  return Object.assign({}, n, { type: k.family, props: Object.assign({ [fam.selector]: k.name }, n.props) });
};
const kindMemo = new WeakMap(); // node → {ver, sel, kind, def}
const sameProp = (a, b) => a && b && a.kind === b.kind && String(a.def) === String(b.def);
// when a node changes kind it keeps the props both kinds share and parks the rest, so switching back restores them
const reprop = (n, from, to) => {
  const mem = n.mem || {};
  if (from) {
    const keep = {};
    for (const k in from.props) if (k in n.props) keep[k] = n.props[k];
    mem[from.name] = keep;
    n.mem = mem;
  }
  const old = mem[to.name] || {};
  for (const k in to.props) {
    const same = from && sameProp(from.props[k], to.props[k]);
    if (k in n.props && (!from || same || !(k in from.props))) continue;
    n.props[k] = k in old ? old[k] : to.props[k].def;
  }
};
const merged = (fam, def, auto) => {
  const slot = auto ? '_auto' : '_fixed';
  if (def[slot]) return def[slot];
  const o = Object.create(def);
  o.props = Object.assign({ [fam.selector]: fam.props[fam.selector] }, fam.common, def.props, fam.common);
  o.fam = fam;
  if (auto) {
    o.accepts = fam.accepts;
    o.inDesc = fam.inDesc;
  }
  return (def[slot] = o);
};
E.kindDef = n => {
  const fam = E.types[n.type];
  if (!fam || !fam.selector) return fam;
  const sel = n.props[fam.selector],
    m = kindMemo.get(n);
  if (m && m.ver === E.version && m.sel === sel) return m.def;
  const auto = !(sel in E.kinds) || E.kinds[sel].family !== n.type;
  const kind = auto ? fam.pick(n) : sel,
    def = E.kinds[kind];
  if (!m || m.kind !== kind) {
    reprop(n, m ? E.kinds[m.kind] : null, def);
    if (m) {
      E.rt.delete(n.id);
      E.R && E.R.axCache.delete(n);
    }
  }
  const out = merged(fam, def, auto);
  kindMemo.set(n, { ver: E.version, sel, kind, def: out });
  return out;
};
E.kind = n => (E.types[n.type] && E.types[n.type].selector ? E.kindDef(n).name : n.type);
E.type = E.kindDef;
// what the palette offers: every type, plus the kinds of a family when searching ("phase" → Graph · Phase portrait)
E.palette = q => {
  const all = Object.values(E.types).filter(t => E.shown(t));
  if (!q) return all;
  const hay = t => (t.label + ' ' + t.name + ' ' + t.group + ' ' + (t.help || '')).toLowerCase();
  const hits = all.filter(t => hay(t).includes(q));
  for (const k of Object.values(E.kinds)) {
    const fam = E.types[k.family];
    if (hay(k).includes(q))
      hits.push(Object.assign(Object.create(k), { label: fam.label + ' · ' + k.label, group: fam.group }));
  }
  return hits;
};
// every prop a node of this type may carry, given its props (an auto graph may carry any kind's)
E.propsOf = (type, props) => {
  const fam = E.types[type];
  if (!fam || !fam.selector) return (fam && fam.props) || {};
  const k = E.kinds[(props || {})[fam.selector]],
    from = k ? [k] : Object.values(E.kinds).filter(q => q.family === type);
  return Object.assign({}, ...from.map(q => q.props), fam.common, fam.props);
};
E.headless = /[?&]thumb=1/.test(location.search);
E.reg = (name, def) => {
  def.name = name;
  E.types[name] = def;
};
// hidden for now (kept so saved docs still load): the AI / NN group
// experimental: the AI / NN nodes and templates are kept out of the UI unless ?experimental is in the URL
// (or localStorage eddy.experimental = 1). They still load, so saved files that use them keep working.
E.EXPERIMENTAL = (() => {
  try {
    return /[?&]experimental\b/.test(location.search) || localStorage.getItem('eddy.experimental') === '1';
  } catch (e) {
    return false;
  }
})();
E.HIDE = new Set(E.EXPERIMENTAL ? [] : ['rnn', 'esn', 'landscape', 'hopfield']);
E.shown = t => !E.HIDE.has(t.name);
E.shownTpl = t => E.EXPERIMENTAL || (t.group !== 'AI / NN' && t.name !== 'Associative memory');

// ---------- categories: colour by utility ----------
E.cat = {
  MODEL: '#d97706',
  DYNAMICS: '#2563eb',
  SYSTEMS: '#059669',
  'AI / NN': '#7c3aed',
  VIEWS: '#db2777',
  OPERATORS: '#0e7490',
  NOTATION: '#64748b'
};
E.catNote = {
  MODEL: 'stocks, flows, causal concepts',
  DYNAMICS: 'equations that evolve',
  SYSTEMS: 'many interacting agents',
  'AI / NN': 'learning and memory',
  OPERATORS: 'block-diagram signals: sum, gain, ∫, PID, relay, delay',
  VIEWS: 'instruments that read others',
  NOTATION: 'notes and figure frames'
};
E.colorOf = n => (n && n.accent) || E.cat[(E.type(n) || {}).group] || E.cat.NOTATION;

// ---------- run state: every animated node has its own play / pause ----------
E.animated = n => {
  const t = E.type(n);
  return !!t && (n.type === 'stock' || (!!t.tick && !t.sink));
};
E.isRunning = n => (n.type === 'stock' ? !E.doc.sim.sdPaused : !n.paused);
E.togglePause = n => {
  if (n.type === 'stock') E.doc.sim.sdPaused = !E.doc.sim.sdPaused;
  else n.paused = !n.paused;
  E.touch();
};
// the stock-and-flow clock also moves what sits inside submodels
E.anyRunning = () =>
  E.doc.nodes.some(
    n =>
      (E.animated(n) && E.isRunning(n)) ||
      (!E.doc.sim.sdPaused && (n.type === 'sub' || (E.sd.isEl(n) && n.type !== 'param')))
  );
E.setAllRunning = on => {
  for (const n of E.doc.nodes) if (E.animated(n) && n.type !== 'stock') n.paused = !on;
  E.doc.sim.sdPaused = !on;
  E.touch();
};

// prefers-reduced-motion: tours, previews and link dashes hold still
E.reduced = false;
try {
  const mq = matchMedia('(prefers-reduced-motion: reduce)');
  E.reduced = mq.matches;
  mq.addEventListener('change', () => {
    E.reduced = mq.matches;
  });
} catch (e) {}
// ---------- undo (in memory only) ----------
E.undoStack = [];
E.redoStack = [];
E.commit = () => {
  const s = JSON.stringify(E.doc);
  if (E.undoStack[E.undoStack.length - 1] === s) return;
  E.undoStack.push(s);
  if (E.undoStack.length > 120) E.undoStack.shift();
  E.redoStack.length = 0;
  if (E.autosave) E.autosave(s);
};
E.restore = s => {
  E.doc = JSON.parse(s);
  E.rt.clear();
  E.sel.clear();
  E.selLink = null;
  E.sd.reset();
  E.touch();
  E.ui && E.ui.refresh();
};
E.undo = () => {
  if (E.undoStack.length < 2) return;
  E.redoStack.push(E.undoStack.pop());
  E.restore(E.undoStack[E.undoStack.length - 1]);
};
E.redo = () => {
  if (!E.redoStack.length) return;
  const s = E.redoStack.pop();
  E.undoStack.push(s);
  E.restore(s);
};

// ---------- nodes ----------
E.defaults = (type, props) => {
  const alias = !E.types[type] && E.kinds[type],
    fam = alias ? E.types[alias.family] : E.types[type],
    p = {};
  if (fam.selector) {
    const sel = alias ? type : (props && props[fam.selector]) || fam.props[fam.selector].def;
    p[fam.selector] = sel;
    const k = E.kinds[sel];
    for (const src of [k && k.props, fam.common]) for (const q in src || {}) p[q] = src[q].def;
    return p;
  }
  for (const k in fam.props || {}) p[k] = fam.props[k].def;
  return p;
};
E.addNode = (type, x, y, props) => {
  const t = E.defOf(type);
  const n = {
    id: E.uid(),
    type: t.family || type,
    x: Math.round(x),
    y: Math.round(y),
    w: t.w,
    h: t.h,
    props: Object.assign(E.defaults(type, props), props || {})
  };
  if ('name' in n.props && !props?.name) n.props.name = E.freeName(t.label.toLowerCase());
  E.doc.nodes.push(n);
  E.touch();
  return n;
};
// where a w × h node fits: the spot asked for if it is empty, else beside everything, in the row asked for
E.freeSpot = (x, y, w, h) => {
  const N = E.doc.nodes.filter(n => n.type !== 'frame'),
    hits = (a, b) => N.some(n => a < n.x + n.w + 20 && a + w + 20 > n.x && b < n.y + n.h + 20 && b + h + 20 > n.y);
  if (!hits(x, y)) return [x, y];
  const R = Math.max(...N.map(n => n.x + n.w)) + 60,
    T = Math.min(...N.map(n => n.y));
  return [R, T];
};
E.freeName = base => {
  const used = new Set(E.doc.nodes.map(n => n.props.name));
  if (!used.has(base)) return base;
  let i = 2;
  while (used.has(base + i)) i++;
  return base + i;
};
E.delNodes = ids => {
  const s = new Set(ids);
  E.doc.nodes = E.doc.nodes.filter(n => !s.has(n.id));
  E.doc.links = E.doc.links.filter(l => !s.has(l.from) && !s.has(l.to));
  for (const n of E.doc.nodes)
    if (n.type === 'flow') {
      for (const k of ['from', 'to']) if (s.has(String(n.props[k] || '').split('/')[0])) n.props[k] = '';
    }
  ids.forEach(id => E.rt.delete(id));
  E.touch();
};
E.linkKind = (a, b) => (E.type(b).sink ? 'data' : 'causal');
E.addLink = (from, to) => {
  if (from === to) return null;
  const a = E.byId(from),
    b = E.byId(to);
  if (!a || !b) return null;
  if (E.type(b).sink) {
    const acc = E.type(b).accepts;
    if (acc && !acc(a)) {
      E.ui.toast(`${b.type.toUpperCase()} does not take ${a.type.toUpperCase()}`);
      return null;
    }
  }
  if (E.type(a).sink) {
    E.ui.toast('views are endpoints; link from a source');
    return null;
  }
  if ((E.type(a).fc || E.type(b).fc || b.type === 'fc_watch') && !E.canLink(a, b)) {
    E.ui.toast(
      E.type(a).fc
        ? 'flowchart blocks link to flowchart blocks (Start also feeds Watch and Plot)'
        : 'flowchart blocks only take arrows from flowchart blocks'
    );
    return null;
  }
  // a copy of a submodel: its values are read by name; a link into it sets the input of the same name, and a flow is
  // piped to its stock
  if (b.type === 'sub') {
    if (a.type !== 'flow') return E.sub.bind(a, b) ? 'pipe' : null;
    const st = E.sub.kids(b).filter(q => q.type === 'stock');
    if (st.length !== 1) {
      E.ui.toast(st.length ? `choose the stock in ${E.nameOf(a)}'s “to” list` : `${E.nameOf(b)} has no stock`);
      return null;
    }
    a.props.to = st[0].id;
    E.touch();
    return 'pipe';
  }
  if (a.type === 'sub' && !E.type(b).sink) {
    const o = E.type(a).series(a)[0]?.name || E.ident(a.props.name) + '_…';
    E.ui.toast(`to use a value of ${E.nameOf(a)}, write its name in the equation, such as ${o}`);
    return null;
  }
  // a flow pointed at a stock becomes its inflow pipe
  if (a.type === 'flow' && b.type === 'stock') {
    a.props.to = b.id;
    E.touch();
    return 'pipe';
  }
  if (a.type === 'stock' && b.type === 'flow' && !b.props.from && E.ui.mods.alt) {
    b.props.from = a.id;
    E.touch();
    return 'pipe';
  }
  if (E.doc.links.some(l => l.from === from && l.to === to)) return null;
  const opp = E.doc.links.some(l => l.from === to && l.to === from);
  const l = { id: E.uid('l'), from, to, sign: '+', delay: false, bend: opp ? 0.25 : 0.12 };
  if (E.linkKind(a, b) === 'data') {
    l.sign = '';
    l.bend = 0;
  }
  if (E.type(a).fc && E.type(b).fc) {
    l.bend = opp ? 0.25 : 0;
    if (a.type === 'fc_decision' && E.doc.links.some(q => q.from === a.id && q.sign !== '-')) l.sign = '-';
  }
  E.doc.links.push(l);
  E.touch();
  return l;
};
E.nameOf = n => n.label || n.props.name || n.props.title || E.type(n).label;
E.inputs = n =>
  E.doc.links
    .filter(l => l.to === n.id)
    .map(l => E.byId(l.from))
    .filter(Boolean);
E.getRt = n => {
  let r = E.rt.get(n.id);
  if (!r) {
    const t = E.type(n);
    r = t.init ? t.init(n) : {};
    E.rt.set(n.id, r);
  }
  return r;
};
E.resetNode = n => {
  E.rt.delete(n.id);
  if (E.sd) E.sd.forget(n);
};
E.ident = s =>
  String(s || '')
    .trim()
    .replace(/[^A-Za-z0-9_]+/g, '_')
    .replace(/^(\d)/, '_$1') || '_';

// ---------- expression compiler ----------
const MATHN = [
  'abs',
  'sin',
  'cos',
  'tan',
  'asin',
  'acos',
  'atan',
  'atan2',
  'sinh',
  'cosh',
  'tanh',
  'exp',
  'log',
  'log2',
  'log10',
  'sqrt',
  'cbrt',
  'pow',
  'min',
  'max',
  'floor',
  'ceil',
  'round',
  'sign',
  'hypot',
  'PI'
];
// one seeded generator (mulberry32) for random(), gauss() and the flowchart's rand/randint: a run is
// reproducible, reset restarts the sequence, and sweeps offset the seed per member
let rngState = 1;
E.seedRng = seed => {
  rngState = seed >>> 0 || 1;
};
E.rngState = v => (v === undefined ? rngState : (rngState = v));
E.rand = () => {
  rngState |= 0;
  rngState = (rngState + 0x6d2b79f5) | 0;
  let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
// the normal distribution: share below z, and its inverse
E.pnorm = z => {
  const x = Math.abs(z) / Math.SQRT2,
    t = 1 / (1 + x / 2),
    c = [
      -1.26551223, 1.00002368, 0.37409196, 0.09678418, -0.18628806, 0.27886807, -1.13520398, 1.48851587, -0.82215223,
      0.17087277
    ];
  const e = t * Math.exp(-x * x + c.reduceRight((s, v) => s * t + v, 0));
  return z > 0 ? 1 - e / 2 : e / 2;
};
E.qnorm = p => {
  if (!(p > 0 && p < 1)) return p === 0 ? -Infinity : p === 1 ? Infinity : NaN;
  if (p > 0.5) return -E.qnorm(1 - p);
  const u = Math.sqrt(-2 * Math.log(p));
  let z = -(u - (2.515517 + u * (0.802853 + u * 0.010328)) / (1 + u * (1.432788 + u * (0.189269 + u * 0.001308))));
  for (let i = 0; i < 3; i++) {
    const d = ((E.pnorm(z) - p) * Math.sqrt(2 * Math.PI)) / Math.exp((-z * z) / 2);
    z -= d / (1 + (z * d) / 2);
  }
  return z;
};
E.docSeed = () => (E.doc && E.doc.sim && Number.isFinite(+E.doc.sim.seed) ? +E.doc.sim.seed : 1);
const HELP = {
  random: () => E.rand(),
  // graph function: table(x, x0, y0, x1, y1, ...) linear between points, flat beyond the ends
  table: (x, ...p) => {
    const n = p.length >> 1;
    if (!n) return 0;
    if (x <= p[0]) return p[1];
    for (let i = 1; i < n; i++) {
      const x1 = p[2 * i];
      if (x <= x1) {
        const x0 = p[2 * i - 2],
          y0 = p[2 * i - 1],
          y1 = p[2 * i + 1];
        return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0 || 1);
      }
    }
    return p[2 * n - 1];
  },
  // white noise for rates: its strength does not depend on dt (see sys.js)
  whitenoise: () => E.wn.next(),
  step: (t, a) => (t >= a ? 1 : 0),
  pulse: (t, a, w) => (t >= a && t < a + (w || 1) ? 1 : 0),
  ramp: (t, a) => (t > a ? t - a : 0),
  clamp: (x, a, b) => Math.min(b, Math.max(a, x)),
  sigmoid: x => 1 / (1 + Math.exp(-x)),
  relu: x => (x > 0 ? x : 0),
  // biology: activating / repressing Hill functions, Michaelis–Menten rate, logistic, square wave
  hill: (x, K, n) => {
    const xn = Math.pow(Math.max(x, 0), n ?? 1);
    return xn / (Math.pow(K, n ?? 1) + xn);
  },
  hillr: (x, K, n) => 1 / (1 + Math.pow(Math.max(x, 0) / K, n ?? 1)),
  mm: (S, Vmax, Km) => (Vmax * S) / (Km + S),
  logistic: (x, r, K) => r * x * (1 - x / K),
  square: (t, period, duty) => (((t % period) + period) % period < period * (duty ?? 0.5) ? 1 : 0),
  gauss: () => {
    let u = 0,
      v = 0;
    while (!u) u = E.rand();
    v = E.rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
};
E.HELPERS = Object.keys(HELP);
E.HELP = HELP;
// "0:0, 1:0.5, 2:1" -> [[0,0],[1,0.5],[2,1]] sorted by x
E.parsePts = s =>
  String(s || '')
    .split(/[,;\n]+/)
    .map(q =>
      q
        .split(/[:\s]+/)
        .filter(Boolean)
        .map(E.evalConst || Number)
    )
    .filter(q => q.length === 2 && q.every(Number.isFinite))
    .sort((a, b) => a[0] - b[0]);
// ---------- expression language ----------
// Equations are parsed, never evaluated as JavaScript. The grammar is maths: numbers, names, + − × ÷ % ^,
// comparisons, && || !, ?:, and calls to the built-in functions only. No member access, strings or
// assignment, so a shared model can compute but cannot reach the page. -x^2 means -(x^2), as in maths.
// mode 'fc' (flowchart statements) adds assignment, ++/--, arrays, a[i] and the comma; it is interpreted.
const KW = new Set(
  'break case catch class const continue debugger default delete do else export extends finally for function if import in instanceof let new return super switch this throw try typeof var void while with yield await arguments eval constructor prototype __proto__ globalThis window self document'.split(
    ' '
  )
);
E.RESERVED = new Set([
  ...KW,
  ...MATHN,
  ...E.HELPERS,
  't',
  'dt',
  'time',
  'true',
  'false',
  'Infinity',
  'NaN',
  'e',
  'ln',
  'undefined',
  'null'
]);
E.parse = (src, mode) => {
  const s = String(src ?? ''),
    fc = mode === 'fc',
    vec = mode === 'sys',
    toks = [];
  const re =
    /(?:(\d*\.\d+(?:[eE][-+]?\d+)?|\d+\.?(?:[eE][-+]?\d+)?)|([A-Za-z_][\w]*)|(π)|(\*\*|===|!==|==|!=|<=|>=|&&|\|\||\+\+|--|\+=|-=|\*=|\/=|%=|[-+*/%^<>!?:(),=[\];\n]))/y;
  let i = 0;
  for (;;) {
    re.lastIndex = i;
    const ws = s.slice(i).match(/^[ \t\r]*/)[0];
    i += ws.length;
    if (!fc) {
      while (s[i] === '\n') i++;
    }
    if (i >= s.length) break;
    re.lastIndex = i;
    const m = re.exec(s);
    if (fc && (s[i] === "'" || s[i] === '"')) {
      const q = s[i],
        j = s.indexOf(q, i + 1);
      if (j < 0) throw new SyntaxError('text in quotes is not closed');
      toks.push({ k: 'str', v: s.slice(i + 1, j) });
      i = j + 1;
      continue;
    }
    if (!m) {
      const c = s[i];
      throw new SyntaxError(
        c === '.'
          ? `"." is not allowed: write floor(x), not Math.floor(x), and len(a), not a.length`
          : c === "'" || c === '"'
            ? 'text in quotes is not allowed in equations'
            : `unexpected "${c}"`
      );
    }
    i = re.lastIndex;
    if (m[1] != null) toks.push({ k: 'num', v: +m[1] });
    else if (m[2] != null) toks.push({ k: 'id', v: m[2] });
    else if (m[3]) toks.push({ k: 'id', v: 'PI' });
    else toks.push({ k: 'op', v: m[4] });
  }
  let p = 0;
  const peek = () => toks[p],
    at = v => toks[p] && toks[p].k === 'op' && toks[p].v === v;
  const eat = v => {
    if (!at(v))
      throw new SyntaxError(
        toks[p]
          ? `expected "${v}" before "${toks[p].v === '\n' ? 'new line' : toks[p].v}"`
          : `expected "${v}" at the end`
      );
    p++;
  };
  const BIN = {
    '||': 3,
    '&&': 4,
    '==': 5,
    '!=': 5,
    '===': 5,
    '!==': 5,
    '<': 6,
    '<=': 6,
    '>': 6,
    '>=': 6,
    '+': 7,
    '-': 7,
    '*': 8,
    '/': 8,
    '%': 8
  };
  const ASG = new Set(['=', '+=', '-=', '*=', '/=', '%=']);
  const expr = (min = 0) => {
    let l = unary();
    for (;;) {
      const t = peek();
      if (!t || t.k !== 'op') break;
      if (t.v === '?' && min <= 2) {
        p++;
        const a = expr(0);
        eat(':');
        const b = expr(2);
        l = { k: '?', c: l, a, b };
        continue;
      }
      if (fc && ASG.has(t.v) && min <= 1) {
        if (l.k !== 'id' && l.k !== 'ix') throw new SyntaxError('only a name or a[i] can be assigned');
        p++;
        l = { k: 'asg', op: t.v, l, r: expr(1) };
        continue;
      }
      const pr = BIN[t.v];
      if (!pr || pr < min) break;
      p++;
      l = { k: 'bin', op: t.v, l, r: expr(pr + 1) };
    }
    return l;
  };
  const unary = () => {
    if (at('-') || at('+') || at('!')) {
      const op = toks[p++].v;
      return { k: 'un', op, a: unary() };
    }
    if (fc && (at('++') || at('--'))) {
      const op = toks[p++].v;
      const a = postfix();
      if (a.k !== 'id' && a.k !== 'ix') throw new SyntaxError(op + ' needs a name');
      return { k: 'inc', op, pre: true, a };
    }
    const b = postfix();
    if (at('^') || at('**')) {
      p++;
      return { k: 'bin', op: '^', l: b, r: unary() };
    }
    return b;
  };
  const postfix = () => {
    let a = primary();
    for (;;) {
      if (vec && at('[')) {
        p++;
        const xs = [expr()];
        while (at(',') && ++p) xs.push(expr());
        eat(']');
        a = { k: 'ixs', a, xs };
        continue;
      }
      if (fc && at('[')) {
        p++;
        const i = expr();
        eat(']');
        a = { k: 'ix', a, i };
        continue;
      }
      if (fc && (at('++') || at('--'))) {
        if (a.k !== 'id' && a.k !== 'ix') throw new SyntaxError('++ needs a name');
        a = { k: 'inc', op: toks[p++].v, pre: false, a };
        continue;
      }
      return a;
    }
  };
  const primary = () => {
    const t = toks[p++];
    if (!t) throw new SyntaxError('the expression ends too early');
    if (t.k === 'num') return { k: 'num', v: t.v };
    if (t.k === 'str') return { k: 'str', v: t.v };
    if (t.k === 'id') {
      if (KW.has(t.v)) throw new SyntaxError(`"${t.v}" is not allowed in equations`);
      if (at('(')) {
        p++;
        const args = [];
        if (!at(')')) {
          do args.push(expr(1));
          while (at(',') && ++p);
        }
        eat(')');
        return { k: 'call', f: t.v === 'ln' ? 'log' : t.v, args };
      }
      return { k: 'id', v: t.v };
    }
    if (t.v === '(') {
      const e = fc ? seq() : expr();
      eat(')');
      return e;
    }
    if (fc && t.v === '[') {
      const items = [];
      if (!at(']')) {
        do items.push(expr(1));
        while (at(',') && ++p);
      }
      eat(']');
      return { k: 'arr', items };
    }
    p--;
    throw new SyntaxError(`unexpected "${t.v === '\n' ? 'new line' : t.v}"`);
  };
  const seq = () => {
    const xs = [expr()];
    while (at(',')) {
      p++;
      xs.push(expr());
    }
    return xs.length > 1 ? { k: 'seq', xs } : xs[0];
  };
  let ast;
  if (fc) {
    const st = [];
    while (p < toks.length) {
      if (at(';') || at('\n')) {
        p++;
        continue;
      }
      st.push(seq());
      if (p < toks.length && !at(';') && !at('\n'))
        throw new SyntaxError(`unexpected "${toks[p].v}": put one statement per line or separate them with ;`);
    }
    ast = { k: 'prog', st };
  } else {
    if (!toks.length) throw new SyntaxError('empty equation');
    ast = expr();
    if (p < toks.length) throw new SyntaxError(`unexpected "${toks[p].v}"`);
  }
  return ast;
};
// names an equation reads and functions it calls
E.astNames = ast => {
  const ids = new Set(),
    calls = new Set();
  const walk = n => {
    if (!n || typeof n !== 'object') return;
    if (n.k === 'id') ids.add(n.v);
    if (n.k === 'call') calls.add(n.f);
    for (const v of Object.values(n))
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
  };
  walk(ast);
  return { ids: [...ids], calls: [...calls] };
};
const CALLABLE = (E.CALLABLE = new Set([...MATHN.filter(m => m !== 'PI'), ...Object.keys(HELP)]));
// maths expression -> safe JS source (only numbers, names, operators and calls to built-ins)
E.toJS = ast => {
  const g = n => {
    switch (n.k) {
      case 'num':
        return String(n.v);
      case 'id':
        return n.v === 'true' ? '1' : n.v === 'false' ? '0' : n.v;
      case 'un':
        return `(${n.op}${g(n.a)})`;
      case 'bin':
        return n.op === '^' ? `(${g(n.l)}**${g(n.r)})` : `(${g(n.l)}${n.op}${g(n.r)})`;
      case '?':
        return `(${g(n.c)}?${g(n.a)}:${g(n.b)})`;
      case 'call':
        if (!CALLABLE.has(n.f)) throw new SyntaxError(`unknown function ${n.f}()`);
        return `${n.f}(${n.args.map(g).join(',')})`;
      default:
        throw new SyntaxError('not allowed in an equation');
    }
  };
  return g(ast);
};
E.prep = s => E.toJS(E.parse(s));
// body: a JS function body (already prepared). argNames: identifiers bound by caller.
const made = new Map(); // the same equation compiled once, however often the model is edited
E.mkfn = (argNames, body) => {
  const id = argNames.join() + '|' + body;
  if (made.has(id)) return made.get(id);
  if (made.size > 8000) made.clear();
  const used = new Set(argNames);
  const pre = MATHN.filter(m => !used.has(m))
    .map(m => `${m}=Math.${m}`)
    .concat(E.HELPERS.filter(h => !used.has(h)).map(h => `${h}=H.${h}`));
  const src = `"use strict";const ${pre.join(',')};return function(${argNames.join(',')}){${body}}`;
  const f = new Function('H', src)(HELP);
  made.set(id, f);
  return f;
};
E.idents = s => {
  try {
    return E.astNames(E.parse(s)).ids;
  } catch (e) {
    return String(s).match(/[A-Za-z_]\w*/g) || [];
  }
};
E.evalConst = s => {
  try {
    const v = E.mkfn([], `return (${E.prep(s)});`)();
    return +v;
  } catch (e) {
    return NaN;
  }
};

// params: "r = 28 [0, 50]" one per line
E.parseParams = text => {
  const out = [];
  for (const raw of String(text || '').split(/\n|;/)) {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) continue;
    const m = line.match(/^([A-Za-z_]\w*)\s*=\s*([^\[]+?)\s*(?:\[\s*([^,\]]+)\s*,\s*([^\]]+)\])?$/);
    if (!m) throw new Error('bad parameter: ' + line);
    const v = E.evalConst(m[2]);
    let lo = m[3] != null ? E.evalConst(m[3]) : Math.min(0, v * 2),
      hi = m[4] != null ? E.evalConst(m[4]) : Math.max(v * 2, 1);
    out.push({ name: m[1], v, lo, hi });
  }
  return out;
};
E.writeParams = ps =>
  ps.map(p => `${p.name} = ${+p.v.toPrecision(5)} [${+p.lo.toPrecision(4)}, ${+p.hi.toPrecision(4)}]`).join('\n');
E.parseInit = (text, vars) => {
  const o = {};
  for (const part of String(text || '').split(/[,;\n]/)) {
    const m = part.trim().match(/^([A-Za-z_]\w*)\s*=\s*(.+)$/);
    if (m) o[m[1]] = E.evalConst(m[2]);
  }
  return vars.map(v => (Number.isFinite(o[v]) ? o[v] : 0.1));
};
E.rk4 = (f, x, P, t, h) => {
  const n = x.length,
    a = f(x, P, t),
    x2 = new Array(n),
    x3 = new Array(n),
    x4 = new Array(n);
  for (let i = 0; i < n; i++) x2[i] = x[i] + (h / 2) * a[i];
  const b = f(x2, P, t + h / 2);
  for (let i = 0; i < n; i++) x3[i] = x[i] + (h / 2) * b[i];
  const c = f(x3, P, t + h / 2);
  for (let i = 0; i < n; i++) x4[i] = x[i] + h * c[i];
  const d = f(x4, P, t + h);
  const o = new Array(n);
  for (let i = 0; i < n; i++) o[i] = x[i] + (h / 6) * (a[i] + 2 * b[i] + 2 * c[i] + d[i]);
  return o;
};
E.euler = (f, x, P, t, h) => {
  const a = f(x, P, t);
  return x.map((v, i) => v + h * a[i]);
};
// numerical Jacobian of f at x
E.jac = (f, x, P, t) => {
  const n = x.length,
    f0 = f(x, P, t),
    J = [];
  for (let i = 0; i < n; i++) J.push(new Array(n).fill(0));
  for (let j = 0; j < n; j++) {
    const h = 1e-6 * Math.max(1, Math.abs(x[j])),
      y = x.slice();
    y[j] += h;
    const f1 = f(y, P, t);
    for (let i = 0; i < n; i++) J[i][j] = (f1[i] - f0[i]) / h;
  }
  return J;
};
// eigenvalues of a 2x2 or general small matrix (QR, real Schur, reading 2x2 blocks)
E.eig = A => {
  const n = A.length;
  if (n === 1) return [[A[0][0], 0]];
  if (n === 2) {
    const tr = A[0][0] + A[1][1],
      det = A[0][0] * A[1][1] - A[0][1] * A[1][0],
      d = (tr * tr) / 4 - det;
    return d >= 0
      ? [
          [tr / 2 + Math.sqrt(d), 0],
          [tr / 2 - Math.sqrt(d), 0]
        ]
      : [
          [tr / 2, Math.sqrt(-d)],
          [tr / 2, -Math.sqrt(-d)]
        ];
  }
  let M = A.map(r => r.slice());
  for (let it = 0; it < 200; it++) {
    // unshifted QR via Gram-Schmidt (small n only)
    const Q = M.map(r => r.map(() => 0)),
      R = M.map(r => r.map(() => 0));
    for (let j = 0; j < n; j++) {
      const v = M.map(r => r[j]);
      for (let k = 0; k < j; k++) {
        let d = 0;
        for (let i = 0; i < n; i++) d += Q[i][k] * M[i][j];
        R[k][j] = d;
        for (let i = 0; i < n; i++) v[i] -= d * Q[i][k];
      }
      let nr = Math.hypot(...v) || 1e-300;
      R[j][j] = nr;
      for (let i = 0; i < n; i++) Q[i][j] = v[i] / nr;
    }
    const N = M.map(r => r.map(() => 0));
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        let s = 0;
        for (let k = 0; k < n; k++) s += R[i][k] * Q[k][j];
        N[i][j] = s;
      }
    M = N;
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    if (i < n - 1 && Math.abs(M[i + 1][i]) > 1e-6) {
      const sub = E.eig([
        [M[i][i], M[i][i + 1]],
        [M[i + 1][i], M[i + 1][i + 1]]
      ]);
      out.push(...sub);
      i++;
    } else out.push([M[i][i], 0]);
  }
  return out;
};
E.classify = ev => {
  const re = ev.map(e => e[0]),
    im = ev.some(e => Math.abs(e[1]) > 1e-9);
  const pos = re.filter(r => r > 1e-9).length,
    neg = re.filter(r => r < -1e-9).length;
  if (pos && neg) return 'saddle';
  if (!pos && !neg) return im ? 'center' : 'non-hyperbolic';
  return (neg ? 'stable ' : 'unstable ') + (im ? 'spiral' : 'node');
};

// ---------- history buffer: keeps whole run, halves resolution when full ----------
class Hist {
  constructor(cap = 4000) {
    this.cap = cap;
    this.t = [];
    this.y = [];
    this.stride = 1;
    this.k = 0;
  }
  push(t, y) {
    if (this.k++ % this.stride) return;
    this.t.push(t);
    this.y.push(y);
    if (this.t.length >= this.cap) {
      this.t = this.t.filter((_, i) => !(i & 1));
      this.y = this.y.filter((_, i) => !(i & 1));
      this.stride *= 2;
    }
  }
  clear() {
    this.t = [];
    this.y = [];
    this.stride = 1;
    this.k = 0;
  }
  last() {
    return this.y[this.y.length - 1];
  }
}
E.Hist = Hist;

// ---------- numbers ----------
E.fmt = v => {
  if (v == null || Number.isNaN(v)) return '—';
  if (!Number.isFinite(v)) return v > 0 ? '∞' : '−∞';
  const a = Math.abs(v);
  if (a !== 0 && (a < 1e-3 || a >= 1e5)) return v.toExponential(2).replace(/-/g, '−');
  return (+v.toPrecision(4)).toString().replace('-', '−');
};
// axis ticks: 1e−4, not 1.00e−4, so they fit beside the axis
E.fmtTick = v =>
  E.fmt(v)
    .replace(/\.?0+e/, 'e')
    .replace('e+', 'e');
E.niceTicks = (lo, hi, n = 5) => {
  if (!(hi > lo)) {
    hi = lo + 1;
  }
  const span = hi - lo,
    step0 = span / n,
    mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const r = step0 / mag,
    step = (r < 1.5 ? 1 : r < 3 ? 2 : r < 7 ? 5 : 10) * mag;
  const out = [];
  // count in whole steps: adding a step at a time turns zero into 5.55e-17
  for (let k = Math.ceil(lo / step - 1e-9); k * step <= hi + 1e-9 * step; k++)
    out.push(k ? +(k * step).toPrecision(12) : 0);
  return out;
};
E.rng = seed => {
  let s = seed >>> 0 || 1;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
};
E.gaussR = r => {
  let u = 0;
  while (!u) u = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
};

// ---------- what a node can take in and send out ----------
E.canLink = (a, b) => {
  if (!a || !b || a === b) return false;
  const ta = E.type(a),
    tb = E.type(b);
  if (!ta || !tb) return false;
  if (ta.sink || ta.noLinks || tb.noLinks || tb.noIn) return false;
  // flowcharts are their own language: blocks link to blocks; only Start feeds views
  if (ta.fc || tb.fc) return ta.fc && (tb.fc || (a.type === 'fc_start' && tb.sink && (!tb.accepts || tb.accepts(a))));
  if (b.type === 'fc_watch') return false;
  if (tb.sink && tb.accepts) {
    try {
      return !!tb.accepts(a);
    } catch (e) {
      return false;
    }
  }
  return true;
};
E.ioOf = n => {
  const t = E.type(n),
    probe = name => ({ id: '__probe', type: name, props: E.defaults(name) });
  const shown = Object.values(E.types).filter(q => E.shown(q));
  const notation = t.group === 'NOTATION';
  const takesFrom = t.sink
    ? shown.filter(q => !q.sink && q.group !== 'NOTATION' && E.canLink(probe(q.name), n)).map(q => q.label)
    : null;
  const sendsTo =
    t.sink || notation ? [] : shown.filter(q => q.sink && !q.noLinks && E.canLink(n, probe(q.name))).map(q => q.label);
  let inp = t.inDesc,
    out = t.outDesc;
  if (!inp) {
    if (t.noIn) inp = 'nothing (it is an origin)';
    else if (t.sink) inp = 'one or more sources it can draw';
    else if (n.type === 'param') inp = 'nothing: set by its slider (live while running)';
    else if (n.type === 'stock') inp = 'flows piped into or out of it; nothing else changes it';
    else if (E.sd.isEl(n))
      inp = 'any named value, used by writing its name in the equation (the link documents the dependency)';
    else if (notation) inp = 'anything (links are drawn, nothing is computed)';
    else if (n.type === 'ode' || n.type === 'map')
      inp = 'any named value, used by writing its name in the equations (the link documents the dependency)';
    else inp = 'nothing: it runs from its own settings (incoming links are ignored)';
  }
  if (!out) {
    if (t.sink) out = 'nothing: a view is an endpoint';
    else if (notation) out = 'nothing computed';
    else if (E.sd.isEl(n)) out = 'its value, by name, to any equation, operator or view';
    else {
      let s = [];
      try {
        s = ((t.series && t.series(n)) || []).map(q => q.name).filter(Boolean);
      } catch (e) {}
      out = s.length
        ? 'series: ' + s.slice(0, 6).join(', ') + (s.length > 6 ? ' …' : '')
        : 'its state, to compatible views';
      if (t.samples)
        out += '; samples: ' + (typeof t.sampleName === 'function' ? t.sampleName(n) : t.sampleName || 'values');
    }
  }
  return { inp, out, takesFrom, sendsTo };
};

// ---------- solo run: only this node and what feeds it keep ticking ----------
E.solo = null;
E.setSolo = n => {
  if (!n) {
    E.solo = null;
    E.touch();
    return;
  }
  const keep = new Set([n.id]),
    q = [n];
  while (q.length) {
    const m = q.pop();
    for (const l of E.doc.links)
      if (l.to === m.id && !keep.has(l.from)) {
        keep.add(l.from);
        q.push(E.byId(l.from));
      }
  }
  // anything built from stocks and equations needs the whole stock-flow model to advance
  const part = m => m && (E.sd.isEl(m) || m.type === 'sub'),
    sd = [...keep].some(id => part(E.byId(id)));
  if (sd) for (const m of E.doc.nodes) if (part(m)) keep.add(m.id);
  E.solo = { id: n.id, keep, sd };
  E.touch();
};
