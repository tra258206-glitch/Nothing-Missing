"""Nothing Missing - pictures.py: draws the pictures that the network learns from.
No photo is used. Every picture is a pile of overlapping shapes ("dead leaves") with colours, shadows, stripes,
rough surfaces, walls with windows and floors with tiles. Small rings and the other test pictures of the app are left out on purpose.

A second world for a twin network has clouds only: soft colours, not one line or edge.

  python3 pictures.py lines.npy 5000 1
  python3 pictures.py simple.npy 5000 1 --simple
  python3 pictures.py clouds.npy 5000 1 --clouds"""

import sys, numpy as np, cv2

S = 256


class Painter:
    def __init__(s, seed):
        s.r = np.random.default_rng(seed)
        s.bank = [s.texture(k) for k in range(90)]

    # ---- surfaces: grey fields, about -1..1 ----
    def noise(s, n, power, stretch=1.0, angle=0.0):
        """Noise as rough as nature: the finer the detail, the weaker it is."""
        r = s.r
        f = np.fft.fftfreq(n)
        y, x = np.meshgrid(f, f, indexing="ij")
        u = x * np.cos(angle) + y * np.sin(angle)
        v = (-x * np.sin(angle) + y * np.cos(angle)) * stretch
        a = 1 / np.maximum(np.hypot(u, v), 1 / n) ** power
        q = np.fft.ifft2(np.fft.fft2(r.standard_normal((n, n))) * a).real
        q -= q.mean()
        return (q / (q.std() * 2.2)).clip(-1.5, 1.5).astype(np.float32)

    def texture(s, k):
        r, n = s.r, 384
        y, x = np.mgrid[0:n, 0:n].astype(np.float32)
        a = r.uniform(0, np.pi) if r.random() < 0.5 else r.choice([0, np.pi / 2])
        u, v = x * np.cos(a) + y * np.sin(a), -x * np.sin(a) + y * np.cos(a)
        m = k % 9
        if m < 3:
            return s.noise(n, r.uniform(0.6, 2.0))
        if m == 3:
            return s.noise(n, r.uniform(0.8, 1.7), r.uniform(3, 12), r.uniform(0, np.pi))
        if m == 4:
            p = r.uniform(6, 46)
            q = np.sin(2 * np.pi * u / p) + r.uniform(-0.7, 0.7)
            return np.clip(q * r.uniform(1, 9), -1, 1) + 0.15 * s.noise(n, 1.4)
        if m == 5:
            p, q = r.uniform(8, 44, 2)
            return np.clip(np.sin(2 * np.pi * u / p) * np.sin(2 * np.pi * v / q) * r.uniform(1, 9), -1, 1)
        if m == 6:  # bricks
            h, w = r.uniform(9, 26), r.uniform(18, 60)
            row = np.floor(v / h)
            d = np.minimum(v % h, h - v % h)
            e = (u + row % 2 * w / 2) % w
            e = np.minimum(e, w - e)
            tone = np.random.default_rng(int(r.integers(1e9))).uniform(-0.5, 0.5, 97)[
                (row * 13 + np.floor((u + row % 2 * w / 2) / w) * 7).astype(int) % 97
            ]
            return np.where(np.minimum(d, e) < r.uniform(0.6, 1.8), r.choice([-1, 1]), tone).astype(np.float32) + 0.2 * s.noise(n, 1.2)
        if m == 7:
            p = r.uniform(12, 50)
            d = np.minimum(np.minimum(u % p, p - u % p), np.minimum(v % p, p - v % p))
            return np.where(d < r.uniform(0.5, 2.2), 1, -0.3).astype(np.float32) * r.choice([-1, 1]) + 0.12 * s.noise(n, 1.4)
        q = s.noise(n, 1.8)
        return np.clip(q * r.uniform(2, 8), -1, 1)  # spots and clouds with edges

    def surface(s):
        t = s.bank[s.r.integers(len(s.bank))]
        z = s.r.uniform(0.5, 1.6)
        n = int(S / z) if S / z < 380 else 380
        i, j = s.r.integers(0, 384 - n + 1, 2)
        t = t[i : i + n, j : j + n]
        if s.r.random() < 0.5:
            t = t[::-1]
        if s.r.random() < 0.5:
            t = t.T
        return cv2.resize(t.copy(), (S, S), interpolation=cv2.INTER_LINEAR)

    def floor(s):
        """A surface that runs away from the eye."""
        t = s.bank[s.r.choice([k for k in range(len(s.bank)) if k % 9 in (4, 5, 6, 7)])]
        r = s.r
        w = r.uniform(0.05, 0.45)
        h0 = r.uniform(-0.1, 0.1) * S
        a = np.float32([[0, 0], [383, 0], [383, 383], [0, 383]])
        b = np.float32(
            [
                [S * w + r.uniform(-60, 60), 0],
                [S * (1 - w) + r.uniform(-60, 60), h0],
                [S * r.uniform(1.1, 2.4), S],
                [-S * r.uniform(0.1, 1.4), S],
            ]
        )
        return cv2.warpPerspective(t, cv2.getPerspectiveTransform(a, b), (S, S), flags=cv2.INTER_AREA, borderMode=cv2.BORDER_REFLECT)

    # ---- colours ----
    def scheme(s):
        r = s.r
        h = r.uniform(0, 180)
        wide = r.choice([12, 40, 180])
        q = np.zeros((1, 9, 3), np.uint8)
        q[..., 0] = (h + r.normal(0, wide, 9)) % 180
        q[..., 1] = np.clip(255 * r.beta(1.4, 2.4, 9) * r.uniform(0.5, 1.6), 0, 255)
        q[..., 2] = np.clip(255 * r.beta(1.8, 1.4, 9), 8, 255)
        s.pal = cv2.cvtColor(q, cv2.COLOR_HSV2RGB)[0].astype(np.float32)

    def colour(s):
        return s.pal[s.r.integers(9)] + s.r.normal(0, 9, 3)

    def paint(s, texture=None):
        """A colour that changes a little from one side to the other, with a surface."""
        r = s.r
        a = s.colour()
        u = r.uniform(0, 2 * np.pi)
        g = s.x * np.cos(u) + s.y * np.sin(u)
        b = a + r.normal(0, 34, 3) * (r.random() < 0.6)
        f = a + (b - a) * g[..., None]
        if texture is not None or r.random() < 0.62:
            t = texture if texture is not None else s.surface()
            c = r.normal(0, 1, 3) * 0.35 + 1
            f = f + (t * r.uniform(2, 46) * r.random())[..., None] * c
        return f

    # ---- shapes ----
    def shape(s, size):
        r = s.r
        c = r.uniform(-0.1, 1.1, 2) * S
        k = r.random()
        m = np.zeros((S, S), np.uint8)
        F = 16
        poly = None
        if k < 0.22:
            e = r.uniform(0.35, 1)
            cv2.ellipse(
                m,
                tuple(int(v * F) for v in c),
                (int(size * F), max(8, int(size * e * F))),
                float(r.uniform(0, 180)),
                0,
                360,
                255,
                -1,
                cv2.LINE_AA,
                4,
            )
            return m
        if k < 0.50:  # boxes, mostly upright
            w, h = size * r.uniform(0.4, 1.6), size * r.uniform(0.4, 1.6)
            a = r.normal(0, 0.05) if r.random() < 0.6 else r.uniform(0, np.pi)
            poly = np.array([[-w, -h], [w, -h], [w, h], [-w, h]])
        elif k < 0.72:  # poles, stripes, wires
            w, h = r.uniform(0.8, max(2, size * 0.22)), size * r.uniform(2, 9)
            a = r.choice([0, np.pi / 2]) + r.normal(0, 0.06) if r.random() < 0.55 else r.uniform(0, np.pi)
            poly = np.array([[-w, -h], [w, -h], [w, h], [-w, h]])
        elif k < 0.86:
            n = r.integers(3, 8)
            t = np.sort(r.uniform(0, 2 * np.pi, n))
            poly = np.stack([np.cos(t), np.sin(t)], 1) * size * r.uniform(0.6, 1.3, (n, 1))
            a = 0
        elif k < 0.95:  # soft blobs
            t = np.linspace(0, 2 * np.pi, 48, endpoint=False)
            q = 1 + sum(r.normal(0, 0.28 / f) * np.cos(f * t + r.uniform(0, 7)) for f in range(1, 7))
            poly = np.stack([np.cos(t), np.sin(t)], 1) * size * q[:, None]
            a = 0
        else:  # a branch
            p = c + np.cumsum(
                np.concatenate(
                    [[[0, 0]], np.stack([np.cos(t := r.uniform(0, 7) + np.cumsum(r.normal(0, 0.35, 16))), np.sin(t)], 1) * size * 0.5]
                ),
                0,
            )
            cv2.polylines(m, [np.round(p * F).astype(np.int32)], False, 255, max(1, int(size * r.uniform(0.03, 0.16))), cv2.LINE_AA, 4)
            return m
        R = np.array([[np.cos(a), -np.sin(a)], [np.sin(a), np.cos(a)]])
        cv2.fillPoly(m, [np.round((poly @ R.T + c) * F).astype(np.int32)], 255, cv2.LINE_AA, 4)
        return m

    def lay(s, f, m, paint, shadow=False, line=False):
        a = m.astype(np.float32)[..., None] / 255
        if shadow:
            d = s.r.uniform(2, 14)
            o = s.r.uniform(-1, 1, 2) * d
            sh = cv2.warpAffine(cv2.GaussianBlur(m, (0, 0), d * 0.5), np.float32([[1, 0, o[0]], [0, 1, o[1]]]), (S, S))
            f = f * (1 - 0.5 * s.r.random() * sh[..., None].astype(np.float32) / 255)
        f = f * (1 - a) + paint * a
        if line:
            e = cv2.morphologyEx(m, cv2.MORPH_GRADIENT, np.ones((3, 3), np.uint8)).astype(np.float32)[..., None] / 255 * s.r.uniform(0.3, 1)
            f = f * (1 - e) + s.colour() * e
        return f

    def windows(s, f):
        """A wall with rows of windows, doors or books."""
        r = s.r
        x0, y0 = r.uniform(-0.2, 0.6, 2) * S
        w, h = r.uniform(0.3, 1.1, 2) * S
        m = np.zeros((S, S), np.uint8)
        cv2.rectangle(m, (int(x0), int(y0)), (int(x0 + w), int(y0 + h)), 255, -1)
        f = s.lay(f, m, s.paint(), r.random() < 0.3)
        dx, dy = r.uniform(12, 70, 2)
        a, b = r.uniform(0.3, 0.85, 2)
        m = np.zeros((S, S), np.uint8)
        F = 16
        for i in range(int(h / dy)):
            for j in range(int(w / dx)):
                p = (x0 + (j + 0.5 - a / 2) * dx, y0 + (i + 0.5 - b / 2) * dy)
                cv2.rectangle(
                    m, (int(p[0] * F), int(p[1] * F)), (int((p[0] + a * dx) * F), int((p[1] + b * dy) * F)), 255, -1, cv2.LINE_AA, 4
                )
        return s.lay(f, m, s.paint(), False, r.random() < 0.5)

    def picture(s):
        r = s.r
        s.scheme()
        a = r.uniform(0, 2 * np.pi)
        y, x = np.mgrid[0:S, 0:S].astype(np.float32) / S
        s.x, s.y = x, y
        f = s.paint()
        kind = r.random()
        if kind < 0.55:  # a place: a wall or sky above, ground below
            h = r.uniform(0.25, 0.8)
            tilt = r.normal(0, 0.05)
            m = ((y + tilt * (x - 0.5) > h) * 255).astype(np.uint8)
            f = s.lay(f, m, s.paint(s.floor() if r.random() < 0.7 else None))
            for _ in range(r.integers(0, 3)):
                f = s.windows(f)
        n = int(np.exp(r.uniform(np.log(2), np.log(90))))
        low = r.uniform(2, 9)
        big = r.uniform(24, 95)
        u = np.sort(r.random(n))
        sizes = 1 / np.sqrt(u / low**2 + (1 - u) / big**2)  # many small things, few large ones
        if r.random() < 0.6:
            sizes = sizes[::-1] if r.random() < 0.2 else sizes
        for z in sizes:
            f = s.lay(
                f,
                s.shape(float(z)),
                s.paint() if z > 14 else np.broadcast_to(s.colour(), (S, S, 3)),
                r.random() < 0.25 and z > 6,
                r.random() < 0.12 and z > 8,
            )
        if r.random() < 0.25:
            f = s.windows(f)
        light = 1 + r.uniform(0, 0.45) * ((x - 0.5) * np.cos(a) + (y - 0.5) * np.sin(a)) * 2
        f = f * light[..., None]
        if r.random() < 0.3:
            f = f * (1 + r.uniform(0, 0.3) * s.surface()[..., None])
        if r.random() < 0.6:
            f = cv2.GaussianBlur(f, (0, 0), r.uniform(0.4, 1.5))
        if r.random() < 0.6:
            f = f + r.normal(0, r.uniform(0.5, 7), (S, S, 1 if r.random() < 0.5 else 3))
        f = (f - 128) * r.uniform(0.7, 1.15) + 128 + r.uniform(-22, 22)
        return np.clip(f, 0, 255).astype(np.uint8)

    def simple(s):
        """A few strong things only: bands, halves, stripes, large curves, tiles. Lines that go on are learned fastest here."""
        r = s.r
        s.scheme()
        y, x = np.mgrid[0:S, 0:S].astype(np.float32) / S
        s.x, s.y = x, y
        F = 16
        first = r.random()
        last = None

        def fresh():
            nonlocal last
            for _ in range(6):
                c = s.colour()
                if last is None or np.abs(c - last).sum() > 110:
                    break
            last = c
            g = s.x * r.normal(0, 1) + s.y * r.normal(0, 1)
            f = c + r.normal(0, 16, 3) * g[..., None] * (r.random() < 0.5)
            if r.random() < 0.3:
                f = f + (s.surface() * r.uniform(2, 22))[..., None]
            return f

        f = fresh()
        if first < 0.3:
            t = s.bank[r.choice([k for k in range(len(s.bank)) if k % 9 in (4, 5, 6, 7)])]
            n = int(r.uniform(120, 380))
            i, j = r.integers(0, 384 - n + 1, 2)
            t = cv2.resize(t[i : i + n, j : j + n].copy(), (S, S), interpolation=cv2.INTER_LINEAR) if r.random() < 0.6 else s.floor()
            f = f + (t.T if r.random() < 0.5 else t)[..., None] * r.normal(0, 1, 3) * r.uniform(12, 60)
        for _ in range(r.integers(1, 6)):
            m = np.zeros((S, S), np.uint8)
            c = r.uniform(0.15, 0.85, 2) * S
            a = r.choice([0, np.pi / 2]) + r.normal(0, 0.08) if r.random() < 0.45 else r.uniform(0, np.pi)
            u, v = np.array([np.cos(a), np.sin(a)]), np.array([-np.sin(a), np.cos(a)])
            k = r.random()
            put = lambda q: cv2.fillPoly(m, [np.round(np.array(q) * F).astype(np.int32)], 255, cv2.LINE_AA, 4)
            if k < 0.5:
                w = np.exp(r.uniform(np.log(1.5), np.log(38)))
                put([c + u * 500 + v * w, c + u * 500 - v * w, c - u * 500 - v * w, c - u * 500 + v * w])
            elif k < 0.7:
                put([c + u * 500, c - u * 500, c - u * 500 + v * 700, c + u * 500 + v * 700])
            elif k < 0.82:
                b = r.uniform(0.5, 2.6)
                w = np.array([np.cos(a + b), np.sin(a + b)])
                put([c, c + u * 600, c + (u + w) * 600, c + w * 600])  # a corner
            else:
                q = r.uniform(90, 420)
                d = c + v * q
                cv2.circle(
                    m, (int(d[0] * F), int(d[1] * F)), int(q * F), 255, -1 if r.random() < 0.6 else int(r.uniform(3, 30)), cv2.LINE_AA, 4
                )
            f = s.lay(f, m, fresh(), r.random() < 0.15)
        if r.random() < 0.5:
            f = cv2.GaussianBlur(f, (0, 0), r.uniform(0.4, 1.6))
        if r.random() < 0.5:
            f = f + r.normal(0, r.uniform(0.5, 6), (S, S, 1 if r.random() < 0.5 else 3))
        return np.clip(f, 0, 255).astype(np.uint8)

    def clouds(s):
        """The other world: no lines, no edges, only soft clouds in the same kinds of colours."""
        r = s.r
        s.scheme()
        a, b, c = s.colour(), s.colour(), s.colour()
        n = [s.noise(S, r.uniform(1.7, 2.6)) for _ in range(3)]
        f = (
            a
            + (b - a) * (n[0][..., None] * 0.5 + 0.5)
            + (c - a) * n[1][..., None] * r.uniform(0, 0.6)
            + r.normal(0, 9, 3) * n[2][..., None]
        )
        if r.random() < 0.6:
            f = f + r.normal(0, r.uniform(0.5, 7), (S, S, 1 if r.random() < 0.5 else 3))
        f = (f - 128) * r.uniform(0.7, 1.15) + 128 + r.uniform(-22, 22)
        return np.clip(f, 0, 255).astype(np.uint8)


if __name__ == "__main__":
    soft = "--clouds" in sys.argv
    args = [v for v in sys.argv[1:] if not v.startswith("--")]
    out, n = args[0], int(args[1])
    seed = int(args[2]) if len(args) > 2 else 1
    p = Painter(seed)
    a = np.zeros((n, S, S, 3), np.uint8)
    for i in range(n):
        if i % 700 == 699:
            p = Painter(seed * 1000 + i)  # new surfaces now and then
        a[i] = p.clouds() if soft else p.simple() if "--simple" in sys.argv else p.picture()
    np.save(out, a)
    print(out, a.shape)
