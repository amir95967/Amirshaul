// Ties it all together: the picture, the controls, the screens.
import * as THREE from 'three';
import { CHAPTERS, STAGES, TOTAL_SKILLS, partOf, seedOf, today } from './story.js';
import { AI_TIME, HELP_TIME, Run, STEP, autopilot, moveOf } from './sim.js';
import { Social, COLOURS, PALETTE, mmss } from './social.js';
import { Door, readCode } from './room.js';
import { World, PLACE, HELPS, prepare, samples } from './worlds.js';
import { Life } from './beyond.js';
import { Player } from './player.js';
import { resultCard } from './card.js';
import { Runner, Crowd } from './people.js';
import { Monster } from './monster.js';
import { Kit, letters } from './kit.js';
import { Sky } from './sky.js';
import { Lens } from './post.js';
import { mat, breathe, ready, release, setSharpness } from './mats.js';
import { Sound } from './audio.js';
import { HALF } from './track.js';
import { every } from './ticker.js';
import { carry, guard as keeper, under } from './care.js';

const $ = (s) => document.querySelector(s);
const chapterOf = (ci) => CHAPTERS[ci];
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const touch = matchMedia('(pointer: coarse)');

/* What the browser remembers between visits; the game works without it. */
const saved = { best: 0, won: false, seen: false, mute: false, name: '', nick: '', id: '', hat: '', xp: 0, medals: {}, days: [], mine: null };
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
let life;
let player;
let mode = 'menu';
let since = 0; // when the present screen came up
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
  const { id } = chapterOf(seg.ci);
  sky.set(id, now);
  world.enter(seg.ci);
  life.enter(id);
  release([seg.ci, seg.ci + 1, seg.ci + 2].flatMap((c) => PLACE[chapterOf(c % CHAPTERS.length).id].needs).concat('water_n'));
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
function onRoad(d, x, y, out, from = run.seg) {
  let i = run.segs.indexOf(from);
  let at = d;
  // Just after a corner he is still inside the crossing: that is the new street, only a little before its start.
  while (at < (at === d ? -HALF - 0.6 : 0) && i > 0 && !run.segs[i - 1].portal) { i -= 1; at += run.segs[i].len; }
  return out.set(x, y, -at).applyMatrix4(world.groups.get(run.segs[Math.max(0, i)].id).matrixWorld);
}

/* ------------------------------------------------------------ screens -- */
const wayFill = $('.wire i');
const wayPlug = $('.way b');
const waySign = $('.way li');

function show(next) {
  mode = next;
  document.body.dataset.mode = next;
  $('#paused').hidden = next !== 'paused';
  $('#over').hidden = next !== 'over';
  $('#win').hidden = next !== 'win';
  $('#cam').hidden = next !== 'watch' && next !== 'over';
  $('#cam-who').hidden = next !== 'watch';
  if (next !== 'run') { $('#hint').hidden = true; $('#pop').replaceChildren(); for (const t of [...$('#toast').children]) if (!t.classList.contains('gift')) t.remove(); }
  since = performance.now();
}

function toast(html, cls = '', ms = 2200) {
  const el = document.createElement('div');
  el.className = cls;
  el.innerHTML = html;
  $('#toast').append(el);
  while ($('#toast').children.length > 1) $('#toast').firstChild.remove();
  setTimeout(() => el.remove(), ms);
}

// A small word beside the runner that is gone in a moment.
function pop(text, cls = '') {
  const el = document.createElement('b');
  el.className = cls;
  el.textContent = text;
  $('#pop').replaceChildren(el);
}

function flash() { const f = $('#flash'); f.classList.remove('on'); f.getBoundingClientRect(); f.classList.add('on'); }

// Medals and ranks may come several at a time: one after the other.
const gifts = [];
function gift(html) {
  if (html) gifts.push(html);
  if (gift.busy || !gifts.length) return;
  gift.busy = true;
  toast(gifts.shift(), 'ch gift', 2600);
  setTimeout(() => { gift.busy = false; gift(); }, 2650);
}

function announce(ci) {
  const c = chapterOf(ci);
  toast(`${c.years}<b>${c.title}</b>${c.phys ? `<span>${c.role}</span>` : ''}`, 'ch', c.phys ? 3000 : 2000);
}

function sums(el, rows) { el.innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join(''); }

// The place in a race. Two who run side by side do not change places at every step.
function standing() {
  let n = 1;
  for (const r of rivals.values()) {
    if (!r.to || r.spirit) continue;
    const by = r.to.dist + (r.to.state === 'run' ? r.to.speed * Math.min(r.age, 0.4) : 0) - run.dist;
    r.ahead = r.to.state === 'win' || (r.ahead ? by > -2.5 : by > 2.5);
    if (r.ahead) n += 1;
  }
  return n;
}

let hudText = '';
let powerText = '';
let counted2 = 0; // the number on the screen climbs to the real one
function hud(dt = 1) {
  const place = race ? standing() : 0;
  // In a race it is the way that counts, so the way is what is shown.
  const real = race ? Math.round(run.dist) : run.score;
  const off = real - counted2;
  counted2 = off < 0 || off > 6000 || dt >= 1 || !hudText ? real : counted2 + Math.min(off, Math.max(1, off * dt * 3.2));
  const points = Math.round(counted2);
  const lives = race ? race.lives : 0;
  const s = `${points}|${lives}|${run.skills.length}|${place}|${rivals.size}|${run.stage}`;
  if (s !== hudText) {
    hudText = s;
    $('#score').textContent = points.toLocaleString('en-US');
    $('#sub').textContent = race ? `מטר · מקום ${place} מתוך ${rivals.size + 1}` : 'נקודות';
    if ($('#lives').childElementCount !== (race ? LIVES : 0)) $('#lives').innerHTML = race ? '<i></i>'.repeat(LIVES) : '';
    [...$('#lives').children].forEach((q, i) => q.classList.toggle('off', i >= lives));
  }
  road(run.progress);
  $('#ai').hidden = run.ai <= 0;
  if (run.ai > 0) $('#ai i').style.transform = `scaleX(${run.ai / AI_TIME})`;
  // What helps him right now, each with the time it has left
  const on = [run.shield && ['shield', 1], run.magnet > 0 && ['magnet', run.magnet / HELP_TIME], run.double > 0 && ['double', run.double / HELP_TIME]].filter(Boolean);
  const t = on.map((o) => o[0]).join();
  const box = $('#powers');
  if (t !== powerText) { powerText = t; box.innerHTML = on.map(([k]) => `<li style="--c:${HELPS[k][0]}">${HELPS[k][1]}<i></i></li>`).join(''); }
  on.forEach(([, v], i) => { box.children[i].lastChild.style.transform = `scaleX(${v})`; });
}

// The cable at the top: how far everybody is in this stage. The small marks are its parts.
function road(mine) {
  const part = partOf(mode === 'watch' ? eye.progress : mine);
  const share = (v) => { const q = partOf(v); return q.stage < part.stage ? 0 : q.stage > part.stage || v >= STAGES.length ? 1 : (q.n + q.share(v)) / q.of; };
  const p = share(mine);
  if (wayFill.of !== part.of) { wayFill.of = part.of; wayFill.parentElement.style.setProperty('--n', part.of); }
  wayFill.style.transform = `scaleX(${p})`;
  wayPlug.style.right = `${p * 100}%`;
  const text = run.endless ? 'ריצה בלי סוף' : `שלב ${part.stage + 1} · ${part.name} · חלק ${part.n + 1} מתוך ${part.of}`;
  if (waySign.textContent !== text) waySign.textContent = text;
  for (const r of rivals.values()) r.dot.style.right = `${share(r.to?.progress || 0) * 100}%`;
}

/* ------------------------------------------------------ what happens -- */
const LOOKS = { school: 'school', army: 'army', college: 'college', matrix: 'matrix', kali: 'kali', next: 'kali', space: 'space', sea: 'sea', future: 'future' };
const STYLE = { space: 'drift', sea: 'swim' };
const styleAt = (ci) => STYLE[chapterOf(ci).id] || 'run';
const PARTY = ['#ffc21a', '#fff3d6', '#ff7a2a'];
let shake = 0;
let lean = 0;
let ending = 0;
let intro = 0; // 0 facing the camera, 1 running away from it
let gap = 5;
let flank = 1;
let flankTo = 1;
let yaw = 0;
let yawV = 0;
let ahead5 = 0; // the wider view while the AI runs for him
let face = 0;
let setup = {}; // what the present run was made from
let legs = []; // every part of this attempt, for the table of scores
let spare = 0; // time not yet turned into steps
let race = null; // { start, done } while racing friends
let social;
const rivals = new Map();
let bob = 0;
let tape = []; // the last seconds of the run, for the camera on the wall
let killer = null; // what stopped him
let ghost = null; // the best run of the day, run again beside him
let spotless = true; // no stumble since the last door
let jets = 0;
let daily = '';
let stage = 0; // the one chosen on the start screen

// Has the graphics chip prepare a thing before it is first seen, so that nothing stalls at the door.
function early(o) {
  const was = gl.getRenderTarget();
  gl.setRenderTarget(lens ? lens.main : null);
  gl.compileAsync(o, camera, scene).catch(() => {});
  gl.setRenderTarget(was);
}

function emit(what, x) {
  if (what === 'segment') {
    const g = world.add(x);
    const id = chapterOf(x.ci).id;
    crowd.place(x, id, g, Math.random, PLACE[id].folk);
    // What the next chapter needs is fetched and made ready while this one is still running.
    if (x.gate) {
      ready.push(() => { sky.env(id); });
      ready.push(() => { const set = life.ready(id); if (set) set.all.forEach(early); });
      runner.outfit(LOOKS[id]).then((look) => early(look.root)).catch(() => {});
      if (STYLE[id] || id === 'future') for (const m of rivals.values()) m.runner.outfit(LOOKS[id]).catch(() => {});
    }
    return;
  }
  if (what === 'drop') { crowd.drop(x.id); world.drop(x); return; }
  const here = onRoad(run.d, run.x, run.y + 1, new THREE.Vector3());
  if (what === 'coin') { sound.play('coin', run.combo); if (run.combo % 2) burst(here, 2, ['#ffffff', '#ffc926'], 3, 0.12); return; }
  if (what === 'skill') { x.mesh.visible = false; sound.play('skill'); burst(here, 16, PARTY, 6); toast(`כישור חדש: <bdi>${x.text}</bdi>${race ? '' : ' +200'}`); return; }
  if (what === 'shield' || what === 'magnet' || what === 'double') { x.mesh.visible = false; sound.play('help'); burst(here, 18, [HELPS[what][0], '#ffffff'], 7); pop({ shield: 'מגן: חבטה אחת בחינם', magnet: 'מגנט: כל המטבעות אליכם', double: 'מטבעות כפולים' }[what]); return; }
  if (what === 'clear') { if (x.mesh) x.mesh.visible = false; return; }
  if (what === 'close') { sound.play('close', x); pop(`כמעט! +${25 * x}${x > 1 ? ` · רצף ${x}` : ''}`, 'near'); if (x === 5 && !race) player.medal('close'); return; }
  if (what === 'jet') { sound.play('jet'); jets += 1; burst(here, 14, ['#7fd0ff', '#ffffff'], 6, 0.2); if (jets === 10 && !race) player.medal('pilot'); return; }
  if (what === 'blocked') { x.mesh.visible = false; sound.play('smash'); burst(here, 26, [HELPS.shield[0], '#ffffff'], 8, 0.3); shake = 0.3; pop('המגן ספג'); return; }
  if (what === 'portal') { through(x); return; }
  if (what === 'ai') { x.mesh.visible = false; sound.play('ai'); burst(here, 24, ['#ffc926', '#ffffff'], 8); return; }
  if (what === 'stumble' || what === 'smash') {
    x.mesh.visible = false;
    burst(here, 22, PARTY, 7, 0.3);
    sound.play(what);
    shake = what === 'stumble' ? 0.55 : 0.2;
    if (what === 'stumble') { spotless = false; navigator.vibrate?.(60); toast('הכבלים מתקרבים!', '', 1500); }
    return;
  }
  if (what === 'chapter') {
    runner.dress(LOOKS[chapterOf(x).id]);
    burst(here, 34, PARTY, 8);
    sound.where = chapterOf(x).id;
    sound.play('chapter');
    announce(x);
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
    killer = x?.mesh || null;
    if (x?.mesh) { x.mesh.visible = false; burst(here, 26, PARTY, 7, 0.3); }
    return;
  }
  if (what === 'win') { ending = 0.001; sound.stop(); sound.play('win'); burst(here, 60, PARTY, 11, 0.26); return; }
  sound.play(what);
}

// Through the door: another world, other clothes, a white blink in between.
function through() {
  const { id } = chapterOf(run.seg.ci);
  flash();
  world.work(0, run.seg.id);
  setPlace(run.seg, true);
  runner.dress(LOOKS[id]);
  tape = [];
  bitList.length = 0;
  gap = 14;
  shake = 0.35;
  sound.where = id;
  sound.play('portal');
  if (!race && !run.endless) {
    if (spotless && !setup.carry) player.medal('clean');
    if (id !== 'school') player.medal(id);
  }
  spotless = true;
  dressRivals(id);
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
  runner.rise();
  runner.dress(LOOKS[chapterOf(run.ci).id]);
  dressRivals(chapterOf(run.ci).id);
  tape = []; killer = null; spotless = true; jets = 0; hudText = ''; powerText = '?';
  yaw = 0; yawV = 0; face = 0; ending = 0; shake = 0; lean = 0; slowmo = 1; bob = 0;
  gap = 5;
}

// from: a chapter to go on from; stage: where a new game starts; daily: the road of the day
function begin(opts = {}, swing = true) {
  sound.wake();
  const start = opts.carry ? setup.stage : race ? race.stage : opts.daily || opts.endless ? 0 : opts.stage ?? stage;
  const at = opts.from ?? STAGES[start].from;
  if (!opts.carry) legs = [];
  spare = 0;
  daily = opts.daily ? today() : '';
  haunt(null);
  const tutorial = !race && !saved.seen && at === 0 && !opts.endless && !daily;
  const same = mode === 'menu' && !opts.endless && !race && !daily && setup.stage === start && !run.n && run.track.tutorial === tutorial;
  if (!same) fresh({ from: at, piece: opts.piece, start: opts.start, stage: start, endless: !!opts.endless, tutorial, carry: opts.carry, worth: opts.worth, ...(race ? { seed: opts.seed } : daily ? { seed: seedOf(daily) } : {}) });
  if (daily) { player.day(daily); summon(); }
  // Straight behind him: a camera that first swings round hides the road.
  intro = 1;
  if (swing) flash();
  show('run');
  sound.where = chapterOf(at).id;
  sound.start();
  // The sign over the first street says the same as the words would.
  if (run.ci > 4 || run.d > 9) announce(run.ci);
  last = performance.now();
  wake();
}

/* The ghost: the moves of whoever leads today, made again on the same road at the same time. */
const GHOST = 9;
function haunt(g) {
  if (rivals.has(GHOST)) setRivals([...rivals].filter(([i]) => i !== GHOST).map(([i, r]) => ({ i, name: r.name, c: r.c })));
  ghost = null;
  if (!g || !Array.isArray(g.log) || g.seed !== seedOf(today())) return;
  ghost = { run: new Run({ seed: g.seed, from: 0 }), log: g.log, steps: g.steps, i: 0 };
  setRivals([...[...rivals].map(([i, r]) => ({ i, name: r.name, c: r.c })), { i: GHOST, name: g.n || 'השיא שלי' }]);
}
async function summon() {
  const mine = saved.mine?.day === daily ? saved.mine : null;
  let top = null;
  try { const q = await fetch('/api/scores?day=1'); if (q.ok) top = (await q.json()).ghost; } catch { /* no network: his own best will do */ }
  if (!daily || !run || ghost) return;
  const g = top && (!mine || top.s >= mine.s) ? top : mine;
  if (!g) return;
  haunt(g);
  if (!ghost) return;
  while (ghost.run.n < run.n && ghost.run.state === 'run') ghostStep();
  pop(g === mine ? 'רצים מול השיא שלכם' : `רצים מול ${g.n}`);
}
function ghostStep() {
  const g = ghost;
  if (g.run.state !== 'run' || g.run.n >= g.steps) return;
  while (g.i < g.log.length && g.log[g.i] <= g.run.n) { g.run.input(moveOf(g.log[g.i + 1])); g.i += 2; }
  g.run.step(STEP);
}

function finish() {
  if (race) { raced(); return; }
  legs.push({ seed: setup.seed, tutorial: !!setup.tutorial, steps: run.n, log: run.log });
  const story = run.endless ? null : legs;
  const info = { start: setup.stage, day: daily };
  const record = run.score > saved.best;
  saved.best = Math.max(saved.best, run.score);
  if (daily && (saved.mine?.day !== daily || run.score > saved.mine.s)) saved.mine = { day: daily, s: run.score, seed: setup.seed, steps: run.n, log: run.log };
  const lines = [['ניקוד', run.score.toLocaleString('en-US')], run.endless || !run.skills.length ? ['מטבעות', run.coins.toLocaleString('en-US')] : ['כישורים', `${run.skills.length}/${TOTAL_SKILLS}`], ['זמן', mmss(run.time)]];
  if (run.close) lines.push(['כמעט־נגיעות', run.close]);
  $('#o-t').parentElement.classList.toggle('best', record);
  if (run.state === 'win') saved.won = true;
  save();
  // What this run is worth beyond the table. Going on after a fall counts only what is new.
  player.earn(run.score - (setup.carry ? setup.worth || 0 : 0));
  player.medal('first');
  if (run.skills.length === TOTAL_SKILLS && !run.endless) player.medal('skills');
  if (run.coins >= 600) player.medal('rich');
  if (run.state === 'win') {
    player.medal('win');
    sums($('#win .sums'), lines);
    social.offer('#win', story, info);
    show('win');
    $('#win .acts .big').focus({ preventScroll: true });
    return;
  }
  const c = chapterOf(run.ci);
  $('#o-t').textContent = { caught: 'הכבלים תפסו אותי.', fell: { space: 'ריחפתי אל החלל.', future: 'נפלתי בין הקומות.' }[c.id] || 'נפלתי בין הכיסאות.', wall: 'פספסתי את הפנייה.' }[run.state];
  $('#o-p').textContent = run.endless ? `${Math.round(run.dist).toLocaleString('en-US')} מטר של ריצה.` : daily ? `מסלול היום, עד ${c.title}.${record ? ' שיא אישי!' : ''}` : `הגעתם איתי עד ${c.title}.${record ? ' שיא אישי!' : ''}`;
  sums($('#over .sums'), lines);
  social.offer('#over', story, info);
  $('#again').textContent = run.endless ? 'עוד ריצה' : daily ? 'עוד ניסיון במסלול היום' : 'קמים וממשיכים מכאן';
  $('#over .restart').hidden = run.endless || !!daily;
  $('#over .told').textContent = '';
  eye.cam = null;
  eye.spot = null;
  reel = 0;
  show('over');
  setTimeout(() => { if (mode === 'over' && document.activeElement === document.body) $('#again').focus({ preventScroll: true }); }, 950);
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
// In worlds that need a suit everybody wears one.
const rivalLook = (i, id) => (STYLE[id] || id === 'future' ? id : RIVAL_LOOKS[i % 4]);
function dressRivals(id) { for (const r of rivals.values()) { const look = rivalLook(r.c ?? 0, id); if (r.look !== look) { r.look = look; r.runner.dress(look); } } }
function setRivals(list) {
  for (const [i, r] of rivals) if (!list.some((p) => p.i === i && p.name === r.name && (p.c ?? r.c) === r.c)) { scene.remove(r.runner.root, r.ring, r.tag); r.dot.remove(); r.tag.material.map.dispose(); r.tag.material.dispose(); rivals.delete(i); }
  for (const p of list) {
    if (rivals.has(p.i)) continue;
    const spirit = p.i === GHOST;
    const colour = PALETTE[p.c] || '#a9dcff';
    const mate = new Runner();
    mate.root.scale.setScalar(1.08);
    mate.root.visible = false;
    mate.spirit = spirit;
    const look = rivalLook(p.c ?? 0, chapterOf(run?.seg.ci ?? 0).id);
    mate.dress(look);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.56, 36), new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(1.6), transparent: true, opacity: 0.9, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.renderOrder = 4;
    ring.visible = false;
    const map = letters([p.name], { w: 420, h: 110, bg: '#141517', fg: colour, sizes: [74], radius: 34, border: 7, edge: colour, stretch: false });
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false }));
    tag.scale.set(1, 0.26, 1);
    tag.material.opacity = 0.92;
    tag.renderOrder = 5;
    tag.visible = false;
    scene.add(mate.root, ring, tag);
    const dot = document.createElement('u');
    dot.style.background = colour;
    $('.way').append(dot);
    rivals.set(p.i, { name: p.name, c: p.c, runner: mate, ring, tag, dot, to: null, age: 0, d: 0, x: 0, y: 0, seg: -1, face: 0, spirit, look, gone: 0 });
  }
}

const v3 = new THREE.Vector3();
const v4 = new THREE.Vector3();
let reachOf = 6; // how far in front of the camera the runner himself is
function drawRivals(dt) {
  if (ghost && rivals.has(GHOST)) {
    const g = ghost.run;
    const r = rivals.get(GHOST);
    r.to = { seg: g.seg.id, d: g.d, x: g.x, y: g.y, slide: g.slide > 0, state: g.state === 'run' && g.n >= ghost.steps ? 'caught' : g.state, progress: g.progress, speed: g.speed, vy: g.vy };
    r.age = 0;
  }
  for (const r of rivals.values()) {
    const s = r.to;
    const seg = s && run.segs.find((q) => q.id === s.seg);
    const g = seg && world.groups.get(seg.id);
    // Whoever is out lies there for a moment and is then taken off the road.
    r.gone = s && s.state !== 'run' && s.state !== 'win' ? r.gone + dt : 0;
    const seen = !!g && (!!race || r.spirit) && mode !== 'over' && r.gone < 2.4;
    r.runner.root.visible = seen;
    r.ring.visible = seen && s.state !== 'fell';
    const body = seen && !!r.runner.wear;
    r.runner.root.visible = body;
    r.ring.visible = body && s.state !== 'fell';
    r.tag.visible = body;
    if (!seen) { r.seg = -1; continue; }
    // Between messages he keeps running at the speed he last had.
    r.age += dt;
    // Never past the corner of his street: he has not turned yet as far as is known here.
    const ahead = Math.min(s.d + (s.state === 'run' ? s.speed * Math.min(r.age, 0.35) : 0), seg.turn ? seg.len + 1.2 : seg.len + 4);
    if (r.seg !== s.seg) { r.seg = s.seg; r.d = ahead; r.x = s.x; r.y = s.y; }
    const k = r.spirit ? 1 : Math.min(1, dt * 12);
    r.d += s.speed * dt * (s.state === 'run' && r.age < 0.35 ? 1 : 0);
    r.d += (ahead - r.d) * k;
    r.x += (s.x - r.x) * k;
    r.y += (s.y - r.y) * Math.min(1, dt * 16);
    v2.set(r.x, 0, -r.d).applyMatrix4(g.matrixWorld);
    r.face += shortest(r.face, (seg.heading * Math.PI) / 2) * Math.min(1, dt * 12);
    r.at = r.at?.copy(v2) || v2.clone();
    r.runner.root.position.set(v2.x, s.state === 'fell' ? -3 : r.y, v2.z);
    r.runner.root.rotation.y = r.face;
    r.runner.animate(dt, { speed: s.speed, y: r.y, vy: s.vy, slide: s.slide ? 0.5 : 0, lean: 0, state: s.state, hurt: 0, menu: !!race && performance.now() < race.start, t: clock, style: styleAt(seg.ci) });
    r.ring.position.set(v2.x, 0.03, v2.z);
    // The name keeps the same size on the screen however far he is, and is left out for whoever is beside or behind.
    const far = camera.position.distanceTo(v3.set(v2.x, r.y + 2.2, v2.z));
    const front = v3.sub(camera.position).dot(camera.getWorldDirection(v4));
    const size = Math.min(1.5, Math.max(0.34, far * Math.tan((camera.fov * Math.PI) / 360) * 0.19 * (W < H ? 0.62 : 1)));
    r.tag.visible = body && s.state === 'run' && (mode === 'watch' || (front > reachOf + 0.8 && far < 75));
    r.tag.scale.set(size, size * 0.26, 1);
    r.tag.position.set(v2.x, r.y + 2.12 + size * 0.2, v2.z);
  }
}

/* ------------------------------------------------- cameras on the wall -- */
// After being out of a race the others are watched the way a guard would: from fixed cameras along the road.
const eye = { i: -1, cam: null, no: 0, progress: 0, idle: 0, look: new THREE.Vector3(), fov: 40 };
// Only those whose picture is coming in right now.
const running = () => [...rivals].filter(([i, r]) => i !== GHOST && r.to && r.to.state === 'run' && r.age < 1.6).map(([i]) => i);

function glitch() { const c = $('#cam'); c.classList.remove('cut'); c.getBoundingClientRect(); c.classList.add('cut'); }

function watch(i) {
  const all = running();
  const next = i ?? all.sort((a, b) => rivals.get(b).to.progress - rivals.get(a).to.progress)[0];
  if (next === undefined) return false;
  eye.i = next;
  eye.cam = null;
  eye.idle = 0;
  const r = rivals.get(next);
  $('#cam-name').textContent = r.name;
  $('#cam-name').style.color = COLOURS[next];
  $('#cam-prev').hidden = all.length < 2;
  $('#cam-next').hidden = all.length < 2;
  if (mode !== 'watch') { haunt(null); show('watch'); sound.start(); last = performance.now(); wake(); }
  glitch();
  return true;
}
function swap(by) { const all = running().sort((a, b) => a - b); if (!all.length) return; watch(all[(Math.max(0, all.indexOf(eye.i)) + by + all.length) % all.length]); }

// Brings the road to where the watched runner is. What has already been taken down is built again.
function roadTo(id) {
  if (!run.follow(id)) { fresh({ ...setup }); run.follow(id); }
  run.state = 'watch';
  world.work(0, run.seg.id);
  if (run.seg.ci !== shown) { setPlace(run.seg, true); dressRivals(chapterOf(run.seg.ci).id); sound.where = chapterOf(run.seg.ci).id; }
}

function guard(dt) {
  const r = rivals.get(eye.i);
  if (!r?.to) { if (!watch()) eye.idle += dt; return; }
  const s = r.to;
  // Nothing from him for a moment: over to somebody else, or to the results as they stand.
  const mute = r.age > 1.6;
  if (s.state !== 'run' || mute) { eye.idle += dt; if (eye.idle > (mute ? 1 : 2.6)) { if (watch()) eye.idle = 0; else if (eye.idle > 4) { eye.idle = 0; show('raced'); social.show(); return; } } } else eye.idle = 0;
  if (run.seg.id !== s.seg) roadTo(s.seg);
  eye.progress = s.progress;
  run.d = r.seg === s.seg ? r.d : s.d;
  run.x = r.x;
  road(race.mine || 0);
  const place = 1 + [...rivals.values()].filter((q) => q !== r && q.to && q.to.progress > s.progress).length + ((race.mine || 0) > s.progress ? 1 : 0);
  const mine = race.mine >= STAGES.length ? 'סיימתם את המרוץ!' : `סיימתם עם ${Math.round(race.dist || 0).toLocaleString('en-US')} מטר. התוצאות יופיעו כשכולם יסיימו.`;
  if ($('#cam-me').textContent !== mine) $('#cam-me').textContent = mine;
  const where = s.state === 'run' ? (mute ? 'מחכים לתמונה ממנו' : chapterOf(run.seg.ci).title) : s.state === 'win' ? 'עבר בדלת האחרונה' : 'נפל';
  const text = `מקום ${place} · ${where}`;
  if ($('#cam-at').textContent !== text) $('#cam-at').textContent = text;
}

// Puts the camera on its pole and turns it after him. at: where he is; d: how far along the piece `seg`
function onPole(seg, d, at, dt, low) {
  const c = eye.cam;
  if (!c || !!c.spot !== !!low || (!low && c.seg !== seg.id) || (!low && (d > c.d - 3 || d < c.d - 29))) {
    const k = Math.max(0, Math.floor((d + 1) / 24));
    const at2 = low ? low.d : Math.min(k * 24 + 27, seg.len + 2.2);
    const side = low ? low.x : (k + seg.id) % 2 ? 1 : -1;
    eye.cam = { seg: seg.id, d: at2, spot: low, p: onRoad(at2, low ? side : side * (HALF - 0.25), low ? low.y : 5.3, new THREE.Vector3(), low ? tape[tape.length - 1].seg : seg) };
    eye.no = (seg.id * 5 + k) % 89 + 1;
    eye.look.copy(at);
    $('#cam-n').textContent = `CAM ${String(eye.no).padStart(2, '0')}`;
    if (c) glitch();
  }
  // A fast runner is met a little ahead of where he is, so that he stays in the middle.
  const v = mode === 'watch' ? rivals.get(eye.i)?.to : null;
  if (v?.state === 'run') { const h = (seg.heading * Math.PI) / 2; at.x -= Math.sin(h) * (v.speed / 15); at.z -= Math.cos(h) * (v.speed / 15); }
  eye.look.lerp(at, Math.min(1, dt * 15));
  camera.position.copy(eye.cam.p);
  const far = Math.max(3, camera.position.distanceTo(eye.look));
  const want = Math.min(62, Math.max(17, (Math.atan(2.7 / far) * 360) / Math.PI * (W < H ? 1.5 : 1)));
  eye.fov += (want - eye.fov) * (dt ? Math.min(1, dt * 5) : 1);
  camera.fov = eye.fov;
  camera.lookAt(eye.look);
  if (Math.floor(clock * 2) !== eye.beat) { eye.beat = Math.floor(clock * 2); $('#cam-t').textContent = mode === 'over' ? 'הילוך חוזר' : new Date().toLocaleTimeString('he-IL', { hour12: false }); }
}

// The last seconds of a run, over and over, a little slower than they were.
let reel = 0;
// Looks for a spot from which he can be seen all the way to his fall, with nothing standing in between.
function perch() {
  const z = tape[tape.length - 1];
  const { seg } = z;
  const path = tape.filter((q) => q.seg === seg && q.t > z.t - 2.4).filter((_, i) => i % 9 === 0);
  const things = seg.obstacles.map((o) => ({ x: o.wide ? 0 : o.x, w: o.wide ? 4 : 1.35, d: o.d, lo: o.type === 'H' ? 0.9 : -1, hi: o.type === 'L' ? 1.15 : 3.4 }));
  const shut = (x, y, d) => things.some((o) => Math.abs(x - o.x) < o.w && Math.abs(d - o.d) < 1.35 && y > o.lo && y < o.hi);
  const s = z.x > 0.5 ? -1 : 1;
  let best = null;
  let most = -1;
  for (const [ahead, x, y] of [[7, s * 1.2, 3.3], [7, -s * 1.2, 3.3], [5, s * 2.9, 2.3], [5, -s * 2.9, 2.3], [-5.5, s * 2.5, 2.7], [-5.5, -s * 2.5, 2.7], [-7, 0, 3.7], [1, s * 3.1, 2.4], [1, -s * 3.1, 2.4]]) {
    const d = Math.min(seg.len - 1, Math.max(1.5, z.d + ahead));
    if (shut(x, y, d)) continue;
    const seen = path.reduce((n, q) => { for (let i = 1; i < 14; i += 1) { const k = i / 14; if (shut(x + (q.x - x) * k, y + (q.y + 1 - y) * k, d + (q.d - d) * k)) return n; } return n + 1; }, 0);
    if (seen > most) { most = seen; best = { d, x, y }; }
  }
  return best || { d: Math.max(2, z.d - 7), x: 0, y: 4 };
}

function playback(dt) {
  const a = tape[0];
  const z = tape[tape.length - 1];
  const long = z.t - a.t;
  reel += dt * 0.7;
  if (reel > long + 1.1) { reel = 0; glitch(); }
  const t = a.t + Math.min(reel, long);
  let i = 1;
  while (i < tape.length - 1 && tape[i].t < t) i += 1;
  const p = tape[i - 1];
  const q = tape[i];
  if (killer) killer.visible = q.state === 'run';
  if (p.seg !== q.seg || q.t === p.t) return q;
  const k = Math.min(1, Math.max(0, (t - p.t) / (q.t - p.t)));
  const m = (n) => p[n] + (q[n] - p[n]) * k;
  return { ...q, d: m('d'), x: m('x'), y: m('y'), vy: m('vy'), lean: m('lean'), gap: m('gap') };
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

const LIVES = 3; // how many times one may fall in a race
const game = {
  saved,
  save,
  rivals: setRivals,
  moves(m) { for (const [i, s] of Object.entries(m)) { const r = rivals.get(Number(i)); if (r) { r.to = s; r.age = 0; } } },
  finished: () => !race || race.done,
  away: () => asleep(),
  alone(on) { $('#net').hidden = !on || !race; },
  halt(won) {
    if (!race || (race.over && mode === 'raced')) return;
    race.done = true;
    race.over = true;
    $('#count').hidden = true;
    $('#net').hidden = true;
    sound.stop();
    show('raced');
    if (won) player.medal('race');
  },
  watch: () => mode === 'watch' || (!!race && watch()),
  said(who, text) { talk(who, text); },
  news(text) { if (mode !== 'over' && mode !== 'win') toast(text, 'ch', 2600); },
  race({ seed, o }, wait) {
    race = { start: performance.now() + wait, done: false, over: false, mine: 0, dist: 0, lives: LIVES, did: false, stage: Math.min(STAGES.length - 1, Math.max(0, Math.round(Number(o?.stage) || 0))) };
    away = 0;
    eye.i = -1;
    ticks = 9;
    for (const r of rivals.values()) { r.to = null; r.seg = -1; r.ahead = false; }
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
    home();
  },
};

// Fell in a race, and has another try: up again on the same spot, while the others run on.
function getUp() {
  race.lives -= 1;
  run.rise();
  ending = 0;
  spare = 0;
  killer = null;
  tape = [];
  gap = 14;
  shake = 0;
  runner.rise();
  flash();
  hudText = '';
  sound.start();
  toast(`קמים וממשיכים<b>${race.lives === 1 ? 'ניסיון אחרון' : `נשארו ${race.lives} ניסיונות`}</b>`, 'ch', 1900);
}

// Done with the race, at the last door or before it. From here on he watches.
function raced() {
  const won = run.state === 'win';
  race.done = true;
  race.mine = won ? STAGES.length : run.progress;
  race.dist = run.dist;
  player.earn(run.score);
  sound.stop();
  if (!won) { flash(); toast('נגמרו הניסיונות<b>צופים בשאר</b>', 'ch', 2600); }
  show('raced');
  social.room?.end(won ? (performance.now() - race.start) / 1000 : null, race.mine, run.dist, race.did);
  social.show();
}

// A word from somebody in the room.
function talk({ name, c, mine }, text) {
  const el = document.createElement('p');
  const b = document.createElement('b');
  b.textContent = mine ? 'אתם' : name;
  b.style.color = PALETTE[c] || '#fff';
  el.append(b, text);
  $('#talks').append(el);
  while ($('#talks').children.length > 3) $('#talks').firstChild.remove();
  setTimeout(() => el.remove(), 3200);
  sound.play('say');
}

/* ------------------------------------------------------- start screen -- */
function tab(name) {
  $('#t-home').hidden = name !== 'home';
  $('#t-solo').hidden = name !== 'solo';
  document.body.dataset.tab = name;
  for (const [id, n] of [['#tab-home', 'home'], ['#tab-solo', 'solo']]) if (n === name) $(id).setAttribute('aria-current', 'page'); else $(id).removeAttribute('aria-current');
}

// Back to the start screen from anywhere.
function home() {
  if (race) { race = null; setRivals([]); }
  haunt(null);
  daily = '';
  $('#count').hidden = true;
  $('#toast').replaceChildren();
  sound.stop();
  show('menu');
  tab('home');
  setup = {}; // always a new road, whatever was run or watched before
  pick(0);
  intro = 0;
  last = performance.now();
  wake();
}

// Choosing a stage takes him there at once, dressed for it.
let picked = 0;
function pick(n) {
  stage = n;
  document.querySelectorAll('#stages button').forEach((b, i) => { b.setAttribute('aria-checked', String(i === n)); b.tabIndex = i === n ? 0 : -1; });
  if (mode !== 'menu' || (setup.stage === n && !run.n && !setup.endless)) return;
  const ci = STAGES[n].from;
  const turn = ++picked;
  Promise.all([prepare(ci), runner.outfit(LOOKS[chapterOf(ci).id])]).catch(() => {}).then(() => {
    if (turn !== picked || mode !== 'menu') return;
    while (prep());
    flash();
    fresh({ from: ci, stage: n, tutorial: n === 0 && !saved.seen });
    last = performance.now();
    wake();
  });
}
$('#stages').innerHTML = STAGES.map((q, i) => `<button type="button" role="radio" aria-checked="${!i}" tabindex="${i ? -1 : 0}" class="${q.id}"><img src="/race/2/${q.id}.webp" alt="" width="300" height="400" decoding="sync" loading="eager" fetchpriority="high" /><small>שלב ${i + 1}</small><b>${q.title}</b><span>${q.text}</span></button>`).join('');
$('#stages').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) pick([...$('#stages').children].indexOf(b)); });
$('#stages').addEventListener('keydown', (e) => {
  const by = { ArrowRight: -1, ArrowUp: -1, ArrowLeft: 1, ArrowDown: 1 }[e.key];
  if (!by) return;
  e.preventDefault();
  pick((stage + by + STAGES.length) % STAGES.length);
  $('#stages').children[stage].focus();
});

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
      for (; spare >= STEP; spare -= STEP) { run.step(STEP); if (ghost) ghostStep(); }
    }
    if (api.still) world.work(0, 1e9);
    // Away in another tab during a race: for a while he finds the way by himself.
    if (race && api.auto) race.did = true;
    if (api.auto || (race && away < 20 && asleep())) autopilot(run, { slip: api.slip || 0 });
    hud(dt);
  }
  if (ending) {
    ending += dt;
    if (mode === 'run' && race && !race.done && race.lives > 1 && run.state !== 'win') { if (ending > 1.1) getUp(); } else if (mode === 'run' && ending > (run.state === 'win' ? 0.75 : race ? 1.7 : 1.25)) finish();
  }
  if (mode === 'watch') guard(dt);
  if (race && !race.done && social.room && performance.now() - told > 95) { told = performance.now(); social.room.at(run); }
  // Behind the end of a run its last seconds are shown again; `now` is what is seen of him.
  const again = mode === 'over' && tape.length > 2 && tape.every((q) => world.groups.has(q.seg.id));
  const now = again ? playback(dt) : { seg: run.seg, d: run.d, x: run.x, y: run.y, vy: run.vy, slide: run.slide, speed: run.speed, state: run.state, hurt: run.hurt, lean, ending };
  const down = again ? now.state !== 'run' : ending > 0 && mode !== 'watch';
  const over = again ? now.ending : ending;
  const heading = (now.seg.heading * Math.PI) / 2;
  // The camera comes round the corner with a soft start and a soft stop.
  yawV += (144 * shortest(yaw, heading) - 24 * yawV) * Math.min(dt, 0.034);
  yaw += yawV * dt;
  ahead5 += ((run.ai > 0 && mode === 'run' ? 5 : 0) - ahead5) * Math.min(1, dt * 4);
  face += shortest(face, heading) * Math.min(1, dt * 15);

  // Runner. The bit of time that is not a whole step yet is added here, so he glides instead of ticking.
  const more = run.state === 'run' && !ending && mode === 'run' ? spare : 0;
  const style = styleAt(now.seg.ci);
  let y = now.y > 0 ? Math.max(0, now.y + now.vy * more) : now.y;
  if (now.state === 'fell') y -= style === 'drift' ? Math.min(over * over * 5 + over * 2, 14) : Math.min(over * over * 22 + over * 3, 14);
  const d = now.state === 'win' ? now.d + Math.min(2.2, over * 7) : now.d + now.speed * more;
  onRoad(d, now.x + (again ? 0 : run.vx * more), 0, v1, now.seg);
  runner.root.visible = mode !== 'watch' && run.state !== 'watch';
  runner.root.position.set(v1.x, y, v1.z);
  runner.root.rotation.y = face;
  lean *= Math.exp(-dt * 5);
  runner.animate(dt * (mode === 'run' ? slowmo : again ? 0.7 : 1), { speed: mode === 'menu' ? 0 : down && now.state !== 'win' ? 0 : now.speed, y: now.y, vy: now.vy, slide: now.slide, lean: now.lean, state: now.state === 'watch' ? 'run' : now.state, hurt: down ? 0 : now.hurt, menu: mode === 'menu', t: clock, style });
  foot.position.set(v1.x, 0.016, v1.z);
  foot.scale.setScalar(Math.max(0.3, 1 - now.y * 0.22) * (now.slide > 0 || (style === 'swim' && mode !== 'menu') ? 1.5 : 1));
  foot.visible = now.state !== 'fell' && runner.root.visible;
  if (mode === 'run' && ending < 0.9) {
    tape.push({ ...now, t: clock, ending, gap });
    while (tape[0].t < clock - 3.3 - ending) tape.shift();
  }
  if (style === 'swim' && mode !== 'watch' && Math.random() < dt * (mode === 'menu' ? 3 : 9)) life.breath(v1.x - Math.sin(face) * 0.5, y + (mode === 'menu' ? 1.75 : 1.25), v1.z - Math.cos(face) * 0.5, 2);
  if (style === 'drift' && mode === 'run' && run.jet && run.vy > -2) burst(v2.set(v1.x + Math.sin(face) * 0.4, y + 0.9, v1.z + Math.cos(face) * 0.4), 1, ['#7fd0ff', '#ffffff'], 1.6, 0.16);

  drawRivals(dt);

  // Monster: right behind after a stumble, out of sight the rest of the time
  const want = mode === 'watch' ? 14 : mode === 'menu' ? 4.4 : down ? (run.state === 'win' || run.state === 'fell' ? 14 : 0.7) : run.near > 0 ? 2.5 : 13;
  gap = again ? now.gap : gap + (want - gap) * Math.min(1, dt * (down ? 6 : want < gap ? 4 : run.time < 4 ? 3.4 : 1.1));
  // It comes up on the side where there is more road.
  if (Math.abs(now.x) > 0.7) flankTo = now.x > 0 ? -1 : 1;
  flank += (flankTo - flank) * Math.min(1, dt * 5);
  const small = 1.12 - 0.6 * smooth(intro) * (mode === 'menu' ? 0 : 1);
  const side = mode === 'menu' ? 1.75 : down ? now.x + flank * 0.9 : now.x + flank * (1.95 + Math.sin(clock * 1.7) * 0.25);
  monster.root.scale.setScalar(small);
  onRoad(now.d - gap, side, 1.4 * small, v2, now.seg);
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
  meteors();
  if (run.seg.portal) world.openDoor(run.seg.id, smooth(Math.min(1, Math.max(0, (run.d - run.seg.len + 34) / 20))));
  if (run.ai > 0 && Math.random() < 0.6) burst(v2.set(runner.root.position.x, run.y + 0.8, runner.root.position.z), 1, ['#ffc926', '#ffffff'], 2.5, 0.2);

  crowd.step(dt, runner.root.position);
  drawCoins();
  drawBits(dt);

  // Camera
  const k = smooth(intro);
  const tall = Math.min(1, Math.max(0, (1.3 - W / H) / 0.84));
  const swim = style === 'swim' && mode !== 'menu' ? 1 : 0;
  const back = 5.5 + tall * 1.7 + swim * 0.5;
  const up = 3.25 + tall * 1.35;
  const menuBack = 3.9 + tall * 2.5;
  const a = yaw + Math.PI * (1 - k);
  forward(a, v2);
  const reach = menuBack + (back - menuBack) * k + (down ? Math.min(1.5, over) : 0);
  reachOf = reach;
  camShift += (-now.x * 0.38 - camShift) * Math.min(1, dt * 9);
  const px = runner.root.position.x;
  const pz = runner.root.position.z;
  bob += (Math.min(now.y, 3) * 0.3 - bob) * Math.min(1, dt * 8);
  forward(yaw, v2);
  const along = Math.cos(a - yaw) * reach;
  const across = Math.max(-2.3, Math.min(2.3, -Math.sin(a - yaw) * reach));
  const arc = Math.sin(Math.PI * k);
  camAt.set(px - v2.x * along - Math.cos(yaw) * across, 1.5 + (up - 1.5) * k + bob + arc * 1.5, pz - v2.z * along + Math.sin(yaw) * across);
  const ahead = 7.5 * smooth(Math.max(0, (k - 0.5) / 0.5));
  lookAt.set(px + v2.x * ahead, 1.12 + 0.18 * k + bob * 0.6, pz + v2.z * ahead);
  // Sideways, the camera follows only part of the way, so lane changes read clearly.
  const rx = Math.cos(yaw) * camShift * k;
  const rz = -Math.sin(yaw) * camShift * k;
  camAt.x += rx; camAt.z += rz; lookAt.x += rx; lookAt.z += rz;
  if (shake > 0.01 && !calm.matches) { camAt.x += (Math.random() - 0.5) * shake * 0.6; camAt.y += (Math.random() - 0.5) * shake * 0.6; }
  shake *= Math.exp(-dt * 6);
  camera.position.copy(camAt);
  camera.lookAt(lookAt);
  camera.fov = 52 + tall * 15 + (k * Math.max(0, run.speed - 12)) * 0.45 + ahead5;
  // On the start screen the scene steps aside for the title.
  const pole = (mode === 'watch' && rivals.get(eye.i)?.at) || again;
  if (pole) {
    // Seen from a camera on a pole. The picture moves up on a phone, where the card covers the lower part.
    const at = mode === 'watch' ? v2.copy(rivals.get(eye.i).at).setY(rivals.get(eye.i).y + 1) : v2.set(px, Math.max(0.4, y + 0.9), pz);
    onPole(now.seg, now.d, at, dt, mode === 'over' && now.seg === tape[tape.length - 1].seg && (eye.spot ||= perch()));
    if (mode === 'over') camera.setViewOffset(W, H, W > H * 1.2 ? -W * 0.17 : 0, W > H * 1.2 ? 0 : H * 0.27, W, H); else if (W < H) camera.setViewOffset(W, H, 0, H * 0.1, W, H); else if (camera.view) camera.clearViewOffset();
  } else if (k < 1) camera.setViewOffset(W, H, W * (document.body.dataset.card === 'closet' ? -0.2 : 0.21) * (1 - k) * (1 - tall), H * (document.body.dataset.card === 'closet' ? 0.255 : document.body.dataset.tab === 'solo' ? 0.13 : 0.035) * (1 - k) * tall, W, H); else if (camera.view) camera.clearViewOffset();
  if (!Number.isFinite(camera.position.x + camera.quaternion.x + camera.fov)) { eye.cam = null; eye.look.copy(lookAt); eye.fov = 40; camera.position.copy(camAt); camera.up.set(0, 1, 0); camera.fov = 60; camera.lookAt(lookAt); }
  camera.updateProjectionMatrix();
  life.step(dt * (mode === 'paused' ? 0 : 1), px, pz, yaw, clock);
  world.follow(px, pz, clock);
  sky.step(dt, yaw);
  forward(yaw, v2);
  sky.follow(px, pz, pole ? 0 : v2.x * k, pole ? 0 : v2.z * k);
  sky.dome.position.copy(camera.position);
  // A camera on a wall sees more in the dark than the eye does.
  if (again) { const dark = sky.levels.power < 3 ? 1 : 0; scene.environmentIntensity *= 1.15 + dark * 0.95; sky.sun.intensity *= 1.1 + dark * 0.7; }
  if (lens) {
    const f = lens.out.uniforms;
    rush += ((mode === 'run' && !down && !calm.matches ? Math.max(0, run.speed - 14) * 0.022 + (run.ai > 0 ? 0.7 : 0) : 0) - rush) * Math.min(1, dt * 4);
    f.rush.value = rush;
    f.time.value = clock % 7;
    f.flash.value = Math.max(0, f.flash.value - dt * 1.8);
  }
}
// Rocks that block the bridge come down from the sky just before he gets there.
function meteors() {
  if (chapterOf(run.seg.ci).id !== 'space' || mode === 'over') return;
  for (let i = run.i; i < Math.min(run.segs.length, run.i + 2); i += 1) {
    const s = run.segs[i];
    if (chapterOf(s.ci).id !== 'space') break;
    for (const o of s.obstacles) {
      if (o.type !== 'B' || !o.mesh || o.gone || o.down) continue;
      const far = o.d - run.d + (i > run.i ? run.seg.len : 0);
      const h = Math.max(0, Math.min(1, (far - 27) / 17));
      const m = o.mesh;
      m.visible = h < 1;
      m.position.set(o.x + h * h * 9, h * 26, -o.d - h * 12);
      m.rotation.set(h * 5, 0, h * 3);
      m.updateMatrix();
      m.updateMatrixWorld(true);
      if (h > 0 && h < 1 && Math.random() < 0.7) burst(m.getWorldPosition(v2), 1, ['#ff7a1a', '#ffd27a'], 2, 0.42);
      if (h === 0) { o.down = true; if (far > 12) { burst(m.getWorldPosition(v2), 16, ['#ff7a1a', '#ffd27a', '#8a7f78'], 9, 0.3); shake = Math.max(shake, 0.22); if (mode === 'run') sound.play('rock'); } }
    }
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
  framed = performance.now();
  pad();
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
// A game controller: the stick or the arrows to move, A to jump, B to duck, Start for a break.
let held = '';
function act(what) { if (race) race.did = true; run.input(what); }
function pad() {
  const g = navigator.getGamepads?.().find?.((q) => q?.connected);
  if (!g) return;
  const b = (i) => !!g.buttons[i]?.pressed;
  const [x, y] = g.axes;
  const what = b(14) || x < -0.55 ? 'left' : b(15) || x > 0.55 ? 'right' : b(12) || b(0) || y < -0.65 ? 'jump' : b(13) || b(1) || y > 0.65 ? 'slide' : b(9) ? 'pause' : '';
  if (what !== held) { held = what; if (what === 'pause') { if (mode === 'run') pause(); } else if (what && mode === 'run' && (!race || performance.now() > race.start)) act(what); else if (b(0) && mode === 'over') $('#again').click(); }
}

const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'jump', KeyW: 'jump', Space: 'jump', ArrowDown: 'slide', KeyS: 'slide' };
addEventListener('keydown', (e) => {
  if (e.code === 'Escape' || e.key === 'Escape') { back(); return; }
  if (e.target.matches?.('input')) return;
  if (e.code === 'KeyM') { $('#mute').click(); return; }
  if (race && /^Digit[1-4]$/.test(e.code)) { social.room?.say(Number(e.code[5]) - 1); return; }
  if (mode === 'watch' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) { swap(e.code === 'ArrowLeft' ? 1 : -1); return; }
  // A thumb still jumping when he falls must not press the button that has just appeared.
  if (/^(Space|Enter|NumpadEnter)$/.test(e.code) && (mode === 'over' || mode === 'win' || mode === 'raced') && performance.now() - since < 900) { e.preventDefault(); return; }
  if (e.code === 'KeyP' || /^[pPפ]$/.test(e.key)) { if (mode === 'paused' || !$('#paused').hidden) resume(); else if (mode === 'run') pause(); return; }
  if (mode !== 'run' || !KEYS[e.code] || (race && performance.now() < race.start)) return;
  e.preventDefault();
  if (!e.repeat) act(KEYS[e.code]);
});

addEventListener('keyup', (e) => { if (e.code === 'Space' && (mode === 'over' || mode === 'win' || mode === 'raced') && performance.now() - since < 900) e.preventDefault(); });
// Escape closes what is on top, and in a run it stops the clock. It never throws anybody out of a run, a result or a room.
function back() {
  if (!$('#how').hidden) { how(false); return; }
  if (!$('#board').hidden || !$('#room').hidden) { social.escape(); return; }
  if (!$('#locker').hidden) { player.shut(); return; }
  if (mode === 'paused' || !$('#paused').hidden) resume(); else if (mode === 'run') pause(); else if (mode === 'over') $('#again').focus({ preventScroll: true }); else if (mode === 'menu') { tab('home'); pick(0); }
}
let asked2 = null;
function how(open) {
  if (open) asked2 = document.activeElement;
  $('#how').hidden = !open;
  if (open) $('#how .big').focus({ preventScroll: true }); else asked2?.focus?.({ preventScroll: true });
}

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
  if (!race || performance.now() > race.start) act(what);
});
const lift = () => { from = null; };
view.addEventListener('pointerup', lift);
view.addEventListener('pointercancel', lift);
addEventListener('contextmenu', (e) => { if (e.target === view) e.preventDefault(); });

function pause() {
  if (mode !== 'run' || (ending && !race)) return;
  if (race) { veil(true); return; }
  show('paused'); $('#paused .restart').hidden = false; $('#p-race').hidden = true; sound.stop(); $('#resume').focus({ preventScroll: true });
}
// In a race the others go on running, and so does he: the card only asks whether to leave.
function veil(on) { $('#paused').hidden = !on; $('#paused .restart').hidden = on; $('#p-race').hidden = !on; if (on) $('#resume').focus({ preventScroll: true }); }
function resume() {
  if (race && mode === 'run') { veil(false); return; }
  if (mode !== 'paused') return; show('run'); sound.wake(); if (!race || performance.now() > race.start) sound.start(); last = performance.now(); wake();
}
// A race goes on while this page is behind another one.
// Some browsers stop drawing a page without telling it that it is hidden, so the pictures themselves are watched.
let away = 0;
let behind = 0;
let unseen = -9999;
let framed = 0;
const asleep = () => document.hidden || (!api.still && performance.now() - framed > 700);
// In such a page movements of the design stand still in their first moment, half see-through. There they are left out.
every(100, () => {
  if (asleep() && !api.still) unseen = performance.now();
  document.body.classList.toggle('idle', performance.now() - unseen < 3500);
  if (!run || !asleep() || (race ? !(mode === 'run' || mode === 'watch' || mode === 'raced') : document.hidden || mode === 'paused' || mode === 'win' || !last)) { behind = 0; return; }
  const now = performance.now();
  let left = behind ? Math.min(2.5, (now - behind) / 1000) : 0.1;
  behind = now;
  if (race && performance.now() > race.start) away += left;
  for (; left > 0.001; left -= 0.033) tick(Math.min(0.033, left));
  // Not hidden, only not asked for pictures: then the pictures come from here.
  if (!document.hidden) { draw(); prep(); world.work(3); }
});

$('#pause').addEventListener('click', pause);
$('#resume').addEventListener('click', resume);
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (!race) pause(); sound.stop(); } else { last = performance.now(); if (mode === 'run' || mode === 'watch') sound.start(); wake(); } });
const muteLook = () => $('#mute').setAttribute('aria-pressed', String(saved.mute));
$('#mute').addEventListener('click', () => { saved.mute = !saved.mute; sound.setMuted(saved.mute); muteLook(); save(); $('#mute').blur(); });
$('#play').addEventListener('click', () => begin());
$('#go').addEventListener('click', () => begin());
$('#daily').addEventListener('click', () => begin({ daily: true }));
$('#endless').addEventListener('click', () => begin({ endless: true }));
$('#tab-home').addEventListener('click', () => { tab('home'); pick(0); });
$('#tab-solo').addEventListener('click', () => tab('solo'));
$('#rules').addEventListener('click', () => how(true));
$('#how .big').addEventListener('click', () => how(false));
$('#cam-prev').addEventListener('click', () => swap(-1));
$('#cam-next').addEventListener('click', () => swap(1));
$('#cam-home').addEventListener('click', () => social.leave());
document.querySelectorAll('.to-home').forEach((b) => b.addEventListener('click', () => { if (race) social.leave(); else home(); }));
$('#more').addEventListener('click', () => begin({ endless: true }, false));
$('#again').addEventListener('click', () => (run.endless ? begin({ endless: true }, false) : daily ? begin({ daily: true }, false) : begin({ ...run.again(), worth: run.score }, false)));
document.querySelectorAll('.restart').forEach((b) => b.addEventListener('click', () => { begin({ stage: setup.stage, daily: !!daily, endless: run.endless }, false); }));
// A picture to send: he in front, the world behind him, the numbers on top.
document.querySelectorAll('.shot').forEach((b) => b.addEventListener('click', async () => {
  const label = b.textContent;
  const told = b.closest('section').querySelector('.told');
  b.disabled = true;
  b.textContent = 'מצלם...';
  told.textContent = '';
  try {
    const c = chapterOf(run.seg.ci);
    const back = pose();
    draw();
    const file = new File([await resultCard(gl.domElement, { score: run.score.toLocaleString('en-US'), line: run.state === 'win' ? 'סיימתי את כל ארבעת השלבים' : run.endless ? `${Math.round(run.dist).toLocaleString('en-US')} מטר בלי סוף` : daily ? `מסלול היום, עד ${c.title}` : `הגעתי עד ${c.title}`, note: 'תעקפו אותי?' }).finally(back)], 'mirutz-hahaim.jpg', { type: 'image/jpeg' });
    const url = 'https://www.amirshaul.online/game';
    const text = `עשיתי ${run.score.toLocaleString('en-US')} נקודות במירוץ החיים של אמיר שאול. תעקפו אותי?`;
    if (touch.matches && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text: `${text} ${url}` }); told.textContent = 'נשלח. עכשיו תורם לנסות.'; } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      const copied = await navigator.clipboard?.writeText(`${text} ${url}`).then(() => true, () => false);
      told.textContent = `התמונה נשמרה בתיקיית ההורדות${copied ? ', והטקסט עם הקישור הועתק. נשאר להדביק.' : '.'}`;
    }
  } catch (e) { told.textContent = e.name === 'AbortError' ? 'השיתוף בוטל.' : 'השיתוף לא הצליח. אפשר לנסות שוב, או לצלם את המסך.'; }
  b.disabled = false;
  b.textContent = label;
  last = performance.now();
  wake();
}));
// He turns round for the picture.
function pose() {
  const seg = tape.length ? tape[Math.max(0, tape.length - 60)].seg : run.seg;
  const h = (seg.heading * Math.PI) / 2;
  // A place with road ahead of him and nothing in the way
  const d = Math.max(4, Math.min(tape.length ? tape[Math.max(0, tape.length - 60)].d : run.d, seg.len - 46));
  const near = [...seg.obstacles, ...seg.items].filter((o) => o.mesh?.visible && Math.abs(o.d - d + 0.5) < 5);
  near.forEach((o) => { o.mesh.visible = false; });
  onRoad(d, 0, 0, v1, seg);
  runner.root.position.set(v1.x, 0, v1.z);
  runner.root.rotation.y = h + Math.PI;
  runner.root.visible = true;
  foot.position.set(v1.x, 0.016, v1.z);
  monster.root.visible = false;
  monster.shadow.visible = false;
  for (const r of rivals.values()) { r.runner.root.visible = false; r.ring.visible = false; r.tag.visible = false; }
  for (let i = 0; i < 30; i += 1) runner.animate(0.05, { speed: 0, y: 0, vy: 0, slide: 0, lean: 0, state: 'run', hurt: 0, menu: true, t: clock });
  if (camera.view) camera.clearViewOffset();
  forward(h, v2);
  // He stands on the left, so that the title has room beside his head.
  camera.position.set(v1.x - v2.x * 3.6 + v2.z * 0.25, 1.35, v1.z - v2.z * 3.6 - v2.x * 0.25);
  // The card shows the middle of the picture; he has to fit into that part from head to foot.
  const part = Math.min(1, (1010 / 1080) * (W / H));
  camera.fov = Math.min(110, (Math.atan(1.22 / 3.67 / part) * 360) / Math.PI);
  camera.lookAt(v1.x - v2.z * 0.52, 0.86, v1.z + v2.x * 0.52);
  camera.updateProjectionMatrix();
  sky.dome.position.copy(camera.position);
  // The light comes from behind the camera for once.
  sky.dir.set(-sky.dir.x, sky.dir.y, -sky.dir.z);
  sky.follow(v1.x, v1.z, 0, 0);
  return () => near.forEach((o) => { o.mesh.visible = true; });
}

/* ------------------------------------------------------------- start -- */
const api = { auto: false, still: import.meta.env.DEV && location.hash.includes('still') };

// The road tests itself with a tiny copy of every material, so nothing stalls mid-run.
function rehearse() {
  const s = new THREE.Scene();
  const g = new Kit();
  const all = [...new Set(Object.values(PLACE).flatMap((p) => p.needs)), 'ray', 'jelly', 'gloss', 'chrome', 'rubber', 'glass', 'sign', 'glow', 'shade', 'mark'];
  all.forEach((n) => g.box(n, 0, 0, 0, 0.1, 0.1, 0.1));
  [...g.meshes(), ...samples()].forEach((m) => s.add(m));
  gl.setRenderTarget(lens ? lens.main : null);
  const done = gl.compileAsync(s, camera, scene).catch(() => {});
  const main = gl.compileAsync(scene, camera).catch(() => {});
  gl.setRenderTarget(null);
  return Promise.all([done, main]).then(() => g.parts.clear());
}

function picture(canvas) {
  gl = new THREE.WebGLRenderer({ canvas, antialias: level === 0, powerPreference: 'high-performance', stencil: false });
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFShadowMap;
  gl.toneMapping = THREE.ACESFilmicToneMapping;
}
// The picture is here again after the browser had taken it away.
function restored() { sky.relight(); size(); sky.step(0.001, scene.environmentRotation.y); draw(); wake(); }
// The browser did not give it back: a new, light one takes its place, and the race goes on.
const POSTER = '/race/3/card-run.webp';
const holdOn = () => { if (!race) pause(); };
function anew() {
  const canvas = under(view);
  const old = gl;
  level = 0;
  try { picture(canvas); } catch (e) { canvas.remove(); gl = old; throw e; }
  lens = null;
  sky.gl = gl;
  sky.sun.shadow.mapSize.setScalar(1024);
  sky.sun.shadow.map = null;
  keeper(canvas, { poster: POSTER, hold: holdOn, back: restored });
  restored();
}

async function boot() {
  pulse();
  level = await carry(guess(), !!asked);
  try {
    picture(view);
  } catch {
    $('#menu').hidden = true;
    $('#hud').hidden = true;
    $('#sorry').hidden = false;
    // The friends who wait in the room are told why he does not appear.
    const code = readCode(new URLSearchParams(location.search).get('room'));
    if (code) { const door = new Door(code, { flat: true, change: () => {} }); addEventListener('pagehide', () => door.close()); }
    return;
  }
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
  life = new Life(scene, level);
  player = new Player(saved, save, { toast: gift, sound: () => sound.play('medal'), hat: (h) => runner.hat(h) });
  runner.hat(saved.hat);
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
  keeper(view, { poster: POSTER, hold: holdOn, back: restored, anew });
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
  fresh({ from: 0, stage: 0, tutorial: !saved.seen });
  await runner.dress('school');
  tick(0.016);
  await step(Promise.race([rehearse(), new Promise((ok) => { setTimeout(ok, 6000); })]));
  clearInterval(pump);
  while (prep());
  social = new Social(game);
  for (const q of ['#friends', '#tab-solo', '#medals', '#closet']) $(q).disabled = false;
  button.disabled = false;
  button.textContent = 'מתחילים לרוץ';
  if (import.meta.env.DEV) window.__game = Object.defineProperties(Object.assign(api, { tick, begin, fresh, show: draw, prep, home, pick, tab, watch, swap, pose, player, life, eye, saved, haunt, fake: (on) => { race = on ? { start: 0, done: true, over: false, mine: 0.05 } : null; }, tape: () => tape, race: () => race, ghost: () => ghost, setRivals, info: () => gl.info, pace: () => ({ beat, mean, rung, settled, scale, ratio }), sound, social, rivals, camera, scene, runner, crowd, world, sky, THREE }), { run: { get: () => run }, mode: { get: () => mode }, lens: { get: () => lens } });
  last = performance.now();
  tick(0.016);
  draw();
  document.body.classList.add('ready');
  social.arrive();
  wake();
}
boot();
