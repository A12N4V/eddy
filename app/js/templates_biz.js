// EDDY templates: business models and case studies of real companies.
// Every model is stylised: the structure follows the published story, the parameters are illustrative, not fitted.
'use strict';
(() => {
  const T = E.templates;
  const add = (group, name, note, extra, build) =>
    T.push(Object.assign({ group, name, note, build, play: true }, extra));
  const vp = (doc, id, v) => {
    doc.nodes.find(q => q.id === id).vp = v;
    return id;
  };
  const note = (N, x, y, text, w = 440, h = 110) => N('note', x, y, { text }, w, h);
  const P = (N, x, y, name, value, min, max) => N('param', x, y, { name, value, min, max });

  // ================= BUSINESS =================
  add(
    'BUSINESS',
    'SaaS unit economics',
    'CAC, churn, LTV and the cash runway',
    {
      desc: 'Marketing buys customers, customers pay monthly, some leave. The base levels off at (marketing / CAC) / churn.',
      look: 'By default cash runs out first. Cut CAC to 1.0 or churn to 2% and the business survives.',
      facts: [
        'Steady customers = (marketing / CAC) / churn',
        'LTV = (ARPU − serving cost) / churn',
        'Common rule of thumb: LTV/CAC above 3, CAC payback under 12 months'
      ],
      source: 'David Skok, “SaaS Metrics 2.0” (forEntrepreneurs). Parameters illustrative, in k$ per month.'
    },
    () => {
      const { doc, N, L, F } = E.tplB();
      const C = N('stock', 300, 60, { name: 'customers', init: '100', unit: 'accounts' });
      const acq = F(130, 72, 'acquire', 'marketing / CAC', '', C),
        ch = F(500, 72, 'churned', 'customers * churn', C, '');
      const cash = N('stock', 300, 300, { name: 'cash', init: '2000', nonneg: false, unit: 'k$' });
      const rev = F(130, 312, 'revenue', 'customers * ARPU', '', cash),
        sp = F(500, 312, 'spend', 'marketing + customers * serve + fixed', cash, '');
      const mk = P(N, 40, 180, 'marketing', 30, 0, 120),
        cac = P(N, 180, 180, 'CAC', 1.5, 0.3, 4),
        ch0 = P(N, 520, 180, 'churn', 0.03, 0.005, 0.12);
      const ar = P(N, 40, 420, 'ARPU', 0.1, 0.02, 0.4),
        sv = P(N, 180, 420, 'serve', 0.02, 0, 0.1),
        fx = P(N, 520, 420, 'fixed', 40, 0, 120);
      L(mk, acq);
      L(cac, acq, '-');
      L(ch0, ch);
      L(C, ch, '+', { bend: -0.3 });
      L(C, rev);
      L(ar, rev);
      L(mk, sp);
      L(sv, sp);
      L(fx, sp);
      L(C, sp);
      const ltv = N('var', 700, 180, { name: 'LTV', eq: '(ARPU - serve) / churn', unit: 'k$' }),
        rt = N('var', 700, 260, { name: 'LTV_CAC', eq: 'LTV / CAC' });
      const pb = N('var', 700, 340, { name: 'payback', eq: 'CAC / max(1e-6, ARPU - serve)', unit: 'months' });
      const cost = N('var', 700, 420, { name: 'cost', eq: 'marketing + customers * serve + fixed', unit: 'k$/mo' });
      L(ar, ltv);
      L(sv, ltv);
      L(ch0, ltv, '-');
      L(ltv, rt);
      L(cac, rt, '-');
      L(cac, pb);
      L(ar, pb, '-');
      L(C, cost);
      N('symbol', 360, 150, { kind: 'balancing loop B', caption: 'churn caps growth' }, 110, 90);
      const p1 = vp(doc, N('plot', 900, 40, { legend: true }, 360, 190), { title: 'Customers', yl: 'accounts' });
      L(C, p1);
      const p2 = vp(doc, N('plot', 900, 250, { legend: true }, 360, 170), { title: 'Cash (runway)', yl: 'k$' });
      L(cash, p2);
      const p3 = vp(doc, N('plot', 900, 440, { legend: true }, 360, 170), {
        title: 'Revenue vs cost per month',
        yl: 'k$'
      });
      L(rev, p3);
      L(cost, p3);
      note(
        N,
        40,
        520,
        '# SAAS UNIT ECONOMICS\nd customers/dt = marketing/CAC − churn·customers\nd cash/dt = customers·ARPU − (marketing + customers·serve + fixed)\nThe base saturates at (marketing/CAC)/churn: retention, not spend, sets the ceiling.',
        560,
        110
      );
      doc.sim.dt = 0.1;
      doc.sim.T = 60;
      doc.sim.speed = 4;
      return doc;
    }
  );

  add(
    'BUSINESS',
    'Two-sided marketplace',
    'ride-hailing: critical mass, wait times and driver subsidies',
    {
      desc: 'Drivers cut waits, which keeps riders; riders raise earnings, which keep drivers. Below a critical mass both sides drain away.',
      look: 'Subsidy 0 collapses; about 1200 takes off. The phase plot shows both basins.',
      facts: [
        'wait ≈ 15 / √drivers minutes',
        'Driver earnings = trips × fare × keep / drivers + subsidy',
        'Network effects make the empty and the full network both stable'
      ],
      source:
        'Rochet and Tirole (2003), “Platform competition in two-sided markets”; Parker, Van Alstyne and Choudary, Platform Revolution (2016). Stylised, not Uber data.'
    },
    () => {
      const { doc, N, L, F } = E.tplB();
      const R = N('stock', 300, 60, { name: 'riders', init: '300' }),
        D = N('stock', 300, 330, { name: 'drivers', init: '30' });
      const rj = F(120, 72, 'rider_net', '0.8 * riders * (1 - riders / market) * (service - 0.6)', '', R);
      const dj = F(120, 342, 'driver_net', '0.15 * drivers * clamp(earn / reservation - 1, -1, 1)', '', D);
      const dem = N('var', 560, 40, { name: 'demand', eq: 'riders * freq' }),
        cap = N('var', 560, 300, { name: 'capacity', eq: 'drivers * shift' });
      const tr = N('var', 760, 170, { name: 'trips', eq: 'min(demand, capacity)' });
      const wt = N('var', 560, 170, { name: 'wait', eq: '15 / sqrt(max(drivers, 1))', unit: 'min' });
      const sv = N('var', 360, 190, { name: 'service', eq: 'trips / max(demand, 1) / (1 + wait / 5)' });
      const er = N('var', 560, 420, {
        name: 'earn',
        eq: 'trips * fare * keep / max(drivers, 1) + subsidy',
        unit: '$/mo'
      });
      const mkt = P(N, 40, 160, 'market', 20000, 1000, 50000),
        fq = P(N, 760, 40, 'freq', 4, 1, 10),
        sh = P(N, 760, 300, 'shift', 200, 50, 400);
      const fa = P(N, 760, 420, 'fare', 15, 5, 40),
        kp = P(N, 760, 500, 'keep', 0.75, 0.5, 0.95),
        rs = P(N, 40, 430, 'reservation', 1500, 500, 3000),
        sb = P(N, 300, 500, 'subsidy', 0, 0, 3000);
      L(R, dem);
      L(fq, dem);
      L(D, cap);
      L(sh, cap);
      L(dem, tr);
      L(cap, tr);
      L(D, wt, '-');
      L(tr, sv);
      L(dem, sv, '-');
      L(wt, sv, '-');
      L(sv, rj);
      L(mkt, rj);
      L(R, rj, '+', { bend: -0.3 });
      L(tr, er);
      L(fa, er);
      L(kp, er);
      L(sb, er);
      L(D, er, '-');
      L(er, dj);
      L(rs, dj, '-');
      L(D, dj, '+', { bend: 0.3 });
      N('symbol', 455, 245, { kind: 'reinforcing loop R', caption: 'network effect' }, 100, 80);
      const p1 = vp(doc, N('plot', 960, 40, { legend: true, logy: true }, 360, 200), {
        title: 'Riders and drivers',
        yl: 'people'
      });
      L(R, p1);
      L(D, p1);
      const ph = N(
        'phase',
        960,
        260,
        { xv: 'drivers', yv: 'riders', field: false, nullclines: false, fixed: false },
        300,
        260
      );
      L(D, ph);
      L(R, ph);
      const p2 = vp(doc, N('plot', 960, 540, { legend: true }, 360, 160), { title: 'Driver earnings and wait' });
      L(er, p2);
      L(wt, p2);
      note(
        N,
        40,
        580,
        '# CHICKEN AND EGG\nRiders stay if service > 0.6; drivers stay if earnings beat their reservation wage.\nEach side’s value depends on the size of the other: two stable states, empty and full.\nTry subsidy 0 vs 1200, or start with 100 drivers.',
        600,
        110
      );
      doc.sim.dt = 0.05;
      doc.sim.T = 80;
      doc.sim.speed = 3;
      return doc;
    }
  );

  // ================= CASE STUDIES =================
  add(
    'CASE STUDIES',
    'Netflix: price shock and content flywheel',
    'subscriptions, a 60% price rise, and content reinvestment',
    {
      desc: 'Revenue funds content and content brings subscribers. In July 2011 a 60% price rise hits, and customers slowly get used to it.',
      look: 'Dots are the record: growth, the Q3 2011 dip, recovery. Raise market to let the flywheel keep running.',
      facts: [
        'Q3 2011: about 800k US subscribers lost after the price split',
        'Content spending about $17B in 2024',
        '301.6M paid memberships at the end of 2024'
      ],
      source:
        'Netflix shareholder letters (Q3 2011, Q4 2024). Dots: reported US members, Q1 2011 to Q1 2012. Calibrated to them by grid search: market (80M), churn0 and price_sens; the rest is stylised.'
    },
    () => {
      const { doc, N, L, F } = E.tplB();
      const S = N('stock', 300, 60, { name: 'subs', init: '22', unit: 'M' }),
        Lb = N('stock', 300, 330, { name: 'library', init: '600', unit: '$M' });
      const Rp = N('stock', 820, 330, { name: 'ref_price', init: '10', unit: '$' });
      const su = F(
        120,
        72,
        'signups',
        '(market - subs) * (0.002 + 0.03 * appeal) * pow(ref_price / price, 1.5)',
        '',
        S
      );
      const cu = F(500, 72, 'cancels', 'subs * churn0 * (1 + price_sens * max(0, price / ref_price - 1))', S, '');
      const iv = F(120, 342, 'invest', 'content_share * revenue', '', Lb),
        st = F(500, 342, 'stale', 'library / 30', Lb, '');
      const ad = F(660, 342, 'get_used', '(price - ref_price) / 8', '', Rp);
      const pr = N('var', 660, 200, { name: 'price', eq: 'base_price + hike * step(t, hike_at)', unit: '$' });
      const ap = N('var', 300, 200, { name: 'appeal', eq: 'library / (library + 2000)' });
      const rv = N('var', 500, 200, { name: 'revenue', eq: 'subs * price', unit: '$M/mo' });
      const mk = P(N, 40, 180, 'market', 80, 30, 600),
        c0 = P(N, 660, 40, 'churn0', 0.008, 0.002, 0.05),
        ps = P(N, 860, 40, 'price_sens', 4, 0, 15),
        cs = P(N, 40, 440, 'content_share', 0.45, 0, 0.9);
      const bp = P(N, 860, 120, 'base_price', 10, 5, 20),
        hk = P(N, 860, 200, 'hike', 6, 0, 12),
        ha = P(N, 1000, 200, 'hike_at', 6, 0, 60);
      L(mk, su);
      L(ap, su);
      L(pr, su, '-');
      L(Rp, su);
      L(c0, cu);
      L(ps, cu);
      L(S, cu, '+', { bend: -0.3 });
      L(pr, cu);
      L(Rp, cu, '-');
      L(S, rv);
      L(pr, rv);
      L(rv, iv);
      L(cs, iv);
      L(Lb, st, '+', { bend: -0.3 });
      L(Lb, ap);
      L(bp, pr);
      L(hk, pr);
      L(ha, pr);
      L(pr, ad);
      L(Rp, ad, '-');
      N('symbol', 455, 255, { kind: 'reinforcing loop R', caption: 'content flywheel' }, 100, 80);
      const p1 = vp(
        doc,
        N(
          'plot',
          1160,
          40,
          { legend: true, obs: 'reported US members | 3:23.6, 6:24.6, 9:23.8, 12:24.4, 15:26.1' },
          360,
          190
        ),
        { title: 'Subscribers', yl: 'millions' }
      );
      L(S, p1);
      const p2 = vp(doc, N('plot', 1160, 250, { legend: true }, 360, 160), {
        title: 'Price vs what customers are used to',
        yl: '$'
      });
      L(pr, p2);
      L(Rp, p2);
      const p3 = vp(doc, N('plot', 1160, 430, { legend: true }, 360, 160), {
        title: 'Signups and cancels',
        yl: 'M / month'
      });
      L(su, p3);
      L(cu, p3);
      note(
        N,
        40,
        540,
        '# NETFLIX 2011 ONWARDS (STYLISED)\nChurn rises with price / ref_price; ref_price adapts over ~8 months.\nRevenue → content → appeal → signups → revenue (R).\nMonths on the clock; month 0 = January 2011.',
        600,
        110
      );
      doc.sim.dt = 0.1;
      doc.sim.T = 120;
      doc.sim.speed = 6;
      return doc;
    }
  );

  add(
    'CASE STUDIES',
    'Amazon flywheel',
    'selection, sellers, scale and lower prices',
    {
      desc: 'Two reinforcing loops share the customer base: sellers widen selection, and scale lowers prices (Bezos’s 2001 sketch).',
      look: 'A slow start, then take-off. Raise margin and the wheel slows.',
      facts: [
        'Flywheel sketch: 2001, after a session with Jim Collins',
        'Third-party sellers: about 60% of units sold by the 2020s',
        'Prime launched 2005 at $79 a year'
      ],
      source: 'Jim Collins, Turning the Flywheel (2019); Amazon shareholder letters. Units and parameters stylised.'
    },
    () => {
      const { doc, N, L, F } = E.tplB();
      const C = N('stock', 300, 60, { name: 'customers', init: '10', unit: 'M' }),
        S = N('stock', 300, 330, { name: 'sellers', init: '5', unit: 'k' });
      const V = N('stock', 820, 60, { name: 'scale', init: '1', unit: 'orders' });
      const cg = F(
        120,
        72,
        'cust_net',
        '0.6 * customers * (1 - customers / market) * experience - 0.1 * customers',
        '',
        C
      );
      const sg = F(
        120,
        342,
        'seller_net',
        '0.4 * sellers * (1 - sellers / 500) * customers / (customers + 50) - 0.05 * sellers',
        '',
        S
      );
      const og = F(660, 72, 'orders', 'customers * 3', '', V);
      const sel = N('var', 300, 200, { name: 'selection', eq: '20 + sellers' });
      const ux = N('var', 500, 200, { name: 'experience', eq: 'hill(selection, 40, 1) * 1.2 / price' });
      const uc = N('var', 820, 200, { name: 'unit_cost', eq: 'pow(scale, -learning)' });
      const pr = N('var', 660, 290, { name: 'price', eq: 'unit_cost * (1 + margin)' });
      const mk = P(N, 40, 180, 'market', 300, 50, 600),
        mg = P(N, 820, 400, 'margin', 0.2, 0, 1),
        le = P(N, 1000, 200, 'learning', 0.08, 0, 0.2);
      L(mk, cg);
      L(ux, cg);
      L(C, cg, '+', { bend: -0.3 });
      L(C, sg);
      L(S, sg, '+', { bend: 0.3 });
      L(S, sel);
      L(sel, ux);
      L(pr, ux, '-');
      L(C, og);
      L(V, uc, '-');
      L(le, uc, '-');
      L(uc, pr);
      L(mg, pr);
      N('symbol', 190, 200, { kind: 'reinforcing loop R', caption: 'R1 selection' }, 100, 80);
      N('symbol', 640, 140, { kind: 'reinforcing loop R', caption: 'R2 scale → price' }, 100, 80);
      const p1 = vp(doc, N('plot', 1160, 40, { legend: true }, 360, 200), { title: 'Customers and sellers' });
      L(C, p1);
      L(S, p1);
      const p2 = vp(doc, N('plot', 1160, 260, { legend: true }, 360, 170), { title: 'Price and experience' });
      L(pr, p2);
      L(ux, p2);
      note(
        N,
        40,
        460,
        '# THE FLYWHEEL\nR1: customers → sellers → selection → experience → customers\nR2: customers → orders → scale → unit cost → price → experience\nunit_cost = scale^(−learning): each doubling of volume trims cost a fixed share.',
        620,
        110
      );
      doc.sim.dt = 0.05;
      doc.sim.T = 80;
      doc.sim.speed = 3;
      return doc;
    }
  );

  add(
    'CASE STUDIES',
    'Tesla and Wright’s law',
    'learning curve, price cuts and reinvested profit',
    {
      desc: 'Each doubling of output cuts battery cost by 20%. Lower prices raise demand, and profit builds factories.',
      look: 'Dots are reported deliveries. The model gets the shape, not every year: about 2× high early, 40% low midway, 50% high at the end.',
      facts: [
        'Battery packs: about $1,400/kWh (2010) to $139/kWh (2023), BNEF, real terms',
        'Tesla deliveries: about 1.81M in 2023',
        'Wright (1936): aircraft cost fell about 20% per doubling'
      ],
      source:
        'T. P. Wright (1936), “Factors affecting the cost of airplanes”; BloombergNEF battery price survey (2023); Tesla quarterly reports. Dots: reported deliveries 2012–2023. Calibrated by grid search on a log scale: markup, capex and starting capacity; the 20% learning rate and reinvest share are not fitted.'
    },
    () => {
      const { doc, N, L, F } = E.tplB();
      const Cm = N('stock', 300, 60, { name: 'cumulative', init: '3', unit: 'k cars' }),
        K = N('stock', 300, 330, { name: 'capacity', init: '3', unit: 'k/yr' });
      const mk = F(120, 72, 'make', 'production', '', Cm);
      const bd = F(120, 342, 'build', 'reinvest * profit / capex * clamp((demand / capacity - 0.7) * 3, 0, 1)', '', K);
      const pk = N('var', 560, 60, {
        name: 'pack_cost',
        eq: '1400 * pow(cumulative / 3, -log2(1 / (1 - learning_rate)))',
        unit: '$/kWh'
      });
      const cc = N('var', 560, 160, { name: 'car_cost', eq: '25 + 75 * pack_cost / 1000', unit: 'k$' });
      const pr = N('var', 760, 160, { name: 'price', eq: 'car_cost * (1 + markup)', unit: 'k$' });
      const dm = N('var', 760, 260, { name: 'demand', eq: '4000 * pow(30 / price, 2.5)', unit: 'k/yr' });
      const pd = N('var', 560, 330, { name: 'production', eq: 'min(demand, capacity)', unit: 'k/yr' });
      const pf = N('var', 560, 430, { name: 'profit', eq: 'production * (price - car_cost)', unit: '$M/yr' });
      const lr = P(N, 760, 40, 'learning_rate', 0.2, 0, 0.35),
        mu = P(N, 960, 160, 'markup', 0.35, 0, 0.6),
        ri = P(N, 40, 440, 'reinvest', 0.8, 0, 1),
        cx = P(N, 300, 470, 'capex', 30, 10, 100);
      L(Cm, pk, '-');
      L(lr, pk, '-');
      L(pk, cc);
      L(cc, pr);
      L(mu, pr);
      L(pr, dm, '-');
      L(dm, pd);
      L(K, pd);
      L(pd, mk);
      L(pd, pf);
      L(pr, pf);
      L(cc, pf, '-');
      L(pf, bd);
      L(ri, bd);
      L(cx, bd, '-');
      L(dm, bd);
      L(K, bd, '-', { bend: 0.3 });
      N('symbol', 400, 200, { kind: 'reinforcing loop R', caption: 'learning' }, 100, 80);
      const p1 = vp(doc, N('plot', 1100, 40, { legend: true, logy: true }, 360, 190), {
        title: 'Cumulative cars (log)',
        yl: 'k cars'
      });
      L(Cm, p1);
      const p2 = vp(doc, N('plot', 1100, 250, { legend: true }, 360, 170), {
        title: 'Cost and price per car',
        yl: 'k$'
      });
      L(cc, p2);
      L(pr, p2);
      const p3 = vp(
        doc,
        N(
          'plot',
          1100,
          440,
          {
            legend: true,
            obs: 'reported deliveries | 0.5:2.65, 1.5:22.5, 2.5:31.7, 3.5:50.6, 4.5:76.2, 5.5:103, 6.5:245, 7.5:368, 8.5:500, 9.5:936, 10.5:1314, 11.5:1809'
          },
          360,
          170
        ),
        { title: 'Production, demand, capacity', yl: 'k/yr' }
      );
      L(pd, p3);
      L(dm, p3);
      L(K, p3);
      note(
        N,
        40,
        560,
        '# WRIGHT’S LAW\ncost(n) = c₀ · (n / n₀)^(−b),  b = log₂(1 / (1 − learning rate))\n20% learning → b ≈ 0.32. Years on the clock; year 0 ≈ 2012.',
        600,
        96
      );
      doc.sim.dt = 0.02;
      doc.sim.T = 20;
      doc.sim.speed = 1;
      return doc;
    }
  );

  add(
    'CASE STUDIES',
    'Kodak and the digital camera',
    'disruption: good-enough performance overtakes the incumbent',
    {
      desc: 'Digital starts far below film and improves along an S-curve. Customers switch once it is good enough, not once it is better.',
      look: 'Nothing for a decade, then a flip. Raise pivot from 0.1 to 0.6 and Kodak keeps most of its revenue.',
      facts: [
        'First digital camera prototype: Steve Sasson at Kodak, 1975',
        'Kodak revenue peaked near $16B in 1996',
        'Chapter 11 filing: January 2012'
      ],
      source:
        'Clayton Christensen, The Innovator’s Dilemma (1997); Lucas and Goh (2009), “Disruptive technology: How Kodak missed the digital photography revolution”. Model stylised; year 0 = 1990.'
    },
    () => {
      const { doc, N, L, F } = E.tplB();
      const Dp = N('stock', 300, 60, { name: 'digital_perf', init: '3', unit: 'index' }),
        Sh = N('stock', 300, 330, { name: 'digital_share', init: '0.002' });
      const im = F(120, 72, 'improve', 'pace * digital_perf * (1 - digital_perf / 100)', '', Dp);
      const ad = F(
        120,
        342,
        'adopt',
        '(0.002 + 0.9 * digital_share) * (1 - digital_share) * sigmoid((digital_perf - need) / 4)',
        '',
        Sh
      );
      const nd = N('var', 560, 160, { name: 'need', eq: '35 + 0.5 * t' }),
        fl = N('var', 560, 60, { name: 'film_perf', eq: '60' });
      const rv = N('var', 560, 330, {
        name: 'kodak_rev',
        eq: '16 * ((1 - digital_share) * 0.9 + digital_share * pivot * 0.6)',
        unit: '$B/yr'
      });
      const pc = P(N, 40, 180, 'pace', 0.32, 0.1, 0.6),
        pv = P(N, 760, 330, 'pivot', 0.1, 0, 1);
      L(pc, im);
      L(Dp, im, '+', { bend: -0.3 });
      L(Dp, ad);
      L(nd, ad, '-');
      L(Sh, ad, '+', { bend: 0.3 });
      L(Sh, rv, '-');
      L(pv, rv);
      const p1 = vp(doc, N('plot', 960, 40, { legend: true }, 360, 200), {
        title: 'Performance vs what customers need'
      });
      L(Dp, p1);
      L(fl, p1);
      L(nd, p1);
      const p2 = vp(doc, N('plot', 960, 260, { legend: true }, 360, 160), { title: 'Digital share of the market' });
      L(Sh, p2);
      const p3 = vp(doc, N('plot', 960, 440, { legend: true }, 360, 160), { title: 'Kodak revenue', yl: '$B/yr' });
      L(rv, p3);
      note(
        N,
        40,
        460,
        '# DISRUPTION\nSwitching is gated by sigmoid((digital_perf − need)/4): nothing happens until digital is good enough.\nFilm stays better on paper the whole time. The incumbent loses anyway.',
        620,
        96
      );
      doc.sim.dt = 0.02;
      doc.sim.T = 25;
      doc.sim.speed = 1;
      return doc;
    }
  );

  add(
    'CASE STUDIES',
    'SVB bank run (2023)',
    'uninsured deposits, fear contagion and fire sales',
    {
      desc: 'Fear spreads among uninsured depositors. The bank sells bonds at a loss to pay them, and paper losses become real.',
      look: 'Cash runs out near day 1.5, as in March 2023. Set guarantee_at to 1 and the run stalls.',
      facts: [
        'About $42B withdrawn on March 9, 2023, with about $100B more queued for March 10',
        'Roughly 94% of deposits uninsured at end of 2022',
        'Closed and handed to the FDIC on March 10, 2023'
      ],
      source:
        'Federal Reserve, Review of the Federal Reserve’s Supervision and Regulation of Silicon Valley Bank (April 2023); FDIC. Days on the clock; day 0 = March 8. Dots: $42B withdrawn March 9, $100B queued for March 10. Not fitted: fear contagion and haircut are set by hand.'
    },
    () => {
      const { doc, N, L, F } = E.tplB();
      const Dep = N('stock', 300, 60, { name: 'deposits', init: '175', unit: '$B' }),
        Lq = N('stock', 300, 330, { name: 'liquid', init: '40', nonneg: false, unit: '$B' });
      const Bd = N('stock', 820, 330, { name: 'bonds', init: '90', unit: '$B' }),
        Fr = N('stock', 820, 60, { name: 'fear', init: '0.02' });
      const Fl = N('stock', 1000, 200, { name: 'failed', init: '0' });
      const cl = F(1000, 120, 'closure', 'liquid < 0 ? (1 - failed) / dt : 0', '', Fl); // latches to 1 once liquid goes negative
      const wd = F(500, 72, 'withdraw', 'failed > 0.1 ? 0 : deposits * uninsured_now * fear', Dep, '');
      const pay = F(500, 342, 'payouts', 'withdraw', Lq, '');
      const sell = F(1000, 342, 'sell', 'liquid < 10 && failed < 0.1 ? min(bonds, fire_cap) : 0', Bd, '');
      const proc = F(120, 342, 'proceeds', 'sell * (1 - haircut)', '', Lq);
      const sp = F(
        660,
        72,
        'spread',
        'contagion * fear * (1 - fear) * (uninsured_now > 0.01 ? 1 : 0) - 2 * fear * (uninsured_now <= 0.01 ? 1 : 0)',
        '',
        Fr
      );
      const un = N('var', 560, 200, { name: 'uninsured_now', eq: 'uninsured * (1 - step(t, guarantee_at))' });
      const ui = P(N, 40, 180, 'uninsured', 0.94, 0, 1),
        ct = P(N, 820, 180, 'contagion', 3, 0, 8),
        ga = P(N, 560, 280, 'guarantee_at', 4, 0, 6);
      const fc = P(N, 1000, 440, 'fire_cap', 30, 0, 80),
        hc = P(N, 40, 440, 'haircut', 0.17, 0, 0.4);
      L(Dep, wd, '+', { bend: -0.3 });
      L(un, wd);
      L(Fr, wd);
      L(wd, pay);
      L(Lq, sell, '-');
      L(Bd, sell);
      L(fc, sell);
      L(sell, proc);
      L(hc, proc, '-');
      L(Lq, cl, '+');
      L(cl, wd, '-');
      L(Fl, sell, '-');
      L(ct, sp);
      L(Fr, sp, '+', { bend: 0.3 });
      L(un, sp);
      L(ui, un);
      L(ga, un, '-');
      N('symbol', 710, 160, { kind: 'reinforcing loop R', caption: 'panic' }, 90, 80);
      const p1 = vp(doc, N('plot', 1160, 40, { legend: true }, 360, 200), {
        title: 'Deposits and liquid assets',
        yl: '$B'
      });
      L(Dep, p1);
      L(Lq, p1);
      const p2 = vp(
        doc,
        N('plot', 1160, 260, { legend: true, obs: 'Mar 9 withdrawn, Mar 10 queued | 1.5:42, 2.5:100' }, 360, 160),
        { title: 'Withdrawals per day', yl: '$B/day' }
      );
      L(wd, p2);
      const p3 = vp(doc, N('plot', 1160, 440, { legend: true }, 360, 160), {
        title: 'Fear (share running) and failure (0 or 1)'
      });
      L(Fr, p3);
      L(Fl, p3);
      note(
        N,
        40,
        540,
        '# A RUN IS A LOOP\nwithdrawals = deposits · uninsured · fear;  fear grows logistically with contagion.\nWhen liquid < 10 the bank sells bonds at a haircut. liquid < 0 = failure: the bank closes and withdrawals stop.\nThe guarantee sets uninsured to 0 and fear decays.',
        620,
        110
      );
      doc.sim.dt = 0.005;
      doc.sim.T = 7;
      doc.sim.speed = 0.5;
      return doc;
    }
  );
})();
