// EDDY showcase: a guided tour of the interface, a montage of models, and a Game-of-Life finale that spells CREATE.
'use strict';
(() => {
  const $ = s => document.querySelector(s);
  const ui = E.ui;
  const T = (E.tour = { on: false });
  let ov,
    hole,
    card,
    timer = null,
    step = 0,
    steps = [],
    saved = null,
    paused = false,
    raf = 0;

  const wait = ms =>
    new Promise(r => {
      timer = setTimeout(r, ms);
    });
  const firstNode = pred => E.doc.nodes.find(pred);
  const nodeRect = n => {
    // screen rect of a node on the canvas
    const cv = $('#cv').getBoundingClientRect(),
      z = E.cam.z,
      [x, y] = E.view.toScreen(n.x, n.y);
    return { left: cv.left + x, top: cv.top + y, width: n.w * z, height: n.h * z };
  };
  const load = name => {
    const t = E.templates.find(x => x.name === name);
    if (t) E.io.loadTemplate(t);
  };
  const view = v => {
    if (ui.view !== v || $('#app').classList.contains('noside')) ui.setView(v);
    else ui.refresh();
  };
  const select = n => {
    E.sel.clear();
    if (n) E.sel.add(n.id);
    E.selLink = null;
    ui.refresh();
  };

  // ---------- the script ----------
  const UI = [
    {
      at: 'header .logo',
      t: 'EDDY',
      d: 'A workbench for complex systems: stocks and flows, dynamical systems, networks, agents, control loops, flowcharts. Everything runs live in the browser.',
      pre: () => load('Lorenz attractor')
    },
    {
      at: '#title',
      t: 'Document title',
      d: 'The name of the open model. Click to rename; it is saved with the JSON and printed on PNG exports.'
    },
    { at: '#show', t: 'Showcase', d: 'This tour. Press Esc at any time to stop, ← and → to step, space to pause.' },
    {
      at: '#cmd',
      t: 'Search',
      d: 'Press ⌘K to add any node or open any model by typing a few letters of its name.',
      pre: () => {
        ui.closeMenu?.();
      }
    },
    {
      at: '#undo',
      t: 'Undo and redo',
      d: 'Every edit is undoable with ⌘Z, including loading a template or clearing the canvas.',
      pad: [4, 32, 4, 4]
    },
    { at: '#tpl', t: 'Templates', d: 'Opens the gallery of ready-made models. Each card shows the model’s main view.' },
    {
      at: '#imp',
      t: 'Import and export',
      d: 'Models are plain JSON: import with ⌘O, export with ⌘S. The image button saves a PNG of the selection or the whole view.',
      pad: [4, 64, 4, 4]
    },
    {
      at: '#tgs',
      t: 'Side bar and theme',
      d: 'Hide the side bar with ⌘B for more canvas; the last button switches light and dark.',
      pad: [4, 32, 4, 4]
    },
    {
      at: '#act',
      t: 'Activity bar',
      d: 'Switches what the side bar shows: add nodes, inspect, outline, theory and templates.'
    },
    {
      at: '#act [data-view="add"]',
      t: 'Add nodes',
      d: 'The node library, grouped by kind. Drag a node onto the canvas or click it to drop it in the middle.',
      pre: () => view('add')
    },
    {
      at: '#side',
      t: 'Library',
      d: 'Stocks, flows and variables for system dynamics; ODEs, maps and noise; networks, automata and agents; plots and phase portraits; control blocks; flowchart symbols; notes and frames.'
    },
    {
      at: '#act [data-view="inspect"]',
      t: 'Inspect',
      d: 'With nothing selected: the model and simulation settings. With a node selected: its equations and parameters, all editable while it runs.',
      pre: () => {
        select(firstNode(n => n.type === 'ode'));
        view('inspect');
      }
    },
    {
      at: '#side',
      t: 'Inspector',
      d: 'Here the Lorenz ODE: three equations, parameters σ, ρ, β, the step size and solver. Change ρ and every connected view reacts at once.'
    },
    {
      node: n => n.type === 'ode',
      t: 'A node',
      d: 'Nodes are live: this one integrates its equations every frame. The header shows its kind and state; ports on the sides take links.'
    },
    {
      node: n => E.kind(n) === 'phase',
      t: 'Views',
      d: 'One Graph node draws whatever is linked to it, or the expressions you type. Here it shows the phase portrait of the same system.'
    },
    {
      at: '#act [data-view="outline"]',
      t: 'Outline',
      d: 'Every node on the canvas as a list, with live values. Click one to jump to it.',
      pre: () => {
        select(null);
        view('outline');
      }
    },
    {
      at: '#act [data-view="theory"]',
      t: 'Theory',
      d: 'Notes for the selected block: the idea, a figure, how to read it, things to try, references, and the math formulation.',
      pre: () => {
        select(firstNode(n => n.type === 'ode'));
        view('theory');
      }
    },
    {
      at: '#side',
      t: 'Theory panel',
      d: 'Figures are generated from the same math as the blocks. The formulation at the end is the precise statement of what the block computes.',
      scroll: '.tex'
    },
    {
      at: '#tplb',
      t: 'Templates tab',
      d: 'The gallery in the side bar: a live preview on every card; open one for its description, what to look for, and USE.',
      pre: () => {
        E.gallery.open = null;
        view('templates');
      }
    },
    {
      at: '.dock',
      t: 'Zoom and time',
      d: 'Zoom, 100%, fit everything, shortcuts. On the left, the simulation clock. Scroll to pan, ⌘ + scroll to zoom.',
      pre: () => view('inspect')
    },
    {
      at: '#wrap',
      t: 'Canvas',
      d: 'Drag from a port to link nodes; drag empty space to select; double-click to add. Links carry signs (+ / −) and loops get R and B labels.'
    }
  ];
  const SHOW = [
    ['Lorenz in 3D', 'Deterministic chaos: three equations, a strange attractor.'],
    ['Repressilator', 'Three genes that repress each other in a ring oscillate.'],
    ['Kuramoto sync on small world', 'Coupled oscillators fall into step past a critical coupling.'],
    ['Game of Life', 'Four rules on a grid: gliders, oscillators, still lifes.'],
    ['Turing patterns', 'Reaction and diffusion make spots and stripes.'],
    ['Flocking', 'Alignment, cohesion and separation: a flock with no leader.'],
    ['Ising criticality', 'Spins near the critical temperature: clusters at every scale.'],
    ['Beer distribution game', 'Order delays turn steady demand into the bullwhip.'],
    ['Netflix: price shock and content flywheel', 'A price rise, a dip in subscribers, and the content flywheel.'],
    ['SVB bank run (2023)', 'Withdrawals feed panic; liquid assets cross zero within days.'],
    ['Thermostat: relay vs PID', 'Bang-bang control chatters; PID settles.'],
    ['Bubble sort', 'Flowcharts run: a token walks the chart and the array sorts.'],
    ['Transformer (GPT-2 small)', 'Architectures as flowcharts: attention, MLP and residual adds.']
  ].filter(([n]) => E.templates.some(t => t.name === n && E.shownTpl(t))); // never route the tour to a hidden template

  // ---------- overlay ----------
  const build = () => {
    ov = document.createElement('div');
    ov.id = 'tour';
    ov.innerHTML = `<div class="hole"></div><div class="tcard"><div class="tk"></div><div class="tt"></div><div class="td"></div><div class="tbar"><i></i></div><div class="tb2"><button data-a="prev">←</button><button data-a="pause">pause</button><button data-a="next">next →</button><span></span><button data-a="learn" class="rs">build one yourself</button><button data-a="restore" class="rs">back to my model</button><button data-a="stop">end tour</button></div></div>`;
    document.body.append(ov);
    hole = ov.querySelector('.hole');
    card = ov.querySelector('.tcard');
    ov.querySelector('.tb2').onclick = e => {
      const a = e.target.dataset.a;
      if (a === 'stop') T.stop();
      if (a === 'learn') {
        T.stop(true);
        E.guide.start();
      }
      if (a === 'restore') T.stop(false, true);
      if (a === 'next') go(step + 1);
      if (a === 'prev') go(step - 1);
      if (a === 'pause') togglePause();
    };
  };
  const place = (r, pad = [6, 6, 6, 6]) => {
    if (!r) {
      hole.style.cssText = 'left:50%;top:50%;width:0;height:0';
      card.style.left = innerWidth / 2 - 170 + 'px';
      card.style.top = innerHeight / 2 - 80 + 'px';
      return;
    }
    const L = r.left - pad[3],
      Tp = r.top - pad[0],
      Wd = r.width + pad[1] + pad[3],
      Ht = r.height + pad[0] + pad[2];
    Object.assign(hole.style, { left: L + 'px', top: Tp + 'px', width: Wd + 'px', height: Ht + 'px' });
    const cw = 340,
      ch = card.offsetHeight || 150;
    let x, y;
    if (Tp + Ht + ch + 16 < innerHeight) {
      y = Tp + Ht + 12;
      x = L;
    } else if (Tp - ch - 12 > 0) {
      y = Tp - ch - 12;
      x = L;
    } else if (L + Wd + cw + 16 < innerWidth) {
      x = L + Wd + 12;
      y = Tp;
    } else {
      x = L - cw - 12;
      y = Tp;
    }
    if (r.width > innerWidth * 0.5 && r.height > innerHeight * 0.5) {
      x = r.left + r.width - cw - 24;
      y = r.top + r.height - ch - 60;
    }
    card.style.left = Math.max(10, Math.min(innerWidth - cw - 10, x)) + 'px';
    card.style.top = Math.max(10, Math.min(innerHeight - ch - 10, y)) + 'px';
  };
  const text = (k, t, d, dur) => {
    card.querySelector('.tk').textContent = k;
    card.querySelector('.tt').textContent = t;
    card.querySelector('.td').textContent = d;
    const bar = card.querySelector('.tbar i');
    bar.style.transition = 'none';
    bar.style.width = '0';
    void bar.offsetWidth;
    bar.style.transition = `width ${dur}ms linear`;
    bar.style.width = '100%';
    card.querySelector('.tb2 span').textContent = `${Math.min(step + 1, steps.length)} / ${steps.length}`;
  };

  // ---------- readiness: wait until an element's box stops moving (side bar transitions, fit, layout) ----------
  const settle = (getEl, max = 900) =>
    new Promise(res => {
      let last = null,
        same = 0,
        done = false;
      const t0 = performance.now();
      const end = () => {
        if (!done) {
          done = true;
          res();
        }
      };
      setTimeout(end, max + 50); // rAF can stall in a hidden tab
      const f = () => {
        if (done) return;
        const el = getEl(),
          r = el && el.getBoundingClientRect();
        const k = r ? [r.left, r.top, r.width, r.height].map(Math.round).join() : null;
        same = k && k === last ? same + 1 : 0;
        last = k;
        if (same >= 3 || performance.now() - t0 > max) end();
        else requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
    });

  // ---------- steps ----------
  let tok = 0;
  const run = async s => {
    const my = ++tok;
    const live = () => T.on && my === tok;
    clearTimeout(timer);
    cancelAnimationFrame(raf);
    ov.classList.remove('final', 'dim0');
    if (s.kind === 'ui') {
      s.pre?.();
      await settle(() => (s.node ? $('#wrap') : $(s.at)));
      await settle(() => $('#wrap'));
      if (!live()) return;
      let r = null;
      if (s.node) {
        const n = firstNode(s.node);
        if (n) {
          r = nodeRect(n);
        }
      } else {
        const el = $(s.at);
        if (el) {
          if (s.scroll) el.querySelector(s.scroll)?.scrollIntoView({ block: 'center' });
          r = el.getBoundingClientRect();
        }
      }
      ov.classList.toggle('dim0', false);
      text('THE INTERFACE', s.t, s.d, s.dur);
      place(r, s.pad);
    } else if (s.kind === 'model') {
      view('templates');
      E.gallery.open = null;
      load(s.name);
      ui.showSide(false);
      await settle(() => $('#wrap'));
      if (!live()) return;
      E.view.fit?.();
      text('MODELS · ' + (E.templates.find(t => t.name === s.name)?.group || ''), s.name, s.d, s.dur);
      ov.classList.add('dim0');
      place(null);
      card.style.left = '24px';
      card.style.top = innerHeight - card.offsetHeight - 24 + 'px';
    } else if (s.kind === 'final') {
      return finale();
    }
    if (!paused) {
      await wait(s.dur);
      if (live() && !paused) go(step + 1);
    }
  };
  const go = i => {
    if (!T.on) return;
    step = Math.max(0, Math.min(steps.length - 1, i));
    run(steps[step]);
  };
  const togglePause = () => {
    paused = !paused;
    ov.querySelector('[data-a="pause"]').textContent = paused ? 'play' : 'pause';
    ov.querySelector('.tbar i').style.animationPlayState = paused ? 'paused' : 'running';
    if (!paused) go(step + 1);
    else {
      clearTimeout(timer);
      const b = ov.querySelector('.tbar i');
      b.style.width = getComputedStyle(b).width;
      b.style.transition = 'none';
    }
  };

  // ---------- finale: Game of Life → CREATE ----------
  const FONT = {
    // 5×7
    C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
    R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
    E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
    A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
    T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100']
  };
  const finale = async () => {
    const my0 = tok;
    E.io.load({ nodes: [], links: [], title: 'untitled' });
    E.setAllRunning(false);
    ui.showSide(false);
    select(null);
    ov.classList.add('final');
    place(null);
    text(
      'YOUR TURN',
      'A blank canvas',
      'Every model in the tour started here. Add a node, link two, press play.',
      7200
    );
    card.querySelector('.tb2').classList.add('end');
    await settle(() => $('#wrap'), 1200);
    if (!T.on || my0 !== tok) return; // let the side bar finish closing
    const host = $('#wrap');
    let cvs = host.querySelector('canvas.gol');
    if (!cvs) {
      cvs = document.createElement('canvas');
      cvs.className = 'gol';
      host.append(cvs);
    }
    const wrap = { width: host.clientWidth, height: host.clientHeight };
    const dpr = Math.min(2, devicePixelRatio || 1);
    cvs.width = wrap.width * dpr;
    cvs.height = wrap.height * dpr;
    const g = cvs.getContext('2d');
    g.scale(dpr, dpr);
    const word = 'CREATE',
      sc = 2; // each font pixel = sc×sc cells
    const cell = Math.max(
      4,
      Math.floor(Math.min(wrap.width / (word.length * 6 * sc + 14), wrap.height / (7 * sc + 22)))
    );
    const W = Math.floor(wrap.width / cell),
      H = Math.floor(wrap.height / cell);
    const tgt = new Uint8Array(W * H),
      ox = Math.floor((W - (word.length * 6 - 1) * sc) / 2),
      oy = Math.floor((H - 7 * sc) / 2);
    [...word].forEach((ch, k) =>
      FONT[ch].forEach((row, y) =>
        [...row].forEach((b, x) => {
          if (b === '1')
            for (let a = 0; a < sc; a++)
              for (let c = 0; c < sc; c++) tgt[(oy + y * sc + a) * W + ox + (k * 6 + x) * sc + c] = 1;
        })
      )
    );
    let s = new Uint8Array(W * H);
    for (let i = 0; i < s.length; i++) s[i] = Math.random() < 0.3 ? 1 : 0;
    const life = () => {
      const n = new Uint8Array(W * H);
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          let c = 0;
          for (let dy = -1; dy <= 1; dy++)
            for (let dx = -1; dx <= 1; dx++) if (dx || dy) c += s[((y + dy + H) % H) * W + ((x + dx + W) % W)];
          const i = y * W + x;
          n[i] = c === 3 || (s[i] && c === 2) ? 1 : 0;
        }
      s = n;
    };
    const ink = '#111',
      bg = '#fafafa',
      soft = '#c9c9c6'; // drawn light; html.dark inverts it like the main canvas
    const draw = age => {
      g.fillStyle = bg;
      g.fillRect(0, 0, wrap.width, wrap.height);
      g.fillStyle = soft;
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++)
          if (tgt[y * W + x] && age > 0.55) g.fillRect(x * cell + cell / 2 - 0.6, y * cell + cell / 2 - 0.6, 1.2, 1.2);
      g.fillStyle = ink;
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) if (s[y * W + x]) g.fillRect(x * cell + 0.5, y * cell + 0.5, cell - 1, cell - 1);
    };
    if (E.reduced) {
      s.set(tgt);
      draw(1);
      ov.classList.add('done');
      return;
    }
    const t0 = performance.now(),
      D1 = 3200,
      D2 = 3600;
    let last = 0,
      gen = 0;
    const my = tok;
    const loop = now => {
      if (!T.on || my !== tok) return;
      const el = now - t0;
      if (now - last > (el < D1 ? 70 : 90)) {
        last = now;
        gen++;
        if (el < D1)
          life(); // free Life soup
        else {
          // Life with a pull toward the letters, strengthening until the word is exact
          const k = Math.min(1, (el - D1) / D2),
            p = k * k * 0.9 + 0.04;
          if (k < 0.85) life();
          for (let i = 0; i < s.length; i++) if (s[i] !== tgt[i] && Math.random() < p) s[i] = tgt[i];
          if (k >= 1) {
            s.set(tgt);
            draw(1);
            ov.classList.add('done');
            return;
          }
        }
        draw(Math.min(1, el / (D1 + D2)));
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  };

  // ---------- control ----------
  T.start = () => {
    if (T.on) return;
    T.on = true;
    paused = false;
    saved = { doc: JSON.parse(JSON.stringify(E.doc)), view: ui.view, side: !$('#app').classList.contains('noside') };
    if (!ov) build();
    ov.classList.remove('final', 'done', 'dim0');
    document.querySelector('#wrap canvas.gol')?.remove();
    ov.style.display = '';
    card.querySelector('.tb2').classList.remove('end');
    steps = UI.map(s => ({ kind: 'ui', dur: 4600, ...s })).concat(
      SHOW.map(([name, d]) => ({ kind: 'model', name, d, dur: 4200 })),
      [{ kind: 'final' }]
    );
    if (!saved.side) ui.showSide(true);
    go(0);
  };
  T.stop = (keepBlank, restore) => {
    if (!T.on) return;
    T.on = false;
    clearTimeout(timer);
    cancelAnimationFrame(raf);
    ov.style.display = 'none';
    const gc = document.querySelector('#wrap canvas.gol');
    if (gc) {
      gc.style.opacity = '0';
      setTimeout(() => gc.remove(), 650);
    }
    const fin = steps[step]?.kind === 'final' && !restore;
    if (!fin && saved && !keepBlank) {
      E.io.load(saved.doc);
      ui.view = saved.view;
      ui.showSide(saved.side);
      E.commit?.();
    }
    if (fin) ui.showSide(true);
    ui.refresh();
  };
  addEventListener(
    'keydown',
    e => {
      if (!T.on) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.preventDefault();
        T.stop();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        go(step + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        go(step - 1);
      } else if (e.key === ' ') {
        e.preventDefault();
        togglePause();
      }
    },
    true
  );
  addEventListener('resize', () => {
    if (T.on && steps[step]?.kind === 'ui') run(steps[step]);
  });
  const b = $('#show');
  if (b) b.onclick = () => T.start();
})();
