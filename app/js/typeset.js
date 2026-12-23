// EDDY typeset maths: a line of the calculator → a tree → HTML (inspector) or canvas (legend, exported figures).
'use strict';
(() => {
  const M = (E.mathset = {}),
    C = E.calc;
  const GREEK = {
    alpha: 'α',
    beta: 'β',
    gamma: 'γ',
    delta: 'δ',
    epsilon: 'ε',
    zeta: 'ζ',
    eta: 'η',
    theta: 'θ',
    kappa: 'κ',
    lambda: 'λ',
    mu: 'μ',
    nu: 'ν',
    xi: 'ξ',
    pi: 'π',
    PI: 'π',
    rho: 'ρ',
    sigma: 'σ',
    tau: 'τ',
    phi: 'φ',
    chi: 'χ',
    psi: 'ψ',
    omega: 'ω',
    Gamma: 'Γ',
    Delta: 'Δ',
    Theta: 'Θ',
    Lambda: 'Λ',
    Sigma: 'Σ',
    Phi: 'Φ',
    Psi: 'Ψ',
    Omega: 'Ω',
    infinity: '∞',
    Infinity: '∞'
  };
  const OP = { '<=': '≤', '>=': '≥', '!=': '≠', '==': '=', '&&': 'and', '||': 'or', '-': '−', '~': '∼', '%': 'mod' };
  const PREC = { '||': 1, '&&': 2, '==': 3, '!=': 3, '<': 3, '<=': 3, '>': 3, '>=': 3, '+': 4, '-': 4, '*': 5, '%': 5 };
  const POWFN = new Set(['sin', 'cos', 'tan', 'sec', 'csc', 'cot', 'sinh', 'cosh', 'tanh', 'log', 'ln']);
  // tree: a string token {s, i: italic, r: relation spacing}, or {row}, {fr: [a, b]}, {rt}, {b, sup, sub}, {big, lo, hi}
  const tk = (s, i, r) => ({ s, i: !!i, r: !!r }),
    row = (...a) => ({ row: a.flat().filter(Boolean) }),
    paren = a => row(tk('('), a, tk(')'));
  const name = w => {
    const m = w.match(/^([A-Za-z]+?)_?(\d+|_[A-Za-z0-9_]+)$/);
    const base = q => (GREEK[q] ? tk(GREEK[q], true) : tk(q, q.length === 1));
    return m ? { b: base(m[1]), sub: tk(m[2].replace(/^_/, '').replace(/_/g, ' '), /^_?[a-z]$/.test(m[2])) } : base(w);
  };
  const numTree = v => {
    const s = String(+v.toPrecision(12)),
      m = s.match(/^(.+)e([-+]?)(\d+)$/);
    return m ? row(tk(m[1] + '×'), { b: tk('10'), sup: tk((m[2] === '-' ? '−' : '') + m[3]) }) : tk(s);
  };
  const fnName = f => (f === 'log10' ? 'log' : f === 'log' ? 'ln' : f);
  const prec = n =>
    n.k === 'bin' ? (n.op === '/' || n.op === '^' ? 9 : PREC[n.op] || 0) : n.k === 'un' ? 4.5 : n.k === '?' ? 0 : 9;
  const tree = n => {
    const wrap = (a, p) => (prec(a) < p ? paren(tree(a)) : tree(a));
    const args = a => a.flatMap((q, i) => (i ? [tk(', '), tree(q)] : [tree(q)]));
    switch (n.k) {
      case 'num':
        return numTree(n.v);
      case 'id':
        return name(n.v);
      case 'un':
        return row(tk(n.op === '-' ? '−' : n.op === '!' ? 'not ' : ''), wrap(n.a, 5));
      case '?':
        return row(tree(n.a), tk(' if ', false), tree(n.c), tk(', else '), tree(n.b));
      case 'bin': {
        const { op, l, r } = n;
        if (op === '/') return { fr: [tree(l), tree(r)] };
        if (op === '^') {
          if (l.k === 'call' && POWFN.has(fnName(l.f)) && r.k === 'num' && r.v > 0)
            return row({ b: tk(fnName(l.f)), sup: tree(r) }, paren(row(args(l.args))));
          const simple = (l.k === 'id' || (l.k === 'num' && l.v >= 0)) && !(l.k === 'id' && name(l.v).sub);
          return { b: simple || l.k === 'call' ? tree(l) : paren(tree(l)), sup: tree(r) };
        }
        if (op === '*') {
          const word = q => q.k === 'id' && !GREEK[q.v] && q.v.replace(/_?\d+$/, '').length > 1,
            first = q => (q.k === 'bin' && (q.op === '*' || q.op === '^') ? first(q.l) : q),
            last = q => (q.k === 'bin' && q.op === '*' ? last(q.r) : q);
          const fnFirst = q =>
            (q.k === 'call' && fnName(q.f).length > 1) || (q.k === 'bin' && q.op === '^' && fnFirst(q.l));
          const dot =
            first(r).k === 'num' ||
            word(first(r)) ||
            word(last(l)) ||
            (last(l).k === 'num' && l.k === 'num' && r.k === 'num');
          return row(wrap(l, 5), tk(dot ? '·' : fnFirst(first(r)) ? '\u2009\u2009' : '\u200a'), wrap(r, 5.5));
        }
        const p = PREC[op] || 0;
        return row(wrap(l, p), tk(OP[op] || op, false, true), wrap(r, p + 0.1));
      }
      case 'call': {
        const f = fnName(n.f),
          a = n.args;
        if (f === 'sqrt' && a.length === 1) return { rt: tree(a[0]) };
        if (f === 'abs' && a.length === 1) return row(tk('|'), tree(a[0]), tk('|'));
        if (f === 'exp' && a.length === 1) return { b: tk('e', true), sup: tree(a[0]) };
        if (f === 'pow' && a.length === 2) return tree({ k: 'bin', op: '^', l: a[0], r: a[1] });
        if (f === 'fact' && a.length === 1) return row(wrap(a[0], 9), tk('!'));
        if (f === 'int' && a.length > 2) {
          const v = a.length === 4 ? a[1].v : 'x',
            [lo, hi] = a.slice(-2);
          return row({ big: '∫', lo: tree(lo), hi: tree(hi) }, tree(a[0]), tk('\u2009d'), name(v));
        }
        if (f === 'sum' && a.length === 4)
          return row({ big: '∑', lo: row(tree(a[1]), tk('='), tree(a[2])), hi: tree(a[3]) }, wrap(a[0], 5));
        if (f === 'deriv')
          return row(
            { fr: [tk('d', false), row(tk('d'), tk('x', true))] },
            paren(tree(a[0])),
            a[1] ? row(tk(' at '), tree(a[1])) : null
          );
        const d = f.match(/^((?:D_)+)(.+)$/);
        return row(
          d ? row(name(d[2]), tk('′'.repeat(d[1].length / 2))) : f.length === 1 ? name(f) : tk(f),
          paren(row(args(a)))
        );
      }
    }
    throw new Error('no form for ' + n.k);
  };
  // the tree of one calculator line; plain text when it does not parse (yet)
  M.line = (src, env) => {
    const { uni, splitTop, relations } = C.text,
      expr = s => tree(E.parse(C.normalise(s, env))),
      list = (a, f) => a.flatMap((q, i) => (i ? [tk(', '), f(q)] : [f(q)]));
    const part = s => {
      if (s[0] === '[' && s.endsWith(']'))
        return row(tk('['), list(splitTop(s.slice(1, -1), ',').filter(Boolean), expr), tk(']'));
      const tup = splitTop(s, ',');
      if (tup.length > 1) return row(list(tup, part));
      if (s[0] === '(' && s.endsWith(')')) {
        const q = splitTop(s.slice(1, -1), ',');
        if (q.length > 1) return paren(row(list(q, expr)));
      }
      return expr(s);
    };
    const rel = s => {
      const { parts, ops } = relations(s);
      return row(parts.flatMap((p, i) => (i ? [tk(OP[ops[i - 1]] || ops[i - 1], false, true), part(p)] : [part(p)])));
    };
    try {
      const m = uni(src).match(/^(.*?)\{(.+)\}\s*$/);
      if (!m) return rel(uni(src).trim());
      return row(rel(m[1].trim()), tk('\u2002{'), list(splitTop(m[2], ','), rel), tk('}'));
    } catch (e) {
      return tk(src);
    }
  };

  // ---------- HTML ----------
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  M.html = t => {
    if (!t) return '';
    if (t.row) return t.row.map(M.html).join('');
    if (t.fr) return `<span class="fr"><span>${M.html(t.fr[0])}</span><span>${M.html(t.fr[1])}</span></span>`;
    if (t.rt) return `√<span class="rt">${M.html(t.rt)}</span>`;
    if (t.big) return `<span class="op">${t.big}</span><sub>${M.html(t.lo)}</sub><sup>${M.html(t.hi)}</sup> `;
    if (t.b)
      return M.html(t.b) + (t.sub ? `<sub>${M.html(t.sub)}</sub>` : '') + (t.sup ? `<sup>${M.html(t.sup)}</sup>` : '');
    return t.r ? `<span class="rel">${esc(t.s)}</span>` : t.i ? `<i>${esc(t.s)}</i>` : esc(t.s);
  };

  // ---------- canvas ----------
  // a box: width, height above and below the baseline, and draw(ctx, x, baseline)
  const FACE = "'STIX Two Math','Cambria Math','Latin Modern Math','Times New Roman',serif";
  M.box = (ctx, t, z) => {
    const lay = (t, z) => {
      if (t.row) {
        const B = t.row.map(q => lay(q, z));
        return {
          w: B.reduce((s, b) => s + b.w, 0),
          up: Math.max(z * 0.7, ...B.map(b => b.up)),
          dn: Math.max(z * 0.22, ...B.map(b => b.dn)),
          draw(x, y) {
            for (const b of B) {
              b.draw(x, y);
              x += b.w;
            }
          }
        };
      }
      if (t.fr) {
        const [a, b] = t.fr.map(q => lay(q, z * 0.82)),
          w = Math.max(a.w, b.w) + z * 0.3,
          mid = z * 0.28;
        return {
          w: w + z * 0.2,
          up: mid + z * 0.12 + a.dn + a.up,
          dn: b.up + b.dn + z * 0.14 - mid,
          draw(x, y) {
            x += z * 0.1;
            a.draw(x + (w - a.w) / 2, y - mid - z * 0.12 - a.dn);
            b.draw(x + (w - b.w) / 2, y - mid + z * 0.14 + b.up);
            ctx.fillRect(x, y - mid - z * 0.03, w, Math.max(0.5, z * 0.06));
          }
        };
      }
      if (t.rt) {
        const a = lay(t.rt, z),
          h = a.up + z * 0.14,
          k = z * 0.55;
        return {
          w: a.w + k + z * 0.12,
          up: h + z * 0.05,
          dn: a.dn,
          draw(x, y) {
            ctx.save();
            ctx.setLineDash([]);
            ctx.strokeStyle = ctx.fillStyle;
            ctx.lineWidth = Math.max(0.5, z * 0.07);
            ctx.beginPath();
            ctx.moveTo(x + z * 0.05, y - z * 0.25);
            ctx.lineTo(x + z * 0.18, y - z * 0.32);
            ctx.lineTo(x + z * 0.32, y + a.dn * 0.7);
            ctx.lineTo(x + k, y - h);
            ctx.lineTo(x + k + a.w + z * 0.08, y - h);
            ctx.stroke();
            ctx.restore();
            a.draw(x + k + z * 0.02, y);
          }
        };
      }
      if (t.big) {
        const s = lay(tk(t.big), z * 1.35),
          lo = lay(t.lo, z * 0.62),
          hi = lay(t.hi, z * 0.62);
        return {
          w: s.w + Math.max(lo.w, hi.w) + z * 0.2,
          up: Math.max(s.up, z * 0.75 + hi.up),
          dn: Math.max(s.dn, z * 0.3 + lo.dn),
          draw(x, y) {
            s.draw(x, y + z * 0.1);
            hi.draw(x + s.w + z * 0.05, y - z * 0.75);
            lo.draw(x + s.w, y + z * 0.3);
          }
        };
      }
      if (t.b) {
        const b = lay(t.b, z),
          p = t.sup && lay(t.sup, z * 0.68),
          q = t.sub && lay(t.sub, z * 0.68),
          rise = Math.max(z * 0.36, b.up - z * 0.32);
        return {
          w: b.w + Math.max(p ? p.w : 0, q ? q.w : 0) + z * 0.06,
          up: Math.max(b.up, p ? rise + p.up : 0),
          dn: Math.max(b.dn, q ? z * 0.18 + q.dn : 0),
          draw(x, y) {
            b.draw(x, y);
            if (p) p.draw(x + b.w + z * 0.04, y - rise);
            if (q) q.draw(x + b.w + z * 0.02, y + z * 0.18);
          }
        };
      }
      const font = `${t.i ? 'italic ' : ''}${z}px ${FACE}`,
        pad = t.r ? z * 0.24 : 0;
      ctx.font = font;
      return {
        w: ctx.measureText(t.s).width + pad * 2,
        up: z * 0.7,
        dn: z * 0.22,
        draw(x, y) {
          ctx.font = font;
          ctx.fillText(t.s, x + pad, y);
        }
      };
    };
    ctx.save();
    const b = lay(t, z);
    ctx.restore();
    return b;
  };
  // drawn with the colour given, at a baseline
  M.draw = (ctx, b, x, y, c = '#000') => {
    ctx.save();
    ctx.fillStyle = c;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    b.draw(x, y);
    ctx.restore();
  };
})();
