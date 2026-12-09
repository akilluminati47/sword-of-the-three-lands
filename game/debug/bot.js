// A playtest bot for the dev console (not loaded by the game): real key presses, real frames.
//   const bot = (await import('/debug/bot.js')).bot;
//   await bot.walkTo(x, z); bot.tap('KeyE'); bot.run(2); bot.log
// Frames are stepped through window.__game.step, so it works even when the page's own animation loop is paused
// (a hidden tab). Everything the game does in a frame runs: physics, enemies, falls, deaths, the camera.
const G = () => window.__game;
const held = new Set();
export const bot = {
  log: [],
  dt: 1000 / 60,
  key(code, down) {
    window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code, bubbles: true }));
    if (down) held.add(code); else held.delete(code);
  },
  release() { for (const c of [...held]) this.key(c, false); },
  // step n frames (yielding to the browser every 30 so the page stays alive)
  async frames(n, each) {
    for (let i = 0; i < n; i++) {
      this.unpause();
      if (each && each(i) === false) return false;
      G().step(1, this.dt);
      if (i % 30 === 29) await new Promise((r) => setTimeout(r, 0));
    }
    return true;
  },
  // the page pauses itself when the window loses focus (a real player alt-tabbing): the bot plays on
  unpause() {
    const g = G();
    if (g.G.state === 'controls') { document.getElementById('ctlback')?.click(); this.pauses = (this.pauses || 0) + 1; }
    if (g.G.state === 'pause') { g.ui.setPause(false); this.pauses = (this.pauses || 0) + 1; }
  },
  async run(sec, each) { return this.frames(Math.round(sec * 60), each); },
  async tap(code, holdSec = 0.08) { this.key(code, true); await this.run(holdSec); this.key(code, false); await this.run(0.05); },
  // face a point: the camera behind the hero, so W walks toward it
  face(x, z) { const g = G(), p = g.player.pos, a = Math.atan2(x - p.x, z - p.z); g.rig.yaw = a + Math.PI; return a; },
  // walk (or run with sprint) to x, z; false if it never got there
  async walkTo(x, z, { tol = 0.8, maxSec = 25, sprint = false, jumpAt = null, each = null } = {}) {
    const g = G();
    this.key('KeyW', true); if (sprint) this.key('ShiftLeft', true);
    let ok = false, stuckT = 0, lastD = 1e9;
    await this.run(maxSec, (i) => {
      const p = g.player.pos, d = Math.hypot(x - p.x, z - p.z);
      each?.(p, i);
      if (d < tol) { ok = true; return false; }
      this.face(x, z);
      if (jumpAt && jumpAt(p, i)) { if (!held.has('Space')) this.key('Space', true); } else if (held.has('Space')) this.key('Space', false);
      if (i % 30 === 0) { stuckT = lastD - d < 0.2 ? stuckT + 0.5 : 0; lastD = d; }
      if (stuckT > 4) return false;
    });
    this.key('KeyW', false); if (sprint) this.key('ShiftLeft', false); if (held.has('Space')) this.key('Space', false);
    await this.run(0.15);
    return ok;
  },
  // fight: close on the nearest foe of `list` (default: every live enemy within 25 m) and swing until none are left
  async fight({ list = null, maxSec = 60, reach = 1.5 } = {}) {
    const g = G();
    let swingT = 0, ok = false;
    const alive = () => (list ? list() : g.enemies.list).filter((e) => !e.dead && e.state !== 'dying' && !e.isBoss && e.pos.distanceTo(g.player.pos) < 25);
    await this.run(maxSec, (i) => {
      const foes = alive();
      if (!foes.length) { ok = true; return false; }
      if (g.player.dead) return false;
      const p = g.player.pos, e = foes.sort((a, b) => a.pos.distanceTo(p) - b.pos.distanceTo(p))[0], d = Math.hypot(e.pos.x - p.x, e.pos.z - p.z);
      this.face(e.pos.x, e.pos.z);
      if (d > reach && !held.has('KeyW')) this.key('KeyW', true);
      if (d <= reach && held.has('KeyW')) this.key('KeyW', false);
      swingT -= 1 / 60;
      if (d < reach + 1.2 && swingT <= 0) { swingT = 0.4; this.key('KeyJ', true); }
      else if (held.has('KeyJ') && swingT < 0.3) this.key('KeyJ', false);
    });
    this.release();
    await this.run(0.2);
    return ok;
  },
  where() { const p = G().player.pos; return [p.x, p.y, p.z].map((v) => +v.toFixed(2)); },
  note(s) { this.log.push(s); return s; },
};
window.bot = bot;
