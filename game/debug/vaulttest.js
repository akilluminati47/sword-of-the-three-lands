// Dev-only playtest helpers for the Windworn Vault (not loaded by the game). On a ?debug=horse page:
//   const t = (await import('/debug/vaulttest.js')).vt; await t.boot(); await t.full();
import { bot } from './bot.js';

const g = () => window.__game;
const V3 = (x, y, z) => new (g().player.pos.constructor)(x, y, z);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const vt = {
  log: [],
  // a save with the dens, the Roost and all three feathers done (the Gale Charm), loaded
  async boot(extra = {}) {
    for (let i = 0; i < 60 && !(g() && g().G.state === 'play'); i++) await sleep(500);
    await bot.run(1);
    const d = JSON.parse(JSON.stringify(g().snapshot()));
    Object.assign(d, { dens: [2, 2, 2], roost: [2, 1], gales: [[2, 1], [2, 1], [2, 1]], galeCharm: true }, extra);
    g().loadSave(d);
    await bot.run(1);
    g().G.cine = null;
  },
  clearNear(r = 60) {
    const { enemies, player: P } = g(), room = g().vaultRoom();
    for (const e of enemies.list) if (!e.isBoss && !room.foes.includes(e) && e.pos.distanceTo(P.pos) < r) { e.dead = true; e.respawn = 999; e.root.visible = false; }
  },
  // walk up to the gatehouse spot: it should rise; then in at the door
  async rise() {
    const { player: P, world: W } = g(), h = g().vault;
    const a = h.face + 1.3, x = h.door.x + Math.sin(a) * 25, z = h.door.z + Math.cos(a) * 25;   // (off to the side: the Roost's stair is in front of the door)
    P.spawn(V3(x, W.ground(x, z, W.terrain(x, z) + 3), z), 0);
    this.clearNear(90);
    await bot.run(5);
    return { state: h.state, rise: +h.rise.toFixed(2), visible: h.mesh.visible, solids: h.solids?.length || 0 };
  },
  async enter() {
    const { player: P, G, world: W } = g(), h = g().vault;
    if (Math.hypot(P.pos.x - h.door.x, P.pos.z - h.door.z) > 30) { const a = h.face + 1.3, x = h.door.x + Math.sin(a) * 8, z = h.door.z + Math.cos(a) * 8; P.spawn(V3(x, W.ground(x, z, W.terrain(x, z) + 3), z), 0); await bot.run(0.5); }
    this.clearNear(90);
    const fx = h.door.x + Math.sin(h.face) * 2.5, fz = h.door.z + Math.cos(h.face) * 2.5;
    await bot.walkTo(fx, fz, { tol: 0.6, maxSec: 14 });
    await bot.walkTo(h.door.x, h.door.z, { tol: 0.6, maxSec: 6 });
    await bot.run(0.3);
    await bot.tap('KeyE', 0.1);
    await bot.run(2.5);
    return { inVault: !!G.inGrotto?.vault, y: +(P.pos.y).toFixed(1), at: bot.where?.() };
  },
  rel() { const { player: P } = g(), r = g().vaultRoom(); return { x: +(P.pos.x - r.C.x).toFixed(2), y: +(P.pos.y - r.Y).toFixed(2), z: +(P.pos.z - r.C.z).toFixed(2) }; },
  async goto(x, z, o = {}) { const r = g().vaultRoom(); return bot.walkTo(r.C.x + x, r.C.z + z, { tol: 0.5, maxSec: 12, ...o }); },
  async fightAll(maxSec = 60) {
    const r = g().vaultRoom();
    return bot.fight({ list: () => r.foes.filter((e) => !e.dead && e.state !== 'dying'), maxSec, reach: 1.6 });
  },
  // A: the hall's fight
  async hall() {
    const { player: P } = g(), r = g().vaultRoom(), h = g().vault;
    P.setItem('sword');
    await bot.run(1.6);
    const kinds = r.foes.map((e) => e.kind);
    await this.fightAll(70);
    await bot.run(2);
    return { kinds, a: h.prog.a, gateSolid: !!r.gates[0].so, hearts: P.hearts };
  },
  // B: three pegs (hammer), the bridge, across
  async pegs() {
    const { player: P } = g(), r = g().vaultRoom(), h = g().vault;
    P.setItem('hammer');
    await this.goto(0, 13);
    const t0 = performance.now();
    for (const pg of r.pegs) {
      const x = pg.p.x - r.C.x, z = pg.p.z - r.C.z;
      await this.goto(x, z - 1.25, { tol: 0.35, maxSec: 6 });
      P.facing = 0; bot.face?.(pg.p.x, pg.p.z);
      await bot.tap('KeyJ', 0.1); await bot.run(1.1);
    }
    await bot.run(4);
    const planks = r.planks.map((p) => +p.up.toFixed(2));
    P.setItem('sword');
    let fell = false; const y0 = P.pos.y;
    await this.goto(0, 17, { tol: 0.4, maxSec: 6 });   // (line up with the bridge: it's 2.6 m wide)
    await this.goto(0, 27.5, { maxSec: 10, each: (p) => { fell ||= p.y < y0 - 1; } });
    return { fell, b: h.prog.b, planks, down: r.pegs.map((p) => p.down), at: this.rel() };
  },
  // C: the Chainshot at the ledge's rings
  async chasm() {
    const { player: P, rig, camera, input, G } = g(), r = g().vaultRoom();
    await this.goto(0, 31.8, { tol: 0.4 });
    P.setItem('chain'); G.hasChain = true;
    await bot.run(0.3);
    const ring = r.grapples[0].p;
    const aim = () => {
      const cp = camera.position;
      rig.yaw = Math.atan2(ring.x - P.pos.x, ring.z - P.pos.z) + Math.PI;
      rig.pitch = -Math.atan2(ring.y - cp.y, Math.hypot(ring.x - cp.x, ring.z - cp.z));
    };
    input.touchAction('tech', true);
    for (let f = 0; f < 40; f++) { aim(); await bot.run(1 / 60); }
    const aimed = P.aiming;
    input.touchAction('tech', false);
    await bot.run(3);
    P.setItem('sword');
    return { aimed, at: this.rel() };
  },
  // D: the vent, then walk off and float
  async gap() {
    const { player: P, G } = g(), r = g().vaultRoom();
    G.mp = 2;
    await this.goto(0, 50, { tol: 0.4 });
    await bot.run(1.5);
    const mpAfterVent = +G.mp.toFixed(1);
    let floated = false, minY = 1e9;
    await bot.walkTo(r.C.x, r.C.z + 67, { tol: 0.6, maxSec: 10, each: () => { floated ||= P.floating; minY = Math.min(minY, P.pos.y - r.Y); } });
    await bot.run(0.5);
    return { mpAfterVent, floated, minY: +minY.toFixed(2), mpLeft: +G.mp.toFixed(1), at: this.rel() };
  },
  // E: the warden's waves, then the prize
  async warden() {
    const { player: P, G } = g(), r = g().vaultRoom(), h = g().vault;
    P.hearts = P.maxHearts;
    await this.goto(0, 73, { tol: 0.6 });
    await bot.run(1);
    const shut = !!r.gates[1].so, waves = [];
    for (let w = 0; w < 3; w++) {
      waves.push(r.foes.filter((e) => !e.dead).map((e) => e.kind).join(','));
      await this.fightAll(80);
      await bot.run(1.2);
      if (h.prog.won) break;
    }
    const won = h.prog.won;
    await this.goto(0, r.ped.z - r.C.z - 1.0, { tol: 0.5 });
    await bot.run(1);
    for (let i = 0; i < 14 && G.cine; i++) { await bot.tap('KeyE', 0.1); await bot.run(0.6); }
    return { shut, wavesRun: r.wave, spawned: (r.seen || []).join(','), won, done: h.prog.done, longChain: G.longChain, gateOpen: !r.gates[1].so, hearts: P.hearts };
  },
  // out by the far light
  async out() {
    const { G, player: P } = g(), r = g().vaultRoom();
    await this.goto(0, r.exitE.z - r.C.z, { tol: 0.4 });
    await bot.run(0.3);
    await bot.tap('KeyE', 0.1);
    await bot.run(2.5);
    return { outside: !G.inGrotto, nearDoor: Math.hypot(P.pos.x - g().vault.door.x, P.pos.z - g().vault.door.z).toFixed(1) };
  },
  async full() {
    const out = {};
    for (const k of ['rise', 'enter', 'hall', 'pegs', 'chasm', 'gap', 'warden', 'out']) {
      try { out[k] = await this[k](); } catch (e) { out[k] = 'ERR ' + e.message; }
      this.log.push([k, out[k]]);
      if (k === 'enter' && !out[k].inVault) break;   // (no point running the rooms from outside)
    }
    return out;
  },
};
