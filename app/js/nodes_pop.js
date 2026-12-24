'use strict';
// EDDY models of individuals: queues (customers, jobs, requests) and populations of agents with your own rules.
// Both are cells of the model (see sd.js): they advance on the model clock, their settings can read any named
// value, and what they count can be used in any equation, sweep, ensemble or fit.
(() => {
  const R = E.R;
  // An expression from a setting, compiled over the model's values and a few names of its own
  const expr = (src, own, ext, what) => {
    let ast;
    try {
      ast = E.parse(String(src));
    } catch (e) {
      throw new Error(`${what}: ${e.message}`);
    }
    const ids = [...new Set(E.astNames(ast).ids)].filter(x => !E.RESERVED.has(x) && x !== 't' && x !== 'dt'),
      mine = ids.filter(x => own.includes(x)),
      out = ids.filter(x => !own.includes(x));
    for (const x of out) if (!ext.includes(x)) ext.push(x);
    const f = E.mkfn(
      ['$O', '$V', 't', 'dt'],
      (mine.length ? `const {${mine.join(',')}}=$O;` : '') +
        (out.length ? `const {${out.join(',')}}=$V;` : '') +
        `return +(${E.toJS(ast)});`
    );
    f.ids = ids;
    return f;
  };
  const amount = (v, what) => {
    if (!Number.isFinite(v)) throw new Error(`${what} is not a number`);
    return Math.max(0, v);
  };
  // the block draws and plots a log of its named values
  const logger = (rt, names) => {
    rt.h = names.map(() => new E.Hist());
    return (s, t) => {
      const get = rt.cell.read(s);
      names.forEach((name, i) => rt.h[i].push(t, get(rt.cell.named.get(name))));
    };
  };
  const seriesOf = n => {
    const rt = E.getRt(n);
    return rt.h ? rt.names.map((name, i) => ({ name, t: rt.h[i].t, y: rt.h[i].y, minor: !!rt.minor?.(name) })) : [];
  };
  const broken = (e, rt = {}) => Object.assign(rt, { err: e.message, cell: null, names: [], h: [] });

  // ---------- queue ----------
  const Q = [
    'length',
    'waiting',
    'busy',
    'load',
    'wait',
    'wait_p95',
    'arrived',
    'served',
    'lost',
    'left',
    'avg_length',
    'avg_waiting',
    'avg_load'
  ];
  const expo = () => -Math.log(1 - E.rand());
  const gauss = () => Math.sqrt(2 * expo()) * Math.cos(2 * Math.PI * E.rand());
  const place = (a, v) => {
    let lo = 0,
      hi = a.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (a[m] < v) lo = m + 1;
      else hi = m;
    }
    return lo;
  };
  // a service time with mean m and coefficient of variation cv
  const DRAW = {
    exponential: m => m * expo(),
    fixed: m => m,
    lognormal: (m, cv) => {
      const v = Math.log(1 + cv * cv);
      return m * Math.exp(Math.sqrt(v) * gauss() - v / 2);
    }
  };
  E.reg('queue', {
    label: 'Queue',
    group: 'SYSTEMS',
    w: 280,
    h: 170,
    cell: true,
    help: 'Customers, jobs or requests that arrive at random, wait in line and are served by one or more servers. Every setting can be an equation that reads the model. Link a queue to another and whoever finishes here arrives there one step later; with several links each goes to one at random. Arrival and service times are exact, not rounded to the step.',
    inDesc: 'another queue (its finished customers arrive here), or any named value used in a setting',
    outDesc:
      'length, waiting, busy, load, wait, wait_p95, arrived, served, lost, left and running averages: use them by name in any equation, or link to a graph',
    props: {
      name: { def: '', kind: 'text', label: 'name' },
      arrivals: { def: '0.8', kind: 'text', label: 'arrivals per unit time' },
      servers: { def: '1', kind: 'text', label: 'servers' },
      service: { def: '1', kind: 'text', label: 'mean service time' },
      shape: { def: 'exponential', kind: 'sel', opts: Object.keys(DRAW), label: 'service times' },
      cv: { def: 1, kind: 'num', min: 0, max: 5, label: 'spread of service times (lognormal: sd / mean)' },
      room: { def: '', kind: 'text', label: 'room for (waiting + in service, blank = no limit)' },
      patience: { def: '', kind: 'text', label: 'mean patience before leaving (blank = waits forever)' },
      onward: { def: '1', kind: 'text', label: 'fraction going on to linked queues' },
      warmup: { def: 0, kind: 'num', min: 0, label: 'leave out of averages before t =' }
    },
    init(n) {
      const p = n.props,
        ext = [],
        rt = { t: 0, names: Q };
      try {
        const opt = (src, what) => (String(src ?? '').trim() ? expr(src, [], ext, what) : null);
        const need = (src, what) => {
          const f = opt(src, what);
          if (!f) throw new Error(`${what} is empty`);
          return f;
        };
        const rate = need(p.arrivals, 'arrivals'),
          servers = need(p.servers, 'servers'),
          service = need(p.service, 'mean service time'),
          room = opt(p.room, 'room'),
          patience = opt(p.patience, 'patience'),
          onward = opt(p.onward, 'fraction going on'),
          draw = DRAW[p.shape] || DRAW.exponential,
          warm = +p.warmup || 0;
        const named = new Map(Q.map((k, i) => [k, { i }]));
        const val = (f, V, t, h, what) => amount(f({}, V, t, h), what);
        const read = s => e => {
          const T = s.T || 1;
          return [
            () => s.line.length - s.head + s.busy.length,
            () => s.line.length - s.head,
            () => s.busy.length,
            () => (s.c > 0 ? s.busy.length / s.c : 0),
            () => (s.nW ? s.sumW / s.nW : 0),
            () => {
              const w = s.sorted;
              return w.length ? w[Math.min(w.length - 1, Math.floor(0.95 * w.length))] : 0;
            },
            () => s.arrived,
            () => s.served,
            () => s.lost,
            () => s.left,
            () => s.aL / T,
            () => s.aQ / T,
            () => (s.aC > 0 ? s.aB / s.aC : 0)
          ][e.i]();
        };
        rt.cell = {
          always: true,
          ext,
          named,
          read,
          start: V => {
            const c = Math.floor(val(servers, V, E.sd.t || 0, E.sd.dt(), 'servers'));
            return { line: [], head: 0, busy: [], next: expo(), c, out: [], arrived: 0, served: 0, lost: 0, left: 0,
              sumW: 0, nW: 0, last: [], sorted: [], aL: 0, aQ: 0, aB: 0, aC: 0, T: 0 }; // prettier-ignore
          },
          // everything that happens between t and t+h, in order of time
          hop: (was, V, t, h) => {
            const s = { ...was, out: [] },
              end = t + h,
              lam = val(rate, V, t, h, 'arrivals'),
              m = val(service, V, t, h, 'mean service time'),
              cap = room ? val(room, V, t, h, 'room') : Infinity,
              pat = patience ? val(patience, V, t, h, 'patience') : Infinity,
              on = onward ? val(onward, V, t, h, 'fraction going on') : 0,
              next = E.sub
                .links()
                .filter(l => l.from === n.id)
                .map(l => E.byId(l.to))
                .filter(b => b && b.type === 'queue')
                .map(b => b.id);
            s.c = Math.floor(val(servers, V, t, h, 'servers'));
            // customers sent here by other queues in the step before this one
            const sent = [];
            for (const l of E.sub.links())
              if (l.to === n.id && E.byId(l.from)?.type === 'queue')
                for (const o of V['@' + l.from]?.out || []) if (o.to === n.id) sent.push(o.t + h);
            sent.sort((a, b) => a - b);
            let now = t,
              si = 0,
              guard = 0;
            const begin = c => {
              if (now >= warm) {
                s.sumW += now - c.a;
                s.nW++;
                // the last 2000 waits, in order of time and in order of size
                s.last.push(now - c.a);
                s.sorted.splice(place(s.sorted, now - c.a), 0, now - c.a);
                if (s.last.length > 2000) s.sorted.splice(place(s.sorted, s.last.shift()), 1);
              }
              s.busy.push(now + draw(m, Math.max(0, +p.cv || 0)));
            };
            const fill = () => {
              while (s.busy.length < s.c && s.head < s.line.length) begin(s.line[s.head++]);
              if (s.head > 512 && s.head * 2 > s.line.length) {
                s.line = s.line.slice(s.head);
                s.head = 0;
              }
            };
            const arrive = () => {
              s.arrived++;
              const here = s.line.length - s.head + s.busy.length;
              if (here >= cap) s.lost++;
              else if (s.busy.length < s.c) begin({ a: now });
              else s.line.push({ a: now, g: pat < Infinity ? now + pat * expo() : Infinity });
            };
            fill();
            for (;;) {
              if (++guard > 2e5)
                throw new Error('more than 200,000 events in one step: use a smaller dt or lower rates');
              const tA = lam > 0 ? now + s.next / lam : Infinity,
                tS = si < sent.length ? Math.max(now, sent[si]) : Infinity;
              let tD = Infinity,
                iD = -1,
                tG = Infinity,
                iG = -1;
              for (let i = 0; i < s.busy.length; i++) if (s.busy[i] < tD) tD = s.busy[(iD = i)];
              if (pat < Infinity)
                for (let i = s.head; i < s.line.length; i++) if (s.line[i].g < tG) tG = s.line[(iG = i)].g;
              const at = Math.max(now, Math.min(tA, tS, tD, tG, end)),
                from = Math.max(now, warm);
              if (at > from) {
                const d = at - from,
                  q = s.line.length - s.head;
                s.aL += d * (q + s.busy.length);
                s.aQ += d * q;
                s.aB += d * s.busy.length;
                s.aC += d * s.c;
                s.T += d;
              }
              if (lam > 0) s.next = Math.max(0, s.next - lam * (at - now));
              now = at;
              if (Math.min(tA, tS, tD, tG) > end) break;
              if (tD <= at) {
                s.busy.splice(iD, 1);
                s.served++;
                if (next.length && E.rand() < on) s.out.push({ t: now, to: next[Math.floor(E.rand() * next.length)] });
                fill();
              } else if (tG <= at) {
                s.line.splice(iG, 1);
                s.left++;
              } else if (tS <= at) {
                si++;
                arrive();
              } else {
                s.next = expo();
                arrive();
              }
            }
            return s;
          },
          show: (s, t) => {
            rt.x = s;
            rt.log(s, t);
          }
        };
        rt.minor = k => !['length', 'waiting', 'busy'].includes(k);
        rt.log = logger(rt, Q);
      } catch (e) {
        return broken(e, rt);
      }
      return rt;
    },
    series: seriesOf,
    badge: (n, rt) => (rt.x ? `${rt.x.line.length - rt.x.head} waiting` : ''),
    draw(ctx, n, rt, w, h) {
      if (!rt.x) return;
      const s = rt.x,
        q = s.line.length - s.head,
        c = R.colorOn(n) ? R.SER[0] : '#000',
        k = Math.min(s.c, 24),
        rows = Math.min(k, 6) || 1,
        cols = Math.ceil(k / rows) || 1,
        bx = w - 12 - cols * 13,
        mid = 38,
        fit = Math.max(1, Math.floor((bx - 34) / 9));
      // the line, longest wait nearest the servers, then the servers
      for (let i = 0; i < Math.min(q, fit); i++) {
        ctx.beginPath();
        ctx.arc(bx - 12 - i * 9, mid, 3.4, 0, 6.2832);
        ctx.fillStyle = c;
        ctx.fill();
      }
      if (q > fit) R.text(ctx, `+${q - fit}`, 5, mid + 3, 8, { w: 700 });
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#000';
      for (let i = 0; i < k; i++) {
        const x = bx + Math.floor(i / rows) * 13,
          y = mid - rows * 5.5 + (i % rows) * 11;
        ctx.strokeRect(x + 0.5, y + 0.5, 9, 9);
        if (i < (s.busy.length * k) / Math.max(1, s.c)) {
          ctx.fillStyle = c;
          ctx.fillRect(x + 2.5, y + 2.5, 5, 5);
        }
      }
      const top = 78;
      R.spark(ctx, rt.h[0].y, 6, top, w - 12, Math.max(10, h - top - 28));
      const get = rt.cell.read(s),
        v = k => E.fmt(get(rt.cell.named.get(k)));
      R.text(
        ctx,
        `in system ${v('length')}   load ${v('avg_load')}   wait ${v('wait')}   p95 ${v('wait_p95')}`,
        6,
        h - 14,
        8,
        { w: 700 }
      );
      R.text(ctx, `served ${s.served}   lost ${s.lost}   left ${s.left}   t=${E.fmt(rt.t)}`, 6, h - 4, 8);
    }
  });

  // ---------- population ----------
  const CONTACT = ['well mixed', 'plane', 'random network', 'small world', 'scale free'];
  const parseRules = text => {
    const states = [],
      rules = [];
    const add = s => (states.includes(s) ? states.indexOf(s) : states.push(s) - 1);
    String(text || '')
      .split('\n')
      .forEach((raw, i) => {
        const line = raw.replace(/#.*/, '').trim();
        if (!line) return;
        const m = /^([A-Za-z]\w*)\s*(?:->|→)\s*([A-Za-z]\w*)\s*:\s*(.+)$/.exec(line);
        if (!m) throw new Error(`rule ${i + 1} should read like  S -> I : beta*near(I)`);
        if (m[1] === m[2]) throw new Error(`rule ${i + 1} goes from ${m[1]} to itself`);
        rules.push({ a: add(m[1]), b: add(m[2]), src: m[3], line });
      });
    if (!rules.length) throw new Error('write at least one rule, such as  S -> I : beta*near(I)');
    if (states.length > 12) throw new Error('a population can have up to 12 states');
    return { states, rules };
  };
  const wire = (kind, N, k) => {
    const adj = Array.from({ length: N }, () => []),
      join = (a, b) => {
        if (a === b || adj[a].includes(b)) return false;
        adj[a].push(b);
        adj[b].push(a);
        return true;
      },
      any = () => Math.floor(E.rand() * N);
    k = Math.min(k, N - 1);
    if (kind === 'random network') {
      for (let e = 0, tries = 0; e < (N * k) / 2 && tries < N * k * 5; tries++) if (join(any(), any())) e++;
    } else if (kind === 'small world') {
      for (let i = 0; i < N; i++)
        for (let d = 1; d <= Math.max(1, Math.round(k / 2)); d++)
          if (E.rand() < 0.1 || !join(i, (i + d) % N)) join(i, any());
    } else {
      const m = Math.max(1, Math.round(k / 2)),
        ends = [];
      for (let i = 1; i <= m && i < N; i++) if (join(0, i)) ends.push(0, i);
      for (let i = m + 1; i < N; i++)
        for (let e = 0, tries = 0; e < m && tries < 50; tries++) {
          const b = ends[Math.floor(E.rand() * ends.length)];
          if (join(i, b)) {
            ends.push(i, b);
            e++;
          }
        }
    }
    return adj;
  };
  E.reg('population', {
    label: 'Population',
    group: 'SYSTEMS',
    w: 300,
    h: 270,
    cell: true,
    help: 'Individuals that change state by rules you write, one per line: S -> I : beta*near(I). The rate can use near(X), how many of this agent’s contacts are in state X; share(X), the fraction of them; the head count of any state by its name; N; trait, a random number from 0 to 1 that each agent keeps; your parameters; and any value in the model. An agent changes with chance 1 − exp(−rate·dt) in each step.',
    inDesc: 'any named value, used by writing its name in a rule',
    outDesc:
      'the head count of each state, and changes per unit time of each rule as S_to_I: use them by name in any equation, or link to a graph',
    props: {
      name: { def: '', kind: 'text', label: 'name' },
      rules: { def: 'S -> I : beta*near(I)\nI -> R : gamma', kind: 'code', label: 'rules' },
      params: {
        def: 'beta = 0.1 [0, 0.5]\ngamma = 0.2 [0, 1]',
        kind: 'params',
        label: 'parameters  name = v [min, max]'
      },
      init: { def: 'I = 10', kind: 'text', label: 'starting head counts (the rest take the first state)' },
      N: { def: 600, kind: 'num', min: 2, max: 20000, label: 'agents' },
      contact: { def: 'plane', kind: 'sel', opts: CONTACT, label: 'who meets whom' },
      k: { def: 8, kind: 'num', min: 1, max: 100, label: 'contacts each (not used on the plane)' },
      radius: { def: 0.05, kind: 'num', min: 0.005, max: 0.3, live: true, label: 'contact radius (plane)' },
      speed: { def: 0.1, kind: 'num', min: 0, max: 2, live: true, label: 'distance moved per √time (plane)' }
    },
    init(n) {
      const p = n.props,
        ext = [],
        rt = { t: 0, names: [] };
      try {
        const { states, rules } = parseRules(p.rules),
          params = E.parseParams(p.params),
          kind = CONTACT.includes(p.contact) ? p.contact : 'plane',
          N = Math.round(+p.N);
        const top = kind === 'well mixed' ? 20000 : 5000;
        if (!(N >= 2 && N <= top))
          throw new Error(
            `agents must be from 2 to ${top}${kind === 'well mixed' ? '' : ' when they have places or a network'}`
          );
        for (const s of states)
          if (E.RESERVED.has(s) || s === 't' || s === 'N')
            throw new Error(`${s} already has a meaning: use another name for that state`);
        const used = new Set();
        const own = ['N', 'trait', ...params.map(q => q.name), ...states];
        for (const r of rules) {
          const src = r.src.replace(/\b(near|share)\s*\(\s*([A-Za-z]\w*)\s*\)/g, (_, f, s) => {
            const i = states.indexOf(s);
            if (i < 0) throw new Error(`${f}(${s}): no rule has a state ${s}`);
            used.add(i);
            return `${f}__${i}`;
          });
          r.f = expr(src, [...own, ...states.flatMap((_, i) => [`near__${i}`, `share__${i}`])], ext, `rule ${r.line}`);
          r.each = r.f.ids.some(x => x === 'trait' || /^(near|share)__/.test(x)); // differs between agents
        }
        const from = states.map((_, i) => rules.filter(r => r.a === i));
        const names = [...states, ...new Set(rules.map(r => `${states[r.a]}_to_${states[r.b]}`))];
        const named = new Map(names.map((k, i) => [k, { i }]));
        rt.names = names;
        rt.states = states;
        rt.N = N;
        rt.kind = kind;
        const starts = p.init && String(p.init).trim() ? String(p.init).split(/[,;\n]/) : [];
        const counts = starts
          .filter(s => s.trim())
          .map(s => {
            const m = /^\s*(\w+)\s*=\s*(.+)$/.exec(s),
              i = m ? states.indexOf(m[1]) : -1;
            if (i < 0)
              throw new Error(`starting head counts: "${s.trim()}" should name a state, such as ${states[1]} = 5`);
            return [i, expr(m[2], ['N'], ext, 'starting head counts')];
          });
        const heads = st => {
          const c = new Array(states.length).fill(0);
          for (let i = 0; i < st.length; i++) c[st[i]]++;
          return c;
        };
        rt.cell = {
          always: true,
          ext,
          named,
          read: s => e => (e.i < states.length ? s.c[e.i] : s.moves[e.i - states.length]),
          start: V => {
            const st = new Uint8Array(N),
              trait = new Float64Array(N),
              ids = Array.from({ length: N }, (_, i) => i);
            for (let i = 0; i < N; i++) trait[i] = E.rand();
            for (let i = N - 1; i > 0; i--) {
              const j = Math.floor(E.rand() * (i + 1));
              [ids[i], ids[j]] = [ids[j], ids[i]];
            }
            let at = 0;
            for (const [i, f] of counts) {
              if (i === 0) continue;
              const c = Math.round(amount(f({ N }, V, 0, 0), 'starting head count'));
              if (at + c > N) throw new Error(`the starting head counts add up to more than ${N} agents`);
              for (let k = 0; k < c; k++) st[ids[at++]] = i;
            }
            const s = { st, trait, c: heads(st), moves: new Array(names.length - states.length).fill(0) };
            if (kind === 'plane') {
              s.x = Float64Array.from({ length: N }, E.rand);
              s.y = Float64Array.from({ length: N }, E.rand);
            } else if (kind !== 'well mixed') s.adj = wire(kind, N, Math.max(1, +p.k || 8));
            return s;
          },
          hop: (was, V, t, h) => {
            const s = { ...was },
              { st, trait } = was,
              K = states.length,
              next = st.slice(),
              moves = new Array(s.moves.length).fill(0),
              O = { N };
            for (const q of rt.params) O[q.name] = q.v;
            states.forEach((k, i) => (O[k] = was.c[i]));
            let near = null;
            const seen = new Float64Array(K);
            if (kind === 'plane') {
              const go = (+p.speed || 0) * Math.sqrt(h);
              if (go > 0) {
                s.x = was.x.slice();
                s.y = was.y.slice();
                for (let i = 0; i < N; i++) {
                  const a = E.rand() * 6.283185307;
                  s.x[i] = (((s.x[i] + Math.cos(a) * go) % 1) + 1) % 1;
                  s.y[i] = (((s.y[i] + Math.sin(a) * go) % 1) + 1) % 1;
                }
              }
              if (used.size) near = grid(s.x, s.y, st, Math.max(0.002, Math.min(0.3, +p.radius || 0.05)), seen);
            } else if (s.adj)
              near = i => {
                seen.fill(0);
                for (const j of s.adj[i]) seen[st[j]]++;
              };
            const flat = rules.map(r => (r.each ? 0 : amount(r.f(O, V, t, h), `the rate of  ${r.line}`)));
            const slot = new Map(names.slice(K).map((k, i) => [k, i]));
            const rate = new Float64Array(rules.length);
            const mixed = kind === 'well mixed';
            for (let i = 0; i < N; i++) {
              const list = from[st[i]];
              if (!list.length) continue;
              let sum = 0,
                ready = false;
              for (let q = 0; q < list.length; q++) {
                const r = list[q];
                if (r.each && !ready) {
                  ready = true;
                  O.trait = trait[i];
                  if (used.size) {
                    let all = 0;
                    if (mixed) {
                      all = +p.k || 0;
                      for (let j = 0; j < K; j++) seen[j] = (all * (was.c[j] - (j === st[i] ? 1 : 0))) / (N - 1);
                    } else {
                      near(i);
                      for (let j = 0; j < K; j++) all += seen[j];
                    }
                    for (const j of used) {
                      O['near__' + j] = seen[j];
                      O['share__' + j] = all ? seen[j] / all : 0;
                    }
                  }
                }
                sum += rate[q] = r.each ? amount(r.f(O, V, t, h), `the rate of  ${r.line}`) : flat[rules.indexOf(r)];
              }
              if (sum > 0 && E.rand() < 1 - Math.exp(-sum * h)) {
                let u = E.rand() * sum,
                  q = 0;
                while (q < list.length - 1 && (u -= rate[q]) > 0) q++;
                next[i] = list[q].b;
                moves[slot.get(`${states[list[q].a]}_to_${states[list[q].b]}`)] += 1 / h;
              }
            }
            s.st = next;
            s.c = heads(next);
            s.moves = moves;
            return s;
          },
          show: (s, t) => {
            rt.x = s;
            rt.log(s, t);
          }
        };
        rt.params = params;
        rt.pkey = p.params;
        rt.minor = k => !rt.states.includes(k);
        rt.log = logger(rt, names);
      } catch (e) {
        return broken(e, rt);
      }
      return rt;
    },
    tick(n, rt) {
      if (rt.pkey === n.props.params || !rt.cell) return;
      // moving a parameter changes the running population; adding or removing one starts it again
      try {
        const ps = E.parseParams(n.props.params);
        if (ps.map(q => q.name).join() !== rt.params.map(q => q.name).join()) return E.resetNode(n);
        rt.params = ps;
        rt.pkey = n.props.params;
      } catch (e) {
        E.resetNode(n);
      }
    },
    series: seriesOf,
    badge: (n, rt) => (rt.x ? `${Math.round(rt.x.c.reduce((a, b) => a + b, 0))} agents` : ''),
    draw(ctx, n, rt, w, h) {
      if (!rt.x) return;
      const s = rt.x,
        N = rt.N,
        K = rt.states.length,
        ph = h - 24,
        col = R.colorOn(n);
      const fill = i =>
        i === 0
          ? '#fff'
          : col
            ? R.SER[(i - 1) % R.SER.length]
            : ['#000', '#9a9a9a', '#555', '#ccc', '#333', '#bbb'][(i - 1) % 6];
      const show = Math.min(N, 3000);
      let pos;
      if (s.x) pos = i => [4 + s.x[i] * (w - 8), 4 + s.y[i] * (ph - 8)];
      else {
        const cols = Math.ceil(Math.sqrt((show * w) / ph)),
          dx = (w - 8) / cols,
          dy = (ph - 8) / Math.ceil(show / cols);
        pos = i => [4 + ((i % cols) + 0.5) * dx, 4 + (Math.floor(i / cols) + 0.5) * dy];
      }
      const rr = Math.max(1, Math.min(3, Math.sqrt((w * ph) / show) * 0.22));
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, ph);
      ctx.clip();
      ctx.lineWidth = 0.6;
      ctx.strokeStyle = '#000';
      for (let q = 0; q < K; q++) {
        ctx.beginPath();
        for (let i = 0; i < show; i++)
          if (s.st[i] === q) {
            const [x, y] = pos(i);
            ctx.moveTo(x + rr, y);
            ctx.arc(x, y, rr, 0, 6.2832);
          }
        ctx.fillStyle = fill(q);
        ctx.fill();
        if (q === 0) ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle = '#000';
      ctx.fillRect(0, ph, w, 0.8);
      let x0 = 0;
      s.c.forEach((c, i) => {
        ctx.fillStyle = fill(i);
        ctx.fillRect(x0, ph + 3, (c / N) * w, 8);
        x0 += (c / N) * w;
      });
      ctx.strokeRect(0.5, ph + 3, w - 1, 8);
      R.text(
        ctx,
        R.clipText(ctx, `${rt.states.map((k, i) => `${k} ${s.c[i]}`).join('  ')}   t=${E.fmt(rt.t)}`, w - 12),
        6,
        h - 3,
        8,
        { w: 700 }
      );
    }
  });
  // a block written out as text, for the EQUATIONS list and reports
  E.blockLines = n => {
    const p = n.props,
      list = (...ks) => ks.filter(k => String(p[k] ?? '').trim()).map(k => `${k} = ${p[k]}`).join(', '), // prettier-ignore
      split = s => String(s || '').split('\n').filter(l => l.trim()), // prettier-ignore
      head = `\n# ${E.nameOf(n)}`;
    if (n.type === 'queue')
      return [`${head}: queue`, list('arrivals', 'servers', 'service', 'shape', 'patience', 'room', 'onward')];
    if (n.type === 'population')
      return [`${head}: ${p.N} agents, ${p.contact}`, ...split(p.rules), ...split(p.params), 'start: ' + p.init];
    if (n.type === 'series')
      return [
        `${head}: data`,
        E.getRt(n)
          .names.map(k => k + '(t)')
          .join(', ') + ', measured'
      ];
    return [head, ...split(p.eqs), ...split(p.params), ...(p.init ? ['start: ' + p.init] : [])];
  };

  // ---------- data series ----------
  // measured values that drive a model: each column is a value any equation can read, at the model's own time
  E.reg('series', {
    label: 'Data series',
    group: 'SYSTEMS',
    w: 280,
    h: 150,
    cell: true,
    help: 'Measured data that drives a model: weather, demand, prices, a stimulus. Paste a table with time in the first column (numbers or dates, which become days) and one named column per series, or load a CSV. Write a column’s name in any equation to use its value at the present time.',
    inDesc: 'nothing: the data come from the table',
    outDesc: 'each column, by name, to any equation or graph',
    props: {
      name: { def: '', kind: 'text', label: 'name' },
      csv: {
        def: 't, demand\n0, 20\n5, 34\n10, 26\n15, 48\n20, 40',
        kind: 'code',
        label: 'table: time first, one column per series'
      },
      between: { def: 'straight line', kind: 'sel', opts: ['straight line', 'hold last value'], label: 'between rows' },
      after: { def: 'hold last value', kind: 'sel', opts: ['hold last value', 'repeat'], label: 'after the last row' },
      start: { def: 'first row', kind: 'sel', opts: ['first row', 'time as written'], label: 'the model starts at' }
    },
    actions: [
      {
        label: 'LOAD CSV',
        fn: n => {
          const i = document.createElement('input');
          i.type = 'file';
          i.accept = '.csv,.tsv,.txt,text/csv,text/plain';
          i.onchange = async () => {
            if (!i.files[0]) return;
            n.props.csv = (await i.files[0].text()).slice(0, 400000);
            E.resetNode(n);
            E.commit();
            E.ui.refresh();
          };
          i.click();
        }
      }
    ],
    init(n) {
      const p = n.props,
        rt = { t: 0, names: [] };
      try {
        const D = E.fit.parse(p.csv);
        if (!D) throw new Error('the table is empty: time in the first column, then one column per series');
        const names = D.names.map(E.ident),
          twice = names.find((k, i) => names.indexOf(k) !== i);
        if (twice) throw new Error(`two columns are called ${twice}`);
        for (const k of names) if (E.RESERVED.has(k)) throw new Error(`${k} is a built-in name: rename that column`);
        const t0 = p.start === 'time as written' ? 0 : D.t[0];
        // blanks are skipped, so a missing value is bridged from its neighbours
        const cols = D.cols.map((c, j) => {
          const t = [],
            y = [];
          c.forEach((v, i) => {
            if (!Number.isFinite(v)) return;
            if (t.length && D.t[i] - t0 === t[t.length - 1]) (t.pop(), y.pop());
            t.push(D.t[i] - t0);
            y.push(v);
          });
          if (!t.length) throw new Error(`${names[j]} has no values`);
          return { t, y };
        });
        const a = D.t[0] - t0,
          b = D.t[D.t.length - 1] - t0;
        const at = (c, t) => {
          if (p.after === 'repeat' && b > a && t >= b) t = a + ((t - a) % (b - a));
          const k = place(c.t, t);
          if (k >= c.t.length) return c.y[k - 1];
          if (c.t[k] === t || k === 0) return c.y[k];
          if (p.between === 'hold last value') return c.y[k - 1];
          return c.y[k - 1] + ((c.y[k] - c.y[k - 1]) * (t - c.t[k - 1])) / (c.t[k] - c.t[k - 1]);
        };
        rt.names = names;
        rt.cols = cols;
        rt.span = [a, b];
        rt.cell = {
          always: true,
          ext: [],
          named: new Map(names.map((k, i) => [k, { i }])),
          read: (s, V, t) => e => at(cols[e.i], t),
          start: () => 0,
          hop: s => s,
          show: (s, t) => rt.names.forEach((_, i) => rt.h[i].push(t, at(cols[i], t)))
        };
        rt.h = names.map(() => new E.Hist());
      } catch (e) {
        return broken(e, rt);
      }
      return rt;
    },
    series: seriesOf,
    badge: (n, rt) => (rt.cols ? `${rt.cols[0].t.length} rows` : ''),
    draw(ctx, n, rt, w, h) {
      if (!rt.cols) return;
      const [a, b] = rt.span,
        X = t => 8 + ((t - a) / (b - a || 1)) * (w - 16),
        top = 10,
        H = h - 34;
      rt.cols.slice(0, 6).forEach((c, i) => {
        const lo = Math.min(...c.y),
          hi = Math.max(...c.y);
        ctx.strokeStyle = R.colorOn(n) ? R.SER[i % R.SER.length] : '#000';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        c.t.forEach((t, k) => {
          const y = top + H - ((c.y[k] - lo) / (hi - lo || 1)) * H;
          if (k && p2(n)) ctx.lineTo(X(t), top + H - ((c.y[k - 1] - lo) / (hi - lo || 1)) * H);
          k ? ctx.lineTo(X(t), y) : ctx.moveTo(X(t), y);
        });
        ctx.stroke();
      });
      const now = n.props.after === 'repeat' && rt.t > b && b > a ? a + ((rt.t - a) % (b - a)) : rt.t;
      if (now >= a && now <= b) {
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(X(now), top);
        ctx.lineTo(X(now), top + H);
        ctx.stroke();
      }
      R.text(
        ctx,
        rt.names.map((k, i) => `${k} ${E.fmt(rt.h[i].y[rt.h[i].y.length - 1] ?? rt.cols[i].y[0])}`).join('   '),
        8,
        h - 8,
        8,
        { w: 700 }
      );
    }
  });
  const p2 = n => n.props.between === 'hold last value';

  // counts, for one agent at a time, of the others within r of it (the plane wraps round)
  const grid = (x, y, st, r, seen) => {
    const N = x.length,
      G = Math.max(1, Math.min(200, Math.floor(1 / r))),
      head = new Int32Array(G * G).fill(-1),
      link = new Int32Array(N),
      at = v => Math.min(G - 1, Math.floor(v * G));
    for (let i = 0; i < N; i++) {
      const c = at(x[i]) + G * at(y[i]);
      link[i] = head[c];
      head[c] = i;
    }
    const span = G < 3 ? [...Array(G).keys()].map(k => k) : [-1, 0, 1];
    return i => {
      seen.fill(0);
      const cx = at(x[i]),
        cy = at(y[i]);
      for (const dy of span)
        for (const dx of span)
          for (let j = head[((cx + dx + G) % G) + G * ((cy + dy + G) % G)]; j >= 0; j = link[j]) {
            if (j === i) continue;
            let ex = Math.abs(x[j] - x[i]),
              ey = Math.abs(y[j] - y[i]);
            if (ex > 0.5) ex = 1 - ex;
            if (ey > 0.5) ey = 1 - ey;
            if (ex * ex + ey * ey < r * r) seen[st[j]]++;
          }
    };
  };
})();
