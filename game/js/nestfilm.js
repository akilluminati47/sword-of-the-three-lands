// The Eyrie, long ago (a flashback in Elder Bram's telling of the Cradle), as one timed film, like past.js's square.
// Three hatchlings tumble about the nest under their mother's beak. She flies off to find them supper; a storm comes
// up, and out of it Lord Gharn on his winged horse, with two goblins and a lot of sacks. A chase round the nest: one,
// two, three in the bag. "That's the lot, boss!" (It isn't: a goblin can't count past three, and there's a fourth egg,
// gold, under the straw.) Off they go; she comes home to three empty shells. All put back after.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { puppet, ps1ify } from './puppet.js';
import { HorseModel } from './horse.js';
import { ps1Mat } from './ps1.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ss = (a, b, t) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
const PI2 = Math.PI * 2;
// the timeline (seconds)
export const NEST = { away: 7.6, ride: 10.2, land: 13.2, run: 13.8, bags: [16.4, 17.8, 19.2], glint: 21.0, mount: 23.8, off: 24.6, gone: 27.2, home: 27.6, down: 30.2, cry: 31.4, end: 36 };

export class NestFilm {
  constructor(o) { Object.assign(this, o); this.on = false; this.T = 0; }   // { scene, world, fx, sfx, drift, flock, egg, grunts, gharnScene, clips, heroRest, xt, mother }

  build() {
    const E = this.drift.eyrie, C = this.C = E.c.clone(), a = this.a = E.a + 0.4;
    this.T = 0; this.on = true; this.ev = {};
    this.at = (ang, r, y = 0) => V(C.x + Math.sin(ang) * r, C.y + y, C.z + Math.cos(ang) * r);
    this.eggWas = this.egg.visible; this.egg.visible = false;
    for (const c of this.flock.list) c.hide();
    this.m0 = this.at(a, 4.6); this.mAway = this.at(a, 70, 34);
    // Gharn and his winged horse: his own copies, the bow on his back
    const src = SkeletonUtils.clone(this.gharnScene), rig = src.getObjectByName('Rig_gharn'), hr = src.getObjectByName('Horse_root');
    rig.removeFromParent(); hr.removeFromParent(); rig.position.set(0, 0, 0); ps1ify(rig);
    rig.traverse((m) => { if (m.isMesh) for (const x of [].concat(m.material)) if (/Gob Blade/.test(x.name)) x.visible = false; });
    this.gh = puppet(rig, this.clips, this.heroRest, ['IdleRelaxed', 'Ride', 'Point', 'Taunt'], ['Point', 'Taunt']);
    this.rig = rig; rig.updateMatrixWorld(true);
    this.horse = new HorseModel(hr, { wings: this.xt.Wing, fx: this.fx });
    this.seat = (this.horse.seat || V(0, 2.4, 0)).clone().sub(V(0, (this.gh.bones.hips?.getWorldPosition(V(0, 0, 0)) || V(0, 1, 0)).y - 0.04, 0));
    this.scene.add(this.horse.root, rig);
    this.gh.play('Ride', 0.01);
    this.hA = a - 2.1; this.hAt = this.at(this.hA, 4.9); this.hFrom = this.at(this.hA - 0.5, 80, 30); this.hTo = this.at(this.hA + 1.1, 100, 46);
    // two goblins, each with a sack
    this.gobs = [0, 1].map((i) => {
      const k = this.grunts.spawn('goblin', this.hAt.clone(), { yaw: 0 });
      if (!k) return null;
      k.e.dead = true; k.root.visible = false;   // (a prop: no lock-on, no hits)
      const s = new THREE.Group(), m = ps1Mat({ color: 0x9a7444 }), bag = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 1), m), neck = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.3, 6), m);
      neck.position.y = 0.42; neck.rotation.x = Math.PI; s.add(bag, neck); s.visible = false; this.scene.add(s);
      return { k, s, bag, i, n: 0, cur: '' };
    }).filter(Boolean);
    this.tick(0.001);
  }

  clip(g, name, fade = 0.12) { if (g.cur === name) return; g.cur = name; g.k.g.play(name, fade); }

  tick(dt, drive = true) {
    if (!this.on) return;
    const T = (this.T += dt), N = NEST, C = this.C, M = this.mother, sfx = this.sfx, fx = this.fx;
    const once = (k, t, fn) => { if (!this.ev[k] && T >= t) { this.ev[k] = true; fn(); } };
    // ---- the mother: home, off to hunt, home again
    if (drive) {
      let p = this.m0.clone(), yaw = this.a + Math.PI, st = 'calm';
      if (T >= N.away && T < N.home) { const u = ss(N.away, N.away + 3, T); p = this.m0.clone().lerp(this.mAway, u); p.y = C.y + 34 * u * (1 + 0.2 * u) + Math.sin(u * Math.PI) * 2; yaw = this.a; st = T < N.away + 0.5 ? 'rise' : 'circle'; }
      else if (T >= N.home && T < N.down) { const u = ss(N.home, N.down, T); p = this.mAway.clone().lerp(this.m0, u); p.y = C.y + 34 * (1 - u) * (1 - u); st = u > 0.94 ? 'idle' : 'circle'; }
      else if (T >= N.down) { st = T < N.down + 0.9 ? 'idle' : 'calm'; }
      M.A ||= { c: C.clone(), y: C.y, rad: 6 };
      M.lift = 0; M.pos.copy(p); M.yaw = yaw; M.state = st; M.root.visible = !(T > N.away + 3.1 && T < N.home);
      M.show(dt, T);
    }
    once('up', N.away, () => { sfx('wingbeat', { rate: 0.7 }); sfx('pegasuscall', { rate: 0.7, vol: 0.7 }); fx.dust(this.m0.clone(), 14, 0xd8d0b8); });
    once('back', N.down - 0.15, () => { sfx('slam', { rate: 0.9, vol: 0.6 }); fx.dust(this.m0.clone(), 18, 0xd8d0b8); });
    once('cry', N.cry, () => { M.cry = 1.6; sfx('pegasuscall', { rate: 0.45, vol: 1 }); });
    // ---- the three: tumbling about, chased, gone
    this.flock.list.forEach((c, i) => {
      if (i > 2) { c.hide(); return; }
      const t1 = N.bags[i];
      if (T >= t1) { if (c.root.visible) { c.hide(); sfx('steal', { vol: 0.6, rate: 1.3 }); c.peepT = 0; fx.sprite(c.pos.clone().add(V(0, 0.5, 0)), 0xffffff, { life: 0.2, size: 0.9 }); const g = this.gobs[i % this.gobs.length]; if (g) g.n++; } return; }
      const run = T > N.run, w = run ? 3.4 : 0.8 + i * 0.16, ang = this.a + Math.PI + i * 2.1 + (run ? N.run * (0.8 + i * 0.16) + (T - N.run) * w : T * w) * (i === 1 && !run ? -1 : 1), rr = run ? 2.6 : 0.55 + 0.25 * Math.sin(T * 1.1 + i * 2);
      const q = this.at(ang, rr, run ? 0 : 0.2);
      c.at(q, ang + (i === 1 && !run ? -1 : 1) * Math.PI / 2); c.hop = run ? 1 : 0.55;
      if (Math.floor(T * (run ? 1.6 : 0.5) + i * 0.37) !== Math.floor((T - dt) * (run ? 1.6 : 0.5) + i * 0.37)) c.peep(sfx, { vol: run ? 0.5 : 0.35 });
      c.show(dt, T);
    });
    // ---- Gharn, down out of the storm and away into it
    const H = this.horse;
    let hp, yaw, fly = 0; const face = Math.atan2(C.x - this.hAt.x, C.z - this.hAt.z);
    if (T < N.ride) { hp = null; }
    else if (T < N.land) { const u = ss(N.ride, N.land, T); hp = this.hFrom.clone().lerp(this.hAt, u); hp.y = this.hAt.y + 30 * (1 - u) * (1 - u); yaw = Math.atan2(this.hAt.x - this.hFrom.x, this.hAt.z - this.hFrom.z); fly = u < 0.95 ? 1 : 0.3; }
    else if (T < N.off) { hp = this.hAt.clone(); yaw = face; }
    else { const u = ss(N.off, N.gone + 0.6, T); hp = this.hAt.clone().lerp(this.hTo, u * u); hp.y = this.hAt.y + 46 * u * u + Math.sin(u * Math.PI) * 5; yaw = Math.atan2(this.hTo.x - this.hAt.x, this.hTo.z - this.hAt.z); fly = 1; }
    const there = !!hp && T < N.gone + 0.6;
    H.root.visible = this.rig.visible = there;
    if (there) {
      this.yaw = this.yaw === undefined ? yaw : this.yaw + Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)) * (1 - Math.exp(-dt * 5));
      H.root.position.copy(hp); H.root.rotation.y = this.yaw; H.animate(dt, 0, T * 1.3, { fly, flap: 1.3 });
      this.rig.position.copy(hp).add(this.seat.clone().applyAxisAngle(V(0, 1, 0), this.yaw)); this.rig.rotation.y = this.yaw;
      this.gh.mixer.update(dt);
    }
    once('land', N.land - 0.1, () => { sfx('land', { rate: 0.6, vol: 1.2 }); sfx('snort', { rate: 0.8 }); fx.dust(this.hAt.clone(), 18, 0xd8d0b8); fx.shake = Math.max(fx.shake, 0.35); });
    once('off', N.off, () => { sfx('wingbeat', { rate: 0.8, vol: 1.2 }); sfx('gob_grunt', { rate: 1.1 }); fx.dust(this.hAt.clone(), 18, 0xd8d0b8); });
    // ---- the goblins: off the horse, round and round, back with the sacks
    for (const g of this.gobs) {
      const K = g.k, on = T >= N.run - 0.3 && T < N.mount + 0.5, side = g.i ? 1 : -1, by = this.at(this.hA + side * 0.22, 4.2);
      K.root.visible = on;
      let p = by.clone(), y = 0, name = 'IdleRelaxed';
      if (on) {
        const ang = this.a + Math.PI + g.i * 2.1 - 0.55 + N.run * (0.8 + g.i * 0.16) + (T - N.run) * 3.4;
        if (T < N.run + 0.7) { const u = ss(N.run - 0.3, N.run + 0.7, T); p = by.clone().lerp(this.at(ang, 2.6), u); y = Math.atan2(C.x - by.x, C.z - by.z); name = 'Run'; }
        else if (T < N.bags[2] + 0.15) { p = this.at(ang, 2.6); y = ang + Math.PI / 2; name = 'Run'; }
        else if (T < N.mount - 0.9) {   // both at the nest's edge, pleased with themselves
          if (!g.stop) { const e = this.egg.userData.a ?? 5.64, off = Math.atan2(Math.sin(this.hA - e), Math.cos(this.hA - e)); g.stop = this.at((Math.abs(off) < 1.1 ? e + (off < 0 ? -1.1 : 1.1) : this.hA) + side * 0.34, 2.75); }   // (clear of the fourth egg's close-up)
          if (!g.from) g.from = K.root.position.clone();
          const u = ss(N.bags[2] + 0.15, N.bags[2] + 1.1, T); p = g.from.clone().lerp(g.stop, u); y = u < 1 ? Math.atan2(g.stop.x - g.from.x, g.stop.z - g.from.z) : Math.atan2(this.hAt.x - p.x, this.hAt.z - p.z); name = u < 0.95 ? 'Run' : g.i ? 'Cheer' : 'Point';
        } else { const u = ss(N.mount - 0.9, N.mount + 0.3, T); p = (g.stop || by).clone().lerp(by, u); y = Math.atan2(by.x - p.x, by.z - p.z) || K.yaw || 0; name = 'Run'; if (u >= 1) K.root.visible = false; }
        p.y = C.y; K.pos?.copy?.(p); K.yaw = K.e.yaw = y; K.root.position.copy(p); K.root.rotation.y = y;
        this.clip(g, name); K.g.mixer.update(dt);
      }
      // the sack: on its back, wriggling once there's somebody in it; strapped behind Gharn as they go
      const gone = T >= N.mount + 0.2;
      g.s.visible = (on && K.root.visible) || (gone && there);
      const full = 0.55 + Math.min(2, g.n) * 0.3, wr = g.n ? Math.sin(T * 17 + g.i * 2) * 0.12 : 0;
      g.s.scale.set(full * (1 + wr), full * (1 - wr * 0.6), full);
      if (gone && there) { g.s.position.copy(H.root.position).add(V(side * 0.75, 1.5, -0.9).applyAxisAngle(V(0, 1, 0), this.yaw)); g.s.rotation.set(wr, this.yaw, side * 0.4); }
      else { g.s.position.copy(p).add(V(-Math.sin(y) * 0.45, 0.85, -Math.cos(y) * 0.45)); g.s.rotation.set(0, y, wr); }
      if (on && T > N.run + 0.5 && T < N.bags[2] && Math.floor(T * 1.3 + g.i * 0.5) !== Math.floor((T - dt) * 1.3 + g.i * 0.5)) sfx('gob_grunt', { rate: 1.2, vol: 0.6 });
    }
    // ---- the one they missed
    this.egg.visible = T >= N.glint - 0.4;
    once('glint', N.glint, () => { sfx('magic', { rate: 1.1, vol: 0.5 }); fx.sparks(this.egg.position.clone().add(V(0, 0.5, 0)), 0xffd060, 8, 1.5); });
  }

  // the camera, by the clock: [from, look, ease]
  cam() {
    const T = this.T, N = NEST, C = this.C, a = this.a, at = this.at;
    const orb = (ang, r, h, look, k = 3) => [at(ang, r, h), look, k];
    const nest = C.clone().add(V(0, 0.7, 0));
    if (T < N.away) return orb(a + Math.PI - 0.5 + T * 0.05, 4.6, 1.7, at(a, 1.4, 1.25));
    if (T < N.ride) return orb(a + Math.PI - 0.3, 5.0, 1.5, this.mother.pos.clone().add(V(0, 1.2, 0)), 4);
    if (T < N.run) return orb(this.hA + Math.PI + 0.45, 4.4, 1.6, (this.horse.root.visible ? this.horse.root.position : this.hFrom).clone().add(V(0, 1.7, 0)), 6);
    if (T < N.bags[2] + 0.6) return orb(this.hA + Math.PI * 0.62 + (T - N.run) * 0.12, 6.2, 3.1, nest, 5);
    if (T < N.glint - 0.5) return orb(this.hA + 0.95, 5.4, 1.9, at(this.hA, 3.4, 1.2), 5);
    if (T < N.mount - 0.2) { const e = this.egg.userData.a ?? 5.64; return orb(e + Math.sin(T * 0.3) * 0.15, 2.7, 1.3, this.egg.position.clone().add(V(0, 0.35, 0)), 9); }
    if (T < N.gone + 0.2) return orb(this.hA + Math.PI - 0.5, 5.2, 1.6, (T < N.gone ? this.horse.root.position : this.hTo).clone().add(V(0, 1.6, 0)), T < N.mount + 0.1 ? 99 : 5);
    if (T < N.down - 0.3) { const e = this.egg.userData.a ?? 5.64, u = T - N.gone; return orb(e + 0.25 - u * 0.06, 2.3 - u * 0.12, 0.95, this.egg.position.clone().add(V(0, 0.4, 0)), u < 0.25 ? 99 : 5); }   // ("a goblin cannot count past three")
    if (T < N.cry - 0.4) return orb(a + Math.PI + 0.6, 6.0, 2.2, this.mother.pos.clone().add(V(0, 1.3, 0)).lerp(nest, ss(N.down - 0.6, N.down + 0.6, T) * 0.35), 5);
    return orb(a + Math.PI + 0.6 + (T - N.cry) * 0.05, 4.6 + (T - N.cry) * 1.5, 1.7 + (T - N.cry) * 0.8, at(a, 1.8, 1.0), 2.5);
  }

  teardown() {
    if (!this.on) return;
    this.on = false; this.yaw = undefined;
    this.egg.visible = this.eggWas;
    this.flock.hide();
    this.scene.remove(this.horse.root, this.rig);
    for (const g of this.gobs) {
      this.scene.remove(g.k.root, g.s);
      this.grunts.enemies.list = this.grunts.enemies.list.filter((e) => e !== g.k.e);
      this.grunts.list = this.grunts.list.filter((x) => x !== g.k);
    }
    this.gobs = [];
    this.after?.();   // (the Gale Mother, back where she was: main.js)
  }
}
