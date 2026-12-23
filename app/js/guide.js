// EDDY guided first model: build logistic growth yourself in about a minute. Each step checks the
// canvas every 400 ms and moves on by itself when the check passes. Start with E.guide.start() or #learn.
(() => {
  const G = (E.guide = { on: false });
  let card,
    timer = 0,
    i = 0,
    t0 = 0;
  const named = (type, nm) => E.doc.nodes.find(n => n.type === type && n.props.name === nm);
  const stock = () => E.doc.nodes.find(n => n.type === 'stock');
  const flowInto = s => s && E.doc.nodes.find(n => n.type === 'flow' && n.props.to === s.id);
  const linked = (a, b) => a && b && E.doc.links.some(l => l.from === a.id && l.to === b.id);
  const uses = (eq, nm) => new RegExp('(^|[^\\w])' + nm.replace(/[^\w]/g, '') + '([^\\w]|$)').test(eq || '');
  const STEPS = [
    [
      'Add a stock',
      'Press <kbd>S</kbd>, or drag <b>Stock</b> from the Add panel. A stock is something that accumulates.',
      () => !!stock()
    ],
    [
      'Name it',
      'Select the stock and, in the inspector, call it <b>P</b> (population) with initial value <b>10</b>.',
      () => {
        const s = stock();
        return s && s.props.name && s.props.name !== 'stock' && String(s.props.init).trim() !== '100';
      }
    ],
    [
      'Add a flow into it',
      'Press <kbd>F</kbd> for a flow, then drag from the flow to P. A flow is a rate that fills the stock.',
      () => !!flowInto(stock())
    ],
    [
      'Add two parameters',
      'Press <kbd>P</kbd> twice. Name one <b>r</b> (value 0.5, growth rate) and the other <b>K</b> (value 100, capacity).',
      () => !!named('param', 'r') && !!named('param', 'K')
    ],
    [
      'Wire the flow',
      'Drag a link from P, from r and from K into the flow. Every name an equation uses needs a link in.',
      () => {
        const f = flowInto(stock());
        return linked(stock(), f) && linked(named('param', 'r'), f) && linked(named('param', 'K'), f);
      }
    ],
    [
      'Write the rate',
      'Select the flow and set its rate to <code>r * P * (1 - P / K)</code>: growth that slows as P nears K.',
      () => {
        const s = stock(),
          f = flowInto(s);
        return f && s && uses(f.props.eq, 'r') && uses(f.props.eq, 'K') && uses(f.props.eq, s.props.name) && !E.sd.err;
      }
    ],
    [
      'Add a graph',
      'Open Add → VIEWS → <b>Graph</b>, then link P into it.',
      () => E.doc.nodes.some(n => E.kind(n) === 'plot' && linked(stock(), n))
    ],
    [
      'Run it',
      'Press <kbd>Space</kbd>. Watch P bend into an S and level off at K.',
      () => {
        const s = stock(),
          K = named('param', 'K');
        const v = s && E.sd.vals && E.sd.vals[s.props.name];
        return E.anyRunning() && K && v > 0.9 * (+K.props.value || 100);
      }
    ]
  ];
  const paint = () => {
    if (!card) return;
    const done = i >= STEPS.length,
      secs = Math.round((performance.now() - t0) / 1000);
    card.innerHTML = '';
    const head = h(
      'div',
      { cls: 'gh' },
      h('b', {}, done ? 'DONE' : `STEP ${i + 1} OF ${STEPS.length}`),
      h('span', { cls: 'gt' }, secs + ' s'),
      h('button', { cls: 'gx', 'aria-label': 'close guide', on: { click: G.stop } }, '×')
    );
    const bar = h('div', { cls: 'gbar' });
    bar.style.setProperty('--p', (Math.min(i, STEPS.length) / STEPS.length) * 100 + '%');
    card.append(head, bar);
    if (done) {
      card.append(
        h('div', { cls: 'gtt' }, `Logistic growth in ${secs} s`),
        h(
          'p',
          {},
          'P grows almost exponentially while it is small, then the (1 − P/K) term brakes it: a reinforcing loop meeting a balancing one. Try r = 3 with method Euler and a large dt to see it overshoot.'
        ),
        h(
          'div',
          { cls: 'gbtn btns' },
          E.ui.btn(
            'COMPARE WITH TEMPLATE',
            () => {
              const t = E.templates.find(x => x.name === 'Logistic growth');
              G.stop();
              if (t) window.open(location.pathname + '#tpl=' + encodeURIComponent(t.name), '_blank', 'noopener');
            },
            'pri'
          ),
          E.ui.btn('CLOSE', G.stop)
        )
      );
    } else {
      const [title, body] = STEPS[i];
      const p = h('p');
      p.innerHTML = body;
      card.append(
        h('div', { cls: 'gtt' }, title),
        p,
        h(
          'div',
          { cls: 'gbtn btns' },
          E.ui.btn('SKIP STEP', () => {
            i++;
            paint();
          })
        )
      );
    }
  };
  const h = (tag, a = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(a)) {
      if (k === 'cls') el.className = v;
      else if (k === 'on') for (const [ev, f] of Object.entries(v)) el.addEventListener(ev, f);
      else el.setAttribute(k, v);
    }
    for (const c of kids.flat()) if (c != null) el.append(c);
    return el;
  };
  const tick = () => {
    if (!G.on) return;
    let moved = false;
    while (i < STEPS.length) {
      let ok = false;
      try {
        ok = STEPS[i][2]();
      } catch (e) {
        ok = false;
      }
      if (!ok) break;
      i++;
      moved = true;
    }
    if (moved || i < STEPS.length) paint();
    if (i >= STEPS.length) {
      clearInterval(timer);
      timer = 0;
    }
  };
  G.start = () => {
    if (E.tour && E.tour.on && E.tour.stop) E.tour.stop();
    E.io.load({ nodes: [], links: [], title: 'my first model' });
    E.ui.toast('blank canvas · ⌘Z brings your model back');
    if (E.ui.setView) E.ui.setView('add');
    G.on = true;
    i = 0;
    t0 = performance.now();
    if (!card) {
      card = h('div', { id: 'guide', role: 'dialog', 'aria-label': 'Guided first model', 'aria-live': 'polite' });
      document.body.append(card);
    }
    card.style.display = '';
    paint();
    clearInterval(timer);
    timer = setInterval(tick, 400);
  };
  G.stop = () => {
    G.on = false;
    clearInterval(timer);
    timer = 0;
    if (card) card.style.display = 'none';
  };
})();
