// SWORD OF THE THREE LANDS: find the sigil in each land, beat the Carapace Thief, draw the sword.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { U, ps1Mat, PS1Pipeline, makeSky, makeTextures } from './ps1.js';
import { World, BIOMES, HUB, HUB_H } from './world.js';
import { Input, Player, CameraRig } from './player.js';
import { Enemies } from './enemies.js';
import { Projectiles } from './projectiles.js';
import { Boss } from './boss.js';
import { Castle } from './castle.js';
import { Fx } from './fx.js';
import { Hud } from './hud.js';
import { audio, sfx } from './audio.js';
import { TextBox, Story } from './story.js';
import { NPCs } from './npcs.js';
import { introBeats, talkBeats, PIP } from './scenes.js';

const $ = (id) => document.getElementById(id);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const qs = new URLSearchParams(location.search);
const seed = (parseInt(qs.get('seed'), 10) || 1 + Math.floor(Math.random() * 99998)) >>> 0;
$('seed').textContent = `WORLD ${seed}`;

// ---------------------------------------------------------------- renderer
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
const pipe = new PS1Pipeline(renderer);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 420);
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  pipe.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---------------------------------------------------------------- world, hero, critters
const T = makeTextures();
const world = new World(seed, T);
scene.add(world.group);
const sky = makeSky();
scene.add(sky);
const hud = new Hud(BIOMES);
const input = new Input(canvas);
const fx = new Fx(scene, world, T);

const [gltf, moveData, folkGltf] = await Promise.all([
  new GLTFLoader().loadAsync('assets/hero.glb'),
  fetch('assets/moves.json').then((r) => r.json()),
  new GLTFLoader().loadAsync('assets/folk.glb'),
]);
const heroRest = {};
gltf.scene.traverse((o) => { if (o.isBone && (o.name === 'hips' || o.name === 'root')) heroRest[o.name] = o.position.clone(); });
const player = new Player(gltf, sfx, moveData.moves);
scene.add(player.root, player.blob);
player.spawn(world.start, Math.PI);
const rig = new CameraRig(camera);
const enemies = new Enemies(scene, world, fx, seed);
const proj = new Projectiles(scene, world, fx, T);
enemies.proj = proj;
const boss = new Boss(scene, world, fx, enemies, proj, sfx);
const castle = new Castle(scene, world, fx, T);
const npcs = new NPCs(scene, world, folkGltf, gltf.animations, heroRest);
const box = new TextBox(sfx);
hud.hearts(player.hearts, player.maxHearts);

// fairy companion
const fairy = new THREE.Group();
fairy.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.045, 0), ps1Mat({ color: 0xeaf6ff, emissive: true, fog: false })));
const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0x9fd8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
halo.scale.setScalar(0.5);
fairy.add(halo);
const wingMat = ps1Mat({ map: T.wing, color: 0xd8f0ff, emissive: true, alphaTest: 0.5, side: THREE.DoubleSide, fog: false });
const wings = [-1, 1].map((s) => {
  const w = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.07).translate(s * 0.05, 0.02, 0), wingMat);
  fairy.add(w);
  return w;
});
fairy.position.copy(player.pos).add(V(0.5, 1.3, 0));
scene.add(fairy);

const marker = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.3, 4).rotateX(Math.PI), ps1Mat({ color: 0xff5040, emissive: true, fog: false }));
marker.visible = false;
scene.add(marker);

// grass cuttings
const bits = Array.from({ length: 48 }, () => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.1), ps1Mat({ color: 0x5aa83a, side: THREE.DoubleSide }));
  m.visible = false;
  m.userData = { v: V(0, 0, 0), life: 0 };
  scene.add(m);
  return m;
});
let bitI = 0;
function burst(p) {
  for (let i = 0; i < 6; i++) {
    const b = bits[bitI++ % bits.length];
    b.position.copy(p);
    b.userData.v.set(rnd(-1.5, 1.5), rnd(2, 4.5), rnd(-1.5, 1.5));
    b.userData.life = 0.9;
    b.visible = true;
  }
}

// hearts: drops fall and fade; platform rewards float and stay
const heartShape = new THREE.Shape();
heartShape.moveTo(0, -0.12);
heartShape.bezierCurveTo(-0.02, -0.08, -0.16, -0.02, -0.14, 0.06);
heartShape.bezierCurveTo(-0.12, 0.14, -0.02, 0.13, 0, 0.06);
heartShape.bezierCurveTo(0.02, 0.13, 0.12, 0.14, 0.14, 0.06);
heartShape.bezierCurveTo(0.16, -0.02, 0.02, -0.08, 0, -0.12);
const heartGeo = new THREE.ShapeGeometry(heartShape, 3);
const heartMat = ps1Mat({ color: 0xff3048, emissive: true, side: THREE.DoubleSide });
const pickups = [];
function spawnHeart(p, still = false) {
  const m = new THREE.Mesh(heartGeo, heartMat);
  m.position.copy(p);
  m.userData = { vy: still ? 0 : 4, life: still ? Infinity : 18, still, base: p.y };
  if (still) m.scale.setScalar(1.8);
  scene.add(m);
  pickups.push(m);
}
world.rewards.forEach((p) => spawnHeart(p, true));

// weather: snow (cold biome) and rain (storm)
const snowN = 700;
const snowGeo = new THREE.BufferGeometry();
snowGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(snowN * 3).map(() => (Math.random() - 0.5) * 40), 3));
const snowMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.09, transparent: true, opacity: 0, depthWrite: false });
const snow = new THREE.Points(snowGeo, snowMat);
snow.frustumCulled = false;
scene.add(snow);
const rainN = 1400;
const rainPos = new Float32Array(rainN * 6);
for (let i = 0; i < rainN; i++) { const x = rnd(-22, 22), y = rnd(-6, 16), z = rnd(-22, 22); rainPos.set([x, y, z, x - 0.12, y - 0.7, z], i * 6); }
const rainGeo = new THREE.BufferGeometry();
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rainMat = new THREE.LineBasicMaterial({ color: 0xa8b8d8, transparent: true, opacity: 0, depthWrite: false });
const rain = new THREE.LineSegments(rainGeo, rainMat);
rain.frustumCulled = false;
scene.add(rain);

// props flying between sockets (shield steal / return)
const flights = [];
function flyProp(g, toFn, dur, onDone) {
  g.updateWorldMatrix(true, false);
  const from = g.matrixWorld.clone();
  g.removeFromParent();
  scene.add(g);
  g.matrix.copy(from);
  g.matrixWorldNeedsUpdate = true;
  flights.push({ g, from, toFn, t: 0, dur, onDone });
}
function updateFlights(dt) {
  for (let i = flights.length - 1; i >= 0; i--) {
    const f = flights[i];
    f.t += dt;
    const k = Math.min(1, f.t / f.dur), e = k * k * (3 - 2 * k);
    const p0 = V(0, 0, 0), q0 = new THREE.Quaternion(), s0 = V(0, 0, 0), p1 = V(0, 0, 0), q1 = new THREE.Quaternion(), s1 = V(0, 0, 0);
    f.from.decompose(p0, q0, s0);
    f.toFn().decompose(p1, q1, s1);
    const p = p0.lerp(p1, e).add(V(0, Math.sin(Math.PI * k) * 1.6, 0));
    const q = q0.slerp(q1, e).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), (1 - e) * Math.PI * 6));
    f.g.matrix.compose(p, q, s0.lerp(s1, e));
    f.g.matrixWorldNeedsUpdate = true;
    if (Math.random() < 0.6) fx.sprite(p, 0xfff2b0, { life: 0.3, size: 0.3 });
    if (k >= 1) { flights.splice(i, 1); f.onDone?.(); }
  }
}
const shieldOnBoss = () => boss.shieldSocket.matrixWorld.clone().multiply(new THREE.Matrix4().makeScale(2.2, 2.2, 2.2)).multiply(player.shieldRestInv);
const shieldOnHero = () => { const s = player.sockets.shieldBack; return s.bone.matrixWorld.clone().multiply(player.boneInv(s.bone)).multiply(s.M); };

// ---------------------------------------------------------------- state
const G = { state: 'title', time: 0, visited: [false, false, false], got: [false, false, false],
  region: null, cand: null, candT: 0, endT: 0, denyT: 0, hitstop: 0, slow: 0, combo: 0, comboT: 0, kills: 0, tip: null,
  bossStarted: false, bossDone: false, storm: 0, stormWant: 0, lightT: 5, flashT: 0, thunderT: -1, cine: null, lastPhase: 0,
  fairy: null, talking: null, swordDrawn: false, beastsDone: false, hasBow: false, adv: false };
const atm = { fog: new THREE.Color(...HUB.fog), zen: new THREE.Color(...HUB.zen), near: HUB.near, far: HUB.far,
  sun: new THREE.Color(...HUB.sun), amb: new THREE.Color(...HUB.amb), snow: 0 };
const NIGHT = { fog: [0.07, 0.08, 0.13], zen: [0.02, 0.02, 0.05], near: 10, far: 70, sun: [0.28, 0.3, 0.45], amb: [0.17, 0.18, 0.28] };
window.__game = { G, world, player, rig, enemies, boss, castle, proj, fx, seed, npcs, box,
  tp: (x, z) => player.spawn(V(x, world.ground(x, z), z), player.facing), grab: (k) => grab(k) };
$('loading').classList.add('hidden');

// ---------------------------------------------------------------- combat wiring
function onPlayerHit(e, m) {
  G.hitstop = Math.max(G.hitstop, m.dmg >= 2 ? 0.09 : 0.055);
  G.combo++;
  G.comboT = 1.8;
  hud.combo(G.combo);
  fx.shake = Math.max(fx.shake, 0.2 + 0.12 * m.dmg);
  sfx('hit');
}
player.hooks.hit = (m, i, set) => {
  if (!set.cut) { set.cut = true; const cut = world.cutTufts(player.pos, player.facing); cut.forEach(burst); if (cut.length) sfx('cut'); }
  enemies.hitTest(player, m, i, set, (e) => onPlayerHit(e, m));
  if (proj.swordDeflect(player, m, enemies)) { G.hitstop = Math.max(G.hitstop, 0.06); }
};
player.hooks.ring = (m) => {
  const p = player.pos.clone().addScaledVector(player.F, 0.7);
  fx.ring(p, 0xfff0c0, m.range, 0.45);
  fx.dust(p, 8);
  fx.shake = Math.max(fx.shake, m.shake || 0.6);
  sfx('slam', { vol: 0.7 });
};
player.hooks.plunge = (pm) => {
  const r = pm?.slam ?? 3.4;
  const m = { range: r, arc: 360, dmg: 3, kb: 9, up: 6, tech: true };
  enemies.hitTest(player, m, 0, new Set(), (e) => onPlayerHit(e, m));
  world.cutTufts(player.pos, player.facing).forEach(burst);
  fx.ring(player.pos.clone(), pm?.tech ? 0xffb060 : 0xfff0c0, r + 0.8, 0.5);
  fx.dust(player.pos.clone(), 12);
  fx.shake = 1.1;
  G.hitstop = Math.max(G.hitstop, 0.07);
  sfx('slam');
};
player.hooks.blade = (b, t, on) => { fx.trailPush(b, t, on); G.tip = t; };
player.hooks.charging = (t, kind) => {
  const full = t > (player.chg?.ctx === 'ground' ? 1.1 : 0.45);
  const at = kind === 'tech' ? player.pos.clone().add(V(0, 0.25, 0)) : G.tip;
  if (at && Math.random() < 0.7) {
    const c = kind === 'tech' ? (full ? 0xff6a20 : 0xffb060) : (full ? 0xfff2a0 : 0x9fd8ff);
    fx.sprite(at.clone().add(V(rnd(-0.15, 0.15), rnd(0, 0.2), rnd(-0.15, 0.15))), c, { life: 0.25, size: 0.2 + Math.min(t, 1.2) * 0.3, v: V(0, 1.2, 0) });
  }
  if (full && player.chg && !player.chg.pinged) { player.chg.pinged = true; sfx('charged'); }
};
player.hooks.move = (name) => { if (moveData.moves[name]?.charged) sfx('whoosh', { vol: 1.2, rate: 0.8 }); };
player.hooks.land = (v) => { if (v < -6) { fx.dust(player.pos.clone(), 5); sfx('land'); } };
player.hooks.dodge = () => fx.dust(player.pos.clone(), 4);
player.hooks.roll = () => { fx.dust(player.pos.clone(), 5); sfx('roll'); };
player.hooks.bounce = () => { fx.dust(player.pos.clone(), 6, 0xffd0d8); sfx('bounce'); };
player.hooks.draw = () => { sfx('draw'); if (G.tip) fx.sparks(G.tip.clone(), 0xffffff, 6, 3); };
player.hooks.sheathe = () => sfx('sheathe');
player.hooks.block = (heavy) => {
  const p = player.pos.clone().addScaledVector(player.F, 0.4).add(V(0, 0.65, 0));
  fx.sparks(p, 0xffffff, heavy ? 14 : 9, 6);
  fx.shake = Math.max(fx.shake, heavy ? 0.6 : 0.3);
  G.hitstop = Math.max(G.hitstop, 0.06);
  sfx('block');
};
player.hooks.hurt = (dmg, heavy, dead) => {
  hud.hearts(player.hearts, player.maxHearts);
  hud.flash('hurt', 0.7);
  fx.shake = Math.max(fx.shake, heavy ? 1 : 0.5);
  G.hitstop = Math.max(G.hitstop, 0.06);
  G.combo = 0;
  hud.combo(0);
  sfx(dead ? 'faint' : 'hurt');
  if (dead) hud.banner('YOU FAINTED', '');
};
player.hooks.dead = () => {
  hud.flash('flash', 1.2);
  player.revive(world.start.clone(), Math.PI);
  rig.yaw = 0; rig.snap = true;
  hud.hearts(player.hearts, player.maxHearts);
  for (const e of enemies.list) if (!e.dead && !e.isBoss && !e.summoned) { e.state = 'idle'; e.pos.copy(e.home); e.pos.y = world.terrain(e.home.x, e.home.z); }
  hud.banner(HUB.name, 'Back on your feet');
};
enemies.onKill = () => { G.slow = Math.max(G.slow, 0.22); G.kills++; sfx('kill'); };
enemies.onExplode = (e, c) => {
  sfx('pop');
  if (player.hearts < player.maxHearts ? Math.random() < 0.4 : Math.random() < 0.12) spawnHeart(c.clone());
};
enemies.onClank = () => {
  sfx('clank');
  G.hitstop = Math.max(G.hitstop, 0.05);
  player.hv.addScaledVector(player.F, -2.5);
  if (G.time - (G.clankT || -9) > 6) { G.clankT = G.time; hud.toast('GUARDED. KICK IT (K / RT)'); }
};
enemies.onFire = () => sfx('fire', { vol: 0.8 });
proj.onDeflect = () => { sfx('deflect'); G.hitstop = Math.max(G.hitstop, 0.04); };
proj.onReflectHit = (e) => { onPlayerHit(e, { dmg: 2 }); };

// boss wiring
boss.hooks.hp = (hp, max) => hud.bossBar(true, 'CARAPACE THIEF', hp / max);
boss.hooks.clank = () => { sfx('clank'); G.hitstop = Math.max(G.hitstop, 0.05); player.hv.addScaledVector(player.F, -3); if (G.time - (G.bclankT || -9) > 5) { G.bclankT = G.time; hud.toast('IT HAS YOUR SHIELD. HIT ITS BACK, OR KICK IT'); } };
boss.hooks.swing = () => sfx('swing', { rate: 0.6, vol: 1.3 });
boss.hooks.leap = () => sfx('whoosh', { rate: 0.6, vol: 1.2 });
boss.hooks.slam = (p) => { fx.ring(p, 0xc070ff, 4, 0.5); fx.dust(p, 14, 0x6a5a48); fx.shake = Math.max(fx.shake, 1); sfx('slam'); };
boss.hooks.fire = () => sfx('fire', { rate: 0.7, vol: 1.2 });
boss.hooks.wave = () => { sfx('roar', { rate: 1.1 }); hud.toast('IT CALLS ITS SWARM'); };
boss.hooks.stagger = () => { sfx('clank', { rate: 0.7 }); hud.toast('STAGGERED. GO!'); };
boss.hooks.phase2 = () => { sfx('roar', { rate: 0.85 }); fx.shake = 1.2; hud.toast('IT\'S FURIOUS'); };
boss.hooks.dying = () => { G.slow = 2.2; sfx('roar', { rate: 0.7 }); audio.music(null, 2); };
boss.hooks.defeated = (c) => {
  sfx('kill', { rate: 0.6, vol: 1.4 });
  G.bossDone = true;
  hud.bossBar(false);
  startCine('victory');
};

function updateLock(inp) {
  if (inp.lockPressed) {
    const fx_ = -Math.sin(rig.yaw), fz_ = -Math.cos(rig.yaw);
    let best = null, bs = 1e9;
    for (const e of enemies.alive()) {
      const dx = e.pos.x - player.pos.x, dz = e.pos.z - player.pos.z, d = Math.hypot(dx, dz);
      if (d > (e.isBoss ? 30 : 16)) continue;
      const s = d * (1.7 - (dx * fx_ + dz * fz_) / (d || 1)) * (e.isBoss ? 0.5 : 1);
      if (s < bs) { bs = s; best = e; }
    }
    if (best) { player.target = best; sfx('lock'); } else rig.recenter = 0.35;
    G.lockHold = true;
  }
  if (!inp.lockHeld) { player.target = null; G.lockHold = false; }
  else if (G.lockHold && !player.target) {
    const n = enemies.nearest(player.pos, 10);
    if (n) player.target = n;
  }
  marker.visible = !!player.target;
  if (player.target) {
    const c = player.target.center;
    marker.position.set(c.x, c.y + 0.75 * player.target.T.scale * (player.target.isBoss ? 1.6 : 1) + Math.sin(G.time * 6) * 0.06, c.z);
    marker.rotation.y += 0.08;
  }
}

// ---------------------------------------------------------------- flow
function lockPointer() { canvas.requestPointerLock?.()?.catch?.(() => {}); }
canvas.addEventListener('click', () => { audio.init(); if (G.state === 'play') lockPointer(); else if (G.state === 'pause') setPause(false); else if (G.state === 'cine') G.click = true; });
npcs.onHail = (n) => { hud.toast(`${n.f.name}: "IT'S THE HERO!"`); sfx('blip', { rate: n.f.voice }); };
document.addEventListener('pointerlockchange', () => {
  if (G.state === 'play' && document.pointerLockElement !== canvas && G.hadLock) setPause(true);
  G.hadLock = document.pointerLockElement === canvas;
});

function start() {
  audio.init();
  $('title').classList.add('hidden');
  hud.show(true);
  sfx('enter');
  audio.music('overworld');
  lockPointer();
  if (qs.has('skip')) { G.state = 'play'; afterIntro(); return; }
  startStory(introBeats(ctx), afterIntro);
}

function afterIntro() {
  const th = world.treehouse;
  rig.yaw = th.yaw + Math.PI; rig.pitch = 0.3; rig.snap = true;
  hud.banner(HUB.name, 'Find the 3 sigils');
}

// everything a storyboard needs
const ctx = { G, world, player, fx, sfx, hud, audio, camera, npcs, boss, castle, enemies, shot: (p, l, dt, k) => shot(p, l, dt, k) };

function startStory(beats, onDone, kind = 'story') {
  startCine(kind);
  G.cine.story = new Story(box, beats, () => {
    G.talking = null;
    G.fairy = null;
    endCine();
    onDone?.();
  });
}

function setPause(on) {
  G.state = on ? 'pause' : 'play';
  $('pause').classList.toggle('hidden', !on);
  if (!on) lockPointer();
}

function grab(k) {
  if (G.got[k]) return;
  G.got[k] = true;
  world.collect(k);
  hud.setSigil(k, true);
  const n = G.got.filter(Boolean).length;
  hud.banner(BIOMES[k].sigil, n === 3 ? 'The seal is broken. Go home.' : `${n} / 3`);
  hud.flash();
  sfx('sigil');
  player.hearts = player.maxHearts;
  hud.hearts(player.hearts, player.maxHearts);
}

// ---------------------------------------------------------------- cutscenes
function startCine(kind) {
  G.state = 'cine';
  G.cine = { kind, t: 0, f: {} };
  G.camLook = null;
  hud.letterbox(true);
  hud.prompt('');
  player.target = null;
  player.state = 'cine';
  player.hv.set(0, 0, 0);
  player.blocking = false;
  player.clearLayers(0.15);
}

function endCine() {
  G.state = 'play';
  G.cine = null;
  hud.letterbox(false);
  player.state = 'attack';   // so toFree doesn't think a combo is pending
  player.toFree(0.25);
  player.combo.t = 0;
  rig.yaw = Math.atan2(camera.position.x - player.pos.x, camera.position.z - player.pos.z);
  rig.snap = true;
  if (document.pointerLockElement !== canvas) lockPointer();
}

function shot(pos, look, dt, k = 6) {
  camera.position.lerp(pos, 1 - Math.exp(-dt * k));
  G.camLook = (G.camLook || look.clone()).lerp(look, 1 - Math.exp(-dt * k));
  camera.lookAt(G.camLook);
}

function updateCine(dt, gdt, adv) {
  const c = G.cine, f = c.f, P = player.pos, B = boss.e.pos;
  c.t += dt;
  const t = c.t;
  player.update(gdt, null, 0, world, enemies);
  boss.update(gdt, player, U.uTime.value);
  if (c.story) { c.story.update(dt, adv); return; }
  if (c.kind === 'steal') {
    if (!f.go) {
      f.go = true;
      if (player.hasShield) player.attach('Shield', 'shieldBack');
      player.setArmed(true);
      boss.emerge(V(f.at.x, 0, f.at.z), P);
      player.facing = Math.atan2(f.at.x - P.x, f.at.z - P.z);
      sfx('quake');
      audio.music(null, 1);
    }
    const toB = B.clone().sub(P).setY(0).normalize(), side = V(-toB.z, 0, toB.x);
    if (t < 1.6) { fx.shake = Math.max(fx.shake, 0.5); shot(P.clone().addScaledVector(toB, -4).add(V(0, 2.3, 0)), B.clone().add(V(0, 1.4, 0)), dt); }
    else if (t < 2.5) shot(B.clone().addScaledVector(side, 5).add(V(0, 0.7, 0)), B.clone().add(V(0, 2, 0)), dt, 8);
    else if (t < 4.2) { const mid = P.clone().lerp(B, 0.5); shot(mid.clone().addScaledVector(side, 6.5).add(V(0, 1.6, 0)), mid.add(V(0, 1, 0)), dt, 5); }
    else shot(P.clone().addScaledVector(toB, -4.5).add(V(0, 2.2, 0)), B.clone().add(V(0, 1.5, 0)), dt, 4);
    if (t > 1.4 && !f.roar) { f.roar = true; boss.state = 'cine'; sfx('roar'); fx.shake = 1; }
    if (t > 1.7 && !f.leap) { f.leap = true; boss.leapTo(P.clone().addScaledVector(toB, 2.9), 0.6); sfx('whoosh', { rate: 0.6 }); }
    if (t > 2.5 && !f.steal) {
      f.steal = true;
      sfx('steal');
      player.layer('Hurt', { ts: 1.2, fadeIn: 0.05, auto: true });
      flyProp(player.props.Shield, shieldOnBoss, 0.6, () => {
        boss.shieldSocket.add(player.props.Shield);
        player.props.Shield.matrix.copy(new THREE.Matrix4().makeScale(2.2, 2.2, 2.2).multiply(player.shieldRestInv));
        player.hasShield = false;
        fx.sparks(boss.shieldSocket.getWorldPosition(V(0, 0, 0)), 0xffffff, 10, 4);
        sfx('clank');
      });
    }
    if (t > 3.4 && !f.card) { f.card = true; sfx('roar', { rate: 0.9 }); hud.card('CARAPACE THIEF', 'It stole your shield'); audio.music('boss'); }
    if (t > 5.2) { boss.startFight(); hud.bossBar(true, 'CARAPACE THIEF', 1); endCine(); hud.toast('HIT IT FROM BEHIND. KICKS BREAK ITS GUARD'); }
  } else if (c.kind === 'victory') {
    if (!f.ret) {
      f.ret = true;
      flyProp(player.props.Shield, shieldOnHero, 1.1, () => {
        player.attach('Shield', 'shieldBack');
        player.hasShield = true;
        hud.banner('SHIELD RECOVERED', '');
        sfx('heart');
      });
    }
    const a = t * 0.4;
    if (t < 4) shot(P.clone().add(V(Math.sin(a) * 4, 1.8, Math.cos(a) * 4)), P.clone().add(V(0, 1, 0)), dt, 4);
    if (t > 2.2 && !f.storm) { f.storm = true; G.stormWant = 1; G.lightT = 0.3; audio.music('storm', 4); }
    if (t > 4 && !f.rise) { f.rise = true; castle.start(); sfx('castle'); sfx('quake'); }
    if (t >= 4) {
      const cc = castle.c.clone();
      const dir = cc.clone().setY(0).normalize();
      const eye = dir.clone().multiplyScalar(cc.length() - 70 - Math.min(t - 4, 10) * 1.5).add(V(0, world.terrain(0, 0) + 9, 0));
      shot(eye, V(cc.x, castle.base + 12 + Math.min(t - 4, 10) * 1.2, cc.z), dt, 2.5);
      if (Math.random() < dt * 14) {
        const live = enemies.list.filter((e) => !e.dead && !e.isBoss);
        const e = live[Math.floor(Math.random() * live.length)];
        if (e) fx.motes(e.center, () => castle.top, 2, 0x9a40ff);
      }
      if (t > 6 && t < 14 && Math.random() < dt * 0.6) sfx('quake', { vol: 0.6 });
    }
    if (t > 15 && !f.card) { f.card = true; hud.card('THE HIVE KEEP', 'The bugs built a castle'); }
    if (t > 18) { endCine(); hud.banner('NIGHT FALLS', 'Draw the sword'); }
  }
}

function beginEnding() {
  G.state = 'ending';
  G.endT = 0;
  hud.prompt('');
  hud.letterbox(true);
  player.target = null;
  player.state = 'cine';
  player.spawn(V(0, world.ground(0, 1.7, 10), 1.7), Math.PI);
  player.clearLayers(0.1);
  player.blocking = false;
  if (player.hasShield) player.attach('Shield', 'shieldBack');
  player.setArmed(true);
  world.takeSword();
  if (player.sword) player.sword.visible = false;
  if (player.legend) player.legend.visible = true;
  player.layer('Raise', { ts: 1, fadeIn: 0.2 });
  hud.flash();
  sfx('sword');
  G.flashT = 0.3;
  document.exitPointerLock?.();
}

function region(dt) {
  const r = world.region(player.pos.x, player.pos.z).idx;
  if (r === G.region) { G.cand = null; return; }
  if (r !== G.cand) { G.cand = r; G.candT = 0; }
  G.candT += dt;
  if (G.candT < 0.6 && G.region !== null) return;
  G.region = r;
  G.cand = null;
  if (r < 0) {
    const n = G.got.filter(Boolean).length;
    hud.banner(HUB.name, G.bossDone ? 'Draw the sword' : n === 3 ? 'The seal is broken' : `${n} / 3 sigils`);
  } else {
    const b = BIOMES[r];
    G.visited[r] = true;
    hud.banner(b.name, G.got[r] ? `${b.sigil.toLowerCase()} found` : `Find the ${b.sigil.toLowerCase()}`);
  }
}

function updatePlay(dt, gdt, inp) {
  G.time += dt;
  const nearSword = G.bossDone && !G.swordDrawn && Math.hypot(player.pos.x, player.pos.z) < 2.6 && player.pos.y > HUB_H + 1.2;
  const calm = player.state === 'free' && player.grounded && !player.target;
  const folk = calm ? npcs.near(player.pos) : null;
  hud.prompt(nearSword ? 'E / A  DRAW THE SWORD' : folk ? `E / A  TALK TO ${folk.f.name}` : '');
  if (nearSword && inp.use) { beginEnding(); return; }
  if (folk && inp.use) { startStory(talkBeats(ctx, folk, npcs.lines(folk, G))); return; }
  rig.input(inp, dt);
  updateLock(inp);
  player.update(gdt, inp, rig.yaw, world, enemies);
  enemies.update(gdt, player, G.time);
  boss.update(gdt, player, G.time);
  proj.update(gdt, player, enemies);

  if (!world.unlocked) {
    const d = Math.hypot(player.pos.x, player.pos.z);
    if (d < 7.8) {
      const k = 7.8 / Math.max(d, 1e-3);
      player.pos.x *= k; player.pos.z *= k;
      player.pos.y = Math.max(player.pos.y, world.ground(player.pos.x, player.pos.z, player.pos.y));
      if (G.time - G.denyT > 2) { G.denyT = G.time; hud.toast('SEALED. BRING THE 3 SIGILS'); sfx('deny'); }
    }
  } else if (!G.bossStarted && Math.hypot(player.pos.x, player.pos.z) < 13) {
    G.bossStarted = true;
    const toP = player.pos.clone().setY(0).normalize();
    startCine('steal');
    G.cine.f.at = toP.multiplyScalar(6.5);
    return;
  }
  rig.update(dt, player, world);
  region(dt);

  for (const s of world.shrines) {
    if (s.collected) continue;
    if (Math.hypot(player.pos.x - s.x, player.pos.z - s.z) < 1.7 && Math.abs(player.pos.y - s.y - 1) < 2.6) grab(s.k);
  }

  // footsteps on the gait phase
  if (player.state === 'free' && player.grounded && player.speed > 0.7) {
    const ph = player.phase % 0.5, prev = G.lastPhase % 0.5;
    if (ph < prev) sfx('step', { vol: Math.min(1.4, player.speed / 3) });
  }
  G.lastPhase = player.phase;
  if (player.sprinting && Math.random() < dt * 9) fx.dust(player.pos.clone(), 1);

  G.comboT -= dt;
  if (G.comboT <= 0 && G.combo) { G.combo = 0; hud.combo(0); }

  const fwd = Math.atan2(-Math.sin(rig.yaw), -Math.cos(rig.yaw));
  const rel = (x, z) => { const a = Math.atan2(x - player.pos.x, z - player.pos.z) - fwd; return Number.isFinite(a) ? a - 2 * Math.PI * Math.round(a / (2 * Math.PI)) : 0; };
  hud.compass([...world.shrines.map((s) => ({ rel: rel(s.x, s.z), on: !s.collected })), { rel: rel(0, 0), on: true }]);
  hud.time(G.time);
}

function updateEnding(dt) {
  G.endT += dt;
  player.update(dt, null, 0, world, enemies);
  const a = G.endT * 0.45, c = player.pos;
  camera.position.set(c.x + Math.sin(a) * 3.4, c.y + 1.2 + Math.min(G.endT, 4) * 0.25, c.z + Math.cos(a) * 3.4);
  camera.lookAt(c.x, c.y + 1.0, c.z);
  if (G.state === 'ending' && G.endT > 3.5) {
    G.state = 'end';
    const s = Math.floor(G.time);
    $('endstats').innerHTML = `TIME ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}<br>BUGS SMASHED ${G.kills}<br>WORLD ${seed}<br><br>THE HIVE KEEP AWAITS...`;
    $('end').classList.remove('hidden');
    hud.show(false);
  }
}

function updateFairy(dt, t) {
  if (G.fairy) {   // a storyboard is flying her
    fairy.position.lerp(G.fairy, 1 - Math.exp(-dt * 30));
    wings.forEach((w, i) => { w.rotation.y = (i ? -1 : 1) * (0.3 + Math.sin(t * 40) * 0.6); });
    fairy.lookAt(camera.position);
    U.uPtPos.value.copy(fairy.position);
    return;
  }
  const f = player.facing;
  let want = player.pos.clone().add(V(Math.cos(f) * -0.45, 1.25 + Math.sin(t * 2.3) * 0.08, -Math.sin(f) * -0.45 - Math.cos(f) * 0.1));
  if (player.target) want = player.target.center.add(V(0, 1.1 * player.target.T.scale * (player.target.isBoss ? 1.8 : 1) + Math.sin(t * 4) * 0.08, 0));
  else if (G.state === 'play' && player.speed < 0.2 && player.state === 'free') {
    G.idleT = (G.idleT || 0) + dt;
    if (G.idleT > 2.5) {
      const open = world.shrines.filter((s) => !s.collected);
      const tgt = open.length ? open.sort((a, b) => Math.hypot(a.x - player.pos.x, a.z - player.pos.z) - Math.hypot(b.x - player.pos.x, b.z - player.pos.z))[0] : { x: 0, z: 0 };
      want.addScaledVector(V(tgt.x - player.pos.x, 0, tgt.z - player.pos.z).normalize(), 1.1 + Math.sin(t * 3) * 0.2);
    }
  } else G.idleT = 0;
  fairy.position.lerp(want, 1 - Math.exp(-dt * 5));
  wings.forEach((w, i) => { w.rotation.y = (i ? -1 : 1) * (0.3 + Math.sin(t * 40) * 0.6); });
  fairy.lookAt(camera.position);
  U.uPtPos.value.copy(fairy.position);
}

function updateAtmosphere(dt, at) {
  const { w, hub } = world.weights(at.x, at.z);
  const ws = [hub, ...w.map((v) => v * (1 - hub))];
  const src = [HUB, ...BIOMES];
  const night = G.storm;
  const mix = (key) => [0, 1, 2].map((c) => src.reduce((s, b, i) => s + b[key][c] * ws[i], 0) * (1 - night) + NIGHT[key][c] * night);
  const num = (key) => src.reduce((s, b, i) => s + b[key] * ws[i], 0) * (1 - night) + NIGHT[key] * night;
  const k = 1 - Math.exp(-dt * 1.5);
  atm.fog.lerp(new THREE.Color(...mix('fog')), k);
  atm.zen.lerp(new THREE.Color(...mix('zen')), k);
  atm.sun.lerp(new THREE.Color(...mix('sun')), k);
  atm.amb.lerp(new THREE.Color(...mix('amb')), k);
  atm.near += (num('near') - atm.near) * k;
  atm.far += (num('far') - atm.far) * k;
  atm.snow += (ws[3] * (1 - night) - atm.snow) * k;
  // lightning
  const fl = Math.max(0, G.flashT);
  const flash = fl > 0 ? (Math.sin(fl * 60) > 0 ? 1 : 0.4) * Math.min(1, fl * 6) : 0;
  U.uFogCol.value.copy(atm.fog).lerp(new THREE.Color(0.75, 0.78, 0.95), flash * 0.6);
  U.uSunCol.value.copy(atm.sun).lerp(new THREE.Color(1.3, 1.3, 1.5), flash * 0.7);
  U.uAmb.value.copy(atm.amb).lerp(new THREE.Color(0.9, 0.92, 1.1), flash * 0.7);
  U.uFogNear.value = atm.near;
  U.uFogFar.value = atm.far;
  sky.material.uniforms.uZen.value.copy(atm.zen).lerp(new THREE.Color(0.6, 0.6, 0.85), flash * 0.8);
  renderer.setClearColor(atm.fog);
}

function updateWeather(dt) {
  G.storm += (G.stormWant - G.storm) * (1 - Math.exp(-dt * 0.35));
  G.flashT -= dt;
  if (G.storm > 0.4) {
    G.lightT -= dt;
    if (G.lightT <= 0) { G.lightT = rnd(4, 10); G.flashT = 0.28; G.thunderT = rnd(0.2, 1.2); }
  }
  if (G.thunderT > 0) { G.thunderT -= dt; if (G.thunderT <= 0) { sfx('thunder', { vol: 0.8 + G.storm * 0.4 }); fx.shake = Math.max(fx.shake, 0.25); } }
  const c = camera.position;
  rainMat.opacity = Math.min(0.6, G.storm * 0.7);
  rain.visible = rainMat.opacity > 0.02;
  if (rain.visible) {
    const a = rainGeo.attributes.position;
    for (let i = 0; i < rainN; i++) {
      let y = a.getY(i * 2) - dt * 22, x = a.getX(i * 2) - dt * 4;
      if (y < -6) y += 22;
      if (x < -22) x += 44;
      const z = a.getZ(i * 2);
      a.setXYZ(i * 2, x, y, z);
      a.setXYZ(i * 2 + 1, x - 0.12, y - 0.7, z);
    }
    a.needsUpdate = true;
    rain.position.set(c.x, c.y, c.z);
  }
  audio.amb('rain', G.storm * 0.9);
  audio.amb('wind', Math.max(atm.snow * 0.6, G.storm * 0.5));
}

function updateBits(dt) {
  for (const b of bits) {
    if (!b.visible) continue;
    const u = b.userData;
    u.life -= dt;
    u.v.y -= 9.8 * dt;
    b.position.addScaledVector(u.v, dt);
    b.rotation.x += dt * 9; b.rotation.y += dt * 7;
    if (u.life <= 0) b.visible = false;
  }
  for (let i = pickups.length - 1; i >= 0; i--) {
    const m = pickups[i], u = m.userData;
    u.life -= dt;
    if (u.still) m.position.y = u.base + Math.sin(G.time * 2.5 + i) * 0.12;
    else {
      const g = world.ground(m.position.x, m.position.z, m.position.y) + 0.35;
      u.vy -= 12 * dt;
      m.position.y = Math.max(g + Math.sin(G.time * 3 + i) * 0.06, m.position.y + u.vy * dt);
    }
    m.rotation.y += dt * 3;
    const c = player.pos.clone().add(V(0, 0.6, 0)), d = m.position.distanceTo(c);
    if (d < (u.still ? 1.2 : 2.6)) m.position.lerp(c, 1 - Math.exp(-dt * 8));
    if (d < 0.6 && !player.dead) {
      player.hearts = Math.min(player.maxHearts, player.hearts + (u.still ? player.maxHearts : 1));
      hud.hearts(player.hearts, player.maxHearts);
      fx.sparks(m.position.clone(), 0xff6070, 8, 3);
      sfx('heart');
      u.life = 0;
    }
    if (u.life <= 0) { scene.remove(m); pickups.splice(i, 1); }
  }
}

function updateSnow(dt) {
  snowMat.opacity = Math.min(0.9, atm.snow * 1.2);
  snow.visible = snowMat.opacity > 0.02;
  if (!snow.visible) return;
  const a = snowGeo.attributes.position, c = camera.position;
  for (let i = 0; i < snowN; i++) {
    let x = a.getX(i), y = a.getY(i) - dt * (1.2 + (i % 5) * 0.2);
    const z = a.getZ(i);
    x += Math.sin(y * 0.7 + i) * dt * 0.3;
    if (y < -12) y += 24;
    a.setXYZ(i, x, y, z);
  }
  a.needsUpdate = true;
  snow.position.set(Math.floor(c.x / 40) * 40, c.y, Math.floor(c.z / 40) * 40);
}

// ---------------------------------------------------------------- loop
let last = performance.now();
function frame(now) {
  tick(now);
  requestAnimationFrame(frame);
}
window.__game.step = (n = 1, ms = 1000 / 60) => { for (let i = 0; i < n; i++) tick(last + ms); };
window.__game.view = (ang = 0, dist = 2.6, h = 1.0) => {
  const p = player.pos, a = player.facing + ang;
  camera.position.set(p.x + Math.sin(a) * dist, p.y + h, p.z + Math.cos(a) * dist);
  camera.lookAt(p.x, p.y + 0.6, p.z);
  pipe.render(scene, camera);
};
window.__game.cam = (p, l) => { camera.position.set(...p); camera.lookAt(...l); pipe.render(scene, camera); };
function tick(now) {
  if (now < last) { last = now; return; }   // debug stepping ran ahead of real time: resync
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  let gdt = dt;
  if (G.hitstop > 0) { G.hitstop -= dt; gdt = 0; }
  else if (G.slow > 0) { G.slow -= dt; gdt = dt * 0.3; }
  const t = (U.uTime.value += gdt);
  const inp = input.poll();
  if (G.state === 'title') {
    if (inp.confirm) start();
    const a = t * 0.08;
    camera.position.set(Math.sin(a) * 20, HUB_H + 7, Math.cos(a) * 20);
    camera.lookAt(0, HUB_H + 2, 0);
    player.update(dt, null, 0, world, enemies);
  } else if (G.state === 'play') {
    if (inp.pause) setPause(true); else updatePlay(dt, gdt, inp);
  } else if (G.state === 'pause') {
    if (inp.pause || inp.confirm) setPause(false);
  } else if (G.state === 'cine') {
    updateCine(dt, gdt, inp.use || inp.confirm || inp.sword || inp.jump || G.click);
    G.click = false;
    enemies.update(gdt, player, U.uTime.value);
    proj.update(gdt, player, enemies);
  } else {
    updateEnding(dt);
    if (G.state === 'end' && inp.confirm) location.search = `?seed=${1 + Math.floor(Math.random() * 99998)}`;
    if (G.state === 'end' && inp.again) location.search = `?seed=${seed}`;
  }
  world.update(gdt, t);
  castle.update(gdt, t);
  npcs.update(dt, t, player, G, G.talking, box.typing);
  updateFlights(dt);
  fx.update(gdt, camera);
  updateFairy(dt, t);
  updateAtmosphere(dt, G.state === 'title' ? V(0, 0, 0) : player.pos);
  updateWeather(dt);
  updateBits(gdt);
  updateSnow(dt);
  sky.position.copy(camera.position);
  pipe.render(scene, camera);
}
requestAnimationFrame(frame);
