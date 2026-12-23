// EDDY equation systems: the one compiler behind ODE and map blocks. A system may hold
//   dx/dt = …  or  x' = …            rates of change, or the next value of a map
//   i, j = 1..N                      index names, so one line covers a whole list or grid: dx[i]/dt = …
//   lam[i] = beta*sum(j, C[i,j]*I[j])   intermediate values, in any order
//   C = [2, 1; 1, 3]                 tables of numbers, rows separated by ;
//   const W[i,j] = gauss()/sqrt(N)   values worked out once at the start
//   when v[i] > 1: v[i] = 0          events: checked after every step
//   S(u) = 1/(1 + exp(-u))           your own functions
// Names that are not defined inside the system are read from the model by name.
'use strict';
(() => {
  const NAME = '[A-Za-z_]\\w*',
    LHS = `(${NAME})\\s*(?:\\[([^\\]]*)\\])?`,
    MAX = 20000;
  const REDUCE = new Set(['sum', 'mean', 'prod', 'max', 'min']);
  const CONST = { PI: 'Math.PI', true: '1', false: '0', Infinity: 'Infinity', NaN: 'NaN' };

  // one statement per line or per ; but not inside brackets, where ; starts a new row
  const split = (text, also = '') => {
    const out = [];
    let cur = '',
      depth = 0;
    for (const c of String(text || '').replace(/#.*$/gm, '')) {
      if ('[('.includes(c)) depth++;
      if ('])'.includes(c)) depth = Math.max(0, depth - 1);
      if (!depth && (c === '\n' || c === ';' || also.includes(c))) {
        out.push(cur);
        cur = '';
      } else cur += c === '\n' ? ' ' : c;
    }
    return out
      .concat(cur)
      .map(s => s.trim())
      .filter(Boolean);
  };
  const re = s => new RegExp(s);
  const RANGE = re(`^(${NAME}(?:\\s*,\\s*${NAME})*)\\s*(?:=|in)\\s*1\\s*\\.\\.\\s*(.+)$`),
    RATE = re(`^d\\s*${LHS}\\s*/\\s*dt\\s*=(?!=)\\s*(.+)$`),
    NEXT = re(`^${LHS}\\s*'\\s*=(?!=)\\s*(.+)$`),
    NEXT2 = re(`^(${NAME}?)_\\{?n\\+1\\}?()\\s*=(?!=)\\s*(.+)$`),
    SET = re(`^(const\\s+)?${LHS}\\s*=(?!=)\\s*(.+)$`),
    FUNC = re(`^(${NAME})\\s*\\(\\s*(${NAME}(?:\\s*,\\s*${NAME})*)\\s*\\)\\s*=(?!=)\\s*(.+)$`),
    WHEN = re(`^when\\s+(.+?)\\s*:\\s*(.+)$`);
  const names = s =>
    s == null
      ? []
      : s
          .split(',')
          .map(q => q.trim())
          .filter(Boolean);

  // a call of one of the system's own functions is replaced by its body
  const inline = (s, own, deep = 0) => {
    if (deep > 20) throw new Error('a function cannot call itself');
    const call = new RegExp(`\\b(${[...own.keys()].join('|')})\\s*\\(`);
    let out = '',
      m;
    while ((m = call.exec(s))) {
      const from = m.index + m[0].length;
      let to = from,
        depth = 1;
      for (; to < s.length && depth; to++) depth += '(['.includes(s[to]) ? 1 : ')]'.includes(s[to]) ? -1 : 0;
      if (depth) throw new Error(`${m[1]}(…) is missing a closing bracket`);
      const f = own.get(m[1]),
        args = split(s.slice(from, to - 1), ',').map(a => inline(a, own, deep));
      if (args.length !== f.args.length)
        throw new Error(`${m[1]} takes ${f.args.length} value${f.args.length > 1 ? 's' : ''}, not ${args.length}`);
      const body = f.body.replace(/[A-Za-z_]\w*/g, x => (f.args.includes(x) ? `(${args[f.args.indexOf(x)]})` : x));
      out += s.slice(0, m.index) + `(${inline(body, own, deep + 1)})`;
      s = s.slice(to);
    }
    return out + s;
  };

  const parse = text => {
    const L = { ranges: [], eqs: [], sets: [], events: [] },
      own = new Map();
    for (const line of split(text)) {
      let m;
      if ((m = line.match(FUNC))) {
        if (E.RESERVED.has(m[1])) throw new Error(`${m[1]} is built in: give your function another name`);
        own.set(m[1], { args: names(m[2]), body: m[3] });
      } else if ((m = line.match(WHEN)))
        L.events.push({
          cond: m[1],
          acts: split(m[2], ',').map(a => {
            const q = a.match(SET);
            if (!q || q[1]) throw new Error('an event sets values: when x > 1: x = 0');
            return { v: q[2], ix: names(q[3]), expr: q[4] };
          })
        });
      else if ((m = line.match(RANGE))) for (const v of names(m[1])) L.ranges.push({ v, n: m[2] });
      else if ((m = line.match(RATE) || line.match(NEXT)))
        L.eqs.push({ v: m[1], ix: names(m[2]), expr: m[3], src: line });
      else if ((m = line.match(NEXT2))) L.eqs.push({ v: m[1], ix: [], expr: m[3], src: line });
      else if ((m = line.match(SET)))
        L.sets.push({ v: m[2], ix: names(m[3]), expr: m[4], fixed: !!m[1] || /^\[/.test(m[4]), src: line });
      else throw new Error('cannot read: ' + line);
    }
    if (own.size) {
      const all = q => (q.expr = inline(q.expr, own));
      L.eqs.forEach(all);
      L.sets.forEach(all);
      for (const e of L.events) {
        e.cond = inline(e.cond, own);
        e.acts.forEach(all);
      }
    }
    if (!L.eqs.length) throw new Error("no equations: write dx/dt = … (or x' = … in a map)");
    return L;
  };

  // helpers the generated code calls
  const F = {
    sum: (n, f) => {
      let s = 0;
      for (let i = 1; i <= n; i++) s += f(i);
      return s;
    },
    mean: (n, f) => F.sum(n, f) / n,
    prod: (n, f) => {
      let s = 1;
      for (let i = 1; i <= n; i++) s *= f(i);
      return s;
    },
    max: (n, f) => {
      let s = -Infinity;
      for (let i = 1; i <= n; i++) s = Math.max(s, f(i));
      return s;
    },
    min: (n, f) => -F.max(n, i => -f(i)),
    ix: (k, n, nm) => {
      if (!(k >= 1 && k <= n && Number.isInteger(k)))
        throw new Error(`${nm}[${k}] is outside 1..${n}: use ${nm}[wrap(…)] to go round, or a condition at the edge`);
      return k - 1;
    },
    wrap: (k, n) => (((Math.round(k) - 1) % n) + n) % n | 0
  };

  // white noise: one draw per place in the equations and per step, held still across the stages of a step
  // and scaled by 1/√dt, so the spread of the result does not depend on the step size
  const wn = (E.wn = { buf: [], k: 0, h: 0 });
  wn.begin = h => {
    wn.buf = [];
    wn.k = 0;
    wn.h = h;
  };
  wn.next = () => {
    if (!(wn.h > 0)) return 0;
    if (wn.k >= wn.buf.length) {
      let u = 0;
      while (!u) u = E.rand();
      wn.buf.push(Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * E.rand()));
    }
    return wn.buf[wn.k++] / Math.sqrt(wn.h);
  };

  E.sys = (text, params) => {
    const L = parse(text),
      P0 = params.map(p => p.v),
      pix = new Map(params.map((p, i) => [p.name, i])),
      size = new Map(), // index name -> length
      sym = new Map(), // state / set name -> { kind, dims, … }
      statics = new Set(), // parameters whose change needs a rebuild
      ext = new Set();
    const dup = v => {
      if (sym.has(v) || size.has(v)) throw new Error(`${v} has two equations`);
      if (pix.has(v)) throw new Error(`${v} is a parameter and has an equation`);
    };
    // sizes come from numbers and parameters only
    for (const r of L.ranges) {
      const ids = E.idents(r.n);
      ids.forEach(q => pix.has(q) && statics.add(q));
      const n = E.mkfn(
        params.map(p => p.name),
        `return (${E.prep(r.n)});`
      )(...P0);
      if (!(n >= 1 && n <= 2000) || !Number.isInteger(n))
        throw new Error(`${r.v} = 1..${r.n}: the end must be 1 to 2000`);
      dup(r.v);
      size.set(r.v, n);
    }
    const dimsOf = (v, ix) => {
      if (ix.length > 2) throw new Error(`${v}: at most two indexes`);
      return ix.map(i => {
        if (!size.has(i)) throw new Error(`${v}[${i}]: say how long the list is with a line like ${i} = 1..10`);
        return size.get(i);
      });
    };
    let off = 0;
    for (const e of L.eqs) {
      dup(e.v);
      const dims = dimsOf(e.v, e.ix),
        n = dims.reduce((a, b) => a * b, 1);
      sym.set(e.v, { kind: 'state', dims, off, n });
      e.off = off;
      off += n;
    }
    if (off > MAX) throw new Error(`${off} equations is too many: at most ${MAX}`);
    for (const s of L.sets) {
      dup(s.v);
      if (/^\[/.test(s.expr)) {
        const rows = s.expr
          .replace(/^\[|\]$/g, '')
          .split(';')
          .map(r => r.split(',').map(c => c.trim()));
        if (rows.some(r => r.length !== rows[0].length))
          throw new Error(`${s.v}: every row needs ${rows[0].length} values`);
        s.table = rows.flat();
        sym.set(s.v, {
          kind: 'const',
          dims: rows.length > 1 ? [rows.length, rows[0].length] : [rows[0].length],
          set: s
        });
      } else sym.set(s.v, { kind: s.fixed ? 'const' : 'aux', dims: dimsOf(s.v, s.ix), set: s });
      const q = sym.get(s.v);
      q.n = q.dims.reduce((a, b) => a * b, 1);
      if (q.n > 4e6) throw new Error(`${s.v} has ${q.n} values: too large`);
    }

    // ---------- expression -> JS; loc = index names in scope; deps collects what is read ----------
    const gen = (ast, loc, deps, free) => {
      const place = (nm, q, xs) => {
        if (xs.length !== q.dims.length)
          throw new Error(
            q.dims.length
              ? `${nm} is a ${q.dims.length > 1 ? 'grid: write ' + nm + '[i,j]' : `list: write ${nm}[i] or sum(${nm})`}`
              : `${nm} is a single number, not a list`
          );
        const at = xs.map((x, k) => {
          const d = q.dims[k];
          if (x.k === 'id' && loc.has(x.v) && size.get(x.v) <= d) return `(i_${x.v}-1)`;
          if (x.k === 'call' && x.f === 'wrap' && x.args.length === 1) return `$F.wrap(${g(x.args[0])},${d})`;
          return `$F.ix(${g(x)},${d},"${nm}")`;
        });
        const i = !at.length ? '0' : at.length === 1 ? at[0] : `${at[0]}*${q.dims[1]}+${at[1]}`;
        return ref(nm, q, i);
      };
      const ref = (nm, q, i) => {
        deps.add(nm);
        if (q.kind === 'state') return `$S[${q.off}+${i}]`;
        if (q.kind === 'const') return `$K.${nm}[${i}]`;
        return q.dims.length ? `$A.${nm}[${i}]` : `a_${nm}`;
      };
      const g = n => {
        switch (n.k) {
          case 'num':
            return String(n.v);
          case 'id': {
            if (loc.has(n.v)) return 'i_' + n.v;
            if (size.has(n.v)) {
              if (!free) throw new Error(`${n.v} is an index: use it in the line's left side or in sum(${n.v}, …)`);
              free.add(n.v);
              return 'i_' + n.v;
            }
            if (sym.has(n.v)) return place(n.v, sym.get(n.v), []);
            if (pix.has(n.v)) {
              deps.add('=' + n.v);
              return `$P[${pix.get(n.v)}]`;
            }
            if (n.v in CONST) return CONST[n.v];
            if (n.v === 't' || n.v === 'time') return 't';
            if (n.v === 'dt') return 'dt';
            ext.add(n.v);
            deps.add('@' + n.v);
            return `$X.${n.v}`;
          }
          case 'un':
            return `(${n.op}${g(n.a)})`;
          case 'bin':
            return n.op === '^' ? `((${g(n.l)})**${g(n.r)})` : `(${g(n.l)}${n.op}${g(n.r)})`;
          case '?':
            return `(${g(n.c)}?${g(n.a)}:${g(n.b)})`;
          case 'ixs': {
            if (n.a.k !== 'id' || !sym.has(n.a.v)) throw new Error(`${n.a.v || 'that'}[…] is not a list defined here`);
            // an index name used without a loop around it belongs to the statement (events)
            if (free) for (const x of n.xs) collect(x, free, loc);
            return place(n.a.v, sym.get(n.a.v), n.xs);
          }
          case 'call': {
            const a0 = n.args[0];
            if (REDUCE.has(n.f) && a0 && a0.k === 'id' && size.has(a0.v)) {
              if (n.args.length !== 2) throw new Error(`write ${n.f}(${a0.v}, expression)`);
              const inner = new Set(loc).add(a0.v);
              return `$F.${n.f}(${size.get(a0.v)},i_${a0.v}=>${gen(n.args[1], inner, deps, free)})`;
            }
            if (REDUCE.has(n.f) && n.args.length === 1 && a0.k === 'id' && sym.get(a0.v)?.dims.length) {
              const q = sym.get(a0.v);
              return `$F.${n.f}(${q.n},$i=>${ref(a0.v, q, '($i-1)')})`;
            }
            if (n.f === 'sum' || n.f === 'mean' || n.f === 'prod')
              throw new Error(`write ${n.f}(j, …) with an index such as j = 1..10, or ${n.f}(x) over a list x`);
            if (n.f === 'wrap') throw new Error('wrap() belongs inside brackets: x[wrap(i+1)]');
            if (!E.CALLABLE.has(n.f)) throw new Error(`unknown function ${n.f}()`);
            return `${n.f}(${n.args.map(g).join(',')})`;
          }
          default:
            throw new Error('not allowed in an equation');
        }
      };
      return g(ast);
    };
    const collect = (x, free, loc) => {
      for (const v of E.astNames(x).ids) if (size.has(v) && !loc.has(v)) free.add(v);
    };
    const read = s => E.parse(s, 'sys');
    const loops = (ix, body) =>
      ix.reduceRight((b, i) => `for(let i_${i}=1;i_${i}<=${size.get(i)};i_${i}++){${b}}`, body);
    const slot = (q, ix) =>
      !ix.length ? '0' : ix.length === 1 ? `i_${ix[0]}-1` : `(i_${ix[0]}-1)*${q.dims[1]}+i_${ix[1]}-1`;
    const args = ['$S', '$P', 't', 'dt', '$X', '$K', '$A', '$F'];

    // ---------- values fixed at the start, then intermediate values, each after what it reads ----------
    const order = [],
      state = {},
      code = {};
    const visit = v => {
      if (state[v] === 2) return;
      if (state[v] === 1) throw new Error(`${v} depends on itself through intermediate lines`);
      state[v] = 1;
      const q = sym.get(v),
        s = q.set,
        deps = new Set(),
        loc = new Set(s.ix);
      let js;
      if (s.table) {
        js = `$K.${v}=[${s.table.map(c => (c === '' ? 'NaN' : gen(read(c), loc, deps)))}];`;
      } else {
        const e = gen(read(s.expr), loc, deps);
        js =
          q.kind === 'const'
            ? `$K.${v}=new Float64Array(${q.n});${loops(s.ix, `$K.${v}[${slot(q, s.ix)}]=${e};`)}`
            : s.ix.length
              ? loops(s.ix, `$A.${v}[${slot(q, s.ix)}]=${e};`)
              : `const a_${v}=${e};`;
      }
      q.pure = true;
      for (const d of deps) {
        if (d[0] === '=') {
          if (q.kind === 'const') statics.add(d.slice(1));
          continue;
        }
        if (d[0] === '@') {
          if (q.kind === 'const')
            throw new Error(`const ${v} is worked out before the model runs, so it cannot read ${d.slice(1)}`);
          q.pure = false;
          continue;
        }
        const r = sym.get(d);
        if (q.kind === 'const' && r.kind !== 'const')
          throw new Error(`const ${v} cannot read ${d}, which changes over time`);
        if (r.kind !== 'state') {
          visit(d);
          if (!r.pure) q.pure = false;
        }
      }
      code[v] = js;
      state[v] = 2;
      order.push(v);
    };
    for (const s of L.sets) visit(s.v);
    const K = {},
      A = {};
    for (const [v, q] of sym) if (q.kind === 'aux' && q.dims.length) A[v] = new Float64Array(q.n);
    const fixed = order.filter(v => sym.get(v).kind === 'const'),
      aux = order.filter(v => sym.get(v).kind === 'aux');
    if (fixed.length) {
      // the same draw every time: random tables depend on the document's seed, not on what ran before
      const rs = E.rngState();
      E.seedRng(E.docSeed ? E.docSeed() + 104729 : 1);
      try {
        E.mkfn(args, fixed.map(v => code[v]).join(''))([], P0, 0, 0, {}, K, A, F);
      } finally {
        E.rngState(rs);
      }
    }
    const pre = aux.map(v => code[v]).join('');

    // ---------- the vector field ----------
    const body = L.eqs
      .map(e => {
        const q = sym.get(e.v);
        return loops(e.ix, `$O[${q.off}+${slot(q, e.ix)}]=${gen(read(e.expr), new Set(e.ix), new Set())};`);
      })
      .join('');
    const fn = E.mkfn(args, `const $O=new Array(${off});${pre}${body}return $O;`);
    // ---------- events ----------
    const acts = L.events.map(ev => {
      const free = new Set(),
        none = new Set();
      gen(read(ev.cond), none, new Set(), free);
      for (const a of ev.acts) {
        if (sym.get(a.v)?.kind !== 'state')
          throw new Error(`an event can only set a value that has its own dx/dt: ${a.v}`);
        a.ast = a.ix.map(read);
        a.ast.forEach(x => collect(x, free, none));
        gen(read(a.expr), none, new Set(), free);
      }
      const ix = [...free],
        loc = new Set(ix);
      return loops(
        ix,
        `if(${gen(read(ev.cond), loc, new Set())}){$hit++;${ev.acts
          .map(a => {
            const to = gen(
              { k: a.ast.length ? 'ixs' : 'id', a: { k: 'id', v: a.v }, v: a.v, xs: a.ast },
              loc,
              new Set()
            );
            return `${to}=${gen(read(a.expr), loc, new Set())};`;
          })
          .join('')}}`
      );
    });
    const post = acts.length ? E.mkfn(args, `let $hit=0;${pre}${acts.join('')}return $hit;`) : null;
    const seen = aux.filter(v => !sym.get(v).dims.length),
      look = seen.length ? E.mkfn(args, `${pre}return [${seen.map(v => 'a_' + v)}];`) : null;

    // ---------- starting values: x = 1, v[i] = random(), w = [1, 2, 3], v[2] = 5 ----------
    const start = (text, P = P0, X = {}) => {
      const x = new Array(off).fill(0);
      for (const e of L.eqs) if (!e.ix.length) x[e.off] = 0.1; // off any fixed point at zero
      const rs = E.rngState();
      E.seedRng(E.docSeed ? E.docSeed() + 15485863 : 1);
      try {
        for (const line of split(text, ',')) {
          const m = line.match(SET),
            q = m && sym.get(m[2]);
          if (!m) throw new Error('starting values: write name = value, not ' + line);
          if (!q || q.kind !== 'state') continue;
          const ix = names(m[3]);
          if (/^\[/.test(m[4])) {
            const vs = m[4]
              .replace(/^\[|\]$/g, '')
              .split(/[,;]/)
              .map(E.evalConst);
            if (vs.length !== q.n) throw new Error(`${m[2]} needs ${q.n} starting values, not ${vs.length}`);
            vs.forEach((v, k) => (x[q.off + k] = v));
            continue;
          }
          const free = new Set(),
            none = new Set(),
            ast = ix.map(read);
          ast.forEach(a => collect(a, free, none));
          if (!ix.length && q.dims.length) {
            const f = E.mkfn(args, `for(let $i=0;$i<${q.n};$i++)$S[${q.off}+$i]=${gen(read(m[4]), none, new Set())};`);
            f(x, P, 0, 0, X, K, A, F);
            continue;
          }
          const loc = free,
            to = gen({ k: ix.length ? 'ixs' : 'id', a: { k: 'id', v: m[2] }, v: m[2], xs: ast }, loc, new Set());
          E.mkfn(args, loops([...free], `${to}=${gen(read(m[4]), loc, new Set())};`))(x, P, 0, 0, X, K, A, F);
        }
      } finally {
        E.rngState(rs);
      }
      return x.map(v => (Number.isFinite(v) ? v : 0.1));
    };

    const arrays = L.eqs.map(e => ({ v: e.v, ...sym.get(e.v) })),
      vars = arrays.flatMap(q =>
        !q.dims.length
          ? [q.v]
          : Array.from({ length: q.n }, (_, k) =>
              q.dims.length === 1 ? `${q.v}_${k + 1}` : `${q.v}_${((k / q.dims[1]) | 0) + 1}_${(k % q.dims[1]) + 1}`
            )
      );
    // what the rest of the model may read by name: each value, the mean of a list, and intermediate
    // values that do not themselves depend on the model (index into look())
    const named = new Map();
    let at = 0;
    for (const q of arrays) {
      for (let k = 0; k < q.n; k++, at++) named.set(vars[at], { i: at });
      if (q.dims.length) named.set('mean_' + q.v, { mean: [q.off, q.n] });
    }
    seen.forEach((v, i) => named.set(v, { look: i, late: !sym.get(v).pure }));
    return {
      lines: L.eqs.concat(
        L.sets,
        L.events.map(e => ({ src: 'when ' + e.cond + ': …' }))
      ),
      vars,
      arrays,
      n: off,
      vector: arrays.some(q => q.dims.length),
      get ext() {
        return [...ext];
      },
      named,
      noisy: L.eqs.concat(L.sets.filter(s => !s.fixed)).some(e => /\b(gauss|random|noise)\s*\(/.test(e.expr)),
      statics,
      tables: K,
      aux: seen,
      pure: seen.filter(v => sym.get(v).pure),
      f: (x, P, t, h = 0, X = {}) => {
        wn.k = 0;
        return fn(x, P, t, h, X, K, A, F);
      },
      // f inside a larger system: the noise places follow on from those already used in this stage
      part: (x, P, t, h, X) => fn(x, P, t, h, X, K, A, F),
      post:
        post &&
        ((x, P, t, h = 0, X = {}) => {
          const y = x.slice();
          return post(y, P, t, h, X, K, A, F) ? y : x;
        }),
      look: look ? (x, P, t, h = 0, X = {}) => look(x, P, t, h, X, K, A, F) : () => [],
      start
    };
  };

  // ---------- stiff solver: Rosenbrock (2,3) of Shampine and Reichelt, with its own step control ----------
  // Advances x from t to t + H in as many inner steps as the error allows; mem.h remembers the step size.
  const lu = A => {
    const n = A.length,
      p = Array.from({ length: n }, (_, i) => i);
    for (let c = 0; c < n; c++) {
      let m = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[m][c])) m = r;
      if (!(Math.abs(A[m][c]) > 0)) return null;
      [A[c], A[m]] = [A[m], A[c]];
      [p[c], p[m]] = [p[m], p[c]];
      for (let r = c + 1; r < n; r++) {
        const k = (A[r][c] /= A[c][c]);
        if (k) for (let j = c + 1; j < n; j++) A[r][j] -= k * A[c][j];
      }
    }
    return b => {
      const x = p.map(i => b[i]);
      for (let i = 1; i < n; i++) for (let j = 0; j < i; j++) x[i] -= A[i][j] * x[j];
      for (let i = n - 1; i >= 0; i--) {
        for (let j = i + 1; j < n; j++) x[i] -= A[i][j] * x[j];
        x[i] /= A[i][i];
      }
      return x;
    };
  };
  const D = 1 / (2 + Math.SQRT2),
    E32 = 6 + Math.SQRT2;
  E.stiff = (f, x, P, t, H, mem = {}, rtol = 1e-5, atol = 1e-9) => {
    const n = x.length,
      end = t + H;
    if (n > 400)
      throw new Error(`the stiff method handles up to 400 values, and this system has ${n}: use rk4 with a small dt`);
    let h = Math.min(mem.h || H / 100, H),
      f0 = f(x, P, t);
    for (let tries = 0; end - t > 1e-12 * Math.max(1, Math.abs(end)); tries++) {
      if (tries > 5000) return x.map(() => NaN);
      h = Math.min(h, end - t);
      // slopes with respect to each value and to time, by small differences scaled to the value
      const J = Array.from({ length: n }, () => new Array(n));
      for (let j = 0; j < n; j++) {
        const y = x.slice(),
          d = 1e-7 * Math.max(Math.abs(x[j]), 1e-5);
        y[j] += d;
        const f1 = f(y, P, t);
        for (let i = 0; i < n; i++) J[i][j] = (f1[i] - f0[i]) / d;
      }
      const dt = 1e-7 * Math.max(Math.abs(t), h),
        T = f(x, P, t + dt).map((v, i) => (v - f0[i]) / dt);
      for (;;) {
        const solve = lu(J.map((r, i) => r.map((v, j) => (i === j ? 1 : 0) - h * D * v)));
        if (!solve) h /= 4;
        else {
          const k1 = solve(f0.map((v, i) => v + h * D * T[i])),
            f1 = f(
              x.map((v, i) => v + (h * k1[i]) / 2),
              P,
              t + h / 2
            ),
            k2 = solve(f1.map((v, i) => v - k1[i])).map((v, i) => v + k1[i]),
            y = x.map((v, i) => v + h * k2[i]),
            f2 = f(y, P, t + h),
            k3 = solve(f2.map((v, i) => v - E32 * (k2[i] - f1[i]) - 2 * (k1[i] - f0[i]) + h * D * T[i]));
          let err = 0;
          for (let i = 0; i < n; i++) {
            const e =
              Math.abs((h / 6) * (k1[i] - 2 * k2[i] + k3[i])) /
              (atol + rtol * Math.max(Math.abs(x[i]), Math.abs(y[i])));
            err = Number.isFinite(e) ? Math.max(err, e) : Infinity;
          }
          const grow = Math.min(5, Math.max(0.1, 0.8 * Math.cbrt(1 / Math.max(err, 1e-9))));
          if (err <= 1) {
            t += h;
            x = y;
            f0 = f2;
            h *= grow;
            break;
          }
          h *= grow;
        }
        if (!(h > 1e-15 * Math.max(1, Math.abs(t)))) return x.map(() => NaN);
      }
    }
    mem.h = h;
    return x;
  };
  // one step of a system by the document's method
  E.advance = (f, x, P, t, h, mem) => {
    const m = E.doc.sim.method;
    return m === 'stiff' ? E.stiff(f, x, P, t, h, mem) : m === 'euler' ? E.euler(f, x, P, t, h) : E.rk4(f, x, P, t, h);
  };
})();
