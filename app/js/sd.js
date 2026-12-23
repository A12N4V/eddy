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
    noRecord: false
  });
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
    const els = E.doc.nodes.filter(sd.isEl);
    sd.nodes = els;
    const byName = {};
    sd.byName = byName;
    for (const n of els) {
      const rt = E.getRt(n);
      rt.err = null;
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
    const declAll = names.length ? `const {${names.join(',')}}=$V;` : '';
    const known = new Set([...names, 't', 'dt', 'PI', 'true', 'false', 'Infinity', 'NaN']);
    // plain-language checks before compiling: unknown names and calls
    const check = (src, self) => {
      const { ids } = E.astNames(E.parse(src));
      const miss = ids.filter(x => !known.has(x));
      if (miss.length)
        throw new Error(
          `${miss.map(x => '"' + x + '"').join(', ')} ${miss.length > 1 ? 'are' : 'is'} not defined: add ${miss.length > 1 ? 'them' : 'it'} as a parameter or variable, or check the spelling`
        );
    };
    const aux = [];
    for (const n of els) {
      const rt = E.getRt(n);
      if (rt.err) continue;
      try {
        if (n.type === 'lookup') {
          check(n.props.input || '0');
          const pts = E.parsePts(n.props.pts);
          rt.pts = pts;
          if (pts.length < 2) throw new Error('needs at least two x:y points');
          rt.inFn = E.mkfn(['$V', 't', 'dt'], declAll + `return (${E.prep(n.props.input || '0')});`);
          rt.fn = E.mkfn(
            ['$V', 't', 'dt'],
            declAll + `return table((${E.prep(n.props.input || '0')}), ${pts.flat().join(',')});`
          );
          rt.deps = [...new Set(E.idents(n.props.input || '').filter(x => byName[x] && x !== n._nm))];
          aux.push(n);
        } else if (n.type === 'var' || n.type === 'flow') {
          check(n.props.eq || '0');
          rt.fn = E.mkfn(['$V', 't', 'dt'], declAll + `return (${E.prep(n.props.eq || '0')});`);
          rt.deps = [...new Set(E.idents(n.props.eq || '').filter(x => byName[x] && x !== n._nm))];
          aux.push(n);
        } else if (n.type === 'stock') {
          check(n.props.init || '0');
          rt.initFn = E.mkfn(['$V', 't', 'dt'], declAll + `return (${E.prep(n.props.init || '0')});`);
          rt.needs = E.idents(n.props.init || '').some(x => byName[x] && byName[x].type !== 'param');
        } else if (n.type === 'delay') {
          check(n.props.input || '0');
          check(String(n.props.time ?? '1'));
          rt.inFn = E.mkfn(['$V', 't', 'dt'], declAll + `return (${E.prep(n.props.input || '0')});`);
          rt.Dfn = E.mkfn(['$V', 't', 'dt'], declAll + `return (${E.prep(String(n.props.time ?? '1'))});`);
          rt.initFn = String(n.props.init ?? '').trim()
            ? E.mkfn(['$V', 't', 'dt'], declAll + `return (${E.prep(n.props.init)});`)
            : null;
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
    // topological order of auxiliaries (vars and flows); stocks and params are known
    const order = [],
      state = {};
    const visit = n => {
      if (state[n.id] === 2) return true;
      if (state[n.id] === 1) {
        E.getRt(n).err = 'algebraic loop through ' + n._nm;
        return false;
      }
      state[n.id] = 1;
      for (const d of E.getRt(n).deps || []) {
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
    sd.order = order;
    for (const nm of names) if (!(nm in sd.vals)) sd.vals[nm] = 0;
    for (const k of Object.keys(sd.vals)) {
      const b = byName[k.split('~')[0]];
      if (!b || (k.includes('~') && b.type !== 'delay')) delete sd.vals[k];
    }
    for (const n of els)
      if (n.type === 'delay' && n._nm && sd.aux[n._nm] && stageKeys(n).some(k => !(k in sd.vals))) delete sd.aux[n._nm];
    // new stocks take their initial value
    sd.settle(
      els.filter(n => n.type === 'stock' && n._nm && E.getRt(n).initFn && !E.getRt(n).inited),
      false
    );
  };
  // starting values. A stock may start from a variable or another stock ("init = coverage * demand"), so
  // stocks and variables are worked out in turn until the stocks stop changing
  sd.settle = (stocks, all) => {
    sd.h = +E.doc.sim.dt || 0.05; // the first rates are limited for the coming step
    const deep = stocks.some(n => E.getRt(n).needs),
      had = new Set(Object.keys(sd.aux)),
      rs = E.rngState();
    for (let i = 0; ; i++) {
      const was = stocks.map(n => sd.vals[n._nm]);
      stocks.forEach(sd.initStock);
      if (deep && i) for (const k of Object.keys(sd.aux)) if (all || !had.has(k)) delete sd.aux[k];
      E.rngState(rs);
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
    const dt = E.doc.sim.dt;
    for (const n of sd.order) {
      const rt = E.getRt(n);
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
      K = sd.keys();
    if (!K.length && !sd.order.length && !sd.nodes.some(n => n.type === 'noise' || n.type === 'delay')) {
      sd.t += h;
      return;
    }
    const V = sd.vals,
      t = sd.t,
      method = E.doc.sim.method;
    sd.h = h;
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
      return o;
    };
    let next;
    if (method === 'euler') {
      const d = sd.deriv(Object.assign({}, V), t);
      next = add(V, d, h);
    } else {
      const k1 = sd.deriv(Object.assign({}, V), t),
        k2 = sd.deriv(add(V, k1, h / 2), t + h / 2),
        k3 = sd.deriv(add(V, k2, h / 2), t + h / 2),
        k4 = sd.deriv(add(V, k3, h), t + h);
      next = Object.assign({}, V);
      for (const s of K) next[s] = V[s] + (h / 6) * (k1[s] + 2 * k2[s] + 2 * k3[s] + k4[s]);
    }
    for (const s of S) if (s.props.nonneg && next[s._nm] < 0) next[s._nm] = 0;
    // a value that leaves the finite range or jumps past 1e18 is almost always a step that is too large
    // for the model (stiffness) or a runaway loop: stop here, keep the last good state and say why
    for (const k of K) {
      const v = next[k];
      if (!Number.isFinite(v) || Math.abs(v) > 1e18) {
        const nm = k.split('~')[0],
          node = sd.byName[nm],
          big = Number.isFinite(v);
        const msg =
          `${nm} ${big ? 'passed 1e18' : 'became ' + v} at t = ${E.fmt ? E.fmt(t) : t}. ` +
          (method === 'euler'
            ? `Euler with dt = ${h} is likely unstable here: switch to RK4 or reduce dt.`
            : `Reduce dt (now ${h}) or check for a runaway reinforcing loop.`);
        if (node) E.getRt(node).err = 'unstable: ' + msg;
        sd.blowup = { name: nm, t, msg };
        if (!sd.noRecord) E.doc.sim.sdPaused = true;
        return;
      }
    }
    sd.t = t + h;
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
    sd.vals = next;
    if (!sd.noRecord) sd.record();
  };
  sd.record = () => {
    for (const nm of sd.names || []) {
      (sd.hist[nm] = sd.hist[nm] || new E.Hist()).push(sd.t, sd.vals[nm]);
    }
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
        over: sd.over,
        seedOff: sd.seedOff,
        nr: sd.noRecord,
        blowup: sd.blowup
      },
      inited = sd.nodes.map(n => E.getRt(n).inited),
      errs = sd.nodes.map(n => E.getRt(n).err);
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
      sd.over = keep.over;
      sd.seedOff = keep.seedOff;
      sd.noRecord = keep.nr;
      sd.blowup = keep.blowup; // an offline run that goes unstable says nothing about the live one
      sd.nodes.forEach((n, i) => {
        E.getRt(n).inited = inited[i];
        E.getRt(n).err = errs[i];
      });
    }
    return res;
  };
  // accuracy check: rerun from t = 0 with dt and dt/2 and compare every stock. A big gap means dt is too large.
  sd.dtCheck = T => {
    sd.compile();
    const stocks = sd.nodes.filter(n => n.type === 'stock' && n._nm).map(n => n._nm);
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
  loops.edges = () => {
    const ed = [];
    const have = new Set();
    for (const l of E.doc.links) {
      const a = E.byId(l.from),
        b = E.byId(l.to);
      if (!a || !b || E.type(b).sink || E.type(a).fc || E.type(b).fc) continue;
      ed.push({ from: l.from, to: l.to, sign: l.sign === '-' ? -1 : 1 });
      have.add(l.from + '>' + l.to);
    }
    for (const f of E.doc.nodes)
      if (f.type === 'flow') {
        if (f.props.to && E.byId(f.props.to)) ed.push({ from: f.id, to: f.props.to, sign: 1, pipe: true });
        if (f.props.from && E.byId(f.props.from)) ed.push({ from: f.id, to: f.props.from, sign: -1, pipe: true });
      }
    // implicit equation dependencies, polarity from the numerical partial derivative now
    const imp = [];
    if (sd.byName)
      for (const n of sd.order) {
        const rt = E.getRt(n);
        if (!rt.fn) continue;
        for (const d of rt.deps || []) {
          const src = sd.byName[d];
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
          imp.push({ from: src.id, to: n.id, sign: sign, implicit: true });
        }
      }
    if (sd.byName)
      for (const n of sd.nodes)
        if (n.type === 'delay')
          for (const d of E.getRt(n).deps || []) {
            const src = sd.byName[d];
            if (src && !have.has(src.id + '>' + n.id)) imp.push({ from: src.id, to: n.id, sign: 1, implicit: true });
          }
    loops.implicit = imp.map(e => ({
      id: 'imp' + e.from + e.to,
      from: e.from,
      to: e.to,
      sign: e.sign < 0 ? '-' : '+',
      bend: 0.08
    }));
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
    for (let k = 0; k < L.nodes.length; k++) loops.hiEdges.add(L.nodes[k] + '>' + L.nodes[(k + 1) % L.nodes.length]);
  };
  loops.drawLabels = (ctx, vis) => {
    const seen = {};
    loops.list.forEach((L, i) => {
      const ns = L.nodes.map(E.byId).filter(Boolean);
      if (ns.length < 2 || !ns.every(vis)) return;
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
      const key = Math.round(cx / 20) + ',' + Math.round(cy / 20);
      const k = (seen[key] = (seen[key] || 0) + 1);
      cy += (k - 1) * 26;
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
          console.warn(er);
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
