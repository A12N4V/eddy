'use strict';
// EDDY optimiser: which settings make a goal as large or as small as it can be, within limits?
//   doc.opt = { goal, sense: 'min' | 'max', T, limits: 'one per line', free: { name: [lo, hi] }, whole: [names], runs, sure }
// The goal and the limits are equations over parameters and run summaries: end(x), mean(x), peak(x), low(x), total(x).
// With chance in the model (noise, queues, agents, uncertain parameters) every choice is judged on the same set of
// seeded runs, and the winner is then tested on new ones. Settings are searched by differential evolution, twice.
(() => {
  const O = (E.opt = { job: null, last: null });
  const STAT = {
    end: (t, y) => y[y.length - 1],
    mean: (t, y) => area(t, y) / (t[t.length - 1] - t[0] || 1),
    peak: (t, y) => y.reduce((a, b) => (b > a || b !== b ? b : a), -Infinity),
    low: (t, y) => y.reduce((a, b) => (b < a || b !== b ? b : a), Infinity),
    total: (t, y) => area(t, y)
  };
  const area = (t, y) => {
    let s = 0;
    for (let i = 1; i < t.length; i++) s += ((y[i] + y[i - 1]) / 2) * (t[i] - t[i - 1]);
    return s;
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  O.clean = o => {
    if (!o || typeof o !== 'object') return null;
    const free = {};
    for (const [k, v] of Object.entries(o.free || {}))
      if (Array.isArray(v) && v.length === 2 && v.every(x => x !== null && x !== '' && Number.isFinite(+x)))
        free[k] = [+v[0], +v[1]];
    const lim = Array.isArray(o.limits) ? o.limits.join('\n') : o.limits;
    return {
      goal: String(o.goal || '').slice(0, 1000),
      sense: o.sense === 'max' ? 'max' : 'min',
      T: +o.T > 0 ? +o.T : 50,
      limits: String(lim || '').slice(0, 4000),
      free,
      whole: (Array.isArray(o.whole) ? o.whole : []).filter(k => k in free),
      runs: clamp(Math.round(+o.runs) || 1, 1, 500),
      sure: clamp(+o.sure || 90, 50, 100)
    };
  };
  // the stock-and-flow model's parameters and constant starting values
  // the stock-and-flow model, with what its joined blocks publish (a queue's waiting, a population's counts)
  O.model = () => {
    const M = E.fit.source({ of: ' model' });
    return M && { ...M, names: [...new Set([...M.names, ...E.sd.pub.filter(q => q.c).map(q => q.k)])] };
  };
  O.varies = () => E.sysmap.varies();

  // ---------- goal and limits ----------
  const compile = (src, what, M, outs) => {
    const use = [],
      pars = new Set(M.knobs.filter(k => k.kind === 'param').map(k => k.nm));
    const text = String(src).replace(/\b(end|mean|peak|low|total)\s*\(\s*([A-Za-z_]\w*)\s*\)/g, (_, s, x) => {
      if (!M.names.includes(x) && !pars.has(x)) throw new Error(`${what}: nothing in the model is called ${x}`);
      let i = use.findIndex(q => q.s === s && q.x === x);
      if (i < 0) i = use.push({ s, x }) - 1;
      if (!outs.includes(x)) outs.push(x);
      return `stat__s${i}`;
    });
    let ast;
    try {
      ast = E.parse(text);
    } catch (e) {
      throw new Error(`${what}: ${e.message}`);
    }
    const names = E.astNames(ast);
    for (const c of names.calls)
      if (STAT[c]) throw new Error(`${what}: ${c}(…) takes one name. Put the calculation in a Variable, then name it`);
    const ids = [...new Set(names.ids)].filter(x => !E.RESERVED.has(x) && !/^stat__s\d+$/.test(x));
    for (const x of ids)
      if (!pars.has(x))
        throw new Error(
          M.names.includes(x)
            ? `${what}: say when ${x} counts: end(${x}), mean(${x}), peak(${x}), low(${x}) or total(${x})`
            : `${what}: nothing in the model is called ${x}`
        );
    const f = E.mkfn(
      ['$S', '$P'],
      use.map((_, i) => `const stat__s${i}=$S[${i}];`).join('') +
        (ids.length ? `const {${ids.join(',')}}=$P;` : '') +
        `return +(${E.toJS(ast)});`
    );
    return (out, par) =>
      f(
        use.map(q => STAT[q.s](out[q.x].t, out[q.x].y)),
        par
      );
  };
  const readLimits = (text, M, outs) =>
    String(text || '')
      .split('\n')
      .map(l => l.replace(/#.*/, '').trim())
      .filter(Boolean)
      .map(line => {
        const m = /^([^<>=]+)(<=|>=|<|>|≤|≥)([^<>=]+)$/.exec(line);
        if (!m) throw new Error(`limit "${line}" should read like  peak(waiting) <= 20`);
        const a = compile(m[1], `limit "${line}"`, M, outs),
          b = compile(m[3], `limit "${line}"`, M, outs),
          up = /[<≤]/.test(m[2]);
        return { line, gap: (o, p) => (up ? a(o, p) - b(o, p) : b(o, p) - a(o, p)), left: a, right: b };
      });
  const setup = o => {
    const M = O.model(),
      outs = [];
    if (M.problem()) throw new Error(M.problem());
    if (!o.goal.trim()) throw new Error('write a goal, such as  total(cost)');
    const goal = compile(o.goal, 'goal', M, outs),
      limits = readLimits(o.limits, M, outs),
      free = Object.entries(o.free).map(([nm, [lo, hi]]) => {
        const k = M.knobs.find(q => q.nm === nm);
        if (!k) throw new Error(`${nm} is no longer a parameter or a starting value: untick it`);
        const whole = o.whole.includes(nm);
        if (whole) [lo, hi] = [Math.ceil(lo), Math.floor(hi)];
        if (!(hi > lo)) throw new Error(`${nm}: the upper limit must be above the lower one`);
        return { nm, lo, hi, whole, kind: k.kind, was: k.v };
      });
    if (!free.length) throw new Error('tick at least one setting to decide');
    if (free.length > 20) throw new Error('at most 20 settings can be decided at once');
    if (!outs.length) throw new Error('goal: name something the model computes, such as end(stock)');
    return { M, outs, goal, limits, free };
  };
  O.check = o => {
    try {
      setup(O.clean(o));
      return '';
    } catch (e) {
      return e.message;
    }
  };
  const keyOf = o => {
    const M = O.model();
    return JSON.stringify([
      o,
      M.signature(o.free),
      E.sysmap.uncertain().map(n => [n._nm, n.props.unc]),
      E.doc.sim.seed
    ]);
  };

  // a generator that yields after every model run: {runs, best}
  O.solve = function* (o) {
    const { M, outs, goal, limits, free } = setup(o),
      key = keyOf(o),
      varies = O.varies(),
      R = varies ? o.runs : 1,
      T = o.T,
      dt = +E.doc.sim.dt > 0 ? +E.doc.sim.dt : 0.05,
      steps = Math.ceil(T / dt - 1e-9),
      nAt = Math.min(steps, 4000),
      at = Array.from({ length: nAt + 1 }, (_, i) => (i * T) / nAt),
      sign = o.sense === 'max' ? -1 : 1,
      d = free.length,
      base = Object.fromEntries(M.knobs.filter(k => k.kind === 'param').map(k => [k.nm, k.v])),
      notes = [];
    if (steps > 200000) throw new Error('the run is too long for its time step: raise dt or shorten the run');
    let runs = 0,
      best = null;
    const draw = R > 1 ? E.sysmap.draws(R) : null;
    const real = x => x.map((v, j) => (free[j].whole ? Math.round(v) : v));
    // f: the goal, averaged over the runs. v: how far the limits are broken, 0 = all hold in enough of the runs
    const judge = function* (x, n, sample, off) {
      const f = [],
        gaps = limits.map(() => []),
        sides = limits.map(() => []);
      for (let i = 0; i < n; i++) {
        const over = Object.fromEntries(free.map((q, j) => [q.nm, x[j]]));
        if (sample) sample(i, over);
        const out = E.sd.run(over, T, outs, sample ? off + i + 1 : 0, steps, at),
          par = { ...base, ...over };
        f.push(goal(out, par));
        limits.forEach((l, k) => (gaps[k].push(l.gap(out, par)), sides[k].push([l.left(out, par), l.right(out, par)])));
        runs++;
        yield { runs, best: best && best.v <= 0 ? best.f : NaN };
      }
      const r = { x, f: f.reduce((a, b) => a + b, 0) / n, v: 0, lim: [] };
      gaps.forEach((g, k) => {
        const size = Math.max(...sides[k].map(s => Math.abs(s[1])), 1e-9),
          bad = g.some(v => !Number.isFinite(v)),
          s = g.slice().sort((a, b) => a - b),
          q = bad ? Infinity : s[Math.max(0, Math.ceil((n * (n > 1 ? o.sure : 100)) / 100 - 1e-9) - 1)] / size;
        if (q > 1e-9) r.v += q;
        const mid = j => sides[k].reduce((a, p) => a + p[j], 0) / n;
        r.lim.push({
          text: limits[k].line,
          left: mid(0),
          right: mid(1),
          holds: g.filter(v => v <= 1e-9 * size).length / n,
          tight: q > -0.01
        });
      });
      if (!Number.isFinite(r.f)) r.v = Infinity;
      return r;
    };
    const seen = new Map();
    const test = function* (x) {
      x = real(x);
      const k = x.join();
      if (!seen.has(k)) {
        const r = yield* judge(x, R, draw, 0);
        seen.set(k, r);
        if (!best || beats(r, best)) best = r;
      }
      return seen.get(k);
    };
    const beats = (a, b) => (a.v > 0 || b.v > 0 ? a.v < b.v : sign * a.f < sign * b.f);

    // each setting as it is now, for comparison: it may lie outside the limits of the search
    const now = yield* judge(free.map(q => q.was), R, draw, 0); // prettier-ignore

    const grid = free.every(q => q.whole) ? free.reduce((a, q) => a * (q.hi - q.lo + 1), 1) : Infinity,
      cap = Math.max(200 * d, Math.min(1500 * d, Math.round(30000 / R)));
    let method,
      agree = null;
    if (grid <= Math.min(cap, 3000)) {
      method = `every one of the ${grid} choices was tried`;
      const x = free.map(q => q.lo);
      for (;;) {
        yield* test(x);
        let j = 0;
        while (j < d && ++x[j] > free[j].hi) x[j] = free[j++].lo;
        if (j === d) break;
      }
    } else {
      method = 'searched twice from separate starts';
      let seed = 90001;
      const rnd = () => {
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
      const ends = [];
      let settled = true;
      for (let go = 0; go < 2; go++) {
        const np = clamp(8 * d, 12, 60),
          cut = Array.from({ length: d }, () => {
            const p = Array.from({ length: np }, (_, i) => i);
            for (let i = np - 1; i > 0; i--) {
              const j = Math.floor(rnd() * (i + 1));
              [p[i], p[j]] = [p[j], p[i]];
            }
            return p;
          });
        let pop = [];
        for (let i = 0; i < np; i++)
          pop.push(yield* test(free.map((q, j) => q.lo + ((cut[j][i] + rnd()) / np) * (q.hi - q.lo))));
        const top = () => pop.reduce((a, b) => (beats(b, a) ? b : a));
        const spread = () =>
          Math.max(...free.map((q, j) => {
              const c = pop.map(p => p.x[j]);
              return (Math.max(...c) - Math.min(...c)) / (q.hi - q.lo);
            })); // prettier-ignore
        let left = Math.round(cap / 2) - np,
          same = 0,
          lead = top();
        while (left > 0 && spread() > 1e-5 && same < 40) {
          const next = [];
          for (let i = 0; i < np && left > 0; i++, left--) {
            const pick = () => pop[Math.floor(rnd() * np)].x,
              a = pick(),
              b = pick(),
              F = 0.5 + 0.4 * rnd(),
              must = Math.floor(rnd() * d),
              me = pop[i].x,
              to = rnd() < 0.5 ? lead.x : pick();
            const x = free.map((q, j) => {
              if (j !== must && rnd() > 0.9) return me[j];
              const v = me[j] + F * (to[j] - me[j]) + F * (a[j] - b[j]);
              // past an edge: land between here and the edge, or on the edge itself, where the best often is
              return v < q.lo ? (rnd() < 0.3 ? q.lo : (me[j] + q.lo) / 2) : v > q.hi ? (rnd() < 0.3 ? q.hi : (me[j] + q.hi) / 2) : v; // prettier-ignore
            });
            const r = yield* test(x);
            next[i] = beats(pop[i], r) ? pop[i] : r;
          }
          pop = pop.map((p, i) => next[i] || p);
          const was = lead;
          lead = top();
          same = beats(lead, was) ? 0 : same + 1;
        }
        if (left <= 0 && spread() > 0.02) settled = false;
        // small steps along each setting from the best found
        for (let step = 0.02; step > 2e-5; ) {
          let moved = false;
          for (let j = 0; j < d; j++)
            for (const s of [-1, 1]) {
              const q = free[j],
                x = lead.x.slice(),
                size = q.whole ? Math.max(1, Math.round(step * (q.hi - q.lo))) : step * (q.hi - q.lo);
              x[j] = clamp(x[j] + s * size, q.lo, q.hi);
              const r = yield* test(x);
              if (beats(r, lead)) ((lead = r), (moved = true));
            }
          if (!moved) step /= R > 1 ? 8 : 4;
        }
        ends.push(lead);
      }
      const [a, b] = ends;
      agree = a.v > 0 || b.v > 0 ? null : Math.abs(a.f - b.f) <= (R > 1 ? 0.01 : 1e-3) * Math.max(Math.abs(a.f), Math.abs(b.f), 1e-9); // prettier-ignore
      if (agree === false)
        notes.push('The two searches ended at different values, so a better choice may exist: narrow the limits.');
      else if (!settled && !agree) notes.push('The search used up its runs before it settled: narrow the limits or free fewer settings.'); // prettier-ignore
    }
    const win = best,
      ok = win.v <= 0;
    // how far each setting can move, the others fixed, before the goal is 1% worse or a limit breaks
    const est = [];
    for (let j = 0; j < d; j++) {
      const q = free[j],
        e = { name: q.nm, kind: q.kind, value: win.x[j], was: q.was, range: null, flag: '' };
      if (ok) {
        const slack = 0.01 * Math.max(Math.abs(win.f), 1e-12),
          fine = function* (v) {
            const x = win.x.slice();
            x[j] = v;
            const r = yield* test(x);
            return r.v <= 0 && sign * (r.f - win.f) <= slack;
          };
        const edge = function* (end) {
          if (yield* fine(end)) return end;
          let a = win.x[j],
            b = end;
          for (let k = 0; k < 9 && (!q.whole || Math.abs(a - b) > 1); k++) {
            const m = q.whole ? Math.round((a + b) / 2) : (a + b) / 2;
            if (yield* fine(m)) a = m;
            else b = m;
          }
          return a;
        };
        e.range = [yield* edge(q.lo), yield* edge(q.hi)];
        const w = q.hi - q.lo,
          at = Math.abs(win.x[j] - q.lo) < 1e-3 * w ? 'lower' : Math.abs(win.x[j] - q.hi) < 1e-3 * w ? 'upper' : '';
        if (e.range[1] - e.range[0] > 0.9 * w) e.flag = 'hardly matters: almost any value in its range does as well';
        else if (at) e.flag = `is at its ${at} limit: a wider range may do better`;
      }
      est.push(e);
    }
    if (!ok) notes.unshift('No choice within these ranges keeps every limit. Shown is the one that comes closest.');
    let check = null;
    if (R > 1) {
      const n = Math.max(100, R),
        c = yield* judge(win.x, n, E.sysmap.draws(n, 31337), 5000);
      check = { n, goal: c.f, limits: c.lim.map(l => ({ text: l.text, holds: l.holds })) };
      if (c.lim.some(l => l.holds < o.sure / 100 - 0.05))
        notes.push('On new runs a limit holds less often than you asked: raise the runs per choice and search again.');
    } else if (varies)
      notes.push('The model has chance or uncertain parameters, but each choice was judged on one run only. Set runs per choice to 50 or more.'); // prettier-ignore
    return {
      key,
      sense: o.sense,
      goalText: o.goal,
      est,
      ok,
      goal: win.f,
      now: { goal: now.f, ok: now.v <= 0 },
      limits: win.lim,
      method,
      agree,
      check,
      each: R,
      sure: o.sure,
      runs,
      notes
    };
  };
  O.now = o => {
    const g = O.solve(O.clean(o));
    let r;
    do r = g.next();
    while (!r.done);
    return (O.last = r.value);
  };
  O.result = () => (O.last && E.doc.opt && O.last.key === keyOf(E.doc.opt) ? O.last : null);
  const round = v => +v.toPrecision(6);
  O.apply = r => {
    const K = O.model().knobs;
    for (const e of r.est) K.find(q => q.nm === e.name)?.set(round(e.value));
    E.touch();
  };
  O.applied = r => {
    const K = O.model().knobs;
    return r.est.every(e => K.find(q => q.nm === e.name)?.v === round(e.value));
  };
  O.scenario = (r, name) => {
    const s = E.sysmap.capture(name);
    for (const e of r.est) s.over[e.name] = round(e.value);
    return s;
  };
  // in the page: short slices, so the canvas and the panel stay live
  O.start = done => {
    const job = (O.job = { runs: 0, best: NaN }),
      finish = (err, r) => {
        if (O.job !== job) return;
        O.job = null;
        if (r) O.last = r;
        done(err, r);
      };
    let g;
    const slice = () => {
      if (O.job !== job) return; // cancelled
      const end = performance.now() + 14;
      try {
        g ||= O.solve(O.clean(E.doc.opt));
        do {
          const s = g.next();
          if (s.done) return finish(null, s.value);
          Object.assign(job, s.value);
        } while (performance.now() < end);
      } catch (e) {
        return finish(e);
      }
      setTimeout(slice, 0);
    };
    slice();
  };
  O.cancel = () => (O.job = null);

  // ---------- panel ----------
  let error = '';
  O.panel = (ins, ui) => {
    const { h, btn } = ui,
      help = (s, cls) => ins.append(h('p', { cls: 'help' + (cls || '') }, s));
    const M = O.model();
    ins.append(h('div', { cls: 'ih sub' }, 'FIND THE BEST', null));
    if (!M.knobs.length || !M.names.length)
      return help('Searching for the best settings needs a model with at least one Parameter node.');
    const save = () => ((error = ''), E.commit(), ui.refresh());
    const set = q => (O.cancel(), (E.doc.opt = O.clean(q)), save());
    const o = E.doc.opt;
    if (!o) {
      help(
        'State a goal and its limits, and let the search choose the settings: least cost, most profit, shortest wait.'
      );
      return ins.append(
        h(
          'div',
          { cls: 'btns' },
          btn('SET A GOAL', () => set({ sense: 'max', T: 50 }), 'pri', 'target')
        )
      );
    }
    const field = (label, el) => h('label', { cls: 'fld' }, h('span', { cls: 'fl' }, label), el);
    const num = (label, value, k, min) =>
      field(
        label,
        h('input', {
          type: 'number',
          step: 'any',
          min,
          value,
          on: { change: e => set({ ...o, [k]: +e.target.value }) }
        })
      );
    ins.append(
      h(
        'div',
        { cls: 'two' },
        field(
          'make this',
          h(
            'select',
            { on: { change: e => set({ ...o, sense: e.target.value }) } },
            h('option', { value: 'max', selected: o.sense === 'max' }, 'as large as possible'),
            h('option', { value: 'min', selected: o.sense === 'min' }, 'as small as possible')
          )
        ),
        num('run to time', o.T, 'T', 0.1)
      ),
      field(
        'goal',
        h('input', {
          type: 'text',
          value: o.goal,
          placeholder: 'total(profit)',
          spellcheck: false,
          on: { change: e => set({ ...o, goal: e.target.value }) }
        })
      ),
      field(
        'limits, one per line',
        h('textarea', {
          rows: 3,
          value: o.limits,
          placeholder: 'peak(waiting) <= 20\nend(cash) >= 0',
          spellcheck: false,
          on: { change: e => set({ ...o, limits: e.target.value }) }
        })
      )
    );
    help(
      'Say when a value counts: end(x), mean(x), peak(x), low(x) or total(x) over time. Parameters are used by name.'
    );
    if (O.varies())
      ins.append(
        h(
          'div',
          { cls: 'two' },
          num('runs per choice', o.runs, 'runs', 1),
          num('limits hold in % of runs', o.sure, 'sure', 50)
        )
      );
    const tb = h(
      'table',
      { cls: 'tbl fit' },
      h(
        'tr',
        {},
        ['decide', 'now', 'from', 'to', 'whole'].map(s => h('th', {}, s))
      )
    );
    for (const k of M.knobs) {
      const on = o.free[k.nm],
        b = on || E.fit.bounds(k);
      const lim = i =>
        h('input', {
          type: 'number',
          step: 'any',
          value: +b[i].toPrecision(6),
          disabled: !on,
          'aria-label': `${k.nm} ${i ? 'upper' : 'lower'} limit`,
          on: {
            change: e => {
              const q = b.slice();
              q[i] = +e.target.value;
              set({ ...o, free: { ...o.free, [k.nm]: q } });
            }
          }
        });
      const tick = (checked, label, fn, disabled) =>
        h('input', {
          type: 'checkbox',
          checked,
          disabled,
          'aria-label': label,
          on: { change: e => fn(e.target.checked) }
        });
      tb.append(
        h(
          'tr',
          {},
          h(
            'td',
            {},
            h(
              'label',
              { title: k.kind === 'start' ? 'starting value' : 'parameter' },
              tick(!!on, `decide ${k.nm}`, yes => {
                const free = { ...o.free };
                if (yes) free[k.nm] = E.fit.bounds(k);
                else delete free[k.nm];
                set({ ...o, free });
              }),
              ' ' + k.nm + (k.kind === 'start' ? ' at start' : '')
            )
          ),
          h('td', {}, E.fmt(k.v)),
          h('td', {}, lim(0)),
          h('td', {}, lim(1)),
          h(
            'td',
            {},
            tick(
              o.whole.includes(k.nm),
              `${k.nm} in whole numbers`,
              yes => set({ ...o, whole: yes ? [...o.whole, k.nm] : o.whole.filter(x => x !== k.nm) }),
              !on
            )
          )
        )
      );
    }
    ins.append(h('div', { cls: 'tbw' }, tb));
    if (O.job) {
      const s = h('span', {}),
        fill = () =>
          O.job &&
          (s.textContent =
            `Searching: ${O.job.runs} model runs` + (Number.isFinite(O.job.best) ? `, best ${E.fmt(O.job.best)}` : ''));
      fill();
      ui.syncers.push(fill);
      return ins.append(
        h('p', { cls: 'help', role: 'status' }, s),
        h(
          'div',
          { cls: 'btns' },
          btn('CANCEL', () => (O.cancel(), ui.refresh()), '', 'x')
        )
      );
    }
    const go = () => {
      error = '';
      O.start((err, r) => {
        error = err ? err.message : '';
        if (r) ui.toast('search finished');
        E.touch();
        if (ui.view === 'map') ui.refresh();
      });
      ui.refresh();
    };
    ins.append(
      h(
        'div',
        { cls: 'btns' },
        btn('SEARCH', go, 'pri', 'play'),
        btn(
          'REMOVE GOAL',
          () => {
            O.cancel();
            delete E.doc.opt;
            save();
          },
          'warn',
          'trash'
        )
      )
    );
    const wrong = error || ((o.goal || Object.keys(o.free).length) && O.check(o));
    if (wrong) return help(wrong, ' bad');
    const r = O.result();
    if (!r)
      return O.last && O.last.goalText === o.goal
        ? help('The model or the settings changed since the last search. Search again to update it.')
        : null;
    const res = h(
      'table',
      { cls: 'tbl fit' },
      h(
        'tr',
        {},
        ['setting', 'best', 'as good within 1%'].map(s => h('th', {}, s))
      )
    );
    for (const e of r.est)
      res.append(
        h(
          'tr',
          { title: `now ${E.fmt(e.was)}` },
          h('td', {}, e.name + (e.kind === 'start' ? ' at start' : '')),
          h('td', {}, E.fmt(e.value)),
          h('td', {}, e.range ? `${E.fmt(e.range[0])} to ${E.fmt(e.range[1])}` : '–')
        )
      );
    const q = h('div', { cls: 'rep' }),
      pc = v => Math.round(v * 100) + '%',
      row = (a, b, tip) => q.append(h('div', { cls: 'rr', title: tip || '' }, h('span', {}, a), h('b', {}, b)));
    row('goal', E.fmt(r.goal), r.each > 1 ? `average of ${r.each} runs` : '');
    row('goal before', E.fmt(r.now.goal) + (r.now.ok ? '' : ' · breaks a limit'), 'with the settings as they were');
    if (r.check)
      row(`goal on ${r.check.n} new runs`, E.fmt(r.check.goal), 'runs the search never saw: the fairer figure');
    r.limits.forEach((l, i) =>
      row(
        l.text,
        r.each > 1
          ? `holds in ${pc(r.check ? r.check.limits[i].holds : l.holds)}`
          : `${E.fmt(l.left)}${l.holds < 1 ? ' · broken' : l.tight ? ' · at the limit' : ''}`,
        r.each > 1 ? 'share of new runs' : l.tight ? 'this limit decides the answer: loosening it would help' : ''
      )
    );
    ins.append(h('div', { cls: 'tbw' }, res), q);
    help(`${r.method[0].toUpperCase()}${r.method.slice(1)}: ${r.runs} model runs.`);
    for (const e of r.est) if (e.flag) help(`${e.name} ${e.flag}.`, ' bad');
    for (const s of r.notes) help(s, r.ok ? '' : ' bad');
    const done = O.applied(r);
    ins.append(
      h(
        'div',
        { cls: 'btns' },
        done
          ? null
          : btn(
              'APPLY',
              () => (O.apply(r), E.commit(), E.sd.restart(), ui.refresh(), ui.toast('best settings applied')),
              'pri',
              'check'
            ),
        btn('SAVE AS SCENARIO', () => {
          O.scenario(r, 'best');
          E.commit();
          ui.refresh();
          ui.toast('saved as “best”');
        })
      )
    );
    if (done) help('These settings are in the model now.');
  };
})();
