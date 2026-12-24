// EDDY templates: control loops, management cybernetics (Beer), organisations and teams, politics, climate.
'use strict';
(() => {
  const T = E.templates,
    add = (group, name, note, build) => T.push({ group, name, note, build, play: true });
  const vp = (doc, id, v) => {
    doc.nodes.find(q => q.id === id).vp = v;
    return id;
  };
  const note = (N, x, y, text, w = 420, h = 96) => N('note', x, y, { text }, w, h);

  // ================= CONTROL =================
  add('CONTROL', 'Thermostat: relay vs PID', 'bang-bang cycling vs smooth regulation', () => {
    const { doc, N, L, F } = E.tplB();
    const out = N('source', 40, 40, { name: 'T_out', wave: 'sine', amp: 4, offset: 8, period: 30 });
    // room A: on/off thermostat with hysteresis
    const A = N('stock', 390, 60, { name: 'roomA', init: '12', nonneg: false, unit: '°C' });
    const hA = F(240, 72, 'heatA', '6 * heaterA', '', A),
      lA = F(560, 72, 'lossA', '(roomA - T_out) / 4', A, '');
    const ry = N('relay', 390, 170, { name: 'heaterA', onBelow: 19, offAbove: 21, onVal: 1, offVal: 0 });
    L(A, ry, '+');
    L(ry, hA, '+');
    L(out, lA, '-');
    N('symbol', 610, 170, { kind: 'balancing loop B', caption: 'relay loop' }, 100, 90);
    // room B: PID on the error from a setpoint
    const goal = N('source', 40, 330, { name: 'goal', wave: 'const', amp: 20, offset: 0 });
    const B = N('stock', 390, 330, { name: 'roomB', init: '12', nonneg: false, unit: '°C' });
    const hB = F(240, 342, 'heatB', '6 * u', '', B),
      lB = F(560, 342, 'lossB', '(roomB - T_out) / 4', B, '');
    const e = N('sum', 40, 450, { name: 'err' }),
      pid = N('pid', 330, 450, { name: 'u', Kp: 0.6, Ki: 0.15, Kd: 0, lo: 0, hi: 1 });
    L(goal, e, '+');
    L(B, e, '-');
    L(e, pid, '+');
    L(pid, hB, '+');
    L(out, lB, '-');
    N('symbol', 560, 450, { kind: 'balancing loop B', caption: 'PID loop' }, 100, 90);
    const p1 = vp(doc, N('plot', 770, 40, { legend: true }, 360, 220), { title: 'Room temperature', yl: '°C' });
    L(A, p1);
    L(B, p1);
    L(out, p1);
    const p2 = vp(doc, N('plot', 770, 290, { legend: true }, 360, 180), { title: 'Heater power (0 to 1)' });
    L(ry, p2);
    L(pid, p2);
    note(
      N,
      770,
      500,
      '# TWO WAYS TO HOLD 20 °C\nRoom A: a relay turns full heat on below 19 and off above 21. Room B: a PID adjusts the heater and settles.\nTry: Ki = 0 (steady error), or a narrower relay band (faster switching).',
      360,
      120
    );
    doc.sim.dt = 0.05;
    doc.sim.speed = 2;
    return doc;
  });
  add('CONTROL', 'PID loop with dead time', 'block diagram: overshoot and the stability margin', () => {
    const { doc, N, L } = E.tplB();
    const r = N('source', 40, 60, { name: 'r', wave: 'square', amp: 1, offset: 0, period: 24 });
    const e = N('sum', 260, 60, { name: 'e' }),
      c = N('pid', 470, 50, { name: 'u', Kp: 1.2, Ki: 0.4, Kd: 0.2, lo: -5, hi: 5 });
    const d = N('source', 470, 230, { name: 'd', wave: 'step', amp: -0.4, t0: 30 }),
      s = N('sum', 700, 60, { name: 'drive' });
    const dt = N('deadtime', 700, 230, { name: 'late', D: 0.6 }),
      y = N('lag', 470, 400, { name: 'y', K: 1, tau: 2 });
    L(r, e, '+');
    L(e, c, '+');
    L(c, s, '+');
    L(d, s, '+');
    L(s, dt, '+');
    L(dt, y, '+');
    L(y, e, '-');
    N('symbol', 260, 230, { kind: 'balancing loop B', caption: 'negative feedback' }, 110, 100);
    const p = vp(doc, N('plot', 720, 400, { legend: true, window: 40 }, 360, 220), {
      title: 'Setpoint r, output y, action u'
    });
    L(r, p);
    L(y, p);
    L(c, p);
    note(
      N,
      40,
      400,
      '# BLOCK DIAGRAM\nr → Σ → PID → Σ(+ disturbance d) → dead time → lag → y, and y returns to the first Σ with a − sign.\nRaise D or Kp until y rings, then oscillates. Set Kd = 0: more overshoot.',
      400,
      140
    );
    return doc;
  });

  // ================= CYBERNETICS =================
  add('CYBERNETICS', 'Ashby homeostat', 'ultrastability: random search for a stable configuration', () => {
    const { doc, N, L } = E.tplB();
    const h = N('homeostat', 40, 40, {}, 420, 260);
    const p = vp(doc, N('plot', 500, 40, { legend: true, window: 30, vars: 'x1, x2, x3, x4' }, 380, 200), {
      title: 'Needle positions'
    });
    L(h, p);
    const p2 = vp(doc, N('plot', 500, 260, { window: 0, vars: 'steps' }, 380, 140), {
      title: 'Uniselector steps (cumulative)'
    });
    L(h, p2);
    note(
      N,
      40,
      330,
      '# ASHBY’S HOMEOSTAT (1948)\nA needle at its limit makes that unit step to random new weights. The steps stop once the whole is stable.\nDISTURB: it recovers without stepping. REVERSE UNIT 1: it must search again.',
      420,
      130
    );
    return doc;
  });
  add(
    'CYBERNETICS',
    'Viable System Model (Beer)',
    'S1 to S5 as a running model: coordination, control, intelligence, policy, alarm',
    () => {
      const { doc, N, L, F } = E.tplB();
      // environment
      const sh = N('noise', 40, 40, { name: 'shock', kind: 'pink', sd: 0.8, tau: 2 });
      const dm = N('var', 40, 150, { name: 'demand', eq: '10 + 5 * step(t, 25) + 2 * sin(2 * PI * t / 12) + shock' });
      // S1: two operational units, each chasing half the demand from the shared capacity
      const oA = N('stock', 330, 300, { name: 'unitA', init: '8' }),
        oB = N('stock', 330, 440, { name: 'unitB', init: '1' });
      const aA = F(170, 312, 'adjA', '(min(demand / 2, capacity - seenB) - unitA) / 1.2', '', oA);
      const aB = F(170, 452, 'adjB', '(min(demand / 2, capacity - seenA) - unitB) / 0.5', '', oB);
      // S2: coordination is how quickly each unit learns what the other is using
      const s2 = N('param', 560, 380, { name: 'coord', value: 0, min: 0, max: 1 });
      const sA = N('delay', 560, 290, {
        name: 'seenA',
        input: 'unitA',
        time: '0.2 + 3 * (1 - coord)',
        kind: 'pipeline'
      });
      const sB = N('delay', 560, 470, {
        name: 'seenB',
        input: 'unitB',
        time: '0.2 + 3 * (1 - coord)',
        kind: 'pipeline'
      });
      L(oA, sA);
      L(oB, sB);
      L(s2, sA, '-');
      L(s2, sB, '-');
      L(sA, aB, '-');
      L(sB, aA, '-');
      L(dm, aA);
      L(dm, aB);
      const sv = N('var', 330, 570, { name: 'served', eq: 'unitA + unitB' }),
        gp = N('var', 560, 570, { name: 'gap', eq: 'demand - served' });
      L(oA, sv);
      L(oB, sv);
      L(sv, gp, '-');
      L(dm, gp);
      // algedonic signal: an alarm from S1 straight to S5 when the gap is large
      const al = N('relay', 800, 560, { name: 'alarm', onBelow: -2, offAbove: -0.5, onVal: 1, offVal: 0 });
      L(gp, al, '-');
      // S4 intelligence: watches the environment and extrapolates its trend
      const sc = N('param', 300, 40, { name: 'scan', value: 4, min: 0.5, max: 12 });
      const fc = N('delay', 300, 150, { name: 'forecast', input: 'demand', time: 'scan', kind: 'smooth1' });
      const ol = N('var', 520, 150, { name: 'outlook', eq: 'forecast + 6 * (demand - forecast) / scan' });
      L(dm, fc);
      L(sc, fc);
      L(fc, ol);
      L(dm, ol);
      // S5 policy: balance between S3 (inside and now) and S4 (outside and then); the alarm overrides
      const bal = N('param', 760, 40, { name: 'balance', value: 0.6, min: 0, max: 1 });
      const tg = N('var', 760, 150, { name: 'target', eq: '(1 - balance) * served + balance * outlook + 4 * alarm' });
      L(bal, tg);
      L(ol, tg);
      L(sv, tg);
      L(al, tg);
      // S3 control: invests in capacity toward the target
      const cp = N('stock', 800, 300, { name: 'capacity', init: '12' });
      const inv = F(640, 212, 'invest', '(target - capacity) / adjust', '', cp);
      const adj = N('param', 1000, 212, { name: 'adjust', value: 3, min: 0.5, max: 10 });
      L(tg, inv);
      L(adj, inv, '-');
      L(cp, aA);
      L(cp, aB);
      // notation
      N('symbol', 192, 40, { kind: 'variety attenuator', caption: 'S4 filters the environment' }, 104, 100);
      N('symbol', 1000, 300, { kind: 'variety amplifier', caption: 'S3 resources → S1' }, 120, 100);
      N('symbol', 1000, 540, { kind: 'algedonic signal', caption: 'S1 → S5 alarm' }, 120, 100);
      note(N, 16, 300, '# S1 OPERATIONS\nTwo units each serve half of demand from shared capacity.', 120, 110);
      note(
        N,
        560,
        640,
        '# S2 COORDINATION\ncoord = 0: units see each other late and fight over capacity (watch unitA and unitB oscillate). coord = 1: they settle.',
        230,
        90
      );
      note(
        N,
        40,
        640,
        '# S3 / S4 / S5\nS3 invests toward the target. S4 forecasts demand. S5 sets the balance (0 is all S3, 1 is all S4). The ALARM skips the hierarchy when the gap is large.',
        300,
        110
      );
      const p1 = vp(doc, N('plot', 1160, 40, { legend: true }, 380, 220), { title: 'Demand, served, capacity' });
      L(dm, p1);
      L(sv, p1);
      L(cp, p1);
      const p2 = vp(doc, N('plot', 1160, 290, { legend: true, window: 40 }, 380, 180), {
        title: 'S1 units (S2 damps this)'
      });
      L(oA, p2);
      L(oB, p2);
      const p3 = vp(doc, N('plot', 1160, 500, { legend: true }, 380, 160), { title: 'Gap and algedonic alarm' });
      L(gp, p3);
      L(al, p3);
      doc.sim.dt = 0.05;
      doc.sim.speed = 2;
      return doc;
    }
  );

  // ================= MANAGEMENT & TEAMS =================
  add('MANAGEMENT', 'Beer distribution game', 'bullwhip: order swings grow up the supply chain', () => {
    const { doc, N, L, F } = E.tplB();
    const dm = N('var', 40, 60, { name: 'demand', eq: '4 + 4 * step(t, 5)' });
    const tg = N('param', 40, 180, { name: 'target', value: 12, min: 0, max: 40 }),
      ad = N('param', 40, 280, { name: 'adj', value: 2, min: 0.5, max: 10 });
    const tier = (x, nm, inEq, out, orderIn, Oname) => {
      const S = N('stock', x, 160, { name: nm, init: '12' });
      const rec = F(x - 150, 172, 'rec_' + nm, inEq, '', S),
        sh = F(x + 170, 172, 'ship_' + nm, `min(${nm}, ${orderIn})`, S, '');
      const ex = N('delay', x, 300, { name: 'exp_' + nm, input: orderIn, time: '2', kind: 'smooth1' });
      const od = N('var', x, 400, { name: Oname, eq: `max(0, exp_${nm} + (target - ${nm}) / adj)` });
      L(S, od, '-');
      L(ex, od);
      L(S, sh);
      return { S, rec, sh, od };
    };
    const R_ = tier(370, 'retail', 'shipW_d', null, 'demand', 'order_R');
    const oRd = N('delay', 370, 500, { name: 'ordR_d', input: 'order_R', time: '1', kind: 'pipeline' });
    const W_ = tier(840, 'whole', 'shipF_d', null, 'ordR_d', 'order_W');
    const oWd = N('delay', 840, 500, { name: 'ordW_d', input: 'order_W', time: '1', kind: 'pipeline' });
    const F_ = tier(1310, 'factory', 'prod_d', null, 'ordW_d', 'order_F');
    const sW = N('delay', 605, 40, { name: 'shipW_d', input: 'ship_whole', time: '2', kind: 'pipeline' });
    const sF = N('delay', 1075, 40, { name: 'shipF_d', input: 'ship_factory', time: '2', kind: 'pipeline' });
    const pd = N('delay', 1490, 500, { name: 'prod_d', input: 'order_F', time: '3', kind: 'pipeline' });
    L(R_.od, oRd);
    L(oRd, W_.sh);
    L(W_.od, oWd);
    L(oWd, F_.sh);
    L(F_.od, pd);
    L(pd, F_.rec);
    L(W_.sh, sW);
    L(sW, R_.rec);
    L(F_.sh, sF);
    L(sF, W_.rec);
    L(dm, R_.sh);
    const p1 = vp(doc, N('plot', 1700, 40, { legend: true }, 380, 220), {
      title: 'Orders: the bullwhip',
      yl: 'units / week'
    });
    L(dm, p1);
    L(R_.od, p1);
    L(W_.od, p1);
    L(F_.od, p1);
    const p2 = vp(doc, N('plot', 1700, 290, { legend: true }, 380, 220), { title: 'Inventories' });
    L(R_.S, p2);
    L(W_.S, p2);
    L(F_.S, p2);
    note(
      N,
      1700,
      540,
      '# BEER GAME (Sterman 1989)\nDemand steps from 4 to 8 once. Each tier corrects its inventory but ignores what is already on order, so every tier over-orders.\nTry: adj = 6 (patient correction) damps the bullwhip.',
      380,
      130
    );
    doc.sim.dt = 0.05;
    doc.sim.T = 60;
    doc.sim.speed = 2;
    return doc;
  });
  add('MANAGEMENT', 'Brooks’ law', 'adding people to a late project makes it later', () => {
    const { doc, N, L, F } = E.tplB();
    const rem = N('stock', 350, 60, { name: 'remaining', init: '600', unit: 'tasks' }),
      dn = N('stock', 670, 60, { name: 'done', init: '0' });
    const wk = F(520, 72, 'work', 'min(remaining, max(0, output))', rem, dn);
    const vet = N('stock', 350, 260, { name: 'veterans', init: '10' }),
      rk = N('stock', 40, 260, { name: 'rookies', init: '0' });
    const hire = F(40, 160, 'hire', 'hires * pulse(t, hire_at, 1)', '', rk);
    const asm = F(210, 272, 'assimilate', 'rookies / ramp_up', rk, vet);
    const hs = N('param', 40, 40, { name: 'hires', value: 10, min: 0, max: 30 }),
      ha = N('param', 190, 40, { name: 'hire_at', value: 20, min: 0, max: 60 }),
      ru = N('param', 40, 380, { name: 'ramp_up', value: 8, min: 1, max: 20 });
    const n = N('var', 590, 260, { name: 'team', eq: 'veterans + rookies' });
    const ov = N('var', 590, 360, { name: 'overhead', eq: 'min(0.7, 0.012 * (team - 1))' });
    const op = N('var', 590, 160, {
      name: 'output',
      eq: '(veterans + 0.2 * rookies - 0.25 * rookies) * (1 - overhead)'
    });
    L(hs, hire);
    L(ha, hire);
    L(ru, asm, '-');
    L(vet, n);
    L(rk, n);
    L(n, ov);
    L(ov, op, '-');
    L(vet, op);
    L(rk, op, '-');
    L(op, wk);
    L(rem, wk);
    const p1 = vp(doc, N('plot', 850, 40, { legend: true }, 360, 200), {
      title: 'Work remaining and done',
      yl: 'tasks'
    });
    L(rem, p1);
    L(dn, p1);
    const p2 = vp(doc, N('plot', 850, 270, { legend: true }, 360, 180), { title: 'Team and output' });
    L(op, p2);
    L(vet, p2);
    L(rk, p2);
    note(
      N,
      40,
      470,
      '# BROOKS’ LAW (1975)\nEach rookie takes a quarter of a veteran’s time, and overhead grows with team size. Hiring 10 at week 20 cuts output first and pays off only if enough work is left.\nTry: hires = 0 vs 10; hire_at = 5 vs 40.',
      460,
      110
    );
    doc.sim.dt = 0.05;
    doc.sim.T = 80;
    doc.sim.speed = 3;
    return doc;
  });
  add('MANAGEMENT', 'Agent team pipeline', 'planner, workers, reviewer: rework loop and the review bottleneck', () => {
    const { doc, N, L, F } = E.tplB();
    const bl = N('stock', 40, 60, { name: 'backlog', init: '200', unit: 'tasks' }),
      td = N('stock', 330, 60, { name: 'todo', init: '0' });
    const ip = N('stock', 620, 60, { name: 'in_review', init: '0' }),
      dn = N('stock', 910, 60, { name: 'shipped', init: '0' });
    const plan = F(200, 72, 'plan', 'min(backlog, plan_rate)', bl, td);
    const work = F(490, 72, 'build', 'min(todo, workers * speed * (1 - 0.04 * (workers - 1)))', td, ip);
    const rev = F(780, 72, 'approve', 'min(in_review, review_cap) * (1 - rework_frac)', ip, dn);
    const rw = F(490, 220, 'rework', 'min(in_review, review_cap) * rework_frac', ip, td);
    const q = N('var', 780, 220, {
      name: 'rework_frac',
      eq: 'clamp(base_err + 0.02 * max(0, todo / max(1, workers) - 4), 0, 0.9)'
    });
    const w = N('param', 330, 320, { name: 'workers', value: 6, min: 1, max: 20 }),
      sp = N('param', 490, 320, { name: 'speed', value: 1, min: 0.2, max: 3 });
    const pr = N('param', 40, 220, { name: 'plan_rate', value: 4, min: 1, max: 30 }),
      rc = N('param', 910, 220, { name: 'review_cap', value: 5, min: 1, max: 20 }),
      be = N('param', 650, 320, { name: 'base_err', value: 0.15, min: 0, max: 0.6 });
    L(pr, plan);
    L(w, work);
    L(sp, work);
    L(rc, rev);
    L(rc, rw);
    L(q, rev, '-');
    L(q, rw);
    L(be, q);
    L(td, q);
    L(w, q, '-');
    N('symbol', 620, 200, { kind: 'reinforcing loop R', caption: 'rework', dir: 'anticlockwise' }, 110, 100);
    const thr = N('var', 910, 320, { name: 'throughput', eq: 'approve' });
    L(rev, thr);
    const p1 = vp(doc, N('plot', 1100, 40, { legend: true }, 380, 220), { title: 'Where the work sits', yl: 'tasks' });
    L(td, p1);
    L(ip, p1);
    L(dn, p1);
    const p2 = vp(doc, N('plot', 1100, 290, { legend: true }, 380, 170), { title: 'Throughput and error rate' });
    L(thr, p2);
    L(q, p2);
    note(
      N,
      40,
      430,
      '# AGENTIC TEAM AS A PIPELINE\nOne reviewer approves work or sends it back. Each extra worker costs 4% in coordination; long queues add errors.\nTry: plan_rate 4 → 8 (queues climb), workers 6 → 15 (shipped barely moves), review_cap 5 → 10.',
      520,
      120
    );
    doc.sim.dt = 0.05;
    doc.sim.T = 80;
    doc.sim.speed = 3;
    return doc;
  });

  // ================= POLITICS & SOCIETY =================
  add('POLITICS', 'Richardson arms race', 'mutual fear vs fatigue: stable or runaway', () => {
    const { doc, N, L, F } = E.tplB();
    const X = N('stock', 280, 80, { name: 'armsA', init: '2' }),
      Y = N('stock', 280, 300, { name: 'armsB', init: '1' });
    const bx = F(80, 92, 'buildA', 'k * armsB - a * armsA + g', '', X),
      by = F(80, 312, 'buildB', 'l * armsA - b * armsB + h', '', Y);
    const k = N('param', 460, 40, { name: 'k', value: 0.8, min: 0, max: 2 }),
      l = N('param', 460, 140, { name: 'l', value: 0.8, min: 0, max: 2 });
    const a = N('param', 460, 240, { name: 'a', value: 1, min: 0, max: 2 }),
      b = N('param', 460, 340, { name: 'b', value: 1, min: 0, max: 2 });
    const g = N('param', 40, 180, { name: 'g', value: 1, min: -2, max: 3 }),
      hh = N('param', 40, 400, { name: 'h', value: 1, min: -2, max: 3 });
    L(Y, bx, '+');
    L(X, by, '+');
    L(k, bx);
    L(l, by);
    L(a, bx, '-');
    L(b, by, '-');
    L(g, bx);
    L(hh, by);
    L(X, bx, '-', { bend: -0.3 });
    L(Y, by, '-', { bend: -0.3 });
    N('symbol', 190, 200, { kind: 'reinforcing loop R', caption: 'mutual fear' }, 110, 90);
    const p = vp(doc, N('plot', 640, 40, { legend: true }, 340, 200), { title: 'Arms stocks' });
    L(X, p);
    L(Y, p);
    const ph = vp(
      doc,
      N('phase', 640, 260, { xv: 'armsA', yv: 'armsB', field: false, nullclines: false, fixed: false }, 340, 260),
      { title: 'A vs B' }
    );
    L(X, ph);
    L(Y, ph);
    note(
      N,
      40,
      500,
      '# RICHARDSON (1935)\nFear of the other (k, l), own burden (a, b), grievances (g, h). Stable when a·b > k·l.\nRaise k and l and the race runs away; make g, h negative (goodwill) and both disarm.',
      560,
      100
    );
    doc.sim.dt = 0.05;
    doc.sim.T = 40;
    return doc;
  });
  add('POLITICS', 'Polarisation: bounded confidence', 'consensus, camps and media pull', () => {
    const { doc, N, L } = E.tplB();
    const o = N('opinion', 40, 40, { eps: 0.15 }, 440, 260);
    const p = vp(doc, N('plot', 520, 40, { legend: true, vars: 'clusters, spread' }, 340, 200), {
      title: 'Camps and spread'
    });
    L(o, p);
    const hg = vp(doc, N('hist', 520, 260, { bins: 30, scale: 'linear' }, 340, 180), {
      title: 'Opinions now',
      xl: 'opinion',
      yl: 'people'
    });
    L(o, hg);
    note(
      N,
      40,
      330,
      '# BOUNDED CONFIDENCE (Deffuant 2000)\nPeople only listen to opinions within ε of their own. ε = 0.5: one consensus. ε = 0.15: about three camps. ε = 0.08: fragmentation.\nAdd 5% stubborn extremists and the centre is pulled apart.',
      440,
      120
    );
    return doc;
  });

  // ================= CLIMATE & EARTH =================
  add('CLIMATE', 'Daisyworld', 'life regulates planetary temperature as the sun brightens', () => {
    const { doc, N, L, F } = E.tplB();
    const lum = N('var', 40, 40, { name: 'lum', eq: '0.6 + 0.009 * t' });
    const life = N('param', 40, 140, { name: 'life', value: 1, min: 0, max: 1 });
    const W = N('stock', 320, 260, { name: 'white', init: '0.1' }),
      Bk = N('stock', 320, 420, { name: 'black', init: '0.1' });
    const bare = N('var', 560, 340, { name: 'bare', eq: 'max(0, 1 - white - black)' });
    const alb = N('var', 560, 160, {
      name: 'albedo',
      eq: 'life > 0.5 ? bare * 0.5 + white * 0.75 + black * 0.25 : 0.5'
    });
    const Tp = N('var', 320, 60, {
      name: 'T_planet',
      eq: 'pow(917 * lum * (1 - albedo) / 5.67e-8, 0.25) - 273',
      unit: '°C'
    });
    const Tw = N('var', 800, 260, { name: 'T_white', eq: 'T_planet + 20 * (albedo - 0.75)' }),
      Tb = N('var', 800, 420, { name: 'T_black', eq: 'T_planet + 20 * (albedo - 0.25)' });
    const gw = F(
      120,
      272,
      'grow_w',
      'life * (white * (bare * max(0, 1 - 0.003265 * (22.5 - T_white) ^ 2) - 0.3) + 0.001)',
      '',
      W
    );
    const gb = F(
      120,
      432,
      'grow_b',
      'life * (black * (bare * max(0, 1 - 0.003265 * (22.5 - T_black) ^ 2) - 0.3) + 0.001)',
      '',
      Bk
    );
    L(lum, Tp);
    L(alb, Tp, '-');
    L(W, alb);
    L(Bk, alb, '-');
    L(W, bare, '-');
    L(Bk, bare, '-');
    L(bare, alb);
    L(Tp, Tw);
    L(Tp, Tb);
    L(alb, Tw);
    L(alb, Tb);
    L(Tw, gw);
    L(Tb, gb);
    L(bare, gw);
    L(bare, gb);
    L(life, alb);
    N('symbol', 560, 40, { kind: 'balancing loop B', caption: 'temperature regulation' }, 120, 100);
    const p1 = vp(doc, N('plot', 1000, 40, { legend: true }, 360, 200), {
      title: 'Planet temperature',
      xl: 'time (sun brightens →)',
      yl: '°C'
    });
    L(Tp, p1);
    const p2 = vp(doc, N('plot', 1000, 270, { legend: true }, 360, 200), { title: 'Daisy cover' });
    L(W, p2);
    L(Bk, p2);
    note(
      N,
      40,
      540,
      '# DAISYWORLD (Watson & Lovelock 1983)\nAs the sun brightens, black daisies (warming) give way to white (cooling). Together they hold T_planet near 22 °C, then collapse.\nTry: life = 0 and reset. Temperature just climbs.',
      520,
      120
    );
    doc.sim.dt = 0.05;
    doc.sim.T = 120;
    doc.sim.speed = 4;
    return doc;
  });
  add('CLIMATE', 'Ice–albedo tipping point', 'energy balance with two climates and hysteresis', () => {
    const { doc, N, L, F } = E.tplB();
    const Tk = N('stock', 320, 120, { name: 'T', init: '288', unit: 'K' });
    const Q = N('param', 40, 40, { name: 'Q', value: 342, min: 250, max: 420 }),
      C = N('param', 640, 300, { name: 'C', value: 8, min: 1, max: 40 });
    const em = N('param', 640, 40, { name: 'eps', value: 0.61, min: 0.4, max: 0.9 });
    const al = N('var', 320, 300, { name: 'albedo', eq: '0.3 + 0.35 * (1 - tanh((T - 265) / 8)) / 2' });
    const sun = F(120, 132, 'absorbed', 'Q * (1 - albedo) / C', '', Tk),
      ir = F(520, 132, 'emitted', 'eps * 5.67e-8 * T ^ 4 / C', Tk, '');
    const Tc = N('var', 40, 300, { name: 'T_celsius', eq: 'T - 273.15' });
    L(Q, sun);
    L(al, sun, '-');
    L(Tk, al, '-');
    L(Tk, ir);
    L(em, ir);
    L(C, sun, '-');
    L(C, ir, '-');
    L(Tk, Tc);
    N('symbol', 185, 220, { kind: 'reinforcing loop R', caption: 'colder → more ice' }, 120, 90);
    const p = vp(doc, N('plot', 840, 40, { legend: true }, 360, 220), { title: 'Global temperature', yl: '°C' });
    L(Tc, p);
    note(
      N,
      40,
      430,
      '# SNOWBALL EARTH\nCooling makes ice, and ice makes cooling. Two stable climates exist for the same sunlight.\nTry: drag Q to 290 (it tips to about −40 °C), then back to 342: still frozen. Thawing needs Q above about 385.',
      520,
      120
    );
    doc.sim.dt = 0.05;
    doc.sim.speed = 2;
    return doc;
  });

  // keep the blank canvas last
  const bi = T.findIndex(t => t.group === 'START');
  if (bi >= 0) T.push(T.splice(bi, 1)[0]);
})();
