// EDDY self-test: node mcp/selftest.mjs [--shard i/n]
// With --shard, templates are split n ways and the other checks by group, so the parts can run side by side.
// Runs every template headless and checks invariants, plus the equation language and the engine fixes.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { E, install, step, TOOLS, run, build, docFrom, loadErrors } from './server.mjs';

const arg = process.argv.indexOf('--shard'),
  [shard, shards] = arg > 0 ? process.argv[arg + 1].split('/').map(Number) : [1, 1];
if (!(shard >= 1 && shard <= shards)) throw new Error('--shard needs i/n with 1 <= i <= n');

let fails = 0;
const ok = (cond, what) => {
  if (!cond) {
    fails++;
    console.log('FAIL', what);
  }
};
ok(!loadErrors.length, 'scripts load: ' + loadErrors.join('; '));

const last = o => Object.fromEntries(o.nodes.flatMap(n => n.series.map(s => [s.name, s.last])));
const basics = () => {
  // equation language
  const ev = s => E.evalConst(s);
  ok(ev('-2^2') === -4, '-2^2 = -4');
  ok(ev('2*-3^2') === -18, '2*-3^2 = -18');
  ok(ev('2^3^2') === 512, '^ is right-associative');
  ok(ev('2^-1') === 0.5, '2^-1');
  ok(Math.abs(ev('ln(exp(2))') - 2) < 1e-12, 'ln');
  for (const bad of ['(E.pwned=7,0)', 'constructor', 'this', 'alert(1)', "'x'", 'a.b', '[1]', 'x=1', 'globalThis'])
    ok(Number.isNaN(ev(bad)) && E.pwned === undefined, 'rejects ' + bad);
  const fc = E.fcEval;
  for (const bad of ['x.constructor', 'constructor', 'a = this', 'f = Function', 'x = a.b'])
    ok(
      (() => {
        try {
          fc.fn(bad)(fc.scope({}, []));
          return false;
        } catch (e) {
          return true;
        }
      })(),
      'flowchart rejects ' + bad
    );
  {
    const v = {};
    fc.fn('a = [3,1,2]; swap(a, 0, 2); n = len(a); i = 0; i++; i += 2; b = a[0] + a[n - 1]')(fc.scope(v, []));
    ok(v.b === 5 && v.i === 3, 'flowchart statements');
  }

  // engine
  const one = (eq, sim = {}, extra = []) =>
    build({
      nodes: [
        { key: 'S', type: 'stock', props: { name: 'S', init: '1', nonneg: true } },
        { key: 'T', type: 'stock', props: { name: 'T', init: '0' } },
        { key: 'f', type: 'flow', props: { name: 'f', eq, from: 'S', to: 'T' } },
        ...extra
      ],
      links: [],
      sim: Object.assign({ dt: 0.05, method: 'euler' }, sim)
    }).doc;
  for (const method of ['euler', 'rk4'])
    for (const eq of ['5', '50*S', '3*S']) {
      const r = last(run(one(eq, { method }), 2, 0));
      ok(Math.abs(r.S + r.T - 1) < 1e-3 && r.S >= 0, `mass kept: ${method} ${eq} -> S ${r.S} T ${r.T}`);
    }
  {
    const a = last(run(one('random()'), 2, 0)),
      b = last(run(one('random()'), 2, 0));
    ok(a.S === b.S, 'random() repeats with the same seed');
  }
  {
    const d = build({
      nodes: [
        { key: 'S', type: 'stock', props: { name: 'S', init: '1' } },
        { key: 'f', type: 'flow', props: { name: 'f', eq: '-3*S', from: 'S', to: '' } }
      ],
      links: [],
      sim: { dt: 1, method: 'euler' }
    }).doc;
    const o = run(d, 60, 0);
    ok(
      o.errors.some(e => /unstable/.test(e)),
      'blowup is reported'
    );
  }
  {
    const d = build({ nodes: [{ key: 'S', type: 'stock', props: { name: 'sin', init: '1' } }], links: [] }).doc;
    ok(
      run(d, 0.2, 0).errors.some(e => /built-in name/.test(e)),
      'reserved name is reported'
    );
  }

  // calculator graph: solutions, fits and errors reach the MCP report
  {
    const v = build({
      nodes: [
        {
          key: 'g',
          type: 'calc',
          label: 'My graph',
          vp: { xl: 'time', ylim: [-10, 10] },
          props: { exprs: 'y = x^2 - 4\ny = 2x + 1\ny = (' }
        }
      ],
      links: []
    });
    const n = v.doc.nodes[0];
    ok(n.type === 'graph' && n.props.view === 'calc', 'calc is a kind of graph');
    ok(n.label === 'My graph' && n.vp.xl === 'time', 'label and plot window survive the build');
    const o = run(v.doc, 0.1, 0).nodes[0],
      near = x => (o.points || []).some(p => Math.abs(p.x - x) < 1e-3);
    ok(near(2) && near(-2), 'zeros of x^2 - 4');
    ok(near(1 + Math.sqrt(6)) && near(1 - Math.sqrt(6)), 'crossings with 2x + 1');
    ok(JSON.stringify(o.report).length > 20, 'calculator report');
  }
  // every kind of every family builds and survives a save and load
  for (const k of Object.keys(E.kinds)) {
    const v = build({ nodes: [{ key: 'a', type: k }], links: [] });
    ok(!v.problems.length && E.kind(v.doc.nodes[0]) === k, `kind ${k}: ${v.problems.join('; ')}`);
  }
  // axis ticks: zero is exactly zero
  ok(E.niceTicks(-0.8, 0.2, 5).map(E.fmtTick).includes('0'), 'ticks: zero reads 0');
  // new nodes go to free space; matrix and influence map take no links
  {
    const v = build({
      nodes: [
        { key: 'a', type: 'stock' },
        { key: 'm', type: 'dsm' }
      ],
      links: []
    });
    E.doc = v.doc;
    const [a, m] = v.doc.nodes,
      [x, y] = E.freeSpot(a.x, a.y, 200, 100);
    ok(
      v.doc.nodes.every(n => x >= n.x + n.w || x + 200 <= n.x || y >= n.y + n.h || y + 100 <= n.y),
      'freeSpot does not overlap'
    );
    ok(!E.canLink(a, m), 'a dependency matrix takes no links');
  }
  // system map: S -> f -> T with T feeding back on f
  {
    const spec = {
      nodes: [
        { key: 'k', type: 'param', props: { name: 'k', value: 0.1 }, meta: { owner: 'Lee, "A"' } },
        { key: 'S', type: 'stock', props: { name: 'S', init: '100' } },
        { key: 'T', type: 'stock', props: { name: 'T', init: '1' }, meta: { hi: 50 } },
        { key: 'f', type: 'flow', props: { name: 'f', eq: 'k*S*T/100', from: 'S', to: 'T' } }
      ],
      links: [],
      scen: [{ name: 'fast', over: { k: 1 } }, { name: 'off', over: { k: 0 } }, { bad: 1 }]
    };
    const o = TOOLS.find(t => t.name === 'eddy_map').run({ spec, T: 20, matrix: true });
    const reg = o.register.split('\n');
    ok(o.elements === 4 && reg.length === 5, 'map: four elements');
    ok(/,k,Parameter,driver,|,k,.*driver/.test(reg[1]), 'map: parameter k is a driver: ' + reg[1]);
    ok(reg[1].includes('"Lee, ""A"""'), 'map: register CSV is quoted');
    ok(o.feedbackGroups.length === 1 && o.feedbackGroups[0].length === 3, 'map: S, T and f form one feedback group');
    const c = o.scenarios.rows.map(r => r.cells[0].last);
    ok(o.scenarios.outs.join() === 'T' && o.scenarios.rows.length === 3, 'map: scenarios compare the target only');
    ok(c[1] > 99 && c[1] < 101.01 && c[2] === 1 && c[0] > 1 && c[0] < c[1], 'map: scenario values ' + c);
    ok(o.scenarios.rows[1].cells[0].ok === 'high' && o.scenarios.rows[2].cells[0].ok === 'ok', 'map: target status');
    const A = E.sysmap.analyse();
    ok(new Set(A.order).size === 4 && A.rows[A.order[0]].name === 'k', 'map: matrix order starts at the cause');
  }
  // scenarios that change structure, and uncertainty
  {
    const map = TOOLS.find(t => t.name === 'eddy_map');
    const spec = {
      nodes: [
        { key: 'k', type: 'param', props: { name: 'k', value: 0.1, unc: '20%' } },
        { key: 'S', type: 'stock', props: { name: 'S', init: '100' }, meta: { lo: 50 } },
        { key: 'g', type: 'var', props: { name: 'g', eq: 'k*S' } },
        { key: 'f', type: 'flow', props: { name: 'f', eq: 'g', from: 'S', to: '' } }
      ],
      links: [],
      scen: [
        { name: 'start', over: { S: 200 } },
        { name: 'constant', eqs: { f: '2' } },
        { name: 'flow off', off: ['f'] },
        { name: 'loop cut', off: ['g'] },
        { name: 'bad', eqs: { f: 'nope*2' } },
        { name: 'gone', over: { zz: 3 } }
      ]
    };
    const near = (a, b, e = 1e-3) => Math.abs(a - b) <= e * Math.max(1, Math.abs(b));
    let o = map.run({ spec, T: 5 }).scenarios;
    const last = o.rows.map(r => r.cells[0].last),
      want = [100 * Math.exp(-0.5), 200 * Math.exp(-0.5), 90, 100, 50];
    ok(
      want.every((v, i) => near(last[i], v)),
      'scenarios: starts, equations and switches ' + last
    );
    ok(/nope/.test(o.rows[5].error) && o.rows[6].ignored[0] === 'zz', 'scenarios: errors and lost names are reported');
    ok(E.doc.nodes.find(n => n.props.name === 'f').props.eq === 'g', 'scenarios: the model is left as it was');
    o = map.run({ spec, T: 5, runs: 400 }).scenarios;
    // k is normal with 95% inside 0.08 to 0.12, so the 5th and 95th percentiles of S(5) are known
    const sd = 0.02 / 1.959964,
      c = o.rows[0].cells[0];
    ok(o.runsEach === 400 && near(c.lo, 100 * Math.exp(-5 * (0.1 + 1.644854 * sd)), 5e-3), 'uncertainty: low ' + c.lo);
    ok(
      near(c.hi, 100 * Math.exp(-5 * (0.1 - 1.644854 * sd)), 5e-3) && near(c.mid, want[0], 3e-3),
      'uncertainty: high ' + c.hi
    );
    ok(
      c.chance === 1 && o.rows[2].cells[0].lo === o.rows[2].cells[0].hi,
      'uncertainty: chance, and a constant scenario'
    );
    ok(near(E.qnorm(0.975), 1.959964, 1e-5) && near(E.qnorm(0.001), -3.090232, 1e-4), 'normal quantiles');
    const doc = docFrom({ spec }).doc;
    install(doc);
    E.sysmap.apply(doc.scen[3]);
    E.sd.compile();
    ok(
      E.doc.nodes.find(n => n.props.name === 'g').props.eq === '10',
      'scenarios: loading writes the change into the model'
    );
  }
  // calculator: colours, typeset maths, draggable points, 3D
  {
    const C = E.calc;
    let P = C.compile('y = x^2 // parabola #c0392b\nz = 3\ny = z x');
    ok(P.items[0].color === '#c0392b' && P.items[0].label === 'parabola', 'line colour and name in the comment');
    ok(P.items[1].kind === 'value' && !E.calc3d.is(P), 'z = 3 is still a value');
    // powers written on the function name, as in print; a bare function name is a slip, never a new slider
    for (const [q, want] of [
      ['y = a sin^2(x)', x => Math.sin(x) ** 2],
      ['y = 2sin²(x) + cos^2(2x)', x => 2 * Math.sin(x) ** 2 + Math.cos(2 * x) ** 2],
      ['y = sin^-1(x/9)', x => Math.asin(x / 9)],
      ['y = ln^(2)(sin^2(x) + 3)', x => Math.log(Math.sin(x) ** 2 + 3) ** 2],
      ['y = sin(x)^2', x => Math.sin(x) ** 2]
    ]) {
      const it = C.compile(q).items[0];
      ok(
        it.f && [0.3, 1.1, 2.5].every(x => Math.abs(it.f(x) - want(x)) < 1e-9),
        q + ' ' + (it.err || it.error || it.kind)
      );
    }
    for (const q of ['y = sin x', 'y = ln^-1(x)', 'y = 2 cos', 'y = sin^2 x', 'y = sin^2(x']) {
      const it = C.compile(q).items[0];
      ok(!it.f && (it.err || it.error), q + ' must be refused: ' + JSON.stringify(it));
    }
    let s = C.setColor('y = x // a', 0, '#112233');
    ok(s === 'y = x // a #112233' && C.setColor(s, 0, null) === 'y = x // a', 'set and clear a colour: ' + s);
    ok(C.setColor('y = x', 0, '#112233') === 'y = x // #112233', 'colour without a name');
    const html = q => E.mathset.html(E.mathset.line(q, C.compile(q).env));
    ok(
      html('y = (x+1)/2').includes('class="fr"') && !html('y = (x+1)/2').includes('('),
      'typeset: fraction, no brackets'
    );
    ok(/<sup>2<\/sup>\(/.test(html('y = sin(x)^2')), 'typeset: sin²(x)');
    ok(html('y = (a - b) - (c - d)').split('(').length === 2, 'typeset: only the brackets that matter');
    ok(html('y = x^2 {0 < x < 2}').includes('{') && html('y = 3 <b').includes('&lt;'), 'typeset: restriction, escaped');
    P = C.compile(
      'z = x^2 - 2xy {x^2 + y^2 < 4}\n(cos(t), sin(t), t/2) {0 < t < 9}\n(1, 2, 3)\n(u cos(v), u sin(v), u) {0 < u < 2}'
    );
    ok(
      P.items.map(i => i.kind).join() === 'surf,curve3,pts3,psurf' && !P.free.length,
      '3D kinds: ' + P.items.map(i => i.err || i.kind)
    );
    ok(P.items[0].f(1, 1) === -1 && Number.isNaN(P.items[0].f(3, 0)), 'surface value and restriction');
    const B = E.calc3d.build(P, 'x = -3 to 3');
    ok(
      B.box[0][0] === -3 && B.parts.length === 4 && B.parts[3].grid.flat().every(p => p[2] <= 2 + 1e-9),
      '3D box and u range'
    );
    const node = E.addNode('graph', 0, 0);
    Object.assign(node.props, {
      view: 'calc',
      exprs: '(1, 2), (a, b)  // pts\nb = 4\n(a + 1, 0)',
      params: 'a = 1 [0, 5]'
    });
    const g = E.calcGrips(node);
    ok(g.length === 3 && g[2].to[0] === null && g[2].to[1], 'a computed coordinate stays put, a typed one moves');
    E.calcMove(node, g[0], [2.5, -1]);
    E.calcMove(node, g[1], [9, 7]);
    ok(
      node.props.exprs === '(2.5, -1), (a, b)  // pts\nb = 7\n(a + 1, 0)',
      'drag rewrites the line: ' + node.props.exprs
    );
    ok(E.parseParams(node.props.params)[0].v === 5, 'drag moves the slider, within its range');
    E.delNodes([node.id]);
  }
  // strength: y = a^3 / b^2 has elasticities 3 and -2, and a weak driver reaches as far as a strong one
  {
    const spec = {
      nodes: [
        { key: 'a', type: 'param', props: { name: 'a', value: 2 } },
        { key: 'b', type: 'param', props: { name: 'b', value: 5 } },
        { key: 'c', type: 'param', props: { name: 'c', value: 0.001 } },
        { key: 'S', type: 'stock', props: { name: 'S', init: '10', nonneg: false } },
        { key: 'y', type: 'var', props: { name: 'y', eq: 'a^3/b^2 + c' } },
        { key: 'f', type: 'flow', props: { name: 'f', eq: 'y', from: '', to: 'S' } },
        { key: 'm', type: 'graph', props: { kind: 'influence', T: 10 } }
      ],
      links: []
    };
    const o = TOOLS.find(t => t.name === 'eddy_map').run({ spec, T: 10, strength: true }).strength,
      e = (a, b) => o.effects.find(x => x.from === a && x.to === b);
    ok(Math.abs(e('a', 'y').size - 2.99) < 0.02 && e('a', 'y').sign === 1, 'strength: +3 for a cube');
    ok(Math.abs(e('b', 'y').size - 1.996) < 0.02 && e('b', 'y').sign === -1, 'strength: -2 for an inverse square');
    ok(e('c', 'y').size < 0.01 && !e('S', 'y'), 'strength: a weak driver is weak, and no path means no effect');
    const n = E.doc.nodes.find(x => x.type === 'graph'),
      P = E.kinds.influence.places(n).rows.sort((p, q) => q.y - p.y);
    ok(P[0].r.name === 'a' && P[0].role === 'driver', 'influence map: strongest driver on top: ' + P[0].r.name);
    ok(E.kinds.influence.csv(n)[0][2] === 'influence_strength', 'influence map: CSV says what is measured');
  }
};
const { model, truth, ts, csv, fit, free, val, fitFails } = (() => {
  const model = (eq = 'r*S*(1-S/K)', extra = []) => ({
    nodes: [
      { key: 'S', type: 'stock', props: { name: 'S', init: '10' } },
      { key: 'f', type: 'flow', props: { name: 'f', eq, from: '', to: 'S' } },
      { key: 'r', type: 'param', props: { name: 'r', value: 0.1, min: 0, max: 2 } },
      { key: 'K', type: 'param', props: { name: 'K', value: 50, min: 10, max: 500 } },
      ...extra
    ],
    links: [],
    sim: { dt: 0.05, method: 'rk4' }
  });
  const truth = t => 100 / (1 + 19 * Math.exp(-0.4 * t)),
    ts = Array.from({ length: 21 }, (_, i) => i),
    csv = (f, t0 = 0) => 'year,size\n' + ts.map(t => `${t + t0},${f(t)}`).join('\n'),
    fit = a => TOOLS.find(t => t.name === 'eddy_fit').run({ map: { size: 'S' }, ...a }),
    free = { r: [0, 2], K: [10, 500], S: [1, 50] },
    val = o => Object.fromEntries(o.values.map(e => [e.name, e]));
  const fitFails = a => {
    try {
      fit(a);
      return '';
    } catch (e) {
      return e.message;
    }
  };

  return { model, truth, ts, csv, fit, free, val, fitFails };
})();
const fitting = () => {
  // fitting to data: logistic growth with known r = 0.4, K = 100, start 5
  {
    let o = fit({ spec: model(), csv: csv(truth, 1990), free }),
      e = val(o);
    ok(
      Math.abs(e.r.value - 0.4) < 1e-3 && Math.abs(e.K.value - 100) < 0.05 && Math.abs(e.S.value - 5) < 0.02,
      `fit: exact data gives back r ${e.r.value} K ${e.K.value} S ${e.S.value}`
    );
    const pr = o.doc.nodes.find(n => n.props.name === 'r').props;
    ok(Math.abs(pr.value - 0.4) < 1e-3 && o.doc.fit.csv.includes('1990'), 'fit: values and data are in the document');
    ok(o.columns[0].r2 > 0.99999, 'fit: R2 of exact data');
    const rnd = E.rng(3),
      noisy = csv(t => (t === 4 ? 'NA' : truth(t) + 6 * (rnd() - 0.5)));
    o = fit({ spec: model(), csv: noisy, free, hold: 25 });
    e = val(o);
    ok(
      Object.entries({ r: 0.4, K: 100, S: 5 }).every(([k, v]) => e[k].ci[0] < v && e[k].ci[1] > v),
      'fit: 95% ranges hold the true values: ' + JSON.stringify(o.values.map(x => x.ci))
    );
    ok(o.columns[0].n === 15 && o.columns[0].test.n === 5, 'fit: missing value skipped, last 5 held back');
    o = fit({ spec: model(), csv: noisy, free, hold: 50 });
    ok(o.columns[0].test.rmse < o.columns[0].test.naive, 'fit: held-back error beats the last value');
    o = fit({ spec: model(), csv: csv(truth), free: { ...free, r: [0, 0.2] } });
    ok(/upper limit/.test(val(o).r.flag) && !val(o).r.ci, 'fit: a value on its limit is flagged');
    const q = [{ key: 'q', type: 'param', props: { name: 'q', value: 0.1, min: 0, max: 2 } }];
    o = fit({ spec: model('(r+q)*S*(1-S/K)', q), csv: noisy, free: { ...free, q: [0, 2] } });
    ok(val(o).r.flag && !val(o).r.ci, 'fit: two values that only act as a sum are flagged');
    o = fit({ spec: model(undefined, q), csv: noisy, free: { ...free, q: [0, 2] } });
    ok(/no effect/.test(val(o).q.flag) && val(o).r.ci, 'fit: a value with no effect is flagged alone');
    ok(/Tick at least one|must be/.test(fitFails({ spec: model(), csv: csv(truth), free: {} })), 'fit: nothing free');
    ok(/no element/.test(fitFails({ spec: model(), csv: csv(truth), map: { size: 'Z' } })), 'fit: unknown element');
    ok(/not a number/.test(fitFails({ spec: model(), csv: 't,size\n0,5\n1,abc\n2,4' })), 'fit: bad cell');
    ok(/cannot fix/.test(fitFails({ spec: model(), csv: 't,size\n0,5\n1,6', free })), 'fit: too few points');
    // the live run is left as it was
    install(docFrom({ spec: model() }).doc);
    for (let i = 0; i < 60; i++) step(1 / 60);
    const before = JSON.stringify([E.sd.t, E.sd.vals, E.doc]);
    E.fit.now({ csv: noisy, map: { size: 'S' }, free, t0: 0 });
    ok(JSON.stringify([E.sd.t, E.sd.vals, E.doc]) === before, 'fit: the live run and document are untouched');
    // table formats
    const P = E.fit.parse;
    ok(P('t;a\n0;1,5\n1;2,5').cols[0].join() === '1.5,2.5', 'data: semicolons and decimal commas');
    ok(P('0\t1\n1\t2').names[0] === 'y1', 'data: no header');
    ok(P('day,a\n2024-01-03,2\n2024-01-01,1').t.join() === '0,2', 'data: dates sorted, in days from the first');
    ok(P('t,a\n0,"1,200"').cols[0][0] === 1200, 'data: quoted thousands');
  }
};
const ranges = seed => {
  // ranges allow for errors that carry over from one reading to the next
  {
    install(docFrom({ spec: model() }).doc);
    const R = E.rng(seed),
      trials = 20;
    let wide = 0,
      hit = 0;
    for (let i = 0; i < trials; i++) {
      let e0 = 4 * E.gaussR(R);
      const r = E.fit.now({
        csv: csv(t => ((e0 = 0.7 * e0 + Math.sqrt(0.51) * 4 * E.gaussR(R)), truth(t) + e0)),
        map: { size: 'S' },
        free
      });
      const k = r.est.find(q => q.name === 'K').ci;
      if (k && k[0] < 100 && k[1] > 100) hit++;
      if (r.cols[0].carry > 0.3) wide++;
    }
    ok(hit >= trials * 0.75, `fit: ranges under linked errors hold the truth ${hit}/${trials}`);
    ok(wide >= trials * 0.5, `fit: linked errors are noticed ${wide}/${trials}`);
  }
};
const blocks = () => {
  // blocks: each gives back the values its data was made with
  const blockFit = (type, props, want, guess, col, free, T, st = 1) => {
    const spec = p => ({ nodes: [{ key: 'b', type, props: p }], links: [] });
    install(docFrom({ spec: spec({ ...props, ...want, seed: 9 }) }).doc);
    const at = Array.from({ length: Math.floor(T / st) + 1 }, (_, i) => i * st),
      y = E.fit.source({ of: E.doc.nodes[0].id }).run(null, T, [col], at)[col].y,
      o = TOOLS.find(t => t.name === 'eddy_fit').run({
        spec: spec({ ...props, ...guess, seed: 1 }),
        block: 'b',
        csv: 't,v\n' + at.map((t, i) => t + ',' + y[i]).join('\n'),
        map: { v: col },
        free
      });
    ok(o.doc.fit.of === o.doc.nodes[0].id, `fit ${type}: the document says which block`);
    return Object.fromEntries(o.values.map(q => [q.name, q.value]));
  };
  const near = (a, b, tol) => Math.abs(a - b) <= tol * Math.abs(b);
  let g = blockFit(
    'ode',
    { eqs: 'dS/dt = r*S*(1 - S/K)', init: 'S=5' },
    { params: 'r = 0.4 [0, 2]\nK = 100 [10, 500]' },
    { params: 'r = 0.1 [0, 2]\nK = 50 [10, 500]' },
    'S',
    { r: [0, 2], K: [10, 500] },
    20
  );
  ok(near(g.r, 0.4, 0.01) && near(g.K, 100, 0.01), 'fit ode: ' + JSON.stringify(g));
  g = blockFit(
    'map',
    { eqs: "x' = r*x*(1 - x)", init: 'x=0.2' },
    { params: 'r = 3.3 [1, 4]' },
    { params: 'r = 2 [1, 4]' },
    'x',
    { r: [1, 3.5] },
    15
  );
  ok(near(g.r, 3.3, 0.01), 'fit map: ' + JSON.stringify(g));
  g = blockFit(
    'gillespie',
    {},
    { params: 'beta = 0.3 [0, 1]\ngamma = 0.1 [0, 0.5]\nN = 200 [10, 2000]' },
    { params: 'beta = 0.5 [0, 1]\ngamma = 0.2 [0, 0.5]\nN = 200 [10, 2000]' },
    'I',
    { beta: [0, 1], gamma: [0, 0.5] },
    80,
    4
  );
  ok(near(g.beta, 0.3, 0.15) && near(g.gamma, 0.1, 0.15), 'fit gillespie: ' + JSON.stringify(g));
  g = blockFit('replicator', {}, { eps: -0.1 }, { eps: 0.1 }, 'x1', { eps: [-0.5, 0.5] }, 30);
  ok(near(g.eps, -0.1, 0.05), 'fit replicator: ' + JSON.stringify(g));
  ok(
    /no time series/.test(
      fitFails({ spec: { nodes: [{ key: 'z', type: 'text', props: {} }], links: [] }, block: 'z', csv: 't,a\n0,1' })
    ),
    'fit: a block without a series is refused'
  );
};
const files = () => {
  // comments, versions, comparing and combining
  {
    const H = E.share,
      two = d => JSON.parse(JSON.stringify(d)),
      base = docFrom({
        spec: {
          title: 'm',
          nodes: [
            { key: 'S', type: 'stock', props: { name: 'S', init: '10' } },
            { key: 'f', type: 'flow', props: { name: 'f', eq: 'r*S', from: '', to: 'S' } },
            { key: 'r', type: 'param', props: { name: 'r', value: 0.1 } },
            { key: 'q', type: 'param', props: { name: 'q', value: 1 } },
            { key: 'z', type: 'param', props: { name: 'z', value: 1 } }
          ],
          links: [{ from: 'r', to: 'f' }],
          comments: [{ node: 'S', by: 'A', text: 'why 10?' }]
        }
      }).doc,
      by = (d, nm) => d.nodes.find(n => n.props.name === nm);
    install(two(base));
    ok(H.count(by(E.doc, 'S').id) === 1, 'comments: a spec comment sits on its node');
    const c = H.comment('from the survey', by(E.doc, 'S').id, H.comments()[0].id);
    ok(H.count(by(E.doc, 'S').id) === 1 && c.to, 'comments: a reply does not count as another');
    H.resolve(H.comments()[0].id);
    ok(H.count(by(E.doc, 'S').id) === 0, 'comments: a resolved one leaves the count');
    H.removeComment(H.comments()[0].id);
    ok(!E.doc.comments, 'comments: deleting one takes its replies');
    const v = H.save('first');
    ok(H.mark('x').id === v.id, 'versions: no second version of the same model');
    by(E.doc, 'r').props.value = 0.5;
    const D = H.diff(v.doc, E.doc);
    ok(D.length === 1 && D[0].fields[0].key === 'props.value' && D[0].fields[0].to === 0.5, 'compare: one change');
    H.restore(v);
    ok(by(E.doc, 'r').props.value === 0.1 && H.versions().length === 1, 'versions: going back');
    ok(H.file().versions.length === 1 && !('hist' in H.file()), 'versions: the file carries them');
    ok(!H.diff(v.doc, H.file()).length, 'versions: the file holds the same model');
    // mine changes r and deletes q; theirs changes S, r and q, adds t, deletes z, moves f
    const mine = two(base),
      theirs = two(base);
    by(mine, 'r').props.value = 0.2;
    mine.nodes = mine.nodes.filter(n => n.props.name !== 'q');
    by(theirs, 'S').props.init = '20';
    by(theirs, 'r').props.value = 0.3;
    by(theirs, 'r').props.unit = '1/day';
    by(theirs, 'q').props.value = 9;
    by(theirs, 'f').x += 50;
    theirs.nodes = theirs.nodes.filter(n => n.props.name !== 'z');
    theirs.nodes.push({ ...two(by(base, 'r')), id: 'new', props: { ...by(base, 'r').props, name: 't' } });
    theirs.comments.push({ id: 'cc', node: '', by: 'B', at: 1, text: 'done' });
    const r = H.merge(base, mine, theirs);
    ok(by(r.doc, 'S').props.init === '20' && by(r.doc, 't') && !by(r.doc, 'z'), 'combine: their changes come in');
    ok(by(r.doc, 'r').props.value === 0.2 && by(r.doc, 'r').props.unit === '1/day', 'combine: by field, mine kept');
    ok(by(r.doc, 'q') && r.conflicts.length === 2, 'combine: conflicts ' + JSON.stringify(r.conflicts));
    ok(r.doc.comments.length === 2 && by(r.doc, 'f').x === by(base, 'f').x + 50, 'combine: comments and places');
    ok(!H.merge(base, mine, mine).conflicts.length, 'combine: the same copy twice changes nothing');
    const n0 = H.merge(null, mine, theirs);
    ok(!n0.known && by(n0.doc, 'z') && by(n0.doc, 't'), 'combine: without a common version nothing is deleted');
    install(r.doc);
    H.takeTheirs(r.conflicts.find(q => q.key === 'props.value'));
    ok(by(E.doc, 'r').props.value === 0.3, 'combine: a conflict settled their way');
    // the same through files
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eddy-')),
      put = (nm, d) => {
        const p = path.join(dir, nm);
        fs.writeFileSync(p, JSON.stringify(d));
        return p;
      };
    const vs = [{ id: 'v1', name: 'sent', by: 'A', at: 1, doc: base }],
      t = TOOLS.find(q => q.name === 'eddy_compare').run({
        a: put('a.eddy.json', { ...mine, versions: vs }),
        b: put('b.eddy.json', { ...theirs, versions: vs }),
        combine: true
      });
    fs.rmSync(dir, { recursive: true });
    ok(t.since === 'sent' && t.conflicts.length === 2 && !t.problems, 'eddy_compare: ' + JSON.stringify(t.problems));
    ok(
      H.cleanComments([{ id: 1 }, { id: 2, text: 'a' }, { id: 2, text: 'b' }, null]).length === 1,
      'comments: bad ones dropped'
    );
  }
  // import: small files whose results are known
  {
    const sim = (text, T, outs, name = 'm.stmx') => {
      const m = E.imp.read(text, name);
      install(docFrom({ doc: m.doc }).doc);
      E.sd.compile();
      const at = [...Array(T + 1).keys()],
        r = E.sd.run(
          null,
          T + 1,
          outs.map(o => m.names[o]),
          0,
          4000,
          at
        );
      return { m, y: Object.fromEntries(outs.map(o => [o, r[m.names[o]].y])) };
    };
    const xm = (vars, dt = 1) =>
      `<?xml version="1.0"?><xmile version="1.0"><header><name>x</name></header><sim_specs><start>0</start><stop>10</stop><dt>${dt}</dt></sim_specs><model><variables>${vars}</variables></model></xmile>`;
    const aux = (n, e) => `<aux name="${n}"><eqn>${e}</eqn></aux>`;
    const near = (a, b) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 1e-6);
    let o = sim(
      xm(
        `<stock name="S"><eqn>5</eqn><outflow>a</outflow><outflow>b</outflow><non_negative/></stock><flow name="a"><eqn>3</eqn></flow><flow name="b"><eqn>8</eqn></flow>`
      ),
      2,
      ['S', 'a', 'b']
    );
    ok(
      near(o.y.S, [5, 0, 0]) && near(o.y.a, [3, 0, 0]) && near(o.y.b, [2, 0, 0]),
      'import: a dry stock serves outflows in order'
    );
    o = sim(
      xm(
        aux('m', '7 MOD 3 * 2') +
          aux('r', 'ROUND(-2.5)') +
          aux('d', 'DELAY(TIME, 2 + STEP(2, 3), 9)') +
          aux('l', '1 AND 0.5') +
          aux('p', 'PULSE(6, 1, 2)')
      ),
      4,
      ['m', 'r', 'd', 'l', 'p']
    );
    ok(o.y.m[0] === 1 && o.y.r[0] === -3 && o.y.l[0] === 1, 'import: MOD, ROUND and AND as Stella has them');
    ok(near(o.y.d, [9, 9, 0, 1, 2]), 'import: DELAY reads its time once');
    ok(near(o.y.p, [0, 6, 0, 6, 0]), 'import: PULSE repeats');
    const mdl = `{UTF-8}\nLevel= INTEG (in-out, 10)\n\t~\tunit\n\t~\t|\nin= 2\n\t~\t~\t|\nout= Level/T1\n\t~\t~\t|\nT1= 5\n\t~\t~\t|\nFINAL TIME = 10\n~~|\nINITIAL TIME = 0\n~~|\nTIME STEP = 1\n~~|\nSAVEPER = 1\n~~|\n`;
    o = sim(mdl.replace('INTEG (in-out, 10)', 'INTEG (in-out, 20)'), 2, ['Level'], 'm.mdl');
    ok(near(o.y.Level, [20, 18, 16.4]), 'import: Vensim level');
    ok(o.m.doc.nodes.filter(n => n.type === 'flow').length === 2, 'import: Vensim flows become pipes');
    o = E.imp.read(xm(aux('z', 'LOOKUPINV(1, 2)')), 'x.stmx');
    ok(
      o.notes.some(n => /not supported/.test(n)),
      'import: unsupported functions are named'
    );
    let msg = '';
    try {
      E.imp.read('hello', 'a.mdl');
    } catch (e) {
      msg = e.message;
    }
    ok(/not a Vensim/.test(msg), 'import: refuses other files');
  }
};
// ---------- models with a known answer ----------
const node = (key, type, props) => ({ key, type, props });
const model2 = (nodes, links, sim, T) => {
  const b = build({ nodes, links: links.map(([from, to]) => ({ from, to })), sim }),
    o = run(b.doc, T / (sim.speed || 1), 0);
  return { ...last(o), errors: [...b.problems.map(String), ...o.errors] };
};
const tpl = (name, set, T, seed) => {
  const { doc } = docFrom({ template: name });
  if (seed) doc.sim.seed = seed;
  for (const [k, v] of Object.entries(set)) {
    const [nm, p = 'value'] = k.split('.');
    doc.nodes.find(n => n.props.name === nm).props[p] = v;
  }
  const o = run(doc, T / doc.sim.speed, 0);
  return { ...last(o), errors: o.errors };
};
const close = (v, want, tol, what) => ok(Math.abs(v - want) <= tol, `${what}: ${v}, expected ${want} ± ${tol}`);
const custom = (eqs, params = '', init = '') => ({ model: 'custom', eqs, params, init });

const science = () => {
  // a block nothing reads keeps its own clock, so a variable reads it: then it runs on the model's time
  const sys = (eqs, init, probe, T, sim) =>
    model2(
      [node('o', 'ode', custom(eqs, '', init)), node('p', 'var', { name: 'probe', eq: probe })],
      [['o', 'p']],
      { dt: 0.01, speed: 10, ...sim },
      T
    );
  // an equation block and a stock read each other: x' = -y, y' = x is a circle
  let o = model2(
    [
      node('o', 'ode', custom('dx/dt = -Y', '', 'x = 1')),
      node('s', 'stock', { name: 'Y', init: '0', nonneg: false }),
      node('f', 'flow', { name: 'q', eq: 'x', from: '', to: 's' })
    ],
    [
      ['s', 'o'],
      ['o', 'f']
    ],
    { dt: 0.01, speed: 10 },
    10
  );
  close(o.x ** 2 + o.Y ** 2, 1, 1e-4, 'coupling: a block and a stock trace a circle, radius²');
  ok(!o.errors.length, 'coupling: no errors ' + o.errors);
  // a loop through an equation block shows even when nothing is linked
  {
    const { doc } = build({
      nodes: [
        node('o', 'ode', custom('dx/dt = Y - x', '', 'x = 1')),
        node('s', 'stock', { name: 'Y', init: '1', nonneg: false }),
        node('f', 'flow', { name: 'q', eq: '-x', from: '', to: 's' })
      ],
      links: [],
      sim: { dt: 0.1 }
    });
    run(doc, 1, 0);
    E.loops.ver = -1;
    E.loops.compute();
    ok(
      E.loops.list.length === 1 && E.loops.implicit.length === 2,
      `loops through a block: ${E.loops.list.length} loops, ${E.loops.implicit.length} unlinked effects`
    );
  }
  // a flow that is also linked to its own stock is one effect, not two
  {
    const { doc } = build({
      nodes: [
        node('s', 'stock', { name: 'Y', init: '1' }),
        node('f', 'flow', { name: 'q', eq: 'Y', from: 's', to: '' })
      ],
      links: [
        { from: 's', to: 'f' },
        { from: 'f', to: 's' }
      ],
      sim: { dt: 0.1 }
    });
    run(doc, 1, 0);
    E.loops.compute();
    ok(E.loops.list.length === 1, `loops: a linked pipe counts once, got ${E.loops.list.length}`);
  }
  // measured data drives a stock: the same house worked out here by itself, in small Euler steps
  {
    const { doc } = docFrom({ template: 'Heating a house on a cold week' }),
      rows = doc.nodes.find(n => n.type === 'series').props.csv.split('\n').slice(1).map(l => l.split(',').map(Number)); // prettier-ignore
    let T = 18,
      used = 0;
    const h = 0.001;
    for (let k = 0; k < 160 / h; k++) {
      const t = k * h,
        i = Math.floor(t / 6),
        out = rows[i][1] + ((t - rows[i][0]) / 6) * (rows[i + 1][1] - rows[i][1]),
        heat = Math.max(0, Math.min(6, 3 * (20 - T)));
      T += (h * (heat - 0.2 * (T - out))) / 4;
      used += h * heat;
    }
    const w = tpl('Heating a house on a cold week', {}, 160);
    close(w.inside, T, 0.02, 'data series: indoor temperature after 160 h');
    close(w.energy_used, used, used * 0.002, 'data series: energy used');
  }
  // own functions, tables, sums
  o = sys(
    'i, j = 1..2\nf(a, b) = a*b + 1\nA = [0, 1; -1, 0]\ndx[i]/dt = f(sum(j, A[i,j]*x[j]), 1) - 1',
    'x = 1',
    'x_1^2 + x_2^2',
    5
  );
  close(o.probe, 2, 1e-4, 'equations: own functions, tables and sums');
  for (const [eqs, want] of [
    ['f(a) = f(a) + 1\ndx/dt = f(x)', /cannot call itself/],
    ['f(a) = a\ndx/dt = f(x, 1)', /takes 1 value/],
    ['exp(a) = a\ndx/dt = x', /built in/],
    ['dx/dt = nope', /not defined/]
  ])
    ok(want.test(sys(eqs, 'x = 1', '1', 1).errors.join()), 'equations: a clear message for ' + eqs);
  // integrate and fire against its formula
  o = tpl('Spiking neuron (integrate and fire)', {}, 2000);
  close(o.measured, 1000 / (10 * Math.log(3)), 1.2, 'spiking neuron: rate');
  // noise: 200 independent Ornstein–Uhlenbeck processes, sd = s/√(2k)
  o = sys('i = 1..200\ndx[i]/dt = -x[i] + whitenoise()\nA = mean(i, x[i]^2)\ndm/dt = A', 'x = 0, m = 0', 'm', 60, {
    dt: 0.02
  });
  close(o.probe / 60, 0.5, 0.03, 'noise: variance does not depend on dt');
  // stiff chemistry against Hairer & Wanner
  o = tpl('Fast and slow chemistry (Robertson)', {}, 40);
  close(o.A, 0.7158, 5e-4, 'Robertson: A at 40');
  close(o.B, 9.186e-6, 2e-8, 'Robertson: B at 40');
  // three age groups against the final size equation, and the policy helps
  o = tpl('Epidemic by age, with hospitals', { response: 0 }, 300);
  [0.05387, 0.08759, 0.52303].forEach((w, i) =>
    close(o['S_' + (i + 1)], w, 2e-4, 'age model: never infected, group ' + (i + 1))
  );
  ok(tpl('Epidemic by age, with hospitals', { response: 1 }, 300).S_3 > 0.7, 'age model: the policy protects the old');
  // random networks: silent below g = 1, active above
  ok(tpl('Random network at the edge of chaos', { g: 0.7 }, 100).activity < 1e-6, 'random network: silent at 0.7');
  ok(tpl('Random network at the edge of chaos', { g: 1.8 }, 100).activity > 0.4, 'random network: active at 1.8');
  // learning fits the curve
  o = tpl('Neural network learning a curve', {}, 600);
  ok(o.loss < 0.005, 'learning: loss ' + o.loss);
  // measured data drive a stock: the integral of u = t to 10
  const csv = 't,u\n0,0\n10,10';
  o = model2(
    [
      node('d', 'series', { csv }),
      node('s', 'stock', { name: 'A', init: '0' }),
      node('f', 'flow', { name: 'q', eq: 'u', from: '', to: 's' })
    ],
    [['d', 'f']],
    { dt: 0.1, speed: 1 },
    10
  );
  close(o.A, o.u ** 2 / 2, 1e-9, 'data series: integral');
  // fitting a parameter inside a block that the stock model reads
  const spec = r => ({
    nodes: [
      node('o', 'ode', custom('dx/dt = -k*x', '', 'x = 1')),
      node('k', 'param', { name: 'k', value: r, min: 0, max: 2 }),
      node('s', 'stock', { name: 'A', init: '0' }),
      node('f', 'flow', { name: 'q', eq: 'x', from: '', to: 's' })
    ],
    links: [
      { from: 'k', to: 'o' },
      { from: 'o', to: 'f' }
    ]
  });
  const rows = Array.from({ length: 11 }, (_, t) => `${t},${(1 - Math.exp(-0.5 * t)) / 0.5}`);
  const r = TOOLS.find(t => t.name === 'eddy_fit').run({
    spec: spec(0.2),
    csv: 't,A\n' + rows.join('\n'),
    map: { A: 'A' },
    free: { k: [0.05, 2] }
  });
  const got = JSON.stringify(r).match(/"k","?.*?"value":([\d.]+)|"k":\{"value":([\d.]+)/);
  close(+(got?.[1] || got?.[2]), 0.5, 2e-3, 'fit: a parameter read by an equation block');
};

const agents = () => {
  // queues against theory, averaged over a long run
  const q = (props, T = 40000) =>
    model2([node('q', 'queue', { name: 'q', warmup: 200, ...props })], [], { dt: 1, method: 'euler', speed: 2000 }, T);
  let o = q({ arrivals: '0.8', servers: '1', service: '1', shape: 'fixed' });
  close(o.avg_waiting, 1.6, 0.2, 'queue M/D/1: Lq');
  o = q({ arrivals: '2.4', servers: '3', service: '1' });
  close(o.avg_waiting, 2.589, 0.4, 'queue M/M/3: Lq');
  close(o.avg_length, 2.4 * (o.wait + 1), 0.15, 'queue: Little’s law');
  o = q({ arrivals: '4', servers: '5', service: '1', room: '5' });
  close(o.lost / o.arrived, 0.199, 0.01, 'queue M/M/5/5: Erlang B loss');
  // the same seed repeats, another seed differs
  const s = [1, 1, 2].map(
    k => tpl('Contact centre staffing', {}, 500, k).desk_arrived ?? tpl('Contact centre staffing', {}, 500, k).arrived
  );
  ok(s[0] === s[1] && s[0] !== s[2], 'queue: seeds ' + s);
  // agents who meet anyone follow the smooth model: final size for R0 = 2.4 is 0.88
  o = tpl('One epidemic, three kinds of model', {}, 80);
  close(o.recovered / 2000, 0.88, 0.01, 'epidemic: smooth final size');
  const mixed = model2(
    [
      node('p', 'population', {
        rules: 'S -> I : 0.08*near(I)\nI -> R : 0.2',
        params: '',
        init: 'I = 100',
        N: 10000,
        k: 6,
        contact: 'well mixed'
      })
    ],
    [],
    { dt: 0.1, speed: 5 },
    80
  );
  close(mixed.R / 10000, 0.884, 0.02, 'epidemic: 10,000 mixed agents');
  // nobody buys above what it is worth to them
  o = tpl('Pricing a launch by word of mouth', { price: 0.8 }, 120);
  ok(o.User < 0.27 * 600, 'pricing: users at price 0.8: ' + o.User);
  // clear messages
  for (const [type, props, want] of [
    ['population', { rules: 'S to I' }, /should read like/],
    ['population', { rules: 'S -> I : near(Z)' }, /no rule has a state Z/],
    ['queue', { arrivals: '' }, /arrivals is empty/],
    ['queue', { arrivals: 'zz' }, /zz.*not defined/],
    ['series', { csv: 't,exp\n0,1' }, /built-in name/]
  ])
    ok(
      want.test(model2([node('b', type, props)], [], { dt: 0.1 }, 1).errors.join()),
      `${type}: message for ${JSON.stringify(props)}`
    );
  // scenario ranges notice that a queue is random
  const c = TOOLS.find(t => t.name === 'eddy_map').run({
    spec: {
      nodes: [
        node('q', 'queue', { name: 'q', arrivals: 'a', servers: '1', service: '1' }),
        node('a', 'param', { name: 'a', value: 0.8, min: 0, max: 2 }),
        node('s', 'stock', { name: 'cost', init: '0' }),
        node('f', 'flow', { name: 'pay', eq: 'q_waiting', from: '', to: 's' })
      ],
      links: [
        { from: 'a', to: 'q' },
        { from: 'q', to: 'f' }
      ]
    },
    T: 50,
    runs: 40
  }).scenarios;
  const cell = c.rows[0].cells[0];
  ok(cell.lo < cell.hi, 'scenarios: a queue counts as random ' + JSON.stringify(c).slice(0, 300));
};
// submodels: a part used many times gives the numbers of the model written out in full
const submodels = () => {
  const N = node,
    sim = { dt: 0.01, method: 'rk4', speed: 1, T: 50 };
  const region = {
    nodes: [
      N('P', 'stock', { name: 'P', init: '10' }),
      N('g', 'param', { name: 'g', value: 0.3, min: 0, max: 1 }),
      N('K', 'param', { name: 'K', value: 50, min: 10, max: 300 }),
      N('f', 'flow', { name: 'grow', eq: 'g*P*(1 - P/K)', from: '', to: 'P' })
    ],
    links: []
  };
  const copyOf = (key, set = '', of = 'region') => N(key, 'sub', { name: key, of, set });
  const go = (nodes, subs = { region }, T = 5) => {
    const b = build({ nodes, links: [], sim, subs });
    return { ...b, o: run(b.doc, T, 0) };
  };
  // the last sample of a 5 s run is one step before its end
  const end5 = 4.99;
  const logistic = (P0, r, K, t) => K / (1 + (K / P0 - 1) * Math.exp(-r * t));

  const two = go([
    copyOf('a'),
    copyOf('b', 'g = 0.6\nK = 100\nP = 5'),
    N('t', 'var', { name: 'tot', eq: 'a_P + b_P' })
  ]);
  ok(!two.o.errors.length && !two.problems.length, 'submodel: ' + [...two.o.errors, ...two.problems].join(' | '));
  close(
    last(two.o).tot,
    logistic(10, 0.3, 50, end5) + logistic(5, 0.6, 100, end5),
    1e-3,
    'submodel: two copies, own values'
  );

  // an input that reads the model outside, and the same part inside another part
  const pair = { nodes: [N('q', 'param', { name: 'rate', value: 0.3 }), copyOf('in', 'g = rate')], links: [] };
  const nest = go([copyOf('w', 'rate = 2*z', 'pair'), N('z', 'param', { name: 'z', value: 0.3 }), N('t', 'var', { name: 'tot', eq: 'w_in_P' })], { region, pair }); // prettier-ignore
  ok(!nest.o.errors.length, 'nested submodel: ' + nest.o.errors.join(' | '));
  close(last(nest.o).tot, logistic(10, 0.6, 50, end5), 1e-3, 'nested submodel: value handed down two levels');

  // a flow outside, piped into a stock inside
  const pipe = build({ nodes: [copyOf('a', 'g = 0'), N('m', 'flow', { name: 'm', eq: '2', from: '', to: 'a/P' })], links: [], sim, subs: { region } }); // prettier-ignore
  close(last(run({ ...pipe.doc }, 5, 0)).a_P ?? NaN, 10 + 2 * end5, 1e-3, 'submodel: flow into a stock inside');

  // problems are named
  const says = (nodes, subs, re, what) => {
    const e = go(nodes, subs).o.errors.join(' | ');
    ok(re.test(e), `${what}: said "${e}"`);
  };
  says([copyOf('x', '', 'loop')], { loop: { nodes: [copyOf('y', '', 'loop')], links: [] } }, /contain itself/, 'submodel inside itself'); // prettier-ignore
  says([copyOf('a', 'zz = 3')], { region }, /nothing called zz/, 'unknown input');
  says([copyOf('a', '', 'gone')], { region }, /gone/, 'missing submodel');

  // group, then ungroup, leaves the numbers alone; so does a trip through a file
  const flat = build({
    nodes: [...region.nodes, N('h', 'var', { name: 'half', eq: 'P/2' }), N('k', 'param', { name: 'other', value: 1 })],
    links: [],
    sim
  });
  const want = last(run(flat.doc, 5, 0)).half;
  install(flat.doc);
  const inst = E.sub.group(
    ['P', 'g', 'K', 'f'].map(k => flat.ids[k]),
    'town'
  );
  ok(E.sub.list().join() === 'town' && E.doc.nodes.length === 3, 'group: one copy in place of four parts');
  const saved = JSON.parse(JSON.stringify(E.doc));
  close(last(run(saved, 5, 0)).half, want, 1e-9, 'group: same numbers');
  install(saved);
  E.sub.open('town');
  const closed = E.sub.closed(JSON.parse(JSON.stringify(E.doc)));
  ok(!closed.at && closed.nodes.length === 3 && closed.subs.town.nodes.length === 4, 'a file saved while a submodel is open is whole'); // prettier-ignore
  E.sub.close(true);
  E.sub.ungroup(E.doc.nodes.find(n => n.type === 'sub'));
  close(last(run(JSON.parse(JSON.stringify(E.doc)), 5, 0)).half, want, 1e-9, 'ungroup: same numbers');

  // a scenario and the parameter list reach values inside a copy
  install(build({ nodes: [copyOf('a'), copyOf('b')], links: [], sim, subs: { region } }).doc);
  E.sd.compile();
  E.sysmap.apply({ name: 's', over: { a_g: 0.5 }, eqs: {}, off: [] });
  E.sd.compile();
  ok(E.sd.byName.a_g.props.value == 0.5 && E.sd.byName.b_g.props.value == 0.3, 'scenario: sets one copy only');

  // fitting reaches a value inside a copy, and leaves the other copy alone
  const f = TOOLS.find(t => t.name === 'eddy_fit').run({
    spec: { nodes: [copyOf('a', 'P = 5'), copyOf('b')], links: [], sim: { ...sim, dt: 0.05 }, subs: { region } },
    csv: 'year,size\n' + Array.from({ length: 16 }, (_, t) => `${t},${logistic(5, 0.4, 50, t)}`).join('\n'),
    map: { size: 'a_P' },
    free: { a_g: [0, 1] }
  });
  close(f.values[0].value, 0.4, 1e-3, 'fit: a value inside a copy');
  const set = Object.fromEntries(f.doc.nodes.map(n => [n.props.name, n.props.set]));
  ok(/g = 0\.(4|39)/.test(set.a) && !/g/.test(set.b), 'fit: written to that copy only ' + JSON.stringify(set));

  // the bullwhip: peaks rise up the chain, everything settles at known values
  const { doc } = docFrom({ template: 'Supply chain from one submodel' });
  const o = run(doc, 20, 0),
    end = Object.fromEntries(o.nodes.flatMap(n => n.series).map(s => [s.name, s.last]));
  const firms = ['retailer', 'wholesaler', 'distributor', 'factory'];
  for (const f of firms) {
    close(end[f + '_orders'], 8, 0.01, `supply chain: ${f} orders settle at demand`);
    close(end[f + '_inventory'], 20, 0.02, `supply chain: ${f} stock back at target`);
  }
  const peak = firms.map(f => Math.max(...run(doc, 20, 2000).nodes.flatMap(n => n.series).find(s => s.name === f + '_orders_now').y.filter(Number.isFinite))); // prettier-ignore
  ok(
    peak.every((v, i) => v > (i ? peak[i - 1] : 8)),
    'supply chain: peaks rise ' + peak.map(v => v.toFixed(2))
  );
};
// settings that a search should find, each known from theory
const optimising = () => {
  const best = a => TOOLS.find(t => t.name === 'eddy_optimise').run({ includeDoc: false, ...a }),
    val = (r, k) => r.values.find(q => q.name === k).value,
    model = (nodes, sim = { dt: 0.1 }) => ({ nodes, links: [], sim });
  const bowl = model([
    node('s', 'stock', { name: 's', init: '0' }),
    node('f', 'flow', { name: 'f', eq: '(x-3)^2 + 10*(y-x^2/3)^2 + (z-2.2)^2', from: '', to: 's' }),
    ...['x', 'y', 'z'].map(k => node(k, 'param', { name: k, value: 0, min: -10, max: 10 }))
  ]);
  const wide = { x: [-10, 10], y: [-10, 10], z: [-10, 10] };
  let r = best({ spec: bowl, goal: 'end(s)', T: 1, free: wide, whole: ['z'] });
  close(val(r, 'x'), 3, 0.01, 'optimise: curved valley, x');
  close(val(r, 'y'), 3, 0.01, 'optimise: curved valley, y');
  ok(val(r, 'z') === 2 && r.searchesAgree, 'optimise: whole number ' + val(r, 'z'));
  r = best({ spec: bowl, goal: 'end(s)', limits: ['x + y <= 4'], T: 1, free: wide });
  close(val(r, 'x') + val(r, 'y'), 4, 0.001, 'optimise: on the limit');
  ok(r.limits[0].tight && r.limits[0].holds === 1, 'optimise: limit holds and binds');
  ok(!best({ spec: bowl, goal: 'end(s)', limits: ['x >= 11'], T: 1, free: { x: [-10, 10] } }).feasible, 'optimise: impossible limit is said'); // prettier-ignore
  // a fishery: the largest lasting catch is rK/4 = 10, at an effort of r/2 = 0.2
  r = best({
    spec: model(
      [
        node('P', 'stock', { name: 'fish', init: '100' }),
        node('g', 'flow', { name: 'grow', eq: '0.4*fish*(1 - fish/100)', from: '', to: 'P' }),
        node('c', 'flow', { name: 'landed', eq: 'effort*fish', from: 'P', to: '' }),
        node('e', 'param', { name: 'effort', value: 0.05, min: 0, max: 0.4 })
      ],
      { dt: 0.5 }
    ),
    goal: 'end(landed)',
    sense: 'max',
    T: 200,
    free: { effort: null }
  });
  close(val(r, 'effort'), 0.2, 0.002, 'optimise: effort at the largest lasting catch');
  close(r.best, 10, 0.001, 'optimise: largest lasting catch');
  // how much to order before demand (50 to 150) is known: 60% of the way up, 110
  const shop = model([
    node('o', 'param', { name: 'order', value: 60, min: 0, max: 200 }),
    node('d', 'param', { name: 'demand', value: 100, min: 0, max: 200, unc: '50 to 150' }),
    node('m', 'stock', { name: 'cash', init: '0', nonneg: false }),
    node('p', 'flow', { name: 'profit', eq: '5*min(order, demand) - 2*order', from: '', to: 'm' })
  ]);
  const order = { spec: shop, goal: 'end(cash)', sense: 'max', T: 1, free: { order: null }, runs: 200 };
  r = best(order);
  close(val(r, 'order'), 110, 1.5, 'optimise: order under uncertainty');
  close(r.newRuns.goal, 240, 2.5, 'optimise: profit on new runs');
  // never at a loss in 95% of runs: 5*55 >= 2*order, so at most 137; at a loss counts only above it
  r = best({ ...order, limits: ['order >= 120'], sure: 95 });
  close(val(r, 'order'), 120, 0.01, 'optimise: limit under uncertainty');
  // Erlang C: 5, 6, 7 staff cost 155, 134, 145
  r = best({ template: 'Staffing at the lowest cost' });
  ok(val(r, 'staff') === 6, 'optimise: staff ' + val(r, 'staff'));
  close(r.newRuns.goal, 134.2, 2, 'optimise: cost of six staff');
  for (const [a, want] of [
    [{ goal: 'cash' }, /say when cash counts/],
    [{ goal: 'end(zz)' }, /nothing in the model is called zz/],
    [{ goal: 'mean(cash + 1)' }, /takes one name/],
    [{ limits: ['cash'] }, /should read like/],
    [{ free: { zz: null } }, /no parameter or starting value/]
  ]) {
    let m = '';
    try {
      best({ ...order, ...a });
    } catch (e) {
      m = e.message;
    }
    ok(want.test(m), `optimise: message for ${JSON.stringify(a)}: ${m}`);
  }
  // the goal travels with the document, and with a shared copy
  const d = docFrom({ template: 'Staffing at the lowest cost' }).doc;
  ok(E.opt.clean(d.opt).goal === 'mean(cost)' && E.share.strip(d).opt, 'optimise: goal kept in the document');
};
// agents with values of their own
const attributes = () => {
  const pop = (props, dt = 0.05, T = 10) =>
    model2(
      [node('p', 'population', { params: '', init: '', contact: 'well mixed', ...props })],
      [],
      { dt, speed: 5 },
      T
    );
  let o = pop({ rules: '', attrs: "o = random()\no' = 0.2*(avg(o) - o)", N: 2000 });
  close(o.avg_o, 0.5, 0.03, 'agents: talking keeps the average');
  close(o.sd_o, 0.2887 * Math.exp(-2), 0.002, 'agents: and closes the spread as e^(-kt)');
  o = pop({ rules: 'A -> B : 1 then c = c + 1\nB -> A : 1 then c = c + 1', attrs: "c = 0\nv = 10\nv' = -0.1*v", N: 2000 }, 0.01); // prettier-ignore
  close(o.avg_c, 10, 0.25, 'agents: events counted by each agent');
  close(o.sd_c, Math.sqrt(10), 0.2, 'agents: counts spread as Poisson');
  close(o.avg_v, 10 * Math.exp(-1), 0.01, 'agents: own value decays');
  // everyone walks home: distance left e^(-2t)
  o = pop({ rules: '', contact: 'plane', speed: 0, N: 400, attrs: "hx = random()\ngap = 0\nx' = 2*(hx - x)\ngap' = 100*(abs(hx - x) - gap)" }, 0.01, 5); // prettier-ignore
  close(o.avg_gap, 0, 0.001, 'agents: walk to a goal');
  // the plane wraps: contacts pull agents together across its edge, and offsets cancel over all agents
  o = pop({ rules: '', contact: 'plane', speed: 0, N: 400, radius: 0.1, attrs: "m = 0\nm' = 100*(near(Agents) - m)\nx' = dx(Agents)\ny' = dy(Agents)" }, 0.05, 10); // prettier-ignore
  ok(o.avg_m > 20, 'agents: gather into groups: ' + o.avg_m);
  // a timetable from the model's clock: ill people are far fewer when nobody goes to work
  const town = h => tpl('Commuters and an infection', { work_hours: h }, 40),
    a = town(8),
    b = town(0);
  ok(a.Healthy + a.Ill + a.Immune === 500, 'commuters: nobody lost');
  ok(a.Healthy < 0.6 * b.Healthy, `commuters: healthy ${a.Healthy} with work, ${b.Healthy} without`);
  for (const [p, want] of [
    [{ rules: 'S -> I : 1 then q = 2' }, /no value of their own called q/],
    [{ rules: 'S -> I : 1 then' }, /nothing follows/],
    [{ attrs: 'a = b\nb = 1' }, /b has no starting value yet/],
    [{ attrs: "x' = 1" }, /set who meets whom to plane/],
    [{ attrs: 'S = 1' }, /S already has a meaning/]
  ])
    ok(want.test(model2([node('b', 'population', { rules: 'S -> I : 1', params: '', init: '', contact: 'well mixed', ...p })], [], { dt: 0.1 }, 1).errors.join()), `agents: message for ${JSON.stringify(p)}`); // prettier-ignore
};
[
  submodels,
  basics,
  fitting,
  optimising,
  attributes,
  function rangesA() {
    ranges(11);
  },
  function rangesB() {
    ranges(12);
  },
  blocks,
  files,
  science,
  agents
].forEach((f, i) => {
  if (i % shards !== shard - 1) return;
  const t = Date.now();
  f();
  console.log(`${f.name}: ${((Date.now() - t) / 1000).toFixed(1)} s`);
});

// every template: no errors, finite values, non-negative stocks stay >= 0, same result twice
// (a long limit: this checks results, and a shared test machine can be half as fast as a laptop)
const t0 = Date.now();
const mine = E.templates.filter((_, i) => i % shards === shard - 1);
for (const t of mine) {
  let o, o2;
  try {
    o = run(docFrom({ template: t.name }).doc, 3, 0, null, 90000);
    o2 = run(docFrom({ template: t.name }).doc, 3, 0, null, 90000);
  } catch (e) {
    ok(false, `${t.name}: threw ${e.message}`);
    continue;
  }
  ok(!o.errors.length, `${t.name}: ${o.errors.join(' | ')}`);
  for (const n of o.nodes)
    for (const s of n.series)
      ok(s.last == null || typeof s.last !== 'number' || Number.isFinite(s.last), `${t.name}: ${s.name} = ${s.last}`);
  ok(JSON.stringify(last(o)) === JSON.stringify(last(o2)), `${t.name}: two runs differ`);
}
console.log(
  `${mine.length} templates in ${((Date.now() - t0) / 1000).toFixed(1)} s; ${fails ? fails + ' failure(s)' : 'all checks pass'}`
);
process.exit(fails ? 1 : 0);
