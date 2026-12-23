// Ties it all together: the picture, the controls, the screens.
import * as THREE from 'three';
import { CHAPTERS, FINALE, TOTAL_SKILLS } from './story.js';
import { Run, STEP, autopilot } from './sim.js';
import { Social, COLOURS, mmss } from './social.js';
import { World, PLACE, prepare, samples } from './worlds.js';
import { Runner, Crowd } from './people.js';
import { Monster } from './monster.js';
import { Kit, letters } from './kit.js';
import { Sky } from './sky.js';
import { Lens } from './post.js';
import { mat, breathe, ready, release, setSharpness } from './mats.js';
import { Sound } from './audio.js';

const $ = (s) => document.querySelector(s);
const chapterOf = (ci) => CHAPTERS[ci] || FINALE;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const touch = matchMedia('(pointer: coarse)');

/* What the browser remembers between visits; the game works without it. */
const saved = { best: 0, won: false, seen: false, mute: false, name: '', id: '' };
try { Object.assign(saved, JSON.parse(localStorage.getItem('life-race') || '{}')); } catch { /* private mode */ }
const save = () => { try { localStorage.setItem('life-race', JSON.stringify(saved)); } catch { /* private mode */ } };

const sound = new Sound(saved.mute);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.15, 230);
let gl;
let run;
let world;
let runner;
let monster;
let crowd;
let sky;
let lens;
let mode = 'menu';
let clock = 0;
let slowmo = 1;

/* --------------------------------------------------------- the stage -- */
// How much picture this device can carry: 0 plain, 1 phones, 2 computers. It steps down by itself.
const asked = new URLSearchParams(location.search).get('q');
const guess = () => {
  if (asked) return Math.min(2, Math.max(0, Number(asked)));
  if ((navigator.deviceMemory || 8) < 4) return 0;
  return touch.matches ? 1 : 2;
};
let level = 2;
let shown = -1;
function setPlace(seg, now) {
  shown = seg.ci;
  sky.set(chapterOf(seg.ci).id, now);
  world.enter(seg.ci);
  if (!now) release([seg.ci, seg.ci + 1, seg.ci + 2].flatMap((c) => PLACE[chapterOf(c).id].needs).concat('water_n'));
}

/* Coins and flying bits are drawn in one go each. */
const COINS = 260;
const BITS = 110;
let coins;
let bits;
const bitList = [];
const m4 = new THREE.Matrix4();
const q4 = new THREE.Quaternion();
const e3 = new THREE.Euler();
const one = new THREE.Vector3(1, 1, 1);
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const tone = new THREE.Color();

function burst(at, n, colours, power = 5, size = 0.22) {
  for (let i = 0; i < n; i += 1) {
    if (bitList.length >= BITS) bitList.shift();
    bitList.push({
      x: at.x, y: at.y, z: at.z, s: size * (0.6 + Math.random() * 0.9), t: 0, life: 0.5 + Math.random() * 0.5, r: Math.random() * 6,
      vx: (Math.random() - 0.5) * power * 1.6, vy: Math.random() * power + 1.5, vz: (Math.random() - 0.5) * power * 1.6, c: colours[i % colours.length],
    });
  }
}

function drawBits(dt) {
  let n = 0;
  for (let i = bitList.length - 1; i >= 0; i -= 1) {
    const b = bitList[i];
    b.t += dt;
    if (b.t > b.life) { bitList.splice(i, 1); continue; }
    b.vy -= 15 * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    const s = b.s * 0.24 * (1 - (b.t / b.life) ** 2);
    m4.compose(v1.set(b.x, b.y, b.z), q4.setFromEuler(e3.set(b.r + b.t * 9, b.r, b.t * 7)), v2.set(s, s, s));
    bits.setMatrixAt(n, m4);
    bits.setColorAt(n, tone.set(b.c).multiplyScalar(4));
    n += 1;
  }
  bits.count = n;
  bits.instanceMatrix.needsUpdate = true;
  if (bits.instanceColor) bits.instanceColor.needsUpdate = true;
}

function drawCoins() {
  let n = 0;
  for (let i = run.i; i < Math.min(run.segs.length, run.i + 3); i += 1) {
    const s = run.segs[i];
    const from = i === run.i ? run.d - 3 : 0;
    for (const c of s.coins) {
      if (c.gone || c.d < from || n >= COINS) continue;
      if (!c.at) c.at = new THREE.Vector3(c.x, c.y, -c.d).applyMatrix4(world.groups.get(s.id).matrixWorld);
      m4.compose(c.at, q4.setFromEuler(e3.set(0, clock * 3.4 + c.d * 0.16, 0)), one);
      coins.setMatrixAt(n, m4);
      n += 1;
    }
  }
  coins.count = n;
  coins.instanceMatrix.needsUpdate = true;
}

// A point on the road in the world, `d` may reach back into the piece before.
function onRoad(d, x, y, out) {
  let i = run.i;
  let at = d;
  while (at < 0 && i > 0) { i -= 1; at += run.segs[i].len; }
  return out.set(x, y, -at).applyMatrix4(world.groups.get(run.segs[i].id).matrixWorld);
}

/* ------------------------------------------------------------ screens -- */
const wayFill = $('.wire i');
const wayPlug = $('.way b');
$('.way ol').innerHTML = CHAPTERS.map((c, i) => `<li style="right:${((i + 0.5) / CHAPTERS.length) * 100}%">${c.short}</li>`).join('');
const wayPorts = [...document.querySelectorAll('.way li')];

function show(next) {
  mode = next;
  document.body.dataset.mode = next;
  $('#paused').hidden = next !== 'paused';
  $('#over').hidden = next !== 'over';
  $('#win').hidden = next !== 'win';
  if (next !== 'run') $('#hint').hidden = true;
}

function toast(html, cls = '', ms = 2200) {
  const el = document.createElement('div');
  el.className = cls;
  el.innerHTML = html;
  $('#toast').append(el);
  while ($('#toast').children.length > 1) $('#toast').firstChild.remove();
  setTimeout(() => el.remove(), ms);
}

function announce(ci) {
  const c = chapterOf(ci);
  toast(`${c.years}<b>${c.title}</b>${c.role}`, 'ch', 2800);
}

function sums(el, rows) { el.innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join(''); }

let hudText = '';
function hud() {
  const place = race ? 1 + [...rivals.values()].filter((r) => r.to && (r.to.state === 'win' || r.to.progress > run.progress)).length : 0;
  const s = `${run.score}|${run.skills.length}|${place}|${rivals.size}`;
  if (s !== hudText) {
    hudText = s;
    $('#score').textContent = run.score.toLocaleString('en-US');
    $('#sub').textContent = race ? `מקום ${place} מתוך ${rivals.size + 1}` : `כישורים: ${run.skills.length}`;
  }
  const p = run.progress / CHAPTERS.length;
  wayFill.style.transform = `scaleX(${p})`;
  wayPlug.style.right = `${p * 100}%`;
  const at = Math.min(CHAPTERS.length - 1, Math.floor(run.progress));
  wayPorts.forEach((li, i) => { li.classList.toggle('on', run.progress >= i + 0.02); li.classList.toggle('now', i === at); });
  for (const r of rivals.values()) r.dot.style.right = `${((r.to?.progress || 0) / CHAPTERS.length) * 100}%`;
  $('#ai').hidden = run.ai <= 0;
  if (run.ai > 0) $('#ai i').style.transform = `scaleX(${run.ai / 6.5})`;
}

/* ------------------------------------------------------ what happens -- */
const LOOKS = { school: 'school', army: 'army', college: 'college', matrix: 'matrix', kali: 'kali', next: 'kali' };
const PARTY = ['#ffc21a', '#fff3d6', '#ff7a2a'];
let shake = 0;
let lean = 0;
let ending = 0;
let intro = 0; // 0 facing the camera, 1 running away from it
let gap = 5;
let yaw = 0;
let face = 0;
let setup = {}; // what the present run was made from
let legs = []; // every part of this attempt, for the table of scores
let spare = 0; // time not yet turned into steps
let race = null; // { start, done } while racing friends
let social;
const rivals = new Map();
let bob = 0;

function emit(what, x) {
  if (what === 'segment') {
    const g = world.add(x);
    const id = chapterOf(x.ci).id;
    crowd.place(x, id, g, Math.random, PLACE[id].folk);
    // What the next chapter needs is fetched and made ready while this one is still running.
    if (x.gate) { ready.push(() => { sky.env(id); }); runner.outfit(LOOKS[id]).catch(() => {}); }
    return;
  }
  if (what === 'drop') { crowd.drop(x.id); world.drop(x); return; }
  const here = onRoad(run.d, run.x, run.y + 1, new THREE.Vector3());
  if (what === 'coin') { sound.play('coin', run.combo); if (run.combo % 2) burst(here, 2, ['#ffffff', '#ffc926'], 3, 0.12); return; }
  if (what === 'skill') { x.mesh.visible = false; sound.play('skill'); burst(here, 16, PARTY, 6); toast(`כישור חדש: <bdi>${x.text}</bdi>`); return; }
  if (what === 'ai') { x.mesh.visible = false; sound.play('ai'); burst(here, 24, ['#ffc926', '#ffffff'], 8); return; }
  if (what === 'stumble' || what === 'smash') {
    x.mesh.visible = false;
    burst(here, 22, PARTY, 7, 0.3);
    sound.play(what);
    shake = what === 'stumble' ? 0.55 : 0.2;
    if (what === 'stumble') { navigator.vibrate?.(60); toast('הכבלים מתקרבים!', '', 1500); }
    return;
  }
  if (what === 'chapter') {
    runner.dress(LOOKS[chapterOf(x).id]);
    burst(here, 34, PARTY, 8);
    sound.where = chapterOf(x).id;
    sound.play('chapter');
    if (CHAPTERS[x]) announce(x);
    return;
  }
  if (what === 'lane') lean = x;
  if (what === 'turn') { world.work(0, run.seg.id); lean = x * 1.5; if (run.seg.ci !== shown) setPlace(run.seg); }
  if (what === 'caught' || what === 'wall' || what === 'fell') {
    ending = 0.001;
    sound.stop();
    sound.play('caught');
    shake = 0.7;
    navigator.vibrate?.([80, 40, 120]);
    if (x?.mesh) { x.mesh.visible = false; burst(here, 26, PARTY, 7, 0.3); }
    return;
  }
  if (what === 'win') { ending = 0.001; sound.stop(); sound.play('win'); burst(here, 60, PARTY, 11, 0.26); return; }
  sound.play(what);
}

function fresh(opts) {
  crowd.spots.forEach((m) => { m.busy = null; m.root.removeFromParent(); });
  crowd.spots = [];
  world.clear();
  bitList.length = 0;
  run = null;
  const queued = [];
  setup = { seed: Math.floor(Math.random() * 1e9), ...opts };
  const next = new Run({ ...setup, emit: (w, x) => { if (run) emit(w, x); else queued.push([w, x]); } });
  run = next;
  queued.forEach(([w, x]) => emit(w, x));
  world.work(0, 1e9);
  setPlace(run.seg, true);
  runner.dress(LOOKS[chapterOf(run.ci).id]);
  yaw = 0; face = 0; ending = 0; shake = 0; lean = 0; slowmo = 1; bob = 0;
  gap = 5;
  world.openDoor(0);
}

function begin(opts = {}, swing = true) {
  sound.wake();
  const at = opts.from ?? 0;
  if (!opts.carry) legs = [];
  spare = 0;
  if (mode !== 'menu' || opts.endless || race || run.track.tutorial !== !saved.seen) fresh({ from: at, endless: !!opts.endless, tutorial: !race && !saved.seen && at === 0 && !opts.endless, carry: opts.carry, ...(race ? { seed: opts.seed } : {}) });
  intro = swing && !calm.matches ? 0 : 1;
  show('run');
  sound.where = chapterOf(at).id;
  sound.start();
  announce(run.ci);
  last = performance.now();
  wake();
}

function finish() {
  if (race) { raced(); return; }
  legs.push({ seed: setup.seed, tutorial: !!setup.tutorial, steps: run.n, log: run.log });
  const story = run.endless ? null : legs;
  saved.best = Math.max(saved.best, run.score);
  const lines = [['ניקוד', run.score.toLocaleString('en-US')], ['כישורים', run.endless ? '∞' : `${run.skills.length}/${TOTAL_SKILLS}`], ['זמן', mmss(run.time)]];
  if (run.state === 'win') {
    saved.won = true;
    save();
    sums($('#win .sums'), lines);
    social.offer('#win', story);
    show('win');
    $('#win .acts .big').focus({ preventScroll: true });
    return;
  }
  save();
  const c = chapterOf(run.ci);
  $('#o-t').textContent = { caught: 'הכבלים תפסו אותי.', fell: 'נפלתי בין הכיסאות.', wall: 'פספסתי את הפנייה.' }[run.state];
  $('#o-p').textContent = run.endless ? `${Math.round(run.dist).toLocaleString('en-US')} מטר של ריצה.` : `הגעתם איתי עד ${c.title}.`;
  if (run.endless) lines.splice(1, 1);
  sums($('#over .sums'), lines);
  social.offer('#over', story);
  $('#again').textContent = run.endless ? 'עוד ריצה' : run.ci > 0 ? 'ממשיכים מאותה תחנה' : 'קמים וממשיכים';
  show('over');
  $('#again').focus({ preventScroll: true });
}

/* ------------------------------------------------- first-time coaching -- */
const HINTS = {
  jump: [0, 'החליקו למעלה וקפצו', 'חץ למעלה: קפיצה'],
  slide: [180, 'החליקו למטה והתכופפו', 'חץ למטה: להתכופף'],
  left: [-90, 'החליקו שמאלה', 'חץ שמאלה'],
  right: [90, 'החליקו ימינה', 'חץ ימינה'],
};
function coach() {
  let what = null;
  let press = false;
  if (run.track.tutorial && run.seg.id === 0) {
    const p = run.seg.path.find((q) => q.teach && q.d > run.d - 0.4);
    const far = p ? p.d - run.d : 99;
    if (p && far < 17) {
      const ok = { jump: run.y > 0.05, slide: run.slide > 0, side: run.lane === p.lane }[p.teach];
      if (!ok) { what = p.teach === 'side' ? (p.lane < run.lane ? 'left' : 'right') : p.teach; press = far < (p.teach === 'side' ? 9 : 5); }
    } else if (run.turnZone && !run.wantTurn) { what = run.seg.turn === -1 ? 'left' : 'right'; press = run.d > run.seg.len - 8; }
    if (run.d > run.seg.len - 1 && !saved.seen) { saved.seen = true; save(); }
  }
  slowmo += ((press ? 0.16 : what ? 0.8 : 1) - slowmo) * 0.25;
  const el = $('#hint');
  if (!what) { el.hidden = true; el.dataset.w = ''; return; }
  if (el.dataset.w !== what) {
    el.dataset.w = what;
    el.style.setProperty('--r', `${HINTS[what][0]}deg`);
    el.querySelector('p').textContent = HINTS[what][touch.matches ? 1 : 2];
  }
  el.hidden = false;
}

/* ------------------------------------------------------ racing friends -- */
const RIVAL_LOOKS = ['kali', 'college', 'army', 'matrix'];
function setRivals(list) {
  for (const [i, r] of rivals) if (!list.some((p) => p.i === i && p.name === r.name)) { scene.remove(r.runner.root, r.ring, r.tag); r.dot.remove(); r.tag.material.map.dispose(); r.tag.material.dispose(); rivals.delete(i); }
  for (const p of list) {
    if (rivals.has(p.i)) continue;
    const mate = new Runner();
    mate.root.scale.setScalar(1.08);
    mate.root.visible = false;
    mate.dress(RIVAL_LOOKS[p.i]);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.56, 36), new THREE.MeshBasicMaterial({ color: new THREE.Color(COLOURS[p.i]).multiplyScalar(1.6), transparent: true, opacity: 0.9, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.renderOrder = 4;
    ring.visible = false;
    const map = letters([p.name], { w: 420, h: 110, bg: '#141517', fg: COLOURS[p.i], sizes: [74], radius: 34, border: 7, edge: COLOURS[p.i], stretch: false });
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false }));
    tag.scale.set(1.3, 0.34, 1);
    tag.renderOrder = 5;
    tag.visible = false;
    scene.add(mate.root, ring, tag);
    const dot = document.createElement('u');
    dot.style.background = COLOURS[p.i];
    $('.way').append(dot);
    rivals.set(p.i, { name: p.name, runner: mate, ring, tag, dot, to: null, age: 0, d: 0, x: 0, y: 0, seg: -1, face: 0 });
  }
}

function drawRivals(dt) {
  for (const r of rivals.values()) {
    const s = r.to;
    const seg = s && run.segs.find((q) => q.id === s.seg);
    const g = seg && world.groups.get(seg.id);
    const seen = !!g && !!race;
    r.runner.root.visible = seen;
    r.ring.visible = seen && s.state !== 'fell';
    r.tag.visible = seen;
    if (!seen) { r.seg = -1; continue; }
    // Between messages he keeps running at the speed he last had.
    r.age += dt;
    const ahead = s.d + (s.state === 'run' ? s.speed * Math.min(r.age, 0.35) : 0);
    if (r.seg !== s.seg) { r.seg = s.seg; r.d = ahead; r.x = s.x; r.y = s.y; }
    const k = Math.min(1, dt * 12);
    r.d += s.speed * dt * (s.state === 'run' && r.age < 0.35 ? 1 : 0);
    r.d += (ahead - r.d) * k;
    r.x += (s.x - r.x) * k;
    r.y += (s.y - r.y) * Math.min(1, dt * 16);
    v2.set(r.x, 0, -r.d).applyMatrix4(g.matrixWorld);
    r.face += shortest(r.face, (seg.heading * Math.PI) / 2) * Math.min(1, dt * 12);
    r.runner.root.position.set(v2.x, s.state === 'fell' ? -3 : r.y, v2.z);
    r.runner.root.rotation.y = r.face;
    r.runner.animate(dt, { speed: s.speed, y: r.y, vy: s.vy, slide: s.slide ? 0.5 : 0, lean: 0, state: s.state, hurt: 0, menu: !race || performance.now() < race.start, t: clock });
    r.ring.position.set(v2.x, 0.03, v2.z);
    r.tag.position.set(v2.x, r.y + 2.45, v2.z);
  }
}

let ticks = 0;
let told = 0;
// Three, two, one. True once everybody may run.
function counted() {
  const left = (race.start - performance.now()) / 1000;
  const n = Math.ceil(left);
  if (n !== ticks) {
    ticks = n;
    const box = $('#count');
    if (n > 3 || n < 0) box.hidden = true;
    else {
      box.hidden = false;
      const s = document.createElement('span');
      s.textContent = n > 0 ? n : 'רוצו!';
      box.replaceChildren(s);
      sound.play(n > 0 ? 'lane' : 'chapter');
      if (n === 0) sound.start();
    }
  }
  return left <= 0;
}

const game = {
  saved,
  save,
  rivals: setRivals,
  moves(m) { for (const [i, s] of Object.entries(m)) { const r = rivals.get(Number(i)); if (r) { r.to = s; r.age = 0; } } },
  finished: () => !race || race.done,
  halt() { if (race && !race.done) { race.done = true; sound.stop(); show('raced'); } },
  race(seed) {
    race = { start: performance.now() + 3600, done: false };
    ticks = 9;
    for (const r of rivals.values()) { r.to = null; r.seg = -1; }
    begin({ seed }, false);
    sound.stop();
    // Everyone starts in a lane of their own, the fourth a step behind.
    const { me } = social.room;
    run.lane = [0, -1, 1, 0][me];
    run.x = run.lane * 2.3;
    if (me === 3) run.d = 0.4;
  },
  leave() {
    setRivals([]);
    if (!race) return;
    race = null;
    $('#count').hidden = true;
    sound.stop();
    show('menu');
    fresh({ from: 0, tutorial: !saved.seen });
    intro = 0;
    last = performance.now();
    wake();
  },
};

function raced() {
  race.done = true;
  show('raced');
  social.room?.end((performance.now() - race.start) / 1000);
  social.show();
}

/* --------------------------------------------------------- one frame -- */
const forward = (a, out) => out.set(-Math.sin(a), 0, -Math.cos(a));
const shortest = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
const smooth = (t) => t * t * (3 - 2 * t);
const camAt = new THREE.Vector3();
const lookAt = new THREE.Vector3();
let camShift = 0;
let W = 1;
let H = 1;

function tick(dt) {
  clock += dt;
  if (mode === 'run' && !ending) {
    if (intro < 1) intro = Math.min(1, intro + dt / 1.35);
    coach();
    if (!race || counted()) {
      spare += dt * slowmo;
      for (; spare >= STEP; spare -= STEP) run.step(STEP);
    }
    if (api.still) world.work(0, 1e9);
    if (api.auto) autopilot(run, { slip: api.slip || 0 });
    hud();
  }
  if (ending) {
    ending += dt;
    if (mode === 'run' && race && run.state !== 'win') { if (ending > 2.1) { run.revive(); ending = 0; spare = 0; sound.start(); } } else if (mode === 'run' && ending > (run.state === 'win' ? 0.75 : 1.25)) finish();
  }
  if (race && social.room && performance.now() - told > 95) { told = performance.now(); social.room.at(run); }
  const down = ending > 0;
  const heading = (run.seg.heading * Math.PI) / 2;
  yaw += shortest(yaw, heading) * Math.min(1, dt * 7.5);
  face += shortest(face, heading) * Math.min(1, dt * 15);

  // Runner. The bit of time that is not a whole step yet is added here, so he glides instead of ticking.
  const more = run.state === 'run' && !ending && mode === 'run' ? spare : 0;
  let y = run.y > 0 ? Math.max(0, run.y + run.vy * more) : run.y;
  if (run.state === 'fell') y -= Math.min(ending * ending * 22 + ending * 3, 14);
  const d = run.state === 'win' ? run.d + Math.min(2.2, ending * 7) : run.d + run.speed * more;
  onRoad(d, run.x + run.vx * more, 0, v1);
  runner.root.position.set(v1.x, y, v1.z);
  runner.root.rotation.y = face;
  lean *= Math.exp(-dt * 5);
  runner.animate(dt * (mode === 'run' ? slowmo : 1), { speed: mode === 'menu' ? 0 : down && run.state !== 'win' ? 0 : run.speed, y: run.y, vy: run.vy, slide: run.slide, lean, state: run.state, hurt: down ? 0 : run.hurt, menu: mode === 'menu', t: clock });
  foot.position.set(v1.x, 0.016, v1.z);
  foot.scale.setScalar(Math.max(0.3, 1 - run.y * 0.22) * (run.slide > 0 ? 1.5 : 1));
  foot.visible = run.state !== 'fell';

  drawRivals(dt);

  // Monster: right behind after a stumble, out of sight the rest of the time
  const want = mode === 'menu' ? 4.4 : down ? (run.state === 'win' || run.state === 'fell' ? 14 : 0.7) : run.near > 0 ? 2.1 : 13;
  gap += (want - gap) * Math.min(1, dt * (down ? 6 : want < gap ? 4 : 1.1));
  const small = 1.12 - 0.6 * smooth(intro) * (mode === 'menu' ? 0 : 1);
  const side = mode === 'menu' ? 1.75 : down ? run.x : run.x * 0.75 + Math.sin(clock * 1.7) * 1.5;
  monster.root.scale.setScalar(small);
  onRoad(run.d - gap, side, 1.4 * small, v2);
  monster.root.position.copy(v2);
  monster.root.position.y += Math.abs(Math.sin(clock * 6)) * 0.22 + (down && gap < 3 ? 0.5 : 0);
  monster.root.rotation.y = face;
  monster.root.visible = gap < 11.5;
  monster.shadow.position.set(v2.x, 0.018, v2.z);
  monster.shadow.scale.setScalar(small);
  monster.shadow.visible = monster.root.visible;
  if (monster.root.visible) monster.animate(clock, dt, down ? 1 : run.near > 0 && mode === 'run' ? 0.55 : 0.1);

  // Things that float or open
  for (let i = run.i; i < Math.min(run.segs.length, run.i + 2); i += 1) {
    for (const it of run.segs[i].items) if (it.mesh) {
      it.mesh.position.y = it.y + Math.sin(clock * 3 + it.d) * 0.12;
      it.mesh.scale.setScalar(1 + Math.sin(clock * 5) * 0.04);
    }
  }
  if (run.seg.last) world.openDoor(smooth(Math.min(1, Math.max(0, (run.d - run.seg.len + 34) / 20))));
  if (run.ai > 0 && Math.random() < 0.6) burst(v1.set(runner.root.position.x, run.y + 0.8, runner.root.position.z), 1, ['#ffc926', '#ffffff'], 2.5, 0.2);

  crowd.step(dt, runner.root.position);
  drawCoins();
  drawBits(dt);

  // Camera
  const k = smooth(intro);
  const tall = Math.min(1, Math.max(0, (1.3 - W / H) / 0.84));
  const back = 5.5 + tall * 1.7;
  const up = 3.25 + tall * 1.35;
  const menuBack = 3.9 + tall * 1.5;
  const a = yaw + Math.PI * (1 - k);
  forward(a, v2);
  const reach = menuBack + (back - menuBack) * k + (down ? Math.min(1.5, ending) : 0);
  camShift += (-run.x * 0.38 - camShift) * Math.min(1, dt * 9);
  const px = runner.root.position.x;
  const pz = runner.root.position.z;
  bob += (Math.min(run.y, 3) * 0.3 - bob) * Math.min(1, dt * 8);
  camAt.set(px - v2.x * reach, 1.5 + (up - 1.5) * k + bob, pz - v2.z * reach);
  forward(yaw, v2);
  lookAt.set(px + v2.x * 7.5 * k, 1.12 + 0.18 * k + bob * 0.6, pz + v2.z * 7.5 * k);
  // Sideways, the camera follows only part of the way, so lane changes read clearly.
  const rx = Math.cos(yaw) * camShift * k;
  const rz = -Math.sin(yaw) * camShift * k;
  camAt.x += rx; camAt.z += rz; lookAt.x += rx; lookAt.z += rz;
  if (shake > 0.01 && !calm.matches) { camAt.x += (Math.random() - 0.5) * shake * 0.6; camAt.y += (Math.random() - 0.5) * shake * 0.6; }
  shake *= Math.exp(-dt * 6);
  camera.position.copy(camAt);
  camera.lookAt(lookAt);
  camera.fov = 52 + tall * 15 + (k * Math.max(0, run.speed - 12)) * 0.45 + (run.ai > 0 ? 5 : 0);
  // On the start screen the scene steps aside for the title.
  if (k < 1) camera.setViewOffset(W, H, W * 0.21 * (1 - k) * (1 - tall), -H * (0.13 + 0.08 * Math.min(1, Math.max(0, (820 - H) / 250))) * (1 - k) * tall, W, H); else if (camera.view) camera.clearViewOffset();
  camera.updateProjectionMatrix();
  world.follow(px, pz, clock);
  sky.step(dt, yaw);
  forward(yaw, v2);
  sky.follow(px, pz, v2.x * k, v2.z * k);
  sky.dome.position.copy(camera.position);
  if (lens) {
    const f = lens.out.uniforms;
    rush += ((mode === 'run' && !down && !calm.matches ? Math.max(0, run.speed - 14) * 0.022 + (run.ai > 0 ? 0.7 : 0) : 0) - rush) * Math.min(1, dt * 4);
    f.rush.value = rush;
    f.time.value = clock % 7;
    f.flash.value = Math.max(0, f.flash.value - dt * 1.8);
  }
}
let rush = 0;
let foot;

// One picture on screen, and one small piece of preparation for what comes next.
function draw() {
  if (lens) lens.render(scene, camera); else gl.render(scene, camera);
}
function prep() {
  const job = ready.shift();
  if (!job) return false;
  const t = job();
  if (t?.isTexture) gl.initTexture(t);
  return true;
}

/* ---------------------------------------------------------- the loop -- */
let raf = 0;
let last = 0;
let slow = 0;
let ratio = 1;
function loop(now) {
  raf = 0;
  if (mode === 'paused' || mode === 'win' || document.hidden) return;
  const took = Math.min(250, now - last || 16);
  const dt = Math.min(0.05, took / 1000);
  last = now;
  tick(dt);
  draw();
  // One upload or a few milliseconds of building, never both.
  if (!prep()) world.work(level === 2 ? 4 : 3);
  // Slower devices get a lighter picture instead of a stutter.
  pace(took);
  wake();
}
function wake() { if (!raf && !api.still) raf = requestAnimationFrame(loop); }

// Some browsers draw 30 pictures a second by choice, to save power. Only what is slower than that counts as slow.
let beat = 16.7;
function pulse() {
  const t = [];
  let before = 0;
  const f = (now) => {
    if (before) t.push(now - before);
    before = now;
    if (t.length < 50) { requestAnimationFrame(f); return; }
    t.sort((a, b) => a - b);
    beat = Math.min(34, Math.max(6, t[12]));
  };
  requestAnimationFrame(f);
}

// Steps down one at a time: fewer pixels, no glow, fewer still. A step that does not help is taken back.
const STEPS_DOWN = [[1, false], [0.84, false], [0.84, true], [0.7, true], [0.58, true]];
let rung = 0;
let mean = 16;
let trial = null;
let settled = false;
function setRung(n) {
  rung = n;
  const [s, lite] = STEPS_DOWN[n];
  scale = s;
  if (lens && !!lens.lite !== lite) lens.simple(lite);
  size();
}
function pace(ms) {
  mean += (ms - mean) * 0.05;
  if (settled) return;
  if (trial) {
    trial.n += 1;
    if (trial.n < 75) return;
    const { mean: was, from, last: end } = trial;
    trial = null;
    if (mean > was * (end ? 0.85 : 0.94)) {
      // Not the picture's fault, or a step too small to tell: one try all the way down settles it.
      if (end) { setRung(from); settled = true; } else { trial = { mean: was, from, last: true, n: 0 }; setRung(STEPS_DOWN.length - 1); }
      return;
    }
    if (end) { settled = true; return; }
  }
  slow = ms > Math.max(21, beat * 1.3) ? slow + 1 : Math.max(0, slow - 0.6);
  if (slow > 36 && rung < STEPS_DOWN.length - 1) { slow = 0; trial = { mean, from: rung, n: 0 }; setRung(rung + 1); }
}
let scale = 1;
function size() {
  W = innerWidth;
  H = innerHeight;
  // A cap on the number of pixels, so a huge screen does not cost more than it gives.
  const most = [0.75e6, 1.35e6, 2.7e6][level];
  ratio = Math.min(devicePixelRatio || 1, 2, Math.sqrt(most / (W * H))) * scale;
  gl.setPixelRatio(ratio);
  gl.setSize(W, H, false);
  lens?.size(Math.round(W * ratio), Math.round(H * ratio));
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
}

/* --------------------------------------------------------- controls -- */
const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'jump', KeyW: 'jump', Space: 'jump', ArrowDown: 'slide', KeyS: 'slide' };
addEventListener('keydown', (e) => {
  if (e.target.matches?.('input')) return;
  if (e.code === 'KeyM') { $('#mute').click(); return; }
  if ((e.code === 'Escape' || e.code === 'KeyP') && (mode === 'run' || mode === 'paused')) { if (mode === 'run') pause(); else resume(); return; }
  if (mode !== 'run' || !KEYS[e.code] || (race && performance.now() < race.start)) return;
  e.preventDefault();
  if (!e.repeat) run.input(KEYS[e.code]);
});

let from = null;
const view = $('#view');
view.addEventListener('pointerdown', (e) => { from = { x: e.clientX, y: e.clientY, id: e.pointerId, last: '' }; view.setPointerCapture?.(e.pointerId); });
view.addEventListener('pointermove', (e) => {
  if (!from || e.pointerId !== from.id || mode !== 'run') return;
  const dx = e.clientX - from.x;
  const dy = e.clientY - from.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < (from.last ? 42 : 22)) return;
  const what = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'jump' : 'slide';
  from.x = e.clientX;
  from.y = e.clientY;
  // One finger can chain moves, as long as each goes a new way.
  if (what === from.last) return;
  from.last = what;
  if (!race || performance.now() > race.start) run.input(what);
});
const lift = () => { from = null; };
view.addEventListener('pointerup', lift);
view.addEventListener('pointercancel', lift);
addEventListener('contextmenu', (e) => { if (e.target === view) e.preventDefault(); });

function pause() { if (mode !== 'run' || (ending && !race)) return; show('paused'); $('#paused .restart').textContent = race ? 'יציאה מהמרוץ' : 'מההתחלה'; sound.stop(); $('#resume').focus({ preventScroll: true }); }
function resume() { if (mode !== 'paused') return; show('run'); sound.wake(); if (!race || performance.now() > race.start) sound.start(); last = performance.now(); wake(); }

$('#pause').addEventListener('click', pause);
$('#resume').addEventListener('click', resume);
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); sound.stop(); } else { last = performance.now(); if (mode === 'run') sound.start(); wake(); } });
const muteLook = () => $('#mute').setAttribute('aria-pressed', String(saved.mute));
$('#mute').addEventListener('click', () => { saved.mute = !saved.mute; sound.setMuted(saved.mute); muteLook(); save(); $('#mute').blur(); });
$('#play').addEventListener('click', () => begin());
$('#endless').addEventListener('click', () => begin({ endless: true }));
$('#more').addEventListener('click', () => begin({ endless: true }, false));
$('#again').addEventListener('click', () => (run.endless ? begin({ endless: true }, false) : begin(run.again(), false)));
document.querySelectorAll('.restart').forEach((b) => b.addEventListener('click', () => { if (race) social.leave(); else begin({}, false); }));
$('#share').addEventListener('click', async (e) => {
  const text = `סיימתי את מירוץ החיים של אמיר שאול עם ${run.score.toLocaleString('en-US')} נקודות. תעקפו אותי?`;
  const url = 'https://www.amirshaul.online/game';
  try {
    if (navigator.share) await navigator.share({ title: 'מירוץ החיים שלי', text, url });
    else { await navigator.clipboard.writeText(`${text} ${url}`); e.target.textContent = 'הקישור הועתק'; }
  } catch { /* closed without sharing */ }
});

/* ------------------------------------------------------------- start -- */
const api = { auto: false, still: import.meta.env.DEV && location.hash.includes('still') };

// The road tests itself with a tiny copy of every material, so nothing stalls mid-run.
function rehearse() {
  const s = new THREE.Scene();
  const g = new Kit();
  const all = [...new Set(Object.values(PLACE).flatMap((p) => p.needs)), 'gloss', 'chrome', 'rubber', 'glass', 'sign', 'glow', 'shade', 'mark'];
  all.forEach((n) => g.box(n, 0, 0, 0, 0.1, 0.1, 0.1));
  [...g.meshes(), ...samples()].forEach((m) => s.add(m));
  gl.setRenderTarget(lens ? lens.main : null);
  const done = gl.compileAsync(s, camera, scene).catch(() => {});
  const main = gl.compileAsync(scene, camera).catch(() => {});
  gl.setRenderTarget(null);
  return Promise.all([done, main]).then(() => g.parts.clear());
}

async function boot() {
  pulse();
  level = guess();
  try {
    gl = new THREE.WebGLRenderer({ canvas: view, antialias: level === 0, powerPreference: 'high-performance', stencil: false });
  } catch {
    $('#menu').hidden = true;
    $('#hud').hidden = true;
    $('#sorry').hidden = false;
    return;
  }
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFShadowMap;
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  setSharpness(Math.min(gl.capabilities.getMaxAnisotropy(), [2, 4, 8][level]), level);
  if (level > 0) lens = new Lens(gl, level === 2 ? 4 : 2);
  const button = $('#play');
  let part = 0;
  const step = (p) => p.then((v) => { part += 1; button.textContent = `טוען… ${Math.min(99, Math.round((part / 6) * 100))}%`; return v; });
  // Textures arrive while the menu is still blank: hand them to the graphics chip right away.
  const pump = setInterval(() => { while (prep()); }, 30);

  world = new World(scene, { mirror: level > 0 });
  sky = new Sky(gl, scene, { shadow: [1024, 1536, 2048][level] });
  runner = new Runner();
  runner.root.scale.setScalar(1.08);
  monster = new Monster();
  crowd = new Crowd(scene, [0, 3, 5][level]);
  const c = new Kit();
  c.cyl('chrome', 0, 0, 0, 0.22, 0.05, { rx: Math.PI / 2, c: '#ffb52e', n: 24 });
  c.shape('chrome', new THREE.TorusGeometry(0.22, 0.037, 8, 26), 0, 0, 0, { c: '#ffc34a' });
  c.box('chrome', 0, 0.016, 0, 0.165, 0.14, 0.085, { c: '#ffd675', b: 0.02 });
  c.box('chrome', 0, -0.075, 0, 0.08, 0.065, 0.085, { c: '#ffd675', b: 0.015 });
  coins = new THREE.InstancedMesh(c.geometry('chrome'), breathe(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.24, emissive: '#6b3d00', emissiveIntensity: 0.55 })), COINS);
  bits = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.6, 1), breathe(new THREE.MeshBasicMaterial()), BITS);
  coins.frustumCulled = false;
  coins.castShadow = level > 0;
  bits.frustumCulled = false;
  foot = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.25), mat('shade'));
  foot.rotation.x = -Math.PI / 2;
  foot.renderOrder = 3;
  monster.shadow.renderOrder = 3;
  scene.add(runner.root, foot, monster.root, monster.shadow, coins, bits);
  size();
  addEventListener('resize', () => { size(); if (mode === 'paused' || mode === 'win' || mode === 'over') draw(); });
  view.addEventListener('webglcontextlost', (e) => { e.preventDefault(); pause(); });
  view.addEventListener('webglcontextrestored', () => { size(); wake(); });
  muteLook();

  const [a, b] = await Promise.allSettled([
    step(prepare(0)), step(runner.outfit('school')),
    step(Promise.race([Promise.all([document.fonts.load('900 80px NSH', 'אב'), document.fonts.load('900 80px NSH', 'AI')]), new Promise((ok) => { setTimeout(ok, 2500); })])),
  ]);
  if (a.status === 'rejected' || b.status === 'rejected') {
    clearInterval(pump);
    button.disabled = false;
    button.textContent = 'הטעינה נכשלה. לנסות שוב';
    button.addEventListener('click', () => location.reload(), { once: true, capture: true });
    return;
  }
  fresh({ from: 0, tutorial: !saved.seen });
  await runner.dress('school');
  tick(0.016);
  await step(Promise.race([rehearse(), new Promise((ok) => { setTimeout(ok, 6000); })]));
  clearInterval(pump);
  while (prep());
  if (saved.best) { $('#best').hidden = false; $('#best').textContent = `השיא שלכם: ${saved.best.toLocaleString('en-US')}`; }
  $('#endless').hidden = !saved.won;
  social = new Social(game);
  $('#friends').disabled = false;
  button.disabled = false;
  button.textContent = 'מתחילים לרוץ';
  if (import.meta.env.DEV) window.__game = Object.defineProperties(Object.assign(api, { tick, begin, fresh, show: draw, prep, info: () => gl.info, pace: () => ({ beat, mean, rung, settled, scale, ratio }), sound, social, rivals, camera, scene, runner, crowd, world, sky, THREE }), { run: { get: () => run }, mode: { get: () => mode }, lens: { get: () => lens } });
  last = performance.now();
  tick(0.016);
  draw();
  document.body.classList.add('ready');
  if (social.code) social.openRoom();
  wake();
}
boot();
