// Dev-only playtest helpers for the Gale Spires (not loaded by the game). In the console on a ?debug= page with the hammer:
//   const t = (await import('/debug/galetest.js')).gt; await t.boot(); await t.site(0);   (or t.all())
import { bot } from './bot.js';

const g = () => window.__game;
const V3 = (x, y, z) => new (g().player.pos.constructor)(x, y, z);
export const gt = {
  async boot() {
    for (let i = 0; i < 60 && !(g() && g().G.state === 'play'); i++) await new Promise((r) => setTimeout(r, 500));
    await bot.run(1);
  },
  clearNear(r = 60) {
    const { enemies, player: P, gales } = g(), mine = gales.sites.flatMap((S) => S.foes);
    for (const e of enemies.list) if (!e.isBoss && !mine.includes(e) && e.pos.distanceTo(P.pos) < r) { e.dead = true; e.respawn = 999; e.root.visible = false; }
  },
  async drop(x, z) { const { player: P, world: W } = g(); P.spawn(V3(x, W.ground(x, z, W.terrain(x, z) + 3), z), 0); await bot.run(0.4); },
  // swing the hammer at a point (walk up to it first)
  async hammerAt(x, z, stand = 1.3) {
    const { player: P } = g();
    P.setItem('hammer');
    const a = Math.atan2(P.pos.x - x, P.pos.z - z);
    await bot.walkTo(x + Math.sin(a) * stand, z + Math.cos(a) * stand, { tol: 0.35, maxSec: 8 });
    bot.face(x, z); await bot.run(0.2); bot.face(x, z);
    P.facing = Math.atan2(x - P.pos.x, z - P.pos.z);
    await bot.tap('KeyJ', 0.1); await bot.run(1.2);
  },
  // the ring: walk up, pound the peg, wait for the spire
  async raise(k) {
    const { gales: GL, player: P } = g(), S = GL.sites[k];
    const a = S.dir + Math.PI;
    await this.drop(S.p.x + Math.sin(a) * 9, S.p.z + Math.cos(a) * 9);
    this.clearNear();
    let tries = 0;
    while (S.state === 0 && tries++ < 4) { await this.hammerAt(S.p.x, S.p.z, 1.25); }
    await bot.run(5.5);
    return { state: S.state, rise: +S.rise.toFixed(2), tries, solid: !!S.spireSolid };
  },
  // into the gust: up, the toss, on the isle
  async ride(k) {
    const { gales: GL, player: P } = g(), S = GL.sites[k];
    P.setItem('sword');
    this.clearNear(80);
    let maxY = -1e9;
    // out of the ring on its own bearing, round it on a 6 m circle to the isle's side, then in to the gust
    const sx = Math.sin(S.dir), sz = Math.cos(S.dir);
    if (Math.hypot(P.pos.x - S.gust.x, P.pos.z - S.gust.z) > 3) {
      let a = Math.atan2(P.pos.x - S.p.x, P.pos.z - S.p.z);
      await bot.walkTo(S.p.x + Math.sin(a) * 6, S.p.z + Math.cos(a) * 6, { tol: 0.8, maxSec: 6 });
      const wrap = (v) => Math.atan2(Math.sin(v), Math.cos(v));
      for (let i = 0; i < 8 && Math.abs(wrap(a - S.dir)) > 0.5; i++) {
        a += Math.sign(wrap(S.dir - a)) * Math.min(0.75, Math.abs(wrap(S.dir - a)));
        await bot.walkTo(S.p.x + Math.sin(a) * 6, S.p.z + Math.cos(a) * 6, { tol: 0.8, maxSec: 5 });
      }
    }
    await bot.walkTo(S.gust.x, S.gust.z, { tol: 0.6, maxSec: 10 });
    await bot.run(6, () => { maxY = Math.max(maxY, P.pos.y); if (GL.onIsle(S, P.pos) && P.grounded) return false; });
    await bot.run(0.5);
    return { onIsle: GL.onIsle(S, P.pos), rose: +(maxY - S.p.y).toFixed(1) };
  },
  async solve(k) {
    const { gales: GL, player: P, rig, camera, input, G } = g(), S = GL.sites[k], out = {};
    if (k === 0) {
      out.pegs = '';
      for (const peg of S.pegs) { await this.hammerAt(peg.p.x, peg.p.z, 1.0); out.pegs += peg.down ? '1' : '0'; }
      out.timerLeft = +S.timer.toFixed(1);
    } else if (k === 1) {
      const ring = S.grapples[0];
      await bot.walkTo(S.isle.x + Math.sin(S.dir) * 3, S.isle.z + Math.cos(S.dir) * 3, { tol: 0.6, maxSec: 6 });
      P.setItem('chain'); G.hasChain = true; await bot.run(0.3);
      const aim = () => { const cp = camera.position, rp = ring.p; rig.yaw = Math.atan2(rp.x - P.pos.x, rp.z - P.pos.z) + Math.PI; rig.pitch = -Math.atan2(rp.y - cp.y, Math.hypot(rp.x - cp.x, rp.z - cp.z)); };
      input.touchAction('tech', true);
      for (let f = 0; f < 40; f++) { aim(); await bot.run(1 / 60); }
      input.touchAction('tech', false);
      await bot.run(3, () => { if (GL.onSat(S, P.pos) && P.grounded) return false; });
      out.onSat = GL.onSat(S, P.pos);
      P.setItem('sword');
    } else {
      const seen = [];
      for (let i = 0; i < 30 && !S.solved; i++) {
        for (const e of S.foes) if (!seen.includes(e)) seen.push(e);
        if (S.foes.some((e) => !e.dead && e.state !== 'dying')) await bot.fight({ list: () => S.foes, maxSec: 3, reach: 1.6 }); else await bot.run(0.5);
        if (!GL.onIsle(S, P.pos)) { out.fell = (out.fell || 0) + 1; await this.ride(k); }
      }
      out.kinds = seen.map((e) => e.kind).join();
    }
    await bot.run(2);
    out.solved = S.solved;
    return out;
  },
  async take(k) {
    const { gales: GL, player: P, G } = g(), S = GL.sites[k];
    if (!GL.onIsle(S, P.pos) && !GL.onSat(S, P.pos)) await this.ride(k);   // (knocked off at the end of a fight: back up)
    await bot.walkTo(S.altarP.x, S.altarP.z, { tol: 1.3, maxSec: 8 });
    await bot.run(1);
    return { state: S.state, gales: G.gales.join(''), charm: !!G.galeCharm };
  },
  async site(k) {
    const { player: P } = g();
    P.hearts = P.maxHearts;
    const r = await this.raise(k), u = r.state ? await this.ride(k) : null, s = u?.onIsle ? await this.solve(k) : null, t = s?.solved ? await this.take(k) : null;
    return { raise: r, ride: u, solve: s, take: t, hearts: P.hearts };
  },
  async all() { const out = []; for (const k of [0, 1, 2]) out.push(await this.site(k)); return out; },
};
window.gt = gt;
