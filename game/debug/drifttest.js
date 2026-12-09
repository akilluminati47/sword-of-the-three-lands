// Dev-only playtest helpers for the Drift (not loaded by the game). On a ?debug=horse page:
//   const t = (await import('/debug/drifttest.js')).dt; await t.boot(); await t.full();
import { bot } from './bot.js';

const g = () => window.__game;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const dt = {
  async boot(extra = {}) {
    for (let i = 0; i < 60 && !(g() && g().G.state === 'play'); i++) await sleep(500);
    await bot.run(1);
    const d = JSON.parse(JSON.stringify(g().snapshot()));
    Object.assign(d, { dens: [2, 2, 2], roost: [2, 1], gales: [[2, 1], [2, 1], [2, 1]], galeCharm: true, vault: [1, 1, 1, 1, 1], longChain: true }, extra);
    g().loadSave(d);
    await bot.run(1);
    g().G.cine = null;
  },
  clearNear(r = 80) {
    const { enemies, player: P, drift: D } = g();
    for (const e of enemies.list) if (!e.isBoss && !D.foes.includes(e) && e.pos.distanceTo(P.pos) < r) { e.dead = true; e.respawn = 999; e.root.visible = false; }
  },
  // every shot: from the near lip and the far edge of the rock below, to the ring above (all must be 20-30 m)
  shots() {
    const { drift: D, roost: R } = g(), out = [];
    let prev = { c: R.c, r: 8 };
    for (const rk of D.rocks) {
      const dx = rk.ring.p.x - prev.c.x, dz = rk.ring.p.z - prev.c.z, h = Math.hypot(dx, dz), up = rk.ring.p.y - (prev.c.y + 1.3);
      out.push([+Math.hypot(h - prev.r + 0.6, up).toFixed(1), +Math.hypot(h + prev.r - 0.6, up).toFixed(1)]);
      prev = rk;
    }
    return { shots: out.map((s) => s.join('-')).join(' '), clearance: D.clearance, n: D.rocks.length };
  },
  // up the Roost (its ring), the hard way the player would
  async toRoost() {
    const { roost: R, player: P, world: W } = g();
    P.spawn(new P.pos.constructor(R.c.x, R.c.y + 0.5, R.c.z), 0);
    await bot.run(0.8);
    return R.onTop(P.pos);
  },
  // from where you stand, to the lip toward the next ring, aim, fire, ride
  async hop(k) {
    const { drift: D, roost: R, player: P, rig, camera, input, G } = g(), rk = D.rocks[k];
    const from = k ? D.rocks[k - 1] : { c: R.c, r: 8 };
    const a = Math.atan2(rk.ring.p.x - from.c.x, rk.ring.p.z - from.c.z), d = from.r - 1.6;
    P.setItem('chain');
    await bot.walkTo(from.c.x + Math.sin(a) * d, from.c.z + Math.cos(a) * d, { tol: 0.4, maxSec: 6 });
    await bot.run(0.3);
    const ring = rk.ring.p, aim = () => { const cp = camera.position; rig.yaw = Math.atan2(ring.x - P.pos.x, ring.z - P.pos.z) + Math.PI; rig.pitch = -Math.atan2(ring.y - cp.y, Math.hypot(ring.x - cp.x, ring.z - cp.z)); };
    const dist = +ring.distanceTo(P.pos.clone().setY(P.pos.y + 1.3)).toFixed(1);
    input.touchAction('tech', true);
    for (let f = 0; f < 40; f++) { aim(); await bot.run(1 / 60); }
    input.touchAction('tech', false);
    for (let f = 0; f < 240 && D.onRock(P.pos) !== k + 1; f++) await bot.run(1 / 60);
    await bot.run(0.6);
    P.setItem('sword');
    return { k, dist, on: D.onRock(P.pos), foes: D.foes.filter((e) => !e.dead).map((e) => e.kind).join(',') };
  },
  async fight(maxSec = 50) {
    const { drift: D, player: P } = g();
    P.hearts = P.maxHearts;
    await bot.fight({ list: () => D.foes.filter((e) => !e.dead && e.state !== 'dying'), maxSec, reach: 1.7 });
    await bot.run(1);
    return { left: D.foes.filter((e) => !e.dead).length, on: D.onRock(P.pos), hearts: P.hearts };
  },
  async take() {
    const { drift: D, player: P } = g(), E = D.eyrie.c, h0 = P.maxHearts;
    await bot.walkTo(E.x, E.z, { tol: 0.6, maxSec: 8 });
    await bot.run(1.5);
    return { state: D.state, heart: P.maxHearts - h0, heartVisible: D.heart.visible };
  },
  async full() {
    const out = { shots: this.shots(), arrived: g().drift.state, roost: await this.toRoost() };
    this.clearNear();
    for (let k = 0; k < g().drift.rocks.length; k++) {
      const h = await this.hop(k);
      out['hop' + k] = h;
      if (h.on !== k + 1) break;
      if (h.foes) out['fight' + k] = await this.fight();
    }
    out.take = await this.take();
    return out;
  },
};
