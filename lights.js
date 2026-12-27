// Nothing Missing - lights.js: who misses the red light? Run with "node lights.js" (Node 22 or newer, nothing to install).
// A pedestrian with glaucoma looks at random points on the road. How often does a red light fall completely into a loss?
import { lost } from './eye.js';

const EYES = 1.6, // height of the eyes in metres
  AWAY = 10.4, // metres to the lights on the other side
  LAMP = [0.15, 0.4], // half width and half height of a light in metres
  GLANCES = 20000;
const deg = (metres) => (Math.atan(metres / AWAY) * 180) / Math.PI;

/** The same dice every time, so that everybody gets the same numbers. */
function dice(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Is this direction lost? Looked up in a map with four points per degree. x grows to the right, y downwards, the gaze is 0, 0. */
function map(stage) {
  const { parts } = lost(stage), N = 720, m = new Uint8Array(N * N);
  const inside = (x, y, p) => {
    let c = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++)
      if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
    return c;
  };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (parts.some((p) => inside(i / 4 - 90, j / 4 - 90, p))) m[j * N + i] = 1;
  return (x, y) => m[Math.round((y + 90) * 4) * N + Math.round((x + 90) * 4)] === 1;
}

/** Is a light [metres to the side, height in metres] hidden (more than 70 % of it lost) when the eyes look at gx, gy (degrees)? */
function hidden(gone, both, [side, height], gx, gy) {
  let n = 0, k = 0;
  for (let v = -3; v <= 3; v++)
    for (let u = -3; u <= 3; u++) {
      if (u * u + v * v > 10) continue;
      const x = deg(side + (u / 3.2) * LAMP[0]) - gx, y = -deg(height - EYES + (v / 3.2) * LAMP[1]) - gy;
      n++;
      if (gone(x, y) && (!both || gone(-x, y))) k++; // both eyes open: lost only if both eyes lose it (same loss in each eye)
    }
  return k / n > 0.7;
}

/** Share of glances in which every one of these lights is hidden. */
function missed(gone, both, lights) {
  const r = dice(7);
  let n = 0;
  for (let i = 0; i < GLANCES; i++) {
    const gx = deg(-3.5 + 7 * r()), gy = deg(2.6 * r() - 0.2); // anywhere on the road and the crossing, 7 m wide
    if (lights.every((l) => hidden(gone, both, l, gx, gy))) n++;
  }
  return ((100 * n) / GLANCES).toFixed(1).padStart(5) + ' %';
}

const above = [0.86, 4], middle = [0, 2.2], right = [4.5, 2.2], left = [-4.5, 2.2]; // metres to the side, metres high
for (const [name, stage] of [['Later', 2], ['Late', 3]]) {
  const gone = map(stage), row = (what, lights) => console.log(what.padEnd(34), 'right eye only', missed(gone, false, lights), '   both eyes open', missed(gone, true, lights));
  console.log(`\nStage "${name}": every light hidden`);
  row('one light in the middle', [middle]);
  row('one light high above the road', [above]);
  row('one light at the right end', [right]);
  row('one light at the left end', [left]);
  row('one light at each end (9 m apart)', [right, left]);
  for (const apart of [1, 2, 3, 4, 5, 6, 7, 8]) row(`two lights, ${apart} m apart`, [[apart / 2, 2.2], [-apart / 2, 2.2]]);
}
