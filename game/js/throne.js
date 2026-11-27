// The last fight: Lord Gharn on foot in his throne room (his gharn.glb puppet from the horse fight).
//   ward   - a dark sphere: blades and arrows glance off. He casts dark bolts: block one with the
//            shield and it flies back, shattering the ward; or, while he casts (arms up, crown gem
//            blazing), shoot the gem.
//   guard  - ward down, but up comes his spiked shield (gold rings at its heart): every blow glances
//            off. Bite the rings with the Chainshot and it's torn off his arm
//   reel   - shield gone: he staggers, wide open
//   open   - he wades in with cleaver combos; this is when the sword gets through. Then the shield
//            flies back to him and the ward comes up again
//   phase 2 (half health): bolts in threes, he calls dark bugs, a stomp sends a shock ring (jump it)
// He only makes a sound when he attacks or is hurt: a deep grunt.
import * as THREE from 'three';
import { ps1Mat } from './ps1.js';
import { BIOME_MIX } from './enemies.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const wrap = (a) => (Number.isFinite(a) ? a - Math.PI * 2 * Math.round(a / (Math.PI * 2)) : 0);

export class Throne {
  constructor(scene, world, fx, enemies, proj, sfx, rider) {
    Object.assign(this, { scene, world, fx, enemies, proj, sfx, rider });
    this.sfx = (n, o = {}) => sfx(n, o.at || o.flat ? o : { at: this.pos, ref: 8, ...o });   // (his sounds from him)
    this.hpMax = 40;
    this.ward = new THREE.Mesh(new THREE.IcosahedronGeometry(1.7, 1), ps1Mat({ color: 0x8a30ff, emissive: true, transparent: true, additive: true, opacity: 0.35, fog: false, side: THREE.DoubleSide }));
    this.ward.visible = false;
    scene.add(this.ward);
    this.gem = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xff3020, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.gem.scale.setScalar(0.6);
    this.gem.visible = false;
    scene.add(this.gem);
    this.state = 'dormant';
    this.pos = V(0, 0, 0);
    this.yaw = 0;
    this.rings = [];
    this.hooks = {};
    const e = {
      isBoss: true, boss: this, kind: 'gharn', T: { r: 0.9, scale: 1, h: 2.4, biome: 0, goo: 0x9a40ff, heavy: true, name: 'LORD GHARN' },
      pos: this.pos, vel: V(0, 0, 0), vy: 0, yaw: 0, hp: this.hpMax, state: 'dormant', dead: true, flash: 0, guarding: true, mats: rider.mats, root: rider.rig,
    };
    Object.defineProperty(e, 'center', { get: () => this.pos.clone().add(V(0, 1.5, 0)) });
    this.e = e;
  }

  get g() { return this.rider.g; }

  // ---------------------------------------------------------------- the shield
  setShield(o) {
    this.shield = o;
    o.scale.setScalar(0.95);
    o.visible = false;
    this.scene.add(o);
    this.shieldOn = true;
    this.grapple = { p: V(0, 0, 0), r: 0.85, on: () => this.state === 'guard' && this.shieldOn && this.t > 0.5, yank: (pl) => this.yankShield(pl) };
  }

  yankShield(player) {
    this.shieldOn = false;
    const from = this.shield.position.clone(), to = player.pos.clone().lerp(this.pos, 0.35);
    to.y = this.y;
    this.shieldFly = { t: 0, from, to, back: false };
    this.fx.sparks(from, 0xffd870, 18, 7);
    this.go('reel');
    this.g.play('Knockdown', 0.05, 0.6);
    this.hooks.yanked?.();
  }

  shieldReturn() {
    if (this.shieldOn || this.shieldFly?.back) return;
    this.shieldFly = { t: 0, from: this.shield.position.clone(), to: null, back: true };
    this.hooks.shieldBack?.();
  }

  placeShield(dt, t) {
    const s = this.shield;
    if (!s) return;
    s.visible = this.state !== 'dormant' && this.state !== 'dead' && this.rider.rig.visible;
    const f = V(Math.sin(this.yaw), 0, Math.cos(this.yaw)), right = V(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const raised = this.state === 'guard';
    const onArm = this.pos.clone().addScaledVector(f, raised ? 0.8 : 0.15).addScaledVector(right, raised ? 0.18 : -0.6).add(V(0, raised ? 1.3 : 1.1, 0));
    if (this.shieldFly) {
      const F = this.shieldFly;
      F.t += dt;
      if (F.back) {   // dark magic drags it home
        const k = Math.min(1, F.t / 0.7);
        s.position.lerpVectors(F.from, onArm, k * k);
        s.rotation.set(0, this.yaw, 0);
        if (Math.random() < dt * 30) this.fx.sprite(s.position.clone(), 0x9a40ff, { life: 0.4, size: 0.4 });
        if (k >= 1) { this.shieldFly = null; this.shieldOn = true; }
      } else {        // torn away: it tumbles across and clatters flat
        const k = Math.min(1, F.t / 0.55);
        s.position.lerpVectors(F.from, F.to, k);
        s.position.y += Math.sin(k * Math.PI) * 1.6 + (1 - k) * 0.4;
        s.rotation.set(-Math.PI / 2 * k, this.yaw + F.t * 9 * (1 - k), 0);
        if (k >= 1 && !F.landed) { F.landed = true; this.sfx('clank', { at: F.to, rate: 0.6 }); this.fx.dust(F.to.clone(), 8, 0x3a2a40); }
        if (k >= 1) s.position.y = this.y + 0.12;
      }
      return;
    }
    if (!this.shieldOn) return;
    s.position.copy(onArm);
    s.rotation.set(0, this.yaw + (raised ? 0 : -Math.PI / 2), 0);
    this.grapple.p.copy(s.localToWorld(V(0, 0, 0.28)));
    // the rings catch the light now and then
    if (raised && Math.floor(t * 1.4) !== Math.floor((t - dt) * 1.4)) this.fx.sparks(this.grapple.p.clone(), 0xffe080, 5, 2);
  }

  // stand Gharn in front of his throne
  setup(room, throneP, y) {
    this.room = room;
    this.y = y;
    const r = this.rider;
    r.state = 'dormant';   // the horse-fight brain lets go of him
    r.rig.removeFromParent();
    this.scene.add(r.rig);
    r.rig.visible = true;
    r.bowOnBack.visible = false;
    const toC = room.c.clone().sub(throneP).setY(0).normalize();
    this.pos.copy(throneP).addScaledVector(toC, 2.2);
    this.pos.y = y;
    this.yaw = Math.atan2(toC.x, toC.z);
    this.state = 'idle';
    this.g.play('LockIdle', 0.01);
    this.sync();
  }

  startFight() {
    const e = this.e;
    e.dead = false;
    e.hp = this.hpMax;
    this.phase2 = false;
    this.shieldOn = true;
    this.shieldFly = null;
    this.go('ward');
    if (!this.enemies.list.includes(e)) this.enemies.list.push(e);
    this.hooks.hp?.(e.hp, this.hpMax);
  }

  go(s) { this.state = s; this.t = 0; this.done = this.done2 = false; this.e.state = s === 'dying' ? 'dying' : 'boss'; }

  get gemP() {
    const h = this.g.bones.head;
    const p = h ? h.getWorldPosition(V(0, 0, 0)) : this.pos.clone().add(V(0, 1.8, 0));
    return p.add(V(Math.sin(this.yaw) * 0.2, 0.35, Math.cos(this.yaw) * 0.2));
  }

  // ---------------------------------------------------------------- damage
  onHit(move, front, breaker, at) {
    const e = this.e;
    if (['dormant', 'idle', 'dying', 'dead'].includes(this.state)) return;
    if (this.state === 'guard') {   // the shield turns everything
      this.fx.sparks(this.grapple.p.clone(), 0xffffff, 10, 5);
      this.e.flash = 0.03;
      this.hooks.shieldClank?.();
      return;
    }
    if (this.warded) {
      if (move.reflected) { this.breakWard(at); this.damage(3, at); return; }
      this.fx.sparks(at, 0xb050ff, 10, 5);
      this.sfx('clank', { rate: 0.8 });
      this.hooks.clank?.();
      return;
    }
    this.damage(move.dmg, at);
    this.hitsTaken = (this.hitsTaken || 0) + 1;
    if (this.state !== 'reel' && this.hitsTaken % 4 === 0) { this.g.play('Hurt', 0.05); this.flinch = 0.35; }
  }

  // an arrow into the crown gem while he casts breaks the ward
  onArrow(p) {
    if (!this.warded || !this.casting) return false;
    if (p.pos.distanceTo(this.gemP) < 0.7) { this.breakWard(this.gemP); this.sfx('target', { at: this.gemP }); return true; }
    return false;
  }

  breakWard(at) {
    this.warded = false;
    this.ward.visible = false;
    this.casting = false;
    this.fx.shatter(this.pos.clone().add(V(0, 1.2, 0)), [0x8a30ff, 0xffffff, 0x3a1a4a], 30, 8);
    this.fx.ring(this.pos.clone().add(V(0, 1, 0)), 0xb050ff, 4, 0.5);
    this.hooks.broken?.();
    if (this.shieldOn && this.shield) { this.go('guard'); this.g.play('Hurt', 0.05); return; }   // up comes the shield
    this.go('reel');
    this.g.play('Knockdown', 0.05, 0.6);
  }

  damage(n, at) {
    const e = this.e, half = this.hpMax / 2;
    if (!this.halved && e.hp - n <= half) {   // half: his ward snaps back up; break it again
      e.hp = half;
      this.halved = true;
      e.flash = 0.2;
      this.fx.sparks(at, 0x9a40ff, 16, 8);
      this.hooks.hurt?.();
      this.hooks.hp?.(e.hp, this.hpMax);
      this.phase2 = true;
      this.hooks.phase2?.();
      this.go('ward');
      this.warded = true;
      this.ward.visible = true;
      this.casting = false;
      this.casts = 0;
      this.castT = 1.4;
      this.g.play('Taunt', 0.1, 1.2);
      this.shieldReturn();
      this.hooks.recover?.();
      return;
    }
    e.hp -= n;
    e.flash = 0.14;
    this.fx.sparks(at, 0x9a40ff, 12, 7);
    this.fx.sparks(at, 0xffffff, 5, 4);
    this.hooks.hurt?.();
    this.hooks.hp?.(Math.max(0, e.hp), this.hpMax);
    if (!this.phase2 && e.hp <= this.hpMax / 2) { this.phase2 = true; this.hooks.phase2?.(); }
    if (e.hp <= 0) { this.go('dying'); this.warded = false; this.ward.visible = false; this.g.play('Knockdown', 0.05, 0.5); this.hooks.dying?.(); }
  }

  // ---------------------------------------------------------------- brain
  update(dt, player, t) {
    if (this.state === 'dormant') return;
    this.dt = dt;
    this.t += dt;
    const e = this.e;
    e.flash = Math.max(0, e.flash - dt);
    this.flinch = Math.max(0, (this.flinch || 0) - dt);
    const toP = Math.atan2(player.pos.x - this.pos.x, player.pos.z - this.pos.z), d = Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z);
    const fast = this.phase2 ? 1.25 : 1;
    let sp = 0, turn = 6;
    switch (this.state) {
      case 'idle': turn = 2; break;
      case 'ward': {   // ward up, stalking, casting
        if (!this.warded) { this.warded = true; this.ward.visible = true; this.casts = 0; this.castT = 1.2; this.sfx('charge', { rate: 0.6 }); }
        sp = d > 4 ? 1.6 : 0;
        this.castT -= dt;
        if (this.castT <= 0 && !this.casting) { this.casting = true; this.castT2 = 0.85; this.g.play('Taunt', 0.15, 1.3); this.sfx('charge', { rate: 0.8, vol: 0.6 }); }
        if (this.casting) {
          sp = 0;
          this.castT2 -= dt;
          if (this.castT2 <= 0) {
            this.casting = false;
            this.bolt(player);
            this.casts++;
            this.castT = this.phase2 ? 1.3 : 1.8;
            this.g.play('LockIdle', 0.3);
            if (this.phase2 && this.casts === 2) this.summon(player);
            if (this.phase2 && this.casts === 3) { this.go('stomp'); break; }
          }
        }
        break;
      }
      case 'open': {   // ward down: cleaver combos
        sp = d > 2.2 ? 3.6 * fast : 0;
        if (d < 2.8 && !this.swinging && this.t > 0.4) {
          this.swinging = 0.55 / fast;
          this.combo = (this.combo || 0) + 1;
          this.g.play(this.combo % 3 === 0 ? 'Overhead' : 'Slash', 0.06, 1.2 * fast);
          this.sfx('gob_grunt');
          this.sfx('swing', { rate: 0.6, vol: 1.2 });
          this.struck = false;
        }
        if (this.swinging) {
          sp = 0.8;
          this.swinging -= dt;
          if (!this.struck && this.swinging < 0.3 / fast) {
            this.struck = true;
            const heavy = this.combo % 3 === 0;
            if (d < 3.0 && Math.abs(wrap(toP - this.yaw)) < 1.1) player.hurt(heavy ? 2 : 1, this.pos, heavy);
          }
          if (this.swinging <= 0) { this.swinging = 0; this.g.play(sp > 0.5 ? 'Run' : 'LockIdle', 0.2); }
        } else this.g.play(sp > 0.5 ? 'Run' : 'LockIdle', 0.2);
        if (this.t > 7 || this.hitsTaken >= 6) { this.hitsTaken = 0; this.go('ward'); this.g.play('LockIdle', 0.2); this.shieldReturn(); }
        break;
      }
      case 'guard': {   // shield up, pressing in; a bash if you crowd him
        turn = 7;
        if (this.t < 0.5) { sp = 0; break; }
        if (!this.done) { this.done = true; this.g.play('ShieldHold', 0.15); this.hooks.guard?.(); }
        sp = d > 2.3 ? 1.9 * fast : 0;
        this.bashT = (this.bashT ?? 1.4) - dt;
        if (d < 2.4 && this.bashT <= 0) {
          this.bashT = 1.6 / fast;
          this.sfx('gob_grunt');
          this.sfx('shield', { rate: 0.6 });
          this.fx.dust(this.pos.clone(), 6, 0x3a2a40);
          if (Math.abs(wrap(toP - this.yaw)) < 1.2) player.hurt(1, this.pos, true);
        }
        if (this.t > 14) { this.go('ward'); this.g.play('LockIdle', 0.2); }   // he gives up waiting and casts again
        break;
      }
      case 'reel':
        turn = 0;
        if (this.t > 3.0) { this.go('open'); this.g.play('LockIdle', 0.3); this.combo = 0; }
        break;
      case 'stomp':   // phase 2: hops and slams; a ring of force rolls out across the floor
        if (!this.done && this.t > 0.5) { this.done = true; this.hop = 0.55; this.g.play('Overhead', 0.05, 1.4); this.sfx('gob_grunt', { rate: 0.9 }); }
        if (this.hop > 0) { this.hop -= dt; if (this.hop <= 0) { this.rings.push({ c: this.pos.clone(), r: 1, hit: false }); this.fx.ring(this.pos.clone(), 0xb050ff, 6, 0.6); this.fx.dust(this.pos.clone(), 14, 0x3a2a40); this.hooks.slam?.(); } }
        if (this.t > 1.6) { this.casts = 0; this.go('ward'); }
        break;
      case 'dying':
        if (this.shield && this.shieldOn) { this.shieldOn = false; this.shieldFly = { t: 0, from: this.shield.position.clone(), to: this.pos.clone().add(V(Math.cos(this.yaw) * 1.2, 0, -Math.sin(this.yaw) * 1.2)), back: false }; this.shieldFly.to.y = this.y; }
        e.flash = (Math.floor(this.t * 14) % 2) ? 1 : 0;
        if (Math.random() < dt * 14) this.fx.sparks(this.pos.clone().add(V(rnd(-0.6, 0.6), rnd(0.5, 1.8), rnd(-0.6, 0.6))), 0x9a40ff, 8, 5);
        if (this.t > 2.4 && !this.done) { this.done = true; e.dead = true; this.enemies.list = this.enemies.list.filter((x) => x !== e); this.go('dead'); this.hooks.defeated?.(); }
        break;
    }
    if (turn && !this.flinch) this.yaw += wrap(toP - this.yaw) * (1 - Math.exp(-dt * turn));
    if (sp && !this.flinch) {
      this.pos.x += Math.sin(this.yaw) * sp * dt;
      this.pos.z += Math.cos(this.yaw) * sp * dt;
    }
    const c = this.room.c;
    this.pos.x = Math.max(c.x - 6.6, Math.min(c.x + 6.6, this.pos.x));
    this.pos.z = Math.max(c.z - 6.6, Math.min(c.z + 6.6, this.pos.z));
    this.world.resolve(this.pos, 0.6, this.pos.y, 1.8);
    this.pos.y = this.y + (this.hop > 0 ? Math.sin(Math.PI * (1 - this.hop / 0.55)) * 1.4 : 0);
    // keep the hero out of him
    const pd = Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z), m = this.warded ? 1.85 : 1.05;
    if (pd < m && pd > 1e-3 && !['dying', 'dead'].includes(this.state)) { player.pos.x = this.pos.x + (player.pos.x - this.pos.x) / pd * m; player.pos.z = this.pos.z + (player.pos.z - this.pos.z) / pd * m; }
    // shock rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const rg = this.rings[i];
      rg.r += dt * 8;
      if (Math.random() < 0.8) { const a = Math.random() * Math.PI * 2; this.fx.sprite(rg.c.clone().add(V(Math.cos(a) * rg.r, 0.3, Math.sin(a) * rg.r)), 0xb050ff, { life: 0.3, size: 0.6 }); }
      for (const h of this.heroes?.(player) || [player]) {   // (each hero on the floor it crosses, once)
        const dd = Math.hypot(h.pos.x - rg.c.x, h.pos.z - rg.c.z);
        if (!(rg.got ||= new Set()).has(h) && Math.abs(dd - rg.r) < 0.6 && h.pos.y - this.y < 0.45) { rg.got.add(h); h.hurt(1, rg.c, false); }
      }
      if (rg.r > 11) this.rings.splice(i, 1);
    }
    e.pos.copy(this.pos);
    e.yaw = this.yaw;
    e.guarding = this.warded || this.state === 'guard';
    this.sync(t);
    this.placeShield(dt, t);
  }

  bolt(player) {
    const from = this.pos.clone().add(V(Math.sin(this.yaw) * 0.7, 2.0, Math.cos(this.yaw) * 0.7));
    const n = this.phase2 ? 3 : 1;
    for (let i = 0; i < n; i++) {
      const dir = player.pos.clone().add(V(0, 0.7, 0)).sub(from).normalize();
      const a = (i - (n - 1) / 2) * 0.25, c = Math.cos(a), s = Math.sin(a);
      const v = V(dir.x * c - dir.z * s, dir.y, dir.x * s + dir.z * c).multiplyScalar(12);
      this.proj.fire(from, v, { color: 0xb050ff, dmg: 2, owner: this.e, r: 0.45, heavy: true, life: 3.5 });
    }
    this.sfx('gob_grunt', { vol: 0.8 });
    this.sfx('fire', { rate: 0.55 });
  }

  summon(player) {
    const c = this.room.c, pool = BIOME_MIX.flat();
    for (let i = 0; i < 2; i++) {
      const a = Math.random() * Math.PI * 2;
      this.enemies.spawn(pool[Math.floor(Math.random() * pool.length)], c.x + Math.cos(a) * 5, c.z + Math.sin(a) * 5, { y: this.y, dark: true });
    }
    this.hooks.summon?.();
  }

  sync(t = 0) {
    const r = this.rider;
    r.rig.position.copy(this.pos);
    r.rig.rotation.y = this.yaw;
    this.g.mixer.update(this.dt || 1 / 60);
    this.ward.position.copy(this.pos).add(V(0, 1.4, 0));
    this.ward.rotation.y += 0.02;
    this.ward.material.uniforms.uOpacity.value = 0.28 + Math.sin(t * 5) * 0.08 + (this.casting ? 0.15 : 0);
    this.gem.visible = this.warded && this.casting;
    if (this.gem.visible) { this.gem.position.copy(this.gemP); this.gem.scale.setScalar(0.5 + Math.sin(t * 20) * 0.15); }
    const f = Math.min(1, this.e.flash * 8);
    for (const m of r.mats) if (m.uniforms?.uFlash) m.uniforms.uFlash.value = f;
  }
}
