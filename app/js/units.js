// EDDY optional unit check. Units are plain text on stocks, flows, variables and parameters:
// "people", "people/year", "$/month", "1/year", "kg*m/s^2", "1" or "dimensionless". Blank = unknown, never flagged.
// A flow must be (stock unit) / (time unit); sim.timeUnit sets the time unit, otherwise any single unit is accepted.
(() => {
  const U = (E.units = {});
  const DL = {};
  U.parse = s => {
    s = String(s || '').trim();
    if (!s) return null;
    if (/^(1|dimensionless|-|none)$/i.test(s)) return {};
    const out = {};
    let sign = 1;
    for (const part of s.replace(/\s+/g, '').split(/([*/·])/)) {
      if (part === '*' || part === '·') {
        sign = 1;
        continue;
      }
      if (part === '/') {
        sign = -1;
        continue;
      }
      if (!part || part === '1') continue;
      const m = part.match(/^([^\^]+)(?:\^(-?\d+(?:\.\d+)?))?$/);
      if (!m) return null;
      out[m[1]] = (out[m[1]] || 0) + sign * (m[2] ? +m[2] : 1);
    }
    for (const k in out) if (!out[k]) delete out[k];
    return out;
  };
  U.fmt = u => {
    if (!u) return '?';
    const num = [],
      den = [];
    for (const [k, e] of Object.entries(u).sort())
      (e > 0 ? num : den).push(Math.abs(e) === 1 ? k : k + '^' + Math.abs(e));
    if (!num.length && !den.length) return 'dimensionless';
    return (num.join('*') || '1') + (den.length ? '/' + den.join('/') : '');
  };
  const eq = (a, b) => {
    const ks = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of ks) if (Math.abs((a[k] || 0) - (b[k] || 0)) > 1e-9) return false;
    return true;
  };
  const mul = (a, b, s = 1) => {
    const o = Object.assign({}, a);
    for (const k in b) {
      o[k] = (o[k] || 0) + s * b[k];
      if (Math.abs(o[k]) < 1e-9) delete o[k];
    }
    return o;
  };
  const pow = (a, n) => {
    const o = {};
    for (const k in a) o[k] = a[k] * n;
    return o;
  };
  const WILD = { wild: true }; // plain numbers fit any unit
  const SAME = new Set([
    'min',
    'max',
    'abs',
    'clamp',
    'step',
    'pulse',
    'ramp',
    'delay',
    'smooth',
    'floor',
    'ceil',
    'round'
  ]);
  const PURE = new Set(['exp', 'log', 'log10', 'sin', 'cos', 'tan', 'tanh', 'sigmoid', 'atan', 'asin', 'acos']);
  // infer the unit of an AST; issues collect mismatched sums. Returns a unit map, WILD, or null (unknown)
  U.infer = (ast, env, issues) => {
    const go = a => {
      if (!a) return null;
      switch (a.k) {
        case 'num':
          return WILD;
        case 'id':
          return a.v in env ? env[a.v] : null;
        case 'un':
          return go(a.a);
        case '?':
          return unify(go(a.a), go(a.b), '?:');
        case 'bin': {
          const l = go(a.l),
            r = go(a.r);
          if (a.op === '+' || a.op === '-') return unify(l, r, a.op);
          if (a.op === '*' || a.op === '/') {
            if (!l || !r) return null;
            if (l === WILD) return r === WILD ? WILD : a.op === '*' ? r : pow(r, -1);
            if (r === WILD) return l;
            return mul(l, r, a.op === '*' ? 1 : -1);
          }
          if (a.op === '^') {
            if (l === WILD) return WILD;
            if (!l || a.r.k !== 'num') return Object.keys(l || {}).length ? null : l;
            return pow(l, a.r.v);
          }
          if (['<', '>', '<=', '>=', '==', '!='].includes(a.op)) {
            unify(l, r, a.op);
            return WILD;
          }
          return WILD;
        }
        case 'call': {
          const xs = a.args.map(go);
          if (PURE.has(a.f)) return {};
          if (SAME.has(a.f)) return xs.reduce((u, x) => unify(u, x, a.f + '()'), WILD);
          return null;
        }
        default:
          return null;
      }
    };
    const unify = (l, r, op) => {
      if (!l || !r) return l && l !== WILD ? l : r && r !== WILD ? r : null;
      if (l === WILD) return r;
      if (r === WILD) return l;
      if (!eq(l, r)) issues.push(`${U.fmt(l)} ${op} ${U.fmt(r)}`);
      return l;
    };
    return go(ast);
  };
  // check the whole document; returns [{ id, msg }] for flows (and variables) whose units do not add up
  U.check = (doc = { nodes: E.sub.nodes(), sim: E.doc.sim }) => {
    const env = {},
      byName = {},
      out = [];
    for (const n of doc.nodes) {
      const nm = n.props.name;
      if (!nm) continue;
      byName[nm] = n;
      const u = U.parse(n.props.unit);
      if (u) env[nm] = u;
    }
    const tu = U.parse(doc.sim.timeUnit);
    for (const n of doc.nodes) {
      if (n.type !== 'flow' && n.type !== 'var') continue;
      const issues = [];
      let ast;
      try {
        ast = E.parse(String(n.props.eq || '0'));
      } catch (e) {
        continue;
      }
      let u = U.infer(ast, env, issues);
      const name = n.props.name || n.type;
      for (const i of issues) out.push({ id: n.id, msg: `${name}: adds unlike units (${i})` });
      const own = U.parse(n.props.unit);
      if (own && u && u !== WILD && !eq(own, u))
        out.push({ id: n.id, msg: `${name}: the equation gives ${U.fmt(u)} but the unit says ${U.fmt(own)}` });
      if (own) u = own;
      if (n.type !== 'flow' || !u || u === WILD) continue;
      for (const sk of ['to', 'from']) {
        const s = doc.nodes.find(x => x.id === n.props[sk]);
        const su = s && U.parse(s.props.unit);
        if (!su) continue;
        const rest = mul(u, su, -1),
          ks = Object.keys(rest);
        const ok = tu ? eq(rest, pow(tu, -1)) : ks.length === 1 && rest[ks[0]] === -1;
        if (!ok)
          out.push({
            id: n.id,
            msg: `${name}: a flow into ${s.props.name} should be ${U.fmt(su)}/${tu ? U.fmt(tu) : 'time'}, not ${U.fmt(u)}`
          });
        break;
      }
    }
    return out;
  };
})();
