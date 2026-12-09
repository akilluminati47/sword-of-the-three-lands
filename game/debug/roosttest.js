// Dev-only playtest helpers for the Beasts' Roost (not loaded by the game). In the console on a ?debug= page:
//   const t = (await import('/debug/roosttest.js')).rt; await t.boot(); await t.climb(); await t.chainUp(); await t.fight();
import { bot } from './bot.js';

const g = () => window.__game;
export const rt = {
  async boot(dens = [2, 2, 2]) {
    for (let i = 0; i < 60 && !(g() && g().G.state === 'play'); i++) await new Promise((r) => setTimeout(r, 500));
    await bot.run(1);
    g().G.dens = dens.slice();
    g().loadSave(JSON.parse(JSON.stringify(g().snapshot())));
    await bot.run(1);
  },
  // everything but the Roost's own bugs and bosses, gone from round the hero (the test is the Roost, not the field)
  clearNear(r = 60) {
    const { enemies, player: P, roost: R } = g();
    for (const e of enemies.list) if (!e.isBoss && !R.foes.includes(e) && e.pos.distanceTo(P.pos) < r) { e.dead = true; e.respawn = 999; e.root.visible = false; }
  },
  async toFoot() {
    const { roost: R, player: P, world: W } = g(), S = R.stair, s0 = R.steps[0];
    const a = Math.atan2(s0.x - S.x, s0.z - S.z), x = s0.x + Math.sin(a) * 4, z = s0.z + Math.cos(a) * 4;
    P.spawn(new P.pos.constructor(x, W.ground(x, z, W.terrain(x, z) + 3), z), 0);
    await bot.run(0.5);
  },
  // the stair, pillar by pillar with real jumps: '1' a step made, stops at the first missed
  async climb() {
    const { roost: R, player: P } = g();
    await this.toFoot();
    let log = '';
    for (const st of R.steps) {
      this.clearNear();
      await bot.walkTo(st.x, st.z, { tol: 0.45, maxSec: 6, jumpAt: (p) => P.grounded && p.y < st.top - 0.25 && Math.hypot(p.x - st.x, p.z - st.z) < 1.75 });   // (a running jump off the edge, as a player would)
      await bot.run(0.3);
      const ok = Math.abs(P.pos.y - st.top) < 0.3;
      log += ok ? '1' : '0';
      if (!ok) break;
    }
    return log;
  },
  // a real aimed shot: hold, the sight on the rings, let go
  async chainUp() {
    const { roost: R, player: P, rig, camera, input, G } = g();
    P.setItem('chain'); G.hasChain = true;
    await bot.run(0.3);
    const aim = () => {
      const cp = camera.position, rp = R.ring.p;
      rig.yaw = Math.atan2(rp.x - P.pos.x, rp.z - P.pos.z) + Math.PI;
      rig.pitch = -Math.atan2(rp.y - cp.y, Math.hypot(rp.x - cp.x, rp.z - cp.z));
    };
    input.touchAction('tech', true);
    for (let f = 0; f < 40; f++) { aim(); await bot.run(1 / 60); }
    const aimed = P.aiming;
    input.touchAction('tech', false);
    for (let f = 0; f < 150 && !R.onTop(P.pos); f++) await bot.run(1 / 60);
    await bot.run(0.5);
    return { aimed, onTop: R.onTop(P.pos), y: +(P.pos.y - R.c.y).toFixed(2) };
  },
  // sword fights the waves till the Roost is won (or the time's up); returns what happened
  async fight(maxSec = 90) {
    const { roost: R, player: P } = g();
    P.setItem('sword');
    const seen = [], t0 = performance.now();
    let sec = 0, minH = P.hearts, falls = 0;
    while (sec < maxSec && !R.won) {
      for (const e of R.foes) if (!seen.includes(e)) seen.push(e);
      const live = R.foes.filter((e) => !e.dead && e.state !== 'dying');
      if (live.length) await bot.fight({ list: () => R.foes, maxSec: 3, reach: 1.6 });
      else await bot.run(0.5);
      sec += 3;
      minH = Math.min(minH, P.hearts);
      if (!R.onTop(P.pos)) { falls++; await this.climb(); await this.chainUp(); }
    }
    return { won: !!R.won, kinds: seen.map((e) => e.kind + (e.dark ? '*' : '')), dead: seen.filter((e) => e.dead).length, minH, falls, ms: Math.round(performance.now() - t0) };
  },
  async takeHeart() {
    const { roost: R, player: P } = g();
    const h0 = P.maxHearts;
    await bot.walkTo(R.c.x, R.c.z, { tol: 1.0, maxSec: 6 });
    await bot.run(1);
    return { before: h0, after: P.maxHearts, state: R.state, heartVis: R.heart.visible };
  },
  // the whole route on this page's seed: where it went, the climb, the chain, both waves, the heart
  async fullRun() {
    await this.boot();
    await bot.run(8);   // (the stair rising)
    const { roost: R, player: P, world: W, seed } = g();
    this.clearNear(200); P.hearts = P.maxHearts;
    const last = R.steps.at(-1), hand = new P.pos.constructor(last.x, last.top + 1.3, last.z);
    const geo = { seed, fallback: R.fallback, cleared: R.cleared, region: W.region(R.stair.x, R.stair.z).idx,
      ringUp: +(R.ring.p.y - hand.y).toFixed(1), ringAcross: +Math.hypot(R.ring.p.x - hand.x, R.ring.p.z - hand.z).toFixed(1),
      rockOverGround: +(R.c.y - W.terrain(R.c.x, R.c.z)).toFixed(1) };
    const climb = await this.climb(), chain = (await this.chainUp()).onTop;
    const f = chain ? await this.fight(120) : null, h = f?.won ? await this.takeHeart() : null;
    return { geo, climb, chain, fight: f && { won: f.won, kinds: f.kinds.length, minHearts: f.minH, falls: f.falls }, heart: h && [h.before, h.after, h.state] };
  },
};
window.rt = rt;
