// EDDY import: Vensim (.mdl) and XMILE / Stella (.stmx, .itmx, .xmile) models become EDDY documents.
// Both readers build one neutral list of variables; one writer turns that into nodes. Whatever cannot be carried
// over is listed in `notes` and written on the canvas, and the element that needs it shows an error: a model is
// never silently simplified. No DOM is used, so the MCP server reads the same files.
'use strict';
(() => {
  const I = (E.imp = {});
  const MAX = 1500; // elements after arrays are written out
  const norm = s =>
    String(s ?? '')
      .trim()
      .replace(/^"([\s\S]*)"$/, '$1')
      .replace(/\\n|[_\s\u00a0]+/g, ' ')
      .replace(/\\(.)/g, '$1')
      .replace(/ +/g, ' ')
      .trim()
      .toLowerCase();

  // ---------- a small XML reader: {n: tag, a: attributes, c: children, t: text} ----------
  const ENT = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
  const unent = s =>
    s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, e) =>
      e[0] === '#' ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e] ?? m)
    );
  const xml = src => {
    const root = { n: '', a: {}, c: [], t: '' },
      st = [root];
    const re =
      /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<[?!][^>]*>|<\/([^\s>]+)\s*>|<([^\s/>]+)((?:\s+[^\s=>/]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
    for (let m; (m = re.exec(src)); ) {
      const top = st[st.length - 1];
      if (m[1] != null) top.t += m[1];
      else if (m[2]) {
        if (st.length < 2 || top.n !== m[2]) throw new Error(`the XML is broken near </${m[2]}>`);
        st.pop();
      } else if (m[3]) {
        const e = { n: m[3], a: {}, c: [], t: '' };
        for (const q of m[4].matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) e.a[q[1]] = unent(q[2] ?? q[3]);
        top.c.push(e);
        if (!m[5]) st.push(e);
      } else if (m[6]) top.t += unent(m[6]);
    }
    if (st.length > 1) throw new Error(`the XML ends inside <${st[st.length - 1].n}>`);
    return root;
  };
  const kid = (e, n) => e && e.c.find(q => q.n === n),
    kids = (e, n) => (e ? e.c.filter(q => q.n === n) : []),
    txt = (e, n) => (kid(e, n) ? kid(e, n).t.trim() : '');

  // ---------- equations of both languages -> one tree ----------
  // ids carry .v (normalised name) and .subs; calls carry .f (normalised) and .args
  const NAME_V = /[A-Za-z_$\u0080-\uffff](?:[\w$'\u0080-\uffff]|[ \t\r\n]+(?=[\w$'\u0080-\uffff]))*/y,
    NAME_X = /[A-Za-z_$\u0080-\uffff][\w$.\u0080-\uffff]*/y,
    NUM = /(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/y;
  const lex = (s, vensim) => {
    const out = [];
    let i = 0;
    const at = re => ((re.lastIndex = i), re.exec(s));
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) {
        i++;
        continue;
      }
      if (c === '{') {
        const j = s.indexOf('}', i);
        i = j < 0 ? s.length : j + 1;
        continue;
      }
      let m;
      if (c === "'" && s.indexOf("'", i + 1) > 0) throw new Error('it reads data from another file');
      if (c === '"') {
        m = /"((?:[^"\\]|\\[\s\S])*)"/y;
        m = at(m);
        if (!m) throw new Error('a quoted name is not closed');
        out.push({ k: 'id', v: norm(m[0]) });
      } else if ((m = at(NUM))) out.push({ k: 'num', v: +m[0] });
      else if ((m = at(vensim ? /:(AND|OR|NOT|NA):/iy : /(AND|OR|NOT|MOD|IF|THEN|ELSE)\b/iy)))
        out.push(m[1].toUpperCase() === 'NA' ? { k: 'num', v: NaN } : { k: 'op', v: m[1].toUpperCase() });
      else if ((m = at(vensim ? NAME_V : NAME_X))) out.push({ k: 'id', v: norm(m[0]) });
      else if ((m = at(/<=|>=|<>|\/\/|[-+*/^<>=(),[\]!:;%]/y))) out.push({ k: 'op', v: m[0] });
      else throw new Error(`unexpected "${c}"`);
      i += m[0].length;
    }
    return out;
  };
  const BIN = {
    OR: 1,
    AND: 2,
    '=': 4,
    '<>': 4,
    '<': 4,
    '>': 4,
    '<=': 4,
    '>=': 4,
    '+': 5,
    '-': 5,
    '*': 6,
    '/': 6,
    '//': 6,
    MOD: 5.5,
    '%': 5.5
  };
  const parse = (src, vensim) => {
    const T = lex(src, vensim);
    let p = 0;
    const is = v => T[p] && T[p].k === 'op' && T[p].v === v;
    const eat = v => {
      if (!is(v)) throw new Error(T[p] ? `expected "${v}" before "${T[p].v}"` : `expected "${v}" at the end`);
      p++;
    };
    const list = end => {
      const a = [];
      if (!is(end)) {
        do a.push(expr(0));
        while (is(',') && ++p);
      }
      eat(end);
      return a;
    };
    const subs = () => {
      const a = [];
      do {
        if (is('*') && T[p + 1] && T[p + 1].k === 'op' && /^[\],]$/.test(T[p + 1].v)) {
          p++;
          a.push({ all: true });
        } else {
          const e = expr(0);
          if (is(':')) {
            p++;
            a.push({ from: e, to: expr(0) });
          } else if (is('!')) {
            p++;
            a.push({ all: true, dim: e.v });
          } else a.push(e);
        }
      } while (is(',') && ++p);
      eat(']');
      return a;
    };
    const prim = () => {
      const t = T[p++];
      if (!t) throw new Error('the equation ends too early');
      if (t.k === 'num') return t;
      if (t.k === 'id') {
        const e = { k: 'id', v: t.v };
        if (is('[')) {
          p++;
          e.subs = subs();
        }
        if (is('(')) {
          p++;
          return { k: 'call', f: t.v, subs: e.subs, args: list(')') };
        }
        return e;
      }
      if (t.v === '(') {
        const e = expr(0);
        eat(')');
        return e;
      }
      if (t.v === 'IF') {
        const c = expr(0);
        eat('THEN');
        const a = expr(0);
        eat('ELSE');
        return { k: '?', c, a, b: expr(0) };
      }
      throw new Error(`unexpected "${t.v}"`);
    };
    const unary = () => {
      if (is('-') || is('+')) return { k: 'un', op: T[p++].v, a: unary() };
      if (is('NOT')) {
        p++;
        return { k: 'un', op: '!', a: vensim ? expr(3) : unary() }; // Stella binds NOT to the next value only
      }
      const b = prim();
      if (is('^')) {
        p++;
        return { k: 'bin', op: '^', l: b, r: unary() };
      }
      return b;
    };
    const expr = min => {
      let l = unary();
      for (;;) {
        const t = T[p],
          q = t && t.k === 'op' && BIN[t.v];
        if (!q || q < min) return l;
        p++;
        l = { k: 'bin', op: t.v === '%' ? 'MOD' : t.v, l, r: expr(q + 0.25) };
      }
    };
    const e = expr(0);
    if (p < T.length) throw new Error(`unexpected "${T[p].v}"`);
    return e;
  };

  // ---------- Vensim .mdl ----------
  const pairs = s =>
    [...s.replace(/\[[\s\S]*?\]\s*,?/, '').matchAll(/\(\s*([-+\d.eE]+)\s*,\s*([-+\d.eE]+)\s*\)/g)].map(m => [
      +m[1],
      +m[2]
    ]);
  const vTable = s => {
    const q = pairs(s);
    if (q.length) return q;
    const v = (s.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) || []).map(Number),
      n = v.length >> 1;
    return v.slice(0, n).map((x, i) => [x, v[n + i]]); // x1..xn, y1..yn
  };
  const csvCells = s => (s.match(/"(?:[^"\\]|\\.)*"|[^,]+|(?<=,)(?=,)/g) || []).map(q => q.trim());
  const readVensim = src => {
    src = src.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
    const M = { vars: new Map(), dims: {}, maps: {}, notes: [], sim: {}, vensim: true, from: 'Vensim' };
    const cut = src.search(/^\\\\\\---/m),
      sketch = cut < 0 ? '' : src.slice(cut);
    let body = (cut < 0 ? src : src.slice(0, cut)).replace(/^\s*\{UTF-8\}/, '').replace(/\\\n\s*/g, ' ');
    const macros = [...body.matchAll(/:MACRO:\s*([^(\n]+)[\s\S]*?:END OF MACRO:/g)].map(m => m[1].trim());
    if (macros.length) {
      M.notes.push(`Macros are not supported: ${macros.join(', ')}. Elements that call them show an error.`);
      body = body.replace(/:MACRO:[\s\S]*?:END OF MACRO:/g, '');
    }
    const later = [];
    for (const entry of body.split('|')) {
      const [eq0, units = '', ...rest] = entry.split('~'),
        eq = eq0.replace(/^\s*\*{3,}[\s\S]*$/, '').trim();
      if (!eq) continue;
      const doc = rest.join('~').replace(/\s+/g, ' ').trim();
      let m = eq.match(/^("(?:[^"\\]|\\.)*"|[^=:([\]]+?)\s*:\s*(?![=\w]*:)([\s\S]*)$/);
      if (m && !/^\s*=/.test(m[2])) {
        // subscript range: Dim: a, b, (c1-c5) -> OtherDim
        const [els, map] = m[2].split('->'),
          k = norm(m[1]);
        M.dims[k] = els.split(',').flatMap(q => {
          const r = q.trim().match(/^\(\s*(.*?)(\d+)\s*-\s*\1(\d+)\s*\)$/);
          return r ? Array.from({ length: +r[3] - +r[2] + 1 }, (_, i) => norm(r[1] + (+r[2] + i))) : [norm(q)];
        });
        if (map) M.maps[k] = map.split(',').map(q => norm(q.replace(/[()]/g, '').split(':')[0]));
        continue;
      }
      m = eq.match(
        /^("(?:[^"\\]|\\.)*"|[^=:([\]]+?)\s*(?:\[([^\]]*)\])?\s*(:EXCEPT:\s*(?:\[[^\]]*\]\s*,?\s*)+)?\s*(:=|==|=|\(|$)([\s\S]*)$/
      );
      if (!m) {
        M.notes.push('Skipped, not understood: ' + eq.slice(0, 80));
        continue;
      }
      const name = m[1].trim().replace(/^"|"$/g, '').replace(/\s+/g, ' '),
        key = norm(name),
        rng = units.match(/\[([^\]]*)\]\s*$/),
        op = m[4];
      let rhs = m[5].trim(),
        v = M.vars.get(key);
      if (!v) {
        v = { name, key, kind: 'aux', eqs: [], unit: units.replace(/\[[^\]]*\]\s*$/, '').trim(), doc };
        M.vars.set(key, v);
      }
      if (rng) v.range = rng[1].split(',').map(q => (q.trim() && q.trim() !== '?' ? +q : NaN));
      if (doc) v.doc = doc;
      const q = {
        subs: m[2] ? m[2].split(',').map(norm) : [],
        not: m[3] ? [...m[3].matchAll(/\[([^\]]*)\]/g)].map(x => x[1].split(',').map(norm)) : []
      };
      if (op === '(') {
        v.kind = 'table';
        q.pts = vTable(rhs.replace(/\)\s*$/, ''));
      } else if (!op || op === ':=') q.data = true;
      else {
        let w = rhs.match(/^INTEG\s*\(([\s\S]*)\)$/i);
        if (w) {
          v.kind = 'stock';
          const a = splitArgs(w[1]);
          q.rate = a[0];
          q.text = a[1] || '0';
        } else if ((w = rhs.match(/^WITH\s+LOOKUP\s*\(([\s\S]*)\)$/i))) {
          const a = splitArgs(w[1]);
          q.text = a[0];
          q.pts = vTable(
            a
              .slice(1)
              .join(',')
              .trim()
              .replace(/^\(|\)$/g, '')
          );
        } else if (/^(TABBED ARRAY\s*\()?[\s\d.,;eE+-]+\)?$/i.test(rhs) && /[,;]|TABBED/i.test(rhs) && q.subs.length)
          q.values = rhs
            .replace(/^TABBED ARRAY\s*\(|\)$/gi, '')
            .split(/[\s,;]+/)
            .filter(Boolean)
            .map(Number);
        else q.text = rhs;
      }
      v.eqs.push(q);
      if (/^(initial time|final time|time step|saveper)$/.test(key)) later.push(v);
    }
    // the four control variables set the run, the rest of the model may still name them
    const num = k => {
      const v = M.vars.get(k);
      const x = v && v.eqs[0] && v.eqs[0].text != null ? E.evalConst(v.eqs[0].text) : NaN;
      if (v && k !== 'saveper' && !Number.isFinite(x))
        M.notes.push(
          `${v.name} is set by an equation (${v.eqs[0] && v.eqs[0].text}): set it by hand in the run settings.`
        );
      return x;
    };
    M.sim = { t0: num('initial time') || 0, t1: num('final time'), dt: num('time step'), method: 'euler' };
    later.forEach(v => M.vars.delete(v.key));
    const integ = sketch.match(/^15:\s*\d+,\d+,\d+,(\d)/m);
    if (integ && /^[15]$/.test(integ[1])) M.sim.method = 'rk4';
    // sketch: positions of variables, views side by side
    let off = 0,
      right = 0,
      left = 0;
    for (const l of sketch.split('\n')) {
      if (l[0] === '*') {
        off = right + (right ? 160 : 0);
        left = null;
      }
      if (!/^10,\d+,/.test(l)) continue;
      const c = csvCells(l),
        v = M.vars.get(norm(c[2])),
        x = +c[3],
        y = +c[4];
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      if (left === null) left = off - Math.min(0, x);
      right = Math.max(right, off + x);
      if (v && (!v.pos || (v.ghost && +c[8] & 1))) {
        v.pos = [off + x, y];
        v.ghost = !(+c[8] & 1);
      }
    }
    return M;
  };
  const splitArgs = s => {
    const out = [''];
    let d = 0,
      q = false;
    for (const c of s) {
      if (c === '"') q = !q;
      if (!q && (c === '(' || c === '[')) d++;
      if (!q && (c === ')' || c === ']')) d--;
      if (c === ',' && !d && !q) out.push('');
      else out[out.length - 1] += c;
    }
    return out.map(x => x.trim());
  };

  // ---------- XMILE / Stella ----------
  const readXmile = src => {
    const top = kid(xml(src), 'xmile');
    if (!top) throw new Error('not an XMILE file (no <xmile> element)');
    const M = { vars: new Map(), dims: {}, maps: {}, notes: [], sim: {}, from: 'XMILE' };
    const hd = kid(top, 'header');
    M.title = txt(hd, 'name');
    if (/stella|ithink/i.test(txt(hd, 'product'))) M.from = 'Stella';
    const sp = kid(top, 'sim_specs');
    if (sp) {
      const d = kid(sp, 'dt'),
        dv = d ? +d.t : 1,
        me = String(sp.a.method || 'euler').toLowerCase();
      M.sim = {
        t0: +txt(sp, 'start') || 0,
        t1: txt(sp, 'stop') === '' ? NaN : +txt(sp, 'stop'),
        dt: d && d.a.reciprocal === 'true' ? 1 / dv : dv,
        method: /^euler/.test(me) ? 'euler' : 'rk4',
        unit: sp.a.time_units
      };
      if (!/^(euler|rk4)/.test(me)) M.notes.push(`Integration method ${sp.a.method} is run as RK4.`);
    } else M.sim = { t0: 0, t1: NaN, dt: 1, method: 'euler' };
    for (const d of kids(kid(top, 'dimensions'), 'dim')) {
      const el = kids(d, 'elem').map(q => norm(q.a.name));
      M.dims[norm(d.a.name)] = el.length ? el : Array.from({ length: +d.a.size || 0 }, (_, i) => String(i + 1));
    }
    if (kids(top, 'macro').length)
      M.notes.push(
        `Macros are not supported: ${kids(top, 'macro')
          .map(q => q.a.name)
          .join(', ')}. Elements that call them show an error.`
      );
    const models = {};
    for (const m of kids(top, 'model')) models[norm(m.a.name)] = m;
    const beh = !!kid(kid(top, 'behavior'), 'non_negative');
    const gfOf = e => {
      const g = kid(e, 'gf');
      if (!g) return null;
      const nums = q => {
        const k = kid(g, q);
        return k
          ? k.t
              .split(k.a.sep || /[,\s]+/)
              .map(s => s.trim())
              .filter(Boolean)
              .map(Number)
          : null;
      };
      const y = nums('ypts') || [],
        xs = kid(g, 'xscale'),
        a = xs ? +xs.a.min : 0,
        b = xs ? +xs.a.max : 1,
        x = nums('xpts') || y.map((_, i) => a + ((b - a) * i) / Math.max(1, y.length - 1));
      return { pts: x.map((q, i) => [q, y[i]]), type: g.a.type || 'continuous' };
    };
    let offX = 0;
    const ins = [];
    const walk = (m, pre, seen, base) => {
      const nm = s => (pre ? pre + '.' : '') + s;
      for (const e of (kid(m, 'variables') || { c: [] }).c) {
        if (e.n === 'module') {
          const mk = norm(e.a.name),
            sub = models[mk];
          for (const c of kids(e, 'connect').concat(kids(e, 'isee:connect'))) ins.push([pre, c.a.to, c.a.from]);
          if (!sub || seen.has(mk) || !kid(sub, 'variables'))
            M.notes.push(`Module ${e.a.name} is not in this file: its elements are missing.`);
          else walk(sub, nm(e.a.name), new Set([...seen, mk]), base);
          continue;
        }
        if (!/^(stock|flow|aux|gf)$/.test(e.n) || !e.a.name) continue;
        const name = nm(e.a.name.replace(/\\n|\s+/g, ' ').replace(/^"|"$/g, '')),
          v = {
            name,
            key: norm(name),
            pre,
            kind: e.n === 'gf' ? 'table' : e.n,
            eqs: [],
            unit: txt(e, 'units'),
            doc: txt(e, 'doc')
          };
        const dims = kids(kid(e, 'dimensions'), 'dim').map(q => norm(q.a.name)),
          gf = e.n === 'gf' ? gfOf({ c: [e] }) : gfOf(e),
          one = (el, subs) => {
            const g = gfOf(el) || gf,
              t = txt(el, 'eqn') || (el !== e ? txt(e, 'eqn') : '');
            const q = { subs, not: [], text: t, pts: g && g.pts, gtype: g && g.type };
            if (subs.length && /^[-+\d.eE\s]+(,[-+\d.eE\s]+)+$/.test(t)) q.values = t.split(',').map(Number);
            v.eqs.push(q);
          };
        const els = kids(e, 'element');
        if (els.length) for (const q of els) one(q, q.a.subscript.split(',').map(norm));
        else one(e, dims);
        v.nonneg = !!kid(e, 'non_negative') || (beh && e.n !== 'aux');
        v.inn = kids(e, 'inflow').map(q => norm(nm(q.t)));
        v.out = kids(e, 'outflow').map(q => norm(nm(q.t)));
        if (kid(e, 'conveyor')) v.conv = { len: txt(kid(e, 'conveyor'), 'len') || '1' };
        if (kid(e, 'leak')) v.leak = true;
        for (const [t, w] of [
          ['queue', 'queue'],
          ['oven', 'oven']
        ])
          if (kid(e, t)) M.notes.push(`${name} is a ${w} in the source: it is imported as an ordinary stock.`);
        const r = kid(e, 'range') || kid(e, 'scale');
        if (r) v.range = [+(r.a.min ?? NaN), +(r.a.max ?? NaN)];
        if (e.n === 'aux' && gf && !v.eqs[0].text) v.kind = 'table';
        M.vars.set(v.key, v);
      }
      const view = kids(kid(m, 'views'), 'view').find(q => !q.a.type || q.a.type === 'stock_flow') || kid(m, 'views');
      let mx = 0;
      const place = e => {
        for (const c of e.c) {
          if (/^(stock|flow|aux)$/.test(c.n) && c.a.name && c.a.x != null) {
            const v = M.vars.get(norm(nm(c.a.name.replace(/^"|"$/g, ''))));
            const x = +c.a.x + (+c.a.width || 0) / 2,
              y = +c.a.y + (+c.a.height || 0) / 2;
            if (v && !v.pos && Number.isFinite(x + y)) v.pos = [offX + x, y];
            mx = Math.max(mx, x);
          } else if (c.n === 'group' || c.n === 'view') place(c);
        }
      };
      if (view) place(view);
      offX += mx ? mx + 200 : 0;
    };
    const root = models[''] || Object.values(models)[0];
    if (!root) throw new Error('the file holds no model');
    walk(root, '', new Set(['']), 0);
    // module inputs take their value from the element they are connected to. Names are relative to the module
    // that holds the connection, or complete, or start with a dot for the top level
    const find = (pre, s) => {
      const k = s.split('.').map(norm).join('.');
      if (k[0] === '.') return M.vars.get(k.slice(1));
      return (pre && M.vars.get(norm(pre) + '.' + k)) || M.vars.get(k);
    };
    for (const [pre, to, from] of ins) {
      const a = find(pre, to),
        b = find(pre, from);
      if (a && b) a.link = b.key;
      else M.notes.push(`Module connection ${from} → ${to}: ${a ? from : to} is not in the file.`);
    }
    return M;
  };

  // ---------- neutral model -> EDDY document ----------
  const write = M => {
    const notes = M.notes,
      note = s => notes.includes(s) || notes.push(s);
    const T0 = +M.sim.t0 || 0,
      T = T0 ? `(t ${T0 < 0 ? '-' : '+'} ${Math.abs(T0)})` : 't',
      // events are tested a hair early, so a step at t = 5 is not missed when adding up dt gives 4.9999999
      Te = `(t${T0 ? (T0 < 0 ? ' - ' : ' + ') + Math.abs(T0) : ''} + dt / 1e6)`;
    const elemDims = {};
    for (const [d, els] of Object.entries(M.dims)) for (const e of els) (elemDims[e] ||= []).push(d);
    const dimEls = d => {
      const out = [];
      for (const e of M.dims[d] || []) M.dims[e] && e !== d ? out.push(...dimEls(e)) : out.push(e);
      return out;
    };
    // 1. every element of every variable gets a legal, unique name
    const used = new Set(),
      cells = new Map(); // key|elements -> cell
    const ident = s => {
      let b = E.ident(s.replace(/%/g, ' pct ').replace(/\\n/g, ' ').trim()).replace(/_+/g, '_').replace(/(.)_$/, '$1');
      if (E.RESERVED.has(b) || b === '_') b += '_x';
      let n = b;
      for (let i = 2; used.has(n); i++) n = b + '_' + i;
      used.add(n);
      return n;
    };
    const cross = a => a.reduce((o, els) => o.flatMap(p => els.map(e => [...p, e])), [[]]);
    const list = [];
    for (const v of M.vars.values()) {
      v.cells = [];
      for (const q of v.eqs) {
        const opts = q.subs.map(s => (M.dims[s] ? dimEls(s) : [s]));
        const all = cross(opts);
        if (list.length + all.length > MAX)
          throw new Error(`more than ${MAX} elements once its arrays are written out`);
        const no = q.not.flatMap(x => cross(x.map(s => (M.dims[s] ? dimEls(s) : [s]))).map(e => e.join()));
        all.forEach((els, i) => {
          if (no.includes(els.join())) return;
          const k = v.key + '|' + els.join(),
            env = {};
          q.subs.forEach((s, j) => M.dims[s] && (env[s] = els[j]));
          const c = { v, q, els, env, i, k };
          if (cells.has(k)) {
            const o = cells.get(k);
            Object.assign(o, c); // a later, more specific equation wins
            return;
          }
          cells.set(k, c);
          v.cells.push(c);
          list.push(c);
        });
      }
      const dimsOf = v.eqs[0] ? v.eqs[0].subs.map((s, j) => (M.dims[s] ? s : (elemDims[s] || [])[0])) : [];
      v.dims = dimsOf;
    }
    for (const c of list) c.nm = ident([c.v.name, ...c.els].join(' '));

    // 2. equations
    const nodes = [],
      byNm = {},
      made = new Map();
    const add = (type, nm, props, c) => {
      const n = { type, nm, props: Object.assign({ name: nm }, props), pos: c && c.v.pos, near: c && c.nm, cell: c };
      nodes.push(n);
      byNm[nm] = n;
      return n;
    };
    // helper nodes: a delay, table or remembered value inside a larger equation becomes its own element
    const helper = (c, type, suffix, props) => {
      const k = type + JSON.stringify(props);
      if (!made.has(k)) made.set(k, add(type, ident(c.nm + '_' + suffix), props, { nm: c.nm, v: {} }).nm);
      return made.get(k);
    };
    const ptsText = (pts, type) => {
      let p = pts.filter(q => q.every(Number.isFinite));
      if (type === 'extrapolate' && p.length > 1) {
        // carry the end slopes far beyond the table, since a lookup node holds its end values
        const n = p.length,
          far = 1e4 * (p[n - 1][0] - p[0][0]),
          end = (a, b, x) => [x, a[1] + ((b[1] - a[1]) / (b[0] - a[0])) * (x - a[0])];
        p = [end(p[0], p[1], p[0][0] - far), ...p, end(p[n - 1], p[n - 2], p[n - 1][0] + far)];
      }
      if (type === 'discrete') {
        const w = p.length > 1 ? Math.abs(p[p.length - 1][0] - p[0][0]) * 1e-9 : 0;
        p = p.flatMap((q, i) => (i ? [[q[0] - w, p[i - 1][1]], q] : [q]));
      }
      return p.map(q => q.join(':')).join(', ');
    };
    let cur, tables;
    const bad = m => {
      note(`${cur.v.name}: ${m}`);
    };
    const P = (s, p) => ({ s, p }),
      A = 10, // atom
      par = (x, min) => (x.p < min ? `(${x.s})` : x.s);
    const bin = (l, op, r, p) => P(`${par(l, p)} ${op} ${par(r, p + 1)}`, p);
    const fn = (f, ...a) => P(`${f}(${a.map(x => (typeof x === 'object' ? x.s : x)).join(', ')})`, A);
    const div = (a, b, z) => P(`(${b.s} == 0 ? ${z ? z.s : 0} : ${par(a, 6)} / ${par(b, 7)})`, A);
    // the value of an index expression, or null when it depends on the run: D - 1, SIZE(v), D = 1
    const fold = (n, env) => {
      if (n.k === 'num') return n.v;
      if (n.k === 'id' && !n.subs) {
        if (env[n.v] != null && M.dims[n.v]) return dimEls(n.v).indexOf(env[n.v]) + 1;
        return null;
      }
      if (n.k === 'call' && n.f === 'size') {
        const x = tr(n, env);
        return Number.isFinite(+x.s) ? +x.s : null;
      }
      if (n.k === 'un' && n.op !== '!') {
        const a = fold(n.a, env);
        return a == null ? null : n.op === '-' ? -a : a;
      }
      if (n.k !== 'bin') return null;
      const a = fold(n.l, env),
        b = a == null ? null : fold(n.r, env);
      if (b == null) return null;
      const f = {
        '+': a + b,
        '-': a - b,
        '*': a * b,
        '/': a / b,
        '=': a === b,
        '<>': a !== b,
        '<': a < b,
        '>': a > b,
        '<=': a <= b,
        '>=': a >= b,
        AND: a && b,
        OR: a || b
      }[n.op];
      return f == null ? null : +f;
    };
    const cellOf = (key, els) => cells.get(key + '|' + els.join());
    const elemOf = (s, env) => {
      if (s.k === 'num') return { i: s.v };
      if (s.k !== 'id' || s.subs) {
        const i = fold(s, env);
        return i == null ? null : { i };
      }
      if (env[s.v] != null) return { e: env[s.v] };
      if (M.dims[s.v])
        // a mapped range: same position in the range that is being written out
        for (const [d, e] of Object.entries(env)) {
          const i = dimEls(d).indexOf(e);
          if (i >= 0 && ((M.maps[s.v] || []).includes(d) || (M.maps[d] || []).includes(s.v)))
            return { e: dimEls(s.v)[i] };
        }
      return { e: s.v };
    };
    const ref = (n, env) => {
      let key = n.v === 'self' && !M.vars.has('self') ? cur.v.key : n.v,
        v = M.vars.get(key);
      if (!v && cur.v.pre) {
        // names inside a module are local first
        for (let p = norm(cur.v.pre); p && !v; p = p.includes('.') ? p.slice(0, p.lastIndexOf('.')) : '')
          v = M.vars.get((key = p + '.' + n.v));
      } else if (v && cur.v.pre && M.vars.get(norm(cur.v.pre) + '.' + n.v))
        v = M.vars.get((key = norm(cur.v.pre) + '.' + n.v));
      if (!v) {
        if (M.dims[n.v] && env[n.v] != null) return P(String(dimEls(n.v).indexOf(env[n.v]) + 1), A);
        for (const d of elemDims[n.v] || []) return P(String(dimEls(d).indexOf(n.v) + 1), A);
        const nm = E.ident(n.v);
        bad(`"${n.v}" is not in the file`);
        return P(nm, A);
      }
      let els = [];
      let live = -1,
        at = '';
      if (n.subs)
        els = n.subs.map((s, j) => {
          if (s.from) return env['!' + s.dim];
          if (
            s.k &&
            s.k !== 'num' &&
            (s.k !== 'id' || (env[s.v] == null && !elemDims[s.v] && !M.dims[s.v])) &&
            fold(s, env) == null
          ) {
            live = live < 0 ? j : 99; // the index changes during the run
            at = tr(s, env).s;
            return undefined;
          }
          if (s.all) return env['!' + (s.dim || v.dims[j])];
          const r = elemOf(s, env);
          return r ? (r.i != null ? dimEls(v.dims[j])[r.i - 1] : r.e) : undefined;
        });
      else if (v.dims.length) els = v.dims.map(d => env[d] ?? env['!' + d]);
      if (live >= 0 && live < 99 && v.kind !== 'table') {
        const D = dimEls(v.dims[live]),
          cs = D.map((e, i) =>
            cellOf(
              key,
              els.map((q, j) => (j === live ? D[i] : q))
            )
          );
        if (cs.length && cs.every(Boolean))
          return P(
            '(' + cs.map((q, i) => (i < cs.length - 1 ? `(${at}) == ${i + 1} ? ${q.nm} : ` : q.nm)).join('') + ')',
            A
          );
      }
      const c = cellOf(key, els);
      if (!c) {
        bad(`${v.name}[${els.map(e => e ?? '?').join(', ')}] does not exist`);
        return P(E.ident(v.name) + '_missing', A);
      }
      if (c.v.kind === 'table') tables.push(c);
      return P(c.nm, A);
    };
    // sums and other functions over a whole range: the element is written once per member
    const over = (args, env) => {
      const D = new Set();
      const walk = n => {
        if (!n || typeof n !== 'object') return;
        if (n.k === 'id' || n.k === 'call') {
          const v = M.vars.get(n.v || n.f);
          if (n.subs)
            n.subs.forEach((s, j) => {
              if (s.from && v) {
                const els = dimEls(v.dims[j]),
                  ix = q => elemOf(q, env).i ?? els.indexOf(elemOf(q, env).e) + 1,
                  part = els.slice(ix(s.from) - 1, ix(s.to));
                s.dim = `${v.dims[j]}:${part.join()}`;
                M.dims[s.dim] = part;
                D.add(s.dim);
              } else if (s.all) D.add(s.dim || (v && v.dims[j]));
            });
          else if (v && n.k === 'id') v.dims.forEach(d => d && env[d] == null && env['!' + d] == null && D.add(d));
        }
        for (const q of Object.values(n)) Array.isArray(q) ? q.forEach(walk) : walk(q);
      };
      args.forEach(walk);
      const d = [...D].filter(Boolean);
      if (!d.length) return null;
      return cross(d.map(dimEls)).map(els =>
        Object.assign({}, env, Object.fromEntries(d.map((k, i) => ['!' + k, els[i]])))
      );
    };
    const delay = (kind, args, env, suffix) => {
      const [x, D, i] = args.map(a => tr(a, env).s);
      return P(helper(cur, 'delay', suffix, { input: x, time: D ?? '1', kind, init: i ?? '' }), A);
    };
    const start = (s, tag) =>
      /^-?[\d.eE+-]+$/.test(s)
        ? P(s, s[0] === '-' ? 7 : A)
        : P(helper(cur, 'stock', tag, { init: s, nonneg: false }), A);
    const call = (n, env) => {
      const f = n.f,
        a = n.args,
        g = i => tr(a[i], env),
        has = i => i < a.length;
      // a table used as a function: name(x)
      const v = M.vars.get(f) || (cur.v.pre && M.vars.get(norm(cur.v.pre) + '.' + f));
      if (v && (v.kind === 'table' || v.eqs.some(q => q.pts)))
        return useTable({ k: 'id', v: v.key, subs: n.subs }, g(0), env);
      const agg = {
        sum: '+',
        prod: '*',
        product: '*',
        mean: '+',
        stddev: 'sd',
        vmin: 'min',
        vmax: 'max',
        min: 'min',
        max: 'max',
        size: '#',
        elmcount: '#'
      }[f];
      if (agg) {
        if (agg === '#' && a[0] && a[0].k === 'id' && !a[0].subs) {
          if (M.dims[a[0].v]) return P(String(dimEls(a[0].v).length), A);
          const w = a[0].v === 'self' ? cur.v : M.vars.get(a[0].v);
          if (w && w.dims.length) return P(String(w.dims.reduce((k, d) => k * dimEls(d).length, 1)), A);
        }
        const E2 = over(a, env);
        if (E2) {
          if (agg === '#') return P(String(E2.length), A);
          const xs = E2.flatMap(e => a.map(q => tr(q, e)));
          if (agg === 'min' || agg === 'max') return fn(agg, ...xs);
          if (agg === 'sd') {
            const m = `(${xs.map(x => par(x, 5)).join(' + ')}) / ${xs.length}`;
            return P(`sqrt((${xs.map(x => `(${x.s} - ${m}) ^ 2`).join(' + ')}) / ${xs.length})`, A);
          }
          const p = agg === '+' ? 5 : 6,
            s = P(xs.map(x => par(x, p + 1)).join(` ${agg} `), xs.length > 1 ? p : xs[0].p);
          return f === 'mean' ? P(`(${s.s}) / ${xs.length}`, 6) : s;
        }
        if (agg === '+' || agg === '*')
          return f === 'mean' ? P(`(${a.map((_, i) => par(g(i), 5)).join(' + ')}) / ${a.length}`, 6) : g(0);
      }
      const r = i => par(g(i), 7),
        s = i => par(g(i), 6);
      switch (f) {
        case 'rank': {
          // position of the k-th smallest member; equal members keep their order
          const xs = (over(a.slice(0, 1), env) || []).map(e => tr(a[0], e).s);
          if (!xs.length || xs.length > 12 || has(2)) break;
          const k = g(1).s,
            before = i =>
              xs.map((x, j) => (j === i ? '' : `(${x} ${j < i ? '<=' : '<'} ${xs[i]} ? 1 : 0)`)).filter(Boolean);
          return P(
            '(' +
              xs
                .map((_, i) =>
                  i < xs.length - 1 ? `${before(i).join(' + ')} == ${k} - 1 ? ${i + 1} : ` : String(i + 1)
                )
                .join('') +
              ')',
            A
          );
        }
        case 'if then else':
          if (fold(a[0], env) != null) return fold(a[0], env) ? g(1) : g(2);
          return P(`(${g(0).s} ? ${g(1).s} : ${g(2).s})`, A);
        case 'min':
        case 'max':
        case 'abs':
        case 'exp':
        case 'sqrt':
        case 'sin':
        case 'cos':
        case 'tan':
        case 'sinh':
        case 'cosh':
        case 'tanh':
        case 'log10':
          return fn(f, ...a.map((_, i) => g(i)));
        case 'arcsin':
        case 'arccos':
        case 'arctan':
          return fn('a' + f.slice(3), g(0));
        case 'ln':
          return fn('log', g(0));
        case 'log':
          return M.vensim && has(1)
            ? P(`log(${g(0).s}) / log(${g(1).s})`, 6)
            : has(1)
              ? P(`log(${g(0).s}) / log(${g(1).s})`, 6)
              : fn('log10', g(0));
        case 'int':
          return fn('floor', g(0));
        case 'integer':
          return P(`(${g(0).s} < 0 ? ceil(${g(0).s}) : floor(${g(0).s}))`, A);
        case 'round':
          return P(`sign(${g(0).s}) * floor(abs(${g(0).s}) + 0.5)`, 6); // halves round away from zero
        case 'modulo':
        case 'mod':
          return P(`${s(0)} % ${r(1)}`, 6);
        case 'quantum':
          return P(`${r(1)} * floor(${s(0)} / ${r(1)})`, 6);
        case 'power':
          return P(`(${g(0).s}) ^ (${g(1).s})`, 8);
        case 'rootn':
          return P(`(${g(0).s}) ^ (1 / ${r(1)})`, 8);
        case 'percent':
          return P(`100 * ${r(0)}`, 6);
        case 'sign':
          return fn('sign', g(0));
        case 'zidz':
        case 'safediv':
        case 'xidz':
          return div(g(0), g(1), has(2) ? g(2) : null);
        case 'pi':
          return P('PI', A);
        case 'time':
          return P(T, A);
        case 'dt':
          return P('dt', A);
        case 'init':
        case 'initial':
          return start(g(0).s, 'start');
        case 'cgrowth':
          return P(`((1 + ${r(0)} / 100) ^ dt - 1) / dt`, 6);
        case 'active initial':
          note(`${cur.v.name}: ACTIVE INITIAL is read as its first argument; the separate starting value is dropped.`);
          return g(0);
        case 'step':
          return M.vensim || has(1) ? P(`${r(0)} * step(${Te}, ${g(1).s})`, 6) : P(`${r(0)} * step(${Te}, ${T0})`, 6);
        case 'ramp':
          return P(
            has(2)
              ? `${r(0)} * (ramp(${T}, ${g(1).s}) - ramp(${T}, ${g(2).s}))`
              : `${r(0)} * ramp(${T}, ${has(1) ? g(1).s : T0})`,
            6
          );
        case 'pulse':
          if (M.vensim) return fn('pulse', Te, g(0), fn('max', g(1), 'dt'));
          if (!has(1)) return P(`${r(0)} / dt`, 6); // without a first time it fires in every step
          if (!has(2)) return P(`${r(0)} / dt * step(${Te}, ${g(1).s})`, 6);
          if (g(2).s === '0') return P(`${r(0)} / dt * pulse(${Te}, ${g(1).s}, dt)`, 6);
          return P(`(${Te} >= ${par(g(1), 5)} && (${Te} - ${r(1)}) % ${r(2)} < dt ? ${r(0)} / dt : 0)`, A);
        case 'pulse train':
          return P(
            `(${Te} >= ${par(g(0), 5)} && ${Te} < ${par(g(3), 5)} && (${Te} - ${r(0)}) % ${r(2)} < max(${g(1).s}, dt) ? 1 : 0)`,
            A
          );
        case 'sinwave':
        case 'coswave':
          return P(`${r(0)} * ${f.slice(0, 3)}(2 * PI * ${T} / ${r(1)})`, 6);
        case 'uniform':
        case 'random uniform':
          return P(`${par(g(0), 5)} + (${par(g(1), 5)} - ${par(g(0), 6)}) * random()`, 5);
        case 'random':
          return has(1) ? P(`${par(g(0), 5)} + (${par(g(1), 5)} - ${par(g(0), 6)}) * random()`, 5) : P('random()', A);
        case 'random 0 1':
          return P('random()', A);
        case 'exprnd':
          if (has(2)) note(`${cur.v.name}: the limits of EXPRND are not carried over.`);
          return P(`-${r(0)} * log(1 - random())`, 6);
        case 'normal': {
          const x = P(`${par(g(0), 5)} + ${r(1)} * gauss()`, 5);
          return has(4) ? fn('clamp', x, g(3), g(4)) : x;
        }
        case 'random normal':
          note(`${cur.v.name}: RANDOM NORMAL is limited to its range by clamping, not by drawing again.`);
          return fn('clamp', `${par(g(2), 5)} + ${r(3)} * gauss()`, g(0), g(1));
        case 'smooth':
        case 'smth1':
        case 'smoothi':
          return delay('smooth1', a.slice(0, 3), env, 'smooth');
        case 'smooth3':
        case 'smth3':
        case 'smooth3i':
          return delay('smooth3', a.slice(0, 3), env, 'smooth');
        case 'delay1':
        case 'delay1i':
        case 'delay3':
        case 'delay3i':
          // when the delay time changes, what is in transit has to be kept: use stocks
          if (value(a[1], env) == null) return chain(true, g(0), g(1), +f[5], has(2) ? g(2) : null);
          return delay(f[5] === '1' ? 'smooth1' : 'smooth3', a.slice(0, 3), env, 'delay');
        case 'smthn':
        case 'delayn':
        case 'smooth n':
        case 'delay n': {
          const o = / n$/.test(f) ? a[3] : a[2],
            i = / n$/.test(f) ? a[2] : a[3],
            k = o && o.k === 'num' ? o.v : NaN;
          if (!(k >= 1 && k <= 20)) {
            bad(`${f.toUpperCase()} needs a fixed order from 1 to 20`);
            return P('not_imported', A);
          }
          const mat = f[0] === 'd';
          if ((k === 1 || k === 3) && (!mat || value(a[1], env) != null))
            return delay(
              k === 1 ? 'smooth1' : 'smooth3',
              [a[0], a[1], ...(i ? [i] : [])],
              env,
              mat ? 'delay' : 'smooth'
            );
          return chain(mat, g(0), g(1), k, i ? tr(i, env) : null);
        }
        case 'delay':
        case 'delay fixed': {
          // both programs delay by whole steps
          const D = value(a[1], env),
            dt = M.sim.dt,
            k = D / dt;
          if (D != null && Math.abs(k - Math.round(k)) > 1e-6)
            a[1] = { k: 'num', v: Math.max(1, M.vensim ? Math.ceil(k) : Math.round(k)) * dt };
          // the delay time is read once, at the start of the run
          if (D == null) a[1] = { k: 'call', f: 'init', args: [a[1]] };
          return delay('pipeline', a.slice(0, 3), env, 'delay');
        }
        case 'previous':
          return P(
            helper(cur, 'delay', 'previous', {
              input: g(0).s,
              time: 'dt',
              kind: 'pipeline',
              init: has(1) ? g(1).s : ''
            }),
            A
          );
        case 'trend':
        case 'forcst':
        case 'forecast': {
          const fc = f !== 'trend',
            i0 = fc ? 3 : 2,
            x = g(0),
            tau = r(1),
            avg = helper(cur, 'delay', 'average', {
              input: x.s,
              time: g(1).s,
              kind: 'smooth1',
              init: has(i0) ? `${par(x, 7)} / (1 + ${tau} * ${r(i0)})` : ''
            }),
            tr1 = `(${avg} == 0 ? 0 : (${x.s} - ${avg}) / (${avg} * ${tau}))`;
          return fc ? P(`${par(x, 7)} * (1 + ${tr1} * ${r(2)})`, 6) : P(tr1, A);
        }
        case 'lookup':
        case 'lookupvalue':
          if (a[0] && a[0].k === 'id') return useTable(a[0], g(1), env);
      }
      bad(`the function ${f.toUpperCase()} is not supported`);
      // never let a name fall through to an EDDY function that means something else
      return P(`${E.RESERVED.has(E.ident(f)) ? 'source_' : ''}${E.ident(f)}(${a.map((_, i) => g(i).s).join(', ')})`, A);
    };
    // the number an argument stands for, or null when it can change during the run
    const value = (n, env) => {
      if (!n) return null;
      if (n.k === 'num') return n.v;
      if (n.k !== 'id' || env[n.v] != null) return fold(n, env);
      const nm = ref(n, env).s,
        c = list.find(q => q.nm === nm);
      if (!c || c.v.kind !== 'aux' || c.q.pts || c.v.link) return null;
      const x = c.q.values ? c.q.values[c.i] : c.q.text == null || c.q.text === '' ? NaN : E.evalConst(c.q.text);
      return Number.isFinite(x) ? x : null;
    };
    const useTable = (id, x, env) => {
      const hold = tables;
      tables = [];
      const nm = ref(id, env).s;
      tables = hold;
      const c = list.find(q => q.nm === nm);
      if (!c || !c.q.pts) {
        bad(`${id.v} is not a table`);
        return P('0', A);
      }
      const pts = ptsText(c.q.pts, c.q.gtype);
      // the first use takes the table's own name, others get a copy with their own input
      if (c.v.kind === 'table' && (!c.input || c.input === x.s)) {
        c.input = x.s;
        return P(c.nm, A);
      }
      return P(helper(cur, 'lookup', 'table', { input: x.s, pts }), A);
    };
    const truth = (n, x) =>
      (n.k === 'bin' && BIN[n.op] <= 4) || (n.k === 'un' && n.op === '!') ? x : P(`${par(x, 5)} != 0`, 3);
    // a smooth or material delay of any order as a chain of stocks: exact when the delay time changes
    const chain = (delay, x, D, order, init) => {
      const key = 'chain' + [delay, x.s, D.s, order, init && init.s].join('|');
      if (made.has(key)) return P(made.get(key), A);
      const k = `${order} / ${par(D, 7)}`,
        i0 = init || x;
      let prev = x.s;
      for (let i = 1; i <= order; i++) {
        const st = ident(`${cur.nm}_stage_${i}`),
          own = { nm: cur.nm, v: {} };
        add('stock', st, { init: delay ? `${par(i0, 7)} * ${par(D, 7)} / ${order}` : i0.s, nonneg: false }, own);
        const fl = ident(`${cur.nm}_step_${i}`);
        if (delay) {
          if (i === 1) add('flow', fl, { eq: x.s, from: '', to: st }, own);
          const out = ident(`${cur.nm}_out_${i}`);
          add('flow', out, { eq: `${st} * ${k}`, from: st, to: '' }, own);
          if (i > 1) byNm[prev].props.to = st;
          prev = out;
        } else {
          add('flow', fl, { eq: `(${prev} - ${st}) * ${k}`, from: '', to: st }, own);
          prev = st;
        }
      }
      made.set(key, prev);
      return P(prev, A);
    };
    const tr = (n, env) => {
      switch (n.k) {
        case 'num':
          return P(Number.isFinite(n.v) ? String(n.v) : '(0 / 0)', A);
        case 'un':
          return P(n.op + par(tr(n.a, env), n.op === '!' ? A : 7), n.op === '!' ? 7 : 6.5);
        case '?':
          // a condition on the position in an array is settled here, so v[D - 1] is never asked for at D = 1
          if (fold(n.c, env) != null) return tr(fold(n.c, env) ? n.a : n.b, env);
          return P(`(${tr(n.c, env).s} ? ${tr(n.a, env).s} : ${tr(n.b, env).s})`, A);
        case 'call':
          return call(n, env);
        case 'id': {
          if (!M.vars.has(n.v) && !(cur.v.pre && M.vars.has(norm(cur.v.pre) + '.' + n.v)))
            switch (n.v) {
              case 'time':
                return P(T, A);
              case 'dt':
              case 'time step':
                return P('dt', A);
              case 'pi':
                return P('PI', A);
              case 'nan':
                return P('(0 / 0)', A);
              case 'inf':
                return P('(1 / 0)', A);
              case 'starttime':
              case 'initial time':
                return P(String(T0), T0 < 0 ? 6.5 : A);
              case 'stoptime':
              case 'final time':
                return P(String(M.sim.t1), M.sim.t1 < 0 ? 6.5 : A);
              case 'random 0 1':
                return P('random()', A);
            }
          return ref(n, env);
        }
        case 'bin': {
          const l = tr(n.l, env),
            r = tr(n.r, env);
          switch (n.op) {
            case '^':
              return P(`${par(l, 9)} ^ ${par(r, 9)}`, 8);
            case 'OR':
              return bin(truth(n.l, l), '||', truth(n.r, r), 1);
            case 'AND':
              return bin(truth(n.l, l), '&&', truth(n.r, r), 2);
            case '=':
              return bin(l, '==', r, 3);
            case '<>':
              return bin(l, '!=', r, 3);
            case '<':
            case '>':
            case '<=':
            case '>=':
              return bin(l, n.op, r, 4);
            case '//':
              return div(l, r);
            case 'MOD':
              return P(`${par(l, 6)} % ${par(r, 7)}`, 6);
          }
          return bin(l, n.op, r, n.op === '+' || n.op === '-' ? 5 : 6);
        }
      }
      throw new Error('unknown part of an equation');
    };
    const eq = (c, text) => {
      cur = c;
      tables = [];
      try {
        return tr(parse(text, M.vensim), c.env).s;
      } catch (e) {
        note(`${c.v.name}: could not read "${String(text).replace(/\s+/g, ' ').slice(0, 60)}" (${e.message}).`);
        return 'not_imported';
      }
    };

    // 3. stocks and their pipes. XMILE names its flows; in Vensim a rate is a sum of terms, and a term that is a
    // single variable used by at most one stock at each end becomes the pipe itself
    const pipes = {}; // flow name -> {from, to}
    const extra = [];
    const flowable = c => c && (c.v.kind === 'aux' || c.v.kind === 'flow') && !c.q.pts && !c.q.values && !c.q.data;
    const pipe = (c, st, sign) => {
      const p = (pipes[c.nm] ||= {}),
        k = sign > 0 ? 'to' : 'from';
      if (p[k] || p[sign > 0 ? 'from' : 'to'] === st) return false;
      p[k] = st;
      return true;
    };
    for (const c of list.filter(q => q.v.kind === 'stock')) {
      cur = c;
      tables = [];
      if (M.vensim) {
        const left = [];
        const terms = (n, sg) => {
          if (n.k === 'bin' && (n.op === '+' || n.op === '-')) {
            terms(n.l, sg);
            terms(n.r, n.op === '-' ? -sg : sg);
          } else if (n.k === 'un' && n.op !== '!') terms(n.a, n.op === '-' ? -sg : sg);
          else {
            let q = null;
            if (n.k === 'id' && M.vars.has(n.v)) {
              const nm = ref(n, c.env).s;
              q = list.find(z => z.nm === nm);
            }
            if (!(flowable(q) && pipe(q, c.nm, sg))) left.push([n, sg]);
          }
        };
        try {
          terms(parse(c.q.rate, true), 1);
        } catch (e) {
          note(`${c.v.name}: could not read its rate (${e.message}).`);
        }
        if (left.length && !(left.length === 1 && left[0][0].k === 'num' && left[0][0].v === 0)) {
          const s = left.map(([n, sg]) => (sg < 0 ? '-' : '+') + par(tr(n, c.env), 6)).join(' ');
          extra.push([c, s.replace(/^\+/, '').replace(/ ([+-])/g, ' $1 '), 'net']);
        }
      } else
        for (const [ks, sg] of [
          [c.v.inn, 1],
          [c.v.out, -1]
        ])
          for (const k of ks) {
            const f = M.vars.get(k),
              q = f && (cellOf(k, c.els) || cellOf(k, []));
            if (!q) note(`${c.v.name}: its flow "${k}" is not in the file.`);
            else if (!pipe(q, c.nm, sg)) extra.push([c, (sg < 0 ? '-' : '') + q.nm, sg < 0 ? 'out' : 'in']);
          }
    }
    // a conveyor lets material out a fixed time after it came in
    for (const c of list.filter(q => q.v.conv && !M.vensim)) {
      const L = eq(c, c.v.conv.len),
        inn = c.v.inn.map(k => (cellOf(k, c.els) || cellOf(k, []) || {}).nm).filter(Boolean),
        outs = c.v.out.map(k => cellOf(k, c.els) || cellOf(k, [])).filter(Boolean);
      const main = outs.find(o => !o.v.leak);
      cur = c;
      if (!Number.isFinite(E.evalConst(c.v.conv.len)) && value(parse(c.v.conv.len, false), c.env) == null)
        note(`${c.v.name}: its transit time changes; EDDY applies the new time to material already on the conveyor.`);
      if (main)
        main.fixed = helper(c, 'delay', 'transit', {
          input: inn.join(' + ') || '0',
          time: L,
          kind: 'pipeline',
          init: `(${eq(c, c.q.text || '0')}) / (${L})`
        });
      if (outs.some(o => o.v.leak))
        note(`${c.v.name}: conveyor leakage is not supported; leak flows use their own equation.`);
    }
    for (const c of list) {
      const { v, q } = c,
        unit = v.unit ? { unit: v.unit } : {};
      if (q.data) {
        note(`${v.name} is a data series kept outside the model file: it is imported as 0.`);
        add('param', c.nm, { value: 0, min: 0, max: 1, ...unit }, c);
        continue;
      }
      if (v.kind === 'table') continue; // after the others: its input is known then
      if (v.link) {
        cur = c;
        const src = M.vars.get(v.link);
        const s = src ? cellOf(v.link, c.els) || cellOf(v.link, []) : null;
        if (!s) note(`${v.name}: its module input ${v.link} is not in the file.`);
        add('var', c.nm, { eq: s ? s.nm : '0', ...unit }, c);
        continue;
      }
      if (v.kind === 'stock') {
        const t = q.values ? String(q.values[c.i]) : eq(c, q.text || '0');
        add(
          'stock',
          c.nm,
          { init: t, nonneg: !!v.nonneg, ...(v.nonneg && !M.vensim ? { short: 'in order' } : {}), ...unit },
          c
        );
        continue;
      }
      let s = c.fixed || (q.values ? String(q.values[c.i] ?? 0) : eq(c, q.text || '0'));
      const isFlow = v.kind === 'flow' || pipes[c.nm];
      if (q.pts) {
        const p = { input: s, pts: ptsText(q.pts, q.gtype) };
        if (!isFlow) {
          add('lookup', c.nm, { ...p, ...unit }, c);
          continue;
        }
        s = helper(c, 'lookup', 'table', p);
      }
      if (isFlow) {
        if (v.nonneg && !/^[\d.]+$/.test(s)) s = `max(0, ${s})`;
        const p = pipes[c.nm] || {};
        add('flow', c.nm, { eq: s, from: p.from || '', to: p.to || '', ...unit }, c);
        continue;
      }
      const k = Number(s);
      if (s.trim() !== '' && Number.isFinite(k)) {
        let [lo, hi] = v.range || [];
        if (!Number.isFinite(lo)) lo = Math.min(0, 2 * k);
        if (!Number.isFinite(hi)) hi = k > 0 ? 2 * k : k < 0 ? 0 : 1;
        add('param', c.nm, { value: k, min: Math.min(lo, k), max: Math.max(hi, k), ...unit }, c);
      } else add('var', c.nm, { eq: s, ...unit }, c);
    }
    for (const [c, s, tag] of extra)
      add('flow', ident(`${tag}_${c.nm}`), { eq: s, from: '', to: c.nm }, { nm: c.nm, v: {} });
    for (const c of list)
      if (c.v.kind === 'table')
        add('lookup', c.nm, { input: c.input || 't', pts: ptsText(c.q.pts || [], c.q.gtype) }, c);
    // a variable that only passes on one helper is that helper
    for (const n of nodes.slice()) {
      const h = n.type === 'var' && byNm[n.props.eq];
      if (!h || !h.cell || h.cell.v.key || h.gone) continue;
      if (nodes.filter(q => q !== h && names(q).includes(h.nm)).length > 1) continue;
      n.type = h.type;
      n.props = Object.assign({}, h.props, { name: n.nm }, n.props.unit ? { unit: n.props.unit } : {});
      h.gone = true;
    }
    // a stock that runs dry serves its flows in the order the source lists them, which here is document order
    const rank = {};
    for (const c of list)
      for (const ks of [c.v.out || [], c.v.inn || []])
        for (const k of ks) {
          const q = cellOf(k, c.els) || cellOf(k, []);
          if (q && !(q.nm in rank)) rank[q.nm] = Object.keys(rank).length;
        }
    const flows = nodes.filter(n => n.type === 'flow').sort((a, b) => (rank[a.nm] ?? 1e9) - (rank[b.nm] ?? 1e9));
    const keep = nodes.map(n => (n.type === 'flow' ? flows.shift() : n)).filter(n => !n.gone);
    place(keep, byNm);
    const res = finish(M, keep, byNm, notes);
    // source name -> EDDY name, so results can be set beside the original's
    res.names = Object.fromEntries(list.map(c => [c.v.name + (c.els.length ? `[${c.els.join(', ')}]` : ''), c.nm]));
    return res;
  };
  const names = n => ['eq', 'input', 'time', 'init'].flatMap(k => (n.props[k] ? E.idents(String(n.props[k])) : []));

  // ---------- layout: the source's own positions, spread until EDDY's larger cards do not cover each other ----------
  const place = (nodes, byNm) => {
    for (const n of nodes) {
      const t = E.defOf(n.type);
      n.w = t.w;
      n.h = t.h;
    }
    const cellNo = {};
    const has = nodes.filter(n => n.pos);
    for (const n of has) {
      const k = n.pos.join(); // members of an array share one place: stack them
      const i = (cellNo[k] = (cellNo[k] ?? -1) + 1);
      n.p = [n.pos[0] + 12 * i, n.pos[1] + 30 * i];
    }
    if (!has.length) {
      // no drawing: causes on the left, effects to the right, stocks in the middle rows
      const D = {},
        dep = n => {
          if (D[n.nm] != null) return D[n.nm];
          D[n.nm] = 0;
          if (n.type === 'stock') return (D[n.nm] = 2);
          return (D[n.nm] = Math.min(
            8,
            1 + Math.max(-1, ...names(n).map(x => (byNm[x] && byNm[x] !== n && !byNm[x].gone ? dep(byNm[x]) : -1)))
          ));
        };
      const rows = {};
      for (const n of nodes) {
        const c = dep(n);
        n.p = [c * 230, (rows[c] = (rows[c] ?? -1) + 1) * 100];
      }
    } else {
      const seen = new Map(nodes.map(n => [n.nm, n]));
      let k = 0;
      const X0 = Math.min(...has.map(n => n.p[0])),
        Y1 = Math.max(...has.map(n => n.p[1]));
      for (let r = 0; r < 4; r++)
        for (const n of nodes)
          if (!n.p) {
            const q = seen.get(n.near) || nodes.find(m => m.p && names(m).includes(n.nm));
            if (q && q.p) n.p = [q.p[0] - 40, q.p[1] + 55];
          }
      for (const n of nodes) if (!n.p) n.p = [X0 + 120 * (k % 8), Y1 + 80 + 50 * Math.floor(k++ / 8)];
    }
    const G = 22,
      hit = (a, b, s) =>
        Math.abs(a.p[0] - b.p[0]) * s < (a.w + b.w) / 2 + G && Math.abs(a.p[1] - b.p[1]) * s < (a.h + b.h) / 2 + G;
    let s = 1;
    for (; s < 2.4; s += 0.2) {
      let c = 0;
      for (let i = 0; i < nodes.length; i++) for (let j = 0; j < i; j++) if (hit(nodes[i], nodes[j], s)) c++;
      if (c < nodes.length * 0.08) break;
    }
    for (const n of nodes) n.p = n.p.map(q => q * s);
    for (let it = 0; it < 200; it++) {
      let any = false;
      for (let i = 0; i < nodes.length; i++)
        for (let j = 0; j < i; j++) {
          const a = nodes[i],
            b = nodes[j];
          if (!hit(a, b, 1)) continue;
          any = true;
          const dx = a.p[0] - b.p[0] || 0.1,
            dy = a.p[1] - b.p[1] || 0.1,
            ox = (a.w + b.w) / 2 + G - Math.abs(dx),
            oy = (a.h + b.h) / 2 + G - Math.abs(dy),
            k = ox < oy ? 0 : 1,
            m = ((k ? oy : ox) / 2 + 0.5) * Math.sign(k ? dy : dx);
          a.p[k] += m;
          b.p[k] -= m;
        }
      if (!any) break;
    }
  };

  const finish = (M, nodes, byNm, notes) => {
    const id = {};
    nodes.forEach((n, i) => (id[n.nm] = 'i' + (i + 1).toString(36)));
    const x0 = Math.min(...nodes.map(n => n.p[0] - n.w / 2)),
      y0 = Math.min(...nodes.map(n => n.p[1] - n.h / 2)),
      x1 = Math.max(...nodes.map(n => n.p[0] + n.w / 2)) - x0;
    const out = nodes.map(n => {
      const o = {
        id: id[n.nm],
        type: n.type,
        x: Math.round((n.p[0] - n.w / 2 - x0) / 4) * 4 + 40,
        y: Math.round((n.p[1] - n.h / 2 - y0) / 4) * 4 + 40,
        w: n.w,
        h: n.h,
        props: n.props
      };
      for (const k of ['from', 'to']) if (o.type === 'flow') o.props[k] = id[o.props[k]] || '';
      const doc = n.cell && n.cell.v.doc;
      if (doc) o.meta = { note: doc.slice(0, 400) };
      return o;
    });
    const { t0 = 0, t1, dt } = M.sim,
      span = t1 - t0;
    const sim = {
      dt: dt > 0 ? dt : 0.125,
      method: M.sim.method || 'euler',
      speed: [0.25, 0.5, 1, 2, 4, 8].find(v => !(span / v > 25)) || 8
    };
    if (span > 0) sim.T = span;
    if (t0)
      notes.unshift(
        `The source runs from ${t0}${t1 > t0 ? ' to ' + t1 : ''}. EDDY counts from 0, so t = 0 here is ${t0}.`
      );
    const links = [],
      st = nodes.filter(n => n.type === 'stock' && n.cell && n.cell.v.key).slice(0, 5);
    if (st.length) {
      out.push({ id: 'iplot', type: 'plot', x: x1 + 120, y: 40, props: { legend: true } });
      st.forEach((n, i) => links.push({ id: 'il' + i, from: id[n.nm], to: 'iplot', sign: '', bend: 0 }));
    }
    const text = [
      `# IMPORTED FROM ${M.from.toUpperCase()}`,
      ...(notes.length ? notes : ['Everything was carried over.'])
    ];
    const shown = text.slice(0, 19);
    if (text.length > 19) shown.push(`… and ${text.length - 19} more`);
    out.push({
      id: 'inote',
      type: 'note',
      x: x1 + 120,
      y: 400,
      w: 420,
      h: Math.min(640, 50 + shown.reduce((h, l) => h + 15 * Math.ceil(l.length / 62), 0)),
      props: { text: shown.join('\n') }
    });
    const count = {};
    for (const n of nodes) count[n.type] = (count[n.type] || 0) + 1;
    return {
      doc: { v: E.FORMAT, title: M.title || 'imported model', nodes: out.map(E.unalias), links, sim },
      notes: notes.slice(),
      count,
      time: { start: t0, stop: Number.isFinite(t1) ? t1 : null, unit: M.sim.unit },
      from: M.from
    };
  };

  I.EXT = /\.(mdl|stmx|itmx|xmile|xml)$/i;
  // text of a model file -> {doc, notes, count, time, from}; throws a plain message when it is neither format
  // bytes to text: UTF-8, else the Windows encoding older Vensim files use
  I.text = buf => {
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(buf);
    } catch (e) {
      return new TextDecoder('windows-1252').decode(buf);
    }
  };
  I.read = (text, name = '') => {
    const s = String(text);
    const x = /^\s*(\ufeff)?\s*(<\?xml|<xmile)/i.test(s);
    if (!x && !/^\s*(\ufeff)?\{UTF-8\}|\\\\\\---\/\/\/|INTEG\s*\(|\|\s*$/i.test(s))
      throw new Error(
        'not a Vensim .mdl or XMILE file (binary .vmf, .vpm and .stm files cannot be read: save as .mdl or .stmx)'
      );
    const M = x ? readXmile(s) : readVensim(s);
    if (!M.vars.size) throw new Error('the file holds no model elements');
    M.title ||= name.replace(/^.*[\\/]/, '').replace(I.EXT, '');
    return write(M);
  };
})();
