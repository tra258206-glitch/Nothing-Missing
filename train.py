"""Nothing Missing - train.py: teaches a small network to guess what is behind a gap.

It works like the visual system: first a rough guess from far away (the whole neighbourhood, 64 x 64 pixels), then the same
network looks closer and corrects its own guess. The gap is first filled with the colours around it (they flow in from the edge);
the network only learns what has to change: lines that go on, edges, stripes.

  python3 train.py lines.npy simple.npy --steps 60000
  python3 train.py --export net.pt brain.bin"""

import argparse, math, multiprocessing as mp, os, struct, time, numpy as np, cv2, torch, torch.nn as nn, torch.nn.functional as F

N = 64
LR = 1e-3
GAIN = 4.0  # contrast of the picture as the network gets it
WIDTH = (16, 48, 96)  # multiples of 16: twice as fast on this processor


def flow(p, w):
    """Colours flow into the gap from its edge (Gortler's push and pull). p = picture x w, w = 1 where the picture is known."""
    if p.shape[-1] == 1:
        return p / w.clamp(min=1e-4)
    a = F.avg_pool2d(w, 2)
    q = F.avg_pool2d(p, 2) / a.clamp(min=1e-4)
    v = (4 * a).clamp(max=1)
    up = F.interpolate(flow(q * v, v), scale_factor=2, mode="bilinear", align_corners=False)
    return p + (1 - w) * up


class Block(nn.Module):
    def __init__(s, c, d):
        super().__init__()
        s.a = nn.Conv2d(c, c, 3, padding=d, dilation=d)
        s.b = nn.Conv2d(c, c, 3, padding=1)

    def forward(s, x):
        return x + s.b(F.relu(s.a(F.relu(x))))


class Net(nn.Module):
    def __init__(s, w=WIDTH):
        super().__init__()
        a, b, c = w
        s.i = nn.Conv2d(5, a, 3, padding=1)
        s.d1 = nn.Conv2d(a, b, 3, 2, 1)
        s.r1 = Block(b, 1)
        s.d2 = nn.Conv2d(b, c, 3, 2, 1)
        s.r2 = nn.ModuleList([Block(c, d) for d in (1, 2, 4, 8)])
        s.u1 = nn.Conv2d(c, b, 3, padding=1)
        s.r3 = nn.Conv2d(b, b, 3, padding=1)
        s.u2 = nn.Conv2d(b, a, 3, padding=1)
        s.r4 = nn.Conv2d(a, a, 3, padding=1)
        s.o = nn.Conv2d(a, 3, 3, padding=1)
        for n, m in s.named_modules():  # strong start for all layers, silent start for corrections
            if isinstance(m, nn.Conv2d):
                nn.init.zeros_(m.bias)
                nn.init.zeros_(m.weight) if n == "o" or n.endswith(".b") else nn.init.kaiming_normal_(m.weight, nonlinearity="relu")

    def forward(s, x):
        e0 = F.relu(s.i(x))
        e1 = s.r1(F.relu(s.d1(e0)))
        y = s.d2(F.relu(e1))
        for b in s.r2:
            y = b(y)
        y = F.relu(s.u1(F.interpolate(F.relu(y), scale_factor=2)) + e1)
        y = F.relu(s.r3(y))
        y = F.relu(s.u2(F.interpolate(y, scale_factor=2)) + e0)
        return s.o(F.relu(s.r4(y)))


def guess(net, img, gap, start=None):
    """img 0..1, gap = 1 where nothing is known, start = an earlier guess for the gap (or None)."""
    know = 1 - gap
    base = flow(img * know, know) if start is None else img * know + start * gap
    mid = (base * know).sum((2, 3), keepdim=True) / know.sum((2, 3), keepdim=True).clamp(min=1)
    x = torch.cat([(base - mid) * GAIN, gap, torch.zeros_like(gap) if start is None else torch.ones_like(gap)], 1)
    return base + net(x.to(memory_format=torch.channels_last)).float() * gap


# ---------- pieces of pictures and gaps ----------
def gaps(r, n):
    """Gaps of 128 x 128: spots like the blind spot, bands like the losses of glaucoma."""
    out = np.zeros((n, 128, 128), np.uint8)
    F_ = 16
    for m in out:
        k = r.random()
        c = 64 + r.normal(0, 14, 2)
        if k < 0.5:
            a = r.uniform(13, 36)
            cv2.ellipse(
                m,
                tuple(int(v * F_) for v in c),
                (int(a * F_), int(a * r.uniform(0.6, 1) * F_)),
                float(r.uniform(0, 180)),
                0,
                360,
                1,
                -1,
                cv2.LINE_8,
                4,
            )
        elif k < 0.85:
            t = np.linspace(-1, 1, 24)
            a = r.uniform(0, 2 * np.pi)
            q = (
                np.stack([t * 110, r.uniform(-50, 50) * t**2 + r.uniform(-20, 20) * t], 1)
                @ np.array([[np.cos(a), np.sin(a)], [-np.sin(a), np.cos(a)]])
                + c
            )
            cv2.polylines(m, [np.round(q * F_).astype(np.int32)], False, 1, int(r.uniform(14, 48)), cv2.LINE_8, 4)
        else:
            for _ in range(r.integers(2, 5)):
                p = c + r.normal(0, 16, 2)
                a = r.uniform(8, 24)
                cv2.ellipse(
                    m,
                    tuple(int(v * F_) for v in p),
                    (int(a * F_), int(a * r.uniform(0.5, 1) * F_)),
                    float(r.uniform(0, 180)),
                    0,
                    360,
                    1,
                    -1,
                    cv2.LINE_8,
                    4,
                )
    return out


def feeder(files, batch, seed, q):
    cv2.setNumThreads(1)
    r = np.random.default_rng(seed)
    data = [np.load(f, mmap_mode="r") for f in files]
    bank = gaps(r, 3000)
    while True:
        img = np.empty((batch, 128, 128, 3), np.uint8)
        gap = np.empty((batch, 128, 128), np.uint8)
        for i in range(batch):
            d = data[r.integers(len(data))]
            c = int(round(128 * 2 ** r.uniform(0, 1)))
            a = d[r.integers(len(d))]
            h, w = a.shape[:2]
            c = min(c, h, w)
            y, x = r.integers(0, h - c + 1), r.integers(0, w - c + 1)
            p = cv2.resize(a[y : y + c, x : x + c], (128, 128), interpolation=cv2.INTER_AREA)
            k = int(r.integers(8))
            p = np.rot90(p, k & 3)
            if k & 4:
                p = p[:, ::-1]
            img[i] = p[..., r.permutation(3)]
            m = np.rot90(bank[r.integers(len(bank))], int(r.integers(4)))
            gap[i] = m[::-1] if r.random() < 0.5 else m
        q.put((img, gap))


def step(net, img, gap, look, weight=1.0):
    """One piece: the far look, then (for half of the pieces) the near look that starts from the first guess."""
    small, hole = F.avg_pool2d(img, 2), (F.avg_pool2d(gap, 2) > 0).float()
    far = guess(net, small, hole)
    y, x = look
    h = len(img) // 2
    img, gap = img[:h], gap[:h]
    start = F.interpolate(
        (small[:h] * (1 - hole[:h]) + far[:h] * hole[:h]).detach().clamp(0, 1), scale_factor=2, mode="bilinear", align_corners=False
    )
    cut = lambda t: torch.stack([t[i, :, a : a + N, b : b + N] for i, (a, b) in enumerate(zip(y[:h], x[:h]))])
    near = guess(net, cut(img), cut(gap), cut(start))
    return (far, small, hole), (near, cut(img), cut(gap))


def loss(out, true, gap):
    n = gap.sum() * 3 + 1
    e = out - true
    l1 = (e.abs() * gap).sum() / n
    dx, dy = e[..., 1:] - e[..., :-1], e[..., 1:, :] - e[..., :-1, :]
    return l1 + 0.5 * (dx.abs().sum() + dy.abs().sum()) / n, l1


def train(o):
    torch.set_num_threads(2)
    torch.manual_seed(o.seed)
    q = mp.Queue(8)
    [mp.Process(target=feeder, args=(o.files, o.batch, o.seed * 100 + k, q), daemon=True).start() for k in range(o.feeders)]
    net = Net().to(memory_format=torch.channels_last)
    opt = torch.optim.AdamW(net.parameters(), LR, (0.9, 0.98), weight_decay=1e-4)
    ema = {k: v.clone() for k, v in net.state_dict().items()}
    at = 0
    if o.resume and os.path.exists(o.out):
        c = torch.load(o.out)
        net.load_state_dict(c["net"])
        ema = c["ema"]
        at = c["step"]
        opt.load_state_dict(c["opt"])
    r = np.random.default_rng(o.seed + at)
    t0 = time.time()
    run = np.zeros(3)
    while at < o.steps:
        lr = LR * min(1, (at + 1) / 400) * (0.02 + 0.98 * 0.5 * (1 + math.cos(math.pi * at / o.steps)))
        [g.update(lr=lr) for g in opt.param_groups]
        img, gap = q.get()
        img = torch.from_numpy(img).permute(0, 3, 1, 2).float().div_(255)
        gap = torch.from_numpy(gap)[:, None].float()
        look = r.integers(8, 57, o.batch), r.integers(8, 57, o.batch)
        with torch.autocast("cpu", dtype=torch.bfloat16):
            a, b = step(net, img, gap, look)
        la, ea = loss(*a)
        lb, eb = loss(*b)
        l = la + lb
        opt.zero_grad(set_to_none=True)
        l.backward()
        nn.utils.clip_grad_norm_(net.parameters(), 1.0)
        opt.step()
        at += 1
        m = min(0.999, at / (at + 10))
        for k, v in net.state_dict().items():
            ema[k].lerp_(v, 1 - m)
        run += [l.item(), ea.item(), eb.item()]
        if at % 200 == 0:
            print(at, "loss %.4f  far %.4f  near %.4f" % tuple(run / 200), "lr %.5f" % lr, "%.0f s" % (time.time() - t0), flush=True)
            run[:] = 0
        if at % 1000 == 0 or at == o.steps:
            torch.save({"net": net.state_dict(), "ema": ema, "opt": opt.state_dict(), "step": at}, o.out + ".tmp")
            os.replace(o.out + ".tmp", o.out)


def export(src, dst):
    """Weights as signed bytes, one scale for each output channel. Order: see brain.c."""
    s = torch.load(src)["ema"]
    names = [k[:-7] for k in s if k.endswith(".weight")]
    out = [struct.pack("<4sI", b"GAP1", len(names))]
    for n in names:
        w, b = s[n + ".weight"].numpy(), s[n + ".bias"].numpy()
        k = np.abs(w).max((1, 2, 3)) / 127 + 1e-12
        out += [
            struct.pack("<II", w.shape[0], w.shape[1]),
            k.astype("<f4").tobytes(),
            b.astype("<f4").tobytes(),
            np.round(w / k[:, None, None, None]).astype(np.int8).transpose(0, 2, 3, 1).tobytes(),
        ]
        while sum(map(len, out)) % 4:
            out.append(b"\0")
    open(dst, "wb").write(b"".join(out))
    print(names, sum(map(len, out)), "bytes")


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("files", nargs="*")
    p.add_argument("--steps", type=int, default=40000)
    p.add_argument("--batch", type=int, default=32)
    p.add_argument("--seed", type=int, default=1)
    p.add_argument("--feeders", type=int, default=1)
    p.add_argument("--out", default="net.pt")
    p.add_argument("--resume", action="store_true")
    p.add_argument("--export", action="store_true")
    o = p.parse_args()
    export(*o.files) if o.export else train(o)
