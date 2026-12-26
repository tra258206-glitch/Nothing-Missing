/* Nothing Missing - brain.c: the heavy sums, for the browser. look() is the network that guesses what is behind a gap: the same
   sums as guess() in train.py, on one piece of 64 x 64 pixels. weave() sharpens a soft guess for a whole picture. Build:
   clang --target=wasm32 -O3 -msimd128 -mbulk-memory -ffast-math -nostdlib -Wl,--no-entry -Wl,-z,stack-size=65536 -o brain.wasm brain.c */
#include <stdint.h>
#include <wasm_simd128.h>
#define API(n) __attribute__((export_name(#n))) n
#define N 64
#define A 16
#define B 48
#define C 96
typedef float f32;
static f32 img[N * N * 3], start[N * N * 3], out[N * N * 3], gap[N * N], x0[N * N * 8];
static f32 e0[N * N * A], t0[N * N * A], e1[32 * 32 * B], t1[32 * 32 * B], s1[32 * 32 * B], y[16 * 16 * C], y1[16 * 16 * C],
    y2[16 * 16 * C], big1[32 * 32 * C], big2[N * N * B], res[N * N * 4];
static uint8_t file[1000000];
static f32 heap[900000] __attribute__((aligned(16)));
typedef struct {
  int o, i, p;
  f32 *w, *b;
} Layer; /* p = outputs rounded up to four */
static Layer L[24];
static int layers;

uint8_t *API(room)(void) { return file; }
f32 *API(place)(int k) { return k == 0 ? img : k == 1 ? gap : k == 2 ? start : out; }

/** Unpacks the weights: signed bytes with one scale for each output. */
int API(learn)(void) {
  uint8_t *q = file + 4;
  uint32_t n = *(uint32_t *)q;
  f32 *h = heap;
  q += 4;
  for (uint32_t l = 0; l < n; l++) {
    int o = *(uint32_t *)q, i = *(uint32_t *)(q + 4), p = (o + 3) & ~3;
    f32 *k = (f32 *)(q + 8), *b = k + o;
    int8_t *w = (int8_t *)(b + o);
    L[l] = (Layer){o, i, p, h, h + 9 * i * p};
    for (int a = 0; a < o; a++) {
      for (int t = 0; t < 9; t++)
        for (int c = 0; c < i; c++) h[(t * i + c) * p + a] = w[(a * 9 + t) * i + c] * k[a];
      h[9 * i * p + a] = b[a];
    }
    h += 9 * i * p + p;
    q = (uint8_t *)w + ((o * 9 * i + 3) & ~3);
  }
  return layers = n;
}

/** 3 x 3 convolution. s = side of the input, st = step, d = distance of the taps, relu: negative inputs count as nothing. */
static void conv(const Layer *l, const f32 *x, f32 *z, int s, int st, int d, int relu) {
  const int I = l->i, P = l->p, S = s / st;
  for (int r = 0; r < S; r++)
    for (int c = 0; c < S; c++, z += P)
      for (int u = 0; u < P; u += 16) {
        const int m = P - u < 16 ? P - u : 16;
        v128_t a0 = wasm_v128_load(l->b + u), a1 = m > 4 ? wasm_v128_load(l->b + u + 4) : a0,
               a2 = m > 8 ? wasm_v128_load(l->b + u + 8) : a0, a3 = m > 12 ? wasm_v128_load(l->b + u + 12) : a0;
        for (int t = 0; t < 9; t++) {
          const int yy = r * st + (t / 3 - 1) * d, xx = c * st + (t % 3 - 1) * d;
          if (yy < 0 || xx < 0 || yy >= s || xx >= s) continue;
          const f32 *v = x + (yy * s + xx) * ((I + 3) & ~3), *w = l->w + t * I * P + u;
          for (int k = 0; k < I; k++, w += P) {
            const f32 q = v[k];
            if (relu ? q <= 0 : q == 0) continue;
            const v128_t b = wasm_f32x4_splat(q);
            a0 = wasm_f32x4_add(a0, wasm_f32x4_mul(b, wasm_v128_load(w)));
            if (m > 4) a1 = wasm_f32x4_add(a1, wasm_f32x4_mul(b, wasm_v128_load(w + 4)));
            if (m > 8) a2 = wasm_f32x4_add(a2, wasm_f32x4_mul(b, wasm_v128_load(w + 8)));
            if (m > 12) a3 = wasm_f32x4_add(a3, wasm_f32x4_mul(b, wasm_v128_load(w + 12)));
          }
        }
        wasm_v128_store(z + u, a0);
        if (m > 4) wasm_v128_store(z + u + 4, a1);
        if (m > 8) wasm_v128_store(z + u + 8, a2);
        if (m > 12) wasm_v128_store(z + u + 12, a3);
      }
}
static void plus(f32 *a, const f32 *b, int n, int relu) { /* a += b, or a += max(b, 0) */
  const v128_t o = wasm_f32x4_splat(0);
  for (int i = 0; i < n; i += 4) {
    v128_t q = wasm_v128_load(b + i);
    wasm_v128_store(a + i, wasm_f32x4_add(wasm_v128_load(a + i), relu ? wasm_f32x4_max(q, o) : q));
  }
}
static void cut(f32 *a, int n) {
  const v128_t o = wasm_f32x4_splat(0);
  for (int i = 0; i < n; i += 4) wasm_v128_store(a + i, wasm_f32x4_max(wasm_v128_load(a + i), o));
}
static void twice(const f32 *x, f32 *z, int s, int c) { /* every point becomes four */
  for (int r = 0; r < 2 * s; r++)
    for (int q = 0; q < 2 * s; q++)
      for (int k = 0; k < c; k += 4) wasm_v128_store(z + (r * 2 * s + q) * c + k, wasm_v128_load(x + (r / 2 * s + q / 2) * c + k));
}

/** Colours flow into the gap from its edge. p = picture x w (three colours and w), in place. */
static f32 pyramid[N * N * 4 * 2];
static void flow(f32 *p, int s) {
  if (s == 1) {
    f32 w = p[3] > 1e-4f ? p[3] : 1e-4f;
    for (int k = 0; k < 3; k++) p[k] /= w;
    return;
  }
  f32 *q = p + s * s * 4;
  const int h = s / 2;
  for (int r = 0; r < h; r++)
    for (int c = 0; c < h; c++) {
      f32 *z = q + (r * h + c) * 4, a[4];
      for (int k = 0; k < 4; k++) {
        const f32 *v = p + (2 * r * s + 2 * c) * 4 + k;
        a[k] = (v[0] + v[4] + v[s * 4] + v[s * 4 + 4]) * .25f;
      }
      const f32 w = a[3] * 4 < 1 ? a[3] * 4 : 1, n = a[3] > 1e-4f ? a[3] : 1e-4f;
      for (int k = 0; k < 3; k++) z[k] = a[k] / n * w;
      z[3] = w;
    }
  flow(q, h);
  for (int r = 0; r < s; r++)
    for (int c = 0; c < s; c++) {
      f32 *z = p + (r * s + c) * 4;
      if (z[3] >= 1) continue;
      int r0 = (r - 1) >> 1, c0 = (c - 1) >> 1, r1 = r0 + 1, c1 = c0 + 1;
      const f32 fy = r & 1 ? .25f : .75f, fx = c & 1 ? .25f : .75f;
      r0 = r0 < 0 ? 0 : r0;
      c0 = c0 < 0 ? 0 : c0;
      r1 = r1 > h - 1 ? h - 1 : r1;
      c1 = c1 > h - 1 ? h - 1 : c1;
      for (int k = 0; k < 3; k++) {
        const f32 u = q[(r0 * h + c0) * 4 + k] * (1 - fx) + q[(r0 * h + c1) * 4 + k] * fx,
                  v = q[(r1 * h + c0) * 4 + k] * (1 - fx) + q[(r1 * h + c1) * 4 + k] * fx;
        z[k] += (1 - z[3]) * (u * (1 - fy) + v * fy);
      }
    }
}
static void block(int l, f32 *x, f32 *a, f32 *b, int s, int c, int d) {
  conv(L + l, x, a, s, 1, d, 1);
  conv(L + l + 1, a, b, s, 1, 1, 1);
  plus(x, b, s * s * c, 0);
}

/** One look at a piece. near = 1: start holds an earlier guess for the gap. */
void API(look)(int near) {
  if (near)
    for (int i = 0; i < N * N; i++)
      for (int k = 0; k < 3; k++) res[i * 4 + k] = gap[i] > 0 ? start[i * 3 + k] : img[i * 3 + k];
  else {
    for (int i = 0; i < N * N; i++) {
      const f32 w = gap[i] > 0 ? 0 : 1;
      for (int k = 0; k < 3; k++) pyramid[i * 4 + k] = img[i * 3 + k] * w;
      pyramid[i * 4 + 3] = w;
    }
    flow(pyramid, N);
    for (int i = 0; i < N * N * 4; i++) res[i] = pyramid[i];
  }
  f32 mid[3] = {0, 0, 0}, n = 0;
  for (int i = 0; i < N * N; i++)
    if (gap[i] <= 0) {
      n++;
      for (int k = 0; k < 3; k++) mid[k] += res[i * 4 + k];
    }
  for (int k = 0; k < 3; k++) mid[k] /= n > 1 ? n : 1;
  for (int i = 0; i < N * N; i++) {
    for (int k = 0; k < 3; k++) x0[i * 8 + k] = (res[i * 4 + k] - mid[k]) * 4;
    x0[i * 8 + 3] = gap[i] > 0;
    x0[i * 8 + 4] = near;
  }
  conv(L, x0, e0, N, 1, 1, 0);
  cut(e0, N * N * A);
  conv(L + 1, e0, e1, N, 2, 1, 1);
  cut(e1, 32 * 32 * B);
  block(2, e1, t1, s1, 32, B, 1);
  conv(L + 4, e1, y, 32, 2, 1, 1);
  block(5, y, y1, y2, 16, C, 1);
  block(7, y, y1, y2, 16, C, 2);
  block(9, y, y1, y2, 16, C, 4);
  block(11, y, y1, y2, 16, C, 8);
  twice(y, big1, 16, C);
  conv(L + 13, big1, t1, 32, 1, 1, 1);
  plus(t1, e1, 32 * 32 * B, 0);
  conv(L + 14, t1, s1, 32, 1, 1, 1);
  cut(s1, 32 * 32 * B);
  twice(s1, big2, 32, B);
  conv(L + 15, big2, t0, N, 1, 1, 1);
  plus(t0, e0, N * N * A, 0);
  conv(L + 16, t0, e0, N, 1, 1, 1);
  static f32 last[N * N * 4];
  conv(L + 17, e0, last, N, 1, 1, 1);
  for (int i = 0; i < N * N; i++)
    for (int k = 0; k < 3; k++) {
      const f32 v = res[i * 4 + k] + (gap[i] > 0 ? last[i * 4 + k] : 0);
      out[i * 3 + k] = v < 0 ? 0 : v > 1 ? 1 : v;
    }
}

// ---------- weave: a soft guess gets the fine detail of similar places in the same picture ----------
/* PatchMatch (Barnes et al. 2009) with one addition: a place fits only if it also agrees with the network's guess. */
#define R 3 /* pieces of 7 x 7 pixels */
extern uint8_t __heap_base;
static uint8_t *top;
static void *take(uint32_t bytes) {
  uint8_t *p = (uint8_t *)(((uint32_t)top + 15) & ~15u);
  top = p + bytes;
  const uint32_t want = ((uint32_t)top + 65535) >> 16, have = __builtin_wasm_memory_size(0);
  if (want > have) __builtin_wasm_memory_grow(0, want - have);
  return p;
}
static int W, H, count;
static f32 *I, *G, *guess, *vote, *dist, *tmp;
static uint8_t *hole, *fits, *need;
static int *nn, *list;
static uint32_t dice = 7;
static uint32_t roll(void) {
  dice ^= dice << 13;
  dice ^= dice >> 17;
  dice ^= dice << 5;
  return dice;
}

/** Room for a picture of w x h. k: 0 picture (four floats a pixel), 1 soft guess, 2 gap (bytes), 3 where each pixel borrows from. */
void *API(cloth)(int w, int h) {
  top = &__heap_base;
  W = w;
  H = h;
  const int n = w * h;
  I = take(n * 16);
  G = take(n * 16);
  guess = take(n * 16);
  vote = take(n * 16);
  tmp = take(n * 16);
  dist = take(n * 4);
  nn = take(n * 4);
  list = take(n * 4);
  hole = take(n);
  fits = take(n);
  need = take(n);
  return I;
}
void *API(thread)(int k) { return k == 0 ? (void *)I : k == 1 ? (void *)guess : k == 2 ? (void *)hole : (void *)nn; }

/** Blurs p into G. side 0: known pixels only, side 1: everything. */
static void soften(const f32 *p, int r, int side) {
  const int n = W * H;
  for (int i = 0; i < n; i++) {
    const f32 k = side || !hole[i] ? 1 : 0;
    for (int c = 0; c < 3; c++) vote[i * 4 + c] = p[i * 4 + c] * k;
    vote[i * 4 + 3] = k;
  }
  for (int pass = 0; pass < 2; pass++) {
    for (int y = 0; y < H; y++) {
      v128_t s = wasm_f32x4_splat(0);
      const f32 *q = vote + y * W * 4;
      f32 *z = tmp + y * W * 4;
      for (int x = -r; x < W; x++) {
        if (x + r < W) s = wasm_f32x4_add(s, wasm_v128_load(q + (x + r) * 4));
        if (x - r > 0) s = wasm_f32x4_sub(s, wasm_v128_load(q + (x - r - 1) * 4));
        if (x >= 0) wasm_v128_store(z + x * 4, s);
      }
    }
    for (int x = 0; x < W; x++) {
      v128_t s = wasm_f32x4_splat(0);
      for (int y = -r; y < H; y++) {
        if (y + r < H) s = wasm_f32x4_add(s, wasm_v128_load(tmp + ((y + r) * W + x) * 4));
        if (y - r > 0) s = wasm_f32x4_sub(s, wasm_v128_load(tmp + ((y - r - 1) * W + x) * 4));
        if (y >= 0) wasm_v128_store(vote + (y * W + x) * 4, s);
      }
    }
  }
  for (int i = 0; i < n; i++)
    if (!hole[i] == !side && vote[i * 4 + 3] > 1e-3f) {
      for (int c = 0; c < 3; c++) G[i * 4 + c] = vote[i * 4 + c] / vote[i * 4 + 3];
      G[i * 4 + 3] = 0;
    }
}
static inline f32 sum(v128_t s) { return wasm_f32x4_extract_lane(s, 0) + wasm_f32x4_extract_lane(s, 1) + wasm_f32x4_extract_lane(s, 2); }
static inline int in(int v, int n) { return v < 0 ? 0 : v >= n ? n - 1 : v; }

/** How badly the piece around q fits at p: fine detail (a), agreement with the guess (b), distance (c). Stops when it is worse than best.
 */
static f32 cost(int p, int q, f32 a, f32 b, f32 c, f32 best) {
  const int px = p % W, py = p / W, qx = q % W, qy = q / W;
  f32 s = (f32)((px - qx) * (px - qx) + (py - qy) * (py - qy)) * c;
  if (s >= best) return s;
  v128_t e = wasm_f32x4_splat(0);
  for (int y = -6; y <= 6; y += 3)
    for (int x = -6; x <= 6; x += 3) {
      const v128_t d = wasm_f32x4_sub(wasm_v128_load(G + (in(py + y, H) * W + in(px + x, W)) * 4),
                                      wasm_v128_load(G + (in(qy + y, H) * W + in(qx + x, W)) * 4));
      e = wasm_f32x4_add(e, wasm_f32x4_mul(d, d));
    }
  s += sum(e) * b;
  if (s >= best || a <= 0) return s;
  for (int y = -R; y <= R; y++) {
    if (py + y < 0 || py + y >= H) continue;
    e = wasm_f32x4_splat(0);
    const f32 *u = I + ((py + y) * W + px) * 4, *v = I + ((qy + y) * W + qx) * 4;
    for (int x = px < R ? -px : -R; x <= R && px + x < W; x++) {
      const v128_t d = wasm_f32x4_sub(wasm_v128_load(u + x * 4), wasm_v128_load(v + x * 4));
      e = wasm_f32x4_add(e, wasm_f32x4_mul(d, d));
    }
    s += sum(e) * a;
    if (s >= best) return s;
  }
  return s;
}

/** One size of picture. fresh = 1: nothing is known yet about where to borrow. */
void API(weave)(int rounds, f32 b, f32 c, int fresh) {
  const int n = W * H;
  c /= (f32)(W * W);
  soften(guess, 1, 1);
  soften(I, 2, 0);
  count = 0;
  for (int i = 0; i < n; i++) need[i] = 0;
  for (int y = 0; y < H; y++)
    for (int x = 0; x < W; x++) {
      int ok = x >= R && y >= R && x < W - R && y < H - R;
      for (int v = -R; v <= R; v++)
        for (int u = -R; u <= R; u++) {
          const int X = x + u, Y = y + v;
          if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
          if (hole[Y * W + X]) {
            ok = 0;
            need[y * W + x] = 1;
          }
        }
      fits[y * W + x] = ok;
      if (ok) list[count++] = y * W + x;
    }
  if (!count) return;
  for (int k = 0; k < rounds; k++) {
    const f32 a = fresh && k == 0 ? 0 : 1;
    for (int i = 0; i < n; i++)
      if (need[i]) {
        if (nn[i] < 0 || nn[i] >= n || !fits[nn[i]]) nn[i] = list[roll() % count];
        dist[i] = cost(i, nn[i], a, b, c, 1e30f);
      }
    for (int turn = 0; turn < 5; turn++)
      for (int s = 0; s < n; s++) {
        const int o = turn & 1 ? 1 : -1, i = turn & 1 ? n - 1 - s : s;
        if (!need[i]) continue;
        const int x = i % W, y = i / W;
        int best = nn[i];
        f32 d = dist[i];
#define ASK(q)                               \
  {                                          \
    const int q_ = (q);                      \
    if (q_ != best && fits[q_]) {            \
      const f32 e = cost(i, q_, a, b, c, d); \
      if (e < d) {                           \
        d = e;                               \
        best = q_;                           \
      }                                      \
    }                                        \
  }
        if (x + o >= 0 && x + o < W && need[i + o]) ASK(nn[i + o] - o) /* what fits next to me may fit here, one step on */
        if (y + o >= 0 && y + o < H && need[i + o * W]) {
          const int q = nn[i + o * W] - o * W;
          if (q >= 0 && q < n) ASK(q)
        }
        for (int r = W > H ? W : H; r; r /= 2) {
          const int X = best % W + (int)(roll() % (2 * r + 1)) - r, Y = best / W + (int)(roll() % (2 * r + 1)) - r;
          if (X >= 0 && Y >= 0 && X < W && Y < H) ASK(Y * W + X)
        }
        nn[i] = best;
        dist[i] = d;
      }
    f32 mean = 0;
    int m = 0; /* every piece has a say in the pixels it covers */
    for (int i = 0; i < n; i++)
      if (need[i]) {
        mean += dist[i];
        m++;
      }
    mean = mean / (m ? m : 1) + 1e-6f;
    for (int i = 0; i < n * 4; i++) vote[i] = 0;
    for (int i = 0; i < n; i++)
      if (need[i]) {
        const f32 t = dist[i] / mean, w = 1 / (1 + t + t * t / 2 + t * t * t / 6) + 1e-4f;
        const int x = i % W, y = i / W;
        for (int v = -R; v <= R; v++)
          for (int u = -R; u <= R; u++) {
            const int X = x + u, Y = y + v;
            if (X < 0 || Y < 0 || X >= W || Y >= H || !hole[Y * W + X]) continue;
            const v128_t q = wasm_f32x4_splat(u * u + v * v < 3 ? 4 * w : w),
                         z = wasm_f32x4_replace_lane(wasm_v128_load(I + (nn[i] + v * W + u) * 4), 3, 1);
            f32 *o = vote + (Y * W + X) * 4;
            wasm_v128_store(o, wasm_f32x4_add(wasm_v128_load(o), wasm_f32x4_mul(z, q)));
          }
      }
    for (int i = 0; i < n; i++)
      if (hole[i] && vote[i * 4 + 3] > 0) {
        for (int q = 0; q < 3; q++) I[i * 4 + q] = vote[i * 4 + q] / vote[i * 4 + 3];
        I[i * 4 + 3] = 0;
      }
  }
}
