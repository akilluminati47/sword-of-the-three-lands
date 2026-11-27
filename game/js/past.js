// The square, long ago (a flashback in Elder Bram's telling), as one timed film. Back then the three sigils burned in
// their braziers round the sword, and the square was full of folk. In a storm (his magic), Lord Gharn comes down out of the sky on his winged
// horse (only his bow on his back), gets off, and grabs the sword: it burns his hands, and his own darkness pours out
// over it, the curse. Bram (younger, at the stone) raises his staff: the sigils lift from the braziers and fly off to
// the three lands, where shrines rise out of the earth to hold them, and the seal climbs up round the stone as Gharn
// flees on his horse. Everything here is set up for the scene and put back after.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { puppet, ps1ify } from './puppet.js';
import { HorseModel } from './horse.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ss = (a, b, t) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
const GH_CLIPS = ['IdleRelaxed', 'Ride', 'Walk', 'Run', 'Sprint', 'Hurt', 'Taunt', 'Point', 'Raise'];
const GH_SIZE = 1.3;   // (his stride against the hero's)
// the timeline (seconds)
export const PAST = { land: 5.5, off: 6.6, atStone: 10.0, grab: 11.0, recoil: 12.4, cast: 15.5, sigils: 16.8, flare: 18.2, fly: 19.8, shrine: 22.4, lock: 24.4, seal: 25.6, mount: 26.6, gone: 31.0 };

export class SquarePast {
  constructor({ scene, world, fx, sfx, npcs, gharnScene, clips, heroRest, xt, colors, ground }) {
    Object.assign(this, { scene, world, fx, sfx, npcs, gharnScene, clips, heroRest, xt, colors, ground });
    this.on = false;
  }

  // set the stage (`hub`: where the square's floor is)
  build(hub) {
    const W = this.world, gy = this.ground(0, 0), sq = (x, z) => V(x, this.ground(x, z), z);
    this.T = 0; this.on = true; this.ev = {};
    this.stone = V(0, gy, 0);
    // what's put back after
    this.saved = {
      barrier: W.barrier.visible, barrierY: W.barrier.scale.y,
      braziers: W.braziers.map((b) => [b.flame.visible, b.glow.visible]),
      shrines: W.shrines.map((s) => ({ y: s.group.position.y, sigil: s.sigil.visible, glow: s.glow.visible, beam: s.beam.visible })),
    };
    W.barrier.visible = false;
    W.braziers.forEach((b) => { b.flame.visible = b.glow.visible = true; });
    W.shrines.forEach((s) => { s.group.position.y = s.y - 7; s.sigil.visible = s.glow.visible = s.beam.visible = false; });
    // the sigils themselves for the flight (the shrines' own stay hidden till each locks in)
    this.flyers = W.shrines.map((s) => {
      const m = s.sigil.clone(), g = s.glow.clone();
      g.material = s.glow.material.clone();
      m.visible = g.visible = false;
      this.scene.add(m, g);
      return { m, g, base: s.sigil.scale.clone(), gs: s.glow.scale.x, locked: false };
    });
    // Gharn and his winged horse, his own copies; only his bow (on his back), no blade
    const src = SkeletonUtils.clone(this.gharnScene);
    const rig = src.getObjectByName('Rig_gharn'), hr = src.getObjectByName('Horse_root'), bow = src.getObjectByName('Prop_Bow');
    rig.removeFromParent(); hr.removeFromParent();
    rig.position.set(0, 0, 0);
    ps1ify(rig);
    rig.traverse((m) => { if (m.isMesh) for (const x of [].concat(m.material)) if (/Gob Blade/.test(x.name)) x.visible = false; });
    this.gh = puppet(rig, this.clips, this.heroRest, GH_CLIPS, ['Hurt', 'Taunt', 'Point', 'Raise']);
    this.rig = rig;
    rig.updateMatrixWorld(true);
    const bone = (n) => this.gh.bones[n]?.getWorldPosition(V(0, 0, 0)) || V(0, 1, 0);
    if (bow) { const b = bow.clone(); ps1ify(b); b.position.set(0.05, bone('chest').y + 0.05, -0.4); b.rotation.set(0, 0, 0.6); b.scale.setScalar(1.25); rig.add(b); }
    this.horse = new HorseModel(hr, { wings: this.xt.Wing, fx: this.fx });
    this.seat = (this.horse.seat || V(0, 2.4, 0)).clone().sub(V(0, bone('hips').y - 0.04, 0));
    this.scene.add(this.horse.root); this.scene.add(rig);
    // where he lands and stands
    this.landAt = sq(7.5, 7.5);
    this.from = this.landAt.clone().add(V(60, 34, 55));
    this.hyaw = Math.atan2(this.landAt.x - this.from.x, this.landAt.z - this.from.z);
    this.standAt = sq(1.6, 1.9);
    this.exit = this.landAt.clone().add(V(-70, 40, -40));
    this.gh.play('Ride', 0.01);
    // the folk of the square back then, a crowd round the edges; Bram at the stone
    this.crowd = [];
    const bodies = ['wren', 'oska', 'tilda', 'kip', 'ollo'].filter((k) => this.npcs.pristine[k]);
    const ring = 12;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.3, r = ring + (i % 2) * 1.6, p = sq(Math.sin(a) * r, Math.cos(a) * r);
      const key = bodies[i % bodies.length], f = { key: 'past' + i, name: '', h: 1.5, voice: 1, color: '#fff', idle: 'IdleRelaxed' };
      const n = this.npcs.build(f, p, SkeletonUtils.clone(this.npcs.pristine[key]));
      if (!n) continue;
      n.root.rotation.y = Math.atan2(-p.x, -p.z);
      n.blob.visible = false;
      this.crowd.push(n);
    }
    const bp = sq(-2.6, 3.2), bram = this.npcs.build({ key: 'pastBram', name: '', h: 1.45, voice: 0.78, color: '#fff', idle: 'OldIdle' }, bp, SkeletonUtils.clone(this.npcs.pristine.bram));
    if (bram) { bram.root.rotation.y = Math.atan2(-bp.x, -bp.z); bram.blob.visible = false; this.bram = bram; }
    this.sync(0.016);
  }

  // the stage's people play their clips
  play(n, name, fade = 0.2) {
    const a = n.acts[name];
    if (!a || n.cur === a) return;
    a.reset().fadeIn(fade).play(); n.cur?.fadeOut(fade); n.cur = a;
  }

  tick(dt) {
    if (!this.on) return;
    const T = (this.T += dt), P = PAST, fx = this.fx, W = this.world;
    const once = (k, fn) => { if (!this.ev[k] && T >= P[k] - 1e-6) { this.ev[k] = true; fn(); } };
    const onceAt = (k, t, fn) => { if (!this.ev[k] && T >= t) { this.ev[k] = true; fn(); } };
    // the folk: idle, cower as he comes down, cheer a little when he flees
    onceAt('cower', 3.8, () => { for (const n of this.crowd) this.play(n, n.acts.Cower ? 'Cower' : 'Surprised', 0.25); this.sfx('surprise', { vol: 0.6 }); });
    once('land', () => { fx.dust(this.landAt.clone(), 18); this.sfx('land', { rate: 0.6, vol: 1.2 }); this.sfx('snort', { rate: 0.8 }); fx.shake = Math.max(fx.shake, 0.35); });
    once('off', () => { this.mounted = false; this.gh.play('Walk', 0.2); });
    once('atStone', () => this.gh.play('Raise', 0.15));
    once('grab', () => { this.sfx('fire', { rate: 1.3, vol: 1 }); this.sfx('gob_hurt', { rate: 0.8 }); });
    once('recoil', () => this.gh.play('Hurt', 0.06));
    once('cast', () => { if (this.bram) this.play(this.bram, 'Raise', 0.15); this.sfx('fairy', { rate: 0.6, vol: 0.9 }); });
    once('sigils', () => { W.braziers.forEach((b) => { b.flame.visible = b.glow.visible = false; }); this.sfx('whoosh', { rate: 1.1 }); });
    once('seal', () => { W.barrier.visible = true; W.barrier.scale.y = 0.01; this.sfx('gate', { vol: 0.9 }); for (const n of this.crowd) this.play(n, 'IdleRelaxed', 0.4); });
    once('mount', () => { this.mounted = true; this.gh.play('Ride', 0.1); this.sfx('snort', { rate: 1.2 }); });
    // his hands burn, his darkness pours over the sword
    const hilt = this.stone.clone().add(V(0, 1.55, 0));
    if (T >= P.grab && T < P.cast) {
      if (Math.random() < dt * 40) fx.sprite(hilt.clone().add(V((Math.random() - 0.5) * 0.4, Math.random() * 0.3, (Math.random() - 0.5) * 0.4)), Math.random() < 0.5 ? 0xff7020 : 0xffd040, { v: V(0, 1.2, 0), life: 0.4, size: 0.22 });
      const body = this.rig.position.clone().add(V(0, 1.3, 0));
      if (T >= P.recoil && Math.random() < dt * 30) { const p = body.clone().lerp(hilt, Math.random()); fx.sprite(p, Math.random() < 0.7 ? 0x2a1838 : 0x5a2a78, { v: hilt.clone().sub(body).multiplyScalar(0.6).add(V(0, 0.4, 0)), life: 0.9, size: 0.6, add: false }); }
    }
    if (T >= P.recoil && T < P.seal + 2 && Math.random() < dt * 12) fx.sprite(hilt.clone().add(V((Math.random() - 0.5) * 0.8, Math.random() * 1.4, (Math.random() - 0.5) * 0.8)), 0x2a1838, { v: V(0, 0.8, 0), life: 0.9, size: 0.6, add: false });
    // Bram's staff
    if (this.bram && T >= P.cast && T < P.shrine && Math.random() < dt * 30) fx.sprite(this.bram.pos.clone().add(V((Math.random() - 0.5) * 0.4, 2.0, (Math.random() - 0.5) * 0.4)), 0xc9a8ff, { v: V(0, 1.3, 0), life: 0.5, size: 0.16 });
    // the sigils: they rise out of the braziers spinning, flare and lock in the air over them; then away, high over the
    // land, each to hover over its shrine as it rises; then down into it, a second flare as it locks there
    once('flare', () => { this.sfx('sigil', { rate: 0.8 }); this.sfx('magic', { rate: 0.7, vol: 0.8 }); fx.shake = Math.max(fx.shake, 0.2); });
    once('fly', () => this.sfx('whoosh', { rate: 0.8, vol: 1.1 }));
    if (T >= P.sigils && this.flyers) W.shrines.forEach((s, k) => {
      const f = this.flyers[k];
      if (f.locked) return;
      const b = W.braziers[k].flame.getWorldPosition(V(0, 0, 0)), hover = b.clone().add(V(0, 2.4, 0)), seat = V(s.x, s.y + 2.3, s.z), over = seat.clone().add(V(0, 2.6, 0));
      let p, sc = 1, spin = 3, glow = 1;
      if (T < P.fly) {   // up, then the flare: a pulse of light, locked still in the air
        const r = ss(P.sigils, P.flare, T), fl = T >= P.flare ? Math.exp(-(T - P.flare) * 3.5) : 0;
        p = b.clone().lerp(hover, r).add(V(0, Math.sin(T * 3 + k) * 0.06 * r, 0));
        sc = 0.5 + 0.5 * r + fl * 0.45; spin = 2 + r * 7 * (1 - fl * 0.8); glow = 0.6 + r * 0.6 + fl * 2.2;
        if (T >= P.flare && !this.ev['flare' + k]) { this.ev['flare' + k] = true; fx.ring(hover.clone(), this.colors[k], 3.4, 0.55); fx.ring(hover.clone(), 0xffffff, 2.2, 0.4); fx.sparks(hover.clone(), this.colors[k], 16, 6); fx.sprite(hover.clone(), 0xffffff, { life: 0.3, size: 3 }); }
      } else {   // the flight: a high arc out to its land, hovering over the shrine, then down into the seat
        const u = Math.min(1, Math.max(0, (T - P.fly - k * 0.3) / 2.5)), e = u * u * (3 - 2 * u);
        p = hover.clone().lerp(over, e).add(V(0, Math.sin(u * Math.PI) * 18, 0));
        if (u >= 1) { const d = ss(P.lock - 0.45, P.lock, T); p = over.clone().lerp(seat, d).add(V(0, Math.sin(T * 2.5 + k) * 0.08 * (1 - d), 0)); }
        spin = u < 1 ? 9 : 4 + 8 * ss(P.lock - 0.45, P.lock, T);
        if (u > 0 && u < 1 && Math.random() < dt * 40) fx.sprite(p.clone(), this.colors[k], { v: V(0, 0, 0), life: 0.55, size: 0.9 });
        if (T >= P.lock) {   // locked in: the shrine's own sigil takes over with a flare
          f.locked = true; f.m.visible = f.g.visible = false;
          s.sigil.visible = s.glow.visible = true;
          fx.ring(seat.clone(), this.colors[k], 3.6, 0.5); fx.ring(seat.clone(), 0xffffff, 2.4, 0.35); fx.sparks(seat.clone(), this.colors[k], 18, 6); fx.sprite(seat.clone(), 0xffffff, { life: 0.3, size: 3.2 });
          if (k === 0) { this.sfx('sigil', { rate: 0.95 }); this.sfx('clank', { rate: 1.3, vol: 0.6 }); }
          return;
        }
      }
      f.m.visible = f.g.visible = true;
      f.m.position.copy(p); f.g.position.copy(p);
      f.m.rotation.y += dt * spin;
      f.m.scale.copy(f.base).multiplyScalar(sc);
      f.g.scale.setScalar(f.gs * glow);
    });
    // the shrines rise out of the earth to catch them
    W.shrines.forEach((s) => {
      const r = ss(P.shrine - 1.5, P.shrine + 1.9, T);
      s.group.position.y = s.y - 7 * (1 - r);
      if (r > 0 && r < 1 && Math.random() < dt * 20) fx.dust(V(s.x + (Math.random() - 0.5) * 7, s.y, s.z + (Math.random() - 0.5) * 7), 2, 0x8a7a5a);
    });
    // the seal climbs up round the stone
    if (T >= P.seal) W.barrier.scale.y = Math.max(0.01, ss(P.seal, P.seal + 2.6, T));
    this.sync(dt);
  }

  sync(dt) {
    const T = this.T, P = PAST, t = this.horse;
    // the horse: down out of the sky to the landing, standing, then up and away
    let hp, fly = 0, beat = null;
    if (T < P.land) { const u = ss(0, P.land, T); hp = this.from.clone().lerp(this.landAt, u); hp.y = this.landAt.y + (this.from.y - this.landAt.y) * (1 - u) * (1 - u); fly = T < P.land - 0.3 ? 1 : 0.3; }
    else if (T < P.mount + 0.5) { hp = this.landAt.clone(); }
    else { const u = ss(P.mount + 0.5, P.gone, T); hp = this.landAt.clone().lerp(this.exit, u); hp.y += u * u * 30; fly = 1; }
    const yaw = T < P.mount ? this.hyaw : Math.atan2(this.exit.x - this.landAt.x, this.exit.z - this.landAt.z);
    t.root.position.copy(hp); t.root.rotation.y = yaw;
    t.animate(dt, fly ? 0 : T < P.land + 0.6 ? 2 : 0, T * 1.3, { fly, beat, flap: 1.3 });
    // Gharn: in the saddle, or walking to the stone and back
    const seatW = (p, y) => p.clone().add(this.seat.clone().applyAxisAngle(V(0, 1, 0), y));
    if (T < P.off || T >= P.mount) { this.rig.position.copy(seatW(hp, yaw)); this.rig.rotation.y = yaw; }
    else {
      const walkIn = ss(P.off, P.atStone, T), back = ss(P.seal, P.mount, T);
      const p = this.landAt.clone().add(V(0.9, 0, -0.6)).lerp(this.standAt, walkIn).lerp(this.landAt, back);
      p.y = this.ground(p.x, p.z);
      this.rig.position.copy(p);
      const to = T < P.seal ? this.stone.clone().sub(p) : this.landAt.clone().sub(p);
      this.rig.rotation.y = Math.atan2(to.x, to.z);
      if ((!this.ev.atStone || T >= P.seal) && !this.ev.mount) this.gh.pace(p, dt, GH_SIZE);   // (keyed to the event: a hair under its time, the walk would win the frame back from the raise)   // (to the stone and back at the pace he covers it)
    }
    this.gh.mixer.update(dt);
    for (const n of [...this.crowd, this.bram]) if (n) { n.mixer.update(dt); n.root.position.copy(n.pos); }
  }

  gharnAt() { return this.rig.position.clone().add(V(0, 1.6, 0)); }

  teardown() {
    if (!this.on) return;
    this.on = false;
    const W = this.world, S = this.saved;
    W.barrier.visible = S.barrier; W.barrier.scale.y = S.barrierY;
    W.braziers.forEach((b, i) => { b.flame.visible = S.braziers[i][0]; b.glow.visible = S.braziers[i][1]; });
    W.shrines.forEach((s, i) => { s.group.position.y = S.shrines[i].y; s.sigil.visible = S.shrines[i].sigil; s.glow.visible = S.shrines[i].glow; s.beam.visible = S.shrines[i].beam; });
    for (const f of this.flyers || []) { this.scene.remove(f.m, f.g); f.g.material.dispose(); }
    this.flyers = null;
    this.scene.remove(this.horse.root); this.scene.remove(this.rig);
    for (const n of [...this.crowd, this.bram]) if (n) { this.scene.remove(n.root); this.scene.remove(n.blob); }
    this.crowd = []; this.bram = null;
  }
}
