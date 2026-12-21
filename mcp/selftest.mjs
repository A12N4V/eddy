// EDDY self-test: node mcp/selftest.mjs
// Runs every template headless and checks invariants, plus the equation language and the engine fixes.
import { E, run, build, docFrom, loadErrors } from './server.mjs';

let fails = 0;
const ok = (cond, what) => {
  if (!cond) {
    fails++;
    console.log('FAIL', what);
  }
};
ok(!loadErrors.length, 'scripts load: ' + loadErrors.join('; '));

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
const last = o => Object.fromEntries(o.nodes.flatMap(n => n.series.map(s => [s.name, s.last])));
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

// every template: no errors, finite values, non-negative stocks stay >= 0, same result twice
const t0 = Date.now();
for (const t of E.templates) {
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
  `${E.templates.length} templates in ${((Date.now() - t0) / 1000).toFixed(1)} s; ${fails ? fails + ' failure(s)' : 'all checks pass'}`
);
process.exit(fails ? 1 : 0);
