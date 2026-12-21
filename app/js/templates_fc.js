// EDDY templates: runnable flowcharts. Real algorithms, and network architectures whose run counts their parameters.
'use strict';
(() => {
  const T = E.templates,
    add = (group, name, note, desc, build) => T.push({ group, name, note, desc, build, play: true });
  const vp = (doc, id, v) => {
    doc.nodes.find(q => q.id === id).vp = v;
    return id;
  };
  const note = (N, x, y, text, w = 420, h = 96) => N('note', x, y, { text }, w, h);
  // place by centre: shapes are laid out on a column grid
  const kit = () => {
    const b = E.tplB(),
      { doc, N, L } = b;
    const C = (type, cx, cy, props, w, h) => {
      const t = E.types[type];
      w = w || t.w;
      h = h || t.h;
      return N(type, cx - w / 2, cy - h / 2, props, w, h);
    };
    const A = (a, c, sign = '+', o = {}) => L(a, c, sign, Object.assign({ bend: 0 }, o));
    return { doc, N, L, C, A };
  };

  // ================= ALGORITHMS =================
  add(
    'ALGORITHMS',
    'Bubble sort',
    'nested loops, swaps, O(n²) comparisons',
    'Bubble sort as a runnable flowchart. The token walks the outer loop (i) and the inner loop (j), compares neighbours and swaps them. The Watch shows the array as bars with i and j marked; the plot counts comparisons and swaps, which grow as n² / 2.',
    () => {
      const { doc, N, L, C, A } = kit();
      const s = C('fc_start', 360, 40, {
        text: 'start',
        init: 'a = [7, 3, 9, 1, 6, 2, 8, 4, 5]\nn = len(a); i = 0; j = 0\ncomps = 0; swaps = 0',
        rate: 6
      });
      const d1 = C('fc_decision', 360, 150, { text: 'i < n − 1 ?', test: 'i < n - 1' }, 160, 84);
      const j0 = C('fc_process', 360, 255, { text: 'j = 0', do: 'j = 0' }, 150, 48);
      const d2 = C('fc_decision', 360, 365, { text: 'j < n − 1 − i ?', test: 'j < n - 1 - i' }, 170, 90);
      const d3 = C('fc_decision', 360, 490, { text: 'a[j] > a[j+1] ?', test: 'comps++, a[j] > a[j + 1]' }, 170, 90);
      const sw = C('fc_process', 360, 610, { text: 'swap a[j], a[j+1]', do: 'swap(a, j, j + 1); swaps++' }, 170, 50);
      const jp = C('fc_process', 120, 610, { text: 'j = j + 1', do: 'j++' }, 140, 48);
      const ip = C('fc_process', 630, 365, { text: 'i = i + 1', do: 'i++' }, 140, 48);
      const out = C(
        'fc_io',
        630,
        150,
        { text: 'print the sorted array', do: "print('sorted', a, 'in', comps, 'comparisons')" },
        190,
        52
      );
      const e = C('fc_end', 860, 150, { text: 'end' });
      A(s, d1);
      A(d1, j0, '+');
      A(d1, out, '-');
      A(j0, d2);
      A(d2, d3, '+');
      A(d2, ip, '-');
      A(d3, sw, '+');
      A(d3, jp, '-');
      A(sw, jp);
      A(jp, d2);
      A(ip, d1);
      A(out, e);
      const w = vp(doc, N('fc_watch', 760, 250, { only: 'a, i, j, comps, swaps' }, 340, 230), {});
      L(s, w);
      const p = vp(doc, N('plot', 760, 500, { vars: 'comps, swaps', legend: true }, 340, 180), {
        title: 'Work done',
        xl: 'steps'
      });
      L(s, p);
      note(
        N,
        40,
        680,
        '# BUBBLE SORT\nEach pass carries the largest remaining value to the end, so pass i can stop at n − 1 − i. Worst case n(n − 1)/2 comparisons. Edit a in the Start block’s setup and press RESTART.',
        520,
        90
      );
      return doc;
    }
  );

  add(
    'ALGORITHMS',
    'Binary search',
    'halve the interval: ⌈log₂ n⌉ probes',
    'Binary search on a sorted array. Each probe compares the middle element with the target and throws away half of the interval. The Watch marks lo, mid and hi on the array; the run prints how many probes it took (never more than ⌈log₂(n + 1)⌉). The target changes on every restart.',
    () => {
      const { doc, N, L, C, A } = kit();
      const s = C('fc_start', 360, 40, {
        text: 'start',
        init: 'a = [2, 5, 8, 12, 16, 23, 38, 56, 72, 91]\ntarget = randint(0, 1) ? a[randint(0, len(a) - 1)] : randint(1, 95)\nlo = 0; hi = len(a) - 1; mid = -1; probes = 0',
        rate: 3
      });
      const d1 = C('fc_decision', 360, 150, { text: 'lo ≤ hi ?', test: 'lo <= hi' });
      const m = C(
        'fc_process',
        360,
        265,
        { text: 'mid = ⌊(lo + hi) / 2⌋', do: 'mid = floor((lo + hi) / 2); probes++' },
        190,
        50
      );
      const d2 = C('fc_decision', 360, 380, { text: 'a[mid] = target ?', test: 'a[mid] === target' }, 170, 90);
      const d3 = C('fc_decision', 360, 500, { text: 'a[mid] < target ?', test: 'a[mid] < target' }, 170, 90);
      const lo = C('fc_process', 140, 615, { text: 'lo = mid + 1', do: 'lo = mid + 1' }, 150, 48);
      const hi = C('fc_process', 580, 615, { text: 'hi = mid − 1', do: 'hi = mid - 1' }, 150, 48);
      const jl = C('fc_join', 140, 150, { text: '' }, 28, 28),
        jr = C('fc_join', 580, 265, { text: '' }, 28, 28);
      const f = C(
        'fc_io',
        700,
        380,
        { text: 'found at mid', do: "print('found', target, 'at index', mid, 'after', probes, 'probes')" },
        180,
        52
      );
      const nf = C(
        'fc_io',
        700,
        150,
        { text: 'not found', do: "print(target, 'not in a after', probes, 'probes')" },
        160,
        52
      );
      const e = C('fc_end', 920, 265, { text: 'end' });
      A(s, d1);
      A(d1, m, '+');
      A(d1, nf, '-');
      A(m, d2);
      A(d2, f, '+');
      A(d2, d3, '-');
      A(d3, lo, '+');
      A(d3, hi, '-');
      A(lo, jl);
      A(jl, d1);
      A(hi, jr);
      A(jr, d1);
      A(f, e);
      A(nf, e);
      const w = vp(doc, N('fc_watch', 40, 700, { only: 'a, target, lo, mid, hi, probes' }, 560, 200), {});
      L(s, w);
      note(
        N,
        640,
        720,
        '# BINARY SEARCH\nThe interval [lo, hi] halves on every probe, so 10 items need at most 4. The invariant: if the target is in a, it is in a[lo..hi].',
        360,
        100
      );
      return doc;
    }
  );

  add(
    'ALGORITHMS',
    'Euclid’s algorithm',
    'gcd(a, b) = gcd(b, a mod b)',
    'The oldest algorithm still in use (Euclid, c. 300 BC). Replace (a, b) by (b, a mod b) until b is 0; a is then the greatest common divisor. The number of steps is at most about 5 × the digits of the smaller number (Lamé, 1844). New random inputs on every restart.',
    () => {
      const { doc, N, L, C, A } = kit();
      const s = C('fc_start', 300, 40, {
        text: 'start',
        init: 'a = randint(100, 5000); b = randint(50, 3000)\na0 = a; b0 = b; steps = 0',
        rate: 2
      });
      const d = C('fc_decision', 300, 150, { text: 'b ≠ 0 ?', test: 'b !== 0' });
      const p = C(
        'fc_process',
        300,
        280,
        { text: '(a, b) ← (b, a mod b)', do: 't = b; b = a % b; a = t; steps++' },
        200,
        52
      );
      const o = C(
        'fc_io',
        570,
        150,
        { text: 'gcd = a', do: "print('gcd(' + a0 + ', ' + b0 + ') =', a, 'in', steps, 'steps')" },
        160,
        52
      );
      const e = C('fc_end', 570, 270, { text: 'end' });
      A(s, d);
      A(d, p, '+');
      A(d, o, '-');
      A(p, d, '+', { bend: 0.55 });
      A(o, e);
      const w = vp(doc, N('fc_watch', 40, 360, { only: 'a0, b0, a, b, steps' }, 400, 130), {});
      L(s, w);
      return doc;
    }
  );

  add(
    'ALGORITHMS',
    'Newton’s method for √S',
    'quadratic convergence: digits double each step',
    'Newton–Raphson on f(x) = x² − S. Each step replaces x by (x + S/x) / 2. The plot (log scale) shows the error |x² − S| collapsing: the number of correct digits roughly doubles per step, the signature of quadratic convergence.',
    () => {
      const { doc, N, L, C, A } = kit();
      const s = C('fc_start', 300, 40, {
        text: 'start',
        init: 'S = randint(2, 999); x = S; it = 0; err = abs(x * x - S)',
        rate: 2
      });
      const d = C('fc_decision', 300, 150, { text: '|x² − S| > 10⁻¹² ?', test: 'err > 1e-12' }, 180, 90);
      const p = C(
        'fc_process',
        300,
        285,
        { text: 'x ← (x + S / x) / 2', do: 'x = (x + S / x) / 2; it++; err = abs(x * x - S)' },
        200,
        52
      );
      const o = C(
        'fc_io',
        580,
        150,
        { text: 'print √S', do: "print('√' + S + ' =', x, 'after', it, 'steps')" },
        160,
        52
      );
      const e = C('fc_end', 580, 270, { text: 'end' });
      A(s, d);
      A(d, p, '+');
      A(d, o, '-');
      A(p, d, '+', { bend: 0.55 });
      A(o, e);
      const w = vp(doc, N('fc_watch', 40, 360, { only: 'S, x, it, err' }, 300, 110), {});
      L(s, w);
      const pl = vp(doc, N('plot', 380, 360, { vars: 'err', logy: true }, 380, 200), {
        title: 'Error |x² − S|',
        xl: 'steps'
      });
      L(s, pl);
      return doc;
    }
  );

  add(
    'ALGORITHMS',
    'TCP congestion control (AIMD)',
    'slow start, additive increase, halve on loss',
    'How the internet shares bandwidth (Jacobson 1988, TCP Reno). Each round trip the sender grows its window: doubling in slow start, +1 in congestion avoidance. A loss (the window overshoots the link’s capacity) halves it. The plot shows the famous sawtooth; AIMD is what makes competing flows converge to a fair share.',
    () => {
      const { doc, N, L, C, A } = kit();
      const s = C('fc_start', 360, 40, {
        text: 'connect',
        init: 'cwnd = 1; ssthresh = 64; capacity = 40\nrtt = 0; drops = 0',
        rate: 14,
        loop: false,
        maxSteps: 1e6
      });
      const snd = C('fc_process', 360, 140, { text: 'send cwnd packets, wait one RTT', do: 'rtt++' }, 220, 52);
      const dl = C('fc_decision', 360, 270, { text: 'loss ?', test: 'cwnd > capacity + randint(-3, 3)' }, 150, 84);
      const md = C(
        'fc_process',
        640,
        270,
        {
          text: 'ssthresh = cwnd / 2, cwnd = ssthresh',
          do: 'ssthresh = max(2, floor(cwnd / 2)); cwnd = ssthresh; drops++'
        },
        220,
        56
      );
      const ds = C('fc_decision', 360, 410, { text: 'cwnd < ssthresh ?', test: 'cwnd < ssthresh' }, 170, 90);
      const ss = C(
        'fc_process',
        640,
        410,
        { text: 'slow start: cwnd × 2', do: 'cwnd = min(ssthresh, cwnd * 2)' },
        190,
        50
      );
      const ca = C('fc_process', 360, 540, { text: 'avoidance: cwnd + 1', do: 'cwnd = cwnd + 1' }, 190, 50);
      const j = C('fc_join', 900, 140, { text: '' }, 28, 28);
      A(s, snd);
      A(snd, dl);
      A(dl, md, '+');
      A(dl, ds, '-');
      A(ds, ss, '+');
      A(ds, ca, '-');
      A(md, j);
      A(ss, j);
      A(ca, j, '+', { bend: 0.25 });
      A(j, snd);
      const pl = vp(
        doc,
        N('plot', 40, 620, { vars: 'cwnd, ssthresh, capacity', legend: true, window: 120 }, 560, 220),
        { title: 'Congestion window (packets)', xl: 'steps' }
      );
      L(s, pl);
      note(
        N,
        640,
        640,
        '# AIMD\nAdditive increase, multiplicative decrease. Lower capacity in the Start setup and the sawtooth shrinks; the time between losses grows with the window, which is why long fat pipes needed CUBIC and BBR.',
        380,
        120
      );
      return doc;
    }
  );

  // ================= ARCHITECTURES =================
  add(
    'ARCHITECTURES',
    'Transformer (GPT-2 small)',
    'decoder-only: run it to count the 124 M parameters',
    'A decoder-only transformer drawn as a runnable flowchart. The token passes the embeddings, then loops through L blocks of LayerNorm, masked multi-head attention, a residual add, LayerNorm, a feed-forward net and a second residual add (dashed arrows are the residual paths). Each block adds its parameter count, so a full run gives the real total: 124,439,808 for GPT-2 small. Change d, L, h, n in the setup to size other models (d = 12288, L = 96, n = 2048 gives GPT-3’s 175 B).',
    () => {
      const { doc, N, L, C, A } = kit(),
        X = 400,
        W = 220;
      const s = C('fc_start', X, 30, {
        text: 'token ids  (n)',
        init: 'n = 1024; d = 768; heads = 12; L = 12; V = 50257\nd_ff = 4 * d; layer = 0; params = 0; flops = 0; shape = [n]',
        rate: 3
      });
      const emb = C(
        'fc_store',
        X,
        115,
        { text: 'token embedding  V × d', tint: 'embed', do: 'params += V * d; shape = [n, d]' },
        W,
        66
      );
      const pos = C(
        'fc_process',
        X,
        205,
        { text: '+ positional embedding  n × d', tint: 'embed', do: 'params += n * d' },
        W,
        48
      );
      const d = C('fc_decision', X, 300, { text: 'layer < L ?', test: 'layer < L' }, 160, 80);
      const x0 = C('fc_join', X, 385, { text: 'x', size: 12 }, 34, 34);
      const ln1 = C('fc_process', X, 450, { text: 'LayerNorm', tint: 'norm', do: 'params += 2 * d' }, W, 40);
      const att = C(
        'fc_sub',
        X,
        525,
        {
          text: 'masked multi-head attention  (h heads)',
          tint: 'attention',
          do: 'params += 4 * d * d + 4 * d\nflops += 2 * 4 * n * d * d + 2 * 2 * n * n * d'
        },
        W,
        58
      );
      const r1 = C('fc_join', X, 605, { text: '+' }, 34, 34);
      const ln2 = C('fc_process', X, 670, { text: 'LayerNorm', tint: 'norm', do: 'params += 2 * d' }, W, 40);
      const ffn = C(
        'fc_sub',
        X,
        745,
        {
          text: 'feed-forward  d → 4d → d, GELU',
          tint: 'ffn',
          do: 'params += 2 * d * d_ff + d_ff + d\nflops += 2 * 2 * n * d * d_ff'
        },
        W,
        58
      );
      const r2 = C('fc_join', X, 825, { text: '+', do: 'layer++' }, 34, 34);
      const lnf = C('fc_process', 700, 300, { text: 'final LayerNorm', tint: 'norm', do: 'params += 2 * d' }, 200, 40);
      const lin = C(
        'fc_process',
        700,
        380,
        { text: 'linear → vocab (tied to the embedding)', tint: 'output', do: 'shape = [n, V]' },
        200,
        52
      );
      const sm = C('fc_process', 700, 460, { text: 'softmax', tint: 'output', do: '' }, 200, 40);
      const o = C(
        'fc_io',
        700,
        540,
        {
          text: 'next-token probabilities',
          do: "print('parameters:', params, ' forward GFLOPs:', round(flops / 1e9))"
        },
        210,
        52
      );
      const e = C('fc_end', 700, 625, { text: 'end' });
      A(s, emb);
      A(emb, pos);
      A(pos, d);
      A(d, x0, '+');
      A(x0, ln1);
      A(ln1, att);
      A(att, r1);
      A(r1, ln2);
      A(ln2, ffn);
      A(ffn, r2);
      A(r2, d, '+', { bend: -0.42 });
      A(d, lnf, '-');
      A(lnf, lin);
      A(lin, sm);
      A(sm, o);
      A(o, e);
      A(x0, r1, '+', { dash: true, bend: -0.75 });
      A(r1, r2, '+', { dash: true, bend: -0.75 });
      N('text', X + 125, 590, { text: 'residual', size: 10 }, 70, 20);
      const w = vp(doc, N('fc_watch', 860, 60, { only: 'layer, L, params, flops, shape, d' }, 320, 150), {});
      L(s, w);
      const p = vp(doc, N('plot', 860, 240, { vars: 'params' }, 320, 190), { title: 'Parameters so far', xl: 'steps' });
      L(s, p);
      note(
        N,
        860,
        460,
        '# WHERE THE PARAMETERS LIVE\nEmbeddings are 31% of GPT-2 small; each block is 12d² (4d² attention, 8d² feed-forward). Attention FLOPs grow with n², the rest with n. Vaswani et al., Attention is all you need (2017).',
        320,
        150
      );
      return doc;
    }
  );

  add(
    'ARCHITECTURES',
    'Convolutional net (LeNet-5)',
    'feature maps shrink, channels grow: shapes and params',
    'LeCun’s LeNet-5 (1998) for 32 × 32 digit images, as a runnable flowchart. Each block updates the tensor shape H × W × C and adds its parameters: convolutions share a small kernel across the image, so they are cheap; the fully connected layers hold most of the 61,706 weights (with every C3 map connected to every S2 map).',
    () => {
      const { doc, N, L, C, A } = kit(),
        X = 300,
        W = 240;
      const s = C('fc_start', X, 30, {
        text: 'image 32 × 32 × 1',
        init: "H = 32; W = 32; C = 1; params = 0; shape = '32×32×1'",
        rate: 2
      });
      const rows = [
        [
          'fc_sub',
          'C1  conv 5×5, 6 maps',
          'conv',
          "params += (5 * 5 * C + 1) * 6; H = H - 5 + 1; W = W - 5 + 1; C = 6; shape = H + '×' + W + '×' + C"
        ],
        ['fc_process', 'S2  avg-pool 2×2', 'pool', "H = H / 2; W = W / 2; shape = H + '×' + W + '×' + C"],
        [
          'fc_sub',
          'C3  conv 5×5, 16 maps',
          'conv',
          "params += (5 * 5 * C + 1) * 16; H = H - 5 + 1; W = W - 5 + 1; C = 16; shape = H + '×' + W + '×' + C"
        ],
        ['fc_process', 'S4  avg-pool 2×2', 'pool', "H = H / 2; W = W / 2; shape = H + '×' + W + '×' + C"],
        [
          'fc_sub',
          'C5  conv 5×5, 120 maps',
          'conv',
          "params += (5 * 5 * C + 1) * 120; H = H - 5 + 1; W = W - 5 + 1; C = 120; shape = H + '×' + W + '×' + C"
        ],
        [
          'fc_sub',
          'F6  fully connected 84',
          'ffn',
          "params += (H * W * C + 1) * 84; H = 1; W = 1; C = 84; shape = '84'"
        ],
        [
          'fc_sub',
          'output  fully connected 10',
          'output',
          "params += (H * W * C + 1) * 10; H = 1; W = 1; C = 10; shape = '10'"
        ]
      ];
      let prev = s,
        y = 110;
      for (const [ty, text, tint, code] of rows) {
        const id = C(ty, X, y, { text, tint, do: code }, W, 50);
        A(prev, id);
        prev = id;
        y += 80;
      }
      const o = C('fc_io', X, y, { text: 'softmax → digit 0…9', do: "print('parameters:', params)" }, W, 52);
      const e = C('fc_end', X, y + 85, { text: 'end' });
      A(prev, o);
      A(o, e);
      const w = vp(doc, N('fc_watch', 480, 60, { only: 'shape, H, W, C, params' }, 300, 120), {});
      L(s, w);
      const p = vp(doc, N('plot', 480, 210, { vars: 'params, H', legend: true }, 300, 190), {
        title: 'Parameters and map size',
        xl: 'steps'
      });
      L(s, p);
      return doc;
    }
  );
})();
