"""Draws the sample X-rays in public/samples. They are computed from simple shapes, so they show nobody.

A film records how much tissue lies in the way of the ray. Each shape here adds (or, for air, removes) a thickness
in centimetres; the film curve turns the sum into grey. Run: python3 scripts/draw_xrays.py
"""
import math, os
import cv2
import numpy as np
from scipy.interpolate import PchipInterpolator

OUT = os.path.join(os.path.dirname(__file__), "..", "public", "samples")
S = 34  # pixels in a centimetre, for the chest
SMALL = 56  # and for the hand and the knee


class Film:
    def __init__(self, w, h, seed, S=S):
        self.w, self.h = w, h
        y, x = np.mgrid[0 : int(h * S), 0 : int(w * S)].astype(np.float32)
        self.x, self.y = x / S - w / 2, y / S
        self.p = np.zeros_like(self.x)
        self.r = np.random.default_rng(seed)
        big = lambda k: cv2.resize(self.r.standard_normal((int(h * k) + 2, int(w * k) + 2)).astype(np.float32), (x.shape[1], x.shape[0]), interpolation=cv2.INTER_CUBIC)
        self.fine, self.cloud = big(9) * 0.6 + big(4) * 0.4, big(0.5)

    def ellipse(self, cx, cy, a, b, depth, turn=0.0, power=0.5):
        c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
        u, v = (self.x - cx) * c + (self.y - cy) * s, -(self.x - cx) * s + (self.y - cy) * c
        return depth * np.clip(1 - (u / a) ** 2 - (v / b) ** 2, 0, None) ** power

    def path(self, pts):
        """Distance to a curve, and how far along it the nearest point is."""
        best, along = np.full_like(self.x, 1e9), np.zeros_like(self.x)
        n = len(pts) - 1
        for i in range(n):
            (ax, ay), (bx, by) = pts[i][:2], pts[i + 1][:2]
            dx, dy = bx - ax, by - ay
            t = np.clip(((self.x - ax) * dx + (self.y - ay) * dy) / (dx * dx + dy * dy + 1e-9), 0, 1)
            d = np.hypot(self.x - ax - t * dx, self.y - ay - t * dy)
            m = d < best
            best[m], along[m] = d[m], ((i + t) / n)[m]
        return best, along

    def tube(self, pts, radius, wall=0.3, hard=4.0, gain=None):
        """A long bone or rib: a dense wall around a looser core."""
        d, t = self.path(pts)
        r = radius(t) if callable(radius) else np.float32(radius)
        inner = np.clip(r * (1 - wall), 0, None)
        out = 2 * np.sqrt(np.clip(r * r - d * d, 0, None))
        core = 2 * np.sqrt(np.clip(inner * inner - d * d, 0, None))
        body = hard * (out - core * (0.74 + 0.05 * self.fine))
        return body * (gain(t) if gain else 1)

    def save(self, name, lo, hi, curve=1.0, mark="R", mark_at=(0.07, 0.09), quality=80):
        p = cv2.GaussianBlur(self.p, (0, 0), 1.1)
        p = p + 0.55 * (p - cv2.GaussianBlur(p, (0, 0), 9))  # the edge lift every digital film has
        v = 1 / (1 + np.exp(-((p - lo) / (hi - lo) * 6.4 - 3.2)))
        v = np.clip((v - 0.039) / 0.922, 0, 1) ** curve
        v = v + self.r.normal(0, 0.011, v.shape) * (0.5 + v)
        fall = 1 - 0.12 * ((self.x / (self.w / 2)) ** 2 + ((self.y - self.h / 2) / (self.h / 2)) ** 2) / 2
        img = np.clip(v * fall * 246 + 5, 0, 255).astype(np.uint8)
        h, w = img.shape
        at = (int(w * mark_at[0]), int(h * mark_at[1]))
        cv2.putText(img, mark, at, cv2.FONT_HERSHEY_DUPLEX, 1.7, 240, 3, cv2.LINE_AA)
        cv2.putText(img, "DEMO", (at[0], at[1] + 30), cv2.FONT_HERSHEY_DUPLEX, 0.62, 215, 1, cv2.LINE_AA)
        path = os.path.join(OUT, name)
        cv2.imwrite(path, img, [cv2.IMWRITE_JPEG_QUALITY, quality])
        print(name, img.shape, os.path.getsize(path) // 1024, "KB")


def lerp(v, xs, ys):
    return np.interp(v, xs, ys).astype(np.float32)


def flow(v, xs, ys):
    """Like lerp, without corners: for the outline of a bone."""
    return PchipInterpolator(xs, ys, extrapolate=True)(np.clip(v, xs[0], xs[-1])).astype(np.float32)


def soft(v, k=0.12):
    return 1 / (1 + np.exp(-np.clip(v / k, -40, 40)))


def chest(name, seed, lean=0.0, heart=1.0, breath=0.0):
    f = Film(36, 39, seed)
    f.x = f.x + lean * (f.y - 19) * 0.01
    x, y, p = f.x, f.y, f.p
    ax = np.abs(x)

    # The body, with shoulders and upper arms.
    w = lerp(y, [0, 3, 5, 7.5, 11, 16, 24, 32, 39], [6.2, 6.6, 11, 17.5, 18.6, 17.2, 16.4, 16.2, 16.6])
    depth = lerp(y, [0, 4, 8, 14, 22, 30, 39], [10, 11, 14, 18, 20, 20.5, 21])
    p += depth * np.clip(1 - (ax / w) ** 2, 0, None) ** 0.42 * 0.62
    p += 6.5 * np.sqrt(np.clip(1 - ((ax - 19.4) / 3.6) ** 2, 0, None)) * soft(y - 8, 1.0)

    # Lungs: air between the ribs and the middle, down to the dome of the diaphragm.
    for side in (-1, 1):
        u = x * side
        top, low = 4.6, 29.6 + breath + (0.0 if side < 0 else 1.0)
        outer = lerp(y, [4.6, 5.6, 7, 9, 12, 16, 21, 26, 31], [4.6, 7.0, 8.9, 10.7, 12.3, 13.5, 14.3, 14.7, 14.7])
        inner = lerp(y, [4.6, 7, 11, 16, 24, 31], [2.4, 2.0, 2.1, 2.2, 2.3, 2.6])
        c, h = (outer + inner) / 2, (outer - inner) / 2
        dome = low - 4.6 * np.clip(1 - ((u - 7.4) / 8.4) ** 2, 0, None) ** 0.8 + 2.6 * np.clip((u - 11.5) / 3.2, 0, None) ** 2
        air = np.clip(1 - np.abs((u - c) / h) ** 2.6, 0, None) ** 0.6
        air *= np.clip((y - top) / 3.4, 0, 1) ** 0.55 * soft(dome - y, 0.09)
        p -= air * lerp(y, [4, 9, 16, 28], [5.6, 7.6, 9.0, 8.8]) * (1 + 0.012 * f.cloud)

    # Heart, great vessels, windpipe.
    beat = f.ellipse(2.5, 22.6, 6.5 * heart, 5.1 * heart, 5.6, 32, 0.42)
    beat = np.maximum(beat, f.ellipse(-1.3, 21.8, 3.3, 4.7, 4.6, 0, 0.45))
    beat = np.maximum(beat, f.ellipse(2.4, 11.6, 1.9, 1.8, 3.2, 0, 0.45))
    beat = np.maximum(beat, f.ellipse(2.0, 16.2, 2.5, 4.4, 3.0, 8, 0.5))
    beat = np.maximum(beat, f.ellipse(-0.4, 13, 2.6, 6.0, 2.6, 0, 0.5))
    p += beat * soft(30.5 - y, 0.8)
    wind = f.tube([(0.1, -1), (0.0, 6), (0.35, 12.4)], 0.85, 0.02, 0.0)
    d, _ = f.path([(0.1, -1), (0.0, 6), (0.35, 12.4)])
    p -= 1.9 * np.sqrt(np.clip(0.85**2 - d * d, 0, None)) + wind
    for q in ([(0.35, 12.3), (-1.4, 14.2), (-2.9, 15.4)], [(0.35, 12.3), (2.3, 14.5), (4.0, 15.6)]):
        d, _ = f.path(q)
        p -= 1.6 * np.sqrt(np.clip(0.6**2 - d * d, 0, None))
    p -= f.ellipse(6.6, 31.6 + breath, 3.1, 1.9, 4.2, -12)  # air in the stomach

    # Vessels fan out from each hilum and thin towards the edge.
    def branch(px, py, ang, r, left):
        if left == 0 or r < 0.035:
            return
        step = f.r.uniform(1.5, 2.7)
        qx, qy = px + step * math.cos(ang), py + step * math.sin(ang)
        d, t = f.path([(px, py), ((px + qx) / 2 + f.r.normal(0, 0.12), (py + qy) / 2 + f.r.normal(0, 0.12)), (qx, qy)])
        rr = r * (1 - 0.3 * t)
        p[:] += 2.3 * np.sqrt(np.clip(rr * rr - d * d, 0, None))
        for s in (-1, 1):
            branch(qx, qy, ang + s * f.r.uniform(0.18, 0.55), r * f.r.uniform(0.6, 0.78), left - 1)

    for side, hx, hy in ((-1, -3.4, 16.3), (1, 4.3, 15.6)):
        p += f.ellipse(hx, hy, 1.25, 2.1, 1.3, side * 14, 0.8)
        for a in (-72, -38, -8, 22, 48, 74):
            ang = math.radians(a)
            branch(hx, hy, ang if side > 0 else math.pi - ang, f.r.uniform(0.27, 0.36), 5)

    # Spine: one vertebra after another, with the pedicles as two eyes.
    yy, k = 1.0, 0
    while yy < 40:
        tall, half = 1.75 + 0.045 * k, 1.35 + 0.035 * k
        box = np.clip(1 - np.abs((x - 0.05) / half) ** 6 - np.abs((y - yy) / (tall / 2)) ** 6, 0, None) ** 0.35
        rim = np.clip(1 - np.abs((x - 0.05) / (half * 0.86)) ** 6 - np.abs((y - yy) / (tall / 2 * 0.8)) ** 6, 0, None) ** 0.35
        p += 2.5 * box - 0.75 * rim + 0.12 * box * f.fine
        for s in (-1, 1):
            p += f.ellipse(s * half * 0.62, yy - 0.2, 0.36, 0.5, 0.9) - f.ellipse(s * half * 0.62, yy - 0.2, 0.2, 0.32, 0.7)
            p += f.ellipse(s * (half + 0.6), yy - 0.25, 1.0, 0.34, 0.8, s * -14)
        p += f.ellipse(0.05, yy + 0.55, 0.26, 0.85, 1.0)
        yy += tall + 0.34
        k += 1

    # Ribs: loops round the chest, seen from behind. The side of each loop runs along the ray, so it is brightest.
    for i in range(10):
        y0 = 5.6 + i * 2.32 + 0.02 * i * i
        half = [6.2, 9.0, 10.9, 12.3, 13.3, 14.0, 14.5, 14.8, 14.8, 14.4][i]
        end = [2.35, 2.4, 2.45, 2.42, 2.38, 2.3, 2.2, 2.05, 1.9, 1.75][i]
        fall = [3.4, 4.6, 5.7, 6.6, 7.2, 7.6, 7.8, 7.8, 7.4, 6.8][i]
        for side in (-1, 1):
            pts, gains = [], []
            for t in np.linspace(0.13, end, 34):
                px = half * math.sin(t) ** 0.92
                py = y0 - 0.5 * math.sin(min(t, 1.2) * 2.4) + (fall + 0.25 * i) * ((1 - math.cos(t)) / 2) ** 0.95
                pts.append((side * px, py))
            for t in np.linspace(0.13, end, 60):
                gains.append(min(2.3, 1 / max(0.3, abs(math.cos(t)) ** 0.6)) * (0.98 if t < 1.6 else 0.72))
            g = np.array(gains)
            p += f.tube(pts, lambda t: 0.5 + 0.12 * t, 0.26, 1.02, lambda t, g=g: np.interp(t, np.linspace(0, 1, len(g)), g).astype(np.float32))

    # Collar bones, shoulder blades, upper arms.
    for s in (-1, 1):
        p += f.tube([(s * 1.9, 7.6), (s * 4.6, 7.3), (s * 8.2, 7.1), (s * 11.6, 6.3), (s * 14.2, 6.7)], lambda t: 0.62 - 0.16 * np.sin(t * math.pi), 0.28, 1.7)
        blade = f.ellipse(s * 13.7, 12.2, 2.0, 6.4, 1.1, s * 10, 0.3)
        p += blade + f.tube([(s * 12.2, 7.0), (s * 11.9, 12), (s * 13.2, 18.2)], 0.24, 0.6, 1.5)
        p += f.tube([(s * 13.0, 8.0), (s * 15.0, 7.0), (s * 16.4, 6.9)], 0.55, 0.3, 1.5)
        p += f.ellipse(s * 17.2, 7.7, 2.3, 2.4, 4.2, 0, 0.5) - f.ellipse(s * 17.2, 7.7, 2.0, 2.1, 2.7, 0, 0.5)
        p += f.tube([(s * 17.6, 8.6), (s * 18.3, 14), (s * 18.7, 22)], lambda t: 1.45 - 0.5 * np.clip(t * 3, 0, 1), 0.3, 1.5)
    # Lungs and belly differ too much for one film, so the curve gives the thin parts more room, as real films do.
    f.p = 17 * (np.clip(p + 0.6, 0.02, None) / 17) ** 0.62
    f.save(name, 0.6, 19.0, 1.0)


def shaft(f, a, b, mid, end1, end2, hard=2.6, wall=0.34):
    """A finger bone: narrow in the middle, wide at the joints."""
    r = lambda t: mid + (end1 - mid) * np.clip(1 - t / 0.42, 0, 1) ** 2.0 + (end2 - mid) * np.clip((t - 0.58) / 0.42, 0, 1) ** 2.0
    k = lambda t: 0.34 * hard + 0.66 * hard * np.sin(np.clip(t, 0.02, 0.98) * math.pi) ** 0.5
    (ax, ay), (bx, by) = a, b
    L = math.hypot(bx - ax, by - ay)
    ux, uy = (bx - ax) / L, (by - ay) / L
    # Round caps would make the bone too long, so the axis stops short of the joint.
    A, B = (ax + ux * end1 * 0.75, ay + uy * end1 * 0.75), (bx - ux * end2 * 0.75, by - uy * end2 * 0.75)
    pts = [(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t) for t in np.linspace(0, 1, 10)]
    d, t = f.path(pts)
    out = 2 * np.sqrt(np.clip(r(t) ** 2 - d * d, 0, None))
    ri = r(t) * (1 - wall * (0.35 + 0.65 * np.sin(np.clip(t, 0, 1) * math.pi)))
    core = 2 * np.sqrt(np.clip(ri**2 - d * d, 0, None))
    return hard * (out - core * (0.6 + 0.09 * f.fine)) * (0.9 + 0.1 * k(t) / hard)


def hand(name, seed):
    f = Film(17, 23, seed, SMALL)
    p = f.p
    flesh = np.zeros_like(p)

    def fat(pts, r, k=1.0):
        d, t = f.path(pts)
        rr = r(t) if callable(r) else r
        np.maximum(flesh, k * 2 * np.sqrt(np.clip(rr * rr - d * d, 0, None)), out=flesh)

    # finger: knuckle, then the lengths and direction of its bones
    fingers = [
        ((-2.95, 11.2), -101, (4.3, 2.55, 1.9), 0.92), ((-0.85, 10.6), -93, (4.7, 3.0, 2.05), 0.96),
        ((1.2, 11.0), -86, (4.35, 2.85, 2.0), 0.9), ((3.05, 12.0), -76, (3.45, 2.05, 1.75), 0.8),
    ]
    bases = [(-1.65, 17.3), (-0.45, 17.05), (0.7, 17.2), (1.75, 17.55)]
    for (kx, ky), ang, bones, size in fingers:
        a, pt, line = math.radians(ang), (kx, ky), [(kx, ky + 1.5)]
        for n, L in enumerate(bones):
            q = (pt[0] + L * math.cos(a), pt[1] + L * math.sin(a))
            m, e1, e2 = [(0.40, 0.66, 0.50), (0.33, 0.55, 0.42), (0.2, 0.48, 0.24)][n]
            p += shaft(f, (pt[0] + 0.07 * math.cos(a), pt[1] + 0.07 * math.sin(a)), q, m * size, e1 * size, e2 * size)
            line.append(q)
            pt, a = q, a + math.radians(1.2)
        p += f.ellipse(pt[0], pt[1] + 0.12, 0.34 * size, 0.24, 0.9)
        line.append((pt[0] + 0.25 * math.cos(a), pt[1] + 0.25 * math.sin(a)))
        fat(line, lambda t, s=size: (1.0 - 0.22 * t) * s, 0.8)
    for (kx, ky), b, size in zip([x[0] for x in fingers], bases, (1.0, 0.98, 0.9, 0.88)):
        p += shaft(f, b, (kx, ky), 0.42 * size, 0.74 * size, 0.76 * size)
        p += f.ellipse(kx, ky + 0.45, 0.66 * size, 0.6 * size, 0.7)
    # thumb
    p += shaft(f, (-2.7, 17.6), (-5.35, 14.6), 0.5, 0.8, 0.78)
    p += shaft(f, (-5.4, 14.5), (-6.55, 11.7), 0.43, 0.74, 0.58)
    p += shaft(f, (-6.57, 11.6), (-6.9, 9.5), 0.28, 0.6, 0.3)
    fat([(-2.4, 17.6), (-5.3, 14.6), (-6.55, 11.6), (-6.95, 9.2)], lambda t: 1.7 - 0.72 * t, 0.85)
    # palm and wrist
    fat([(-1.6, 12.6), (-0.8, 17.5)], lambda t: 2.5 - 0.1 * t, 0.62)
    fat([(1.9, 13.0), (0.9, 17.8)], lambda t: 2.3 - 0.1 * t, 0.62)
    fat([(-0.2, 18), (0.0, 24)], 2.95, 0.72)
    flesh[:] = cv2.GaussianBlur(flesh, (0, 0), 7)
    # eight small bones of the wrist
    for cx, cy, a, b, t in ((-2.2, 18.35, 0.72, 0.62, 20), (-1.35, 18.2, 0.55, 0.62, -10), (-0.35, 18.5, 0.72, 1.12, 4), (0.85, 18.4, 0.74, 0.86, 18), (-1.7, 19.35, 0.66, 1.05, 38), (-0.25, 19.85, 0.82, 0.62, 6), (0.95, 19.6, 0.66, 0.68, 30), (1.42, 19.15, 0.42, 0.46, 0)):
        p += f.ellipse(cx, cy, a, b, 3.0, t, 0.3) - f.ellipse(cx, cy, a * 0.86, b * 0.86, 1.45 + 0.0, t, 0.35) + 0.2 * f.fine * (f.ellipse(cx, cy, a, b, 1, t) > 0)
    p += shaft(f, (-1.0, 25.5), (-0.95, 20.75), 0.78, 0.8, 1.45, 2.3)
    p += f.ellipse(-2.15, 20.75, 0.45, 0.62, 1.7, -18)
    p += shaft(f, (1.5, 25.5), (1.42, 20.95), 0.55, 0.56, 0.78, 2.3)
    p += flesh * 0.95
    f.save(name, 0.6, 6.4, 0.95, "L", (0.78, 0.09))


def knee(name, seed):
    f = Film(17, 23, seed, SMALL)
    x, y, p = f.x, f.y, f.p
    fine = f.fine

    def bone(left, right, ys, hard):
        """A bone from its two outlines: bright rims, a grained core."""
        L, R = flow(y, ys, left), flow(y, ys, right)
        c, h = (L + R) / 2, np.maximum((R - L) / 2, 1e-3)
        q = np.clip(1 - ((x - c) / h) ** 2, 0, None)
        wall = flow(y, ys, walls)
        qi = np.clip(1 - ((x - c) / np.maximum(h - wall, 1e-3)) ** 2, 0, None)
        ends = soft(y - ys[0], 0.05) * soft(ys[-1] - y, 0.05)
        return hard * (np.sqrt(q) * h * 1.5 - np.sqrt(qi) * np.maximum(h - wall, 0) * 1.5 * (0.66 + 0.045 * fine)) * ends

    leg = lerp(y, [0, 6, 11, 14, 19, 23], [6.9, 6.5, 6.2, 5.9, 5.8, 6.1])
    p += 9.5 * np.sqrt(np.clip(1 - ((x + 0.1) / leg) ** 2, 0, None)) * 0.42
    p += 0.5 * np.sqrt(np.clip(1 - ((x + 0.1) / (leg * 0.86)) ** 2, 0, None)) * (1 + 0.1 * f.cloud)

    ys = [-1, 3, 6, 8, 9.2, 10.2, 11.0, 11.55, 11.8]
    walls = [0.62, 0.6, 0.42, 0.2, 0.13, 0.11, 0.11, 0.12, 0.14]
    femur = bone([-1.7, -1.72, -2.1, -3.0, -4.0, -4.35, -4.25, -3.75, -2.9], [1.5, 1.55, 1.95, 2.8, 3.75, 4.05, 3.95, 3.45, 2.6], ys, 1.5)
    # the notch between the two rounded ends
    notch = np.clip(1 - ((x + 0.15) / 1.0) ** 2, 0, None) ** 0.5
    femur *= 1 - 0.55 * notch * soft(y - 10.2 - 0.9 * ((x + 0.15) / 1.0) ** 2, 0.09)
    femur *= soft(11.75 - 0.32 * (np.abs(np.abs(x + 0.15) - 2.2) / 1.1) ** 2 - y, 0.05)
    p += femur
    for cx in (-2.35, 2.05):  # the bright line under the cartilage
        d = np.abs(y - (11.62 - 0.32 * ((x - cx) / 1.1) ** 2))
        p += 1.15 * np.exp(-((d / 0.09) ** 2)) * soft(1.6 - np.abs(x - cx), 0.12)
    ys = [12.1, 12.35, 12.9, 13.8, 15.4, 18, 24]
    walls = [0.14, 0.13, 0.13, 0.16, 0.3, 0.56, 0.62]
    tibia = bone([-4.0, -4.3, -4.25, -3.7, -2.6, -1.85, -1.75], [3.7, 4.0, 3.95, 3.3, 2.2, 1.5, 1.45], ys, 1.45)
    p += tibia
    for cx in (-2.35, 2.05):
        d = np.abs(y - (12.2 + 0.09 * ((x - cx) / 1.3) ** 2))
        p += 1.2 * np.exp(-((d / 0.085) ** 2)) * soft(1.75 - np.abs(x - cx), 0.12)
    for cx in (-0.62, 0.42):  # the two small peaks
        p += 1.0 * soft(0.42 - np.abs(x - cx) * 1.1 - (12.15 - y), 0.05) * (y < 12.3) * (y > 11.6)
    ys = [13.5, 13.9, 14.7, 16, 24]
    walls = [0.1, 0.12, 0.16, 0.24, 0.3]
    p += bone([2.95, 2.75, 2.85, 3.15, 3.25], [3.9, 4.35, 4.3, 3.95, 4.05], ys, 1.7)
    p += f.ellipse(-0.2, 8.7, 2.05, 2.25, 1.5, 0, 0.35) - f.ellipse(-0.2, 8.7, 1.85, 2.05, 0.85, 0, 0.35)
    f.save(name, 1.0, 9.4, 0.95, "R", (0.07, 0.09))


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    chest("chest-a.jpg", 7)
    chest("chest-b.jpg", 23, lean=2.0, heart=1.03, breath=-0.7)
    hand("hand.jpg", 5)
    knee("knee.jpg", 11)
