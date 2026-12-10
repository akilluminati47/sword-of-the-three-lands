// The Drift: the last of the Gale route. With the Long Chain from the Windworn Vault, rocks float down out of the clouds
// over the Beasts' Roost: four of them climbing in a turning line, 27 m apart and 7 m up each (a shot of 20-29 m: only
// the Long Chain reaches), then the Eyrie, where the three beasts hatched. Wisps hold the third rock; the Eyrie's own
// wisps and stingers come when you land. At the nest: three broken shells (lit for each beast you've freed), the last
// heart container and the story. A fall is just a fall: the Roost's stair and rings take you back up.
import * as THREE from 'three';
import { heartModel } from './hearts.js';
import { ps1Mat } from './ps1.js';
import { tex } from './enemies.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const DRIFT_N = 5;          // rocks: 0-3 the stepping rocks, 4 the Eyrie
const STEP = 27, RISE = 7, ROCK_R = 4.5, EYRIE_S = 1.55, POST_H = 3.15;
const EGGS = [0x8ac060, 0xe0b060, 0x9fd8f0];   // Barkback, Dunemaw, Frosthorn
const FOES = { 2: [['wisp', 0], ['wisp', 1]], 4: [['wisp', 0], ['stinger', 1], ['wisp', 2], ['stinger', 3]] };

// an egg of the nest (its foot at the origin, 0.86 tall), closed all the way round and speckled. hatched: cracked right
// round in a zigzag, the cap sitting back on it a little askew, the dark inside showing in the crack
const EGG_H = 0.86, EGG_R = 0.32, EGG_SEG = 14;
let SPECK = null;
function eggPart(lo, hi, rows) {   // the skin between two heights, each given by the segment
  const P = [], N = [], UV = [], I = [], prof = (y) => { const t = Math.max(-1, Math.min(1, y / (EGG_H / 2) - 1)); return EGG_R * Math.sqrt(1 - t * t) * (t > 0 ? 1 - 0.15 * t : 1); };
  for (let i = 0; i <= EGG_SEG; i++) for (let j = 0; j <= rows; j++) {
    const a = i / EGG_SEG * Math.PI * 2, q = Math.sin((j / rows - 0.5) * Math.PI) * 0.5 + 0.5, y = lo(i % EGG_SEG) + (hi(i % EGG_SEG) - lo(i % EGG_SEG)) * (lo(0) < 0.01 && hi(0) > EGG_H - 0.01 ? q : j / rows), r = prof(y);
    const n = V(Math.sin(a) * 0.43 * Math.max(r, 0.001) / EGG_R, (y - EGG_H / 2) / EGG_H * 2 * 0.74, Math.cos(a) * 0.43 * Math.max(r, 0.001) / EGG_R).normalize();
    P.push(Math.sin(a) * r, y, Math.cos(a) * r); N.push(n.x, n.y, n.z); UV.push(i / EGG_SEG * 3, y * 2);
    if (i < EGG_SEG && j < rows) { const k = i * (rows + 1) + j, m = k + rows + 1; I.push(k, m, k + 1, m, m + 1, k + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I);
  return g;
}
export function eggModel(color, hatched = false) {
  let q = 11;
  const r = () => { q = (q * 16807) % 2147483647; return q / 2147483647; };
  SPECK ||= tex(16, 16, () => { const k = r() < 0.09 ? 0.74 : 0.95 + r() * 0.05; return [k, k, k]; });
  const g = new THREE.Group(), m = ps1Mat({ map: SPECK, color, affine: 0.3 }), foot = () => 0, top = () => EGG_H;
  if (!hatched) { g.add(new THREE.Mesh(eggPart(foot, top, 12), m)); return g; }
  const rim = (i) => 0.5 + (i % 2 ? 0.055 : -0.05) + ((i * 7) % 5 - 2) * 0.008;
  const inside = new THREE.Mesh(eggPart(foot, top, 8), ps1Mat({ color: new THREE.Color(color).multiplyScalar(0.22).getHex() }));
  inside.scale.setScalar(0.94); inside.position.y = EGG_H * 0.03;
  const cap = new THREE.Mesh(eggPart(rim, top, 6), m); cap.geometry.translate(0, -0.5, 0);
  cap.position.set(0.015, 0.535, 0); cap.rotation.set(0.1, 0, -0.07);
  g.add(new THREE.Mesh(eggPart(foot, rim, 6), m), inside, cap);
  return g;
}

export class Drift {
  constructor({ world, fx, T, tpl, roost, avoid }) {
    Object.assign(this, { world, fx, T, tpl, roost });
    this.place(avoid);
    this.build();
    this.state = 0;    // 0 not come, 1 here, 2 the heart taken
    this.reached = 0;  // the highest rock stood on (1-based; 0 none)
    this.foes = [];
  }

  // the line of rocks out from the Roost: the turn (left or right, gentle or sharp) that keeps them highest over the
  // ground, inside the island and clear of the rest
  place(avoid) {
    const W = this.world, R = this.roost, C = R.c;
    let best = null;
    for (const turn of [0.55, -0.55, 0.8, -0.8, 0.3, -0.3, 1.0, -1.0]) for (const a0 of [0, 0.6, -0.6, 1.2, -1.2]) {
      const rocks = [];
      let x = C.x, z = C.z, a = R.dir + a0, worst = 1e9, ok = true;
      for (let k = 0; k < DRIFT_N; k++) {
        a += k ? turn : 0;
        const step = STEP + (k === DRIFT_N - 1 ? ROCK_R * (EYRIE_S - 1) : 0) + (k === 0 ? 8 - ROCK_R : 0);   // (the Roost is 8 across, the Eyrie bigger)
        x += Math.sin(a) * step; z += Math.cos(a) * step;
        const y = C.y + RISE * (k + 1), r = ROCK_R * (k === DRIFT_N - 1 ? EYRIE_S : 1);
        let top = -1e9;
        for (let j = 0; j < 9; j++) { const b = j * 0.7, d = j ? r + 2 : 0; top = Math.max(top, W.terrain(x + Math.cos(b) * d, z + Math.sin(b) * d)); }
        if (Math.hypot(x, z) > 225) ok = false;
        for (const [ax, az, ar] of avoid) if (Math.hypot(ax - x, az - z) < ar + r) ok = false;
        worst = Math.min(worst, y - top);
        rocks.push({ k, c: V(x, y, z), r, a });
      }
      // (the ground's clearance under the lowest rock matters most: a rock in a hillside is the failure)
      const score = (ok ? 0 : 1000) - Math.min(worst, 16) + Math.abs(turn) * 0.5 + Math.abs(a0) * 0.3;
      if (!best || score < best.score) best = { score, rocks, worst };
    }
    this.rocks = best.rocks;
    this.clearance = +best.worst.toFixed(1);
  }

  build() {
    const W = this.world, tpl = this.tpl;
    const g = this.group = new THREE.Group();
    g.visible = false;
    W.group.add(g);
    let prev = this.roost.c;
    for (const rk of this.rocks) {
      const s = rk.r / ROCK_R, m = tpl.Rock.clone();
      m.scale.setScalar(s); m.position.copy(rk.c); m.rotation.y = rk.k * 1.3;
      g.add(m); rk.m = m;
      rk.home = rk.c.clone();
      // the post on the lip toward the rock below, its gold rings over the lip; the chain sets you down 3 m in
      const back = Math.atan2(prev.x - rk.c.x, prev.z - rk.c.z);
      const px = rk.c.x + Math.sin(back) * (rk.r - 0.4), pz = rk.c.z + Math.cos(back) * (rk.r - 0.4);
      const o = tpl.post.clone(); o.position.set(px, rk.c.y, pz); o.rotation.y = back; g.add(o);
      rk.postAt = V(px, rk.c.y, pz);
      rk.ring = { p: V(px, rk.c.y + POST_H, pz), r: 0.8, land: V(rk.c.x + Math.sin(back) * (rk.r - 3), rk.c.y, rk.c.z + Math.cos(back) * (rk.r - 3)), on: () => this.state >= 1 };
      prev = rk.c;
    }
    // the Eyrie: the nest, three shells in it, the heart over them
    const E = this.eyrie = this.rocks[DRIFT_N - 1];
    const nest = this.nest = tpl.Nest.clone(); nest.position.copy(E.c); g.add(nest);
    this.eggs = EGGS.map((col, k) => {
      const e = eggModel(col, true), a = k * 2.1 + 0.4;
      e.position.set(E.c.x + Math.sin(a) * 0.9, E.c.y + 0.1, E.c.z + Math.cos(a) * 0.9);
      e.rotation.set(0.25, a, 0);
      g.add(e);
      const fl = W.glow(col, 1.6); fl.position.copy(e.position).add(V(0, 0.6, 0)); fl.material.opacity = 0; g.add(fl);
      return { e, fl };
    });
    this.heart = heartModel(W);
    this.heart.position.copy(E.c).add(V(0, 1.6, 0)); this.heart.visible = false; g.add(this.heart);
  }

  // the colliders (only while the Drift is here)
  solidify(on) {
    const W = this.world;
    if (on && !this.solids) {
      this.solids = [];
      for (const rk of this.rocks) {
        const y = rk.m.position.y;
        rk.m.position.y = rk.home.y;   // (solid where it comes to rest: it may still be on its way down)
        this.solids.push(W.addMesh(rk.m, { mat: 'rock' }));
        rk.m.position.y = y;
        this.solids.push(W.addCyl(rk.postAt.x, rk.postAt.z, 0.32, rk.c.y - 1, rk.c.y + 1.5, { mat: 'wood' }));
      }
      this.solids.push(W.addMesh(this.nest, { mat: 'wood', noCam: true }));
    }
    if (!on && this.solids) { for (const s of this.solids) W.removeSolid(s); this.solids = null; }
  }

  grapples() { return this.state >= 1 ? this.rocks.map((rk) => rk.ring) : []; }
  onRock(p) { for (const rk of this.rocks) if (Math.hypot(p.x - rk.c.x, p.z - rk.c.z) < rk.r - 0.2 && p.y > rk.c.y - 0.6 && p.y < rk.c.y + 3) return rk.k + 1; return 0; }

  // the rocks come down out of the clouds (just got the Long Chain), or are there (a load)
  arrive(now) {
    this.state = Math.max(this.state, 1);
    this.group.visible = true;
    this.solidify(true);
    this.comeT = now ? 99 : 0;
  }

  clearFoes() { for (const e of this.foes) if (!e.dead) { e.dead = true; e.root.visible = false; } this.foes = []; this.fightAt = 0; }

  update(dt, t, player, api) {
    if (this.state === 0) return;
    // coming down: each rock from 40 m up, one after another
    if (this.comeT < 99) {
      this.comeT += dt;
      for (const rk of this.rocks) {
        const k = Math.max(0, Math.min(1, (this.comeT - rk.k * 0.6) / 2.4)), e = 1 - (1 - k) ** 3;
        rk.m.position.y = rk.home.y + (1 - e) * 40;
      }
      if (this.comeT > (DRIFT_N - 1) * 0.6 + 2.4) { this.comeT = 99; for (const rk of this.rocks) rk.m.position.y = rk.home.y; }
    }
    // a slow bob (the picture only: the colliders stay put, it's a few cm)
    else for (const rk of this.rocks) rk.m.position.y = rk.home.y + Math.sin(t * 0.8 + rk.k) * 0.06;
    const solved = api.solved || (() => false);
    this.eggs.forEach(({ fl }, k) => { fl.material.opacity = solved(k) ? 0.7 + Math.sin(t * 3 + k) * 0.15 : 0; });
    const p = player.pos, on = this.onRock(p);
    if (on > this.reached) { this.reached = on; api.reached?.(on); }
    // the fights: on the third rock, and on the Eyrie (till its heart is taken)
    if (on && FOES[on - 1] && this.fightAt !== on && !(on === DRIFT_N && this.state >= 2) && !(this.done?.[on])) {
      this.clearFoes(); this.fightAt = on;
      const rk = this.rocks[on - 1];
      for (const [kind, i] of FOES[on - 1]) {
        const a = rk.a + i * (Math.PI * 2 / FOES[on - 1].length) + 0.5, d = rk.r * 0.55;
        const e = api.spawn?.(kind, rk.c.x + Math.sin(a) * d, rk.c.z + Math.cos(a) * d, rk.c.y + (kind === 'wisp' ? 1.5 : 0));
        if (e) this.foes.push(e);
      }
      api.fight?.(on);
    }
    if (this.fightAt) {
      const rk = this.rocks[this.fightAt - 1];
      for (const e of this.foes) if (!e.dead && e.pos.y < rk.c.y - 8) { e.dead = true; e.root.visible = false; }
      if (this.foes.length && !this.foes.some((e) => !e.dead && e.state !== 'dying')) {
        (this.done ||= {})[this.fightAt] = true;
        if (this.fightAt === DRIFT_N) { if (!api.mother?.()) this.won(api); }
        this.foes = []; this.fightAt = 0;
      }
      else if (Math.hypot(p.x - rk.c.x, p.z - rk.c.z) > 60) this.clearFoes();   // (gone: it starts over)
    }
    // (a nest left alone: the heart taken before its owner was there to come home)
    if (on === DRIFT_N && this.state >= 2 && this.comeT >= 99) api.home?.();
    if (this.state === 1 && this.heart.visible) {
      this.heart.rotation.y += dt * 2;
      if (on === DRIFT_N && Math.hypot(p.x - this.eyrie.c.x, p.z - this.eyrie.c.z) < 1.6 && api.reward?.() !== false) { this.heart.visible = false; this.state = 2; }
    }
  }

  // the Eyrie's won: its heart
  won(api) { if (this.state === 1) { this.heart.visible = true; api?.cleared?.(); } }

  snapshot() { return [this.state, this.reached]; }
  load(d, longChain) {
    this.clearFoes(); this.done = {};
    this.heart.visible = false;
    this.state = 0; this.reached = 0; this.group.visible = false; this.solidify(false);
    if (!longChain) return;
    this.arrive(true);
    this.state = Math.max(1, d?.[0] | 0); this.reached = d?.[1] | 0;
  }
}
