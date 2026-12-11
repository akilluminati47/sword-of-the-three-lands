// The Beasts' Cradle's bosses: what moved into each empty den, what's left guarding the Windkeepers' vault, and whose
// nest it is up there. Built here from plain shapes, in the game's own low-poly hand; main.js starts them, says their
// lines and gives their prizes (each has hooks: hp clank hurt open shut hint dying defeated).
//   gloop    KING GLOOP        Barkback's Wallow   a hill of mud with a broken tusk for a crown. Swings sink into it;
//                              the third hop is the big one: it lands flat, and what it swallowed shows
//   digsby   DIGSBY            Dunemaw's Sink      swims the sand, comes up under your feet. Miss, and it's on its back
//   chill    BIG CHILL         Frosthorn's Cairn   the cairn itself, up and walking. Its own boulder sent back, three
//                              heavy blows or the hammer's pound, and it falls to bits for a while
//   bluster  OLD BLUSTER       the Windworn Vault  a suit of armour full of wind. Dizzy, or its blades stuck in the
//                              floor, a pound (or a good hard blow) pops its helm off
//   mother   THE GALE MOTHER   the Eyrie           flies. The Windkeepers' gold ring on her leg takes the Chainshot
// A fight: three openings, each worth a third of it (coop.js raises `windows` to 3 to let a party's last blow land).
import * as THREE from 'three';
import { ps1Mat } from './ps1.js';
import { tex } from './enemies.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const wrap = (a) => (Number.isFinite(a) ? a - Math.PI * 2 * Math.round(a / (Math.PI * 2)) : 0);
const cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const sm = (x) => { const t = cl(x); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-dt * k));
const WINS = 3;

function part(parent, geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz);
  parent.add(m);
  return m;
}
const grp = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
const ico = (r, d = 0) => new THREE.IcosahedronGeometry(r, d), dod = (r) => new THREE.DodecahedronGeometry(r, 0), oct = (r) => new THREE.OctahedronGeometry(r, 0);
const cone = (r, h, s = 5) => new THREE.ConeGeometry(r, h, s), cyl = (a, b, h, s = 8, open = false) => new THREE.CylinderGeometry(a, b, h, s, 1, open), box = (x, y, z) => new THREE.BoxGeometry(x, y, z);

let TX = null;
const textures = () => {
  if (TX) return TX;
  let q = 7;
  const r = () => { q = (q * 16807) % 2147483647; return q / 2147483647; };
  return (TX = {
    mud: tex(32, 32, (x, y) => { const b = Math.sin(x * 0.6 + Math.sin(y * 0.5) * 2) > 0.5, k = 0.9 + r() * 0.18; return r() < 0.03 ? [0.8, 0.66, 0.4] : b ? [0.5 * k, 0.37 * k, 0.18 * k] : [0.39 * k, 0.28 * k, 0.13 * k]; }),
    plate: tex(16, 32, (x, y) => { const e = y % 8, k = e === 0 ? 0.45 : e < 3 ? 1.15 : 0.95; return [0.66 * k, 0.46 * k, 0.22 * k]; }),
    steel: tex(16, 16, (x, y) => { const k = 0.82 + r() * 0.2 - (y % 8 === 0 ? 0.25 : 0); return r() < 0.05 ? [0.5, 0.34, 0.22] : [0.58 * k, 0.64 * k, 0.7 * k]; }),
    cloth: tex(16, 16, (x, y) => ((y + (x >> 1)) % 8 < 2 ? [0.75, 0.86, 0.92] : [0.18, 0.32, 0.48])),
    feather: tex(16, 32, (x, y) => { const v = Math.abs((x % 8) - 4) / 4, s = (y + v * 6) % 8; const k = s < 1.4 ? 0.62 : 0.88 + r() * 0.16; return [k, k, k]; }),
    plume: tex(16, 16, (x, y) => { const v = Math.abs((x % 8) - 3.5) / 3.5, q8 = (y + (x < 8 ? 0 : 4) + v * 2.5) % 8, k = q8 < 1.2 ? 0.86 : 0.95 + r() * 0.05; return [k, k, k]; }),
    rock: tex(32, 32, (x, y) => { const k = 0.82 + r() * 0.26; return ((x * 5 + y * 3) % 23) === 0 || ((x - y * 2) % 29) === 0 ? [0.3, 0.34, 0.4] : [0.5 * k, 0.55 * k, 0.62 * k]; }),
  });
};

// the record the enemy system hits: swords, arrows, sent-back shots all land in onHit (sky.js's bosses have the same)
function record(boss, name, T, centerY) {
  const e = { isBoss: true, boss, kind: boss.key, T: { r: 0.9, scale: 1, h: 2.4, biome: 0, goo: 0x9a40ff, heavy: true, name, ...T }, pos: boss.pos, vel: V(0, 0, 0), vy: 0, yaw: 0,
    hp: 1, state: 'dormant', dead: true, flash: 0, guarding: false, mats: boss.mats, root: boss.root };
  Object.defineProperty(e, 'center', { get: () => boss.pos.clone().add(V(0, boss.lift + centerY(), 0)) });
  return e;
}

class Boss {
  constructor(c, key, name, hp) {
    Object.assign(this, { scene: c.scene, fx: c.fx, enemies: c.enemies, proj: c.proj, world: c.world });
    this.key = key; this.name = name; this.hpMax = hp;
    this.sfx = (n, o = {}) => c.sfx(n, o.at || o.flat ? o : { at: this.pos, ref: 10, ...o });
    this.pos = V(0, -500, 0); this.yaw = 0; this.lift = 0; this.state = 'dormant'; this.t = 0; this.windows = 0;
    this.hooks = {}; this.mats = [];
    this.root = new THREE.Group(); this.root.visible = false;
    this.body = grp(this.root);
    c.scene.add(this.root);
    this.build(c.T);
  }

  mat(o) { const m = ps1Mat(o); this.mats.push(m); return m; }

  // in its place, waiting (a den's hall, the vault's, the nest): A = { c, y, hx, hz, posts, rad }
  place(A, at, yaw) {
    this.A = A; this.windows = 0; this.lift = 0;
    this.pos.copy(at); this.yaw = yaw;
    this.root.visible = true;
    this.reset?.();
    this.go('idle');
    this.sync(0);
  }
  startFight() {
    const e = this.e;
    this.reset?.();
    e.dead = false; e.hp = this.hpMax; this.windows = 0;
    this.root.visible = true;
    this.go(this.first);
    if (!this.enemies.list.includes(e)) this.enemies.list.push(e);
    this.hooks.hp?.(e.hp, this.hpMax);
  }
  // out of the fight and out of sight
  sleep() {
    this.state = 'dormant'; this.root.visible = false; this.e.dead = true;
    if (this.mark) this.mark.visible = false;
    if (this.ringM) for (const r of this.ringM) r.visible = false;
    const L = this.enemies.list, i = L.indexOf(this.e);
    if (i >= 0) L.splice(i, 1);
  }
  get fighting() { return !['dormant', 'idle', 'die', 'dead'].includes(this.state); }

  go(s) { this.state = s; this.t = 0; this.done = false; this.e.state = s === 'die' ? 'dying' : 'boss'; }
  open(s) { this.windows++; this.go(s); this.hooks.open?.(this.windows); }
  get mad() { return this.e.hp <= this.hpMax * 0.5; }

  damage(n, at) {
    const e = this.e;
    if (!this.fighting) return;
    const floor = this.windows >= WINS ? 0 : this.hpMax * (1 - this.windows / WINS);
    e.hp = Math.max(floor, e.hp - n);
    e.flash = 0.13;
    this.fx.sparks(at, 0xffd060, 10, 6); this.fx.sparks(at, 0xffffff, 5, 4);
    this.hooks.hp?.(e.hp, this.hpMax);
    this.hooks.hurt?.();
    if (e.hp <= 0) { this.go('die'); this.hooks.dying?.(); }
    else if (e.hp <= floor && floor > 0) this.shut();
  }
  clank(at) { this.fx.sparks(at, 0xffffff, 8, 5); this.e.flash = 0.03; this.hooks.clank?.(); }

  everyone(pl) { return this.heroes ? this.heroes(pl) : [pl]; }
  // a blow on every hero within r of a spot
  near(pl, at, r, dmg, heavy = false, h = 1.8, ground = false) {
    let got = null;
    for (const p of this.everyone(pl)) {
      if (Math.hypot(p.pos.x - at.x, p.pos.z - at.z) > r || Math.abs(p.pos.y - at.y) > h || (ground && !p.grounded)) continue;
      got = p.hurt(dmg, at.clone(), heavy) || got;
    }
    return got;
  }
  turn(to, k, dt) { this.yaw += wrap(to - this.yaw) * (1 - Math.exp(-dt * k)); }
  F() { return V(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  // inside the hall (or on the rock), clear of its posts
  keepIn(p, r = 1.2) {
    const A = this.A;
    if (A.rad) { const dx = p.x - A.c.x, dz = p.z - A.c.z, d = Math.hypot(dx, dz), m = A.rad - r; if (d > m) { p.x = A.c.x + dx / d * m; p.z = A.c.z + dz / d * m; return true; } return false; }
    let hit = false;
    for (const q of A.posts || []) { const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz) || 1, m = q.r + r; if (d < m) { p.x = q.x + dx / d * m; p.z = q.z + dz / d * m; hit = true; } }
    const x = cl(p.x, A.c.x - A.hx + r, A.c.x + A.hx - r), z = cl(p.z, A.c.z - A.hz + r, A.c.z + A.hz - r);
    if (x !== p.x || z !== p.z) { p.x = x; p.z = z; hit = true; }
    return hit;
  }
  // the hero doesn't stand inside it
  bump(pl, r) {
    const dx = pl.pos.x - this.pos.x, dz = pl.pos.z - this.pos.z, d = Math.hypot(dx, dz);
    if (d > r || d < 1e-3 || pl.coop || Math.abs(pl.pos.y - this.pos.y - this.lift) > 2) return;
    pl.pos.x += dx / d * (r - d); pl.pos.z += dz / d * (r - d);
  }

  update(dt, player, t) {
    if (this.state === 'dormant' || (!this.A && this.state !== 'dead')) return;   // (no room yet: a guest's copy, ahead of its stage. One already beaten, from a save, needs none)
    this.t += dt;
    if (this.state === 'die') this.dying(dt, t);
    else if (this.state !== 'idle' && this.state !== 'dead') this.tick(dt, player, t);
    this.show(dt, t);
  }
  // how it looks (a cutscene calls this on its own)
  show(dt, t) { this.pose(dt, t); this.sync(dt); }
  sync(dt) {
    this.root.position.set(this.pos.x, this.pos.y + this.lift, this.pos.z);
    this.root.rotation.y = this.yaw;
    const e = this.e;
    e.flash = Math.max(0, e.flash - dt);
    const f = this.state === 'die' ? (Math.floor(this.t * 14) % 2 ? 0.9 : 0.1) : Math.min(1, e.flash * 8);
    for (const m of this.mats) m.uniforms.uFlash.value = f;
  }
  dying(dt, t) {
    if (Math.random() < dt * 14) this.fx.sparks(this.e.center.add(V(rnd(-1, 1), rnd(-0.6, 0.8), rnd(-1, 1))), 0xffe0a0, 8, 5);
    if (this.t > 1.5) this.end();
  }
  end() {
    const c = this.e.center;
    this.fx.shatter(c, this.bits, 44, 8); this.fx.shatter(c, this.bits, 30, 5);
    this.fx.sparks(c, 0xffffff, 18, 8); this.fx.ring(c, this.e.T.goo, 6, 0.6);
    this.fx.shake = Math.max(this.fx.shake, 1.4);
    this.root.visible = false;
    this.fallen(c);
  }
  fallen(c) {
    this.state = 'dead'; this.e.dead = true;
    const L = this.enemies.list, i = L.indexOf(this.e);
    if (i >= 0) L.splice(i, 1);
    for (const m of this.mats) m.uniforms.uFlash.value = 0;
    this.hooks.defeated?.(c);
  }
}

// ------------------------------------------------------------------ KING GLOOP
class KingGloop extends Boss {
  constructor(c) {
    super(c, 'gloop', 'KING GLOOP', 30);
    this.first = 'wait';
    this.bits = [0x6a4a20, 0x8a6430, 0x4a3214, 0x9a7a44, 0xb6ff6a];
    this.e = record(this, 'KING GLOOP', { r: 1.35, h: 2.2, goo: 0x9a7436 }, () => (this.state === 'splat' ? 0.6 : 1.1));
    // where it'll come down: a dark ring on the floor that closes in
    const mk = this.mark = new THREE.Mesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false }));
    mk.visible = false; c.scene.add(mk);
    this.reset();
  }
  reset() { this.sx = 1; this.sy = 1; this.hops = 0; this.jig = 0; this.spitCD = 4; this.bakeCD = 0; this.hitN = 0; this.kids = []; if (this.mark) this.mark.visible = false; }

  build() {
    const X = textures(), mud = this.mat({ map: X.mud }), wet = this.mat({ color: 0x4a3418 }), white = this.mat({ color: 0xfff6e0, emissive: true }), dark = this.mat({ color: 0x120a06 });
    const bone = this.mat({ color: 0xe8dcb8 }), gold = this.mat({ color: 0xffc83a }), b = this.body;
    part(b, cyl(1.5, 1.85, 0.28, 14), wet, 0, 0.14, 0);
    const geo = ico(1.4, 2), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + Math.sin(x * 3.1 + y * 2.3) * 0.05 + Math.cos(z * 3.7 - y) * 0.05; p.setXYZ(i, x * k * (y < 0 ? 1.12 : 1), y * k, z * k * (y < 0 ? 1.08 : 1)); }
    geo.computeVertexNormals();
    part(b, geo, mud, 0, 1.18, 0);
    for (let i = 0; i < 9; i++) { const a = i * 0.7, r = 1.28 + (i % 3) * 0.14; part(b, ico(0.26 + (i % 3) * 0.08), i % 2 ? mud : wet, Math.sin(a) * r, 0.32 + (i % 4) * 0.16, Math.cos(a) * r, 1, 0.9, 1); }
    for (const s of [-1, 1]) {   // eyes on stalks, one sleepier than the other
      part(b, cyl(0.14, 0.22, 0.55, 6), mud, s * 0.5, 2.25, 0.5).rotation.z = -s * 0.25;
      part(b, ico(0.3, 1), white, s * 0.58, 2.58, 0.6);
      part(b, ico(0.14, 0), dark, s * 0.55, 2.56, 0.85);
      const lid = part(b, ico(0.33, 1), mud, s * 0.58, s < 0 ? 2.74 : 2.8, 0.55, 1, 0.55, 1); lid.rotation.z = s * 0.35;
    }
    part(b, ico(0.6, 1), dark, 0, 1.28, 1.02, 1.15, 0.5, 0.7);
    for (const [x, h, up] of [[-0.42, 0.34, 1], [-0.1, 0.22, 1], [0.34, 0.42, 1], [0.12, 0.2, -1]]) { const tt = part(b, cone(0.1, h, 4), bone, x, up > 0 ? 1.06 + h / 2 : 1.48, 1.42); if (up < 0) tt.rotation.x = Math.PI; }
    for (const s of [-1, 1]) { const arm = this['arm' + (s < 0 ? 'L' : 'R')] = grp(b, s * 1.3, 1.25, 0.25); part(arm, ico(0.34), mud, s * 0.2, -0.1, 0.1); part(arm, ico(0.28), mud, s * 0.42, -0.4, 0.28); part(arm, ico(0.3), wet, s * 0.5, -0.68, 0.42); }
    // the crown: a hoop of root, and Barkback's one tusk stuck through the front of it, out between the eyes like a rhino's horn
    const cr = this.crown = grp(this.root, 0, 2.5, -0.05);
    part(cr, cyl(0.52, 0.46, 0.22, 9, true), this.mat({ color: 0x7a4a24, side: THREE.DoubleSide }), 0, 0.1, 0);
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; part(cr, cone(0.1, 0.34, 4), gold, Math.sin(a) * 0.5, 0.34, Math.cos(a) * 0.5); }
    const tusk = [rgb(0x8a6a42), rgb(0xd8c496), rgb(0xf0e6c4), rgb(0xfffaea)];
    part(cr, skin([[0, 0.2, 0.24, 0.24], [0.01, 0.42, 0.3, 0.28], [0.02, 0.74, 0.26, 0.25], [0.08, 1.1, 0.2, 0.2], [0.24, 1.44, 0.145, 0.145], [0.5, 1.7, 0.085, 0.085], [0.84, 1.84, 0.01, 0.01]], (k) => blend(tusk, k * 1.1), 8, 2), this.mat({ vertexColors: true }));
    // what it swallowed: a heartwood nut, aglow
    this.core = part(this.root, oct(0.5), this.mat({ color: 0xb6ff6a, emissive: true }), 0, 0.7, 0);
    this.core.visible = false;
  }

  pose(dt, t) {
    const S = this.state;
    const [tx, ty, k] = S === 'squash' ? [1.28, 0.62, 12] : S === 'air' ? (this.t < 0.4 ? [0.8, 1.32, 14] : [0.92, 1.12, 8]) : S === 'hang' ? [0.86, 1.2, 8] : S === 'slam' ? [0.8, 1.4, 20] : S === 'splat' ? [1.75, 0.2, 22]
      : S === 'spit' ? (this.t < 0.45 ? [1.12, 0.9, 8] : [0.95, 1.1, 16]) : S === 'die' ? [1.2 + Math.sin(t * 30) * 0.2, 0.9 + Math.cos(t * 30) * 0.2, 30] : [1 + Math.sin(t * 2.6) * 0.04, 1 - Math.sin(t * 2.6) * 0.05, 6];
    this.sx = damp(this.sx, tx, k, dt); this.sy = damp(this.sy, ty, k, dt);
    this.jig = Math.max(0, this.jig - dt * 1.6);
    const j = Math.sin(t * 38) * this.jig * 0.12;
    this.body.scale.set(this.sx * (1 + j), this.sy * (1 - j), this.sx * (1 - j * 0.6));
    const sp = S === 'splat';
    this.crown.position.set(Math.sin(t * 3) * 0.03, sp ? 0.25 + Math.abs(Math.sin(cl(this.t * 3) * Math.PI)) * 1.4 * (1 - cl(this.t)) : 2.5 * this.sy, sp ? -1.0 : -0.05);
    this.crown.rotation.set(sp ? -0.5 : 0, sp ? 0.6 : 0, Math.sin(t * 2.3) * 0.05 + (sp ? 0.5 : 0));
    this.core.visible = sp;
    if (sp) { this.core.position.y = 0.55 + Math.sin(t * 4) * 0.08; this.core.rotation.y += dt * 2.5; const g = 1 + Math.sin(t * 9) * 0.08; this.core.scale.setScalar(g); }
    this.armL.rotation.z = -0.2 + Math.sin(t * 2.6) * 0.1 - (S === 'spit' ? 0.7 : 0); this.armR.rotation.z = 0.2 - Math.sin(t * 2.6) * 0.1 + (S === 'spit' ? 0.7 : 0);
  }

  // what it coughs up: at most three about at once
  cough(n) {
    this.kids = this.kids.filter((k) => k && !k.dead);
    for (let i = 0; i < n && this.kids.length < 3; i++) {
      const a = rnd(0, 6.28), q = V(this.pos.x + Math.sin(a) * 2.6, this.pos.y, this.pos.z + Math.cos(a) * 2.6);
      this.keepIn(q, 0.8);
      const k = this.enemies.spawn('gloop', q.x, q.z, { y: this.pos.y });
      if (k) this.kids.push(k);
    }
  }

  tick(dt, player, t) {
    const P = this.pos, to = Math.atan2(player.pos.x - P.x, player.pos.z - P.z), d = Math.hypot(player.pos.x - P.x, player.pos.z - P.z);
    this.spitCD -= dt; this.bakeCD -= dt;
    switch (this.state) {
      case 'wait':
        this.turn(to, 4, dt); this.bump(player, 1.9);
        if (this.t > (this.mad ? 0.5 : 0.8)) { if (this.spitCD <= 0 && d > 5) { this.spitCD = this.mad ? 5 : 7; this.go('spit'); } else { this.go('squash'); this.sfx('splat', { rate: 0.6, vol: 0.6 }); } }
        break;
      case 'squash':
        this.turn(to, 6, dt); this.bump(player, 2.2);
        if (this.t > (this.mad ? 0.35 : 0.5)) {
          this.hops++;
          this.a = P.clone();
          if (this.hops % 3 === 0) { this.go('hang'); this.sfx('whoosh', { rate: 0.5, vol: 1.2 }); this.hooks.hint?.('big'); break; }
          const step = Math.min(d, this.mad ? 5.5 : 4.5);
          this.b = P.clone().add(V(Math.sin(to) * step, 0, Math.cos(to) * step)); this.keepIn(this.b, 1.8);
          this.go('air'); this.sfx('bounce', { rate: 0.6, vol: 1 });
        }
        break;
      case 'air': {
        const k = cl(this.t / 0.7);
        P.lerpVectors(this.a, this.b, k); this.lift = Math.sin(Math.PI * k) * 2.1;
        if (k >= 1) {
          this.lift = 0;
          this.sfx('splat', { rate: 0.7 }); this.fx.dust(P.clone(), 10, 0x6a4a20); this.fx.ring(P.clone().add(V(0, 0.1, 0)), 0x9a7436, 2.4, 0.35); this.fx.shake = Math.max(this.fx.shake, 0.4);
          this.near(player, P, 2.2, 1, false, 1.2);
          this.go('wait');
        }
        break;
      }
      case 'hang': {   // up out of sight over you, its shadow closing in
        const mk = this.mark;
        this.lift = sm(this.t / 0.5) * 8.6;
        P.x = damp(P.x, player.pos.x, this.mad ? 3.2 : 2.6, this.t < 1.25 ? dt : 0); P.z = damp(P.z, player.pos.z, this.mad ? 3.2 : 2.6, this.t < 1.25 ? dt : 0);
        this.keepIn(P, 1.8);
        mk.visible = true; mk.position.set(P.x, P.y + 0.04, P.z); mk.scale.setScalar(3.4 - 1.6 * cl(this.t / 1.5)); mk.material.opacity = 0.25 + 0.35 * cl(this.t / 1.5);
        if (this.t > 1.6) { this.go('slam'); this.sfx('whoosh', { rate: 0.8, vol: 1.3 }); }
        break;
      }
      case 'slam':
        this.lift = 8.6 * (1 - cl(this.t / 0.2) ** 2);
        if (this.t > 0.2) {
          this.lift = 0; this.mark.visible = false;
          this.sfx('slam', { rate: 0.6, vol: 1.3 }); this.sfx('splat', { rate: 0.5, vol: 1.3 });
          this.fx.ring(P.clone().add(V(0, 0.1, 0)), 0xb6ff6a, 4.5, 0.5); this.fx.splat?.(P.clone().add(V(0, 0.1, 0)), 0x6a4a20, 2.4); this.fx.dust(P.clone(), 24, 0x6a4a20); this.fx.shake = Math.max(this.fx.shake, 1.2);
          this.near(player, P, 2.9, 2, true, 1.6);
          if (this.mad) this.cough(2);
          this.open('splat');
        }
        break;
      case 'splat': if (this.t > 3.6) this.shut(); break;
      case 'gather': this.bump(player, 1.9 * cl(this.t / 0.6)); if (this.t > 0.8) this.go('wait'); break;
      case 'spit':
        this.turn(to, 6, dt);
        if (!this.done && this.t > 0.5) {
          this.done = true; this.sfx('splat', { rate: 1.2 });
          const n = this.mad ? 5 : 3, from = P.clone().add(V(0, 1.4, 0)).addScaledVector(this.F(), 1.4);
          for (let i = 0; i < n; i++) { const a = to + (i - (n - 1) / 2) * 0.26, T = 0.85, v = d / T; this.proj.fire(from, V(Math.sin(a) * v, 9 * T * 0.5 - 1.0, Math.cos(a) * v), { color: 0x9a7436, grav: 9, dmg: 1, owner: this.e, r: 0.35 }); }
        }
        if (this.t > 1.1) this.go('wait');
        break;
    }
  }
  shut() { this.go('gather'); this.sfx('splat', { rate: 0.8 }); this.hooks.shut?.(); }

  onHit(move, front, breaker, at) {
    if (!this.fighting) return;
    if (this.state === 'splat') { this.damage(move.dmg, at); return; }
    if (['hang', 'slam'].includes(this.state)) return;
    if (move.fire && this.bakeCD <= 0 && this.lift < 0.5) { this.bakeCD = 14; this.fx.sparks(at, 0xff9040, 20, 6); this.sfx('firehum', { vol: 0.8 }); this.hooks.hint?.('baked'); this.open('splat'); return; }
    this.jig = 1; this.sfx('bounce', { rate: 0.8 + Math.random() * 0.2 }); this.fx.sparks(at, 0x9a7436, 8, 4);
    this.hooks.clank?.();
    if (++this.hitN % 5 === 0) this.cough(1);
  }
  onPound(p, k = 1) {
    if (!this.fighting || Math.hypot(p.x - this.pos.x, p.z - this.pos.z) > 4) return false;
    if (this.state === 'splat') { this.damage(Math.round(4 * k), this.pos.clone().add(V(0, 0.7, 0))); return true; }
    this.jig = 1; return false;
  }
}

// ------------------------------------------------------------------ DIGSBY
class Digsby extends Boss {
  constructor(c) {
    super(c, 'digsby', 'DIGSBY', 30);
    this.first = 'under';
    this.bits = [0xc09050, 0x8a6030, 0xe8dcb8, 0xffd040];
    this.e = record(this, 'DIGSBY', { r: 1.15, h: 1.8, goo: 0xffc070, biome: 1 }, () => (this.state === 'beached' ? 0.8 : 0.9));
    this.reset();
  }
  reset() { this.roll = 0; this.pitch = 0; this.chain = 1; this.spits = 0; this.long = 3.4; this.lift = 0; this.hidden = 0; }

  build(T) {
    const X = textures(), plate = this.mat({ map: X.plate }), dark = this.mat({ color: 0x4a3018 }), soft = this.mat({ color: 0xe0c890 }), bone = this.mat({ color: 0xe8dcb8 }), b = this.body;
    part(b, dod(0.95), plate, 0, 0.8, 0.1, 1.15, 0.72, 1.15);
    part(b, ico(0.8), soft, 0, 0.58, 0.1, 1.1, 0.6, 1.2);   // (its belly: pale, what you want to hit)
    this.tail = [];
    let prev = b;
    for (let i = 0; i < 4; i++) { const g = grp(prev, 0, i ? 0 : 0.8, i ? -0.72 + i * 0.06 : -0.85); part(g, dod(0.78 - i * 0.14), plate, 0, 0, -0.25, 1.05, 0.72, 1.1); part(g, ico(0.55 - i * 0.1), soft, 0, -0.2, -0.25, 1, 0.6, 1.2); part(g, cone(0.16 - i * 0.02, 0.7 - i * 0.1, 4), dark, 0, 0.62 - i * 0.08, -0.25).rotation.x = -0.4; this.tail.push(g); prev = g; }
    for (const [z, h] of [[0.5, 0.8], [0, 1.0]]) part(b, cone(0.2, h, 4), dark, 0, 1.4 + h * 0.2, z - 0.2).rotation.x = -0.4;
    // the head: flat and broad, jaws like a pair of scythes, and somebody's miner's hat
    const h = this.head = grp(b, 0, 0.8, 1.15);
    part(h, dod(0.66), plate, 0, 0, 0.1, 1.2, 0.7, 1);
    part(h, box(0.7, 0.12, 0.3), dark, 0, -0.22, 0.55);
    this.jaws = [-1, 1].map((s) => {
      const j = grp(h, s * 0.42, -0.1, 0.55);
      let x = 0, z = 0;
      for (let i = 0; i < 5; i++) { const a = 0.75 - i * 0.42, l = 0.42 - i * 0.04; const q = part(j, cyl(0.1 - i * 0.02, 0.13 - i * 0.022, l, 5), bone, s * (x + Math.sin(a) * l / 2), 0, z + Math.cos(a) * l / 2); q.rotation.set(Math.PI / 2, 0, -s * a); x += Math.sin(a) * l; z += Math.cos(a) * l; if (i > 0 && i < 4) part(j, cone(0.06, 0.2, 4), bone, s * (x - 0.12), 0, z).rotation.z = s * 1.4; }
      return j;
    });
    for (const s of [-1, 1]) { part(h, ico(0.15), this.mat({ color: 0x140c08 }), s * 0.36, 0.26, 0.5); part(h, ico(0.05), this.mat({ color: 0xffffff, emissive: true }), s * 0.33, 0.31, 0.62); }
    const hat = this.hat = grp(h, 0, 0.42, 0.05);
    part(hat, new THREE.SphereGeometry(0.5, 9, 5, 0, 6.3, 0, 1.57), this.mat({ color: 0xffc83a }), 0, 0, 0, 1, 0.85, 1);
    part(hat, cyl(0.6, 0.62, 0.07, 10), this.mat({ color: 0xd89a20 }), 0, 0.02, 0);
    part(hat, cyl(0.14, 0.16, 0.16, 7), dark, 0, 0.22, 0.46).rotation.x = Math.PI / 2;
    part(hat, ico(0.11), this.mat({ color: 0xfff6b0, emissive: true }), 0, 0.22, 0.54);
    if (this.world?.glow) { const gl = this.world.glow(0xfff0a0, 1.6); gl.position.set(0, 0.22, 0.62); hat.add(gl); }
    this.legs = [];
    for (const s of [-1, 1]) for (const z of [0.55, 0, -0.5]) { const L = grp(b, s * 0.85, 0.62, z); part(L, box(0.5, 0.14, 0.16), dark, s * 0.25, 0.05, 0).rotation.z = s * 0.35; part(L, box(0.2, 0.5, 0.34), plate, s * 0.52, -0.18, 0.04).rotation.z = s * 0.2; this.legs.push(L); }
  }

  pose(dt, t) {
    const S = this.state, up = S === 'beached', wild = up || S === 'breach' || S === 'die';
    this.roll = damp(this.roll, up || S === 'die' ? Math.PI : 0, 9, dt);
    this.body.rotation.set(this.pitch, 0, this.roll);
    this.body.position.y = Math.sin(this.roll / 2) * 1.35 + (up ? Math.sin(t * 9) * 0.05 : 0);
    this.legs.forEach((L, i) => { const s = i < 3 ? -1 : 1, k = wild ? 16 : 7; L.rotation.set(Math.sin(t * k + i * 1.8) * (wild ? 0.7 : 0.3), 0, Math.cos(t * k + i) * (wild ? 0.4 : 0.15)); });
    const open = S === 'warn' || S === 'breach' ? 0.7 : S === 'spit' ? 0.3 + Math.abs(Math.sin(this.t * 8)) * 0.4 : up ? Math.abs(Math.sin(t * 7)) * 0.5 : 0.15 + Math.sin(t * 3) * 0.08;
    this.jaws[0].rotation.y = -open; this.jaws[1].rotation.y = open;
    this.tail.forEach((g, i) => { g.rotation.y = Math.sin(t * 5 - i * 0.8) * 0.18; g.rotation.x = up ? -0.1 : S === 'spit' ? 0.12 : 0; });
    this.hat.rotation.z = up ? Math.sin(t * 8) * 0.15 : 0;
  }

  tick(dt, player, t) {
    const P = this.pos, to = Math.atan2(player.pos.x - P.x, player.pos.z - P.z), d = Math.hypot(player.pos.x - P.x, player.pos.z - P.z), F = this.F();
    const dust = (n) => { if (Math.random() < dt * n) this.fx.dust(P.clone().add(V(rnd(-0.7, 0.7), 0.1, rnd(-0.7, 0.7))), 2, 0xd8b878); };
    switch (this.state) {
      case 'under': {   // only its back fins out of the sand
        this.lift = damp(this.lift, -1.35, 6, dt); this.pitch = 0;
        this.turn(to, 3.4, dt);
        const sp = (this.mad ? 7.2 : 5.6) * cl(this.t * 1.5);
        if (d > 0.5) P.addScaledVector(this.F(), sp * dt);
        this.keepIn(P, 1);
        dust(26);
        if (Math.floor(this.t * 2.4) !== Math.floor((this.t - dt) * 2.4)) this.sfx('scoop', { rate: 0.6, vol: 0.5 });
        if (this.t > 1.2 && ++this.spits % 3 === 0 && d > 5 && !this.did) { this.did = true; this.go('spit'); break; }
        if (this.t > 0.9 && (d < 1.1 || this.t > 3.4)) { this.did = false; this.go('warn'); this.sfx('quake', { rate: 1.4, vol: 0.6 }); this.fx.ring(P.clone().add(V(0, 0.1, 0)), 0xffc070, 2.2, 0.6); this.hooks.hint?.('warn'); }
        break;
      }
      case 'warn':   // it stops, dead under you. Move!
        this.lift = damp(this.lift, -2.2, 10, dt);
        dust(60); this.fx.shake = Math.max(this.fx.shake, 0.25);
        if (this.t > (this.mad ? 0.5 : 0.65)) { this.yaw = to; this.bit = false; this.go('breach'); this.sfx('roar', { rate: 1.5 }); this.sfx('slam', { rate: 1.1 }); this.fx.dust(P.clone(), 26, 0xd8b878); }
        break;
      case 'breach': {
        const k = cl(this.t / 1.0), y0 = this.lift;
        this.lift = -2.2 + Math.sin(Math.PI * k * 0.92) * 4.6; this.pitch = -1.0 + 1.5 * k;
        P.addScaledVector(F, 4.2 * dt); this.keepIn(P, 1.3);
        if (this.t < 0.5 && !this.bit && this.near(player, P, 1.7, 2, true, 2.4)) this.bit = true;
        if (k > 0.5 && this.lift <= 0 && y0 > 0) {
          this.lift = 0; this.pitch = 0;
          this.sfx('slam', { rate: 0.8 }); this.fx.dust(P.clone(), 20, 0xd8b878); this.fx.shake = Math.max(this.fx.shake, 0.8);
          if (this.bit || --this.chain > 0) { if (this.bit) this.chain = Math.max(1, this.windows); this.go('dive'); }
          else { this.chain = 1 + cl(this.windows + 1, 0, 2); this.long = 3.6; this.open('beached'); }
        }
        break;
      }
      case 'dive':
        this.lift = damp(this.lift, -2.2, 5, dt); this.pitch = damp(this.pitch, 0.6, 8, dt); dust(40);
        if (this.t > 0.7) { this.pitch = 0; this.go('under'); }
        break;
      case 'beached':   // on its back like a tipped beetle
        this.lift = this.pop ? Math.max(0, Math.sin(cl(this.t / 0.6) * Math.PI) * 2.2) : damp(this.lift, 0, 10, dt);
        this.pitch = damp(this.pitch, 0, 8, dt); this.bump(player, 1.5);
        if (this.t > this.long) this.shut();
        break;
      case 'spit':   // head and shoulders out, over the far side, and a mouthful of sand at you
        this.lift = damp(this.lift, -0.35, 7, dt); this.pitch = damp(this.pitch, -0.25, 6, dt); this.turn(to, 5, dt); dust(12);
        if (this.t > 0.7 + (this.shots || 0) * 0.28 && (this.shots || 0) < (this.mad ? 5 : 3)) {
          this.shots = (this.shots || 0) + 1;
          const from = P.clone().add(V(0, 1.0, 0)).addScaledVector(this.F(), 1.9), dv = player.pos.clone().add(V(0, 0.6, 0)).sub(from).normalize();
          this.proj.fire(from, dv.multiplyScalar(13), { color: 0xffc070, grav: 0, dmg: 1, owner: this.e, r: 0.35 }); this.sfx('fire', { rate: 0.8, vol: 0.8 });
        }
        if (this.t > 2.4) { this.shots = 0; this.go('dive'); }
        break;
    }
  }
  shut() { this.pop = false; this.sfx('snort', { rate: 1.1 }); this.go('dive'); this.hooks.shut?.(); }

  onHit(move, front, breaker, at) {
    if (!this.fighting) return;
    if (this.state === 'beached') { this.damage(move.dmg, at); return; }
    if (['under', 'warn', 'dive'].includes(this.state)) return;
    if (move.reflected && this.state === 'spit') { this.shots = 0; this.pop = true; this.long = 3.2; this.hooks.hint?.('reflect'); this.open('beached'); return; }
    this.sfx('clank', { rate: 0.8 }); this.clank(at);
  }
  // the hammer near its hole: up it pops
  onPound(p, k = 1) {
    if (!this.fighting || Math.hypot(p.x - this.pos.x, p.z - this.pos.z) > 5.5) return false;
    if (this.state === 'beached') { this.damage(Math.round(4 * k), this.pos.clone().add(V(0, 0.9, 0))); return true; }
    if (!['under', 'warn', 'dive'].includes(this.state)) return false;
    this.pop = true; this.long = 4.4; this.pitch = 0; this.lift = 0;
    this.sfx('shell_flip'); this.fx.dust(this.pos.clone(), 24, 0xd8b878); this.hooks.hint?.('popped');
    this.open('beached');
    return true;
  }
}

// ------------------------------------------------------------------ BIG CHILL
function spikeRing() {   // a crown of spikes, one mesh: it's stretched out across the floor as it runs
  const n = 26, pos = [], nor = [], c = cone(0.055, 1, 4).toNonIndexed(), p = c.attributes.position, q = c.attributes.normal;
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, x = Math.sin(a), z = Math.cos(a), h = i % 2 ? 1 : 0.72;
    for (let k = 0; k < p.count; k++) { pos.push(p.getX(k) + x, (p.getY(k) + 0.5) * h, p.getZ(k) + z); nor.push(q.getX(k), q.getY(k), q.getZ(k)); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  return g;
}
class BigChill extends Boss {
  constructor(c) {
    super(c, 'chill', 'BIG CHILL', 33);
    this.first = 'walk';
    this.bits = [0x8090a0, 0x5a6878, 0xbfe8ff, 0xffffff];
    this.e = record(this, 'BIG CHILL', { r: 1.25, h: 3, goo: 0x9feaff, biome: 2 }, () => (this.state === 'crumble' ? 0.8 : 1.5));
    const g = spikeRing(), m = ps1Mat({ color: 0x9feaff, emissive: true, side: THREE.DoubleSide });
    this.ringA = new THREE.Mesh(g, m); this.ringB = new THREE.Mesh(g, m);
    this.ringM = [this.ringA, this.ringB];
    for (const r of this.ringM) { r.visible = false; r.frustumCulled = false; c.scene.add(r); }
    this.reset();
  }
  reset() { this.fall = 0; this.cracks = 0; this.armA = 0; this.stompK = 0; this.next = 0; this.rg = []; if (this.ringM) for (const r of this.ringM) r.visible = false; }

  build() {
    const X = textures(), rock = this.mat({ map: X.rock }), snow = this.mat({ color: 0xf4fbff }), ice = this.mat({ color: 0xbfe8ff, emissive: true }), dark = this.mat({ color: 0x1a222c }), b = this.body;
    this.pieces = [];
    const add = (geo, m, x, y, z, sx = 1, sy = 1, sz = 1, o = {}) => { const q = part(b, geo, m, x, y, z, sx, sy, sz); const a = this.pieces.length * 2.4; q.userData = { h: V(x, y, z), f: V(Math.sin(a) * rnd(0.5, 1.35), 0.32 + (this.pieces.length % 3) * 0.12, Math.cos(a) * rnd(0.5, 1.25)), r: V(rnd(-2, 2), rnd(-2, 2), rnd(-2, 2)), ...o }; this.pieces.push(q); return q; };
    add(dod(0.62), rock, 0, 1.05, 0, 1.15, 0.8, 0.95);
    add(dod(1.0), rock, 0, 2.05, 0, 1.2, 0.95, 0.95);
    add(ico(0.95), snow, 0, 2.72, -0.1, 1.15, 0.28, 0.9);
    const hd = add(dod(0.56), rock, 0, 3.15, 0.25, 1.05, 1, 1);
    part(hd, ico(0.5), snow, 0, 0.36, -0.04, 1.05, 0.4, 1.05);
    part(hd, box(0.62, 0.16, 0.12), dark, 0, 0.06, 0.46);
    for (const s of [-1, 1]) { part(hd, oct(0.1), ice, s * 0.18, 0.06, 0.52); part(hd, box(0.3, 0.1, 0.16), rock, s * 0.2, 0.2, 0.5).rotation.z = s * 0.35; }
    for (const [x, l] of [[-0.24, 0.35], [-0.08, 0.55], [0.1, 0.62], [0.26, 0.4]]) part(hd, cone(0.09, l, 4), ice, x, -0.36 - l / 2 + 0.1, 0.36).rotation.x = Math.PI;   // (an icicle beard)
    for (const s of [-1, 1]) {
      const o = { arm: s, sh: V(s * 1.15, 2.5, 0) };
      add(dod(0.48), rock, s * 1.25, 2.45, 0, 1, 1, 1, o); add(ico(0.42), snow, s * 1.25, 2.78, 0, 1, 0.35, 1, o);
      add(dod(0.38), rock, s * 1.5, 1.75, 0.12, 1, 1.15, 1, o); add(dod(0.6), rock, s * 1.55, 1.0, 0.3, 1, 1, 1.1, o);
      for (const k of [-0.22, 0.22]) add(cone(0.13, 0.4, 4), ice, s * 1.55 + k, 1.15, 0.78, 1, 1, 1, o).rotation.x = Math.PI / 2;
      add(dod(0.46), rock, s * 0.52, 0.42, 0.08, 1, 0.9, 1.25, { leg: s });
    }
    // the cold heart of it: a glint between the stones, and what's left standing when they fall
    this.core = part(b, oct(0.42), this.mat({ color: 0x6af0ff, emissive: true }), 0, 2.05, 0.85);
    if (this.world?.glow) { this.halo = this.world.glow(0x6af0ff, 2.4); this.core.add(this.halo); }
  }

  pose(dt, t) {
    const S = this.state, f = sm(this.fall), walk = S === 'walk' ? Math.sin(t * 5) : 0;
    const up = S === 'smash' ? (this.t < 0.75 ? sm(this.t / 0.6) * 2.5 : 2.5 - sm((this.t - 0.75) / 0.14) * 3.4 + sm((this.t - 1.2) / 0.5) * 0.9) : S === 'throw' ? (this.t < 0.8 ? sm(this.t / 0.6) * 2.6 : 2.6 - sm((this.t - 0.8) / 0.2) * 2.6) : 0;
    this.armA = damp(this.armA, up, 18, dt);
    this.stompK = damp(this.stompK, S === 'stomp' && this.t < 0.7 ? 1 : 0, S === 'stomp' && this.t < 0.7 ? 6 : 26, dt);
    const v = V(0, 0, 0);
    for (const q of this.pieces) {
      const u = q.userData;
      v.copy(u.h);
      let rx = 0;
      if (u.arm) { const a = -this.armA * (S === 'throw' && u.arm < 0 ? 0.15 : 1) + walk * u.arm * 0.35; v.sub(u.sh); v.applyAxisAngle(V(1, 0, 0), a); v.add(u.sh); rx = a; }
      if (u.leg) { v.y += Math.max(0, walk * u.leg) * 0.28 + (u.leg > 0 ? this.stompK * 0.75 : 0); v.z += walk * u.leg * 0.2; }
      if (!u.leg) { v.y += Math.sin(t * 2.2) * 0.04 + this.stompK * 0.1; v.x += walk * 0.06; }
      v.lerp(u.f, f);
      q.position.copy(v);
      q.rotation.set(u.r.x * f + rx * (1 - f), u.r.y * f, u.r.z * f);
      if (u.h.z > 0.7 && u.arm) q.rotation.x += Math.PI / 2 * (1 - f);
    }
    this.core.position.set(0, 2.05 + (0.95 - 2.05) * f + Math.sin(t * 4) * 0.06 * f, 0.85 * (1 - f));
    this.core.rotation.y += dt * (1 + f * 3); this.core.scale.setScalar(1 + f * 0.35 + Math.sin(t * 8) * 0.06);
    if (this.halo) this.halo.material.opacity = 0.4 + f * 0.5;
    // the rings: from each stomp, out over the floor
    this.ringM?.forEach((m, i) => { const r = this.rg[i]; m.visible = !!r?.on; if (r?.on) { m.position.set(r.x, this.pos.y, r.z); m.scale.set(r.r, 0.95 * cl(1.25 - r.r / 10, 0.25, 1), r.r); } });
  }

  tick(dt, player, t) {
    const P = this.pos, to = Math.atan2(player.pos.x - P.x, player.pos.z - P.z), d = Math.hypot(player.pos.x - P.x, player.pos.z - P.z), F = this.F();
    for (const r of this.rg) {   // jump it, or it has your ankles
      if (!r.on) continue;
      r.r += dt * 6.4;
      if (r.r > 9.5) { r.on = false; continue; }
      for (const pl of this.everyone(player)) {
        if (r.hit.includes(pl) || !pl.grounded || pl.pos.y > P.y + 0.5 || Math.abs(Math.hypot(pl.pos.x - r.x, pl.pos.z - r.z) - r.r) > 0.5) continue;
        r.hit.push(pl); if (pl.hurt(1, V(r.x, pl.pos.y, r.z), false, true)) this.hooks.hint?.('ring');
      }
    }
    const ring = (i) => { this.rg[i] = { on: true, x: P.x, z: P.z, r: 0.8, hit: [] }; this.sfx('slam', { rate: 0.7, vol: 1.1 }); this.sfx('crystal', { rate: 0.8 }); this.fx.dust(P.clone(), 14, 0xd8f0ff); this.fx.ring(P.clone().add(V(0, 0.1, 0)), 0x9feaff, 4, 0.5); this.fx.shake = Math.max(this.fx.shake, 0.8); };
    if (this.state !== 'crumble') this.bump(player, 1.35);
    switch (this.state) {
      case 'walk':
        this.turn(to, 2.6, dt);
        if (d > 2) P.addScaledVector(F, (this.mad ? 2.5 : 1.8) * dt);
        this.keepIn(P, 1.4);
        if (Math.floor(this.t * 1.6) !== Math.floor((this.t - dt) * 1.6)) { this.sfx('land', { rate: 0.5, vol: 0.7 }); this.fx.shake = Math.max(this.fx.shake, 0.15); }
        if (d < 3.1 && this.t > 0.7) this.go('smash');
        else if (this.t > (this.mad ? 1.6 : 2.3)) { this.next++; this.go(this.next % 2 ? 'stomp' : 'throw'); if (this.state === 'throw') this.sfx('rockhit', { rate: 0.6 }); }
        break;
      case 'smash':
        if (this.t < 0.6) this.turn(to, 3, dt);
        if (!this.done && this.t > 0.86) {
          this.done = true;
          const at = P.clone().addScaledVector(F, 1.9);
          this.sfx('slam', { rate: 0.65, vol: 1.2 }); this.fx.ring(at.clone().add(V(0, 0.1, 0)), 0xd8f6ff, 3, 0.4); this.fx.dust(at, 16, 0xd8f0ff); this.fx.shake = Math.max(this.fx.shake, 1);
          this.near(player, at, 2.1, 2, true, 1.8);
        }
        if (this.t > 1.8) this.go('walk');
        break;
      case 'stomp':
        this.turn(to, 2, dt);
        if (!this.done && this.t > 0.72) { this.done = true; ring(0); }
        if (this.mad && this.done && this.t > 1.35 && !this.two) { this.two = true; ring(1); }
        if (this.t > 2.1) { this.two = false; this.go('walk'); }
        break;
      case 'throw':
        this.turn(to, 5, dt);
        if (!this.done && this.t > 0.85) {
          this.done = true;
          const from = P.clone().add(V(0, 2.4, 0)).addScaledVector(F, 1.5), n = this.mad ? 3 : 1;
          for (let i = 0; i < n; i++) { const dv = player.pos.clone().add(V(0, 0.6, 0)).sub(from).normalize().applyAxisAngle(V(0, 1, 0), (i - (n - 1) / 2) * 0.34); this.proj.fire(from, dv.multiplyScalar(13.5), { color: 0x9feaff, grav: 0, dmg: 2, owner: this.e, r: 0.55, heavy: true }); }
          this.sfx('whoosh', { rate: 0.6, vol: 1.1 }); this.hooks.hint?.('boulder');
        }
        if (this.t > 1.5) this.go('walk');
        break;
      case 'crumble':
        this.fall = cl(this.t / 0.4);
        if (this.t > 5) this.shut();
        break;
      case 'rebuild':
        this.fall = 1 - cl(this.t / 0.9);
        if (this.t > 0.9 && !this.done) { this.done = true; this.fx.ring(P.clone().add(V(0, 0.1, 0)), 0x9feaff, 4, 0.45); this.sfx('slam', { rate: 0.9 }); this.near(player, P, 2.6, 1, false, 1.6); }
        if (this.t > 1.2) { this.cracks = 0; this.go('walk'); }
        break;
    }
  }
  shut() { this.go('rebuild'); this.sfx('crumble', { rate: 0.7 }); this.hooks.shut?.(); }
  topple() {
    this.cracks = 0; this.rg = [];
    this.sfx('crumble', { vol: 1.3 }); this.sfx('slam', { rate: 0.7 }); this.fx.dust(this.pos.clone(), 26, 0x9ab0c0); this.fx.shatter(this.e.center, this.bits, 18, 5); this.fx.shake = Math.max(this.fx.shake, 1.2);
    this.open('crumble');
  }

  onHit(move, front, breaker, at) {
    if (!this.fighting || this.state === 'rebuild') return;
    if (this.state === 'crumble') { this.damage(move.dmg, at); return; }
    if (move.reflected) { this.hooks.hint?.('reflect'); this.topple(); return; }
    this.sfx('rockhit', { rate: 0.9 });
    if (breaker && !move.arrow && !move.fist) {   // (bare knuckles on rock: no)
      this.cracks++;
      this.fx.shatter(at, this.bits, 8, 4); this.e.flash = 0.1;
      if (this.cracks >= 3) this.topple(); else this.hooks.hint?.('crack');
      return;
    }
    this.clank(at);
  }
  onPound(p, k = 1) {
    if (!this.fighting || Math.hypot(p.x - this.pos.x, p.z - this.pos.z) > 4.2) return false;
    if (this.state === 'crumble') { this.damage(Math.round(5 * k), this.pos.clone().add(V(0, 0.9, 0))); return true; }
    if (this.state === 'rebuild') return false;
    this.topple();
    return true;
  }
}

// ------------------------------------------------------------------ OLD BLUSTER
class OldBluster extends Boss {
  constructor(c) {
    super(c, 'bluster', 'OLD BLUSTER', 39);
    this.first = 'stalk';
    this.bits = [0x8a98a4, 0xbff4ff, 0xffc83a, 0x2a4a6a];
    this.e = record(this, 'OLD BLUSTER', { r: 1.0, h: 2.6, goo: 0xbff4ff, biome: 2 }, () => 1.5);
    this.reset();
  }
  reset() { this.popK = 0; this.spin = 0; this.spinV = 0; this.armA = 0.5; this.hits = 0; this.next = 0; this.slump = 0; this.called = false; this.swirl.visible = true; }

  build() {
    const X = textures(), steel = this.mat({ map: X.steel }), gold = this.mat({ color: 0xffc83a }), cloth = this.mat({ map: X.cloth, side: THREE.DoubleSide }), dark = this.mat({ color: 0x0a1018 }), b = this.body;
    // no legs: a little whirlwind
    this.swirl = grp(b, 0, 0, 0);
    const wm = ps1Mat({ color: 0xcff4ff, transparent: true, additive: true, opacity: 0.3, side: THREE.DoubleSide, emissive: true });
    for (let i = 0; i < 4; i++) { const c2 = part(this.swirl, cyl(0.3 + i * 0.14, 0.16 + i * 0.14, 0.2, 9, true), wm, 0, 0.14 + i * 0.22, 0); c2.rotation.set(0.14, i, 0.1); }
    part(b, cyl(0.5, 0.78, 0.62, 9, true), cloth, 0, 1.06, 0);
    part(b, cyl(0.52, 0.5, 0.16, 9), gold, 0, 1.4, 0);
    part(b, cyl(0.78, 0.52, 0.9, 8), steel, 0, 1.88, 0, 1, 1, 0.82);
    part(b, cyl(0.5, 0.78, 0.18, 8), steel, 0, 2.4, 0, 1, 1, 0.82);
    const cr = part(b, cyl(0.3, 0.3, 0.06, 8), gold, 0, 1.95, 0.56); cr.rotation.x = Math.PI / 2;   // (the Windkeepers' mark: a wheel of four winds)
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; const sp = part(b, cone(0.07, 0.3, 4), gold, Math.sin(a) * 0.32, 1.95 + Math.cos(a) * 0.32, 0.58); sp.rotation.z = -a; }
    // the wind in it
    this.core = part(b, ico(0.36), this.mat({ color: 0xbff4ff, emissive: true }), 0, 2.5, 0);
    if (this.world?.glow) { const g = this.world.glow(0xbff4ff, 2.6); this.core.add(g); }
    // the helm: a bucket with a weather vane on top
    const h = this.helm = grp(b, 0, 2.78, 0);
    part(h, cyl(0.34, 0.4, 0.6, 8), steel, 0, 0, 0); part(h, cyl(0.42, 0.42, 0.09, 8), gold, 0, -0.28, 0); part(h, cone(0.36, 0.26, 8), steel, 0, 0.42, 0);
    part(h, box(0.56, 0.12, 0.1), dark, 0, 0.06, 0.36); part(h, box(0.08, 0.36, 0.08), dark, 0, -0.1, 0.37);
    const eye = this.eyeM = this.mat({ color: 0x9ff0ff, emissive: true });
    for (const s of [-1, 1]) part(h, oct(0.07), eye, s * 0.14, 0.06, 0.4);
    for (const s of [-1, 1]) { const mo = part(h, cone(0.07, 0.42, 5), this.mat({ color: 0xf4f8ff }), s * 0.2, -0.22, 0.42); mo.rotation.z = s * 1.9; }   // (a moustache of cloud)
    const v = this.vane = grp(h, 0, 0.55, 0);
    part(v, cyl(0.025, 0.025, 0.5, 4), gold, 0, 0.2, 0);
    const sh = part(v, box(0.05, 0.05, 0.8), gold, 0, 0.42, 0); part(v, cone(0.13, 0.28, 4), gold, 0, 0.42, 0.5).rotation.x = Math.PI / 2; part(v, box(0.03, 0.3, 0.26), gold, 0, 0.42, -0.42); sh.name = 'shaft';
    // two arms, two blades off the same vane
    this.arms = [-1, 1].map((s) => {
      const a = grp(b, s * 0.92, 2.28, 0);
      part(a, ico(0.36), steel, 0, 0.04, 0, 1.05, 0.85, 1); part(a, cyl(0.17, 0.2, 0.06, 7), gold, 0, 0.3, 0);
      part(a, cyl(0.13, 0.16, 0.5, 6), steel, s * 0.06, -0.38, 0); part(a, ico(0.2), steel, s * 0.06, -0.72, 0);
      const bl = grp(a, s * 0.06, -0.74, 0.1);
      part(bl, box(0.05, 0.16, 1.5), steel, 0, 0, 0.85); part(bl, cone(0.2, 0.5, 4), gold, 0, 0, 1.75).rotation.x = Math.PI / 2; part(bl, box(0.34, 0.08, 0.1), gold, 0, 0, 0.16); part(bl, box(0.04, 0.36, 0.34), gold, 0, 0, -0.2);
      return a;
    });
    this.bladeM = gold;
  }

  pose(dt, t) {
    const S = this.state, gone = this.slump;
    this.popK = damp(this.popK, S === 'open' || S === 'die' || gone ? 1 : 0, 9, dt);
    this.spin += this.spinV * dt; if (!this.spinV) this.spin = damp(this.spin, Math.round(this.spin / 6.283) * 6.283, 5, dt);
    const diz = S === 'dizzy' ? Math.sin(t * 6) * 0.22 : S === 'stuck' ? Math.sin(t * 22) * 0.05 : 0;
    const sl = sm(gone);
    this.body.position.y = (0.22 + Math.sin(t * 2.4) * 0.09) * (1 - sl) - 0.72 * sl;
    this.body.rotation.set(S === 'stuck' ? 0.5 : S === 'open' ? -0.12 + Math.sin(t * 5) * 0.06 : diz * 0.6 + sl * 0.1, this.spin, diz);
    this.swirl.rotation.y -= dt * (7 + Math.abs(this.spinV)); this.swirl.visible = sl < 0.5;
    this.vane.rotation.y += dt * (S === 'dizzy' || S === 'open' ? 16 : S === 'whirl' || S === 'spinup' ? -22 : 1.2 + Math.sin(t * 0.7) * 2);
    this.helm.position.set(this.popK * (gone ? 0.85 : 0.5), 2.78 + this.popK * (gone ? -1.6 * sl + 0.2 : 0.75) + Math.sin(t * 5) * 0.1 * this.popK * (1 - sl), this.popK * (gone ? 0.75 : 0.1));
    this.helm.rotation.set(0, this.popK * Math.sin(t * 2) * 0.5 * (1 - sl), -this.popK * (gone ? 0.3 : 0.4));
    this.core.visible = this.popK > 0.2 && sl < 0.5;
    this.core.rotation.y += dt * 4; this.core.scale.setScalar((0.7 + Math.sin(t * 9) * 0.12) * this.popK);
    this.eyeM.uniforms.uColor.value.setHex(gone ? 0x4a7a8a : S === 'dizzy' || S === 'stuck' ? 0xffe070 : 0x9ff0ff);
    // arms: at its sides / up and out to spin / one over the other to cut / both down in the floor / flapping, with its head off
    let l = 0.5, r = 0.5, out = 0.15;
    if (S === 'spinup' || S === 'whirl') { l = r = -0.1; out = 1.5; }
    else if (S === 'slash') { const k = this.t; r = k < 0.45 ? 0.5 - sm(k / 0.35) * 2.6 : k < 0.6 ? -2.1 + sm((k - 0.45) / 0.12) * 3.1 : 1; l = k < 0.75 ? 0.5 - sm((k - 0.3) / 0.35) * 2.6 : -2.1 + sm((k - 0.75) / 0.12) * 3.1; }
    else if (S === 'crescent') { r = l = this.t < 0.55 ? 0.5 - sm(this.t / 0.45) * 2.4 : -1.9 + sm((this.t - 0.55) / 0.12) * 2.6; }
    else if (S === 'leap') { l = r = -2.3; } else if (S === 'stuck') { l = r = 0.9; }
    else if (S === 'open') { l = -0.6 + Math.sin(t * 11) * 0.7; r = -0.6 + Math.cos(t * 12) * 0.7; out = 0.6; }
    else if (S === 'dizzy') { l = 0.9 + diz; r = 0.9 - diz; }
    if (gone) { l = r = 0.95 * sl; out = 0.35; }
    this.la = damp(this.la ?? 0.5, l, 20, dt); this.ra = damp(this.ra ?? 0.5, r, 20, dt); this.oa = damp(this.oa ?? 0.15, out, 10, dt);
    this.arms[0].rotation.set(this.la, 0, -this.oa); this.arms[1].rotation.set(this.ra, 0, this.oa);
  }

  tick(dt, player, t) {
    const P = this.pos, to = Math.atan2(player.pos.x - P.x, player.pos.z - P.z), d = Math.hypot(player.pos.x - P.x, player.pos.z - P.z), F = this.F();
    this.spinV = this.state === 'whirl' ? 16 : this.state === 'spinup' ? this.t * 18 : 0;
    if (this.state !== 'leap') this.bump(player, 1.05);
    switch (this.state) {
      case 'stalk':
        this.turn(to, 4, dt);
        if (d > 2.4) P.addScaledVector(F, (this.mad ? 3.6 : 2.8) * dt); else P.addScaledVector(V(F.z, 0, -F.x), Math.sin(t * 0.9) * 1.6 * dt);
        this.keepIn(P, 1.1);
        if (d < 2.9 && this.t > 0.6) this.go('slash');
        else if (this.t > (this.mad ? 1.3 : 1.9)) { const n = this.next++ % 3; this.go(['crescent', 'spinup', 'leap'][n]); if (this.state === 'spinup') this.sfx('gust', { rate: 0.8, vol: 1.1 }); if (this.state === 'leap') { this.a = P.clone(); this.sfx('whoosh', { rate: 0.7 }); } }
        break;
      case 'slash':
        if (this.t < 0.4) this.turn(to, 6, dt);
        if (this.t > 0.3 && this.t < 0.9) { P.addScaledVector(F, 2 * dt); this.keepIn(P, 1.1); }
        for (const [k, at] of [[1, 0.5], [2, 0.8]]) if (this.t > at && (this.cut || 0) < k) { this.cut = k; this.sfx('swing', { rate: 0.7 }); this.near(player, P.clone().addScaledVector(F, 1.5), 1.7, 1, false, 1.8); }
        if (this.t > 1.35) { this.cut = 0; this.go('stalk'); }
        break;
      case 'crescent':
        this.turn(to, 5, dt);
        if (!this.done && this.t > 0.6) {
          this.done = true;
          const n = this.mad ? 5 : 3, from = P.clone().add(V(0, 1.1, 0)).addScaledVector(F, 1.2);
          for (let i = 0; i < n; i++) { const dv = player.pos.clone().add(V(0, 0.6, 0)).sub(from).normalize().applyAxisAngle(V(0, 1, 0), (i - (n - 1) / 2) * 0.22); this.proj.fire(from, dv.multiplyScalar(13), { color: 0xbff4ff, grav: 0, dmg: 1, owner: this.e, r: 0.4 }); }
          this.sfx('gust', { rate: 1.4 }); this.sfx('swing', { rate: 0.6 });
        }
        if (this.t > 1.2) this.go('stalk');
        break;
      case 'spinup': this.turn(to, 5, dt); if (this.t > 0.8) { this.go('whirl'); this.dir = V(Math.sin(to), 0, Math.cos(to)); this.hitT = 0; this.hooks.hint?.('whirl'); } break;
      case 'whirl': {   // a top, off the walls
        this.dir.applyAxisAngle(V(0, 1, 0), cl(wrap(to - Math.atan2(this.dir.x, this.dir.z)), -1, 1) * dt * 1.3);
        P.addScaledVector(this.dir, (this.mad ? 8.6 : 7) * dt);
        const q = P.clone();
        if (this.keepIn(P, 1.2)) { if (Math.abs(q.x - P.x) > 1e-4) this.dir.x *= -1; if (Math.abs(q.z - P.z) > 1e-4) this.dir.z *= -1; this.sfx('clank', { rate: 0.7, vol: 0.7 }); this.fx.sparks(P.clone().add(V(0, 1.2, 0)), 0xffe070, 8, 5); }
        this.hitT -= dt;
        if (Math.floor(this.t * 5) !== Math.floor((this.t - dt) * 5)) this.sfx('swing', { rate: 0.9, vol: 0.5 });
        if (this.hitT <= 0 && this.near(player, P, 2.1, 1, true, 1.8)) this.hitT = 0.8;
        if (this.t > 3) { this.go('dizzy'); this.sfx('clank', { rate: 0.6 }); this.hooks.hint?.('dizzy'); }
        break;
      }
      case 'dizzy': if (this.t > 2.6) this.go('stalk'); break;
      case 'leap': {
        const k = cl((this.t - 0.35) / 0.55);
        if (this.t < 0.35) { this.turn(to, 8, dt); this.b = player.pos.clone().setY(P.y); this.b.addScaledVector(F, -0.6); this.keepIn(this.b, 1.2); }
        else { P.lerpVectors(this.a, this.b, sm(k)); this.lift = Math.sin(Math.PI * k) * 3; }
        if (k >= 1) {
          this.lift = 0;
          this.sfx('slam', { rate: 0.9, vol: 1.1 }); this.sfx('clank', { rate: 0.5 }); this.fx.ring(P.clone().add(V(0, 0.1, 0)), 0xbff4ff, 3, 0.4); this.fx.dust(P.clone(), 14, 0xb0c4d0); this.fx.shake = Math.max(this.fx.shake, 0.9);
          this.near(player, P.clone().addScaledVector(F, 0.9), 1.9, 2, true, 1.6);
          this.go('stuck'); this.hooks.hint?.('stuck');
        }
        break;
      }
      case 'stuck': if (this.t > 2.3) { this.sfx('clank', { rate: 1.2 }); this.go('stalk'); } break;
      case 'open':
        P.addScaledVector(V(Math.sin(t * 1.7), 0, Math.cos(t * 1.3)), dt * 0.7); this.keepIn(P, 1.2);
        if (this.t > 4.6) this.shut();
        break;
      case 'shut':
        if (this.t > 0.7) {
          if (this.mad && !this.called) { this.called = true; this.hooks.hint?.('call'); for (const s of [-1, 1]) this.enemies.spawn('gustling', P.x + s * 2.4, P.z, { y: P.y, dark: 'always' }); }
          this.go('stalk');
        }
        break;
    }
  }
  shut() { this.hits = 0; this.sfx('lock', { rate: 0.8 }); this.go('shut'); this.hooks.shut?.(); }
  pop() { this.hits = 0; this.sfx('bonk'); this.sfx('gust', { rate: 1.2 }); this.fx.sparks(this.e.center.add(V(0, 1, 0)), 0xbff4ff, 20, 6); this.fx.shake = Math.max(this.fx.shake, 0.7); this.open('open'); }

  onHit(move, front, breaker, at) {
    if (!this.fighting || this.state === 'shut') return;
    if (this.state === 'open') { this.damage(move.dmg, at); return; }
    if (move.reflected) { this.hooks.hint?.('reflect'); this.sfx('clank', { rate: 0.7 }); if (this.state !== 'whirl') this.go('dizzy'); return; }
    if (['dizzy', 'stuck'].includes(this.state) && !move.arrow) { this.hits += breaker ? 2 : 1; this.sfx('clank', { rate: 1 + this.hits * 0.08 }); this.fx.sparks(at, 0xffe070, 10, 6); this.e.flash = 0.08; if (this.hits >= 6) this.pop(); else this.hooks.hint?.('hitit'); return; }
    this.sfx('clank', { rate: 0.8 }); this.clank(at);
  }
  onPound(p, k = 1) {
    if (!this.fighting || Math.hypot(p.x - this.pos.x, p.z - this.pos.z) > 4) return false;
    if (this.state === 'open') { this.damage(Math.round(5 * k), this.e.center); return true; }
    if (!['dizzy', 'stuck'].includes(this.state)) return false;
    this.pop();
    return true;
  }
  // it doesn't go to bits: the wind goes out of it
  dying(dt, t) {
    this.spinV = 0; this.lift = damp(this.lift, 0, 6, dt);
    this.slump = cl((this.t - 0.5) / 1.1);
    if (Math.random() < dt * 24) this.fx.sprite(this.e.center, 0xbff4ff, { v: V(rnd(-2, 2), rnd(0.5, 3), rnd(-2, 2)), life: 0.7, size: 0.3 });
    if (this.t > 2) { this.fx.ring(this.pos.clone().add(V(0, 0.2, 0)), 0xbff4ff, 5, 0.6); this.fallen(this.e.center); }
  }
  // sat by the wall, off duty (after)
  rest(at, yaw) { this.state = 'dead'; this.e.dead = true; this.lift = 0; this.spin = 0; this.spinV = 0; this.slump = 1; this.pos.copy(at); this.yaw = yaw; this.root.visible = true; }
}

// ------------------------------------------------------------------ THE GALE MOTHER
// her plumage: one material, its colours in the vertices. Skins drawn round a path down her middle, and feathers
const rgb = (hex) => [(hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255];
const blend = (stops, k) => { const x = cl(k) * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(x)), a = stops[i], b = stops[i + 1]; return a.map((v, j) => v + (b[j] - v) * (x - i)); };
function plumage(P, N, UV, C, I) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
  if (N) g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); else g.computeVertexNormals();
  return g;
}
// a closed skin: rings [y, z, half its width, half its height] along the path; col(along 0..1, up -1..1) gives [r, g, b]
function skin(path, col, seg = 12, round = 5) {
  const end = (r) => [r[0], r[1], 0, 0], rings = [end(path[0]), ...path, end(path[path.length - 1])];   // (shut at both ends)
  const P = [], UV = [], C = [], I = [], n = rings.length;
  let len = 0;
  rings.forEach(([y, z, rx, ry], k) => {
    const a = rings[Math.max(0, k - 1)], b = rings[Math.min(n - 1, k + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ty = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L;
    if (k) len += Math.hypot(y - rings[k - 1][0], z - rings[k - 1][1]);
    for (let j = 0; j <= seg; j++) {
      const q = j / seg * Math.PI * 2, u = Math.sin(q);
      P.push(Math.cos(q) * rx, y + u * ry * tz, z - u * ry * ty); UV.push(j / seg * round, len * 1.6); C.push(...col(k / (n - 1), u));
      if (k < n - 1 && j < seg) { const v = k * (seg + 1) + j, w = v + seg + 1; I.push(v, v + 1, w, v + 1, w + 1, w); }
    }
  });
  const g = plumage(P, null, UV, C, I), N = g.attributes.normal;
  for (let k = 0; k < n; k++) {   // (the seam: one shade across it)
    const a = k * (seg + 1), b = a + seg, m = V(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize();
    N.setXYZ(a, m.x, m.y, m.z); N.setXYZ(b, m.x, m.y, m.z);
  }
  return g;
}
// feathers, as many as you like in one mesh: each from its root back along -z, a soft ridge down it, both its faces
function feathers() {
  const P = [], N = [], UV = [], C = [], I = [], at = [0, 0.3, 0.62, 0.86, 1], wide = [0.42, 0.9, 1, 0.72, 0.06], v = V(0, 0, 0), e = new THREE.Euler(0, 0, 0, 'YXZ');
  return {
    add(len, w, stops, [x, y, z], yaw = 0, roll = 0, pitch = 0) {
      e.set(pitch, yaw, roll, 'YXZ');
      for (const face of [1, -1]) {
        const base = P.length / 3;
        at.forEach((t, k) => { for (const sx of [-1, 0, 1]) {
          v.set(sx * w / 2 * wide[k], (sx ? 0 : 0.035) + face * 0.006, -t * len).applyEuler(e); P.push(v.x + x, v.y + y, v.z + z);
          v.set(sx * 0.3 * face, face, 0).normalize().applyEuler(e); N.push(v.x, v.y, v.z);
          UV.push(sx * 0.25 + 0.25, t * len * 1.2); const c = blend(stops, t), m = (sx ? 0.84 : 1) * (face > 0 ? 1 : 1.45); C.push(c[0] * m, c[1] * m, c[2] * m);   // (a darker edge to tell one from the next; the underside lifted, it's what you see of her)
        } });
        for (let k = 0; k < at.length - 1; k++) for (const j of [0, 1]) { const a = base + k * 3 + j; if (face > 0) I.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); else I.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); }
      }
      return this;
    },
    geo: () => plumage(P, N, UV, C, I),
  };
}
class GaleMother extends Boss {
  constructor(c) {
    super(c, 'mother', 'THE GALE MOTHER', 45);
    this.first = 'circle';
    this.bits = [0x7a9a5a, 0xd8b878, 0xbfe8ff, 0xffffff];
    this.e = record(this, 'THE GALE MOTHER', { r: 1.5, h: 2.4, goo: 0xbff4ff, biome: 2 }, () => 1.1);
    this.reset();
  }
  reset() { this.flap = 1; this.fold = 0; this.ang = 0; this.next = 0; this.shots = 0; this.roll = 0; this.pitch = 0; this.calm = 0; this.arrows = 0; this.vx = 0; }

  build() {
    const X = textures(), plume = this.mat({ map: X.plume, vertexColors: true, affine: 0.4 }), gold = this.mat({ color: 0xffc83a, emissive: true }), dark = this.mat({ color: 0x14100c }), beakM = this.mat({ color: 0xf0a82c }), iris = this.mat({ color: 0xffd24a, emissive: true }), white = this.mat({ color: 0xffffff, emissive: true }), iceGlow = this.mat({ vertexColors: true, emissive: true });
    // her three, all over her: moss for her back, sand for her breast, ice at the tip of every long feather
    const moss = rgb(0x8ab06a), deep = rgb(0x6c9452), sand = rgb(0xe4c68c), ice = rgb(0xb4e2ff), b = this.body;
    const coat = (k, u) => blend([sand, sand, moss, moss], (u + 0.75) / 1.1), body = (k, u) => coat(k, u - Math.max(0, k - 0.62) * 2.6);   // (her whole chest is sand)
    b.scale.setScalar(1.2);
    part(b, skin([[1.3, -1.78, 0.04, 0.04], [1.28, -1.68, 0.24, 0.17], [1.22, -1.4, 0.48, 0.38], [1.14, -1.0, 0.74, 0.62], [1.07, -0.5, 0.92, 0.8], [1.05, 0, 0.98, 0.87], [1.09, 0.45, 0.94, 0.89], [1.17, 0.85, 0.8, 0.8], [1.24, 1.15, 0.54, 0.56], [1.28, 1.32, 0.06, 0.06]], body, 14, 6), plume);
    // neck and head
    const n = this.neck = grp(b, 0, 1.45, 0.95);
    part(n, skin([[-0.5, -0.55, 0.1, 0.1], [-0.34, -0.42, 0.6, 0.5], [-0.06, -0.2, 0.62, 0.56], [0.24, 0.04, 0.54, 0.5], [0.52, 0.22, 0.46, 0.43], [0.8, 0.36, 0.42, 0.4], [0.98, 0.42, 0.1, 0.1]], coat), plume);
    const h = this.head = grp(n, 0, 0.82, 0.42);
    part(h, skin([[0.02, -0.46, 0.04, 0.04], [0.03, -0.4, 0.24, 0.22], [0.05, -0.22, 0.4, 0.38], [0.05, 0, 0.45, 0.43], [0.03, 0.2, 0.41, 0.39], [-0.02, 0.37, 0.31, 0.3], [-0.05, 0.48, 0.2, 0.2], [-0.06, 0.52, 0.03, 0.03]], coat), plume);
    const no = () => [1, 1, 1];
    this.beak = grp(h, 0, -0.05, 0.4); part(this.beak, skin([[0.06, -0.1, 0.2, 0.15], [0.07, 0.06, 0.18, 0.15], [0.06, 0.22, 0.135, 0.125], [0.01, 0.37, 0.08, 0.09], [-0.07, 0.46, 0.04, 0.05], [-0.14, 0.47, 0.006, 0.006]], no, 8), beakM);
    this.jaw = grp(h, 0, -0.16, 0.38); part(this.jaw, skin([[0.02, -0.08, 0.15, 0.06], [0.02, 0.1, 0.12, 0.055], [0.03, 0.25, 0.06, 0.04], [0.04, 0.32, 0.006, 0.006]], no, 8), beakM);
    for (const s of [-1, 1]) {   // big round eyes
      const E = grp(h, s * 0.335, 0.13, 0.2), disc = (r, m, o, x = 0, y = 0) => part(E, ico(r, 1), m, x, y, o, 1, 1, 0.45);
      E.rotation.order = 'YXZ'; E.rotation.set(-0.12, s * 0.98, 0);
      disc(0.148, dark, 0.02); disc(0.128, iris, 0.04); disc(0.072, dark, 0.075); disc(0.028, white, 0.105, -s * 0.02, 0.035);
    }
    const frost = (k) => blend([rgb(0x5ab4ec), rgb(0x9ce0ff), rgb(0xeafaff)], k);
    for (const [x, k, a] of [[-0.13, 0.8, 0.42], [0.13, 0.8, -0.42], [0, 1, 0]]) part(h, skin([[0.3, 0.14, 0.03, 0.03], [0.42, 0.1, 0.11, 0.07], [0.42 + 0.26 * k, -0.02, 0.09, 0.06], [0.42 + 0.44 * k, -0.22 * k, 0.055, 0.04], [0.42 + 0.54 * k, -0.5 * k, 0.004, 0.004]], frost, 6), iceGlow, x, 0, 0).rotation.z = a;   // (her crest, rooted in her crown)
    // wings: an inner and an outer half each, the arm along the front and the feathers back from it
    this.wings = [-1, 1].map((s) => {
      const w = grp(b, s * 0.7, 1.55, 0.25), o = grp(w, s * 1.75, 0, 0), up = () => moss;
      const arm = (g, rings) => part(g, skin(rings, up, 8, 2).rotateY(s * Math.PI / 2), plume);
      arm(w, [[0, -0.2, 0.03, 0.03], [0, -0.14, 0.2, 0.12], [0, 0.05, 0.28, 0.16], [0, 0.5, 0.26, 0.12], [0, 1.1, 0.2, 0.09], [0, 1.8, 0.15, 0.07], [0, 1.86, 0.02, 0.02]]);
      arm(o, [[0, -0.12, 0.02, 0.02], [0, -0.04, 0.16, 0.1], [0, 0.6, 0.12, 0.08], [0, 1.2, 0.06, 0.05], [0, 1.32, 0.01, 0.01]]);
      const a = feathers(), q = feathers();
      for (let i = 0; i < 7; i++) a.add(1.12 + i * 0.045, 0.46, [moss, moss, sand], [s * (0.06 + i * 0.285), -0.03, -0.02], -s * i * 0.015, s * 0.16, -0.28);
      for (let i = 0; i < 6; i++) a.add(0.66, 0.44, [deep, moss], [s * (0.1 + i * 0.31), 0.1, 0.06], -s * i * 0.015, s * 0.12, -0.24);
      for (let i = 0; i < 8; i++) q.add([1.4, 1.48, 1.56, 1.64, 1.68, 1.6, 1.44, 1.2][i], 0.4 - i * 0.015, [moss, sand, ice], [s * (-0.02 + i * 0.172), -0.02, -0.02], -s * (0.04 + i * 0.165), s * 0.16, -0.22);
      for (let i = 0; i < 5; i++) q.add(0.6 - i * 0.04, 0.38, [deep, moss], [s * (0.02 + i * 0.24), 0.07, 0.04], -s * (0.05 + i * 0.17), s * 0.12, -0.2);
      part(w, a.geo(), plume); part(o, q.geo(), plume);
      w.rotation.order = o.rotation.order = 'YXZ';
      return { w, o, s };
    });
    this.tailG = grp(b, 0, 1.24, -1.45);
    const fan = feathers();
    for (const i of [-3, 3, -2, 2, -1, 1, 0]) fan.add(1.75 - Math.abs(i) * 0.13, 0.44, [moss, sand, ice], [i * 0.08, -Math.abs(i) * 0.035, 0], -i * 0.15, -Math.sign(i) * 0.1);
    part(this.tailG, fan.geo(), plume);
    this.legs = [-1, 1].map((s) => {
      const L = grp(b, s * 0.42, 0.55, 0.1);
      part(L, skin([[0.25, -0.04, 0.16, 0.16], [0.08, -0.01, 0.3, 0.3], [-0.14, 0.02, 0.22, 0.22], [-0.28, 0.04, 0.11, 0.11], [-0.3, 0.04, 0.02, 0.02]], () => moss, 10, 2), plume);
      part(L, cyl(0.075, 0.085, 0.36, 6), beakM, 0, -0.38, 0.04);
      for (const a of [-0.6, 0, 0.6, Math.PI]) { const t = grp(L, 0, -0.5, 0.04); t.rotation.y = a; part(t, skin([[0.06, -0.05, 0.05, 0.05], [0.04, 0.02, 0.08, 0.07], [0, 0.22, 0.06, 0.06], [-0.01, 0.34, 0.05, 0.05]], no, 6), beakM); part(t, skin([[0, 0.3, 0.05, 0.05], [0.01, 0.4, 0.035, 0.035], [-0.05, 0.5, 0.004, 0.004]], no, 5), dark); }
      return L;
    });
    // the Windkeepers' ring on her leg
    this.band = part(this.legs[1], new THREE.TorusGeometry(0.2, 0.07, 5, 10), gold, 0, -0.35, 0.04); this.band.rotation.x = Math.PI / 2;
    if (this.world?.glow) { this.bandGlow = this.world.glow(0xffd060, 2.2); this.legs[1].add(this.bandGlow); this.bandGlow.position.set(0, -0.35, 0.04); this.bandGlow.material.opacity = 0; }
  }

  bandAt() { return this.band.getWorldPosition(V(0, 0, 0)); }
  // (while she hangs tired at the rim, the ring's in reach of the claw)
  grapples() { return this.state === 'reel' ? [{ p: this.bandAt(), r: 1.0, yank: () => this.onPound(this.pos.clone(), 99) }] : []; }

  pose(dt, t) {
    const S = this.state, ground = ['downed', 'calm', 'idle', 'die', 'dead'].includes(S);
    this.fold = damp(this.fold, S === 'calm' || S === 'dead' || S === 'die' || (S === 'idle' && this.lift < 0.5) ? 1 : 0, 4, dt);
    const sp = S === 'gust' ? 17 : S === 'dive' ? 3 : S === 'reel' ? 9 : S === 'rise' ? 15 : ground ? 2 : 6.5, amp = S === 'gust' ? 0.75 : S === 'dive' ? 0.1 : ground ? 0.12 : 0.5;
    this.wp = (this.wp || 0) + sp * dt;
    const f = this.fold, down = S === 'downed';
    for (const { w, o, s } of this.wings) {
      const a = Math.sin(this.wp) * amp;
      // (folded: swept back along her flank and rolled to lie on it, the feathers drawn in)
      w.rotation.set((S === 'gust' ? -0.5 : 0) + f * 0.8, s * (f * 1.46 + (S === 'dive' ? 0.5 : 0)), s * (a + (down ? -0.12 : 0.18)) * (1 - f * 0.9));
      o.rotation.set(0, s * (f * 0.12 + (S === 'dive' ? 0.4 : 0)), s * (Math.sin(this.wp - 0.8) * amp * 0.9 + (down ? -0.1 : 0)) * (1 - f * 0.9));
      w.position.set(s * (0.7 + f * 0.17), 1.55 - f * 0.26, 0.25 + f * 0.42); w.scale.set(1 - f * 0.28, 1, 1 - f * 0.45);
    }
    this.pitch = damp(this.pitch, S === 'gust' ? -0.55 : S === 'dive' ? 0.35 : S === 'aim' ? -0.3 : 0, 6, dt);
    this.roll = damp(this.roll, S === 'circle' ? -0.3 : down ? Math.sin(t * 3) * 0.06 + 0.16 : 0, 4, dt);
    this.body.rotation.set(this.pitch, 0, this.roll);
    this.body.position.y = down || f > 0.5 ? -0.25 : 0;
    const nod = S === 'calm' || S === 'dead' ? 0.35 + Math.sin(t * 1.5) * 0.08 : down ? 0.7 + Math.sin(t * 5) * 0.12 : S === 'reel' ? 0.3 + Math.sin(t * 7) * 0.12 : 0;
    this.neck.rotation.set(nod * 0.5 - this.pitch * 0.6, Math.sin(t * 0.9) * (ground && !down ? 0.3 : 0.08), 0); this.head.rotation.x = nod * 0.6 - this.pitch * 0.4;
    const cry = (S === 'aim' || S === 'rise' || this.cry > 0) ? 0.6 : S === 'reel' || down ? 0.2 + Math.sin(t * 7) * 0.12 : 0.04;
    this.cry = Math.max(0, (this.cry || 0) - dt);
    this.jaw.rotation.x = cry; this.beak.rotation.x = -cry * 0.4;
    for (const L of this.legs) L.rotation.x = ground ? 0 : S === 'reel' ? 0.3 : S === 'dive' ? -0.7 : 0.9;
    this.tailG.rotation.x = Math.sin(t * 2) * 0.1 + (S === 'gust' ? 0.5 : 0);
    if (this.bandGlow) this.bandGlow.material.opacity = S === 'reel' ? 0.75 + Math.sin(t * 12) * 0.25 : 0;
  }

  // off the rock the way the wind blows (a fall is main.js's to catch)
  shove(player, from, k, dt) {
    for (const p of this.everyone(player)) {
      if (p.coop || p.dead) continue;
      const dx = p.pos.x - from.x, dz = p.pos.z - from.z, d = Math.hypot(dx, dz) || 1, b = p.blocking ? 0.25 : 1;
      p.pos.x += dx / d * k * b * dt; p.pos.z += dz / d * k * b * dt;
    }
  }

  tick(dt, player, t) {
    const P = this.pos, C = this.A.c, E = this.A.y, pa = Math.atan2(player.pos.x - C.x, player.pos.z - C.z);
    const to = Math.atan2(player.pos.x - P.x, player.pos.z - P.z);
    const fly = (x, y, z, k) => { const ox = P.x, oz = P.z; P.x = damp(P.x, x, k, dt); P.y = damp(P.y, y, k, dt); P.z = damp(P.z, z, k, dt); return Math.hypot(P.x - ox, P.z - oz); };
    const w = this.windows;
    if (['circle', 'gust', 'reel', 'aim', 'rise'].includes(this.state) && Math.floor(t * (this.state === 'gust' ? 3 : 1.4)) !== Math.floor((t - dt) * (this.state === 'gust' ? 3 : 1.4))) this.sfx('wingbeat', { rate: 0.8, vol: 0.7, ref: 14 });
    switch (this.state) {
      case 'circle': {   // round the rock, quills thrown at you
        this.ang += dt * (0.8 + w * 0.12);
        fly(C.x + Math.sin(this.ang) * 11, E + 4.6 + Math.sin(this.t * 1.6) * 0.5, C.z + Math.cos(this.ang) * 11, 2.4);
        this.turn(this.ang + Math.PI / 2, 5, dt);
        if (this.t > 1.1 + this.shots * (1.4 - w * 0.15) && this.shots < 3 + w) {
          this.shots++; this.cry = 0.3;
          const n = w ? 5 : 3, from = P.clone().add(V(0, 1.2, 0));
          for (let i = 0; i < n; i++) { const dv = player.pos.clone().add(V(0, 0.6, 0)).sub(from).normalize().applyAxisAngle(V(0, 1, 0), (i - (n - 1) / 2) * 0.16); this.proj.fire(from, dv.multiplyScalar(15), { color: 0xd8f6ff, grav: 0, dmg: 1, owner: this.e, r: 0.35 }); }
          this.sfx('arrow', { rate: 0.7 }); this.sfx('swing', { rate: 1.3 });
        }
        if (this.t > 4.6 - w * 0.4) { this.shots = 0; this.go(this.next++ % 2 ? 'aim' : 'gust'); this.ga = pa + Math.PI; this.blowN = 0; if (this.state === 'aim') { this.sfx('pegasuscall', { rate: 0.6, vol: 1.2, ref: 16 }); this.hooks.hint?.('dive'); } else this.hooks.hint?.('gust'); }
        break;
      }
      case 'aim':
        fly(C.x + Math.sin(this.ga) * 11, E + 4.4, C.z + Math.cos(this.ga) * 11, 3.4); this.turn(to, 7, dt);
        if (this.t > 1.2) {
          this.d0 = P.clone(); this.d1 = player.pos.clone().setY(E + 0.5); const q = V(this.d1.x - this.d0.x, 0, this.d1.z - this.d0.z).normalize();
          this.d2 = this.d1.clone().addScaledVector(q, 13).setY(E + 4.5); this.dT = Math.max(0.45, this.d0.distanceTo(this.d1) / 18); this.yaw = Math.atan2(q.x, q.z); this.dn = (this.dn || 0);
          this.go('dive'); this.sfx('whoosh', { rate: 0.6, vol: 1.3, ref: 14 });
        }
        break;
      case 'dive': {   // down, across, and up the other side. Roll clear, or meet it with the shield: that stops her cold
        const k = this.t / this.dT;
        if (k < 1) P.lerpVectors(this.d0, this.d1, k); else P.lerpVectors(this.d1, this.d2, sm((k - 1) / 1.5));
        if (Math.random() < dt * 30) this.fx.sprite(P.clone().add(V(rnd(-2, 2), 1, rnd(-2, 2))), 0xe8faff, { life: 0.4, size: 0.3 });
        if (!this.done && k > 0.6 && k < 1.5) {
          const r = this.near(player, P.clone().setY(E), 2.0, 1, false, 1.6);
          if (r === 'blocked') { this.done = true; this.sfx('clank', { rate: 0.5 }); this.fx.sparks(P.clone().add(V(0, 1, 0)), 0xffffff, 18, 6); this.hooks.hint?.('blocked'); this.ga = Math.atan2(this.d2.x - C.x, this.d2.z - C.z); this.go('reel'); break; }
          if (r) this.done = true;
        }
        if (k > 2.5) { this.ang = Math.atan2(P.x - C.x, P.z - C.z); this.dn++; if (w > 0 && this.dn % 2) { this.ga = this.ang; this.go('aim'); } else this.go('circle'); }
        break;
      }
      case 'gust': {   // at the far rim, and all that wind at you
        fly(C.x + Math.sin(this.ga) * 8.8, E + 1.7, C.z + Math.cos(this.ga) * 8.8, 3); this.turn(to, 8, dt);
        if (this.t > 1.2 && this.t < 4.0) {
          this.shove(player, P, 4.6 + w * 0.5, dt);
          const dv = player.pos.clone().sub(P).setY(0).normalize();
          for (let i = 0; i < 2; i++) if (Math.random() < dt * 60) this.fx.sprite(P.clone().add(V(rnd(-3, 3), rnd(0, 2.5), rnd(-3, 3))), Math.random() < 0.3 ? 0xd8c890 : 0xe8faff, { v: dv.clone().multiplyScalar(rnd(12, 20)), life: 0.7, size: rnd(0.15, 0.45) });
          if (Math.floor(this.t * 1.5) !== Math.floor((this.t - dt) * 1.5)) this.sfx('gust', { rate: 0.9, vol: 1.1, ref: 14 });
        }
        if (this.t > 4.3) { this.go('reel'); this.hooks.hint?.('reel'); }
        break;
      }
      case 'reel':   // blown out, hanging at the rim: the ring on her leg
        fly(C.x + Math.sin(this.ga) * 9, E + 1.9 + Math.sin(this.t * 3) * 0.25, C.z + Math.cos(this.ga) * 9, 3); this.turn(to, 4, dt);
        if (this.t > 5) { this.ang = this.ga; this.arrows = 0; this.go('circle'); }
        break;
      case 'downed': {
        const q = cl(this.t / 0.5); P.lerpVectors(this.d0, this.d1, q); P.y = E + (this.d0.y - E) * (1 - q) + Math.sin(Math.PI * q) * 0.8;
        if (q >= 1 && !this.done) { this.done = true; P.y = E; this.sfx('slam', { rate: 0.7, vol: 1.2 }); this.fx.dust(P.clone(), 24, 0xc8c0a8); this.fx.shake = Math.max(this.fx.shake, 1.1); }
        if (this.done) this.bump(player, 1.7);
        if (this.t > 5.6) this.shut();
        break;
      }
      case 'rise':
        if (!this.done) { this.done = true; this.sfx('pegasuscall', { rate: 0.5, vol: 1.2, ref: 16 }); this.sfx('gust', { rate: 0.7, vol: 1.2 }); this.fx.ring(P.clone().add(V(0, 0.2, 0)), 0xbff4ff, 5, 0.5); }
        if (this.t < 0.5) this.shove(player, P, 5, dt);
        P.y = damp(P.y, E + 5, 2.5, dt);
        if (this.t > 1.2) { this.ang = Math.atan2(P.x - C.x, P.z - C.z); this.go('circle'); }
        break;
    }
  }
  shut() { this.go('rise'); this.hooks.shut?.(); }
  drag() {   // down onto the rock, between the nest and the rim
    const C = this.A.c, a = Math.atan2(this.pos.x - C.x, this.pos.z - C.z);
    this.d0 = this.pos.clone(); this.d1 = V(C.x + Math.sin(a) * 4.4, this.A.y, C.z + Math.cos(a) * 4.4); this.arrows = 0;
    this.open('downed');
  }

  onHit(move, front, breaker, at) {
    if (!this.fighting) return;
    if (this.state === 'downed') { this.damage(move.dmg, at); return; }
    this.fx.sparks(at, 0xd8f6ff, 8, 4);
    if (this.state === 'reel' && (move.arrow || move.reflected)) { this.sfx('hurt', { rate: 0.6 }); this.e.flash = 0.1; if (++this.arrows >= 3) { this.drag(); return; } }
    if (move.reflected && this.state === 'circle') { this.e.flash = 0.1; this.sfx('snort', { rate: 1.6 }); if (++this.arrows >= 3) { this.arrows = 0; this.ga = Math.atan2(this.pos.x - this.A.c.x, this.pos.z - this.A.c.z); this.go('reel'); this.hooks.hint?.('reel'); } }
  }
  // (k 99: the Chainshot's yank, sent this way so a guest's reaches the game that runs her)
  onPound(p, k = 1) {
    if (!this.fighting) return false;
    if (k === 99) { if (this.state !== 'reel') return false; this.sfx('chain_yank'); this.drag(); return true; }
    if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) > 3.6 || Math.abs(p.y - this.pos.y) > 2) return false;
    if (this.state === 'downed') { this.damage(Math.round(5 * k), this.e.center); return true; }
    return false;
  }
  // beaten, not killed: she sits, and lets you be
  dying(dt, t) {
    if (this.t < 0.1) this.d0 = this.pos.clone();
    this.pos.y = damp(this.pos.y, this.A.y, 6, dt);
    if (this.t > 1.6) this.fallen(this.e.center);
  }
  // at home (after): on the nest's far side, watching over it
  rest(at, yaw) { this.state = 'dead'; this.e.dead = true; this.lift = 0; this.pos.copy(at); this.yaw = yaw; this.fold = 1; this.root.visible = true; }
}

export const KIT = { part, grp, ico, cone, cyl, box, skin, feathers, rgb, blend, textures };   // (for the Gale Mother's own: chick.js)
export const WARDEN_KEYS = ['gloop', 'digsby', 'chill', 'bluster', 'mother'];
export function makeWardens(c) {
  const out = { gloop: new KingGloop(c), digsby: new Digsby(c), chill: new BigChill(c), bluster: new OldBluster(c), mother: new GaleMother(c) };
  return out;
}

// ------------------------------------------------------------------ their scenes
// c: main.js's ctx; b: the boss, placed; at: where the hero stands. Each ends with the fight on
const PIPC = { color: '#9fd8ff', pitch: 1.35 };
const pip = (text, tick, enter) => ({ say: 'PIP', text, ...PIPC, tick, enter });
// a camera round a point: angle off the line from the boss to the hero
function cam(c, b, { r = 6, h = 2, look = 1.4, a = 0.5, drift = 0.06, on = b.pos } = {}) {
  let ot = 0, t = 0, first = true;
  return (dt) => {
    ot += dt; t += dt;
    const y = Math.atan2(c.player.pos.x - b.pos.x, c.player.pos.z - b.pos.z) + a + ot * drift;
    c.shot(V(on.x + Math.sin(y) * r, on.y + h, on.z + Math.cos(y) * r), V(on.x, on.y + b.lift + look, on.z), first ? 1 : dt, first ? 60 : 4);
    first = false;
    b.show(dt, t);
  };
}
// over the boss's shoulder at the hero
const back = (c, b, o = {}) => cam(c, b, { r: 5.4, h: 2.6, look: 1, a: Math.PI - 0.5, on: c.player.pos, ...o });

export const WARDEN_SCENES = {
  gloop(c, b) {
    const face = cam(c, b, { r: 6.4, h: 1.6, look: 1.6, a: 0.45 }), low = cam(c, b, { r: 4.6, h: 0.9, look: 2.1, a: -0.4 });
    return [
      pip('Phew! Something stinks.', back(c, b, { a: 0 }), () => { b.root.visible = false; }),
      pip('No, really. It\'s coming from the floor...', back(c, b, { a: 0.3 })),
      { enter: () => { b.root.visible = true; c.sfx('splat', { rate: 0.5, vol: 1.3 }); c.fx.shake = Math.max(c.fx.shake, 0.6); b.sy = 0.05; b.sx = 2; }, until: (t) => t > 1.6,
        tick: (dt) => { if (Math.random() < dt * 16) c.fx.dust(b.pos.clone().add(V(rnd(-1.5, 1.5), 0.2, rnd(-1.5, 1.5))), 2, 0x6a4a20); face(dt); } },
      { enter: () => { b.jig = 1.5; c.sfx('roar', { rate: 0.8 }); c.hud.banner('KING GLOOP', 'LORD OF THE WALLOW'); }, until: (t) => t > 2.4, tick: low },
      pip('Is that Barkback\'s tusk? He\'s wearing it as a HAT!', low),
      pip('He just moved in while the owner was out. Let\'s move him out!', face),
    ];
  },
  digsby(c, b) {
    let t0 = 0;
    const A = b.A, face = cam(c, b, { r: 6, h: 1.6, look: 1.2, a: 0.5 });
    const round = (dt) => { t0 += dt; b.lift = -1.35; b.pos.set(A.c.x + Math.sin(t0 * 1.1) * 4, A.y, A.c.z + 1 + Math.cos(t0 * 1.1) * 4); b.yaw = t0 * 1.1 + Math.PI / 2; if (Math.random() < dt * 24) c.fx.dust(b.pos.clone(), 2, 0xd8b878); c.shot(A.c.clone().add(V(-5.5, 3.2, -7)), A.c.clone().add(V(0, 0.5, 1)), dt, 4); b.show(dt, t0); };
    return [
      pip('Nice and quiet in here. Too quiet.', round),
      pip('Is that... a fin? In SAND?', round, () => c.sfx('scoop', { rate: 0.6 })),
      { enter: () => { b.pos.copy(A.c).add(V(0, 0, 3)); b.yaw = Math.PI; b.lift = 0; b.pitch = -0.4; c.sfx('roar', { rate: 1.4 }); c.sfx('slam', { rate: 1 }); c.fx.dust(b.pos.clone(), 30, 0xd8b878); c.fx.shake = Math.max(c.fx.shake, 0.9); c.hud.banner('DIGSBY', 'HOLES DUG WHILE YOU WAIT'); }, until: (t) => t > 2.6, tick: (dt) => { b.pitch = damp(b.pitch, 0, 2, dt); face(dt); } },
      pip('So THAT\'s what\'s been eating Saffron\'s tents! Is he wearing a miner\'s hat?', face),
      pip('He comes up right under your feet. When the sand shakes, don\'t be there!', face),
    ];
  },
  chill(c, b) {
    const heap = cam(c, b, { r: 6.5, h: 1.8, look: 1, a: 0.4 }), face = cam(c, b, { r: 6.2, h: 1.4, look: 2.2, a: -0.35 });
    return [
      pip('Just a pile of old rocks. Phew.', (dt) => { b.fall = 1; heap(dt); }),
      pip('...Hero? The rocks are looking at me.', (dt) => { b.fall = 1; if (Math.random() < dt * 8) c.fx.dust(b.pos.clone(), 2, 0xd8f0ff); heap(dt); }, () => c.sfx('crumble', { rate: 1.4, vol: 0.6 })),
      { enter: () => { c.sfx('crumble', { rate: 0.7, vol: 1.2 }); c.fx.shake = Math.max(c.fx.shake, 0.7); }, until: (t) => t > 1.4, tick: (dt, t) => { b.fall = 1 - cl(t / 1.1); face(dt); } },
      { enter: () => { b.fall = 0; c.sfx('roar', { rate: 0.6 }); c.sfx('slam', { rate: 0.6 }); c.fx.shake = Math.max(c.fx.shake, 1); c.hud.banner('BIG CHILL', 'KEEPER OF THE CAIRN'); }, until: (t) => t > 2.4, tick: face },
      pip('It stomps like Frosthorn did. Jump the rings!', face),
      pip('And if it throws something at you, throw it BACK!', face),
    ];
  },
  bluster(c, b) {
    const face = cam(c, b, { r: 5.6, h: 1.8, look: 2, a: 0.4 }), close = cam(c, b, { r: 3.6, h: 2.2, look: 2.5, a: -0.3 });
    const B = (text, tick = close, enter) => ({ say: 'OLD BLUSTER', text, color: '#bff4ff', pitch: 0.62, tick, enter });
    return [
      pip('A suit of armour. Don\'t worry, there\'s nobody in it. I checked.', (dt) => { b.slump = 1; face(dt); }, () => { b.slump = 1; b.popK = 0; }),
      { enter: () => { c.sfx('gust', { rate: 0.6, vol: 1.2 }); c.sfx('clank', { rate: 0.6 }); }, until: (t) => t > 1.8, tick: (dt, t) => { b.slump = 1 - cl(t / 1.4); face(dt); } },
      pip('Nobody\'s in it! And it\'s GETTING UP!', face, () => { b.slump = 0; }),
      { enter: () => { c.hud.banner('OLD BLUSTER', 'LAST GUARD OF THE VAULT'); c.sfx('roar', { rate: 0.9, vol: 0.8 }); }, until: (t) => t > 2.2, tick: close },
      B('WHOOO goes there?'),
      B('Sixty years I\'ve kept this door. Sixty! And not one visitor!'),
      B('They said "stay here, Bluster, we shan\'t be long." Gone by supper, the lot of them.'),
      B('So nobody touches that chain but a Windkeeper. Have at thee! WHOOOSH!', face, () => c.sfx('gust', { rate: 0.8 })),
    ];
  },
  blusterEnd(c, b) {
    const close = cam(c, b, { r: 3.8, h: 1.4, look: 1.1, a: -0.4 }), wide = cam(c, b, { r: 6, h: 2.2, look: 1, a: 0.7 });
    const B = (text, tick = close) => ({ say: 'OLD BLUSTER', text, color: '#bff4ff', pitch: 0.62, tick });
    return [
      B('Oof. Right through me. Everything goes right through me.'),
      B('Hold on. Hold ON. That hum in your boots... that\'s the Gale Charm!', wide),
      B('Why didn\'t you SAY you were a Windkeeper? Sixty years, and I thump the first one through the door.'),
      pip('He\'s really more of a sword person.', wide),
      B('Near enough! Take the chain, my friend. The rings it wants are up in the clouds.'),
      B('And if Herself is home up there, mind your manners. She\'s lost three already.'),
      pip('Lost three what?', wide),
      B('...Is there a draught in here? Do shut the door on your way out.'),
    ];
  },
  mother(c, b) {
    const A = b.A, P = c.player.pos;
    let t0 = 0;
    const sky = (dt) => { t0 += dt; const a = t0 * 1.0 + 2; b.lift = 0; b.pos.set(A.c.x + Math.sin(a) * 13, A.y + 6, A.c.z + Math.cos(a) * 13); b.yaw = a + Math.PI / 2; b.state = 'circle'; b.show(dt, t0); c.shotFree(V(P.x * 0.6 + A.c.x * 0.4, A.y + 2.2, P.z * 0.6 + A.c.z * 0.4).add(V(0, 0, 0.1)), b.pos.clone(), dt, 3); };
    const spot = (() => { const a = Math.atan2(P.x - A.c.x, P.z - A.c.z) + Math.PI; return { p: V(A.c.x + Math.sin(a) * 4.8, A.y, A.c.z + Math.cos(a) * 4.8), yaw: a + Math.PI }; })();
    const face = cam(c, b, { r: 6.5, h: 1.6, look: 2, a: 0.35 }), close = cam(c, b, { r: 4.6, h: 2.2, look: 2.5, a: -0.35 });
    return [
      pip('That\'s the last of them. But the wind\'s still getting up...', sky),
      { enter: () => { c.sfx('pegasuscall', { rate: 0.5, vol: 1.3 }); c.sfx('wind', { vol: 1 }); }, until: (t) => t > 2, tick: sky },
      { enter: () => { b.pos.copy(spot.p); b.yaw = spot.yaw; b.state = 'idle'; b.t = 0; c.sfx('slam', { rate: 0.7, vol: 1.2 }); c.sfx('gust', { rate: 0.7, vol: 1.2 }); c.fx.dust(b.pos.clone(), 26, 0xc8c0a8); c.fx.shake = Math.max(c.fx.shake, 1.2); c.hud.banner('THE GALE MOTHER', "SHE'S BEEN LOOKING EVERYWHERE"); }, until: (t) => t > 2.6, tick: face },
      pip('Moss. Sand. Ice. She\'s all three of them!', close),
      pip('Hero... those shells in the nest. I think that\'s their MUM.', close),
      pip('And she thinks WE took them! We can\'t hurt her. Well, not much. Just tire her out!', face, () => { b.cry = 1.2; c.sfx('pegasuscall', { rate: 0.6, vol: 1.2 }); }),
      { enter: () => { c.sfx('pegasuscall', { rate: 0.5, vol: 1.3 }); c.sfx('gust', { rate: 0.7 }); b.state = 'rise'; }, until: (t) => t > 1.1, tick: (dt, t) => { b.pos.y = A.y + sm(t / 1.1) * 5; face(dt); } },
    ];
  },
  // ---- the dens' three, after: how each of them leaves
  gloopEnd(c, b) {   // what's left of him, hat and all
    const A = b.A, at = b.pos.clone(), see = cam(c, b, { r: 2.05, h: 0.8, look: 0.45, a: 0.5 });
    const side = at.x >= A.c.x ? 1 : -1, to = V(A.c.x + side * (A.hx - 0.4), A.y, at.z + 0.5);
    c.tidy(() => { b.root.scale.setScalar(1); b.sleep(); });
    return [
      { enter: () => { b.state = 'idle'; b.lift = 0; b.root.visible = false; b.sx = 2; b.sy = 0.1; }, until: (t) => t > 1.0, tick: see },
      { enter: () => { b.root.visible = true; b.root.scale.setScalar(0.25); b.yaw = Math.atan2(c.player.pos.x - at.x, c.player.pos.z - at.z); c.sfx('pluck', { rate: 1.6 }); c.sfx('splat', { rate: 1.8, vol: 0.6 }); }, until: (t) => t > 1.4, tick: see },
      pip('He\'s so LITTLE!', see),
      { enter: () => { b.jig = 1.4; c.sfx('roar', { rate: 2.6, vol: 0.45 }); }, until: (t) => t > 1.3, tick: see },
      pip('Yes, Your Majesty. Very scary. Off you pop.', see),
      { until: (t) => t > 2.2, tick: (dt, t) => {
        const u = cl(t / 1.9), hop = Math.abs(Math.sin(u * Math.PI * 5));
        b.pos.lerpVectors(at, to, u); b.lift = hop * 0.35; b.yaw = Math.atan2(to.x - at.x, to.z - at.z);
        if (Math.floor(u * 5) !== Math.floor(cl((t - dt) / 1.9) * 5)) { c.sfx('splat', { rate: 2, vol: 0.4 }); c.fx.dust(b.pos.clone(), 3, 0x6a4a20); }
        if (u >= 1) b.root.visible = false;
        see(dt);
      } },
    ];
  },
  digsbyEnd(c, b) {   // a look round, and down he goes. Most of him
    const A = b.A, at = b.pos.clone(), see = cam(c, b, { r: 3.6, h: 1.5, look: 0.5, a: 0.45, on: at });
    let hat = null;
    c.tidy(() => { hat?.removeFromParent(); b.hat.visible = true; b.sleep(); });
    return [
      { enter: () => { b.state = 'idle'; b.roll = 0; b.pitch = 0; b.lift = -2.4; b.root.visible = true; b.yaw = Math.atan2(c.player.pos.x - at.x, c.player.pos.z - at.z); }, until: (t) => t > 0.9, tick: (dt) => { b.lift = -2.4; peek(dt); b.lift = -2.4; } },
      { enter: () => { c.sfx('scoop', { rate: 0.7 }); c.fx.dust(at.clone(), 14, 0xd8b878); }, until: (t) => t > 1.5, tick: (dt, t) => { b.lift = -2.4 + 1.55 * sm(t / 0.8); if (Math.random() < dt * 14) c.fx.dust(at.clone(), 1, 0xd8b878); peek(dt); } },
      pip('He\'s all right! He\'s just... embarrassed.', (dt) => peek(dt)),
      { enter: () => {
          c.sfx('scoop', { rate: 1.1 }); c.fx.dust(at.clone(), 18, 0xd8b878);
          hat = b.hat.clone(); b.hat.updateWorldMatrix(true, false); hat.position.setFromMatrixPosition(b.hat.matrixWorld); hat.rotation.set(0, b.yaw, 0); b.scene.add(hat); b.hat.visible = false;
        }, until: (t) => t > 1.9, tick: (dt, t) => { b.lift = -0.85 - 2.2 * sm(t / 0.7); const h = hat.position; h.y = A.y + 0.12 + Math.max(0, 1.5 * t - 3.4 * t * t + 0.75); hat.rotation.z = Math.sin(Math.min(t, 1) * 9) * 0.35 * (1 - cl(t)); peek(dt); } },
      pip('He left his hat.', (dt) => peek(dt)),
      pip(c.asked?.('saffron') ? 'Cobb is going to be SO happy.' : 'Somebody\'s going to want that back.', (dt) => peek(dt)),
    ];
    function peek(dt) { const L = b.lift; b.lift = 0; see(dt); b.lift = L; b.sync(0); }   // (the camera keeps still while he comes and goes)
  },
  chillEnd(c, b) {   // a heap of rocks, snoring
    const see = cam(c, b, { r: 4.6, h: 1.8, look: 0.5, a: 0.4 });
    const zz = () => { c.sfx('snort', { rate: 0.42, vol: 0.9 }); for (let i = 0; i < 6; i++) c.fx.sprite(b.pos.clone().add(V(rnd(-0.4, 0.4), 0.9, rnd(-0.4, 0.4))), 0xe8faff, { v: V(rnd(-0.3, 0.3), 0.9 + i * 0.15, 0), life: 1.2, size: 0.18 + i * 0.03 }); };
    let z = 0;
    const heap = (dt) => { b.fall = 1; z += dt; if (z > 2.2) { z = 0; zz(); } see(dt); };
    c.tidy(() => b.sleep());
    return [
      { enter: () => { b.state = 'idle'; b.lift = 0; b.fall = 1; b.root.visible = true; c.sfx('crumble', { rate: 0.8 }); }, until: (t) => t > 1.2, tick: heap },
      { enter: () => { z = 0; zz(); }, until: (t) => t > 1.8, tick: heap },
      pip('Is he... SNORING?', heap),
      pip('All that stomping about. He only wanted a nap!', heap),
    ];
  },
  motherEnd(c, b) {
    const A = b.A;
    const close = cam(c, b, { r: 4.4, h: 1.8, look: 1.6, a: 0.4 }), wide = cam(c, b, { r: 7, h: 2.8, look: 1, a: -0.6 });
    const set = () => { b.state = 'calm'; };
    let f = null, f0 = null;
    c.tidy(() => f?.removeFromParent());
    return [
      { enter: set, until: (t) => t > 1.4, tick: wide },
      pip('Stop! Hero, stop. Look at her.', close, set),
      pip('She isn\'t looking at us. She\'s looking at the nest.', wide),
      { enter: () => { c.sfx('pegasuscall', { rate: 0.8, vol: 0.5 }); b.cry = 0.4; }, until: (t) => t > 1.8, tick: close },
      pip('She\'s been out hunting for them, all this time. Then she comes home, and it\'s US standing in her nest.', close),
      pip('We didn\'t take them, Mum. We followed them home.', close),
      { enter: () => { c.sfx('snort', { rate: 0.7, vol: 0.6 }); c.sfx('magic', { rate: 0.9, vol: 0.7 }); f = c.feather(0.9); f0 = b.pos.clone().add(V(0, 2.2, 0)); f.position.copy(f0); b.scene.add(f); }, until: (t) => t > 3.4,
        tick: (dt, t) => {   // one of her own, down on the wind
          const u = sm(t / 3), p = c.player.pos.clone().add(V(0, 1.5, 0)).lerp(f0, 0.45);
          f.position.lerpVectors(f0, p, u).add(V(Math.sin(t * 3) * 0.7 * (1 - u), Math.sin(u * Math.PI) * 0.8, 0)); f.rotation.set(Math.sin(t * 3) * 0.5, t * 2.2, 0);
          if (Math.random() < dt * 14) c.fx.sprite(f.position.clone(), 0xfff0b0, { v: V(0, -0.3, 0), life: 0.7, size: 0.16 });
          wide(dt);
        } },
      { ...pip('One of her own feathers! That makes four.', wide), enter: () => { c.sfx('sigil'); c.fx.ring(c.player.pos.clone().add(V(0, 1, 0)), 0xffe080, 2.4, 0.5); if (f) f.visible = false; } },
    ];
  },
};
