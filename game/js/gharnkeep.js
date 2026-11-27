// Gharn's true hall: through the door on his fortress roof, a level of its own (like the keep, far from everything).
// A long hallway of braziers and banners (the one from Elder Bram's telling) opens on his round command room. His
// horde waits there, and he doesn't; clear it, and he comes down out of the dark.
//
// Lord Gharn, last fight. He guards everything you swing at him; each of your things opens him up:
//   orbs   - he throws dark orbs: the shield (or a well-timed swing) sends them back, and one home staggers him
//   quake  - he leaps and slams the floor: a ring of dark force runs out across it; be off the ground (a jump, the
//            boots' float) as it passes. Then he's winded
//   swing  - his great overhead: block it and he reels; dodge it and he's slow to recover
//   aura   - a shell of darkness: fire arrows into the four braziers round the room, and it bursts
//   dark   - he snuffs the room: only Pip's light shows him
//   leap   - up to the chandelier, throwing orbs down: the Chainshot bites its gold rings and brings it, and him, down
// The hammer hits hardest of all whenever he's open. Three phases, a wave of his goblins and skeletons between them.
// Beaten, the curse holds his bones together: a dark skeleton warrior. Only the hammer cracks him, and only once
// he's stunned, and only blocking his charge with the shield stuns him.
import * as THREE from 'three';
import { tiledDisk, ps1Mat, ps1Cut } from './ps1.js';
import { puppet, ps1ify } from './puppet.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
// a light for a great room: an iron hoop of seven lanterns on a chain from the roof (the lantern halls' chain and
// lanterns, extras.glb). It can come down (falls, crashes, and its lanterns burn on where they land) and go back up.
export class LightRing {
  constructor(XT, glow, { r = 3.2, n = 7, hub = true } = {}) {
    this.g = new THREE.Group();
    const iron = ps1Mat({ color: 0x4a4852 });
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(r, 0.16, 5, 18), iron); hoop.rotation.x = Math.PI / 2; this.g.add(hoop);
    for (let k = 0; k < 4; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(r * 2, 0.1, 0.1), iron); sp.rotation.y = k * Math.PI / 4; this.g.add(sp); }
    this.lamps = [];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2, L = XT.Lantern.clone();
      L.scale.setScalar(1.8); L.position.set(Math.sin(a) * r, -0.15, Math.cos(a) * r); this.g.add(L);
      const f = glow ? glow(0xffb050, 2.6) : new THREE.Object3D(); f.position.set(Math.sin(a) * r, -0.75, Math.cos(a) * r); this.g.add(f);
      this.lamps.push(f);
    }
    if (hub) for (const ry of [0, Math.PI / 2]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.08, 5, 12), ps1Mat({ color: 0xe0a83a })); ring.rotation.y = ry; ring.position.y = -0.7; this.g.add(ring); }
    let geo = null, mat = null;
    XT.ChainLink.traverse((o) => { if (o.isMesh && !geo) { geo = o.geometry; mat = o.material; } });
    this.links = new THREE.InstancedMesh(geo, mat, 140); this.links.frustumCulled = false;
    this.top = new THREE.Vector3();
  }
  // hang it with its hoop at `at`, the chain up to height `topY`
  hang(at, topY) { this.g.position.copy(at); this.g.rotation.set(0, 0, 0); this.top.set(at.x, topY, at.z); this.chain(true); }
  chain(on) {
    const n = Math.min(140, Math.max(0, Math.round((this.top.y - this.g.position.y) / 0.105)));
    this.links.count = on ? n : 0;
    const m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), tw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2), one = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < this.links.count; i++) { m4.compose(new THREE.Vector3(this.top.x, this.g.position.y + i * 0.105 + 0.1, this.top.z), i % 2 ? tw : q0, one); this.links.setMatrixAt(i, m4); }
    this.links.instanceMatrix.needsUpdate = true;
  }
  flicker(t) { this.lamps.forEach((f, i) => f.scale.setScalar(2.4 + Math.sin(t * 9 + i * 1.7) * 0.18)); }
}

const wrap = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
export const GK = { x: 6000, y: 2400, z: 6000, R: 20, hp: 90, bones: 36 };
const CLIPS = ['IdleRelaxed', 'Walk', 'Run', 'Slash', 'Overhead', 'Backhand', 'Whirlwind', 'Hurt', 'Knockdown', 'Taunt', 'Point', 'Raise', 'LockIdle', 'Jump',
  'Fall', 'Hang', 'Kneel', 'Faint', 'Charge', 'Earthbreaker', 'DashStab', 'TiredIdle', 'Land', 'Surprised', 'Sleep'];
const ONCE = ['Slash', 'Overhead', 'Backhand', 'Hurt', 'Knockdown', 'Taunt', 'Point', 'Raise', 'Jump', 'Land', 'Surprised', 'Earthbreaker', 'DashStab', 'Faint', 'Kneel'];
// what he does, in turn, by phase
const PLAN = [
  ['walk', 'cast', 'walk', 'quake'],
  ['aura', 'walk', 'dark', 'cast', 'walk', 'quake'],
  ['leap', 'walk', 'quake', 'cast', 'dark', 'walk', 'leap', 'quake'],
];
// how long he's open after each, and how hard he takes it
const OPEN = { recover: [1.1, 1], recoil: [1.6, 1], tired: [2.6, 1], stagger: [2.6, 1.25], stun: [5, 1.5] };

export class GharnKeep {
  constructor({ world, scene, fx, sfx, grunts, proj, enemies, glow, src, clips, heroRest, T, XT }) {
    Object.assign(this, { world, scene, fx, sfx, grunts, proj, enemies, glow, src, clips, heroRest, T, XT });
    // (his sounds come from him, the hall's own from where they happen: `at`; flat: the whole hall's)
    this.sfx = (n, o = {}) => sfx(n, o.at || o.flat ? o : { at: this.e?.pos, ref: 9, ...o });
    this.built = false; this.on = false; this.hooks = {}; this.rings = []; this.saidT = {};
  }

  at(x, y, z) { return V(GK.x + x, GK.y + y, GK.z + z); }
  get entry() { return this.at(0, 0, 60); }
  get center() { return this.at(0, 0, 0); }

  // ---------------------------------------------------------------- the place
  build() {
    if (this.built) return;
    this.built = true;
    const W = this.world, M = W.M, g = (this.g = new THREE.Group()), R = GK.R;
    const purple = ps1Mat({ color: 0x5a2a78, side: THREE.DoubleSide }), iron = ps1Mat({ color: 0x4a4852 }), dark = ps1Mat({ color: 0x14101c, side: THREE.BackSide });
    const put = (geo, mat, x, y, z, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.copy(this.at(x, y, z)); m.rotation.y = ry; g.add(m); return m; };
    const solidBox = (x, z, hx, hz, yaw, y0, y1) => { const p = this.at(x, 0, z); W.addBox(p.x, p.z, hx, hz, yaw, GK.y + y0, GK.y + y1); };
    // textures laid at a steady size (no stretching): uv from the world, every 2.4 m
    const tex = this.T, rock = ps1Mat({ map: tex.rock, color: 0x8a6a58, side: THREE.BackSide }), rockF = ps1Mat({ map: tex.rock, color: 0x8a6a58 });
    const flags = ps1Mat({ map: tex.tiles, color: 0xb8a8c0 }), runner = ps1Mat({ color: 0x5a2a78 });
    const uvW = (geo, f) => { const p = geo.attributes.position, uv = geo.attributes.uv; for (let k = 0; k < uv.count; k++) { const [u, v] = f(p.getX(k), p.getY(k), p.getZ(k)); uv.setXY(k, u, v); } return geo; };
    // floors: the room's flags, the hallway's, a purple runner down the hall
    const fl = tiledDisk(R + 1, 2.4, 40, 14);   // (in many small pieces: the flags lie flat, no swimming)
    put(fl, flags, 0, 0, 0);
    solidBox(0, 0, R + 1, R + 1, 0, -2, 0);
    const hf = uvW(new THREE.PlaneGeometry(9, 46, 4, 20), (x, y) => [x / 2.4, y / 2.4]); hf.rotateX(-Math.PI / 2);
    put(hf, flags, 0, 0.01, 41);
    solidBox(0, 41, 4.5, 23, 0, -2, 0);
    const rn = new THREE.PlaneGeometry(4, 44, 2, 18); rn.rotateX(-Math.PI / 2); put(rn, runner, 0, 0.03, 41);
    // the room's wall: rough rock all round (a gap for the hallway), the solids behind it
    const N = 28, gap = Math.asin(4.6 / (R + 0.6)) + 0.05;
    const wall = uvW(new THREE.CylinderGeometry(R + 0.6, R + 0.9, 14, 40, 3, true, gap, Math.PI * 2 - gap * 2), (x, y, z) => [Math.atan2(x, z) * (R + 0.6) / 2.4, y / 2.4]);
    put(wall, rock, 0, 7, 0);
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      if (Math.abs(wrap(a)) < gap) continue;   // (a = 0: toward +z, the hallway)
      const x = Math.sin(a) * (R + 0.6), z = Math.cos(a) * (R + 0.6), len = 2 * Math.PI * (R + 0.6) / N + 0.1;
      solidBox(x, z, len / 2, 0.6, a, -1, 14);
      if (i % 4 === 2) put(new THREE.PlaneGeometry(2.4, 7), ps1Mat({ color: 0x5a2a78, side: THREE.DoubleSide }), x * 0.955, 8, z * 0.955, a + Math.PI);
    }
    // the roof: rock like a grotto's, glowing orange (the light goes out when the curse takes him)
    const dome = uvW(new THREE.SphereGeometry(R + 1.2, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), (x, y, z) => [Math.atan2(x, z) * 6, Math.hypot(x, z) / 3]);
    const dm = put(dome, rock, 0, 13.5, 0); dm.scale.y = 0.6;
    this.glowMat = ps1Mat({ map: tex.water, color: 0xff7a24, transparent: true, additive: true, opacity: 0.42, scroll: new THREE.Vector2(0.012, 0.008), side: THREE.BackSide, emissive: true, fog: false });
    const gd = put(dome.clone(), this.glowMat, 0, 13.5, 0); gd.scale.set(0.985, 0.6 * 0.985, 0.985);
    // the hallway: rock walls and roof, braziers burning and banners down both sides
    for (const s of [-1, 1]) {
      const wg = uvW(new THREE.PlaneGeometry(46, 8, 20, 4), (x, y) => [x / 2.4, y / 2.4]);
      put(wg, rockF, s * 4.6, 4, 41, -s * Math.PI / 2);
      solidBox(s * 4.9, 41, 0.4, 23, 0, -1, 9);
    }
    const rf = uvW(new THREE.PlaneGeometry(9.2, 46, 4, 20), (x, y) => [x / 2.4, y / 2.4]); rf.rotateX(Math.PI / 2); put(rf, rockF, 0, 8, 41);
    const end = uvW(new THREE.PlaneGeometry(9.2, 8), (x, y) => [x / 2.4, y / 2.4]); put(end, rockF, 0, 4, 64, Math.PI); solidBox(0, 64.4, 5.3, 0.4, 0, -1, 9);
    this.flames = [];
    for (let z = 24, i = 0; z < 62; z += 4.5, i++) for (const s of [-1, 1]) {
      if (i % 2 === 0) {
        put(new THREE.CylinderGeometry(0.15, 0.2, 1.2, 6), iron, s * 3.9, 0.6, z);
        put(new THREE.CylinderGeometry(0.45, 0.22, 0.32, 8), iron, s * 3.9, 1.3, z);
        if (this.glow) { const f = this.glow(0xff8a30, 1.3); f.position.copy(this.at(s * 3.9, 1.7, z)); g.add(f); this.flames.push(f); }
      } else put(new THREE.PlaneGeometry(1.4, 4), ps1Mat({ color: 0x5a2a78, side: THREE.DoubleSide }), s * 4.5, 4, z, -s * Math.PI / 2);
    }
    // the gate at the room's mouth: up as you come in, down once the fight begins (do or die)
    const gate = (this.gate = new THREE.Group());
    for (let i = -4; i <= 4; i++) { const bar = new THREE.Mesh(new THREE.BoxGeometry(0.2, 8, 0.2), iron); bar.position.x = i; gate.add(bar); }
    for (let j = 0; j < 4; j++) { const bar = new THREE.Mesh(new THREE.BoxGeometry(9, 0.2, 0.2), iron); bar.position.y = -3 + j * 2.2; gate.add(bar); }
    gate.position.copy(this.at(0, 12, R + 1.2)); g.add(gate);
    this.gateY = 1;
    { const p = this.at(0, 0, R + 1.2); this.gateSolid = W.addBox(p.x, p.z, 4.6, 0.5, 0, GK.y - 1, GK.y + 9); this.gateSolid.off = true; }
    // the dais and the iron throne at the back
    put(new THREE.CylinderGeometry(4.2, 4.6, 1.0, 12), M.dark, 0, 0.5, -15.5);
    put(new THREE.BoxGeometry(2.2, 0.6, 1.6), iron, 0, 1.3, -17);
    put(new THREE.BoxGeometry(2.2, 3.6, 0.3), iron, 0, 3.0, -17.8);
    { const dp = this.at(0, 0, -15.5); W.addCyl(dp.x, dp.z, 4.4, GK.y - 1, GK.y + 1.0); }   // (the dais: step up on it)
    solidBox(0, -17, 1.1, 0.8, 0, 1.0, 1.6);   // (the seat)
    solidBox(0, -17.8, 1.1, 0.15, 0, 1.0, 4.8);   // (its back)
    // four pillars, a brazier on each (out: fire arrows light them)
    this.braziers = [];
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + k * Math.PI / 2, x = Math.sin(a) * 14.5, z = Math.cos(a) * 14.5;
      put(new THREE.CylinderGeometry(0.85, 1.0, 3.0, 10), M.stone, x, 1.5, z);
      const p = this.at(x, 0, z); W.addCyl(p.x, p.z, 0.95, GK.y - 1, GK.y + 3.0);
      put(new THREE.CylinderGeometry(0.9, 0.5, 0.55, 10), iron, x, 3.25, z);
      const f = this.glow ? this.glow(0xb070ff, 2.2) : new THREE.Object3D();
      f.position.copy(this.at(x, 3.9, z)); f.visible = false; g.add(f);
      this.braziers.push({ p: this.at(x, 3.4, z), f, lit: false });
    }
    // the chandelier over the middle: seven lanterns on an iron hoop, hung on a chain; the Chainshot's gold rings at its hub
    this.ring = new LightRing(this.XT, this.glow);
    this.chand = this.ring.g;
    g.add(this.chand); g.add(this.ring.links);
    this.hangChand();
    // pots down the hallway, by the walls, on the way to his gate
    for (let k = 0; k < 6; k++) { const z = 27 + k * 5.6, x = (k % 2 ? 1 : -1) * 3.25, p = this.at(x, 0, z); W.addPot(p.x, GK.y, p.z, 1.1, ['heart', 'magic', 'blue'][k % 3], g); }
    // pots round the wall: hearts and magic (the fire arrows want magic)
    for (let k = 0; k < 8; k++) {
      const a = Math.PI / 8 + k * Math.PI / 4, x = Math.sin(a) * (R - 1.4), z = Math.cos(a) * (R - 1.4);
      if (Math.abs(wrap(a)) < gap + 0.1) continue;
      const p = this.at(x, 0, z); W.addPot(p.x, GK.y, p.z, 1.15, k % 2 ? 'magic' : 'heart', g);
    }
    // his aura, the quake ring
    this.auraM = new THREE.Mesh(new THREE.SphereGeometry(2.4, 12, 8), ps1Mat({ color: 0x7a30d0, transparent: true, opacity: 0.35, additive: true, emissive: true, fog: false }));
    this.auraM.visible = false; g.add(this.auraM);
    this.ringGeo = new THREE.RingGeometry(0.85, 1, 40); this.ringGeo.rotateX(-Math.PI / 2);
    this.ringMat = ps1Mat({ color: 0xa050ff, transparent: true, opacity: 0.85, additive: true, emissive: true, fog: false, side: THREE.DoubleSide });
    g.visible = false;
    this.scene.add(g);
    this.makeGharn();
  }

  hangChand() { this.ring.hang(this.at(0, 11, 0), GK.y + 21.5); this.chDown = false; }

  // the gate at the room's mouth: down (shut) or up
  shut(on) { this.gateShut = on; this.gateSolid.off = !on; this.sfx(on ? 'gate' : 'door', { flat: true, vol: 1, rate: on ? 0.7 : 0.9 }); }

  makeGharn() {
    const rig = this.src.getObjectByName('Rig_gharn');
    rig.removeFromParent(); rig.position.set(0, 0, 0);
    this.gh = puppet(rig, this.clips, this.heroRest, CLIPS, ONCE);
    this.rig = rig;
    rig.traverse((m) => { if (m.isMesh) m.frustumCulled = false; });
    this.root = new THREE.Group(); this.root.add(rig); this.root.visible = false;
    this.scene.add(this.root);
    const e = (this.e = { isBoss: true, boss: { onHit: (...a) => this.onHit(...a), reflectedHit: () => this.reflected() }, kind: 'gharnking',
      T: { r: 1.1, scale: 1, h: 2.8, biome: 0, heavy: true, name: 'LORD GHARN' }, pos: this.at(0, 0, -12), vel: V(), vy: 0, yaw: 0, hp: GK.hp, state: 'idle', dead: true, flash: 0, guarding: false, mats: [], root: this.root });
    Object.defineProperty(e, 'center', { get: () => e.pos.clone().add(V(0, 1.7, 0)) });
    // the skull his curse leaves on the floor at the end (bone, two violet eyes)
    const sk = (this.skull = new THREE.Group()), bone = ps1Mat({ color: 0x9a9284 });
    const cr = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), bone); cr.scale.set(1, 0.9, 1.15); sk.add(cr);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.4), bone); jaw.position.set(0, -0.33, 0.18); sk.add(jaw);
    for (const s of [-1, 1]) { const eye = this.glow ? this.glow(0xb060ff, 0.35) : new THREE.Object3D(); eye.position.set(s * 0.15, 0.02, 0.38); sk.add(eye); }
    sk.visible = false; this.scene.add(sk);
    this.skullR = 0.42;
    // his bones: their own rig (build_gharn.py gharn_bones) on the same clips, hidden till the curse raises them
    const brig = this.src.getObjectByName('Rig_gbones');
    if (brig) {
      brig.removeFromParent(); brig.position.set(0, 0, 0);
      brig.traverse((m) => { if (m.isMesh) { m.frustumCulled = false; m.material = Array.isArray(m.material) ? m.material.map((x) => x.clone()) : m.material.clone(); } });
      const part = (re) => { let f = null; brig.traverse((m) => { if (!f && m.isMesh && re.test([].concat(m.material)[0]?.name || '')) f = m; }); return f; };
      this.bParts = { crown: part(/Crown/), heart: part(/Heart/), eyes: part(/Eye/) };
      this.eyeAt = [-1, 1].map((sd) => this.bindSpot(this.bParts.eyes, 'head', sd));
      this.heartAt = this.bindSpot(this.bParts.heart, 'chest');
      this.heartCol = this.bParts.heart?.material?.uniforms?.uColor?.value.clone();
      this.ghB = puppet(brig, this.clips, this.heroRest, CLIPS, ONCE);
      this.rigB = brig; brig.visible = false; this.root.add(brig);
    }
    // the skull his curse leaves on the floor: the bones' own, if built
    const bsk = this.src.getObjectByName('Gbones_Skull');
    if (bsk) {
      bsk.removeFromParent(); bsk.position.set(0, 0, 0); bsk.rotation.set(0, 0, 0);
      ps1ify(bsk);   // (a plain mesh in the file: into the game's own look)
      bsk.traverse((m) => { if (!m.isMesh) return; m.frustumCulled = false; m.material = [].concat(m.material).map((x) => { const y = x.clone(); if (y.uniforms?.uFlash) { y.uniforms.uFlash.value = 0.42; y.uniforms.uFlashCol.value.setRGB(0.82, 0.77, 0.66); } return y; }); if (m.material.length === 1) m.material = m.material[0]; });   // (a touch bright: it lies in the dark)
      const bb = new THREE.Box3().setFromObject(bsk), c = bb.getCenter(V(0, 0, 0)), sz = bb.getSize(V(0, 0, 0));
      bsk.position.sub(c);
      for (const o of [...sk.children]) sk.remove(o);
      sk.add(bsk);
      for (const s2 of [-1, 1]) { const eye = this.glow ? this.glow(0xb060ff, 0.3) : new THREE.Object3D(); eye.position.set(s2 * sz.x * 0.2, sz.y * 0.08, sz.z * 0.42); sk.add(eye); }
      this.skullR = Math.max(sz.x, sz.y, sz.z) / 2;
    }
  }

  // ---------------------------------------------------------------- the visit
  enter() {
    this.build(); this.on = true; this.g.visible = true; this.phase = -1; this.st = 'away'; this.dark = false; this.bonesDark = false; this.roofOut = null;
    for (const b of this.braziers) { b.lit = false; b.f.visible = false; }
    this.glowMat.opacity = 0.42; this.gateShut = false; this.gateY = 1; this.gateSolid.off = true; this.hangChand();
  }
  leave() { if (this.fl) this.fl.pts.visible = false; this.on = false; if (this.g) this.g.visible = false; this.root.visible = false; this.skull.visible = false; this.auraM.visible = false; this.dark = false; this.enemies.list = this.enemies.list.filter((x) => x !== this.e); for (const r of this.rings) this.scene.remove(r.m); this.rings = []; }

  // he comes down out of the dark onto the floor before the dais (the scene drives this; fight() starts it)
  descend(u) {
    const p = this.at(0, 0, -9);
    this.root.visible = true;
    this.e.pos.copy(p).add(V(0, 14 * (1 - u) * (1 - u), 0));
    this.e.yaw = 0;
    this.sync();
  }

  fight() {
    this.unbone();
    this.phase = 0; this.step = 0; this.st = 'idle'; this.stT = 0; this.e.hp = GK.hp; this.e.dead = false; this.bones = false; this.chained = false;
    if (!this.enemies.list.includes(this.e)) this.enemies.list.push(this.e);
    this.gh.play('LockIdle', 0.2);
  }

  sync() { this.root.position.copy(this.e.pos); this.root.rotation.y = this.e.yaw; }
  go(st) { this.st = st; this.stT = 0; this.did = {}; }
  pip(key, text, every = 10) { const t = performance.now() / 1000; if ((this.saidT[key] || -999) + Math.max(45, every * 4) > t) return; this.saidT[key] = t; this.hooks.pip?.(text); }   // (each kind of tip now and then, not every few seconds)
  open() { return OPEN[this.st]; }

  // ---------------------------------------------------------------- each frame
  update(dt, t, player, { light = false } = {}) {
    if (!this.on) return '';
    this.stepFlakes(dt, t); this.stepSkull(dt); this.stepCrown(dt);
    const e = this.e, p = player.pos;
    this.flames.forEach((f, i) => f.scale.setScalar(1.25 + Math.sin(t * 11 + i) * 0.12));
    this.ring.flicker(t);
    { const want = this.gateShut ? 0 : 1; if (this.gateY !== want) { this.gateY += Math.sign(want - this.gateY) * dt * (want ? 0.5 : 3); this.gateY = Math.min(1, Math.max(0, this.gateY)); if (!want && this.gateY === 0) { this.fx.shake = Math.max(this.fx.shake, 0.4); this.sfx('slam', { rate: 0.8 }); } } this.gate.position.y = GK.y + 4 + this.gateY * 8; }
    if (this.roofOut != null && this.glowMat.opacity > 0) this.glowMat.opacity = Math.max(0, this.glowMat.opacity - dt * 0.25);
    for (const b of this.braziers) if (b.lit) b.f.scale.setScalar(2.1 + Math.sin(t * 9 + b.p.x) * 0.2);
    // the quake rings run out across the floor
    for (const r of this.rings) {
      r.r += dt * 9; r.m.scale.setScalar(r.r); r.m.material.opacity = Math.max(0, 0.85 * (1 - r.r / GK.R));
      const d = Math.hypot(p.x - r.c.x, p.z - r.c.z);
      if (!r.hit && Math.abs(d - r.r) < 0.8 && player.grounded && !player.floating && Math.abs(p.y - GK.y) < 1.2) {
        r.hit = true;
        if (player.hurt(2, r.c, true, true) && player.state !== 'dead') { player.hv.add(V(p.x - r.c.x, 0, p.z - r.c.z).normalize().multiplyScalar(7)); this.pip('ring', 'Jump over the ring, or float over it with the boots!'); }
      }
      // the other heroes in the hall (co-op): on the floor where it runs, it knocks them too (sent to their own games);
      // a hero in the air lets it pass under
      for (const h of this.others?.() || []) {
        if ((r.gotH ||= new Set()).has(h.coop)) continue;
        const dh = Math.hypot(h.pos.x - r.c.x, h.pos.z - r.c.z);
        if (Math.abs(dh - r.r) < 0.8 && h.grounded && Math.abs(h.pos.y - GK.y) < 1.2) { r.gotH.add(h.coop); h.hurt(2, r.c.clone(), true, true); }
      }
      // and whoever else is on the floor where it runs: his own goblins and skeletons too (the ring doesn't know whose
      // side they're on): once each, the hero's blow and shove; off the ground (a hop, a flip) it passes under them
      for (const c of this.grunts?.list || []) {
        const ce = c.e;
        if ((r.got ||= new Set()).has(c) || ce.dead || ['dying', 'gone', 'rise'].includes(c.state) || ce.vy !== 0 || Math.abs(ce.pos.y - GK.y) > 1.2) continue;
        const dc = Math.hypot(ce.pos.x - r.c.x, ce.pos.z - r.c.z);
        if (Math.abs(dc - r.r) >= 0.8) continue;
        r.got.add(c);
        this.grunts.onHit(c, { dmg: 2, kb: 7, up: 3 }, false, true, ce.pos.clone().add(V(0, 1.0, 0)), (ce.pos.x - r.c.x) / (dc || 1), (ce.pos.z - r.c.z) / (dc || 1));
      }
    }
    this.rings = this.rings.filter((r) => { if (r.r > GK.R + 1) { this.scene.remove(r.m); return false; } return true; });
    if (p.y < GK.y - 8) this.hooks.fell?.();
    if (this.st === 'away' || this.st === 'intro') { this.gh.mixer.update(dt); return ''; }
    if (this.st === 'dust' || this.st === 'gone') { this.gh.mixer.update(dt); return ''; }
    this.stT += dt;
    // seen? (in the dark only Pip's light shows him)
    this.root.visible = !this.dark || light;
    this.auraM.visible = !!this.aura;
    if (this.aura) { this.auraM.position.copy(e.center); this.auraM.scale.setScalar(1 + Math.sin(t * 6) * 0.04); }
    if (this.bones) this.updBones(dt, t, player); else this.updKing(dt, t, player, light);
    e.flash = Math.max(0, e.flash - dt);
    // keep him on his floor
    const dc = Math.hypot(e.pos.x - GK.x, e.pos.z - GK.z);
    if (dc > GK.R - 1.6 && this.st !== 'hang' && this.st !== 'leap') { e.pos.x = GK.x + (e.pos.x - GK.x) * (GK.R - 1.6) / dc; e.pos.z = GK.z + (e.pos.z - GK.z) * (GK.R - 1.6) / dc; }
    this.sync();
    this.gh.retime?.(this.e.pos, dt, 1.3);   // (his walk on the ground he really covers)
    this.gh.mixer.update(dt);
    return '';
  }

  face(p, dt, k = 5) { const a = Math.atan2(p.x - this.e.pos.x, p.z - this.e.pos.z); this.e.yaw += wrap(a - this.e.yaw) * (1 - Math.exp(-dt * k)); }

  next() {
    const plan = PLAN[this.phase], st = plan[this.step % plan.length];
    this.step++;
    if (st === 'aura' && this.auraDone && this.phase === 1 && this.step > plan.length && Math.random() < 0.5) return this.next();
    this.start(st);
  }

  start(st) {
    const e = this.e;
    this.go(st);
    if (st === 'walk') this.gh.play('Walk', 0.2);
    else if (st === 'cast') { this.gh.play('Raise', 0.15); this.pip('orbs', 'Dark magic! Shield up and face it (Q / LT): send it back at him!'); }
    else if (st === 'quake') { this.gh.play('Jump', 0.1); e.vy = 9; this.sfx('gob_grunt', { rate: 0.7, vol: 1 }); }
    else if (st === 'aura') {
      this.aura = true; this.auraDone = true; this.gh.play('Raise', 0.15); this.sfx('magic', { rate: 0.5, vol: 1 });
      for (const b of this.braziers) { b.lit = false; b.f.visible = false; }
      this.pip('aura', 'A shell of darkness! Fire arrows: light the four braziers!', 6);
    } else if (st === 'dark') {
      this.dark = true; this.darkT = 11; this.gh.play('Taunt', 0.15); this.sfx('ghost_laugh', { rate: 0.6, vol: 0.9 });
      this.pip('dark', 'It\'s pitch dark! Let me glow (N / ▲), I\'ll show you where he is!', 6);
    } else if (st === 'leap') {
      this.gh.play('Jump', 0.1); this.from = e.pos.clone(); this.sfx('whoosh', { rate: 0.6 });
      this.pip('leap', 'Up on the chandelier! Chainshot the gold rings and bring him down!', 6);
    }
  }

  // Gharn, the king: one of his moves at a time, open between them
  updKing(dt, t, player, light) {
    const e = this.e, p = player.pos, d = Math.hypot(p.x - e.pos.x, p.z - e.pos.z), st = this.st, T = this.stT;
    if (this.dark) { this.darkT -= dt; if (this.darkT <= 0) { this.dark = false; this.sfx('torch', { flat: true, vol: 0.8 }); } }
    switch (st) {
      case 'idle':
        this.face(p, dt);
        if (T > (this.phase === 2 ? 0.4 : 0.7)) this.next();
        break;
      case 'walk': {
        this.face(p, dt, 6);
        const sp = this.phase === 2 ? 4.2 : 3.4;
        e.pos.x += Math.sin(e.yaw) * sp * dt; e.pos.z += Math.cos(e.yaw) * sp * dt;
        if (d < 3.6) { this.go('windup'); this.gh.play('Overhead', 0.1, 0.55); this.sfx('charge', { rate: 0.6, vol: 0.7 }); }
        else if (T > 4) this.next();
        break;
      }
      case 'windup':
        this.face(p, dt, 3);
        if (T > 0.62 && !this.did.hit) {
          this.did.hit = true;
          this.sfx('swing', { rate: 0.55, vol: 1.2 });
          const fwd = V(Math.sin(e.yaw), 0, Math.cos(e.yaw)), to = V(p.x - e.pos.x, 0, p.z - e.pos.z);
          if (d < 4 && to.normalize().dot(fwd) > 0.3) {
            const r = player.hurt(4, e.pos.clone(), true);
            if (r === 'blocked') { this.fx.sparks(e.center, 0xffffff, 16, 7); this.sfx('block', { rate: 0.7 }); this.go('recoil'); this.gh.play('Hurt', 0.1); return; }
          }
        }
        if (T > 1.0) { this.go('recover'); this.gh.play('LockIdle', 0.3); }
        break;
      case 'dark': {   // unseen (Pip's light shows him), he stalks you and swings when close: block it, then hit back
        this.face(p, dt, 5);
        if (T < 0.8) break;   // (the taunt)
        if (this.gh.cur !== this.gh.acts.Walk) this.gh.play('Walk', 0.25);
        e.pos.x += Math.sin(e.yaw) * 3.0 * dt; e.pos.z += Math.cos(e.yaw) * 3.0 * dt;
        if (d < 3.4) { this.go('windup'); this.gh.play('Overhead', 0.1, 0.55); this.sfx('charge', { rate: 0.55, vol: 0.6 }); }
        else if (!this.dark || T > 12) { this.go('idle'); this.gh.play('LockIdle', 0.3); }
        break;
      }
      case 'cast':
        this.face(p, dt, 4);
        for (const [k, at] of [[0, 0.7], [1, 1.15], [2, 1.6]]) if (T > at && !this.did[k]) {
          this.did[k] = true;
          const from = e.pos.clone().add(V(0, 2.4, 0)), aim = p.clone().add(V((k - 1) * 0.8, 1.0, 0));
          this.proj.fire(from, aim.sub(from).normalize().multiplyScalar(11 + this.phase), { color: 0x9a40ff, owner: e, dmg: 2, r: 0.45, heavy: true, life: 5 });
          this.sfx('magic', { rate: 1.4, vol: 0.6 });
        }
        if (T > 2.3) this.go('idle');
        break;
      case 'quake':
        e.vy -= 26 * dt; e.pos.y += e.vy * dt;
        if (e.pos.y <= GK.y && T > 0.2) {
          e.pos.y = GK.y; e.vy = 0;
          const m = new THREE.Mesh(this.ringGeo, this.ringMat.clone()); m.position.copy(e.pos).add(V(0, 0.08, 0)); this.scene.add(m);
          this.rings.push({ c: e.pos.clone(), r: 1, m, hit: false });
          this.fx.shake = Math.max(this.fx.shake, 0.8); this.fx.dust(e.pos.clone(), 20, 0x5a4a6a); this.sfx('quake', { vol: 1 }); this.sfx('slam', { rate: 0.6 });
          this.gh.play('Earthbreaker', 0.05);
          this.go('tired'); this.gh.play('TiredIdle', 0.6);
          if (this.phase === 2) setTimeout(() => { if (!this.on || this.bones) return; const m2 = new THREE.Mesh(this.ringGeo, this.ringMat.clone()); m2.position.copy(e.pos).add(V(0, 0.08, 0)); this.scene.add(m2); this.rings.push({ c: e.pos.clone(), r: 1, m: m2, hit: false }); this.sfx('quake', { vol: 0.7 }); }, 900);
        }
        break;
      case 'aura':
        // to the dais, shielded, throwing orbs now and then till the braziers are lit
        { const home = this.at(0, 0, -11), to = home.clone().sub(e.pos).setY(0);   // (back to the dais on his legs, facing the way he goes; there, the arms up at you)
          if (to.length() > 0.5) { e.pos.addScaledVector(to.normalize(), 3 * dt); e.yaw += wrap(Math.atan2(to.x, to.z) - e.yaw) * (1 - Math.exp(-dt * 8)); if (this.gh.cur !== this.gh.acts.Walk) this.gh.play('Walk', 0.2); }
          else { this.face(p, dt, 3); if (this.gh.cur !== this.gh.acts.Raise) this.gh.play('Raise', 0.25); } }
        if ((this.did.orbT = (this.did.orbT || 0) + dt) > 3.6) { this.did.orbT = 0; const from = e.pos.clone().add(V(0, 2.4, 0)); this.proj.fire(from, p.clone().add(V(0, 1, 0)).sub(from).normalize().multiplyScalar(10), { color: 0x9a40ff, owner: e, dmg: 2, r: 0.45, heavy: true, life: 5 }); this.sfx('magic', { rate: 1.4, vol: 0.6 }); }
        if (this.braziers.every((b) => b.lit)) {
          this.aura = false; this.fx.ring(e.center, 0xc090ff, 4, 0.5); this.fx.sparks(e.center, 0xc090ff, 30, 9); this.sfx('crystal', { rate: 0.7 }); this.sfx('gob_hurt', { rate: 0.7 });
          this.go('stun'); this.gh.play('Knockdown', 0.1); this.pip('auraoff', 'The shell burst! Hit him, hard! The hammer hits hardest!', 4);
        } else if (T > 4 && Math.random() < dt * 0.3) this.pip('aura', 'Fire arrows into the braziers! All four!', 8);
        break;
      case 'leap': {
        const top = this.at(0, 9.1, 0), u = Math.min(1, T / 1.2);
        e.pos.copy(this.from).lerp(top, u); e.pos.y += Math.sin(u * Math.PI) * 4;
        this.face(p, dt);
        if (u >= 1) { this.go('hang'); this.gh.play('Hang', 0.2); }
        break;
      }
      case 'hang':
        e.pos.copy(this.at(0, 9.1, 0)); this.face(p, dt, 3);
        if ((this.did.orbT = (this.did.orbT || 0) + dt) > 2.2) { this.did.orbT = 0; const from = e.pos.clone().add(V(0, 1.2, 0)); this.proj.fire(from, p.clone().add(V(0, 1, 0)).sub(from).normalize().multiplyScalar(10), { color: 0x9a40ff, owner: e, dmg: 2, r: 0.45, heavy: true, life: 5 }); this.sfx('magic', { rate: 1.4, vol: 0.6 }); }
        if (T > 9 && Math.floor(T / 9) !== Math.floor((T - dt) / 9)) this.pip('leapnag', 'He won\'t come down by himself! Chainshot the chandelier\'s gold rings!', 3);   // (only the Chainshot brings him down)
        break;
      case 'drop': case 'fall':
        e.vy -= 26 * dt; e.pos.y += e.vy * dt;
        if (st === 'fall') { this.chand.position.copy(e.pos).add(V(0, 1.8, 0)); this.chand.rotation.z = Math.min(0.5, T); this.ring.chain(false); }
        if (e.pos.y <= GK.y) {
          e.pos.y = GK.y; e.vy = 0;
          this.fx.shake = Math.max(this.fx.shake, st === 'fall' ? 1.2 : 0.5); this.fx.dust(e.pos.clone(), st === 'fall' ? 30 : 12, 0x5a4a6a); this.sfx(st === 'fall' ? 'slam' : 'land', { rate: 0.6 });
          if (st === 'fall') { this.chand.position.copy(e.pos).add(V(1.2, 0.2, 0.4)); this.chand.rotation.set(0.25, 0, 0.35); this.chDown = true; this.go('stun'); this.gh.play('Knockdown', 0.1); this.pip('down', 'He\'s down! Get him!', 4); }
          else { this.go('idle'); this.gh.play('LockIdle', 0.3); }
        }
        break;
      case 'stun':
        if (T > 0.9 && this.gh.cur !== this.gh.acts.Sleep) this.gh.play('Sleep', 0.4);
        if (T > OPEN.stun[0]) { this.gh.play('LockIdle', 0.4); this.go('idle'); if (this.chDown) this.hangChand(); }
        break;
      case 'stagger': case 'recover': case 'recoil': case 'tired':
        if (T > OPEN[st][0]) { this.go('idle'); this.gh.play('LockIdle', 0.3); }
        break;
    }
  }

  // ---------------------------------------------------------------- what reaches him
  onHit(move, front, breaker, at) {
    const e = this.e, o = this.open();
    if (this.st === 'away' || this.st === 'intro' || this.st === 'dust' || this.st === 'gone') return;
    if (this.bones) { this.clank(at, 'bones'); return; }
    if (this.aura || !o || move.reflected) { if (!move.reflected) this.clank(at, this.aura ? 'aura' : 'guard'); return; }
    this.hurt(move.dmg * o[1], at);
  }

  hurt(n, at) {
    const e = this.e;
    const floor = this.bones ? 0 : this.phase === 0 ? 60 : this.phase === 1 ? 30 : this.chained ? 0 : 1;   // (each phase played out, the chandelier never skipped)
    const before = e.hp;
    e.hp -= n; e.flash = 0.15;
    if (before > floor) e.hp = Math.max(floor, e.hp);
    if (!this.bones && this.phase === 2 && !this.chained && e.hp <= 1) this.pip('leapnag', 'He\'s hanging on! Bring him down off the chandelier!', 3);
    this.fx.sparks(at || e.center, 0xb070ff, 10, 6); this.fx.sparks(at || e.center, 0xffffff, 5, 5);
    this.sfx('gob_hurt', { rate: 0.75, vol: 0.8 });
    this.hooks.hp?.(Math.max(0, e.hp) / (this.bones ? GK.bones : GK.hp));
    if (this.bones) {
      this.fx.shatter?.(at || e.center, [0xe8e0cc, 0xb8ae98, 0x6a6058], 16, 6);   // (bone shards)
      if (!this.crownOff && e.hp < GK.bones && e.hp > 0) this.knockCrown();   // (the first blow that cracks him knocks it off)
      if (!this.frenzy && e.hp <= GK.bones / 2 && e.hp > 0) { this.frenzy = true; this.sfx('roar', { rate: 0.7, vol: 1 }); this.pip('frenzy', 'He\'s in a frenzy! Jump the rings he slams!', 3); }
      if (e.hp <= 0) { this.go('dust'); this.gh.play('Knockdown', 0.1); this.hooks.event?.('dead'); }
      return;
    }
    if (this.phase === 0 && e.hp <= 60) { this.phase = 1; this.step = 0; this.hooks.event?.('wave', 1); }
    else if (this.phase === 1 && e.hp <= 30) { this.phase = 2; this.step = 0; this.hooks.event?.('wave', 2); }
    if (e.hp <= 0) { this.e.hp = 0; this.aura = false; this.dark = false; this.go('dust'); this.gh.play('Knockdown', 0.1); this.hooks.event?.('fell'); }
  }

  clank(at, why) {
    this.fx.sparks(at || this.e.center, 0xffffff, 8, 5); this.sfx('clank', { rate: 0.7 });
    if (why === 'aura') this.pip('aura', 'The shell turns your blade! Fire arrows into the braziers!', 7);
    else if (why === 'bones') this.pip('bones', this.st === 'sstun' ? 'The hammer! Only the hammer cracks those bones!' : 'Block his charge with your shield, then the hammer!', 6);
    else this.pip('guard', 'He blocks it! Wait for an opening: after his swing, or when his own magic hits him.', 9);
  }

  // one of his orbs, sent back home
  reflected() {
    if (this.bones || this.aura) return;
    this.hurt(4, null);
    if (this.st === 'dust') return;
    if (this.st === 'hang' || this.st === 'leap') { this.pip('leapnag', 'It stings him, but he holds on! The Chainshot: its gold rings!', 3); return; }   // (only the Chainshot brings him down)
    this.go('stagger');
    this.gh.play('Hurt', 0.1);
    this.pip('stagger', 'Right back at him! Now, while he reels!', 6);
  }

  // his four braziers, the cold ones: the bow's sight turns to flame on them
  fireTargets() { return this.on ? this.braziers.filter((b) => !b.lit).map((b) => b.p) : []; }

  // a fire arrow: into a brazier?
  onArrow(p) {
    if (!this.on || !p.fire) return false;
    for (const b of this.braziers) {
      if (b.lit || p.pos.distanceTo(b.p) > 1.4) continue;
      b.lit = true; b.f.visible = true;
      this.fx.sparks(b.p.clone(), 0xc090ff, 14, 5); this.sfx('torch', { at: b.p, vol: 0.9 }); this.sfx('firehum', { at: b.p, vol: 0.6 });
      const n = this.braziers.filter((x) => x.lit).length;
      if (this.aura && n < 4) this.hooks.pip?.(`${n} lit! ${4 - n} to go!`);
      return true;
    }
    return false;
  }

  // the hammer comes down near him
  onPound(at, k = 1) {
    if (!this.on) return;
    const e = this.e;
    if (Math.hypot(at.x - e.pos.x, at.z - e.pos.z) > 3.4 || Math.abs(at.y - e.pos.y) > 2.5) return;
    if (this.bones) {
      if (this.st === 'sstun') { this.hurt(6 * k, e.center); this.fx.shake = Math.max(this.fx.shake, 0.6); this.sfx('rockhit', { rate: 0.7 }); this.pip('crack', 'They crack! Again!', 3); }
      else this.clank(e.center, 'bones');
      return;
    }
    const o = this.open();
    if (o && !this.aura) this.hurt(4 * k * o[1], e.center); else this.clank(e.center, this.aura ? 'aura' : 'guard');
  }

  // the Chainshot bites the chandelier's rings
  get grapples() {
    if (!this.on) return [];
    return [{ p: this.chand.position.clone().add(V(0, -0.7, 0)), r: 1.0, on: () => this.st === 'hang', yank: () => this.yank() }];
  }
  yank() {
    this.chained = true;
    this.ring.chain(false);
    this.go('fall'); this.gh.play('Fall', 0.1); this.e.vy = 0;
    this.sfx('chain_yank', { at: this.chand.getWorldPosition(V(0, 0, 0)) }); this.sfx('gob_hurt', { rate: 0.8 });
  }

  // ---------------------------------------------------------------- the bones
  // his flesh gone to the curse: blackened, the skin bone-pale, violet fire in his eyes
  skeleton() {
    this.bones = true;
    // the chandelier comes down with a crash beside him; the roof's light dies; its lanterns burn on, on the floor
    this.ring.chain(false);
    this.chand.position.copy(this.at(3.5, 0.3, -3)); this.chand.rotation.set(0.18, 0.4, 0.3); this.chDown = true;
    this.fx.dust(this.chand.position.clone(), 30, 0x5a4a6a); this.fx.shake = Math.max(this.fx.shake, 1); this.sfx('slam', { at: this.chand.getWorldPosition(V(0, 0, 0)), ref: 9, rate: 0.5, vol: 1.2 }); this.sfx('chain_yank', { at: this.chand.getWorldPosition(V(0, 0, 0)), rate: 0.7 });
    this.roofOut = 0; this.bonesDark = true;
    const e = this.e;
    e.hp = GK.bones; e.dead = false; this.aura = false; this.dark = false; this.crownOff = false; this.frenzy = false;
    if (this.rigB) {   // his bones' own model: the king's rig hidden, the bones' on the same clips
      this.rigKing = this.rig; this.ghKing = this.gh;
      this.rig.visible = false; this.rigB.visible = true;
      this.rig = this.rigB; this.gh = this.ghB;
      if (!this.bEyes && this.glow) {
        this.bEyes = this.eyeAt.map((at) => { const g = this.glow(0xc070ff, 0.32); if (at) g.position.copy(at); (this.gh.bones.head || this.rig).add(g); return g; });
        this.heartGlow = this.glow(0xff3070, 0.55); if (this.heartAt) this.heartGlow.position.copy(this.heartAt); (this.gh.bones.chest || this.rig).add(this.heartGlow);
      }
      this.go('stalk'); this.gh.play('Walk', 0.2, 0.9);
      return;
    }
    this.rig.traverse((m) => {
      if (!m.isMesh) return;
      m.material = [].concat(m.material).map((x) => {
        const y = x.clone(); y.name = x.name;
        const c = y.uniforms?.uColor?.value;
        if (c) { if (/Skin/.test(x.name)) c.setRGB(0.72, 0.68, 0.6); else if (/Gold|Gem/.test(x.name)) c.setRGB(0.25, 0.1, 0.35); else c.multiply(new THREE.Color(0.22, 0.18, 0.28)); }
        return y;
      });
      if (m.material.length === 1) m.material = m.material[0];
    });
    if (!this.eyes && this.glow) {
      this.eyes = this.glow(0xc070ff, 0.6);
      (this.gh.bones.head || this.rig).add(this.eyes);
      this.eyes.position.set(0, 0.12, 0.12);
      this.smoke = [];
    }
    this.go('stalk'); this.gh.play('Walk', 0.2, 0.9);
  }

  updBones(dt, t, player) {
    const e = this.e, p = player.pos, d = Math.hypot(p.x - e.pos.x, p.z - e.pos.z), T = this.stT;
    { const beat = Math.pow(Math.max(0, Math.sin(t * (this.frenzy ? 9 : 5.5))), 6), hc = this.bParts?.heart?.material?.uniforms?.uColor?.value;   // the cursed heart beats (faster in a frenzy)
      if (hc && this.heartCol) hc.copy(this.heartCol).multiplyScalar(0.75 + beat * 1.6);
      if (this.heartGlow) this.heartGlow.scale.setScalar(0.45 + beat * 0.5); }
    if (Math.random() < dt * 12) this.fx.sprite(e.center.clone().add(V((Math.random() - 0.5) * 1.2, (Math.random() - 0.2) * 2, (Math.random() - 0.5) * 1.2)), 0x3a1858, { v: V(0, 0.8, 0), life: 0.9, size: 0.5, add: false });
    switch (this.st) {
      case 'stalk':
        this.face(p, dt, 6);
        e.pos.x += Math.sin(e.yaw) * (this.frenzy ? 4.8 : 3.6) * dt; e.pos.z += Math.cos(e.yaw) * (this.frenzy ? 4.8 : 3.6) * dt;
        if ((d < 11 && T > (this.frenzy ? 0.7 : 1.2)) || T > 4) { this.go('wind'); this.gh.play('Charge', 0.15); this.sfx('ghost_laugh', { rate: 0.7, vol: 0.8 }); this.pip('block', 'He\'s going to charge! Shield up and face him (Q / LT)!', 5); }
        break;
      case 'wind':
        this.face(p, dt, 8);
        if (Math.random() < dt * 30) this.fx.sprite(e.center.clone().add(V(0, 0.6, 0)), 0xc070ff, { v: V(0, 1, 0), life: 0.3, size: 0.25 });
        if (T > (this.frenzy ? 0.62 : 1.0)) { this.go('charge'); this.dir = V(Math.sin(e.yaw), 0, Math.cos(e.yaw)); this.chSp = this.frenzy ? 10 : 8.5; this.gh.play(this.gh.acts.Sprint ? 'Sprint' : 'Run', 0.08); this.sfx('whoosh', { rate: 0.5, vol: 1.2 }); }
        break;
      case 'charge': {   // a run at you (his legs at the pace: retime), the stab as he reaches you, then his feet dig in
        const toP = V(p.x - e.pos.x, 0, p.z - e.pos.z), past = toP.dot(this.dir) < 0;
        if (this.did.hit || past) this.chSp = Math.max(0, this.chSp - 28 * dt);
        e.pos.addScaledVector(this.dir, this.chSp * dt);
        if (!this.did.stab && d < 3.4 && !past) { this.did.stab = true; this.gh.play('DashStab', 0.06, 0.9); }
        if (this.did.stab && this.chSp < 0.5 && this.gh.cur !== this.gh.acts.LockIdle && T > 0.5) this.gh.play('LockIdle', 0.25);
        if (d < 1.9 && !this.did.hit) {
          this.did.hit = true;
          const r = player.hurt(4, e.pos.clone(), true);
          if (r === 'blocked') { this.go('sstun'); this.gh.play('Knockdown', 0.1); this.fx.sparks(e.center, 0xffffff, 24, 9); this.fx.shake = Math.max(this.fx.shake, 0.7); this.sfx('block', { rate: 0.6 }); this.sfx('rockhit', { rate: 0.6 }); this.pip('stunned', 'He\'s stunned! Now, the hammer!', 3); return; }
        }
        const dc = Math.hypot(e.pos.x - GK.x, e.pos.z - GK.z);
        if (T > 1.8 || (this.chSp <= 0 && T > 0.9) || dc > GK.R - 2) { if (dc > GK.R - 2) { this.fx.dust(e.pos.clone(), 10, 0x5a4a6a); this.sfx('slam', { rate: 0.8, vol: 0.7 }); } this.go('srecover'); this.gh.play('LockIdle', 0.3); if (this.frenzy && !this.did.hit) this.slamRing(); }
        break;
      }
      case 'sstun':
        if (T > 0.9 && this.gh.cur !== this.gh.acts.Kneel) this.gh.play('Kneel', 0.3);
        if (T > 4.2) { this.go('stalk'); this.gh.play('Walk', 0.3, 0.9); }
        break;
      case 'srecover':
        this.face(p, dt, 3);
        if (T > 1.1) { this.go('stalk'); this.gh.play('Walk', 0.3, 0.9); }
        break;
    }
  }


  // ---------------------------------------------------------------- his bones (build_gharn.py gharn_bones)
  // where a part of the bones mesh sits on its bone at bind (the eye glow's two eyes, the heart gem): for the glows
  bindSpot(mesh, boneName, side = 0) {
    const sk = mesh?.skeleton, bi = sk ? sk.bones.findIndex((b) => b.name === boneName) : -1;
    if (bi < 0) return null;
    const pa = mesh.geometry.attributes.position, v = V(0, 0, 0), sum = V(0, 0, 0);
    let n = 0;
    for (let i = 0; i < pa.count; i++) {
      v.fromBufferAttribute(pa, i);
      if (side && Math.sign(v.x) !== side) continue;
      sum.add(v); n++;
    }
    if (!n) return null;
    return sum.divideScalar(n).applyMatrix4(mesh.bindMatrix).applyMatrix4(sk.boneInverses[bi]);
  }
  // the king's rig back (a retry after the bones beat you)
  unbone() {
    if (!this.ghKing) return;
    this.rigB.visible = false; this.rigKing.visible = true;
    this.gh = this.ghKing; this.rig = this.rigKing; this.ghKing = null;
    if (this.bParts?.crown) this.bParts.crown.visible = true;
    if (this.crown) { this.scene.remove(this.crown.g); this.crown = null; }
    for (const c of this.cuts || []) c.set(V(0, 1, 0), -1e5);
    this.cuts = null; this.crownOff = false; this.frenzy = false;
  }
  // the crown knocked off his skull (at two thirds): it flies, rings on the floor, rolls and lies there
  knockCrown() {
    if (this.crownOff) return;
    this.crownOff = true;
    if (this.bParts?.crown) this.bParts.crown.visible = false;
    const head = this.gh.bones.head?.getWorldPosition(V(0, 0, 0)) || this.e.center.clone().add(V(0, 1, 0));
    const g = new THREE.Group(), gold = ps1Mat({ color: 0xb08a30 }), dk = ps1Mat({ color: 0x5a3a7a });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.16, 8, 1, true), gold); band.material.side = THREE.DoubleSide; g.add(band);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2, sp = new THREE.Mesh(new THREE.ConeGeometry(0.06, k % 2 ? 0.2 : 0.32, 4), gold); sp.position.set(Math.cos(a) * 0.22, 0.13 + (k % 2 ? 0 : 0.05), Math.sin(a) * 0.22); g.add(sp); }
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), dk); gem.position.set(0, 0.02, 0.32); g.add(gem);
    g.position.copy(head);
    this.scene.add(g);
    const back = V(-Math.sin(this.e.yaw), 0, -Math.cos(this.e.yaw));
    this.crown = { g, v: back.multiplyScalar(3.2).add(V((Math.random() - 0.5) * 2, 6, 0)), spin: V(5, 2, 7), rest: false };
    this.fx.sparks(head, 0xffe080, 18, 6); this.fx.shatter?.(head, [0xe8e0cc, 0xb8ae98], 10, 5);
    this.sfx('clank', { rate: 1.35, vol: 1 }); this.sfx('coin', { rate: 0.7, vol: 0.8 });
    this.pip('crown', 'His crown\'s off! He\'s cracking! Again!', 3);
  }
  stepCrown(dt) {
    const c = this.crown;
    if (!c || c.rest) return;
    c.v.y -= 18 * dt;
    c.g.position.addScaledVector(c.v, dt);
    c.g.rotation.x += c.spin.x * dt; c.g.rotation.y += c.spin.y * dt; c.g.rotation.z += c.spin.z * dt;
    if (c.g.position.y < GK.y + 0.16) {
      c.g.position.y = GK.y + 0.16;
      if (Math.abs(c.v.y) > 1.5) { this.sfx('clank', { at: c.g.position, rate: 1.6, vol: 0.6 }); c.v.y = -c.v.y * 0.35; c.v.x *= 0.6; c.v.z *= 0.6; c.spin.multiplyScalar(0.55); }
      else { c.rest = true; c.g.rotation.set(Math.PI / 2 - 0.25, c.g.rotation.y, 0.1); }
    }
  }
  // a frenzied charge that missed: he slams the floor and a ring runs out (jump it)
  slamRing() {
    const e = this.e, m = new THREE.Mesh(this.ringGeo, this.ringMat.clone());
    m.position.copy(e.pos).add(V(0, 0.08, 0)); this.scene.add(m);
    this.rings.push({ c: e.pos.clone(), r: 1, m, hit: false });
    this.fx.shake = Math.max(this.fx.shake, 0.7); this.fx.dust(e.pos.clone(), 18, 0x5a4a6a); this.sfx('quake', { vol: 0.9 }); this.sfx('slam', { rate: 0.55 });
    this.gh.play('Earthbreaker', 0.05);
  }

  // ---------------------------------------------------------------- the end of the bones (the scene drives these)
  // a dissolve sweeps him from his right hand to the crown of his skull: a burning violet edge, and ash, bone and
  // ember flakes peeling off it (sampled from the skinned mesh at the edge, so they come off where it burns)
  dissolveBegin() {
    const R = this.rig;
    R.updateMatrixWorld(true);
    this.cuts = [];
    this.meshes = [];
    R.traverse((m) => {
      if (!m.isMesh || !m.visible) return;
      if (m.isSkinnedMesh) this.meshes.push(m);
      for (const x of [].concat(m.material)) { const c = ps1Cut(x, 0xd890ff, 0.18); if (c) this.cuts.push(c); }
    });
    const hand = (this.gh.bones.handR || this.gh.bones['hand.R'] || this.gh.bones.head).getWorldPosition(V(0, 0, 0));   // (the loader drops the dot from bone names)
    const head = this.gh.bones.head.getWorldPosition(V(0, 0, 0));
    this.cutN = head.clone().sub(hand).normalize();
    let lo = Infinity, hi = -Infinity;
    const v = V(0, 0, 0);
    for (const m of this.meshes) {
      const n = m.geometry.attributes.position.count, step = Math.max(1, Math.floor(n / 300));
      for (let i = 0; i < n; i += step) { m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld); const d = v.dot(this.cutN); lo = Math.min(lo, d); hi = Math.max(hi, d); }
    }
    this.cutW0 = lo - 0.06; this.cutW1 = hi + 0.06;
    this.headW = head.dot(this.cutN);
    this.glows = [...(this.bEyes || []), this.heartGlow].filter(Boolean);
    this.makeFlakes();
    for (const c of this.cuts) c.set(this.cutN, this.cutW0);
  }
  // u: 0 nothing gone .. 1 all of him; dt: for the flakes
  dissolve(u, dt) {
    if (!this.cuts) return;
    const w = this.cutW0 + (this.cutW1 - this.cutW0) * Math.min(1, Math.max(0, u));
    this.cutNow = w;
    for (const c of this.cuts) c.set(this.cutN, w);
    { const q = V(0, 0, 0); for (const gl of this.glows || []) gl.visible = gl.getWorldPosition(q).dot(this.cutN) > w + 0.05; }   // (the eyes and the heart go out as the edge passes)
    if (u <= 0 || u >= 1 || !this.meshes.length) return;
    const v = V(0, 0, 0);
    let made = 0;
    for (let k = 0; k < 120 && made < 20; k++) {
      const m = this.meshes[(Math.random() * this.meshes.length) | 0], n = m.geometry.attributes.position.count;
      m.getVertexPosition((Math.random() * n) | 0, v).applyMatrix4(m.matrixWorld);
      const d = v.dot(this.cutN) - w;
      if (d < -0.02 || d > 0.14) continue;
      this.flake(v, Math.random());
      made++;
    }
  }
  // where on the sweep his skull is (0..1): the scene burns everything up to just short of it, then the rest
  headFrac() { return this.cutW1 > this.cutW0 ? Math.min(0.97, Math.max(0.3, (this.headW - 0.22 - this.cutW0) / (this.cutW1 - this.cutW0))) : 0.9; }
  // how far the sweep has got past his skull (0 not yet .. 1 gone)
  skullGone() { return this.cutNow == null ? 0 : Math.min(1, Math.max(0, (this.cutNow - this.headW + 0.15) / 0.4)); }
  makeFlakes() {
    if (this.fl) { this.fl.pts.visible = true; return; }
    const N = 2600, g = new THREE.BufferGeometry();
    const pos = new Float32Array(N * 3).fill(-1e4), col = new Float32Array(N * 3), a = new Float32Array(N), s = new Float32Array(N);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aA', new THREE.BufferAttribute(a, 1));
    g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, vertexColors: true,
      uniforms: { uScale: { value: 600 }, uMax: { value: 8 } },
      vertexShader: 'uniform float uScale; uniform float uMax; attribute float aA; attribute float aS; varying float vA; varying vec3 vC;\n'
        + 'void main(){ vA = aA; vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = min(aS * uScale / max(0.1, -mv.z), uMax); }',   // (never a great square at the lens)
      fragmentShader: 'varying float vA; varying vec3 vC; void main(){ if (vA <= 0.01) discard; gl_FragColor = vec4(vC, vA); }',
    });
    const pts = new THREE.Points(g, mat);
    pts.frustumCulled = false; pts.renderOrder = 5;
    this.scene.add(pts);
    this.fl = { N, pts, pos, col, a, s, v: new Float32Array(N * 3), life: new Float32Array(N), max: new Float32Array(N), base: new Float32Array(N * 3), i: 0 };
  }
  // one flake: mostly ash, some bone chips, an ember now and then (violet or orange)
  flake(p, r) {
    const F = this.fl, i = F.i++ % F.N, c = r < 0.55 ? [0.36, 0.33, 0.38] : r < 0.82 ? [0.86, 0.82, 0.72] : r < 0.93 ? [0.85, 0.45, 1.0] : [1.0, 0.62, 0.25];
    F.pos.set([p.x, p.y, p.z], i * 3);
    F.base.set(c, i * 3); F.col.set(c, i * 3);
    const out = this.cutN;
    F.v.set([-out.x * 0.6 + (Math.random() - 0.5) * 1.4, 0.5 + Math.random() * 1.6, -out.z * 0.6 + (Math.random() - 0.5) * 1.4], i * 3);
    F.max[i] = F.life[i] = 1.3 + Math.random() * 1.6;
    F.s[i] = (r > 0.82 ? 0.016 : 0.024) * (0.6 + Math.random() * 0.8);
    F.a[i] = 1;
  }
  stepFlakes(dt, t) {
    const F = this.fl;
    if (!F || !F.pts.visible) return;
    for (let i = 0; i < F.N; i++) {
      if (F.life[i] <= 0) continue;
      F.life[i] -= dt;
      const k = i * 3, u = Math.max(0, F.life[i] / F.max[i]);
      F.v[k] += Math.sin(t * 1.7 + i) * 0.6 * dt; F.v[k + 2] += Math.cos(t * 1.3 + i * 0.7) * 0.6 * dt;   // (a slow swirl)
      F.v[k + 1] += 0.25 * dt;
      F.v[k] *= 1 - dt * 0.4; F.v[k + 2] *= 1 - dt * 0.4;
      F.pos[k] += F.v[k] * dt; F.pos[k + 1] += F.v[k + 1] * dt; F.pos[k + 2] += F.v[k + 2] * dt;
      F.a[i] = u < 0.3 ? u / 0.3 : 1;
      const glow = F.base[k] > 0.84 && F.base[k + 1] < 0.7 ? 1 : u;   // (embers keep their colour, ash and bone darken)
      F.col[k] = F.base[k] * (0.45 + 0.55 * glow); F.col[k + 1] = F.base[k + 1] * (0.45 + 0.55 * glow); F.col[k + 2] = F.base[k + 2] * (0.45 + 0.55 * glow);
      if (F.life[i] <= 0) { F.a[i] = 0; F.pos[k + 1] = -1e4; }
    }
    const g = F.pts.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; g.attributes.aA.needsUpdate = true; g.attributes.aS.needsUpdate = true;
    F.pts.material.uniforms.uScale.value = innerHeight * 0.55; F.pts.material.uniforms.uMax.value = Math.max(3, innerHeight / 160);
  }
  // the skull, all that's left: it drops from where his head was, bounces and rolls along the floor (dir: which way)
  skullDrop(dir) {
    const head = this.gh.bones.head.getWorldPosition(V(0, 0, 0));
    this.skull.visible = true;
    this.skull.position.copy(head);
    this.skull.rotation.set(0, this.e.yaw, 0);
    const d = dir.clone().setY(0).normalize();
    this.sk = { v: d.multiplyScalar(2.6).add(V(0, 0.4, 0)), roll: V(d.z, 0, -d.x), rest: false, bounces: 0 };
  }
  stepSkull(dt) {
    const S = this.sk;
    if (!S || S.rest) return;
    const r = this.skullR || 0.4, p = this.skull.position;
    S.v.y -= 20 * dt;
    p.addScaledVector(S.v, dt);
    if (p.y < GK.y + r) {
      p.y = GK.y + r;
      if (S.v.y < -2) { S.v.y = -S.v.y * 0.38; S.bounces++; this.sfx('rockhit', { at: p, rate: 1.3 - S.bounces * 0.1, vol: 0.9 }); this.fx.dust(p.clone().setY(GK.y), 6, 0x5a4a6a); }
      else S.v.y = 0;
      S.v.x *= 1 - dt * 1.4; S.v.z *= 1 - dt * 1.4;
      const sp = Math.hypot(S.v.x, S.v.z);
      this.skull.rotateOnWorldAxis(S.roll, (sp / r) * dt);
      if (sp < 0.12 && Math.abs(S.v.y) < 0.1) { S.rest = true; this.sfx('rockhit', { at: p, rate: 1.6, vol: 0.4 }); }
    }
  }

  // ---------------------------------------------------------------- the end of him (the scene drives these)
  // a frame of the end scene: his pose, the flakes, the skull rolling, the crown
  cine(dt, t) { this.e.flash = 0; this.gh.mixer.update(dt); this.stepFlakes(dt, t); this.stepSkull(dt); this.stepCrown(dt); }
  // flat on the floor, writhing, the body going to dust a little at a time (u 0..1); the skull left last
  agony(u, t) {
    const e = this.e;
    if (this.gh.cur !== this.gh.acts.Sleep) this.gh.play('Sleep', 0.5);
    this.root.rotation.z = Math.sin(t * 9) * 0.04 * (1 - u);
    this.rig.scale.set(1 - u * 0.15, Math.max(0.02, 1 - u * 1.1), 1 - u * 0.15);
    if (Math.random() < 0.6) this.fx.sprite(e.pos.clone().add(V((Math.random() - 0.5) * 2.4, 0.3 + Math.random() * 0.8, (Math.random() - 0.5) * 2.4)), Math.random() < 0.5 ? 0x8a7a6a : 0x3a1858, { v: V((Math.random() - 0.5) * 0.6, 0.8 + Math.random(), (Math.random() - 0.5) * 0.6), life: 1.4, size: 0.4, add: false });
    if (u > 0.7 && !this.skull.visible) { this.skull.visible = true; this.skull.position.copy(e.pos).add(V(0, 0.35, 0.6)); this.skull.rotation.set(-0.3, e.yaw, 0.2); }
    if (u >= 1) this.root.visible = false;
  }
  // the sword comes down on the skull: it bursts, and the dark with it
  smite() {
    const p = this.skull.position.clone();
    this.skull.visible = false;
    this.fx.ring(p, 0xffe8a0, 7, 0.6); this.fx.ring(p, 0xc090ff, 5, 0.5); this.fx.sparks(p, 0xffffff, 40, 12); this.fx.sparks(p, 0xb070ff, 30, 10);
    for (let k = 0; k < 40; k++) this.fx.sprite(p.clone(), 0x3a1858, { v: V((Math.random() - 0.5) * 9, Math.random() * 6, (Math.random() - 0.5) * 9), life: 1.6, size: 0.7, add: false });
    this.fx.shake = Math.max(this.fx.shake, 1.4);
    this.st = 'gone';
    this.enemies.list = this.enemies.list.filter((x) => x !== this.e);
    this.e.dead = true;
  }
}
