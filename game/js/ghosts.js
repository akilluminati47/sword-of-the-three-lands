// The Supper Sisters: three lantern ghosts (ghost.glb, Blender-built) who serve Gharn's table.
// They drift unseen, show themselves to strike, and can only be hurt once knocked reeling:
//   WICK   - an arrow (or a sword cut) while she's showing knocks her down
//   TALLOW - shows up with two fakes; only the real one's lantern burns
//   EMBER  - her lantern bats arrows and blades away; block her fireball so it flies back at her
// One at a time; snickers when they show, swooshes when they move, a wail when they go.
import * as THREE from 'three';
import { ps1Mat } from './ps1.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const wrap = (a) => (Number.isFinite(a) ? a - Math.PI * 2 * Math.round(a / (Math.PI * 2)) : 0);
export const SISTERS = [
  { name: 'WICK', color: 0xff8a7a, flame: 0xff5a30, hp: 6, style: 'swoop', voice: 1.0 },
  { name: 'TALLOW', color: 0x8ab8ff, flame: 0x7ad0ff, hp: 6, style: 'decoy', voice: 1.15 },
  { name: 'EMBER', color: 0xc890ff, flame: 0xffa040, hp: 7, style: 'fire', voice: 0.9 },
];

export class Ghosts {
  constructor(scene, fx, enemies, proj, sfx, gltf) {
    Object.assign(this, { scene, fx, enemies, proj, sfx });
    this.tpl = gltf.scene.getObjectByName('Ghost');
    this.tpl.removeFromParent();
    this.hooks = {};
    this.active = false;
    this.list = [];
  }

  model(D, decoy = false) {
    const g = this.tpl.clone(true);
    const mats = [];
    g.traverse((o) => {
      if (!o.isMesh) return;
      const src = o.material;
      if (src.map) { src.map.colorSpace = THREE.NoColorSpace; src.map.magFilter = src.map.minFilter = THREE.NearestFilter; src.map.generateMipmaps = false; }
      const glow = /Eye|Flame/.test(src.name);
      const color = /Flame/.test(src.name) ? (decoy ? 0x303040 : D.flame) : /Eye/.test(src.name) ? 0xfff2c0 : /Cloak/.test(src.name) ? D.color : src.map ? 0xffffff : src.color.clone().convertLinearToSRGB();
      const m = ps1Mat({ map: glow ? null : src.map, color, emissive: glow, transparent: true, depthWrite: true, fog: !glow, side: THREE.DoubleSide });
      o.material = m;
      o.frustumCulled = false;
      mats.push(m);
    });
    const N = (n) => g.getObjectByName(n);
    return { g, mats, body: N('Ghost_Body'), hood: N('Ghost_Hood'), armL: N('Ghost_ArmL'), armR: N('Ghost_ArmR'), lantern: N('Ghost_Lantern'), flame: N('Ghost_Flame') };
  }

  // the three of them circling the table for the cutscene; talking one snickers
  preview(room, y) {
    this.room = room;
    this.y = y;
    this.pv = SISTERS.map((D, k) => ({ D, k, m: this.model(D), a: (k / 3) * Math.PI * 2 }));
    for (const p of this.pv) { this.scene.add(p.m.g); for (const mat of p.m.mats) mat.uniforms.uOpacity.value = 0; }
    this.talking = -1;
  }

  updatePreview(dt, t) {
    if (!this.pv) return;
    for (const p of this.pv) {
      p.a += dt * 0.5;
      const c = this.room.c, talk = this.talking === p.k;
      p.op = Math.min(1, (p.op || 0) + dt * 0.8);
      for (const mat of p.m.mats) mat.uniforms.uOpacity.value = p.op;
      p.m.g.position.set(c.x + Math.cos(p.a) * 3.6, this.y + 1.1 + Math.sin(t * 2 + p.k) * 0.15 + (talk ? 0.3 : 0), c.z + Math.sin(p.a) * 3.6);
      p.m.g.rotation.y = Math.atan2(-Math.cos(p.a), -Math.sin(p.a)) + (talk ? Math.sin(t * 3) * 0.2 : 0);
      if (p.m.hood) p.m.hood.rotation.x = talk ? Math.sin(t * 22) * 0.08 - 0.12 : 0;
      if (p.m.armL) p.m.armL.rotation.x = talk ? -0.8 + Math.sin(t * 8) * 0.3 : Math.sin(t * 2 + p.k) * 0.15;
      if (p.m.lantern) p.m.lantern.rotation.x = Math.sin(t * 3.1 + p.k) * 0.35;
    }
  }

  endPreview() { for (const p of this.pv || []) this.scene.remove(p.m.g); this.pv = null; }

  // the hall: center, floor height, half size
  start(room, y) {
    this.room = room;
    this.y = y;
    this.active = true;
    this.k = 0;
    this.spawnSister(0);
  }

  spawnSister(k) {
    const D = SISTERS[k], m = this.model(D);
    this.scene.add(m.g);
    const c = this.room.c;
    const s = {
      D, m, k, hp: D.hp, state: 'show', t: 0, op: 0, pos: V(c.x + rnd(-4, 4), this.y, c.z + rnd(-4, 4)), yaw: 0, decoys: [], swing: 0,
    };
    const e = {
      isBoss: true, boss: { onHit: (...a) => this.onHit(s, ...a) }, kind: 'ghost', T: { r: 0.7, scale: 1, h: 2.2, biome: 0, goo: D.color, heavy: false, name: D.name },
      pos: s.pos, vel: V(0, 0, 0), vy: 0, yaw: 0, hp: D.hp, state: 'boss', dead: false, flash: 0, guarding: false, mats: m.mats, root: m.g,
    };
    Object.defineProperty(e, 'center', { get: () => s.pos.clone().add(V(0, s.state === 'reel' ? 0.9 : 1.6, 0)) });
    s.e = e;
    this.enemies.list.push(e);
    this.list.push(s);
    this.cur = s;
    this.sfx('ghost_laugh', { at: s.pos, rate: D.voice });
    this.sfx('ghost_swoosh', { at: s.pos });
    this.hooks.appear?.(s);
  }

  go(s, st) { s.state = st; s.t = 0; s.done = false; }

  // ---------------------------------------------------------------- hits
  onHit(s, move, front, breaker, at) {
    if (s.state === 'die') return;
    const showing = ['show', 'swoop', 'throw', 'gloat'].includes(s.state);
    if (s.state === 'reel') { this.damage(s, move.dmg, at); return; }
    if (!showing) return;
    if (s.D.style === 'fire' && !move.reflected) {   // her lantern bats it away
      this.fx.sparks(at, s.D.flame, 10, 5);
      this.sfx('clank', { at: s.pos, rate: 1.4 });
      this.hooks.block?.(s);
      return;
    }
    this.damage(s, 1, at);
    if (s.hp > 0 && s.state !== 'drift') this.reel(s);
  }

  reel(s) {
    this.go(s, 'reel');
    s.e.dead = false;
    this.clearDecoys(s);
    this.sfx('ghost_swoosh', { at: s.pos, rate: 0.8 });
    this.hooks.reel?.(s);
  }

  damage(s, n, at) {
    const half = s.D.hp / 2;
    if (!s.halved && s.hp - n <= half) {   // half: she stops reeling and fades off laughing; knock her down again
      s.hp = half;
      s.e.hp = s.hp;
      s.halved = true;
      s.e.flash = 0.2;
      this.fx.sparks(at, s.D.color, 14, 6);
      this.hooks.hit?.(s);
      this.go(s, 'drift');
      this.clearDecoys(s);
      this.sfx('ghost_laugh', { at: s.pos, rate: s.D.voice });
      this.hooks.recover?.(s);
      return;
    }
    s.hp -= n;
    s.e.hp = s.hp;
    s.e.flash = 0.14;
    this.fx.sparks(at, s.D.color, 12, 6);
    this.fx.sparks(at, 0xffffff, 5, 4);
    this.hooks.hit?.(s);
    if (s.hp <= 0) {
      this.go(s, 'die');
      s.e.dead = true;
      this.clearDecoys(s);
      this.sfx('ghost_die', { at: s.pos, rate: s.D.voice });
      this.hooks.dying?.(s);
    }
  }

  // ---------------------------------------------------------------- decoys (Tallow)
  makeDecoys(s, player) {
    this.clearDecoys(s);
    for (let i = 0; i < 2; i++) {
      const m = this.model(s.D, true);
      const a = Math.random() * Math.PI * 2;
      const p = player.pos.clone().add(V(Math.cos(a) * rnd(4.5, 6.5), 0, Math.sin(a) * rnd(4.5, 6.5)));
      this.clamp(p);
      p.y = this.y;
      m.g.position.copy(p);
      this.scene.add(m.g);
      s.decoys.push({ m, p, op: 0 });
    }
  }

  clearDecoys(s) {
    for (const d of s.decoys) { this.fx.sparks(d.p.clone().add(V(0, 1.5, 0)), s.D.color, 8, 3); this.scene.remove(d.m.g); }
    s.decoys = [];
  }

  // arrows that hit a fake: puff, a giggle
  onArrow(p) {
    if (!this.active) return false;
    for (const s of this.list) for (const d of s.decoys) {
      if (p.pos.distanceTo(d.p.clone().add(V(0, 1.4, 0))) < 0.8) {
        this.sfx('ghost_laugh', { at: s.pos, rate: s.D.voice * 1.2 });
        this.fx.sparks(d.p.clone().add(V(0, 1.4, 0)), 0xffffff, 10, 4);
        this.scene.remove(d.m.g);
        s.decoys = s.decoys.filter((x) => x !== d);
        this.hooks.fake?.(s);
        return true;
      }
    }
    return false;
  }

  clamp(p) {
    const c = this.room.c;
    const h = (this.room.h || 8) - 1.2;
    p.x = Math.max(c.x - h, Math.min(c.x + h, p.x));
    p.z = Math.max(c.z - h, Math.min(c.z + h, p.z));
  }

  // ---------------------------------------------------------------- brain
  update(dt, player, t) {
    if (!this.active) return;
    for (const s of this.list) this.think(s, dt, player, t);
    this.list = this.list.filter((s) => !s.gone);
  }

  think(s, dt, player, t) {
    s.t += dt;
    s.sumT = (s.sumT ?? -4) + dt;   // (the call for one of Gharn's skeletons: every so often, instead of a strike)
    const e = s.e, D = s.D, hurt = 1 - s.hp / D.hp;
    const toP = Math.atan2(player.pos.x - s.pos.x, player.pos.z - s.pos.z), dP = Math.hypot(player.pos.x - s.pos.x, player.pos.z - s.pos.z);
    let opWant = 1, yOff = 0.6;
    switch (s.state) {
      case 'show': {   // fade in, face the hero, snicker; arrows land now
        s.yaw += wrap(toP - s.yaw) * (1 - Math.exp(-dt * 6));
        e.dead = false;
        if (!s.done) { s.done = true; if (D.style === 'decoy') this.makeDecoys(s, player); }
        if (s.t > 1.9 - hurt * 0.6 && s.sumT > 11 - hurt * 3 && (this.hooks.summonOK?.() ?? false)) { s.sumT = 0; this.go(s, 'summon'); this.sfx('ghost_laugh', { at: s.pos, rate: D.voice * 0.8 }); break; }
        if (s.t > 1.9 - hurt * 0.6) this.go(s, D.style === 'fire' ? 'throw' : 'swoop'), (s.target = player.pos.clone()), this.sfx('ghost_swoosh', { at: s.pos, rate: D.voice });
        break;
      }
      case 'summon': {   // the lantern up, and one of the table's old guests claws up out of the floor by the hero
        s.yaw += wrap(toP - s.yaw) * (1 - Math.exp(-dt * 6));
        s.swing = -Math.min(1.4, s.t * 3);
        if (!s.done && s.t > 0.6) { s.done = true; this.hooks.summon?.(s, player.pos.clone()); }
        if (s.t > 1.5) this.go(s, 'drift');
        break;
      }
      case 'swoop': {   // dash through the hero, lantern swinging
        const dx = s.target.x - s.pos.x, dz = s.target.z - s.pos.z, d = Math.hypot(dx, dz);
        s.yaw += wrap(Math.atan2(dx, dz) - s.yaw) * (1 - Math.exp(-dt * 8));
        const sp = 9 + hurt * 3;
        if (d > 0.4) { s.pos.x += dx / d * sp * dt; s.pos.z += dz / d * sp * dt; }
        s.swing = Math.sin(s.t * 18) * 0.9;
        if (!s.struck && dP < 1.3) { s.struck = true; player.hurt(1, s.pos, false); }
        if (s.t > 1.1 || d < 0.4) { s.struck = false; this.clearDecoys(s); this.go(s, 'drift'); }
        break;
      }
      case 'throw': {   // Ember lifts her lantern and lobs fire
        s.yaw += wrap(toP - s.yaw) * (1 - Math.exp(-dt * 8));
        s.swing = -Math.min(1.4, s.t * 3);
        if (!s.done && s.t > 0.55) {
          s.done = true;
          const n = hurt > 0.4 ? 2 : 1;
          const from = s.pos.clone().add(V(Math.sin(s.yaw) * 0.6, 1.5, Math.cos(s.yaw) * 0.6));
          for (let i = 0; i < n; i++) {
            const tg = player.pos.clone().add(V(0, 0.7, 0)), dir = tg.sub(from).normalize();
            const a = (i - (n - 1) / 2) * 0.22, c = Math.cos(a), sn = Math.sin(a);
            const v = V(dir.x * c - dir.z * sn, dir.y, dir.x * sn + dir.z * c).multiplyScalar(11);
            this.proj.fire(from, v, { color: D.flame, dmg: 1, owner: e, r: 0.42, life: 3.5 });
          }
          this.sfx('fire', { at: s.pos, rate: 0.8 });
          this.hooks.fire?.(s);
        }
        if (s.t > 0.9) this.go(s, 'gloat');
        break;
      }
      case 'gloat':   // stays to watch the fire land (and gets it back in the face)
        s.yaw += wrap(toP - s.yaw) * (1 - Math.exp(-dt * 4));
        s.swing *= Math.exp(-dt * 3);
        if (s.t > 1.8) this.go(s, 'drift');
        break;
      case 'drift': {   // unseen, gliding to somewhere new
        opWant = 0.1;
        e.dead = true;
        if (!s.dest || s.t < dt * 1.5) { const a = Math.random() * Math.PI * 2; s.dest = player.pos.clone().add(V(Math.cos(a) * rnd(4.5, 7), 0, Math.sin(a) * rnd(4.5, 7))); this.clamp(s.dest); }
        const dx = s.dest.x - s.pos.x, dz = s.dest.z - s.pos.z, d = Math.hypot(dx, dz);
        if (d > 0.3) { s.pos.x += dx / d * 4 * dt; s.pos.z += dz / d * 4 * dt; s.yaw += wrap(Math.atan2(dx, dz) - s.yaw) * (1 - Math.exp(-dt * 4)); }
        if (s.t > 2.6 - hurt) { this.go(s, 'show'); this.sfx('ghost_laugh', { at: s.pos, rate: D.voice }); this.hooks.appear?.(s); }
        break;
      }
      case 'reel':   // knocked down, spinning low: hit her!
        yOff = 0.05;
        s.yaw += dt * 5;
        e.dead = false;
        if (s.t > 3.4) { this.go(s, 'drift'); this.sfx('ghost_laugh', { at: s.pos, rate: D.voice * 0.9 }); }
        break;
      case 'die':
        yOff = 0.6 + s.t * 2;
        s.yaw += dt * (8 + s.t * 10);
        opWant = 0;
        if (Math.random() < dt * 30) this.fx.sprite(s.pos.clone().add(V(rnd(-0.5, 0.5), 1 + s.t * 2, rnd(-0.5, 0.5))), D.color, { v: V(0, 2, 0), life: 0.6, size: 0.5 });
        if (s.t > 1.6 && !s.gone) {
          s.gone = true;
          this.scene.remove(s.m.g);
          this.fx.ring(s.pos.clone().add(V(0, 1, 0)), D.color, 4, 0.6);
          this.enemies.list = this.enemies.list.filter((x) => x !== e);
          this.hooks.defeated?.(s);
          if (s.k < 2) setTimeout(() => this.active && this.spawnSister(s.k + 1), 1200);
          else { this.active = false; this.hooks.allDone?.(); }
        }
        break;
    }
    this.clamp(s.pos);
    // fade, float, sway
    s.op += (opWant - s.op) * (1 - Math.exp(-dt * 5));
    const m = s.m, f = Math.min(1, e.flash * 8);
    e.flash = Math.max(0, e.flash - dt);
    for (const mat of m.mats) { mat.uniforms.uOpacity.value = s.op; mat.uniforms.uFlash.value = f; }
    m.g.position.set(s.pos.x, this.y + yOff + Math.sin(t * 2.2 + s.k) * 0.12, s.pos.z);
    m.g.rotation.y = s.yaw;
    if (m.body) { m.body.rotation.x = s.state === 'swoop' ? 0.35 : s.state === 'reel' ? -0.5 : Math.sin(t * 1.7) * 0.06; m.body.rotation.z = Math.sin(t * 1.3 + s.k) * 0.08; }
    if (m.hood) m.hood.rotation.x = ['show', 'gloat'].includes(s.state) ? Math.sin(t * 22) * 0.06 - 0.1 : 0;   // snicker shake
    if (m.armR) m.armR.rotation.x = s.swing;
    if (m.armL) m.armL.rotation.x = s.state === 'show' ? -0.6 + Math.sin(t * 9) * 0.2 : Math.sin(t * 2 + 1) * 0.15;
    if (m.lantern) m.lantern.rotation.x = Math.sin(t * 3.1) * 0.35 - s.swing * 0.5;
    if (m.flame) m.flame.scale.set(1, 1 + Math.sin(t * 17 + s.k) * 0.25, 1);
    for (const d of s.decoys) {
      d.op += (1 - d.op) * (1 - Math.exp(-dt * 5));
      for (const mat of d.m.mats) mat.uniforms.uOpacity.value = d.op;
      d.m.g.position.set(d.p.x, this.y + 0.6 + Math.sin(t * 2.2 + d.p.x) * 0.12, d.p.z);
      d.m.g.rotation.y = Math.atan2(player.pos.x - d.p.x, player.pos.z - d.p.z);
    }
  }
}
