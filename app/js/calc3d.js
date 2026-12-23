// EDDY calculator in three dimensions: z = f(x, y), parametric surfaces (x(u,v), y(u,v), z(u,v)), space curves
// (x(t), y(t), z(t)) and points (a, b, c). Same expression list as the flat graph; drag to turn it.
'use strict';
(() => {
  const R = E.R,
    V = (E.calc3d = {});
  const KIND = new Set(['surf', 'psurf', 'curve3', 'pts3']);
  V.is = P => P.items.some(i => KIND.has(i.kind));
  // "x = -5 to 5, z = 0 to 2": the ranges that are set
  V.ranges = text => {
    const o = {},
      re = /([xyz])\s*=\s*([-+\d.eE]+|[-+]?\s*pi)\s*(?:to|:|\.\.)\s*([-+\d.eE]+|[-+]?\s*pi)/g;
    let m;
    while ((m = re.exec(String(text || '')))) {
      const a = E.evalConst(m[2]),
        b = E.evalConst(m[3]);
      if (Number.isFinite(a) && Number.isFinite(b) && a !== b) o[m[1]] = [Math.min(a, b), Math.max(a, b)];
    }
    return o;
  };
  // every 3D line sampled to a grid, a line or points, and the box that holds them
  V.build = (P, text, N = 40) => {
    const want = V.ranges(text),
      parts = [];
    let ci = 0;
    const L = P.items.filter(i => KIND.has(i.kind)),
      ns = L.filter(i => i.kind === 'surf' || i.kind === 'psurf').length;
    N = Math.max(14, Math.round(N / Math.sqrt(Math.max(1, ns))));
    const fin = p => p.every(Number.isFinite);
    for (const it of L) {
      const o = { it, i: ci++, name: it.label || it.src };
      if (it.kind === 'pts3') o.pts = it.pts.filter(fin);
      else if (it.kind === 'curve3') {
        const a = it.span[0](),
          b = it.span[1]();
        o.line = Array.from({ length: 801 }, (_, k) => it.at(a + ((b - a) * k) / 800));
      } else if (it.kind === 'psurf') {
        const [u0, u1] = it.span[0].map(f => f()),
          [v0, v1] = it.span[1].map(f => f());
        o.grid = Array.from({ length: N + 1 }, (_, j) =>
          Array.from({ length: N + 1 }, (_, i) => it.at(u0 + ((u1 - u0) * i) / N, v0 + ((v1 - v0) * j) / N))
        );
      }
      parts.push(o);
    }
    // x and y: as set, else what the points, curves and parametric surfaces need, else -5 to 5
    const seen = parts.flatMap(o => o.pts || (o.line || (o.grid ? o.grid.flat() : [])).filter(fin)),
      box = [0, 1, 2].map(k => {
        const w = want['xyz'[k]];
        if (w) return w;
        if (k < 2 || !L.some(i => i.kind === 'surf'))
          return seen.length ? R.range([seen.map(p => p[k])], 0.05) : [-5, 5];
        return null;
      });
    for (const o of parts)
      if (o.it.kind === 'surf')
        o.grid = Array.from({ length: N + 1 }, (_, j) => {
          const y = box[1][0] + ((box[1][1] - box[1][0]) * j) / N;
          return Array.from({ length: N + 1 }, (_, i) => {
            const x = box[0][0] + ((box[0][1] - box[0][0]) * i) / N;
            return [x, y, o.it.f(x, y)];
          });
        });
    if (!box[2]) {
      // a pole must not flatten the rest: when the outer 2% stretch the range more than four times, cut them
      const z = [
          ...seen.map(p => p[2]),
          ...parts.flatMap(o => (o.it.kind === 'surf' ? o.grid.flat().map(p => p[2]) : []))
        ]
          .filter(Number.isFinite)
          .sort((a, b) => a - b),
        at = f => z[Math.round(f * (z.length - 1))];
      box[2] = !z.length
        ? [-5, 5]
        : z[z.length - 1] - z[0] > 4 * (at(0.98) - at(0.02)) && at(0.98) > at(0.02)
          ? R.range([[at(0.02), at(0.98)]], 0.05)
          : R.range([[z[0], z[z.length - 1]]], 0.03);
    }
    // a shape, not a function: one scale for all three axes, unless the ranges are set or differ too much
    if (!Object.keys(want).length && !L.some(i => i.kind === 'surf')) {
      const S = box.map((r, k) => (r[1] - r[0]) / (k === 2 ? 0.8 : 1)),
        top = Math.max(...S);
      if (Math.min(...S) > top / 8)
        box.forEach((r, k) => {
          const mid = (r[0] + r[1]) / 2,
            half = (top * (k === 2 ? 0.8 : 1)) / 2;
          box[k] = [mid - half, mid + half];
        });
    }
    return { parts, box };
  };
  const HOME = [0.6, 0.45];
  V.angle = n => (n.vp && Array.isArray(n.vp.turn) && n.vp.turn.every(Number.isFinite) ? n.vp.turn : HOME);
  V.turn = (n, dx, dy) => {
    const [a, b] = V.angle(n);
    n.vp = Object.assign({}, n.vp, { turn: [a - dx * 0.01, Math.max(-1.55, Math.min(1.55, b + dy * 0.01))] });
  };
  V.home = n => {
    if (n.vp) delete n.vp.turn;
  };
  const shade = (hex, f) => {
    const v = parseInt(hex.slice(1), 16),
      c = [v >> 16, (v >> 8) & 255, v & 255].map(q => Math.round(f < 1 ? q * f : q + (255 - q) * (f - 1)));
    return `rgb(${c.join(',')})`;
  };
  V.draw = (ctx, n, B, w, h, col) => {
    const { box, parts } = B,
      [yaw, pitch] = V.angle(n),
      cy = Math.cos(yaw),
      sy = Math.sin(yaw),
      cp = Math.cos(pitch),
      sp = Math.sin(pitch),
      sc = Math.min(w * 0.33, h * 0.295),
      X0 = w / 2,
      Y0 = h / 2 + 2;
    const to = (x, y, z) => {
      const x1 = x * cy - y * sy,
        y1 = x * sy + y * cy,
        z1 = z * 0.8,
        u = z1 * cp + y1 * sp * 1,
        d = y1 * cp - z1 * sp,
        f = 1 / (1 + d * 0.12);
      return [X0 + x1 * sc * f, Y0 - u * sc * f, d];
    };
    const nrm = (v, k) => ((v - box[k][0]) / (box[k][1] - box[k][0])) * 2 - 1,
      P = p => to(nrm(p[0], 0), nrm(p[1], 1), nrm(p[2], 2));
    ctx.save();
    ctx.lineJoin = 'round';
    // the three faces behind the plot, with a grid
    const back = [0, 1, 2].map(k => {
      const e = [0, 0, 0];
      e[k] = 1;
      return to(...e)[2] > to(...e.map(v => -v))[2] ? 1 : -1;
    });
    const line = (a, b) => {
      const p = to(...a),
        q = to(...b);
      ctx.moveTo(p[0], p[1]);
      ctx.lineTo(q[0], q[1]);
    };
    const T = box.map(r => E.niceTicks(r[0], r[1], 5));
    for (const light of [true, false]) {
      ctx.strokeStyle = light ? 'rgba(0,0,0,0.12)' : 'rgba(0,0,0,0.55)';
      ctx.lineWidth = light ? 0.8 : 1;
      ctx.beginPath();
      for (let k = 0; k < 3; k++) {
        const [a, b] = [0, 1, 2].filter(q => q !== k);
        for (const [p, q] of [
          [a, b],
          [b, a]
        ])
          for (const v of light ? T[p].map(t => nrm(t, p)) : [-1, 1]) {
            const s = [0, 0, 0],
              e = [0, 0, 0];
            s[k] = e[k] = back[k];
            s[p] = e[p] = v;
            s[q] = -1;
            e[q] = 1;
            line(s, e);
          }
      }
      ctx.stroke();
    }
    // tick numbers on the front edges
    ctx.font = R.font(8);
    [0, 1, 2].forEach(k => {
      const at = v => {
        const e = k === 2 ? [-back[0], back[1], 0] : [-back[0], -back[1], back[2] > 0 && pitch < 0 ? 1 : -1];
        if (k < 2) e[1 - k] = -back[1 - k];
        e[k] = v;
        return to(...e);
      };
      const m = at(0),
        dx = m[0] - X0,
        dy = m[1] - Y0,
        r = Math.hypot(dx, dy) || 1,
        ox = (dx / r) * 11,
        oy = (dy / r) * 9;
      for (const t of T[k]) {
        const p = at(nrm(t, k));
        R.text(ctx, E.fmt(t), p[0] + ox, p[1] + oy, 8, { a: 'center', b: 'middle' });
      }
      const p = at(0);
      R.text(ctx, 'xyz'[k], p[0] + ox * 2.4, p[1] + oy * 2.4, 10, { a: 'center', b: 'middle', w: 700 });
    });
    // everything as pieces, far to near
    const Q = [],
      [z0, z1] = box[2],
      zc = p => [p[0], p[1], Math.max(z0, Math.min(z1, p[2]))];
    const inside = p => p.every((v, k) => v >= box[k][0] - 1e-9 && v <= box[k][1] + 1e-9);
    for (const o of parts) {
      const c = col(o);
      if (o.grid) {
        const G = o.grid,
          S = G.map(r => r.map(p => (p.every(Number.isFinite) ? P(zc(p)) : null)));
        for (let j = 0; j + 1 < G.length; j++)
          for (let i = 0; i + 1 < G[j].length; i++) {
            const g = [G[j][i], G[j][i + 1], G[j + 1][i + 1], G[j + 1][i]],
              s = [S[j][i], S[j][i + 1], S[j + 1][i + 1], S[j + 1][i]];
            if (s.some(q => !q) || g.every(q => q[2] > z1) || g.every(q => q[2] < z0)) continue;
            if (o.it.kind === 'psurf' && !g.some(inside)) continue;
            // light from the upper left, by the normal of the patch in the drawn box
            const e = g.map(q => [nrm(q[0], 0), nrm(q[1], 1), nrm(Math.max(z0, Math.min(z1, q[2])), 2) * 0.8]),
              a = [0, 1, 2].map(k => e[2][k] - e[0][k]),
              b = [0, 1, 2].map(k => e[3][k] - e[1][k]),
              nx = a[1] * b[2] - a[2] * b[1],
              ny = a[2] * b[0] - a[0] * b[2],
              nz = a[0] * b[1] - a[1] * b[0],
              l = Math.hypot(nx, ny, nz) || 1,
              lit = Math.abs(-0.35 * nx - 0.45 * ny + 0.82 * nz) / l;
            Q.push({ d: (s[0][2] + s[1][2] + s[2][2] + s[3][2]) / 4, s, c: shade(c, 0.62 + 0.78 * lit) });
          }
      } else if (o.line) {
        for (let i = 1; i < o.line.length; i++) {
          const a = o.line[i - 1],
            b = o.line[i];
          if (![...a, ...b].every(Number.isFinite) || !inside(a) || !inside(b)) continue;
          const p = P(a),
            q = P(b);
          Q.push({ d: (p[2] + q[2]) / 2 - 0.02, l: [p, q], c });
        }
      } else
        for (const p of o.pts)
          if (inside(p)) {
            const q = P(p);
            Q.push({ d: q[2] - 0.04, o: q, c });
          }
    }
    Q.sort((a, b) => b.d - a.d);
    for (const q of Q) {
      ctx.beginPath();
      if (q.s) {
        q.s.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
        ctx.closePath();
        ctx.fillStyle = q.c;
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.22)';
        ctx.lineWidth = 0.4;
        ctx.stroke();
      } else if (q.l) {
        ctx.moveTo(q.l[0][0], q.l[0][1]);
        ctx.lineTo(q.l[1][0], q.l[1][1]);
        ctx.strokeStyle = q.c;
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.stroke();
      } else {
        ctx.arc(q.o[0], q.o[1], 3.4, 0, 7);
        ctx.fillStyle = q.c;
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    ctx.restore();
  };
  V.csv = B => {
    const q = s => '"' + String(s).replace(/"/g, '""') + '"',
      rows = [['curve', 'x', 'y', 'z']];
    for (const o of B.parts)
      for (const p of o.pts || o.line || o.grid.flat()) if (p.every(Number.isFinite)) rows.push([q(o.name), ...p]);
    return rows;
  };
})();
