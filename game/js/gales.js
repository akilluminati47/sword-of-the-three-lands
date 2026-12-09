// The Gale Spires: a ring of standing stones in each land round a peg with a wind mark (there from the start). Bring the
// Quake Hammer down on the peg and a wind spire rises out of the ring, its vane spinning, and a gust blows up beside it
// to a sky isle above. Each isle keeps a Gale Feather in a caged altar, and each cage opens its own way:
//   0 Mossgrove  pegs round the altar: once the first is pounded, all five within the time or they spring back up
//   1 Sunscar    the altar is on a smaller rock out past the isle's edge, higher: Chainshot the rings on its post
//   2 Frostreach the isle's bugs (two waves) must all be put down
// All three feathers: the Gale Charm, and the Float Boots drink half the magic.
// Models: assets/gales.glb (blender/build_gales.py). No soft locks: the gust always blows, a fall off an isle is a fall,
// a cage puzzle starts over when you come back, the feather is handed over (nothing to lose).
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const GALE_NAMES = ['MOSSGROVE', 'SUNSCAR', 'FROSTREACH'];
const SPIRE_H = 16, ISLE_UP = 30, ISLE_OFF = 12, GUST_OFF = 3.4, GUST_R = 1.5, PEG_TIME = 14;
const RISE_T = 4.5;

export class Gales {
  constructor({ world, fx, T, tpl, avoid }) {
    Object.assign(this, { world, fx, T, tpl });
    this.group = new THREE.Group();
    world.group.add(this.group);
    this.sites = [0, 1, 2].map((k) => this.place(k, avoid));
    this.sites.forEach((s) => this.build(s));
  }

  // a level, open spot well inside land k, clear of what's built (trees and rocks are cleared for it)
  place(k, avoid) {
    const W = this.world;
    const built = (x, z, r) => {
      for (let gx = Math.floor((x - r - 1) / 8); gx <= Math.floor((x + r + 1) / 8); gx++)
        for (let gz = Math.floor((z - r - 1) / 8); gz <= Math.floor((z + r + 1) / 8); gz++)
          for (const s of W.grid.get(gx * 4096 + gz) || []) if (!s.off && !(s.kind && s.im) && W.inside(s, x, z, r)) return true;
      return false;
    };
    const ok = (x, z, tol) => {
      const h = W.terrain(x, z);
      if (h < 1.5 || W.reserved(x, z) || W.region(x, z).idx !== k || W.region(x, z).hub > 0.2) return false;
      if (W.river && W.riverAt(x, z).d < 12) return false;
      if (W.mesaAt && W.mesaAt(x, z) > 1) return false;
      for (let j = 0; j < 10; j++) { const a = j * Math.PI / 5; if (Math.abs(W.terrain(x + Math.cos(a) * 5, z + Math.sin(a) * 5) - h) > tol) return false; }
      for (const [ax, az, ar] of avoid) if (Math.hypot(ax - x, az - z) < ar) return false;
      // the isle hangs ISLE_OFF off toward the island's middle: the ground there not much higher than the ring's
      const a = Math.atan2(-x, -z), ix = x + Math.sin(a) * ISLE_OFF, iz = z + Math.cos(a) * ISLE_OFF;
      if (W.terrain(ix, iz) > h + 6 || built(x, z, 6) || built(ix, iz, 9)) return false;
      return true;
    };
    const sh = W.shrines[k];
    let best = null;
    for (let tries = 0; tries < 900 && !best; tries++) {
      const a = tries * 2.39996, r = 40 + (tries % 30) * 3.5;
      const x = sh.x + Math.cos(a) * r, z = sh.z + Math.sin(a) * r;
      if (Math.hypot(x, z) > 215) continue;
      if (ok(x, z, 1.4 + tries / 400)) best = [x, z];
    }
    const fallback = !best;
    if (!best) best = [sh.x + 45, sh.z];
    const [x, z] = best, y = W.terrain(x, z), dir = Math.atan2(-x, -z);
    const isle = V(x + Math.sin(dir) * ISLE_OFF, y + ISLE_UP, z + Math.cos(dir) * ISLE_OFF);
    const site = { k, p: V(x, y, z), dir, isle, fallback, state: 0, found: false, rise: 0,
      gust: V(x + Math.sin(dir) * GUST_OFF, 0, z + Math.cos(dir) * GUST_OFF) };
    site.gust.y = Math.min(y, W.terrain(site.gust.x, site.gust.z));   // (the gust from its own ground, on a slope too)
    // the clearing: no tree, rock or cactus in the ring, round the gust, or under the isle
    const zero = new THREE.Matrix4().makeScale(0, 0, 0), gone = new Set();
    for (const [cx, cz, r] of [[x, z, 6], [isle.x, isle.z, 9]])
      for (let gx = Math.floor((cx - r - 1) / 8); gx <= Math.floor((cx + r + 1) / 8); gx++)
        for (let gz = Math.floor((cz - r - 1) / 8); gz <= Math.floor((cz + r + 1) / 8); gz++)
          for (const s of W.grid.get(gx * 4096 + gz) || []) if (!s.off && s.kind && s.im && W.inside(s, cx, cz, r)) gone.add(s);
    for (const s of gone) { s.im.setMatrixAt(s.idx, zero); s.im.instanceMatrix.needsUpdate = true; W.removeSolid(s); }
    site.cleared = gone.size;
    return site;
  }

  part(name, p, yaw = 0, s = 1, parent = this.group) {
    const o = this.tpl[name].clone();
    o.position.copy(p); o.rotation.y = yaw; o.scale.setScalar(s);
    parent.add(o);
    return o;
  }

  // the boulders round an isle's rim (build_gales.py puts five at 5.6 m, angles i/5 turns + 0.4, in Blender's x/y = the
  // game's x/-z), turned by the isle's yaw: solid, so they're walked round and not through
  isleRocks(c, yaw, s = 1) {
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2 + 0.4, lx = Math.cos(a) * 5.6 * s, lz = -Math.sin(a) * 5.6 * s, r = (0.6 + (i % 2) * 0.3) * s;
      this.world.addCyl(c.x + lx * Math.cos(yaw) + lz * Math.sin(yaw), c.z - lx * Math.sin(yaw) + lz * Math.cos(yaw), r * 0.85, c.y - 0.5, c.y + r * 0.9, { mat: 'rock', noCam: true });
    }
  }

  build(S) {
    const W = this.world, { p, dir, isle } = S, T = this.T;
    // the ring, turned so a gap between two stones faces the gust
    S.stone = this.part('Stone', p.clone().add(V(0, -0.02, 0)), dir + Math.PI / 2 - 0.3 + Math.PI / 6);
    S.stoneSolids = [];
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + 0.3, yaw = S.stone.rotation.y;
      // (the stone's local x/y in Blender is the game's x/-z, turned by the ring's yaw)
      const lx = Math.cos(a) * 2.6, lz = -Math.sin(a) * 2.6;
      const wx = p.x + lx * Math.cos(yaw) + lz * Math.sin(yaw), wz = p.z - lx * Math.sin(yaw) + lz * Math.cos(yaw);
      S.stoneSolids.push(W.addCyl(wx, wz, 0.38, p.y - 1, p.y + 0.7, { mat: 'masonry' }));   // (knee-high to walk into, low enough for the heave to throw you over)
    }
    S.pegSolid = W.addCyl(p.x, p.z, 0.62, p.y - 1, p.y + 1.15, { mat: 'masonry' });
    // the spire (sunk until it rises) and its vane
    S.spire = this.part('Spire', p.clone().add(V(0, -SPIRE_H - 1.5, 0)), dir);
    S.spire.visible = false;
    S.vane = this.part('Vane', V(p.x, p.y + SPIRE_H + 1.6, p.z), 0);
    S.vane.visible = false;
    // the gust: a pale spinning column (only when risen)
    const gm = new THREE.MeshBasicMaterial({ color: 0xd8f4ff, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
    S.gustM = new THREE.Mesh(new THREE.CylinderGeometry(GUST_R, GUST_R * 0.8, ISLE_UP + 2, 10, 1, true), gm);
    S.gustM.position.set(S.gust.x, S.gust.y + (S.isle.y - S.gust.y + 2) / 2, S.gust.z);
    S.gustM.scale.y = (S.isle.y - S.gust.y + 2) / (ISLE_UP + 2);
    S.gustM.visible = false;
    this.group.add(S.gustM);
    S.motes = [];
    for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.12), new THREE.MeshBasicMaterial({ color: [0x9fd060, 0xe8c070, 0xdff6ff][S.k], side: THREE.DoubleSide, transparent: true, opacity: 0.8, fog: false })); m.visible = false; this.group.add(m); S.motes.push({ m, h: Math.random() * ISLE_UP, a: Math.random() * 6.3, s: 3 + Math.random() * 3 }); }
    // the isle: always up there (the bottom of the world's sky: you can see it before the spire)
    S.isleM = this.part('Isle', isle, dir);
    this.isleRocks(isle, dir);
    W.addCyl(isle.x, isle.z, 6.0, isle.y - 0.7, isle.y, { mat: 'rock' });
    // the altar and its cage, at the far side of the isle (or on the little rock, Sunscar)
    const back = V(Math.sin(dir), 0, Math.cos(dir));
    if (S.k === 1) {
      S.sat = isle.clone().addScaledVector(back, 13).add(V(0, 3, 0));
      this.part('Isle', S.sat, dir + 1, 0.42);
      this.isleRocks(S.sat, dir + 1, 0.42);
      W.addCyl(S.sat.x, S.sat.z, 2.6, S.sat.y - 0.7, S.sat.y, { mat: 'rock' });
      S.altarP = S.sat.clone().addScaledVector(back, 0.6);
      // the post with the gold rings, on the little rock's near edge, and its twin on the isle for the way back
      const post = this.tpl.post;
      const mk = (at, face, land) => {
        if (post) { const o = post.clone(); o.position.copy(at); o.rotation.y = face; this.group.add(o); }
        W.addCyl(at.x, at.z, 0.32, at.y - 1, at.y + 1.5, { mat: 'wood' });
        return { p: at.clone().add(V(0, 3.15, 0)), r: 0.8, land, on: () => S.state >= 1 };
      };
      const side = V(back.z, 0, -back.x);   // (the way-back post off to one side: never in the line to the far one)
      const near = S.sat.clone().addScaledVector(back, -2.0), home = isle.clone().addScaledVector(back, 3.8).addScaledVector(side, 3.6);
      S.grapples = [mk(near, dir, S.sat.clone().addScaledVector(back, -0.6)), mk(home, dir + Math.PI, isle.clone().addScaledVector(back, 2.2).addScaledVector(side, 2.2))];
    } else {
      S.altarP = isle.clone().addScaledVector(back, 2.5);
      S.grapples = [];
    }
    this.part('Altar', S.altarP, dir);
    W.addCyl(S.altarP.x, S.altarP.z, 0.6, S.altarP.y - 0.5, S.altarP.y + 1.15, { mat: 'masonry', noCam: true });
    S.cage = this.part('Cage', S.altarP, dir);
    S.feather = this.part('Feather', S.altarP.clone().add(V(0, 1.3, 0)), 0, 1.4);
    // Mossgrove's pegs, round the altar
    S.pegs = [];
    if (S.k === 0) for (let i = 0; i < 5; i++) {
      const a = dir + (i - 2) * 0.8, q = isle.clone().add(V(Math.sin(a) * 4.4, 0, Math.cos(a) * 4.4));   // (round the altar, the far side from where the gust sets you down)
      const m = this.part('Peg', q, a);
      S.pegs.push({ p: q, m, down: false, so: W.addCyl(q.x, q.z, 0.42, q.y - 0.5, q.y + 0.95, { mat: 'wood', noCam: true }) });
    }
    S.foes = []; S.wave = 0; S.solved = false; S.timer = 0;
  }

  // a hammer's blow at p (the hero's feet height)
  pound(p, api) {
    for (const S of this.sites) {
      if (S.state === 0 && Math.hypot(p.x - S.p.x, p.z - S.p.z) < 2.3 && Math.abs(p.y - S.p.y) < 2) { this.raise(S, api); return true; }
      if (S.k === 0 && S.state >= 1 && !S.solved && Math.abs(p.y - S.isle.y) < 1.5) {
        for (const g of S.pegs) if (!g.down && Math.hypot(p.x - g.p.x, p.z - g.p.z) < 1.3) {
          g.down = true; g.m.position.y = g.p.y - 0.8; this.world.removeSolid(g.so); g.so = null;
          api.sfx?.('lock', { rate: 0.8 + S.pegs.filter((q) => q.down).length * 0.1 });
          if (S.timer <= 0) { S.timer = PEG_TIME; api.say?.('pegclock'); }
          if (S.pegs.every((q) => q.down)) { S.timer = 0; this.open(S, api); }
          return true;
        }
      }
    }
    return false;
  }

  raise(S, api) {
    S.state = 1; S.rise = 0.0001;
    S.peg0 = true;
    this.world.removeSolid(S.pegSolid); S.pegSolid = null;
    api.rising?.(S);
    api.heave?.(S);   // (whoever's in the ring is thrown clear: the spire comes up where they stood)
  }

  // the spire all the way up at once (a load)
  setRisen(S) {
    S.rise = 1;
    if (S.pegSolid) { this.world.removeSolid(S.pegSolid); S.pegSolid = null; }
    this.setSpire(S);
  }

  setSpire(S) {
    const e = S.rise * S.rise * (3 - 2 * S.rise);
    S.spire.visible = S.rise > 0;
    S.spire.position.y = S.p.y - (1 - e) * (SPIRE_H + 1.5);
    S.vane.visible = S.rise >= 1;
    S.gustM.visible = S.rise >= 1;
    if (S.rise >= 1 && !S.spireSolid) S.spireSolid = this.world.addCyl(S.p.x, S.p.z, 2.1, S.p.y - 1, S.p.y + SPIRE_H, { mat: 'masonry' });
  }

  open(S, api) {
    if (S.solved) return;
    S.solved = true; S.openT = 0;
    api.opened?.(S);
  }

  onIsle(S, p) { return Math.hypot(p.x - S.isle.x, p.z - S.isle.z) < 6.4 && p.y > S.isle.y - 0.6 && p.y < S.isle.y + 3; }
  onSat(S, p) { return S.sat && Math.hypot(p.x - S.sat.x, p.z - S.sat.z) < 2.8 && p.y > S.sat.y - 0.6 && p.y < S.sat.y + 3; }

  clearFoes(S) { for (const e of S.foes) if (!e.dead) { e.dead = true; e.root.visible = false; } S.foes = []; S.wave = 0; }

  // the cage puzzles start over (left half done, or a load)
  resetPuzzle(S) {
    if (S.solved) return;
    S.timer = 0;
    for (const g of S.pegs) if (g.down) { g.down = false; g.m.position.y = g.p.y; g.so = this.world.addCyl(g.p.x, g.p.z, 0.42, g.p.y - 0.5, g.p.y + 0.95, { mat: 'wood', noCam: true }); }
    this.clearFoes(S);
  }

  grapples() { return this.sites.flatMap((S) => S.grapples.filter((g) => g.on())); }

  update(dt, t, player, api) {
    const P = player.pos;
    for (const S of this.sites) {
      const dRing = Math.hypot(P.x - S.p.x, P.z - S.p.z);
      if (!S.found && dRing < 30) { S.found = true; api.found?.(S); }
      if (S.state === 0 && dRing < 9 && !S.told) { S.told = true; api.near?.(S); }
      // the rise
      if (S.state >= 1 && S.rise < 1) {
        const r0 = S.rise;
        S.rise = Math.min(1, S.rise + dt / RISE_T);
        if (Math.floor(r0 * 9) !== Math.floor(S.rise * 9)) { api.sfx?.('slam', { rate: 0.55 + S.rise * 0.2, vol: 0.8 }); this.fx.dust(S.p.clone().add(V(0, 0.2, 0)), 10, 0x8a7a6a); this.fx.shake = Math.max(this.fx.shake, 0.6); }
        this.setSpire(S);
        if (S.rise >= 1) api.risen?.(S);
      }
      if (S.state === 0 || S.rise < 1) continue;
      S.vane.rotation.y += dt * 2.2;
      // the gust: up the column to the isle's height, then a toss onto the turf
      S.gustM.rotation.y += dt * 1.5;
      for (const m of S.motes) {
        m.h = (m.h + dt * m.s) % (ISLE_UP + 2); m.a += dt * 3;
        m.m.visible = dRing < 120;
        m.m.position.set(S.gust.x + Math.cos(m.a) * GUST_R * 0.7, S.gust.y + m.h, S.gust.z + Math.sin(m.a) * GUST_R * 0.7);
        m.m.rotation.set(m.a, m.a * 0.7, 0);
      }
      const dG = Math.hypot(P.x - S.gust.x, P.z - S.gust.z);
      if (player.state === 'free' && !api.riding?.() && dG < GUST_R && P.y > S.gust.y - 0.8 && P.y < S.isle.y + 2.5) {
        if (P.y < S.isle.y + 1.2) {
          player.vy = Math.max(player.vy, 8.5); player.grounded = false; player.hover = null;
          player.hv.multiplyScalar(0.9);
          if (!S.lift) { S.lift = true; api.sfx?.('float', { vol: 0.8, rate: 0.7 }); }
        } else {
          const to = V(S.isle.x - P.x, 0, S.isle.z - P.z).normalize();
          player.hv.set(to.x * 7.5, 0, to.z * 7.5); player.vy = 3.5;
          player.facing = Math.atan2(to.x, to.z);
        }
      } else S.lift = false;
      // on the isle
      const up = this.onIsle(S, P) || this.onSat(S, P);
      if (up && !S.seenIsle) { S.seenIsle = true; api.arrive?.(S); }
      if (S.k === 0 && S.timer > 0) {
        const t0 = S.timer; S.timer -= dt;
        if (Math.ceil(t0) !== Math.ceil(S.timer) && S.timer > 0) api.sfx?.('tick', { rate: S.timer < 4 ? 1.4 : 1, vol: 0.6 });
        if (S.timer <= 0 && !S.solved) { this.resetPuzzle(S); api.failed?.(S); }
      }
      if (S.k === 2 && !S.solved && up && !S.fight) { S.fight = true; S.wave = 0; this.wave(S, api); }
      if (S.k === 2 && S.fight) {
        for (const e of S.foes) if (!e.dead && e.pos.y < S.isle.y - 6) { e.dead = true; e.root.visible = false; }
        if (!S.foes.some((e) => !e.dead && e.state !== 'dying')) { if (S.wave < 2) this.wave(S, api); else { S.fight = false; this.open(S, api); } }
        if (!up && Math.hypot(P.x - S.isle.x, P.z - S.isle.z) > 45) { S.fight = false; this.clearFoes(S); }
      }
      if (S.k === 1 && !S.solved && this.onSat(S, P)) this.open(S, api);
      if (!up && S.k === 0 && !S.solved && S.timer > 0 && P.y < S.isle.y - 8) { this.resetPuzzle(S); }
      // the cage lifts away; the feather turns over the altar
      if (S.solved && S.cage.visible) { S.openT += dt; S.cage.position.y = S.altarP.y + S.openT * 2.5; if (S.openT > 1.6) S.cage.visible = false; }
      if (S.state === 1 && S.feather.visible) {
        S.feather.rotation.y += dt * 1.8; S.feather.position.y = S.altarP.y + 1.3 + Math.sin(t * 2) * 0.08;
        if (S.solved && !S.cage.visible && Math.hypot(P.x - S.altarP.x, P.z - S.altarP.z) < 1.6 && Math.abs(P.y - S.altarP.y) < 2) {
          S.feather.visible = false; S.state = 2; api.feather?.(S);
        }
      }
    }
  }

  wave(S, api) {
    const kinds = [['icecrab', 'mite', 'wasp'], ['icecrab', 'icecrab', 'wisp', 'mite']][S.wave++];
    kinds.forEach((kind, i) => {
      const a = S.dir + (i / kinds.length) * Math.PI * 2, x = S.isle.x + Math.sin(a) * 3.8, z = S.isle.z + Math.cos(a) * 3.8;
      const e = api.spawn?.(kind, x, z, S.isle.y);
      if (e) S.foes.push(e);
    });
    api.wave?.(S, S.wave);
  }

  snapshot() { return this.sites.map((S) => [S.state, S.found ? 1 : 0]); }

  load(d) {
    this.sites.forEach((S, k) => {
      const [st, found] = d?.[k] || [0, 0];
      this.clearFoes(S); S.fight = false;
      S.found = !!found; S.state = st || 0; S.told = S.state > 0; S.seenIsle = false;
      if (S.state >= 1) this.setRisen(S);
      else if (S.rise > 0) {   // (a load in the same session from before it rose: down it goes)
        S.rise = 0; this.setSpire(S);
        if (S.spireSolid) { this.world.removeSolid(S.spireSolid); S.spireSolid = null; }
        if (!S.pegSolid) S.pegSolid = this.world.addCyl(S.p.x, S.p.z, 0.62, S.p.y - 1, S.p.y + 1.15, { mat: 'masonry' });
      }
      S.solved = S.state >= 2; S.cage.visible = !S.solved; S.cage.position.y = S.altarP.y;
      S.feather.visible = S.state < 2;
      this.resetPuzzle(S);
    });
  }
}
