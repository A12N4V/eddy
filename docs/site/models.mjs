// The models built in the tutorials, as compact specs for the eddy_build tool.
// check: what a headless run must show, so a tutorial can never promise a result the app does not give.
const n = (key, type, x, y, props, w, h) => ({ key, type, x, y, props: { name: key, ...props }, ...(w ? { w, h } : {}) });
const p = (key, x, y, value, min, max, more) => n(key, 'param', x, y, { value, min, max, ...more });
const g = (x, y, w, h, props) => ({ key: 'g', type: 'graph', x, y, w, h, props: props || {} });
const ls = (...a) => a.map(s => { const [from, to, sign] = s.split(' '); return { from, to, ...(sign ? { sign } : {}) }; });

export default {
  growth: {
    title: 'Logistic growth from scratch',
    nodes: [
      n('growth', 'flow', 0, 14, { eq: 'r * P * (1 - P / K)', to: 'P' }),
      n('P', 'stock', 220, 0, { init: '10' }),
      p('r', -12, 130, 0.5, 0, 2),
      p('K', 220, 130, 100, 1, 200),
      g(480, -40, 400, 260)
    ],
    links: ls('r growth +', 'P growth +', 'K growth +', 'P g'),
    sim: { dt: 0.05, method: 'rk4', speed: 1, T: 30 },
    check: { seconds: 30, last: { P: [99.9, 100.1] } }
  },
  epidemic: {
    title: 'An epidemic with a lockdown',
    nodes: [
      n('S', 'stock', 0, 0, { init: '999', unit: 'people' }),
      n('infection', 'flow', 230, 14, { eq: 'contact * S * I / (S + I + R)', from: 'S', to: 'I' }),
      n('I', 'stock', 440, 0, { init: '1', unit: 'people' }),
      n('recovery', 'flow', 670, 14, { eq: 'gamma * I', from: 'I', to: 'R' }),
      n('R', 'stock', 880, 0, { init: '0', unit: 'people' }),
      n('contact', 'var', 220, -110, { eq: 'beta * (1 - cut * (t > start && t < stop ? 1 : 0))' }),
      p('beta', 0, -110, 0.4, 0, 1),
      p('cut', 0, -190, 0, 0, 1),
      p('start', 220, -190, 15, 0, 60),
      p('stop', 440, -190, 75, 0, 200),
      p('gamma', 660, -110, 0.1, 0.02, 0.5),
      g(0, 150, 1050, 280)
    ],
    links: ls('contact infection +', 'S infection +', 'I infection +', 'R infection -', 'gamma recovery +', 'I recovery +', 'beta contact +', 'cut contact -', 'start contact', 'stop contact', 'S g', 'I g', 'R g'),
    sim: { dt: 0.05, method: 'rk4', speed: 5, T: 200 },
    scen: [
      { name: 'no lockdown', set: { cut: 0 } },
      { name: 'halve contacts', set: { cut: 0.5 } },
      { name: 'cut 80%', set: { cut: 0.8 } }
    ],
    check: {
      seconds: 40,
      max: { I: [403, 405] },
      last: { S: [19, 21] },
      cases: [
        { set: { cut: 0.5 }, max: { I: [180, 182] }, last: { S: [131, 133] } },
        { set: { cut: 0.8 }, max: { I: [241, 243] }, last: { S: [40, 42] } }
      ]
    }
  },
  stockroom: {
    title: 'A stockroom that overshoots',
    nodes: [
      n('orders', 'flow', 0, 14, { eq: 'max(0, demand + (goal - stock + w * (demand * lead - on_order)) / adjust)', to: 'on_order' }),
      n('on_order', 'stock', 220, 0, { init: '40' }),
      n('arrivals', 'flow', 470, 14, { eq: 'on_order / lead', from: 'on_order', to: 'stock' }),
      n('stock', 'stock', 690, 0, { init: '60' }),
      n('sales', 'flow', 940, 14, { eq: 'demand', from: 'stock' }),
      p('goal', 0, -110, 60, 0, 120),
      p('adjust', 0, -190, 1, 0.5, 10),
      p('w', 220, -190, 0, 0, 1),
      p('lead', 470, -110, 4, 0.5, 12),
      n('demand', 'var', 930, -120, { eq: '10 + (t > 5 ? 5 : 0)' }),
      g(0, 150, 1080, 280)
    ],
    links: ls('goal orders +', 'stock orders -', 'adjust orders -', 'w orders -', 'on_order orders -', 'demand orders +', 'lead arrivals -', 'on_order arrivals +', 'demand sales +', 'stock g', 'on_order g', 'orders g'),
    sim: { dt: 0.05, method: 'rk4', speed: 2, T: 60 },
    scen: [
      { name: 'ignore what is on order', set: { w: 0 } },
      { name: 'count it', set: { w: 1 } }
    ],
    check: {
      seconds: 30,
      min: { stock: [52.8, 53] },
      max: { stock: [63.1, 63.3], on_order: [69.5, 70.5], orders: [21.9, 22.2] },
      cases: [{ set: { w: 1 }, min: { stock: [56.8, 57] }, max: { stock: [59.9, 60.1], on_order: [61, 62.1], orders: [34, 34.5] } }]
    }
  },
  causal: {
    title: 'Why the backlog keeps coming back',
    nodes: [
      n('backlog', 'concept', 300, 0, {}, 110, 110),
      n('overtime', 'concept', 0, 0, {}, 110, 110),
      n('fatigue', 'concept', 0, 260, {}, 110, 110),
      n('mistakes', 'concept', 300, 260, {}, 110, 110),
      n('hiring', 'concept', 600, 0, {}, 110, 110),
      n('capacity', 'concept', 600, 260, {}, 110, 110)
    ],
    links: [
      ...ls('backlog overtime +', 'overtime backlog -', 'overtime fatigue +', 'fatigue mistakes +', 'mistakes backlog +', 'backlog hiring +'),
      { from: 'hiring', to: 'capacity', sign: '+', delay: true },
      { from: 'capacity', to: 'backlog', sign: '-' }
    ],
    map: true
  },
  butterfly: {
    title: 'Two skies, one butterfly',
    nodes: [
      { key: 'sky', type: 'ode', x: 0, y: 0, props: { eqs: 'dx/dt = s*(y - x)\ndy/dt = x*(r - z) - y\ndz/dt = x*y - b*z\ndu/dt = s*(v - u)\ndv/dt = u*(r - w) - v\ndw/dt = u*v - b*w\nd = abs(x - u)', params: 's = 10 [0, 20]\nr = 28 [0, 60]\nb = 2.667 [0, 5]', init: 'x=1, y=1, z=1, u=1.00001, v=1, w=1' }, w: 280, h: 230 },
      { key: 'g', type: 'graph', x: 360, y: -40, w: 560, h: 230, props: { view: 'plot', vars: 'x, u' } },
      { key: 'g2', type: 'graph', x: 360, y: 230, w: 560, h: 230, props: { view: 'plot', vars: 'd', logy: true } }
    ],
    links: ls('sky g', 'sky g2'),
    sim: { dt: 0.01, method: 'rk4', speed: 1 },
    check: { seconds: 20 }
  },
  doubling: {
    title: 'From one point to chaos',
    nodes: [
      { key: 'm', type: 'map', x: 0, y: 90, props: { eqs: "x' = r*x*(1 - x)", params: 'r = 3.2 [2.5, 4]', init: 'x=0.2', rate: 10 }, w: 240, h: 180 },
      { key: 'g', type: 'graph', x: 320, y: -30, w: 420, h: 200, props: { view: 'plot', window: 60 } },
      { key: 'g2', type: 'graph', x: 320, y: 200, w: 420, h: 260, props: { view: 'bifur' } },
      { key: 'g3', type: 'graph', x: 770, y: 200, w: 280, h: 260, props: { view: 'cobweb' } }
    ],
    links: ls('m g', 'm g2', 'm g3'),
    check: { seconds: 20 }
  },
  contagion: {
    title: 'The same disease on two networks',
    nodes: [
      { key: 'hubs', type: 'network', x: 0, y: 0, props: { gen: 'ba', N: 200, k: 4, dyn: 'sis', beta: 0.15, gamma: 0.5, seed: 7 }, w: 320, h: 300 },
      { key: 'even', type: 'network', x: 0, y: 340, props: { gen: 'ring', N: 200, k: 4, dyn: 'sis', beta: 0.15, gamma: 0.5, seed: 7 }, w: 320, h: 300 },
      { key: 'g', type: 'graph', x: 400, y: 20, w: 480, h: 260, props: {} },
      { key: 'g2', type: 'graph', x: 400, y: 360, w: 480, h: 260, props: {} }
    ],
    links: ls('hubs g', 'even g2'),
    check: { seconds: 60 }
  },
  helpdesk: {
    title: 'How many people on the help desk?',
    nodes: [
      p('calls', 0, 0, 50, 0, 120, { unit: '' }),
      p('staff', 0, 90, 6, 4, 14),
      p('wage', 0, 180, 25, 5, 60),
      p('wait_cost', 0, 270, 40, 0, 200),
      n('desk', 'queue', 260, 40, { arrivals: 'calls', servers: 'staff', service: '0.1', shape: 'exponential', warmup: 5 }, 300, 190),
      n('cost', 'var', 280, 280, { eq: 'staff * wage + wait_cost * desk_waiting' }),
      g(640, 0, 460, 320)
    ],
    links: ls('calls desk', 'staff desk', 'desk g', 'desk cost', 'staff cost', 'wage cost', 'wait_cost cost'),
    sim: { dt: 0.05, method: 'rk4', speed: 2, T: 200, seed: 1 },
    opt: { goal: 'mean(cost)', sense: 'min', limits: ['mean(desk_waiting) <= 1'], free: { staff: [4, 12] }, whole: ['staff'], T: 200, runs: 30, sure: 90 },
    check: { seconds: 60 }
  },
  overload: {
    title: 'A service that cannot recover',
    nodes: [
      n('visits', 'var', 0, 0, { eq: 'base + (t > 20 && t < 25 ? spike : 0)' }),
      p('base', 0, 100, 70, 0, 100),
      p('spike', 0, 180, 60, 0, 120),
      p('timeout', 640, -60, 0.5, 0.1, 2),
      p('retries', 870, 140, 0.8, 0, 1),
      n('api', 'queue', 260, 30, { arrivals: 'visits + again', servers: '10', service: '0.1', shape: 'exponential' }, 300, 190),
      n('late', 'var', 640, 30, { eq: 'api_waiting / 100 > timeout ? 1 : 0' }),
      n('again', 'var', 640, 130, { eq: 'retries * late * api_busy / 0.1' }),
      n('answered', 'delay', 860, 30, { input: '(1 - late) * api_busy / 0.1', time: '1', kind: 'smooth1' }),
      g(260, 260, 780, 250)
    ],
    links: ls('base visits +', 'spike visits +', 'visits api', 'again api', 'api late', 'timeout late -', 'late again +', 'retries again +', 'late answered -', 'answered g', 'visits g'),
    sim: { dt: 0.02, method: 'euler', speed: 2, T: 60, seed: 1 },
    check: {
      seconds: 30,
      last: { waiting: [1900, 2300], answered: [0, 0.01] },
      cases: [{ set: { retries: 0.2 }, last: { waiting: [0, 20] }, max: { waiting: [200, 245] } }]
    }
  },
  neuron: {
    title: 'A neuron from two equations',
    nodes: [
      { key: 'cell', type: 'ode', x: 0, y: 40, props: { eqs: 'dv/dt = v - v^3/3 - w + I\ndw/dt = eps*(v + a - b*w)', params: 'I = 0.5 [0, 1.5]\neps = 0.08 [0.01, 0.3]\na = 0.7 [0, 1]\nb = 0.8 [0, 1]', init: 'v=-1.2, w=-0.62', dt: 0.05, spf: 4 }, w: 270, h: 220 },
      { key: 'g', type: 'graph', x: 350, y: -20, w: 480, h: 200, props: { view: 'plot' } },
      { key: 'g2', type: 'graph', x: 350, y: 210, w: 480, h: 290, props: { view: 'phase' } }
    ],
    links: ls('cell g', 'cell g2'),
    check: { seconds: 20 }
  },
  thermostat: {
    title: 'A room, a heater and a slow sensor',
    nodes: [
      p('setpoint', 0, -60, 20, 10, 30),
      p('gain', 0, 30, 1, 0, 6),
      p('outside', 710, -110, 5, -10, 20),
      n('heat', 'flow', 250, 24, { eq: 'min(10, max(0, gain * (setpoint - reading)))', to: 'room' }),
      n('room', 'stock', 470, 10, { init: '5', nonneg: false, unit: 'degC' }),
      n('loss', 'flow', 710, 24, { eq: '0.1 * (room - outside)', from: 'room' }),
      n('reading', 'delay', 470, -130, { input: 'room', time: '3', kind: 'pipeline' }),
      g(0, 160, 860, 270)
    ],
    links: ls('setpoint heat +', 'gain heat +', 'reading heat -', 'room reading', 'room loss +', 'outside loss -', 'room g', 'heat g', 'reading g'),
    sim: { dt: 0.05, method: 'rk4', speed: 2, T: 80 },
    check: { seconds: 40, cases: [{ set: { gain: 0.3 }, last: { room: [16.1, 16.4] } }] }
  }
};
