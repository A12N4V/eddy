// Tutorial models by field. Same form as models.mjs.
import { g, ls, n, p } from './spec.mjs';

const business = {
  adoption: {
    title: 'How a new product spreads',
    nodes: [
      n('potential', 'stock', 0, 0, { init: '10000', unit: 'people' }),
      n('adoption', 'flow', 230, 14, { eq: '(ads + word * adopters / 10000) * potential', from: 'potential', to: 'adopters' }),
      n('adopters', 'stock', 440, 0, { init: '0', unit: 'people' }),
      p('ads', 0, -120, 0.01, 0, 0.1),
      p('word', 220, -120, 0.4, 0, 1),
      g(0, 150, 620, 240)
    ],
    links: ls('ads adoption +', 'word adoption +', 'potential adoption +', 'adopters adoption +', 'adopters g', 'potential g'),
    sim: { dt: 0.05, method: 'rk4', speed: 1, T: 30 },
    check: {
      seconds: 30,
      max: { adoption: [1049, 1052] },
      last: { adopters: [9990, 10000] },
      cases: [
        { set: { ads: 0.03 }, max: { adoption: [1154, 1157] } },
        { set: { word: 0.2 }, max: { adoption: [550, 552] } }
      ]
    }
  },
  subscriptions: {
    title: 'A subscription business and its ceiling',
    nodes: [
      n('signups', 'flow', 0, 14, { eq: 'monthly', to: 'customers' }),
      n('customers', 'stock', 220, 0, { init: '1000', unit: 'people' }),
      n('leaving', 'flow', 450, 14, { eq: 'churn * customers', from: 'customers' }),
      p('monthly', 0, -120, 100, 0, 300),
      p('churn', 440, -120, 0.05, 0, 0.2),
      n('ceiling', 'var', 660, -120, { eq: 'monthly / churn' }),
      g(0, 150, 840, 240, { vars: 'customers, ceiling' })
    ],
    links: ls('monthly signups +', 'churn leaving +', 'customers leaving +', 'monthly ceiling +', 'churn ceiling -', 'customers g', 'ceiling g'),
    sim: { dt: 0.05, method: 'rk4', speed: 4, T: 120 },
    scen: [
      { name: 'as it is', set: {} },
      { name: '20% more signups', set: { monthly: 120 } },
      { name: 'churn 4%', set: { churn: 0.04 } }
    ],
    check: {
      seconds: 30,
      last: { customers: [1995, 2000] },
      cases: [
        { set: { monthly: 120 }, last: { customers: [2390, 2400] } },
        { set: { churn: 0.04 }, last: { customers: [2480, 2500] } }
      ]
    }
  },
  cash: {
    title: 'Growth that runs out of cash',
    nodes: [
      n('growth', 'flow', 0, 14, { eq: 'rate * customers', to: 'customers' }),
      n('customers', 'stock', 220, 0, { init: '100', unit: 'people' }),
      p('rate', 0, -120, 0.1, 0, 0.2),
      n('income', 'flow', 460, 14, { eq: 'margin * customers', to: 'cash' }),
      n('cash', 'stock', 680, 0, { init: '5000', nonneg: false, unit: 'usd' }),
      n('spending', 'flow', 910, 14, { eq: 'fixed + win * growth', from: 'cash' }),
      p('margin', 460, -120, 8, 0, 20),
      p('win', 910, -120, 100, 0, 300),
      p('fixed', 1120, -120, 200, 0, 1000),
      g(0, 150, 1270, 260, { vars: 'cash' })
    ],
    links: ls('rate growth +', 'customers growth +', 'margin income +', 'customers income +', 'win spending +', 'fixed spending +', 'growth spending +', 'cash g'),
    sim: { dt: 0.05, method: 'rk4', speed: 1, T: 36 },
    opt: { goal: 'end(customers)', sense: 'max', limits: 'low(cash) >= 0', free: { rate: [0, 0.15] }, T: 36 },
    check: {
      seconds: 36,
      min: { cash: [-74000, -73000] },
      cases: [
        { set: { rate: 0.05 }, last: { cash: [28000, 28200], customers: [600, 610] } },
        { set: { rate: 0.0789 }, min: { cash: [0, 300] }, last: { customers: [1700, 1725] } }
      ]
    }
  },
  project: {
    title: 'The project that stays 90% done',
    nodes: [
      n('to_do', 'stock', 0, 0, { init: '100', unit: 'tasks' }),
      n('good', 'flow', 260, 14, { eq: 'pace * quality', from: 'to_do', to: 'done' }),
      n('done', 'stock', 500, 0, { init: '0', unit: 'tasks' }),
      n('flawed', 'flow', 260, 134, { eq: 'pace * (1 - quality)', from: 'to_do', to: 'hidden' }),
      n('hidden', 'stock', 500, 120, { init: '0', unit: 'tasks' }),
      n('found', 'flow', 0, 134, { eq: 'hidden / find', from: 'hidden', to: 'to_do' }),
      n('pace', 'var', 240, -110, { eq: 'min(team, to_do / 0.25)' }),
      p('team', 0, -110, 10, 1, 30),
      p('quality', 470, -110, 0.7, 0.3, 1),
      p('find', 700, 120, 6, 0.5, 12),
      n('reported', 'var', 700, 0, { eq: '100 - to_do' }),
      g(0, 270, 880, 250, { vars: 'reported, done' })
    ],
    links: ls('team pace +', 'to_do pace +', 'pace good +', 'quality good +', 'pace flawed +', 'quality flawed -', 'hidden found +', 'find found -', 'to_do reported -', 'reported g', 'done g'),
    sim: { dt: 0.05, method: 'rk4', speed: 1, T: 50 },
    check: {
      seconds: 10,
      last: { done: [69, 71], reported: [84, 85] },
      cases: [{ set: { find: 1 }, last: { done: [69, 71], reported: [72.5, 73.5] } }]
    }
  }
};

const software = {
  learning: {
    title: 'Why training blows up',
    nodes: [
      p('rate', 0, 0, 0.05, 0, 0.25),
      p('momentum', 0, 90, 0, 0, 0.95),
      n('train', 'map', 230, 0, {
        eqs: "vx' = momentum*vx - rate*10*x\nvy' = momentum*vy - rate*y\nx' = x + momentum*vx - rate*10*x\ny' = y + momentum*vy - rate*y\nloss = 5*x^2 + y^2/2",
        params: '', init: 'x=1, y=1, vx=0, vy=0', rate: 10
      }, 300, 250),
      { key: 'g', type: 'graph', x: 590, y: -20, w: 460, h: 290, props: { view: 'plot', vars: 'loss', logy: true } }
    ],
    links: ls('rate train', 'momentum train', 'train g'),
    sim: { dt: 0.05, method: 'rk4', speed: 5, T: 50 },
    check: {
      seconds: 10,
      last: { loss: [0.0029, 0.0034] },
      cases: [
        { set: { rate: 0.18 }, last: { loss: [0, 0.00001] } },
        { set: { rate: 0.21 }, last: { loss: [50000, 80000] } },
        { set: { rate: 0.1, momentum: 0.5 }, last: { loss: [0, 0.0001] } }
      ]
    }
  }
};

const health = {
  dose: {
    title: 'A drug taken every eight hours',
    nodes: [
      n('taking', 'flow', 0, 14, { eq: 'dose * 2 * pulse(t % every, 0, 0.5)', to: 'gut' }),
      n('gut', 'stock', 220, 0, { init: '0', unit: 'mg' }),
      n('absorbed', 'flow', 450, 14, { eq: 'gut', from: 'gut', to: 'blood' }),
      n('blood', 'stock', 670, 0, { init: '0', unit: 'mg' }),
      n('cleared', 'flow', 900, 14, { eq: '0.693 / half_life * blood', from: 'blood' }),
      p('dose', 0, -120, 500, 0, 1000),
      p('every', 220, -120, 8, 4, 24),
      p('half_life', 890, -120, 6, 1, 24),
      n('level', 'var', 670, -120, { eq: 'blood / 40' }),
      n('low', 'var', 450, -120, { eq: '8' }),
      n('high', 'var', 450, -200, { eq: '20' }),
      g(0, 150, 1060, 260, { vars: 'level, low, high' })
    ],
    links: ls('dose taking +', 'every taking -', 'gut absorbed +', 'blood cleared +', 'half_life cleared -', 'blood level +', 'level g', 'low g', 'high g'),
    sim: { dt: 0.05, method: 'rk4', speed: 3, T: 72 },
    check: {
      seconds: 24,
      max: { level: [16.5, 16.9] },
      cases: [
        { set: { every: 12 }, last: { level: [4.8, 4.9] } },
        { set: { half_life: 12 }, max: { level: [29, 30] } }
      ]
    }
  },
  chance: {
    title: 'One case, eight outbreaks',
    nodes: [
      n('outbreak', 'gillespie', 0, 0, {
        rx: 'S + I -> 2 I : beta*S*I/N\nI -> R : gamma*I', params: 'beta = 0.3 [0, 1]\ngamma = 0.1 [0, 0.5]\nN = 200 [10, 2000]',
        init: 'S = 199, I = 1, R = 0', runs: 8, rate: 10, seed: 4
      }, 420, 280),
      n('average', 'ode', 0, 310, {
        eqs: 'dS/dt = -beta*S*I/200\ndI/dt = beta*S*I/200 - gamma*I', params: 'beta = 0.3 [0, 1]\ngamma = 0.1 [0, 0.5]', init: 'S=199, I=1', dt: 0.1, spf: 2
      }, 420, 220),
      { key: 'g', type: 'graph', x: 480, y: 0, w: 480, h: 280, props: { vars: 'I' } },
      { key: 'g2', type: 'graph', x: 480, y: 310, w: 480, h: 220, props: { view: 'plot', vars: 'I' } }
    ],
    links: ls('outbreak g', 'average g2'),
    check: { seconds: 12, last: { R: [150, 200] } }
  }
};

const mind = {
  decision: {
    title: 'How two groups of neurons decide',
    nodes: [
      p('left_input', 0, 0, 0.52, 0, 1),
      p('right_input', 0, 90, 0.5, 0, 1),
      p('rivalry', 0, 180, 1, 0, 2),
      n('cells', 'ode', 220, 0, {
        eqs: 'S(u) = 1 / (1 + exp(-8*(u - 0.5)))\ndL/dt = -L + S(left_input + 0.4*L - rivalry*R)\ndR/dt = -R + S(right_input + 0.4*R - rivalry*L)',
        params: '', init: 'L=0.1, R=0.1', dt: 0.05, spf: 2
      }, 330, 230),
      { key: 'g', type: 'graph', x: 610, y: -30, w: 460, h: 190, props: { view: 'plot' } },
      { key: 'g2', type: 'graph', x: 610, y: 180, w: 460, h: 280, props: { view: 'phase' } }
    ],
    links: ls('left_input cells', 'right_input cells', 'rivalry cells', 'cells g', 'cells g2'),
    sim: { dt: 0.05, method: 'rk4', speed: 2, T: 40 },
    check: {
      seconds: 20,
      last: { L: [0.95, 0.97], R: [0, 0.01] },
      cases: [
        { set: { left_input: 0.5, right_input: 0.52 }, last: { L: [0, 0.01], R: [0.95, 0.97] } },
        { set: { rivalry: 0.2 }, last: { L: [0.84, 0.86], R: [0.71, 0.73] } }
      ]
    }
  }
};

const physics = {
  sync: {
    title: 'When rhythms lock together',
    nodes: [
      n('loose', 'kuramoto', 0, 0, { N: 200, K: 1, spread: 1 }, 300, 260),
      n('tight', 'kuramoto', 0, 290, { N: 200, K: 3, spread: 1 }, 300, 260),
      { key: 'g', type: 'graph', x: 360, y: 0, w: 480, h: 260, props: {} },
      { key: 'g2', type: 'graph', x: 360, y: 290, w: 480, h: 260, props: {} }
    ],
    links: ls('loose g', 'tight g2'),
    check: {
      seconds: 30,
      last: { 'coherence r': [0.75, 0.9] },
      cases: [{ set: { 'tight.K': 1 }, last: { 'coherence r': [0, 0.45] } }]
    }
  },
  cruise: {
    title: 'Cruise control on a hill',
    nodes: [
      p('target', 0, 0, 100, 60, 130),
      n('error', 'var', 200, 0, { eq: 'target - speed' }),
      n('engine', 'pid', 400, -20, { Kp: 0.5, Ki: 0.1, Kd: 0, lo: 0, hi: 10 }),
      n('push', 'flow', 640, 14, { eq: 'engine', to: 'speed' }),
      n('speed', 'stock', 860, 0, { init: '100', nonneg: false, unit: 'kmh' }),
      n('drag', 'flow', 1090, 14, { eq: '0.05 * speed + slope', from: 'speed' }),
      n('slope', 'var', 1080, -120, { eq: 'climb * pulse(t, 30, 40)' }),
      p('climb', 860, -120, 3, 0, 8),
      g(0, 170, 1250, 260, { vars: 'speed, target' })
    ],
    links: ls('target error +', 'speed error -', 'error engine', 'engine push +', 'speed drag +', 'slope drag +', 'climb slope +', 'speed g', 'target g'),
    sim: { dt: 0.05, method: 'rk4', speed: 4, T: 120 },
    check: {
      seconds: 16,
      last: { speed: [99.9, 100.1] },
      cases: [
        { set: { 'engine.Ki': 0 }, last: { speed: [85.3, 85.6] } },
        { set: { climb: 7 }, last: { speed: [66, 67] } }
      ]
    }
  },
  resonance: {
    title: 'A small push at the right moment',
    nodes: [
      p('beat', 0, 0, 1, 0.1, 3),
      p('damping', 0, 90, 0.1, 0.01, 1),
      n('swing', 'ode', 220, -20, { eqs: 'dx/dt = v\ndv/dt = -x - damping*v + cos(beat*t)', params: '', init: 'x=0, v=0', dt: 0.05, spf: 2 }, 300, 210),
      g(580, -40, 480, 250, { vars: 'x' })
    ],
    links: ls('beat swing', 'damping swing', 'swing g'),
    sim: { dt: 0.05, method: 'rk4', speed: 4, T: 120 },
    check: {
      seconds: 30,
      max: { x: [9.9, 10] },
      cases: [
        { set: { beat: 2 }, max: { x: [0.3, 0.5] } },
        { set: { damping: 0.5 }, max: { x: [1.98, 2.02] } }
      ]
    }
  }
};

const earth = {
  predator: {
    title: 'More food, fewer foxes',
    nodes: [
      n('births', 'flow', 0, 14, { eq: 'rabbits * (1 - rabbits / food)', to: 'rabbits' }),
      n('rabbits', 'stock', 220, 0, { init: '20' }),
      n('eaten', 'flow', 460, 14, { eq: 'foxes * rabbits / (rabbits + 20)', from: 'rabbits' }),
      p('food', 0, -120, 40, 10, 200),
      n('cubs', 'flow', 460, 144, { eq: '0.5 * eaten', to: 'foxes' }),
      n('foxes', 'stock', 680, 130, { init: '15' }),
      n('deaths', 'flow', 900, 144, { eq: '0.2 * foxes', from: 'foxes' }),
      { key: 'g', type: 'graph', x: 0, y: 270, w: 660, h: 270, props: { vars: 'rabbits, foxes' } },
      { key: 'g2', type: 'graph', x: 690, y: 270, w: 370, h: 270, props: { view: 'phase' } }
    ],
    links: ls('food births +', 'rabbits births +', 'rabbits eaten +', 'foxes eaten +', 'eaten cubs +', 'foxes deaths +', 'rabbits g', 'foxes g', 'rabbits g2', 'foxes g2'),
    sim: { dt: 0.05, method: 'rk4', speed: 5, T: 200 },
    check: {
      seconds: 40,
      last: { rabbits: [13.2, 13.5], foxes: [22, 22.5] },
      cases: [{ set: { food: 100 }, min: { rabbits: [0, 0.05] }, max: { rabbits: [90, 95] } }]
    }
  },
  fishery: {
    title: 'A catch limit with no safety margin',
    nodes: [
      n('spawning', 'flow', 0, 14, { eq: '0.4 * fish * (1 - fish / 1000)', to: 'fish' }),
      n('fish', 'stock', 220, 0, { init: '1000', unit: 'tonnes' }),
      n('landed', 'flow', 460, 14, { eq: 'min(quota + effort * fish, fish / 0.1)', from: 'fish' }),
      n('bad_year', 'flow', 460, 134, { eq: 'shock * fish * pulse(t, 40, 1)', from: 'fish' }),
      p('quota', 460, -120, 95, 0, 150),
      p('effort', 680, -120, 0, 0, 0.5),
      p('shock', 220, 130, 0, 0, 1),
      g(0, 270, 860, 250, { vars: 'fish' })
    ],
    links: ls('fish spawning +', 'quota landed +', 'effort landed +', 'fish landed +', 'shock bad_year +', 'fish bad_year +', 'fish g'),
    sim: { dt: 0.05, method: 'rk4', speed: 3, T: 120 },
    scen: [
      { name: 'quota, quiet years', set: {} },
      { name: 'quota, one bad year', set: { shock: 0.6 } },
      { name: 'effort limit, one bad year', set: { shock: 0.6, quota: 0, effort: 0.21 } }
    ],
    check: {
      seconds: 40,
      last: { fish: [611, 613] },
      cases: [
        { set: { quota: 105 }, last: { fish: [0, 0.01] } },
        { set: { shock: 0.6 }, last: { fish: [0, 0.01] } },
        { set: { shock: 0.6, quota: 0, effort: 0.21 }, last: { fish: [474, 476] } }
      ]
    }
  },
  climate: {
    title: 'The ice that would not melt',
    nodes: [
      n('sunlight', 'flow', 0, 14, { eq: 'sun / 4 * (1 - albedo) / 13', to: 'temp' }),
      n('temp', 'stock', 240, 0, { init: '288', unit: 'K' }),
      n('heat_out', 'flow', 480, 14, { eq: '0.61 * 5.67e-8 * temp^4 / 13', from: 'temp' }),
      n('sun', 'var', 0, -120, { eq: '1361 * (1 - dim / 100 * pulse(t, 50, 150))' }),
      p('dim', -200, -120, 5, 0, 20),
      n('albedo', 'var', 240, -120, { eq: '0.3 + 0.32 / (1 + exp((temp - 270) / 5))' }),
      g(-200, 150, 850, 260, { vars: 'temp' })
    ],
    links: ls('sun sunlight +', 'albedo sunlight -', 'temp heat_out +', 'temp albedo -', 'dim sun -', 'temp g'),
    sim: { dt: 0.05, method: 'rk4', speed: 10, T: 400 },
    check: {
      seconds: 40,
      last: { temp: [286.5, 287.5] },
      cases: [
        { set: { dim: 6 }, last: { temp: [286.5, 287.5] } },
        { set: { dim: 8 }, last: { temp: [247, 249] } }
      ]
    }
  },
  patterns: {
    title: 'Four coats from one rule',
    nodes: ['spots', 'mitosis', 'coral', 'maze'].map((preset, i) => n(preset, 'rd', (i % 2) * 340, i > 1 ? 340 : 0, { preset, N: 110, rate: 1200, ...{ spots: { F: 0.03, k: 0.062 }, mitosis: { F: 0.0367, k: 0.0649 }, coral: { F: 0.0545, k: 0.062 }, maze: { F: 0.029, k: 0.057 } }[preset] }, 310, 310)),
    links: [],
    check: { seconds: 5 }
  }
};

const society = {
  market: {
    title: 'Farmers who chase last year’s price',
    nodes: [
      p('response', 0, 0, 0.8, 0, 2),
      p('learning', 0, 90, 1, 0.1, 1),
      n('market', 'map', 220, -10, { eqs: "expected' = expected + learning*(max(0, 100 - response*expected) - expected)\nprice = max(0, 100 - response*expected)", params: '', init: 'expected=30', rate: 2 }, 320, 190),
      g(600, -40, 460, 250, { vars: 'price' })
    ],
    links: ls('response market', 'learning market', 'market g'),
    sim: { dt: 0.05, method: 'rk4', speed: 1, T: 20 },
    check: {
      seconds: 20,
      last: { price: [55, 56.5] },
      cases: [
        { set: { response: 1.1 }, min: { price: [0, 0.01] }, max: { price: [99, 100] } },
        { set: { response: 1.1, learning: 0.5 }, last: { price: [47.5, 47.7] } }
      ]
    }
  },
  arms: {
    title: 'An arms race nobody wants',
    nodes: [
      n('build_a', 'flow', 0, 14, { eq: 'fear * b + grudge', to: 'a' }),
      n('a', 'stock', 220, 0, { init: '10' }),
      n('cut_a', 'flow', 460, 14, { eq: 'cost * a', from: 'a' }),
      n('build_b', 'flow', 0, 184, { eq: 'fear * a + grudge', to: 'b' }),
      n('b', 'stock', 220, 170, { init: '30' }),
      n('cut_b', 'flow', 460, 184, { eq: 'cost * b', from: 'b' }),
      p('fear', -210, 0, 0.08, 0, 0.2),
      p('grudge', -210, 170, 1, 0, 3),
      p('cost', 680, 85, 0.1, 0.02, 0.3),
      g(-210, 300, 1040, 250, { vars: 'a, b' })
    ],
    links: ls('b build_a +', 'a build_b +', 'a cut_a +', 'b cut_b +', 'fear build_a +', 'fear build_b +', 'grudge build_a +', 'grudge build_b +', 'cost cut_a +', 'cost cut_b +', 'a g', 'b g'),
    sim: { dt: 0.05, method: 'rk4', speed: 5, T: 200 },
    check: {
      seconds: 40,
      last: { a: [49, 50], b: [49, 50] },
      cases: [
        { set: { fear: 0.12 }, last: { a: [3700, 3800] } },
        { set: { grudge: 0 }, last: { a: [0.3, 0.4] } }
      ]
    }
  },
  opinion: {
    title: 'Open minds agree, closed minds split',
    nodes: [
      n('closed', 'opinion', 0, 0, { N: 300, eps: 0.12, mu: 0.3, rate: 1200 }, 340, 260),
      n('open', 'opinion', 0, 290, { N: 300, eps: 0.4, mu: 0.3, rate: 1200 }, 340, 260),
      { key: 'g', type: 'graph', x: 400, y: 0, w: 440, h: 260, props: { vars: 'clusters' } },
      { key: 'g2', type: 'graph', x: 400, y: 290, w: 440, h: 260, props: { vars: 'clusters' } }
    ],
    links: ls('closed g', 'open g2'),
    check: {
      seconds: 30,
      last: { clusters: [1, 1] },
      cases: [{ set: { 'open.eps': 0.2 }, last: { clusters: [2, 2] } }, { set: { 'open.eps': 0.1 }, last: { clusters: [4, 6] } }]
    }
  }
};

export default { ...business, ...software, ...health, ...mind, ...physics, ...earth, ...society };
