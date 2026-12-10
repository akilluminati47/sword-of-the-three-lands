// Bugs and crabs: procedural low-poly critters with leg/claw/wing animation,
// telegraphed attacks, knockback, juggles, guard (crabs) and juicy deaths.
import * as THREE from 'three';
import { mulberry32 } from './noise.js';
import { ps1Mat } from './ps1.js';
import { BIOMES, ISLAND_R } from './world.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const wrap = (a) => (Number.isFinite(a) ? a - Math.PI * 2 * Math.round(a / (Math.PI * 2)) : 0);

export function tex(w, h, fn) {
  const d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = fn(x, y), i = (y * w + x) * 4;
    for (let k = 0; k < 4; k++) d[i + k] = Math.max(0, Math.min(255, Math.round((c[k] ?? 1) * 255)));
  }
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

const r0 = mulberry32(77);
const ET = {
  beetle: tex(16, 16, (x, y) => { const b = (y + (x >> 2)) % 6; return b < 2 ? [0.25, 0.75, 0.35] : b < 4 ? [0.15, 0.45, 0.55] : [0.45, 0.2, 0.6]; }),
  scarab: tex(16, 16, (x, y) => { const b = (y + (x >> 2)) % 6; return b < 3 ? [0.95, 0.72, 0.2] : [0.6, 0.38, 0.12]; }),
  mite: tex(16, 16, (x, y) => (((x + y) % 5) === 0 ? [0.95, 1, 1] : [0.45, 0.75, 0.95])),
  wasp: tex(8, 16, (x, y) => ((y >> 2) % 2 ? [0.1, 0.08, 0.06] : [1.0, 0.8, 0.15])),
  crab: tex(16, 16, () => (r0() < 0.12 ? [0.98, 0.9, 0.7] : [0.88, 0.32 + r0() * 0.08, 0.16])),
  ice: tex(16, 16, (x, y) => (((x * 3 + y) % 7) === 0 ? [1, 1, 1] : [0.55, 0.85, 1.0])),
  pod: tex(16, 16, (x, y) => ((y + (x >> 1)) % 5 < 2 ? [0.95, 0.4, 0.6] : [0.3, 0.62, 0.2])),
  scorp: tex(16, 16, (x, y) => (((x >> 2) + (y >> 2)) % 2 ? [0.55, 0.3, 0.12] : [0.82, 0.5, 0.18])),
  mud: tex(16, 16, (x, y) => { const b = ((x + (y >> 1)) % 7) < 2; return r0() < 0.08 ? [0.78, 0.62, 0.36] : b ? [0.5, 0.36, 0.17] : [0.4, 0.28, 0.13]; }),
  fuse: tex(16, 16, (x, y) => (((x - 4) ** 2 + (y - 5) ** 2 < 7) || ((x - 12) ** 2 + (y - 12) ** 2 < 8) ? [0.08, 0.06, 0.08] : [0.82, 0.16, 0.12])),
  rock: tex(16, 16, (x, y) => { const k = 0.8 + r0() * 0.3; return ((x * 5 + y * 3) % 13) === 0 ? [0.28, 0.27, 0.27] : [0.5 * k, 0.49 * k, 0.48 * k]; }),
  puff: tex(16, 16, (x, y) => (((x + y * 2) % 9) < 2 ? [1, 1, 1] : [0.72, 0.9, 1])),
  wing: tex(16, 16, (x, y) => { const u = x / 15 - 0.5, v = y / 15 - 0.5; return [0.85, 0.95, 1, (u * u * 3 + v * v * 1.2) < 0.25 ? 0.75 : 0]; }),
};

export const TYPES = {
  beetle: { biome: 0, hp: 3, speed: 3.4, r: 0.38, reach: 1.0, dmg: 1, aggro: 11, h: 0.45, build: 'bug', shell: 'beetle', belly: 0x1d2a1a, leg: 0x2b2416, eye: 0xffe14a, goo: 0x9cff3a, scale: 1 },
  wasp: { biome: 0, hp: 2, speed: 4.2, r: 0.32, reach: 1.1, dmg: 1, aggro: 13, h: 0.4, build: 'wasp', fly: true, eye: 0xff4a2a, goo: 0xffe04a, scale: 1 },
  scarab: { biome: 1, hp: 4, speed: 3.0, r: 0.42, reach: 1.05, dmg: 1, aggro: 10, h: 0.5, build: 'bug', shell: 'scarab', belly: 0x3a2410, leg: 0x2a1a0c, eye: 0x7af0ff, goo: 0xffa42a, scale: 1.1 },
  crab: { biome: 1, hp: 5, speed: 2.5, r: 0.5, reach: 1.25, dmg: 1, aggro: 10, h: 0.55, build: 'crab', shell: 'crab', leg: 0xc0401c, eye: 0x101010, goo: 0xff7a2a, guard: true, scale: 1 },
  icecrab: { biome: 2, hp: 9, speed: 2.1, r: 0.75, reach: 1.7, dmg: 2, heavy: true, aggro: 11, h: 0.8, build: 'crab', shell: 'ice', leg: 0x6aa8d8, eye: 0x101828, goo: 0x7ff0ff, guard: true, spikes: true, scale: 1.5 },
  mite: { biome: 2, hp: 3, speed: 3.6, r: 0.38, reach: 1.0, dmg: 1, aggro: 11, h: 0.45, build: 'bug', shell: 'mite', belly: 0x1a2a3a, leg: 0x23364a, eye: 0xff5ad8, goo: 0x9fe8ff, scale: 1 },
  // ranged
  spitter: { biome: 0, hp: 3, speed: 1.4, r: 0.42, reach: 1, dmg: 1, aggro: 16, h: 0.7, build: 'spitter', ranged: true, keep: 7.5, range: 16,
    proj: { speed: 10, grav: 9, color: 0x9cff3a, count: 1 }, eye: 0xffe14a, goo: 0x9cff3a, scale: 1 },
  // (fireAt: the shot leaves that far into the attack, at the peak of the tail's whip forward)
  stinger: { biome: 1, hp: 4, speed: 2.4, r: 0.45, reach: 1, dmg: 1, aggro: 16, h: 0.5, build: 'stinger', ranged: true, keep: 8, range: 17, fireAt: 0.1,
    proj: { speed: 15, grav: 0, color: 0xffa03a, count: 1 }, eye: 0xff3a2a, goo: 0xffa03a, scale: 1 },
  wisp: { biome: 2, hp: 3, speed: 2.8, r: 0.38, reach: 1, dmg: 1, aggro: 16, h: 0.4, build: 'wisp', ranged: true, fly: true, keep: 8, range: 17,
    proj: { speed: 12, grav: 0, color: 0x9feaff, count: 3, spread: 0.26 }, eye: 0x9feaff, goo: 0x9feaff, scale: 1 },
  // a blob of walking mud: hop, hop, and when it pops, two small ones hop out of it
  gloop: { biome: 0, hp: 4, speed: 2.6, r: 0.45, reach: 1.0, dmg: 1, aggro: 11, h: 0.6, build: 'gloop', splits: 'glooplet', eye: 0xffffff, goo: 0x9a7436, scale: 1.1 },
  glooplet: { biome: 0, hp: 1, speed: 3.6, r: 0.4, reach: 1.0, dmg: 1, aggro: 14, h: 0.55, build: 'gloop', eye: 0xffffff, goo: 0x9a7436, scale: 0.62 },
  // runs up and lights its own fuse: everything round it takes the bang, its friends too. Knock it away while it fizzes
  fusebug: { biome: 1, hp: 3, speed: 4.2, r: 0.4, reach: 1.5, dmg: 1, aggro: 12, h: 0.5, build: 'fusebug', fuse: 1.15, blast: 2.7, eye: 0xffe14a, goo: 0xff6a2a, scale: 1 },
  // a rock, till you're next to it. A plain swing only rings off it: a kick, a heavy blow, the hammer, an arrow
  rockling: { biome: 2, hp: 5, speed: 2.4, r: 0.46, reach: 1.05, dmg: 1, aggro: 3.6, h: 0.6, build: 'rockling', hard: true, lurk: true, eye: 0xffb030, goo: 0x9a9aa8, scale: 1.1 },
  // a puff of bad weather: no bite at all, it just blows you off things
  gustling: { biome: 2, hp: 2, speed: 3.2, r: 0.38, reach: 1, dmg: 0, aggro: 15, h: 0.4, build: 'gustling', ranged: true, fly: true, keep: 5, range: 7.5, fireAt: 0.12, gust: 8.5,
    proj: { speed: 10, color: 0xd8f6ff }, eye: 0x2a5a8a, goo: 0xd8f6ff, scale: 1.05 },
};
const BIOME_MIX = [['beetle', 'beetle', 'wasp', 'spitter', 'gloop'], ['crab', 'scarab', 'crab', 'stinger', 'fusebug'], ['mite', 'icecrab', 'mite', 'wisp', 'rockling', 'gustling']];
export { BIOME_MIX };

const VENOM_HOT = new THREE.Color(0xfff0a0);   // (a stinger's barb, fully wound up)
const TAIL_W = [1.8, 1.0, 0.6, 0.4, 0.3];   // (how much of the sting's swing each tail joint takes, base first)
// (one geometry per shape and size, shared by every foe built from it: summoned foes come and go all game, and a
// geometry left behind keeps its GPU buffers)
const GEO = new Map();
const memo = (k, f) => { let g = GEO.get(k); if (!g) { g = f(); GEO.set(k, g); } return g; };
const G = {
  ico: (r) => memo(`i${r}`, () => new THREE.IcosahedronGeometry(r, 0)), octa: (r) => memo(`o${r}`, () => new THREE.OctahedronGeometry(r, 0)),
  dodec: (r) => memo(`d${r}`, () => new THREE.DodecahedronGeometry(r, 0)), box: (x, y, z) => memo(`b${x},${y},${z}`, () => new THREE.BoxGeometry(x, y, z)),
  cone: (r, h, s) => memo(`c${r},${h},${s}`, () => new THREE.ConeGeometry(r, h, s)), cyl: (a, b, h, s) => memo(`y${a},${b},${h},${s}`, () => new THREE.CylinderGeometry(a, b, h, s)),
};

function part(parent, geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  parent.add(m);
  return m;
}

// leg: pivot group at the hip, a thin box hanging down and out
function leg(parent, mat, x, y, z, len, out) {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, z);
  const seg = part(pivot, G.box(0.035, len, 0.035), mat, out * 0.08, -len / 2 + 0.02, 0);
  seg.rotation.z = out * 0.7;
  parent.add(pivot);
  return pivot;
}

class Enemy {
  constructor(kind, x, z, world) {
    const T = TYPES[kind];
    this.kind = kind;
    this.T = T;
    this.home = new THREE.Vector3(x, 0, z);
    this.pos = new THREE.Vector3(x, world.terrain(x, z), z);
    this.vel = new THREE.Vector3();
    this.vy = 0;
    this.yaw = Math.random() * Math.PI * 2;
    this.moveYaw = this.yaw;
    this.hp = T.hp;
    this.state = 'idle';
    this.t = Math.random() * 3;
    this.gait = Math.random() * 10;
    this.cool = rnd(0.5, 1.5);
    this.flash = 0;
    this.stun = 0;
    this.spin = 0;
    this.guarding = false;
    this.dead = false;
    this.respawn = 0;
    this.wander = this.home.clone();
    this.mats = [];
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.legs = [];
    this.claws = [];
    this.wings = [];
    const m = (o) => { const mat = ps1Mat(o); this.mats.push(mat); return mat; };
    this.colors = [];
    if (T.build === 'bug') this.buildBug(m);
    else if (T.build === 'crab') this.buildCrab(m);
    else if (T.build === 'spitter') this.buildSpitter(m);
    else if (T.build === 'stinger') this.buildStinger(m);
    else if (T.build === 'wisp') this.buildWisp(m);
    else if (T.build === 'gloop') this.buildGloop(m);
    else if (T.build === 'fusebug') this.buildFusebug(m);
    else if (T.build === 'rockling') this.buildRockling(m);
    else if (T.build === 'gustling') this.buildGustling(m);
    else this.buildWasp(m);
    this.root.scale.setScalar(T.scale);
    this.grounded = true;
  }

  buildSpitter(m) {
    const pod = m({ map: ET.pod }), leaf = m({ color: 0x3a8a2a }), dark = m({ color: 0x1a0c10 });
    this.eyeMat = m({ color: this.T.eye, emissive: true });
    const b = this.body;
    this.shell = part(b, G.ico(0.32), pod, 0, 0.5, 0, 1, 1.15, 1);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2, petal = part(b, G.cone(0.14, 0.42, 4), leaf, Math.sin(a) * 0.3, 0.22, Math.cos(a) * 0.3);
      petal.rotation.set(Math.cos(a) * 1.1, 0, -Math.sin(a) * 1.1);
    }
    const mouth = part(b, G.cyl(0.12, 0.16, 0.16, 6), dark, 0, 0.62, 0.26);
    mouth.rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) part(b, G.octa(0.045), this.eyeMat, s * 0.13, 0.78, 0.24);
    for (let i = 0; i < 4; i++) this.legs.push(leg(b, leaf, Math.sin(i * 1.57 + 0.78) * 0.22, 0.2, Math.cos(i * 1.57 + 0.78) * 0.22, 0.24, Math.sign(Math.sin(i * 1.57 + 0.78))));
    this.muzzle = new THREE.Object3D();
    this.muzzle.position.set(0, 0.62, 0.4);
    b.add(this.muzzle);
    this.colors = [0x3a8a2a, 0xf06890, 0x9cff3a, 0x1a0c10];
  }

  buildStinger(m) {
    const shell = m({ map: ET.scorp }), legM = m({ color: 0x5a3010 });
    this.eyeMat = m({ color: this.T.eye, emissive: true });
    const tipM = m({ color: this.T.proj.color, emissive: true });
    const b = this.body;
    this.shell = part(b, G.dodec(0.3), shell, 0, 0.26, 0, 1.15, 0.45, 1.5);
    for (const s of [-1, 1]) {
      part(b, G.octa(0.035), this.eyeMat, s * 0.08, 0.4, 0.38);
      const claw = part(b, G.box(0.1, 0.07, 0.22), shell, s * 0.24, 0.24, 0.52);
      claw.rotation.y = -s * 0.4;
      for (const z of [-0.25, -0.08, 0.1, 0.26]) this.legs.push(leg(b, legM, s * 0.3, 0.24, z, 0.3, s));
    }
    // tail arching over the back: ridged plates, smaller and smaller, each with a dark spine on top
    const dark = m({ color: 0x3a1a08 }), bulbM = m({ map: ET.scorp, color: 0xffc890 });
    this.tail = [];
    let prev = b;
    const seg = [[0, 0.32, -0.42], [0, 0.16, -0.12], [0, 0.18, 0.02], [0, 0.16, 0.1], [0, 0.12, 0.12]];
    seg.forEach(([x, y, z], i) => {
      const g = new THREE.Group(), r = 0.11 - i * 0.012;
      g.position.set(x, y, z);
      part(g, G.dodec(r), shell, 0, 0, 0, 1, 0.9, 1.25);
      const sp = part(g, G.cone(r * 0.32, r * 0.8, 4), dark, 0, r * 0.82, -r * 0.15);
      sp.rotation.x = -0.5;
      if (i) part(prev, G.ico(r * 0.75), legM, x / 2, y / 2, z / 2);   // (a joint between plates: no gaps in the tail)
      prev.add(g);
      this.tail.push(g);
      prev = g;
    });
    // the sting: a swollen venom bulb with glowing glands, and a hooked barb whose point glows hotter as it winds up
    part(prev, G.ico(0.085), bulbM, 0, 0.07, 0.07, 1, 0.85, 1.4);
    for (const s of [-1, 1]) part(prev, G.octa(0.03), tipM, s * 0.07, 0.07, 0.08, 0.6, 1, 1.8);
    const barb = new THREE.Group();
    barb.position.set(0, 0.08, 0.17);
    prev.add(barb);
    const base = part(barb, G.cone(0.05, 0.14, 4), dark, 0, 0, 0.03);
    base.rotation.x = Math.PI / 2;
    const hook = part(barb, G.cone(0.032, 0.13, 4), tipM, 0, -0.035, 0.12);
    hook.rotation.x = Math.PI / 2 + 0.85;
    this.venom = tipM;
    this.muzzle = new THREE.Object3D();
    this.muzzle.position.set(0, -0.08, 0.16);   // (the hook's point: the shot leaves from here)
    barb.add(this.muzzle);
    this.colors = [0xd0802a, 0x8a4a18, 0xffa03a, 0x3a1a08];
  }

  buildWisp(m) {
    const core = m({ map: ET.ice, emissive: true }), shard = m({ map: ET.mite });
    this.eyeMat = m({ color: this.T.eye, emissive: true });
    const b = this.body;
    this.shell = part(b, G.octa(0.24), core, 0, 0, 0, 1, 1.4, 1);
    this.orbit = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2, s = part(this.orbit, G.octa(0.1), shard, Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42, 0.7, 2.2, 0.7);
      s.rotation.z = 0.3;
    }
    b.add(this.orbit);
    part(b, G.octa(0.05), this.eyeMat, 0, 0.05, 0.2);
    this.muzzle = new THREE.Object3D();
    this.muzzle.position.set(0, 0, 0.3);
    b.add(this.muzzle);
    this.colors = [0x9feaff, 0xffffff, 0x6aa8d8, 0xd8f6ff];
  }

  buildGloop(m) {
    const mud = m({ map: ET.mud }), wet = m({ color: 0x5a3f1c }), white = m({ color: 0xfff8e8 }), dark = m({ color: 0x140c06 });
    this.eyeMat = m({ color: this.T.eye, emissive: true });
    const b = this.body;
    part(b, G.cyl(0.4, 0.5, 0.12, 9), wet, 0, 0.06, 0);
    this.shell = part(b, G.ico(0.42), mud, 0, 0.36, 0, 1.08, 0.9, 1.0);
    part(b, G.ico(0.2), mud, 0.08, 0.72, -0.05, 1, 0.9, 1);   // (a drip of itself on top)
    for (let i = 0; i < 5; i++) { const a = i * 1.26 + 0.4; part(b, G.ico(0.13), wet, Math.sin(a) * 0.42, 0.12, Math.cos(a) * 0.4, 1, 0.8, 1); }
    for (const s of [-1, 1]) {   // (one eye bigger than the other)
      const r = s < 0 ? 1 : 1.35;
      part(b, G.ico(0.1), this.eyeMat, s * 0.17, 0.6, 0.32, r, r, 0.8);
      part(b, G.ico(0.045), dark, s * 0.16, 0.6, 0.42, r, r, 0.7);
    }
    part(b, G.ico(0.16), dark, 0, 0.33, 0.37, 1.2, 0.55, 0.5);
    for (const x of [-0.08, 0.1]) part(b, G.cone(0.035, 0.1, 4), white, x, 0.31, 0.45);
    this.colors = [0x6a4a20, 0x8a6430, 0x4a3214, 0x9a7a44];
  }

  buildFusebug(m) {
    const shell = m({ map: ET.fuse }), dark = m({ color: 0x1a1014 }), rope = m({ color: 0xd8c08a });
    this.eyeMat = m({ color: this.T.eye, emissive: true });
    this.wickMat = m({ color: 0x6a4a2a, emissive: true });
    const b = this.body;
    this.shell = part(b, G.ico(0.34), shell, 0, 0.38, -0.05, 1, 0.92, 1.08);
    this.head = part(b, G.ico(0.15), dark, 0, 0.3, 0.32);
    for (const s of [-1, 1]) {
      part(this.head, G.octa(0.045), this.eyeMat, s * 0.08, 0.05, 0.1);
      for (const z of [-0.2, 0.02, 0.22]) this.legs.push(leg(b, dark, s * 0.22, 0.24, z, 0.3, s));
    }
    const w = new THREE.Group(); w.position.set(0, 0.68, -0.08); b.add(w);
    part(w, G.cyl(0.07, 0.09, 0.09, 6), dark, 0, 0.02, 0);
    const cord = part(w, G.cyl(0.022, 0.022, 0.26, 4), rope, 0, 0.16, -0.03); cord.rotation.x = -0.35;
    this.wick = part(w, G.octa(0.05), this.wickMat, 0, 0.3, -0.08);
    this.colors = [0xd02a1e, 0x1a1014, 0xffa03a, 0xffe14a];
  }

  buildRockling(m) {
    const rock = m({ map: ET.rock }), dark = m({ color: 0x2a2826 }), moss = m({ color: 0x5f7a4a });
    this.eyeMat = m({ color: this.T.eye, emissive: true });
    const b = this.body;
    this.shell = part(b, G.dodec(0.44), rock, 0, 0.4, 0, 1.1, 0.85, 1.05);
    part(b, G.dodec(0.2), rock, 0.2, 0.7, -0.1); part(b, G.dodec(0.16), rock, -0.28, 0.6, 0.08);
    part(b, G.ico(0.2), moss, -0.05, 0.74, -0.08, 1.3, 0.35, 1.2);
    this.face = new THREE.Group(); b.add(this.face);
    part(this.face, G.box(0.46, 0.13, 0.1), dark, 0, 0.42, 0.4);
    for (const s of [-1, 1]) {
      part(this.face, G.octa(0.055), this.eyeMat, s * 0.12, 0.42, 0.46);
      for (const z of [-0.2, 0.2]) this.legs.push(leg(b, dark, s * 0.26, 0.2, z, 0.28, s));
    }
    this.colors = [0x8a8884, 0x5a5856, 0xb0aeaa, 0x5f7a4a];
  }

  buildGustling(m) {
    const puff = m({ map: ET.puff }), soft = m({ color: 0xbfe4f8 }), leafM = m({ color: 0x8ac06a }), dark = m({ color: 0x2a3a5a });
    this.eyeMat = m({ color: this.T.eye, emissive: true });
    const b = this.body;
    this.shell = part(b, G.ico(0.27), puff, 0, 0.1, 0);
    for (const [x, y, z, k] of [[-0.2, 0.16, -0.08, 0.7], [0.2, 0.18, -0.08, 0.75], [0, 0.32, -0.06, 0.7], [-0.15, -0.02, 0.13, 0.5], [0.15, -0.02, 0.13, 0.5]]) part(b, G.ico(0.27), puff, x, y, z, k, k, k);
    part(b, G.cone(0.17, 0.5, 6), soft, 0, -0.26, -0.06).rotation.x = Math.PI + 0.35;
    part(b, G.cone(0.08, 0.3, 5), soft, 0.05, -0.5, -0.2).rotation.x = Math.PI + 0.9;
    for (const s of [-1, 1]) { part(b, G.octa(0.045), this.eyeMat, s * 0.09, 0.17, 0.26); const br = part(b, G.box(0.12, 0.03, 0.03), dark, s * 0.1, 0.25, 0.26); br.rotation.z = s * 0.5; }
    this.puff = part(b, G.ico(0.06), dark, 0, 0.02, 0.28);   // (its mouth: an O when it blows)
    this.orbit = new THREE.Group();   // (leaves, caught up in it)
    for (let i = 0; i < 3; i++) { const a = i * 2.1, l = part(this.orbit, G.octa(0.08), leafM, Math.cos(a) * 0.5, (i - 1) * 0.12, Math.sin(a) * 0.5, 1, 0.3, 0.6); l.rotation.z = i; }
    b.add(this.orbit);
    this.muzzle = new THREE.Object3D(); this.muzzle.position.set(0, 0.02, 0.35); b.add(this.muzzle);
    this.colors = [0xd8f6ff, 0xffffff, 0x9fd0f0, 0x8ac06a];
  }

  buildBug(m) {
    const T = this.T, shell = m({ map: ET[T.shell] }), belly = m({ color: T.belly }), legM = m({ color: T.leg });
    const eye = m({ color: T.eye, emissive: true });
    this.eyeMat = eye;
    const b = this.body;
    this.shell = part(b, G.ico(0.28), shell, 0, 0.27, -0.02, 1.0, 0.6, 1.35);
    part(b, G.ico(0.17), belly, 0, 0.22, 0.3);
    this.head = part(b, G.ico(0.13), belly, 0, 0.22, 0.46);
    for (const s of [-1, 1]) {
      const md = part(this.head, G.cone(0.025, 0.14, 4), legM, s * 0.05, -0.02, 0.12);
      md.rotation.set(Math.PI / 2, 0, -s * 0.5);
      part(this.head, G.octa(0.035), eye, s * 0.075, 0.03, 0.08);
      const ant = part(this.head, G.box(0.012, 0.26, 0.012), legM, s * 0.05, 0.12, 0.05);
      ant.rotation.set(0.8, 0, -s * 0.4);
      for (const z of [-0.2, 0.04, 0.26]) this.legs.push(leg(b, legM, s * 0.18, 0.22, z, 0.3, s));
    }
    this.colors = [T.belly, 0xffffff, ...[0, 0, 0].map(() => new THREE.Color().setRGB(...(T.shell === 'beetle' ? [0.25, 0.75, 0.35] : T.shell === 'scarab' ? [0.95, 0.72, 0.2] : [0.5, 0.8, 1])).getHex()), T.goo];
  }

  buildCrab(m) {
    const T = this.T, shell = m({ map: ET[T.shell] }), legM = m({ color: T.leg }), eye = m({ color: T.eye });
    this.eyeMat = m({ color: 0xffffff, emissive: true });
    const b = this.body;
    this.shell = part(b, G.dodec(0.32), shell, 0, 0.32, 0, 1.45, 0.55, 1.0);
    for (const s of [-1, 1]) {
      const stalk = part(b, G.cyl(0.018, 0.018, 0.16, 4), legM, s * 0.09, 0.47, 0.18);
      part(stalk, G.ico(0.04), eye, 0, 0.09, 0);
      part(stalk, G.octa(0.016), this.eyeMat, 0, 0.1, 0.035);
      for (const z of [-0.16, 0.0, 0.16]) this.legs.push(leg(b, legM, s * 0.38, 0.28, z, 0.36, s));
      // claw: arm + fixed upper pincer + moving jaw
      const arm = new THREE.Group();
      arm.position.set(s * 0.32, 0.3, 0.3);
      part(arm, G.box(0.09, 0.09, 0.26), shell, 0, 0, 0.1);
      const pin = new THREE.Group();
      pin.position.set(0, 0.02, 0.26);
      part(pin, G.box(0.16, 0.1, 0.24), shell, 0, 0.03, 0.1);
      const jaw = new THREE.Group();
      jaw.position.set(0, -0.03, 0.0);
      part(jaw, G.box(0.13, 0.06, 0.2), shell, 0, -0.02, 0.1);
      pin.add(jaw);
      arm.add(pin);
      b.add(arm);
      this.claws.push({ arm, pin, jaw, s });
    }
    if (T.spikes) for (let i = 0; i < 5; i++) {
      const sp = part(b, G.octa(0.09), m({ color: 0xd8f6ff, emissive: true }), rnd(-0.3, 0.3), 0.48, rnd(-0.2, 0.2), 0.6, 2.2, 0.6);
      sp.rotation.z = rnd(-0.4, 0.4);
    }
    this.colors = T.shell === 'ice' ? [0x9fe8ff, 0xffffff, 0x6aa8d8, 0x3a78c8] : [0xe0502a, 0xffd0a0, 0xa02a10, 0xff8a3a];
  }

  buildWasp(m) {
    const T = this.T, stripe = m({ map: ET.wasp }), dark = m({ color: 0x1a140c }), wingM = m({ map: ET.wing, alphaTest: 0.5, side: THREE.DoubleSide, emissive: true });
    this.eyeMat = m({ color: T.eye, emissive: true });
    const b = this.body;
    part(b, G.ico(0.11), dark, 0, 0, 0.12);
    this.shell = part(b, G.ico(0.15), stripe, 0, -0.03, -0.12, 0.9, 0.9, 1.6);
    part(b, G.cone(0.03, 0.12, 4), dark, 0, -0.06, -0.4).rotation.x = -Math.PI / 2;
    for (const s of [-1, 1]) {
      part(b, G.octa(0.04), this.eyeMat, s * 0.06, 0.02, 0.22);
      const w = new THREE.Group();
      w.position.set(s * 0.06, 0.08, 0.08);
      part(w, new THREE.PlaneGeometry(0.34, 0.16), wingM, s * 0.17, 0, -0.04).rotation.x = -Math.PI / 2;
      b.add(w);
      this.wings.push({ w, s });
      for (const z of [-0.02, 0.1]) this.legs.push(leg(b, dark, s * 0.06, -0.06, z, 0.16, s));
    }
    this.colors = [0xffd030, 0x1a140c, 0xffffff, 0xfff080];
  }

  get center() { return this.pos.clone().add(new THREE.Vector3(0, this.T.h * 0.6 * this.T.scale + (this.T.fly ? this.hover : 0), 0)); }
}

export class Enemies {
  constructor(scene, world, fx, seed) {
    this.scene = scene;
    this.world = world;
    this.fx = fx;
    this.list = [];
    this.tokens = 0;
    const R = mulberry32(seed * 31 + 5);
    for (let k = 0; k < 3; k++) {
      const centers = [];
      for (let t = 0; t < 400 && centers.length < 10; t++) {
        const a = world.centers[k] + (R() - 0.5) * 1.6, rr = 62 + R() * (ISLAND_R - 75);
        const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
        const reg = world.region(x, z);
        if (reg.idx !== k || world.terrain(x, z) < 1.5) continue;
        if (centers.some((c) => Math.hypot(c.x - x, c.z - z) < 18)) continue;
        centers.push({ x, z });
      }
      const s = world.shrines[k];
      centers.push({ x: s.x + 9, z: s.z + 4 }, { x: s.x - 8, z: s.z - 6 });
      for (const c of centers) {
        const n = 2 + Math.floor(R() * 3);
        for (let i = 0; i < n; i++) {
          const kind = BIOME_MIX[k][Math.floor(R() * BIOME_MIX[k].length)];
          const x = c.x + (R() - 0.5) * 8, z = c.z + (R() - 0.5) * 8;
          if (world.terrain(x, z) < 1.0) continue;
          const e = new Enemy(kind, x, z, world);
          e.hover = 1.4;
          scene.add(e.root);
          this.list.push(e);
        }
      }
    }
    this.count = this.list.length;
  }

  alive() { return this.list.filter((e) => !e.dead && e.state !== 'dying'); }

  // boss waves and roamers: summon a critter. It claws up out of the ground (or hops down onto a floor), settles, rears
  // up at you with a hiss (the taunt), and only then comes
  spawn(kind, x, z, o = {}) {
    const e = new Enemy(kind, x, z, this.world);
    e.hover = 1.4;
    e.summoned = true;
    e.state = 'rise'; e.t = 0;
    e.cool = 1.2 + Math.random();
    if (o.y !== undefined) { e.pos.y = o.y; e.home.y = o.y; }
    const gy = e.pos.y;
    // out in the open it claws up out of the ground; on a floor (the keep, the sky base) it lands on it with a hop:
    // starting under a floor, the ground test misses the floor and it drops through to the island far below
    if (o.y === undefined) { e.pos.y -= 1.2; e.vy = 7; } else { e.pos.y += 0.05; e.vy = 3.5; }
    if (o.dark) this.darken(e, o.dark === 'always');
    this.scene.add(e.root);
    this.list.push(e);
    this.fx.dust(new THREE.Vector3(x, gy, z), 8, 0x6a5a48);
    this.fx.ring(new THREE.Vector3(x, gy, z), e.T.goo, 1.6, 0.4);
    return e;
  }

  // the keep's corruption: darker shell, red eyes, tougher, quicker
  // (force: what guards the Windkeepers' old places is dark whatever land it's from, freed or not)
  darken(e, force = false) {
    if (e.dark || (!force && this.freed?.[e.T.biome])) return;
    e.dark = true;
    const T = e.T;
    e.T0 = T; e.cols0 = e.mats.map((m) => m.uniforms?.uColor?.value.clone()); e.colors0 = e.colors;
    e.T = { ...T, hp: Math.round(T.hp * 1.6), speed: T.speed * 1.15, aggro: T.aggro + 5, eye: 0xff2a2a, goo: 0xb050ff };
    e.hp = e.T.hp;
    const purple = new THREE.Color(0x24122e);
    for (const m of e.mats) if (m !== e.eyeMat && m.uniforms?.uColor) m.uniforms.uColor.value.lerp(purple, 0.55);
    e.colors = (e.colors || []).map(() => (Math.random() < 0.5 ? 0x3a1a4a : 0x9a40ff));
  }

  lighten(e) {
    if (!e.dark) return;
    e.dark = false;
    e.T = e.T0; e.hp = Math.min(e.hp, e.T.hp);
    e.mats.forEach((m, i) => { if (e.cols0[i]) m.uniforms.uColor.value.copy(e.cols0[i]); });
    e.colors = e.colors0;
  }

  // a land set free (its beast down, its folk moved in): its critters are their old selves again, all of them back
  freeLand(k) {
    (this.freed ||= [])[k] = true;
    for (const e of this.list) if (!e.isBoss && !e.summoned && e.T.biome === k) { this.lighten(e); if (e.dead) e.respawn = Math.min(e.respawn, 2); }
  }

  fire(e, player) {
    const T = e.T, pj = T.proj;
    if (T.gust) { this.blow(e, player); return; }
    e.root.updateMatrixWorld(true);
    const from = e.muzzle ? e.muzzle.getWorldPosition(new THREE.Vector3()) : e.center;
    const tgt = player.pos.clone().add(new THREE.Vector3(0, 0.6, 0)).addScaledVector(player.hv, 0.3);
    const d = tgt.clone().sub(from), hd = Math.max(0.5, Math.hypot(d.x, d.z)), n = pj.count || 1;
    for (let i = 0; i < n; i++) {
      const a = Math.atan2(d.x, d.z) + (i - (n - 1) / 2) * (pj.spread || 0), t = hd / pj.speed;
      const vy = pj.grav ? (d.y + 0.5 * pj.grav * t * t) / t : d.y / t;
      this.proj?.fire(from, new THREE.Vector3(Math.sin(a) * pj.speed, vy, Math.cos(a) * pj.speed),
        { color: pj.color, grav: pj.grav, dmg: T.dmg, owner: e });
    }
    this.onFire?.(e);
  }

  // a gustling's puff: off your feet and away from it (braced behind the shield, hardly at all)
  blow(e, player) {
    const c = e.muzzle.getWorldPosition(new THREE.Vector3()), dx = player.pos.x - e.pos.x, dz = player.pos.z - e.pos.z, d = Math.hypot(dx, dz) || 1;
    const fx = dx / d, fz = dz / d;
    for (let i = 0; i < 14; i++) this.fx.sprite(c.clone(), 0xe8faff, { v: new THREE.Vector3(fx * rnd(6, 12) + rnd(-1.6, 1.6), rnd(-0.6, 1.4), fz * rnd(6, 12) + rnd(-1.6, 1.6)), life: 0.5, size: rnd(0.15, 0.4) });
    this.onGust?.(e);
    if (d > e.T.range + 0.5 || Math.abs(player.pos.y - e.pos.y) > 2.5 || player.dead || ['dead', 'down', 'cine'].includes(player.state) || player.iframes > 0.3) return;
    const k = player.blocking ? 2.2 : e.T.gust;
    if (!player.blocking) { player.toFree?.(0.1); player.vy = Math.max(player.vy || 0, 4); player.grounded = false; }
    player.hv.set(fx * k, 0, fz * k);
    if (player.blocking) this.onGustBlock?.(e); else this.onBlown?.(e);
  }

  // a fusebug's bang: the hero, and any bug too close
  bang(e, player) {
    const c = e.center, R = e.T.blast;
    e.lit = undefined;
    this.fx.ring(c.clone().setY(e.pos.y + 0.1), 0xffa040, R * 1.3, 0.4);
    this.fx.sparks(c, 0xffe070, 26, 9); this.fx.sparks(c, 0xff5a20, 18, 6); this.fx.dust(e.pos.clone(), 10, 0x5a4a3a);
    this.fx.shake = Math.max(this.fx.shake, 0.9);
    this.onBang?.(e);
    const pd = Math.hypot(player.pos.x - e.pos.x, player.pos.z - e.pos.z);
    if (pd < R && Math.abs(player.pos.y - e.pos.y) < 2) player.hurt(e.T.dmg, e.pos, true);
    for (const o of this.list) {
      if (o === e || o.dead || o.state === 'dying' || Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z) > R + o.T.r) continue;
      if (o.state === 'rise' || o.state === 'taunt') o.state = 'chase';
      this.hit(o, { pos: e.pos, facing: 0 }, { dmg: 4, kb: 9, up: 5, arc: 360, range: R, tech: true, blast: true }, 0);
    }
  }

  nearest(pos, maxD, filter = null) {
    let best = null, bd = maxD;
    for (const e of this.list) {
      if (e.dead || e.state === 'dying') continue;
      const d = Math.hypot(e.pos.x - pos.x, e.pos.z - pos.z);
      if (d < bd && (!filter || filter(e, d))) { bd = d; best = e; }
    }
    return best;
  }

  // player's move hits everything in its arc
  hitTest(player, move, win, hitSet, onHit) {
    const fx = Math.sin(player.facing), fz = Math.cos(player.facing);
    const cosA = Math.cos((Math.min(move.arc, 359) * Math.PI) / 360);
    let n = 0;
    for (const e of this.list) {
      if (e.dead || e.state === 'dying' || hitSet.has(e)) continue;
      const c = e.center, dx = c.x - player.pos.x, dz = c.z - player.pos.z, d = Math.hypot(dx, dz);
      const reach = move.range + e.T.r * e.T.scale;
      if (d > reach) continue;
      if (move.arc < 360 && d > 0.6 && (dx * fx + dz * fz) / d < cosA) continue;
      if (Math.abs(c.y - (player.pos.y + 0.6)) > 1.5) continue;
      hitSet.add(e);
      this.hit(e, player, move, win);
      onHit?.(e);
      n++;
    }
    return n;
  }

  hit(e, player, move, win) {
    const dx = e.pos.x - player.pos.x, dz = e.pos.z - player.pos.z, d = Math.hypot(dx, dz) || 1;
    const front = Math.cos(wrap(Math.atan2(-dx, -dz) - e.yaw)) > 0.5;
    const breaker = move.tech || move.dmg >= 2;
    const at = e.center.lerp(player.pos.clone().add(new THREE.Vector3(0, 0.6, 0)), 0.35);
    if (e.isBoss) { e.boss.onHit(move, front, breaker, at, dx / d, dz / d); return; }
    if (e.state === 'rise' || e.state === 'taunt') { this.fx.sparks(at, 0x5a2a8a, 6, 3); return; }   // (a summoned one, rising and rearing: it glances off)
    if (e.T.hard && (!breaker || move.fist) && !move.bash) {   // (stone: a plain swing rings off it)
      this.fx.sparks(at, 0xffffff, 8, 5);
      this.fx.shake = Math.max(this.fx.shake, 0.2);
      e.flash = 0.05;
      if (e.state === 'idle') { e.state = 'taunt'; e.t = 0.3; this.onTaunt?.(e); }
      this.onClank?.(e);
      return;
    }
    if (e.guarding && front && !breaker) {
      this.fx.sparks(at, 0xffffff, 8, 5);
      this.fx.shake = Math.max(this.fx.shake, 0.25);
      e.vel.set(dx / d, 0, dz / d).multiplyScalar(2);
      e.flash = 0.06;
      this.onClank?.(e);
      return;
    }
    if (e.guarding && breaker) { e.guarding = false; e.stun = 0.8; this.fx.sparks(at, 0xfff2b0, 12, 7); }
    e.hp -= move.dmg;
    e.flash = 0.13;
    e.stun = Math.max(e.stun, move.bash ? 1.4 : 0.38);   // (a shield bash staggers)
    const held = e.frozen > 0;   // (frozen by the Chainshot: it takes the hits where it stands)
    const kb = move.kb * (e.T.heavy ? 0.45 : 1) * (held ? 0.15 : 1);
    e.vel.set(dx / d, 0, dz / d).multiplyScalar(kb);
    if (move.up && !e.T.heavy && !held) { e.vy = move.up; e.state = 'air'; e.spin = rnd(-12, 12); }
    else if (e.state !== 'air') e.state = 'hit';
    this.fx.sparks(at, BIOMES[e.T.biome].color, 9, 6);
    this.fx.sparks(at, 0xffffff, 4, 4);
    if (e.hp <= 0) this.kill(e, player);
  }

  // the Chainshot's knock: frozen where it stands for `secs`, pulsing its hurt flash, a shiver now and then
  freeze(e, secs = 2.6) {
    e.frozen = e.frozenT = secs;
    e.shiver = Math.random() < 0.75;
    e.guarding = false;
    e.vel.set(0, 0, 0);
    if (e.state !== 'air') { e.state = 'hit'; e.stun = Math.max(e.stun, secs); }
    else e.stun = secs;
  }

  kill(e, player) {
    e.state = 'dying';
    e.t = 0;
    e.flash = 1;
    this.onKill?.(e);
  }

  explode(e, player) {
    if (e.T.splits && !e.split) {   // two small ones out of the big one
      e.split = true;
      for (const s of [-1, 1]) {
        const a = e.yaw + s * 1.4, k = this.spawn(e.T.splits, e.pos.x + Math.sin(a) * 0.4, e.pos.z + Math.cos(a) * 0.4, { y: e.pos.y, dark: e.dark ? 'always' : false });
        k.state = 'air'; k.vy = 5; k.vel.set(Math.sin(a) * 3, 0, Math.cos(a) * 3); k.grounded = false; k.yaw = e.yaw;
        if (e.pack) { k.pack = e.pack; e.pack.push(k); }
      }
    }
    if (e.lit !== undefined) this.bang(e, player);   // (a lit fusebug goes off wherever it's been knocked to)
    const c = e.center;
    const big = e.T.scale > 1.2;
    this.fx.shatter(c, e.colors, big ? 34 : 22, big ? 7 : 5.5);
    this.fx.sparks(c, e.T.goo, 16, 8);
    this.fx.sparks(c, 0xffffff, 8, 5);
    this.fx.ring(c, e.T.goo, big ? 4.5 : 3, 0.5);
    this.fx.splat(c, e.T.goo, big ? 1.6 : 1.0);
    this.fx.motes(c, () => player.pos.clone().add(new THREE.Vector3(0, 0.8, 0)), big ? 8 : 4, e.T.goo);
    this.fx.shake = Math.max(this.fx.shake, big ? 0.9 : 0.5);
    e.dead = true;
    e.root.visible = false;
    e.respawn = this.darkWorld ? 30 : 75;
    this.onExplode?.(e, c);
  }

  update(dt, player, t) {
    if (this.list.some((e) => e.removed)) this.list = this.list.filter((e) => !e.removed);
    this.tokens = this.list.filter((e) => !e.dead && (e.state === 'windup' || e.state === 'attack')).length;
    const pp = player.pos;
    for (const e of this.list) {
      if (e.isBoss) continue;
      if (e.dead) {
        if (e.summoned) { e.gone = (e.gone || 0) + dt; if (e.gone > 1 && !e.removed) { e.removed = true; this.scene.remove(e.root); } continue; }
        e.respawn -= dt;
        if (e.respawn <= 0 && Math.hypot(e.home.x - pp.x, e.home.z - pp.z) > 45) {
          if (this.darkWorld && Math.random() < 0.5) this.darken(e);
          e.dead = false; e.hp = e.T.hp; e.state = 'idle'; e.pos.copy(e.home); e.pos.y = e.home.y > 100 ? this.world.ground(e.home.x, e.home.z, e.home.y + 1) : this.world.terrain(e.home.x, e.home.z);
          e.root.visible = true; e.flash = 0; e.frozen = 0; e.vel.set(0, 0, 0); e.vy = 0;
        }
        continue;
      }
      const dx = pp.x - e.pos.x, dz = pp.z - e.pos.z, d = Math.hypot(dx, dz);
      const far = d > 80;
      e.root.visible = !far;
      if (far && e.state === 'idle') continue;
      this.think(e, dt, player, d, dx, dz, t);
      this.animate(e, dt, t, d);
    }
  }

  think(e, dt, player, d, dx, dz, t) {
    const T = e.T, w = this.world;
    if (![e.pos.x, e.pos.y, e.pos.z, e.vel.x, e.vel.z, e.vy, e.yaw].every(Number.isFinite)) {
      e.pos.copy(e.home); e.pos.y = w.terrain(e.home.x, e.home.z); e.vel.set(0, 0, 0); e.vy = 0; e.yaw = 0; e.state = 'idle';
    }
    e.t += dt;
    e.cool -= dt;
    e.flash = Math.max(0, e.flash - dt);
    if (e.frozen > 0) e.frozen = Math.max(0, e.frozen - dt);
    if (e.lit !== undefined && e.state !== 'dying') {   // the fuse burns on, whatever it's doing
      e.lit -= dt;
      if (Math.random() < dt * 40) { const w = e.wick ? e.wick.getWorldPosition(new THREE.Vector3()) : e.center; this.fx.sprite(w, Math.random() < 0.5 ? 0xffe070 : 0xff7020, { v: new THREE.Vector3(rnd(-1, 1), rnd(1, 3), rnd(-1, 1)), life: 0.3, size: 0.2 }); }
      if (e.lit <= 0) { this.onKill?.(e); this.explode(e, player); return; }
    }
    const toYaw = Math.atan2(dx, dz);
    const dy = player.pos.y - e.pos.y, level = dy > -1.2 && dy < 1.9;   // (its bite and its claws reach you on its own level only)
    let want = 0, dirYaw = e.yaw, turn = 8;
    const alive = !player.dead;
    switch (e.state) {
      case 'idle': {
        if (e.t > 3) { e.t = 0; e.wander.set(e.home.x + rnd(-6, 6), 0, e.home.z + rnd(-6, 6)); }
        const wx = e.wander.x - e.pos.x, wz = e.wander.z - e.pos.z;
        if (!T.lurk && Math.hypot(wx, wz) > 0.6) { dirYaw = Math.atan2(wx, wz); want = T.speed * 0.3; }
        if (alive && d < T.aggro && (!T.lurk || Math.abs(dy) < 2)) { e.state = T.lurk ? 'taunt' : 'chase'; e.t = 0; this.onAggro?.(e); if (T.lurk) { e.vy = 3; e.grounded = false; this.onTaunt?.(e); this.fx.dust(e.pos.clone(), 6, 0x8a8884); } }
        break;
      }
      case 'rise':   // up out of the ground, then still a beat
        dirYaw = toYaw; want = 0; turn = 6;
        if (e.t > 0.45 && (e.grounded || T.fly)) { e.state = 'taunt'; e.t = 0; if (!T.fly) { e.vy = 2.6; e.grounded = false; } this.onTaunt?.(e); }
        break;
      case 'taunt':   // reared up at you (drawn like the wind-up), a hiss: now it comes
        dirYaw = toYaw; want = 0; turn = 10;
        if (e.t > 0.85) { e.state = 'chase'; e.t = 0; e.cool = Math.max(e.cool, 0.4); }
        break;
      case 'chase': {
        if (!alive || Math.hypot(e.pos.x - e.home.x, e.pos.z - e.home.z) > (e.summoned ? 90 : 32)) { e.state = 'idle'; e.guarding = false; break; }
        if (T.ranged) {   // keep a distance, strafe, shoot
          dirYaw = toYaw; turn = 10;
          const side = Math.sign(Math.sin(t * 0.6 + e.gait)) || 1;
          if (d < T.keep - 2) { e.moveYaw = toYaw + Math.PI; want = T.speed; }
          else if (d > T.keep + 3) { e.moveYaw = toYaw; want = T.speed; }
          else { e.moveYaw = toYaw + side * Math.PI / 2; want = T.speed * 0.6; }
          if (e.cool <= 0 && d < T.range) { e.state = 'windup'; e.t = 0; }
          break;
        }
        dirYaw = toYaw;
        want = T.speed;
        if (T.guard) {
          e.guarding = d < 3.2 && Math.sin(t * 0.9 + e.gait) > -0.2;
          if (d < 3.5) { dirYaw = toYaw + Math.PI / 2 * Math.sign(Math.sin(t * 0.7 + e.gait)); want = T.speed * 0.6; }
        }
        if (T.build === 'bug' && d < 4) dirYaw += Math.sin(t * 9 + e.gait) * 0.5;
        if (d < T.reach * T.scale + 0.25) want = 0;
        if (d < T.reach * T.scale + 0.45 && level && e.cool <= 0 && this.tokens < 2) { e.state = 'windup'; e.t = 0; this.tokens++; }
        break;
      }
      case 'windup':
        dirYaw = toYaw; want = 0; turn = 12; e.guarding = false;
        if (T.ranged) {   // (with fireAt the shot waits for the strike: see 'attack')
          if (e.t > 0.55) { e.state = 'attack'; e.t = 0; e.struck = !T.fireAt; if (!T.fireAt) this.fire(e, player); }
          break;
        }
        if (T.fuse) {   // it lights up, and comes on at you fizzing
          if (e.lit === undefined) { e.lit = T.fuse; this.onFuse?.(e); }
          want = T.speed * 0.55;
          break;
        }
        if (e.t > (T.heavy ? 0.65 : 0.45)) { e.state = 'attack'; e.t = 0; e.struck = false; if (T.build !== 'crab') e.vel.set(Math.sin(e.yaw), 0, Math.cos(e.yaw)).multiplyScalar(T.fly ? 7 : 5); }
        break;
      case 'attack':
        if (T.ranged) {
          if (!e.struck && e.t >= T.fireAt) { e.struck = true; this.fire(e, player); }
          if (e.t > 0.4 + (T.fireAt || 0)) { e.state = 'chase'; e.t = 0; e.cool = rnd(2.2, 3.4); }
          break;
        }
        if (!e.struck && e.t > 0.1) {
          e.struck = true;
          const fwd = (dx * Math.sin(e.yaw) + dz * Math.cos(e.yaw)) / (d || 1);
          if (d < T.reach * T.scale + 0.35 && fwd > 0.3 && level) {
            const r = player.hurt(T.dmg, e.pos, !!T.heavy);
            if (r === 'blocked') {   // bounced off the shield: staggered, open for a counter
              e.state = 'hit'; e.stun = 0.7; e.flash = 0.08;
              e.vel.set(-dx / (d || 1), 0, -dz / (d || 1)).multiplyScalar(4);
            }
          }
          if (T.heavy) { this.fx.ring(e.pos.clone(), 0xd8f6ff, 2.2, 0.35); this.fx.shake = Math.max(this.fx.shake, 0.35); }
        }
        if (e.t > 0.45) { e.state = 'chase'; e.t = 0; e.cool = rnd(1.1, 2.0); }
        break;
      case 'hit':
        e.stun -= dt;
        if (e.stun <= 0) { e.state = 'chase'; e.t = 0; }
        break;
      case 'air':
        e.spin *= 0.98;
        break;
      case 'dying':
        e.vel.multiplyScalar(0.85);
        if (e.t > 0.4) this.explode(e, player);
        return;
    }
    if (e.state !== 'air' && e.state !== 'hit') e.yaw += wrap(dirYaw - e.yaw) * (1 - Math.exp(-dt * turn));
    // steer toward the wanted velocity (knockback decays)
    let my = e.yaw;
    if (e.state === 'chase' || e.state === 'idle' || e.state === 'windup') {
      my = T.ranged && e.state === 'chase' ? e.moveYaw : (T.guard && e.state === 'chase' && d < 3.5) ? dirYaw : e.yaw;
      const tx = Math.sin(my) * want, tz = Math.cos(my) * want;
      const k = e.grounded || T.fly ? 8 : 1.5;
      e.vel.x += (tx - e.vel.x) * (1 - Math.exp(-dt * k));
      e.vel.z += (tz - e.vel.z) * (1 - Math.exp(-dt * k));
    } else e.vel.multiplyScalar(Math.exp(-dt * (e.state === 'air' ? 0.5 : 5)));
    // separation from friends
    for (const o of this.list) {
      if (o === e || o.dead) continue;
      const ox = e.pos.x - o.pos.x, oz = e.pos.z - o.pos.z, od = Math.hypot(ox, oz), m = (e.T.r + o.T.r) * 0.9;
      if (od < m && od > 1e-3) { e.pos.x += ox / od * (m - od) * 0.5; e.pos.z += oz / od * (m - od) * 0.5; }
    }
    if (!T.fly && e.grounded && e.state !== 'hit' && e.state !== 'air' && e.state !== 'dying') {
      const sp = Math.hypot(e.vel.x, e.vel.z);
      if (sp > 0.05 && !(w.ground(e.pos.x + e.vel.x / sp * 0.8, e.pos.z + e.vel.z / sp * 0.8, e.pos.y + 0.55) > e.pos.y - 1.3)) { e.vel.x = 0; e.vel.z = 0; }
    }
    const nx = e.pos.x + e.vel.x * dt, nz = e.pos.z + e.vel.z * dt;
    if (e.pos.y > 300 || w.terrain(nx, nz) > 0.3) { e.pos.x = nx; e.pos.z = nz; } else { e.vel.multiplyScalar(-0.3); }
    const pushed = w.resolve(e.pos, T.r * T.scale * 0.8, e.pos.y, T.h * T.scale + 0.3);
    // low obstacles are climbed by the step rule; a bit taller and they hop up
    if (pushed && e.grounded && !T.fly && want > 0.5 && (e.state === 'chase' || e.state === 'idle')) {
      const ax = e.pos.x + Math.sin(my) * 0.9, az = e.pos.z + Math.cos(my) * 0.9;
      const rise = w.ground(ax, az, e.pos.y + 2.3) - e.pos.y;
      if (rise > 0.4 && rise < 2.3) {
        e.vy = 4.2 + rise * 2.6;
        e.grounded = false;
        e.vel.x += Math.sin(my) * 1.6; e.vel.z += Math.cos(my) * 1.6;
        this.onHop?.(e);
      }
    }
    // keep off the player
    const pd = Math.hypot(e.pos.x - player.pos.x, e.pos.z - player.pos.z), pm = T.r * T.scale + 0.25;
    if (pd < pm && pd > 1e-3 && player.pos.y < e.pos.y + 0.6) {
      e.pos.x += (e.pos.x - player.pos.x) / pd * (pm - pd);
      e.pos.z += (e.pos.z - player.pos.z) / pd * (pm - pd);
    }
    // vertical: stands on terrain and solids
    const y0 = e.pos.y;
    e.vy -= 20 * dt;
    e.pos.y += e.vy * dt;
    const g = w.ground(e.pos.x, e.pos.z, Math.max(y0, e.pos.y));
    if (e.pos.y <= g) {
      e.pos.y = g;
      if (e.state === 'air') {
        if (e.vy < -6) { e.vy = -e.vy * 0.3; this.fx.dust(e.pos.clone(), 3); }
        else { e.vy = 0; e.state = 'hit'; e.stun = Math.max(0.25, e.frozen || 0); }
      } else e.vy = 0;
      e.grounded = e.vy <= 0;
    } else if (e.grounded && e.vy <= 0 && e.pos.y - g < 0.4) { e.pos.y = g; e.vy = 0; }
    else e.grounded = false;
    this.player = player;
  }

  animate(e, dt, t, d) {
    const T = e.T, lp = e.legAt || (e.legAt = e.pos.clone()), mv = dt > 0 ? Math.hypot(e.pos.x - lp.x, e.pos.z - lp.z) / dt : 0;
    lp.copy(e.pos);
    e.legSp = mv * dt > 0.6 ? 0 : (e.legSp ?? mv) + (mv - (e.legSp ?? mv)) * (1 - Math.exp(-dt * 10));
    const sp = e.legSp;   // (the ground it really covered: against a rock, its legs slow, never scurry on the spot)
    e.gait += dt * (4 + sp * 5);
    e.root.position.copy(e.pos);
    if (T.fly) e.root.position.y += e.state === 'attack' && !T.gust ? 0.5 : 1.3 + Math.sin(t * 3 + e.gait * 0.1) * 0.15;
    e.root.rotation.y = e.yaw;
    const air = e.state === 'air';
    e.body.rotation.x = air ? e.body.rotation.x + e.spin * dt : ((e.state === 'windup' || e.state === 'taunt') ? -0.35 : 0) + (e.state === 'attack' ? 0.25 : 0);
    e.body.rotation.z = air ? e.body.rotation.z + e.spin * 0.6 * dt : Math.sin(e.gait) * 0.04;
    if (T.build === 'gloop' && !air) { const hp = Math.abs(Math.sin(e.gait * 0.7)), k = Math.min(1, sp / 1.5); e.body.position.y = hp * 0.42 * k; e.hopK = (hp - 0.45) * 0.45 * k + Math.sin(t * 5 + e.gait) * 0.03 * (1 - k); }
    // squash/stretch on hit and swell before death
    const dying = e.state === 'dying', f = dying ? 0 : e.flash;   // (no squash while dying: it used to flatten them out of sight)
    const sw = dying ? 1 + e.t * 0.9 : 1;
    e.body.scale.set(sw * (1 + f * 1.2), sw * Math.max(0.3, 1 - f * 1.4), sw * (1 + f * 1.2));
    if (e.hopK !== undefined && !dying) { e.body.scale.x *= 1 - e.hopK * 0.5; e.body.scale.z *= 1 - e.hopK * 0.5; e.body.scale.y *= 1 + e.hopK; }
    if (e.lit !== undefined) { const k = 1 + (1 - e.lit / T.fuse) * 0.35 * (0.6 + 0.4 * Math.sin(t * 40)); e.body.scale.multiplyScalar(k); }
    if (T.lurk) { const hid = e.state === 'idle'; e.face.visible = !hid; for (const l of e.legs) l.visible = !hid; e.body.position.y = hid ? -0.16 : 0; }
    let pulse = e.lit !== undefined && !dying ? (Math.floor(e.lit * (e.lit < 0.5 ? 22 : 10)) % 2 ? 0.8 : 0) : dying ? (Math.floor(e.t * 14) % 2 ? 1 : 0.15) : Math.min(1, f * 8);   // white pulses before the pop
    if (e.frozen > 0 && !dying) {   // frozen by the Chainshot: the hurt flash pulses, and once or twice a shiver
      const s = e.frozenT - e.frozen;
      pulse = Math.max(pulse, s % 0.55 < 0.12 ? 1 : 0);
      if (e.shiver && (s % 1.2) > 0.3 && (s % 1.2) < 0.55) { e.root.position.x += rnd(-0.06, 0.06); e.root.position.z += rnd(-0.06, 0.06); }
    }
    const ward = e.state === 'rise' || e.state === 'taunt';   // (warded: a dark pulse)
    for (const mat of e.mats) { if (ward) { mat.uniforms.uFlashCol.value.setRGB(0.1, 0.03, 0.16); mat.uniforms.uFlash.value = 0.3 + 0.3 * Math.sin(t * 16); } else { if (e.wardCol) mat.uniforms.uFlashCol.value.setRGB(1, 1, 1); mat.uniforms.uFlash.value = pulse; } }
    e.wardCol = ward;
    // telegraph: eyes blaze red during wind-up
    if (e.eyeMat) e.eyeMat.uniforms.uColor.value.set((e.state === 'windup' || e.state === 'taunt') ? 0xff2020 : T.eye);
    e.legs.forEach((l, i) => {
      const ph = e.gait * 1.6 + (i % 2 ? Math.PI : 0) + i * 0.4;
      l.rotation.y = Math.sin(ph) * 0.45 * Math.min(1, sp);
      l.rotation.x = Math.max(0, Math.cos(ph)) * 0.35 * Math.min(1, sp) + (T.fly ? 0.6 : 0);
    });
    for (const c of e.claws) {
      const open = (e.state === 'windup' || e.state === 'taunt') ? 0.9 : e.state === 'attack' ? 0.0 : e.guarding ? 0.15 : 0.25 + Math.sin(t * 5 + c.s) * 0.15;
      c.jaw.rotation.x = open;
      c.arm.rotation.x = e.guarding ? -0.6 : (e.state === 'windup' || e.state === 'taunt') ? -0.9 : e.state === 'attack' ? 0.3 : 0;
      c.arm.rotation.y = e.guarding ? -c.s * 0.5 : 0;
    }
    for (const w of e.wings) w.w.rotation.z = w.s * Math.sin(t * 60) * 0.6;
    if (e.orbit) e.orbit.rotation.y += dt * ((e.state === 'windup' || e.state === 'taunt') ? 10 : 2.5);
    if (e.tail) {   // the sting: coiled back over the wind-up (a shiver at the end), whipped forward, the shot away at the
      // peak (T.fireAt), then eased back to rest; the barb's point glows hotter as it coils, venom dripping
      const sm = (u) => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); }, fa = T.fireAt || 0.1;
      // (the swing is mostly at the base, like a lever: the barb reaches out over the head instead of curling onto
      // the back. -0.13 cocks it up and back; +0.17 is its furthest reach forward, just past the eyes)
      let pose = 0;
      if ((e.state === 'windup' || e.state === 'taunt')) pose = -0.13 * sm(e.t / 0.55);
      else if (e.state === 'attack') pose = e.t < fa ? -0.13 + 0.3 * (1 - (1 - e.t / fa) ** 2) : 0.17 * (1 - sm((e.t - fa) / 0.3));
      const busy = (e.state === 'windup' || e.state === 'taunt') || e.state === 'attack', shiver = (e.state === 'windup' || e.state === 'taunt') && e.t > 0.35 ? Math.sin(t * 70) * 0.05 : 0;
      e.tail.forEach((g, i) => { g.rotation.x = pose * TAIL_W[i] + shiver + Math.sin(t * 3 + i) * (busy ? 0.02 : 0.08); });
      if (e.venom) {
        const heat = (e.state === 'windup' || e.state === 'taunt') ? sm(e.t / 0.55) : e.state === 'attack' ? 1 - sm(e.t / (fa + 0.25)) : 0;
        e.venom.uniforms.uColor.value.setHex(T.proj.color).lerp(VENOM_HOT, heat);
        if ((e.state === 'windup' || e.state === 'taunt') && e.root.visible && Math.random() < dt * 10) {
          const p = e.muzzle.getWorldPosition(new THREE.Vector3());
          this.fx?.sprite?.(p, T.proj.color, { v: new THREE.Vector3(0, -1.6, 0), life: 0.45, size: 0.07 });
        }
      }
    }
    if (e.wickMat) e.wickMat.uniforms.uColor.value.set(e.lit !== undefined ? (Math.sin(t * 50) > 0 ? 0xfff0a0 : 0xff6a20) : 0x6a4a2a);
    if (e.puff) { const k = e.state === 'windup' ? 0.6 + e.t * 1.2 : e.state === 'attack' ? 2.2 : 0.8; e.puff.scale.set(k, k, 0.6); if (e.state === 'windup') e.shell.scale.setScalar(1 + e.t * 0.6); else e.shell.scale.setScalar(1); }
    if (T.build === 'spitter' && (e.state === 'windup' || e.state === 'taunt')) e.shell.scale.set(1 + e.t * 0.5, 1.15 - e.t * 0.3, 1 + e.t * 0.5);
    else if (T.build === 'spitter') e.shell.scale.set(1, 1.15, 1);
  }
}
