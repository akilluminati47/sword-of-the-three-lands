// The reel's gameplay shots. Each: name, query (the game URL), setup (runs once in the page), tick(f, n) (runs each
// frame before the game steps), frames (30 fps). Page helpers come from HARNESS.
export const HARNESS = `(() => {
  const g = window.__game;
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => (cb.name === 'frame' ? 0 : raf(cb));   // the game moves only on __game.step
  window.g = g; window.G = g.G; window.P = g.player; window.K = g.keep; window.W = g.world;
  window.hold = {}; window.once = {};
  const poll0 = g.input.poll.bind(g.input);
  g.input.poll = () => { const o = poll0(); for (const k in hold) o[k] = hold[k]; for (const k in once) o[k] = once[k]; once = {}; return o; };
  window.runStory = (max = 6000) => { let i = 0; while (G.state === 'cine' && i < max) { hold.confirm = (i % 6) < 2; g.step(1); i++; } hold.confirm = false; return i; };
  // dialogue reads at a comfortable pace, then moves on by itself
  window.auto = () => { const b = g.box; if (b.open && !b.typing && (b.readT || 0) > 1.3) once.confirm = true; };
  window.rigUpdate = g.rig.update.bind(g.rig);
  window.camAt = (p, l) => { g.rig.update = () => {}; g.camera.position.copy(p); g.camera.lookAt(l); };
  window.freeCam = () => { g.rig.update = window.rigUpdate; };
  window.invuln = () => { P.hurt = () => false; };
  window.noFoes = () => { g.enemies.update = () => {}; };
  window.wrapA = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
  // walk/run toward a point by steering the camera behind the hero
  window.goTo = (x, z, run = 1, turn = 0.12) => { const a = Math.atan2(x - P.pos.x, z - P.pos.z); g.rig.yaw += wrapA(a + Math.PI - g.rig.yaw) * turn; hold.iy = run; hold.ix = 0; return Math.hypot(x - P.pos.x, z - P.pos.z); };
  window.findSolid = (kind, near, minD = 0, maxD = 1e9) => { let best = null, bd = 1e9; for (const [k, list] of W.grid) for (const so of list) { if (so.kind !== kind || so.off || so.y0 > 200) continue; const d = Math.hypot(so.x - near.x, so.z - near.z); if (d > minD && d < maxD && d < bd) { bd = d; best = so; } } return best; };
  window.landPoint = (k, r) => { const a = W.centers[k]; return [Math.cos(a) * r, Math.sin(a) * r]; };
})()`;

export const SHOTS = [
  {
    name: 'title', query: '?seed=4242', frames: 300,
    setup: () => { once.any = true; once.confirm = true; },
    tick: () => {},
  },
  {
    name: 'wake', query: '?seed=4242', frames: 420,
    setup: () => { g.begin(); },
    tick: () => auto(),
  },
  {
    name: 'village', frames: 180,
    setup: () => { g.begin(); g.step(5); runStory(); noFoes(); g.tp(14, 20); g.step(2); g.rig.yaw = Math.PI * 0.5; g.rig.snap = true; },
    tick: (f) => { hold.iy = 1; hold.ix = 0.32; g.rig.yaw += 0.006; },
  },
  {
    name: 'grass', frames: 210,
    setup: () => {
      g.begin(); g.step(5); runStory(); noFoes();
      // the thickest patch of bushes in Mossgrove, and grass round it
      let best = null, bn = -1;
      for (const [k, list] of W.grid) for (const so of list) {
        if (so.kind !== 'bush' || so.off || W.region(so.x, so.z).idx !== 0) continue;
        let n = 0; for (const [k2, l2] of W.grid) { if (Math.abs((k2 >> 12) - (k >> 12)) > 1) continue; for (const o of l2) if (o.kind === 'bush' && Math.hypot(o.x - so.x, o.z - so.z) < 7) n++; }
        if (n > bn) { bn = n; best = so; }
      }
      g.tp(best.x + 1.9, best.z); g.step(3);
      window.cur = best;
    },
    tick: (f) => {
      const b = window.cur && !window.cur.off ? window.cur : (window.cur = findSolid('bush', P.pos, 0, 25));
      if (!b) { hold.iy = 0.6; return; }
      const d = goTo(b.x, b.z, 0.8, 0.25);
      if (d < 2.0) { hold.iy = 0; if (f % 7 === 0) once.sword = true; }
    },
  },
  {
    name: 'combat', frames: 260,
    setup: () => {
      g.begin(); g.step(5); runStory(); invuln();
      const [x, z] = landPoint(0, 90);
      g.tp(x, z); g.step(3);
      for (const [dx, dz, k] of [[3, 2, 'beetle'], [-3, 3, 'beetle'], [1, 5, 'wasp'], [4, -2, 'beetle']]) g.enemies.spawn(k, x + dx, z + dz, {});
      g.step(10);
    },
    tick: (f) => {
      hold.lockHeld = true;
      if (f === 4 || (!P.target && f % 30 === 0)) once.lockPressed = true;
      if (P.target) { const t = P.target.pos; goTo(t.x, t.z, 0.5, 0.06); if (Math.hypot(t.x - P.pos.x, t.z - P.pos.z) < 2.2) hold.iy = 0; }
      const ph = f % 70;
      if (ph < 40) { hold.swordHeld = false; if (ph % 8 === 0) once.sword = true; }
      else if (ph < 62) hold.swordHeld = true; else hold.swordHeld = false;
    },
  },
  {
    name: 'dunes', frames: 190,
    setup: () => {
      g.begin(); g.step(5); runStory(); noFoes();
      const [x, z] = landPoint(1, 100);
      const c = findSolid('cactus', { x, z }, 0, 90);
      g.tp(c.x - 2.6, c.z - 0.5); g.step(3);
      window.cac = c;
    },
    tick: (f) => {
      const c = window.cac;
      if (!c.off) { const d = goTo(c.x, c.z, 0.6, 0.15); if (d < 2.1) { hold.iy = 0; if (f % 16 === 0) once.sword = true; } }
      else { hold.iy = f % 40 < 10 ? 0.4 : 0; if (f % 12 === 0) once.sword = true; }
    },
  },
  {
    name: 'frost', frames: 220,
    setup: () => {
      g.begin(); g.step(5); runStory(); noFoes();
      G.hasHammer = true; G.skyOpen = true; P.setItem('hammer'); g.hud.item('hammer');
      const [x, z] = landPoint(2, 85);
      const c = findSolid('ice', { x, z }, 0, 120);
      g.tp(c.x - 2.4, c.z); g.step(3);
      window.ice = c; window.rock = findSolid('rockS', c, 0, 30);
    },
    tick: (f) => {
      const c = window.ice, r = window.rock;
      if (!c.off) { const d = goTo(c.x, c.z, 0.6, 0.18); if (d < 2.4) { hold.iy = 0; if (f % 30 === 5) once.sword = true; } return; }
      if (!window.popped) { window.popped = true; g.spawnWildFairy(P.pos.clone().add({ x: Math.sin(P.facing) * 2, y: 0.5, z: Math.cos(P.facing) * 2 })); }
      if (r && !r.off) { const d = goTo(r.x, r.z, 0.6, 0.15); if (d < 2.6) { hold.iy = 0; if (f % 34 === 0) once.sword = true; } } else hold.iy = 0;
    },
  },
  {
    name: 'thief', frames: 270,
    setup: () => {
      g.begin(); g.step(5); runStory(); invuln();
      for (const k of [0, 1, 2]) g.grab(k);
      g.step(20); g.tp(0, 12); g.step(10); runStory(); g.step(5);
    },
    tick: (f) => {
      hold.lockHeld = true; if (f === 2 || (!P.target && f % 25 === 0)) once.lockPressed = true;
      if (P.target) { const t = P.target.pos; goTo(t.x, t.z, 0.6, 0.06); if (Math.hypot(t.x - P.pos.x, t.z - P.pos.z) < 3) hold.iy = 0; }
      const ph = f % 60; hold.swordHeld = ph >= 10 && ph < 40;
    },
  },
  {
    name: 'sword', frames: 360,
    setup: () => {
      g.begin(); g.step(5); runStory(); noFoes();
      for (const k of [0, 1, 2]) g.grab(k);
      Object.assign(G, { bossStarted: true, bossDone: true, storm: 1, stormWant: 1 });
      g.castle.start(); g.castle.rising = false; g.castle.progress = 1; g.castle.group.position.y = g.castle.base; g.castle.addSolids();
      P.spawn(P.pos.clone().set(0, W.ground(0, 1.7, 10), 1.7), Math.PI); g.step(5);
      once.use = true;
    },
    tick: () => auto(),
  },
  {
    name: 'gharn', frames: 240,
    setup: () => {
      g.begin(); g.step(5); runStory(); invuln();
      for (const k of [0, 1, 2]) g.grab(k);
      Object.assign(G, { bossStarted: true, bossDone: true, storm: 1, stormWant: 1 });
      g.castle.start(); g.castle.rising = false; g.castle.progress = 1; g.castle.group.position.y = g.castle.base; g.castle.addSolids();
      P.spawn(P.pos.clone().set(0, W.ground(0, 1.7, 10), 1.7), Math.PI); g.step(5);
      once.use = true; g.step(2); runStory(); g.step(30);
      for (const e of g.enemies.list) if (!e.isBoss) { e.dead = true; e.root.visible = false; }
      g.enemies.spawn = () => null;
    },
    tick: (f) => {
      const r = g.rider, at = r.mounted ? r.hpos : r.gpos;
      P.target = r.e; hold.lockHeld = true;
      const d = Math.hypot(at.x - P.pos.x, at.z - P.pos.z);
      hold.iy = d > 9 ? 0.7 : 0; hold.ix = Math.sin(f / 30) * 0.8;
      for (const e of g.enemies.list) if (!e.isBoss && !e.dead) { e.dead = true; e.root.visible = false; }
    },
  },
  {
    name: 'beast', frames: 320,
    setup: () => {
      g.begin(); g.step(5); runStory(); invuln();
      Object.assign(G, { bossStarted: true, bossDone: true, swordDrawn: true, hasBow: true, gateOpen: true, throneDone: true, huntOn: true });
      W.takeSword(); P.equipLegend(); g.fx.setTrail(true); g.hud.legend = true;
      g.rider.state = 'gone'; g.rider.root.visible = g.rider.rig.visible = false;
      const b = g.beasts[0]; b.wake(); g.step(5);
      const p = b.e.pos; g.tp(p.x + 24.5, p.z); g.step(3);
      for (const e of g.enemies.list) if (!e.isBoss) { e.dead = true; e.root.visible = false; }
      window.bst = b;
    },
    tick: (f) => {
      auto();
      const b = window.bst, p = b.e.pos;
      if (G.state !== 'play') return;
      hold.lockHeld = true; if (!P.target && f % 20 === 0) once.lockPressed = true;
      const d = goTo(p.x, p.z, 1, 0.1);
      if (d < 5) { hold.iy = 0; hold.ix = Math.sin(f / 20); if (f % 10 === 0) once.sword = true; }
    },
  },
  {
    name: 'grotto', frames: 360,
    setup: () => {
      g.begin(); g.step(5); runStory(); noFoes();
      G.jars = ['empty']; g.hud.jars(G.jars);
      const h = g.grottos.holes.find((x) => !x.fountain);
      g.tp(h.p.x + 3.5, h.p.z); g.step(3);
      window.hole = h;
    },
    tick: (f) => {
      auto();
      if (G.state !== 'play') { hold.iy = 0; return; }
      if (!G.inGrotto) { goTo(window.hole.p.x, window.hole.p.z, 0.5, 0.2); return; }
      const r = G.inGrotto;
      const d = goTo(r.puddle.x, r.puddle.z, 0.5, 0.12);
      if (d < 2.2) { hold.iy = 0; if (G.jars.includes('empty')) once.use = true; }
    },
  },
  {
    name: 'fountain', frames: 400,
    setup: () => {
      g.begin(); g.step(5); runStory(); noFoes();
      P.maxHearts = 6; P.hearts = 1.5; g.hud.hearts(P.hearts, P.maxHearts);
      const h = g.grottos.holes.find((x) => x.fountain);
      g.tp(h.p.x + 3.5, h.p.z); g.step(3);
      window.hole = h;
    },
    tick: (f) => {
      auto();
      if (G.state !== 'play') { hold.iy = 0; return; }
      if (!G.inGrotto) { goTo(window.hole.p.x, window.hole.p.z, 0.5, 0.2); return; }
      const r = G.inGrotto, d = Math.hypot(P.pos.x - r.C.x, P.pos.z - r.C.z);
      if (d > 3.3) goTo(r.C.x, r.C.z, 0.55, 0.1); else { hold.iy = 0; hold.ix = 0; }
    },
  },
  {
    name: 'swing', frames: 300,
    setup: () => {
      g.begin(); g.step(5); runStory(); noFoes();
      Object.assign(G, { bossDone: true, swordDrawn: true, hasBow: true, gateOpen: true });
      g.story('enterKeep'); g.step(5); runStory();
      const r = K.rooms.find((x) => x.type === 'swing');
      window.SR = r; window.fw = K.yawIn(r);
      P.spawn(K.L(r, -1.2, -9.5), window.fw); g.rig.yaw = window.fw + Math.PI; g.rig.snap = true; g.step(2);
      window.ph = 'run';
    },
    tick: (f) => {
      const r = window.SR, fw = window.fw;
      if (G.state !== 'play') { hold.iy = 0; return; }
      const d = P.pos.clone().sub(r.c), w = d.x * Math.sin(fw) + d.z * Math.cos(fw);
      g.rig.yaw += wrapA(fw + Math.PI - g.rig.yaw) * 0.05;
      if (window.ph === 'run') { hold.iy = 1; if (w > -5.0) { once.jump = true; window.ph = 'air'; } return; }
      if (window.ph === 'air') { if (P.state === 'hang') { window.ph = 'hang'; window.hf = f; } return; }
      if (window.ph === 'hang') { const ch = K.hang?.ch; if (!ch) { window.ph = 'done'; return; } hold.iy = 1; if (f - window.hf > 30 && ch.theta > 0.38 && ch.omega > 0.3) { once.jump = true; window.ph = 'air2'; } return; }
      if (window.ph === 'air2') { if (P.state === 'hang') { window.ph = 'hang'; window.hf = f; } else if (P.grounded) window.ph = 'done'; return; }
      hold.iy = 0.6;
    },
  },
  {
    name: 'trial', frames: 330,
    setup: () => {
      g.begin(); g.step(5); runStory(); noFoes();
      Object.assign(G, { bossDone: true, swordDrawn: true, hasBow: true, gateOpen: true });
      g.story('enterKeep'); g.step(5); runStory();
      const r = K.rooms.find((x) => x.type === 'trial');
      window.TR = r; window.fw = K.yawIn(r);
      P.spawn(K.L(r, 4.2, -5.6), window.fw + Math.PI); g.step(3);
      window.ph = 0; window.pulled = 0; window.air = false;
    },
    tick: (f) => {
      // the room's pan plays first; then pull the lever, run along the edge (clear of the pit) and hop the stones. Each
      // jump goes at the stone's edge (or near enough the next one); on the second stone, back up a step for a run-up
      const r = window.TR, fw = window.fw;
      if (G.state !== 'play') { hold.iy = 0; return; }
      if (!window.pulled) { if (r.trial.t > 0) window.pulled = f; else { hold.iy = 0; once.use = true; return; } }
      if (f - window.pulled < 6) return;
      const steps = [[0.4, -5.8, 'walk', 1], [0, -3.3, 2.3, 0.85, null], [1.7, -0.6, 2.3, 0.85, [0, -3.3]], [2.1, -1.0, 'walk', 0.4],
        [-1.1, 2.0, 2.9, 1, [1.7, -0.6]], [0, 5.4, 2.8, 1, [-1.1, 2.0]]];
      const s = steps[window.ph];
      if (!s) { hold.iy = 0; return; }
      const t = K.L(r, s[0], s[1]), d = goTo(t.x, t.z, s[3], 0.3);
      if (s[2] === 'walk') { if (d < 0.4) window.ph++; return; }
      const q = P.pos.clone().sub(r.c), u = q.x * Math.cos(fw) - q.z * Math.sin(fw), w = q.x * Math.sin(fw) + q.z * Math.cos(fw);
      const on = s[4], edge = on ? Math.max(Math.abs(u - on[0]), Math.abs(w - on[1])) > 0.62 : w > -4.85;
      if (P.grounded && !window.air && (d < s[2] || edge)) { once.jump = true; window.air = true; }
      if (window.air && P.grounded && f % 2 === 0) { window.air = false; if (Math.hypot(t.x - P.pos.x, t.z - P.pos.z) < 1.3) window.ph++; }
    },
  },
  {
    name: 'bosskey', frames: 330,
    setup: () => {
      g.begin(); g.step(5); runStory(); noFoes();
      Object.assign(G, { bossDone: true, swordDrawn: true, hasBow: true, gateOpen: true });
      g.story('enterKeep'); g.step(5); runStory();
      const r = K.rooms.find((x) => x.type === 'twist'); r.named = true;
      window.TW = r;
      P.spawn(K.L(r, 2.5, 0), Math.PI); g.step(3);
      for (const t of r.secret.torches) { t.lit = true; t.fl.m.visible = t.fl.g.visible = true; }
      K.reveal(r);
    },
    tick: (f) => {
      auto();
      if (G.state !== 'play') { hold.iy = 0; return; }
      const c = window.TW.chest;
      if (c.open) { hold.iy = 0; return; }
      const d = goTo(c.p.x, c.p.z, 0.6, 0.15);
      if (d < 1.7) { hold.iy = 0; once.use = true; }
    },
  },
  {
    name: 'sky', frames: 220,
    setup: () => {
      g.begin(); g.step(5); runStory(); noFoes();
      g.act2({ boots: true, hammer: true, sky: true }); g.step(5); runStory();
      const S = g.skyBase, r = S.rooms.find((x) => x.type === 'floatgap'); r.named = true;
      window.FR = r; window.fw = S.yawIn(r);
      P.spawn(S.L(r, 0, -8), window.fw); g.rig.yaw = window.fw + Math.PI; g.rig.snap = true; g.step(3);
    },
    tick: (f) => {
      const S = g.skyBase, fw = window.fw, d = P.pos.clone().sub(window.FR.c), w = d.x * Math.sin(fw) + d.z * Math.cos(fw);
      if (G.state !== 'play') return;
      g.rig.yaw += wrapA(fw + Math.PI - g.rig.yaw) * 0.05;
      hold.iy = 1;
      if (w > -4.3 && !window.jumped) { once.jump = true; window.jumped = true; }
      hold.jumpHeld = window.jumped && !P.grounded;
      void S;
    },
  },
  {
    name: 'summit', frames: 480,
    setup: () => {
      g.begin(); g.step(5); runStory(); invuln();
      g.act2({ boots: true, hammer: true, sky: true }); g.step(5); runStory();
      g.shade.hooks.defeated();
    },
    tick: (f) => {
      auto();
      if (G.state !== 'play') return;
      const wl = g.warlord, p = wl.pos;
      hold.lockHeld = true; if (!P.target && f % 15 === 0) once.lockPressed = true;
      const d = Math.hypot(p.x - P.pos.x, p.z - P.pos.z);
      hold.iy = d > 3 ? 0.6 : 0; hold.ix = Math.sin(f / 25) * 0.7;
      const ph = f % 75; hold.swordHeld = ph >= 15 && ph < 45;
      if (ph === 60) once.roll = true;
    },
  },
  {
    name: 'rescue', frames: 600,
    setup: () => {
      g.begin(); g.step(5); runStory(); invuln();
      g.act2({ boots: true, hammer: true, sky: true }); g.step(5); runStory();
      g.shade.hooks.defeated(); runStory();
      const wl = g.warlord; g.step(60);
      while (wl.e.hp > 0) { wl.go('recover'); wl.onHit({ dmg: 2 }, false, false, wl.e.center, 0, 1); }
    },
    tick: () => auto(),
  },
  {
    name: 'home', frames: 600,
    setup: () => {
      g.begin(); g.step(5); runStory(); invuln();
      g.act2({ boots: true, hammer: true, sky: true }); g.step(5); runStory();
      g.shade.hooks.defeated(); runStory();
      const wl = g.warlord; g.step(60);
      while (wl.e.hp > 0) { wl.go('recover'); wl.onHit({ dmg: 2 }, false, false, wl.e.center, 0, 1); }
      // (the rescue starts 0.6 s later in real time; run it through to the homecoming)
    },
    tick: (f) => {
      if (!window.homeReady) {
        if (G.state === 'cine' && G.cine.story.beats.length >= 10) window.homeReady = true;
        else { for (let i = 0; i < 40 && !(G.state === 'cine' && G.cine.story.beats.length >= 10); i++) { hold.confirm = (i % 6) < 2; g.step(1); } hold.confirm = false; }
      }
      auto();
    },
  },
  {
    name: 'ollo', frames: 360,
    setup: () => {
      g.begin(); g.step(5); runStory(); noFoes();
      G.coins = 420; g.hud.coins(420);
      const o = g.npcs.merchant;
      g.tp(o.pos.x + Math.sin(o.yaw) * 1.7, o.pos.z + Math.cos(o.yaw) * 1.7); g.step(3);
      g.rig.yaw = o.yaw; g.rig.snap = true; g.step(2);
      once.use = true;
    },
    tick: (f) => {
      auto();
      if (G.state === 'shop') {
        window.sf = (window.sf || 0) + 1;
        if (window.sf === 30 || window.sf === 42) once.down = true;
        if (window.sf === 60) once.confirm = true;
      }
    },
  },
  {
    name: 'ride', frames: 300,
    setup: () => {
      g.begin(); g.step(5); runStory(); invuln();
      G.hasHorse = g.steed.owned = true; G.hasBow = true;
      const [x, z] = landPoint(0, 70);
      g.tp(x, z); g.step(3);
      g.steed.place(P.pos.clone().add({ x: 1.6, y: 0, z: 0 }), Math.atan2(-x, -z));
      g.tp(x - 0.2, z); g.step(2);
      once.use = true; g.step(30);
      for (const [dx, dz] of [[20, 12], [26, 8], [30, 16]]) g.enemies.spawn('beetle', x + dx, z + dz, {});
    },
    tick: (f) => {
      const s = g.steed;
      g.rig.yaw += wrapA(s.yaw + Math.PI - g.rig.yaw) * 0.04;
      hold.iy = 1; hold.ix = Math.sin(f / 50) * 0.5;
      if (f === 40 || f === 140) once.roll = true;
      if (f > 70 && f % 24 === 0) once.tech = true;
      if (f === 220) once.jump = true;
    },
  },
  {
    name: 'ocarina', frames: 330,
    setup: () => {
      g.begin(); g.step(5); runStory(); noFoes();
      G.hasHorse = g.steed.owned = true; G.hasOcarina = true;
      const [x, z] = landPoint(0, 62);
      g.tp(x, z); g.step(3); g.rig.yaw = Math.atan2(-x, -z) + Math.PI; g.rig.snap = true; g.step(3);
      hold.wheelHeld = true; g.step(2);
      const slots = [...document.querySelectorAll('#wheel .slot')].map((d) => d.querySelector(':scope > span').dataset.t);
      G.wheel.sel = slots.indexOf('OCARINA'); hold.wheelHeld = false;
    },
    tick: () => {},
  },
  {
    name: 'wheel', frames: 90,
    setup: () => {
      g.begin(); g.step(5); runStory(); noFoes();
      G.hasBow = true; G.hasHammer = true; G.skyOpen = true; G.hasHorse = true;
      G.jars = ['potion', 'pixie', 'fish']; g.hud.jars(G.jars);
    },
    tick: (f) => { hold.wheelHeld = true; const a = f / 90 * Math.PI * 2; hold.ix = Math.cos(a); hold.iy = Math.sin(a); },
  },
  {
    name: 'gameover', frames: 170,
    setup: () => {
      g.begin(); g.step(5); runStory(); noFoes();
      P.hearts = 0; P.state = 'dead'; P.dead = true; P.stateT = 0; P.reviving = false; P.layer('Faint', { ts: 1, fadeIn: 0.06 });
    },
    tick: () => {},
  },
];
