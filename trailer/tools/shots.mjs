// The trailer's gameplay shots (three trailers draw on one pool). Old reel shots are reused by name from
// ../../montage/tools/shots.mjs (setups and ticks are self-contained: they only touch the page's harness globals);
// new ones are written here. Every shot is filmed without the HUD (the trailer draws its own words) unless hud: true.
import { HARNESS as BASE, SHOTS as OLD } from '../../montage/tools/shots.mjs';

export const HARNESS = `${BASE};
(() => {
  // no HUD: only the 3D view (cards, Pip's box and the rest are drawn in the trailer)
  window.noHud = () => {
    const st = document.createElement('style');
    st.textContent = '#hud, #lb, #dlg, #wheel, #cross, #card, #hurt, #flash, #gameover, #pause, #title, #focus, #bigmap, #kmap, #mmap { visibility: hidden !important; }';
    document.head.appendChild(st);
  };
  // Pip stays at the hero's shoulder in play (the game sends her over a locked-on foe, out of frame): called each frame
  window.__pipNear = () => {
    if (window.NOPIPNEAR || G.state !== 'play' || G.cine) return;
    const f = P.facing, t = G.time || 0;
    G.fairy = P.pos.clone().add(v3(Math.cos(f) * -0.45 + Math.sin(t * 0.9) * 0.08, 1.25 + Math.sin(t * 2.3) * 0.08, -Math.sin(f) * -0.45 - Math.cos(f) * 0.1));
  };
  // only the game's dialogue box (Pip's lines in B, in the game's own box and font), scaled up to read on a video
  window.boxOnly = () => {
    const st = document.createElement('style');
    st.textContent = '#hud, #lb, #wheel, #cross, #card, #hurt, #flash, #gameover, #pause, #title, #focus, #bigmap, #kmap, #mmap, #dlghint { visibility: hidden !important; }'
      + ' #dlg { zoom: 1.65; }';
    document.head.appendChild(st);
  };
  // Pip says each line on its frames: [[from, to, text], ...] (typed by the game's own box, at its own pace)
  window.pipLines = (lines) => { window.PL = lines; };
  window.pipTick = (f) => {
    for (const [f0, f1, text] of window.PL || []) {
      if (f === f0) g.box.show('PIP', text, { color: '#9fd8ff', pitch: 1.35, silent: true });
      if (f > f0 && f < f1 && !g.box.open) { g.box.show('PIP', text, { color: '#9fd8ff', pitch: 1.35, silent: true }); g.box.update(0, true); }   // (a cutscene closed it: back, whole)
      if (f > f0 && f < f1 && g.box.open) g.box.update(1 / 30, false);
      if (f === f1) g.box.hide();
    }
  };
  // the fairy fountain with the hero out of sight: Pip hovers over the fountain, the fountain's fairies round her
  window.atFountain = () => {
    const h = g.grottos.holes.find((x) => x.fountain);
    g.tp(h.p.x + 2.5, h.p.z); g.step(3);
    for (let i = 0; i < 1200 && !(G.inGrotto && G.state === 'play'); i++) {
      if (G.state === 'play' && !G.inGrotto) goTo(h.p.x, h.p.z, 0.5, 0.3); else hold.iy = 0;
      hold.confirm = G.state === 'cine' && (i % 6) < 2;
      g.step(1);
    }
    hold.iy = 0; hold.confirm = false;
    const C = G.inGrotto.C;
    P.spawn(C.clone().add(v3(0, 0, 7)), Math.PI); g.step(2);
    P.model.scale.setScalar(0.0001); if (P.blob) P.blob.visible = false;
    window.CC = C; window.NOPIPNEAR = true;   // (here Pip is flown by pipAt)
    return C;
  };
  // Pip in front of the fountain (toward the camera), among the circling fairies
  window.pipAt = (f, lift = 0) => { const C = window.CC, a = window.CA || 0; G.fairy = C.clone().add(v3(Math.sin(a) * 1.7 + Math.sin(f / 40) * 0.2, 1.8 + lift + Math.sin(f / 13) * 0.08, Math.cos(a) * 1.7 + Math.cos(f / 40) * 0.2)); };
  // co-op heroes for the trailer: HERO 2 and 3 (the game's own co-op heroes: the hero's model, red and blue tunics, names
  // overhead), posed from this hero's own recent poses, a few frames late and off to one side, like friends alongside
  window.HIST = [];
  window.mates = (list) => { window.MATES = list.map(([slot, delay, side, back]) => ({ h: g.coop.hero(slot), delay, side, back })); for (const m of MATES) m.h.gear(g.coop.gear()); };
  window.moveMates = () => {
    HIST.push(g.coop.pose());
    if (HIST.length > 120) HIST.shift();
    for (const m of window.MATES || []) {
      const p = HIST[Math.max(0, HIST.length - 1 - m.delay)], f = p.f, F = [Math.sin(f), Math.cos(f)], R = [Math.cos(f), -Math.sin(f)];
      const x = p.x + R[0] * m.side - F[0] * m.back, z = p.z + R[1] * m.side - F[1] * m.back;
      const y = W.ground(x, z, p.y + 1.2);
      m.h.pose({ ...p, x, z, y: Math.abs(y - p.y) < 2 ? y : p.y });
      if (HIST.length % 30 === 0) m.h.gear(g.coop.gear());
      m.h.update(1 / 30, g.camera);
    }
  };
})()`;

const old = Object.fromEntries(OLD.map((s) => [s.name, s]));
const re = (name, o = {}) => ({ ...old[name], name: `t_${name}`, ...o });

export const SHOTS = [
  {
    // the splash screen as the game plays it: specks fly in and pile into the swirl, the title, the sword drops in, the
    // town fades in behind (the menu, the prompt and the corner text hidden; the logo kept)
    name: 't_splash', query: '?seed=4242', frames: 330, hud: true,
    setup: () => {
      const st = document.createElement('style');
      st.textContent = '#tmenu, #tapkey, #loadhint, #seed, #akco, #hud, #focus, #pause, #lb, #dlg { visibility: hidden !important; }';
      document.head.appendChild(st);
      once.any = true; once.confirm = true;
    },
    tick: () => {},
  },
  // ---------------------------------------------------------------- the world
  {
    // dawn on the sword in the stone: a low push in on the hilt as the hero walks up to it, Pip at his shoulder
    name: 't_dawn', frames: 210,
    setup: () => {
      g.begin(); g.step(5); runStory(); noFoes();
      const s = W.swordStone.position;
      W.swordBeam.visible = false; W.barrier.visible = false;   // (up close their light only bands the sky)
      P.spawn(v3(-7, W.ground(-7, -7, s.y + 2), -7), Math.PI / 4); g.rig.yaw = Math.PI / 4 + Math.PI; g.step(3);
      window.tf = 0;
      direct((dt) => { window.tf += dt; const k = Math.min(1, window.tf / 7), e = k * k * (3 - 2 * k), d = 3.1 - e * 1.0; return [v3(d * 0.72, s.y + 0.5 + e * 0.15, d * 0.72), v3(0, s.y + 0.72, 0), 6]; });
    },
    tick: (f) => { const d = goTo(-1.5, -1.5, 0.3, 0.2); if (d < 0.5 || f > 195) hold.iy = 0; },
  },
  {
    // the treehouse: a slow orbit, the hero on the porch
    name: 't_tree', frames: 210,
    setup: () => {
      g.begin(); g.step(5); runStory(); noFoes();
      const th = W.treehouse;
      window.tf = 0;
      direct((dt) => { window.tf += dt; const a = th.yaw + 0.6 + window.tf * 0.09; return [v3(th.x + Math.sin(a) * 17, th.top + 3.2, th.z + Math.cos(a) * 17), v3(th.x, th.top - 1.5, th.z), 2.5]; });
    },
    tick: () => {},
  },
  ...[['t_fly_forest', 0], ['t_fly_dunes', 1], ['t_fly_snow', 2]].map(([name, k]) => ({
    // low over each land: the camera skims forward, looking ahead and a little down
    name, frames: 180,
    setup: `(() => {
      g.begin(); g.step(5); runStory(); noFoes();
      const a = W.centers[${k}], yaw = Math.atan2(Math.cos(a), Math.sin(a)), x = Math.cos(a) * 46, z = Math.sin(a) * 46;
      g.tp(x - Math.sin(yaw) * 40, z - Math.cos(yaw) * 40); g.step(3);
      window.tf = 0;
      direct((dt) => { window.tf += dt; const s = window.tf * 7; const px = x + Math.sin(yaw) * s, pz = z + Math.cos(yaw) * s, gy = W.terrain(px, pz);
        return [v3(px, Math.max(gy, 1) + 9, pz), v3(px + Math.sin(yaw) * 30, Math.max(gy, 1) + 1, pz + Math.cos(yaw) * 30), 8]; });
    })()`,
    tick: () => {},
  })),
  re('village'),
  re('wake'),
  re('grass'),
  re('dunes'),
  re('frost'),
  // ---------------------------------------------------------------- the threat
  {
    // the keep comes up out of the island in the storm, seen from a hill
    name: 't_keep', frames: 270,
    setup: () => {
      g.begin(); g.step(5); runStory(); noFoes();
      for (const k of [0, 1, 2]) g.grab(k);
      Object.assign(G, { storm: 0.5, stormWant: 0.5 });
      const c = g.castle.c, a = Math.atan2(-c.z, -c.x) + 0.5, d = 48;
      const cx = c.x + Math.cos(a) * d, cz = c.z + Math.sin(a) * d;
      g.tp(cx + Math.cos(a) * 6, cz + Math.sin(a) * 6); g.step(3);
      g.castle.start();
      window.tf = 0;
      direct((dt) => { window.tf += dt; const gy = W.terrain(cx, cz); return [v3(cx, gy + 11 + window.tf * 0.4, cz), v3(c.x, g.castle.base + 10, c.z), 3]; });
    },
    tick: () => {},
  },
  re('thief'),
  re('sword'),
  re('gharn'),
  {
    // Lord Gharn on his warhorse (the hunt's end): straight into the fight in his arena by the keep, low and wide
    name: 't_gharn2', frames: 300,
    setup: () => {
      g.begin(); g.step(5); runStory(); invuln();
      for (const k of [0, 1, 2]) g.grab(k);
      Object.assign(G, { bossStarted: true, bossDone: true, swordDrawn: true, huntOn: true, beastsDone: true, storm: 0.35, stormWant: 0.35 });
      g.castle.start(); g.castle.rising = false; g.castle.progress = 1; g.castle.group.position.y = g.castle.base; g.castle.addSolids();
      W.takeSword(); P.equipLegend(); g.fx.setTrail(true);
      const r = g.rider, at = r.arena.clone().addScaledVector(g.castle.fwd, 10);
      g.tp(at.x, at.z); g.step(3);
      r.readyAtGate(); r.root.visible = true; if (r.rig) r.rig.visible = true;
      r.startFight(); g.step(5);
      for (const e of g.enemies.list) if (!e.isBoss) { e.dead = true; e.root.visible = false; }
      g.enemies.spawn = () => null;
      direct(() => { const at2 = r.mounted ? r.hpos : r.gpos; return frame2(P.pos, at2, { side: 1, h: 2.4, min: 9, back: 0.5, look: 1.6 }); });
    },
    tick: (f) => {
      const r = g.rider, at = r.mounted ? r.hpos : r.gpos;
      P.target = r.e; hold.lockHeld = true; hold.shieldHeld = f % 90 < 50;
      const d = Math.hypot(at.x - P.pos.x, at.z - P.pos.z);
      hold.iy = d > 10 ? 0.6 : 0; hold.ix = Math.sin(f / 30) * 0.9;
      if (d < 4 && f % 12 === 0) once.sword = true;
    },
  },
  // ---------------------------------------------------------------- fights and places
  re('combat'),
  ...[['t_beast', 0], ['t_maw', 1], ['t_yak', 2]].map(([name, k]) => ({
    // Dunemaw and Frosthorn, the same way as Barkback
    name, frames: 270,
    setup: `(() => {
      g.begin(); g.step(5); runStory(); invuln();
      Object.assign(G, { bossStarted: true, bossDone: true, swordDrawn: true, hasBow: true, gateOpen: true, throneDone: true, huntOn: true });
      W.takeSword(); P.equipLegend(); g.fx.setTrail(true); g.hud.legend = true;
      g.rider.state = 'gone'; g.rider.root.visible = g.rider.rig.visible = false;
      const b = g.beasts[${k}]; b.wake();
      const st = W.shrines[${k}] && W.shrines[${k}].stone; if (st && !st.broken) W.smashRuin(st, 1, 0);   // (it rams its stone free in the intro)
      b.startFight(); g.step(5);
      const p = b.e.pos; g.tp(p.x + 16, p.z); g.step(3);
      for (const e of g.enemies.list) if (!e.isBoss) { e.dead = true; e.root.visible = false; }
      window.bst = b;
      direct(() => frame2(P.pos, window.bst.e.pos, { side: 1, h: 3.0, min: 8, back: 0.45, look: 1.5 }));
    })()`,
    tick: old.beast.tick,
  })),
  {
    // goblins and skeletons in a keep hall: they come at him, he cuts through
    name: 't_grunts', frames: 270,
    setup: () => {
      g.begin(); g.step(5); runStory(); invuln();
      g.act2({}); g.story('enterKeep'); g.step(30); runStory(); g.step(10);
      const r = K.rooms[0];
      P.spawn(K.L(r, 0, -2, 0.1), 0); g.step(10);
      for (const [kind, u, w] of [['goblin', -1.8, 1.6], ['skeleton', 1.6, 2.4], ['goblin', 0.3, 3.4], ['skeleton', -2.4, 4.0]]) g.grunts.spawn(kind, K.L(r, u, w, 0.05), { yaw: Math.PI });
      g.step(3);
      window.tf = 0;
      direct((dt) => { window.tf += dt; return [K.L(r, 4.0 - window.tf * 0.12, -4.8, 2.7), K.L(r, 0, 1.2, 0.7), 3]; });
    },
    tick: (f) => {
      const t = g.grunts.list.find((c) => !['dying', 'gone'].includes(c.state));
      if (t) { const d = goTo(t.e.pos.x, t.e.pos.z, 0.6, 0.12); if (d < 2) hold.iy = 0; }
      const ph = f % 40; hold.swordHeld = false; if (ph % 9 === 0) once.sword = true;
    },
  },
  {
    name: 't_grunts2', frames: 270,
    setup: () => {
      g.begin(); g.step(5); runStory(); invuln();
      g.act2({}); g.story('enterKeep'); g.step(30); runStory(); g.step(10);
      const r = K.rooms[0];
      P.spawn(K.L(r, 0, -2, 0.1), 0); g.step(10);
      for (const [kind, u, w] of [['goblin', -1.8, 1.6], ['skeleton', 1.6, 2.4], ['goblin', 0.3, 3.4], ['skeleton', -2.4, 4.0], ['goblin', 2.2, 0.6]]) g.grunts.spawn(kind, K.L(r, u, w, 0.05), { yaw: Math.PI });
      g.step(3);
      direct(() => { const c = K.L(r, 3.4, -4.4, 2.5), h = P.pos.clone().add(v3(0, 2.0, 0)); return [c.lerp(h, 0.42), P.pos.clone().add(v3(0, 0.9, 0)), 4]; });
    },
    tick: (f) => {
      const t = g.grunts.list.find((c) => !['dying', 'gone'].includes(c.state));
      if (t) { const d = goTo(t.e.pos.x, t.e.pos.z, 0.6, 0.12); if (d < 2) hold.iy = 0; }
      const ph = f % 40; hold.swordHeld = false; if (ph % 9 === 0) once.sword = true;
    },
  },
  re('grotto'),
  re('fountain'),
  re('swing'),
  re('trial', { frames: 420 }),
  re('bosskey'),
  re('boots'),
  re('summit'),
  re('rescue'),
  re('home'),
  re('ride'),
  {
    // the ocarina (the d-pad's song): the horse gallops in from far off and rears beside him
    name: 't_ocarina', frames: 330,
    setup: () => {
      g.begin(); g.step(5); runStory(); noFoes();
      G.hasHorse = g.steed.owned = true; G.hasOcarina = true;
      const o = openRun(0, 30, 50, 120) || [...landPoint(0, 62), 0];
      g.tp(o[0], o[1]); g.step(3); P.facing = o[2]; g.rig.yaw = o[2] + Math.PI; g.rig.snap = true; g.step(3);
      g.steed.place(P.pos.clone().add(v3(70, 0, 20)), 0);
      g.ocarina('horse');
    },
    tick: () => {},
  },
  re('pegasus'),
  re('gameover'),
  // ---------------------------------------------------------------- co-op
  {
    // three heroes run together across a meadow, the camera backing away ahead of them
    name: 't_coop_run', frames: 210,
    setup: () => {
      g.begin(); g.step(5); runStory(); invuln(); noFoes();
      const o = openRun(0, 80, 50, 140, 3) || [...landPoint(0, 80), 0];
      const [x, z, yaw] = o; window.ryaw = yaw;
      g.tp(x, z); g.step(3); P.facing = yaw; g.rig.yaw = yaw + Math.PI; g.step(3);
      mates([[2, 16, 2.1, 0.9], [3, 31, -2.1, 1.3]]);
      direct(() => { const F = v3(Math.sin(P.facing), 0, Math.cos(P.facing)), R = v3(Math.cos(P.facing), 0, -Math.sin(P.facing)); return [P.pos.clone().addScaledVector(F, 4.0).addScaledVector(R, 0.6).add(v3(0, 1.2, 0)), P.pos.clone().addScaledVector(F, -1.6).add(v3(0, 1.0, 0)), 12]; });
    },
    tick: (f) => { g.rig.yaw += wrapA(window.ryaw + Math.PI - g.rig.yaw) * 0.1; hold.iy = 1; hold.ix = 0; if (f === 120) once.jump = true; moveMates(); },
  },
  {
    // three heroes into a swarm of beetles
    name: 't_coop_fight', frames: 240,
    setup: () => {
      g.begin(); g.step(5); runStory(); invuln();
      const o = openRun(0, 16) || [...landPoint(0, 90), 0];
      const [x, z] = o;
      g.tp(x, z); g.step(3);
      for (const [dx, dz, k] of [[3, 2, 'beetle'], [-3, 3, 'beetle'], [1, 5, 'wasp'], [4, -2, 'beetle'], [-4, -1, 'beetle'], [0, 7, 'beetle']]) g.enemies.spawn(k, x + dx, z + dz, {});
      g.step(10);
      mates([[2, 19, 2.4, 0.4], [3, 37, -2.4, 0.8]]);
      direct(() => (P.target ? frame2(P.pos, P.target.pos, { side: 1, h: 3.0, min: 8.5, back: 0.5 }) : chase({ dist: 7, h: 3, side: 1.4 })(1 / 30)));
    },
    tick: (f) => {
      hold.lockHeld = true;
      if (f === 4 || (!P.target && f % 30 === 0)) once.lockPressed = true;
      if (P.target) { const t = P.target.pos; goTo(t.x, t.z, 0.5, 0.06); if (Math.hypot(t.x - P.pos.x, t.z - P.pos.z) < 2.2) hold.iy = 0; }
      const ph = f % 70;
      if (ph < 40) { hold.swordHeld = false; if (ph % 8 === 0) once.sword = true; } else hold.swordHeld = ph < 62;
      moveMates();
    },
  },
  {
    // three heroes against Barkback
    name: 't_coop_boss', frames: 300,
    setup: () => {
      g.begin(); g.step(5); runStory(); invuln();
      Object.assign(G, { bossStarted: true, bossDone: true, swordDrawn: true, hasBow: true, gateOpen: true, throneDone: true, huntOn: true });
      W.takeSword(); P.equipLegend(); g.fx.setTrail(true); g.hud.legend = true;
      g.rider.state = 'gone'; g.rider.root.visible = g.rider.rig.visible = false;
      const b = g.beasts[0]; b.wake();
      const st = W.shrines[0] && W.shrines[0].stone; if (st && !st.broken) W.smashRuin(st, 1, 0);
      b.startFight(); g.step(5);
      const p = b.e.pos; g.tp(p.x + 16, p.z); g.step(3);
      for (const e of g.enemies.list) if (!e.isBoss) { e.dead = true; e.root.visible = false; }
      window.bst = b;
      mates([[2, 17, 2.6, 0.6], [3, 34, -2.6, 1.0]]);
      direct(() => frame2(P.pos, window.bst.e.pos, { side: 1, h: 3.6, min: 11, back: 0.45, look: 1.5 }));
    },
    tick: (f) => {
      auto();
      const b = window.bst, p = b.e.pos;
      moveMates();
      if (G.state !== 'play') return;
      hold.lockHeld = true; if (!P.target && f % 20 === 0) once.lockPressed = true;
      const d = goTo(p.x, p.z, 1, 0.1);
      if (d < 5) { hold.iy = 0; hold.ix = Math.sin(f / 20); if (f % 10 === 0) once.sword = true; }
    },
  },
  {
    // three heroes in the treehouse by the lamp, the camera drifting round them
    name: 't_coop_lamp', frames: 210,
    setup: () => {
      g.begin(); g.step(5); runStory(); noFoes();
      const L = g.coop.lampPos, th = W.treehouse;
      const a = Math.atan2(th.x - L.x, th.z - L.z), at = v3(L.x + Math.sin(a) * 1.5, th.top, L.z + Math.cos(a) * 1.5);
      P.spawn(at, Math.atan2(L.x - at.x, L.z - at.z)); g.step(5);
      mates([[2, 27, 1.0, 0.7], [3, 58, -1.0, 0.7]]);
      window.tf = 0;
      direct((dt) => { window.tf += dt; const b = a + 0.9 - window.tf * 0.08; return [v3(L.x + Math.sin(b) * 3.6, th.top + 1.7, L.z + Math.cos(b) * 3.6), v3(at.x, th.top + 1.0, at.z), 3]; });
    },
    tick: () => moveMates(),
  },
  // ---------------------------------------------------------------- C: three heroes alone, each in a land, each falling
  // (HERO 2 and 3 alone: old shots with the hero in red or blue, the game's own co-op tint)
  ...[['t_c_red_dunes', 'dunes', 2], ['t_c_blue_frost', 'frost', 3], ['t_c_red_grotto', 'grotto', 2], ['t_c_blue_swing', 'swing', 3]].map(([name, src, slot]) => ({
    ...old[src], name, setup: `(() => { (${old[src].setup.toString()})(); g.coop.tint(${slot}); })()`,
  })),
  ...[['t_c_green', 0, 1], ['t_c_red', 1, 2], ['t_c_blue', 2, 3]].map(([name, k, slot]) => ({
    name, frames: 300,
    setup: `(() => {
      g.begin(); g.step(5); runStory(); window.hurt0 = P.hurt.bind(P); invuln();
      if (${slot} > 1) g.coop.tint(${slot});
      const o = openRun(${k}, 16, 50, 140) || [...landPoint(${k}, 90), 0];
      const [x, z] = o;
      g.tp(x, z); g.step(3);
      for (const [dx, dz, kind] of [[3, 2, 'beetle'], [-3, 3, 'beetle'], [1, 5, 'wasp'], [4, -2, 'beetle'], [-2, 6, 'beetle']]) g.enemies.spawn(kind, x + dx, z + dz, {});
      g.step(10);
      direct(() => (P.target && P.state !== 'dead' ? frame2(P.pos, P.target.pos, { side: 1, h: 2.4, min: 5.5, back: 0.45 }) : chase({ dist: 4.6, h: 2.0, side: 1.4 })(1 / 30)));
    })()`,
    tick: (f) => {
      if (f === 225) { P.iframes = 0; P.hearts = 0.5; P.hooks.lastChance = () => false; window.hurt0(4, P.pos.clone().add(v3(1, 0, 0.5)), true); }
      if (f >= 225) return;
      hold.lockHeld = true;
      if (f === 4 || (!P.target && f % 30 === 0)) once.lockPressed = true;
      if (P.target) { const t = P.target.pos; goTo(t.x, t.z, 0.5, 0.06); if (Math.hypot(t.x - P.pos.x, t.z - P.pos.z) < 2.2) hold.iy = 0; }
      const ph = f % 70;
      if (ph < 40) { hold.swordHeld = false; if (ph % 8 === 0) once.sword = true; } else hold.swordHeld = ph < 62;
    },
  })),
];

// ---------------------------------------------------------------- B: Pip briefs the fountain's fairies before they go to their heroes.
// Her lines are in the game's own dialogue box (its font, its typing), filmed in the game.
const byName = Object.fromEntries(SHOTS.map((s) => [s.name, s]));
const run = (fn) => (typeof fn === 'function' ? `(${fn.toString()})();` : fn ? `${fn};` : '');
const pipShot = (src, name, lines, frames) => {
  const s = byName[src];
  return { ...s, name, hud: true, frames: frames || s.frames,
    setup: `(() => { ${run(s.setup)} boxOnly(); pipLines(${JSON.stringify(lines)}); })()`,
    tick: `(f, n) => { ${typeof s.tick === 'function' ? `(${s.tick.toString()})(f, n);` : ''} pipTick(f); }` };
};
const fountain = (name, frames, lines, a0, leaveAt = 0) => ({
  name, frames, hud: true,
  setup: `(() => {
    g.begin(); g.step(5); runStory(); noFoes(); boxOnly();
    const C = atFountain(); pipLines(${JSON.stringify(lines)}); window.tf = 0; window.LEAVE = ${leaveAt};
    direct((dt) => { window.tf += dt; const a = ${a0} + window.tf * 0.06, up = window.LEAVE && window.tf * 30 > window.LEAVE ? Math.min(2.2, (window.tf * 30 - window.LEAVE) / 30 * 0.9) : 0;
      window.CA = a;
      return [C.clone().add(v3(Math.sin(a) * 3.5, 1.9, Math.cos(a) * 3.5)), C.clone().add(v3(Math.sin(a) * 1.4, 1.8 + up, Math.cos(a) * 1.4)), 3]; });
  })()`,
  tick: (f) => {
    const L = window.LEAVE;
    if (L && f === L) for (const x of g.fairies.list) if (x.fountain || x.home) { x.state = 'leave'; x.t = 0; }   // off to their heroes
    pipAt(f, L && f > L + 20 ? Math.min(2.5, (f - L - 20) / 30 * 0.8) : 0);
    pipTick(f);
  },
});
SHOTS.push(
  fountain('p_brief1', 330, [[12, 160, 'Gather round, everyone! A new hero is waking up.'], [172, 326, 'Each of you will fly to one. Here\'s what they\'ll need!']], 0.4),
  pipShot('t_fly_forest', 'p_lands', [[6, 179, 'Three lands: Mossgrove, the Sunscar Dunes and Frostreach!']]),
  pipShot('t_village', 'p_village', [[8, 199, 'Hollowmere is home. Everyone there could use a hand.']]),
  pipShot('t_combat', 'p_combat', [[30, 205, 'Lock on and swing! Bushes and beetles drop gems.']]),
  pipShot('t_thief', 'p_thief', [[6, 170, 'Something big will steal their shield. Hit it from behind!']]),
  pipShot('t_beast', 'p_beast', [[50, 240, 'Three beasts sleep out in the lands. Each one has a trick!']]),
  fountain('p_brief_mid', 180, [[10, 176, 'Still with me? Good. There\'s so much more!']], 2.2),
  pipShot('t_grotto', 'p_grotto', [[20, 76, 'Holes in the ground lead down to grottos.'], [140, 300, 'Some even hide a fountain like ours!']]),   // (the drop's own cutscene closes the box: one line each side)
  pipShot('t_swing', 'p_swing', [[110, 300, 'In the keep, lanterns hang on chains. Swing across!']]),
  pipShot('t_boots', 'p_boots', [[6, 188, 'There\'s even a base in the sky. Float boots hold you up!']]),
  pipShot('t_ride', 'p_ride', [[10, 200, 'Ollo sells a horse. Give it a kick and gallop!']]),
  pipShot('t_coop_run', 'p_coop', [[8, 209, 'Light the treehouse lamp, and up to three heroes go together!']]),
  pipShot('t_summit', 'p_summit', [[420, 640, 'Then Gharn. Stay close to your hero. Always.']]),
  fountain('p_brief2', 270, [[12, 140, 'Now go, all of you! Find your hero!']], 4.0, 150),
);
