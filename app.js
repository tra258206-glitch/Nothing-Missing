// Nothing Missing - app.js: the front page, the tests, and pictures seen through other eyes.
import { words } from './words.js';
import * as eye from './eye.js';
import * as art from './scenes.js';
import { reach } from './brain.js';

const $ = (q) => document.querySelector(q);
const make = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};
const keep = {
  get: (k) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* private window: then it is not kept */
    }
  },
};
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let lang = keep.get('lang') ?? (navigator.language?.startsWith('vi') ? 'vi' : 'en');
let left = keep.get('eye') === 'left'; // which eye looks
const side = () => (left ? -1 : 1); // the hole lies on the side of the ear
const t = (k, v = {}) => words[lang][k].replace(/{(\w)}/g, (_, n) => v[n]);
const number = (x, digits = 0) => x.toLocaleString(lang, { maximumFractionDigits: digits, minimumFractionDigits: digits });
const button = (key, does, cls = 'plain') => make('button', { type: 'button', className: cls, textContent: t(key), onclick: does });
const sheet = (w, h) => {
  const c = make('canvas', { width: Math.round(w), height: Math.round(h) });
  return [c, c.getContext('2d', { willReadFrequently: true })];
};

// ---------- the network works in the background ----------
let worker,
  plain = false,
  last = 0;
const jobs = new Map();
function hire() {
  worker = new Worker(new URL('brain.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data: m }) => {
    const j = jobs.get(m.id);
    if (!j) return;
    if (m.done) {
      jobs.delete(m.id);
      plain ||= !!m.plain;
      j.done(m.rgba ?? null);
    } else j.step?.(m.rgba);
  };
  worker.onerror = () => {
    plain = true;
    for (const j of jobs.values()) j.plain();
    jobs.clear();
    worker = null;
  };
}
/** Fills the gap of a picture. step gets the rough versions on the way. The promise has a stop(). */
function paint(img, gap, how, step, who = 'brain.bin') {
  const id = ++last;
  const p = new Promise((done) => {
    const alone = async () => {
      const { fill } = await import('./brain.js');
      let best = null;
      for (const r of fill(null, img.data, img.width, img.height, gap, how)) best = r ?? best;
      done(best);
    };
    try {
      if (!worker && !plain) hire();
    } catch {
      plain = true;
    }
    if (!worker) return void alone();
    jobs.set(id, { step, done, plain: alone });
    worker.postMessage({ id, who, rgba: img.data, w: img.width, h: img.height, gap, how });
  });
  p.stop = () => worker?.postMessage({ stop: id });
  return p;
}
/** 1 inside the outlines, 0 outside. */
function stencil(w, h, draw) {
  const [, c] = sheet(w, h);
  c.fillStyle = '#000';
  draw(c);
  const d = c.getImageData(0, 0, w, h).data;
  return Uint8Array.from({ length: w * h }, (_, i) => (d[i * 4 + 3] > 127 ? 1 : 0));
}
const trace = (c, points) => {
  c.beginPath();
  points.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p[0], p[1]));
  c.closePath();
};

// ---------- front page ----------
const SUN = 0.1;
function hero() {
  const page = $('#hero'),
    look = () => {
      const b = page.getBoundingClientRect(),
        q = $('#cross').getBoundingClientRect();
      return [b, q.x + q.width / 2 - b.x, q.y + q.height / 2 - b.y];
    };
  let [box, x, y] = look();
  const room = left ? x : box.width - x;
  // far enough apart to go out at a normal distance: about 50 cm at a computer, 17 to 30 cm with a phone
  const far = Math.min(matchMedia('(pointer: coarse)').matches ? 880 : 600, (room - 14) / 1.1, box.width > 700 ? box.width * 0.62 : 1e9),
    away = far / ppcm() / eye.tan(eye.SPOT.x);
  $('#below').textContent = t('closer', { d: number(away > 35 ? Math.round(away / 5) * 5 : away) });
  [box, x, y] = look(); // the words may have moved the cross
  const c = $('#retina'),
    k = Math.min(2, devicePixelRatio || 1),
    g = c.getContext('2d');
  c.width = box.width * k;
  c.height = box.height * k;
  g.scale(k, k);
  // no two eyes are the same and nobody keeps perfectly still, so the sun is much smaller than the hole
  art.retina(g, box.width, box.height, [x, y], [x + side() * far, y + far * 0.097], far * SUN);
}

function speak() {
  document.documentElement.lang = lang;
  document.title = t('name');
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = t(e.dataset.t);
  $('#hero').classList.toggle('left', left);
  $('#above').textContent = t(left ? 'coverLeft' : 'coverRight');
  $('#eye').textContent = t(left ? 'useRight' : 'useLeft');
  $('#how2').textContent = t('how2', { n: number(827139) });
  $('#bars').replaceChildren(
    ...[54, 26, 16, 4, 0, 0].flatMap((v, i) => {
      const b = make('i');
      b.style.width = `${v * 1.5}%`;
      return [make('dt', { textContent: t(`f${i + 1}`) }), make('dd', {}, b, `${v} %`)];
    }),
  );
  panel();
  hero();
}

// ---------- the stage: a white wall with a cross ----------
const stage = $('#stage'),
  dot = $('#dot'),
  said = $('#say'),
  box = $('#card');
const STOP = Symbol('stop');
let fix = { x: 0, y: 0, room: 0 },
  onTap = null,
  leave = null,
  spot = null,
  back = null,
  visit = 0;

let sound;
function tick() {
  navigator.vibrate?.(12);
  try {
    sound ??= new AudioContext();
    const o = sound.createOscillator(),
      g = sound.createGain(),
      now = sound.currentTime;
    o.frequency.value = 620;
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    o.connect(g).connect(sound.destination);
    o.start(now);
    o.stop(now + 0.08);
  } catch {
    /* no sound, no problem */
  }
}
function place() {
  const w = innerWidth,
    h = innerHeight,
    m = Math.max(32, Math.min(120, w * 0.075));
  fix = { x: left ? w - m : m, y: Math.round(h * (h < 480 ? 0.4 : 0.42)), room: w - m - 26 };
  $('#fix').style.transform = `translate(${fix.x}px, ${fix.y}px)`;
  Object.assign(said.style, {
    top: `${fix.y + 30}px`,
    left: left ? 'auto' : `${fix.x - 17}px`,
    right: left ? `${m - 17}px` : 'auto',
    textAlign: left ? 'right' : 'left',
  });
  stage.classList.toggle('portrait', h > w);
}
const put = (x, y, size = 1) => {
  dot.style.transform = `translate(${fix.x + side() * x}px, ${fix.y + y}px) translate(-50%, -50%) scale(${size})`;
};
const tell = (key) => {
  said.textContent = key ? t(key) : '';
  if (key) $('#fix').hidden = false;
};
function board(draw) {
  const c = $('#board'),
    k = Math.min(2, devicePixelRatio || 1),
    g = c.getContext('2d');
  c.width = innerWidth * k;
  c.height = innerHeight * k;
  g.scale(k, k);
  draw?.(g, innerWidth, innerHeight);
}
/** Waits; ends early with STOP when the stage is closed. */
const wait = (ms) =>
  new Promise((ok, no) => {
    const id = setTimeout(ok, ms);
    leave = () => {
      clearTimeout(id);
      no(STOP);
    };
  });
/** Shows a card and waits for one of its buttons. fill(done) returns what goes on it. */
const card = (cls, fill) =>
  new Promise((ok, no) => {
    const done = (v) => {
      box.hidden = true;
      ok(v);
    };
    leave = () => {
      box.hidden = true;
      no(STOP);
    };
    box.className = `card ${cls}`;
    box.style.cssText = '';
    $('#fix').hidden = cls !== 'low';
    box.replaceChildren(...fill(done));
    box.hidden = false;
    box.scrollTop = 0;
    box.querySelector('button')?.focus({ preventScroll: true });
  });
const actions = (...kids) => make('div', { className: 'do' }, ...kids);
const head = (key, v) => make('h2', { textContent: t(key, v) });
const para = (key, v) => make('p', { textContent: t(key, v) });

/** Moves the dot from a to b (pixels) and notes where the taps come. first = words to change after the first tap. */
const ride = (a, b, speed, at, taps, first) =>
  new Promise((ok, no) => {
    const from = performance.now(),
      hits = [];
    let where = a,
      id;
    const end = (how) => {
      cancelAnimationFrame(id);
      onTap = null;
      dot.hidden = true;
      how();
    };
    leave = () => end(() => no(STOP));
    onTap = () => {
      hits.push(where);
      tick();
      if (first) tell(first);
      if (hits.length === taps) end(() => ok(hits));
    };
    const step = () => {
      const s = (performance.now() - from) / 1000;
      where = a + Math.sign(b - a) * speed * s;
      if ((b - a) * (where - b) > 0) return end(() => ok(hits));
      put(...at(where), 1 + 0.14 * Math.sin(s * 12));
      id = requestAnimationFrame(step);
    };
    step();
    dot.hidden = false;
  });

/** An average hole at this place, for people without a good measurement. */
const usual = (deg, x = eye.SPOT.x * deg, y = eye.SPOT.y * deg) => ({
  deg,
  away: deg / eye.tan(1),
  x,
  y,
  rx: eye.SPOT.rx * deg,
  ry: eye.SPOT.ry * deg,
  average: true,
});

function open() {
  back = document.activeElement;
  stage.hidden = false;
  document.body.style.overflow = 'hidden';
  stage.classList.remove('pic');
  board();
  place();
  tell();
  dot.hidden = true;
}
function close() {
  visit++;
  stage.hidden = true;
  document.body.style.overflow = '';
  onTap = null;
  const l = leave;
  leave = null;
  l?.();
  back?.focus?.({ preventScroll: true });
}

async function ready() {
  const small = matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) < 600;
  for (;;) {
    const flip = await card('', (done) => [
      head('readyH'),
      make(
        'ul',
        {},
        ...[small ? 'readyPhone' : 'readyFar', left ? 'readyLeft' : 'readyRight', 'readyLook', 'readyTap'].map((k) =>
          make('li', { textContent: t(k) + (k === 'readyPhone' && innerHeight > innerWidth ? ` ${t('turn')}` : '') }),
        ),
      ),
      actions(
        button('readyGo', () => done(false), 'big'),
        button(left ? 'useRight' : 'useLeft', () => done(true)),
      ),
    ]);
    if (!flip) return;
    turn();
    place();
  }
}

/** Finds the blind spot: two rides along the line, then eight dots that come out of the hole. */
async function find() {
  spot = null;
  stage.classList.remove('pic');
  board();
  place();
  await ready();
  place();
  const size = Math.max(8, fix.room * 0.024),
    a = fix.room * 0.16,
    b = fix.room,
    speed = (b - a) / 10.5,
    line = (d) => [d, d * 0.097];
  Object.assign(dot.style, { width: `${size}px`, height: `${size}px` });
  let m = null;
  while (!m) {
    tell('gone');
    await wait(1100);
    const out = await ride(a, b, speed, line, 2, 'back');
    let why = ['never', 'far', 'odd'][out.length]; // far: it went out, but the screen ended before it came back
    if (out.length === 2) {
      tell('again');
      await wait(1700);
      tell('gone');
      const home = await ride(b, a, speed, line, 2, 'back');
      if (home.length === 2) m = eye.measure(out, home);
      else why = 'far';
    }
    if (m) break;
    tell();
    const again = await card('', (done) => [
      head(why === 'never' ? 'neverH' : 'oddH'),
      para(`${why}P`),
      actions(
        button('retry', () => done(true), 'big'),
        button('average', () => done(false)),
      ),
    ]);
    if (!again) {
      spot = usual(Math.min(fix.room / 20.5, 48)); // as large as the screen allows
      return;
    }
  }
  const dx = m.mid,
    dy = m.mid * 0.097,
    taps = Array(8).fill(null),
    todo = [0, 4, 2, 6, 1, 5, 3, 7].sort(() => Math.random() - 0.5),
    tries = Array(8).fill(0),
    pace = 1.35; // degrees per second
  let early = false;
  Object.assign(dot.style, { width: `${size * 0.8}px`, height: `${size * 0.8}px` });
  while (todo.length) {
    const i = todo.shift(),
      v = (i * Math.PI) / 4,
      likely = eye.edge([0, 0, eye.SPOT.rx, eye.SPOT.ry], v);
    tell(early ? 'early' : 'shapeT');
    said.textContent += `\n${8 - todo.length} / 8`;
    await wait((early ? 1400 : 500) + Math.random() * 500);
    const [r] = await ride(0.25 * m.deg, 7.2 * m.deg, pace * m.deg, (d) => [dx + Math.cos(v) * d, dy + Math.sin(v) * d], 1);
    const real = r === undefined ? null : r / m.deg - 0.32 * pace; // the finger is about a third of a second late
    early = real !== null && real < likely * 0.5;
    if (real !== null && !early && real < likely * 1.8) taps[i] = real;
    else if (tries[i]++ < 1) todo.push(i);
  }
  const o = eye.oval(taps);
  if (o.good > 4) spot = { deg: m.deg, away: m.away, x: dx + o.x * m.deg, y: dy + o.y * m.deg, rx: o.rx * m.deg, ry: o.ry * m.deg, good: o.good };
  else {
    // never call it a measurement when most of it was not measured
    tell();
    const again = await card('', (done) => [
      head('fewH'),
      para('fewP', { n: o.good }),
      actions(
        button('retry', () => done(true), 'big'),
        button('average', () => done(false)),
      ),
    ]);
    if (again) return find();
    spot = usual(m.deg, dx, dy);
  }
}

/** The hole on the screen: middle, half width and height, outline. */
function hole() {
  const x = fix.x + side() * spot.x,
    y = fix.y + spot.y,
    { rx, ry } = spot;
  return { x, y, rx, ry, shape: eye.ring(x, y, rx, ry) };
}

async function result() {
  tell();
  place();
  const h = hole(),
    tight = innerHeight < 560;
  board((c) => {
    c.fillStyle = '#f98a34';
    trace(c, h.shape);
    c.fill();
  });
  const size = { w: number((2 * h.rx) / spot.deg, 1), h: number((2 * h.ry) / spot.deg, 1), d: number(spot.away / ppcm()), n: spot.good };
  const p = card('low', (done) => [
    head(spot.average ? 'averageH' : 'resultH'),
    para(spot.average ? 'resultAvg' : 'resultSize', size),
    para('resultGone'),
    para('resultBig', { m: number(1.7 / (2 * eye.tan(h.ry / spot.deg))) }),
    actions(
      button('toGame', () => done('game'), 'big'),
      button('measure', () => done('again')),
    ),
  ]);
  // the words stand beside the orange shape, on the side with more room, never on top of it
  const before = h.x - h.rx,
    after = innerWidth - h.x - h.rx;
  let right = left && tight;
  if (tight) box.style.width = `${Math.max(250, Math.min(420, Math.abs(h.x - fix.x) - h.rx + fix.x * (left ? 0 : 1) - 34))}px`;
  else if (innerWidth > innerHeight) {
    right = after > before;
    box.style.width = `${Math.min(640, Math.max(before, after) - 48)}px`;
  }
  if (right) Object.assign(box.style, { marginLeft: 'auto', right: '20px' });
  // small screens: leave out what is nice but not needed, before the words touch the cross or the shape
  const extra = [...box.querySelectorAll('p')].slice(1),
    top = Math.max(fix.y + 22, innerWidth > innerHeight ? 0 : h.y + h.ry);
  while (extra.length && (box.scrollHeight > box.clientHeight + 2 || box.querySelector('h2').getBoundingClientRect().top < top)) extra.pop().remove();
  return p;
}
/** Pixels per centimetre, a guess: the browser does not say. Only used to tell how far away the eye is. */
const ppcm = () => (matchMedia('(pointer: coarse)').matches ? (Math.min(innerWidth, innerHeight) < 600 ? 62 : 52) : 44);

// ---------- you against the machine ----------
const KINDS = ['there', 'whole', 'dark'];
/** A square around the hole, as a small picture. */
function cutout(k, g, inside, size) {
  const [c, x] = sheet(size, size),
    q = g.ry * 2.9,
    s = size / (2 * q);
  x.scale(s, s);
  x.translate(q - g.x, q - g.y);
  art.test(x, k, g, inside, [g.x - q, g.y - q, g.x + q, g.y + q]);
  return [c, x, s, q];
}
/** The network gets the same picture with the hole cut out, never what is inside. */
async function guess(k, g, who) {
  const n = 256,
    [c, x, s, q] = cutout(k, g, 'dark', n),
    img = x.getImageData(0, 0, n, n);
  const gap = stencil(n, n, (m) => {
    m.scale(s, s);
    m.translate(q - g.x, q - g.y);
    trace(m, g.shape);
    m.fill();
    m.beginPath();
    m.ellipse(g.x, g.y, g.rx, g.ry, 0, 0, 7);
    m.fill();
  });
  for (let i = 0; i < n * n; i++) if (gap[i]) img.data.set([0, 0, 0, 255], i * 4);
  const out = await paint(img, gap, { near: 2, rough: 14, skin: false }, null, who);
  x.putImageData(new ImageData(out, n, n), 0, 0);
  const far = KINDS.map((kind) => {
    const d = cutout(k, g, kind, n)[1].getImageData(0, 0, n, n).data;
    let sum = 0;
    for (let i = 0; i < n * n; i++) if (gap[i]) for (let j = 0; j < 3; j++) sum += Math.abs(d[i * 4 + j] - out[i * 4 + j]);
    return sum;
  });
  return { canvas: c, pick: KINDS[far.indexOf(Math.min(...far))] };
}
const label = (k, kind) => t(kind === 'dark' ? 'dark' : `q${k + 1}${kind === 'whole' ? 'a' : 'b'}`);
const copy = (c) => {
  const [d, x] = sheet(c.width, c.height);
  x.drawImage(c, 0, 0);
  return d;
};
const tile = (c, ...kids) => make('div', {}, copy(c), ...kids);

async function show(k) {
  stage.classList.remove('pic');
  board();
  place();
  tell(left ? 'coverLeft' : 'coverRight');
  await wait(1900);
  tell();
  stage.classList.add('pic');
  board((c, w, h) => art.test(c, k, hidden(), 'there', [0, 0, w, h]));
  await wait(4000);
  stage.classList.remove('pic');
  board();
}
/** What hides in the hole is smaller than the hole, because nobody sits perfectly still. */
const hidden = () => {
  const h = hole();
  return { ...h, rx: h.rx * 0.82, ry: h.ry * 0.82 };
};

async function game() {
  tell();
  board();
  place();
  const both = [],
    now = visit;
  await card('', (done) => [head('introH', { n: 1 }), para('introP'), actions(button('show', done, 'big'))]);
  for (let k = 0; k < art.TESTS; k++) {
    const g = hidden(),
      net = guess(k, g);
    let mine = null;
    await show(k);
    while (!mine) {
      const order = [...KINDS].sort(() => Math.random() - 0.5);
      const pick = await card('wide', (done) => [
        head('ask'),
        make(
          'div',
          { className: 'three' },
          ...order.map((kind) => make('button', { type: 'button', onclick: () => done(kind) }, cutout(k, g, kind, 256)[0], label(k, kind))),
        ),
        actions(button('showAgain', () => done(''))),
      ]);
      if (!pick) {
        await show(k);
        continue;
      }
      if (
        pick === 'there' &&
        (await card('', (done) => [
          head('q' + (k + 1) + 'b'),
          para('sawIt'),
          actions(
            button('retry', () => done(true), 'big'),
            button('keep', () => done(false)),
          ),
        ]))
      ) {
        await show(k);
        continue;
      }
      mine = pick;
    }
    const other = await net;
    if (now !== visit) throw STOP; // closed while the network was thinking
    const same = other.pick === mine;
    both.push({ mine: cutout(k, g, mine, 160)[0], other: other.canvas, same, fooled: mine === 'whole' });
    await card('wide', (done) => [
      head(same ? 'same' : 'differ'),
      make(
        'div',
        { className: 'three' },
        ...[
          ['was', cutout(k, g, 'there', 256)[0]],
          ['you', cutout(k, g, mine, 256)[0]],
          ['net', other.canvas],
        ].map(([key, c]) => tile(c, make('b', { textContent: t(key) }))),
      ),
      para(same || mine === 'whole' ? (same ? `e${k + 1}` : 'eNet') : mine === 'dark' ? 'eDark' : 'eThere'),
      ...(plain ? [para('net0')] : []),
      actions(button(k < art.TESTS - 1 ? 'next' : 'end', done, 'big')),
    ]);
  }
  return card('wide', (done) => [
    head('endH', { n: both.filter((b) => b.same).length }),
    make(
      'div',
      { className: 'pairs' },
      make('span', { textContent: t('you') }),
      ...both.map((b) => copy(b.mine)),
      make('span', { textContent: t('net') }),
      ...both.map((b) => copy(b.other)),
    ),
    para(both.every((b) => b.fooled) ? 'endP' : 'endQ'),
    actions(
      button('endGo', () => done('eyes'), 'big'),
      button('endAgain', () => done('again')),
    ),
  ]);
}

async function play(toGame) {
  open();
  try {
    for (let step = toGame && spot ? 'game' : 'find'; ;) {
      if (step === 'find') {
        await find();
        step = await result();
        if (step === 'again') step = 'find';
      }
      if (step === 'game') {
        const end = await game();
        if (end === 'again') continue;
        close();
        if (end === 'eyes') $('#eyes').scrollIntoView();
        return;
      }
    }
  } catch (e) {
    if (e !== STOP) {
      close();
      throw e;
    }
  }
}
function turn() {
  left = !left;
  keep.set('eye', left ? 'left' : 'right');
  spot = null;
  speak();
  if (shown) look();
}

// ---------- through other eyes ----------
const MODES = ['real', 'black', 'felt'];
const seen = { place: 'street', stage: 0, mode: 'felt', gaze: [...art.scenes.street.gaze], photo: null };
const done = new Map(); // finished pictures, so that going back is instant
let base = null,
  job = null,
  shown = null;

function ground() {
  if (seen.place === 'photo') return seen.photo;
  const [c, g] = sheet(art.W, art.H);
  art.scenes[seen.place].draw(g);
  return c;
}
/** The outlines of the loss in pixels of this picture: 60 degrees fit into its longer side. */
function loss(w, h, scale = 1) {
  const f = (Math.max(w, h) / 2 / eye.tan(30)) * scale,
    { parts, soft, detail } = eye.lost(seen.stage),
    s = side(),
    a = (v) => f * eye.tan(Math.max(-80, Math.min(80, v)));
  return {
    detail,
    soft: f * eye.tan(soft),
    parts: parts.map((p) => p.map(([x, y]) => [seen.gaze[0] * scale + s * a(x), seen.gaze[1] * scale + a(y)])),
  };
}
const cut = (c, parts) => {
  for (const p of parts) {
    trace(c, p);
    c.fill();
  }
};
const key = () => [seen.place, seen.stage, seen.gaze, left].join();

/** How much of each thing is left: 0 = still there, 1 = gone. */
function gone() {
  const s = 0.25,
    w = art.W * s,
    h = art.H * s,
    l = loss(art.W, art.H, s),
    gap = stencil(w, h, (c) => cut(c, l.parts)),
    { d } = reach(gap, w, h);
  return art.scenes[seen.place].things.map(([name, x, y, a, b]) => {
    let n = 0,
      m = 0;
    for (let v = -3; v <= 3; v++)
      for (let u = -3; u <= 3; u++) {
        if (u * u + v * v > 10) continue;
        const X = Math.round((x + (u * a) / 3.2) * s),
          Y = Math.round((y + (v * b) / 3.2) * s);
        n++;
        if (X >= 0 && Y >= 0 && X < w && Y < h && d[Y * w + X] > l.soft * 0.45) m++;
      }
    return [name, m / n];
  });
}
const list = (names) => {
  const a = names.map((n) => t(n));
  return a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} ${t('and')} ${a.at(-1)}`;
};

function panel() {
  const pick = (id, names, now, set, dress) =>
    $(id).replaceChildren(
      ...names.map((n, i) => {
        const b = make('button', {
          type: 'button',
          onclick: () => {
            set(i);
            panel();
            look();
          },
        });
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', String(i === now));
        b.append(...(dress ? [dress(i)] : []), t(n));
        return b;
      }),
    );
  pick('#views', MODES, MODES.indexOf(seen.mode), (i) => {
    seen.mode = MODES[i];
  });
  pick(
    '#stages',
    ['stage0', 'stage1', 'stage2', 'stage3'],
    seen.stage,
    (i) => {
      seen.stage = i;
      if (seen.mode === 'real') seen.mode = 'felt';
    },
    (i) => {
      const [c, g] = sheet(150, 104),
        f = 75 / eye.tan(30);
      g.fillStyle = '#fff';
      g.fillRect(0, 0, 150, 104);
      g.fillStyle = '#7a1c4b';
      for (const p of eye.lost(i).parts) {
        trace(
          g,
          p.map(([x, y]) => [75 + side() * f * eye.tan(Math.max(-80, Math.min(80, x))), 46 + f * eye.tan(Math.max(-80, Math.min(80, y)))]),
        );
        g.fill();
      }
      g.fillStyle = '#000';
      g.fillRect(72, 45, 7, 2);
      g.fillRect(74.5, 42.5, 2, 7);
      return c;
    },
  );
  const file = $('#file');
  $('#places').replaceChildren(
    ...['street', 'stairs', 'photo'].map((p) => {
      const b = button(p, () => {
        if (p === 'photo') return file.click();
        go(p);
      });
      b.setAttribute('aria-pressed', String(p === seen.place));
      return b;
    }),
    file,
  );
  $('#note').textContent = t(`stageNote${seen.stage}`);
  $('#scene').setAttribute('aria-label', `${t(seen.place)}, ${t(seen.mode)}, ${t(`stage${seen.stage}`)}`);
  if (seen.place === 'photo') $('#missing').textContent = t(seen.stage > 1 ? 'tellsLate' : 'tells');
  else {
    const g = gone(),
      all = g.filter((q) => q[1] > 0.7).map((q) => q[0]),
      some = g.filter((q) => q[1] > 0.3 && q[1] <= 0.7).map((q) => q[0]);
    $('#missing').textContent = [
      all.length && t('missing', { a: list(all) }),
      some.length && t('partly', { a: list(some) }),
      all.length + some.length ? t(seen.stage > 1 ? 'tellsLate' : 'tells') : t('whole'),
    ]
      .filter(Boolean)
      .join(' ');
  }
}
function go(p) {
  seen.place = p;
  if (p !== 'photo') seen.gaze = [...art.scenes[p].gaze];
  base = null;
  panel();
  look();
}

/** Fades from what is on the screen to the next picture. */
let fading = 0;
function turnTo(next) {
  const c = $('#scene'),
    g = c.getContext('2d'),
    n = ++fading;
  if (c.width !== next.width || c.height !== next.height) {
    c.width = next.width;
    c.height = next.height;
    shown = null;
  }
  const old = shown ? copy(c) : null,
    from = performance.now();
  shown = next;
  const step = () => {
    if (n !== fading) return;
    const k = old && !calm.matches ? Math.min(1, (performance.now() - from) / 260) : 1;
    g.globalAlpha = 1;
    if (old) g.drawImage(old, 0, 0);
    g.globalAlpha = k;
    g.drawImage(next, 0, 0);
    g.globalAlpha = 1;
    if (k < 1) requestAnimationFrame(step);
  };
  step();
}
async function look() {
  base ??= ground();
  const w = base.width,
    h = base.height,
    id = key(),
    mode = seen.mode;
  $('#frame').style.setProperty('--ratio', w / h);
  Object.assign($('#gaze').style, { left: `${(seen.gaze[0] / w) * 100}%`, top: `${(seen.gaze[1] / h) * 100}%` });
  if (mode === 'real') return turnTo(base);
  if (mode === 'black') {
    // the poster version: black with a soft edge
    const c = copy(base),
      g = c.getContext('2d');
    g.fillStyle = g.shadowColor = '#000';
    g.shadowBlur = w / 40;
    cut(g, loss(w, h).parts);
    return turnTo(c);
  }
  const c = await painted((c) => {
    if (id === key() && seen.mode === 'felt') turnTo(c);
  });
  if (c && id === key() && seen.mode === 'felt') turnTo(c);
}
/** The picture with its losses painted over by the network. show gets the rough versions on the way. */
async function painted(show) {
  const w = base.width,
    h = base.height,
    id = key(),
    under = base;
  if (done.has(id)) return done.get(id);
  job?.stop();
  $('#busy').hidden = false;
  const z = matchMedia('(pointer: coarse)').matches ? 0.75 : 1,
    [small, sg] = sheet(w * z, h * z),
    l = loss(w, h, z);
  sg.drawImage(under, 0, 0, small.width, small.height);
  const img = sg.getImageData(0, 0, small.width, small.height),
    gap = stencil(small.width, small.height, (c) => cut(c, l.parts));
  const merge = (rgba) => {
    // only the hole is new; everything else stays as sharp as it was
    for (let i = 0; i < gap.length; i++) rgba[i * 4 + 3] = gap[i] * 255;
    const [q, x] = sheet(small.width, small.height),
      c = copy(under);
    x.putImageData(new ImageData(rgba, q.width, q.height), 0, 0);
    c.getContext('2d').drawImage(q, 0, 0, w, h);
    return c;
  };
  const mine = (job = paint(img, gap, { near: 2, rough: 12, soft: l.soft, detail: l.detail }, (rgba) => show?.(merge(rgba)))),
    out = await mine;
  if (job === mine) $('#busy').hidden = true;
  if (!out) return null;
  if (done.size > 7) done.delete(done.keys().next().value);
  done.set(id, merge(out));
  return done.get(id);
}

async function load(file) {
  if (!file) return;
  let img;
  try {
    img = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return;
  }
  const k = Math.min(1, art.W / Math.max(img.width, img.height)),
    [c, g] = sheet(img.width * k, img.height * k);
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, c.width, c.height);
  seen.photo = c;
  seen.gaze = [Math.round(c.width / 2), Math.round(c.height * 0.45)];
  done.clear();
  if (seen.mode === 'real') seen.mode = 'felt';
  if (!seen.stage) seen.stage = 1;
  go('photo');
}
/** Both pictures side by side, to send to somebody. */
async function save() {
  if (!base) return;
  const felt = await painted();
  if (!felt) return;
  const tall = base.height > base.width,
    w = base.width,
    h = base.height,
    bar = 64,
    [c, g] = sheet(w * 2 + 12, h + bar);
  g.fillStyle = '#2a0b1e';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(base, 0, 0);
  g.drawImage(felt, w + 12, 0);
  g.fillStyle = '#fff3c2';
  g.font = `700 ${tall ? 24 : 28}px ${lang === 'vi' ? 'Vietnam' : 'Atkinson'}`;
  g.textBaseline = 'middle';
  g.fillText(t('real'), 18, h + bar / 2);
  g.fillText(`${t('felt')} (${t(`stage${seen.stage}`)})`, w + 30, h + bar / 2);
  c.toBlob((b) => {
    const a = make('a', { href: URL.createObjectURL(b), download: 'nothing-missing.png' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  });
}

// ---------- start ----------
$('#lang').onclick = () => {
  lang = lang === 'en' ? 'vi' : 'en';
  keep.set('lang', lang);
  speak();
};
$('#eye').onclick = turn;
$('#find').onclick = () => play(false);
$('#play').onclick = () => play(true);
$('#shut').onclick = close;
$('#save').onclick = save;
$('#file').onchange = (e) => {
  load(e.target.files[0]);
  e.target.value = '';
};
$('#frame').onclick = (e) => {
  const r = $('#scene').getBoundingClientRect();
  seen.gaze = [Math.round(((e.clientX - r.x) / r.width) * base.width), Math.round(((e.clientY - r.y) / r.height) * base.height)];
  panel();
  look();
};
stage.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('button, .card')) onTap?.();
});
addEventListener('keydown', (e) => {
  if (stage.hidden) return;
  if (e.key === 'Escape') close();
  else if (onTap && (e.code === 'Space' || e.code === 'Enter')) {
    e.preventDefault();
    if (!e.repeat) onTap();
  }
});
let wide = innerWidth;
addEventListener('resize', () => {
  if (innerWidth !== wide) {
    wide = innerWidth;
    hero();
  }
  if (!stage.hidden && !onTap) place();
});
for (let k = 0; k < art.TESTS; k++) {
  const [c, g] = sheet(200, 420),
    h = { x: 100, y: 210, rx: 50, ry: 68 };
  art.test(g, k, h, 'whole', [0, 0, 200, 420]);
  g.globalCompositeOperation = 'destination-out';
  g.beginPath();
  g.ellipse(100, 210, 47, 64, 0, 0, 7);
  g.fill();
  $('#five').append(c);
}
speak();
document.fonts?.ready.then(hero);
/** Two networks, two childhoods, the same pictures. */
async function worlds() {
  const g = { x: 0, y: 0, rx: 50, ry: 68 };
  g.shape = Array.from({ length: 40 }, (_, i) => [g.rx * Math.cos((i * Math.PI) / 20), g.ry * Math.sin((i * Math.PI) / 20)]);
  for (const k of [1, 2]) {
    const [c, x] = cutout(k, g, 'whole', 256);
    x.globalCompositeOperation = 'destination-out';
    x.beginPath();
    x.ellipse(g.x, g.y, g.rx, g.ry, 0, 0, 7);
    x.fill();
    const row = [c, sheet(256, 256)[0], sheet(256, 256)[0]];
    $('#worlds').append(...row);
    (await Promise.all(['brain.bin', 'clouds.bin'].map((w) => guess(k, g, w)))).forEach((r, i) =>
      row[i + 1].getContext('2d').drawImage(r.canvas, 0, 0),
    );
  }
}
const near = new IntersectionObserver(
  (e) => {
    if (e.some((q) => q.isIntersecting)) {
      near.disconnect();
      look();
    }
  },
  { rootMargin: '600px' },
);
near.observe($('#frame'));
const twins = new IntersectionObserver(
  (e) => {
    if (e.some((q) => q.isIntersecting)) {
      twins.disconnect();
      worlds();
    }
  },
  { rootMargin: '300px' },
);
twins.observe($('#worlds'));
