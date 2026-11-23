// Lord Gharn on his dark horse (gharn.glb, Blender-built). The field fight outside the keep:
//  circle  - gallops round the hero, loosing arrows (block them with the shield: they fly back)
//  charge  - runs the hero down, cleaver swing on the pass (sidestep, roll)
//  thrown  - a reflected arrow, or a heavy hit on the horse, throws him: he's open on foot
//  remount - he runs back to the horse and climbs on
// He only makes a sound (a deep grunt) when he attacks or gets hurt. Hooves follow the ground.
import * as THREE from 'three';
import { puppet, ps1ify } from './puppet.js';
const own = (o) => { o.traverse((m) => { if (m.isMesh) m.material = Array.isArray(m.material) ? m.material.map((x) => x.clone()) : m.material.clone(); }); return o; };   // (a copied prop with its own materials)

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const wrap = (a) => (Number.isFinite(a) ? a - Math.PI * 2 * Math.round(a / (Math.PI * 2)) : 0);
const TAU = Math.PI * 2;
const CLIPS = ['Ride', 'RideWide', 'RideSwing', 'RideShoot', 'RideHurt', 'Taunt', 'Point', 'LockIdle', 'Hurt', 'Knockdown', 'Run', 'IdleRelaxed', 'Slash', 'Overhead', 'Faint'];
const ONCE = ['RideSwing', 'RideShoot', 'RideHurt', 'Taunt', 'Point', 'Hurt', 'Knockdown', 'Slash', 'Overhead', 'Faint'];

export class Rider {
  constructor(scene, world, fx, enemies, proj, sfx, gltf, clips, heroRest, castle) {
    Object.assign(this, { scene, world, fx, enemies, proj, sfx, castle });
    const N = (n) => gltf.scene.getObjectByName(n);
    this.root = new THREE.Group();
    this.root.visible = false;
    scene.add(this.root);
    // horse
    this.horse = N('Horse_root');
    this.horse.removeFromParent();
    this.horse.position.set(0, 0, 0);
    ps1ify(this.horse);
    this.root.add(this.horse);
    const H = (n) => this.horse.getObjectByName('Horse_' + n);
    this.hb = { body: H('Body'), neck: H('Neck'), head: H('Head'), tail: H('Tail'), legs: [0, 1, 2, 3].map((i) => H('Leg' + i)), shins: [0, 1, 2, 3].map((i) => H('Shin' + i)) };
    // Gharn
    const rig = N('Rig_gharn');
    rig.removeFromParent();
    rig.position.set(0, 0, 0);
    this.g = puppet(rig, clips, heroRest, CLIPS, ONCE);
    this.rig = rig;
    // sit his hips on the saddle's seat marker, whatever size he and the horse are
    rig.updateMatrixWorld(true);
    const bone = (n) => this.g.bones[n]?.getWorldPosition(V(0, 0, 0)) || V(0, 1, 0);
    const seat = this.horse.getObjectByName('Horse_Seat')?.position.clone() || V(0, 2.4, 0);
    this.seat = seat.clone().sub(V(0, bone('hips').y - 0.04, 0));
    this.chestY = seat.y + (bone('chest').y - bone('hips').y) + 0.15;
    this.backY = bone('chest').y;
    this.mount();
    // props: his bow (dropped at the end), the arrow model for every arrow in the game
    this.bow = N('Prop_Bow'); this.quiver = N('Prop_Quiver'); this.arrowModel = N('Prop_Arrow');
    for (const o of [this.bow, this.quiver, this.arrowModel]) { o.removeFromParent(); o.position.set(0, 0, 0); ps1ify(o); }
    this.bowOnBack = own(this.bow.clone());   // (its own materials: his hurt flash stays on his bow)
    this.bowOnBack.position.set(0.05, this.backY + 0.05, -0.4);
    this.bowOnBack.rotation.set(0, 0, 0.6);
    rig.add(this.bowOnBack);
    this.bowOnBack.scale.setScalar(1.25);
    { const ch = this.g.bones.chest || this.g.bones.spine; if (ch) { rig.updateMatrixWorld(true); ch.attach(this.bowOnBack); } }   // (on his back, it goes where his body goes: a fall, a lean)
    this.mats = [];
    for (const o of [this.horse, rig]) o.traverse((m) => { if (m.isMesh) (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => { if (!this.mats.includes(x)) this.mats.push(x); }); });
    this.hpMax = 30;
    const e = {
      isBoss: true, boss: this, kind: 'rider', T: { r: 1.3, scale: 1, h: 2.6, biome: 0, goo: 0x9a40ff, heavy: true, name: 'LORD GHARN' },
      pos: V(0, 0, 0), vel: V(0, 0, 0), vy: 0, yaw: 0, hp: this.hpMax, state: 'dormant', dead: true, flash: 0, guarding: true, mats: this.mats, root: this.root,
    };
    Object.defineProperty(e, 'center', { get: () => (this.mounted ? this.hpos.clone().add(V(0, this.chestY, 0)) : this.gpos.clone().add(V(0, 1.35, 0))) });
    this.e = e;
    this.hpos = V(0, 0, 0); this.hyaw = 0; this.hspeed = 0;   // horse
    this.gpos = V(0, 0, 0); this.gyaw = 0; this.gvy = 0;       // Gharn on foot
    this.state = 'dormant';
    this.t = 0;
    this.phase = 0;
    this.feet = [0, 0, 0, 0];
    this.hooks = {};
    this.g.play('RideWide', 0.01);
  }

  // ---------------------------------------------------------------- mounting
  mount() {
    this.hb.body.add(this.rig);
    this.rig.position.copy(this.seat);
    this.rig.rotation.set(0, 0, 0);
    this.mounted = true;
  }

  unmount() {
    this.rig.removeFromParent();
    this.scene.add(this.rig);
    this.mounted = false;
  }

  get arena() { return this.castle.at(0, 36); }

  // ---------------------------------------------------------------- cutscene control
  readyAtGate() {
    this.root.visible = true;
    this.hpos.copy(this.castle.at(0, 19.5));
    this.hyaw = this.castle.yaw;
    this.hspeed = 0;
    this.state = 'gate';
    this.sync();
  }

  rideOut() { this.state = 'rideout'; this.t = 0; }

  startFight() {
    const e = this.e;
    e.dead = false;
    e.hp = this.hpMax;
    this.phase2 = false;
    this.go('circle');
    if (!this.enemies.list.includes(e)) this.enemies.list.push(e);
    this.hooks.hp?.(e.hp, this.hpMax);
  }

  go(s) { this.state = s; this.t = 0; this.done1 = this.done2 = false; this.e.state = s === 'dying' ? 'dying' : 'boss'; }

  // ---------------------------------------------------------------- after the fight
  getUpBeaten() { this.go('beaten'); this.g.play('LockIdle', 0.4); }

  dropBow() {
    this.bowOnBack.visible = false;
    const f = V(Math.sin(this.gyaw), 0, Math.cos(this.gyaw));
    const p = this.gpos.clone().addScaledVector(f, 1.3);
    p.y = this.world.ground(p.x, p.z, p.y + 1) + 0.06;
    this.bow.position.copy(p);
    this.bow.rotation.set(Math.PI / 2, 0, this.gyaw);
    this.quiver.position.copy(p).add(V(f.z * 0.5, 0.05, -f.x * 0.5));
    this.quiver.rotation.set(Math.PI / 2, 0, this.gyaw + 0.8);
    this.scene.add(this.bow, this.quiver);
    this.fx.dust(p.clone(), 6, 0x5a4a40);
    return p;
  }

  flee() { this.go('flee'); this.g.play('Run', 0.2, 1.2); }

  // ---------------------------------------------------------------- damage
  onHit(move, front, breaker, at, nx, nz) {
    const e = this.e;
    if (!['circle', 'charge', 'thrown', 'getup', 'run', 'remount', 'wait'].includes(this.state)) return;
    if (this.mounted) {
      if (move.reflected || move.arrow || (breaker && this.state === 'charge')) {
        const was = this.halved;
        this.damage(move.reflected ? 2 : move.dmg, at);
        if (e.hp > 0 && was === this.halved) this.throwOff(nx, nz);
        return;
      }
      this.fx.sparks(at, 0xffffff, 9, 5);
      this.hooks.clank?.();
      return;
    }
    if (!['thrown', 'getup'].includes(this.state)) { this.fx.sparks(at, 0xffffff, 8, 4); this.hooks.clank?.(); return; }   // only while he's down
    this.damage(move.dmg, at);
    if (e.hp > 0 && this.state === 'thrown') this.g.play('Hurt', 0.05);
  }

  damage(n, at) {
    const e = this.e, half = this.hpMax / 2;
    if (!this.halved && e.hp - n <= half) {   // half: he scrambles back to his horse; throw him again
      e.hp = half;
      this.halved = true;
      e.flash = 0.2;
      this.fx.sparks(at, 0x9a40ff, 16, 8);
      this.hooks.hurt?.();
      this.hooks.hp?.(e.hp, this.hpMax);
      this.phase2 = true;
      this.hooks.phase2?.();
      if (!this.mounted && ['thrown', 'getup'].includes(this.state)) { this.go('run'); this.g.play('Run', 0.15, 1.3); }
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
    if (e.hp <= 0) this.defeat();
  }

  throwOff(nx, nz) {
    // the horse rears, Gharn flies off the side
    this.gpos.copy(this.hpos).add(V(Math.cos(this.hyaw) * 1.6, 0, -Math.sin(this.hyaw) * 1.6));
    this.gpos.y = this.hpos.y + this.seat.y + 0.6;
    this.gvel = V(nx * 3 + Math.cos(this.hyaw) * 2, 0, nz * 3 - Math.sin(this.hyaw) * 2);
    this.gvy = 5;
    this.gyaw = this.hyaw + Math.PI / 2;
    this.unmount();
    this.g.play('Knockdown', 0.05, 0.45);
    this.go('thrown');
    this.rear = 1;
    this.rearK = 1.6;
    this.hooks.rearUp?.();
    this.hooks.thrown?.();
  }

  defeat() {
    this.go('dying');
    this.e.guarding = false;
    this.rear = 1;   // the horse rears, throws its head, and bolts
    this.rearK = 1.7;
    this.boltT = 1.0;
    this.hooks.rearUp?.();
    if (this.mounted) { this.gpos.copy(this.hpos).add(V(1.6, 0, 0)); this.unmount(); this.g.play('Knockdown', 0.05); }
    this.hooks.dying?.();
  }

  // ---------------------------------------------------------------- steering
  // is the way at heading a clear for the horse (at those distances): no wall or prop at its chest, no rock or ledge
  // more than a stride up, no drop
  clearAhead(a, dists = [1.6, 3.2, 4.8]) {
    for (const s of dists) {
      const x = this.hpos.x + Math.sin(a) * s, z = this.hpos.z + Math.cos(a) * s, gy = this.world.ground(x, z, this.hpos.y + 2.5);
      if (gy - this.hpos.y > 0.9 || this.hpos.y - gy > 3) return false;
      if (this.world.pointSolid(V(x, this.hpos.y + 1.0, z)) || this.world.pointSolid(V(x, this.hpos.y + 2.0, z))) return false;
    }
    return true;
  }

  // the heading nearest the one he wants that's clear; boxed in, he wheels round (and circles the other way)
  steer(want) {
    if (this.clearAhead(want)) return want;
    for (const k of [0.35, 0.7, 1.05, 1.4, 1.9, 2.5]) {
      for (const sg of [1, -1]) {
        const a = want + sg * k;
        if (this.clearAhead(a)) { if (k > 1.3 && this.state === 'circle') this.cdirSign = -(this.cdirSign || 1); return a; }
      }
    }
    if (this.state === 'circle') this.cdirSign = -(this.cdirSign || 1);
    return want + Math.PI;
  }

  // ---------------------------------------------------------------- brain
  update(dt, player, t) {
    if (this.state === 'dormant') return;
    this.t += dt;
    const e = this.e, st = this.state;
    e.flash = Math.max(0, e.flash - dt);
    const A = this.arena, fast = this.phase2 ? 1.25 : 1;
    let want = 0, turnTo = null, turn = 4;
    const toP = Math.atan2(player.pos.x - this.hpos.x, player.pos.z - this.hpos.z), dP = Math.hypot(player.pos.x - this.hpos.x, player.pos.z - this.hpos.z);
    switch (st) {
      case 'gate': break;
      case 'rideout': {   // out of the gate and up to the field, then a rear
        const tgt = A;
        const d = Math.hypot(tgt.x - this.hpos.x, tgt.z - this.hpos.z);
        if (d > 3 && this.t < 4) { want = 10; turnTo = Math.atan2(tgt.x - this.hpos.x, tgt.z - this.hpos.z); turn = 6; }
        else if (!this.done1) { this.done1 = true; this.rear = 1; this.hooks.rear?.(); }
        if (this.done1) turnTo = toP;
        break;
      }
      case 'circle': {   // ride round the hero, shooting
        const a = Math.atan2(this.hpos.x - A.x, this.hpos.z - A.z) + 0.55 * (this.cdirSign || 1);   // (round one way; boxed in, the other)
        const r = 12;
        turnTo = Math.atan2(A.x + Math.sin(a) * r - this.hpos.x, A.z + Math.cos(a) * r - this.hpos.z);
        want = 9 * fast;
        this.shootT = (this.shootT ?? 1.2) - dt;
        if (this.shootT <= 0 && !this.shooting) { this.shooting = 0.55; this.g.play('RideShoot', 0.08, 1.5); }
        if (this.shooting) {
          this.shooting -= dt;
          if (this.shooting <= 0) {
            this.shooting = 0;
            this.loose(player);
            this.shootT = this.phase2 ? 1.3 : 1.9;
            this.volleys = (this.volleys || 0) + 1;
          }
        }
        if (this.g.cur && this.g.cur !== this.g.acts.RideWide && !this.g.cur.isRunning()) this.g.play('RideWide', 0.2);
        if (this.volleys >= (this.phase2 ? 4 : 3) && !this.shooting) { this.volleys = 0; this.go('charge'); this.hooks.charge?.(); }
        break;
      }
      case 'charge': {   // line up, then run straight through
        if (this.t < 0.7) { turnTo = toP; turn = 7; want = 4; break; }
        if (!this.done1) { this.done1 = true; this.cdir = this.hyaw; }
        turnTo = this.cdir; want = 15 * fast;
        if (!this.done2 && !this.clearAhead(this.hyaw, [2, 4])) this.t = 9;   // (a rock or a wall ahead: he pulls up)
        if (!this.done2 && dP < 3.4 && Math.abs(wrap(toP - this.hyaw)) < 1.1) {
          this.done2 = true;
          this.g.play('RideSwing', 0.05, 1.4);
          this.hooks.swing?.();
          if (dP < 3.0 && Math.abs(player.pos.y - this.hpos.y) < 2) player.hurt(2, this.hpos, true);
        }
        if (this.t > 2.6) { this.go('circle'); this.g.play('RideWide', 0.25); }
        break;
      }
      case 'thrown': case 'getup': case 'run': case 'remount': case 'wait':
        this.updFoot(dt, player, A);
        want = this.state === 'remount' ? 0 : 0;
        // the horse trots off a little and waits
        if (this.hspeed > 0.5) turnTo = this.hyaw + 0.4;
        break;
      case 'beaten':
        this.gyaw += wrap(Math.atan2(player.pos.x - this.gpos.x, player.pos.z - this.gpos.z) - this.gyaw) * (1 - Math.exp(-dt * 4));
        break;
      case 'flee': {   // back through his gate, the horse after him
        const gate = this.castle.at(0, 19);
        const dx = gate.x - this.gpos.x, dz = gate.z - this.gpos.z, d = Math.hypot(dx, dz);
        this.gyaw += wrap(Math.atan2(dx, dz) - this.gyaw) * (1 - Math.exp(-dt * 8));
        if (d > 1.2) { this.gpos.x += Math.sin(this.gyaw) * 5 * dt; this.gpos.z += Math.cos(this.gyaw) * 5 * dt; this.gpos.y = this.world.ground(this.gpos.x, this.gpos.z, this.gpos.y + 1); }
        else if (this.rig.visible) { this.rig.visible = false; this.fx.sparks(gate.clone().add(V(0, 1, 0)), 0x9a40ff, 12, 4); }
        turnTo = Math.atan2(gate.x - this.hpos.x, gate.z - this.hpos.z); want = 9; turn = 6;
        if (Math.hypot(gate.x - this.hpos.x, gate.z - this.hpos.z) < 2.5 && this.root.visible) { this.root.visible = false; this.fx.dust(gate.clone(), 10, 0x3a3040); }
        if (!this.rig.visible && !this.root.visible) this.go('gone');
        break;
      }
      case 'dying':
        this.updFoot(dt, player, A);
        e.flash = (Math.floor(this.t * 14) % 2) ? 1 : 0;
        if (this.t > 1.6 && !this.done1) { this.done1 = true; this.e.dead = true; this.go('defeated'); this.hooks.defeated?.(); }
        break;
    }
    // beaten: the horse bolts off across the field and is gone
    if (this.boltT !== undefined && this.boltT !== null && !this.horseGone) {
      this.boltT -= dt;
      if (this.boltT <= 0) {
        if (this.boltYaw === undefined) { this.boltYaw = Math.atan2(this.hpos.x - player.pos.x, this.hpos.z - player.pos.z) + 0.4; this.hooks.bolt?.(); }
        turnTo = this.boltYaw; want = 15; turn = 3;
        if (Math.hypot(this.hpos.x - A.x, this.hpos.z - A.z) > 50) { this.root.visible = false; this.horseGone = true; this.boltT = null; }
      } else { turnTo = null; want = 0; }
    }
    if (this.horseGone) { turnTo = null; want = 0; this.hspeed = 0; }
    // horse motion: steered round rocks, trees and the keep (never through them)
    if (turnTo !== null && this.hspeed > 1 && st !== 'charge') turnTo = this.steer(turnTo);
    if (turnTo !== null) this.hyaw += wrap(turnTo - this.hyaw) * (1 - Math.exp(-dt * turn));
    this.hspeed += (want - this.hspeed) * (1 - Math.exp(-dt * (want > this.hspeed ? 2.5 : 4)));
    this.hpos.x += Math.sin(this.hyaw) * this.hspeed * dt;
    this.hpos.z += Math.cos(this.hyaw) * this.hspeed * dt;
    if (['circle', 'charge', 'thrown', 'getup', 'run', 'wait', 'remount'].includes(st)) {
      const ox = this.hpos.x - A.x, oz = this.hpos.z - A.z, r = Math.hypot(ox, oz);
      if (r > 22) { this.hpos.x = A.x + ox * 22 / r; this.hpos.z = A.z + oz * 22 / r; if (st === 'charge') this.t = 9; }
    }
    this.world.resolve(this.hpos, 0.9, this.hpos.y, 2.2);   // (solid things push the horse back out)
    this.hpos.y = this.world.ground(this.hpos.x, this.hpos.z, this.hpos.y + 1.5);
    // keep the hero out from under the horse (unless it's charging him down: that's the hit)
    if (Math.abs(player.pos.y - this.hpos.y) < 2.4 && this.root.visible) {
      const pd = Math.hypot(player.pos.x - this.hpos.x, player.pos.z - this.hpos.z), m = 1.3;
      if (pd < m && pd > 1e-3) { player.pos.x = this.hpos.x + (player.pos.x - this.hpos.x) / pd * m; player.pos.z = this.hpos.z + (player.pos.z - this.hpos.z) / pd * m; }
    }
    e.pos.copy(this.mounted ? this.hpos : this.gpos);
    e.yaw = this.mounted ? this.hyaw : this.gyaw;
    e.T.r = this.mounted ? 1.4 : 0.8;
    e.T.h = this.mounted ? this.chestY + 0.8 : 2.3;
    e.guarding = this.mounted;
    this.animate(dt, t);
  }

  // Gharn on foot: thrown, lies there, gets up, runs back to the horse, climbs on
  updFoot(dt, player, A) {
    const st = this.state;
    if (this.gvy || this.gpos.y > this.world.ground(this.gpos.x, this.gpos.z, this.gpos.y + 1) + 0.01) {
      this.gvy -= 22 * dt;
      this.gpos.addScaledVector(this.gvel || V(), dt);
      this.gpos.y += this.gvy * dt;
      const g = this.world.ground(this.gpos.x, this.gpos.z, this.gpos.y + 1);
      if (this.gpos.y <= g) { this.gpos.y = g; this.gvy = 0; this.gvel?.set(0, 0, 0); this.fx.dust(this.gpos.clone(), 8, 0x5a4a40); this.hooks.land?.(); }
    }
    if (st === 'dying') return;
    if (st === 'thrown' && this.t > (this.phase2 ? 3.0 : 3.6)) { this.go('getup'); this.g.play('LockIdle', 0.3); }
    if (st === 'getup') {
      this.gyaw += wrap(Math.atan2(player.pos.x - this.gpos.x, player.pos.z - this.gpos.z) - this.gyaw) * (1 - Math.exp(-dt * 6));
      const pd = Math.hypot(player.pos.x - this.gpos.x, player.pos.z - this.gpos.z);
      if (pd < 2.4 && !this.done1) { this.done1 = true; this.g.play('Slash', 0.08, 1.2); this.hooks.swing?.(); this.swingT = 0.32; }
      if (this.swingT > 0) { this.swingT -= dt; if (this.swingT <= 0 && pd < 2.6) player.hurt(1, this.gpos, false); }
      if (this.t > 1.4) { this.go('run'); this.g.play('Run', 0.2); }
    }
    if (st === 'run') {
      const dx = this.hpos.x - this.gpos.x, dz = this.hpos.z - this.gpos.z, d = Math.hypot(dx, dz);
      this.gyaw += wrap(Math.atan2(dx, dz) - this.gyaw) * (1 - Math.exp(-dt * 8));
      const sp = 4.5;
      this.gpos.x += Math.sin(this.gyaw) * sp * dt;
      this.gpos.z += Math.cos(this.gyaw) * sp * dt;
      this.gpos.y = this.world.ground(this.gpos.x, this.gpos.z, this.gpos.y + 1);
      if (d < 1.3 || this.t > 5) { this.mount(); this.g.play('RideWide', 0.2); this.go('circle'); this.hooks.remount?.(); }
    }
  }

  loose(player) {
    const from = this.hpos.clone().add(V(Math.sin(this.hyaw) * 0.6, this.chestY + 0.3, Math.cos(this.hyaw) * 0.6));
    const lead = player.pos.clone().addScaledVector(player.hv, 0.35).add(V(0, 0.7, 0));
    const n = this.phase2 ? 3 : 1, sp = 21;
    for (let i = 0; i < n; i++) {
      const d = lead.clone().sub(from), base = Math.atan2(d.x, d.z) + (i - (n - 1) / 2) * 0.16, hd = Math.hypot(d.x, d.z), T = hd / sp;
      this.proj.fire(from, V(Math.sin(base) * sp, (d.y + 0.5 * 4 * T * T) / T, Math.cos(base) * sp), { color: 0xff8a40, grav: 4, dmg: 1, owner: this.e, r: 0.3, arrow: true });
    }
    this.hooks.shoot?.();
  }

  // ---------------------------------------------------------------- animation
  sync() {
    this.root.position.copy(this.hpos);
    this.root.rotation.y = this.hyaw;
    if (!this.mounted) { this.rig.position.copy(this.gpos); this.rig.rotation.y = this.gyaw; }
  }

  animate(dt, t) {
    this.sync();
    const sp = this.hspeed, hb = this.hb;
    // rotary gallop: each leg on its own offset; knees fold as the leg comes forward
    this.phase = (this.phase + dt * Math.max(sp, 0.001) / 3.0) % 1;
    const amp = Math.min(1, sp / 6), off = [0, 0.12, 0.55, 0.68];
    hb.legs.forEach((l, i) => {
      const ph = (this.phase + off[i]) * TAU;
      l.rotation.x = Math.sin(ph) * 0.65 * amp;
      hb.shins[i].rotation.x = Math.max(0, Math.sin(ph + 1.3)) * 1.1 * amp * (i < 2 ? 1 : -0.7);
      // footfall: hoof sound by what's underfoot
      const down = Math.sin(ph) > 0.85;
      if (down && !this.feet[i] && sp > 2) this.hooks.hoof?.(this.world.groundKind(this.hpos.x, this.hpos.z), sp);
      this.feet[i] = down;
    });
    this.rear = Math.max(0, (this.rear || 0) - dt * 0.8);
    if (this.rear <= 0) this.rearK = 1;
    const rr = Math.sin(Math.min(1, this.rear) * Math.PI) * (this.rearK || 1);
    hb.body.position.y = Math.abs(Math.sin(this.phase * TAU)) * 0.12 * amp + rr * 0.7;
    hb.body.position.z = -rr * 0.35;
    hb.body.rotation.x = Math.sin(this.phase * TAU) * 0.05 * amp - rr * 0.55;
    if (rr > 0.2) {   // up on the hind legs, forelegs pawing the air
      hb.legs[0].rotation.x = -0.9 * rr + Math.sin(t * 14) * 0.25 * (rr - 0.2);
      hb.legs[1].rotation.x = -0.9 * rr - Math.sin(t * 14) * 0.25 * (rr - 0.2);
      hb.shins[0].rotation.x = hb.shins[1].rotation.x = 1.2 * Math.min(1.2, rr);
    }
    hb.neck.rotation.x = Math.sin(this.phase * TAU + 0.6) * 0.12 * amp + Math.sin(t * 1.3) * 0.03 - rr * 0.3;
    hb.head.rotation.x = Math.sin(t * 2.1) * 0.05;
    hb.tail.rotation.x = -0.5 * amp + Math.sin(t * 3) * 0.08;
    hb.tail.rotation.z = Math.sin(t * 2.3) * 0.15;
    if (sp > 6 && Math.random() < dt * 12) this.fx.dust(this.hpos.clone(), 1, 0x3a3040);
    // black smoke off the horse; gone, it hangs over the sword's stone (a lingering curse) until something clears it
    const smoke = this.root.visible ? this.hpos : this.state === 'gone' && this.linger?.() ? (this.stoneAt ||= V(0, this.world.ground(0, 0, 40), 0)) : null;
    if (smoke && Math.random() < dt * 4) this.fx.sprite(smoke.clone().add(V(rnd(-0.6, 0.6), 1.2 + rnd(0, 1), rnd(-0.8, 0.8))), 0x2a1838, { v: V(0, 0.8, 0), life: 0.9, size: 0.6, add: false });
    this.g.mixer.update(dt);
    const f = Math.min(1, this.e.flash * 8);
    for (const m of this.mats) if (m.uniforms?.uFlash) m.uniforms.uFlash.value = f;
  }
}
