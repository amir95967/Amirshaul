// Ties it all together: the picture, the controls, the screens.
import * as THREE from 'three';
import { CHAPTERS, FINALE, TOTAL_SKILLS } from './story.js';
import { Run, autopilot } from './sim.js';
import { World, FLOOR } from './worlds.js';
import { Runner, Monster, coinGeometry } from './cast.js';
import { paint } from './build.js';
import { Sound } from './audio.js';

const $ = (s) => document.querySelector(s);
const chapterOf = (ci) => CHAPTERS[ci] || FINALE;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const touch = matchMedia('(pointer: coarse)');

/* What the browser remembers between visits; the game works without it. */
const saved = { best: 0, won: false, seen: false, mute: false };
try { Object.assign(saved, JSON.parse(localStorage.getItem('life-race') || '{}')); } catch { /* private mode */ }
const save = () => { try { localStorage.setItem('life-race', JSON.stringify(saved)); } catch { /* private mode */ } };

const sound = new Sound(saved.mute);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 190);
let gl;
let run;
let world;
let runner;
let monster;
let mode = 'menu';
let clock = 0;
let slowmo = 1;

/* --------------------------------------------------------- the stage -- */
const sky = new THREE.Color(CHAPTERS[0].sky);
const floorColour = new THREE.Color(CHAPTERS[0].ground);
const skyTo = sky.clone();
const floorTo = floorColour.clone();
scene.background = sky;
scene.fog = new THREE.Fog(sky, 40, 128);
scene.fog.color = sky;
const floor = new THREE.Mesh(new THREE.PlaneGeometry(500, 500), new THREE.MeshBasicMaterial());
floor.material.color = floorColour;
floor.rotation.x = -Math.PI / 2;
floor.position.y = FLOOR;
scene.add(floor);

function setSky(ci, now) {
  const c = chapterOf(ci);
  skyTo.set(c.sky);
  floorTo.set(c.ground);
  if (now) { sky.copy(skyTo); floorColour.copy(floorTo); }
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
    const s = b.s * (1 - (b.t / b.life) ** 3);
    m4.compose(v1.set(b.x, b.y, b.z), q4.setFromEuler(e3.set(b.r + b.t * 9, b.r, b.t * 7)), v2.set(s, s, s));
    bits.setMatrixAt(n, m4);
    bits.setColorAt(n, tone.set(b.c));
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

const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

function sums(el, rows) { el.innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join(''); }

let hudText = '';
function hud() {
  const s = `${run.score}|${run.skills.length}`;
  if (s !== hudText) {
    hudText = s;
    $('#score').textContent = run.score.toLocaleString('en-US');
    $('#skills').textContent = run.skills.length;
  }
  const p = run.progress / CHAPTERS.length;
  wayFill.style.transform = `scaleX(${p})`;
  wayPlug.style.right = `${p * 100}%`;
  const at = Math.min(CHAPTERS.length - 1, Math.floor(run.progress));
  wayPorts.forEach((li, i) => { li.classList.toggle('on', run.progress >= i + 0.02); li.classList.toggle('now', i === at); });
  $('#ai').hidden = run.ai <= 0;
  if (run.ai > 0) $('#ai i').style.transform = `scaleX(${run.ai / 6.5})`;
}

/* ------------------------------------------------------ what happens -- */
const PARTY = ['#ffc926', '#ffffff', '#e4442e', '#151515'];
let shake = 0;
let lean = 0;
let ending = 0;
let intro = 0; // 0 facing the camera, 1 running away from it
let gap = 5;
let yaw = 0;
let face = 0;
let carry = null;
let bob = 0;

function emit(what, x) {
  if (what === 'segment') { world.add(x); return; }
  if (what === 'drop') { world.drop(x); return; }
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
    setSky(x);
    runner.dress(chapterOf(x));
    burst(here, 34, PARTY, 8);
    sound.where = chapterOf(x).id;
    sound.play('chapter');
    if (CHAPTERS[x]) announce(x);
    return;
  }
  if (what === 'lane') lean = x;
  if (what === 'turn') lean = x * 1.5;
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
  world.clear();
  bitList.length = 0;
  run = null;
  const queued = [];
  const next = new Run({ seed: Math.floor(Math.random() * 1e9), ...opts, emit: (w, x) => { if (run) emit(w, x); else queued.push([w, x]); } });
  run = next;
  queued.forEach(([w, x]) => emit(w, x));
  if (carry) { run.coins = carry.coins; run.skills = [...carry.skills]; run.time = carry.time; run.dist = carry.dist; }
  setSky(run.ci, true);
  runner.dress(chapterOf(run.ci));
  yaw = 0; face = 0; ending = 0; shake = 0; lean = 0; slowmo = 1; bob = 0;
  gap = 5;
  world.openDoor(0);
}

function begin(opts = {}, swing = true) {
  sound.wake();
  carry = opts.carry || null;
  const at = opts.from ?? 0;
  if (mode !== 'menu' || opts.endless || run.track.tutorial !== !saved.seen) fresh({ from: at, endless: !!opts.endless, tutorial: !saved.seen && at === 0 && !opts.endless });
  intro = swing && !calm.matches ? 0 : 1;
  show('run');
  sound.where = chapterOf(at).id;
  sound.start();
  announce(run.ci);
  wake();
}

function finish() {
  saved.best = Math.max(saved.best, run.score);
  const lines = [['ניקוד', run.score.toLocaleString('en-US')], ['כישורים', run.endless ? '∞' : `${run.skills.length}/${TOTAL_SKILLS}`], ['זמן', mmss(run.time)]];
  if (run.state === 'win') {
    saved.won = true;
    save();
    sums($('#win .sums'), lines);
    show('win');
    $('#win .big').focus({ preventScroll: true });
    return;
  }
  save();
  const c = chapterOf(run.ci);
  $('#o-t').textContent = { caught: 'הכבלים תפסו אותי.', fell: 'נפלתי בין הכיסאות.', wall: 'פספסתי את הפנייה.' }[run.state];
  $('#o-p').textContent = run.endless ? `${Math.round(run.dist).toLocaleString('en-US')} מטר של ריצה.` : `הגעתם איתי עד ${c.title}.`;
  if (run.endless) lines.splice(1, 1);
  sums($('#over .sums'), lines);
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
    const step = dt * slowmo;
    const n = Math.ceil(step / 0.017);
    for (let i = 0; i < n; i += 1) run.step(step / n);
    if (api.auto) autopilot(run, { slip: api.slip || 0 });
    hud();
  }
  if (ending) {
    ending += dt;
    if (mode === 'run' && ending > (run.state === 'win' ? 0.75 : 1.25)) finish();
  }
  const down = ending > 0;
  const heading = (run.seg.heading * Math.PI) / 2;
  yaw += shortest(yaw, heading) * Math.min(1, dt * 7.5);
  face += shortest(face, heading) * Math.min(1, dt * 15);

  // Runner
  let y = run.y;
  if (run.state === 'fell') y -= Math.min(ending * ending * 22 + ending * 3, 14);
  const d = run.state === 'win' ? run.d + ending * 7 : run.d;
  onRoad(d, run.x, 0, v1);
  runner.root.position.set(v1.x, y, v1.z);
  runner.root.rotation.y = face;
  lean *= Math.exp(-dt * 5);
  runner.animate(dt * (mode === 'run' ? slowmo : 1), { speed: mode === 'menu' ? 0 : down && run.state !== 'win' ? 0 : run.speed, y: run.y, slide: run.slide, lean, state: run.state, t: clock });
  runner.root.visible = !(run.hurt > 0 && !down && Math.floor(clock * 14) % 2 === 0);
  runner.shadow.position.set(v1.x, 0.02, v1.z);
  runner.shadow.scale.setScalar(Math.max(0.3, 1 - run.y * 0.22));
  runner.shadow.visible = run.state !== 'fell';

  // Monster: right behind after a stumble, out of sight the rest of the time
  const want = mode === 'menu' ? 4.4 : down ? (run.state === 'win' || run.state === 'fell' ? 14 : 0.7) : run.near > 0 ? 2.5 : 13;
  gap += (want - gap) * Math.min(1, dt * (down ? 6 : want < gap ? 4 : 1.1));
  const small = 1.12 - 0.5 * smooth(intro) * (mode === 'menu' ? 0 : 1);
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
  if (monster.root.visible) monster.animate(clock, down ? 1 : 0);

  // Things that float or open
  for (let i = run.i; i < Math.min(run.segs.length, run.i + 2); i += 1) {
    for (const it of run.segs[i].items) if (it.mesh) {
      it.mesh.position.y = it.y + Math.sin(clock * 3 + it.d) * 0.12;
      it.mesh.scale.setScalar(1 + Math.sin(clock * 5) * 0.04);
    }
  }
  if (run.seg.last) world.openDoor(smooth(Math.min(1, Math.max(0, (run.d - run.seg.len + 34) / 20))));
  if (run.ai > 0 && Math.random() < 0.6) burst(v1.set(runner.root.position.x, run.y + 0.8, runner.root.position.z), 1, ['#ffc926', '#ffffff'], 2.5, 0.2);

  sky.lerp(skyTo, Math.min(1, dt * 2.4));
  floorColour.lerp(floorTo, Math.min(1, dt * 2.4));
  drawCoins();
  drawBits(dt);

  // Camera
  const k = smooth(intro);
  const tall = Math.min(1, Math.max(0, (1.3 - W / H) / 0.84));
  const back = 6.5 + tall * 2.1;
  const up = 4 + tall * 1.5;
  const menuBack = 5.2 + tall * 1.7;
  const a = yaw + Math.PI * (1 - k);
  forward(a, v2);
  const reach = menuBack + (back - menuBack) * k + (down ? Math.min(1.5, ending) : 0);
  camShift += (-run.x * 0.38 - camShift) * Math.min(1, dt * 9);
  const px = runner.root.position.x;
  const pz = runner.root.position.z;
  bob += (Math.min(run.y, 3) * 0.3 - bob) * Math.min(1, dt * 8);
  camAt.set(px - v2.x * reach, 1.75 + (up - 1.75) * k + bob, pz - v2.z * reach);
  forward(yaw, v2);
  lookAt.set(px + v2.x * 6.5 * k, 1.15 + 0.1 * k + bob * 0.6, pz + v2.z * 6.5 * k);
  // Sideways, the camera follows only part of the way, so lane changes read clearly.
  const rx = Math.cos(yaw) * camShift * k;
  const rz = -Math.sin(yaw) * camShift * k;
  camAt.x += rx; camAt.z += rz; lookAt.x += rx; lookAt.z += rz;
  if (shake > 0.01 && !calm.matches) { camAt.x += (Math.random() - 0.5) * shake * 0.6; camAt.y += (Math.random() - 0.5) * shake * 0.6; }
  shake *= Math.exp(-dt * 6);
  camera.position.copy(camAt);
  camera.lookAt(lookAt);
  camera.fov = 57 + tall * 14 + (k * Math.max(0, run.speed - 12)) * 0.45 + (run.ai > 0 ? 5 : 0);
  // On the start screen the scene steps aside for the title.
  if (k < 1) camera.setViewOffset(W, H, W * 0.21 * (1 - k) * (1 - tall), -H * (0.13 + 0.08 * Math.min(1, Math.max(0, (820 - H) / 250))) * (1 - k) * tall, W, H); else if (camera.view) camera.clearViewOffset();
  camera.updateProjectionMatrix();
  floor.position.x = px;
  floor.position.z = pz;
}

/* ---------------------------------------------------------- the loop -- */
let raf = 0;
let last = 0;
let slow = 0;
let ratio = 1;
function loop(now) {
  raf = 0;
  if (mode === 'paused' || mode === 'win' || document.hidden) return;
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
  last = now;
  tick(dt);
  gl.render(scene, camera);
  // Slower phones get a lighter picture instead of a stutter.
  slow = dt > 0.023 ? slow + 1 : Math.max(0, slow - 0.5);
  if (slow > 40 && ratio > 1) { slow = 0; ratio = Math.max(1, ratio - 0.35); gl.setPixelRatio(ratio); size(); }
  wake();
}
function wake() { if (!raf && !api.still) raf = requestAnimationFrame(loop); }

function size() {
  W = innerWidth;
  H = innerHeight;
  gl.setSize(W, H, false);
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
}

/* --------------------------------------------------------- controls -- */
const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'jump', KeyW: 'jump', Space: 'jump', ArrowDown: 'slide', KeyS: 'slide' };
addEventListener('keydown', (e) => {
  if (e.code === 'KeyM') { $('#mute').click(); return; }
  if ((e.code === 'Escape' || e.code === 'KeyP') && (mode === 'run' || mode === 'paused')) { if (mode === 'run') pause(); else resume(); return; }
  if (mode !== 'run' || !KEYS[e.code]) return;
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
  run.input(what);
});
const lift = () => { from = null; };
view.addEventListener('pointerup', lift);
view.addEventListener('pointercancel', lift);
addEventListener('contextmenu', (e) => { if (e.target === view) e.preventDefault(); });

function pause() { if (mode !== 'run' || ending) return; show('paused'); sound.stop(); $('#resume').focus({ preventScroll: true }); }
function resume() { if (mode !== 'paused') return; show('run'); sound.wake(); sound.start(); last = performance.now(); wake(); }

$('#pause').addEventListener('click', pause);
$('#resume').addEventListener('click', resume);
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); sound.stop(); } else { last = performance.now(); if (mode === 'run') sound.start(); wake(); } });
const muteLook = () => $('#mute').setAttribute('aria-pressed', String(saved.mute));
$('#mute').addEventListener('click', () => { saved.mute = !saved.mute; sound.setMuted(saved.mute); muteLook(); save(); $('#mute').blur(); });
$('#play').addEventListener('click', () => begin());
$('#endless').addEventListener('click', () => begin({ endless: true }));
$('#more').addEventListener('click', () => begin({ endless: true }, false));
$('#again').addEventListener('click', () => (run.endless ? begin({ endless: true }, false) : begin({ from: Math.min(run.ci, CHAPTERS.length - 1), carry: { coins: run.coins, skills: run.skills, time: run.time, dist: run.dist } }, false)));
document.querySelectorAll('.restart').forEach((b) => b.addEventListener('click', () => begin({}, false)));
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

async function boot() {
  try {
    gl = new THREE.WebGLRenderer({ canvas: view, antialias: true, powerPreference: 'high-performance' });
  } catch {
    $('#menu').hidden = true;
    $('#hud').hidden = true;
    $('#sorry').hidden = false;
    return;
  }
  ratio = Math.min(devicePixelRatio || 1, 2);
  gl.setPixelRatio(ratio);
  await Promise.race([Promise.all([document.fonts.load('900 80px NSH', 'אב'), document.fonts.load('900 80px NSH', 'AI')]), new Promise((ok) => { setTimeout(ok, 2500); })]);

  world = new World(scene);
  runner = new Runner();
  monster = new Monster();
  scene.add(runner.root, runner.shadow, monster.root, monster.shadow);
  coins = new THREE.InstancedMesh(coinGeometry(), paint, COINS);
  bits = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), BITS);
  coins.frustumCulled = false;
  bits.frustumCulled = false;
  scene.add(coins, bits);
  size();
  addEventListener('resize', () => { size(); if (mode === 'paused' || mode === 'win' || mode === 'over') { gl.render(scene, camera); } });
  view.addEventListener('webglcontextlost', (e) => { e.preventDefault(); pause(); });
  view.addEventListener('webglcontextrestored', () => { size(); wake(); });

  muteLook();
  fresh({ from: 0, tutorial: !saved.seen });
  if (saved.best) { $('#best').hidden = false; $('#best').textContent = `השיא שלכם: ${saved.best.toLocaleString('en-US')}`; }
  $('#endless').hidden = !saved.won;
  $('#play').disabled = false;
  $('#play').textContent = 'מתחילים לרוץ';
  if (import.meta.env.DEV) window.__game = Object.defineProperties(Object.assign(api, { tick, begin, fresh, show: () => gl.render(scene, camera), info: () => gl.info, sound }), { run: { get: () => run }, mode: { get: () => mode } });
  last = performance.now();
  tick(0.016);
  gl.render(scene, camera);
  wake();
}
boot();
