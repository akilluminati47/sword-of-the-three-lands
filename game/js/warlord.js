// Lord Gharn comes back for the last duel, on the summit over the sky base: half again as big, his own outfit
// made bright, a longsword in his hand, and the Carapace Thief's way of fighting (70 hp):
//   guard   - blade up: blows from the front ring off it. A charged attack knocks it aside (he staggers, open)
//   counter - ring a plain blow off his guard and he may answer at once with a quick cut
//   combo   - two or three cuts as he wades in (shield up, or roll clear); after it he's open for a moment
//   thrust  - a lunge from range
//   phase 2 - (half health) faster; a leaping chop that sends a shock ring (jump it)
// Behind him is always open. Beaten, he drops to one knee; his horse comes for him on black wings (main.js).
import * as THREE from 'three';
import { puppet } from './puppet.js';
import { HorseModel, recolor, vivid } from './horse.js';
const own = (o) => { o.traverse((m) => { if (m.isMesh) m.material = Array.isArray(m.material) ? m.material.map((x) => x.clone()) : m.material.clone(); }); return o; };   // (a copied prop with its own materials)

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const wrap = (a) => (Number.isFinite(a) ? a - Math.PI * 2 * Math.round(a / (Math.PI * 2)) : 0);
const CLIPS = ['LockIdle', 'LockFwd', 'Run', 'Slash', 'Backhand', 'Overhead', 'LungeThrust', 'SpinSlash', 'LeapChop', 'Hurt', 'Knockdown', 'Kneel', 'Taunt', 'RideHurt', 'Ride', 'IdleRelaxed'];
const ONCE = ['Slash', 'Backhand', 'Overhead', 'LungeThrust', 'SpinSlash', 'LeapChop', 'Hurt', 'Knockdown', 'Kneel', 'Taunt'];
const SIZE = 1.55;
// a swing: clip, time scale, when it lands (0..1 of the clip), reach, arc (cos), damage, heavy, step forward (m)
const MOVES = {
  Slash: { ts: 0.8, at: 0.42, reach: 3.0, arc: 0.2, dmg: 1, step: 1.2 },
  Backhand: { ts: 0.8, at: 0.4, reach: 3.0, arc: 0.2, dmg: 1, step: 1.0 },
  Overhead: { ts: 0.7, at: 0.45, reach: 3.2, arc: 0.6, dmg: 2, heavy: true, step: 1.4 },
  SpinSlash: { ts: 0.75, at: 0.4, reach: 3.4, arc: -1.1, dmg: 2, heavy: true, step: 0.6 },
  LungeThrust: { ts: 0.9, at: 0.38, reach: 3.2, arc: 0.7, dmg: 2, heavy: true, step: 5.5 },
};

export class Warlord {
  constructor(scene, fx, enemies, sfx, src, clips, heroRest, xt) {
    Object.assign(this, { scene, fx, enemies, sfx });
    this.root = new THREE.Group();
    this.root.visible = false;
    scene.add(this.root);
    const rig = src.getObjectByName('Rig_gharn');
    rig.removeFromParent();
    rig.position.set(0, 0, 0);
    this.g = puppet(rig, clips, heroRest, CLIPS, ONCE);
    recolor(rig, vivid);
    rig.scale.setScalar(SIZE);
    this.rig = rig;
    this.root.add(rig);
    for (const n of ['Prop_Bow', 'Prop_Quiver', 'Prop_Arrow']) src.getObjectByName(n)?.removeFromParent();
    // the longsword in his right hand
    this.sword = own(xt.Longsword.clone());   // (its own materials: his hurt flash stays on his sword)
    const hand = this.g.bones.handR || this.g.bones.hand_R;
    if (hand) {
      hand.add(this.sword);
      const ws = hand.getWorldScale(V(0, 0, 0)).x || 1;
      this.sword.scale.setScalar(1.15 / ws);
      this.sword.position.set(0, 0.06 / ws, 0);
      this.sword.rotation.set(Math.PI / 2, 0, 0);
    }
    this.mats = [];
    rig.traverse((m) => { if (m.isMesh) (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => { if (!this.mats.includes(x)) this.mats.push(x); }); });
    // his horse, with wings
    const hr = src.getObjectByName('Horse_root');
    hr.removeFromParent();
    this.horse = new HorseModel(hr, { wings: xt.Wing, fx });   // (PS1 materials first, then the brighter paint)
    recolor(hr, vivid);
    this.horse.root.visible = false;
    scene.add(this.horse.root);
    this.hpMax = 70;
    this.pos = V(0, 0, 0);
    this.yaw = 0;
    this.state = 'dormant';
    this.t = 0;
    this.hooks = {};
    const e = {
      isBoss: true, boss: this, kind: 'warlord', T: { r: 1.0, scale: 1, h: 3.6, biome: 0, goo: 0xffc040, heavy: true, name: 'LORD GHARN' },
      pos: this.pos, vel: V(0, 0, 0), vy: 0, yaw: 0, hp: this.hpMax, state: 'dormant', dead: true, flash: 0, guarding: true, mats: this.mats, root: this.root,
    };
    Object.defineProperty(e, 'center', { get: () => this.pos.clone().add(V(0, 1.9, 0)) });
    this.e = e;
  }

  // the summit: centre, floor height, radius
  setup(c, y, r) { this.c = c.clone(); this.y = y; this.R = r; }

  appear(p, yaw) {
    this.pos.copy(p); this.yaw = yaw;
    this.root.visible = true;
    this.state = 'intro';
    this.g.play('Taunt', 0.1);
    this.sync();
  }

  startFight() {
    const e = this.e;
    e.dead = false; e.hp = this.hpMax; e.guarding = true;
    this.phase2 = false;
    this.go('stalk');
    if (!this.enemies.list.includes(e)) this.enemies.list.push(e);
    this.hooks.hp?.(e.hp, this.hpMax);
  }

  go(s) { this.state = s; this.t = 0; this.struck = false; this.animN = null; this.e.state = s === 'beaten' ? 'dying' : 'boss'; }

  play(name, fade = 0.12) { const m = MOVES[name]; this.g.play(name, fade, (m?.ts || 1) * (this.phase2 ? 1.2 : 1)); }

  dur(name) { const a = this.g.acts[name]; return a ? a.getClip().duration / ((MOVES[name]?.ts || 1) * (this.phase2 ? 1.2 : 1)) : 0.6; }

  // ---------------------------------------------------------------- taking hits
  onHit(move, front, breaker, at, nx, nz) {
    const e = this.e;
    if (!['stalk', 'combo', 'recover', 'stagger', 'thrust', 'leap'].includes(this.state)) return;
    if (e.guarding && front) {
      if (move.charged) {   // a charged blow knocks the blade aside
        this.fx.sparks(at, 0xfff2b0, 18, 8);
        this.hooks.broken?.();
        this.stagger(1.7);
      } else {
        this.fx.sparks(at, 0xffffff, 10, 5);
        this.hooks.clank?.();
        if (Math.random() < 0.4 && this.state === 'stalk') this.attack(['Slash'], true);   // the answer
        return;
      }
    }
    this.damage(move.dmg, at, nx, nz);
  }

  damage(n, at, nx = 0, nz = 0) {
    const e = this.e;
    e.hp -= n;
    e.flash = 0.16;
    this.pos.x += nx * 0.25; this.pos.z += nz * 0.25;
    this.hooks.hurt?.();
    if (!this.phase2 && e.hp <= this.hpMax / 2) { this.phase2 = true; this.hooks.phase2?.(); this.go('stalk'); this.e.guarding = true; this.safeT = 1.2; }
    this.hooks.hp?.(Math.max(0, e.hp), this.hpMax);
    if (e.hp <= 0) { e.hp = 0; this.beaten(); }
  }

  stagger(s) { this.go('stagger'); this.staggerT = s; this.e.guarding = false; this.g.play('Hurt', 0.05, 0.6); }

  beaten() {
    this.go('beaten');
    this.e.guarding = false;
    this.e.dead = true;
    this.g.play('Kneel', 0.25);
    this.hooks.dying?.();
    this.hooks.defeated?.();
  }

  // ---------------------------------------------------------------- the fight
  attack(list, quick = false) {
    this.go('combo');
    this.queue = list.slice();
    this.quick = quick;
    this.e.guarding = false;
    this.next();
  }

  next() {
    const name = this.queue.shift();
    this.cur = name; this.curT = 0; this.struck = false;
    this.g.play(name, 0.08, (MOVES[name].ts) * (this.phase2 ? 1.2 : 1) * (this.quick ? 1.35 : 1));
    this.curD = this.dur(name) / (this.quick ? 1.35 : 1);
    this.hooks.swing?.();
  }

  update(dt, player, t) {
    if (this.state === 'dormant') return;
    this.t += dt;
    const e = this.e, P = player.pos, d = Math.hypot(P.x - this.pos.x, P.z - this.pos.z), toP = Math.atan2(P.x - this.pos.x, P.z - this.pos.z);
    const turn = (k) => { this.yaw += wrap(toP - this.yaw) * (1 - Math.exp(-dt * k)); };
    const F = V(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    this.safeT = Math.max(0, (this.safeT || 0) - dt);
    switch (this.state) {
      case 'intro': break;
      case 'stalk': {
        e.guarding = true;
        turn(6);
        const sp = (this.phase2 ? 3.6 : 2.8) * dt;
        if (d > 2.6) { this.pos.addScaledVector(F, sp); this.anim('LockFwd'); } else this.anim('LockIdle');
        if (this.t > (this.phase2 ? 0.7 : 1.1) && this.safeT <= 0) {
          if (this.phase2 && d > 4 && d < 11 && Math.random() < 0.4) this.leap(player);
          else if (d > 4.2 && d < 8) this.attack(['LungeThrust']);
          else if (d <= 3.4) this.attack(Math.random() < 0.5 ? ['Slash', 'Backhand'] : this.phase2 ? ['Slash', 'Backhand', 'SpinSlash'] : ['Backhand', 'Overhead']);
          else this.t = 0.6;
        }
        break;
      }
      case 'combo': {
        this.curT += dt;
        const m = MOVES[this.cur], k = this.curT / this.curD;
        if (k < m.at) turn(this.quick ? 12 : 5);
        if (k > 0.15 && k < m.at + 0.1) this.pos.addScaledVector(F, (m.step / (this.curD * (m.at - 0.05))) * dt);
        if (!this.struck && k >= m.at) {
          this.struck = true;
          const dd = Math.hypot(P.x - this.pos.x, P.z - this.pos.z), dot = ((P.x - this.pos.x) * F.x + (P.z - this.pos.z) * F.z) / (dd || 1);
          if (dd < m.reach && dot > m.arc && Math.abs(P.y - this.y) < 2.2) player.hurt(m.dmg, this.pos.clone(), !!m.heavy);
          this.hooks.whoosh?.(m);
          this.fx.sparks(this.pos.clone().addScaledVector(F, 2).add(V(0, 1.4, 0)), 0xfff0c0, 6, 4);
        }
        if (k >= 1) {
          if (this.queue.length) this.next();
          else { this.go('recover'); this.g.play('LockIdle', 0.2); }
        }
        break;
      }
      case 'recover':   // open after a combo
        e.guarding = false;
        if (this.t > (this.phase2 ? 0.75 : 1.1)) this.go('stalk');
        break;
      case 'stagger':
        e.guarding = false;
        if (this.t > this.staggerT) this.go('stalk');
        break;
      case 'leap': {   // up and over, down on the hero: a shock ring
        const L = this.leapD, k = Math.min(1, this.t / 0.9);
        this.pos.lerpVectors(L.from, L.to, k);
        this.pos.y = this.y + Math.sin(k * Math.PI) * 4;
        turn(8);
        if (k >= 1 && !this.struck) {
          this.struck = true;
          this.pos.y = this.y;
          this.hooks.slam?.(this.pos.clone());
          for (const h of this.heroes?.(player) || [player]) {   // (everyone on the floor in reach, not just the one he leapt at)
            const dd = Math.hypot(h.pos.x - this.pos.x, h.pos.z - this.pos.z);
            if (dd < 4.2 && (h.grounded ?? true) && h.pos.y - this.y < 0.6) h.hurt(2, this.pos.clone(), true, true);   // (a shock along the floor: jump it, no shield stops it)
          }
        }
        if (this.t > 1.5) { this.go('recover'); this.g.play('LockIdle', 0.2); }
        break;
      }
      case 'beaten': break;
    }
    // keep to the summit
    if (this.c && this.state !== 'beaten') {
      const off = V(this.pos.x - this.c.x, 0, this.pos.z - this.c.z);
      if (off.length() > this.R - 1.5) { off.setLength(this.R - 1.5); this.pos.x = this.c.x + off.x; this.pos.z = this.c.z + off.z; }
      if (this.state !== 'leap') this.pos.y = this.y;
      // don't stand in the hero
      if (d < 1.7 && d > 0.01) { const push = (1.7 - d); this.pos.x -= Math.sin(toP) * push; this.pos.z -= Math.cos(toP) * push; }
    }
    e.yaw = this.yaw;
    this.sync();
    this.g.retime?.(this.pos, dt, 1.3);   // (his steps on the ground he really covers)
    this.g.mixer.update(dt);
    const f = Math.min(1, e.flash * 8);
    e.flash = Math.max(0, e.flash - dt);
    for (const m of this.mats) if (m.uniforms?.uFlash) m.uniforms.uFlash.value = f;
    // his blade glints while he guards
    if (e.guarding && this.state === 'stalk' && Math.random() < dt * 3) this.fx.sprite(this.sword.getWorldPosition(V(0, 0, 0)).add(V(0, 1.2, 0)), 0xffffff, { life: 0.2, size: 0.4 });
  }

  leap(player) {
    this.go('leap');
    this.e.guarding = false;
    const to = player.pos.clone(); to.y = this.y;
    this.leapD = { from: this.pos.clone(), to };
    this.g.play('LeapChop', 0.08, 0.75);
    this.hooks.leap?.();
  }

  anim(name) { if (this.animN !== name) { this.animN = name; this.g.play(name, 0.2); } }

  sync() {
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
  }
}
