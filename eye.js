// Nothing Missing - eye.js: the sums about eyes. Degrees everywhere; x grows to the right, y grows downwards, the gaze is 0, 0. Right eye.
const RAD = Math.PI / 180;
export const tan = (deg) => Math.tan(deg * RAD);

/** The natural blind spot of a right eye: middle, half width and half height (rounded averages). */
export const SPOT = { x: 15.5, y: 1.5, rx: 2.75, ry: 3.75 };
/** A dot that moves away from the gaze disappears here on average (Li et al. 2020, Virtual Chinrest). */
export const ENTER = 13.5;

/**
 * Two rounds with the moving dot: out = [gone, back], in = [gone, back] in pixels from the cross.
 * Waiting for the finger makes every number late; the round trip cancels that out.
 */
export function measure(out, back) {
  const near = (out[0] + back[1]) / 2,
    far = (out[1] + back[0]) / 2,
    ratio = far / near;
  if (!(near > 0) || ratio < 1.12 || ratio > 2.1) return null;
  const away = near / tan(ENTER); // from the eye to the screen, in pixels
  return { near, far, away, deg: away * tan(1), mid: (near + far) / 2 };
}

/** How big the spot is far from here: width and height in metres at a distance. */
export const hides = (deg, metres) => 2 * metres * tan(deg / 2);

/** Smooth closed outline through points given as radius per direction. */
export function outline(radii, n = 72) {
  const m = radii.length;
  return Array.from({ length: n }, (_, k) => {
    const t = (k / n) * m,
      i = Math.floor(t),
      f = t - i,
      p = (j) => radii[(((i + j) % m) + m) % m],
      a = (k / n) * 2 * Math.PI;
    const r = p(0) + 0.5 * f * (p(1) - p(-1) + f * (2 * p(-1) - 5 * p(0) + 4 * p(1) - p(2) + f * (3 * (p(0) - p(1)) + p(2) - p(-1))));
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
}

// ---------- where sight is lost in glaucoma ----------
// Nerve fibres run in arcs from the whole retina to the optic disc. Where a bundle dies, an arc of the picture goes with it.
// The paths are the formulas of Jansonius et al. (Vision Research 2009, 2012). a = angle at which a fibre leaves the disc.
export function fibre(a, r) {
  const up = a > 0,
    q = up ? (a - 121) / 14 : (-a - 90) / 25;
  const c = up ? 1.9 + 1.4 * Math.tanh(q) : 1 + 0.5 * Math.tanh(q);
  const b = up ? Math.exp(-1.9 + 3.9 * Math.tanh(-q)) : -Math.exp(0.7 + 1.5 * Math.tanh(-q));
  const phi = (a + b * Math.max(0, r - 4) ** c) * RAD,
    x = r * Math.cos(phi) + 15,
    y = r * Math.sin(phi) + (x > 0 ? 2 * (x / 15) ** 2 : 0);
  return [x, y]; // on the retina, seen from behind: up on the retina is down in the picture
}
/** The arc between two fibres as a closed outline in the picture. Fibres end where they meet those from the other half of the eye. */
export function arc(a0, a1, r1) {
  const up = a0 > 0,
    line = (a) => {
      const o = [];
      for (let r = 4; r <= r1; r += 0.5) {
        const p = fibre(a, r);
        if (p[0] < 0 && (up ? p[1] < 0 : p[1] > 0)) {
          o.push([p[0], 0]);
          break;
        }
        o.push(p);
      }
      return o;
    };
  const ends = Array.from({ length: 13 }, (_, k) => line(a0 + ((a1 - a0) * k) / 12).at(-1));
  return [...line(a0), ...ends, ...line(a1).reverse()];
}
const ring = (x, y, rx, ry) =>
  Array.from({ length: 48 }, (_, k) => [x + rx * Math.cos((k * Math.PI) / 24), y + ry * Math.sin((k * Math.PI) / 24)]);

/**
 * Typical losses, from the healthy blind spot to very little sight. Every eye is different: these are examples, not a forecast.
 * Returns closed outlines, the width of their soft edge, where a little sight is left (all in degrees), and how the guess is finished:
 * around a small loss there is enough to borrow fine detail from, in a large one the soft guess of the network counts more.
 */
export function lost(stage) {
  const spot = (k) => ring(SPOT.x, SPOT.y, SPOT.rx + k, SPOT.ry + k * 1.3),
    free = { agree: 0.1, blur: 0.25 },
    strict = { agree: 1, blur: 0.6 };
  if (stage === 0) return { soft: 0.7, detail: free, parts: [spot(0.4)] };
  if (stage === 1) return { soft: 1.4, detail: free, parts: [spot(0.8), arc(74, 150, 25)] };
  if (stage === 2) return { soft: 1.6, detail: strict, parts: [spot(1.2), arc(74, 151, 27), arc(102, 151, 60), arc(-104, -148, 60)] };
  return { soft: 1.8, detail: strict, parts: [spot(2), arc(66, 156, 31), arc(94, 156, 60), arc(-92, -156, 60)] };
}
