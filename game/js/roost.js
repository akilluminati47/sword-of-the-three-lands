// The Beasts' Roost: a lump of rock hanging in the sky over the lands from the very start, too high to reach. Three
// empty perches up there. Solve the three beasts' dens and each
// barrow's fire sends a beam up to it, and a spiral stair of stone pillars rises out of the ground beside it. The stair
// tops out short of the rock: the crossed gold rings on a post up there are for the Chainshot. On top, with the perches
// lit, the bugs of all three lands come for you (three waves), then the Roost gives up its heart.
// No soft locks: the stair stays up, a fall off the rock or the stair is just a fall, the waves come again if you leave
// mid-fight, the prize is handed over (nothing dropped to lose).
import * as THREE from 'three';
import { ps1Mat } from './ps1.js';
import { heartModel } from './hearts.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ROCK_OFF = 20, N_STEPS = 10, STEP_H = 0.78, SPIRAL_R = 3, SPIRAL_OUT = 0.24, STEP_A = 0.52, STEP_R = 1.05, ROOST_R = 8, ROOST_UP = 11;
const PERCH = [0x7dff5a, 0xffa83a, 0x9feaff];
const WAVES = [[['gloop', 3], ['fusebug', -3], ['mite', 0]], [['spitter', 2.5], ['stinger', -2.5], ['icecrab', 0]], [['rockling', 2], ['gustling', -2], ['fusebug', 0], ['gloop', 1]]];

export class Roost {
  constructor({ scene, world, fx, T, post, dens, holes = [] }) {
    Object.assign(this, { scene, world, fx, T, dens, holes });
    this.state = 0;   // 0 the stair asleep, 1 risen, 2 the prize taken
    this.place();
    this.build(post);
  }

  // over the middle of the three dens, on land, clear of the village, the river and everything built
  place() {
    const W = this.world, d = this.dens;
    let cx = d.reduce((s, h) => s + h.p.x, 0) / d.length, cz = d.reduce((s, h) => s + h.p.z, 0) / d.length;
    // nothing built (a wall, a house, a ruin) within r of x, z. The scatter (trees, rocks, cacti, ice) doesn't count:
    // the Roost makes its own clearing (below)
    const near = (x, z, r, scatter) => {
      const out = [];
      for (let gx = Math.floor((x - r - 1) / 8); gx <= Math.floor((x + r + 1) / 8); gx++)
        for (let gz = Math.floor((z - r - 1) / 8); gz <= Math.floor((z + r + 1) / 8); gz++)
          for (const s of W.grid.get(gx * 4096 + gz) || []) if (!s.off && !!(s.kind && s.im) === scatter && W.inside(s, x, z, r) && !out.includes(s)) out.push(s);
      return out;
    };
    const clear = (x, z, r) => !near(x, z, r, false).length;
    const ok = (x, z) => {
      const h = W.terrain(x, z);
      if (h < 1.5 || W.reserved(x, z) || W.region(x, z).hub > 0.3) return false;
      if (W.river && W.riverAt(x, z).d < 10) return false;
      for (let j = 0; j < 12; j++) { const a = j * Math.PI / 6; if (Math.abs(W.terrain(x + Math.cos(a) * 5, z + Math.sin(a) * 5) - h) > 1.6) return false; }
      for (const s of W.shrines) if (Math.hypot(s.x - x, s.z - z) < 35) return false;
      for (const h2 of d) if (Math.hypot(h2.p.x - x, h2.p.z - z) < 25) return false;
      // (the ground under the rock about as high as the stair's foot, so the rings are a fair shot up from the top step)
      const a = Math.atan2(-x, -z), rx = x + Math.sin(a) * ROCK_OFF, rz = z + Math.cos(a) * ROCK_OFF;
      if (Math.abs(W.terrain(rx, rz) - h) > 3 || W.terrain(rx, rz) < 0.5) return false;
      // the stair's ring of pillars and the ground under the rock clear of trees and the like, no grotto hole under them
      if (!clear(x, z, 8) || !clear(rx, rz, ROOST_R + 2) || !clear((x + rx) / 2, (z + rz) / 2, 4)) return false;
      for (const g of this.holes) if (Math.hypot(g.p.x - x, g.p.z - z) < 12 || Math.hypot(g.p.x - rx, g.p.z - rz) < ROOST_R + 3) return false;
      return true;
    };
    let best = null;
    for (let r = 0; r < 220 && !best; r += 4) for (let k = 0; k < 24 && !best; k++) {
      const a = k * Math.PI / 12 + r * 0.1, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (Math.hypot(x, z) > 225) continue;
      if (ok(x, z)) best = [x, z];
    }
    this.fallback = !best;   // (never seen: a seed with nowhere fit would still get its Roost, over the dens' middle)
    if (!best) best = [cx, cz];
    this.near = near;
    // the stair's foot at best; the rock hangs ROCK_OFF off toward the island's middle, its top ROOST_UP over the foot
    // (the stair tops out ~7.8 up: the rings on the lip ~7 m on and ~6 m up from the last step, a 40-degree shot)
    const [sx, sz] = best, toC = Math.atan2(-sx, -sz);
    this.stair = V(sx, W.terrain(sx, sz), sz);
    const rx = sx + Math.sin(toC) * ROCK_OFF, rz = sz + Math.cos(toC) * ROCK_OFF;
    this.c = V(rx, Math.max(W.terrain(rx, rz) + 8, this.stair.y + ROOST_UP), rz);
    this.dir = toC;   // stair -> rock
    // the clearing: no tree, rock or cactus where the stair will stand, under the rock, or across the gap
    const zero = new THREE.Matrix4().makeScale(0, 0, 0), gone = new Set();
    for (const [x, z, r] of [[sx, sz, 7], [rx, rz, ROOST_R + 2], [(sx + rx) / 2, (sz + rz) / 2, 4]])
      for (const so of near(x, z, r, true)) gone.add(so);
    for (const so of gone) { so.im.setMatrixAt(so.idx, zero); so.im.instanceMatrix.needsUpdate = true; W.removeSolid(so); }
    this.cleared = gone.size;
    delete this.near;
  }

  build(post) {
    const W = this.world, T = this.T, Y = this.c.y, C = this.c;
    const rock = ps1Mat({ map: T.rock, color: 0x8a8070 }), grass = ps1Mat({ map: T.path, color: 0x8a9a6a }), stone = ps1Mat({ map: T.stone, color: 0xb8b0a0 });
    const g = this.group = new THREE.Group();
    W.group.add(g);
    // the rock: a turf cap on an upturned crag
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(ROOST_R, ROOST_R - 0.4, 1.2, 20, 1), grass);
    cap.position.set(C.x, Y - 0.6, C.z); g.add(cap);
    const crag = new THREE.Mesh(new THREE.ConeGeometry(ROOST_R - 0.3, 8, 10, 3), rock);
    crag.rotation.x = Math.PI; crag.position.set(C.x, Y - 5.2, C.z); g.add(crag);
    for (let k = 0; k < 7; k++) { const a = k * 0.9, b = new THREE.Mesh(new THREE.DodecahedronGeometry(1 + (k % 3) * 0.4, 0), rock); b.position.set(C.x + Math.cos(a) * (ROOST_R - 1.2), Y - 2 - (k % 3), C.z + Math.sin(a) * (ROOST_R - 1.2)); g.add(b); }
    W.addMesh(g, { mat: 'rock' });   // (all it's made of so far: the turf, the crag under it, the boulders)
    const trim = new THREE.Group(); g.add(trim);   // (the wall, the perches, the pedestal: solid, but the camera looks past them)
    // a low wall round most of the rim (the bugs and you stay up; the side to the stair stays open for the chain)
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * Math.PI * 2;
      if (Math.abs(Math.atan2(Math.sin(a - (this.dir + Math.PI)), Math.cos(a - (this.dir + Math.PI)))) < 0.5) continue;
      const x = C.x + Math.cos(a) * (ROOST_R - 0.4), z = C.z + Math.sin(a) * (ROOST_R - 0.4);
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.6), stone); s.position.set(x, Y + 0.35, z); s.rotation.y = -a; trim.add(s);
    }
    // three perches (one per land) and the pedestal in the middle
    this.perches = PERCH.map((col, k) => {
      const a = this.dir + Math.PI + (k - 1) * 1.3, x = C.x + Math.sin(a) * 4.8, z = C.z + Math.cos(a) * 4.8;
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.55, 2.2, 6), stone); p.position.set(x, Y + 1.1, z); trim.add(p);
      const fl = W.glow(col, 2.2); fl.position.set(x, Y + 2.6, z); fl.material.opacity = 0; g.add(fl);
      return { p: V(x, Y + 2.6, z), fl, col };
    });
    this.pedestal = V(C.x, Y, C.z);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.75, 0.9, 8), stone); ped.position.set(C.x, Y + 0.45, C.z); trim.add(ped);
    W.addMesh(trim, { mat: 'masonry', noCam: true });
    this.heart = heartModel(this.world);
    this.heart.position.set(C.x, Y + 1.8, C.z); this.heart.visible = false; g.add(this.heart);
    // the post with the crossed gold rings, at the rim over the stair's top
    const pa = this.dir + Math.PI, px = C.x + Math.sin(pa) * (ROOST_R - 0.4), pz = C.z + Math.cos(pa) * (ROOST_R - 0.4);   // (right on the lip: the line up from the stair clears the rock)
    if (post) { const o = post.clone(); o.position.set(px, Y, pz); o.rotation.y = pa; g.add(o); }
    W.addCyl(px, pz, 0.32, Y - 1, Y + 1.5, { mat: 'wood' });   // (body-high: walked into, it stops you; the hop off the chain clears it)
    const land = V(C.x + Math.sin(pa) * (ROOST_R - 3), Y, C.z + Math.cos(pa) * (ROOST_R - 3));
    this.ring = { p: V(px, Y + 3.15, pz), r: 0.8, land, on: () => this.state >= 1 };
    this.grapples = [this.ring];
    // the stair: pillars spiralling up from the foot, the last one under the rings
    this.steps = [];
    const S = this.stair, last = N_STEPS - 1;
    // (wind the spiral so it ends on the side facing the rock)
    // (under one turn, opening outward as it climbs: a pillar never stands over a lower step)
    const a0 = this.dir - last * STEP_A, at = (i) => { const a = a0 + i * STEP_A, r = SPIRAL_R + i * SPIRAL_OUT; return [S.x + Math.sin(a) * r, S.z + Math.cos(a) * r]; };
    const top0 = W.terrain(...at(0)) + 0.75;   // (the first step a hop up from the ground it stands on, whatever the slope)
    for (let i = 0; i < N_STEPS; i++) {
      const [x, z] = at(i);
      const top = top0 + STEP_H * i, base = Math.min(W.terrain(x, z), top) - 1;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(STEP_R, STEP_R + 0.15, top - base, 8, Math.max(1, Math.round((top - base) / 2))), stone);
      m.position.set(x, base - (top - base) / 2 - 1, z);   // (sunk out of sight until it rises)
      m.visible = false; g.add(m);
      this.steps.push({ m, x, z, base, top, up: 0, so: null });
    }
    // the dens' beams: from each barrow's door up to the rock, once that den is solved
    this.beams = this.dens.map((h) => {
      const a = V(h.p.x, h.top + 3.6, h.p.z), b = V(C.x, Y - 4, C.z), L = a.distanceTo(b);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, L, 6, 1, true), ps1Mat({ color: [0xb6ff6a, 0xffc070, 0x9feaff][h.den], emissive: true, transparent: true, additive: true, opacity: 0.45, fog: false, side: THREE.DoubleSide }));
      m.position.copy(a).lerp(b, 0.5);
      m.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
      m.visible = false; g.add(m);
      return m;
    });
    this.foes = []; this.wave = 0; this.fight = false;
  }

  allDens(solved) { return this.dens.every((h) => solved(h.den)); }

  // the stair, up at once (a load)
  raise(now) {
    this.state = Math.max(this.state, 1);
    if (now) for (const s of this.steps) { s.up = 1; this.setStep(s); }
  }
  setStep(s) {
    const e = s.up * s.up * (3 - 2 * s.up), hh = s.top - s.base;
    s.m.visible = s.up > 0;
    s.m.position.y = s.base + hh / 2 - (1 - e) * (hh + 1);
    if (s.up >= 1 && !s.so) s.so = this.world.addMesh(s.m, { mat: 'masonry' });
  }

  onTop(p) { return Math.hypot(p.x - this.c.x, p.z - this.c.z) < ROOST_R - 0.3 && p.y > this.c.y - 0.6 && p.y < this.c.y + 3; }

  clearFoes() { for (const e of this.foes) if (!e.dead) { e.dead = true; e.root.visible = false; } this.foes = []; this.wave = 0; this.fight = false; }

  update(dt, t, player, api) {
    const solved = api.solved || (() => false), all = this.allDens(solved);
    this.dens.forEach((h, k) => { this.beams[k].visible = solved(h.den) && this.state < 2; this.beams[k].material.uniforms.uOpacity.value = 0.32 + Math.sin(t * 2 + k) * 0.1; });
    for (const [k, pc] of this.perches.entries()) pc.fl.material.opacity = solved(this.dens[k]?.den ?? k) ? 0.75 + Math.sin(t * 3 + k) * 0.15 : 0;
    const p = player.pos, dStair = Math.hypot(p.x - this.stair.x, p.z - this.stair.z);
    if (all && this.state === 0 && dStair < 90) { this.state = 1; this.riseT = 0; api.rising?.(); }
    if (this.state >= 1) {
      this.riseT = (this.riseT ?? 99) + dt;
      this.steps.forEach((s, i) => {
        if (s.up >= 1) return;
        const k = Math.max(0, Math.min(1, (this.riseT - i * 0.35) / 1.4));
        if (k > 0 && s.up === 0) { api.sfx?.('slam', { rate: 0.6 + i * 0.03, vol: 0.7 }); api.fx?.dust(V(s.x, this.stair.y + 0.2, s.z), 8, 0x8a7a6a); }
        s.up = k; this.setStep(s);
      });
    }
    // on the last step with nothing to bite the rings (the Chainshot is in Gharn's keep, later in the story): Pip says so
    const ls = this.steps.at(-1);
    if (this.state >= 1 && !this.toldChain && !api.hasChain?.() && Math.hypot(p.x - ls.x, p.z - ls.z) < 1.4 && Math.abs(p.y - ls.top) < 0.4) { this.toldChain = true; api.noChain?.(); }
    // up top
    const top = this.onTop(p);
    if (top && !this.seen) { this.seen = true; api.arrive?.(all); }
    if (top && all && this.state === 1 && !this.fight && !this.won) { this.fight = true; this.wave = 0; this.nextWave(api); }
    if (this.fight) {
      for (const e of this.foes) if (!e.dead && e.pos.y < this.c.y - 6) { e.dead = true; e.root.visible = false; }
      if (!this.foes.some((e) => !e.dead && e.state !== 'dying')) {
        if (this.wave < WAVES.length) this.nextWave(api);
        else { this.fight = false; this.won = true; this.heart.visible = true; api.cleared?.(); }
      }
      if (!top && Math.hypot(p.x - this.c.x, p.z - this.c.z) > ROOST_R + 30) this.clearFoes();   // (left mid-fight: it starts over next time)
    }
    if (this.heart.visible) { this.heart.rotation.y += dt * 2; if (top && Math.hypot(p.x - this.c.x, p.z - this.c.z) < 1.5) { if (api.reward?.() !== false) { this.heart.visible = false; this.state = 2; } } }
  }

  nextWave(api) {
    const w = WAVES[this.wave++], C = this.c;
    w.forEach(([kind, off], i) => {
      const a = this.dir + (i - 1) * 2.1, x = C.x + Math.sin(a) * 4 + off * 0.2, z = C.z + Math.cos(a) * 4;
      const e = api.spawn?.(kind, x, z, C.y);
      if (e) this.foes.push(e);
    });
    api.wave?.(this.wave);
  }

  // a load: where it was
  load(state, won) {
    // (a load in the same session can go back to before the stair: everything as built first)
    this.clearFoes();
    for (const s of this.steps) { if (s.so) this.world.removeSolid(s.so); s.so = null; s.up = 0; this.setStep(s); }
    this.riseT = undefined; this.seen = false;
    this.state = state || 0;
    if (this.state >= 1) { this.raise(true); this.state = state; }
    this.won = this.state >= 2;
    this.heart.visible = false;
    if (this.state === 1 && won) { this.won = true; this.heart.visible = true; }
  }
}
