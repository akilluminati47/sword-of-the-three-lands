// The hero's own horse (Ollo sells it): brown and white, from gharn.glb's horse (horse.js), a little smaller.
//   ride     - E / A beside it to climb on, E / A again to hop off. Steer with the stick (camera-relative); it walks,
//              trots, and turns tighter the slower it goes; pull back to rein in
//   kick     - Shift / B: a kick of the heels, a burst to a gallop (three kicks, they come back one by one)
//   jump     - Space / Y: a leap, a long stride on a carrot, landing in a gallop; too slow and it bucks (may throw you)
//   carrots  - spend the last one and it's winded: none come back for 3 s. Kick it anyway while they flash and it
//              slows and bucks you off. They come back on their own, ridden or not, at the same pace
//   fight    - the sword slashes to the side you face; the bow shoots ahead (aim helps); the hammer pounds beside
//              you and its weight turns the horse a little
// Hit while riding and you're knocked off. The horse waits where you leave it; the item wheel can call it.
// The winged horse (opts.fly): faster, and Space / Y on the ground leaps off on two great wing beats (a carrot); in
// the air the current carrot fades away; hold Space / Y to climb, Shift / B to speed on, either one using up what is
// left of it; hold E / A or C / L3 to dive (both: steeper). Out of carrots it's exhausted: it sinks to the ground and bucks as it lands.
// Each carrot spent kicks its legs, slowly, the kicks adding up.
import * as THREE from 'three';
import { HorseModel } from './horse.js';
import { ps1Mat } from './ps1.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const wrap = (a) => (Number.isFinite(a) ? a - Math.PI * 2 * Math.round(a / (Math.PI * 2)) : 0);
const SCALE = 0.572, TROT = 6.8, GALLOP = 13.5, KICKS = 6;   // (sized to the hero, a tenth up; Gharn's horse is built for Gharn)
const LIFT = { down: 0.42, up: 0.3, gains: [4.2, 5.6] };   // a takeoff: two downstrokes, each a push up (m/s)
const LEAP = { vy: 8.4, grav: 30 };   // a leap: ~1.2 m up, ~0.56 s in the air
const BUCK = { slow: 4, time: 0.95, at: 0.38, toss: 0.25 };   // jump under `slow` m/s: a buck; `toss` the chance it throws you
const FLY = { drain: 0.2, climbEvery: 0.5, fall: -4.5, dive: -7.5 };   // in the air: carrots fade (per s), a carrot per climb beat, exhausted fall, dive
const WINDED = 3;
const MUNCH = 2.9;
const rr = (a, b) => a + Math.random() * (b - a);
const HARD_FALL = 6;   // a drop (m) the legs can't take: it lands spent, bucks you off, half a heart   // a mouthful of hay from the saddle: head down, a bite, the chewing (you wait)   // seconds without a carrot coming back after the last one is spent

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

  place(p, yaw) { if (this.so) { this.world.removeSolid(this.so); this.so = null; } this.pos.copy(p); this.pos.y = this.world.ground(p.x, p.z, p.y + 1.5); this.yaw = yaw; this.root.visible = true; this.sync(); }

  // the hips sit on the saddle (rest height of the hero's hips above his feet)
  setHips(h) { this.hipsH = h; }

  near(p) { return this.owned && this.root.visible && !this.riding && Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 2.2 && Math.abs(p.y - this.pos.y) < 1.5; }

  mount(player) {
    this.riding = true;
    this.tipSeen = false; this.tipOn = false; this.stillT = 0;   // (the get-off tip shows at once the first time this ride)
    this.graze = false;
    this.leaveHay();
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
    player.layer(this.o.wide ? 'RideWide' : 'Ride', { loop: true, fadeIn: 0.2 });   // (a broad horse: legs wider)
    this.m.reinHands = () => (this.riding && player.state === 'ride' ? [player.bone('handL')?.getWorldPosition(V(0, 0, 0)), player.bone('handR')?.getWorldPosition(V(0, 0, 0))] : null);   // (the reins in his hands)
    this.sfx('snort', { rate: 1.1 });
    this.hooks.mount?.();
  }

  dismount(player, knocked = false) {
    this.riding = false;
    this.m.reinHands = null;   // (the reins drop to the pommel)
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
    if (!this.owned) return '';
    this.restock(dt);
    if (!this.root.visible) return '';
    const W = this.world;
    if (this.riding && player.state !== 'ride') { this.dismount(player, true); }   // knocked off
    let mx = 0, mz = 0, mag = 0;
    if (this.munch > 0 && inp) inp = { ...inp, ix: 0, iy: 0, jump: false, jumpHeld: false, roll: false, sneak: false, useHeld: false };   // (chewing: it won't budge)
    if (this.riding && inp) {
      const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw), rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
      mx = rx * inp.ix + fx * inp.iy; mz = rz * inp.ix + fz * inp.iy;
      mag = Math.min(1, Math.hypot(mx, mz));
      // a kick: a burst to a gallop. Spend the last carrot and it's winded: none come back for WINDED seconds
      const air = this.flying && this.liftT > 1.5;
      const climbing = air && !!inp.jumpHeld && this.kicks > 0 && !this.exhausted;
      if (air && !this.exhausted) {   // the carrot in use fades away; at nothing it's exhausted
        this.kicks = Math.max(0, this.kicks - FLY.drain * dt);
        if (this.kicks <= 0) this.tire();
      }
      // in the air Y and B each spend a carrot on a wing flap and a slow kick of the legs: Y lifts (held, it flaps again
      // and again), B drives on
      if (air && inp.jump) { this.flapT = 0; this.flap(4.2, 0); }
      else if (climbing) { this.flapT += dt; if (this.flapT > FLY.climbEvery) { this.flapT = 0; this.flap(4.2, 0); } }
      this.dive = air ? (inp.useHeld ? 1 : 0) + (inp.sneak ? 1 : 0) : 0;   // (A / E or L3 / C dives; both together, twice as steep)
      if (inp.roll) {
        if (air) this.flap(1.2, 1.6);
        else if (this.kicks > 0 && !this.exhausted && !(this.winded > 0)) { this.spend(); this.burst = 1.6; this.sfx('snort', { rate: 1.3 }); this.sfx('whoosh', { rate: 0.7, vol: 0.6 }); }
        else if (!this.flying && this.grounded && !(this.buckT < BUCK.time)) this.tiredBuck();   // (kicked with nothing left: it won't have it)
        else this.hooks.noKick?.();
      }
      if (inp.jump && this.grounded) {
        if (this.o.fly) {   // the takeoff: a leap forward on a carrot, the wings beating it up off the ground
          if (this.kicks >= 1 && !(this.buckT < BUCK.time)) {
            this.spend();
            this.flying = true; this.liftT = 0; this.lifted = []; this.grounded = false; this.vy = 3.2;
            this.speed = Math.max(this.speed, this.o.gallop * 0.85); this.burst = Math.max(this.burst, 1.2);
            this.sfx('snort', { rate: 1.15 }); this.sfx('jump', { rate: 0.7 }); this.fx.dust(this.pos.clone(), 8);
          } else this.hooks.noKick?.();
        }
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
      this.climb = !!inp.jumpHeld && !this.exhausted && (!this.flying || this.liftT < 1.5 || this.kicks > 0);
    }
    // at the hay in the saddle: stand a moment and it takes a mouthful; it won't move till it's chewed it
    if (this.munch > 0) this.munch = Math.max(0, this.munch - dt);
    else if (this.riding && !this.flying && this.grounded && this.speed < 0.6 && mag < 0.15 && this.hayNear?.(this.pos)) {
      this.hayT = (this.hayT || 0) + dt;
      if (this.hayT > 1.4) { this.hayT = 0; this.munch = MUNCH; this.hooks.munch?.(this); }
    } else this.hayT = 0;
    // left in Hollowmere: it walks itself to a free place at the hay (the lead-in point straight out from the bale
    // first, then in on a clean line), edging round anything in the way
    if (!this.riding && this.homeTo && !this.atHay && !this.flying && !(this.buckT < BUCK.time)) {
      const s = this.homeTo, tgt = this.homeLeg === 1 ? s.at : s.app, to = tgt.clone().sub(this.pos).setY(0);
      let d = to.length();
      // (walking on the spot against something for 3 s: it just arrives, and its hooves go quiet)
      if (d < (this.homeBest ?? Infinity) - 0.3) { this.homeBest = d; this.homeStuck = 0; } else this.homeStuck = (this.homeStuck || 0) + dt;
      if (this.homeStuck > 3) { this.pos.copy(s.at); this.yaw = s.face; this.homeLeg = 1; d = 0; this.homeStuck = 0; }
      if (this.homeLeg !== 1 && d < 0.7) this.homeLeg = 1;
      else if (this.homeLeg === 1 && d < 0.25) { this.atHay = true; this.idleT = 0; this.speed = 0; }
      else {
        let a = Math.atan2(to.x, to.z);
        if (this.detourT > 0) { this.detourT -= dt; a += this.detour; }
        mx = Math.sin(a); mz = Math.cos(a);
        mag = this.homeLeg === 1 ? 0.3 : d > 8 ? 0.75 : 0.42;
      }
    }
    if (this.atHay && !this.riding && this.homeTo) {   // at the hay: a long graze, a stand (the ears busy), now and then a shake
      this.yaw += wrap(this.homeTo.face - this.yaw) * (1 - Math.exp(-dt * 4));
      this.moodT = (this.moodT ?? 0) - dt;
      if (this.moodT <= 0) {
        if (this.hayMood === 'graze') { this.hayMood = 'stand'; this.moodT = rr(4, 7); }
        else if (this.hayMood === 'stand' && Math.random() < 0.35) { this.hayMood = 'shake'; this.moodT = 1.4; this.m.shakeHead(); this.hooks.shake?.(this); }
        else { this.hayMood = 'graze'; this.moodT = rr(7, 12); }
      }
    }
    // the ears: now and then one flicks, sometimes the other straight after
    if (this.root.visible && !this.flying) {
      this.earT = (this.earT ?? rr(2, 5)) - dt * (this.hayMood === 'stand' || (!this.riding && !this.atHay) ? 1.6 : 1);
      if (this.earT <= 0) { this.earT = rr(3, 7); const i = Math.random() < 0.5 ? 0 : 1; this.m.flickEar(i); if (Math.random() < 0.4) this.ear2 = { i: 1 - i, t: rr(0.25, 0.5) }; }
      if (this.ear2 && (this.ear2.t -= dt) <= 0) { this.m.flickEar(this.ear2.i); this.ear2 = null; }
    }
    this.burst = Math.max(0, this.burst - dt);
    this.legKick = Math.max(0, (this.legKick || 0) - dt * 0.6);
    let rear = 0;
    if (this.buckT < BUCK.time) {
      this.buckT += dt; mag = 0;
      rear = Math.sin(Math.min(1, this.buckT / BUCK.time) * Math.PI) * 0.85;
      if (!this.bucked && this.buckT > BUCK.at) { this.bucked = true; this.hooks.buck?.(this.riding && (this.forceToss || Math.random() < BUCK.toss), this.forceToss ? this.tossWhy || 'fall' : 'slow'); this.forceToss = false; this.tossWhy = null; }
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
    if (!this.riding && !(this.homeTo && !this.atHay)) want = 0;
    const acc = want > this.speed ? (this.burst > 0 ? 9 : 5) : 7;
    this.speed += (want - this.speed) * (1 - Math.exp(-dt * acc * 0.5));
    // move, keep to walkable ground (no climbing walls, no swimming)
    const F = V(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const step = F.clone().multiplyScalar(this.speed * dt), nx = this.pos.x + step.x, nz = this.pos.z + step.z;
    if (this.so) this.so.off = true;   // (its own standing box is never its ground or a wall: off till it's moved)
    const g0 = W.ground(this.pos.x, this.pos.z, this.pos.y + 1.2), g1 = W.ground(nx, nz, this.pos.y + 1.2), t1 = W.terrain(nx, nz);
    const out = !W.onMap(nx, nz);
    const blocked = out || (this.flying ? g1 - this.pos.y > 0.2 : (g1 - this.pos.y > 0.75 && this.grounded) || t1 < 0.2);
    // blocked straight on: slide along it (a fence brushed at an angle), else stop short
    const ok = (x, z) => { const g2 = W.ground(x, z, this.pos.y + 1.2); return W.onMap(x, z) && !(this.flying ? g2 - this.pos.y > 0.2 : (g2 - this.pos.y > 0.75 && this.grounded) || W.terrain(x, z) < 0.2); };
    const slid = blocked && this.riding && !out && (ok(nx, this.pos.z) ? (this.pos.x = nx, true) : ok(this.pos.x, nz) ? (this.pos.z = nz, true) : false);
    if (slid) this.speed *= 1 - Math.min(0.5, dt * 4);
    else if (!blocked) { this.pos.x = nx; this.pos.z = nz; } else { this.speed *= 0.3; if (this.speed > 3) this.hooks.bump?.(); if (this.homeTo && !this.riding && !(this.detourT > 0)) { this.detour = (Math.random() < 0.5 ? 1 : -1) * 1.1; this.detourT = 0.9; } }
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
        if (!this.lifted[i]) { this.lifted[i] = true; this.vy = Math.max(this.vy, 0) + LIFT.gains[i]; this.hooks.gust?.(i, this.pos.clone()); if (i === 1) this.kickLegs(); }
        this.vy -= (tl < LIFT.down ? 4 : 14) * dt;
      } else {
        if (this.flapAnim < P) {   // a flap: one full driving downstroke and the upstroke, by hand
          const tl = this.flapAnim;
          beat = tl < LIFT.down ? (tl / LIFT.down) * 0.58 : 0.58 + ((tl - LIFT.down) / LIFT.up) * 0.42;
          this.flapAnim += dt;
        }
        const want = this.dive ? FLY.dive * this.dive : this.exhausted ? FLY.fall : this.climb ? 4.6 : -1.7;
        this.vy += (want - this.vy) * (1 - Math.exp(-dt * (this.dive ? 4.5 : this.exhausted ? 3 : 2.5)));
        if (this.dive) this.speed = Math.max(this.speed, this.o.gallop * (1 + 0.15 * this.dive));   // (a dive picks up speed)
      }
      const top = Math.max(W.terrain(this.pos.x, this.pos.z), 0) + 46;   // (a ceiling: it won't climb out of the world)
      if (this.pos.y > top && this.vy > 0) this.vy *= 0.8;
      if (t1 < 0.2 || W.terrain(this.pos.x, this.pos.z) < 0.2) g = Math.max(g, 1.6);   // never down into the water
    } else this.vy -= (this.leapT != null ? LEAP.grav : 22) * dt;
    if (this.leapT != null) this.leapT += dt;
    this.pos.y += this.vy * dt;
    if (!this.grounded && !this.flying) this.airTop = Math.max(this.airTop ?? this.pos.y - this.vy * dt, this.pos.y);   // (the top of a fall or a leap)
    if (this.pos.y <= g) {
      if (this.flying && this.liftT > 0.6) {
        this.flying = false; this.dive = 0; this.sfx('land', { rate: 0.6, vol: 1.2 }); this.fx.dust(this.pos.clone(), 12); this.hooks.landed?.();
        this.kicks = Math.floor(this.kicks + 1e-6); this.kickT = 0;   // (the faded carrot is gone)
        if (this.exhausted) { this.exhausted = false; this.winded = WINDED; this.buckT = 0; this.bucked = false; this.burst = 0; this.sfx('snort', { rate: 0.8, vol: 1.1 }); }   // spent: it lands bucking
      }
      else if (!this.grounded && this.vy < -4) {
        this.sfx('land', { rate: 0.7 }); this.fx.dust(this.pos.clone(), this.leapT != null ? 12 : 6);
        if (this.riding && (this.airTop ?? g) - g > HARD_FALL) this.hardLanding();
      }
      if (!this.flying) this.airTop = null;
      if (!this.flying) this.leapT = null;
      if (!this.flying) { this.pos.y = g; this.vy = 0; this.grounded = true; } else { this.pos.y = g; this.vy = Math.max(this.vy, 0); }
    } else if (this.pos.y > g + 0.05) this.grounded = false;
    void g0;
    this.sync();
    if (this.so) this.so.off = false;
    const leap = this.leapT != null ? Math.min(1, Math.max(0.001, 0.5 - this.vy / (2 * LEAP.vy))) : 0;   // (0 takeoff .. 0.5 top .. 1 landing)
    const lift = this.flying && this.liftT < 0.55 ? 0.05 + (this.liftT / 0.55) * 0.45 : 0;   // (the takeoff leap's pose, up to the tuck)
    { const lp = this.legAt || (this.legAt = this.pos.clone()), mv = dt > 0 ? Math.hypot(this.pos.x - lp.x, this.pos.z - lp.z) / dt : 0; lp.copy(this.pos);
      if (dt > 0 && mv * dt < Math.max(0.8, this.speed * dt * 2)) this.legSp = (this.legSp ?? mv) + (mv - (this.legSp ?? mv)) * (1 - Math.exp(-dt * 10)); }   // (the ground it really covered)
    this.m.animate(dt, this.flying ? 0 : Math.min(this.speed, (this.legSp ?? this.speed) + 0.3), t, { fly: this.flying ? 1 : 0, beat, flap: this.flying && this.climb ? 1.25 : 1, rear, leap: leap || lift, kick: Math.min(1, this.legKick), air: this.flying ? this.speed : 0, ...this.hayPose(t) });   // (at the hay: grazing, a shake of the head; a mouthful from the saddle)
    if (this.speed > 9 && Math.random() < dt * 14) this.fx.dust(this.pos.clone().addScaledVector(F, -0.8), 1);
    // the hero in the saddle
    if (this.riding) {
      this.mountT += dt;
      this.rideBob(player, dt);
      const seat = this.pos.clone().add(V(0, this.seatY - (this.hipsH || 0.95) + 0.06, 0)).addScaledVector(F, 0.05);
      if (this.m.seatNode) {   // (the body's own lift and tip, as it rears or bucks, carries the rider with it)
        this.m.root.updateMatrixWorld(true);
        const now = this.m.seatNode.getWorldPosition(V(0, 0, 0));
        if (!this.seatRest || rear < 0.01) this.seatRest = now.clone().sub(this.pos);
        seat.add(now.sub(this.pos).sub(this.seatRest));
      }
      if (this.mountT < 0.35) { const k = this.mountT / 0.35; player.pos.lerpVectors(this.from, seat, k); player.pos.y += Math.sin(k * Math.PI) * 0.6; }
      else player.pos.copy(seat);
      player.facing = this.yaw + (this.lean || 0);
      this.lean = (this.lean || 0) * Math.exp(-dt * 4);
      if (this.flying) return '';
      // the get-off tip: at once the first time this ride, after that only once it has stood still 3 s (a fight on
      // horseback, stopping and starting, doesn't keep popping it up)
      // (tipSeen: main.js sets it once the tip has really been on screen, not hidden behind a line of Pip's)
      this.stillT = this.speed < 1.5 ? (this.stillT || 0) + dt : 0;
      if (this.stillT <= 0) { this.tipOn = false; return ''; }
      if (!this.tipOn) { if (this.tipSeen && this.stillT < 3) return ''; this.tipOn = true; }
      return this.o.fly ? 'E / A  GET OFF · SPACE / Y  FLY' : 'E / A  GET OFF · SHIFT / B  KICK';
    }
    return this.near(player.pos) && player.state === 'free' ? 'E / A  RIDE THE HORSE' : '';
  }

  // the head and jaw at the hay: grazing (head down, chewing), a shake, a mouthful from the saddle (down, the bite,
  // then chewing with the head coming up)
  hayPose(t) {
    if (this.munch > 0) {
      const u = MUNCH - this.munch;
      return { low: u < 0.5 ? u / 0.5 : 1 - Math.max(0, u - 1.0) * 0.35, bite: u > 0.35 && u < 0.7 ? 1 : 0, chew: u >= 0.7 ? 1 : 0 };
    }
    if (this.riding || !(this.atHay || this.graze)) return {};
    if (this.graze || this.hayMood === 'graze') return { low: 0.85 + 0.15 * Math.sin(t * 2.6), chew: 1 };
    return {};
  }

  // a place at the hay: claimed, walked to; let go when ridden away
  goToHay(slot) { this.leaveHay(); this.homeTo = slot; slot.taken = this; this.homeLeg = 0; this.atHay = false; this.graze = false; this.homeBest = Infinity; this.homeStuck = 0; }
  leaveHay() { if (this.homeTo?.taken === this) this.homeTo.taken = null; this.homeTo = null; this.atHay = false; this.homeLeg = 0; }

  // standing still and nobody in the saddle, the horse is solid: you bump into its sides and can stand on its back
  // (a box along the body, the back for a top). Moving, ridden or gone, there's none (it never trips on itself)
  solidSync() {
    const still = this.owned && this.root.visible && !this.riding && !this.flying && Math.abs(this.speed || 0) < 0.15 && !(this.awayT > 0) && !(this.homeTo && !this.atHay) && !(this.buckT < BUCK.time);
    const so = this.so;
    if (!still) { if (so) { this.world.removeSolid(so); this.so = null; } return; }
    if (so && Math.hypot(so.x - this.pos.x, so.z - this.pos.z) < 0.05 && Math.abs(so.y0 - this.pos.y) < 0.05 && Math.abs(wrap(so.yaw - this.yaw)) < 0.05) return;
    if (so) this.world.removeSolid(so);
    const k = this.o.scale / SCALE, top = this.pos.y + Math.max(0.9, (this.seatY || 1.45) - 0.12);
    this.so = this.world.addBox(this.pos.x, this.pos.z, 0.3 * k, 0.95 * k, this.yaw, this.pos.y, top, { noCam: true, horse: this });
    this.so.yaw = this.yaw;
  }
  // the carrots come back by themselves, ridden or not (bucked off, hopped off, left at the hay), one every 0.3 s on
  // the ground once a moment has passed; none while it's winded, none in the air
  restock(dt) {
    this.kickT += dt;
    if (this.winded > 0) { this.winded = Math.max(0, this.winded - dt); this.kickT = 0; }
    else if (!this.flying && this.kickT > 1.4 && this.kicks < this.o.stamina) { this.kicks = Math.min(this.o.stamina, this.kicks + 1); this.kickT = 1.1; this.hooks.kick?.(this.kicks, !this.riding); }
  }
  // kicked while its carrots flash (nothing left): it pulls up short and bucks you off
  tiredBuck() {
    this.speed *= 0.4; this.burst = 0;
    this.buckT = 0; this.bucked = false; this.forceToss = true; this.tossWhy = 'tired';
    this.sfx('snort', { rate: 0.7, vol: 1.2 });
  }
  // one carrot spent (a kick, a leap, a wing beat up); the last one winds it
  spend() {
    this.kicks = Math.max(0, Math.ceil(this.kicks - 1e-6) - 1); this.kickT = 0;   // (in the air: whatever is left of the fading one)
    if (this.riding) this.urgeReq = this.flying ? 'pat' : 'urge';
    if (this.flying) { this.kickLegs(); if (this.kicks <= 0) { this.tire(); return; } }
    else if (this.kicks <= 0) this.winded = WINDED;
    this.hooks.kick?.(this.kicks);
  }
  // out of carrots in the air: it can't climb or kick, and sinks to the ground
  tire() {
    if (this.exhausted) return;
    this.kicks = 0; this.exhausted = true;
    this.hooks.kick?.(0);
  }
  // the rider's bounce follows the horse: the Ride loop runs with its speed (faster at a gallop), and standing still it
  // settles on its calmest frame (hips at their middle height) instead of hopping on the spot; in the air it's still
  rideBob(player, dt) {
    const L = player.layers.find((x) => (x.name === 'Ride' || x.name === 'RideWide') && x.state !== 'out');
    if (!L) return;
    if (this.rideRest == null) {   // (once: the frame where the hips sit at their average height)
      const tr = L.a.getClip().tracks.find((k) => /hips.*\.position$/i.test(k.name));
      this.rideRest = 0;
      if (tr) {
        const n = tr.times.length, ys = Array.from({ length: n }, (_, i) => tr.values[i * 3 + 1]), mean = ys.reduce((a, b) => a + b, 0) / n;
        let best = 1e9;
        ys.forEach((y, i) => { if (Math.abs(y - mean) < best) { best = Math.abs(y - mean); this.rideRest = tr.times[i]; } });
      }
    }
    const go = this.flying ? 0 : Math.min(1.7, this.speed / 6.8);
    L.ts = go;
    // stood still a while: the rider fidgets (scratches an ear, looks at his bracelet, tugs his belt, looks about);
    // any move puts the hand back on the reins
    // a carrot spent: on the ground he leans in and reaches up the reins; in the air he pats the neck
    if (this.urgeReq) {
      const n = this.urgeReq === 'pat' ? 'RidePat' : 'RideUrge';
      this.urgeReq = null;
      if (player.actions[n] && player.state === 'ride') {
        if (this.fidL && player.live(this.fidL)) player.endLayer(this.fidL, 0.1);
        this.fidL = null;
        if (this.urgeL && player.live(this.urgeL)) player.endLayer(this.urgeL, 0.06);
        this.urgeL = player.layer(n, { mask: player.RIDE_UPPER, ts: 1, fadeIn: 0.08, auto: true, keep: true });
      }
    }
    // a buck he stays on through: down on the neck, arms round it, head against the mane
    if (this.buckT < BUCK.time && player.state === 'ride') {
      if (!(this.holdL && player.live(this.holdL)) && player.actions.RideHold) this.holdL = player.layer('RideHold', { mask: player.RIDE_UPPER, ts: 1.1, fadeIn: 0.08, auto: true, keep: true });
    }
    // stood still a while: the rider fidgets (scratches an ear, looks at his bracelet, tugs his belt, looks about),
    // the horse eating or not; at the hay (Hollowmere, home) he's easy, fidgeting more, his head swaying like the
    // standing idle; away from it he's tense: after two, a long stretch sitting still. Any move puts the hand back
    const still = go < 0.05 && !this.flying && !(this.buckT < BUCK.time) && player.state === 'ride' && !(this.urgeL && player.live(this.urgeL));
    const home = !!this.hayNear?.(this.pos) || this.munch > 0;
    if (!still) {
      if (this.fidL && player.live(this.fidL)) player.endLayer(this.fidL, 0.2);
      this.fidL = null; this.fidT = rr(4, 7);
    } else {
      if (this.fidL && !player.live(this.fidL)) {
        this.fidL = null; this.fidN = (this.fidN || 0) + 1;
        if (!home && this.fidN >= 2) { this.fidN = 0; this.fidT = rr(14, 22); } else this.fidT = home ? rr(1.5, 3.5) : rr(5, 9);
      }
      this.fidT = (this.fidT ?? rr(4, 7)) - dt;
      if (!this.fidL && this.fidT <= 0) {
        const pool = ['RideScratch', 'RideBracelet', 'RideBelt', 'RideLook', ...(home ? ['LookAround', 'LookAround'] : [])].filter((n) => player.actions[n] && n !== this.lastFid);
        const n = pool[Math.floor(Math.random() * pool.length)];
        if (n) { this.lastFid = n; this.fidL = player.layer(n, { mask: n === 'LookAround' ? player.HEAD_ONLY : player.RIDE_IDLE, ts: 1, fadeIn: 0.35, auto: true, keep: true }); }
      }
    }
    if (go < 0.15) {   // nearly still: ease onto the calm frame (the short way round the loop)
      let d = this.rideRest - L.t;
      d -= L.dur * Math.round(d / L.dur);
      L.t = (L.t + d * (1 - Math.exp(-dt * 5)) + L.dur) % L.dur;
    }
  }

  // down from a great height: every carrot gone, winded, and it bucks you off (always) for half a heart
  hardLanding() {
    this.kicks = 0; this.winded = WINDED; this.burst = 0; this.speed *= 0.2;
    this.buckT = 0; this.bucked = false; this.forceToss = true;
    this.sfx('land', { rate: 0.5, vol: 1.3 }); this.sfx('snort', { rate: 0.75, vol: 1.2 });
    this.fx.dust(this.pos.clone(), 18);
    this.hooks.kick?.(0);
    this.hooks.hardLand?.(this);
  }

  // a wing flap in the air on a carrot: `up` m/s up, `burst` s of drive forward; the wings beat once, the legs kick
  flap(up, burst) {
    if (this.exhausted || this.kicks <= 0) { this.hooks.noKick?.(); return; }
    this.spend();
    this.vy = Math.max(this.vy, 0) + up;
    if (burst) { this.burst = Math.max(this.burst, burst); this.speed = Math.max(this.speed, this.o.gallop); this.sfx('whoosh', { rate: 0.7, vol: 0.6 }); }
    this.flapAnim = 0;
    this.hooks.flap?.(this.pos.clone());
  }

  // the legs kick in slow motion; kicks close together add up
  kickLegs() { this.legKick = Math.min(1.8, (this.legKick || 0) + 0.9); }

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
