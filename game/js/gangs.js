// Gharn's search parties. Once the prisoner breaks out of his jail, the army that ran after him spreads over the three
// lands in gangs (goblins, skeletons, goblin archers and dune goblins together) hunting for him. Each gang walks a loop
// round a spot of its own in its land. Near you they're real (grunts.js, c.gang: no squabbling among them, and they
// cut down the lands' bugs and beasts on their way); away from you, just where they are and who's still up. Whoever
// you beat stays down. Gharn beaten, they're gone (main.js clears them).
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const KINDS = ['goblin', 'goblin', 'skeleton', 'skeleton', 'archer', 'dunegob', 'dunegob'];
const NEAR = 95, FAR = 140;   // (real inside NEAR of you; put away past FAR)

export class Gangs {
  constructor({ world, grunts }) {
    Object.assign(this, { world, grunts });
    this.list = [];
  }

  // the army out over the lands: five gangs in each, three to six to a gang, at spots of solid ground in that land
  spread() {
    this.clear();
    const W = this.world;
    for (let k = 0; k < 3; k++) {
      for (let i = 0, tries = 0; i < 5 && tries < 200; tries++) {
        const a = W.centers[k] + rnd(-0.55, 0.55), r = rnd(55, 170), x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (W.region(x, z).idx !== k || W.terrain(x, z) < 1.4 || this.list.some((g) => Math.hypot(g.x - x, g.z - z) < 40)) continue;
        const loop = [0, 1, 2].map((j) => { const b = (j / 3) * Math.PI * 2 + rnd(-0.4, 0.4), rr = rnd(9, 15); return [+(x + Math.cos(b) * rr).toFixed(1), +(z + Math.sin(b) * rr).toFixed(1)]; });
        if (loop.some(([lx, lz]) => W.terrain(lx, lz) < 1.2)) continue;
        const n = 3 + Math.floor(Math.random() * 4), kinds = Array.from({ length: n }, () => KINDS[Math.floor(Math.random() * KINDS.length)]);
        this.list.push({ k, x, z, loop, kinds, alive: kinds.map(() => true), on: null });
        i++;
      }
    }
  }
  save() { return this.list.length ? this.list.map((g) => ({ k: g.k, x: +g.x.toFixed(1), z: +g.z.toFixed(1), loop: g.loop, kinds: g.kinds, alive: g.alive.slice() })) : null; }
  load(d) { this.clear(); this.list = (Array.isArray(d) ? d : []).map((g) => ({ ...g, alive: g.alive.slice(), on: null })); }
  clear() { for (const g of this.list) this.despawn(g); this.list = []; }

  spawn(g) {
    const W = this.world;
    g.on = [];
    const loop = g.loop.map(([x, z]) => { const p = V(x, 0, z); p.y = W.ground(x, z, W.terrain(x, z) + 4); return p; });
    g.kinds.forEach((kind, i) => {
      if (!g.alive[i]) return;
      const a = (i / g.kinds.length) * Math.PI * 2, p = V(g.x + Math.cos(a) * 2.2, 0, g.z + Math.sin(a) * 2.2);
      p.y = W.ground(p.x, p.z, W.terrain(p.x, p.z) + 4);
      // each walks the gang's loop from a different point on it
      const start = i % loop.length, pts = [...loop.slice(start), ...loop.slice(0, start)];
      const c = this.grunts.spawn(kind, p, { patrol: pts, loopFrom: 0, pace: 0.42 + Math.random() * 0.08, armor: g.k === 2 });   // (Frostreach's goblins in the archers' iron)
      if (!c) return;
      c.gang = g; c.gi = i; c.respawn = false;
      g.on[i] = c;
    });
  }
  despawn(g) {
    if (!g.on) return;
    for (const c of g.on) {
      if (!c) continue;
      if (c.state === 'gone' || c.e.dead) g.alive[c.gi] = false;
      if (this.grunts.list.includes(c)) this.grunts.remove(c);
    }
    g.on = null;
  }

  // each frame: gangs near you made real, far ones put away, the fallen counted. Returns whether any are real
  update(dt, player, outside) {
    let any = false;
    for (const g of this.list) {
      if (g.on) {
        // (something cleared the grunts under us, a dungeon's way in: put them away; they come back when you're near)
        if (g.on.some((c) => c && !this.grunts.list.includes(c) && c.state !== 'gone')) { g.on = null; continue; }
        let sx = 0, sz = 0, n = 0;
        for (const c of g.on) {
          if (!c) continue;
          if (c.state === 'gone' || c.e.dead) { g.alive[c.gi] = false; continue; }
          sx += c.e.pos.x; sz += c.e.pos.z; n++;
        }
        if (n) { g.x = sx / n; g.z = sz / n; }
      }
      const d = Math.hypot(player.pos.x - g.x, player.pos.z - g.z), up = g.alive.some(Boolean);
      if (!g.on && outside && up && d < NEAR) this.spawn(g);
      else if (g.on && (!outside || d > FAR || !up)) this.despawn(g);
      if (g.on) any = true;
    }
    return any;
  }
  // how many are still out there
  count() { return this.list.reduce((a, g) => a + g.alive.filter(Boolean).length, 0); }
}
