// The Carapace Thief: guards the sword, steals the hero's shield and wears it.
// Melee bouts (swipe, leaping slam, charge) alternate with waves (perched on the dais:
// projectile volleys + summoned bugs). Frontal light hits clank off the stolen shield.
import * as THREE from 'three';
import { ps1Mat } from './ps1.js';
import { BIOME_MIX } from './enemies.js';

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
const CHITIN = tex(16, 16, (x, y) => { const b = (y + (x >> 2)) % 6; return b < 2 ? [0.32, 0.16, 0.42] : b < 4 ? [0.18, 0.1, 0.26] : [0.45, 0.22, 0.32]; });

function part(parent, geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  parent.add(m);
  return m;
}

export class Boss {
  constructor(scene, world, fx, enemies, proj, sfx) {
    Object.assign(this, { scene, world, fx, enemies, proj, sfx });
    this.hpMax = 35;   // (was 70: halved)
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.root.visible = false;
    scene.add(this.root);
    this.mats = [];
    this.build();
    const e = {
      isBoss: true, boss: this, kind: 'boss', T: { r: 1.6, scale: 1, h: 2.4, biome: 0, goo: 0xb070ff, heavy: true, name: 'CARAPACE THIEF' },
      pos: V(0, 0, -8), vel: V(0, 0, 0), vy: 0, yaw: 0, hp: this.hpMax, state: 'dormant', dead: true, flash: 0, guarding: false,
      mats: this.mats, root: this.root,
    };
    Object.defineProperty(e, 'center', { get: () => this.e.pos.clone().add(V(0, 1.6, 0)) });
    this.e = e;
    this.state = 'dormant';
    this.t = 0;
    this.gait = 0;
    this.hooks = {};
  }

  build() {
    const m = (o) => { const mat = ps1Mat(o); this.mats.push(mat); return mat; };
    const shell = m({ map: CHITIN }), dark = m({ color: 0x140a1c }), bone = m({ color: 0xe8dcc8 });
    this.eyeMat = m({ color: 0xff2a2a, emissive: true });
    const b = this.body;
    {
      part(b, new THREE.DodecahedronGeometry(0.9, 0), shell, 0, 1.55, 0, 1.3, 0.8, 1.5);
      part(b, new THREE.IcosahedronGeometry(0.85, 0), shell, 0, 1.45, -1.3, 1.1, 0.8, 1.6);
      this.head = new THREE.Group();
      this.head.position.set(0, 2.05, 1.1);
      b.add(this.head);
      part(this.head, new THREE.IcosahedronGeometry(0.5, 0), shell, 0, 0, 0, 1, 0.85, 1.1);
      for (const [x, y] of [[-0.2, 0.12], [0.2, 0.12], [-0.12, 0.28], [0.12, 0.28]]) part(this.head, new THREE.OctahedronGeometry(0.08, 0), this.eyeMat, x, y, 0.48);
      for (const s of [-1, 1]) {
        const md = part(this.head, new THREE.ConeGeometry(0.08, 0.5, 4), bone, s * 0.18, -0.25, 0.42);
        md.rotation.set(Math.PI / 2.4, 0, -s * 0.5);
        const sp = part(this.head, new THREE.ConeGeometry(0.1, 0.6, 4), dark, s * 0.25, 0.5, -0.1);
        sp.rotation.z = -s * 0.4;
      }
      part(this.head, new THREE.ConeGeometry(0.1, 0.7, 4), dark, 0, 0.6, -0.15);
    }
    // legs
    this.legs = [];
    for (const s of [-1, 1]) for (const z of [-0.6, 0.15, 0.85]) {
      const pivot = new THREE.Group();
      pivot.position.set(s * 0.95, 1.4, z);
      const seg = part(pivot, new THREE.BoxGeometry(0.14, 1.8, 0.14), dark, s * 0.6, -0.65, 0);
      seg.rotation.z = s * 0.75;
      b.add(pivot);
      this.legs.push(pivot);
    }
    // scythe arms; the left one carries the stolen shield
    this.arms = [];
    for (const s of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(s * 0.75, 1.95, 0.95);
      part(arm, new THREE.BoxGeometry(0.2, 0.2, 1.0), shell, 0, 0, 0.45);
      const fore = new THREE.Group();
      fore.position.set(0, 0, 0.95);
      const blade = part(fore, new THREE.ConeGeometry(0.13, 1.5, 4), bone, 0, -0.65, 0.1);
      blade.rotation.x = Math.PI;
      arm.add(fore);
      b.add(arm);
      this.arms.push({ arm, fore, s });
    }
    this.shieldSocket = new THREE.Object3D();
    this.shieldSocket.position.set(0.25, -0.3, 0.2);
    this.arms[0].fore.add(this.shieldSocket);   // s = -1 side (boss's right as we face it)
  }

  // ---------------------------------------------------------------- cutscene helpers
  emerge(at, faceTo) {
    this.root.visible = true;
    this.e.pos.copy(at);
    this.e.pos.y = this.world.terrain(at.x, at.z) - 3.2;
    this.e.yaw = Math.atan2(faceTo.x - at.x, faceTo.z - at.z);
    this.state = 'emerge';
    this.t = 0;
  }

  leapTo(p, dur = 0.7) {
    const e = this.e, dx = p.x - e.pos.x, dz = p.z - e.pos.z, gy = this.world.ground(p.x, p.z, (p.y || this.world.terrain(p.x, p.z)) + 0.3);
    e.vel.set(dx / dur, 0, dz / dur);
    e.vy = (gy - e.pos.y + 0.5 * GRAV * dur * dur) / dur;
    this.airborne = true;
    this.landAt = gy;
  }

  startFight() {
    const e = this.e;
    e.dead = false;
    e.hp = this.hpMax;
    this.phase2 = false;
    this.attacks = 0;
    this.go('chase');
    if (!this.enemies.list.includes(e)) this.enemies.list.push(e);
    this.hooks.hp?.(e.hp, this.hpMax);
  }

  go(s) {
    this.state = s;
    this.t = 0;
    this.e.state = s === 'dying' ? 'dying' : 'boss';
    this.struck = this.jumped = this.slammed = false;
  }

  // ---------------------------------------------------------------- damage
  onHit(move, front, breaker, at, nx, nz) {
    const e = this.e;
    if (['dormant', 'emerge', 'cine', 'dying', 'dead'].includes(this.state)) return;
    if (this.safeT > 0) { this.fx.sparks(at, 0xffffff, 6, 4); return; }   // just recovered: leaping clear
    // its guard (your own shield) only breaks to a charged attack; any charged hit stuns it a good while (not stacked
    // while it's still reeling)
    const smash = !!move.charged;
    if (smash && this.state !== 'stagger') { this.stagger(3.2); this.fx.sparks(at, 0xfff2b0, 16, 8); }
    if (e.guarding && front && !smash) {
      this.fx.sparks(at, 0xffffff, 9, 5);
      this.hooks.clank?.();
      return;
    }
    this.damage(move.dmg, at, nx, nz);
  }

  damage(n, at, nx = 0, nz = 0) {
    const e = this.e;
    const half = this.hpMax / 2;
    if (!this.halved && e.hp - n <= half) {   // half: it leaps off to call its swarm; beat it again
      e.hp = half;
      this.halved = true;
      e.flash = 0.2;
      this.fx.sparks(at, 0xc070ff, 16, 8);
      this.hooks.hp?.(e.hp, this.hpMax);
      this.phase2 = true;
      this.hooks.phase2?.();
      this.safeT = 2.5;
      this.retreat();
      this.hooks.recover?.();
      return;
    }
    e.hp -= n;
    e.flash = 0.14;
    e.vel.x += nx * 1.2; e.vel.z += nz * 1.2;
    this.fx.sparks(at, 0xc070ff, 10, 6);
    this.hooks.hp?.(Math.max(0, e.hp), this.hpMax);
    if (!this.phase2 && e.hp <= this.hpMax / 2) { this.phase2 = true; this.hooks.phase2?.(); }
    if (e.hp <= 0) this.die();
  }

  allyStun(d) { if (['chase', 'swipe', 'slam', 'charge'].includes(this.state) && !this.airborne) { this.stagger(d); return true; } return false; }
  get reeling() { return this.state === 'stagger'; }
  stagger(d) { this.go('stagger'); this.staggerT = d; this.e.guarding = false; this.hooks.stagger?.(); }

  die() {
    this.go('dying');
    this.e.guarding = false;
    this.hooks.dying?.();
  }

  // ---------------------------------------------------------------- brain
  update(dt, player, t) {
    const e = this.e, w = this.world;
    if (this.state === 'dormant') return;
    this.t += dt;
    this.safeT = Math.max(0, (this.safeT || 0) - dt);
    e.flash = Math.max(0, e.flash - dt);
    const dx = player.pos.x - e.pos.x, dz = player.pos.z - e.pos.z, d = Math.hypot(dx, dz);
    const toYaw = Math.atan2(dx, dz);
    const fast = this.phase2 ? 1.3 : 1;
    let turn = 0, want = 0;
    switch (this.state) {
      case 'emerge':
        e.pos.y = Math.min(w.terrain(e.pos.x, e.pos.z), e.pos.y + dt * 2.6);
        if (Math.random() < dt * 20) this.fx.dust(e.pos.clone().add(V(rnd(-1.5, 1.5), 0, rnd(-1.5, 1.5))), 2, 0x5a4a3a);
        break;
      case 'cine':
        break;
      case 'chase':
        turn = 5 * fast; want = (this.phase2 ? 5.2 : 4.0);
        e.guarding = true;
        if (d < 3.4 || this.t > 2.4) {
          const r = Math.random();
          if (this.attacks >= (this.phase2 ? 5 : 4)) this.retreat();
          else if (d < 3.6 && r < 0.55) this.go('swipe');
          else if (r < 0.8) { this.go('slam'); }
          else this.go('charge');
        }
        break;
      case 'swipe': {
        turn = this.t < 0.45 / fast ? 8 : 0;
        e.guarding = this.t < 0.45 / fast;
        const strike = 0.5 / fast;
        if (!this.struck && this.t > strike) {
          this.struck = true;
          this.hooks.swing?.();
          const ang = Math.abs(wrap(toYaw - e.yaw));
          if (d < 3.4 && ang < 1.3) player.hurt(1, e.pos, false);
        }
        if (this.t > strike + 0.7) this.next();
        break;
      }
      case 'slam':
        turn = 10;
        if (this.t < 0.4 / fast) { e.guarding = true; break; }
        if (!this.jumped) {
          this.jumped = true;
          const tgt = player.pos.clone().addScaledVector(player.hv, 0.4);
          this.leapTo(tgt, 0.75);
          this.hooks.leap?.();
        }
        e.guarding = false;
        if (!this.airborne && !this.slammed) {
          this.slammed = true;
          this.hooks.slam?.(e.pos.clone());
          for (const h of this.heroes?.(player) || [player]) if (Math.hypot(h.pos.x - e.pos.x, h.pos.z - e.pos.z) < 3.8 && Math.abs(h.pos.y - e.pos.y) < 1.5) h.hurt(1, e.pos, true);   // (half a heart, every attack; everyone in reach)
          if (this.phase2) this.ringVolley(8);
        }
        if (this.slammed && this.t > 1.9 / fast) this.next();
        break;
      case 'charge':
        if (this.t < 0.6 / fast) { turn = 10; e.guarding = true; this.chargeDir = toYaw; if (Math.random() < dt * 15) this.fx.dust(e.pos.clone(), 1, 0x6a5a48); break; }
        e.guarding = true;
        e.yaw = this.chargeDir;
        want = 0;
        e.vel.set(Math.sin(e.yaw) * 13 * fast, 0, Math.cos(e.yaw) * 13 * fast);
        if (!this.struck && d < 2.0) { this.struck = true; player.hurt(1, e.pos, true); }
        if (this.t > 0.6 / fast + 1.0) { e.vel.multiplyScalar(0.2); this.next(); }
        break;
      case 'stagger':
        e.guarding = false;
        e.vel.multiplyScalar(Math.exp(-dt * 5));
        if (this.t > this.staggerT) this.go('chase');
        break;
      case 'retreatLeap':
        e.guarding = true;
        if (!this.airborne && this.t > 0.2) this.startWave();
        break;
      case 'wave': {
        turn = 6;
        e.guarding = true;
        this.volleyT -= dt;
        if (this.volleyT <= 0) {
          this.volleyT = this.phase2 ? 1.25 : 1.7;
          if (Math.random() < (this.phase2 ? 0.45 : 0.25)) this.lobVolley(player, this.phase2 ? 6 : 4);
          else this.fanVolley(player, this.phase2 ? 7 : 5);
        }
        const minions = this.minions.filter((m) => !m.dead && m.state !== 'dying').length;
        if ((minions === 0 && this.t > 5) || this.t > 26) {
          this.attacks = 0;
          const a = Math.atan2(player.pos.x, player.pos.z), r = 9;
          this.go('descend');
          this.leapTo(V(Math.sin(a) * r, 0, Math.cos(a) * r), 0.8);
        }
        break;
      }
      case 'descend':
        if (!this.airborne) { this.hooks.slam?.(e.pos.clone()); this.go('chase'); }
        break;
      case 'dying':
        e.vel.multiplyScalar(0.9);
        e.flash = (Math.floor(this.t * 14) % 2) ? 1 : 0;
        if (Math.random() < dt * 12) this.fx.sparks(e.center.add(V(rnd(-1.2, 1.2), rnd(-0.8, 0.8), rnd(-1.2, 1.2))), Math.random() < 0.5 ? 0xc070ff : 0xffffff, 10, 6);
        if (this.t > 2.4 && !this.exploded) {
          this.exploded = true;
          const c = e.center;
          for (let i = 0; i < 3; i++) this.fx.shatter(c.clone().add(V(rnd(-0.8, 0.8), rnd(-0.5, 0.5), rnd(-0.8, 0.8))), [0x5a2a7a, 0x2a1438, 0xe8dcc8, 0xff3a3a], 30, 9);
          this.fx.ring(c, 0xc070ff, 7, 0.7);
          this.fx.ring(c, 0xffffff, 4, 0.4);
          this.fx.splat(c, 0xb070ff, 2.6);
          this.fx.shake = 1.6;
          this.root.visible = false;
          e.dead = true;
          this.go('dead');
          this.hooks.defeated?.(c);
        }
        break;
    }
    if (turn) e.yaw += wrap(toYaw - e.yaw) * (1 - Math.exp(-dt * turn));
    if (want) {
      const k = 1 - Math.exp(-dt * 6);
      e.vel.x += (Math.sin(e.yaw) * want - e.vel.x) * k;
      e.vel.z += (Math.cos(e.yaw) * want - e.vel.z) * k;
    } else if (!this.airborne && this.state !== 'charge') e.vel.multiplyScalar(Math.exp(-dt * 6));

    // physics: arena-bound, stands on things, leaps are ballistic
    if (this.state !== 'emerge' && this.state !== 'dead') {
      e.pos.x += e.vel.x * dt;
      e.pos.z += e.vel.z * dt;
      const r = Math.hypot(e.pos.x, e.pos.z);
      if (r > 22) { e.pos.x *= 22 / r; e.pos.z *= 22 / r; }
      if (!this.airborne && this.state !== 'wave') {
        const pushed = w.resolve(e.pos, 1.3, e.pos.y, 2.5);
        if (pushed && this.state === 'charge') { this.stagger(1.8); this.hooks.slam?.(e.pos.clone()); }
      }
      const y0 = e.pos.y;
      e.vy -= GRAV * dt;
      e.pos.y += e.vy * dt;
      const g = w.ground(e.pos.x, e.pos.z, Math.max(y0, e.pos.y) + (this.airborne ? 2 : 0));
      if (e.pos.y <= g) { e.pos.y = g; e.vy = 0; if (this.airborne) { this.airborne = false; e.vel.multiplyScalar(0.2); } }
    }
    // keep the hero out of the boss
    if (!['dormant', 'dead', 'emerge'].includes(this.state) && Math.abs(player.pos.y - e.pos.y) < 2.2) {
      const pd = Math.hypot(player.pos.x - e.pos.x, player.pos.z - e.pos.z), m = 1.7;
      if (pd < m && pd > 1e-3) { player.pos.x = e.pos.x + (player.pos.x - e.pos.x) / pd * m; player.pos.z = e.pos.z + (player.pos.z - e.pos.z) / pd * m; }
    }
    this.animate(dt, t);
  }

  next() {
    this.attacks++;
    this.struck = this.jumped = this.slammed = false;
    this.go('chase');
  }

  retreat() {
    this.go('retreatLeap');
    this.leapTo(V(0, this.world.daisTop, -2.6), 0.9);   // top step, behind the sword
    this.hooks.leap?.();
  }

  startWave() {
    this.go('wave');
    this.volleyT = 1.2;
    this.minions = [];
    const n = this.phase2 ? 6 : 4, pool = BIOME_MIX.flat();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.5, r = rnd(9, 14);
      this.minions.push(this.enemies.spawn(pool[Math.floor(Math.random() * pool.length)], Math.sin(a) * r, Math.cos(a) * r));
    }
    this.hooks.wave?.();
  }

  muzzle() { return this.e.pos.clone().add(V(Math.sin(this.e.yaw) * 1.2, 2.1, Math.cos(this.e.yaw) * 1.2)); }

  fanVolley(player, n) {
    const from = this.muzzle(), tgt = player.pos.clone().add(V(0, 0.6, 0));
    const d = tgt.clone().sub(from), hd = Math.hypot(d.x, d.z), base = Math.atan2(d.x, d.z), sp = 11;
    for (let i = 0; i < n; i++) {
      const a = base + (i - (n - 1) / 2) * 0.17;
      this.proj.fire(from, V(Math.sin(a) * sp, d.y / (hd / sp), Math.cos(a) * sp), { color: 0xc070ff, dmg: 1, owner: this.e, r: 0.35 });
    }
    this.hooks.fire?.();
  }

  lobVolley(player, n) {
    const from = this.muzzle();
    for (let i = 0; i < n; i++) {
      const tgt = player.pos.clone().add(V(rnd(-3, 3), 0, rnd(-3, 3)));
      const d = tgt.clone().sub(from), hd = Math.hypot(d.x, d.z), T = 1.1 + Math.random() * 0.4;
      this.proj.fire(from, V(d.x / T, (d.y + 0.5 * 9 * T * T) / T, d.z / T), { color: 0xff5ad8, grav: 9, dmg: 1, owner: this.e, r: 0.35 });
    }
    this.hooks.fire?.();
  }

  ringVolley(n) {
    const from = this.e.pos.clone().add(V(0, 0.6, 0));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      this.proj.fire(from, V(Math.sin(a) * 9, 0, Math.cos(a) * 9), { color: 0xc070ff, dmg: 1, owner: this.e, r: 0.35 });
    }
  }

  animate(dt, t) {
    const e = this.e, sp = Math.hypot(e.vel.x, e.vel.z);
    this.gait += dt * (3 + sp * 2.2);
    this.root.position.copy(e.pos);
    this.root.rotation.y = e.yaw;
    const st = this.state;
    this.body.position.y = Math.sin(t * 2) * 0.05 + (st === 'stagger' ? -0.3 : 0) + (st === 'slam' && this.t < 0.4 ? -0.35 : 0);
    this.body.rotation.x = st === 'charge' ? 0.25 : st === 'stagger' ? -0.2 + Math.sin(t * 9) * 0.06 : 0;
    this.body.rotation.z = st === 'stagger' ? Math.sin(t * 7) * 0.12 : Math.sin(this.gait) * 0.03;
    this.legs.forEach((l, i) => {
      const ph = this.gait * 1.4 + (i % 2 ? Math.PI : 0) + i;
      l.rotation.y = Math.sin(ph) * 0.4 * Math.min(1, sp / 3);
      l.rotation.x = Math.max(0, Math.cos(ph)) * 0.3 * Math.min(1, sp / 3) + (this.airborne ? 0.5 : 0);
    });
    for (const a of this.arms) {
      let rx = -0.2, ry = 0;
      if (st === 'swipe') {
        const s = 0.5 / (this.phase2 ? 1.3 : 1);
        if (this.t < s) { rx = -1.4 * (this.t / s); ry = a.s * 0.6 * (this.t / s); }
        else { const k = Math.min(1, (this.t - s) / 0.12); rx = -1.4 + 1.9 * k; ry = a.s * (0.6 - 1.4 * k); }
      } else if (st === 'slam' || st === 'descend' || st === 'retreatLeap') rx = this.airborne ? -1.6 : 0.4;
      else if (st === 'wave') { rx = -0.9 + Math.sin(t * 3 + a.s) * 0.2; ry = a.s * -0.5; }
      else if (st === 'emerge' || st === 'cine') rx = -1.2 + Math.sin(t * 4 + a.s) * 0.2;
      a.arm.rotation.x += (rx - a.arm.rotation.x) * (1 - Math.exp(-dt * 14));
      a.arm.rotation.y += (ry - a.arm.rotation.y) * (1 - Math.exp(-dt * 14));
    }
    this.head.rotation.x = st === 'emerge' || st === 'cine' ? -0.3 + Math.sin(t * 6) * 0.05 : 0;
    const f = Math.min(1, e.flash * 8);
    for (const m of this.mats) m.uniforms.uFlash.value = f;
    this.eyeMat.uniforms.uColor.value.set(st === 'stagger' ? 0x502020 : this.phase2 ? 0xffd040 : 0xff2a2a);
    const sq = st === 'dying' ? 1 + this.t * 0.08 : 1;
    this.body.scale.setScalar(sq);
  }
}
