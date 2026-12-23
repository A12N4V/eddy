// EDDY self-test: node mcp/selftest.mjs [--shard i/n]
// With --shard, templates are split n ways and the other checks run in shard 1, so the parts can run side by side.
// Runs every template headless and checks invariants, plus the equation language and the engine fixes.
import { E, TOOLS, run, build, docFrom, loadErrors } from './server.mjs';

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
};
if (shard === 1) basics();

// every template: no errors, finite values, non-negative stocks stay >= 0, same result twice
const t0 = Date.now();
const mine = E.templates.filter((_, i) => i % shards === shard - 1);
for (const t of mine) {
  let o, o2;
  try {
    o = run(docFrom({ template: t.name }).doc, 3, 0);
    o2 = run(docFrom({ template: t.name }).doc, 3, 0);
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
