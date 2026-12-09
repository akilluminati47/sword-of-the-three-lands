// The Chainshot: a spring-loaded claw on a chain (keep.glb, Blender-built). Hold attack to aim, let go
// to fire. The claw bites anything marked with the crossed gold rings: a post pulls the hero across to
// it, and Gharn's shield is torn off his arm. A foe takes a knock; anything else, it glances off and
// reels home.
import * as THREE from 'three';
import { ps1Mat } from './ps1.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export let CHAIN_RANGE = 20;   // (the Long Chain from the Windworn Vault: 30)
export function setChainRange(r) { CHAIN_RANGE = r; }
const SPEED = 44, BACK = 55, PULL = 19, LINK = 0.15;

// distance from p to the segment a-b
export function segDist(a, b, p) {
  const ab = b.clone().sub(a), l2 = ab.lengthSq();
  const t = l2 > 1e-9 ? Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / l2)) : 0;
  return a.clone().addScaledVector(ab, t).distanceTo(p);
}

export class Chainshot {
  constructor(scene, fx, sfx, gun, head) {
    Object.assign(this, { scene, fx, sfx, gun, head });
    this.gunHook = gun.getObjectByName('Keep_ChainshotHook');
    head.visible = false;
    head.scale.setScalar(1.5);
    scene.add(head);
    // the chain: little iron links laid down the line every frame
    this.links = new THREE.InstancedMesh(new THREE.BoxGeometry(0.055, 0.03, LINK * 1.05), ps1Mat({ color: 0x9a9aa8 }), 180);
    this.links.count = 0;
    this.links.frustumCulled = false;
    scene.add(this.links);
    this.state = 'idle';
    this.pos = V(0, 0, 0);
    this.vel = V(0, 0, 0);
    this.points = () => [];   // [{ p, r, land?, on?(), yank?(player) }]
    this.hooks = {};
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._r = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.PI / 2);
  }

  get busy() { return this.state !== 'idle'; }

  muzzle() { return this.gunHook ? this.gunHook.getWorldPosition(V(0, 0, 0)) : this.gun.getWorldPosition(V(0, 0, 0)); }

  // the ringed point nearest a line from `from` along `dir` (for aiming and quick shots)
  best(from, dir, maxAng = 0.12) {
    let best = null, bd = maxAng;
    for (const pt of this.points()) {
      if (pt.on && !pt.on()) continue;
      const to = pt.p.clone().sub(from), d = to.length();
      if (d > CHAIN_RANGE + 1) continue;
      const a = to.normalize().angleTo(dir);
      if (a < bd) { bd = a; best = pt; }
    }
    return best;
  }

  fire(dir) {
    if (this.busy) return false;
    this.state = 'out';
    this.pos.copy(this.muzzle());
    this.start = this.pos.clone();
    this.vel.copy(dir).normalize().multiplyScalar(SPEED);
    this.gunHook && (this.gunHook.visible = false);
    this.head.visible = true;
    this.sfx('chain_fire');
    this.fx.sparks(this.pos.clone(), 0xfff2b0, 6, 3);
    return true;
  }

  // something torn loose rides home in the claw (an archer's bow)
  carry(obj, asIs = false) {   // (asIs: a pick-up, its own size and turn)
    if (!obj) return;
    obj.matrixAutoUpdate = true;
    obj.position.set(0, -0.05, 0.12);
    if (asIs) { obj.userData.chainSc = obj.scale.x; obj.scale.setScalar(obj.scale.x / 1.5); }
    else { obj.rotation.set(0, Math.PI / 2, 0); obj.scale.setScalar(1.1 / 1.5); }   // (the claw is drawn at 1.5)
    this.head.add(obj);
    this.held = obj;
  }

  cancel() { if (this.state === 'out' || this.state === 'pull') this.state = 'back'; }

  update(dt, player, world) {
    if (this.state === 'idle') { this.links.count = 0; player.chainHold = false; return; }
    player.chainHold = this.state !== 'back';
    if (this.state === 'out') this.updOut(dt, player, world);
    else if (this.state === 'pull') this.updPull(dt, player);
    else if (this.state === 'back') {
      const m = this.muzzle(), to = m.sub(this.pos), d = to.length();
      if (d < BACK * dt + 0.3) {
        this.state = 'idle';
        if (this.held) {   // home with a prize: it's yours (gone in a glint)
          const h = this.held;
          this.head.remove(h);
          this.held = null;
          this.hooks.home?.(h);   // (a gem, a heart, an orb: dropped in your hands)
          this.fx.sparks(this.pos.clone(), 0xffe8a0, 10, 3);
          this.sfx('chest', { vol: 0.5, rate: 1.3 });
        }
        this.head.visible = false;
        this.gunHook && (this.gunHook.visible = true);
        this.links.count = 0;
        player.chainHold = false;
        return;
      }
      this.pos.addScaledVector(to.normalize(), BACK * dt);
    }
    // aim the arm down the chain, point the claw along it
    const m = this.muzzle(), dir = this.pos.clone().sub(m);
    if (this.state !== 'back' && dir.lengthSq() > 0.01) player.aimDir.copy(dir).normalize();
    this.head.position.copy(this.pos);
    this.head.lookAt(this.state === 'back' ? m : this.pos.clone().add(dir.lengthSq() > 1e-6 ? dir : this.vel));
    this.layLinks(m, this.pos);
  }

  updOut(dt, player, world) {
    const a = this.pos.clone(), b = a.clone().addScaledVector(this.vel, dt);
    for (const pt of this.points()) {
      if (pt.on && !pt.on()) continue;
      if (segDist(a, b, pt.p) < (pt.r || 0.75)) { this.pos.copy(pt.p); this.bite(pt, player); return; }
    }
    { const got = this.hooks.grab?.(a, b); if (got) { this.pos.copy(b); this.carry(got, true); this.sfx('chain_bite', { rate: 1.4, vol: 0.6 }); this.glance(false); return; } }   // (a pick-up on the line: reeled in)
    if (this.hooks.foe?.(a, b)) { this.pos.copy(b); this.glance(true); return; }
    if (this.hooks.pot?.(b)) { this.glance(true); return; }   // (a clay pot on the line: smashed)
    if (world.pointSolid(b)) { this.glance(true); return; }
    this.pos.copy(b);
    if (this.pos.distanceTo(this.start) > CHAIN_RANGE) this.glance(false);
  }

  glance(clink) {
    this.state = 'back';
    this.sfx('chain_miss', { vol: clink ? 1 : 0.6 });
    if (clink) this.fx.sparks(this.pos.clone(), 0xffffff, 8, 4);
  }

  bite(pt, player) {
    this.sfx('chain_bite');
    this.fx.sparks(pt.p.clone(), 0xffd870, 16, 6);
    this.fx.ring(pt.p.clone(), 0xffe8a0, 1.6, 0.3);
    if (pt.yank) {   // tear it loose and reel home
      pt.yank(player);
      this.sfx('chain_yank');
      this.state = 'back';
      return;
    }
    // a post: hang below the rings, just short of them on our side
    const back = player.pos.clone().sub(pt.p).setY(0);
    if (back.lengthSq() < 1e-4) back.set(0, 0, 1);
    back.normalize();
    this.target = pt;
    this.hang = pt.p.clone().addScaledVector(back, 0.55).add(V(0, -1.3, 0));
    this.pullT = 0;
    this.state = 'pull';
    player.zip(this.hang);
    this.sfx('chain_pull');
    this.hooks.pull?.();
  }

  updPull(dt, player) {
    if (player.state !== 'zip') { this.state = 'back'; return; }   // knocked off the line
    this.pullT += dt;
    const to = this.hang.clone().sub(player.pos), d = to.length();
    const sp = PULL * Math.min(1, 0.35 + this.pullT * 3);
    if (d < sp * dt + 0.05 || this.pullT > 3) {
      // arrive: hop off the line onto the landing in front of the post
      player.pos.copy(this.hang);
      const land = this.target.land || this.hang;
      player.unzip(land);
      this.state = 'back';
      this.hooks.arrive?.();
      return;
    }
    player.pos.addScaledVector(to.normalize(), sp * dt);
    player.facing = Math.atan2(to.x, to.z);
    if (Math.random() < dt * 30) this.fx.sprite(player.pos.clone().add(V(0, 0.8, 0)), 0xfff0c0, { v: to.clone().multiplyScalar(-2), life: 0.25, size: 0.12 });
  }

  layLinks(a, b) {
    const dir = b.clone().sub(a), len = dir.length();
    if (len < 0.05) { this.links.count = 0; return; }
    dir.divideScalar(len);
    const n = Math.min(180, Math.floor(len / LINK));
    this._q.setFromUnitVectors(V(0, 0, 1), dir);
    const q2 = this._q.clone().multiply(this._r), p = V(0, 0, 0), one = V(1, 1, 1);
    for (let i = 0; i < n; i++) {
      p.copy(a).addScaledVector(dir, (i + 0.5) * LINK);
      this._m.compose(p, i % 2 ? q2 : this._q, one);
      this.links.setMatrixAt(i, this._m);
    }
    this.links.count = n;
    this.links.instanceMatrix.needsUpdate = true;
  }
}
