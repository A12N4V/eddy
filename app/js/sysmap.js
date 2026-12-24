// EDDY system map: structure and management of a model as a whole. Pure analysis first (also used by MCP), then
// three kinds of Graph (dependency matrix, influence map, scenario comparison) and the MAP side panel.
//   node.meta   = { owner, status, conf, tags, note, lo, hi }   register entry; lo/hi is the target band
//   doc.fit     = measured data and fit settings, see fit.js
//   doc.opt     = a goal, its limits and the settings to decide, see opt.js
//   doc.scen    = [{ name, over: { parameter: value } }]         saved scenarios
'use strict';
(() => {
  const S = (E.sysmap = {}),
    R = E.R;
  S.STATUS = ['', 'planned', 'active', 'at risk', 'blocked', 'retired'];
  S.CONF = ['', 'measured', 'estimated', 'assumed'];

  // ---------- structure ----------
  const isPart = n => {
    const t = E.type(n);
    return !!t && t.group !== 'NOTATION' && !t.sink && !t.fc;
  };
  // strongly connected groups in reverse topological order (Tarjan, iterative enough for 2000 nodes)
  const groupsOf = (N, out) => {
    const ix = new Int32Array(N).fill(-1),
      low = new Int32Array(N),
      on = new Uint8Array(N),
      st = [],
      res = [];
    let k = 0;
    for (let s = 0; s < N; s++) {
      if (ix[s] >= 0) continue;
      const work = [[s, 0]];
      while (work.length) {
        const f = work[work.length - 1],
          v = f[0];
        if (f[1] === 0) {
          ix[v] = low[v] = k++;
          st.push(v);
          on[v] = 1;
        }
        if (f[1] < out[v].length) {
          const w = out[v][f[1]++];
          if (ix[w] < 0) work.push([w, 0]);
          else if (on[w]) low[v] = Math.min(low[v], ix[w]);
          continue;
        }
        if (low[v] === ix[v]) {
          const g = [];
          let w;
          do {
            w = st.pop();
            on[w] = 0;
            g.push(w);
          } while (w !== v);
          res.push(g);
        }
        work.pop();
        if (work.length) low[work[work.length - 1][0]] = Math.min(low[work[work.length - 1][0]], low[v]);
      }
    }
    return res;
  };
  let memo = null;
  S.analyse = () => {
    if (memo && memo.doc === E.doc && memo.ver === E.version) return memo;
    E.loops.update();
    const nodes = E.sub.nodes().filter(isPart),
      N = nodes.length,
      idx = new Map(nodes.map((n, i) => [n.id, i])),
      out = nodes.map(() => []),
      inn = nodes.map(() => []),
      sign = new Map();
    for (const e of E.loops.edges()) {
      const a = idx.get(e.from),
        b = idx.get(e.to);
      if (a === undefined || b === undefined || a === b) continue;
      const k = a * N + b;
      if (!sign.has(k)) {
        out[a].push(b);
        inn[b].push(a);
        sign.set(k, e.sign);
      } else if (sign.get(k) !== e.sign) sign.set(k, 0); // both polarities
    }
    const reach = (adj, s) => {
      const seen = new Set([s]),
        q = [s];
      while (q.length) for (const v of adj[q.pop()]) if (!seen.has(v)) (seen.add(v), q.push(v));
      seen.delete(s);
      return seen;
    };
    const loops = new Map();
    for (const L of E.loops.list) for (const id of L.nodes) loops.set(id, (loops.get(id) || 0) + 1);
    const rows = nodes.map((n, i) => ({
      n,
      id: n.id,
      name: E.nameOf(n),
      kind: E.type(n).label,
      out: out[i].length,
      in: inn[i].length,
      reachOut: reach(out, i).size,
      reachIn: reach(inn, i).size,
      loops: loops.get(n.id) || 0
    }));
    const linked = rows.filter(r => r.in + r.out),
      mean = k => linked.reduce((s, r) => s + r[k], 0) / (linked.length || 1),
      mo = mean('reachOut'),
      mi = mean('reachIn');
    for (const r of rows)
      r.role = !(r.in + r.out)
        ? 'isolated'
        : !r.in
          ? 'driver'
          : !r.out
            ? 'outcome'
            : r.reachOut >= mo && r.reachIn >= mi
              ? 'relay'
              : r.reachOut >= mo
                ? 'driver'
                : r.reachIn >= mi
                  ? 'outcome'
                  : 'local';
    const groups = groupsOf(N, out).reverse(),
      order = groups.flat();
    memo = {
      doc: E.doc,
      ver: E.version,
      nodes,
      rows,
      sign,
      N,
      order, // causes before effects, feedback groups kept together
      groups: groups.filter(g => g.length > 1),
      links: sign.size,
      mo,
      mi,
      // share of ordered pairs where a change in one can reach the other (propagation cost)
      propagation: N > 1 ? rows.reduce((s, r) => s + r.reachOut, 0) / (N * (N - 1)) : 0,
      R: E.loops.list.filter(l => l.sign > 0).length,
      B: E.loops.list.filter(l => l.sign < 0).length
    };
    return memo;
  };
  // everything upstream ('in'), downstream ('out') or both of a node, over links, pipes and equations
  S.reach = (id, dir = 'both') => {
    const ed = E.loops.edges().concat(E.doc.links.map(l => ({ from: l.from, to: l.to }))),
      keep = new Set([id]);
    const go = (a, b) => {
      const q = [id],
        seen = new Set(q);
      while (q.length) {
        const v = q.pop();
        for (const e of ed)
          if (e[a] === v && !seen.has(e[b])) {
            seen.add(e[b]);
            keep.add(e[b]);
            q.push(e[b]);
          }
      }
    };
    if (dir !== 'out') go('to', 'from');
    if (dir !== 'in') go('from', 'to');
    return keep;
  };
  E.trace = null; // { id, dir, keep }: dims everything else on the canvas, keeps running
  S.trace = (n, dir) => {
    E.trace = n ? { id: n.id, dir, keep: S.reach(n.id, dir) } : null;
  };

  // ---------- targets and register ----------
  S.value = n => {
    if (n.type === 'param') return +n.props.value;
    if (n._nm && E.sd.vals && Number.isFinite(E.sd.vals[n._nm])) return E.sd.vals[n._nm];
    const t = E.type(n);
    if (!t.series) return NaN;
    const s = t.series(n) || [];
    return s.length && s[0].y.length ? +s[0].y[s[0].y.length - 1] : NaN;
  };
  const lim = v => (v === '' || v === null || v === undefined || !Number.isFinite(+v) ? null : +v);
  S.band = n => {
    const m = n.meta;
    if (!m) return null;
    const lo = lim(m.lo),
      hi = lim(m.hi);
    return lo === null && hi === null ? null : [lo, hi];
  };
  const judge = (v, b) =>
    !Number.isFinite(v) ? 'none' : b[0] !== null && v < b[0] ? 'low' : b[1] !== null && v > b[1] ? 'high' : 'ok';
  S.status = n => {
    const b = S.band(n);
    return b ? judge(S.value(n), b) : null;
  };
  S.bandText = b =>
    b[0] === null ? '≤ ' + E.fmt(b[1]) : b[1] === null ? '≥ ' + E.fmt(b[0]) : E.fmt(b[0]) + ' to ' + E.fmt(b[1]);
  const q = v => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  S.registerRows = () => [
    [
      'id',
      'name',
      'type',
      'role',
      'value',
      'target_min',
      'target_max',
      'target_status',
      'owner',
      'status',
      'confidence',
      'tags',
      'notes',
      'links_in',
      'links_out',
      'reach_in',
      'reach_out',
      'loops'
    ],
    ...S.analyse().rows.map(r => {
      const m = r.n.meta || {},
        v = S.value(r.n);
      return [
        r.id,
        q(r.name),
        q(r.kind),
        r.role,
        Number.isFinite(v) ? v : '',
        m.lo ?? '',
        m.hi ?? '',
        S.status(r.n) || '',
        q(m.owner),
        q(m.status),
        q(m.conf),
        q(m.tags),
        q(m.note),
        r.in,
        r.out,
        r.reachIn,
        r.reachOut,
        r.loops
      ];
    })
  ];
  S.matrixRows = () => {
    const A = S.analyse(),
      nm = A.order.map(i => q(A.rows[i].name));
    return [
      ['from \\ to', ...nm],
      ...A.order.map((a, i) => [
        nm[i],
        ...A.order.map(b => (A.sign.has(a * A.N + b) ? ['-', '+-', '+'][A.sign.get(a * A.N + b) + 1] : ''))
      ])
    ];
  };

  // ---------- scenarios ----------
  // over: parameter values and stock starting values. eqs: a replacement for what an element computes (the equation
  // of a flow or variable, the start of a stock, the points of a table, the input of a delay). off: switched off:
  // a flow carries nothing, anything else is held at its starting value, which cuts the feedback through it
  const FIELD = { flow: 'eq', var: 'eq', stock: 'init', lookup: 'pts', delay: 'input' };
  S.CAN = { over: ['param', 'stock'], eqs: Object.keys(FIELD), off: ['flow', 'var', 'lookup', 'delay'] };
  S.cleanScen = l =>
    (Array.isArray(l) ? l : []).slice(0, 50).flatMap(s => {
      if (!s || typeof s !== 'object') return [];
      const ent = (o, ok, to) =>
        Object.fromEntries(
          Object.entries(o && typeof o === 'object' && !Array.isArray(o) ? o : {})
            .filter(([, v]) => ok(v))
            .slice(0, 500)
            .map(([k, v]) => [k, to(v)])
        );
      const eqs = ent(
          s.eqs,
          v => String(v ?? '').trim(),
          v => String(v).trim().slice(0, 2000)
        ),
        off = [...new Set((Array.isArray(s.off) ? s.off : []).filter(x => typeof x === 'string' && x))].slice(0, 500);
      if (!(s.over && typeof s.over === 'object') && !Object.keys(eqs).length && !off.length) return [];
      const c = {
        name: String(s.name || 'scenario').slice(0, 80),
        over: ent(s.over, v => v !== '' && v !== null && Number.isFinite(+v), Number)
      };
      if (Object.keys(eqs).length) c.eqs = eqs;
      if (off.length) c.off = off;
      return [c];
    });
  const params = () => E.sub.nodes().filter(n => n.type === 'param' && n._nm);
  S.capture = name => {
    E.sd.compile();
    const over = Object.fromEntries(params().map(n => [n._nm, +n.props.value]));
    (E.doc.scen ||= []).push({ name: name || 'scenario ' + (E.doc.scen.length + 1), over });
    return E.doc.scen[E.doc.scen.length - 1];
  };
  S.changes = sc => [
    ...Object.entries(sc.over || {}).map(([k, v]) => k + ' = ' + v),
    ...Object.entries(sc.eqs || {}).map(([k, v]) => k + ': ' + v),
    ...(sc.off || []).map(k => k + ' off')
  ];
  // the changes that still name an element of the right type: one renamed or deleted since is ignored, and reported
  const usable = sc => {
    const by = E.sd.byName || {},
      lost = [];
    const ok = (k, w) => (by[k] && S.CAN[w].includes(by[k].type) ? true : (lost.push(k), false));
    return {
      over: Object.fromEntries(Object.entries(sc.over || {}).filter(([k]) => ok(k, 'over'))),
      eqs: Object.fromEntries(Object.entries(sc.eqs || {}).filter(([k]) => ok(k, 'eqs'))),
      off: (sc.off || []).filter(k => ok(k, 'off')),
      lost
    };
  };
  const setOff = (n, v, keep) => {
    if (keep && n.virt) E.sub.put(n, 'eq', v);
    else if (n.type === 'lookup') Object.assign(n.props, { input: '0', pts: `0:${v},1:${v}` });
    else if (n.type === 'delay') Object.assign(n.props, { input: String(v), init: String(v) });
    else n.props.eq = String(v);
  };
  const setEqs = (u, keep) => {
    for (const [k, v] of Object.entries(u.eqs)) {
      const n = E.sd.byName[k];
      if (keep) E.sub.put(n, FIELD[n.type], v);
      else n.props[FIELD[n.type]] = v;
      if (n.type === 'stock') delete u.over[k]; // an equation for the start wins over a number
    }
  };
  const heldAt = u => {
    const hold = u.off.filter(k => E.sd.byName[k].type !== 'flow');
    const r = hold.length ? E.sd.run(u.over, 0.001, hold, 0, 1, [0]) : {};
    return Object.fromEntries(u.off.map(k => [k, r[k] && Number.isFinite(r[k].y[0]) ? r[k].y[0] : 0]));
  };
  // run fn with the model changed as the scenario says, then put the model back as it was
  S.within = (sc, fn) => {
    E.sd.compile();
    const u = usable(sc || {}),
      hit = [...new Set([...Object.keys(u.eqs), ...u.off])].map(k => E.sd.byName[k]);
    if (!hit.length) return fn(u, null);
    const keep = hit.map(n => Object.assign({}, n.props)),
      again = () => ((E.sd.ver = -1), E.sd.compile());
    try {
      setEqs(u);
      if (u.off.length) {
        again();
        const v = heldAt(u);
        for (const k of u.off) setOff(E.sd.byName[k], v[k]);
      }
      again();
      const bad = hit.find(n => E.getRt(n).err) || E.sd.nodes.find(n => E.getRt(n).err);
      return fn(u, bad ? `${bad._nm || E.nameOf(bad)}: ${E.getRt(bad).err}` : null);
    } finally {
      hit.forEach((n, i) => (n.props = keep[i]));
      again();
    }
  };
  // write the scenario into the model
  S.apply = sc => {
    E.sd.compile();
    const u = usable(sc);
    setEqs(u, true);
    if (u.off.length) {
      E.touch();
      E.sd.compile();
      const v = heldAt(u);
      for (const k of u.off) setOff(E.sd.byName[k], v[k], true);
    }
    for (const [k, v] of Object.entries(u.over)) {
      const n = E.sd.byName[k];
      E.sub.put(n, n.type === 'param' ? 'value' : 'init', n.type === 'param' ? v : String(v));
    }
    E.touch();
    return u.lost;
  };
  const list = () => [{ name: 'current', over: null }, ...(E.doc.scen || [])];
  // current settings plus every saved scenario, each from t = 0 to T
  S.runs = (T, outs) => {
    E.sd.compile();
    if (E.sd.err || !outs.length) return [];
    return list().map(sc =>
      S.within(sc, (u, err) => ({
        name: sc.name,
        over: sc.over && u.over,
        err,
        lost: u.lost,
        out: err ? Object.fromEntries(outs.map(o => [o, { t: [], y: [] }])) : E.sd.run(u.over, T, outs, 0, 20000)
      }))
    );
  };

  // ---------- uncertainty ----------
  // "10%" or "0.5": a normal spread whose 95% range is the value plus or minus that much; "2 to 8": anywhere between
  S.spread = s => {
    s = String(s ?? '')
      .trim()
      .replace(/^(±|\+-|\+\/-)\s*/, '')
      .replace(/−/g, '-');
    if (!s || +s === 0) return null;
    const num = '([-+]?(?:\\d+\\.?\\d*|\\.\\d+)(?:e[-+]?\\d+)?)',
      r = new RegExp(`^${num}\\s*(?:to|\\.\\.)\\s*${num}$`, 'i').exec(s),
      m = new RegExp(`^${num}\\s*(%?)$`, 'i').exec(s);
    if (r && +r[1] < +r[2]) return { lo: +r[1], hi: +r[2] };
    if (m && +m[1] > 0) return m[2] ? { rel: +m[1] / 100 } : { half: +m[1] };
    throw new Error(`uncertainty "${s}" is not understood: write 10%, 0.5 or 2 to 8`);
  };
  const spreadOf = n => {
    try {
      return S.spread(n.props.unc);
    } catch (e) {
      return null;
    }
  };
  // u in (0,1) → a value. A normal draw keeps the sign of the value: a rate or a size does not turn negative
  const drawAt = (sp, v, u) => {
    if (sp.lo !== undefined) return sp.lo + u * (sp.hi - sp.lo);
    const sd = (sp.rel !== undefined ? Math.abs(v) * sp.rel : sp.half) / 1.959964;
    if (!(sd > 0)) return v;
    const cut = v ? E.pnorm(-Math.abs(v) / sd) : 0,
      p = v > 0 ? cut + u * (1 - cut) : v < 0 ? u * (1 - cut) : u;
    return v + sd * E.qnorm(Math.min(1 - 1e-12, Math.max(1e-12, p)));
  };
  // Latin hypercube: N rows, each parameter covering its whole range evenly, the same rows for every scenario
  const cube = (N, K, seed = 20011) => {
    const rs = E.rngState();
    E.seedRng(seed);
    try {
      return Array.from({ length: K }, () => {
        const p = Array.from({ length: N }, (_, i) => i);
        for (let i = N - 1; i > 0; i--) {
          const j = Math.floor(E.rand() * (i + 1));
          [p[i], p[j]] = [p[j], p[i]];
        }
        return p.map(i => (i + E.rand()) / N);
      });
    } finally {
      E.rngState(rs);
    }
  };
  S.quantile = (a, p) => {
    if (!a.length) return NaN;
    const x = (a.length - 1) * p,
      i = Math.floor(x);
    return i + 1 < a.length ? a[i] + (x - i) * (a[i + 1] - a[i]) : a[i];
  };
  S.uncertain = () => params().filter(spreadOf);
  const noisy = () =>
    (E.sd.nodes || []).some(
      n => n.type === 'noise' || /\b(random|gauss)\s*\(/.test([n.props.eq, n.props.init, n.props.input].join(' '))
    );
  S.varies = () => {
    E.sd.compile();
    return (
      S.uncertain().length > 0 ||
      noisy() ||
      E.sd.cells.some(n => n.type === 'queue' || n.type === 'population' || E.getRt(n).cell?.noisy) ||
      (E.doc.scen || []).some(s => /\b(random|gauss)\s*\(/.test(Object.values(s.eqs || {}).join(' ')))
    );
  };
  // N draws of the uncertain parameters: put(i, over) adds draw i to the values set for a run. A value set there
  // replaces an absolute range, and keeps a plus-or-minus one
  S.draws = (N, seed) => {
    const un = S.uncertain(),
      U = cube(N, un.length, seed);
    return (i, over) =>
      un.forEach((n, j) => {
        const sp = spreadOf(n),
          set = n._nm in over;
        if (!(set && sp.lo !== undefined)) over[n._nm] = drawAt(sp, set ? +over[n._nm] : +n.props.value, U[j][i]);
      });
  };
  // many runs of every scenario, in slices so the page stays live: step(ms) works that long and says whether it is done
  S.ensemble = (T, outs, N = 200) => {
    E.sd.compile();
    N = S.varies() ? Math.max(20, Math.min(1000, Math.round(+N) || 200)) : 1;
    const draw = S.draws(N),
      sc = list(),
      ys = sc.map(() => []); // per scenario, per run: {out: {t, y}}
    let done = 0;
    const job = {
      N,
      total: N * sc.length,
      get done() {
        return done;
      },
      step(ms = 10) {
        const t0 = performance.now();
        while (done < job.total) {
          const k = Math.floor(done / N);
          S.within(sc[k], (u, err) => {
            if (err) return void (done = (k + 1) * N);
            do {
              const i = done % N,
                over = Object.assign({}, u.over);
              draw(i, over);
              ys[k].push(E.sd.run(over, T, outs, N > 1 ? i + 1 : 0, 20000));
              done++;
            } while (done % N && performance.now() - t0 < ms);
          });
          if (performance.now() - t0 >= ms) break;
        }
        return done >= job.total;
      },
      // the middle run value and the band that holds the given share of runs, at each time
      band(k, out, level = 0.9) {
        const R = ys[k].map(r => r[out]);
        if (!R.length) return null;
        const t = R[0].t,
          lo = [],
          mid = [],
          hi = [];
        for (let i = 0; i < t.length; i++) {
          const v = R.map(r => r.y[i])
            .filter(Number.isFinite)
            .sort((a, b) => a - b);
          lo.push(S.quantile(v, (1 - level) / 2));
          mid.push(S.quantile(v, 0.5));
          hi.push(S.quantile(v, (1 + level) / 2));
        }
        return { t, lo, mid, hi, n: R.length };
      },
      last: (k, out) => ys[k].map(r => r[out].y[r[out].y.length - 1])
    };
    return job;
  };
  // job = a finished S.ensemble over the same scenarios: adds the 90% range and the chance of ending inside the target
  S.watch = () => {
    E.sd.compile();
    const el = (E.sd.nodes || []).filter(n => n._nm && n.type !== 'param'),
      kpi = el.filter(S.band);
    return kpi.length ? kpi : el.filter(n => n.type === 'stock');
  };
  S.compare = (T, job = null) => {
    const pick = S.watch(),
      outs = pick.map(n => n._nm),
      runs = S.runs(T, outs);
    return {
      T,
      outs,
      ...(job && job.N > 1 ? { runsEach: job.N } : {}),
      rows: runs.map((r, k) => ({
        name: r.name,
        ...(r.err ? { error: r.err } : {}),
        ...(r.lost.length ? { ignored: r.lost } : {}),
        cells: pick.map(n => {
          const y = r.out[n._nm].y.filter(Number.isFinite),
            b = S.band(n),
            c = {
              last: y.length ? y[y.length - 1] : NaN,
              min: y.length ? Math.min(...y) : NaN,
              max: y.length ? Math.max(...y) : NaN,
              ok: b ? judge(y[y.length - 1], b) : null,
              inBand: b ? y.filter(v => judge(v, b) === 'ok').length / (y.length || 1) : null
            };
          if (job && job.N > 1 && !r.err) {
            const all = job.last(k, n._nm),
              v = all.filter(Number.isFinite).sort((a, b) => a - b);
            Object.assign(c, { lo: S.quantile(v, 0.05), mid: S.quantile(v, 0.5), hi: S.quantile(v, 0.95) });
            if (b) c.chance = all.filter(x => judge(x, b) === 'ok').length / all.length;
            if (v.length < all.length) c.failed = all.length - v.length;
          }
          return c;
        })
      }))
    };
  };

  // ---------- strength ----------
  // How much, not how many: every element of the stock-and-flow model is nudged 2% up and down in offline runs from
  // t = 0 to T. The effect on another element is its average change over the run, in % of its average size, per 1% of
  // nudge. A parameter or a starting value is changed itself; a flow, variable, table or delay has its output scaled.
  const NUDGE = 0.02;
  let strong = null;
  const strengthKey = T => {
    E.sd.compile();
    const { dt, method, seed } = E.doc.sim;
    return JSON.stringify([
      T,
      dt,
      method,
      seed,
      E.sub
        .nodes()
        .filter(E.sd.isEl)
        .map(n => [n.id, n.type, n.props])
    ]);
  };
  const nudged = (n, f, y0) => {
    const nm = n._nm,
      p = n.props;
    if (n.type === 'param')
      return { over: { [nm]: +p.value ? +p.value * f : (f - 1) * (Math.abs(p.max - p.min) || 1) } };
    if (n.type === 'stock') return Number.isFinite(y0) && y0 ? { over: { [nm]: y0 * f } } : null;
    if (n.type === 'lookup')
      return {
        eqs: {
          [nm]: E.parsePts(p.pts)
            .map(([x, y]) => x + ':' + y * f)
            .join(',')
        }
      };
    if (n.type === 'noise') return null;
    return { eqs: { [nm]: `(${p[FIELD[n.type]] || 0})*${f}` } };
  };
  // the job for this model and T; the same one is returned until the model changes. step(ms) as in S.ensemble
  S.strength = (T = 50) => {
    const key = strengthKey(T);
    if (strong && strong.key === key && strong.doc === E.doc) return strong;
    const els = (E.sd.nodes || []).filter(n => n._nm && !E.getRt(n).err),
      names = els.map(n => n._nm),
      N = els.length,
      eff = new Map(); // from id → Map(to id → {size, sign})
    let k = 0,
      size = null,
      base = null;
    const job = (strong = {
      key,
      doc: E.doc,
      T,
      total: N,
      ids: new Set(els.map(n => n.id)),
      eff,
      get done() {
        return k;
      },
      step(ms = 10) {
        const t0 = performance.now();
        if (!N) return true;
        if (!base) {
          base = E.sd.run(null, T, names, 0, 20000);
          size = names.map(nm => {
            const y = base[nm].y.filter(Number.isFinite);
            return y.reduce((s, v) => s + Math.abs(v), 0) / (y.length || 1);
          });
        }
        while (k < N) {
          const n = els[k++],
            r = [1 + NUDGE, 1 - NUDGE].map(f => {
              const sc = nudged(n, f, base[n._nm].y[0]);
              return sc && S.within(sc, (u, err) => (err ? null : E.sd.run(u.over, T, names, 0, 20000)));
            }),
            to = new Map();
          if (r[0] && r[1])
            els.forEach((m, j) => {
              if (m === n || !(size[j] > 0)) return;
              const a = r[0][m._nm].y,
                b = r[1][m._nm].y;
              let sum = 0,
                abs = 0,
                c = 0;
              for (let i = 0; i < a.length; i++) {
                const d = (a[i] - b[i]) / 2;
                if (!Number.isFinite(d)) continue;
                sum += d;
                abs += Math.abs(d);
                c++;
              }
              const e = abs / (c || 1) / size[j] / NUDGE;
              // a change that is mostly one way has a sign; one that swings both ways does not
              if (e > 1e-6) to.set(m.id, { size: e, sign: Math.abs(sum) > abs / 2 ? Math.sign(sum) : 0 });
            });
          eff.set(n.id, r[0] && r[1] ? to : null);
          if (performance.now() - t0 >= ms) break;
        }
        return k >= N;
      },
      // average effect on, and from, the other elements; null for an element that cannot be nudged
      out: id => (eff.get(id) ? [...eff.get(id).values()].reduce((s, v) => s + v.size, 0) / Math.max(1, N - 1) : null),
      in: id => [...eff.values()].reduce((s, m) => s + ((m && m.get(id)?.size) || 0), 0) / Math.max(1, N - 1),
      // strongest first
      effects: id => [...(eff.get(id) || [])].map(([to, v]) => ({ id: to, ...v })).sort((a, b) => b.size - a.size),
      causes: id =>
        [...eff]
          .flatMap(([from, m]) => (m && m.has(id) ? [{ id: from, ...m.get(id) }] : []))
          .sort((a, b) => b.size - a.size)
    });
    return job;
  };
  S.strengthRows = J => [
    ['from', 'to', 'effect_pct_per_pct', 'sign'],
    ...[...J.eff.keys()].flatMap(id =>
      J.effects(id).map(e => [
        q(E.nameOf(E.byId(id))),
        q(E.nameOf(E.byId(e.id))),
        +e.size.toPrecision(4),
        ['-', 'mixed', '+'][e.sign + 1]
      ])
    )
  ];

  // ---------- Graph kinds ----------
  const empty = (ctx, n, w, h, s) => {
    R.empty(s);
    R.axCache.delete(n);
    R.text(ctx, s, w / 2, h / 2, 9, { a: 'center', b: 'middle' });
  };
  const ROLE = { driver: '#0072B2', relay: '#D55E00', outcome: '#009E73', local: '#777777', isolated: '#bbbbbb' };
  E.variant('graph', 'dsm', {
    label: 'Dependency matrix',
    group: 'VIEWS',
    w: 360,
    h: 360,
    sink: true,
    help: 'Design structure matrix of the whole model: a mark in row A, column B means A acts on B (blue +, orange −). Causes come first, so marks below the diagonal are feedback; boxes outline groups that all influence each other. Needs no link. Click a mark to select both ends.',
    noIn: true,
    inDesc: 'nothing: it reads the whole model',
    title: () => 'DEPENDENCY MATRIX',
    props: {},
    init: () => ({}),
    badge: () => {
      const A = S.analyse();
      return `${A.N} × ${A.N}`;
    },
    csv: () => S.matrixRows(),
    draw(ctx, n, rt, w, h) {
      const A = S.analyse();
      if (A.N < 2) return empty(ctx, n, w, h, 'Add and link at least two model elements.');
      R.axCache.delete(n);
      R.note(ctx, 'a mark: the row acts on the column · a box: a feedback group', -999, -999, 1);
      const N = A.N,
        fs = Math.max(4, Math.min(9, (Math.min(w, h) * 0.72) / N));
      ctx.font = R.font(fs);
      const lab = A.order.map(i => R.clipText(ctx, A.rows[i].name, w * 0.26)),
        m = Math.max(...lab.map(s => ctx.measureText(s).width)) + 8,
        cell = Math.min((w - m - 8) / N, (h - m - 8) / N),
        x0 = R.fig ? Math.max(m, (w - m - N * cell) / 2 + m) : m,
        y0 = m;
      rt.geo = { x0, y0, cell, order: A.order };
      const col = R.colorOn(n);
      ctx.fillStyle = '#000';
      lab.forEach((s, k) => {
        ctx.font = R.font(fs);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(s, x0 - 4, y0 + (k + 0.5) * cell);
        ctx.save();
        ctx.translate(x0 + (k + 0.5) * cell, y0 - 4);
        ctx.rotate(-Math.PI / 2);
        ctx.textAlign = 'left';
        ctx.fillText(s, 0, 0);
        ctx.restore();
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.fillRect(x0 + k * cell, y0 + k * cell, cell, cell);
        ctx.fillStyle = '#000';
      });
      ctx.strokeStyle = 'rgba(0,0,0,0.12)';
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      for (let k = 0; k <= N; k++) {
        ctx.moveTo(x0 + k * cell, y0);
        ctx.lineTo(x0 + k * cell, y0 + N * cell);
        ctx.moveTo(x0, y0 + k * cell);
        ctx.lineTo(x0 + N * cell, y0 + k * cell);
      }
      ctx.stroke();
      const pos = new Map(A.order.map((i, k) => [i, k]));
      for (const [k, sg] of A.sign) {
        const r = pos.get((k / N) | 0),
          c = pos.get(k % N),
          x = x0 + c * cell,
          y = y0 + r * cell;
        ctx.fillStyle = !col ? '#000' : sg > 0 ? '#0072B2' : sg < 0 ? '#D55E00' : '#7a5c00';
        if (cell >= 9) {
          ctx.font = R.font(Math.min(12, cell * 0.9), 700);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(sg > 0 ? '+' : sg < 0 ? '−' : '±', x + cell / 2, y + cell / 2 + 0.5);
        } else ctx.fillRect(x + cell * 0.15, y + cell * 0.15, cell * 0.7, cell * 0.7);
      }
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 1.4;
      for (const g of A.groups) {
        const ks = g.map(i => pos.get(i)),
          a = Math.min(...ks);
        ctx.strokeRect(x0 + a * cell, y0 + a * cell, g.length * cell, g.length * cell);
      }
    },
    press(n, x, y) {
      const g = E.getRt(n).geo;
      if (!g) return false;
      const c = Math.floor((x - g.x0) / g.cell),
        r = Math.floor((y - g.y0) / g.cell),
        A = S.analyse();
      if (r < 0 || r >= A.N || c >= A.N || (c < 0 && r < 0)) return false;
      const a = A.rows[A.order[r]],
        b = c >= 0 && A.rows[A.order[c]];
      if (b && r !== c && !A.sign.has(A.order[r] * A.N + A.order[c])) return false;
      E.sel.clear();
      E.sel.add(a.id);
      if (b) E.sel.add(b.id);
      E.ui.refresh();
      return 'done';
    }
  });

  E.variant('graph', 'influence', {
    label: 'Influence map',
    group: 'VIEWS',
    w: 380,
    h: 280,
    sink: true,
    help: 'Every element placed by its influence on the rest of the system (up) and its dependence on it (right). Top left: drivers, the levers to pull. Top right: relays, powerful but unstable. Bottom right: outcomes, the things to measure. Strength nudges each element of a stock-and-flow model in test runs and measures the average change in the others, in % per 1%; reach counts the elements a change can get to. Auto uses strength when the whole map can be run. Needs no link.',
    noIn: true,
    inDesc: 'nothing: it reads the whole model',
    title: () => 'INFLUENCE MAP',
    props: {
      by: { def: 'auto', kind: 'sel', opts: ['auto', 'strength', 'reach'], label: 'measure' },
      T: { def: 50, kind: 'num', min: 0.1, label: 'run to time (strength)' }
    },
    init: () => ({}),
    axes: n =>
      E.kinds.influence.places(n).J
        ? ['dependence: % change per 1% change in the others', 'influence: % change in the others per 1%']
        : ['dependence: elements that reach it', 'influence: elements it reaches'],
    // where each element sits, by strength or by reach
    places(n, all = false) {
      const A = S.analyse(),
        rows = A.rows.filter(r => r.role !== 'isolated'),
        by = n.props.by || 'auto',
        T = Math.max(0.1, +n.props.T || 50),
        run = rows.filter(r => E.sd.isEl(r.n));
      const reach = { rows: rows.map(r => ({ r, x: r.reachIn, y: r.reachOut, role: r.role })), mx: A.mi, my: A.mo };
      if (by === 'reach' || run.length < 2 || (by === 'auto' && run.length < rows.length)) return reach;
      const J = S.strength(T);
      if (!J.step(all || E.fixedBudget ? Infinity : 10)) return { ...reach, J, wait: true };
      const P = rows.flatMap(r => (J.ids.has(r.id) ? [{ r, x: J.in(r.id), y: J.out(r.id) ?? 0 }] : [])),
        mean = k => P.reduce((s, p) => s + p[k], 0) / (P.length || 1),
        mx = mean('x'),
        my = mean('y');
      for (const p of P) p.role = p.y >= my ? (p.x >= mx ? 'relay' : 'driver') : p.x >= mx ? 'outcome' : 'local';
      return { rows: P, mx, my, J, left: rows.length - P.length };
    },
    csv(n) {
      const D = E.kinds.influence.places(n, true);
      return [
        ['name', D.J ? 'dependence_strength' : 'dependence', D.J ? 'influence_strength' : 'influence', 'loops', 'role'],
        ...D.rows.map(p => [q(p.r.name), +p.x.toPrecision(5), +p.y.toPrecision(5), p.r.loops, p.role])
      ];
    },
    draw(ctx, n, rt, w, h) {
      const D = E.kinds.influence.places(n),
        rows = D.rows;
      if (rows.length < 2) return empty(ctx, n, w, h, 'Add and link at least two model elements.');
      if (D.wait) return empty(ctx, n, w, h, `Measuring strength: ${D.J.done} of ${D.J.total}`);
      const mx = Math.max(...rows.map(r => r.x)) || 1,
        my = Math.max(...rows.map(r => r.y)) || 1,
        X = R.axes(ctx, w, h, [-mx * 0.08, mx * 1.18], [-my * 0.1, my * 1.12], {
          xl: D.J ? 'dependence, % per 1%' : 'dependence, elements',
          yl: D.J ? 'influence, % per 1%' : 'influence, elements'
        });
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(X.X(D.mx), X.m.t);
      ctx.lineTo(X.X(D.mx), X.m.t + X.ph);
      ctx.moveTo(X.m.l, X.Y(D.my));
      ctx.lineTo(X.m.l + X.pw, X.Y(D.my));
      ctx.stroke();
      ctx.setLineDash([]);
      // elements at the same place share one dot and a combined label
      const at = new Map();
      for (const p of rows) {
        const k = Math.round(X.X(p.x) / 2) + ',' + Math.round(X.Y(p.y) / 2);
        at.has(k) ? at.get(k).push(p) : at.set(k, [p]);
      }
      const col = R.colorOn(n),
        used = [];
      if (R.fig) {
        if (col)
          R.legend(
            ctx,
            Object.keys(ROLE)
              .filter(k => rows.some(r => r.role === k))
              .map((k, i) => ({ name: k, dot: true, c: ROLE[k], i })),
            X
          );
        R.note(ctx, 'dashed: averages · a larger dot: in more loops');
      }
      for (const g of [...at.values()].sort((a, b) => b[0].y - a[0].y)) {
        const r = g[0],
          px = X.X(r.x),
          py = X.Y(r.y);
        ctx.beginPath();
        ctx.arc(px, py, 3 + Math.min(4, Math.sqrt(Math.max(...g.map(o => o.r.loops)))), 0, 7);
        ctx.fillStyle = col ? ROLE[r.role] : '#000';
        ctx.fill();
        ctx.font = R.font(8);
        const s = R.clipText(ctx, g.map(o => o.r.name).join(', '), Math.max(60, w * 0.4)),
          tw = ctx.measureText(s).width,
          right = px + 10 + tw < X.m.l + X.pw;
        const tx = right ? px + 9 : px - 9 - tw;
        let ty = py;
        for (let k = 0; k < 8 && used.some(u => Math.abs(u.y - ty) < 9 && tx < u.x + u.w && u.x < tx + tw); k++)
          ty = py + (k % 2 ? -1 : 1) * 9 * ((k >> 1) + 1);
        used.push({ x: tx, y: ty, w: tw });
        R.text(ctx, s, tx, ty, 8, { b: 'middle' });
        R.trace(n, { i: used.length, xs: [r.x], ys: [r.y], loose: true });
        const T = R.trCache.get(n);
        if (T) T.names[used.length] = g.map(o => o.r.name).join(', ');
      }
      if (D.left) R.text(ctx, `${D.left} not in the stock-and-flow model: not shown`, X.m.l + 4, X.m.t + 9, 8);
    }
  });

  // what a scenario graph follows: the linked element, else the first target, else the first stock
  const subject = n => {
    const el = m => E.sd.isEl(m) && m.type !== 'param';
    return (
      E.inputs(n).find(el) ||
      E.sub.nodes().find(m => el(m) && S.band(m)) ||
      E.sub.nodes().find(m => m.type === 'stock') ||
      E.sub.nodes().find(el)
    );
  };
  E.variant('graph', 'scen', {
    label: 'Scenario comparison',
    group: 'VIEWS',
    w: 360,
    h: 240,
    sink: true,
    help: 'One stock, flow or variable under every saved scenario, run from t = 0 with the settings now as the reference. Save scenarios in the MAP panel: they can change values, equations and what is switched on. With a band, each scenario is run many times over the uncertainty set on the parameters and the noise, and the shaded area holds that share of the runs around the median. A target band set on the element is shaded green.',
    accepts: s => E.sd.isEl(s) && s.type !== 'param',
    title: n => 'SCENARIOS' + (subject(n) ? ' · ' + E.nameOf(subject(n)) : ''),
    props: {
      T: { def: 50, kind: 'num', min: 0.1, label: 'run to time' },
      band: { def: 'off', kind: 'sel', opts: ['off', '50%', '80%', '90%', '95%'], label: 'uncertainty band' },
      n: { def: 200, kind: 'num', min: 20, max: 1000, label: 'runs per scenario' }
    },
    init: () => ({}),
    axes: n => ['t', subject(n) ? E.nameOf(subject(n)) : 'value'],
    runs(n, all = false) {
      const s = subject(n),
        rt = E.getRt(n);
      if (!s) return null;
      E.sd.compile();
      if (!s._nm) return null;
      const key = JSON.stringify([
        s._nm,
        n.props.T,
        E.doc.scen,
        E.doc.sim.dt,
        E.doc.sim.method,
        E.sub
          .nodes()
          .filter(E.sd.isEl)
          .map(m => m.props)
      ]);
      if (rt.key !== key) {
        rt.key = key;
        rt.runs = S.runs(Math.max(+n.props.T || 50, 0.1), [s._nm]).map(r => ({
          name: r.name,
          err: r.err,
          ...r.out[s._nm]
        }));
        rt.job = rt.bands = null;
      }
      const lev = parseFloat(n.props.band) / 100 || 0,
        want = lev + ' ' + n.props.n;
      if (!lev) rt.job = rt.bands = null;
      else {
        if (rt.want !== want) rt.job = rt.bands = null;
        rt.want = want;
        rt.job ||= S.ensemble(Math.max(+n.props.T || 50, 0.1), [s._nm], n.props.n);
        if (!rt.bands && rt.job.step(all || E.fixedBudget ? 1e9 : 10))
          rt.bands = rt.runs.map((r, k) => rt.job.band(k, s._nm, lev));
      }
      return { s, runs: rt.runs, job: rt.job, bands: rt.job && rt.job.N > 1 ? rt.bands : null };
    },
    series: n => (E.kinds.scen.runs(n)?.runs || []).map(r => ({ name: r.name, t: r.t, y: r.y })),
    csv(n) {
      const D = E.kinds.scen.runs(n, true);
      if (!D) return [];
      const B = D.bands;
      return [
        ['scenario', 't', D.s._nm, ...(B ? ['low', 'median', 'high'] : [])],
        ...D.runs.flatMap((r, k) =>
          r.t.map((t, i) => [
            q(r.name),
            t,
            r.y[i],
            ...(B ? (B[k] ? [B[k].lo[i], B[k].mid[i], B[k].hi[i]] : ['', '', '']) : [])
          ])
        )
      ];
    },
    draw(ctx, n, rt, w, h) {
      const D = E.kinds.scen.runs(n);
      if (!D || !D.runs.length) return empty(ctx, n, w, h, 'Add a stock, flow or variable.');
      const b = S.band(D.s),
        B = D.bands,
        ys = D.runs.map(r => r.y).concat(B ? B.flatMap(x => (x ? [x.lo, x.hi] : [])) : []);
      const A = R.axes(
        ctx,
        w,
        h,
        [0, +n.props.T || 50],
        R.range(ys.concat(b ? [b.filter(v => v !== null)] : []), 0.08),
        {
          xl: 't',
          yl: E.nameOf(D.s)
        }
      );
      ctx.save();
      ctx.beginPath();
      ctx.rect(A.m.l, A.m.t, A.pw, A.ph);
      ctx.clip();
      if (b) {
        const y1 = b[1] === null ? A.m.t : A.Y(b[1]),
          y0 = b[0] === null ? A.m.t + A.ph : A.Y(b[0]);
        ctx.fillStyle = 'rgba(0,158,115,0.12)';
        ctx.fillRect(A.m.l, y1, A.pw, y0 - y1);
      }
      if (B)
        B.forEach((x, i) => {
          if (!x) return;
          R.serie(ctx, i);
          ctx.fillStyle = ctx.strokeStyle;
          ctx.globalAlpha = 0.16;
          ctx.beginPath();
          const ok = x.t.map((_, k) => k).filter(k => Number.isFinite(x.lo[k]) && Number.isFinite(x.hi[k]));
          for (const k of ok) ctx.lineTo(A.X(x.t[k]), A.Y(x.hi[k]));
          for (const k of ok.reverse()) ctx.lineTo(A.X(x.t[k]), A.Y(x.lo[k]));
          ctx.fill();
          ctx.globalAlpha = 1;
        });
      D.runs.forEach((r, i) => {
        R.serie(ctx, i);
        ctx.lineWidth = i ? 1.4 : 2;
        R.poly(ctx, r.t, B && B[i] ? B[i].mid : r.y, A.X, A.Y);
      });
      ctx.restore();
      R.legend(
        ctx,
        D.runs.map(r => ({ name: r.name + (r.err ? ' (error)' : '') })),
        A
      );
      if (b) R.fig && R.note(ctx, 'green band: target range');
      if (D.job) {
        const J = D.job;
        R.note(
          ctx,
          J.N < 2
            ? 'No band: nothing varies. Give a parameter an uncertainty.'
            : B
              ? `median and ${n.props.band} of ${J.N} runs`
              : `${J.done} of ${J.total} runs`,
          A.m.l + 4,
          A.m.t - 5 > 6 ? A.m.t - 5 : A.m.t + 9,
          8
        );
      }
    }
  });

  // ---------- MAP panel ----------
  let sortBy = 'reachOut',
    T = 50,
    table = null,
    runsN = 1,
    editing = null, // the scenario whose changes are open
    busy = null,
    gauging = null,
    measured = null;
  const stale = () => ((table = null), (busy = null));
  const compareNow = ui => {
    const doc = E.doc,
      ver = E.version;
    if (runsN < 2) return ((table = { doc, ...S.compare(T) }), ui.refresh());
    const me = (busy = S.ensemble(
        T,
        S.watch().map(n => n._nm),
        runsN
      )),
      slice = () => {
        if (busy !== me) return;
        if (E.doc !== doc || E.version !== ver) {
          busy = null;
          ui.refresh();
          return ui.toast('the model changed: compare again');
        }
        if (!me.step(20)) return void setTimeout(slice, 0);
        table = { doc, ...S.compare(T, me) };
        busy = null;
        ui.refresh();
      };
    ui.refresh();
    slice();
  };
  // the changes a scenario makes, one row each, and a row to add another
  let addTo = '',
    addAs = 'over';
  const WHAT = { over: 'set to', eqs: 'equation', off: 'switch off' };
  const editor = (s, ui) => {
    const { h, btn } = ui,
      box = h('div', { cls: 'sced' });
    const save = () => (stale(), E.commit(), ui.refresh());
    const row = (k, w, v, set, del) =>
      box.append(
        h(
          'div',
          { cls: 'rr sc' },
          h('span', { title: E.sd.byName[k] ? '' : 'not in the model: ignored' }, k + (E.sd.byName[k] ? '' : ' ?')),
          w === 'off'
            ? h('i', {}, 'off')
            : h('input', {
                type: 'text',
                value: v,
                'aria-label': k + ' ' + WHAT[w],
                on: { change: e => set(e.target.value.trim()) }
              }),
          btn('×', () => (del(), save()))
        )
      );
    for (const [k, v] of Object.entries(s.over))
      row(
        k,
        'over',
        v,
        x => {
          if (x === '' || !Number.isFinite(+x)) return (ui.toast('a number is needed here'), ui.refresh());
          s.over[k] = +x;
          save();
        },
        () => delete s.over[k]
      );
    for (const [k, v] of Object.entries(s.eqs || {}))
      row(
        k,
        'eqs',
        v,
        x => (x ? (s.eqs[k] = x) : delete s.eqs[k], save()),
        () => delete s.eqs[k]
      );
    for (const k of s.off || []) row(k, 'off', '', null, () => (s.off = s.off.filter(x => x !== k)));
    const els = (E.sd.nodes || []).filter(n => n._nm && Object.values(S.CAN).some(l => l.includes(n.type)));
    if (!els.some(n => n._nm === addTo)) addTo = els[0]?._nm || '';
    const can = Object.keys(WHAT).filter(w => S.CAN[w].includes(E.sd.byName[addTo]?.type));
    if (!can.includes(addAs)) addAs = can[0];
    const pick = (opts, cur, lab, set) =>
      h(
        'select',
        { 'aria-label': lab, on: { change: e => (set(e.target.value), ui.refresh()) } },
        opts.map(([v, t]) => h('option', { value: v, selected: v === cur }, t))
      );
    box.append(
      h(
        'div',
        { cls: 'rr sc' },
        pick(
          els.map(n => [n._nm, n._nm]),
          addTo,
          'element',
          v => (addTo = v)
        ),
        pick(
          can.map(w => [w, WHAT[w]]),
          addAs,
          'change',
          v => (addAs = v)
        ),
        btn('ADD', () => {
          const n = E.sd.byName[addTo];
          if (!n) return;
          if (addAs === 'off') s.off = [...new Set([...(s.off || []), addTo])];
          else if (addAs === 'eqs') (s.eqs ||= {})[addTo] = String(n.props[FIELD[n.type]] || '0');
          else
            s.over[addTo] =
              +(n.type === 'param' ? n.props.value : (E.sd.run(null, 0.001, [addTo], 0, 1, [0])[addTo].y[0] ?? 0)) || 0;
          save();
        })
      )
    );
    return box;
  };
  S.panel = (ins, ui) => {
    const { h, btn } = ui,
      A = S.analyse(),
      picked = E.sel.size === 1 ? E.byId([...E.sel][0]) : null,
      sel = A.rows.some(r => r.n === picked) ? picked : null; // a graph or a note is not part of the system
    const goto = id => {
      E.sel.clear();
      E.sel.add(id);
      ui.refresh();
      E.view.reveal?.(E.byId(id));
    };
    const sub = (s, r) => ins.append(h('div', { cls: 'ih sub' }, s, r ? h('span', { cls: 'id' }, r) : null));
    const help = s => ins.append(h('p', { cls: 'help' }, s));
    if (A.N < 2) return help('Add and link at least two model elements: stocks, flows, concepts, ODEs, operators.');
    const kv = (k, v, tip) => h('div', { cls: 'rr', title: tip || '' }, h('span', {}, k), h('b', {}, v));
    ins.append(
      h(
        'div',
        { cls: 'rep' },
        kv('elements', String(A.N)),
        kv('dependencies', String(A.links)),
        kv('feedback loops', `${A.R} R · ${A.B} B`, 'R reinforcing, B balancing'),
        kv('feedback groups', A.groups.length ? A.groups.map(g => g.length).join(', ') + ' elements' : 'none'),
        kv(
          'propagation',
          Math.round(A.propagation * 100) + '%',
          'Share of ordered pairs where a change in one element can reach the other'
        )
      )
    );
    const add = (kind, from) => {
      const t = E.kinds[kind],
        c = E.view.center(),
        [x, y] = E.freeSpot(from ? from.x + from.w + 60 : c[0] - t.w / 2, from ? from.y : c[1] - t.h / 2, t.w, t.h),
        m = E.addNode(kind, x, y);
      if (from) E.addLink(from.id, m.id);
      E.commit();
      goto(m.id);
    };
    ins.append(
      h(
        'div',
        { cls: 'btns' },
        btn('ADD MATRIX', () => add('dsm')),
        btn('ADD INFLUENCE MAP', () => add('influence')),
        btn('REGISTER CSV', () =>
          E.io.download(
            'eddy_register.csv',
            S.registerRows()
              .map(r => r.join(','))
              .join('\n'),
            'text/csv'
          )
        )
      )
    );

    // trace
    sub('TRACE', sel ? E.nameOf(sel) : '');
    const setT = dir => {
      if (!sel) return;
      const same = E.trace && sel && E.trace.id === sel.id && E.trace.dir === dir;
      S.trace(same ? null : sel, dir);
      ui.refresh();
    };
    if (sel || E.trace)
      ins.append(
        h(
          'div',
          { cls: 'btns' },
          sel
            ? ['in', 'out', 'both'].map(d =>
                btn(
                  { in: 'CAUSES', out: 'EFFECTS', both: 'BOTH' }[d],
                  () => setT(d),
                  E.trace && E.trace.id === sel.id && E.trace.dir === d ? 'pri' : ''
                )
              )
            : null,
          E.trace ? btn('CLEAR', () => (S.trace(null), ui.refresh())) : null
        )
      );
    else help('Select one element to show only what causes it, or what it affects.');

    // targets
    const kpi = A.rows.filter(r => S.band(r.n));
    sub('TARGETS', kpi.length ? String(kpi.length) : '');
    if (!kpi.length)
      help(
        'No targets yet. Select an element, open the inspector and fill in its register: a minimum or maximum makes it a target.'
      );
    else {
      const box = h('div', { cls: 'rep' });
      for (const r of kpi) {
        const v = h('b', {}),
          row = h('div', { cls: 'rr clk', on: { click: () => goto(r.id) } }, h('span', {}, r.name), v);
        const fill = () => {
          const st = S.status(r.n);
          v.textContent =
            (st === 'none' ? '–' : E.fmt(S.value(r.n))) +
            '  (' +
            S.bandText(S.band(r.n)) +
            ')' +
            (st === 'low' ? '  BELOW' : st === 'high' ? '  ABOVE' : '');
          row.classList.toggle('bad', st === 'low' || st === 'high');
        };
        fill();
        ui.syncers.push(fill);
        box.append(row);
      }
      ins.append(box);
    }

    // scenarios
    const sc = E.doc.scen || [];
    sub('SCENARIOS', sc.length ? String(sc.length) : '');
    if (!E.sub.nodes().some(n => n.type === 'param') || !E.sub.nodes().some(n => n.type === 'stock'))
      help('Scenarios need a stock-and-flow model with at least one Parameter node.');
    else {
      if (!sc.length)
        help(
          'Set the parameters and save them as a scenario, or start a new one and list what it changes: a value, an equation, or an element switched off. Compare runs them all from t = 0.'
        );
      const box = h('div', { cls: 'rep' });
      sc.forEach((s, i) => {
        const nm = h('input', {
          type: 'text',
          value: s.name,
          'aria-label': 'scenario name',
          on: { change: e => ((s.name = e.target.value || s.name), stale(), E.commit(), ui.refresh()) }
        });
        box.append(
          h(
            'div',
            { cls: 'rr sc', title: S.changes(s).join('\n') },
            nm,
            btn('EDIT', () => ((editing = editing === s ? null : s), ui.refresh()), editing === s ? 'pri' : ''),
            btn('LOAD', () => {
              const lost = S.apply(s);
              E.commit();
              E.sd.restart();
              ui.refresh();
              ui.toast('loaded ' + s.name + (lost.length ? '. Not in the model: ' + lost.join(', ') : ''));
            }),
            btn('DELETE', () => (sc.splice(i, 1), stale(), E.commit(), ui.refresh()))
          )
        );
        if (editing === s) box.append(editor(s, ui));
      });
      if (sc.length) ins.append(box);
      const num = (v, set, lab, min) =>
        h(
          'label',
          { cls: 'fld' },
          h('span', { cls: 'fl' }, lab),
          h('input', {
            type: 'number',
            value: v,
            min,
            step: 'any',
            'aria-label': lab,
            on: { change: e => set(+e.target.value) }
          })
        );
      ins.append(
        num(T, v => (T = Math.max(0.1, v || 50)), 'run to time', 0.1),
        num(runsN, v => (runsN = Math.max(1, Math.min(1000, Math.round(v) || 1))), 'runs each', 1),
        h(
          'div',
          { cls: 'btns' },
          btn('SAVE CURRENT', () => (S.capture(), stale(), E.commit(), ui.refresh())),
          btn('NEW', () => {
            editing = { name: 'scenario ' + (sc.length + 1), over: {} };
            (E.doc.scen ||= []).push(editing);
            stale();
            E.commit();
            ui.refresh();
          }),
          sc.length ? btn(busy ? 'RUNNING' : 'COMPARE', () => compareNow(ui), 'pri') : null,
          sc.length && sel && E.sd.isEl(sel) && sel.type !== 'param'
            ? btn('GRAPH ' + E.nameOf(sel), () => add('scen', sel))
            : null
        )
      );
      if (runsN > 1 && !S.varies())
        help('Every run would be the same: give a parameter an uncertainty in the inspector, such as 10% or 2 to 8.');
      if (table && table.doc === E.doc && table.rows.length) {
        const tb = h('table', { cls: 'tbl' });
        tb.append(
          h(
            'tr',
            {},
            h('th', {}, 'at t = ' + E.fmt(table.T)),
            table.outs.map(o => h('th', {}, o))
          )
        );
        for (const r of table.rows)
          tb.append(
            h(
              'tr',
              {},
              h('td', {}, r.name),
              r.cells.map(c =>
                h(
                  'td',
                  {
                    cls: c.ok === 'low' || c.ok === 'high' ? 'bad' : '',
                    title:
                      (r.error ? r.error + '. ' : '') +
                      `min ${E.fmt(c.min)}, max ${E.fmt(c.max)}` +
                      (c.inBand === null ? '' : `, inside target ${Math.round(c.inBand * 100)}% of the run`)
                  },
                  Number.isFinite(c.last) ? E.fmt(c.last) : '–',
                  c.lo === undefined ? null : h('small', {}, `${E.fmt(c.lo)} to ${E.fmt(c.hi)}`),
                  c.chance === undefined ? null : h('small', {}, `on target ${Math.round(c.chance * 100)}%`)
                )
              )
            )
          );
        ins.append(h('div', { cls: 'tbw' }, tb));
        for (const r of table.rows) if (r.error) help(`${r.name} did not run. ${r.error}`);
        if (table.runsEach)
          help(`Small figures: the range holding 90% of ${table.runsEach} runs, and how many end inside the target.`);
      }
    }

    E.opt.panel(ins, ui);
    E.fit.panel(ins, ui, add);

    // leverage
    const runs = A.rows.some(r => E.sd.isEl(r.n) && r.n.type !== 'param'),
      J = strong && measured === strong && strong.doc === E.doc && strong.key === strengthKey(strong.T) ? strong : null;
    if (runs) {
      sub('STRENGTH', J && sel ? E.nameOf(sel) : '');
      if (!J)
        help(
          'Measure how strong each effect is: every element is nudged in test runs and the change in the others is recorded.'
        );
      else if (!sel || !J.ids.has(sel.id)) help('Select an element to see its strongest causes and effects.');
      else
        for (const [lab, l] of [
          ['caused by', J.causes(sel.id)],
          ['acts on', J.effects(sel.id)]
        ]) {
          const box = h('div', { cls: 'rep' }),
            top = l[0]?.size || 1;
          for (const e of l.slice(0, 6))
            box.append(
              h(
                'div',
                {
                  cls: 'rr clk',
                  title: `average change per 1% nudge, runs to t = ${E.fmt(J.T)}`,
                  style: `background:linear-gradient(90deg, var(--accs) ${((100 * e.size) / top).toFixed(1)}%, var(--soft) 0)`,
                  on: { click: () => goto(e.id) }
                },
                h('span', {}, lab + ' ' + E.nameOf(E.byId(e.id))),
                h('b', {}, ['−', '±', '+'][e.sign + 1] + E.fmt(e.size) + '%')
              )
            );
          l.length
            ? ins.append(box)
            : help(lab === 'acts on' ? 'It changes nothing else.' : 'Nothing else changes it.');
        }
      ins.append(
        h(
          'div',
          { cls: 'btns' },
          btn(
            gauging ? 'MEASURING' : J ? 'MEASURE AGAIN' : 'MEASURE',
            () => {
              const me = (gauging = S.strength(T)),
                slice = () => {
                  if (gauging !== me) return;
                  if (!me.step(20)) return void setTimeout(slice, 0);
                  gauging = null;
                  measured = me;
                  sortBy = 'str';
                  ui.refresh();
                };
              ui.refresh();
              slice();
            },
            J ? '' : 'pri'
          ),
          J
            ? btn('STRENGTH CSV', () =>
                E.io.download(
                  'eddy_strength.csv',
                  S.strengthRows(J)
                    .map(r => r.join(','))
                    .join('\n'),
                  'text/csv'
                )
              )
            : null
        )
      );
    }
    const KEYS = Object.assign(
        { reachOut: 'reach', reachIn: 'reached by', loops: 'loops' },
        J ? { str: 'strength' } : {}
      ),
      val = (r, k) => (k === 'str' ? (J.ids.has(r.id) ? J.out(r.id) : null) : r[k]);
    if (!KEYS[sortBy]) sortBy = 'reachOut';
    sub('ELEMENTS');
    ins.append(
      h(
        'div',
        { cls: 'btns' },
        Object.entries(KEYS).map(([k, lab]) =>
          btn(lab.toUpperCase(), () => ((sortBy = k), ui.refresh()), sortBy === k ? 'pri' : '')
        )
      )
    );
    const tb = h('table', { cls: 'tbl' });
    tb.append(
      h(
        'tr',
        {},
        ['element', 'role', 'reach', 'by', 'loops', ...(J ? ['str.'] : [])].map(s => h('th', {}, s))
      )
    );
    for (const r of A.rows
      .slice()
      .sort((a, b) => (val(b, sortBy) ?? -1) - (val(a, sortBy) ?? -1))
      .slice(0, 80))
      tb.append(
        h(
          'tr',
          { cls: 'clk' + (E.sel.has(r.id) ? ' on' : ''), on: { click: () => goto(r.id) } },
          h('td', {}, r.name),
          h('td', { style: 'color:' + ROLE[r.role] }, r.role),
          [r.reachOut, r.reachIn, r.loops].map(v => h('td', {}, String(v))),
          J ? h('td', {}, val(r, 'str') === null ? '–' : String(+val(r, 'str').toPrecision(2))) : null
        )
      );
    if (J) tb.classList.add('tight');
    ins.append(h('div', { cls: 'tbw' }, tb));
    if (E.loops.list.length >= 300) help('Loop counts stop at the first 300 loops.');
  };

  // register entry of one element, in the inspector
  let regOpen = false;
  S.registerBox = (n, ui) => {
    const { h } = ui,
      m = n.meta || {};
    const set = (k, v) => {
      const o = Object.assign({}, n.meta);
      v === '' ? delete o[k] : (o[k] = v);
      Object.keys(o).length ? (n.meta = o) : delete n.meta;
      E.commit();
      ui.refreshSoon();
    };
    const fld = (k, lab, el) => h('label', { cls: 'fld' }, h('span', { cls: 'fl' }, lab), el);
    const inp = (k, lab, type) =>
      fld(
        k,
        lab,
        h('input', {
          type,
          step: 'any',
          value: m[k] ?? '',
          on: { change: e => set(k, type === 'number' && e.target.value !== '' ? +e.target.value : e.target.value) }
        })
      );
    const pick = (k, lab, opts) =>
      fld(
        k,
        lab,
        h(
          'select',
          { on: { change: e => set(k, e.target.value) } },
          opts.map(o => h('option', { value: o, selected: (m[k] || '') === o }, o || '–'))
        )
      );
    return h(
      'details',
      { cls: 'reg', open: regOpen, on: { toggle: e => (regOpen = e.target.open) } },
      h('summary', {}, 'REGISTER'),
      inp('lo', 'target min', 'number'),
      inp('hi', 'target max', 'number'),
      inp('owner', 'owner', 'text'),
      pick('status', 'status', S.STATUS),
      pick('conf', 'evidence', S.CONF),
      inp('tags', 'tags', 'text'),
      inp('note', 'note', 'text')
    );
  };
  S.isPart = isPart;
})();
