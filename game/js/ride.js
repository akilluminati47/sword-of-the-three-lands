// The hero's own horse (Ollo sells it): brown and white, from gharn.glb's horse (horse.js), a little smaller.
//   ride     - E / A beside it to climb on, E / A again to hop off. Steer with the stick (camera-relative); it walks,
//              trots, and turns tighter the slower it goes; pull back to rein in
//   kick     - Shift / B: a kick of the heels, a burst to a gallop (three kicks, they come back one by one)
//   jump     - Space / Y: a hop over low things
//   fight    - the sword slashes to the side you face; the bow shoots ahead (aim helps); the hammer pounds beside
//              you and its weight turns the horse a little
// Hit while riding and you're knocked off. The horse waits where you leave it; the item wheel can call it.
import * as THREE from 'three';
import { HorseModel, recolor } from './horse.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const wrap = (a) => (Number.isFinite(a) ? a - Math.PI * 2 * Math.round(a / (Math.PI * 2)) : 0);
const SCALE = 0.52, TROT = 6.8, GALLOP = 13.5, KICKS = 3;   // (sized to the hero: Gharn's horse is built for Gharn)

// value noise for the white patches
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export class Steed {
  constructor(scene, world, fx, sfx, src) {
    Object.assign(this, { scene, world, fx, sfx });
    const hr = src.getObjectByName('Horse_root');
    hr.removeFromParent();
    for (const n of ['Rig_gharn', 'Prop_Bow', 'Prop_Quiver', 'Prop_Arrow']) src.getObjectByName(n)?.removeFromParent();
    this.m = new HorseModel(hr, { fx });
    // brown and white: the coat's shading kept, warm brown with big white patches
    recolor(hr, (r, g, b, x, y, w, h) => {
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx > 0 ? (mx - mn) / mx : 0;
      if (sat > 0.3 && b >= r && b > g) return [62 * (0.6 + mx / 400), 40 * (0.6 + mx / 400), 26 * (0.6 + mx / 400)];   // his purple mane and hooves: dark brown
      if (sat > 0.35 && mx > 70) return [r * 1.1, g * 1.1, b * 1.1];   // coloured tack and trim: kept
      const l = (r + g + b) / 765, n = noise((x / w) * 6, (y / h) * 6) * 0.7 + noise((x / w) * 13, (y / h) * 13) * 0.3;
      const k = Math.max(0.62, Math.min(1.15, 0.78 + (l - 0.15) * 1.4));   // the coat's own shading, lifted
      return n > 0.56 ? [238 * k, 232 * k, 220 * k] : [140 * k, 82 * k, 42 * k];
    });
    hr.traverse((o) => { if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (/Eye/i.test(m.name) && m.uniforms?.uColor) m.uniforms.uColor.value.set(0x24160c); }); });   // kind dark eyes, not his red ones
    this.m.root.scale.setScalar(SCALE);
    this.root = this.m.root;
    this.root.visible = false;
    scene.add(this.root);
    this.seatY = this.m.seat.y * SCALE;
    this.pos = V(0, 0, 0); this.yaw = 0; this.speed = 0; this.vy = 0;
    this.kicks = KICKS; this.kickT = 0; this.burst = 0;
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
      // a kick: a burst to a gallop
      this.kickT += dt;
      if (this.kickT > 3 && this.kicks < KICKS) { this.kicks++; this.kickT = 0; }
      if (inp.roll) {
        if (this.kicks > 0) { this.kicks--; this.kickT = 0; this.burst = 2.4; this.sfx('snort', { rate: 1.3 }); this.sfx('whoosh', { rate: 0.7, vol: 0.6 }); this.hooks.kick?.(this.kicks); }
        else this.hooks.noKick?.();
      }
      if (inp.jump && this.grounded) { this.vy = 6.2; this.grounded = false; this.sfx('jump', { rate: 0.7 }); }
    }
    this.burst = Math.max(0, this.burst - dt);
    // steering: turn toward the stick, tighter when slow; pull back against the way it faces to rein in
    let want = 0;
    if (mag > 0.15) {
      const tgt = Math.atan2(mx, mz), diff = wrap(tgt - this.yaw);
      const rate = this.speed > 9 ? 1.9 : this.speed > 4 ? 2.6 : 3.4;
      if (Math.abs(diff) > 2.4 && this.speed > 2) want = 0;   // reining in
      else { this.yaw += Math.sign(diff) * Math.min(Math.abs(diff), rate * dt); want = (this.burst > 0 ? GALLOP : TROT) * mag * (Math.abs(diff) > 1.2 ? 0.5 : 1); }
    } else if (this.burst > 0 && this.riding) want = GALLOP;
    if (!this.riding) want = 0;
    const acc = want > this.speed ? (this.burst > 0 ? 9 : 5) : 7;
    this.speed += (want - this.speed) * (1 - Math.exp(-dt * acc * 0.5));
    // move, keep to walkable ground (no climbing walls, no swimming)
    const F = V(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const step = F.clone().multiplyScalar(this.speed * dt), nx = this.pos.x + step.x, nz = this.pos.z + step.z;
    const g0 = W.ground(this.pos.x, this.pos.z, this.pos.y + 1.2), g1 = W.ground(nx, nz, this.pos.y + 1.2), t1 = W.terrain(nx, nz);
    const blocked = (g1 - this.pos.y > 0.75 && this.grounded) || t1 < 0.2;
    if (!blocked) { this.pos.x = nx; this.pos.z = nz; } else { this.speed *= 0.3; if (this.speed > 3) this.hooks.bump?.(); }
    W.resolve(this.pos, 0.8, this.pos.y, 1.6);
    const g = W.ground(this.pos.x, this.pos.z, this.pos.y + 1.2);
    this.vy -= 22 * dt;
    this.pos.y += this.vy * dt;
    if (this.pos.y <= g) { if (!this.grounded && this.vy < -4) { this.sfx('land', { rate: 0.7 }); this.fx.dust(this.pos.clone(), 6); } this.pos.y = g; this.vy = 0; this.grounded = true; } else if (this.pos.y > g + 0.05) this.grounded = false;
    void g0;
    this.sync();
    this.m.animate(dt, this.speed, t, { fly: 0 });
    if (this.speed > 9 && Math.random() < dt * 14) this.fx.dust(this.pos.clone().addScaledVector(F, -0.8), 1);
    // the hero in the saddle
    if (this.riding) {
      this.mountT += dt;
      const seat = this.pos.clone().add(V(0, this.seatY - (this.hipsH || 0.95) + 0.06, 0)).addScaledVector(F, 0.05);
      if (this.mountT < 0.35) { const k = this.mountT / 0.35; player.pos.lerpVectors(this.from, seat, k); player.pos.y += Math.sin(k * Math.PI) * 0.6; }
      else player.pos.copy(seat);
      player.facing = this.yaw + (this.lean || 0);
      this.lean = (this.lean || 0) * Math.exp(-dt * 4);
      return this.speed < 1.5 ? 'E / A  GET OFF · SHIFT / B  KICK' : '';
    }
    return this.near(player.pos) && player.state === 'free' ? 'E / A  RIDE' : '';
  }

  // the hammer's weight turns the horse a little toward the side it lands
  nudge(a) { this.yaw += a; }

  sync() { this.root.position.copy(this.pos); this.root.rotation.y = this.yaw; }
}
