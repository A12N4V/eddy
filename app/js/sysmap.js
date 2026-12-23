// EDDY system map: structure and management of a model as a whole. Pure analysis first (also used by MCP), then
// three kinds of Graph (dependency matrix, influence map, scenario comparison) and the MAP side panel.
//   node.meta   = { owner, status, conf, tags, note, lo, hi }   register entry; lo/hi is the target band
//   doc.fit     = measured data and fit settings, see fit.js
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
    const nodes = E.doc.nodes.filter(isPart),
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
  S.cleanScen = l =>
    (Array.isArray(l) ? l : []).slice(0, 50).flatMap(s => {
      if (!s || typeof s.over !== 'object' || !s.over) return [];
      const over = Object.fromEntries(
        Object.entries(s.over)
          .filter(([, v]) => v !== '' && Number.isFinite(+v))
          .map(([k, v]) => [k, +v])
      );
      return [{ name: String(s.name || 'scenario').slice(0, 80), over }];
    });
  const params = () => E.doc.nodes.filter(n => n.type === 'param' && n._nm);
  S.capture = name => {
    E.sd.compile();
    const over = Object.fromEntries(params().map(n => [n._nm, +n.props.value]));
    (E.doc.scen ||= []).push({ name: name || 'scenario ' + (E.doc.scen.length + 1), over });
    return E.doc.scen[E.doc.scen.length - 1];
  };
  S.apply = sc => {
    E.sd.compile();
    for (const n of params()) if (sc.over[n._nm] !== undefined) n.props.value = sc.over[n._nm];
    E.touch();
  };
  // current settings plus every saved scenario, each from t = 0 to T
  S.runs = (T, outs) => {
    E.sd.compile();
    if (E.sd.err || !outs.length) return [];
    const has = new Set(params().map(n => n._nm));
    return [{ name: 'current', over: null }, ...(E.doc.scen || [])].map(sc => {
      // a parameter renamed or deleted since is ignored
      const over = sc.over && Object.fromEntries(Object.entries(sc.over).filter(([k]) => has.has(k)));
      return { name: sc.name, over, out: E.sd.run(over, T, outs, 0, 20000) };
    });
  };
  S.compare = T => {
    E.sd.compile();
    const el = (E.sd.nodes || []).filter(n => n._nm && n.type !== 'param'),
      kpi = el.filter(S.band),
      pick = kpi.length ? kpi : el.filter(n => n.type === 'stock');
    const runs = S.runs(
      T,
      pick.map(n => n._nm)
    );
    return {
      T,
      outs: pick.map(n => n._nm),
      rows: runs.map(r => ({
        name: r.name,
        cells: pick.map(n => {
          const y = r.out[n._nm].y.filter(Number.isFinite),
            b = S.band(n);
          return {
            last: y[y.length - 1],
            min: Math.min(...y),
            max: Math.max(...y),
            ok: b ? judge(y[y.length - 1], b) : null,
            inBand: b ? y.filter(v => judge(v, b) === 'ok').length / (y.length || 1) : null
          };
        })
      }))
    };
  };

  // ---------- Graph kinds ----------
  const empty = (ctx, n, w, h, s) => {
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
      const N = A.N,
        fs = Math.max(4, Math.min(9, (Math.min(w, h) * 0.72) / N));
      ctx.font = R.font(fs);
      const lab = A.order.map(i => R.clipText(ctx, A.rows[i].name, w * 0.26)),
        m = Math.max(...lab.map(s => ctx.measureText(s).width)) + 8,
        cell = Math.min((w - m - 8) / N, (h - m - 8) / N),
        x0 = m,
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
    help: 'Every element placed by how much of the system it reaches (up) and how much of the system reaches it (right). Top left: drivers, the levers to pull. Top right: relays, powerful but unstable. Bottom right: outcomes, the things to measure. Needs no link.',
    noIn: true,
    inDesc: 'nothing: it reads the whole model',
    title: () => 'INFLUENCE MAP',
    props: {},
    init: () => ({}),
    axes: () => ['dependence: elements that reach it', 'influence: elements it reaches'],
    csv: () => [
      ['name', 'dependence', 'influence', 'loops', 'role'],
      ...S.analyse().rows.map(r => [q(r.name), r.reachIn, r.reachOut, r.loops, r.role])
    ],
    draw(ctx, n, rt, w, h) {
      const A = S.analyse(),
        rows = A.rows.filter(r => r.role !== 'isolated');
      if (rows.length < 2) return empty(ctx, n, w, h, 'Add and link at least two model elements.');
      const mx = Math.max(1, ...rows.map(r => r.reachIn)),
        my = Math.max(1, ...rows.map(r => r.reachOut)),
        X = R.axes(ctx, w, h, [-mx * 0.08, mx * 1.18], [-my * 0.1, my * 1.12], { xl: 'dependence', yl: 'influence' });
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(X.X(A.mi), X.m.t);
      ctx.lineTo(X.X(A.mi), X.m.t + X.ph);
      ctx.moveTo(X.m.l, X.Y(A.mo));
      ctx.lineTo(X.m.l + X.pw, X.Y(A.mo));
      ctx.stroke();
      ctx.setLineDash([]);
      // elements at the same place share one dot and a combined label
      const at = new Map();
      for (const r of rows) {
        const k = r.reachIn + ',' + r.reachOut;
        at.has(k) ? at.get(k).push(r) : at.set(k, [r]);
      }
      const col = R.colorOn(n),
        used = [];
      for (const g of [...at.values()].sort((a, b) => b[0].reachOut - a[0].reachOut)) {
        const r = g[0],
          px = X.X(r.reachIn),
          py = X.Y(r.reachOut);
        ctx.beginPath();
        ctx.arc(px, py, 3 + Math.min(4, Math.sqrt(Math.max(...g.map(o => o.loops)))), 0, 7);
        ctx.fillStyle = col ? ROLE[r.role] : '#000';
        ctx.fill();
        ctx.font = R.font(8);
        const s = R.clipText(ctx, g.map(o => o.name).join(', '), Math.max(60, w * 0.4)),
          tw = ctx.measureText(s).width,
          right = px + 10 + tw < X.m.l + X.pw;
        const tx = right ? px + 9 : px - 9 - tw;
        let ty = py;
        for (let k = 0; k < 8 && used.some(u => Math.abs(u.y - ty) < 9 && tx < u.x + u.w && u.x < tx + tw); k++)
          ty = py + (k % 2 ? -1 : 1) * 9 * ((k >> 1) + 1);
        used.push({ x: tx, y: ty, w: tw });
        R.text(ctx, s, tx, ty, 8, { b: 'middle' });
        R.trace(n, { i: used.length, xs: [r.reachIn], ys: [r.reachOut], loose: true });
        const T = R.trCache.get(n);
        if (T) T.names[used.length] = g.map(o => o.name).join(', ');
      }
    }
  });

  // what a scenario graph follows: the linked element, else the first target, else the first stock
  const subject = n => {
    const el = m => E.sd.isEl(m) && m.type !== 'param';
    return (
      E.inputs(n).find(el) ||
      E.doc.nodes.find(m => el(m) && S.band(m)) ||
      E.doc.nodes.find(m => m.type === 'stock') ||
      E.doc.nodes.find(el)
    );
  };
  E.variant('graph', 'scen', {
    label: 'Scenario comparison',
    group: 'VIEWS',
    w: 360,
    h: 240,
    sink: true,
    help: 'One stock, flow or variable under every saved scenario, run from t = 0 with the settings now as the reference. Save scenarios in the MAP panel. A target band set on the element is shaded.',
    accepts: s => E.sd.isEl(s) && s.type !== 'param',
    title: n => 'SCENARIOS' + (subject(n) ? ' · ' + E.nameOf(subject(n)) : ''),
    props: { T: { def: 50, kind: 'num', min: 0.1, label: 'run to time' } },
    init: () => ({}),
    axes: n => ['t', subject(n) ? E.nameOf(subject(n)) : 'value'],
    runs(n) {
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
        E.doc.nodes.filter(E.sd.isEl).map(m => m.props)
      ]);
      if (rt.key !== key) {
        rt.key = key;
        rt.runs = S.runs(Math.max(+n.props.T || 50, 0.1), [s._nm]).map(r => ({ name: r.name, ...r.out[s._nm] }));
      }
      return { s, runs: rt.runs };
    },
    series: n => (E.kinds.scen.runs(n)?.runs || []).map(r => ({ name: r.name, t: r.t, y: r.y })),
    csv(n) {
      const D = E.kinds.scen.runs(n);
      return D ? [['scenario', 't', D.s._nm], ...D.runs.flatMap(r => r.t.map((t, i) => [q(r.name), t, r.y[i]]))] : [];
    },
    draw(ctx, n, rt, w, h) {
      const D = E.kinds.scen.runs(n);
      if (!D || !D.runs.length) return empty(ctx, n, w, h, 'Add a stock, flow or variable.');
      const b = S.band(D.s),
        ys = D.runs.map(r => r.y);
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
      D.runs.forEach((r, i) => {
        R.serie(ctx, i);
        ctx.lineWidth = i ? 1.4 : 2;
        R.poly(ctx, r.t, r.y, A.X, A.Y);
      });
      ctx.restore();
      R.legend(
        ctx,
        D.runs.map(r => ({ name: r.name })),
        A
      );
    }
  });

  // ---------- MAP panel ----------
  let sortBy = 'reachOut',
    T = 50,
    table = null;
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
    if (!E.doc.nodes.some(n => n.type === 'param') || !E.doc.nodes.some(n => n.type === 'stock'))
      help('Scenarios need a stock-and-flow model with at least one Parameter node.');
    else {
      if (!sc.length)
        help(
          'Set the parameters, save them as a scenario, change them and save again. Compare runs them all from t = 0.'
        );
      const box = h('div', { cls: 'rep' });
      sc.forEach((s, i) => {
        const nm = h('input', {
          type: 'text',
          value: s.name,
          'aria-label': 'scenario name',
          on: { change: e => ((s.name = e.target.value || s.name), (table = null), E.commit(), ui.refresh()) }
        });
        box.append(
          h(
            'div',
            {
              cls: 'rr sc',
              title: Object.entries(s.over)
                .map(([k, v]) => k + ' = ' + v)
                .join('\n')
            },
            nm,
            btn('LOAD', () => (S.apply(s), E.commit(), E.sd.restart(), ui.refresh(), ui.toast('loaded ' + s.name))),
            btn('DELETE', () => (sc.splice(i, 1), (table = null), E.commit(), ui.refresh()))
          )
        );
      });
      if (sc.length) ins.append(box);
      const tIn = h('input', {
        type: 'number',
        value: T,
        min: 0.1,
        step: 'any',
        'aria-label': 'run to time',
        on: { change: e => (T = Math.max(0.1, +e.target.value || 50)) }
      });
      ins.append(
        h('label', { cls: 'fld' }, h('span', { cls: 'fl' }, 'run to time'), tIn),
        h(
          'div',
          { cls: 'btns' },
          btn('SAVE CURRENT', () => (S.capture(), (table = null), E.commit(), ui.refresh())),
          sc.length ? btn('COMPARE', () => ((table = { doc: E.doc, ...S.compare(T) }), ui.refresh()), 'pri') : null,
          sc.length && sel && E.sd.isEl(sel) && sel.type !== 'param'
            ? btn('GRAPH ' + E.nameOf(sel), () => add('scen', sel))
            : null
        )
      );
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
                      `min ${E.fmt(c.min)}, max ${E.fmt(c.max)}` +
                      (c.inBand === null ? '' : `, inside target ${Math.round(c.inBand * 100)}% of the run`)
                  },
                  Number.isFinite(c.last) ? E.fmt(c.last) : '–'
                )
              )
            )
          );
        ins.append(h('div', { cls: 'tbw' }, tb));
      }
    }

    E.fit.panel(ins, ui, add);

    // leverage
    const KEYS = { reachOut: 'influence', reachIn: 'dependence', loops: 'loops' };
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
        ['element', 'role', 'infl.', 'dep.', 'loops'].map(s => h('th', {}, s))
      )
    );
    for (const r of A.rows
      .slice()
      .sort((a, b) => b[sortBy] - a[sortBy])
      .slice(0, 80))
      tb.append(
        h(
          'tr',
          { cls: 'clk' + (E.sel.has(r.id) ? ' on' : ''), on: { click: () => goto(r.id) } },
          h('td', {}, r.name),
          h('td', { style: 'color:' + ROLE[r.role] }, r.role),
          [r.reachOut, r.reachIn, r.loops].map(v => h('td', {}, String(v)))
        )
      );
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
