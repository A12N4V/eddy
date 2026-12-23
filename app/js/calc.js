// EDDY graphing engine: reads expressions the way a graphing calculator does and turns them into curves,
// regions, points, tables, regressions and values. No DOM here: the Graph node draws the result, MCP reports it.
//   y = x^2 - 3        curve                 x^2 + y^2 = 9      any relation in x and y
//   y > 2x + 1         shaded region         y = x^2 {0 < x < 3}   restriction
//   (cos(t), 2sin(t))  parametric            r = 1 + cos(theta)    polar
//   f(x) = x^3, f'(x)  functions             a = 2                 named value (undefined names become sliders)
//   x1 = [1, 2, 3]     table column          (x1, y1)              scatter
//   y1 ~ m x1 + b      regression            int(x^2, 0, 3)        definite integral
//   z = sin(x) y       surface               (a, b, c)             point in space
//   (cos(t), sin(t), t) space curve          (u cos(v), u sin(v), v) parametric surface
//   y = x^2 // name #c0392b                  legend name and line colour, both optional
'use strict';
(() => {
  const C = (E.calc = {});
  const AXES = new Set(['x', 'y', 't', 'theta', 'r']);
  const CONST = { e: Math.E, pi: Math.PI, PI: Math.PI, tau: 2 * Math.PI, infinity: Infinity, Infinity };
  const TRIG = new Set(['sin', 'cos', 'tan']),
    ATRIG = new Set(['asin', 'acos', 'atan', 'atan2']);
  const EXTRA = { sec: 'cos', csc: 'sin', cot: 'tan' };
  const sorted = a => a.slice().sort((p, q) => p - q);
  const STAT = {
    mean: a => a.reduce((s, v) => s + v, 0) / a.length,
    total: a => a.reduce((s, v) => s + v, 0),
    count: a => a.length,
    median: a => {
      const s = sorted(a),
        m = s.length >> 1;
      return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
    },
    stdev: a => Math.sqrt(STAT.variance(a)),
    variance: a => {
      const m = STAT.mean(a);
      return a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1);
    },
    min: a => a.reduce((p, q) => Math.min(p, q), Infinity),
    max: a => a.reduce((p, q) => Math.max(p, q), -Infinity)
  };
  const FORMS = new Set(['int', 'sum', 'deriv']); // take an expression, not a value
  const BUILTIN = new Set([
    ...'abs sin cos tan asin acos atan atan2 sinh cosh tanh exp log ln log2 log10 sqrt cbrt pow min max floor ceil round sign hypot'.split(
      ' '
    ),
    ...E.HELPERS.filter(h => h !== 'random' && h !== 'gauss'),
    ...Object.keys(EXTRA),
    ...Object.keys(STAT),
    ...FORMS,
    'mod',
    'nroot',
    'fact',
    'ncr',
    'npr'
  ]);
  const fact = v => {
    if (v < 0 || v > 170 || v !== Math.floor(v)) return NaN;
    let r = 1;
    for (let i = 2; i <= v; i++) r *= i;
    return r;
  };
  const LIB = {
    mod: (a, b) => a - b * Math.floor(a / b),
    nroot: (a, k) => (a < 0 && k % 2 ? -Math.pow(-a, 1 / k) : Math.pow(a, 1 / k)),
    fact,
    ncr: (a, b) => Math.round(fact(a) / (fact(b) * fact(a - b))),
    npr: (a, b) => Math.round(fact(a) / fact(a - b)),
    // composite Gauss–Legendre, 5 points × 40 panels
    I: (f, a, b) => {
      const X = [0, 0.5384693101056831, 0.906179845938664],
        W = [0.5688888888888889, 0.47862867049936647, 0.23692688505618908],
        n = 40,
        h = (b - a) / n;
      let s = 0;
      for (let i = 0; i < n; i++) {
        const c = a + (i + 0.5) * h;
        s += W[0] * f(c);
        for (let k = 1; k < 3; k++) s += W[k] * (f(c - (X[k] * h) / 2) + f(c + (X[k] * h) / 2));
      }
      return (s * h) / 2;
    },
    D: (f, x) => {
      const h = 1e-3 * Math.max(1, Math.abs(x));
      return (f(x - 2 * h) - 8 * f(x - h) + 8 * f(x + h) - f(x + 2 * h)) / (12 * h);
    },
    S: (f, a, b) => {
      let s = 0;
      for (let k = Math.ceil(a), i = 0; k <= b && i < 1e5; k++, i++) s += f(k);
      return s;
    }
  };

  // ---------- text → the expression language ----------
  const uni = s =>
    s
      .replace(/²/g, '^2')
      .replace(/³/g, '^3')
      .replace(/√\s*\(/g, 'sqrt(')
      .replace(/√\s*(\w+)/g, 'sqrt($1)')
      .replace(/[·×]/g, '*')
      .replace(/÷/g, '/')
      .replace(/[−–]/g, '-')
      .replace(/≤/g, '<=')
      .replace(/≥/g, '>=')
      .replace(/θ/g, 'theta')
      .replace(/π/g, ' pi ')
      .replace(/∞/g, ' infinity ')
      .replace(/\|([^|]+)\|/g, 'abs($1)');
  // functions no one names a slider after: without brackets they are a slip, not a new variable
  const PLAIN = new Set(
    'sin cos tan sec csc cot asin acos atan sinh cosh tanh exp ln log log2 log10 sqrt cbrt abs'.split(' ')
  );
  // sin^2(x) → (sin(x)^2), sin^-1(x) → asin(x), as in print
  const powers = (s, isF) => {
    const re = /([A-Za-z_]\w*)\s*\^\s*(-\s*1|\d+|\(\s*-?\s*\d+\s*\))\s*\(/g;
    let m;
    while ((m = re.exec(s))) {
      // asin^2(x) is a function, but in 2sin^2(x) the digits are not part of the name
      const f = m[1],
        k = m[2].replace(/[()\s]/g, '');
      if (!isF(f)) continue;
      if (!PLAIN.has(f)) throw new SyntaxError(`${f}^${k}(…) can be read two ways: write ${f}(…)^${k}`);
      const at = m.index,
        open = re.lastIndex - 1;
      let d = 0,
        end = open;
      for (; end < s.length; end++)
        if (s[end] === '(') d++;
        else if (s[end] === ')' && --d === 0) break;
      if (end >= s.length) throw new SyntaxError('a bracket is not closed');
      const arg = s.slice(open, end + 1);
      if (k === '-1' && !TRIG.has(f)) throw new SyntaxError(`${f}^-1(…) can be read two ways: write 1/${f}(…)`);
      s = s.slice(0, at) + (k === '-1' ? 'a' + f + arg : `(${f}${arg}^(${k}))`) + s.slice(end + 1);
      re.lastIndex = at + 1; // the argument may hold another one
    }
    return s;
  };
  // 2x → 2*x, (x+1)(x-1) → product, mx → m*x, f'(x) → D_f(x), log → base 10 (ln is natural), as on a calculator
  C.normalise = (src, env = {}) => {
    const fns = env.fns || new Set(),
      known = env.known || new Set();
    const isF = w => BUILTIN.has(w) || fns.has(w) || (w.startsWith('D_') && fns.has(w.replace(/^(D_)+/, '')));
    const s = powers(
      uni(src).replace(/([A-Za-z_]\w*)('+)\s*(?=\()/g, (m, f, q) => 'D_'.repeat(q.length) + f),
      w => isF(w) && !known.has(w)
    );
    const re = /\s*(?:(\d*\.\d+(?:[eE][-+]?\d+)?|\d+\.?(?:[eE][-+]?\d+)?)|([A-Za-z_]\w*)|(.))/gy;
    const out = [];
    let m,
      prev = null; // 'v' value ended, 'f' function name, null operator
    const put = (tok, kind) => {
      out.push(tok);
      prev = kind;
    };
    while ((m = re.exec(s))) {
      if (m[1] != null) {
        if (prev === 'v') out.push('*');
        put(m[1], 'v');
      } else if (m[2] != null) {
        const w = m[2];
        if (prev === 'v') out.push('*');
        if (PLAIN.has(w) && !known.has(w) && !/^\s*\(/.test(s.slice(re.lastIndex)))
          throw new SyntaxError(`${w} needs brackets: ${w}(x)`);
        if (isF(w)) put(w === 'log' ? 'log10' : w, /^\s*\(/.test(s.slice(re.lastIndex)) ? 'f' : 'v');
        else if (!known.has(w) && !(w in CONST) && !AXES.has(w) && /^[A-Za-z]{1,2}[xyt]$/.test(w))
          put('(' + w.split('').join('*') + ')', 'v');
        else put(w, 'v');
      } else {
        const c = m[3];
        if (c === '(' && prev === 'v') out.push('*');
        put(c, c === ')' ? 'v' : null);
      }
    }
    return out
      .join(' ')
      .replace(/([<>=!]) (?==)/g, '$1')
      .replace(/& &/g, '&&')
      .replace(/\| \|/g, '||');
  };
  // split at depth 0
  const splitTop = (s, sep) => {
    const out = [];
    let d = 0,
      a = 0;
    for (let i = 0; i < s.length; i++) {
      if ('([{'.includes(s[i])) d++;
      else if (')]}'.includes(s[i])) d--;
      else if (!d && s[i] === sep) {
        out.push(s.slice(a, i));
        a = i + 1;
      }
    }
    out.push(s.slice(a));
    return out.map(q => q.trim());
  };
  const relations = s => {
    const parts = [],
      ops = [];
    let d = 0,
      a = 0;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if ('([{'.includes(c)) d++;
      else if (')]}'.includes(c)) d--;
      else if (!d && (c === '<' || c === '>' || c === '=' || c === '~')) {
        const two = s[i + 1] === '=' ? 2 : 1;
        parts.push(s.slice(a, i).trim());
        ops.push(s.slice(i, i + two));
        a = i + two;
        i = a - 1;
      }
    }
    parts.push(s.slice(a).trim());
    return { parts, ops };
  };
  const wholeTuple = (s, size = 2) => {
    if (s[0] !== '(' || !s.endsWith(')')) return null;
    let d = 0;
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '(') d++;
      else if (s[i] === ')' && --d === 0 && i < s.length - 1) return null;
    }
    const q = splitTop(s.slice(1, -1), ',');
    return q.length === size ? q : null;
  };
  C.text = { uni, splitTop, relations };
  // colour of a line, kept in its comment: null takes it away
  C.setColor = (text, line, hex) => {
    const L = String(text).split('\n');
    if (L[line] === undefined) return text;
    const [, body, note = ''] = L[line].match(/^(.*?)(?:\/\/(.*))?$/);
    const rest = note.replace(HEX, ' ').replace(/\s+/g, ' ').trim(),
      out = [rest, hex].filter(Boolean).join(' ');
    L[line] = body.trimEnd() + (out ? ' // ' + out : '');
    return L.join('\n');
  };
  const HEX = /#[0-9a-fA-F]{6}(?![0-9A-Za-z])/;

  // ---------- compile one expression to a function of its arguments ----------
  // every free name reads V[name]; only parsed maths reaches Function()
  const codegen = (ast, args, env, deg) => {
    const g = (n, loc) => {
      switch (n.k) {
        case 'num':
          return '(' + n.v + ')';
        case 'id':
          if (loc.includes(n.v)) return '_' + n.v;
          if (n.v === 'true') return '1';
          if (n.v === 'false') return '0';
          if (n.v in CONST && !env.known.has(n.v)) return '(' + CONST[n.v] + ')';
          return `V.${n.v}`;
        case 'un':
          return `(${n.op}${g(n.a, loc)})`;
        case 'bin':
          return n.op === '^' ? `(${g(n.l, loc)}**${g(n.r, loc)})` : `(${g(n.l, loc)}${n.op}${g(n.r, loc)})`;
        case '?':
          return `(${g(n.c, loc)}?${g(n.a, loc)}:${g(n.b, loc)})`;
        case 'call': {
          const f = n.f,
            a = n.args,
            v = i => {
              if (!a[i]) throw new SyntaxError(f + '() needs more arguments');
              return g(a[i], loc);
            };
          if (env.fns.has(f.replace(/^(D_)+/, ''))) return `F.${f}(${a.map(q => g(q, loc)).join(',')})`;
          if (f === 'int') {
            // int(t^2, t, 0, x): the variable named, as in sum()
            if (a.length === 4 && a[1].k === 'id')
              return `H.I(function(_${a[1].v}){return ${g(a[0], [...loc, a[1].v])}},${v(2)},${v(3)})`;
            v(2);
            return `H.I(function(_x){return ${g(a[0], [...loc, 'x'])}},${v(1)},${v(2)})`;
          }
          if (f === 'deriv') return `H.D(function(_x){return ${g(a[0], [...loc, 'x'])}},${a[1] ? v(1) : '_x'})`;
          if (f === 'sum' && a.length === 4 && a[1].k === 'id')
            return `H.S(function(_${a[1].v}){return ${g(a[0], [...loc, a[1].v])}},${v(2)},${v(3)})`;
          if (STAT[f] && a.length === 1 && a[0].k === 'id' && env.lists.has(a[0].v)) return `T.${f}(L.${a[0].v})`;
          if (f === 'sum' && a.length === 1 && a[0].k === 'id') return `T.total(L.${a[0].v})`;
          if (TRIG.has(f)) return `M.${f}(${v(0)}${deg ? '*' + Math.PI / 180 : ''})`;
          if (EXTRA[f]) return `(1/M.${EXTRA[f]}(${v(0)}${deg ? '*' + Math.PI / 180 : ''}))`;
          if (ATRIG.has(f)) return `(M.${f}(${a.map(q => g(q, loc)).join(',')})${deg ? '*' + 180 / Math.PI : ''})`;
          if (LIB[f] && f.length > 1) return `H.${f}(${a.map(q => g(q, loc)).join(',')})`;
          if (E.HELPERS.includes(f) && f !== 'random' && f !== 'gauss')
            return `K.${f}(${a.map(q => g(q, loc)).join(',')})`;
          if (BUILTIN.has(f) && typeof Math[f] === 'function') return `M.${f}(${a.map(q => g(q, loc)).join(',')})`;
          throw new SyntaxError(`unknown function ${f}()`);
        }
        default:
          throw new SyntaxError('not allowed in an expression');
      }
    };
    const body = g(ast, args);
    const f = new Function(
      'V,F,L,H,T,K,M',
      `"use strict";return function(${args.map(a => '_' + a).join(',')}){return +(${body});}`
    );
    return f(env.V, env.F, env.L, LIB, STAT, E.HELP, Math);
  };

  // ---------- a whole expression list ----------
  // ctx: { params: [{name,v}], lists: {name: []}, scalars: {name: v}, deg }
  C.compile = (text, ctx = {}) => {
    const V = Object.create(null),
      F = Object.create(null),
      L = Object.create(null);
    const env = { V, F, L, fns: new Set(), known: new Set(), lists: new Set() };
    for (const [k, v] of Object.entries(ctx.scalars || {})) {
      V[k] = v;
      env.known.add(k);
    }
    for (const [k, v] of Object.entries(ctx.lists || {})) {
      L[k] = v;
      env.lists.add(k);
      env.known.add(k);
    }
    const own = new Set();
    const items = [];
    String(text || '')
      .split('\n')
      .forEach((raw, line) => {
        const cm = raw.match(/\/\/\s*(.*)$/),
          src = raw.replace(/\/\/.*$/, '').trim();
        if (!src || /^#/.test(src)) return;
        const note = cm ? cm[1] : '',
          c = note.match(HEX);
        items.push({ line, src, label: note.replace(HEX, ' ').replace(/\s+/g, ' ').trim(), color: c ? c[0] : null });
      });
    // names first, so order does not matter
    const flat = w =>
      w === 'x' || w === 'y' || (/^[A-Za-z]{1,2}[xy]$/.test(w) && !BUILTIN.has(w) && !(w in (ctx.scalars || {})));
    for (const it of items) {
      const s = uni(it.src);
      let m;
      if ((m = s.match(/^z\s*=(?!=)\s*(.+)$/)) && (m[1].match(/[A-Za-z_]\w*/g) || []).some(flat)) it.surf = m[1];
      else if (
        (m = s.match(/^([A-Za-z]\w*)\s*\(\s*([A-Za-z]\w*(?:\s*,\s*[A-Za-z]\w*)*)\s*\)\s*=(?!=)/)) &&
        !BUILTIN.has(m[1])
      ) {
        it.def = { f: m[1], args: m[2].split(/\s*,\s*/), body: s.slice(m[0].length) };
        env.fns.add(m[1]);
      } else if ((m = s.match(/^([A-Za-z_]\w*)\s*=(?!=)\s*(.+)$/)) && !AXES.has(m[1])) {
        it.set = { name: m[1], body: m[2] };
        env.known.add(m[1]);
        own.add(m[1]);
        if (m[2].trim()[0] === '[') {
          env.lists.add(m[1]);
          it.list = true;
        }
      }
    }
    const free = new Set(),
      parms = new Map((ctx.params || []).map(p => [p.name, p.v]));
    for (const [k, v] of parms) {
      env.known.add(k);
      if (!own.has(k) && !(k in V)) V[k] = v;
    }
    const parse = s => E.parse(C.normalise(s, env));
    const names = ast =>
      E.astNames(ast).ids.filter(q => !(q in CONST && !env.known.has(q)) && q !== 'true' && q !== 'false');
    const need = (ids, bound) => {
      for (const q of ids)
        if (!bound.includes(q) && !env.known.has(q)) {
          if (AXES.has(q)) throw new SyntaxError(`${q} is an axis variable and cannot be used here`);
          free.add(q);
          if (!(q in V)) V[q] = 1; // a name nobody defined: 1 until it gets a slider
        }
    };
    const fn = (s, args) => {
      const ast = typeof s === 'string' ? parse(s) : s;
      const local = [];
      const bound = n => {
        if (!n || typeof n !== 'object') return;
        if (n.k === 'call' && (n.f === 'sum' || n.f === 'int') && n.args.length === 4) local.push(n.args[1].v);
        if (n.k === 'call' && (n.f === 'int' || n.f === 'deriv')) local.push('x');
        for (const v of Object.values(n)) Array.isArray(v) ? v.forEach(bound) : bound(v);
      };
      bound(ast);
      need(names(ast), [...args, ...local]);
      return codegen(ast, args, env, ctx.deg);
    };
    const cond = (s, args) => {
      const tests = splitTop(s, ',').flatMap(c => {
        const r = relations(c);
        if (!r.ops.length) throw new SyntaxError('a restriction needs < or >, as in {0 < x < 3}');
        return r.ops.map((op, i) => {
          const a = fn(r.parts[i], args),
            b = fn(r.parts[i + 1], args);
          return op === '<'
            ? (...q) => a(...q) < b(...q)
            : op === '<='
              ? (...q) => a(...q) <= b(...q)
              : op === '>'
                ? (...q) => a(...q) > b(...q)
                : op === '>='
                  ? (...q) => a(...q) >= b(...q)
                  : (...q) => Math.abs(a(...q) - b(...q)) < 1e-9;
        });
      });
      return (...q) => tests.every(f => f(...q));
    };
    // t-range of a parametric or polar curve, read from {0 < t < 5}
    const span = (s, v) => {
      if (!s) return [() => 0, () => (ctx.deg ? 360 : 2 * Math.PI)];
      const r = relations(s);
      if (r.parts.length === 3 && r.parts[1] === v) {
        const a = fn(r.parts[0], []),
          b = fn(r.parts[2], []);
        return r.ops[0][0] === '<' ? [a, b] : [b, a];
      }
      throw new SyntaxError(`write the range as {0 < ${v} < 5}`);
    };
    const defs = [];
    const run = (it, f) => {
      try {
        f();
      } catch (e) {
        it.err = String(e.message || e);
        it.kind = 'error';
      }
    };
    for (const it of items)
      if (it.def)
        run(it, () => {
          const { f, args, body } = it.def;
          const m = body.match(/^(.*?)\{(.+)\}\s*$/),
            g = fn(m ? m[1] : body, args),
            ok = m ? cond(m[2], args) : null;
          F[f] = ok ? (...q) => (ok(...q) ? g(...q) : NaN) : g;
          F['D_' + f] = x => LIB.D(F[f], x);
          F['D_D_' + f] = x => {
            const h = 1e-3 * Math.max(1, Math.abs(x));
            return (F[f](x + h) - 2 * F[f](x) + F[f](x - h)) / (h * h);
          };
          if (args.length === 1) {
            it.kind = 'y';
            it.f = F[f];
          } else it.kind = 'def';
        });
    for (const it of items)
      if (it.list)
        run(it, () => {
          const s = it.set.body.trim();
          if (!s.endsWith(']')) throw new SyntaxError('close the list with ]');
          L[it.set.name] = splitTop(s.slice(1, -1), ',')
            .filter(Boolean)
            .map(q => fn(q, [])());
          it.kind = 'list';
          it.n = L[it.set.name].length;
        });
    for (const it of items)
      if (it.set && !it.list)
        run(it, () => {
          const f = fn(it.set.body, []);
          it.kind = 'value';
          defs.push([it, f]);
        });
    const settle = () => {
      for (let k = 0; k <= defs.length; k++) for (const [it, f] of defs) it.value = V[it.set.name] = f();
    };
    settle();
    // regressions next: later lines may use the fitted names
    for (const it of items)
      if (!it.kind && uni(it.src).includes('~'))
        run(it, () => {
          const { parts, ops } = relations(uni(it.src));
          if (ops.length !== 1 || ops[0] !== '~') throw new SyntaxError('write a regression as y1 ~ m x1 + b');
          const la = parse(parts[0]),
            ra = parse(parts[1]);
          const lids = names(la).filter(q => env.lists.has(q));
          let rids = names(ra).filter(q => env.lists.has(q));
          if (!lids.length) throw new SyntaxError(`${parts[0]} is not a table column or a linked series`);
          const usesX = names(ra).includes('x');
          const col = q => (q === 'x' ? L['t_' + lids[0]] || L.x1 : L[q]);
          if (usesX) {
            if (!col('x')) throw new SyntaxError('no x data: use a column name such as x1');
            rids = ['x', ...rids];
          }
          const pn = names(ra).filter(q => !env.lists.has(q) && q !== 'x' && !(own.has(q) || q in (ctx.scalars || {})));
          pn.forEach(q => env.known.add(q));
          const all = [...lids, ...rids];
          const N0 = Math.min(...all.map(q => col(q).length));
          if (N0 < Math.max(2, pn.length))
            throw new SyntaxError(`needs at least ${Math.max(2, pn.length)} data points`);
          const lf = codegen(la, lids, env, ctx.deg),
            rf = codegen(ra, [...rids, ...pn], env, ctx.deg);
          const step = Math.max(1, Math.ceil(N0 / 400)),
            Y = [],
            Xs = [];
          for (let i = 0; i < N0; i += step) {
            const y = lf(...lids.map(q => L[q][i]));
            if (!Number.isFinite(y)) continue;
            Y.push(y);
            Xs.push(rids.map(q => col(q)[i]));
          }
          const fit = C.fit((p, i) => rf(...Xs[i], ...p), Y, pn.length, ctx.warm && ctx.warm[it.src]);
          pn.forEach((q, j) => (V[q] = fit.p[j]));
          free.forEach(q => pn.includes(q) && free.delete(q));
          it.kind = 'fit';
          it.fit = Object.assign(fit, { names: pn });
          if (rids.length === 1) {
            it.f = x => rf(x, ...fit.p);
            it.pts = Xs.map((v, i) => [v[0], Y[i]]);
          }
        });
    settle();
    for (const it of items) {
      if (it.kind) continue;
      run(it, () => {
        let s = uni(it.src),
          rs = '';
        const m = s.match(/^(.*?)\{(.+)\}\s*$/);
        if (m) {
          s = m[1].trim();
          rs = m[2];
        }
        if (it.surf) {
          const f = fn(s.replace(/^z\s*=\s*/, ''), ['x', 'y']),
            ok = rs ? cond(rs, ['x', 'y']) : null;
          it.kind = 'surf';
          it.f = ok ? (x, y) => (ok(x, y) ? f(x, y) : NaN) : f;
          return;
        }
        const tri = splitTop(s, ',').map(q => wholeTuple(q, 3));
        if (tri.length && tri.every(Boolean)) {
          const ids = [...new Set(tri.flat().flatMap(q => names(parse(q))))],
            is = v => ids.includes(v) && !env.known.has(v);
          if (is('t') || is('u') || is('v')) {
            if (tri.length > 1) throw new SyntaxError('one curve or surface per line');
            const args = is('t') ? ['t'] : ['u', 'v'],
              f = tri[0].map(q => fn(q, args)),
              R = splitTop(rs, ',').filter(Boolean),
              of = v => span(R.find(q => relations(q).parts[1] === v) || '', v);
            for (const q of R) if (!args.includes(relations(q).parts[1])) span(q, args[0]);
            it.kind = is('t') ? 'curve3' : 'psurf';
            it.at = (...a) => f.map(g => g(...a));
            it.span = is('t') ? of('t') : [of('u'), of('v')];
            return;
          }
          const lists = ids.filter(q => env.lists.has(q));
          it.kind = 'pts3';
          if (lists.length) {
            const f = tri[0].map(q => codegen(parse(q), lists, env, ctx.deg));
            it.pts = Array.from({ length: Math.min(...lists.map(q => L[q].length)) }, (_, i) =>
              f.map(g => g(...lists.map(q => L[q][i])))
            );
          } else it.pts = tri.map(t => t.map(q => fn(q, [])()));
          return;
        }
        // points, scatter, parametric
        const tup = splitTop(s, ',').map(q => wholeTuple(q));
        if (tup.length && tup.every(Boolean)) {
          const ids = tup.flat().flatMap(q => names(parse(q)));
          if (ids.includes('t') && !env.known.has('t')) {
            if (tup.length > 1) throw new SyntaxError('one parametric curve per line');
            it.kind = 'param';
            it.fx = fn(tup[0][0], ['t']);
            it.fy = fn(tup[0][1], ['t']);
            it.span = span(rs, 't');
            return;
          }
          const lists = [...new Set(ids.filter(q => env.lists.has(q)))];
          it.kind = 'points';
          if (lists.length) {
            const N = Math.min(...lists.map(q => L[q].length)),
              fx = codegen(parse(tup[0][0]), lists, env, ctx.deg),
              fy = codegen(parse(tup[0][1]), lists, env, ctx.deg);
            const at = i => lists.map(q => L[q][i]);
            it.pts = Array.from({ length: N }, (_, i) => [fx(...at(i)), fy(...at(i))]);
          } else {
            it.pts = tup.map(q => [fn(q[0], [])(), fn(q[1], [])()]);
            // what a drag of each point can change: a typed number, or a name with a value of its own
            it.grip = tup.map(q =>
              q.map(s => (NUMBER.test(s) ? { num: true } : /^[A-Za-z_]\w*$/.test(s) ? { name: s } : null))
            );
          }
          return;
        }
        const { parts, ops } = relations(s);
        if (!ops.length) {
          const ast = parse(s),
            ids = names(ast);
          if (ids.includes('theta')) throw new SyntaxError('write polar curves as r = …');
          if (ids.includes('y')) throw new SyntaxError('an expression with y needs = or <');
          if (ids.includes('x')) {
            it.kind = 'y';
            it.f = fn(ast, ['x']);
            if (rs) it.ok = cond(rs, ['x', 'y']);
          } else {
            it.kind = 'value';
            it.value = fn(ast, [])();
          }
          return;
        }
        if (ops.length === 1 && ops[0] === '=' && parts[0] === 'r') {
          it.kind = 'polar';
          // t is accepted for the angle too
          if (/(^|[^A-Za-z_])t(?![A-Za-z_\d])/.test(parts[1]) && !/theta/.test(parts[1]))
            parts[1] = parts[1].replace(/(^|[^A-Za-z_])t(?![A-Za-z_\d])/g, '$1theta');
          it.f = fn(parts[1], ['theta']);
          it.span = span(rs, 'theta');
          return;
        }
        if (rs) it.ok = cond(rs, ['x', 'y']);
        const eq = ops.length === 1 && ops[0] === '=',
          ids = parts.map(p => names(parse(p)));
        const strict = ops.some(o => o === '<' || o === '>');
        if (ops.length === 1 && parts[0] === 'y' && !ids[1].includes('y')) {
          it.kind = 'y';
          it.f = fn(parts[1], ['x']);
          it.op = eq ? null : ops[0];
        } else if (ops.length === 1 && parts[0] === 'x' && !ids[1].includes('x')) {
          it.kind = 'x';
          it.f = fn(parts[1], ['y']);
          it.op = eq ? null : ops[0];
        } else if (eq || !ops.includes('=')) {
          it.kind = 'rel';
          const fs = parts.map(p => fn(p, ['x', 'y']));
          it.G = ops.map((_, i) => (x, y) => fs[i](x, y) - fs[i + 1](x, y));
          it.ops = eq ? null : ops;
        } else throw new SyntaxError('mix of = and < in one line');
        it.strict = strict;
        if (it.op) it.ops = [it.op];
        if (it.ops && it.kind === 'y') it.G = [(x, y) => y - it.f(x)];
        if (it.ops && it.kind === 'x') it.G = [(x, y) => x - it.f(y)];
      });
    }
    // restriction on a plotted curve
    for (const it of items)
      if (it.ok && it.kind === 'y' && it.f) {
        const f = it.f,
          ok = it.ok;
        it.f = x => {
          const y = f(x);
          return ok(x, y) ? y : NaN;
        };
      }
    free.forEach(q => parms.has(q) && free.delete(q));
    return { items, V, L, F, env, free: [...free], deg: !!ctx.deg };
  };
  const NUMBER = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/;
  // the expression list with point k of a line moved: v = [x, y], null keeps that coordinate
  C.movePoint = (text, line, k, v) => {
    const L = String(text).split('\n'),
      m = L[line].match(/^(.*?)(\s*(?:\{.*)?(?:\/\/.*)?)$/),
      T = splitTop(m[1].trim(), ',').map(q => wholeTuple(q));
    if (!T[k]) return text;
    T[k] = T[k].map((s, i) => (v[i] === null ? s : String(v[i])));
    L[line] = T.map(q => `(${q[0]}, ${q[1]})`).join(', ') + m[2];
    return L.join('\n');
  };
  // the list with "name = number" given a new number; null when no line does that
  C.setValue = (text, name, v) => {
    let hit = false;
    const out = String(text)
      .split('\n')
      .map(l => {
        const m = l.match(/^(\s*([A-Za-z_]\w*)\s*=\s*)([^\s/]+)(\s*(?:\/\/.*)?)$/);
        if (!m || m[2] !== name || !NUMBER.test(m[3].replace(/[−–]/g, '-'))) return l;
        hit = true;
        return m[1] + v + m[4];
      })
      .join('\n');
    return hit ? out : null;
  };

  // ---------- least squares (Levenberg–Marquardt, several fixed starts) ----------
  C.fit = (f, Y, k, warm) => {
    const N = Y.length,
      my = STAT.mean(Y),
      st = Y.reduce((s, y) => s + (y - my) ** 2, 0);
    const sse = p => {
      let s = 0;
      for (let i = 0; i < N; i++) {
        const d = Y[i] - f(p, i);
        s += d * d;
      }
      return Number.isFinite(s) ? s : Infinity;
    };
    const solve = p0 => {
      let p = p0.slice(),
        s = sse(p),
        lam = 1e-3;
      if (!Number.isFinite(s)) return { p, s };
      for (let it = 0; it < 120; it++) {
        const A = Array.from({ length: k }, () => new Array(k).fill(0)),
          b = new Array(k).fill(0),
          h = p.map(v => 1e-6 * Math.max(1e-3, Math.abs(v)));
        for (let i = 0; i < N; i++) {
          const r = Y[i] - f(p, i),
            J = p.map((v, j) => {
              const q = p.slice(),
                w = p.slice();
              q[j] += h[j];
              w[j] -= h[j];
              return (f(q, i) - f(w, i)) / (2 * h[j]);
            });
          for (let a = 0; a < k; a++) {
            b[a] += J[a] * r;
            for (let c = 0; c < k; c++) A[a][c] += J[a] * J[c];
          }
        }
        let moved = false;
        for (let tr = 0; tr < 12; tr++) {
          const d = E.solve(
            A.map((row, a) => row.map((v, c) => (a === c ? v * (1 + lam) + 1e-12 : v))),
            b
          );
          const q = d && p.map((v, j) => v + d[j]),
            s2 = q ? sse(q) : Infinity;
          if (s2 < s) {
            const gain = (s - s2) / (s || 1);
            p = q;
            s = s2;
            lam = Math.max(1e-12, lam / 8);
            moved = gain > 1e-13;
            break;
          }
          lam = Math.max(lam, 1e-9) * 6;
        }
        if (!moved) break;
      }
      return { p, s };
    };
    let best = { p: new Array(k).fill(1), s: Infinity };
    const take = p => {
      const r = solve(p);
      if (r.s < best.s) best = r;
      return best.s <= 1e-14 * (st || 1);
    };
    if (!k) best = { p: [], s: sse([]) };
    else if (!(warm && warm.length === k && (take(warm), best.s < 0.05 * st)) && !take(new Array(k).fill(1))) {
      const rnd = E.rng(7),
        hi = Y.reduce((a, v) => Math.max(a, Math.abs(v)), 0) || 1;
      for (let i = 0; i < 40; i++) {
        const p = Array.from({ length: k }, (_, j) => {
          const u = rnd(),
            sg = rnd() < 0.8 ? 1 : -1;
          return sg * ((i + j) % 3 === 0 ? hi * (0.5 + u) : Math.pow(10, -3 + 4 * u));
        });
        if (take(p)) break;
      }
    }
    return { p: best.p, r2: st > 0 ? 1 - best.s / st : NaN, rmse: Math.sqrt(best.s / N), n: N };
  };

  // ---------- geometry in a window ----------
  const bisect = (f, a, b, n = 60) => {
    let fa = f(a);
    for (let i = 0; i < n; i++) {
      const m = (a + b) / 2,
        fm = f(m);
      if (fm === 0) return m;
      if (fm > 0 === fa > 0) {
        a = m;
        fa = fm;
      } else b = m;
    }
    return (a + b) / 2;
  };
  const golden = (f, a, b) => {
    const g = 0.6180339887498949;
    let c = b - g * (b - a),
      d = a + g * (b - a);
    for (let i = 0; i < 70; i++) {
      if (f(c) < f(d)) b = d;
      else a = c;
      c = b - g * (b - a);
      d = a + g * (b - a);
    }
    return (a + b) / 2;
  };
  // sample f on [a,b]; a jump that survives bisection is an asymptote or step and lifts the pen
  C.sample = (f, a, b, n, span) => {
    const xs = [],
      ys = [];
    let px = a,
      py = f(a);
    xs.push(px);
    ys.push(py);
    for (let i = 1; i <= n; i++) {
      const x = a + ((b - a) * i) / n,
        y = f(x);
      const okp = Number.isFinite(py),
        ok = Number.isFinite(y);
      if (okp !== ok) {
        // edge of the domain: move to it, so sqrt(x) starts at 0
        let l = px,
          r = x;
        for (let k = 0; k < 40; k++) {
          const m = (l + r) / 2;
          Number.isFinite(f(m)) === okp ? (l = m) : (r = m);
        }
        const q = okp ? l : r;
        xs.push(q);
        ys.push(f(q));
      } else if (ok && Math.abs(y - py) > span * 0.25) {
        let l = px,
          r = x,
          yl = py,
          yr = y;
        for (let k = 0; k < 40; k++) {
          const m = (l + r) / 2,
            ym = f(m);
          if (!Number.isFinite(ym)) break;
          Math.abs(ym - yl) > Math.abs(yr - ym) ? ((r = m), (yr = ym)) : ((l = m), (yl = ym));
        }
        if (Math.abs(yr - yl) > span * 0.05) {
          xs.push(l, (l + r) / 2, r);
          ys.push(yl, NaN, yr);
        }
      }
      xs.push(x);
      ys.push(y);
      px = x;
      py = y;
    }
    return { xs, ys };
  };
  // zero set of G on a grid: segments [x0,y0,x1,y1], each end refined once; poles are rejected
  const zeroSet = (G, xr, yr, gx, gy, ok) => {
    const dx = (xr[1] - xr[0]) / (gx - 1),
      dy = (yr[1] - yr[0]) / (gy - 1),
      g = new Float64Array(gx * gy),
      seg = [];
    for (let j = 0; j < gy; j++)
      for (let i = 0; i < gx; i++) g[j * gx + i] = G(xr[0] + (i + 1e-7) * dx, yr[0] + (j + 1e-7) * dy);
    const cross = (v0, v1, x0, y0, x1, y1, out) => {
      if (!Number.isFinite(v0) || !Number.isFinite(v1) || v0 > 0 === v1 > 0) return;
      let a = 0,
        b = 1,
        fa = v0,
        fb = v1,
        t = 0;
      for (let k = 0; k < 6; k++) {
        t = k % 2 ? (a + b) / 2 : a + ((b - a) * fa) / (fa - fb);
        const v = G(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
        if (v === 0) break;
        v > 0 === fa > 0 ? ((a = t), (fa = v)) : ((b = t), (fb = v));
      }
      const x = x0 + (x1 - x0) * t,
        y = y0 + (y1 - y0) * t;
      if (Math.abs(G(x, y)) > 0.6 * Math.max(Math.abs(v0), Math.abs(v1))) return;
      if (!ok || ok(x, y)) out.push([x, y]);
    };
    for (let j = 0; j < gy - 1; j++)
      for (let i = 0; i < gx - 1; i++) {
        const a = g[j * gx + i],
          b = g[j * gx + i + 1],
          c = g[(j + 1) * gx + i + 1],
          d = g[(j + 1) * gx + i];
        const s = (a > 0) + (b > 0) + (c > 0) + (d > 0);
        if (s === 0 || s === 4) continue;
        const x0 = xr[0] + i * dx,
          x1 = x0 + dx,
          y0 = yr[0] + j * dy,
          y1 = y0 + dy,
          p = [];
        cross(a, b, x0, y0, x1, y0, p);
        cross(b, c, x1, y0, x1, y1, p);
        cross(d, c, x0, y1, x1, y1, p);
        cross(a, d, x0, y0, x0, y1, p);
        for (let k = 0; k + 1 < p.length; k += 2) seg.push([p[k][0], p[k][1], p[k + 1][0], p[k + 1][1]]);
      }
    return seg;
  };
  const clean = v => {
    const r = Math.round(v * 1e6) / 1e6;
    return Math.abs(v - r) < 1e-7 * Math.max(1, Math.abs(v)) ? r + 0 : v;
  };
  // curves, regions and special points of a compiled list inside xr × yr; px,py = drawing size in pixels
  C.geometry = (P, xr, yr, px = 400, py = 260, want = true) => {
    const out = [],
      span = yr[1] - yr[0],
      n = Math.max(120, Math.min(1600, Math.round(px * 1.5)));
    const inX = x => x >= xr[0] - 1e-9 && x <= xr[1] + 1e-9,
      inY = y => y >= yr[0] - span * 1e-9 && y <= yr[1] + span * 1e-9;
    let ci = 0;
    for (const it of P.items) {
      const o = { it, i: -1, name: it.label || it.src };
      if (it.err) {
        out.push(o);
        continue;
      }
      if (['y', 'x', 'rel', 'param', 'polar', 'points'].includes(it.kind) || (it.kind === 'fit' && it.f)) o.i = ci++;
      if (it.kind === 'y' || (it.kind === 'fit' && it.f))
        Object.assign(o, C.sample(it.f, xr[0], xr[1], n, span), { f: it.f });
      else if (it.kind === 'x') {
        const q = C.sample(it.f, yr[0], yr[1], n, xr[1] - xr[0]);
        o.xs = q.ys;
        o.ys = q.xs;
      } else if (it.kind === 'param' || it.kind === 'polar') {
        const a = it.span[0](),
          b = it.span[1](),
          m = Math.min(4000, Math.max(400, Math.round(((b - a) / (2 * Math.PI)) * 400))),
          k = P.deg ? Math.PI / 180 : 1;
        o.xs = [];
        o.ys = [];
        for (let i = 0; i <= m; i++) {
          const t = a + ((b - a) * i) / m,
            r = it.kind === 'polar' ? it.f(t) : 0;
          o.xs.push(it.kind === 'polar' ? r * Math.cos(t * k) : it.fx(t));
          o.ys.push(it.kind === 'polar' ? r * Math.sin(t * k) : it.fy(t));
        }
      }
      if (it.pts) o.pts = it.pts; // a fit also shows the data it was fitted to
      if (it.kind === 'rel') {
        const gx = Math.min(220, Math.max(40, Math.round(px / 3))),
          gy = Math.min(180, Math.max(30, Math.round(py / 3)));
        o.seg = it.G.flatMap(G => zeroSet(G, xr, yr, gx, gy, it.ok));
      }
      if (it.ops) {
        // region: runs of true cells per row
        const gx = Math.round(px / 2),
          gy = Math.round(py / 2),
          dx = (xr[1] - xr[0]) / gx,
          dy = span / gy;
        const sat = (x, y) =>
          (!it.ok || it.ok(x, y)) && it.G.every((G, k) => (it.ops[k][0] === '<' ? G(x, y) < 0 : G(x, y) > 0));
        o.runs = [];
        for (let j = 0; j < gy; j++) {
          const y = yr[0] + (j + 0.5) * dy;
          let s = -1;
          for (let i = 0; i <= gx; i++) {
            const on = i < gx && sat(xr[0] + (i + 0.5) * dx, y);
            if (on && s < 0) s = i;
            if (!on && s >= 0) {
              o.runs.push([xr[0] + s * dx, xr[0] + i * dx, y - dy / 2, y + dy / 2]);
              s = -1;
            }
          }
        }
      }
      out.push(o);
    }
    const poi = [];
    if (want) {
      const add = (kind, x, y, of) => {
        x = clean(x);
        y = clean(y);
        if (!inX(x) || !inY(y) || !Number.isFinite(x + y) || poi.length > 200) return;
        const ex = (xr[1] - xr[0]) * 1e-6,
          ey = span * 1e-6;
        if (!poi.some(p => p.kind === kind && Math.abs(p.x - x) < ex && Math.abs(p.y - y) < ey))
          poi.push({ kind, x, y, of });
      };
      const zeros = (f, hit) => {
        const N = 600,
          h = (xr[1] - xr[0]) / N;
        // offset grid: a root on a round number is then crossed, not landed on
        let a = xr[0] - h * 0.37,
          fa = f(a),
          b = a + h,
          fb = f(b),
          found = 0;
        for (let i = 0; i <= N && found < 60; i++) {
          const c = b + h,
            fc = f(c);
          if (Number.isFinite(fa) && Number.isFinite(fb) && fa > 0 !== fb > 0) {
            const r = bisect(f, a, b);
            if (Math.abs(f(r)) <= 1e-6 * (Math.abs(fa) + Math.abs(fb)) + 1e-12) {
              hit(r);
              found++;
            }
          } else if (
            Number.isFinite(fa + fb + fc) &&
            Math.abs(fb) <= Math.abs(fa) &&
            Math.abs(fb) <= Math.abs(fc) &&
            fb !== 0
          ) {
            const r = golden(x => Math.abs(f(x)), a, c);
            if (Math.abs(f(r)) < 1e-9 * Math.max(1e-3, Math.abs(fa) + Math.abs(fc)) + 1e-13) {
              hit(r);
              found++;
            }
          }
          a = b;
          fa = fb;
          b = c;
          fb = fc;
        }
      };
      const ex = out.filter(o => o.f),
        flat = o => {
          const v = o.ys.filter(Number.isFinite);
          return !v.length || Math.max(...v) - Math.min(...v) < 1e-12;
        };
      for (const o of ex) {
        if (inX(0)) add('y-intercept', 0, o.f(0), o.name);
        if (flat(o)) continue;
        zeros(o.f, x => add('zero', x, 0, o.name));
        const { xs, ys } = o;
        for (let i = 1; i + 1 < xs.length; i++) {
          const a = ys[i - 1],
            b = ys[i],
            c = ys[i + 1];
          if (!Number.isFinite(a + b + c)) continue;
          const mx = b >= a && b >= c && (b > a || b > c),
            mn = b <= a && b <= c && (b < a || b < c);
          if (!mx && !mn) continue;
          const x = golden(mx ? q => -o.f(q) : o.f, xs[i - 1], xs[i + 1]),
            y = o.f(x);
          // a corner of a flat stretch or a break is not a turning point
          if (
            Math.abs(x - xs[i - 1]) > 1e-9 &&
            Math.abs(x - xs[i + 1]) > 1e-9 &&
            (mx ? y > a && y > c : y < a && y < c)
          ) {
            const r = Math.round(x * 1e4) / 1e4;
            const nice =
              Math.abs(x - r) < 2e-6 * Math.max(1, Math.abs(x)) &&
              Math.abs(o.f(r) - y) < 1e-9 * Math.max(1, Math.abs(y));
            add(mx ? 'maximum' : 'minimum', nice ? r : x, nice ? o.f(r) : y, o.name);
          }
        }
      }
      for (let i = 0; i < ex.length; i++)
        for (let j = i + 1; j < ex.length; j++)
          zeros(
            x => ex[i].f(x) - ex[j].f(x),
            x => add('intersection', x, ex[i].f(x), ex[i].name + '  ∩  ' + ex[j].name)
          );
      // pairs with a relation: crossing segments, then Newton on both equations
      const segs = o => {
        if (o.seg) return o.seg;
        const s = [];
        if (o.xs)
          for (let i = 1; i < o.xs.length; i++)
            if (Number.isFinite(o.xs[i - 1] + o.ys[i - 1] + o.xs[i] + o.ys[i]))
              s.push([o.xs[i - 1], o.ys[i - 1], o.xs[i], o.ys[i]]);
        return s;
      };
      const eqn = o =>
        o.f
          ? (x, y) => y - o.f(x)
          : o.it.kind === 'x'
            ? (x, y) => x - o.it.f(y)
            : o.it.kind === 'rel'
              ? o.it.G[0]
              : null;
      const cur = out.filter(o => o.i >= 0 && !o.pts);
      for (let i = 0; i < cur.length; i++)
        for (let j = i + 1; j < cur.length; j++) {
          const p = cur[i],
            q = cur[j];
          if (p.f && q.f) continue;
          const A = segs(p),
            B = segs(q),
            Fp = eqn(p),
            Fq = eqn(q);
          if (A.length * B.length > 1.5e6) continue;
          for (const a of A)
            for (const b of B) {
              const d = (a[2] - a[0]) * (b[3] - b[1]) - (a[3] - a[1]) * (b[2] - b[0]);
              if (!d) continue;
              const u = ((b[0] - a[0]) * (b[3] - b[1]) - (b[1] - a[1]) * (b[2] - b[0])) / d,
                v = ((b[0] - a[0]) * (a[3] - a[1]) - (b[1] - a[1]) * (a[2] - a[0])) / d;
              if (u < -1e-6 || u > 1 + 1e-6 || v < -1e-6 || v > 1 + 1e-6) continue;
              let x = a[0] + u * (a[2] - a[0]),
                y = a[1] + u * (a[3] - a[1]);
              if (Fp && Fq)
                for (let k = 0; k < 12; k++) {
                  const h = 1e-6 * Math.max(1, Math.abs(x), Math.abs(y)),
                    f0 = Fp(x, y),
                    g0 = Fq(x, y),
                    fx = (Fp(x + h, y) - Fp(x - h, y)) / (2 * h),
                    fy = (Fp(x, y + h) - Fp(x, y - h)) / (2 * h),
                    gx = (Fq(x + h, y) - Fq(x - h, y)) / (2 * h),
                    gy = (Fq(x, y + h) - Fq(x, y - h)) / (2 * h),
                    D = fx * gy - fy * gx;
                  if (!D || !Number.isFinite(D)) break;
                  x -= (f0 * gy - g0 * fy) / D;
                  y -= (fx * g0 - gx * f0) / D;
                }
              add('intersection', x, y, p.name + '  ∩  ' + q.name);
            }
        }
    }
    return { curves: out, poi };
  };
  // bounds of the data in a list (points, tables, parametric and polar curves), for an automatic window
  C.bounds = P => {
    let b = null;
    const add = (x, y) => {
      if (!Number.isFinite(x + y)) return;
      b = b ? [Math.min(b[0], x), Math.max(b[1], x), Math.min(b[2], y), Math.max(b[3], y)] : [x, x, y, y];
    };
    for (const it of P.items) if (it.pts) it.pts.forEach(p => add(p[0], p[1]));
    return b;
  };
})();
