// EDDY templates: models that mix kinds of parts (equation systems, queues, populations, stocks and flows),
// each with an answer known from theory to check against. The self-test checks them.
'use strict';
(() => {
  const T = E.templates;
  const add = (group, name, note, extra, build) => T.push({ group, name, note, build, play: true, ...extra });
  const text = (N, x, y, t, w = 400, h = 110) => N('note', x, y, { text: t }, w, h);
  const P = (N, x, y, name, value, min, max) => N('param', x, y, { name, value, min, max });
  const kit = sim => {
    const b = E.tplB();
    Object.assign(b.doc.sim, sim);
    b.V = (x, y, name, eq, unit = '') => b.N('var', x, y, { name, eq, unit });
    b.S = (x, y, name, eqs, params, init, w = 300, h = 200, o = {}) =>
      b.N('ode', x, y, { model: 'custom', name, eqs, params, init, ...o }, w, h);
    b.G = (x, y, title, yl, from, w = 380, h = 200, o = {}) => {
      const g = b.N('plot', x, y, { legend: true, ...o }, w, h);
      b.doc.nodes.find(q => q.id === g).vp = { title, yl };
      from.forEach(f => b.L(f, g));
      return g;
    };
    return b;
  };

  // ================= BUSINESS =================
  add(
    'BUSINESS',
    'Supply chain from one submodel',
    'four firms, one part, the bullwhip effect',
    {
      desc: 'Retailer, wholesaler, distributor and factory all run the same ordering rule, so the rule is built once, as the submodel “firm”, and used four times. Each copy takes the orders of the firm below it as its demand. A single step in customer demand then grows into a larger swing at each stage up the chain.',
      look: 'Compare the peaks in the orders graph: each firm up the chain orders more than the one below. Double-click a firm to open the submodel and raise adjust: all four calm down at once. Or select one firm and give only that copy a different lead.',
      facts: [
        'In the end every firm orders exactly what customers buy (8), and every stock is back at its target (20)',
        'Goods on order settle at demand × lead (Little’s law): 8 × 2 = 16',
        'The peak of orders rises at every step up the chain: the bullwhip effect'
      ],
      source:
        'Sterman (1989), Modeling managerial behavior; Lee, Padmanabhan & Whang (1997). Parameters illustrative, in weeks.'
    },
    () => {
      const { doc, N, L, V, G } = kit({ dt: 0.05, method: 'rk4', speed: 5, T: 100 });
      // the part: one firm
      const p = E.tplB(),
        X = (x, y, name, value, min, max) => P(p.N, x, y, name, value, min, max);
      const demand = X(40, 40, 'demand', 4, 0, 20),
        smooth = X(40, 330, 'smooth', 2, 0.5, 10),
        target = X(40, 410, 'target', 20, 0, 60),
        adjust = X(260, 410, 'adjust', 3, 1, 12),
        lead = X(480, 410, 'lead', 2, 0.5, 8);
      const seen = p.N('stock', 260, 280, { name: 'expected', init: '4' }),
        line = p.N('stock', 420, 120, { name: 'on_order', init: '8' }),
        inv = p.N('stock', 760, 120, { name: 'inventory', init: '20' });
      const learn = p.F(80, 240, 'learn', '(demand - expected)/smooth', '', seen),
        orders = p.F(240, 130, 'orders', 'max(0, expected + (target - inventory + expected*lead - on_order)/adjust)', '', line), // prettier-ignore
        arrive = p.F(600, 130, 'arrive', 'on_order/lead', line, inv),
        ship = p.F(940, 130, 'ship', 'demand', inv, '');
      p.L(demand, learn);
      p.L(smooth, learn, '-');
      p.L(seen, orders);
      p.L(target, orders);
      p.L(adjust, orders, '-');
      p.L(inv, orders, '-');
      p.L(line, orders, '-');
      p.L(lead, arrive, '-');
      p.L(demand, ship);
      doc.subs = { firm: { nodes: p.doc.nodes, links: p.doc.links } };
      // the chain: four copies
      const buy = V(40, 80, 'customers', '4 + 4*step(t, 5)');
      let below = buy,
        reads = 'customers';
      const firms = ['retailer', 'wholesaler', 'distributor', 'factory'].map((name, i) => {
        const n = N('sub', 240 + i * 280, 40, {
          name,
          of: 'firm',
          set: `demand = ${reads}`,
          show: 'inventory, orders'
        });
        L(below, n);
        below = n;
        reads = name + '_orders';
        return n;
      });
      const o = ['retailer', 'wholesaler', 'distributor', 'factory'].map((f, i) =>
        V(240 + i * 280, 230, f + '_orders_now', f + '_orders')
      );
      firms.forEach((f, i) => L(f, o[i]));
      G(240, 320, 'Orders', 'units a week', [buy, ...o], 520, 260);
      text(
        N,
        800,
        320,
        '# ONE PART, FOUR COPIES\nDouble-click a firm to open it.\nA change there reaches all four.\nA value set on a copy changes only that one.',
        380,
        120
      );
      return doc;
    }
  );
  add(
    'BUSINESS',
    'Contact centre staffing',
    'two linked queues, patience and cost',
    {
      desc: 'Calls arrive at random, wait for an agent, and one in five goes on to a specialist. Callers who wait too long hang up. Averages hide the problem: at 82% load the agents look fine, yet waits grow quickly with each agent you remove, because arrivals bunch up.',
      look: 'Take agents from 14 to 12: load rises a little, the 95th percentile wait a lot. Then give callers unlimited patience (clear that setting) and compare the average wait with the Erlang C formula.',
      facts: [
        'Offered work = calls × talk time = 12, so fewer than 12 agents can never keep up',
        'Without hang-ups the mean wait follows Erlang C: 0.72 min here, over a long run',
        'In a long run, number in system = arrival rate × time in system (Little’s law)'
      ],
      source: 'Gans, Koole & Mandelbaum (2003), Telephone call centers. Parameters illustrative, in minutes.'
    },
    () => {
      const { doc, N, L, V, G } = kit({ dt: 0.1, method: 'euler', speed: 15, T: 4000 });
      const calls = P(N, 40, 40, 'calls', 4, 0, 8),
        agents = P(N, 40, 120, 'agents', 14, 1, 24),
        talk = P(N, 40, 200, 'talk', 3, 0.5, 8);
      const a = N('queue', 260, 40, { name: 'desk', arrivals: 'calls', servers: 'agents', service: 'talk', patience: '6', onward: '0.2' }, 300, 190); // prettier-ignore
      const b = N('queue', 640, 40, { name: 'expert', arrivals: '0', servers: '8', service: '8' }, 300, 190);
      L(calls, a);
      L(agents, a, '-');
      L(talk, a);
      L(a, b);
      const cost = V(40, 300, 'cost_per_hour', '30*agents + 60*8', '$/h'),
        gone = V(640, 510, 'hang_ups', '100*desk_left/max(1, desk_arrived)', '%');
      L(agents, cost);
      L(a, gone);
      G(640, 270, 'In the system', 'calls', [a], 330, 210);
      G(1010, 270, 'Callers who hang up', '%', [gone], 330, 210);
      text(
        N,
        260,
        270,
        '# WHY 82% IS BUSY\nRemove agents one at a time and compare load with p95.\nLoad moves in a line; waits do not.',
        300,
        90
      );
      return doc;
    }
  );
  add(
    'BUSINESS',
    'Pricing a launch by word of mouth',
    'agents with their own willingness to pay',
    {
      desc: 'Six hundred people on a social network. They hear of the product from adverts or from friends who use it, buy if the price is below what it is worth to them, and sometimes stop. Each person’s willingness to pay is their own fixed number from 0 to 1, so the price decides who can ever buy, and the network decides how fast.',
      look: 'Move price: users settle near (1 − price) of everyone, so income peaks near a price of 0.5. Set ads to 0 at the start and the launch may never catch on.',
      facts: ['Largest possible share of users = 1 − price', 'Income ∝ price × (1 − price), highest at 0.5'],
      source: 'Rogers, Diffusion of Innovations; Bass (1969). Parameters illustrative.'
    },
    () => {
      const { doc, N, L, F, G } = kit({ dt: 0.05, speed: 4, T: 120 });
      const price = P(N, 40, 40, 'price', 0.4, 0, 1),
        ads = P(N, 40, 120, 'ads', 0.01, 0, 0.2);
      const p = N(
        'population',
        240,
        40,
        {
          name: 'market',
          rules: 'Unaware -> Aware : ads + talk*share(User)\nAware -> User : buy*(trait > price)\nUser -> Aware : quit',
          params: 'talk = 0.8 [0, 3]\nbuy = 0.5 [0, 2]\nquit = 0.02 [0, 0.5]',
          init: '',
          contact: 'small world',
          k: 8
        },
        330,
        290
      );
      L(price, p, '-');
      L(ads, p);
      const cash = N('stock', 760, 60, { name: 'income', init: '0', unit: 'k$' }),
        f = F(630, 72, 'sales', 'price * User', '', cash);
      L(p, f);
      L(price, f, '+', { bend: -0.3 });
      G(620, 160, 'Who knows, who buys', 'people', [p], 400, 200);
      G(620, 380, 'Income', 'k$', [cash], 400, 170);
      text(
        N,
        240,
        350,
        '# EACH PERSON IS DIFFERENT\ntrait is a number from 0 to 1 that each agent keeps.\nHere it is what the product is worth to them.',
        330,
        90
      );
      return doc;
    }
  );

  // ================= BIOLOGY and chemistry =================
  add(
    'BIOLOGY',
    'Epidemic by age, with hospitals',
    'arrays, a contact table and a policy loop',
    {
      desc: 'Children, adults and the old mix unequally: the table C says how many of each group a person meets per day. The equations are written once for all groups. The model around them counts hospital beds, and contacts fall when beds run short, so the epidemic and the policy push on each other.',
      look: 'Set response to 0 for the epidemic with no reaction, then raise it: the hospital peak halves, and more people are never infected. The old gain most, although the policy treats everyone alike.',
      facts: [
        'R₀ is the largest eigenvalue of β C / γ: with these values 2.85',
        'With response 0 the final sizes solve ln s_i = −(β/γ) Σ_j C_ij (1 − s_j)'
      ],
      source:
        'Diekmann, Heesterbeek & Britton, Mathematical Tools for Understanding Infectious Disease Dynamics. Parameters illustrative, in days.'
    },
    () => {
      const { doc, N, L, V, S, F, G } = kit({ dt: 0.1, speed: 8, T: 300 });
      const resp = P(N, 40, 40, 'response', 0.7, 0, 1),
        beds = P(N, 40, 120, 'beds', 30, 5, 200);
      const e = S(
        260,
        40,
        'epidemic',
        `i, j = 1..3
C = [8, 3, 0.5; 3, 6, 1; 0.5, 1, 2]
sick = [0.001, 0.01, 0.08]
cases[i] = (1 - cut)*beta*S[i]*sum(j, C[i,j]*I[j])
dS[i]/dt = -cases[i]
dI[i]/dt = cases[i] - gamma*I[i]
ill = 100000*sum(i, sick[i]*cases[i])/3
prevalence = 100*mean(I)`,
        'beta = 0.0554 [0, 0.2]\ngamma = 0.2 [0.05, 1]',
        'S = 1, I = 0.0001',
        330,
        240
      );
      const cut = V(40, 220, 'cut', 'response * hospital / (hospital + beds)');
      L(resp, cut);
      L(beds, cut, '-');
      L(cut, e, '-');
      const h = N('stock', 380, 340, { name: 'hospital', init: '0', unit: 'per 100k' });
      const inn = F(240, 352, 'admitted', 'ill / 8', '', h),
        out = F(560, 352, 'discharged', 'hospital / 10', h, '');
      L(e, inn);
      L(h, out);
      L(h, cut, '+', { delay: true, bend: 0.4 });
      G(700, 40, 'Infected, by group', 'share', [e], 400, 230);
      G(700, 300, 'In hospital', 'per 100k', [h], 400, 200);
      text(
        N,
        240,
        450,
        '# ONE LINE, THREE GROUPS\ndI[i]/dt covers every age group. The block reads cut from the model; the model reads ill from the block.',
        400,
        90
      );
      return doc;
    }
  );
  add(
    'BIOLOGY',
    'One epidemic, three kinds of model',
    'equations, well-mixed agents and a network',
    {
      desc: 'The same disease with the same rates, modelled three ways: as smooth stocks and flows, as 2000 individuals who meet anyone, and as 2000 individuals who meet only their few fixed contacts. The first two agree. The third does not: on a network the same contacts are used again and again, so spread slows and stops sooner.',
      look: 'Compare the peaks. Then change the network’s contact setting to scale free: hubs make it start much faster.',
      facts: [
        'Smooth model: R₀ = β k / γ = 2.4, final size 0.88',
        'Many agents, well mixed: the average is the smooth model'
      ],
      source: 'Keeling & Eames (2005), Networks and epidemic models.'
    },
    () => {
      const { doc, N, L, F, V, G } = kit({ dt: 0.1, speed: 4, T: 80 });
      const beta = P(N, 40, 40, 'beta', 0.08, 0, 0.3),
        gamma = P(N, 40, 120, 'gamma', 0.2, 0.02, 1);
      const S = N('stock', 220, 60, { name: 'healthy', init: '1980' }),
        I = N('stock', 560, 60, { name: 'infected', init: '20' }),
        R = N('stock', 900, 60, { name: 'recovered', init: '0' });
      const f = F(405, 72, 'catch_it', 'beta * 6 * healthy * infected / 2000', S, I),
        g = F(745, 72, 'recover', 'gamma * infected', I, R);
      L(S, f);
      L(I, f, '+', { bend: -0.35 });
      L(beta, f);
      L(I, g);
      L(gamma, g);
      const opt = contact => ({
        rules: 'S -> I : beta*near(I)\nI -> R : gamma',
        params: '',
        init: 'I = 20',
        N: 2000,
        k: 6,
        contact
      });
      const a = N('population', 40, 220, { name: 'mixed', ...opt('well mixed') }, 280, 260),
        b = N('population', 350, 220, { name: 'net', ...opt('small world') }, 280, 260);
      for (const q of [a, b]) {
        L(beta, q);
        L(gamma, q, '-');
      }
      const m = V(660, 440, 'agents_mixed', 'mixed_I'),
        n = V(860, 440, 'agents_network', 'net_I');
      L(a, m);
      L(b, n);
      G(660, 210, 'Infected people', 'people', [I, m, n], 420, 210);
      return doc;
    }
  );
  add(
    'BIOLOGY',
    'Fast and slow chemistry (Robertson)',
    'rates a billion times apart, stiff method',
    {
      desc: 'Three reactions whose rate constants run from 0.04 to 30 million. An ordinary solver must follow the fastest one and would need steps of about 0.0005 for ever, or it blows up. The stiff method takes steps suited to what still changes. Enzyme, combustion and atmospheric models all have this shape.',
      look: 'Switch the method (SIMULATION, in the inspector when nothing is selected) from stiff to rk4 and the run stops at once with an explanation.',
      facts: ['At t = 40: A = 0.7158, B = 9.186 × 10⁻⁶, C = 0.2842', 'A + B + C stays 1'],
      source: 'Robertson (1966); reference values from Hairer & Wanner, Solving ODEs II.'
    },
    () => {
      const { doc, N, L, S, V, G } = kit({ dt: 0.1, speed: 4, method: 'stiff', T: 40 });
      const s = S(40, 40, 'kinetics', 'dA/dt = -k1*A + k3*B*C\ndB/dt = k1*A - k3*B*C - k2*B^2\ndC/dt = k2*B^2', 'k1 = 0.04 [0, 0.1]\nk2 = 3e7 [0, 6e7]\nk3 = 1e4 [0, 2e4]', 'A = 1, B = 0, C = 0', 320, 190); // prettier-ignore
      const b = V(40, 260, 'B_times_10000', '10000 * B'),
        t = V(240, 260, 'total', 'A + B + C');
      L(s, b);
      L(s, t);
      G(420, 40, 'Slow parts', 'concentration', [s], 400, 200);
      G(420, 260, 'The fast one, × 10 000', '', [b], 400, 180);
      text(N, 40, 350, '# STIFF\nB settles in thousandths of a second, A takes hours.', 320, 70);
      return doc;
    }
  );

  add(
    'CONTROL',
    'Heating a house on a cold week',
    'a table of outdoor temperatures drives the model',
    {
      desc: 'A Data series block holds outdoor temperature every six hours and feeds it to the model by name. The house loses heat in proportion to the difference between inside and outside; a heater of limited power tries to hold the set point. Replace the table with your own CSV and the same model answers for your week.',
      look: 'On the coldest nights the heater reaches its limit and the house cools although the control is right: the plant is too small. Raise max_kw, or cut leak, and compare the energy used.',
      facts: [
        'Time constant = store / leak = 20 hours',
        'Power needed to hold T = leak × (T − outside)',
        'A proportional heater always settles a little below its set point'
      ],
      source: 'Newton’s law of cooling. The temperatures are made up for illustration.'
    },
    () => {
      const { doc, N, L, F, V, G } = kit({ dt: 0.1, speed: 8, T: 168, timeUnit: 'hour' });
      const D = N(
          'series',
          40,
          40,
          {
            name: 'weather',
            csv: 't, outside\n0, 4\n6, 1\n12, 6\n18, 3\n24, 0\n30, -4\n36, 2\n42, -2\n48, -6\n54, -10\n60, -4\n66, -9\n72, -12\n78, -15\n84, -8\n90, -11\n96, -9\n102, -12\n108, -3\n114, -5\n120, -4\n126, -6\n132, 2\n138, 0\n144, 1\n150, -1\n156, 6\n162, 4\n168, 3',
            start: 'time as written'
          },
          280,
          150
        ),
        set = P(N, 40, 230, 'set_point', 20, 10, 25),
        max = P(N, 40, 310, 'max_kw', 6, 0, 12),
        leak = P(N, 40, 390, 'leak', 0.2, 0.05, 0.5);
      const heat = V(240, 230, 'heater', 'max(0, min(max_kw, 3*(set_point - inside)))', 'kW'),
        T = N('stock', 560, 80, { name: 'inside', init: '18', unit: '°C', nonneg: false }),
        E1 = N('stock', 560, 320, { name: 'energy_used', init: '0', unit: 'kWh' }),
        f = F(405, 92, 'warming', '(heater - leak*(inside - outside)) / 4', '', T),
        use = F(405, 332, 'burning', 'heater', '', E1);
      L(D, f);
      L(T, f, '-');
      L(heat, f);
      L(leak, f, '-');
      L(T, heat, '-', { bend: 0.3 });
      L(set, heat);
      L(max, heat);
      L(heat, use);
      G(780, 40, 'Temperature', '°C', [T, D], 420, 210);
      G(780, 280, 'Heater power', 'kW', [heat], 420, 210);
      return doc;
    }
  );

  // ================= NEUROSCIENCE =================
  add(
    'NEUROSCIENCE',
    'Spiking neuron (integrate and fire)',
    'an event resets the voltage; rate against theory',
    {
      desc: 'The leaky integrate-and-fire neuron: voltage charges towards the input and, on reaching threshold, fires and is reset. The reset is an event: when v > 1: v = 0. A counter gives the measured firing rate next to the exact formula.',
      look: 'Below an input of 1 it never fires. Just above it, the rate climbs steeply. Raise noise and it fires even below threshold, which the formula cannot predict.',
      facts: ['Rate = 1 / (τ ln(I / (I − 1))) for I > 1 without noise', 'Threshold input: I = 1'],
      source: 'Gerstner et al., Neuronal Dynamics (2014), ch. 1.3. Time in ms.'
    },
    () => {
      const { doc, N, L, S, V, G } = kit({ dt: 0.02, speed: 20, T: 2000 });
      const i = P(N, 40, 40, 'input', 1.5, 0, 4),
        tau = P(N, 40, 120, 'tau', 10, 2, 40),
        s = P(N, 40, 200, 'noise', 0, 0, 0.3);
      const c = S(240, 40, 'cell', 'dv/dt = (input - v)/tau + noise*whitenoise()\nwhen v > 1: v = 0, spikes = spikes + 1\ndspikes/dt = 0', '', 'v = 0, spikes = 0', 320, 190); // prettier-ignore
      L(i, c);
      L(tau, c, '-');
      L(s, c);
      const v = V(240, 260, 'voltage', 'v'),
        m = V(40, 350, 'measured', '1000 * spikes / max(1, t)', 'Hz'),
        f = V(240, 350, 'theory', 'input > 1 ? 1000 / (tau * log(input / (input - 1))) : 0', 'Hz');
      L(c, v);
      L(c, m);
      L(i, f);
      L(tau, f, '-');
      G(620, 40, 'Voltage', 'threshold = 1', [v], 420, 200, { window: 100 });
      G(620, 260, 'Firing rate', 'Hz', [m, f], 420, 200);
      return doc;
    }
  );
  add(
    'NEUROSCIENCE',
    'Network of 100 spiking neurons',
    '80 excite, 20 inhibit, random wiring',
    {
      desc: 'One hundred integrate-and-fire neurons in two equations. Each connects at random to a fifth of the others. Excitatory cells push their targets towards firing; the inhibitory fifth holds them back with stronger synapses. The strip shows every voltage over time.',
      look: 'Set inhibition to 0 and activity runs away; at 5 the network fires irregularly at a fifth of that rate. That balance is the standard account of cortical activity.',
      facts: ['Balance: 80 cells × 1 against 20 cells × inhibition, equal at 4'],
      source: 'Brunel (2000), Dynamics of sparsely connected networks of excitatory and inhibitory spiking neurons.'
    },
    () => {
      const { doc, N, L, S, V, G } = kit({ dt: 0.2, speed: 15, T: 1000 });
      const i = P(N, 40, 40, 'drive', 1.05, 0, 3),
        g = P(N, 40, 120, 'inhibition', 5, 0, 10);
      const c = S(
        240,
        40,
        'net',
        `i, j = 1..100
const W[i,j] = random() < 0.2 ? 1 : 0
sign[j] = j <= 80 ? 1 : -inhibition
dv[i]/dt = (drive - v[i])/20 + J*sum(j, W[i,j]*sign[j]*s[j]) + 0.06*whitenoise()
ds[i]/dt = -s[i]/5
df[i]/dt = -f[i]/50
when v[i] > 1: v[i] = 0, s[i] = s[i] + 1, f[i] = f[i] + 1
rate = 1000*mean(f)/50`,
        'J = 0.01 [0, 0.05]',
        'v = random(), s = 0, f = 0',
        380,
        280
      );
      L(i, c);
      L(g, c, '-');
      const r = V(40, 220, 'firing', 'rate', 'Hz');
      L(c, r);
      G(660, 40, 'Mean firing rate', 'Hz', [r], 400, 220);
      return doc;
    }
  );
  add(
    'NEUROSCIENCE',
    'Cortical rhythm (Wilson–Cowan)',
    'excitation and inhibition chase each other',
    {
      desc: 'Two populations of neurons described by their share of active cells. Excitation feeds itself and drives inhibition; inhibition shuts it down and then fades. For a band of inputs neither can settle and the pair oscillates.',
      look: 'Move P. Below about 1.1: quiet. From 1.1 to 2: a steady rhythm. Above: stuck on. The phase plot shows the fixed point turn unstable where the curves cross on the rising middle branch.',
      facts: ['Oscillates only while the fixed point has a positive trace (a Hopf bifurcation at each end)'],
      source: 'Wilson & Cowan (1972), Excitatory and inhibitory interactions in localized populations of model neurons.'
    },
    () => {
      const { doc, N, L, S } = kit({ dt: 0.02, speed: 2 });
      const s = S(40, 40, 'cortex', 'F(u, a, th) = 1/(1 + exp(-a*(u - th))) - 1/(1 + exp(a*th))\ndE/dt = -E + (1 - E)*F(16*E - 12*I + P, 1.3, 4)\ndI/dt = -I + (1 - I)*F(15*E - 3*I, 2, 3.7)', 'P = 1.25 [0, 4]', 'E = 0.1, I = 0.05', 360, 230); // prettier-ignore
      L(s, N('phase', 440, 40, { xv: 'E', yv: 'I', nullclines: true, fixed: true }, 340, 320));
      const g = N('plot', 40, 300, { legend: true, window: 40 }, 360, 200);
      doc.nodes.find(q => q.id === g).vp = { title: 'Active cells', yl: 'share' };
      L(s, g);
      return doc;
    }
  );
  add(
    'NEUROSCIENCE',
    'Random network at the edge of chaos',
    '100 units; one number decides silence or chaos',
    {
      desc: 'A hundred units with random connections of strength g. The theory of large random networks says activity dies out when g is below 1 and is chaotic above it. Networks that must hold information are often tuned near that edge.',
      look: 'Start at g = 1.8, then slide it under 1 and watch the strip go blank.',
      facts: ['Transition at g = 1 (exact as the network grows; blurred at 100 units)'],
      source: 'Sompolinsky, Crisanti & Sommers (1988), Chaos in random neural networks.'
    },
    () => {
      const { doc, N, L, S, V, G } = kit({ dt: 0.05, speed: 5 });
      const g = P(N, 40, 40, 'g', 1.8, 0, 3);
      const s = S(240, 40, 'net', 'i, j = 1..100\nconst W[i,j] = gauss()/sqrt(100)\nr[j] = tanh(x[j])\ndx[i]/dt = -x[i] + g*sum(j, W[i,j]*r[j])\nsize = sqrt(mean(i, x[i]^2))', '', 'x = gauss()', 360, 250); // prettier-ignore
      L(g, s);
      const v = V(40, 140, 'activity', 'size');
      L(s, v);
      G(640, 40, 'Overall activity', 'rms', [v], 400, 180);
      G(640, 240, 'Single units', 'x', [s], 400, 200, { window: 60 });
      return doc;
    }
  );

  // ================= AI SYSTEMS =================
  add(
    'AI SYSTEMS',
    'LLM service with autoscaling',
    'requests queue while new GPUs warm up',
    {
      desc: 'Requests to a language model arrive at random over a day with a peak. Each takes tokens ÷ speed seconds on one of the slots a GPU offers. An autoscaler orders GPUs for the load it sees now, but they take minutes to load the model. The cost of capacity and the wait at the 95th percentile pull in opposite directions.',
      look: 'Raise warm_up: capacity arrives after the peak, waits spike, and GPUs then sit idle. Lower target_load to buy slack instead: the wait falls and the bill rises.',
      facts: [
        'Slots needed = requests per second × seconds per request',
        'Work in the system = arrival rate × time in system (Little’s law)'
      ],
      source: 'Queueing theory; parameters illustrative, in seconds (a day is squeezed into one hour).'
    },
    () => {
      const { doc, N, L, F, V, G } = kit({ dt: 0.5, method: 'euler', speed: 60, T: 7200 });
      const base = P(N, 40, 40, 'requests', 6, 0, 30),
        tok = P(N, 40, 120, 'tokens', 400, 50, 2000),
        sp = P(N, 40, 200, 'tokens_per_s', 50, 10, 200),
        warm = P(N, 40, 280, 'warm_up', 180, 5, 900),
        tl = P(N, 40, 360, 'target_load', 0.75, 0.3, 1);
      const d = V(240, 40, 'demand', 'requests * (1 + 0.7*sin(2*PI*t/3600))', '1/s'),
        sec = V(240, 120, 'seconds_each', 'tokens / tokens_per_s', 's');
      L(base, d);
      L(tok, sec);
      L(sp, sec, '-');
      const q = N('queue', 440, 40, { name: 'llm', arrivals: 'demand', servers: '8*floor(gpus)', service: 'seconds_each', room: '2000' }, 320, 200); // prettier-ignore
      L(d, q);
      L(sec, q);
      const want = V(
        240,
        280,
        'wanted',
        'ceil(max(1, (demand*seconds_each + 0.05*llm_waiting) / (8*target_load)))',
        'GPUs'
      );
      L(d, want);
      L(sec, want);
      L(tl, want, '-');
      L(q, want);
      const gpu = N('stock', 560, 380, { name: 'gpus', init: '8', unit: 'GPUs' }),
        up = F(405, 392, 'scaling', '(wanted - gpus) / warm_up', '', gpu);
      L(want, up);
      L(warm, up, '-');
      L(gpu, q, '-', { bend: 0.3 });
      const bill = V(760, 470, 'bill', '2.5*gpus', '$/h');
      L(gpu, bill);
      const w = V(560, 280, 'requests_waiting', 'llm_waiting');
      L(q, w);
      G(940, 40, 'Requests waiting', '', [w], 400, 190);
      G(940, 250, 'GPUs: wanted and running', 'GPUs', [want, gpu], 400, 190);
      return doc;
    }
  );
  add(
    'AI SYSTEMS',
    'Neural network learning a curve',
    'gradient descent as a dynamical system',
    {
      desc: 'Eight tanh units learn y = sin 3x from twelve examples. The weights are the state; the rate of change of each is minus the gradient of the error, written out by hand. Training is then just another system whose fixed points, speed and stability you can study.',
      look: 'The loss falls in steps with long flat stretches between: the state lingers near saddle points. With Euler and a large lr the loss jumps up, the instability known from training real networks.',
      facts: [
        'Exact gradient flow can only lower the loss',
        'Loss at the start is about the mean square of the target plus the network’s random output'
      ],
      source: 'Rumelhart, Hinton & Williams (1986); Saxe, McClelland & Ganguli (2014).'
    },
    () => {
      const { doc, N, L, S, V, G } = kit({ dt: 0.1, speed: 10, T: 600 });
      const lr = P(N, 40, 40, 'lr', 1, 0, 30);
      const s = S(
        240,
        40,
        'learner',
        `k = 1..12
h = 1..8
const X[k] = -1 + 2*(k - 1)/11
const Y[k] = sin(3*X[k])
z[h,k] = tanh(a[h]*X[k] + b[h])
e[k] = sum(h, c[h]*z[h,k]) - Y[k]
da[h]/dt = -lr*mean(k, e[k]*c[h]*(1 - z[h,k]^2)*X[k])
db[h]/dt = -lr*mean(k, e[k]*c[h]*(1 - z[h,k]^2))
dc[h]/dt = -lr*mean(k, e[k]*z[h,k])
loss = mean(k, e[k]^2)`,
        '',
        'a = gauss(), b = gauss(), c = gauss()/2',
        400,
        300
      );
      L(lr, s);
      const l = V(40, 140, 'log_loss', 'log10(loss)');
      L(s, l);
      G(680, 40, 'Loss (log₁₀)', '', [l], 400, 220);
      return doc;
    }
  );

  add(
    'BUSINESS',
    'Staffing at the lowest cost',
    'a queue, two costs, and a search for the best number of staff',
    {
      desc: 'Every person on the desk costs a wage, and every customer standing in line costs goodwill. Few staff means long lines; many staff means idle wages. FIND THE BEST in the map view already holds the goal and one limit: press SEARCH and it tries every number of staff on the same set of random days.',
      look: 'Open the map view with nothing selected and press SEARCH. Then raise the cost of waiting to 200, or tighten the limit, and search again.',
      facts: [
        'Work arriving = 8 × 0.5 = 4 staff busy on average, so 4 or fewer never keep up',
        'Erlang C gives an average line of 2.22 with 5 staff, 0.57 with 6 and 0.18 with 7',
        'Cost per hour: 155 with 5, 134 with 6, 145 with 7. Six is cheapest'
      ],
      source: 'Erlang C as in Gross et al., Fundamentals of Queueing Theory. Costs illustrative, per hour.'
    },
    () => {
      const { doc, N, L, V, G } = kit({ dt: 0.1, speed: 10, T: 200 });
      const staff = P(N, 40, 40, 'staff', 5, 1, 12),
        wage = P(N, 40, 120, 'wage', 20, 5, 60),
        wait = P(N, 40, 200, 'waiting_cost', 25, 0, 200);
      const q = N(
        'queue',
        260,
        40,
        { name: 'desk', arrivals: '8', servers: 'staff', service: '0.5', shape: 'random' },
        300,
        200
      );
      L(staff, q);
      const c = V(640, 100, 'cost', 'wage*staff + waiting_cost*desk_waiting', '$/h');
      L(q, c);
      L(staff, c, '+', { bend: -0.3 });
      L(wage, c);
      L(wait, c);
      G(840, 40, 'Cost per hour', '$/h', [c], 380, 200);
      text(
        N,
        260,
        280,
        '# FIND THE BEST\nThe goal is saved with the model: least mean(cost), with mean(desk_waiting) <= 1 in 90% of runs. Open the map view and press SEARCH.',
        400,
        110
      );
      doc.opt = {
        goal: 'mean(cost)',
        sense: 'min',
        T: 200,
        limits: 'mean(desk_waiting) <= 1',
        free: { staff: [4, 12] },
        whole: ['staff'],
        runs: 50,
        sure: 90
      };
      return doc;
    }
  );
  add(
    'BIOLOGY',
    'Commuters and an infection',
    'agents with homes, a timetable and a dose that builds up',
    {
      desc: 'Each person has a home and one of four workplaces, and goes back and forth by the clock. Near someone infectious they take in a dose, which their body also clears. They fall ill only when the dose passes their own resistance. Nobody spreads the disease at home for long, so work is where it travels.',
      look: 'Watch the crowd gather and scatter each day. Then set work_hours to 0: the same disease stays in its neighbourhood. Shade the agents by dose to see who is close to falling ill.',
      facts: [
        "Agents move toward a goal by x' = pace × (goal − x)",
        'Nobody can fall ill twice, so healthy + ill + immune stays 500',
        'With work_hours at 0 far fewer people fall ill'
      ],
      source:
        'Dose and threshold as in Dodds & Watts (2004), a generalized model of contagion. Parameters illustrative, in days.'
    },
    () => {
      const { doc, N, L, V, G } = kit({ dt: 0.04, speed: 2, T: 40 });
      const hours = P(N, 40, 40, 'work_hours', 8, 0, 16),
        infect = P(N, 40, 120, 'infectivity', 3, 0, 8);
      const day = V(40, 210, 'at_work', 't % 1 < work_hours/24 ? 1 : 0');
      L(hours, day);
      const p = N(
        'population',
        260,
        40,
        {
          name: 'town',
          rules: 'Healthy -> Ill : dose > resist ? 5 : 0 then dose = 0\nIll -> Immune : 0.2',
          attrs:
            "home_x = random()\nhome_y = random()\nwork_x = (trait < 0.5 ? 0.2 : 0.7) + 0.1*random()\nwork_y = (random() < 0.5 ? 0.2 : 0.7) + 0.1*random()\nresist = 0.5 + random()\ndose = 0\ndose' = infectivity*near(Ill)*is(Healthy) - dose\nx' = pace*((at_work ? work_x : home_x) - x)\ny' = pace*((at_work ? work_y : home_y) - y)",
          params: 'pace = 15 [0, 40]',
          init: 'Ill = 20',
          N: 500,
          contact: 'plane',
          radius: 0.03,
          speed: 0.15
        },
        360,
        360
      );
      L(day, p);
      L(infect, p);
      G(660, 40, 'People', 'people', [p], 400, 220);
      text(
        N,
        660,
        300,
        '# EACH AGENT HAS A PLAN\nhome, work, resist and dose belong to one agent. The clock at_work is an ordinary variable of the model, so a policy can change it.',
        400,
        110
      );
      return doc;
    }
  );
})();
