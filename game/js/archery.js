// The Sunscar archery tournament (Saffron runs it; Oska takes you back for another go once you've won). Three rounds,
// each up on one of the dunes' mesas: five giant terracotta bullseyes stand out on the sand below (extras.glb
// Extra_Target), and you have eight arrows to break them. The ring an arrow strikes is its score (the ochre bullseye 10,
// then 8, 6, 4, the rim 2), each arrow left over is 3 more. Three local archers shoot their own cards. The crowd
// watches from behind the line (no fairies; only Oska's, who stands with them). A fire arrow? Oska shouts and the
// magic is gone till it's over. After the last round everyone lines up under the mesa for the crowd, and drinks.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { ps1Mat } from './ps1.js';
const own = (o) => { o.traverse((m) => { if (m.isMesh) m.material = Array.isArray(m.material) ? m.material.map((x) => x.clone()) : m.material.clone(); }); return o; };   // (a copied prop with its own materials)

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const RINGS = [[0.34, 10], [0.64, 8], [0.94, 6], [1.24, 4], [1.62, 2]];
export const ARROWS = 8, BONUS = 3;
export const ROUND_T = 30;   // (seconds a round: a rush, and no hero holds a lobby up by sitting on a mesa)
// on every tournament after the first: a goblin archer, recurve bow and all (goblins know their bows)
export const GOBLIN = { name: 'GRISKA', skill: 0.88, goblin: true };
export const RIVALS = [{ name: 'OLD MIRRA', skill: 0.8, body: 'tilda' }, { name: 'DUNE HAWK', skill: 0.72, body: 'oska' }, { name: 'SANDY', skill: 0.62, body: 'wren' }];
// where the five targets stand, per round: [distance out, across, swaying?]
const LAYOUT = [
  [[16, -6], [20, 5], [24, -1], [28, 8], [32, -9]],
  [[20, 7], [25, -8], [30, 2], [35, -3], [40, 9]],
  [[24, -10], [30, 6], [36, -2, 1], [42, 11], [48, -6, 1]],
];

export class Archery {
  constructor({ world, scene, fx, sfx, npcs, XT, glow, bow, grunts }) {
    Object.assign(this, { world, scene, fx, sfx, npcs, XT, glow, bow, grunts });
    this.defs = RIVALS;
    this.on = false;
    this.targets = []; this.bits = []; this.folk = []; this.hooks = {};
  }

  // the three rounds' mesas (made if the dunes have too few), the line on each, which way it faces
  plan() {
    if (this.rounds) return this.rounds;
    const W = this.world, c1 = W.centers[1];
    const ms = (W.mesas || []).slice().sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)).slice(0, 3).map((m) => ({ x: m.x, z: m.z, r: m.r, top: 2.4 + m.top }));
    for (let k = 0; ms.length < 3 && k < 40; k++) {   // (few mesas this world: raise a sandstone plateau of our own)
      const a = c1 + (k % 2 ? 1 : -1) * (0.2 + k * 0.05), r = 120 + (k % 3) * 30, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (W.terrain(x, z) < 1.5 || ms.some((m) => Math.hypot(m.x - x, m.z - z) < 50)) continue;
      const base = W.terrain(x, z), top = base + 10;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(9, 11, 12, 10), W.M.sandstone);
      col.position.set(x, base + 4, z); W.group.add(col);
      W.addCyl(x, z, 9.5, base - 2, top);
      ms.push({ x, z, r: 9, top });
    }
    this.rounds = ms.map((m, i) => {
      const top = W.ground(m.x, m.z, m.top + 6);
      let best = null, bs = -1;
      for (let k = 0; k < 16; k++) {   // face the way with the most open sand below (no sea, no other mesa in the way)
        const a = (k / 16) * Math.PI * 2, d = V(Math.sin(a), 0, Math.cos(a)), sd = V(d.z, 0, -d.x);
        let s = 0;
        for (const [dist, l] of LAYOUT[i]) { const p = V(m.x, 0, m.z).addScaledVector(d, dist + m.r * 0.8).addScaledVector(sd, l), h = W.terrain(p.x, p.z); if (h > 1.4 && h < top - 3) s++; }
        if (s > bs) { bs = s; best = d; }
      }
      const dir = best, side = V(dir.z, 0, -dir.x);
      // the line at the mesa's edge (its rim wanders: walk out while it's still the top)
      let e = m.r * 0.6;
      while (e < m.r * 1.2 && W.ground(m.x + dir.x * (e + 1), m.z + dir.z * (e + 1), top + 4) > top - 0.6) e += 0.5;
      const S = V(m.x, 0, m.z).addScaledVector(dir, e - 1.5);
      S.y = W.ground(S.x, S.z, top + 4);
      // each target where the eye on the line can see the whole face; a dune in the way: up on a post
      const eye = S.clone().add(V(0, 1.5, 0));
      const clear = (p, lift) => { const c = p.clone().add(V(0, 2.2 + lift - 1.4, 0)); for (let k = 1; k < 40; k++) { const q = eye.clone().lerp(c, k / 40); if (W.terrain(q.x, q.z) > q.y - 0.4) return false; } return true; };
      const targets = LAYOUT[i].map(([dist, l, sway]) => {
        const p = S.clone().addScaledVector(dir, dist).addScaledVector(side, l);
        p.y = W.ground(p.x, p.z, S.y - 1);
        let post = 0;
        while (post < 8 && !(clear(p.clone().addScaledVector(side, 3.2), post) && clear(p.clone().addScaledVector(side, -3.2), post) && clear(p, post))) post += 1;
        // no cactus or rock in the way: anything scattered in the lane (and round the target) is cleared off
        const c = p.clone().add(V(0, 2.2 + post, 0)), zero = new THREE.Matrix4().makeScale(0, 0, 0);
        for (let k = 0; k <= 60; k++) {
          const q = eye.clone().lerp(c, k / 60).addScaledVector(side, sway ? (k / 60) * 3.2 * ((k % 2) * 2 - 1) : 0);
          for (const so of W.grid.get(W.cellKey(q.x, q.z)) || []) {
            if (so.off || !so.im || Math.hypot(so.x - q.x, so.z - q.z) > (so.r || 1) + (k > 50 ? 3.5 : 1.6)) continue;
            so.off = true; so.im.setMatrixAt(so.idx, zero); so.im.instanceMatrix.needsUpdate = true;
          }
        }
        return { p, sway: !!sway, l, post };
      });
      return { S, dir, side, targets, m };
    });
    return this.rounds;
  }

  // the people: three rivals beside the line, a crowd behind it, Oska among them (his fairy with him)
  makeFolk() {
    if (this.folk.length) return;
    const P = this.npcs.pristine, bodies = ['wren', 'tilda', 'kip', 'oska', 'ollo'].filter((k) => P[k]);
    const mk = (f, body) => {
      const n = this.npcs.build({ name: '', h: 1.5, voice: 1, color: '#fff', idle: 'IdleRelaxed', noTalk: true, ...f }, V(0, -100, 0), SkeletonUtils.clone(P[body] || P[bodies[0]]));
      if (!n) return null;
      n.puppet = true;
      this.npcs.list.push(n);
      return n;
    };
    this.folkRivals = RIVALS.map((r, i) => {
      const n = mk({ key: 'rival' + i, name: r.name }, r.body);
      if (n && this.bow) {   // a bow in the left hand
        const h = n.bones.handL, ws = h ? h.getWorldScale(V()).x || 1 : 1;
        const b = own(this.bow.clone()); b.scale.setScalar(1.1 / ws); h?.add(b);
      }
      return n;
    }).filter(Boolean);
    this.crowd = [];
    for (let i = 0; i < 12; i++) { const n = mk({ key: 'fan' + i, idle: i % 3 ? 'IdleRelaxed' : 'ArmsCrossed' }, bodies[i % bodies.length]); if (n) this.crowd.push(n); }
    // Oska: the real thing to talk to (he came along), with his fairy
    const base = this.npcs.list.find((n) => n.f.key === 'oska');
    this.oska = this.npcs.build({ ...(base?.f || {}), key: 'oskaT', name: 'OSKA', voice: 0.86, color: '#ffb84a', idle: 'ArmsCrossed', talk: ['TalkOpen'],
      lines: ['Aim for the middle! The bullseye is worth ten.', 'Thirty seconds a round. Quick hands win!', 'Every arrow you don\'t need is worth three more.', 'No fire arrows, mind. Oi.'] }, V(0, -100, 0), SkeletonUtils.clone(P.oska));
    if (this.oska) {
      this.npcs.list.push(this.oska);
      this.oskaFairy = this.glow?.(0x9fd8ff, 0.5);
      if (this.oskaFairy) this.scene.add(this.oskaFairy);
    }
    // Griska: a goblin archer (his own bow), a prop: no fight in him
    const c = this.grunts?.spawn('archer', V(0, -100, 0), {});
    if (c) {
      this.grunts.list = this.grunts.list.filter((x) => x !== c);
      this.grunts.enemies.list = this.grunts.enemies.list.filter((e) => e !== c.e);
      c.e.dead = true;
      this.gob = { grunt: c, root: c.root, pos: V(0, -100, 0), home: V(0, -100, 0), yaw: 0, bones: c.g.bones, f: { name: GOBLIN.name, idle: 'IdleRelaxed' } };
    }
    this.rivals = this.folkRivals;
    this.folk = [...this.folkRivals, ...this.crowd, this.oska, this.gob].filter(Boolean);
  }

  put(n, p, faceTo) {
    n.pos.copy(p); n.home.copy(p);
    n.yaw = n.homeYaw = Math.atan2(faceTo.x - p.x, faceTo.z - p.z);
    n.root.position.copy(p); n.root.rotation.y = n.yaw;
    if (n.home) n.home.copy(p);
    if (n.blob) { n.blob.position.set(p.x, p.y + 0.03, p.z); n.blob.visible = true; }
  }

  // set up round i: its targets, the people round the line
  round(i) {
    const R = this.plan()[i], W = this.world;
    this.i = i; this.R = R; this.safe = null;
    for (const t of this.targets) this.scene.remove(t.m);
    this.targets = R.targets.map((t) => {
      const m = this.XT.Target.clone();
      if (t.post) {   // a wooden post under it, and a platform
        const wood = this.world.M.wood, col = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.4, t.post, 6), wood), top = new THREE.Mesh(new THREE.BoxGeometry(3, 0.25, 2), wood);
        col.position.y = -t.post / 2; top.position.y = -0.12; m.add(col, top);
      }
      m.position.copy(t.p).add(V(0, t.post, 0));
      m.rotation.y = Math.atan2(R.S.x - t.p.x, R.S.z - t.p.z);
      this.scene.add(m);
      return { ...t, m, home: t.p.clone(), alive: true, ph: Math.random() * 6 };
    });
    this.shots = 0; this.score = 0; this.hits = 0; this.lastShot = -9; this.doneT = 0;
    this.clock = ROUND_T; this.timeUp = false; this.clocking = false;   // (main.js runs the clock while you play: not in the talk, not while your arrow's camera flies)
    this.makeFolk();
    const at = (along, across) => { const p = R.S.clone().addScaledVector(R.dir, along).addScaledVector(R.side, across); p.y = W.ground(p.x, p.z, R.S.y + 2); return p; };
    const look = R.S.clone().addScaledVector(R.dir, 30);
    this.rivals.forEach((n, k) => this.put(n, at(-0.6, (k + 1) * 1.9 * (k % 2 ? -1 : 1) + (k % 2 ? -0.5 : 0.5)), look));
    this.crowd.forEach((n, k) => { const row = Math.floor(k / 6), a = ((k % 6) - 2.5) * 1.6; this.put(n, at(-4.5 - row * 1.5, a + (row ? 0.8 : 0)), R.S); });
    if (this.oska) this.put(this.oska, at(-2.2, -3.4), R.S);
  }

  start(replay = false) {
    this.on = true; this.total = 0;
    this.makeFolk();
    this.defs = replay && this.gob ? [RIVALS[0], RIVALS[1], GOBLIN] : RIVALS;
    this.rivals = replay && this.gob ? [this.folkRivals[0], this.folkRivals[1], this.gob] : this.folkRivals;
    if (!replay && this.gob) this.put(this.gob, V(0, -100, 0), V(0, -100, 1));
    this.cards = this.defs.map(() => 0);
    this.round(0);
  }

  // a clip on a villager, or on Griska (a goblin's clips: a cheer for a raise)
  play(n, clip, fade = 0.2) { if (!n) return; if (n.grunt) n.grunt.g.play(clip === 'Raise' ? 'Cheer' : clip === 'ArmsCrossed' ? 'IdleRelaxed' : clip, fade); else this.npcs.play(n, clip, fade); }
  tick(dt) { if (this.gob) this.gob.grunt.g.mixer.update(dt); }

  // a shot: counted (fire: true if it was a fire arrow)
  shot(fire) {
    this.shots++; this.lastShot = this.t || 0;
    if (fire) this.fireShots = (this.fireShots || 0) + 1;
  }

  // where a shot just loosed will land: its flight run ahead (the swaying targets where they'll be by then). A target's
  // face and the ring it would strike, or null. (The arrow camera follows a bullseye in)
  predict(p, t0) {
    const pos = p.pos.clone(), vel = p.vel.clone(), h = 1 / 120;
    for (let k = 0; k < 360; k++) {
      const prev = pos.clone();
      vel.y -= p.grav * h; pos.addScaledVector(vel, h);
      const tt = t0 + (k + 1) * h;
      for (const t of this.targets) {
        if (!t.alive) continue;
        let base = t.m.position;
        if (t.sway) { base = t.home.clone().addScaledVector(this.R.side, Math.sin(tt * 0.8 + t.ph) * 3.2); base.y = t.m.position.y; }
        const n = V(Math.sin(t.m.rotation.y), 0, Math.cos(t.m.rotation.y)), C = base.clone().add(V(0, 2.2, 0)).addScaledVector(n, 0.15);
        const da = prev.clone().sub(C).dot(n), db = pos.clone().sub(C).dot(n);
        if (!(da > 0 && db <= 0)) continue;
        const hit = prev.clone().lerp(pos, da / (da - db)), r = hit.distanceTo(C);
        if (r > RINGS[RINGS.length - 1][0]) continue;
        return { t, at: hit, pts: p.fire ? 0 : RINGS.find(([rr]) => r <= rr)[1], time: (k + 1) * h };
      }
      if (pos.y < this.world.ground(pos.x, pos.z, pos.y + 0.3)) return null;
    }
    return null;
  }

  // a friendly arrow this frame: through the face of a target? Then it scores its ring and the clay breaks
  onArrow(p) {
    if (!this.on) return false;
    const prev = p._prev || p.pos.clone().addScaledVector(p.vel, -1 / 60);
    p._prev = p.pos.clone();
    for (const t of this.targets) {
      if (!t.alive) continue;
      const n = V(Math.sin(t.m.rotation.y), 0, Math.cos(t.m.rotation.y)), C = t.m.position.clone().add(V(0, 2.2, 0)).addScaledVector(n, 0.15);
      const da = prev.clone().sub(C).dot(n), db = p.pos.clone().sub(C).dot(n);
      if (!(da > 0 && db <= 0)) continue;
      const hit = prev.clone().lerp(p.pos, da / (da - db)), r = hit.distanceTo(C);
      if (r > RINGS[RINGS.length - 1][0]) continue;
      const pts = p.fire ? 0 : RINGS.find(([rr]) => r <= rr)[1];
      this.breakTarget(t, hit, pts);
      return true;
    }
    return false;
  }

  breakTarget(t, at, pts) {
    t.alive = false; t.m.visible = false;
    this.score += pts; this.hits++;
    this.sfx('clayhit', { vol: 1 }); setTimeout(() => this.sfx('claybreak', { vol: 0.9 }), 60);
    this.fx.sparks(at.clone(), 0xd86a3a, 14, 5);
    this.fx.dust(t.m.position.clone().add(V(0, 1.2, 0)), 10, 0xb4643a);
    const S = shards();
    for (let k = 0; k < 16; k++) {   // shards of the face and the rim
      const m = new THREE.Mesh(S.geos[(k * 5 + Math.floor(Math.random() * 8)) % S.geos.length], S.mats[k % 4]);
      m.position.copy(at).add(V((Math.random() - 0.5) * 2.4, (Math.random() - 0.5) * 2.4, 0));
      this.scene.add(m);
      this.bits.push({ m, v: V((Math.random() - 0.5) * 6, 3 + Math.random() * 5, (Math.random() - 0.5) * 6), s: V(Math.random() * 8, Math.random() * 8, 0), life: 2.4 });
    }
    this.hooks.hit?.(pts, t);
  }

  // each frame while it's on: the swaying targets, the shards, the fairy; the round ends when the targets are all
  // broken or the arrows all spent (and the last has had time to land). Returns 'done' once, then waits
  update(dt, t, player) {
    if (!this.on) return null;
    this.t = t;
    this.tick(dt);
    for (const x of this.targets) if (x.alive && x.sway) {
      const s = Math.sin(t * 0.8 + x.ph) * 3.2;
      x.m.position.copy(x.home).addScaledVector(this.R.side, s);
      x.m.position.y = this.world.ground(x.m.position.x, x.m.position.z, x.home.y + 2) + x.post;
    }
    for (const b of this.bits) {
      b.v.y -= 16 * dt; b.m.position.addScaledVector(b.v, dt); b.m.rotation.x += b.s.x * dt; b.m.rotation.y += b.s.y * dt;
      const g = this.world.ground(b.m.position.x, b.m.position.z, b.m.position.y + 0.5);
      if (b.m.position.y < g) { b.m.position.y = g; b.v.multiplyScalar(0.3); b.v.y = Math.abs(b.v.y) * 0.3; }
      if ((b.life -= dt) < 0) this.scene.remove(b.m);
    }
    this.bits = this.bits.filter((b) => b.life > 0);
    if (this.oska && this.oskaFairy) { const a = t * 2.2; this.oskaFairy.position.copy(this.oska.pos).add(V(Math.sin(a) * 0.55, 2.0 + Math.sin(t * 3.1) * 0.12, Math.cos(a) * 0.55)); }
    // the hero keeps to the line, up on the mesa: never forward past the rim, never a step off its top (the rim
    // wanders), and a drop after all puts you back on the line
    if (!this.finale) {
      const S = this.R.S, dir = this.R.dir;
      let dx = player.pos.x - S.x, dz = player.pos.z - S.z;
      const fwd = dx * dir.x + dz * dir.z;
      if (fwd > 0.8) { dx -= dir.x * (fwd - 0.8); dz -= dir.z * (fwd - 0.8); }
      const d = Math.hypot(dx, dz);
      if (d > 3.2) { dx *= 3.2 / d; dz *= 3.2 / d; }
      if (this.world.ground(S.x + dx, S.z + dz, S.y + 2) < S.y - 0.8) { dx = this.safe?.x ?? 0; dz = this.safe?.z ?? 0; }
      else this.safe = { x: dx, z: dz };
      player.pos.x = S.x + dx; player.pos.z = S.z + dz;
      if (player.pos.y < S.y - 1.5) { player.pos.set(S.x, S.y, S.z); player.vy = 0; player.hv.set(0, 0, 0); this.safe = null; }
    }
    const left = this.targets.filter((x) => x.alive).length;
    if (this.clocking && !this.doneT && !this.finale) {   // the round's clock: out of time, the round ends where it stands
      this.clock = Math.max(0, this.clock - dt);
      if (this.clock <= 0 && !this.timeUp) { this.timeUp = true; this.doneT = t; this.hooks.timeUp?.(); }
    }
    if (!this.doneT && (left === 0 || (this.shots >= ARROWS && t - this.lastShot > 2.2))) this.doneT = t;
    if (this.doneT && t - this.doneT > 1.2 && !this.told) { this.told = true; return 'done'; }
    return null;
  }

  // the round's card: yours (hits, spare arrows' bonus), and the rivals' (their own luck)
  card() {
    const spare = Math.max(0, ARROWS - this.shots) * (this.hits === 5 ? 1 : 0), you = this.score + spare * BONUS;
    const them = this.defs.map((r) => Math.round(Math.max(18, Math.min(59, 50 * (r.skill + (Math.random() - 0.55) * 0.16) + Math.floor(Math.random() * 3) * BONUS))));
    this.total += you; them.forEach((s, k) => { this.cards[k] += s; });
    this.told = false; this.doneT = 0;
    return { you, hits: this.hits, shots: this.shots, spare, them };
  }

  // places at the end: 1 for first
  place() { return 1 + this.cards.filter((c) => c > this.total).length; }

  // where the finale stands (the line-up, the carpet, the crowd): below the last mesa, on the clearest level sand
  // near it. Every spot the people and the carpet take is tried for a cactus, a rock, a target or a stepping stone in
  // it, and for the ground there rising or falling away (no one stood in a dune or the mesa's side)
  clearing(R = this.R) {
    if (R.foot) return R.foot;
    const W = this.world, box = [];
    for (let a = -3.5; a <= 13; a += 1.5) for (let b = -6.5; b <= 6.5; b += 1.3) box.push([a, b]);
    let best = null, bs = 1e9;
    for (let da = 0; da <= 22; da += 2) for (let db = -14; db <= 14; db += 2) {
      const foot = R.S.clone().addScaledVector(R.dir, 10 + da).addScaledVector(R.side, db);
      foot.y = W.ground(foot.x, foot.z, 60);
      if (W.terrain(foot.x, foot.z) < 1.2) continue;   // (not in the sea)
      let bad = 0;
      for (const [a, b] of box) {
        const q = foot.clone().addScaledVector(R.dir, a).addScaledVector(R.side, b), gy = W.ground(q.x, q.z, foot.y + 6);
        if (Math.abs(gy - foot.y) > 1.1) bad += 3;
        if (W.pointSolid(V(q.x, gy + 0.9, q.z)) || W.pointSolid(V(q.x, gy + 0.3, q.z))) bad += 2;
        if ((R.targets || []).some((t) => Math.hypot(t.p.x - q.x, t.p.z - q.z) < 2.2)) bad += 2;
      }
      const sc = bad * 10 + da * 0.5 + Math.abs(db) * 0.35;
      if (sc < bs) { bs = sc; best = foot; }
    }
    return (R.foot = best || R.S.clone().addScaledVector(R.dir, 10));
  }

  // the line-up for the crowd, at the foot of the last mesa: you in the middle of the archers, the crowd in front
  lineup() {
    this.finale = true;
    const R = this.R, W = this.world, m = R.m;
    const foot = this.clearing().clone().addScaledVector(R.dir, -1);
    foot.y = W.ground(foot.x, foot.z, 60);
    const fans = foot.clone().addScaledVector(R.dir, 9);
    const spot = (k) => { const p = foot.clone().addScaledVector(R.side, (k - 1.5) * 1.8); p.y = W.ground(p.x, p.z, foot.y + 3); return p; };
    this.rivals.forEach((n, k) => this.put(n, spot(k < 1 ? k : k + 1), fans));
    this.crowd.forEach((n, k) => { const p = fans.clone().addScaledVector(R.side, ((k % 6) - 2.5) * 1.7).addScaledVector(R.dir, Math.floor(k / 6) * 1.6); p.y = W.ground(p.x, p.z, foot.y + 3); this.put(n, p, foot); });
    if (this.oska) { const p = fans.clone().addScaledVector(R.side, -6.5); p.y = W.ground(p.x, p.z, foot.y + 3); this.put(this.oska, p, foot); }
    return { hero: spot(1), face: fans, cam: foot.clone().addScaledVector(R.dir, 4.5).addScaledVector(R.side, 11).add(V(0, 2.6, 0)), look: foot.clone().addScaledVector(R.dir, 4.5).add(V(0, 1.2, 0)) };
  }

  // the prize-giving: a carpet at the mesa's foot, the first three on it (first in the middle), the rest behind, Oska
  // in front to pay them, the crowd beyond him. order: [{ hero } | { k }] best first
  podium(order, carpet) {
    this.finale = true;
    const R = this.R, W = this.world, foot = this.clearing().clone();
    foot.y = W.ground(foot.x, foot.z, 60);
    const g = (p) => { p.y = W.ground(p.x, p.z, foot.y + 3); return p; };
    const face = Math.atan2(R.dir.x, R.dir.z);   // (facing out, toward Oska and the crowd)
    carpet.position.copy(foot).add(V(0, 0.14, 0)); carpet.rotation.y = Math.atan2(R.side.x, R.side.z) + Math.PI / 2;
    this.scene.add(carpet); this.carpet = carpet;
    const spots = [0, -2.6, 2.6].map((o) => g(foot.clone().addScaledVector(R.side, o)).add(V(0, 0.2, 0)));
    const out = { hero: null, face, spots };
    order.forEach((o, i) => {
      const p = i < 3 ? spots[i] : g(foot.clone().addScaledVector(R.dir, -2.6).addScaledVector(R.side, (i - 3.5) * 2));
      if (o.hero) out.hero = p; else this.put(this.rivals[o.k], p, foot.clone().addScaledVector(R.dir, 10));
    });
    const fans = foot.clone().addScaledVector(R.dir, 9);
    this.crowd.forEach((n, k) => this.put(n, g(fans.clone().addScaledVector(R.side, ((k % 6) - 2.5) * 1.7).addScaledVector(R.dir, Math.floor(k / 6) * 1.6)), foot));
    out.oska = g(foot.clone().addScaledVector(R.dir, 2.8));
    if (this.oska) this.put(this.oska, out.oska, foot);
    out.cam = foot.clone().addScaledVector(R.dir, 7).addScaledVector(R.side, 6.5).add(V(0, 2.6, 0));
    out.look = foot.clone().addScaledVector(R.dir, 1.2).add(V(0, 1.2, 0));
    return out;
  }

  // a purple potion in each hand (the rivals'), raised and drunk
  potions(on, raise = true) {
    for (const p of this.pots || []) p.removeFromParent();
    this.pots = [];
    if (!on) return;
    for (const n of this.rivals) {
      const h = n.bones.handR || n.bones.handL;
      if (!h) continue;
      const ws = h.getWorldScale(V()).x || 1, g = potion();
      g.scale.setScalar(1 / ws); h.add(g); this.pots.push(g);
      if (raise) this.play(n, 'Raise', 0.2);
    }
  }

  cheer() { for (const n of this.crowd) setTimeout(() => this.npcs.play(n, Math.random() < 0.6 ? 'Cheer' : 'Wave', 0.15), Math.random() * 500); }

  stop() {
    this.on = false; this.finale = false; this.potions(false);
    if (this.gob) this.put(this.gob, V(0, -100, 0), V(0, -100, 1));
    this.carpet?.removeFromParent();
    for (const t of this.targets) this.scene.remove(t.m);
    for (const b of this.bits) this.scene.remove(b.m);
    this.targets = []; this.bits = [];
    for (const n of this.folk) { n.pos.set(0, -100, 0); n.root.position.copy(n.pos); if (n.blob) n.blob.visible = false; this.play(n, n.f.idle, 0.1); }
    if (this.oskaFairy) this.oskaFairy.position.set(0, -100, 0);
  }
}

// the clay shards' shapes and colours, made once (every broken target throws sixteen)
let SHARDS = null;
function shards() {
  return SHARDS ||= { geos: Array.from({ length: 12 }, (_, i) => new THREE.BoxGeometry(0.2 + ((i * 7) % 12) / 30, 0.06 + ((i * 5) % 10) / 100, 0.18 + ((i * 11) % 12) / 40)),
    mats: [0xbc5c34, 0xecd29c, 0x6a3420, 0xcc3c1e].map((c) => ps1Mat({ color: c })) };
}
// a small purple potion: a round glass belly, a neck, a cork (shapes and colours shared by all of them)
let POT = null;
export function potion() {
  POT ||= { b: new THREE.SphereGeometry(0.08, 8, 6), n: new THREE.CylinderGeometry(0.025, 0.03, 0.08, 6), c: new THREE.CylinderGeometry(0.03, 0.026, 0.035, 6),
    mb: ps1Mat({ color: 0xb05ae0, emissive: true }), mn: ps1Mat({ color: 0xd8ecff }), mc: ps1Mat({ color: 0x8a5a2a }) };
  const g = new THREE.Group();
  const b = new THREE.Mesh(POT.b, POT.mb);
  const n = new THREE.Mesh(POT.n, POT.mn);
  n.position.y = 0.09;
  const c = new THREE.Mesh(POT.c, POT.mc);
  c.position.y = 0.145;
  g.add(b, n, c);
  return g;
}
