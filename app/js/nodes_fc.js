// EDDY flowchart symbols: ISO 5807 shapes that also run. A Start node owns a tiny interpreter:
// a token walks the arrows one step at a time, runs each block's statement on shared variables,
// and branches at decisions (the + link is "yes", the − link is "no"). A Watch view shows the
// variables (arrays as bars), and every numeric variable is a series for plots.
'use strict';
(() => {
  const R = E.R,
    TAU = Math.PI * 2,
    FC = '#4f46e5';
  E.cat.FLOWCHART = FC;

  // ---------- sandboxed statements ----------
  const num = v => (Number.isInteger(v) && Math.abs(v) < 1e15 ? v.toLocaleString('en-US') : E.fmt(v));
  // statements are parsed (core.js E.parse, mode fc) and interpreted: names, numbers, arrays, a[i],
  // assignment, ++/--, comparisons and calls to the functions below. Nothing else of the page is reachable.
  const HELP = {
    len: a => (a == null ? 0 : a.length),
    swap: (a, i, j) => {
      const t = a[i];
      a[i] = a[j];
      a[j] = t;
    },
    push: (a, x) => a.push(x),
    pop: a => a.pop(),
    shift: a => a.shift(),
    rand: () => E.rand(),
    randint: (a, b) => a + Math.floor(E.rand() * (b - a + 1)),
    range: n => Array.from({ length: Math.max(0, Math.min(1e5, n | 0)) }, (_, i) => i),
    fmt: x => E.fmt(x)
  };
  for (const k of Object.getOwnPropertyNames(Math))
    if (typeof Math[k] === 'function' && !(k in HELP)) HELP[k] = Math[k];
  for (const k of E.HELPERS) if (!(k in HELP)) HELP[k] = E.HELP[k];
  const CONST = { PI: Math.PI, E: Math.E, Infinity, NaN, true: true, false: false, undefined: undefined, null: null };
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const idx = (a, i) => {
    if (!Array.isArray(a)) throw new TypeError('only arrays can be indexed');
    i = +i;
    if (!Number.isInteger(i)) throw new TypeError('an index must be a whole number');
    return i;
  };
  const scope = (vars, log) => ({ vars, log });
  const ev = (n, S) => {
    const V = S.vars;
    switch (n.k) {
      case 'num':
      case 'str':
        return n.v;
      case 'id':
        if (own(V, n.v)) return V[n.v];
        if (own(CONST, n.v)) return CONST[n.v];
        throw new ReferenceError(n.v + ' is not defined');
      case 'arr':
        return n.items.map(x => ev(x, S));
      case 'ix': {
        const a = ev(n.a, S);
        return a[idx(a, ev(n.i, S))];
      }
      case 'un': {
        const a = ev(n.a, S);
        return n.op === '-' ? -a : n.op === '+' ? +a : !a;
      }
      case 'bin': {
        if (n.op === '&&') return ev(n.l, S) && ev(n.r, S);
        if (n.op === '||') return ev(n.l, S) || ev(n.r, S);
        const a = ev(n.l, S),
          b = ev(n.r, S);
        switch (n.op) {
          case '^':
            return a ** b;
          case '+':
            return a + b;
          case '-':
            return a - b;
          case '*':
            return a * b;
          case '/':
            return a / b;
          case '%':
            return a % b;
          case '<':
            return a < b;
          case '<=':
            return a <= b;
          case '>':
            return a > b;
          case '>=':
            return a >= b;
          case '==':
          case '===':
            return a === b;
          case '!=':
          case '!==':
            return a !== b;
        }
        throw new SyntaxError('operator ' + n.op);
      }
      case '?':
        return ev(n.c, S) ? ev(n.a, S) : ev(n.b, S);
      case 'seq': {
        let v;
        for (const x of n.xs) v = ev(x, S);
        return v;
      }
      case 'call': {
        const args = n.args.map(x => ev(x, S));
        if (n.f === 'print') {
          S.log.push(
            args
              .map(v => (typeof v === 'number' ? num(v) : Array.isArray(v) ? '[' + v.join(', ') + ']' : String(v)))
              .join(' ')
          );
          if (S.log.length > 60) S.log.shift();
          return undefined;
        }
        if (!own(HELP, n.f)) throw new ReferenceError(n.f + '() is not a function here');
        return HELP[n.f](...args);
      }
      case 'asg':
      case 'inc': {
        const tgt = n.k === 'asg' ? n.l : n.a,
          old = () => (tgt.k === 'id' ? (own(V, tgt.v) ? V[tgt.v] : undefined) : ev(tgt, S));
        let v, ret;
        if (n.k === 'inc') {
          const o = +old();
          v = n.op === '++' ? o + 1 : o - 1;
          ret = n.pre ? v : o;
        } else {
          const r = ev(n.r, S);
          v =
            n.op === '='
              ? r
              : (o =>
                  n.op === '+='
                    ? o + r
                    : n.op === '-='
                      ? o - r
                      : n.op === '*='
                        ? o * r
                        : n.op === '/='
                          ? o / r
                          : o % r)(old());
          ret = v;
        }
        if (tgt.k === 'id') {
          if (own(CONST, tgt.v) || own(HELP, tgt.v) || tgt.v === 'print')
            throw new SyntaxError(tgt.v + ' is a built-in name');
          V[tgt.v] = v;
        } else {
          const a = ev(tgt.a, S);
          a[idx(a, ev(tgt.i, S))] = v;
        }
        return ret;
      }
      case 'prog': {
        let v;
        for (const x of n.st) v = ev(x, S);
        return v;
      }
    }
    throw new SyntaxError('not allowed here');
  };
  const cache = new Map();
  const fn = (src, expr) => {
    const key = (expr ? 'e:' : 's:') + src;
    let f = cache.get(key);
    if (!f) {
      const ast = E.parse(src, 'fc');
      f = S => ev(ast, S);
      cache.set(key, f);
      if (cache.size > 2000) cache.clear();
    }
    return f;
  };
  E.fcEval = { fn, scope };

  // ---------- shapes ----------
  const wrap = (ctx, s, maxW) => {
    const out = [];
    for (const para of String(s).split('\n')) {
      let line = '';
      for (const w of para.split(/\s+/)) {
        const t = line ? line + ' ' + w : w;
        if (ctx.measureText(t).width > maxW && line) {
          out.push(line);
          line = w;
        } else line = t;
      }
      out.push(line);
    }
    return out;
  };
  const TINT = {
    none: '#ffffff',
    input: '#eef2ff',
    embed: '#fef3c7',
    attention: '#fde2e7',
    ffn: '#dbeafe',
    norm: '#e7f5e9',
    output: '#ede9fe',
    conv: '#e0f2fe',
    pool: '#f1f5f9',
    data: '#fff7ed'
  };
  const hotness = n => {
    const rt = E.rt.get(n.id);
    if (!rt || !rt.hot) return 0;
    const a = 1 - (performance.now() - rt.hot) / 900;
    return a > 0 ? a : 0;
  };
  const drawLabel = (ctx, n, w, h, padX, top = 0) => {
    const sz = n.props.size || 11;
    ctx.font = R.font(sz, 600);
    const lines = wrap(ctx, n.props.text || '', w - padX * 2).slice(0, 6),
      lh = sz * 1.25;
    const code =
      n.props.showCode && (n.props.do || n.props.test) ? String(n.props.do || n.props.test).split('\n')[0] : '';
    const total = lines.length * lh + (code ? lh * 0.95 : 0);
    let y = top + (h - top - total) / 2 + lh * 0.72;
    for (const l of lines) {
      R.text(ctx, l, w / 2, y, sz, { a: 'center', w: 600, c: '#111' });
      y += lh;
    }
    if (code) {
      ctx.font = R.font(sz - 2, 400);
      R.text(ctx, R.clipText(ctx, code, w - padX * 2), w / 2, y, sz - 2, { a: 'center', c: '#64748b' });
    }
  };
  const finish = (ctx, n, st, path) => {
    const hot = hotness(n),
      tint = TINT[n.props.tint] || '#fff';
    if (st && st.sel && !st.export) {
      ctx.save();
      path();
      ctx.lineWidth = 7;
      ctx.strokeStyle = 'rgba(79,70,229,0.16)';
      ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    if (!(st && st.export)) {
      ctx.shadowColor = 'rgba(0,0,0,0.07)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 2;
    }
    path();
    ctx.fillStyle = tint;
    ctx.fill();
    ctx.restore();
    if (hot) {
      path();
      ctx.fillStyle = `rgba(79,70,229,${0.22 * hot})`;
      ctx.fill();
    }
    path();
    ctx.lineWidth = hot ? 2.2 : 1.3;
    ctx.strokeStyle = hot ? FC : st && (st.sel || st.hover) ? FC : '#1f2937';
    ctx.stroke();
  };
  const rr = (ctx, x, y, w, h, r) => () => R.rrect(ctx, x, y, w, h, r);
  const SHAPES = {
    terminal: (ctx, w, h) => rr(ctx, 1, 1, w - 2, h - 2, (h - 2) / 2),
    process: (ctx, w, h) => rr(ctx, 1, 1, w - 2, h - 2, 3),
    decision: (ctx, w, h) => () => {
      ctx.beginPath();
      ctx.moveTo(w / 2, 1);
      ctx.lineTo(w - 1, h / 2);
      ctx.lineTo(w / 2, h - 1);
      ctx.lineTo(1, h / 2);
      ctx.closePath();
    },
    io: (ctx, w, h) => () => {
      const k = Math.min(18, w * 0.15);
      ctx.beginPath();
      ctx.moveTo(k + 1, 1);
      ctx.lineTo(w - 1, 1);
      ctx.lineTo(w - k - 1, h - 1);
      ctx.lineTo(1, h - 1);
      ctx.closePath();
    },
    sub: (ctx, w, h) => rr(ctx, 1, 1, w - 2, h - 2, 2),
    store: (ctx, w, h) => () => {
      const e = Math.min(10, h * 0.16);
      ctx.beginPath();
      ctx.moveTo(1, e);
      ctx.ellipse(w / 2, e, w / 2 - 1, e - 1, 0, Math.PI, 0);
      ctx.lineTo(w - 1, h - e);
      ctx.ellipse(w / 2, h - e, w / 2 - 1, e - 1, 0, 0, Math.PI);
      ctx.closePath();
    },
    join: (ctx, w, h) => () => {
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, Math.min(w, h) / 2 - 1, 0, TAU);
    }
  };
  // point-in-shape for link clipping
  const insideOf =
    shape =>
    (n, x, y, pad = 0) => {
      const u = x - n.x,
        v = y - n.y,
        w = n.w,
        h = n.h;
      if (shape === 'decision') return Math.abs(u - w / 2) / (w / 2 + pad) + Math.abs(v - h / 2) / (h / 2 + pad) <= 1;
      if (shape === 'join') return Math.hypot(u - w / 2, v - h / 2) <= Math.min(w, h) / 2 + pad;
      return u >= -pad && u <= w + pad && v >= -pad && v <= h + pad;
    };
  const common = {
    text: { def: '', kind: 'text', label: 'label' },
    tint: { def: 'none', kind: 'sel', opts: Object.keys(TINT), label: 'fill' },
    size: { def: 11, kind: 'num', min: 7, max: 24, label: 'text size' },
    showCode: { def: false, kind: 'bool', label: 'show the statement under the label' }
  };
  const fcIn = 'arrows from any flowchart block (control flow)';
  const def = (name, label, shape, w, h, help, props, extra = {}) =>
    E.reg(
      name,
      Object.assign(
        {
          label,
          group: 'FLOWCHART',
          w,
          h,
          bare: true,
          fc: true,
          help,
          inside: insideOf(shape),
          props: Object.assign({}, common, props),
          inDesc: fcIn,
          outDesc: 'control flow: the token moves on along the arrow',
          title: n => n.props.text || label,
          draw(ctx, n, rt, w, h, st) {
            const path = SHAPES[shape](ctx, w, h);
            finish(ctx, n, st, path);
            if (shape === 'sub') {
              ctx.beginPath();
              ctx.moveTo(9, 1);
              ctx.lineTo(9, h - 1);
              ctx.moveTo(w - 9, 1);
              ctx.lineTo(w - 9, h - 1);
              ctx.lineWidth = 1.1;
              ctx.strokeStyle = '#1f2937';
              ctx.stroke();
            }
            if (shape === 'store') {
              const e = Math.min(10, h * 0.16);
              ctx.beginPath();
              ctx.ellipse(w / 2, e, w / 2 - 1, e - 1, 0, 0, Math.PI);
              ctx.lineWidth = 1.1;
              ctx.strokeStyle = '#1f2937';
              ctx.stroke();
            }
            drawLabel(
              ctx,
              n,
              w,
              h,
              shape === 'decision' ? w * 0.2 : shape === 'io' ? 20 : shape === 'sub' ? 14 : 8,
              shape === 'store' ? Math.min(10, h * 0.16) : 0
            );
          }
        },
        extra
      )
    );

  def(
    'fc_start',
    'Start',
    'terminal',
    130,
    46,
    'Start of a runnable flowchart. It owns the program: it runs its setup, then moves a token one block per step along the arrows. Link it to a Watch view to see the variables, or to a Plot to chart any numeric variable.',
    {
      text: { def: 'start', kind: 'text', label: 'label' },
      init: { def: 'i = 0', kind: 'code', label: 'setup (runs once at the start)' },
      rate: { def: 3, kind: 'num', min: 0.2, max: 200, label: 'steps per second' },
      loop: { def: true, kind: 'bool', label: 'restart after End' },
      maxSteps: { def: 5000, kind: 'num', min: 10, max: 1e6, label: 'stop after this many steps' }
    },
    {
      outDesc: 'control flow to the first block; data: every variable (to Watch), numeric ones as series (to Plot)',
      series: n => {
        const rt = E.getRt(n);
        return Object.keys(rt.hist || {}).map(k => ({ name: k, t: rt.hist[k].t, y: rt.hist[k].y }));
      },
      badge: (n, rt) => (rt.steps ? 'step ' + rt.steps : ''),
      init(n) {
        const rt = {};
        E.fcRun.reset(n, rt);
        return rt;
      },
      tick(n, rt, dt) {
        E.fcRun.tick(n, rt, dt);
      },
      actions: [
        {
          label: 'STEP',
          fn: n => {
            const rt = E.getRt(n);
            n.paused = true;
            E.fcRun.step(n, rt);
          }
        },
        {
          label: 'RESTART',
          fn: n => {
            E.resetNode(n);
          }
        }
      ]
    }
  );
  def(
    'fc_end',
    'End',
    'terminal',
    130,
    46,
    'End of the program. With "restart after End" on the Start block, the run starts over after a short pause.',
    { text: { def: 'end', kind: 'text', label: 'label' } },
    { outDesc: 'nothing: the run stops here' }
  );
  def(
    'fc_process',
    'Process',
    'process',
    170,
    56,
    'One step of work. Its statement runs on the shared variables when the token arrives, e.g. "i = i + 1" or "swap(a, j, j + 1)".',
    {
      text: { def: 'do something', kind: 'text', label: 'label' },
      do: { def: '', kind: 'code', label: 'statement (runs when the token arrives)' }
    }
  );
  def(
    'fc_decision',
    'Decision',
    'decision',
    150,
    84,
    'A yes/no test. The token leaves on the + arrow ("yes") when the test is true, else on the − arrow ("no"). Toggle an arrow’s sign in its inspector.',
    {
      text: { def: 'x > 0 ?', kind: 'text', label: 'label' },
      test: { def: 'true', kind: 'code', label: 'test (an expression)' }
    },
    { outDesc: 'two arrows: + is "yes" (test true), − is "no"' }
  );
  def(
    'fc_io',
    'Input / output',
    'io',
    170,
    52,
    'Data entering or leaving: read an input, print a result. print(x) writes to the Watch log.',
    { text: { def: 'print result', kind: 'text', label: 'label' }, do: { def: '', kind: 'code', label: 'statement' } }
  );
  def(
    'fc_sub',
    'Subroutine',
    'sub',
    180,
    56,
    'A predefined process: a named step whose detail lives elsewhere (a function call, a sub-chart, a layer).',
    { text: { def: 'subroutine', kind: 'text', label: 'label' }, do: { def: '', kind: 'code', label: 'statement' } }
  );
  def(
    'fc_store',
    'Data store',
    'store',
    130,
    70,
    'Stored data: a database, a cache, a weight matrix. Its statement runs like a process.',
    { text: { def: 'database', kind: 'text', label: 'label' }, do: { def: '', kind: 'code', label: 'statement' } }
  );
  def(
    'fc_join',
    'Connector / sum',
    'join',
    40,
    40,
    'A junction where paths merge, or a ⊕ (residual add) in an architecture. Runs its statement like a process.',
    {
      text: { def: '+', kind: 'text', label: 'label' },
      size: { def: 15, kind: 'num', min: 7, max: 24, label: 'text size' },
      do: { def: '', kind: 'code', label: 'statement' }
    }
  );

  // ---------- the interpreter ----------
  const fcType = n => n && E.type(n) && E.type(n).fc;
  const outs = id => E.doc.links.filter(l => l.from === id && !l.dash && fcType(E.byId(l.to)));
  const run = (E.fcRun = {
    reset(n, rt) {
      rt.vars = {};
      rt.log = [];
      rt.cur = n.id;
      rt.steps = 0;
      rt.acc = 0;
      rt.done = false;
      rt.wait = 0;
      rt.hist = {};
      rt.tok = null;
      rt.t = 0;
      rt.at = n.props.text;
      try {
        fn(n.props.init || '')(scope(rt.vars, rt.log));
        rt.err = null;
      } catch (e) {
        rt.err = 'setup: ' + (e.message || e);
      }
      run.record(rt);
    },
    record(rt) {
      for (const [k, v] of Object.entries(rt.vars)) {
        if (typeof v !== 'number' || !isFinite(v)) continue;
        const h = rt.hist[k] || (rt.hist[k] = { t: [], y: [] });
        h.t.push(rt.steps);
        h.y.push(v);
        if (h.t.length > 4000) {
          h.t.splice(0, 1000);
          h.y.splice(0, 1000);
        }
      }
    },
    step(n, rt) {
      if (!rt.vars) run.reset(n, rt);
      if (rt.done) {
        if (n.props.loop) run.reset(n, rt);
        else return;
      }
      const cur = E.byId(rt.cur);
      if (!cur) {
        rt.done = true;
        return;
      }
      const S = scope(rt.vars, rt.log),
        t = cur.type,
        crt = E.getRt(cur);
      let next = null;
      try {
        if (t === 'fc_decision') {
          const yes = !!fn(cur.props.test || 'false', true)(S),
            L = outs(cur.id);
          next = L.find(l => (l.sign === '-') === !yes) || (yes ? L[0] : L[1]) || null;
          rt.branch = yes ? 'yes' : 'no';
        } else {
          if (t !== 'fc_start' && t !== 'fc_end' && cur.props.do) fn(cur.props.do)(S);
          next = t === 'fc_end' ? null : outs(cur.id)[0] || null;
        }
        if (cur.id !== n.id && crt.err) crt.err = null;
      } catch (e) {
        (cur.id === n.id ? rt : crt).err = String(e.message || e).slice(0, 70);
        rt.done = true;
        rt.halt = true;
        return;
      }
      crt.hot = performance.now();
      rt.steps++;
      rt.at = cur.props.text || E.type(cur).label;
      run.record(rt);
      if (!next) {
        rt.done = true;
        rt.tok = null;
        return;
      }
      rt.cur = next.to;
      rt.tok = { link: next.id, t0: performance.now(), dur: 1000 / Math.max(0.2, +n.props.rate || 3) };
      if (rt.steps >= (+n.props.maxSteps || 5000)) {
        rt.done = true;
        rt.halt = true;
        rt.log.push('stopped after ' + rt.steps + ' steps');
      }
    },
    tick(n, rt, dt) {
      if (!rt.vars) run.reset(n, rt);
      if (rt.halt) return;
      if (rt.done) {
        rt.wait += dt;
        if (rt.wait > 1.6 && n.props.loop) run.reset(n, rt);
        return;
      }
      rt.acc += dt * Math.max(0.2, +n.props.rate || 3);
      let k = 0;
      while (rt.acc >= 1 && k++ < 400 && !rt.done) {
        rt.acc -= 1;
        run.step(n, rt);
      }
      if (k >= 400) rt.acc = 0;
    },
    // the token drawn on the arrow it is travelling
    token: l => {
      for (const n of E.doc.nodes) {
        if (n.type !== 'fc_start') continue;
        const rt = E.rt.get(n.id);
        if (rt && rt.tok && rt.tok.link === l.id && !rt.done)
          return Math.min(1, (performance.now() - rt.tok.t0) / rt.tok.dur);
      }
      return -1;
    }
  });

  // ---------- watch: the variables ----------
  const IDX = ['i', 'j', 'k', 'lo', 'hi', 'mid', 'min_i', 'pivot'];
  const IDXC = ['#4f46e5', '#db2777', '#059669', '#d97706', '#d97706', '#dc2626', '#0e7490', '#7c3aed'];
  E.reg('fc_watch', {
    label: 'Watch',
    group: 'FLOWCHART',
    w: 300,
    h: 220,
    sink: true,
    fc: false,
    help: 'Shows a running flowchart’s variables: numbers as a table, arrays as bars with the index variables (i, j, lo, hi, mid…) marked, and the print() log.',
    accepts: s => s.type === 'fc_start',
    inDesc: 'one Start block (its program’s variables)',
    outDesc: 'nothing: a view',
    props: {
      only: { def: '', kind: 'text', label: 'only these variables (blank = all)' },
      log: { def: true, kind: 'bool', label: 'show the print log' }
    },
    title: n => {
      const s = E.doc.links.find(l => l.to === n.id);
      const a = s && E.byId(s.from);
      return 'WATCH' + (a ? ' · ' + (a.props.text || 'program') : '');
    },
    draw(ctx, n, _rt, w, h) {
      const l = E.doc.links.find(q => q.to === n.id),
        a = l && E.byId(l.from),
        rt = a && E.rt.get(a.id);
      if (!rt || !rt.vars) {
        R.text(ctx, 'link a Start block here', w / 2, h / 2, 10, { a: 'center', c: '#999' });
        return;
      }
      const want = String(n.props.only || '')
        .split(/[,\s]+/)
        .filter(Boolean);
      const ent = Object.entries(rt.vars).filter(([k]) => !want.length || want.includes(k));
      const arrs = ent.filter(([, v]) => Array.isArray(v) && v.length && v.every(x => typeof x === 'number'));
      const sc = ent.filter(([, v]) => !Array.isArray(v) || !v.every(x => typeof x === 'number'));
      let y = 8;
      R.text(
        ctx,
        (rt.done ? (rt.halt ? '■ stopped' : '■ done') : '▶ ') +
          (rt.done ? '' : rt.at || '') +
          '   ·  step ' +
          rt.steps,
        8,
        y + 8,
        9.5,
        { c: FC, w: 700 }
      );
      y += 18;
      const logH = n.props.log && rt.log.length ? Math.min(4, rt.log.length) * 12 + 8 : 0;
      const rows = Math.ceil(sc.length / 2),
        rowH = 14,
        scH = rows * rowH;
      const barH = arrs.length ? Math.max(30, (h - y - scH - logH - 8) / arrs.length) : 0;
      for (const [k, v] of arrs) {
        const N = v.length,
          bw = (w - 16) / N,
          mx = Math.max(1e-9, ...v.map(Math.abs)),
          base = y + barH - 14;
        R.text(ctx, k, 8, y + 9, 9, { c: '#555', w: 700 });
        const marks = {};
        IDX.forEach((nm, q) => {
          const iv = rt.vars[nm];
          if (Number.isInteger(iv) && iv >= 0 && iv < N && !(nm in marks))
            (marks[iv] = marks[iv] || []).push([nm, IDXC[q]]);
        });
        for (let q = 0; q < N; q++) {
          const bh = (Math.abs(v[q]) / mx) * (barH - 28),
            m = marks[q];
          ctx.fillStyle = m ? m[0][1] : rt.sorted && q >= rt.sorted ? '#9ca3af' : '#1f2937';
          ctx.fillRect(8 + q * bw + 1, base - bh, Math.max(1, bw - 2), bh);
          if (m && bw > 9)
            R.text(ctx, m.map(x => x[0]).join(','), 8 + q * bw + bw / 2, base + 10, 8, {
              a: 'center',
              c: m[0][1],
              w: 700
            });
          if (bw > 22) R.text(ctx, E.fmt(v[q]), 8 + q * bw + bw / 2, base - bh - 3, 8, { a: 'center', c: '#666' });
        }
        y += barH;
      }
      sc.forEach(([k, v], q) => {
        const x = 8 + ((q % 2) * (w - 16)) / 2,
          yy = y + Math.floor(q / 2) * rowH + 10;
        const s =
          typeof v === 'number'
            ? num(v)
            : Array.isArray(v)
              ? '[' + v.map(x => (typeof x === 'number' ? E.fmt(x) : String(x))).join(', ') + ']'
              : typeof v === 'object' && v
                ? JSON.stringify(v)
                : String(v);
        ctx.font = R.font(9.5, 700);
        const kw = ctx.measureText(k + ' ').width;
        R.text(ctx, k, x, yy, 9.5, { c: '#555', w: 700 });
        ctx.font = R.font(9.5, 400);
        R.text(ctx, R.clipText(ctx, s, (w - 16) / 2 - kw - 6), x + kw, yy, 9.5, { c: '#111' });
      });
      y += scH;
      if (logH) {
        ctx.fillStyle = '#f4f4f5';
        ctx.fillRect(6, h - logH - 2, w - 12, logH);
        rt.log.slice(-4).forEach((s, q, A) => {
          ctx.font = R.font(9, 400);
          R.text(ctx, R.clipText(ctx, '› ' + s, w - 20), 10, h - logH + 10 + q * 12, 9, { c: '#333' });
        });
      }
    }
  });
})();
