// EDDY system dynamics engine (stocks, flows, variables, parameters), loop analysis, CLD signals.
'use strict';
(() => {
  const SD_TYPES = new Set(['stock', 'flow', 'var', 'lookup', 'param', 'delay', 'noise']);
  const sd = (E.sd = {
    t: 0,
    vals: {},
    hist: {},
    aux: {},
    ver: -1,
    order: [],
    err: null,
    nodes: [],
    over: null,
    noRecord: false,
    cells: [], // blocks that advance with the model: equation systems it reads or that read it, queues, populations
    mem: {}
  });
  sd.dt = () => (+E.doc.sim.dt > 0 ? +E.doc.sim.dt : 0.05);
  // the state of a joined block is kept in sd.vals under this key, so offline runs carry their own copy
  const key = n => '@' + n.id;
  sd.forget = n => {
    delete sd.vals[key(n)];
    if (!sd.isEl(n)) sd.ver = -1;
  };
  sd.put = (n, x) => {
    const rt = E.getRt(n);
    rt.x = x.slice();
    if (rt.joined) sd.vals[key(n)] = rt.x;
  };
  // delays and noise keep per-run state in sd.aux[name] so an offline run (sweep) can swap it out
  const STAGES = { smooth1: 1, smooth3: 3, pipeline: 0 };
  const stageKeys = n => {
    const k = STAGES[n.props.kind] || 0,
      o = [];
    for (let i = 1; i <= k; i++) o.push(n._nm + '~' + i);
    return o;
  };
  const rng = seed => {
    let a = seed >>> 0 || 1;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const gauss = r => {
    let u = 0;
    while (!u) u = r();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
  };
  sd.pval = p => (sd.over && p._nm in sd.over ? +sd.over[p._nm] : +p.props.value);
  sd.seedOff = 0;
  sd.isEl = n => SD_TYPES.has(n.type);
  sd.reset = () => {
    sd.blowup = null;
    E.seedRng(E.docSeed());
    sd.t = 0;
    sd.vals = {};
    sd.hist = {};
    sd.aux = {};
    sd.ver = -1;
    sd.initDone = false;
  };

  sd.compile = () => {
    if (sd.ver === E.version) return;
    sd.ver = E.version;
    sd.err = null;
    const all = E.sub.nodes(), // copies of submodels taken apart into their elements
      els = all.filter(sd.isEl);
    sd.nodes = els;
    const byName = {};
    sd.byName = byName;
    for (const n of els) {
      const rt = E.getRt(n);
      rt.err = null;
      rt.reads = null;
      if (/[^\w\s]/.test(String(n.props.name || '').trim())) {
        const list = /\[/.test(n.props.name);
        rt.err = `the name ${n.props.name} has characters equations cannot use${list ? ': for a list of values, use an ODE block with dx[i]/dt = …' : ''}`;
        delete n._nm;
        continue;
      }
      const nm = E.ident(n.props.name);
      if (E.RESERVED.has(nm)) {
        rt.err = `"${nm}" is a built-in name: rename this node`;
        delete n._nm;
        continue;
      }
      if (byName[nm]) {
        rt.err = 'duplicate name ' + nm;
        delete n._nm;
        continue;
      }
      byName[nm] = n;
      n._nm = nm;
      if (n.type === 'param' && n.props.unc)
        try {
          E.sysmap.spread(n.props.unc);
        } catch (e) {
          rt.err = e.message;
        }
    }
    // operator blocks (gain, PID, relay…) are visible to equations by name, read live each step
    sd.ext = E.doc.nodes
      .filter(m => E.type(m) && E.type(m).out && m.props.name)
      .map(m => [E.ident(m.props.name), m])
      .filter(([k]) => k && !byName[k]);
    const names = Object.keys(byName).concat(sd.ext.map(q => q[0]));
    sd.names = names;
    const known = new Set([...names, 't', 'dt', 'PI', 'true', 'false', 'Infinity', 'NaN']);
    const { find, use, done } = blocks(byName, known, all);
    const decl = src => {
      const ids = E.astNames(E.parse(src)).ids.filter(x => !E.RESERVED.has(x) && x !== 't' && x !== 'dt');
      return ids.length ? `const {${[...new Set(ids)].join(',')}}=$V;` : '';
    };
    const fn = src => E.mkfn(['$V', 't', 'dt'], decl(src) + `return (${E.prep(src)});`);
    // plain-language checks before compiling: unknown names and calls
    const check = (src, self) => {
      const { ids } = E.astNames(E.parse(src));
      use(ids, self);
      const miss = ids.filter(x => !known.has(x) && !find(x));
      if (miss.length) throw new Error(missing(miss));
    };
    const aux = [];
    for (const n of els) {
      const rt = E.getRt(n);
      if (rt.err) continue;
      try {
        if (n.type === 'lookup') {
          check(n.props.input || '0', rt);
          const pts = E.parsePts(n.props.pts);
          rt.pts = pts;
          if (pts.length < 2) throw new Error('needs at least two x:y points');
          rt.inFn = fn(n.props.input || '0');
          rt.fn = E.mkfn(
            ['$V', 't', 'dt'],
            decl(n.props.input || '0') + `return table((${E.prep(n.props.input || '0')}), ${pts.flat().join(',')});`
          );
          rt.deps = [...new Set(E.idents(n.props.input || '').filter(x => byName[x] && x !== n._nm))];
          aux.push(n);
        } else if (n.type === 'var' || n.type === 'flow') {
          check(n.props.eq || '0', rt);
          rt.fn = fn(n.props.eq || '0');
          rt.deps = [...new Set(E.idents(n.props.eq || '').filter(x => byName[x] && x !== n._nm))];
          aux.push(n);
        } else if (n.type === 'stock') {
          check(n.props.init || '0', rt);
          rt.initFn = fn(n.props.init || '0');
          rt.needs = E.idents(n.props.init || '').some(x => byName[x] && byName[x].type !== 'param');
        } else if (n.type === 'delay') {
          check(n.props.input || '0', rt);
          check(String(n.props.time ?? '1'), rt);
          rt.inFn = fn(n.props.input || '0');
          rt.Dfn = fn(String(n.props.time ?? '1'));
          rt.initFn = String(n.props.init ?? '').trim() ? fn(String(n.props.init)) : null;
          rt.deps = [
            ...new Set(
              E.idents((n.props.input || '') + ' ' + (n.props.time ?? '')).filter(x => byName[x] && x !== n._nm)
            )
          ];
        }
      } catch (e) {
        rt.err = e instanceof SyntaxError ? 'syntax: ' + e.message : e.message;
      }
    }
    for (const n of els)
      if (n.type === 'flow')
        for (const k of ['from', 'to'])
          if (String(n.props[k] || '').includes('/') && !E.byId(n.props[k]))
            E.getRt(n).err ||= `the stock this flow goes ${k} is no longer in its submodel: choose it again`;
    const cells = done();
    // topological order of auxiliaries (vars and flows); stocks and params are known
    const order = [],
      state = {};
    const visit = n => {
      if (state[n.id] === 2) return true;
      if (state[n.id] === 1) {
        E.getRt(n).err = 'algebraic loop through ' + (n._nm || E.nameOf(n));
        return false;
      }
      state[n.id] = 1;
      // values a block works out from the model come after the variables that block reads
      for (const m of E.getRt(n).reads || [])
        if (!visit(m)) {
          state[n.id] = 2;
          return false;
        }
      for (const d of (E.getRt(n).joined ? E.getRt(n).cell.ext : E.getRt(n).deps) || []) {
        const m = byName[d];
        if (m && (m.type === 'var' || m.type === 'flow' || m.type === 'lookup') && !visit(m)) {
          state[n.id] = 2;
          return false;
        }
      }
      state[n.id] = 2;
      order.push(n);
      return true;
    };
    aux.forEach(visit);
    sd.plan = order;
    sd.order = order.filter(sd.isEl);
    for (const nm of names) if (!(nm in sd.vals)) sd.vals[nm] = 0;
    const fresh = cells.filter(n => !(key(n) in sd.vals)),
      keep = new Set([...sd.pub.map(q => q.k), ...cells.map(key)]);
    for (const k of Object.keys(sd.vals)) {
      if (keep.has(k)) continue;
      const b = byName[k.split('~')[0]];
      if (!b || (k.includes('~') && b.type !== 'delay')) delete sd.vals[k];
    }
    for (const n of els)
      if (n.type === 'delay' && n._nm && sd.aux[n._nm] && stageKeys(n).some(k => !(k in sd.vals))) delete sd.aux[n._nm];
    // new stocks take their initial value
    sd.settle(
      els.filter(n => n.type === 'stock' && n._nm && E.getRt(n).initFn && !E.getRt(n).inited),
      false,
      fresh
    );
    for (const n of fresh) show(n);
  };
  const missing = miss => {
    const near = miss.map(x => sd.clash.get(x)).find(Boolean);
    if (near)
      return `"${near.name}" is in more than one block (${near.of.join(', ')}): name the blocks and write ${near.eg}`;
    return `${miss.map(x => '"' + x + '"').join(', ')} ${miss.length > 1 ? 'are' : 'is'} not defined: add ${miss.length > 1 ? 'them' : 'it'} as a parameter or variable, or check the spelling`;
  };
  // ---------- blocks and the model ----------
  // The values of a block can be used in any equation: x when only one block has an x, and block_x always.
  // A block with a cell (equation system, queue, population) then advances with the model, step by step, in
  // live runs, sweeps and fits alike. Other blocks keep their own clock and give their present value.
  const blocks = (byName, known, all) => {
    const table = new Map(),
      users = [];
    sd.clash = new Map();
    const offer = (n, name, q) => {
      const own = n.virt ? n.virt.nm : n.label || n.props.name,
        pre = own ? E.ident(own) + '_' : null;
      const put = (k, bare) => {
        if (known.has(k) || E.RESERVED.has(k)) return;
        const was = table.get(k);
        if (!was) table.set(k, { k, n, ...q });
        else if (was.n !== n && bare) {
          const c = sd.clash.get(k) || { name: k, of: [E.nameOf(was.n)], eg: `<name>_${k}` };
          c.of.push(E.nameOf(n));
          sd.clash.set(k, c);
        }
      };
      if (pre) put(pre + name, false);
      put((n.virt ? n.virt.scope : '') + name, true);
    };
    for (const n of all) {
      const t = E.type(n);
      if (!t || t.sink || n.type === 'sub' || sd.isEl(n) || !t.series) continue;
      const rt = E.getRt(n);
      if (rt.unmet) rt.err = rt.unmet = null;
      rt.reads = null;
      if (rt.cell) for (const [name, e] of rt.cell.named) offer(n, name, { c: rt.cell, e });
      else if (!t.cell && !rt.err)
        for (const q of t.series(n) || []) if (/^[A-Za-z_]\w*$/.test(q.name)) offer(n, q.name, { held: q.name });
    }
    for (const k of sd.clash.keys()) table.delete(k);
    const wanted = new Map(),
      joined = new Set();
    const find = x => table.get(x);
    const join = n => {
      if (joined.has(n)) return;
      joined.add(n);
      use(E.getRt(n).cell.ext, E.getRt(n));
    };
    const use = (ids, rt) => {
      for (const x of ids) {
        const q = !known.has(x) && find(x);
        if (!q) continue;
        wanted.set(x, q);
        if (!q.c) continue;
        if (rt && q.e.late) (rt.reads ||= new Set()).add(q.n);
        join(q.n);
      }
    };
    const done = () => {
      for (const n of all) {
        const c = !sd.isEl(n) && E.getRt(n).cell;
        if (c && (n.virt || c.always || c.ext.length)) join(n);
      }
      sd.cells = [];
      for (const n of all) {
        let rt = sd.isEl(n) ? {} : E.getRt(n);
        if (!rt.cell) continue;
        const on = joined.has(n);
        // a block that joins, leaves or was cleared starts again from its starting values
        if (!!rt.joined !== on || (on && !(key(n) in sd.vals) && rt.t > 0)) {
          const reads = rt.reads;
          E.rt.delete(n.id);
          delete sd.vals[key(n)];
          rt = E.getRt(n);
          rt.joined = on;
          rt.reads = reads;
          if (!rt.cell) continue;
        }
        if (!on) continue;
        const miss = rt.cell.ext.filter(x => !known.has(x) && !find(x));
        if (miss.length) {
          rt.err = missing(miss);
          rt.unmet = true;
          continue;
        }
        sd.cells.push(n);
      }
      const live = new Set(sd.cells);
      // everything a joined block offers is kept up to date (long lists: the first 64), plus what is asked for
      const pub = new Map(wanted);
      for (const n of sd.cells) {
        let k = 0;
        for (const [name, q] of table) if (q.n === n && k++ < 64) pub.set(name, q);
      }
      sd.used = new Set(wanted.keys());
      sd.pub = [...pub.values()].filter(q => !q.c || live.has(q.n)).map(q => ({ ...q, c: q.c && E.getRt(q.n).cell }));
      sd.held = sd.pub.filter(q => q.held);
      return sd.cells;
    };
    return { find, use, done };
  };
  const cellOf = n => E.getRt(n).cell;
  const publish = (n, V, t, late) => {
    const s = V[key(n)];
    let get = null;
    if (s === undefined) return;
    for (const q of sd.pub) if (q.n === n && !!q.e.late === late) V[q.k] = (get ||= cellOf(n).read(s, V, t))(q.e);
  };
  const readHeld = V => {
    for (const q of sd.held) {
      const y = E.type(q.n)
        .series(q.n)
        .find(s => s.name === q.held)?.y;
      V[q.k] = y?.length ? y[y.length - 1] : 0;
    }
  };
  // the live copy: what the block draws and plots
  const show = n => {
    const rt = E.getRt(n);
    rt.t = sd.t;
    rt.cell.show(sd.vals[key(n)], sd.t);
  };
  // starting values. A stock may start from a variable or another stock ("init = coverage * demand"), so
  // stocks and variables are worked out in turn until the stocks stop changing
  sd.settle = (stocks, all, cells = sd.cells) => {
    sd.h = +E.doc.sim.dt || 0.05; // the first rates are limited for the coming step
    readHeld(sd.vals);
    const deep = stocks.some(n => E.getRt(n).needs) || cells.some(n => cellOf(n).ext.length),
      had = new Set(Object.keys(sd.aux)),
      rs = E.rngState();
    for (let i = 0; ; i++) {
      const was = stocks.map(n => sd.vals[n._nm]);
      stocks.forEach(sd.initStock);
      if (deep && i) for (const k of Object.keys(sd.aux)) if (all || !had.has(k)) delete sd.aux[k];
      E.rngState(rs);
      for (const n of cells) sd.vals[key(n)] = cellOf(n).start(sd.vals);
      sd.initAux(sd.vals, all);
      sd.evalAux(sd.vals, sd.t);
      if (!deep || i > stocks.length + 2 || (i && stocks.every((n, j) => Object.is(sd.vals[n._nm], was[j])))) break;
    }
    // the first rates shown are the ones a stock that cannot go negative allows, as in every later step
    const d = Object.fromEntries(sd.stocks().map(n => [n._nm, 0]));
    for (const x of sd.limit(sd.vals, d)) if (x.q !== x.v) sd.vals[x.nm] = x.q;
  };
  sd.initStock = n => {
    const rt = E.getRt(n);
    try {
      const V = Object.assign({}, sd.vals);
      for (const p of sd.nodes) if (p.type === 'param') V[p._nm] = sd.pval(p);
      sd.vals[n._nm] = sd.over && n._nm in sd.over ? +sd.over[n._nm] : +rt.initFn(V, 0, 0) || 0;
      rt.inited = true;
    } catch (e) {
      rt.err = e.message;
    }
  };
  // create missing delay / noise state; all = true rebuilds everything (restart, offline runs)
  sd.initAux = (V, all) => {
    const need = sd.nodes.filter(
      n =>
        (n.type === 'delay' || n.type === 'noise') &&
        n._nm &&
        !E.getRt(n).err &&
        (all ||
          !sd.aux[n._nm] ||
          sd.aux[n._nm].kind !== n.props.kind ||
          (n.type === 'noise' && sd.aux[n._nm].seed !== +n.props.seed) ||
          sd.aux[n._nm].type !== n.type)
    );
    if (!need.length) return;
    for (const n of need)
      if (n.type === 'noise') {
        const a = (sd.aux[n._nm] = {
          type: 'noise',
          kind: n.props.kind,
          seed: +n.props.seed,
          r: rng((+n.props.seed || 1) + 7919 * sd.seedOff),
          x: 0
        });
        if (a.kind === 'white') a.x = gauss(a.r);
      }
    const W = Object.assign({}, V);
    sd.evalAux(W, sd.t);
    for (const n of need)
      if (n.type === 'delay') {
        const rt = E.getRt(n);
        let v0 = 0;
        try {
          v0 = +(rt.initFn ? rt.initFn(W, sd.t, E.doc.sim.dt) : rt.inFn(W, sd.t, E.doc.sim.dt));
        } catch (e) {
          rt.err = 'eval: ' + e.message;
        }
        if (!Number.isFinite(v0)) v0 = 0;
        sd.aux[n._nm] = { type: 'delay', kind: n.props.kind, v0, bt: [], bu: [] };
        for (const k of stageKeys(n)) V[k] = v0;
      }
  };
  const delayTime = (n, V, t) => {
    try {
      const d = +E.getRt(n).Dfn(V, t, E.doc.sim.dt);
      return Number.isFinite(d) ? Math.max(d, 1e-9) : 1;
    } catch (e) {
      return 1;
    }
  };
  const lookup = (a, tau) => {
    const T = a.bt,
      U = a.bu;
    if (!T.length || tau < T[0]) return a.v0;
    if (tau >= T[T.length - 1]) return U[U.length - 1];
    let lo = 0,
      hi = T.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (T[m] <= tau) lo = m;
      else hi = m;
    }
    const f = (tau - T[lo]) / (T[hi] - T[lo] || 1);
    return U[lo] + f * (U[hi] - U[lo]);
  };
  sd.evalAux = (V, t) => {
    E.wn.k = 0;
    for (const n of sd.nodes) if (n.type === 'param' && n._nm) V[n._nm] = sd.pval(n);
    for (const [k, m] of sd.ext || []) V[k] = E.type(m).out(m) || 0;
    for (const n of sd.nodes) {
      if (!n._nm) continue;
      const a = sd.aux[n._nm];
      if (n.type === 'noise') V[n._nm] = (+n.props.mean || 0) + (+n.props.sd || 0) * (a ? a.x : 0);
      else if (n.type === 'delay') {
        const ks = stageKeys(n);
        V[n._nm] = ks.length ? (V[ks[ks.length - 1]] ?? 0) : a ? lookup(a, t - (a.D ?? delayTime(n, V, t))) : 0;
      }
    }
    for (const n of sd.cells) publish(n, V, t, false);
    const dt = E.doc.sim.dt;
    for (const n of sd.plan) {
      const rt = E.getRt(n);
      if (rt.cell) {
        publish(n, V, t, true);
        continue;
      }
      if (!rt.fn) continue;
      try {
        const v = rt.fn(V, t, dt);
        V[n._nm] = typeof v === 'number' ? v : +v;
        if (rt.err && rt.err.startsWith('eval')) rt.err = null;
      } catch (e) {
        rt.err = 'eval: ' + e.message;
        V[n._nm] = NaN;
      }
    }
  };
  sd.stocks = () => sd.nodes.filter(n => n.type === 'stock' && n._nm);
  sd.keys = () =>
    sd
      .stocks()
      .map(s => s._nm)
      .concat(sd.nodes.filter(n => n.type === 'delay' && n._nm && !E.getRt(n).err).flatMap(stageKeys));
  sd.deriv = (V, t) => {
    sd.evalAux(V, t);
    const d = {};
    for (const s of sd.stocks()) d[s._nm] = 0;
    for (const n of sd.cells) if (cellOf(n).deriv) d[key(n)] = cellOf(n).deriv(V[key(n)], V, t, sd.h);
    for (const n of sd.nodes)
      if (n.type === 'delay' && n._nm && !E.getRt(n).err) {
        const ks = stageKeys(n);
        if (!ks.length) continue;
        const rt = E.getRt(n);
        let u = 0;
        try {
          u = +rt.inFn(V, t, E.doc.sim.dt);
        } catch (e) {
          rt.err = 'eval: ' + e.message;
        }
        const tau = delayTime(n, V, t) / ks.length;
        ks.forEach((k, i) => {
          d[k] = ((i ? V[ks[i - 1]] : u) - V[k]) / tau;
        });
      }
    // a non-negative stock cannot give more than it holds plus what flows in this step: outflows are
    // scaled down together and the same limited amount reaches the other end, so nothing is created
    const fl = sd.limit(V, d);
    for (const x of fl) {
      if (x.a) d[x.a] -= x.q;
      if (x.b) d[x.b] += x.q;
    }
    return d;
  };
  sd.limit = (V, d) => {
    const fl = [];
    for (const f of sd.nodes)
      if (f.type === 'flow' && f._nm) {
        const v = +V[f._nm],
          a = E.byId(f.props.from),
          b = E.byId(f.props.to);
        fl.push({ nm: f._nm, v, q: v, a: a && a._nm in d ? a._nm : null, b: b && b._nm in d ? b._nm : null });
      }
    const h = sd.h > 0 ? sd.h : +E.doc.sim.dt || 0.05;
    for (let pass = 0; pass < 2; pass++) {
      const inn = {},
        out = {};
      for (const x of fl) {
        if (!Number.isFinite(x.q)) continue;
        const m = Math.abs(x.q);
        const src = x.q >= 0 ? x.a : x.b,
          dst = x.q >= 0 ? x.b : x.a;
        if (src) out[src] = (out[src] || 0) + m;
        if (dst) inn[dst] = (inn[dst] || 0) + m;
      }
      const k = {};
      let served = false;
      for (const s of sd.stocks())
        if (s.props.nonneg && out[s._nm] > 0) {
          const avail = Math.max(0, +V[s._nm] || 0) / h + (inn[s._nm] || 0);
          if (out[s._nm] <= avail) continue;
          if (s.props.short !== 'in order') k[s._nm] = avail / out[s._nm];
          else {
            // first come, first served: inflows running backwards, then outflows, in the order of the document
            let left = avail;
            served = true;
            for (const back of [true, false])
              for (const x of fl)
                if (back ? x.b === s._nm && x.v < 0 : x.a === s._nm && x.v >= 0) {
                  const m = Math.min(Math.abs(x.q), left);
                  left -= m;
                  x.q = Math.sign(x.v) * m;
                }
          }
        }
      if (!served && !Object.keys(k).length) break;
      for (const x of fl) {
        const src = x.v >= 0 ? x.a : x.b;
        if (src in k) x.q *= k[src];
      }
    }
    return fl;
  };
  sd.step = h => {
    const S = sd.stocks(),
      K = sd.keys(),
      C = sd.cells.filter(n => cellOf(n).deriv).map(key);
    if (
      !K.length &&
      !sd.cells.length &&
      !sd.order.length &&
      !sd.nodes.some(n => n.type === 'noise' || n.type === 'delay')
    ) {
      sd.t += h;
      return;
    }
    const V = sd.vals,
      t = sd.t,
      method = E.doc.sim.method;
    sd.h = h;
    E.wn.begin(h);
    if (sd.held.length) readHeld(V);
    // noise is held constant across one step, then advanced
    for (const n of sd.nodes)
      if (n.type === 'noise' && n._nm) {
        const a = sd.aux[n._nm];
        if (!a) continue;
        const g = gauss(a.r),
          tau = Math.max(1e-6, +n.props.tau || 1);
        if (a.kind === 'white') a.x = g;
        else if (a.kind === 'uniform') a.x = (a.r() * 2 - 1) * Math.sqrt(3);
        else if (a.kind === 'walk') a.x += Math.sqrt(h) * g;
        else {
          const e = Math.exp(-h / tau);
          a.x = a.x * e + Math.sqrt(1 - e * e) * g;
        } // pink / Ornstein-Uhlenbeck, unit stationary sd
      }
    const add = (base, d, k) => {
      const o = Object.assign({}, base);
      for (const s of K) o[s] = base[s] + k * d[s];
      for (const c of C) o[c] = base[c].map((v, i) => v + k * d[c][i]);
      return o;
    };
    let next;
    // nothing flows (a queue or a population with variables around it): there is nothing to integrate
    if (!K.length && !C.length) next = Object.assign({}, V);
    else if (method === 'euler') {
      const d = sd.deriv(Object.assign({}, V), t);
      next = add(V, d, h);
    } else if (method === 'stiff') {
      const flat = o => K.map(k => o[k]).concat(...C.map(c => o[c]));
      const wide = x => {
        const o = Object.assign({}, V);
        let i = 0;
        for (const k of K) o[k] = x[i++];
        for (const c of C) o[c] = x.slice(i, (i += V[c].length));
        return o;
      };
      next = wide(E.stiff((x, P, t) => flat(sd.deriv(wide(x), t)), flat(V), null, t, h, sd.mem));
    } else {
      const k1 = sd.deriv(Object.assign({}, V), t),
        k2 = sd.deriv(add(V, k1, h / 2), t + h / 2),
        k3 = sd.deriv(add(V, k2, h / 2), t + h / 2),
        k4 = sd.deriv(add(V, k3, h), t + h);
      next = Object.assign({}, V);
      for (const s of K) next[s] = V[s] + (h / 6) * (k1[s] + 2 * k2[s] + 2 * k3[s] + k4[s]);
      for (const c of C)
        next[c] = V[c].map((v, i) => v + (h / 6) * (k1[c][i] + 2 * k2[c][i] + 2 * k3[c][i] + k4[c][i]));
    }
    for (const s of S) if (s.props.nonneg && next[s._nm] < 0) next[s._nm] = 0;
    // a value that leaves the finite range or jumps past 1e18 is almost always a step that is too large
    // for the model (stiffness) or a runaway loop: stop here, keep the last good state and say why
    for (const k of K.concat(C)) {
      const v = C.includes(k) ? (next[k].find(v => !(Math.abs(v) <= 1e18)) ?? 0) : next[k];
      if (!Number.isFinite(v) || Math.abs(v) > 1e18) {
        const node = k[0] === '@' ? E.byId(k.slice(1)) : sd.byName[k.split('~')[0]],
          nm = k[0] === '@' ? E.nameOf(node) : k.split('~')[0],
          big = Number.isFinite(v);
        const msg =
          `${nm} ${big ? 'passed 1e18' : 'became ' + v} at t = ${E.fmt ? E.fmt(t) : t}. ` +
          (method === 'euler'
            ? `Euler with dt = ${h} is likely unstable here: switch to RK4 or reduce dt.`
            : `Reduce dt (now ${h})${method === 'stiff' ? '' : ', try the stiff method,'} or check for a runaway reinforcing loop.`);
        if (node) E.getRt(node).err = 'unstable: ' + msg;
        sd.blowup = { name: nm, t, msg };
        if (!sd.noRecord) E.doc.sim.sdPaused = true;
        return;
      }
    }
    sd.t = t + h;
    // blocks that move in whole steps (maps, queues, populations) use the values at the start of the step
    for (const n of sd.cells) if (cellOf(n).hop) next[key(n)] = cellOf(n).hop(next[key(n)], V, t, h, next);
    // pipeline delays: remember the input, then read it back D later
    for (const n of sd.nodes)
      if (n.type === 'delay' && n.props.kind === 'pipeline' && n._nm) {
        const a = sd.aux[n._nm],
          rt = E.getRt(n);
        if (!a || rt.err) continue;
        try {
          a.bt.push(t);
          a.bu.push(+rt.inFn(V, t, E.doc.sim.dt));
        } catch (e) {
          rt.err = 'eval: ' + e.message;
        }
        a.D = delayTime(n, V, t);
        // the delay time may grow again later, so old input is only dropped once there is a lot of it
        while (a.bt.length > 20000 && a.bt[1] < sd.t - a.D - h) {
          a.bt.shift();
          a.bu.shift();
        }
      }
    sd.evalAux(next, sd.t);
    for (const x of sd.limit(next, Object.fromEntries(S.map(s => [s._nm, 0])))) if (x.q !== x.v) next[x.nm] = x.q;
    E.wn.h = 0;
    sd.vals = next;
    if (!sd.noRecord) sd.record();
  };
  sd.record = () => {
    for (const nm of sd.names || []) {
      (sd.hist[nm] = sd.hist[nm] || new E.Hist()).push(sd.t, sd.vals[nm]);
    }
    if (sd.t > 0) sd.cells.forEach(show);
  };
  sd.restart = () => {
    sd.blowup = null;
    E.seedRng(E.docSeed());
    sd.t = 0;
    sd.hist = {};
    for (const n of sd.nodes) {
      const rt = E.getRt(n);
      rt.inited = false;
    }
    sd.aux = {};
    sd.mem = {};
    for (const n of sd.cells) {
      delete sd.vals[key(n)];
      E.rt.delete(n.id);
    }
    sd.ver = -1;
    sd.compile();
    sd.record();
  };
  // run the model offline from t = 0 with some parameters overridden; live state is untouched
  // at = sorted times to read (between steps: straight line); without it about 300 even samples.
  // over may also name a stock: that sets its starting value. If the run blows up, later `at` values are NaN.
  sd.run = (over, T, outs, seedOff = 0, maxSteps = 4000, at = null) => {
    sd.compile();
    const rs = E.rngState();
    E.seedRng(E.docSeed() + 7919 * seedOff);
    const keep = {
        t: sd.t,
        vals: sd.vals,
        hist: sd.hist,
        aux: sd.aux,
        mem: sd.mem,
        over: sd.over,
        seedOff: sd.seedOff,
        nr: sd.noRecord,
        blowup: sd.blowup
      },
      inited = sd.nodes.map(n => E.getRt(n).inited),
      all = sd.nodes.concat(sd.cells),
      errs = all.map(n => E.getRt(n).err);
    const res = {};
    for (const o of outs) res[o] = { t: [], y: [] };
    try {
      sd.over = over;
      sd.blowup = null;
      sd.seedOff = seedOff;
      sd.noRecord = true;
      sd.t = 0;
      sd.hist = {};
      sd.aux = {};
      sd.mem = {};
      sd.vals = {};
      for (const nm of sd.names || []) sd.vals[nm] = 0;
      sd.settle(
        sd.nodes.filter(n => n.type === 'stock' && n._nm && E.getRt(n).initFn),
        true
      );
      const h = +E.doc.sim.dt > 0 ? +E.doc.sim.dt : 0.05,
        N = Math.min(maxSteps, Math.ceil(T / h)),
        every = Math.max(1, Math.floor(N / 300));
      const rec = () => {
        for (const o of outs) {
          res[o].t.push(sd.t);
          res[o].y.push(sd.vals[o]);
        }
      };
      if (at) {
        let k = 0,
          prev = outs.map(o => sd.vals[o]);
        const put = (t, f) => outs.forEach((o, j) => (res[o].t.push(t), res[o].y.push(f(j))));
        for (; k < at.length && at[k] <= 0; k++) put(at[k], j => (at[k] < 0 ? NaN : prev[j]));
        for (let i = 1; i <= N && k < at.length; i++) {
          const t0 = sd.t;
          sd.step(h);
          if (sd.blowup) break;
          const now = outs.map(o => sd.vals[o]);
          for (; k < at.length && at[k] <= sd.t + 1e-9 * h; k++) {
            const u = Math.min(1, (at[k] - t0) / h);
            put(at[k], j => prev[j] + u * (now[j] - prev[j]));
          }
          prev = now;
        }
        for (; k < at.length; k++) put(at[k], () => NaN);
        return res;
      }
      rec();
      for (let i = 1; i <= N; i++) {
        sd.step(h);
        if (i % every === 0 || i === N) rec();
      }
    } finally {
      E.rngState(rs);
      sd.t = keep.t;
      sd.vals = keep.vals;
      sd.hist = keep.hist;
      sd.aux = keep.aux;
      sd.mem = keep.mem;
      sd.over = keep.over;
      sd.seedOff = keep.seedOff;
      sd.noRecord = keep.nr;
      sd.blowup = keep.blowup; // an offline run that goes unstable says nothing about the live one
      sd.nodes.forEach((n, i) => {
        E.getRt(n).inited = inited[i];
      });
      all.forEach((n, i) => (E.getRt(n).err = errs[i]));
    }
    return res;
  };
  // accuracy check: rerun from t = 0 with dt and dt/2 and compare every stock. A big gap means dt is too large.
  sd.dtCheck = T => {
    sd.compile();
    const sure = new Set(sd.cells.filter(n => cellOf(n).deriv && !cellOf(n).noisy)),
      stocks = sd.nodes
        .filter(n => n.type === 'stock' && n._nm)
        .map(n => n._nm)
        .concat(sd.pub.filter(q => sure.has(q.n) && q.e.i < 8).map(q => q.k));
    if (!stocks.length) return null;
    const s = E.doc.sim,
      h0 = +s.dt > 0 ? +s.dt : 0.05;
    T = T || Math.max(10, Math.min(200, sd.t || 20));
    const run = h => {
      s.dt = h;
      try {
        return sd.run(null, T, stocks, 0, 200000);
      } finally {
        s.dt = h0;
      }
    };
    const a = run(h0),
      b = run(h0 / 2);
    let worst = { nm: null, rel: 0 };
    for (const nm of stocks) {
      const ya = a[nm].y,
        yb = b[nm].y,
        va = ya[ya.length - 1],
        vb = yb[yb.length - 1];
      let sc = 0;
      for (const v of yb) if (Number.isFinite(v)) sc = Math.max(sc, Math.abs(v));
      sc = sc || 1;
      const rel = Number.isFinite(va) && Number.isFinite(vb) ? Math.abs(va - vb) / sc : Infinity;
      if (rel > worst.rel || worst.nm === null) worst = { nm, rel };
    }
    return { T, h: h0, ...worst, ok: worst.rel < 0.01 };
  };
  sd.series = n => {
    const h = sd.hist[n._nm];
    return h ? [{ name: n._nm, t: h.t, y: h.y }] : [];
  };

  // ---------- loops ----------
  const loops = (E.loops = { list: [], implicit: [], hiEdges: new Set(), ver: -1, sel: -1 });
  const top = id => String(id).split('/')[0];
  loops.edges = () => {
    const ed = [];
    const have = new Set();
    for (const l of E.sub.links()) {
      const a = E.byId(l.from),
        b = E.byId(l.to);
      if (!a || !b || a.type === 'sub' || b.type === 'sub' || E.type(b).sink || E.type(a).fc || E.type(b).fc) continue;
      if (a.type === 'flow' && (a.props.to === b.id || a.props.from === b.id)) continue; // the pipe counts, once
      ed.push({ from: l.from, to: l.to, sign: l.sign === '-' ? -1 : 1 });
      have.add(l.from + '>' + l.to);
    }
    for (const f of E.sub.nodes())
      if (f.type === 'flow') {
        if (f.props.to && E.byId(f.props.to)) ed.push({ from: f.id, to: f.props.to, sign: 1, pipe: true });
        if (f.props.from && E.byId(f.props.from)) ed.push({ from: f.id, to: f.props.from, sign: -1, pipe: true });
      }
    // implicit equation dependencies, polarity from the numerical partial derivative now
    const imp = [];
    // who provides a name: an element, or a block that publishes it
    const giver = d => sd.byName[d] || (sd.pub || []).find(q => q.k === d)?.n;
    // rt.deps lists elements only (it sets the order of work); add the names that blocks provide
    const reads = n => [
      ...(E.getRt(n).deps || []),
      ...E.idents(String(n.props.eq || n.props.input || '')).filter(x => !sd.byName[x] && giver(x))
    ];
    // each pair once, however many names pass between the two
    const add = (src, n, sign) => {
      if (have.has(src.id + '>' + n.id)) return;
      have.add(src.id + '>' + n.id);
      imp.push({ from: src.id, to: n.id, sign, implicit: true });
    };
    if (sd.byName)
      for (const n of sd.order) {
        const rt = E.getRt(n);
        if (!rt.fn) continue;
        for (const d of reads(n)) {
          const src = giver(d);
          if (!src || have.has(src.id + '>' + n.id)) continue;
          let sign = 1;
          try {
            const V = Object.assign({}, sd.vals),
              base = rt.fn(V, sd.t, E.doc.sim.dt),
              h = 1e-4 * Math.max(1, Math.abs(V[d] || 0));
            V[d] += h;
            const dv = rt.fn(V, sd.t, E.doc.sim.dt) - base;
            sign = dv < 0 ? -1 : 1;
          } catch (e) {}
          add(src, n, sign);
        }
      }
    if (sd.byName)
      for (const n of sd.nodes)
        if (n.type === 'delay')
          for (const d of reads(n)) {
            const src = giver(d);
            if (src) add(src, n, 1);
          }
    // what a block reads: its many outputs share no one sign, so the edge is + until the user links it with −
    if (sd.byName)
      for (const n of sd.cells || [])
        for (const d of E.getRt(n).cell?.ext || []) {
          const src = giver(d);
          if (src && src !== n) add(src, n, 1);
        }
    // on the canvas an element inside a copy of a submodel stands at the copy: one arrow for each pair, and none
    // within a copy
    const drawn = new Map(E.doc.links.map(l => [l.from + '>' + l.to, 1]));
    loops.implicit = [];
    for (const e of imp) {
      const from = top(e.from),
        to = top(e.to),
        k = from + '>' + to;
      if (from === to || drawn.has(k)) continue;
      drawn.set(k, 1);
      loops.implicit.push({ id: 'imp' + from + to, from, to, sign: e.sign < 0 ? '-' : '+', bend: 0.08 });
    }
    return ed.concat(imp);
  };
  loops.compute = () => {
    const ed = loops.edges();
    const ids = [...new Set(ed.flatMap(e => [e.from, e.to]))],
      idx = new Map(ids.map((id, i) => [id, i]));
    const adj = ids.map(() => []);
    for (const e of ed) adj[idx.get(e.from)].push([idx.get(e.to), e.sign]);
    const out = [];
    for (let s = 0; s < ids.length && out.length < 300; s++) {
      const path = [s],
        signs = [],
        onPath = new Set([s]);
      const dfs = u => {
        if (out.length >= 300 || path.length > 14) return;
        for (const [v, sg] of adj[u]) {
          if (v === s) {
            out.push({ nodes: path.map(i => ids[i]), sign: signs.concat(sg).reduce((a, b) => a * b, 1) });
            continue;
          }
          if (v < s || onPath.has(v)) continue;
          path.push(v);
          signs.push(sg);
          onPath.add(v);
          dfs(v);
          path.pop();
          signs.pop();
          onPath.delete(v);
        }
      };
      dfs(s);
    }
    let r = 0,
      b = 0;
    out.sort((a, c) => a.nodes.length - c.nodes.length);
    for (const L of out) L.label = L.sign > 0 ? 'R' + ++r : 'B' + ++b;
    loops.list = out;
  };
  loops.update = force => {
    if (!force && loops.ver === E.version) return;
    loops.ver = E.version;
    sd.compile();
    loops.compute();
    loops.select(loops.sel);
  };
  loops.select = i => {
    loops.sel = i;
    loops.hiEdges = new Set();
    const L = loops.list[i];
    if (!L) return;
    L.nodes.forEach((a, k) => {
      const b = L.nodes[(k + 1) % L.nodes.length];
      loops.hiEdges.add(a + '>' + b);
      loops.hiEdges.add(top(a) + '>' + top(b));
    });
  };
  loops.drawLabels = (ctx, vis) => {
    const put = [],
      boxes = E.doc.nodes.filter(n => n.type !== 'frame' && vis(n));
    // a mark hides nothing: true when it is clear of every node and of the marks already drawn
    const clear = (x, y) =>
      put.every(p => Math.hypot(p[0] - x, p[1] - y) > 27) &&
      boxes.every(n => x + 14 < n.x || x - 14 > n.x + n.w || y + 14 < n.y || y - 14 > n.y + n.h);
    loops.list.forEach((L, i) => {
      const ns = L.nodes.map(E.byId).filter(Boolean);
      if (ns.length < 2 || !ns.every(vis)) return;
      // a loop wholly inside one copy of a submodel is shown when the submodel is open, and in the loop list
      if (loops.sel !== i && ns.every(n => n.virt && n.virt.host === ns[0].virt?.host)) return;
      if (loops.list.length > 12 && loops.sel !== i && ns.length > 4) return;
      let cx = 0,
        cy = 0;
      for (const n of ns) {
        const c = E.R.center(n);
        cx += c[0];
        cy += c[1];
      }
      cx /= ns.length;
      cy /= ns.length;
      // start at the middle of the loop and spiral out to the nearest clear spot
      const ox = cx,
        oy = cy;
      for (let k = 0; k < 160 && !clear(cx, cy); k++) {
        const r = 6 + k * 1.2;
        cx = ox + r * Math.cos(k * 2.4);
        cy = oy + r * Math.sin(k * 2.4);
      }
      if (!clear(cx, cy)) [cx, cy] = [ox, oy];
      put.push([cx, cy]);
      const hi = loops.sel === i;
      ctx.save();
      ctx.lineWidth = hi ? 2 : 1.2;
      ctx.strokeStyle = '#000';
      ctx.fillStyle = hi ? '#000' : '#fff';
      ctx.beginPath();
      ctx.arc(cx, cy, 11, 0, 7);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy, 11, -Math.PI * 0.35, Math.PI * 1.45);
      ctx.stroke();
      const ax = cx + 11 * Math.cos(-Math.PI * 0.35),
        ay = cy + 11 * Math.sin(-Math.PI * 0.35);
      E.R.arrowHead(ctx, ax, ay, -Math.PI * 0.35 - Math.PI / 2 + Math.PI, 5);
      E.R.text(ctx, L.label, cx, cy + 0.5, 9, { w: 700, a: 'center', b: 'middle', c: hi ? '#fff' : '#000' });
      ctx.restore();
    });
  };

  // ---------- LOOPY-style signals on causal links ----------
  const sig = (E.signals = { list: [] });
  sig.fire = (id, s) => {
    const n = E.byId(id);
    if (!n) return;
    sig.arrive(n, s, 1);
  };
  sig.arrive = (n, s, amp) => {
    const rt = E.getRt(n);
    if (n.type === 'concept') {
      rt.level = Math.max(0, Math.min(1, (rt.level ?? n.props.init) + s * amp * 0.18));
      rt.flash = 1;
      rt.lastSign = s;
    }
    if (amp < 0.1 || sig.list.length > 400) return;
    for (const l of E.doc.links)
      if (l.from === n.id) {
        const b = E.byId(l.to);
        if (!b || E.type(b).sink) continue;
        sig.list.push({ l: l.id, p: 0, s: s * (l.sign === '-' ? -1 : 1), amp: amp * (n.props.decay ?? 0.85) });
      }
  };
  sig.tick = dt => {
    const cur = sig.list;
    sig.list = [];
    for (const g of cur) {
      const l = E.linkById(g.l);
      if (!l) continue;
      const geo = E.R.linkGeom(l);
      if (!geo) continue;
      const len = geo.L * (geo.t1 - geo.t0) || 50,
        v = 170 / (l.delay ? 4 : 1);
      g.p += (dt * v) / len;
      if (g.p >= 1) sig.arrive(E.byId(l.to), g.s, g.amp);
      else sig.list.push(g);
    }
    for (const n of E.doc.nodes)
      if (n.type === 'concept') {
        const rt = E.getRt(n);
        if (rt.flash) rt.flash = Math.max(0, rt.flash - dt * 2.5);
      }
  };
  sig.draw = ctx => {
    for (const g of sig.list) {
      const l = E.linkById(g.l);
      if (!l) continue;
      const geo = E.R.linkGeom(l);
      if (!geo) continue;
      const p = geo.at(geo.t0 + (geo.t1 - geo.t0) * Math.min(1, g.p));
      const r = 4 + 5 * g.amp;
      ctx.save();
      ctx.fillStyle = g.s > 0 ? '#000' : '#fff';
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p[0], p[1], r, 0, 7);
      ctx.fill();
      ctx.stroke();
      E.R.text(ctx, g.s > 0 ? '+' : '−', p[0], p[1] + 0.5, 9, {
        w: 700,
        a: 'center',
        b: 'middle',
        c: g.s > 0 ? '#fff' : '#000'
      });
      ctx.restore();
    }
  };

  // ---------- one step of wall time dt for the whole document ----------
  // Shared by the app's frame loop, the gallery thumbnails and the MCP server, so all three run the same engine.
  // SD integrates with fixed h from an accumulator; every other node gets dt (already scaled by speed) in its tick.
  let sdAcc = 0;
  E.simReset = () => {
    sdAcc = 0;
  };
  E.simStep = dt => {
    const sim = E.doc.sim,
      speed = +sim.speed || 1;
    if (!sim.sdPaused && (!E.solo || E.solo.sd)) {
      if (sim.T > 0 && E.sd.t >= sim.T) {
        sim.sdPaused = true;
        E.ui && E.ui.refresh && E.ui.refresh();
      } else {
        try {
          E.sd.compile();
          const h = +sim.dt > 0 ? +sim.dt : 0.05;
          sdAcc += dt * speed;
          let k = 0;
          while (sdAcc >= h && k++ < 400 && !sim.sdPaused) {
            E.sd.step(h);
            sdAcc -= h;
          }
          if (k >= 400) sdAcc = 0;
          if (E.sd.blowup && !E.sd.blowup.told) {
            E.sd.blowup.told = true;
            sdAcc = 0;
            if (E.onBlowup) E.onBlowup(E.sd.blowup);
          }
        } catch (er) {
          // a model that cannot take a step stops and says why, instead of standing still
          sdAcc = 0;
          sim.sdPaused = true;
          E.sd.blowup = { name: 'the model', t: E.sd.t, msg: er.message, told: true };
          if (E.onBlowup) E.onBlowup(E.sd.blowup);
        }
      }
    }
    try {
      E.loops.update();
    } catch (er) {
      /* loop finder is cosmetic */
    }
    E.signals.tick(dt * speed);
    for (const n of E.doc.nodes) {
      const t = E.type(n);
      if (!t || !t.tick) continue;
      if (n.paused && !t.sink) continue;
      if (E.solo && !E.solo.keep.has(n.id)) continue;
      try {
        const rt = E.getRt(n);
        if (!rt.err || n.type === 'ode' || n.type === 'map') t.tick(n, rt, dt * speed);
      } catch (er) {
        E.getRt(n).err = String(er.message || er).slice(0, 120);
      }
    }
  };
})();
