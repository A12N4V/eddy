"""EDDY mark, generated (numogram-inspired, not a copy).

Rules, all computed:
  zones      k = 0..9 sit on a logarithmic spiral r = a * e^(b*theta), theta_k = k * golden angle
             (the eddy: a vortex that winds outward from the plex 0)
  syzygies   k <-> 9 - k (pairs summing to 9) are linked by swirl arcs bent around the centre
  currents   the three syzygies with the largest |difference| (9::0 excluded) carry flow:
             drawn as tapered, stippled bands with arrowheads, direction from the larger zone
  gates      zone n opens to the digital root of its triangular number T(n) = n(n+1)/2;
             the small numbered bubbles carry T(n), as in a numogram

Run:  python3 make_logo.py   ->  eddy_logo.svg, eddy_logo_ink.svg, eddy_mark.svg, eddy_mark_ink.svg, eddy_mark_paper.svg
"""
import math, random, os

PHI = (1 + 5 ** 0.5) / 2
GA = 2 * math.pi / PHI ** 2          # golden angle
HERE = os.path.dirname(os.path.abspath(__file__))


def droot(n):
    return 0 if n == 0 else 1 + (n - 1) % 9


def zones(cx, cy, R, rot=math.pi / 2):
    """Vogel's phyllotaxis: r = R*sqrt(k/9), theta = k * golden angle"""
    return [(cx + R * math.sqrt(k / 9) * math.cos(rot + k * GA), cy + R * math.sqrt(k / 9) * math.sin(rot + k * GA)) for k in range(10)]


def qbez(p0, c, p1, t):
    u = 1 - t
    return (u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1])


def qtan(p0, c, p1, t):
    dx = 2 * (1 - t) * (c[0] - p0[0]) + 2 * t * (p1[0] - c[0])
    dy = 2 * (1 - t) * (c[1] - p0[1]) + 2 * t * (p1[1] - c[1])
    L = math.hypot(dx, dy) or 1
    return dx / L, dy / L


def swirl_ctrl(p0, p1, cx, cy, ang=0.55, pull=0.22):
    mx, my = (p0[0] + p1[0]) / 2 - cx, (p0[1] + p1[1]) / 2 - cy
    ca, sa = math.cos(ang), math.sin(ang)
    rx, ry = mx * ca - my * sa, mx * sa + my * ca
    d = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
    L = math.hypot(rx, ry) or 1
    return cx + rx + rx / L * d * pull, cy + ry + ry / L * d * pull


def trim(p0, c, p1, r0, r1):
    """parameter range that starts/ends outside the zone circles"""
    def find(p, r, fwd):
        lo, hi = (0, 0.5) if fwd else (0.5, 1)
        for _ in range(30):
            m = (lo + hi) / 2
            q = qbez(p0, c, p1, m)
            inside = math.hypot(q[0] - p[0], q[1] - p[1]) < r
            if fwd:
                lo, hi = (m, hi) if inside else (lo, m)
            else:
                lo, hi = (lo, m) if inside else (m, hi)
        return (lo + hi) / 2
    return find(p0, r0, True), find(p1, r1, False)


def build(fg="#fff", bg="#000", size=512, numbers=True, gates=True, stipple=True, seed=9, zr=21):
    rnd = random.Random(seed)
    cx = cy = size / 2
    Z = zones(cx, cy, size * 0.36)
    # recentre on bounding box
    xs = [p[0] for p in Z]; ys = [p[1] for p in Z]
    ox, oy = cx - (min(xs) + max(xs)) / 2, cy - (min(ys) + max(ys)) / 2
    Z = [(x + ox, y + oy) for x, y in Z]
    ccx, ccy = Z[0]
    sw = size / 512
    el = []
    add = el.append
    add(f'<rect width="{size}" height="{size}" fill="{bg}"/>' if bg else '')

    # spiral backbone (the eddy), dotted
    pts = []
    for i in range(0, 600):
        th = i / 600 * 9 * GA
        r = size * 0.36 * math.sqrt(th / (9 * GA))
        pts.append((ccx + r * math.cos(math.pi / 2 + th), ccy + r * math.sin(math.pi / 2 + th)))
    d = "M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in pts)
    add(f'<path d="{d}" fill="none" stroke="{fg}" stroke-width="{0.9*sw:.2f}" stroke-dasharray="{0.1*sw:.1f} {4*sw:.1f}" stroke-linecap="round" opacity=".7"/>')

    # syzygies
    pairs = [(k, 9 - k) for k in range(5)]  # 0::9 1::8 2::7 3::6 4::5
    currents = sorted([p for p in pairs if p != (0, 9)], key=lambda p: -abs(p[0] - p[1]))[:3]
    for a, b in pairs:
        hi, lo = (b, a)  # flow from the larger zone to the smaller
        p0, p1 = Z[hi], Z[lo]
        c = swirl_ctrl(p0, p1, ccx, ccy)
        t0, t1 = trim(p0, c, p1, zr * sw + 3 * sw, zr * sw + 9 * sw)
        if (a, b) in currents:
            # tapered band
            N = 60
            left, right = [], []
            for i in range(N + 1):
                t = t0 + (t1 - t0) * i / N
                q = qbez(p0, c, p1, t); tx, ty = qtan(p0, c, p1, t)
                w = (0.8 + 4.2 * (i / N) ** 1.4) * sw
                left.append((q[0] - ty * w, q[1] + tx * w)); right.append((q[0] + ty * w, q[1] - tx * w))
            poly = left + right[::-1]
            add('<path d="M' + " L".join(f"{x:.1f},{y:.1f}" for x, y in poly) + f'Z" fill="{fg}"/>')
            # arrowhead
            q = qbez(p0, c, p1, t1); tx, ty = qtan(p0, c, p1, t1)
            L, W = 14 * sw, 9 * sw
            tip = (q[0] + tx * L, q[1] + ty * L)
            add(f'<path d="M{tip[0]:.1f},{tip[1]:.1f} L{q[0]-ty*W:.1f},{q[1]+tx*W:.1f} L{q[0]+ty*W:.1f},{q[1]-tx*W:.1f}Z" fill="{fg}"/>')
            # stipple on the outer side, density falling off with distance
            if stipple:
                for _ in range(int(380 * (sw ** 0.2))):
                    t = t0 + (t1 - t0) * rnd.random() ** 0.8
                    q = qbez(p0, c, p1, t); tx, ty = qtan(p0, c, p1, t)
                    dist = 5 * sw + (rnd.random() ** 2.4) * 18 * sw * (0.3 + t)
                    side = 1 if (q[0] - ccx) * (-ty) + (q[1] - ccy) * tx > 0 else -1
                    x, y = q[0] - ty * dist * side * 1.0, q[1] + tx * dist * side * 1.0
                    add(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{(0.55 + rnd.random()*0.5)*sw:.2f}" fill="{fg}"/>')
        else:
            pts = [qbez(p0, c, p1, t0 + (t1 - t0) * i / 40) for i in range(41)]
            add('<path d="M' + " L".join(f"{x:.1f},{y:.1f}" for x, y in pts) + f'" fill="none" stroke="{fg}" stroke-width="{1.4*sw:.2f}"/>')
            q = pts[-1]; tx, ty = qtan(p0, c, p1, t1); L, W = 8 * sw, 4.5 * sw
            add(f'<path d="M{q[0]+tx*L:.1f},{q[1]+ty*L:.1f} L{q[0]-ty*W:.1f},{q[1]+tx*W:.1f} L{q[0]+ty*W:.1f},{q[1]-tx*W:.1f}Z" fill="{fg}"/>')

    # gates: zone n -> droot(T(n)), small bubble with T(n)
    if gates:
        for n in (3, 4, 5, 7, 8, 9):
            T = n * (n + 1) // 2; g = droot(T)
            if g == n:
                continue
            p0, p1 = Z[n], Z[g]
            c = swirl_ctrl(p0, p1, ccx, ccy, ang=-0.9, pull=0.55)
            t0, t1 = trim(p0, c, p1, zr * sw + 2 * sw, zr * sw + 6 * sw)
            pts = [qbez(p0, c, p1, t0 + (t1 - t0) * i / 40) for i in range(41)]
            add('<path d="M' + " L".join(f"{x:.1f},{y:.1f}" for x, y in pts) + f'" fill="none" stroke="{fg}" stroke-width="{0.9*sw:.2f}" opacity=".8"/>')
            q = pts[-1]; tx, ty = qtan(p0, c, p1, t1); L, W = 6 * sw, 3.2 * sw
            add(f'<path d="M{q[0]+tx*L:.1f},{q[1]+ty*L:.1f} L{q[0]-ty*W:.1f},{q[1]+tx*W:.1f} L{q[0]+ty*W:.1f},{q[1]-tx*W:.1f}Z" fill="{fg}"/>')
            m = pts[12]
            br = 8.5 * sw
            add(f'<circle cx="{m[0]:.1f}" cy="{m[1]:.1f}" r="{br:.1f}" fill="{bg or "#fff"}" stroke="{fg}" stroke-width="{1*sw:.2f}"/>')
            add(f'<text x="{m[0]:.1f}" y="{m[1]+3*sw:.1f}" font-size="{8*sw:.1f}" text-anchor="middle" fill="{fg}">{T}</text>')

    # zones
    for k, (x, y) in enumerate(Z):
        r = zr * sw * (0.85 if k == 0 else 1)
        add(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.1f}" fill="{bg or "#fff"}" stroke="{fg}" stroke-width="{2.2*sw:.2f}"/>')
        # triangle marks the direction of the syzygy partner
        px, py = Z[9 - k]; a = math.atan2(py - y, px - x)
        bx, by = x + r * 0.62 * math.cos(a), y + r * 0.62 * math.sin(a); ts = r * 0.2
        tri = [(bx + ts * math.cos(a), by + ts * math.sin(a)), (bx + ts * math.cos(a + 2.3), by + ts * math.sin(a + 2.3)), (bx + ts * math.cos(a - 2.3), by + ts * math.sin(a - 2.3))]
        add('<path d="M' + " L".join(f"{u:.1f},{v:.1f}" for u, v in tri) + f'Z" fill="{fg}"/>')
        if numbers:
            ax, ay = x - 0.12 * r * math.cos(a), y - 0.12 * r * math.sin(a)
            add(f'<text x="{ax:.1f}" y="{ay+5*sw:.1f}" font-size="{14*sw:.1f}" font-weight="700" text-anchor="middle" fill="{fg}">{k}</text>')

    body = "\n".join(e for e in el if e)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}" width="{size}" height="{size}" '
            f'font-family="JetBrains Mono, Menlo, monospace">\n{body}\n</svg>\n')


def mark(fg="#fff", bg=None, size=64):
    """small mark for 16-64 px: one current spiralling (r = c*sqrt(theta)) into the plex, a zone ring at its source"""
    cx = cy = size / 2
    s = size / 64
    el = [f'<rect width="{size}" height="{size}" rx="{12*s:.1f}" fill="{bg}"/>' if bg else '']
    th0, th1 = 1.2 * math.pi, 4.7 * math.pi
    def P(th):
        r = 25 * s * math.sqrt(1 - (th - th0) / (th1 - th0) * 0.9)
        return cx + r * math.cos(th), cy + r * math.sin(th)
    N = 80; L = []; Rr = []
    for i in range(N + 1):
        th = th0 + (th1 - th0) * i / N * 0.86
        x, y = P(th); x2, y2 = P(th + 1e-3); tx, ty = x2 - x, y2 - y; d = math.hypot(tx, ty); tx, ty = tx / d, ty / d
        w = (0.6 + 2.6 * (i / N) ** 1.2) * s
        L.append((x - ty * w, y + tx * w)); Rr.append((x + ty * w, y - tx * w))
    el.append('<path d="M' + " L".join(f"{x:.1f},{y:.1f}" for x, y in L + Rr[::-1]) + f'Z" fill="{fg}"/>')
    x, y = P(th0 + (th1 - th0) * 0.86); hl, hw = 7 * s, 5.5 * s
    el.append(f'<path d="M{x+tx*hl:.1f},{y+ty*hl:.1f} L{x-ty*hw:.1f},{y+tx*hw:.1f} L{x+ty*hw:.1f},{y-tx*hw:.1f}Z" fill="{fg}"/>')
    x0, y0 = P(th0)
    el.append(f'<circle cx="{x0:.1f}" cy="{y0:.1f}" r="{6*s:.1f}" fill="{bg or "none"}" stroke="{fg}" stroke-width="{3*s:.1f}"/>')
    el.append(f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{2.8*s:.1f}" fill="{fg}"/>')
    body = "\n".join(e for e in el if e)
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}" width="{size}" height="{size}">\n{body}\n</svg>\n'


if __name__ == "__main__":
    w = lambda n, s: open(os.path.join(HERE, n), "w").write(s)
    w("eddy_logo.svg", build("#fff", "#000"))
    w("eddy_logo_ink.svg", build("#000", "#fff"))
    w("eddy_mark.svg", mark("#fff", "#000"))
    w("eddy_mark_ink.svg", mark("#000", None))
    w("eddy_mark_paper.svg", mark("#fff", None))
    print("ok")
