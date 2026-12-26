// Nothing Missing - test.js. Run with: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { measure, oval, edge, fibre, arc, lost, tan, hides, SPOT, ENTER } from './eye.js';
import { wake, fill, flow, reach } from './brain.js';
import { words } from './words.js';

const load = async (name) => {
  const b = await readFile(new URL(name, import.meta.url));
  return wake(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
};
const lines = await load('brain.bin'),
  clouds = await load('clouds.bin');
const S = 256,
  C = S / 2;
/** A picture from a rule: at(x, y) gives red, green, blue. */
const draw = (at) => {
  const a = new Uint8ClampedArray(S * S * 4).fill(255);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++)
      at(x - C, y - C).forEach((v, i) => {
        a[(y * S + x) * 4 + i] = v;
      });
  return a;
};
const spot = (rx = 37, ry = 51) =>
  Uint8Array.from({ length: S * S }, (_, i) => ((((i % S) - C) / rx) ** 2 + ((Math.floor(i / S) - C) / ry) ** 2 < 1 ? 1 : 0));
const run = (net, pic, gap, how = {}) => {
  let best;
  for (const p of fill(net, pic, S, S, gap, { rough: 14, skin: false, ...how })) best = p ?? best;
  return best;
};
const miss = (a, b, gap) => {
  let s = 0,
    n = 0;
  for (let i = 0; i < S * S; i++)
    if (gap[i]) {
      n++;
      for (let c = 0; c < 3; c++) s += Math.abs(a[i * 4 + c] - b[i * 4 + c]);
    }
  return s / n / 3;
};
const smooth = (v) => Math.min(1, Math.max(0, v + 0.5));
const bar = (angle, half, a, b) =>
  draw((x, y) => {
    const d = Math.abs(x * Math.cos(angle) + y * Math.sin(angle)),
      t = smooth(half - d);
    return a.map((v, i) => v + (b[i] - v) * t);
  });
const stripes = (angle, wide, a, b) =>
  draw((x, y) => {
    const p = (x * Math.cos(angle) + y * Math.sin(angle)) / wide,
      q = Math.abs((((p % 2) + 2) % 2) - 1),
      t = smooth((q - 0.5) * wide);
    return a.map((v, i) => v + (b[i] - v) * t);
  });
const INK = [37, 48, 79],
  SAND = [255, 224, 138],
  SNOW = [247, 241, 230],
  SEA = [37, 112, 108];

test('the two rides cancel the slow finger and find the edges of the blind spot', () => {
  for (const delay of [0, 0.25, 0.5])
    for (const deg of [16, 30, 48]) {
      const speed = 100,
        near = tan(ENTER) * (deg / tan(1)),
        far = tan(18.6) * (deg / tan(1)),
        late = delay * speed;
      const m = measure([near + late, far + late], [far - late, near - late]);
      assert.ok(Math.abs(m.near - near) < 1e-6 && Math.abs(m.far - far) < 1e-6);
      assert.ok(Math.abs(m.deg / deg - 1) < 1e-6);
    }
});
test('taps that cannot belong to a blind spot are refused', () => {
  assert.equal(measure([200, 205], [206, 199]), null);
  assert.equal(measure([100, 320], [320, 100]), null);
  assert.equal(measure([0, 0], [0, 0]), null);
});
test('the oval finds the real hole, although fingers are early and late', () => {
  const real = [0.4, -0.7, 2.5, 4],
    taps = Array.from({ length: 8 }, (_, i) => edge(real, (i * Math.PI) / 4)),
    far = (o) => Math.max(Math.abs(o.x - real[0]), Math.abs(o.y - real[1]), Math.abs(o.rx - real[2]), Math.abs(o.ry - real[3]));
  assert.ok(far(oval(taps)) < 0.25, JSON.stringify(oval(taps)));
  // one tap much too early, one missing
  assert.ok(far(oval(taps.map((r, i) => (i === 1 ? r * 0.4 : i === 6 ? null : r)))) < 0.6);
  // nothing measured: the average eye, and nobody may call it a measurement
  const none = oval(Array(8).fill(null));
  assert.deepEqual([none.good, none.x, none.y, none.rx, none.ry], [0, 0, 0, SPOT.rx, SPOT.ry]);
  assert.ok(Math.abs(hides(5.5, 15) - 1.44) < 0.01);
});
test('nerve fibres start at the optic disc, bend around the middle and never cross the horizontal line', () => {
  for (const a of [90, 110, 130, 150]) {
    const [x, y] = fibre(a, 4);
    assert.ok(Math.abs(Math.hypot(x - 15, y) - 4) < 2.2, `${a}`);
  }
  for (const s of [1, -1])
    for (const [a, b] of [
      [98, 150],
      [104, 148],
    ])
      for (const [x, y] of arc(s * a, s * b, 60)) assert.ok(x > 0 || s * y >= 0, `${x} ${y}`);
  for (let k = 0; k < 4; k++)
    for (const p of lost(k).parts) for (const [x, y] of p) assert.ok(Math.hypot(x, y) > 1.5, 'the point you look at stays');
});
test('distances to the nearest known pixel are right', () => {
  const w = 40,
    h = 30,
    gap = Uint8Array.from({ length: w * h }, (_, i) =>
      Math.hypot((i % w) - 18, Math.floor(i / w) - 14) < 11 || (i % w > 30 && i < 400) ? 1 : 0,
    ),
    { d } = reach(gap, w, h);
  for (let i = 0; i < w * h; i++) {
    let best = 1e9;
    for (let j = 0; j < w * h; j++)
      if (!gap[j]) best = Math.min(best, Math.hypot((i % w) - (j % w), Math.floor(i / w) - Math.floor(j / w)));
    assert.ok(d[i] >= best - 1e-6 && d[i] < best * 1.07 + 1e-6, `${d[i]} ${best}`);
  }
});
test('outside the gap not one pixel changes', () => {
  const pic = stripes(0.5, 40, SNOW, SEA),
    gap = spot(),
    out = run(lines, pic, gap, { skin: true });
  for (let i = 0; i < S * S; i++) if (!gap[i]) for (let c = 0; c < 4; c++) assert.equal(out[i * 4 + c], pic[i * 4 + c]);
});
test('the network never gets to see what is in the hole', () => {
  const pic = bar(0, 19, SAND, INK),
    gap = spot(),
    a = pic.slice(),
    b = pic.slice();
  for (let i = 0; i < S * S; i++)
    if (gap[i]) {
      a.set([255, 0, 0, 255], i * 4);
      b.set([(i * 7) % 255, 200, i % 90, 255], i * 4);
    }
  assert.deepEqual(run(lines, a, gap), run(lines, b, gap));
});
test('one colour stays one colour', () => {
  const pic = draw(() => [245, 138, 51]),
    gap = spot();
  assert.ok(miss(run(lines, pic, gap), pic, gap) < 4);
});
test('it carries bars and stripes through the hole, better than colours alone and better than its twin from the clouds', () => {
  let net = 0,
    flat = 0,
    twin = 0,
    whole = 0,
    n = 0;
  for (let k = 0; k < 12; k++) {
    const angle = (k * Math.PI) / 12,
      gap = spot();
    for (const [pic, broken] of [
      [bar(angle, 19, SAND, INK), draw(() => SAND)],
      [stripes(angle, 42, SNOW, SEA), draw(() => SNOW.map((v, i) => (v + SEA[i]) / 2))],
    ]) {
      const out = run(lines, pic, gap);
      n++;
      const e = miss(out, pic, gap);
      net += e;
      flat += miss(run(null, pic, gap), pic, gap);
      twin += miss(run(clouds, pic, gap), pic, gap);
      if (e < miss(out, broken, gap)) whole++;
    }
  }
  console.log(
    `error per colour, 0 to 255: network ${(net / n).toFixed(1)}, colours only ${(flat / n).toFixed(1)}, twin ${(twin / n).toFixed(1)}; continued ${whole} of ${n}`,
  );
  assert.ok(net < flat * 0.8 && net < twin * 0.8 && whole >= n * 0.8);
});
test('without a network the colours still flow in', () => {
  const pic = draw((x) => [128 + x * 0.6, 90, 60]),
    gap = spot(),
    out = run(null, pic, gap);
  assert.ok(miss(out, pic, gap) < 9);
  const rgb = new Float32Array(48).fill(0.5),
    same = flow({ w: 4, h: 4, rgb, gap: new Uint8Array(16) });
  assert.ok(same.every((v) => v === 0.5));
});
test('both languages say everything', () => {
  assert.deepEqual(Object.keys(words.en).sort(), Object.keys(words.vi).sort());
  for (const k of Object.keys(words.en))
    assert.deepEqual((words.en[k].match(/{\w}/g) ?? []).sort(), (words.vi[k].match(/{\w}/g) ?? []).sort(), k);
  assert.ok(SPOT.x > 15 && SPOT.x < 16);
});
