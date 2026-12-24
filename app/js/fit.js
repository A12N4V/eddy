// EDDY fit: estimate the parameters of a model from measured data. fit_src.js says what can be fitted.
// Bounded least squares (Levenberg–Marquardt) from several starts, with uncertainty and a held-back test.
//   doc.fit = { of, csv, map: { column: element }, free: { name: [lo, hi] }, t0, hold, weight }
//   of = the id of a block; empty for the stock-and-flow model
'use strict';
(() => {
  const F = (E.fit = { last: null, job: null }),
    R = E.R;
  const num = v => (v === '' || v === null || v === undefined ? NaN : +v);

  // ---------- data ----------
  const DAY = 864e5,
    ISO = /^\d{4}-\d{2}-\d{2}$/,
    MISSING = /^(|na|nan|null|n\/a|\.|-)$/i;
  const cells = (l, d) => {
    if (!d) return l.trim().split(/\s+/);
    const o = [];
    let s = '',
      quoted = false;
    for (let i = 0; i < l.length; i++) {
      const c = l[i];
      if (c === '"') {
        if (quoted && l[i + 1] === '"') ((s += '"'), i++);
        else quoted = !quoted;
      } else if (c === d && !quoted) (o.push(s.trim()), (s = ''));
      else s += c;
    }
    o.push(s.trim());
    return o;
  };
  // time in the first column, one column per series; a header row is optional; blank or NA = missing
  F.parse = csv => {
    const lines = String(csv || '')
      .replace(/^\ufeff/, '')
      .split(/\r?\n/)
      .filter(l => l.trim() && !/^\s*#/.test(l));
    if (!lines.length) return null;
    const d = ['\t', ';', ','].find(c => lines[0].includes(c)) || '',
      read = s => {
        if (MISSING.test(s)) return NaN;
        const t = d === ';' ? s.replace(',', '.') : /^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s) ? s.replace(/,/g, '') : s;
        return Number.isFinite(+t) ? +t : undefined;
      };
    let rows = lines.map(l => cells(l, d));
    const head = rows[0].some(c => read(c) === undefined && !ISO.test(c)) ? rows.shift() : null,
      w = Math.max(...rows.map(r => r.length), 0);
    if (!rows.length || w < 2) throw new Error('Data needs a time column and at least one value column.');
    const dates = ISO.test(rows[0][0]),
      day0 = dates ? Math.min(...rows.filter(r => ISO.test(r[0])).map(r => Date.parse(r[0]))) : 0;
    const names = [];
    for (let j = 1; j < w; j++) {
      const base = (head && head[j]) || 'y' + j;
      let nm = base;
      for (let k = 2; names.includes(nm); k++) nm = base + ' ' + k;
      names.push(nm);
    }
    const out = rows.map((r, i) => {
      const t = dates ? (ISO.test(r[0]) ? (Date.parse(r[0]) - day0) / DAY : NaN) : read(r[0]);
      if (!Number.isFinite(t)) throw new Error(`Row ${i + 1}: the time "${r[0]}" is not a number.`);
      return {
        t,
        y: names.map((nm, j) => {
          const v = read(r[j + 1] ?? '');
          if (v === undefined) throw new Error(`Row ${i + 1}, ${nm}: "${r[j + 1]}" is not a number.`);
          return v;
        })
      };
    });
    out.sort((a, b) => a.t - b.t);
    return { t: out.map(r => r.t), names, cols: names.map((_, j) => out.map(r => r.y[j])), dates };
  };
  // calendar years start the model clock at the first row
  F.autoT0 = D => (D && D.t[0] >= 1000 ? D.t[0] : 0);
  F.clean = f => {
    if (!f || typeof f !== 'object') return null;
    const o = { csv: String(f.csv || '').slice(0, 400000), map: {}, free: {} };
    for (const [k, v] of Object.entries(f.map || {})) if (typeof v === 'string') o.map[k] = v;
    for (const [k, v] of Object.entries(f.free || {}))
      if (Array.isArray(v) && Number.isFinite(num(v[0])) && Number.isFinite(num(v[1]))) o.free[k] = [+v[0], +v[1]];
    if (f.of) o.of = String(f.of);
    if (Number.isFinite(num(f.t0))) o.t0 = +f.t0;
    if (+f.hold > 0) o.hold = Math.min(80, +f.hold);
    if (f.weight === 'relative') o.weight = 'relative';
    return o;
  };

  // ---------- what can be fitted ----------
  F.knobs = (f = E.doc.fit) => F.source(f).knobs;
  // the slider's own range when it holds the value, else a decade either way
  F.bounds = k => {
    if (k.kind === 'param' && k.hi > k.lo && k.v >= k.lo && k.v <= k.hi) return [k.lo, k.hi];
    const m = Math.abs(k.v) || 1;
    return k.v < 0 ? [-10 * m, -m / 10] : k.kind === 'start' ? [k.v ? m / 5 : 0, m * 5] : [m / 10, m * 10];
  };
  // same names match by themselves; so does a lone column with a block that gives a single series
  F.autoMap = (D, map = {}, S = F.source(E.doc.fit)) => {
    const els = S.names,
      low = s => E.ident(s).toLowerCase(),
      only = S.id && els.length === 1 && D.names.length === 1 ? els[0] : '';
    return Object.fromEntries(
      D.names.map(c => [c, c in map ? map[c] : els.find(e => e === c) || els.find(e => low(e) === low(c)) || only])
    );
  };

  // ---------- numbers ----------
  // two-sided 95% Student t
  const T95 = [0, 12.706, 4.303, 3.182, 2.776];
  const t95 = v => {
    if (v < T95.length) return T95[Math.max(1, Math.floor(v))];
    const z = 1.959964;
    return (
      z +
      (z ** 3 + z) / (4 * v) +
      (5 * z ** 5 + 16 * z ** 3 + 3 * z) / (96 * v * v) +
      (3 * z ** 7 + 19 * z ** 5 + 17 * z ** 3 - 15 * z) / (384 * v ** 3)
    );
  };
  const halton = (i, b) => {
    let f = 1,
      r = 0;
    for (; i > 0; i = Math.floor(i / b)) r += (f /= b) * (i % b);
    return r;
  };
  const PRIMES = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37];
  const invert = A => {
    const n = A.length,
      cols = [];
    for (let j = 0; j < n; j++) {
      const x = E.solve(
        A.map(r => r.slice()),
        A.map((_, i) => +(i === j))
      );
      if (!x || !x.every(Number.isFinite)) return null;
      cols.push(x);
    }
    return cols;
  };
  // How the errors scatter, and what that means for the values. Each column gets its own size s2 and carry-over
  // rho (error = rho * last error + something new). A fit absorbs part of its errors, so what is left over looks
  // smaller and less linked than the errors were: s2 and rho are set so that the leftovers they predict match the
  // leftovers seen. X = slopes (scaled), G = (X'X)^-1; returns C, the covariance of the scaled values.
  F.scatter = (train, res, X, G, p) => {
    const m = X.length,
      cols = [];
    train.forEach((q, i) => (cols[q.k] ||= { ix: [] }).ix.push(i));
    const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0),
      XG = train.map((_, i) => G.map(g => g.reduce((s, v, a) => s + v * X[a][i], 0)));
    for (const c of cols) {
      const e = c.ix.map(i => res[i]),
        dt = c.ix.slice(1).map((i, k) => train[i].t - train[c.ix[k]].t),
        mid = dt.filter(d => d > 0).sort((a, b) => a - b),
        unit = mid[mid.length >> 1] || 1;
      c.gap = dt.map(d => (d > 0 ? d / unit : 1));
      c.sse = dot(e, e);
      c.r1 = c.sse > 0 ? dot(e.slice(1), e) / c.sse : 0;
      c.rho = 0;
      c.s2 = c.sse / Math.max(1, c.ix.length - (p * c.ix.length) / train.length);
    }
    // V X for one column, by a pass each way (the links between readings depend only on the gaps)
    const spread = c => {
      const n = c.ix.length,
        w = c.gap.map(g => Math.pow(c.rho, g)),
        W = c.ix.map(() => new Array(m).fill(0));
      for (let a = 0; a < m; a++) {
        const x = c.ix.map(i => X[a][i]);
        let f = 0,
          b = 0;
        for (let i = 0; i < n; i++) W[i][a] += f = (i ? f * w[i - 1] : 0) + x[i];
        for (let i = n - 1; i >= 0; i--) {
          b = i < n - 1 ? (b + x[i + 1]) * w[i] : 0;
          W[i][a] += b;
        }
        for (let i = 0; i < n; i++) W[i][a] *= c.s2;
      }
      return { w, W };
    };
    const meat = S =>
      X.map((_, a) =>
        X.map((_, b) => cols.reduce((s, c, k) => s + c.ix.reduce((q, i, j) => q + X[a][i] * S[k].W[j][b], 0), 0))
      );
    let S = cols.map(spread),
      B = meat(S);
    for (let it = 0; it < 60; it++) {
      let move = 0;
      const next = cols.map((c, k) => {
        const { w, W } = S[k],
          at = (i, j) => {
            const a = XG[c.ix[i]],
              b = XG[c.ix[j]];
            let v = i === j ? c.s2 : c.s2 * w[i];
            v -= dot(a, W[j]) + dot(b, W[i]);
            for (let x = 0; x < m; x++) for (let y = 0; y < m; y++) v += a[x] * B[x][y] * b[y];
            return v;
          };
        let den = 0,
          lag = 0;
        for (let i = 0; i < c.ix.length; i++) {
          den += at(i, i);
          if (i) lag += at(i - 1, i);
        }
        if (!(den > 0)) return c;
        const rho = c.ix.length < 6 ? 0 : Math.min(0.98, Math.max(0, c.rho + (c.r1 - lag / den)));
        move = Math.max(move, Math.abs(rho - c.rho), Math.abs(c.sse / den - 1));
        return { rho, s2: c.s2 * Math.min(4, Math.max(0.25, c.sse / den)) };
      });
      cols.forEach((c, k) => Object.assign(c, { rho: next[k].rho, s2: next[k].s2 }));
      S = cols.map(spread);
      B = meat(S);
      if (move < 1e-4) break;
    }
    // linked errors carry less information, so they also count for fewer degrees of freedom
    let one = 0,
      two = 0;
    for (const c of cols) {
      let f = 0,
        q = 0;
      c.ix.forEach((_, i) => {
        f = i ? (f + 1) * Math.pow(c.rho, 2 * c.gap[i - 1]) : 0;
        q += 1 + 2 * f;
      });
      one += c.s2 * c.ix.length;
      two += c.s2 * c.s2 * q;
    }
    const mul = (P, Q) => P.map(r => Q[0].map((_, j) => r.reduce((s, v, k) => s + v * Q[k][j], 0)));
    return {
      C: m ? mul(mul(G, B), G) : [],
      df: Math.max(1, (two > 0 ? (one * one) / two : train.length) - p),
      cols: cols.map(c => ({ s2: c.s2, rho: c.rho, r1: c.r1 }))
    };
  };
  const gram = J => J.map(a => J.map(b => a.reduce((s, v, i) => s + v * b[i], 0)));

  // a change to the model, the data or the settings makes a finished fit out of date
  const keyOf = f => ((f = F.clean(f)), F.source(f).signature(f.free) + JSON.stringify(f));

  // everything a fit needs, checked, with messages a person can act on
  F.setup = f => {
    if (f.of && !E.byId(f.of)) throw new Error('The block this fit was set up for is gone. Choose another.');
    const S = F.source(f),
      D = F.parse(f.csv);
    if (!D) throw new Error('Paste or load data first.');
    if (S.problem()) throw new Error(S.problem());
    const map = F.autoMap(D, f.map, S),
      els = new Set(S.names),
      t0 = Number.isFinite(f.t0) ? f.t0 : F.autoT0(D),
      rel = f.weight === 'relative';
    const use = D.names.map((c, j) => ({ c, j, el: map[c] })).filter(q => q.el);
    for (const q of use)
      if (!els.has(q.el))
        throw new Error(`Column ${q.c}: the ${S.id ? 'block' : 'model'} has no element named ${q.el}.`);
    if (!use.length) throw new Error('Match at least one data column to a model element.');
    const knobs = S.knobs,
      free = Object.entries(f.free).map(([nm, [lo, hi]]) => {
        const k = knobs.find(q => q.nm === nm);
        if (!k) throw new Error(`${nm} is not a parameter, or a starting value given as a number.`);
        if (!(hi > lo)) throw new Error(`${nm}: the upper limit must be above the lower one.`);
        const lg = lo > 0 && hi / lo >= 20;
        return {
          ...k,
          lo,
          hi,
          to: u => (lg ? lo * Math.pow(hi / lo, u) : lo + u * (hi - lo)),
          from: v =>
            Math.min(1, Math.max(0, lg ? Math.log(Math.max(v, lo) / lo) / Math.log(hi / lo) : (v - lo) / (hi - lo)))
        };
      });
    if (!free.length) throw new Error('Tick at least one parameter to fit.');
    if (free.length > PRIMES.length) throw new Error(`Fit at most ${PRIMES.length} values at once.`);
    let early = 0;
    const pts = [];
    for (const [i, t] of D.t.entries())
      for (const [k, q] of use.entries()) {
        const y = D.cols[q.j][i];
        if (!Number.isFinite(y)) continue;
        if (t - t0 < 0) early++;
        else pts.push({ t: t - t0, k, y });
      }
    if (rel && pts.some(p => p.y <= 0)) throw new Error('Relative error needs every data value to be above zero.');
    const times = [...new Set(pts.map(p => p.t))];
    if (f.hold > 0 && times.length > 3) {
      const cut = times[Math.max(1, Math.round(times.length * (1 - f.hold / 100))) - 1];
      for (const p of pts) p.test = p.t > cut;
    }
    const train = pts.filter(p => !p.test);
    if (train.length <= free.length)
      throw new Error(`${train.length} data points cannot fix ${free.length} values. Free fewer or add data.`);
    const T = times[times.length - 1],
      steps = S.steps(T);
    if (steps > 50000)
      throw new Error(
        `The data ends at t = ${E.fmt(T)}, which is ${steps} steps of dt = ${E.fmt(S.dt)}. Raise dt, change the time unit, or change what counts as t = 0.`
      );
    use.forEach((q, k) => {
      const y = train.filter(p => p.k === k).map(p => p.y),
        m = y.reduce((a, b) => a + b, 0) / (y.length || 1);
      if (!y.length) throw new Error(`Column ${q.c} has no data to fit.`);
      // each column counts by its own spread, so large units do not drown small ones
      q.s = rel ? 1 : Math.sqrt(y.reduce((a, b) => a + (b - m) ** 2, 0) / y.length) || Math.abs(m) || 1;
    });
    return { S, D, t0, rel, use, free, pts, train, times, T, early, outs: [...new Set(use.map(q => q.el))] };
  };

  // Generator: yields {done, best} between model runs so the page stays live; returns the result.
  F.solve = function* (f) {
    const P = F.setup(f),
      { S, free, use, train, rel, outs, T } = P,
      p = free.length,
      sig = S.signature(),
      doc = E.doc;
    let runs = 0,
      best = null;
    const over = u => Object.fromEntries(free.map((k, j) => [k.nm, k.to(u[j])]));
    const go = (ov, at) => {
      if (E.doc !== doc || S.signature() !== sig)
        throw new Error('The model changed while it was being fitted. Fit again.');
      runs++;
      return S.run(ov, T, outs, at);
    };
    const at = P.times,
      ix = new Map(at.map((t, i) => [t, i]));
    const model = (r, q) => r[use[q.k].el].y[ix.get(q.t)];
    const lin = (v, k) => (rel ? Math.log(v) : v / use[k].s);
    const resid = r => {
      const o = train.map(q => lin(q.y, q.k) - lin(model(r, q), q.k));
      return o.every(Number.isFinite) ? o : null;
    };
    const sse = r => (r ? r.reduce((s, v) => s + v * v, 0) : Infinity);
    const note = () => ({ runs, best: best ? best.s : Infinity });

    // random blocks give a rough surface: wide difference steps, and no polishing below the roughness
    const dh = S.noisy ? 0.04 : 1e-5,
      most = S.noisy ? 12 : 80,
      least = S.noisy ? 2e-3 : 1e-9;
    // from u to the nearest best fit; `hold` is a value that stays where it is
    const solveFrom = function* (u, hold = -1, tries = most, enough = least) {
      let r = resid(go(over(u), at)),
        s = sse(r),
        lam = 1e-2;
      if (!r) return null;
      for (let it = 0; it < tries; it++) {
        const J = [];
        for (let j = 0; j < p; j++) {
          if (j === hold) {
            J.push(r.map(() => 0));
            continue;
          }
          const h = u[j] > 0.5 ? -dh : dh,
            q = u.slice();
          q[j] += h;
          const r2 = resid(go(over(q), at));
          J.push(r2 ? r2.map((v, i) => (r[i] - v) / h) : r.map(() => 0));
          yield note();
        }
        const g = J.map(a => a.reduce((x, v, i) => x + v * r[i], 0)),
          act = u.map((v, j) => j).filter(j => j !== hold && !(u[j] <= 0 && g[j] < 0) && !(u[j] >= 1 && g[j] > 0));
        if (!act.length) break;
        const A = gram(act.map(j => J[j])),
          top = Math.max(...A.map((a, i) => a[i])) || 1;
        let gain = 0;
        for (let tr = 0; tr < (S.noisy ? 5 : 10); tr++) {
          const d = E.solve(
            A.map((a, i) => a.map((v, c) => (i === c ? v * (1 + lam) + 1e-9 * top : v))),
            act.map(j => g[j])
          );
          if (d && d.every(Number.isFinite)) {
            const q = u.slice();
            act.forEach((j, i) => (q[j] = Math.min(1, Math.max(0, u[j] + d[i]))));
            const r2 = resid(go(over(q), at)),
              s2 = sse(r2);
            yield note();
            if (s2 < s) {
              gain = (s - s2) / s;
              u = q;
              r = r2;
              s = s2;
              lam = Math.max(1e-9, lam / 6);
              break;
            }
          }
          lam *= 5;
        }
        if (gain < enough) break;
      }
      return { u, s, r };
    };

    // starts: the present values, then the best of an even spread over the allowed box
    const now = free.map(k => k.from(k.v)),
      pool = [];
    for (let i = 1; i <= (S.noisy ? Math.min(40, 10 + 6 * p) : Math.min(80, 16 + 8 * p)); i++) {
      const u = free.map((_, j) => halton(i, PRIMES[j]));
      pool.push({ u, s: sse(resid(go(over(u), at))) });
      yield note();
    }
    pool.sort((a, b) => a.s - b.s);
    const ends = [];
    for (const u of [
      now,
      ...pool
        .filter(q => Number.isFinite(q.s))
        .slice(0, S.noisy ? 2 : 5)
        .map(q => q.u)
    ]) {
      const e = yield* solveFrom(u);
      if (!e) continue;
      ends.push(e.s);
      if (!best || e.s < best.s) best = e;
    }
    if (!best) throw new Error('No starting point gave a finite run. Narrow the limits or reduce dt.');

    // ---------- uncertainty ----------
    // First linear about the optimum, allowing for errors that carry over from one reading to the next.
    // Then, for each value, the others are fitted again along the way, so a lopsided range comes out lopsided.
    const n = train.length,
      grid = Array.from({ length: 161 }, (_, i) => (T * i) / 160),
      all = [...new Set([...grid, ...at])].sort((a, b) => a - b),
      gi = new Map(all.map((t, i) => [t, i])),
      fine = u => go(over(u), all),
      val = (r, k, t) => r[use[k].el].y[gi.get(t)];
    let mid, Jg, len, atEdge, live, G, tangled, V, tq, cov, ranges;
    for (let round = 0; ; round++) {
      mid = fine(best.u);
      Jg = []; // d(model)/du at every time, per free value
      const Jr = [], // the same, scaled as the residuals are
        w0 = S.noisy ? 0.05 : 1e-4;
      for (let j = 0; j < p; j++) {
        const a = best.u.slice(),
          b = best.u.slice();
        a[j] = Math.min(1, a[j] + w0);
        b[j] = Math.max(0, b[j] - w0);
        const ra = fine(a),
          rb = fine(b),
          w = a[j] - b[j];
        yield note();
        Jg.push(use.map(q => all.map((_, i) => (ra[q.el].y[i] - rb[q.el].y[i]) / w)));
        Jr.push(train.map(q => (lin(val(ra, q.k, q.t), q.k) - lin(val(rb, q.k, q.t), q.k)) / w));
      }
      len = Jr.map(a => Math.sqrt(a.reduce((s, v) => s + v * v, 0)));
      atEdge = best.u.map(v => (v <= 1e-6 ? 'lo' : v >= 1 - 1e-6 ? 'hi' : null));
      live = len.map((v, j) => j).filter(j => len[j] > 1e-7 && Number.isFinite(len[j]) && !atEdge[j]);
      const X = live.map(j => Jr[j].map(v => v / len[j]));
      G = invert(gram(X));
      tangled = !G || G.some((c, i) => !(c[i] > 0) || c[i] > 1e7);
      V = F.scatter(train, best.r, tangled ? [] : X, tangled ? [] : G, p);
      tq = t95(V.df);
      cov = (a, b) => (tangled ? NaN : V.C[a][b] / (len[live[a]] * len[live[b]]));
      ranges = {};
      if (tangled || S.noisy || best.s < 1e-12 * n) break;
      let better = null;
      for (const [i, j] of live.entries()) {
        // the rise in squared error that marks the end of the range; exact when the model is linear
        const need = (tq * tq * V.C[i][i]) / G[i][i],
          reach = tq * Math.sqrt(cov(i, i)),
          end = { lo: null, hi: null };
        for (const side of ['lo', 'hi']) {
          const sgn = side === 'lo' ? -1 : 1,
            room = side === 'lo' ? best.u[j] : 1 - best.u[j];
          let a = 0, // inside the range, with its height as a share of the end
            za = 0,
            b = null, // outside
            zb = 0,
            d = Math.min(reach, room),
            warm = best.u;
          for (let k = 0; k < 9; k++) {
            const u = warm.slice();
            u[j] = best.u[j] + sgn * d;
            const e = yield* solveFrom(u, j, 12, 1e-4);
            if (e && e.s < best.s * (1 - 1e-4) - 1e-12) better = !better || e.s < better.s ? e : better;
            const z = e ? Math.sqrt(Math.max(0, e.s - best.s) / need) : 9;
            if (Math.abs(z - 1) < 0.01) {
              a = d;
              za = 1;
              b = d;
              break;
            }
            if (z < 1) {
              a = d;
              za = z;
              warm = e.u;
              if (d >= room) break;
            } else {
              b = d;
              zb = Math.min(z, 9);
            }
            d =
              b === null
                ? Math.min(room, d * Math.min(4, Math.max(1.2, 1.05 / Math.max(z, 0.05))))
                : a + (b - a) * Math.min(0.9, Math.max(0.1, (1 - za) / (zb - za)));
          }
          end[side] = { u: best.u[j] + sgn * a, open: b === null };
        }
        ranges[j] = end;
      }
      if (!better || round === 2) break;
      best = yield* solveFrom(better.u); // the search along the range found a better fit: start again from it
      ends.push(best.s);
    }
    const est = free.map((k, j) => {
      const e = { name: k.nm, kind: k.kind, was: k.v, value: k.to(best.u[j]), limits: [k.lo, k.hi] },
        i = live.indexOf(j);
      if (atEdge[j]) e.flag = 'at its ' + (atEdge[j] === 'lo' ? 'lower' : 'upper') + ' limit';
      else if (i < 0) e.flag = 'has no effect on this data';
      else if (tangled) e.flag = 'not fixed by this data';
      else {
        const se = tq * Math.sqrt(cov(i, i)),
          c = ranges[j],
          lo = c ? c.lo.u : Math.max(0, best.u[j] - se),
          hi = c ? c.hi.u : Math.min(1, best.u[j] + se),
          open = [c ? c.lo.open : best.u[j] - se < 0, c ? c.hi.open : best.u[j] + se > 1];
        e.ci = [k.to(lo), k.to(hi)];
        if (open[0] && open[1]) e.flag = 'loosely fixed: anything between its limits fits this data';
        else if (open[0] || open[1])
          e.flag = `loosely fixed: this data also allows values ${open[0] ? 'below its lower' : 'above its upper'} limit`;
      }
      return e;
    });
    const notes = [];
    if (!tangled)
      live.forEach((a, i) =>
        live.slice(0, i).forEach((b, k) => {
          const c = cov(i, k) / Math.sqrt(cov(i, i) * cov(k, k));
          if (Math.abs(c) > 0.95)
            notes.push(
              `${free[b].nm} and ${free[a].nm} trade off against each other (correlation ${c.toFixed(2)}): this data fixes their combination better than either one.`
            );
        })
      );
    else notes.push('Several values can change together with no effect on the fit. Free fewer of them.');

    // ---------- quality, per column ----------
    const rms = a => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);
    const cols = use.map((q, k) => {
      const tr = train.filter(o => o.k === k),
        te = P.pts.filter(o => o.k === k && o.test),
        e = tr.map(o => o.y - val(mid, k, o.t)),
        m = tr.reduce((s, o) => s + o.y, 0) / tr.length,
        st = tr.reduce((s, o) => s + (o.y - m) ** 2, 0),
        o = {
          column: q.c,
          element: q.el,
          n: tr.length,
          rmse: rms(e),
          r2: st > 0 ? 1 - e.reduce((s, v) => s + v * v, 0) / st : NaN
        };
      if (te.length) {
        const last = tr[tr.length - 1].y;
        o.test = { n: te.length, rmse: rms(te.map(x => x.y - val(mid, k, x.t))), naive: rms(te.map(x => x.y - last)) };
        if (!(o.test.rmse < o.test.naive))
          notes.push(`${q.c}: on the held-back data the model does no better than repeating the last value.`);
      }
      const { r1, rho } = V.cols[k];
      o.carry = rho;
      if (tr.length >= 8 && r1 > 2 / Math.sqrt(tr.length) && o.r2 < 0.9999)
        notes.push(
          `${q.c}: neighbouring errors run the same way (each carries over about ${Math.round(rho * 100)}% of the last), so the model may miss a pattern. The ranges are widened to allow for it.`
        );
      return o;
    });
    const agree = ends.filter(s => s <= best.s * (S.noisy ? 1.1 : 1.01) + 1e-12).length;
    if (ends.length > 1 && agree === 1)
      notes.push('Only one start reached this fit, so a better one may exist. Narrow the limits and fit again.');
    if (P.early) notes.push(`${P.early} values before t = 0 were left out.`);
    notes.push(...S.notes());

    // 95% range for a new reading: parameter uncertainty plus the scatter of the data
    const curves = use.map((q, k) => {
      const y = mid[q.el].y,
        g = all.map((_, i) => {
          if (tangled) return NaN;
          let v = 0;
          live.forEach((a, x) => live.forEach((b, w) => (v += Jg[a][k][i] * Jg[b][k][i] * cov(x, w))));
          return tq * Math.sqrt(Math.max(0, v) + V.cols[k].s2 * (rel ? y[i] ** 2 : q.s ** 2));
        });
      return {
        column: q.c,
        element: q.el,
        t: all,
        y,
        lo: y.map((v, i) => (rel ? v * Math.exp(-g[i] / Math.abs(v)) : v - g[i])),
        hi: y.map((v, i) => (rel ? v * Math.exp(g[i] / Math.abs(v)) : v + g[i]))
      };
    });
    const start = sse(resid(go(null, at)));
    const split = train.length < P.pts.length ? Math.max(...train.map(o => o.t)) : null;
    return {
      key: keyOf(f),
      est,
      cols,
      notes,
      curves,
      t0: P.t0,
      split,
      n,
      runs,
      starts: ends.length,
      agree,
      error: Math.sqrt(best.s / n),
      before: Math.sqrt(start / n)
    };
  };
  F.now = f => {
    const g = F.solve(F.clean(f));
    let r;
    do r = g.next();
    while (!r.done);
    return (F.last = r.value);
  };
  // a result holds for one structure and one set of data and settings; applying it does not make it stale
  F.result = () => {
    if (!F.last || !E.doc.fit) return null;
    return F.last.key === keyOf(E.doc.fit) ? F.last : null;
  };
  const sig3 = v => E.fmt(+v.toPrecision(3));
  const round = v => +v.toPrecision(5);
  F.apply = r => {
    const K = F.knobs();
    for (const e of r.est) K.find(q => q.nm === e.name)?.set(round(e.value));
    E.touch();
  };
  F.applied = r => {
    const K = F.knobs();
    return r.est.every(e => K.find(q => q.nm === e.name)?.v === round(e.value));
  };
  F.scenario = (r, name) => {
    const s = E.sysmap.capture(name);
    for (const e of r.est) s.over[e.name] = round(e.value);
    return s;
  };

  // ---------- running in the page: short slices, so the canvas and the panel stay live ----------
  F.start = done => {
    const job = (F.job = { runs: 0, best: Infinity }),
      finish = (err, r) => {
        if (F.job !== job) return;
        F.job = null;
        if (r) F.last = r;
        done(err, r);
      };
    let g;
    try {
      g = F.solve(F.clean(E.doc.fit));
    } catch (e) {
      return finish(e);
    }
    const slice = () => {
      if (F.job !== job) return; // cancelled
      const end = performance.now() + 14;
      try {
        do {
          const s = g.next();
          if (s.done) return finish(null, s.value);
          Object.assign(job, s.value);
        } while (performance.now() < end);
      } catch (e) {
        return finish(e);
      }
      setTimeout(slice, 0);
    };
    slice();
  };
  F.cancel = () => (F.job = null);

  // ---------- data against the model as it is set now ----------
  F.view = (el, col) => {
    const f = F.clean(E.doc.fit),
      D = f && F.parse(f.csv);
    if (!D) return null;
    const S = F.source(f),
      map = F.autoMap(D, f.map, S),
      j = D.names.findIndex(c => (col ? c === col : el ? map[c] === el : map[c]));
    if (j < 0) return null;
    const nm = map[D.names[j]],
      t0 = Number.isFinite(f.t0) ? f.t0 : F.autoT0(D),
      pts = D.t.map((t, i) => ({ t: t - t0, y: D.cols[j][i] })).filter(p => Number.isFinite(p.y));
    if (!pts.length || !S.names.includes(nm)) return null;
    const T = Math.max(pts[pts.length - 1].t, 1e-9),
      steps = S.steps(T);
    if (steps > 50000) throw new Error('Too many steps to the last data point: raise dt or set t = 0.');
    const at = [...new Set([...Array.from({ length: 241 }, (_, i) => (T * i) / 240), ...pts.map(p => p.t)])]
        .filter(t => t >= 0)
        .sort((a, b) => a - b),
      y = S.run(null, T, [nm], at)[nm].y,
      ix = new Map(at.map((t, i) => [t, i])),
      seen = pts.filter(p => p.t >= 0),
      m = seen.reduce((s, p) => s + p.y, 0) / seen.length,
      st = seen.reduce((s, p) => s + (p.y - m) ** 2, 0),
      r2 = 1 - seen.reduce((s, p) => s + (p.y - y[ix.get(p.t)]) ** 2, 0) / st;
    return { column: D.names[j], element: nm, t0, pts, t: at, y, r2 };
  };

  const subject = n => E.inputs(n).find(s => (E.sd.isEl(s) && s.type !== 'param' && s._nm) || F.canFit(s)),
    // which series: a linked block may hold several, so the graph can name the data column
    wanted = n => {
      const s = subject(n);
      return [s && E.sd.isEl(s) ? s._nm : null, String(n.props.column || '').trim()];
    };
  E.variant('graph', 'fit', {
    label: 'Data and fit',
    group: 'VIEWS',
    w: 360,
    h: 240,
    sink: true,
    help: 'Measured data as dots against the model run from t = 0 with the settings now. After a fit it adds the fitted curve and the 95% range for new readings; held-back dots are hollow. Load data and fit in the MAP panel.',
    accepts: s => (E.sd.isEl(s) && s.type !== 'param') || F.canFit(s),
    props: { column: { def: '', kind: 'text', label: 'data column (blank: the first that matches)' } },
    title: n => 'DATA AND FIT' + (subject(n) ? ' · ' + E.nameOf(subject(n)) : ''),
    init: () => ({}),
    axes: n => ['t', subject(n) ? E.nameOf(subject(n)) : 'value'],
    look(n) {
      const rt = E.getRt(n);
      const at = wanted(n),
        s = subject(n),
        other = s && F.canFit(s) && s.id !== F.source(E.doc.fit).id,
        key = JSON.stringify([F.source(E.doc.fit).signature(), E.doc.fit, at, other]);
      if (rt.key !== key || rt.last !== F.last) {
        rt.key = key;
        rt.last = F.last;
        rt.D = rt.bad = null;
        try {
          if (other) throw new Error(`The data is matched to another model, not ${E.nameOf(s)}.`);
          rt.D = F.view(...at);
        } catch (e) {
          rt.bad = e.message;
        }
        const r = rt.D && F.result();
        if (r) {
          rt.D.fit = r.curves.find(c => c.element === rt.D.element && c.column === rt.D.column);
          rt.D.applied = F.applied(r);
          rt.D.split = r.split;
        }
      }
      return rt.D;
    },
    series(n) {
      const D = E.kinds.fit.look(n);
      return D ? [{ name: D.element, t: D.t.map(t => t + D.t0), y: D.y }] : [];
    },
    csv(n) {
      const D = E.kinds.fit.look(n);
      if (!D) return [];
      const ix = new Map(D.t.map((t, i) => [t, i])),
        fx = D.fit && new Map(D.fit.t.map((t, i) => [t, i])),
        f = (k, t) => (D.fit && fx.has(t) ? D.fit[k][fx.get(t)] : '');
      return [
        ['t', 'data', 'model', 'fitted', 'low95', 'high95'],
        ...D.pts.map(p => [p.t + D.t0, p.y, D.y[ix.get(p.t)] ?? '', f('y', p.t), f('lo', p.t), f('hi', p.t)])
      ];
    },
    draw(ctx, n, rt, w, h) {
      const D = E.kinds.fit.look(n);
      if (!D) {
        const s = rt.bad || 'Load data in the MAP panel, then link a matched element.';
        R.empty(s);
        return R.text(ctx, s, w / 2, h / 2, 9, { a: 'center', c: '#777' });
      }
      const sh = a => a.map(t => t + D.t0),
        band = D.fit && D.fit.lo.every(Number.isFinite),
        ys = [D.pts.map(p => p.y), D.y];
      if (D.fit) ys.push(D.fit.y, ...(band ? [D.fit.lo, D.fit.hi] : []));
      const A = R.axes(ctx, w, h, R.range([sh(D.t), sh(D.pts.map(p => p.t))], 0.02), R.range(ys, 0.06), {
        xl: 't',
        yl: D.element
      });
      ctx.save();
      ctx.beginPath();
      ctx.rect(A.m.l, A.m.t, A.pw, A.ph);
      ctx.clip();
      if (band) {
        const t = sh(D.fit.t);
        ctx.fillStyle = 'rgba(0,114,178,0.13)';
        ctx.beginPath();
        t.forEach((x, i) => ctx.lineTo(A.X(x), A.Y(D.fit.hi[i])));
        for (let i = t.length - 1; i >= 0; i--) ctx.lineTo(A.X(t[i]), A.Y(D.fit.lo[i]));
        ctx.fill();
      }
      if (D.split != null) {
        ctx.strokeStyle = '#777';
        ctx.lineWidth = 0.8;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(A.X(D.split + D.t0), A.m.t);
        ctx.lineTo(A.X(D.split + D.t0), A.m.t + A.ph);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      const L = [{ name: 'model now, R² ' + (Number.isFinite(D.r2) ? D.r2.toFixed(2) : '–') }];
      R.serie(ctx, 0);
      ctx.lineWidth = 1.8;
      R.poly(ctx, sh(D.t), D.y, A.X, A.Y);
      if (D.fit && !D.applied) {
        R.serie(ctx, 1);
        ctx.lineWidth = 1.5;
        R.poly(ctx, sh(D.fit.t), D.fit.y, A.X, A.Y);
        L.push({ name: 'fitted' });
      }
      ctx.setLineDash([]);
      for (const p of D.pts) {
        const held = D.split != null && p.t > D.split;
        ctx.beginPath();
        ctx.arc(A.X(p.t + D.t0), A.Y(p.y), 3, 0, 7);
        ctx.fillStyle = held ? '#fff' : '#c2410c';
        ctx.strokeStyle = held ? '#c2410c' : '#fff';
        ctx.lineWidth = held ? 1.4 : 1;
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
      if (R.fig) {
        L.push({ name: 'data', dot: true, c: '#c2410c', i: 8 });
        if (D.split != null && D.pts.some(p => p.t > D.split))
          L.push({ name: 'data held back from the fit', dot: true, hollow: true, c: '#c2410c', i: 9 });
        if (band) R.note(ctx, 'shaded: 95% range for new readings');
      }
      R.legend(ctx, L, A);
    }
  });

  // ---------- MAP panel section ----------
  let error = '';
  const dotted = () => E.doc.nodes.filter(n => E.kind(n) === 'plot' && E.kinds.plot.obs(n));
  // a plot's "observed data" dots as a table; matched to the plot's source when it has only one
  F.fromPlot = n => {
    const o = E.kinds.plot.obs(n),
      src = E.inputs(n).filter(s => E.sd.isEl(s) && s._nm),
      label = o.label.replace(/[",;\t]/g, ' ');
    return {
      csv: `t,${label}\n` + o.t.map((t, i) => t + ',' + o.y[i]).join('\n'),
      map: src.length === 1 ? { [label]: src[0]._nm } : {},
      free: {},
      t0: 0
    };
  };
  F.panel = (ins, ui, add) => {
    const { h, btn } = ui,
      f = E.doc.fit,
      help = (s, cls) => ins.append(h('p', { cls: 'help' + (cls || '') }, s));
    const save = () => {
      error = '';
      E.commit();
      ui.refresh();
    };
    const set = o => {
      F.cancel();
      E.doc.fit = F.clean(o);
      save();
    };
    const file = () => {
      const i = h('input', { type: 'file', accept: '.csv,.tsv,.txt,text/csv,text/plain' });
      i.addEventListener('change', async () => {
        if (i.files[0]) set({ map: {}, free: {}, ...E.doc.fit, csv: await i.files[0].text() });
      });
      i.click();
    };
    ins.append(h('div', { cls: 'ih sub' }, 'FIT TO DATA', null));
    const from = F.sources(),
      S = F.source(f);
    if (!from.length)
      return help(
        'Fitting needs a stock-and-flow model with at least one Parameter node, or a block that makes a time series: ODE system, discrete map, stochastic reactions, agent epidemic, network, Kuramoto oscillators or replicator dynamics.'
      );
    if (!f) {
      help('Load measurements and let them set the parameters: time in the first column, one column per series.');
      ins.append(
        h(
          'div',
          { cls: 'btns' },
          btn('LOAD CSV', file, 'pri'),
          btn('PASTE DATA', () => set({}), '', 'clip'),
          dotted()
            .slice(0, 4)
            .map(n => btn('USE ' + E.kinds.plot.obs(n).label, () => set(F.fromPlot(n)), '', '__t_plot'))
        )
      );
      return;
    }

    const ta = h('textarea', {
      rows: 5,
      value: f.csv,
      placeholder: 'year,prey,predators\n1900,30,4\n1901,47.2,6.1',
      spellcheck: false,
      on: { change: e => set({ ...f, csv: e.target.value }) }
    });
    ins.append(
      h('label', { cls: 'fld' }, h('span', { cls: 'fl' }, 'data: time first, then one column per series'), ta),
      h(
        'div',
        { cls: 'btns' },
        btn('LOAD CSV', file),
        btn(
          'REMOVE DATA',
          () => {
            F.cancel();
            delete E.doc.fit;
            save();
          },
          'warn',
          'trash'
        )
      )
    );
    let D;
    try {
      D = F.parse(f.csv);
    } catch (e) {
      return help(e.message, ' bad');
    }
    if (!D) return;

    if (from.length > 1 || f.of)
      ins.append(
        h(
          'label',
          { cls: 'fld' },
          h('span', { cls: 'fl' }, 'fit this'),
          h(
            'select',
            { on: { change: e => set({ ...f, of: e.target.value, map: {}, free: {} }) } },
            from.map(o => h('option', { value: o.id, selected: o.id === S.id }, o.label))
          )
        )
      );
    if (S.problem()) return help(S.problem(), ' bad');

    // columns -> elements
    const map = F.autoMap(D, f.map, S),
      els = S.names;
    for (const c of D.names)
      ins.append(
        h(
          'label',
          { cls: 'fld' },
          h('span', { cls: 'fl' }, `${c} measures`),
          h(
            'select',
            { on: { change: e => set({ ...f, map: { ...map, [c]: e.target.value } }) } },
            ['', ...els].map(e => h('option', { value: e, selected: e === map[c] }, e || 'not used'))
          )
        )
      );
    const numIn = (label, value, fn, tip) =>
      h(
        'label',
        { cls: 'fld', title: tip },
        h('span', { cls: 'fl' }, label),
        h('input', { type: 'number', step: 'any', value, on: { change: e => fn(e.target.value) } })
      );
    ins.append(
      h(
        'div',
        { cls: 'two' },
        numIn(
          'model t = 0 is at',
          Number.isFinite(f.t0) ? f.t0 : F.autoT0(D),
          v => set({ ...f, t0: v === '' ? undefined : +v }),
          'The data time at which the model starts.' + (D.dates ? ' Dates count in days from the first one.' : '')
        ),
        numIn(
          'hold back last %',
          f.hold || 0,
          v => set({ ...f, hold: +v }),
          'Fit the earlier data only, then test the model on the rest.'
        )
      ),
      h(
        'label',
        { cls: 'fld' },
        h('span', { cls: 'fl' }, 'judge errors by'),
        h(
          'select',
          { on: { change: e => set({ ...f, weight: e.target.value }) } },
          h('option', { value: '', selected: !f.weight }, 'size (constant scatter)'),
          h('option', { value: 'relative', selected: f.weight === 'relative' }, 'percentage (scatter grows with value)')
        )
      )
    );

    // what may change
    help('Tick what the data should decide, and the limits to search within.');
    const tb = h(
      'table',
      { cls: 'tbl fit' },
      h(
        'tr',
        {},
        ['fit', 'now', 'from', 'to'].map(s => h('th', {}, s))
      )
    );
    for (const k of S.knobs) {
      const on = f.free[k.nm],
        b = on || F.bounds(k);
      const lim = i =>
        h('input', {
          type: 'number',
          step: 'any',
          value: +b[i].toPrecision(6),
          disabled: !on,
          'aria-label': `${k.nm} ${i ? 'upper' : 'lower'} limit`,
          on: {
            change: e => {
              const q = b.slice();
              q[i] = +e.target.value;
              set({ ...f, free: { ...f.free, [k.nm]: q } });
            }
          }
        });
      tb.append(
        h(
          'tr',
          {},
          h(
            'td',
            {},
            h(
              'label',
              { title: k.kind === 'start' ? 'starting value' : 'parameter' },
              h('input', {
                type: 'checkbox',
                checked: !!on,
                on: {
                  change: e => {
                    const free = { ...f.free };
                    if (e.target.checked) free[k.nm] = F.bounds(k);
                    else delete free[k.nm];
                    set({ ...f, free });
                  }
                }
              }),
              ' ' + k.nm + (k.kind === 'start' ? ' at start' : '')
            )
          ),
          h('td', {}, E.fmt(k.v)),
          h('td', {}, lim(0)),
          h('td', {}, lim(1))
        )
      );
    }
    ins.append(h('div', { cls: 'tbw' }, tb));

    // run
    const go = () => {
      error = '';
      F.start((err, r) => {
        error = err ? err.message : '';
        if (r) ui.toast('fit finished');
        E.touch();
        if (ui.view === 'map') ui.refresh();
      });
      if (F.job) ui.refresh();
    };
    if (F.job) {
      const s = h('span', {});
      const fill = () => F.job && (s.textContent = `Fitting: ${F.job.runs} model runs`);
      fill();
      ui.syncers.push(fill);
      ins.append(
        h('p', { cls: 'help', role: 'status' }, s),
        h(
          'div',
          { cls: 'btns' },
          btn('CANCEL', () => (F.cancel(), ui.refresh()), '', 'x')
        )
      );
      return;
    }
    const first = S.id ? E.byId(S.id) : E.sd.byName[Object.values(map).find(Boolean)];
    ins.append(
      h(
        'div',
        { cls: 'btns' },
        btn('FIT', go, 'pri', 'play'),
        first ? btn('GRAPH DATA', () => add('fit', first), '', '__t_fit') : null
      )
    );
    if (error) return help(error, ' bad');
    const r = F.result();
    if (!r)
      return F.last ? help('The model, data or settings changed since the last fit. Fit again to update it.') : null;

    // result
    const res = h(
      'table',
      { cls: 'tbl fit' },
      h(
        'tr',
        {},
        ['fitted', 'value', '95% range'].map(s => h('th', {}, s))
      )
    );
    for (const e of r.est)
      res.append(
        h(
          'tr',
          { title: `was ${E.fmt(e.was)}` + (e.flag ? `; ${e.flag}` : '') },
          h('td', {}, e.name + (e.kind === 'start' ? ' at start' : '')),
          h('td', {}, E.fmt(e.value)),
          h('td', { cls: e.flag ? 'bad' : '' }, e.ci ? `${sig3(e.ci[0])} to ${sig3(e.ci[1])}` : 'not known')
        )
      );
    const q = h('div', { cls: 'rep' });
    const row = (a, b, tip) => q.append(h('div', { cls: 'rr', title: tip || '' }, h('span', {}, a), h('b', {}, b)));
    for (const c of r.cols) {
      row(
        c.column,
        `R² ${Number.isFinite(c.r2) ? c.r2.toFixed(3) : '–'} · typical error ${sig3(c.rmse)}`,
        `${c.n} values, root mean square error`
      );
      if (c.test)
        row(
          'held back',
          `error ${sig3(c.test.rmse)} · repeat ${sig3(c.test.naive)}`,
          `${c.test.n} values the fit never saw; the second number is the error of simply repeating the last value it did see`
        );
    }
    row(
      'starts that agree',
      `${r.agree} of ${r.starts}`,
      'Separate searches that ended close to the best fit (within 1%, or 10% for random blocks)'
    );
    ins.append(h('div', { cls: 'tbw' }, res), q);
    for (const e of r.est) if (e.flag) help(`${e.name} ${e.flag}.`, ' bad');
    for (const s of r.notes) help(s);
    const done = F.applied(r);
    ins.append(
      h(
        'div',
        { cls: 'btns' },
        done
          ? null
          : btn(
              'APPLY',
              () => (F.apply(r), E.commit(), S.restart(), ui.refresh(), ui.toast('fitted values applied')),
              'pri',
              'check'
            ),
        S.id
          ? null
          : btn('SAVE AS SCENARIO', () => {
              F.scenario(r, 'fitted');
              E.commit();
              ui.refresh();
              ui.toast('saved as "fitted"');
            })
      )
    );
    if (done) help('These values are in the model now.');
  };
})();
