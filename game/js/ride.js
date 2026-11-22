// The hero's own horse (Ollo sells it): brown and white, from gharn.glb's horse (horse.js), a little smaller.
//   ride     - E / A beside it to climb on, E / A again to hop off. Steer with the stick (camera-relative); it walks,
//              trots, and turns tighter the slower it goes; pull back to rein in
//   kick     - Shift / B: a kick of the heels, a burst to a gallop (three kicks, they come back one by one)
//   jump     - Space / Y: a leap, a long stride on a carrot, landing in a gallop; too slow and it bucks (may throw you)
//   carrots  - spend the last one and it's winded: none come back for 3 s
//   fight    - the sword slashes to the side you face; the bow shoots ahead (aim helps); the hammer pounds beside
//              you and its weight turns the horse a little
// Hit while riding and you're knocked off. The horse waits where you leave it; the item wheel can call it.
// The winged horse (opts.fly): faster, and Space / Y on the ground takes off on two great wing beats; in the air
// hold Space / Y to climb, let go to glide down; it lands where the ground comes up to meet it.
import * as THREE from 'three';
import { HorseModel } from './horse.js';
import { HALF } from './world.js';
import { ps1Mat } from './ps1.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const wrap = (a) => (Number.isFinite(a) ? a - Math.PI * 2 * Math.round(a / (Math.PI * 2)) : 0);
const SCALE = 0.572, TROT = 6.8, GALLOP = 13.5, KICKS = 6;   // (sized to the hero, a tenth up; Gharn's horse is built for Gharn)
const LIFT = { down: 0.42, up: 0.3, gains: [4.2, 5.6] };   // a takeoff: two downstrokes, each a push up (m/s)
const LEAP = { vy: 8.4, grav: 30 };   // a leap: ~1.2 m up, ~0.56 s in the air
const BUCK = { slow: 4, time: 0.95, at: 0.38, toss: 0.25 };   // jump under `slow` m/s: a buck; `toss` the chance it throws you
const WINDED = 3;   // seconds without a carrot coming back after the last one is spent

// value noise for the white patches
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export class Steed {
  // opts: prefix (the model in gharn.glb), wings (extras.glb's wing), trot / gallop speeds, fly
  constructor(scene, world, fx, sfx, src, opts = {}) {
    Object.assign(this, { scene, world, fx, sfx });
    this.o = { prefix: 'Steed', trot: TROT, gallop: GALLOP, fly: false, scale: SCALE, stamina: KICKS, ...opts };
    // the riding horse built for the hero (build_gharn.py steed(): bay, a black muzzle, white mane and socks), or the
    // winged one (steed(..., 'Pegasus', bulk=True): the warhorse's muscle in white)
    const hr = src.getObjectByName(`${this.o.prefix}_root`);
    hr.removeFromParent();
    this.m = new HorseModel(hr, { fx, prefix: this.o.prefix, wings: this.o.wings || null });
    this.m.root.scale.setScalar(this.o.scale);
    this.root = this.m.root;
    this.root.visible = false;
    scene.add(this.root);
    // its shadow: a pill under the whole horse (the rider's own blob hides in the saddle, this one covers both)
    const size = new THREE.Box3().setFromObject(this.root).getSize(V(0, 0, 0));
    const L = Math.max(1.7, size.z * 1.0), Wd = Math.max(0.95, Math.min(L * 0.45, size.x)), r = Wd / 2, h = (L - Wd) / 2;
    const pill = new THREE.Shape();
    pill.absarc(0, h, r, 0, Math.PI, false);
    pill.absarc(0, -h, r, Math.PI, Math.PI * 2, false);
    this.blob = new THREE.Mesh(new THREE.ShapeGeometry(pill, 8).rotateX(-Math.PI / 2), ps1Mat({ color: 0x000000, transparent: true, opacity: 0.45, fog: false }));
    this.blob.material.polygonOffset = true;
    this.blob.material.polygonOffsetFactor = -3;
    this.blob.renderOrder = 3;
    this.blob.visible = false;
    scene.add(this.blob);
    this._qy = new THREE.Quaternion();
    this.seatY = this.m.seat.y * this.o.scale;
    this.pos = V(0, 0, 0); this.yaw = 0; this.speed = 0; this.vy = 0;
    this.kicks = this.o.stamina; this.kickT = 0; this.burst = 0; this.flapT = 0;
    this.owned = false; this.riding = false;
    this.hooks = {};
    this.m.onHoof = (sp) => this.hooks.hoof?.(this.world.groundKind(this.pos.x, this.pos.z), sp);
  }

  place(p, yaw) { this.pos.copy(p); this.pos.y = this.world.ground(p.x, p.z, p.y + 1.5); this.yaw = yaw; this.root.visible = true; this.sync(); }

  // the hips sit on the saddle (rest height of the hero's hips above his feet)
  setHips(h) { this.hipsH = h; }

  near(p) { return this.owned && this.root.visible && !this.riding && Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 2.2 && Math.abs(p.y - this.pos.y) < 1.5; }

  mount(player) {
    this.riding = true;
    this.mountT = 0;
    this.from = player.pos.clone();
    player.state = 'ride';
    player.stateT = 0;
    player.hv.set(0, 0, 0);
    player.vy = 0;
    player.target = null;
    player.aiming = false;
    if (player.armed) player.setArmed(false);
    player.clearLayers(0.1);
    player.layer('Ride', { loop: true, fadeIn: 0.2 });
    this.sfx('snort', { rate: 1.1 });
    this.hooks.mount?.();
  }

  dismount(player, knocked = false) {
    this.riding = false;
    this.speed = knocked ? this.speed * 0.3 : 0;
    const side = V(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    if (!knocked) {
      const p = this.pos.clone().addScaledVector(side, 1.4);
      p.y = this.world.ground(p.x, p.z, this.pos.y + 1.5);
      player.toFree(0.15);
      player.spawn(p, this.yaw);
      player.vy = 3;
      player.grounded = false;
    }
    this.hooks.dismount?.(knocked);
  }

  // what the hero does in the saddle; returns a prompt
  update(dt, t, player, inp, camYaw) {
    if (!this.owned || !this.root.visible) return '';
    const W = this.world;
    if (this.riding && player.state !== 'ride') { this.dismount(player, true); }   // knocked off
    let mx = 0, mz = 0, mag = 0;
    if (this.riding && inp) {
      const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw), rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
      mx = rx * inp.ix + fx * inp.iy; mz = rz * inp.ix + fz * inp.iy;
      mag = Math.min(1, Math.hypot(mx, mz));
      // a kick: a burst to a gallop. Spend the last carrot and it's winded: none come back for WINDED seconds
      const climbing = this.flying && this.liftT > 1.5 && !!inp.jumpHeld && this.kicks > 0;
      this.kickT += dt;
      if (this.winded > 0) { this.winded = Math.max(0, this.winded - dt); this.kickT = 0; }
      else if (!climbing && this.kickT > 1.4 && this.kicks < this.o.stamina) { this.kicks++; this.kickT = 1.1; this.hooks.kick?.(this.kicks); }   // (one every 0.3 s)
      if (climbing) { this.flapT += dt; if (this.flapT > 0.5) { this.flapT = 0; this.spend(); } }
      if (inp.roll) {
        if (this.kicks > 0) { this.spend(); this.burst = 1.6; this.sfx('snort', { rate: 1.3 }); this.sfx('whoosh', { rate: 0.7, vol: 0.6 }); }
        else this.hooks.noKick?.();
      }
      if (inp.jump && this.grounded) {
        if (this.o.fly) { this.flying = true; this.liftT = 0; this.lifted = []; this.grounded = false; this.vy = 1.5; this.sfx('snort', { rate: 1.15 }); }
        else if (this.speed < BUCK.slow) {   // too slow to leap: it bucks, and might throw you
          if (!(this.buckT < BUCK.time)) { this.buckT = 0; this.bucked = false; this.burst = 0; this.sfx('snort', { rate: 0.8, vol: 1.1 }); }
        } else if (this.kicks > 0) {   // a leap: a long stride forward on a carrot, landing in a gallop
          this.spend();
          this.vy = LEAP.vy; this.leapT = 0; this.grounded = false;
          this.speed = Math.max(this.speed, this.o.gallop * 0.9); this.burst = Math.max(this.burst, 1.8);
          this.sfx('jump', { rate: 0.7 }); this.sfx('snort', { rate: 1.3 }); this.sfx('whoosh', { rate: 0.6, vol: 0.6 });
          this.fx.dust(this.pos.clone(), 6);
        } else this.hooks.noKick?.();
      }
      this.climb = !!inp.jumpHeld && (!this.flying || this.liftT < 1.5 || this.kicks > 0);   // (no stamina: a glide)
    }
    this.burst = Math.max(0, this.burst - dt);
    let rear = 0;
    if (this.buckT < BUCK.time) {
      this.buckT += dt; mag = 0;
      rear = Math.sin(Math.min(1, this.buckT / BUCK.time) * Math.PI) * 0.85;
      if (!this.bucked && this.buckT > BUCK.at) { this.bucked = true; this.hooks.buck?.(this.riding && Math.random() < BUCK.toss); }
    }
    // steering: turn toward the stick, tighter when slow; pull back against the way it faces to rein in
    let want = 0;
    if (mag > 0.15) {
      const tgt = Math.atan2(mx, mz), diff = wrap(tgt - this.yaw);
      const rate = this.speed > 9 ? 1.9 : this.speed > 4 ? 2.6 : 3.4;
      if (Math.abs(diff) > 2.4 && this.speed > 2) want = 0;   // reining in
      else { this.yaw += Math.sign(diff) * Math.min(Math.abs(diff), rate * dt); want = (this.burst > 0 || this.flying ? this.o.gallop : this.o.trot) * mag * (Math.abs(diff) > 1.2 ? 0.5 : 1); }
    } else if (this.burst > 0 && this.riding) want = this.o.gallop;
    if (this.flying) want = Math.max(want, 5);   // (wings keep it moving)
    if (!this.riding) want = 0;
    const acc = want > this.speed ? (this.burst > 0 ? 9 : 5) : 7;
    this.speed += (want - this.speed) * (1 - Math.exp(-dt * acc * 0.5));
    // move, keep to walkable ground (no climbing walls, no swimming)
    const F = V(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const step = F.clone().multiplyScalar(this.speed * dt), nx = this.pos.x + step.x, nz = this.pos.z + step.z;
    const g0 = W.ground(this.pos.x, this.pos.z, this.pos.y + 1.2), g1 = W.ground(nx, nz, this.pos.y + 1.2), t1 = W.terrain(nx, nz);
    const edge = HALF - 8, out = Math.abs(nx) > edge || Math.abs(nz) > edge;
    const blocked = out || (this.flying ? g1 - this.pos.y > 0.2 : (g1 - this.pos.y > 0.75 && this.grounded) || t1 < 0.2);
    if (!blocked) { this.pos.x = nx; this.pos.z = nz; } else { this.speed *= 0.3; if (this.speed > 3) this.hooks.bump?.(); }
    W.resolve(this.pos, 0.8, this.pos.y, 1.6);
    let g = W.ground(this.pos.x, this.pos.z, this.pos.y + 1.2);
    let beat = null;
    if (this.flying) {
      // the takeoff: two downstrokes, a push up on each; then climb while jump is held, glide down when it isn't
      this.liftT += dt;
      const P = LIFT.down + LIFT.up;
      if (this.liftT < P * 2) {
        const i = Math.floor(this.liftT / P), tl = this.liftT - i * P;
        beat = tl < LIFT.down ? (tl / LIFT.down) * 0.58 : 0.58 + ((tl - LIFT.down) / LIFT.up) * 0.42;
        if (!this.lifted[i]) { this.lifted[i] = true; this.vy = Math.max(this.vy, 0) + LIFT.gains[i]; this.hooks.gust?.(i, this.pos.clone()); }
        this.vy -= (tl < LIFT.down ? 4 : 14) * dt;
      } else {
        const want = this.climb ? 4.6 : -1.7;
        this.vy += (want - this.vy) * (1 - Math.exp(-dt * 2.5));
      }
      const top = Math.max(W.terrain(this.pos.x, this.pos.z), 0) + 46;   // (a ceiling: it won't climb out of the world)
      if (this.pos.y > top && this.vy > 0) this.vy *= 0.8;
      if (t1 < 0.2 || W.terrain(this.pos.x, this.pos.z) < 0.2) g = Math.max(g, 1.6);   // never down into the water
    } else this.vy -= (this.leapT != null ? LEAP.grav : 22) * dt;
    if (this.leapT != null) this.leapT += dt;
    this.pos.y += this.vy * dt;
    if (this.pos.y <= g) {
      if (this.flying && this.liftT > 0.6) { this.flying = false; this.sfx('land', { rate: 0.6, vol: 1.2 }); this.fx.dust(this.pos.clone(), 12); this.hooks.landed?.(); }
      else if (!this.grounded && this.vy < -4) { this.sfx('land', { rate: 0.7 }); this.fx.dust(this.pos.clone(), this.leapT != null ? 12 : 6); }
      if (!this.flying) this.leapT = null;
      if (!this.flying) { this.pos.y = g; this.vy = 0; this.grounded = true; } else { this.pos.y = g; this.vy = Math.max(this.vy, 0); }
    } else if (this.pos.y > g + 0.05) this.grounded = false;
    void g0;
    this.sync();
    const leap = this.leapT != null ? Math.min(1, Math.max(0.001, 0.5 - this.vy / (2 * LEAP.vy))) : 0;   // (0 takeoff .. 0.5 top .. 1 landing)
    this.m.animate(dt, this.flying ? 0 : this.speed, t, { fly: this.flying ? 1 : 0, beat, flap: this.flying && this.climb ? 1.25 : 1, rear, leap });
    if (this.speed > 9 && Math.random() < dt * 14) this.fx.dust(this.pos.clone().addScaledVector(F, -0.8), 1);
    // the hero in the saddle
    if (this.riding) {
      this.mountT += dt;
      const seat = this.pos.clone().add(V(0, this.seatY - (this.hipsH || 0.95) + 0.06, 0)).addScaledVector(F, 0.05);
      if (this.mountT < 0.35) { const k = this.mountT / 0.35; player.pos.lerpVectors(this.from, seat, k); player.pos.y += Math.sin(k * Math.PI) * 0.6; }
      else player.pos.copy(seat);
      player.facing = this.yaw + (this.lean || 0);
      this.lean = (this.lean || 0) * Math.exp(-dt * 4);
      if (this.flying) return '';
      return this.speed < 1.5 ? (this.o.fly ? 'E / A  GET OFF · SPACE / Y  FLY' : 'E / A  GET OFF · SHIFT / B  KICK') : '';
    }
    return this.near(player.pos) && player.state === 'free' ? 'E / A  RIDE' : '';
  }

  // one carrot spent (a kick, a leap, a wing beat up); the last one winds it
  spend() {
    this.kicks--; this.kickT = 0;
    if (this.kicks <= 0) { this.kicks = 0; this.winded = WINDED; }
    this.hooks.kick?.(this.kicks);
  }

  // the hammer's weight turns the horse a little toward the side it lands
  nudge(a) { this.yaw += a; }

  sync() {
    this.root.position.copy(this.pos); this.root.rotation.y = this.yaw;
    // the shadow lies on whatever is under it, along the horse, shrinking as it leaves the ground
    const W = this.world, { g, s } = W.groundSolid(this.pos.x, this.pos.z, this.pos.y + 0.05), n = W.normalAt(this.pos.x, this.pos.z, s);
    this.blob.visible = this.root.visible;
    this.blob.position.set(this.pos.x, g, this.pos.z).addScaledVector(n, 0.025);
    this.blob.quaternion.setFromUnitVectors(V(0, 1, 0), n).multiply(this._qy.setFromAxisAngle(V(0, 1, 0), this.yaw));
    this.blob.scale.setScalar(Math.min(1, Math.max(0.35, 1 - (this.pos.y - g) * 0.12)));
  }
}
