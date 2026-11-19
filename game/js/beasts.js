// The three beasts that wake when the sword is drawn, one per land, each with a gimmick:
//  BARKBACK (forest): armoured boar of bark and moss. Hits clank off; make it charge into
//    something solid and its back splits open (heartwood glows).
//  DUNEMAW (dunes): armoured sand-swimmer. Only its fin shows; it breaches under you, lands
//    on its back and the glowing belly is open. Reflected sand balls flip it too.
//  FROSTHORN (snow): shaggy ice-horned brute. The head guards; heavy hits (kicks, charged)
//    crack the horns. Hit its flanks or back. Its stomp sends an ice-spike ring: jump it.
import * as THREE from 'three';
import { ps1Mat } from './ps1.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const wrap = (a) => (Number.isFinite(a) ? a - Math.PI * 2 * Math.round(a / (Math.PI * 2)) : 0);
const GRAV = 22;

function tex(w, h, fn) {
  const d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = fn(x, y), i = (y * w + x) * 4;
    for (let k = 0; k < 4; k++) d[i + k] = Math.max(0, Math.min(255, Math.round((c[k] ?? 1) * 255)));
  }
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}
let seed = 9;
const r0 = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const TX = {
  bark: tex(16, 16, (x, y) => { const s = ((x * 5 + (y >> 1) * 3) % 7) / 7; return r0() < 0.18 ? [0.3, 0.5, 0.18] : [0.32 + s * 0.12, 0.2 + s * 0.08, 0.12]; }),
  plate: tex(16, 16, (x, y) => ((y % 5) === 0 ? [0.5, 0.36, 0.2] : [0.86 - (x % 4) * 0.03, 0.66, 0.4])),
  fur: tex(16, 16, (x, y) => { const s = r0(); return [0.82 + s * 0.12, 0.84 + s * 0.1, 0.9 + s * 0.08]; }),
  ice: tex(8, 8, (x, y) => (((x + y * 3) % 5) === 0 ? [1, 1, 1] : [0.55, 0.9, 1])),
};

function part(parent, geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  parent.add(m);
  return m;
}
const G = {
  ico: (r) => new THREE.IcosahedronGeometry(r, 0), dodec: (r) => new THREE.DodecahedronGeometry(r, 0), octa: (r) => new THREE.OctahedronGeometry(r, 0),
  box: (x, y, z) => new THREE.BoxGeometry(x, y, z), cone: (r, h, s = 5) => new THREE.ConeGeometry(r, h, s), cyl: (a, b, h, s = 6) => new THREE.CylinderGeometry(a, b, h, s),
};

export const BEASTS = [
  { kind: 'boar', name: 'BARKBACK', sub: 'Make it ram something', hp: 30, r: 1.7, h: 2.6, goo: 0xffb040, biome: 0, roar: 0.75 },
  { kind: 'maw', name: 'DUNEMAW', sub: 'Hit the belly when it breaches', hp: 30, r: 1.7, h: 2.2, goo: 0xffc070, biome: 1, roar: 0.6 },
  { kind: 'yak', name: 'FROSTHORN', sub: 'Crack its horns. Jump the spikes', hp: 34, r: 1.9, h: 3.0, goo: 0x9feaff, biome: 2, roar: 0.55 },
];

export class Beast {
  constructor(k, scene, world, fx, enemies, proj, sfx) {
    const D = BEASTS[k];
    Object.assign(this, { D, k, kind: D.kind, scene, world, fx, enemies, proj, sfx });
    const s = world.shrines[k];
    this.home = V(s.x, s.y, s.z);
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.root.visible = false;
    scene.add(this.root);
    this.mats = [];
    this.hpMax = D.hp;
    this[{ boar: 'buildBoar', maw: 'buildMaw', yak: 'buildYak' }[D.kind]]();
    const e = {
      isBoss: true, boss: this, kind: 'beast', T: { r: D.r, scale: 1, h: D.h, biome: D.biome, goo: D.goo, heavy: true, name: D.name },
      pos: this.home.clone().add(V(0, 0, 6)), vel: V(0, 0, 0), vy: 0, yaw: 0, hp: this.hpMax, state: 'dormant', dead: true, flash: 0, guarding: true,
      mats: this.mats, root: this.root,
    };
    Object.defineProperty(e, 'center', { get: () => this.e.pos.clone().add(V(0, this.D.h * 0.55 + this.bodyY(), 0)) });
    this.e = e;
    this.state = 'dormant';
    this.t = 0;
    this.gait = 0;
    this.hooks = {};
    this.horns = [6, 6];
    this.spikes = [];
  }

  bodyY() { return this.kind === 'maw' && this.state === 'under' ? -1.5 : 0; }

  M(o) { const m = ps1Mat(o); this.mats.push(m); return m; }

  // ---------------------------------------------------------------- builds
  buildBoar() {
    const bark = this.M({ map: TX.bark }), dark = this.M({ color: 0x1a120a }), tusk = this.M({ color: 0xeee2c4 });
    const moss = this.M({ color: 0x4a8a2a }), cap = this.M({ color: 0xd8382a }), white = this.M({ color: 0xf0e8d8 });
    this.eyeMat = this.M({ color: 0xffb020, emissive: true });
    this.coreMat = this.M({ color: 0xff8a20, emissive: true });
    const b = this.body;
    part(b, G.dodec(1), bark, 0, 1.55, 0, 1.25, 1.0, 1.75);
    part(b, G.ico(0.9), bark, 0, 1.9, -0.4, 1.2, 0.8, 1.3);
    part(b, G.ico(0.7), moss, 0, 2.35, -0.3, 1.1, 0.35, 1.4);
    for (const [x, z] of [[-0.4, -0.6], [0.35, 0.1], [0.05, -1.1]]) { part(b, G.cyl(0.05, 0.07, 0.25, 5), white, x, 2.55, z); part(b, G.cone(0.2, 0.18, 6), cap, x, 2.7, z); }
    // heartwood: shows when the bark splits
    this.core = part(b, G.box(0.5, 0.25, 1.4), this.coreMat, 0, 2.38, -0.2);
    this.core.visible = false;
    this.head = new THREE.Group();
    this.head.position.set(0, 1.5, 1.55);
    b.add(this.head);
    part(this.head, G.dodec(0.62), bark, 0, 0.05, 0.1, 1.1, 0.9, 1.15);
    part(this.head, G.cyl(0.36, 0.42, 0.55, 7), bark, 0, -0.12, 0.75).rotation.x = Math.PI / 2;
    part(this.head, G.cyl(0.32, 0.32, 0.06, 7), dark, 0, -0.12, 1.03).rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) {
      part(this.head, G.octa(0.08), this.eyeMat, s * 0.36, 0.28, 0.45);
      const t = part(this.head, G.cone(0.13, 1.1, 5), tusk, s * 0.38, -0.25, 0.95);
      t.rotation.set(-1.0, 0, -s * 0.35);
      const ear = part(this.head, G.cone(0.16, 0.4, 4), bark, s * 0.45, 0.5, -0.2);
      ear.rotation.z = -s * 0.7;
    }
    this.legs = [];
    for (const s of [-1, 1]) for (const z of [-1.0, 0.95]) {
      const p = new THREE.Group();
      p.position.set(s * 0.85, 1.2, z);
      part(p, G.box(0.42, 1.25, 0.42), bark, 0, -0.55, 0);
      part(p, G.box(0.46, 0.18, 0.5), dark, 0, -1.12, 0.04);
      b.add(p);
      this.legs.push(p);
    }
  }

  buildMaw() {
    const plate = this.M({ map: TX.plate }), dark = this.M({ color: 0x2a1a0e }), tooth = this.M({ color: 0xfaf0dc });
    this.eyeMat = this.M({ color: 0x40ff60, emissive: true });
    this.coreMat = this.M({ color: 0xffd080, emissive: true });
    const b = this.body;
    this.bands = [];
    for (let i = 0; i < 5; i++) {
      const z = 1.0 - i * 0.6, s = 1 - Math.abs(i - 1.5) * 0.12;
      this.bands.push(part(b, G.cyl(0.95 * s, 1.0 * s, 0.62, 8), plate, 0, 1.1, z));
      this.bands[i].rotation.x = Math.PI / 2;
    }
    this.belly = part(b, G.box(1.1, 0.2, 2.6), this.coreMat, 0, 0.18, -0.2);
    this.fin = part(b, G.cone(0.5, 1.4, 4), plate, 0, 2.35, 0.1, 0.35, 1, 1.4);
    this.head = new THREE.Group();
    this.head.position.set(0, 1.15, 1.45);
    b.add(this.head);
    part(this.head, G.box(1.3, 0.55, 1.1), plate, 0, 0.28, 0.4);
    this.jaw = new THREE.Group();
    this.jaw.position.set(0, -0.05, -0.05);
    this.head.add(this.jaw);
    part(this.jaw, G.box(1.25, 0.32, 1.15), plate, 0, -0.15, 0.45);
    for (let i = 0; i < 5; i++) {
      part(this.head, G.cone(0.08, 0.26, 4), tooth, -0.48 + i * 0.24, -0.06, 0.92).rotation.x = Math.PI;
      part(this.jaw, G.cone(0.08, 0.24, 4), tooth, -0.48 + i * 0.24, 0.08, 0.96);
    }
    for (const s of [-1, 1]) part(this.head, G.octa(0.09), this.eyeMat, s * 0.52, 0.52, 0.55);
    this.tail = new THREE.Group();
    this.tail.position.set(0, 1.05, -1.7);
    b.add(this.tail);
    part(this.tail, G.cyl(0.3, 0.45, 1.4, 6), plate, 0, 0, -0.6).rotation.x = Math.PI / 2;
    part(this.tail, G.dodec(0.42), dark, 0, 0, -1.4);
    for (const s of [-1, 1]) part(this.tail, G.cone(0.1, 0.4, 4), tooth, s * 0.38, 0, -1.4).rotation.z = -s * Math.PI / 2;
    this.legs = [];
    for (const s of [-1, 1]) for (const z of [0.7, -0.9]) {
      const p = new THREE.Group();
      p.position.set(s * 0.9, 0.7, z);
      part(p, G.box(0.35, 0.7, 0.45), dark, s * 0.15, -0.3, 0).rotation.z = s * 0.4;
      b.add(p);
      this.legs.push(p);
    }
  }

  buildYak() {
    const fur = this.M({ map: TX.fur }), dark = this.M({ color: 0x2a2a3a }), hoof = this.M({ color: 0x1a1a22 });
    this.iceMat = this.M({ map: TX.ice, emissive: true });
    this.eyeMat = this.M({ color: 0x9feaff, emissive: true });
    this.coreMat = this.iceMat;
    const b = this.body;
    part(b, G.ico(1.2), fur, 0, 2.1, -0.2, 1.35, 1.1, 1.6);
    part(b, G.ico(1.0), fur, 0, 2.55, 0.6, 1.3, 1.0, 1.0);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; part(b, G.cone(0.28, 0.9, 4), fur, Math.cos(a) * 1.35, 1.25, Math.sin(a) * 1.6 - 0.2).rotation.x = Math.PI; }
    this.armor = [-1, 1].map((s) => { const a = part(b, G.box(0.9, 0.5, 1.2), this.iceMat, s * 1.0, 2.9, 0.55); a.rotation.z = -s * 0.5; return a; });
    this.head = new THREE.Group();
    this.head.position.set(0, 1.85, 1.75);
    b.add(this.head);
    part(this.head, G.box(0.85, 0.75, 0.9), dark, 0, 0, 0.25);
    part(this.head, G.ico(0.5), fur, 0, 0.35, -0.05, 1.5, 0.9, 1.1);
    for (const s of [-1, 1]) part(this.head, G.octa(0.08), this.eyeMat, s * 0.3, 0.12, 0.7);
    this.hornMesh = [-1, 1].map((s) => {
      const h = new THREE.Group();
      h.position.set(s * 0.45, 0.35, 0.1);
      this.head.add(h);
      const a = part(h, G.octa(0.3), this.iceMat, s * 0.35, 0.1, 0, 2.2, 0.8, 0.8);
      const c = part(h, G.octa(0.22), this.iceMat, s * 0.9, 0.45, 0.25, 0.8, 2.0, 0.8);
      c.rotation.z = -s * 0.5;
      return h;
    });
    this.legs = [];
    for (const s of [-1, 1]) for (const z of [-1.2, 1.1]) {
      const p = new THREE.Group();
      p.position.set(s * 0.95, 1.3, z);
      part(p, G.box(0.55, 1.35, 0.55), fur, 0, -0.55, 0);
      part(p, G.box(0.5, 0.25, 0.55), hoof, 0, -1.2, 0.03);
      b.add(p);
      this.legs.push(p);
    }
  }

  // ---------------------------------------------------------------- flow
  wake() {
    const e = this.e;
    this.root.visible = true;
    e.pos.copy(this.home).add(V(0, 0, 0));
    e.pos.y = this.world.ground(e.pos.x, e.pos.z, e.pos.y + 3);
    this.state = 'sleep';
  }

  emerge(faceTo) {
    const e = this.e;
    e.yaw = Math.atan2(faceTo.x - e.pos.x, faceTo.z - e.pos.z);
    this.go('intro');
  }

  startFight() {
    const e = this.e;
    e.dead = false;
    e.hp = this.hpMax;
    this.phase2 = false;
    this.go(this.kind === 'maw' ? 'under' : 'chase');
    if (!this.enemies.list.includes(e)) this.enemies.list.push(e);
    this.hooks.hp?.(e.hp, this.hpMax, this);
    // the boar needs something to ram: stumps rise around the shrine
    if (this.kind === 'boar') this.raiseStumps();
  }

  raiseStumps() {
    const mat = this.M({ map: TX.bark });
    this.stumps = [];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3, r = 10.5;
      const x = this.home.x + Math.cos(a) * r, z = this.home.z + Math.sin(a) * r, g = this.world.terrain(x, z);
      const m = part(this.scene, G.cyl(0.9, 1.1, 2.6, 7), mat, x, g - 2.6, z);
      this.stumps.push({ m, y: g + 1.1, solid: this.world.addCyl(x, z, 1.0, g - 1, g + 2.4) });
      this.fx.dust(V(x, g, z), 6, 0x6a5a48);
    }
  }

  go(s) {
    this.state = s;
    this.t = 0;
    this.e.state = s === 'dying' ? 'dying' : 'boss';
    this.struck = this.done1 = false;
  }

  // ---------------------------------------------------------------- damage
  onHit(move, front, breaker, at, nx, nz) {
    const e = this.e, st = this.state;
    if (['dormant', 'sleep', 'intro', 'dying', 'dead'].includes(st)) return;
    let open = false, dmg = move.dmg;
    if (this.kind === 'boar') open = st === 'stunned';
    else if (this.kind === 'maw') { if (st === 'under') return; open = st === 'flipped'; }
    else {
      const hornsUp = this.horns.some((h) => h > 0);
      if (!hornsUp) open = true;
      else if (front) {
        if (breaker) {   // crack a horn
          const i = this.horns[0] > 0 && (this.horns[1] <= 0 || Math.random() < 0.5) ? 0 : 1;
          this.horns[i] -= dmg + 1;
          this.fx.sparks(at, 0x9feaff, 14, 7);
          this.hooks.crack?.();
          if (this.horns[i] <= 0) this.breakHorn(i);
          e.flash = 0.1;
          return;
        }
        this.clank(at);
        return;
      } else open = true;   // flanks and back
    }
    if (!open) {
      if (breaker) { e.vel.x += nx * 3; e.vel.z += nz * 3; }
      this.clank(at);
      return;
    }
    e.hp -= dmg;
    e.flash = 0.14;
    e.vel.x += nx * 1.2; e.vel.z += nz * 1.2;
    this.fx.sparks(at, this.D.goo, 12, 7);
    this.fx.sparks(at, 0xffffff, 5, 4);
    this.hooks.hit?.(this);
    this.hooks.hp?.(Math.max(0, e.hp), this.hpMax, this);
    if (!this.phase2 && e.hp <= this.hpMax / 2) { this.phase2 = true; this.hooks.phase2?.(this); }
    if (e.hp <= 0) this.die();
  }

  clank(at) { this.fx.sparks(at, 0xffffff, 9, 5); this.e.flash = 0.04; this.hooks.clank?.(this); }

  breakHorn(i) {
    const p = this.hornMesh[i].getWorldPosition(V(0, 0, 0));
    this.hornMesh[i].visible = false;
    this.fx.shatter(p, [0x9feaff, 0xffffff, 0x5ab8e8], 26, 7);
    this.fx.ring(p, 0x9feaff, 3, 0.4);
    this.hooks.horn?.(this);
    if (this.horns.every((h) => h <= 0)) { this.armor.forEach((a) => { this.fx.shatter(a.getWorldPosition(V(0, 0, 0)), [0x9feaff, 0xffffff], 14, 5); a.visible = false; }); }
    this.go('stagger');
    this.staggerT = 2.6;
  }

  die() { this.go('dying'); this.e.guarding = false; this.hooks.dying?.(this); }

  // ---------------------------------------------------------------- brain
  update(dt, player, t) {
    const e = this.e, w = this.world;
    if (this.state === 'dormant') return;
    this.t += dt;
    e.flash = Math.max(0, e.flash - dt);
    const dx = player.pos.x - e.pos.x, dz = player.pos.z - e.pos.z, d = Math.hypot(dx, dz);
    const toYaw = Math.atan2(dx, dz), fast = this.phase2 ? 1.25 : 1;
    let turn = 0, want = 0;
    const st = this.state;
    if (st === 'sleep') { this.animate(dt, t); return; }
    if (st === 'intro') { turn = 3; }
    else if (st === 'dying') {
      e.vel.multiplyScalar(0.9);
      e.flash = (Math.floor(this.t * 14) % 2) ? 1 : 0;
      if (Math.random() < dt * 12) this.fx.sparks(e.center.add(V(rnd(-1.2, 1.2), rnd(-0.8, 0.8), rnd(-1.2, 1.2))), Math.random() < 0.5 ? this.D.goo : 0xffffff, 10, 6);
      if (this.t > 2.4 && !this.exploded) {
        this.exploded = true;
        const c = e.center;
        for (let i = 0; i < 3; i++) this.fx.shatter(c.clone().add(V(rnd(-1, 1), rnd(-0.5, 0.5), rnd(-1, 1))), this.colors(), 30, 9);
        this.fx.ring(c, this.D.goo, 7, 0.7);
        this.fx.ring(c, 0xffffff, 4, 0.4);
        this.fx.shake = 1.6;
        this.root.visible = false;
        e.dead = true;
        this.go('dead');
        this.stumps?.forEach((s) => { s.solid.off = true; s.m.visible = false; this.fx.dust(s.m.position.clone(), 6, 0x6a5a48); });
        this.hooks.defeated?.(this, V(e.pos.x, w.ground(e.pos.x, e.pos.z, e.pos.y + 1), e.pos.z));
      }
    } else if (this.kind === 'boar') ({ turn, want } = this.brainBoar(dt, player, d, toYaw, fast));
    else if (this.kind === 'maw') ({ turn, want } = this.brainMaw(dt, player, d, toYaw, fast));
    else ({ turn, want } = this.brainYak(dt, player, d, toYaw, fast));

    if (turn) e.yaw += wrap((this.faceYaw ?? toYaw) - e.yaw) * (1 - Math.exp(-dt * turn));
    this.faceYaw = undefined;
    if (want) {
      const k = 1 - Math.exp(-dt * 6);
      e.vel.x += (Math.sin(e.yaw) * want - e.vel.x) * k;
      e.vel.z += (Math.cos(e.yaw) * want - e.vel.z) * k;
    } else if (!this.airborne && !this.dashing) e.vel.multiplyScalar(Math.exp(-dt * 6));

    if (!['dead', 'sleep'].includes(this.state)) {
      e.pos.x += e.vel.x * dt;
      e.pos.z += e.vel.z * dt;
      const ox = e.pos.x - this.home.x, oz = e.pos.z - this.home.z, r = Math.hypot(ox, oz);
      if (r > 21) { e.pos.x = this.home.x + ox * 21 / r; e.pos.z = this.home.z + oz * 21 / r; if (this.dashing) this.onWall(); }
      if (!this.airborne && this.state !== 'under') {
        const pushed = w.resolve(e.pos, this.D.r * 0.8, e.pos.y, 2.5);
        if (pushed && this.dashing) this.onWall();
      }
      const y0 = e.pos.y;
      e.vy -= GRAV * dt;
      e.pos.y += e.vy * dt;
      const g = this.state === 'under' ? w.terrain(e.pos.x, e.pos.z) : w.ground(e.pos.x, e.pos.z, Math.max(y0, e.pos.y) + (this.airborne ? 2 : 0));
      if (e.pos.y <= g) { e.pos.y = g; const v = e.vy; e.vy = 0; if (this.airborne) { this.airborne = false; this.onLand(v); } }
    }
    // keep the hero out of the body (not while it's underground)
    if (!['dormant', 'dead', 'under', 'sleep'].includes(this.state) && Math.abs(player.pos.y - e.pos.y) < 2.4) {
      const pd = Math.hypot(player.pos.x - e.pos.x, player.pos.z - e.pos.z), m = this.D.r + 0.2;
      if (pd < m && pd > 1e-3) { player.pos.x = e.pos.x + (player.pos.x - e.pos.x) / pd * m; player.pos.z = e.pos.z + (player.pos.z - e.pos.z) / pd * m; }
    }
    this.updateSpikes(dt, player);
    this.animate(dt, t);
  }

  leapTo(p, dur) {
    const e = this.e, dx = p.x - e.pos.x, dz = p.z - e.pos.z, gy = this.world.ground(p.x, p.z, this.world.terrain(p.x, p.z) + 0.5);
    e.vel.set(dx / dur, 0, dz / dur);
    e.vy = (gy - e.pos.y + 0.5 * GRAV * dur * dur) / dur;
    this.airborne = true;
  }

  onWall() {
    if (!this.dashing) return;
    this.dashing = false;
    this.e.vel.multiplyScalar(-0.25);
    const p = this.e.pos.clone().add(V(Math.sin(this.e.yaw) * this.D.r, 1.2, Math.cos(this.e.yaw) * this.D.r));
    this.fx.sparks(p, 0xfff2b0, 18, 8);
    this.fx.dust(p, 10, 0x6a5a48);
    this.hooks.slam?.(p, this);
    if (this.kind === 'boar') { this.go('stunned'); this.hooks.stunned?.(this); }
    else this.go('chase');
  }

  onLand(v) {
    if (this.kind === 'maw' && this.state === 'breach') {
      this.go('flipped');
      this.hooks.slam?.(this.e.pos.clone(), this);
      this.fx.dust(this.e.pos.clone(), 16, 0xd8b878);
      this.hooks.exposed?.(this);
    } else if (this.kind === 'yak' && this.state === 'stomp') {
      this.hooks.slam?.(this.e.pos.clone(), this);
      this.spikeRing();
    }
  }

  brainBoar(dt, player, d, toYaw, fast) {
    const e = this.e;
    let turn = 0, want = 0;
    e.guarding = this.state !== 'stunned';
    switch (this.state) {
      case 'chase':
        turn = 4 * fast; want = 3.2 * fast;
        if (this.t > 1.4) {
          if (d < 4 && Math.random() < 0.5) this.go('swipe');
          else if (this.phase2 && Math.random() < 0.3) this.go('rear');
          else this.go('scrape');
        }
        break;
      case 'scrape':   // pawing the ground: the tell
        turn = 9; want = 0;
        if (Math.random() < dt * 16) this.fx.dust(e.pos.clone().add(V(Math.sin(e.yaw) * 1.4, 0, Math.cos(e.yaw) * 1.4)), 2, 0x6a5a48);
        if (!this.done1) { this.done1 = true; this.hooks.snort?.(this); }
        if (this.t > 0.95 / fast) { this.go('charge'); this.dashing = true; this.hooks.charge?.(this); }
        break;
      case 'charge':
        e.vel.set(Math.sin(e.yaw) * 15 * fast, 0, Math.cos(e.yaw) * 15 * fast);
        if (Math.random() < dt * 20) this.fx.dust(e.pos.clone(), 2, 0x6a5a48);
        if (!this.struck && d < this.D.r + 0.6 && Math.abs(player.pos.y - e.pos.y) < 1.5) { this.struck = true; player.hurt(2, e.pos, true); }
        if (this.t > 1.5) { this.dashing = false; e.vel.multiplyScalar(0.3); this.go(this.phase2 && !this.again ? 'scrape' : 'chase'); this.again = !this.again; }
        break;
      case 'swipe':
        turn = this.t < 0.35 ? 8 : 0;
        if (!this.struck && this.t > 0.42) {
          this.struck = true;
          this.hooks.swing?.(this);
          if (d < 4 && Math.abs(wrap(toYaw - e.yaw)) < 1.2) player.hurt(1, e.pos, false);
        }
        if (this.t > 1.0) this.go('chase');
        break;
      case 'rear':   // stand up and stomp: ring shockwave
        turn = 5;
        if (!this.struck && this.t > 0.8) {
          this.struck = true;
          this.hooks.slam?.(e.pos.clone(), this);
          this.fx.ring(e.pos.clone(), 0xffb040, 6, 0.6);
          if (d < 6 && player.grounded && Math.abs(player.pos.y - e.pos.y) < 1) player.hurt(1, e.pos, true);
        }
        if (this.t > 1.5) this.go('chase');
        break;
      case 'stunned':
        e.vel.multiplyScalar(Math.exp(-dt * 6));
        if (this.t > 3.4) this.go('chase');
        break;
    }
    return { turn, want };
  }

  brainMaw(dt, player, d, toYaw, fast) {
    const e = this.e;
    let turn = 0, want = 0;
    e.guarding = this.state !== 'flipped';
    switch (this.state) {
      case 'under': {   // circling under the sand, fin showing
        const a = Math.atan2(e.pos.x - player.pos.x, e.pos.z - player.pos.z) + dt * 0.9 * fast;
        const tx = player.pos.x + Math.sin(a) * 7, tz = player.pos.z + Math.cos(a) * 7;
        this.faceYaw = Math.atan2(tx - e.pos.x, tz - e.pos.z);
        turn = 6; want = 7.5 * fast;
        if (Math.random() < dt * 22) this.fx.dust(e.pos.clone(), 2, 0xd8b878);
        if (this.phase2 && this.t > 1.5 && !this.done1 && d > 7) { this.done1 = true; this.spitSand(player); }
        if (this.t > (this.phase2 ? 3.2 : 4.2)) { this.go('rumble'); this.mark = player.pos.clone(); }
        break;
      }
      case 'rumble':   // sand quivers under the hero: move!
        want = 0;
        this.mark.lerp(player.pos, 1 - Math.exp(-dt * (this.phase2 ? 2.5 : 1.5)));
        e.pos.x = this.mark.x; e.pos.z = this.mark.z;
        if (Math.random() < dt * 30) this.fx.dust(this.mark.clone().add(V(rnd(-1.5, 1.5), 0, rnd(-1.5, 1.5))), 2, 0xd8b878);
        if (!this.done1) { this.done1 = true; this.hooks.rumble?.(this); }
        if (this.t > 1.0) {
          this.go('breach');
          e.yaw = toYaw + Math.PI;
          e.vy = 13;
          this.airborne = true;
          e.vel.set(Math.sin(e.yaw) * 2, 0, Math.cos(e.yaw) * 2);
          this.fx.ring(e.pos.clone(), 0xd8b878, 4, 0.5);
          this.fx.dust(e.pos.clone(), 20, 0xd8b878);
          this.hooks.breach?.(this);
          if (Math.hypot(player.pos.x - e.pos.x, player.pos.z - e.pos.z) < 2.4 && player.pos.y - e.pos.y < 2) player.hurt(2, e.pos, true);
        }
        break;
      case 'breach':
        break;
      case 'flipped':   // on its back, belly up
        e.vel.multiplyScalar(Math.exp(-dt * 6));
        if (this.t > (this.phase2 ? 2.6 : 3.2)) { this.go('dive'); this.hooks.dive?.(this); }
        break;
      case 'dive':
        if (Math.random() < dt * 30) this.fx.dust(e.pos.clone(), 3, 0xd8b878);
        if (this.t > 0.6) this.go('under');
        break;
    }
    return { turn, want };
  }

  spitSand(player) {
    const from = this.e.pos.clone().add(V(0, 0.4, 0));
    for (let i = 0; i < 3; i++) {
      const tgt = player.pos.clone().add(V(rnd(-1.5, 1.5), 0.5, rnd(-1.5, 1.5)));
      const dd = tgt.clone().sub(from), T = 1.0 + i * 0.15;
      this.proj.fire(from, V(dd.x / T, (dd.y + 0.5 * 9 * T * T) / T, dd.z / T), { color: 0xd8b878, grav: 9, dmg: 1, owner: this.e, r: 0.4 });
    }
    this.hooks.fire?.(this);
  }

  // a reflected sand ball (or any reflected shot) knocks the sand-swimmer up and over
  reflectedHit() {
    if (this.kind === 'maw' && (this.state === 'under' || this.state === 'rumble')) {
      this.go('breach');
      this.e.vy = 9;
      this.airborne = true;
      this.fx.dust(this.e.pos.clone(), 14, 0xd8b878);
      this.hooks.breach?.(this);
      return true;
    }
    return false;
  }

  brainYak(dt, player, d, toYaw, fast) {
    const e = this.e;
    let turn = 0, want = 0;
    e.guarding = this.horns.some((h) => h > 0);
    switch (this.state) {
      case 'chase':
        turn = 3.5 * fast; want = 2.8 * fast;
        if (this.t > 1.6) {
          const r = Math.random();
          if (d > 7 && r < 0.5) this.go('breath');
          else if (r < 0.75) this.go('stomp');
          else this.go('gore');
        }
        break;
      case 'breath':   // frost cone: block it, or get round the side
        turn = this.t < 0.8 ? 5 : 1.2;
        if (this.t > 0.8 && this.t < 2.2) {
          this.breathT = (this.breathT || 0) - dt;
          if (this.breathT <= 0) {
            this.breathT = 0.16 / fast;
            const head = this.head.getWorldPosition(V(0, 0, 0)), a = e.yaw + rnd(-0.35, 0.35);
            this.proj.fire(head, V(Math.sin(a) * 12, -1.2, Math.cos(a) * 12), { color: 0xcff6ff, dmg: 1, owner: e, r: 0.3, life: 1.4 });
          }
          if (Math.random() < dt * 30) this.fx.sprite(this.head.getWorldPosition(V(0, 0, 0)).add(V(Math.sin(e.yaw) * 0.8, 0, Math.cos(e.yaw) * 0.8)), 0xe8faff, { v: V(Math.sin(e.yaw) * 6, rnd(-0.5, 0.5), Math.cos(e.yaw) * 6), life: 0.5, size: 0.6 });
          if (!this.done1) { this.done1 = true; this.hooks.breath?.(this); }
        }
        if (this.t > 2.6) this.go('chase');
        break;
      case 'stomp':   // rears up, slams down, spikes ripple out
        turn = 4;
        if (this.t > 0.7 && !this.airborne && !this.done1) { this.done1 = true; e.vy = 6.5; this.airborne = true; this.hooks.leap?.(this); }
        if (this.done1 && !this.airborne && this.t > 1.6) this.go('chase');
        break;
      case 'gore':
        if (this.t < 0.6) { turn = 9; break; }
        if (!this.dashing && !this.done1) { this.done1 = true; this.dashing = true; this.hooks.charge?.(this); }
        if (this.dashing) {
          e.vel.set(Math.sin(e.yaw) * 12 * fast, 0, Math.cos(e.yaw) * 12 * fast);
          if (!this.struck && d < this.D.r + 0.6) { this.struck = true; player.hurt(2, e.pos, true); }
        }
        if (this.t > 1.7) { this.dashing = false; this.go('chase'); }
        break;
      case 'stagger':
        e.vel.multiplyScalar(Math.exp(-dt * 5));
        if (this.t > this.staggerT) this.go('chase');
        break;
    }
    return { turn, want };
  }

  spikeRing() {
    const c = this.e.pos.clone();
    this.spikes.push({ c, r: 1.5, hit: false, made: 0 });
    this.fx.ring(c, 0x9feaff, 5, 0.5);
  }

  updateSpikes(dt, player) {
    for (let i = this.spikes.length - 1; i >= 0; i--) {
      const s = this.spikes[i];
      s.r += dt * 9;
      // spikes break out of the ground along the ring
      const n = Math.floor(s.r * 2.2);
      while (s.made < n) {
        s.made++;
        const a = Math.random() * Math.PI * 2, p = s.c.clone().add(V(Math.cos(a) * s.r, 0, Math.sin(a) * s.r));
        p.y = this.world.terrain(p.x, p.z);
        this.fx.sprite(p.clone().add(V(0, 0.4, 0)), 0xcff6ff, { v: V(0, 4, 0), life: 0.35, size: 0.7, grav: 10 });
        if (Math.random() < 0.5) this.fx.shatter(p, [0x9feaff, 0xffffff], 3, 3);
      }
      const pd = Math.hypot(player.pos.x - s.c.x, player.pos.z - s.c.z);
      if (!s.hit && Math.abs(pd - s.r) < 0.7 && player.pos.y - this.world.terrain(player.pos.x, player.pos.z) < 0.5) { s.hit = true; player.hurt(1, s.c, false); }
      if (s.r > 12) this.spikes.splice(i, 1);
    }
  }

  colors() { return { boar: [0x5a3a20, 0x4a8a2a, 0xd8382a, 0xeee2c4], maw: [0xd8a868, 0x8a6a40, 0xfaf0dc, 0xffd080], yak: [0xeef2ff, 0x9feaff, 0x2a2a3a, 0xffffff] }[this.kind]; }

  // ---------------------------------------------------------------- animation
  animate(dt, t) {
    const e = this.e, sp = Math.hypot(e.vel.x, e.vel.z), st = this.state;
    this.gait += dt * (2.5 + sp * 1.6);
    this.root.position.copy(e.pos);
    this.root.rotation.y = e.yaw;
    const b = this.body;
    let by = Math.sin(t * 2) * 0.04, rx = 0, rz = Math.sin(this.gait) * 0.03;
    if (this.kind === 'boar') {
      if (st === 'sleep') { by = -0.55; rz = 0.15; rx = 0.05; }
      if (st === 'scrape') { rx = 0.12; by -= 0.1; }
      if (st === 'charge') rx = 0.18;
      if (st === 'rear') { const k = this.t < 0.8 ? Math.min(1, this.t / 0.6) : Math.max(0, 1 - (this.t - 0.8) * 4); rx = -0.7 * k; by += 0.6 * k; }
      if (st === 'stunned') { rz = 0.25 + Math.sin(t * 8) * 0.05; by = -0.4; }
      if (st === 'swipe') this.head.rotation.y = this.t < 0.4 ? -0.6 * (this.t / 0.4) : -0.6 + 1.6 * Math.min(1, (this.t - 0.4) / 0.12);
      else this.head.rotation.y *= Math.exp(-dt * 8);
      this.head.rotation.x = st === 'scrape' ? 0.25 + Math.sin(t * 12) * 0.05 : st === 'intro' ? -0.35 + Math.sin(t * 7) * 0.08 : 0;
      this.core.visible = st === 'stunned' || (st === 'dying');
      this.coreMat.uniforms.uColor.value.setHSL(0.08, 1, 0.5 + Math.sin(t * 12) * 0.15);
    } else if (this.kind === 'maw') {
      const under = st === 'under' || st === 'rumble';
      if (under) by = -1.95 + Math.sin(t * 3) * 0.05;
      if (st === 'dive') by = -2 * Math.min(1, this.t / 0.6);
      if (st === 'breach') rx = -0.9 + Math.min(1.6, this.t * 2.2);
      if (st === 'flipped') { rz = Math.PI * Math.min(1, 0.6 + this.t * 3); by = 2.2 + Math.sin(t * 9) * 0.05; }
      if (st === 'sleep') by = -1.9;
      this.jaw.rotation.x = st === 'breach' ? 0.7 : st === 'intro' ? 0.4 + Math.sin(t * 9) * 0.15 : st === 'flipped' ? 0.3 + Math.sin(t * 6) * 0.2 : 0.05;
      this.tail.rotation.y = Math.sin(this.gait * 1.3) * 0.4;
      this.belly.visible = st === 'flipped' || st === 'dying';
      this.coreMat.uniforms.uColor.value.setHSL(0.11, 1, 0.6 + Math.sin(t * 12) * 0.12);
      this.root.visible = st !== 'dead' && st !== 'dormant';
      this.body.children.forEach((c) => { if (c !== this.fin) c.visible = !(under || st === 'sleep') || c === this.fin; });
      this.fin.visible = true;
    } else {
      if (st === 'sleep') { by = -0.5; rx = 0.08; }
      if (st === 'stomp') { const k = this.t < 0.7 ? this.t / 0.7 : 0; rx = -0.55 * k; by += 0.4 * k; }
      if (st === 'breath') this.head.rotation.x = this.t < 0.8 ? -0.4 * (this.t / 0.8) : 0.15;
      else this.head.rotation.x = st === 'gore' && this.t < 0.6 ? 0.35 : st === 'intro' ? -0.4 + Math.sin(t * 6) * 0.06 : 0;
      if (st === 'stagger') { rz = Math.sin(t * 7) * 0.15; by = -0.3; }
      if (st === 'gore') rx = 0.15;
    }
    b.position.y += (by - b.position.y) * (1 - Math.exp(-dt * 12));
    b.rotation.x += (rx - b.rotation.x) * (1 - Math.exp(-dt * 12));
    b.rotation.z += (rz - b.rotation.z) * (1 - Math.exp(-dt * 12));
    this.legs.forEach((l, i) => {
      const ph = this.gait * 1.5 + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI * 0.5 : 0);
      const amp = Math.min(1, sp / 4) * (this.kind === 'maw' ? 0.8 : 0.55);
      l.rotation.x = Math.sin(ph) * amp + (st === 'scrape' && i === 1 ? Math.sin(t * 16) * 0.6 : 0);
    });
    const f = Math.min(1, e.flash * 8);
    for (const m of this.mats) m.uniforms.uFlash.value = f;
    this.eyeMat.uniforms.uColor.value.set(st === 'stunned' || st === 'flipped' || st === 'stagger' ? 0x502020 : this.phase2 ? 0xff3020 : this.kind === 'boar' ? 0xffb020 : this.kind === 'maw' ? 0x40ff60 : 0x9feaff);
    this.body.scale.setScalar(st === 'dying' ? 1 + this.t * 0.08 : 1);
    this.stumps?.forEach((s) => { if (s.m.position.y < s.y) s.m.position.y = Math.min(s.y, s.m.position.y + dt * 3); });
  }
}
