// Nothing Missing - scenes.js: every picture in the app is drawn here with code, in metres, like a small stage.
export const W = 1200,
  H = 800;
/** Pixels per unit of tan(angle): the pictures are 60 degrees wide, so angles on them are real angles. */
export const FOCAL = W / 2 / Math.tan(Math.PI / 6);
const TAU = Math.PI * 2;
const random = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => {
  const p = hex(a),
    q = hex(b);
  return (
    '#' +
    p
      .map((v, i) =>
        Math.round(v + (q[i] - v) * Math.min(1, Math.max(0, t)))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
};

/** A camera: eye height in metres, tilt in degrees, height of the horizon line in the picture. */
function camera(c, eye, tilt, mid) {
  const s = Math.sin((tilt * Math.PI) / 180),
    k = Math.cos((tilt * Math.PI) / 180);
  const p = (x, y, z) => {
    const d = Math.max(0.05, z * k - (y - eye) * s);
    return [W / 2 + (FOCAL * x) / d, mid - (FOCAL * ((y - eye) * k + z * s)) / d, FOCAL / d];
  };
  const face = (pts, fill) => {
    c.fillStyle = fill;
    c.beginPath();
    pts.forEach((q, i) => {
      const a = p(...q);
      c[i ? 'lineTo' : 'moveTo'](a[0], a[1]);
    });
    c.closePath();
    c.fill();
  };
  const line = (pts, colour, metres) => {
    for (let i = 1; i < pts.length; i++) {
      const a = p(...pts[i - 1]),
        b = p(...pts[i]);
      c.strokeStyle = colour;
      c.lineWidth = Math.max(0.5, (metres * (a[2] + b[2])) / 2);
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(a[0], a[1]);
      c.lineTo(b[0], b[1]);
      c.stroke();
    }
  };
  /** Draws a flat figure that stands at x, z. Inside, one unit is one metre and y grows upwards. */
  const stand = (x, y, z, draw) => {
    const a = p(x, y, z);
    c.save();
    c.translate(a[0], a[1]);
    c.scale(a[2], -a[2]);
    draw(c);
    c.restore();
  };
  return { p, face, line, stand };
}
const blob = (c, x, y, rx, ry, fill, turn = 0) => {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, rx, ry, turn, 0, TAU);
  c.fill();
};
const shape = (c, fill, pts) => {
  c.fillStyle = fill;
  c.beginPath();
  pts.forEach((q, i) =>
    q.length === 2 ? c[i ? 'lineTo' : 'moveTo'](q[0], q[1]) : q.length === 4 ? c.quadraticCurveTo(...q) : c.bezierCurveTo(...q),
  );
  c.closePath();
  c.fill();
};
const limb = (c, colour, width, pts) => {
  c.strokeStyle = colour;
  c.lineWidth = width;
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  pts.forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](q[0], q[1]));
  c.stroke();
};
const fade = (c, x0, y0, x1, y1, stops) => {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  stops.forEach(([t, k]) => g.addColorStop(t, k));
  return g;
};
const glow = (c, x, y, r, stops) => {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  stops.forEach(([t, k]) => g.addColorStop(t, k));
  return g;
};
/** Paper grain, so that no surface is perfectly flat. */
function grain(c, strength = 9, seed = 4) {
  const { width: w, height: h } = c.canvas,
    d = c.getImageData(0, 0, w, h),
    r = random(seed);
  for (let i = 0; i < d.data.length; i += 4) {
    const v = (r() + r() - 1) * strength;
    d.data[i] += v;
    d.data[i + 1] += v;
    d.data[i + 2] += v;
  }
  c.putImageData(d, 0, 0);
}

// ---------- a street in Vietnam, just before sunset ----------
const HAZE = '#ffb457',
  far = (colour, z) => mix(colour, HAZE, 0.86 * (1 - Math.exp(-z / 34)));

function street(c) {
  const { p, face, line, stand } = camera(c, 1.5, 0, 330),
    r = random(11);
  c.fillStyle = fade(c, 0, 0, 0, 345, [
    [0, '#7a1c4b'],
    [0.35, '#cf3f3d'],
    [0.7, '#f98a34'],
    [1, '#ffd679'],
  ]);
  c.fillRect(0, 0, W, 360);
  c.fillStyle = glow(c, 600, 318, 330, [
    [0, '#fff6cfee'],
    [0.12, '#ffe79bcc'],
    [0.4, '#ffc15a55'],
    [1, '#ffb45700'],
  ]);
  c.fillRect(0, 0, W, 520);
  for (let i = 0; i < 9; i++)
    blob(c, 380 + r() * 460, 40 + i * 24 + r() * 8, 60 + r() * 90, 2.5 + r() * 4, i % 2 ? '#ffb25d66' : '#8f264f55');
  blob(c, 600, 318, 27, 27, '#fffbe6');
  // ground
  c.fillStyle = fade(c, 0, 330, 0, H, [
    [0, '#ffcf7c'],
    [0.08, '#e39a62'],
    [0.3, '#94606a'],
    [1, '#4b3549'],
  ]);
  c.fillRect(0, 330, W, H - 330);
  for (const s of [-1, 1]) {
    face(
      [
        [s * 4.2, 0.14, 90],
        [s * 6.6, 0.14, 90],
        [s * 6.6, 0.14, 1.5],
        [s * 4.2, 0.14, 1.5],
      ],
      fade(c, 0, 335, 0, H, [
        [0, '#ffc977'],
        [0.14, '#cf8d70'],
        [1, '#7a5262'],
      ]),
    );
    for (let z = 3; z < 44; z += 0.8)
      line(
        [
          [s * 4.32, 0.14, z],
          [s * 6.5, 0.14, z],
        ],
        far('#5b3a4c', z) + '88',
        0.03,
      );
    for (const x of [5, 5.75])
      line(
        [3, 5, 8, 12, 20, 40].map((z) => [s * x, 0.14, z]),
        '#5b3a4c55',
        0.03,
      );
    face(
      [
        [s * 4.2, 0, 90],
        [s * 4.2, 0.14, 90],
        [s * 4.2, 0.14, 1.5],
        [s * 4.2, 0, 1.5],
      ],
      s < 0 ? '#e7a566' : '#d9925c',
    );
  }
  c.fillStyle = glow(c, 600, 336, 270, [
    [0, '#ffeeb8cc'],
    [0.4, '#ffc36a44'],
    [1, '#ffb45700'],
  ]);
  c.save();
  c.translate(0, 336);
  c.scale(1, 0.85);
  c.translate(0, -336);
  c.fillRect(200, 331, 800, 330);
  c.restore();
  for (let z = 9.5; z < 70; z += 4)
    face(
      [
        [-0.07, 0, z],
        [0.07, 0, z],
        [0.07, 0, z + 2],
        [-0.07, 0, z + 2],
      ],
      far('#f4e3d2', z),
    );
  for (let x = -3.9; x < 4; x += 0.95)
    face(
      [
        [x, 0, 4.15],
        [x + 0.5, 0, 4.15],
        [x + 0.5, 0, 7.1],
        [x, 0, 7.1],
      ],
      '#f0dccf',
    );
  // houses, from far to near
  const walls = ['#e8b23c', '#2f8f8b', '#e9806e', '#f0dcae', '#6f9a5b', '#c8553d', '#5a7fa8', '#efc46a', '#d88fa0', '#f3e2c2'],
    rows = [];
  for (const s of [-1, 1])
    for (let z = 7.5; z < 95;) {
      const w = 3.7 + r() * 1.5;
      rows.push({ s, z0: z, z1: z + w, h: 7.6 + r() * 6.4, k: Math.floor(r() * walls.length), seed: Math.floor(r() * 1e6) });
      z += w;
    }
  rows
    .sort((a, b) => b.z0 - a.z0)
    .forEach((b, i, all) => {
      const next = all.find((q) => q.s === b.s && q.z0 === b.z1);
      if (next && next.k === b.k) b.k = (b.k + 3) % walls.length;
    });
  for (const b of rows) house(c, { p, face, line }, b, walls[b.k]);
  // wires and poles
  for (const s of [-1, 1]) {
    const poles = [-7, 8.5, 24, 39.5, 55, 70];
    for (let k = 0; k < 7; k++)
      for (let i = poles.length - 1; i > 0; i--) {
        const a = poles[i - 1],
          b = poles[i],
          hi = 6.1 - k * 0.12,
          sag = 0.5 + ((k * 7) % 5) * 0.16,
          l = [];
        for (let t = 0; t <= 1.0001; t += 0.05) {
          const z = a + (b - a) * t;
          if (z > 1.2) l.push([s * (4.55 + k * 0.03), hi - sag * 4 * t * (1 - t), z]);
        }
        line(l, far('#2b1226', b * 0.6), 0.028);
      }
    for (const z of poles.slice(1).reverse()) {
      line(
        [
          [s * 4.55, 0.1, z],
          [s * 4.55, 6.6, z],
        ],
        far('#4b2f3f', z),
        0.2,
      );
      line(
        [
          [s * 4.1, 6.05, z],
          [s * 5.05, 6.05, z],
        ],
        far('#3b2233', z),
        0.09,
      );
    }
  }
  for (const [x, z, q] of [
    [5.1, 46, 3],
    [-5.1, 38, 5],
    [5.2, 30, 7],
    [-5.2, 20.5, 9],
    [5.3, 13.6, 21],
  ])
    tree(c, { p, line, stand }, x, z, random(q));
  // people and things
  const shade = (x, z, w, len) => {
    c.save();
    c.globalAlpha = 0.11;
    const [, y0] = p(x, 0, z + 0.05),
      [, y1] = p(x, 0, z - len),
      dark = fade(c, 0, y0, 0, y1, [
        [0, '#1d0b1c'],
        [1, '#1d0b1c00'],
      ]);
    for (let i = 1; i <= 5; i++) {
      const q = (w * (0.55 + i * 0.13)) / 2,
        end = z - len * (0.5 + i * 0.1);
      face(
        [
          [x - q * 0.7, 0, z + 0.05],
          [x + q * 0.7, 0, z + 0.05],
          [x + q, 0, (z + end) / 2],
          [x + q * 0.6, 0, end],
          [x - q * 0.6, 0, end],
          [x - q, 0, (z + end) / 2],
        ],
        dark,
      );
    }
    c.restore();
  };
  line(
    [
      [4.5, 0, 10.4],
      [4.5, 4.3, 10.4],
      [0.8, 4.48, 10.4],
    ],
    '#3b2233',
    0.09,
  );
  stand(0.86, 0, 10.4, light);
  shade(4.95, 17.9, 0.5, 2.4);
  stand(4.95, 0.14, 18, vendor);
  shade(-2.35, 8.35, 0.7, 3);
  stand(-2.35, 0, 8.4, scooter);
  shade(1.0, 8.15, 0.3, 0.9);
  stand(1, 0, 8.2, cat);
  shade(0.16, 4.87, 0.42, 1.2);
  stand(0.16, 0, 4.9, child);
  shade(0.53, 5.52, 0.24, 0.5);
  stand(0.53, 0, 5.55, ball);
  c.fillStyle = glow(c, 600, 318, 520, [
    [0, '#ffdf9244'],
    [0.5, '#ff9d4d1c'],
    [1, '#ff9d4d00'],
  ]);
  c.fillRect(0, 0, W, H);
  c.fillStyle = fade(c, 0, 560, 0, H, [
    [0, '#2a0b1e00'],
    [1, '#2a0b1e55'],
  ]);
  c.fillRect(0, 560, W, 240);
  grain(c);
}

function house(c, { face, line }, b, colour) {
  const r = random(b.seed),
    { s, z0, z1, h } = b,
    X = 6.6,
    wall = (y0, y1, a, d, fill, out = 0) =>
      face(
        [
          [s * (X - out), y0, z0 + a],
          [s * (X - out), y1, z0 + a],
          [s * (X - out), y1, z0 + d],
          [s * (X - out), y0, z0 + d],
        ],
        fill,
      ),
    w = z1 - z0,
    z = (z0 + z1) / 2,
    tone = (k, d = 0) => far(d ? mix(k, d > 0 ? '#fff0c9' : '#2a0b1e', Math.abs(d)) : k, z);
  face(
    [
      [s * X, 0, z0],
      [s * X, h, z0],
      [s * (X + 14), h, z0],
      [s * (X + 14), 0, z0],
    ],
    tone(mix(colour, '#6b2f4a', 0.55)),
  );
  wall(0, h, 0, w, tone(colour, -0.12));
  wall(0, h, w * 0.82, w, tone(colour, 0.12));
  wall(0, h, 0, 0.12, tone(colour, -0.35));
  const floors = Math.floor((h - 3.4) / 3);
  for (let i = 0; i < floors; i++) {
    const y = 3.5 + i * 3,
      kind = Math.floor(r() * 3),
      dark = tone('#3a1a2c'),
      shut = tone(r() < 0.5 ? '#2c6b5f' : '#7b3a2a', 0.05),
      warm = r() < 0.4 ? tone('#ffd98a') : dark;
    if (kind === 0) {
      wall(y + 0.1, y + 2.3, w * 0.3, w * 0.7, warm);
      wall(y + 0.1, y + 2.3, w * 0.14, w * 0.29, shut);
      wall(y + 0.1, y + 2.3, w * 0.71, w * 0.86, shut);
    } else
      for (const q of [0.12, 0.56]) {
        wall(y + 0.55, y + 2.2, w * q, w * (q + 0.32), tone('#fbe9c8'));
        wall(y + 0.65, y + 2.1, w * (q + 0.03), w * (q + 0.29), warm);
        wall(y + 0.65, y + 2.1, w * (q + 0.15), w * (q + 0.17), tone('#fbe9c8'));
      }
    if (kind < 2) {
      // balcony with a rail and plants
      const o = 0.75;
      face(
        [
          [s * X, y, z0 + 0.15],
          [s * (X - o), y, z0 + 0.15],
          [s * (X - o), y, z1 - 0.15],
          [s * X, y, z1 - 0.15],
        ],
        tone('#5a3345'),
      );
      face(
        [
          [s * X, y - 0.16, z0 + 0.15],
          [s * X, y, z0 + 0.15],
          [s * (X - o), y, z0 + 0.15],
          [s * (X - o), y - 0.16, z0 + 0.15],
        ],
        tone(colour, -0.3),
      );
      wall(y - 0.16, y, 0.15, w - 0.15, tone(colour, 0.25), o);
      for (let q = 0.2; q < w - 0.1; q += 0.24)
        line(
          [
            [s * (X - o), y, z0 + q],
            [s * (X - o), y + 0.9, z0 + q],
          ],
          tone('#43202f'),
          0.035,
        );
      line(
        [
          [s * (X - o), y + 0.92, z0 + 0.15],
          [s * (X - o), y + 0.92, z1 - 0.15],
        ],
        tone('#43202f'),
        0.07,
      );
      if (z < 45)
        for (let q = 0; q < 4; q++) {
          const a = 0.4 + r() * (w - 0.8);
          for (let j = 0; j < 5; j++)
            line(
              [
                [s * (X - o), y + 0.95, z0 + a],
                [s * (X - o - 0.1), y + 1.05 + r() * 0.5, z0 + a + (r() - 0.5) * 0.7],
              ],
              tone(j % 2 ? '#3f7a3c' : '#6fa03f'),
              0.09,
            );
        }
    } else
      line(
        [
          [s * (X - 0.1), y - 0.05, z0],
          [s * (X - 0.1), y - 0.05, z1],
        ],
        tone('#fbe9c8', -0.1),
        0.14,
      );
  }
  wall(h - 0.25, h, 0, w, tone('#fbe9c8'), 0.12);
  if (r() < 0.5) {
    const q = w * (0.3 + r() * 0.3);
    wall(h, h + 1.1, q, q + 1.1, tone('#d9d3cf'));
    wall(h, h + 1.1, q, q + 0.3, tone('#8d8290'));
  }
  // shop on the ground floor
  const lit = r() < 0.7;
  wall(0.14, 2.75, 0.3, w - 0.3, tone(lit ? '#ffcf73' : '#4a2536'));
  wall(0.14, 2.75, 0.3, 0.55, tone('#4a2536'));
  wall(0.14, 2.75, w - 0.5, w - 0.3, tone('#4a2536'));
  const goods = ['#b8442f', '#2f8f8b', '#7a3b5e', '#e08a2c', '#4d7d49', '#fff0d2'],
    any = () => tone(goods[Math.floor(r() * 6)]),
    disc = (y, a, q, fill, out = 0) =>
      face(
        Array.from({ length: 14 }, (_, i) => [s * (X - out), y + q * Math.sin((i * TAU) / 14), z0 + a + q * Math.cos((i * TAU) / 14)]),
        fill,
      );
  if (lit && z < 60)
    for (const [y, top] of [
      [0.14, 0.62],
      [0.95, 0.42],
      [1.65, 0.36],
    ]) {
      if (y > 0.5) wall(y - 0.06, y, 0.62, w - 0.6, tone('#8a4a35'));
      for (let q = 0.7; q < w - 0.95;) {
        const k = 0.16 + r() * 0.24,
          t = top * (0.45 + r() * 0.55);
        if (r() < 0.3) disc(y + k * 0.5, q + k * 0.5, k * 0.5, any());
        else wall(y, y + t, q, q + k, any());
        q += k + 0.03 + r() * 0.12;
      }
    }
  if (z < 40 && b.seed % 3)
    for (let q = 0.7; q < w; q += 1.1) {
      disc(2.02, q, 0.17, tone('#e2382b', 0.1), 1.35);
      disc(2.02, q, 0.09, tone('#ff8f4a'), 1.35);
    }
  const a = ['#d9402a', '#1f7f7a', '#e8a92c', '#8f2c55'][Math.floor(r() * 4)],
    n = 7;
  for (let i = 0; i < n; i++) {
    const q0 = z0 + (w * i) / n,
      q1 = z0 + (w * (i + 1)) / n;
    face(
      [
        [s * X, 3.05, q0],
        [s * X, 3.05, q1],
        [s * (X - 1.5), 2.45, q1],
        [s * (X - 1.5), 2.45, q0],
      ],
      tone(i % 2 ? '#fff0d2' : a),
    );
    face(
      [
        [s * (X - 1.5), 2.45, q0],
        [s * (X - 1.5), 2.45, q1],
        [s * (X - 1.5), 2.22, q1],
        [s * (X - 1.5), 2.22, q0],
      ],
      tone(i % 2 ? '#f3d9b0' : a, -0.12),
    );
  }
  face(
    [
      [s * X, 3.05, z0],
      [s * (X - 1.5), 2.45, z0],
      [s * X, 2.45, z0],
    ],
    tone(a, -0.4),
  );
}

function tree(c, { line, stand }, x, z, r) {
  line(
    [
      [x, 0.1, z],
      [x + 0.05, 1.8, z],
      [x - 0.1, 3.4, z],
    ],
    far('#4a2c33', z),
    0.26,
  );
  line(
    [
      [x, 2.6, z],
      [x + 0.8, 4, z],
    ],
    far('#4a2c33', z),
    0.13,
  );
  line(
    [
      [x, 2.9, z],
      [x - 0.9, 4.2, z],
    ],
    far('#4a2c33', z),
    0.12,
  );
  stand(x, 0, z, (k) => {
    for (let i = 0; i < 190; i++) {
      const a = r() * TAU,
        d = Math.sqrt(r()),
        px = Math.cos(a) * d * 1.75,
        py = 4.9 + Math.sin(a) * d * 1.45,
        lightSide = (px * -Math.sign(x) + (5 - py) * 0.35) / 1.75,
        q = 0.16 + r() * 0.3;
      blob(
        k,
        px,
        py,
        q,
        q * 0.62,
        far(mix('#23492f', lightSide > 0.1 ? '#f0a83a' : '#3f7338', Math.min(0.85, 0.25 + Math.abs(lightSide) * 0.6 * (0.4 + r()))), z),
        r() * 3,
      );
    }
  });
}

function light(c) {
  shape(c, '#2a1424', [
    [-0.16, 4.46],
    [0.16, 4.46],
    [0.16, 3.6],
    [-0.16, 3.6],
  ]);
  blob(c, 0, 4.28, 0.105, 0.105, '#ff3b2e');
  c.fillStyle = glow(c, 0, 4.28, 0.45, [
    [0, '#ff5a3caa'],
    [1, '#ff5a3c00'],
  ]);
  c.fillRect(-0.5, 3.8, 1, 1);
  blob(c, 0, 4.03, 0.1, 0.1, '#5e4420');
  blob(c, 0, 3.78, 0.1, 0.1, '#2a4a35');
}

function vendor(c) {
  const skin = '#8a4a35';
  limb(c, '#2c1a2b', 0.13, [
    [-0.08, 0.75],
    [-0.16, 0.36],
    [-0.1, 0.05],
  ]);
  limb(c, '#2c1a2b', 0.13, [
    [0.07, 0.75],
    [0.16, 0.4],
    [0.24, 0.06],
  ]);
  shape(c, '#7c3b78', [
    [-0.2, 0.72],
    [0.2, 0.72],
    [0.17, 1.28],
    [-0.15, 1.28],
  ]);
  limb(c, '#6b3068', 0.1, [
    [0.13, 1.2],
    [0.27, 1.02],
    [0.2, 1.3],
  ]);
  blob(c, 0.01, 1.42, 0.1, 0.12, skin);
  shape(c, '#f0d08c', [
    [-0.33, 1.44],
    [0.35, 1.44],
    [0.01, 1.72],
  ]);
  shape(c, '#c99a52', [
    [-0.33, 1.44],
    [0.35, 1.44],
    [0.01, 1.5],
  ]);
  limb(c, '#5b3a22', 0.05, [
    [-0.85, 1.2],
    [-0.4, 1.31],
    [0.05, 1.34],
    [0.5, 1.31],
    [0.92, 1.2],
  ]);
  for (const x of [-0.82, 0.88]) {
    limb(c, '#5b3a22', 0.015, [
      [x - 0.2, 0.5],
      [x, 1.2],
      [x + 0.2, 0.5],
    ]);
    shape(c, '#a86a32', [
      [x - 0.25, 0.5],
      [x + 0.25, 0.5],
      [x + 0.17, 0.26],
      [x - 0.17, 0.26],
    ]);
    for (let i = 0; i < 5; i++) blob(c, x - 0.16 + i * 0.08, 0.53 + (i % 2) * 0.05, 0.065, 0.065, i % 2 ? '#e8452c' : '#f2a51f');
  }
}

function scooter(c) {
  blob(c, 0, 0.27, 0.09, 0.27, '#1c0d1a');
  blob(c, 0, 0.27, 0.04, 0.17, '#5b4a57');
  limb(c, '#3a2436', 0.07, [
    [-0.12, 0.3],
    [-0.13, 0.62],
  ]);
  limb(c, '#3a2436', 0.07, [
    [0.12, 0.3],
    [0.13, 0.62],
  ]);
  limb(c, '#26394f', 0.16, [
    [-0.16, 0.78],
    [-0.3, 0.6],
    [-0.27, 0.3],
  ]);
  limb(c, '#26394f', 0.16, [
    [0.16, 0.78],
    [0.3, 0.6],
    [0.27, 0.3],
  ]);
  blob(c, -0.27, 0.25, 0.09, 0.05, '#1c0d1a');
  blob(c, 0.27, 0.25, 0.09, 0.05, '#1c0d1a');
  shape(c, '#c8202f', [
    [-0.13, 0.42],
    [0.13, 0.42],
    [0.25, 0.7],
    [0.2, 0.93],
    [-0.2, 0.93],
    [-0.25, 0.7],
  ]);
  shape(c, '#8f1322', [
    [-0.13, 0.42],
    [0.13, 0.42],
    [0.08, 0.6],
    [-0.08, 0.6],
  ]);
  shape(c, '#f2eee6', [
    [-0.25, 0.85],
    [0.25, 0.85],
    [0.23, 1.28],
    [0.1, 1.33],
    [-0.1, 1.33],
    [-0.23, 1.28],
  ]);
  shape(c, '#d5c9c4', [
    [-0.05, 0.88],
    [0.05, 0.88],
    [0.04, 1.3],
    [-0.04, 1.3],
  ]);
  limb(c, '#e4dcd4', 0.13, [
    [-0.22, 1.22],
    [-0.4, 1.02],
    [-0.33, 0.93],
  ]);
  limb(c, '#e4dcd4', 0.13, [
    [0.22, 1.22],
    [0.4, 1.02],
    [0.33, 0.93],
  ]);
  limb(c, '#2a1424', 0.05, [
    [-0.4, 0.92],
    [-0.2, 0.96],
    [0.2, 0.96],
    [0.4, 0.92],
  ]);
  limb(c, '#2a1424', 0.02, [
    [-0.32, 0.95],
    [-0.43, 1.12],
  ]);
  limb(c, '#2a1424', 0.02, [
    [0.32, 0.95],
    [0.43, 1.12],
  ]);
  blob(c, -0.45, 1.15, 0.07, 0.045, '#5a4657');
  blob(c, 0.45, 1.15, 0.07, 0.045, '#5a4657');
  blob(c, 0, 1.38, 0.1, 0.12, '#a55f41');
  c.fillStyle = '#f0a51f';
  c.beginPath();
  c.arc(0, 1.38, 0.145, -0.1, Math.PI + 0.1);
  c.closePath();
  c.fill();
  shape(c, '#2a1424', [
    [-0.12, 1.34],
    [0.12, 1.34],
    [0.11, 1.41],
    [-0.11, 1.41],
  ]);
  blob(c, 0, 0.82, 0.085, 0.075, '#fffbe0');
  c.fillStyle = glow(c, 0, 0.82, 0.7, [
    [0, '#fff6c8dd'],
    [0.18, '#ffeaa088'],
    [1, '#ffe08a00'],
  ]);
  c.fillRect(-0.75, 0.05, 1.5, 1.5);
}

function cat(c, fur = '#e08a3a', stripe = '#b05d22', eye = '#2f1b2b') {
  limb(c, fur, 0.045, [
    [0.1, 0.04],
    [0.2, 0.05],
    [0.24, 0.12],
    [0.21, 0.19],
  ]);
  shape(c, fur, [
    [-0.09, 0],
    [0.12, 0],
    [0.13, 0.12, 0.05, 0.2],
    [0, 0.22],
    [-0.07, 0.15, -0.09, 0],
  ]);
  blob(c, -0.02, 0.24, 0.075, 0.066, fur);
  shape(c, fur, [
    [-0.09, 0.26],
    [-0.08, 0.35],
    [-0.03, 0.3],
  ]);
  shape(c, fur, [
    [0.05, 0.26],
    [0.045, 0.35],
    [-0.005, 0.3],
  ]);
  shape(c, '#fff3dc', [
    [-0.06, 0.02],
    [0.02, 0.02],
    [0, 0.16],
    [-0.05, 0.16],
  ]);
  blob(c, -0.045, 0.245, 0.011, 0.014, eye);
  blob(c, 0.005, 0.245, 0.011, 0.014, eye);
  for (const y of [0.06, 0.1, 0.14])
    limb(c, stripe, 0.012, [
      [0.07, y],
      [0.115, y + 0.01],
    ]);
}

function child(c) {
  const skin = '#c47a52',
    dark = '#2a1220';
  limb(c, skin, 0.085, [
    [-0.05, 0.36],
    [-0.13, 0.24],
    [-0.2, 0.13],
  ]);
  limb(c, skin, 0.085, [
    [0.06, 0.36],
    [0.12, 0.2],
    [0.08, 0.05],
  ]);
  blob(c, -0.23, 0.13, 0.04, 0.06, '#f4efe6', 0.6);
  blob(c, 0.11, 0.035, 0.075, 0.035, '#f4efe6');
  shape(c, '#27508a', [
    [-0.13, 0.44],
    [0.13, 0.44],
    [0.15, 0.28],
    [0.02, 0.27],
    [0, 0.34],
    [-0.03, 0.27],
    [-0.16, 0.3],
  ]);
  limb(c, skin, 0.06, [
    [-0.12, 0.6],
    [-0.24, 0.52],
    [-0.29, 0.62],
  ]);
  limb(c, skin, 0.06, [
    [0.12, 0.62],
    [0.25, 0.6],
    [0.34, 0.52],
  ]);
  shape(c, '#ffd23f', [
    [-0.14, 0.4],
    [0.14, 0.4],
    [0.15, 0.63],
    [0.06, 0.67],
    [-0.06, 0.67],
    [-0.15, 0.63],
  ]);
  limb(c, '#ffd23f', 0.085, [
    [-0.12, 0.61],
    [-0.2, 0.55],
  ]);
  limb(c, '#ffd23f', 0.085, [
    [0.12, 0.62],
    [0.2, 0.61],
  ]);
  for (const y of [0.45, 0.53]) {
    c.fillStyle = '#e8452c';
    c.fillRect(-0.143, y, 0.286, 0.035);
  }
  blob(c, 0.015, 0.77, 0.115, 0.12, skin);
  shape(c, dark, [
    [-0.11, 0.74],
    [-0.13, 0.94, 0.02, 0.92],
    [0.17, 0.92, 0.14, 0.78],
    [0.09, 0.84],
    [-0.03, 0.85, -0.05, 0.74],
  ]);
  blob(c, 0.075, 0.765, 0.012, 0.017, dark);
  limb(c, '#8a3d2c', 0.013, [
    [0.075, 0.715],
    [0.105, 0.725],
  ]);
  blob(c, -0.03, 0.755, 0.022, 0.03, '#ab6242');
}

function ball(c) {
  blob(c, 0, 0.12, 0.12, 0.12, '#f7f1e6');
  shape(c, '#d9402a', [
    [-0.02, 0.24],
    [0.1, 0.19, 0.12, 0.1],
    [0.03, 0.12],
  ]);
  shape(c, '#1f7f7a', [
    [-0.12, 0.11],
    [-0.07, 0.01, 0.02, 0],
    [0, 0.09],
  ]);
}

// ---------- the stairs at home, seen from the top step ----------
function stairs(c) {
  const { p, face, line, stand } = camera(c, 1.5, 40, 430),
    r = random(5),
    RISE = 0.17,
    STEP = 0.29,
    X = 0.62,
    N_ = 12,
    low = -N_ * RISE,
    foot = 0.35 + N_ * STEP,
    back = 8.1;
  c.fillStyle = '#3d2036';
  c.fillRect(0, 0, W, H);
  // the room below: tiles, back wall with a door to the evening, left wall
  const T = 0.4,
    A = ['#f3e4c3', '#c65a3a', '#25706c', '#f0b33f'];
  face(
    [
      [-3.2, low, 0.4],
      [4.4, low, 0.4],
      [4.4, low, back],
      [-3.2, low, back],
    ],
    '#e9d3ab',
  );
  for (let i = -8; i < 11; i++)
    for (let k = -7; k < 13; k++) {
      const x = i * T,
        z = foot - 1.1 + k * T;
      if (z < 0.8 || (z < 2.6 && x < 0.4)) continue;
      if (z > back) continue;
      const q = (u, v) => [x + u * T, low, z + v * T],
        d = (z - foot) / (back - foot),
        tone = (h) => (d < 0 ? mix(h, '#5a2740', Math.min(0.62, -d * 1.1)) : mix(h, '#ffb14e', 0.1 + 0.3 * d));
      face([q(0, 0), q(1, 0), q(1, 1), q(0, 1)], tone(A[0]));
      face([q(0.5, 0.06), q(0.94, 0.5), q(0.5, 0.94), q(0.06, 0.5)], tone((i + k) % 2 ? A[2] : A[1]));
      face([q(0.5, 0.26), q(0.74, 0.5), q(0.5, 0.74), q(0.26, 0.5)], tone(A[0]));
      face([q(0.5, 0.38), q(0.62, 0.5), q(0.5, 0.62), q(0.38, 0.5)], tone(A[3]));
      for (const [u, v] of [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ])
        face([q(u, v), q(u + (0.2 - u * 0.4), v), q(u, v + (0.2 - v * 0.4))], tone((i + k) % 2 ? A[1] : A[2]));
    }
  face(
    [
      [-3.2, low, back],
      [4.4, low, back],
      [4.4, low + 3, back],
      [-3.2, low + 3, back],
    ],
    '#d9903f',
  );
  face(
    [
      [-3.2, low, back],
      [4.4, low, back],
      [4.4, low + 0.16, back],
      [-3.2, low + 0.16, back],
    ],
    '#7c3b2c',
  );
  face(
    [
      [-0.75, low, back - 0.01],
      [0.75, low, back - 0.01],
      [0.75, low + 2.2, back - 0.01],
      [-0.75, low + 2.2, back - 0.01],
    ],
    '#6d2f2c',
  );
  face(
    [
      [-0.62, low + 0.05, back - 0.02],
      [0.62, low + 0.05, back - 0.02],
      [0.62, low + 2.1, back - 0.02],
      [-0.62, low + 2.1, back - 0.02],
    ],
    '#ffd98c',
  );
  const beam = p(0, low, back)[1];
  c.globalAlpha = 0.6;
  face(
    [
      [-0.62, low + 0.003, back],
      [0.62, low + 0.003, back],
      [1.15, low + 0.003, 5.2],
      [-1.15, low + 0.003, 5.2],
    ],
    fade(c, 0, beam, 0, p(0, low, 5.2)[1], [
      [0, '#fff0b8'],
      [1, '#ffe09a00'],
    ]),
  );
  c.globalAlpha = 1;
  // things in the room
  const low1 = (x, z, fn) => {
    c.save();
    c.globalAlpha = 0.3;
    const a = p(x, low, z);
    blob(c, a[0], a[1], a[2] * 0.3, a[2] * 0.12, '#2a0b1e');
    c.restore();
    stand(x, low, z, fn);
  };
  const box = (x0, x1, y0, y1, z0, z1, k) => {
    face(
      [
        [x0, low + y1, z0],
        [x1, low + y1, z0],
        [x1, low + y1, z1],
        [x0, low + y1, z1],
      ],
      mix(k, '#ffd98c', 0.22),
    );
    face(
      [
        [x0, low + y0, z0],
        [x1, low + y0, z0],
        [x1, low + y1, z0],
        [x0, low + y1, z0],
      ],
      mix(k, '#2a0b1e', 0.28),
    );
    face(
      [
        [x0, low + y0, z0],
        [x0, low + y0, z1],
        [x0, low + y1, z1],
        [x0, low + y1, z0],
      ],
      mix(k, '#2a0b1e', 0.08),
    );
  };
  box(1.75, 4.1, 0.1, 0.95, 7.55, 8, '#25706c');
  box(1.75, 4.1, 0.1, 0.42, 6.75, 7.55, '#2f8f8b');
  box(1.85, 2.88, 0.42, 0.56, 6.72, 7.5, '#3aa39c');
  box(2.92, 3.95, 0.42, 0.56, 6.72, 7.5, '#3aa39c');
  box(1.6, 1.85, 0.1, 0.68, 6.7, 8, '#25706c');
  box(3.95, 4.2, 0.1, 0.68, 6.7, 8, '#25706c');
  box(2.1, 2.6, 0.56, 0.98, 7.36, 7.5, '#f0b33f');
  for (const [x, z] of [
    [1.22, 5.68],
    [0.43, 5.07],
    [1.22, 5.07],
  ])
    box(x, x + 0.05, 0, 0.32, z, z + 0.05, '#7c3b2c');
  box(0.4, 1.3, 0.3, 0.36, 5.05, 5.75, '#7c3b2c');
  low1(1.2, 7.7, pot);
  low1(1.7, 4.95, slippers);
  // the wall with three pictures, then the stairs: from above only the tops of the steps can be seen
  face(
    [
      [-X, -0.2, -1],
      [-X, -0.2, 0.35],
      [-X, low - 0.2, foot],
      [-X, low, foot + 0.05],
      [-X, low + 2.9, foot + 0.05],
      [-X, 2.6, -1],
    ],
    fade(c, 0, 0, 520, 0, [
      [0, '#7d3b3a'],
      [1, '#c9743f'],
    ]),
  );
  for (const [z, k] of [
    [2.15, 0],
    [2.8, 1],
    [3.4, 2],
  ]) {
    const y = 1.35 - (z - 0.35) * (RISE / STEP),
      q = (a, b, fill) =>
        face(
          [
            [-X + 0.01, y - a, z - b],
            [-X + 0.01, y + a, z - b],
            [-X + 0.01, y + a, z + b],
            [-X + 0.01, y - a, z + b],
          ],
          fill,
        );
    q(0.23, 0.21, '#4d1f22');
    q(0.205, 0.185, '#f3e4c3');
    q(0.15, 0.135, ['#2f8f8b', '#f0a53a', '#c8553d'][k]);
    face(
      [
        [-X + 0.01, y - 0.15, z - 0.135],
        [-X + 0.01, y - 0.02, z - 0.05],
        [-X + 0.01, y - 0.09, z + 0.03],
        [-X + 0.01, y + 0.03, z + 0.135],
        [-X + 0.01, y - 0.15, z + 0.135],
      ],
      ['#1d4f5a', '#a5402f', '#5b2340'][k],
    );
  }
  face(
    [
      [X, low, foot],
      [X, 0, 0.35],
      [X, 0, -0.4],
      [X + 0.03, -0.35, -0.4],
      [X + 0.03, -0.35, 0.35],
      [X + 0.03, low - 0.1, foot],
    ],
    '#5d2b2f',
  );
  for (let i = N_; i >= 0; i--) {
    const y = -i * RISE,
      z0 = i ? 0.35 + (i - 1) * STEP : -1.4,
      z1 = 0.35 + i * STEP,
      a = p(0, y, z0 + 0.0001)[1],
      b = p(0, y, z1)[1],
      q = i / N_,
      wood = mix('#9a5232', '#d98a4c', q);
    if (i === N_) continue;
    face(
      [
        [-X, y, z0],
        [X, y, z0],
        [X, y, z1 + 0.03],
        [-X, y, z1 + 0.03],
      ],
      fade(c, 0, a, 0, b, [
        [0, mix(wood, '#3a1626', 0.55)],
        [0.35, wood],
        [1, mix(wood, '#ffc878', 0.18)],
      ]),
    );
    for (let k = 0; k < 5; k++) {
      const u = z0 + (k + 0.5 + r() * 0.3) * ((z1 - z0) / 5);
      line(
        [
          [-X, y, u],
          [-0.2 + r() * 0.4, y, u + (r() - 0.5) * 0.02],
          [X, y, u + (r() - 0.5) * 0.02],
        ],
        '#6b332422',
        0.006,
      );
    }
    line(
      [
        [-X, y, z1 + 0.02],
        [X, y, z1 + 0.02],
      ],
      mix(wood, '#ffdca0', 0.45),
      0.012,
    );
  }
  // rail with bars on the right
  line(
    [
      [-X + 0.05, 0.88, -0.2],
      [-X + 0.05, 0.88, 0.35],
      [-X + 0.05, low + 0.9, foot],
    ],
    '#4d1f22',
    0.05,
  );
  for (let i = 1; i < N_ * 2; i++) {
    const z = 0.35 + (i * STEP) / 2,
      y = -Math.ceil(i / 2) * RISE;
    line(
      [
        [X, y, z],
        [X, -(i / 2) * RISE + 0.9, z],
      ],
      '#4d1f22',
      0.028,
    );
  }
  line(
    [
      [X, 0.9, 0.1],
      [X, 0.9, 0.35],
      [X, low + 0.9, foot],
    ],
    '#5d2626',
    0.075,
  );
  line(
    [
      [X, low, foot],
      [X, low + 1.05, foot],
    ],
    '#4d1f22',
    0.1,
  );
  const on = (i, x, fn, w = 0.12) => {
    const z = 0.35 + (i - 0.45) * STEP,
      a = p(x, -i * RISE, z);
    c.save();
    c.globalAlpha = 0.35;
    blob(c, a[0], a[1] + a[2] * 0.012, a[2] * w, a[2] * 0.03, '#2a0b1e');
    c.restore();
    stand(x, -i * RISE, z, fn);
  };
  on(6, 0.02, car, 0.15);
  on(9, -0.36, cat, 0.12);
  c.fillStyle = glow(c, 600, beam - 90, 620, [
    [0, '#ffd98c55'],
    [1, '#ffd98c00'],
  ]);
  c.fillRect(0, 0, W, H);
  c.fillStyle = glow(c, 600, 330, 860, [
    [0.45, '#2a0b1e00'],
    [1, '#2a0b1e99'],
  ]);
  c.fillRect(0, 0, W, H);
  grain(c, 9, 8);
}
function pot(c) {
  shape(c, '#c65a3a', [
    [-0.2, 0.42],
    [0.2, 0.42],
    [0.14, 0],
    [-0.14, 0],
  ]);
  const r = random(3);
  for (let i = 0; i < 26; i++) {
    const a = r() * Math.PI,
      d = 0.3 + r() * 0.5;
    shape(c, i % 3 ? '#2f6b45' : '#6f9a3f', [
      [0, 0.4],
      [Math.cos(a) * d * 0.5 + 0.05, 0.4 + Math.sin(a) * d * 0.7, Math.cos(a) * d, 0.4 + Math.sin(a) * d],
      [Math.cos(a) * d * 0.5 - 0.05, 0.4 + Math.sin(a) * d * 0.5, 0, 0.4],
    ]);
  }
}
function slippers(c) {
  for (const x of [-0.12, 0.12]) {
    blob(c, x, 0.02, 0.075, 0.16, '#25304f');
    blob(c, x, 0.07, 0.07, 0.07, '#e8452c');
  }
}
function car(c) {
  shape(c, '#d9202f', [
    [-0.13, 0.035],
    [0.13, 0.035],
    [0.135, 0.075],
    [0.09, 0.085],
    [0.05, 0.13],
    [-0.05, 0.13],
    [-0.085, 0.085],
    [-0.135, 0.078],
  ]);
  shape(c, '#bfe6ea', [
    [-0.065, 0.085],
    [-0.04, 0.12],
    [-0.004, 0.12],
    [-0.004, 0.085],
  ]);
  shape(c, '#bfe6ea', [
    [0.006, 0.085],
    [0.006, 0.12],
    [0.042, 0.12],
    [0.07, 0.085],
  ]);
  shape(c, '#ffd23f', [
    [-0.13, 0.055],
    [0.13, 0.055],
    [0.13, 0.063],
    [-0.13, 0.063],
  ]);
  for (const x of [-0.078, 0.078]) {
    blob(c, x, 0.033, 0.034, 0.034, '#21101d');
    blob(c, x, 0.033, 0.014, 0.014, '#e9ded0');
  }
}

// ---------- the front page: the inside of an eye, or a sunset ----------
/**
 * Seen through the pupil, the back of the eye glows orange. The bright disc is where the nerve and the vessels leave the eye:
 * there are no light cells on it. That disc is the blind spot, so it is the sun that goes out.
 * gaze and sun = [x, y] in pixels, r = radius of the sun.
 */
export function retina(c, w, h, gaze, sun, r) {
  const g = random(8),
    side = Math.sign(sun[0] - gaze[0]),
    u = Math.abs(sun[0] - gaze[0]) / 15.5,
    big = Math.hypot(w, h);
  c.fillStyle = fade(c, 0, 0, 0, h, [
    [0, '#4a0e2c'],
    [0.3, '#96213d'],
    [0.62, '#e2542f'],
    [1, '#f98a34'],
  ]);
  c.fillRect(0, 0, w, h);
  c.fillStyle = glow(c, sun[0], sun[1], big * 0.75, [
    [0, '#ffa447'],
    [0.2, '#ff9a3fcc'],
    [0.6, '#f2703155'],
    [1, '#e2542f00'],
  ]);
  c.fillRect(0, 0, w, h);
  c.fillStyle = glow(c, gaze[0], gaze[1], u * 11, [
    [0, '#8a1c2fe6'],
    [0.45, '#9c2530b3'],
    [1, '#c0302c00'],
  ]);
  c.fillRect(0, 0, w, h);
  const walk = (x, y, a, width, len, bend, deep, dark) => {
    const left = [],
      right = [],
      start = width;
    let n = 0,
      next = u * (2.5 + g() * 3);
    while (n < len && width > 0.35 && x > -90 && x < w + 90 && y > -90 && y < h + 90 && Math.hypot(x - gaze[0], y - gaze[1]) > u * 5.6) {
      // no vessels where we see best
      const q = width / 2;
      left.push([x + Math.sin(a) * q, y - Math.cos(a) * q]);
      right.push([x - Math.sin(a) * q, y + Math.cos(a) * q]);
      const d = u * 0.3;
      x += Math.cos(a) * d;
      y += Math.sin(a) * d;
      a += bend * 0.55 * (0.6 + g() * 0.8) + (g() - 0.5) * 0.07;
      n += d;
      width *= 0.993;
      if (n > next && deep) {
        const s = g() < 0.5 ? -1 : 1;
        walk(x, y, a + s * (0.35 + g() * 0.5), width * (0.42 + g() * 0.25), len * 0.6, -s * 0.014, deep - 1, dark);
        width *= 0.92;
        next = n + u * (2.2 + g() * 4);
      }
    }
    if (left.length < 3) return;
    for (let i = 1; i < 7 && i < left.length; i++) {
      const l = left.at(-i),
        m = right.at(-i),
        k = 1 - i / 7;
      for (const v of [0, 1]) {
        const o = (l[v] + m[v]) / 2;
        l[v] += (o - l[v]) * k;
        m[v] += (o - m[v]) * k;
      }
    }
    c.globalAlpha = Math.min(0.62, 0.3 + start / u);
    shape(c, dark ? '#8d1a33' : '#bb3230', [...left, ...right.reverse()]);
  };
  for (const [a, bend, width] of [
    [-1.95, -0.05, 1],
    [-2.28, -0.058, 0.66],
    [-1.25, 0.012, 0.75],
    [-0.35, 0.004, 0.42],
    [1.95, 0.05, 1],
    [2.28, 0.06, 0.68],
    [1.25, -0.014, 0.78],
    [0.42, -0.004, 0.45],
    [-0.8, 0.008, 0.5],
    [0.85, -0.006, 0.5],
  ])
    for (const dark of [1, 0]) {
      const q = a + (dark ? 0 : 0.14),
        t = side > 0 ? q : Math.PI - q;
      walk(
        sun[0] + Math.cos(t) * r * 0.97,
        sun[1] + Math.sin(t) * r * 0.97,
        t,
        u * 0.34 * width * (dark ? 1 : 0.7),
        u * 48,
        side * bend,
        3,
        dark,
      );
    }
  c.globalAlpha = 1;
  c.fillStyle = fade(c, 0, 0, 0, h * 0.62, [
    [0, '#4a0e2cee'],
    [0.5, '#7d1a3a99'],
    [1, '#7d1a3a00'],
  ]);
  c.fillRect(0, 0, w, h);
  blob(c, sun[0], sun[1], r, r, '#fff3c2');
}

// ---------- the five test pictures ----------
/**
 * Fills the whole screen; the thing to guess sits in the hole. g = { x, y, rx, ry } is the hole in pixels, area = what has to be painted.
 * inside: 'there' = what really is there, 'whole' = what the surroundings promise, 'dark' = a dark hole.
 */
export const TESTS = 5;
export function test(c, k, g, inside, area) {
  const [x0, y0, x1, y1] = area,
    { x, y, rx, ry } = g,
    all = (fill) => {
      c.fillStyle = fill;
      c.fillRect(x0, y0, x1 - x0, y1 - y0);
    },
    there = inside === 'there';
  const figure = (fn, tall, size) => {
    const q = (ry * size) / tall;
    c.save();
    c.translate(x, y + (ry * size) / 2);
    c.scale(q, -q);
    fn(c);
    c.restore();
  };
  if (k === 0) {
    all('#f58a33');
    if (there)
      figure(
        (q) => {
          q.translate(-0.07, 0);
          cat(q, '#2a0b1e', '#4a2338', '#ffd23f');
        },
        0.35,
        1.2,
      );
  }
  if (k === 1) {
    all('#ffe08a');
    c.fillStyle = '#25304f';
    const w = rx * 0.52;
    c.fillRect(x - w, y0, w * 2, y1 - y0);
    if (there) {
      c.fillStyle = '#ffe08a';
      c.fillRect(x - w - 2, y - ry * 0.62, w * 2 + 4, ry * 1.24);
    }
  }
  if (k === 2) {
    all('#f7f1e6');
    c.fillStyle = '#25706c';
    const p = rx * 1.15,
      r = Math.hypot(x1 - x0, y1 - y0) + Math.abs(x) + Math.abs(y);
    c.save();
    c.translate(x, y);
    c.rotate(-0.5);
    for (let i = -Math.ceil(r / p); i < r / p; i++) c.fillRect(-r, i * p, 2 * r, p / 2);
    c.restore();
    if (there) blob(c, x, y, rx * 0.86, rx * 0.86, '#e8452c');
  }
  if (k === 3) {
    all('#4a2a63');
    blob(c, x, y, rx * 1.7, ry * 1.7, '#ffd23f');
    if (there) blob(c, x, y, rx * 0.86, ry * 0.86, '#4a2a63');
  }
  if (k === 4) {
    all('#d9b38a');
    const h = ry * 0.44,
      w = h * 2.3,
      m = h * 0.07;
    for (let j = Math.floor((y0 - y) / h) - 1; j < (y1 - y) / h + 1; j++)
      for (let i = Math.floor((x0 - x) / w) - 1; i < (x1 - x) / w + 1; i++) {
        const t = random(i * 971 + j * 131 + 77)();
        c.fillStyle = mix('#a8432f', t < 0.5 ? '#7c2c2a' : '#c9643f', Math.abs(t - 0.5) * 1.3);
        c.fillRect(x + (i + (j & 1) / 2) * w + m, y + j * h + m, w - 2 * m, h - 2 * m);
      }
    if (there) figure(child, 0.92, 1.5);
  }
  if (inside === 'dark') blob(c, x, y, rx * 0.95, ry * 0.95, '#21101d');
}

/** things = what can go missing: name, middle, half width, half height. gaze = where the eye looks at first. */
export const scenes = {
  street: {
    draw: street,
    gaze: [600, 318],
    things: [
      ['vendor', 886, 360, 46, 46],
      ['child', 634, 556, 44, 88],
      ['ball', 699, 588, 21, 22],
      ['cat', 727, 504, 22, 21],
      ['scooter', 309, 424, 46, 88],
      ['light', 686, 77, 16, 42],
    ],
  },
  stairs: {
    draw: stairs,
    gaze: [600, 330],
    things: [
      ['slippers', 884, 340, 36, 26],
      ['cat', 528, 518, 42, 44],
      ['car', 607, 632, 44, 23],
      ['table', 745, 270, 78, 40],
      ['pictures', 368, 235, 62, 110],
    ],
  },
};
