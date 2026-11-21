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
  // ---- directed cameras: fn(dt) returns [pos, look, k]; the camera eases toward it (k = how briskly) and stays above
  // the ground outdoors. Only in play: cutscenes move the camera themselves.
  window.v3 = (x, y, z) => P.pos.clone().set(x, y, z);
  window.CAM = {};
  window.direct = (fn) => {
    CAM.p = null; CAM.yaw = null;
    g.rig.update = (dt) => {
      const r = fn(dt);
      if (!r) return;
      const [pos, look, k = 3] = r;
      if (pos.y < 300) { const gy = W.ground(pos.x, pos.z, pos.y + 2); if (pos.y < gy + 0.6) pos.y = gy + 0.6; }
      const where = G.inGrotto ? 'g' + G.inGrotto.i : G.inSky ? 's' : G.inKeep ? 'k' : 'o';   // (a new place: cut, don't glide)
      if (where !== CAM.where) { CAM.where = where; CAM.p = null; }
      if (!CAM.p) { CAM.p = pos.clone(); CAM.l = look.clone(); }
      const a = 1 - Math.exp(-dt * k);
      CAM.p.lerp(pos, a); CAM.l.lerp(look, a);
      g.camera.position.copy(CAM.p); g.camera.lookAt(CAM.l);
    };
  };
  window.undirect = () => { g.rig.update = window.rigUpdate; };
  // behind the hero (or his mount) and off to one side, swinging round with his facing
  window.chase = ({ dist = 4.6, h = 1.8, side = 0.9, look = 1.0, lead = 1.2, yawK = 2.2, k = 3 } = {}) => (dt) => {
    CAM.yaw = CAM.yaw == null ? P.facing : CAM.yaw + wrapA(P.facing - CAM.yaw) * (1 - Math.exp(-dt * yawK));
    const f = CAM.yaw, F = v3(Math.sin(f), 0, Math.cos(f)), R = v3(-Math.cos(f), 0, Math.sin(f));
    const pos = P.pos.clone().addScaledVector(F, -dist).addScaledVector(R, side); pos.y += h;
    const lk = P.pos.clone().addScaledVector(F, lead); lk.y += look;
    return [pos, lk, k];
  };
  // two things in one frame: from one side of the line between them, back far enough to hold both
  window.frame2 = (a, b, { side = 1, back = 0.3, h = 2.2, min = 5, look = 1.0, k = 2.5, dir = null } = {}) => {   // (dir: hold the framing to one line)
    const m = a.clone().lerp(b, 0.5), d = b.clone().sub(a).setY(0), L = Math.max(d.length(), 0.01);
    d.multiplyScalar(1 / L);
    if (dir) d.copy(dir);
    const n = v3(d.z * side, 0, -d.x * side), dist = Math.max(min, L * 0.9 + 2.5);
    const pos = m.clone().addScaledVector(n, dist).addScaledVector(d, -dist * back); pos.y = Math.max(a.y, b.y) + h;
    return [pos, m.clone().setY((a.y + b.y) / 2 + look), k];
  };
  // trees, rocks and the like near a point (outdoors)
  window.solidsNear = (x, z, r, kinds = null) => {
    let n = 0;
    for (let gx = Math.floor((x - r - 2) / 8); gx <= Math.floor((x + r + 2) / 8); gx++) for (let gz = Math.floor((z - r - 2) / 8); gz <= Math.floor((z + r + 2) / 8); gz++) {
      for (const so of W.grid.get(gx * 4096 + gz) || []) {
        if (so.off || so.y0 > 200 || (kinds && !kinds.includes(so.kind))) continue;
        if (Math.hypot(so.x - x, so.z - z) < r + (so.r || 0)) n++;
      }
    }
    return n;
  };
  // how flat the ground is round a point: the spread of heights on a ring and at the middle (m)
  window.flatness = (x, z, r) => { let lo = 1e9, hi = -1e9; for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI * 2, rr = i === 8 ? 0 : r, t = W.terrain(x + Math.cos(a) * rr, z + Math.sin(a) * rr); lo = Math.min(lo, t); hi = Math.max(hi, t); } return lo < 0.6 ? 99 : hi - lo; };
  // open dry ground along a line (nothing to run into, no water, no cliffs)
  window.clearLine = (x, z, yaw, len, r = 2.6, off = 0) => {   // (off: a line that many metres to the right, for a camera)
    const t0 = W.terrain(x, z);
    for (let s = 0; s <= len; s += 2) {
      const px = x + Math.sin(yaw) * s - Math.cos(yaw) * off, pz = z + Math.cos(yaw) * s + Math.sin(yaw) * off, t = W.terrain(px, pz);
      if (t < 0.6 || Math.abs(t - t0) > 6 || solidsNear(px, pz, r) > 0 || Math.hypot(px, pz) < 30) return false;
    }
    return true;
  };
  // a spot in land k with a clear run of len metres in some direction: [x, z, yaw]
  window.openRun = (k, len, r0 = 60, r1 = 130, camOff = 0) => {
    for (let rr = r0; rr <= r1; rr += 6) for (let da = -0.5; da <= 0.5; da += 0.1) {
      const a = W.centers[k] + da, x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      if (W.region(x, z).idx !== k) continue;
      for (let y = 0; y < 16; y++) { const yaw = (y / 16) * Math.PI * 2; if (clearLine(x, z, yaw, len) && (!camOff || clearLine(x, z, yaw, len, 2.2, camOff))) return [x, z, yaw]; }
    }
    return null;
  };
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
    // Hollowmere: a jog down the path into the square, the camera backing away ahead of him, folk about
    name: 'village', frames: 200,
    setup: () => {
      g.begin(); g.step(5); runStory(); noFoes();
      P.spawn(v3(0, W.ground(0, 34, 60), 34), Math.PI); g.rig.yaw = 0; g.step(3);
      window.t0 = 0;
      direct((dt) => { window.t0 += dt; const s = -1.8 + window.t0 * 0.4; const pos = P.pos.clone().add(v3(s, 1.95, -5.0)); return [pos, P.pos.clone().add(v3(0, 1.1, 0)), 2.5]; });
    },
    tick: (f) => { const d = goTo(0, 16, f < 160 ? 0.62 : 0.3, 0.3); if (d < 1) hold.iy = 0; },
  },
  {
    // Mossgrove: a cluster of bushes with no trees near (nothing between the camera and him); he cuts through them
    // one after another while the camera circles
    name: 'grass', frames: 230,
    setup: () => {
      g.begin(); g.step(5); runStory(); noFoes();
      let best = null, bn = -1;
      for (const [, list] of W.grid) for (const so of list) {
        if (so.kind !== 'bush' || so.off || so.y0 > 200 || W.region(so.x, so.z).idx !== 0) continue;
        if (solidsNear(so.x, so.z, 4.8, ['tree', 'pine', 'cactus', 'rockD', 'rockS', 'spire', 'ice', 'shroom']) > 0 || flatness(so.x, so.z, 8) > 3.6) continue;
        const n = solidsNear(so.x, so.z, 6, ['bush']);
        if (n > bn) { bn = n; best = so; }
      }
      const list = [];
      for (const [, l] of W.grid) for (const o of l) if (o.kind === 'bush' && !o.off && Math.hypot(o.x - best.x, o.z - best.z) < 5.5) list.push(o);
      list.sort((a, b) => Math.atan2(a.z - best.z, a.x - best.x) - Math.atan2(b.z - best.z, b.x - best.x));
      window.bushes = list; window.bi = 0; window.C0 = v3(best.x, W.ground(best.x, best.z, 60), best.z);
      const st = list[0];
      g.tp(st.x + 2.4, st.z + 0.6); g.step(3);
      window.ang = 0.3;
      direct((dt) => { window.ang += dt * 0.16; const c = P.pos, pos = c.clone().add(v3(Math.cos(window.ang) * 3.7, 1.8, Math.sin(window.ang) * 3.7)); return [pos, c.clone().add(v3(0, 0.7, 0)), 2.2]; });
    },
    tick: (f) => {
      const L = window.bushes;
      while (window.bi < L.length && L[window.bi].off) window.bi++;
      const b = L[window.bi];
      if (!b) { hold.iy = 0; return; }
      const d = goTo(b.x, b.z, 0.55, 0.3);
      if (d < 1.55) { hold.iy = 0; if (f % 9 === 0) once.sword = true; }
    },
  },
  {
    // Sunscar: a lone cactus; three cuts, the arms drop off when the trunk below them goes, then the bits get cut
    name: 'dunes', frames: 200,
    setup: () => {
      g.begin(); g.step(5); runStory(); noFoes();
      let c = null;
      for (const [, list] of W.grid) for (const so of list) {
        if (c || so.kind !== 'cactus' || so.off || W.region(so.x, so.z).idx !== 1) continue;
        if (solidsNear(so.x, so.z, 7, null) === 1 && W.terrain(so.x, so.z) > 1 && flatness(so.x, so.z, 10) < 1.4) c = so;
      }
      window.cac = c;
      g.tp(c.x - 3.4, c.z - 0.4); g.step(3);
      const d0 = v3(c.x - P.pos.x, 0, c.z - P.pos.z).normalize(), c0 = v3(c.x, P.pos.y, c.z);
      direct(() => frame2(P.pos, c0, { side: 1, h: 1.7, min: 5.2, look: 0.9, dir: d0 }));
    },
    tick: (f) => {
      const c = window.cac;
      if (!c.off) { const d = goTo(c.x, c.z, 0.45, 0.2); if (d < 1.9) { hold.iy = 0; if (f % 18 === 0) once.sword = true; } }
      else { hold.iy = 0; if (f % 14 === 0 && f < 170) once.sword = true; }
    },
  },
  {
    // Frostreach: the hammer breaks an ice crystal (a fairy flies out), then a rock, chunk by chunk
    name: 'frost', frames: 230,
    setup: () => {
      g.begin(); g.step(5); runStory(); noFoes();
      G.hasHammer = true; G.skyOpen = true; P.setItem('hammer'); g.hud.item('hammer');
      let c = null, r = null;
      for (const [, list] of W.grid) for (const so of list) {
        if (c || so.kind !== 'ice' || so.off || W.region(so.x, so.z).idx !== 2) continue;
        if (solidsNear(so.x, so.z, 4.5, ['pine', 'tree']) > 0 || flatness(so.x, so.z, 7) > 2.0) continue;
        const rk = findSolid('rockS', so, 0, 9);
        if (rk && solidsNear(rk.x, rk.z, 4, ['pine', 'tree']) === 0) { c = so; r = rk; }
      }
      c = c || findSolid('ice', v3(...landPoint(2, 85).flatMap((v, i) => (i ? [0, v] : [v]))), 0, 120);
      window.ice = c; window.rock = r;
      g.tp(c.x - 2.6, c.z); g.step(3);
      // (the side of the line with fewer trees for the camera)
      const sideOf = (sd) => { const [p] = frame2(P.pos, v3(c.x, P.pos.y, c.z), { side: sd, min: 5.4 }); return solidsNear(p.x, p.z, 3.5, ['pine', 'tree']) + solidsNear((p.x + c.x) / 2, (p.z + c.z) / 2, 2.5, ['pine', 'tree']); };
      window.fside = sideOf(1) <= sideOf(-1) ? 1 : -1;
      direct(() => { const t = window.ice.off && window.rock ? window.rock : window.ice; return frame2(P.pos, v3(t.x, P.pos.y, t.z), { side: window.fside, h: 2.0, min: 5.4, look: 0.8 }); });
    },
    tick: (f) => {
      const c = window.ice, r = window.rock;
      if (!c.off) { const d = goTo(c.x, c.z, 0.5, 0.2); if (d < 2.4) { hold.iy = 0; if (f % 30 === 5) once.sword = true; } return; }
      if (!window.popped) { window.popped = true; g.spawnWildFairy(P.pos.clone().add(v3(Math.sin(P.facing) * 2, 0.5, Math.cos(P.facing) * 2))); }
      if (r && !r.off) { const d = goTo(r.x, r.z, 0.5, 0.18); if (d < 2.6) { hold.iy = 0; if (f % 34 === 0) once.sword = true; } } else hold.iy = 0;
    },
  },
  {
    // a fight in an open meadow: lock on, combos, a charged spin; the camera holds both him and his target
    name: 'combat', frames: 270,
    setup: () => {
      g.begin(); g.step(5); runStory(); invuln();
      const o = openRun(0, 16) || [...landPoint(0, 90), 0];
      const [x, z] = o;
      g.tp(x, z); g.step(3);
      for (const [dx, dz, k] of [[3, 2, 'beetle'], [-3, 3, 'beetle'], [1, 5, 'wasp'], [4, -2, 'beetle']]) g.enemies.spawn(k, x + dx, z + dz, {});
      g.step(10);
      direct(() => (P.target ? frame2(P.pos, P.target.pos, { side: 1, h: 2.4, min: 5.5, back: 0.45 }) : chase({ dist: 5, h: 2.4, side: 1.4 })(1 / 30)));
    },
    tick: (f) => {
      if (f === 95) for (const [dx, dz, k] of [[4, 3, 'beetle'], [-4, 2, 'wasp'], [2, -4, 'beetle']]) g.enemies.spawn(k, P.pos.x + dx, P.pos.z + dz, {});   // (a second wave)
      hold.lockHeld = true;
      if (f === 4 || (!P.target && f % 30 === 0)) once.lockPressed = true;
      if (P.target) { const t = P.target.pos; goTo(t.x, t.z, 0.5, 0.06); if (Math.hypot(t.x - P.pos.x, t.z - P.pos.z) < 2.2) hold.iy = 0; }
      const ph = f % 70;
      if (ph < 40) { hold.swordHeld = false; if (ph % 8 === 0) once.sword = true; }
      else if (ph < 62) hold.swordHeld = true; else hold.swordHeld = false;
    },
  },
  {
    name: 'thief', frames: 270,
    setup: () => {
      g.begin(); g.step(5); runStory(); invuln();
      for (const k of [0, 1, 2]) g.grab(k);
      g.step(20); g.tp(0, 12); g.step(10); runStory(); g.step(5);
      direct(() => (P.target ? frame2(P.pos, P.target.pos, { side: 1, h: 2.8, min: 7, back: 0.4 }) : chase({ dist: 6, h: 2.8, side: 2 })(1 / 30)));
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
    // Gharn on his warhorse: the camera keeps both in frame, low enough to see the charge
    name: 'gharn', frames: 260,
    setup: () => {
      g.begin(); g.step(5); runStory(); invuln();
      for (const k of [0, 1, 2]) g.grab(k);
      Object.assign(G, { bossStarted: true, bossDone: true, storm: 1, stormWant: 1 });
      g.castle.start(); g.castle.rising = false; g.castle.progress = 1; g.castle.group.position.y = g.castle.base; g.castle.addSolids();
      P.spawn(P.pos.clone().set(0, W.ground(0, 1.7, 10), 1.7), Math.PI); g.step(5);
      once.use = true; g.step(2); runStory(); g.step(30);
      for (const e of g.enemies.list) if (!e.isBoss) { e.dead = true; e.root.visible = false; }
      g.enemies.spawn = () => null;
      direct(() => { const r = g.rider, at = r.mounted ? r.hpos : r.gpos; return frame2(P.pos, at, { side: 1, h: 2.6, min: 8, back: 0.5, look: 1.4 }); });
    },
    tick: (f) => {
      const r = g.rider, at = r.mounted ? r.hpos : r.gpos;
      P.target = r.e; hold.lockHeld = true;
      const d = Math.hypot(at.x - P.pos.x, at.z - P.pos.z);
      hold.iy = d > 9 ? 0.7 : 0; hold.ix = Math.sin(f / 30) * 0.8;
      if (d < 4 && f % 12 === 0) once.sword = true;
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
      const p = b.e.pos; g.tp(p.x + 16, p.z); g.step(3);
      for (const e of g.enemies.list) if (!e.isBoss) { e.dead = true; e.root.visible = false; }
      window.bst = b;
      direct(() => frame2(P.pos, window.bst.e.pos, { side: 1, h: 3.0, min: 8, back: 0.45, look: 1.5 }));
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
    // a hole in Mossgrove: down he goes, then to the puddle's rim (clear of the light he climbs out by) for a fish
    name: 'grotto', frames: 330,
    setup: () => {
      g.begin(); g.step(5); runStory(); noFoes();
      G.jars = ['empty']; g.hud.jars(G.jars);
      const h = g.grottos.holes.find((x) => !x.fountain);
      let at = null;
      for (let a = 0; a < 16 && !at; a++) { const x = h.p.x + Math.cos(a / 16 * Math.PI * 2) * 4, z = h.p.z + Math.sin(a / 16 * Math.PI * 2) * 4; if (solidsNear(x, z, 1.5) === 0 && solidsNear((x + h.p.x) / 2, (z + h.p.z) / 2, 1) === 0) at = [x, z]; }
      g.tp(...(at || [h.p.x + 3.5, h.p.z])); g.step(3);
      window.hole = h;
      direct(() => {
        if (!G.inGrotto) return chase({ dist: 4.2, h: 2.6, side: 1.2, look: 0.4 })(1 / 30);
        const r = G.inGrotto, C = r.C, pd = r.puddle, away = C.clone().sub(pd).setY(0).normalize();
        return [C.clone().addScaledVector(away, 3.6).add(v3(0, 2.6, 0)), P.pos.clone().lerp(pd, 0.4).add(v3(0, 0.6, 0)), 2.5];
      });
    },
    tick: (f) => {
      auto();
      if (G.state !== 'play') { hold.iy = 0; return; }
      if (!G.inGrotto) { goTo(window.hole.p.x, window.hole.p.z, 0.45, 0.25); return; }
      const r = G.inGrotto;
      if (window.caught) { hold.iy = 0; return; }
      const d = goTo(r.puddle.x, r.puddle.z, 0.4, 0.2);
      if (d < 1.15) { hold.iy = 0; if (G.jars.includes('empty')) once.use = true; else window.caught = true; }
    },
  },
  {
    // the fairy fountain: down the hole in Frostreach, in among the columns; he stands still and the fairies come
    name: 'fountain', frames: 420,
    setup: () => {
      g.begin(); g.step(5); runStory(); noFoes();
      P.maxHearts = 6; P.hearts = 1.5; g.hud.hearts(P.hearts, P.maxHearts);
      const h = g.grottos.holes.find((x) => x.fountain);
      let at = null;
      for (let a = 0; a < 16 && !at; a++) { const x = h.p.x + Math.cos(a / 16 * Math.PI * 2) * 4, z = h.p.z + Math.sin(a / 16 * Math.PI * 2) * 4, bx = x + (x - h.p.x), bz = z + (z - h.p.z); if (solidsNear(x, z, 2.5) === 0 && solidsNear(bx, bz, 3) === 0) at = [x, z]; }
      g.tp(...(at || [h.p.x + 3.5, h.p.z])); g.step(3);
      window.hole = h; window.tin = 0;
      direct((dt) => {
        if (!G.inGrotto) { const h = window.hole.p; return [v3(h.x + 2.2, P.pos.y + 7.8, h.z + 2.8), P.pos.clone().lerp(v3(h.x, P.pos.y, h.z), 0.4), 2.5]; }   // (high over the pines)
        const r = G.inGrotto, C = r.C; window.tin += dt;
        const a = 1.5 + window.tin * 0.07;   // (inside the columns, well clear of the glows)
        return [C.clone().add(v3(Math.cos(a) * 5.0, 3.0, Math.sin(a) * 5.0)), P.pos.clone().lerp(C, 0.5).add(v3(0, 0.9, 0)), 2];
      });
    },
    tick: (f) => {
      auto();
      if (G.state !== 'play') { hold.iy = 0; return; }
      if (!G.inGrotto) { goTo(window.hole.p.x, window.hole.p.z, 0.45, 0.25); return; }
      const r = G.inGrotto, d = Math.hypot(P.pos.x - r.C.x, P.pos.z - r.C.z);
      if (d > 3.3) goTo(r.C.x, r.C.z, 0.45, 0.12); else { hold.iy = 0; hold.ix = 0; }
    },
  },
  {
    // the lantern hall, two rooms long: a run, a leap, then chain to chain across the drop; the camera rides a rail
    // along the side wall, level with the swings
    name: 'swing', frames: 420,
    setup: () => {
      g.begin(); g.step(5); runStory(); noFoes();
      Object.assign(G, { bossDone: true, swordDrawn: true, hasBow: true, gateOpen: true });
      g.story('enterKeep'); g.step(5); runStory();
      const r = K.rooms.find((x) => x.type === 'swing');
      window.SR = r; window.fw = K.yawIn(r);
      P.spawn(K.L(r, 0, -17.2), window.fw); g.rig.yaw = window.fw + Math.PI; g.rig.snap = true; g.step(3); runStory();
      window.ph = 'run'; window.wcam = -17;
      direct((dt) => {
        const q = P.pos.clone().sub(r.c), w = q.x * Math.sin(window.fw) + q.z * Math.cos(window.fw);
        window.wcam += (Math.max(-15.5, Math.min(15.5, w + 1.5)) - window.wcam) * (1 - Math.exp(-dt * 2.2));
        return [K.L(r, 4.4, Math.max(-18.2, Math.min(18.2, window.wcam - 3.4)), 2.7), P.pos.clone().add(v3(0, 0.5, 0)), 3];
      });
    },
    tick: (f) => {
      const r = window.SR, fw = window.fw;
      if (G.state !== 'play') { hold.iy = 0; return; }
      const q = P.pos.clone().sub(r.c), w = q.x * Math.sin(fw) + q.z * Math.cos(fw);
      g.rig.yaw += wrapA(fw + Math.PI - g.rig.yaw) * 0.08;
      if (window.ph === 'run') { hold.iy = 1; if (w > -14.4) { once.jump = true; window.ph = 'air'; } return; }
      if (window.ph === 'air') { hold.iy = 1; if (P.state === 'hang') { window.ph = 'hang'; window.hf = f; } else if (P.grounded) window.ph = 'land'; return; }
      if (window.ph === 'hang') { const ch = K.hang?.ch; hold.iy = 1; if (!ch) { window.ph = 'air'; return; } if (f - window.hf > 13 && ch.theta > 0.5 && ch.omega > 0.3) { once.jump = true; window.ph = 'air'; } return; }
      hold.iy = w < 16 ? 0.5 : 0;
    },
  },
  {
    // the rising hall, two rooms long: the lever, the stones come up, he hops them with care against the clock; a
    // rail camera along the far wall
    name: 'trial', frames: 600,
    setup: () => {
      g.begin(); g.step(5); runStory(); noFoes();
      Object.assign(G, { bossDone: true, swordDrawn: true, hasBow: true, gateOpen: true });
      g.story('enterKeep'); g.step(5); runStory();
      const r = K.rooms.find((x) => x.type === 'trial');
      window.TR = r; window.fw = K.yawIn(r);
      P.spawn(K.L(r, 4.2, -16.0), window.fw + Math.PI); g.step(3); runStory();
      window.S = [[0, -11.75], [0.7, -8.65], [-0.6, -5.55], [0.6, -2.45], [-0.7, 0.65], [0.5, 3.75], [-0.5, 6.85], [0.4, 9.95], [0.0, 13.2]];
      window.cur = [0.4, -14.6]; window.si = 0; window.mode = 'walk'; window.pulled = 0; window.wcam = -16;
      direct((dt) => {
        const q = P.pos.clone().sub(r.c), w = q.x * Math.sin(window.fw) + q.z * Math.cos(window.fw);
        window.wcam += (Math.max(-15, Math.min(15, w + 1)) - window.wcam) * (1 - Math.exp(-dt * 2));
        return [K.L(r, -4.4, Math.max(-18.2, Math.min(18.2, window.wcam - 3.6)), 3.2), P.pos.clone().add(v3(0, 0.3, 0)), 3];
      });
    },
    tick: (f) => {
      const r = window.TR;
      if (G.state !== 'play') { hold.iy = 0; return; }
      if (!window.pulled) { if (r.trial.t > 0) window.pulled = f; else { hold.iy = 0; once.use = true; return; } }
      if (window.si >= window.S.length) { hold.iy = 0; return; }
      const C = K.L(r, ...window.cur), N = K.L(r, ...window.S[window.si]);
      if (window.mode === 'walk') { const d = goTo(C.x, C.z, 0.5, 0.4); if (d < 0.3) { window.mode = 'settle'; window.sf = f; } }
      else if (window.mode === 'settle') { hold.iy = 0; goTo(N.x, N.z, 0, 0.5); if (f - window.sf > 3) window.mode = 'go'; }
      else if (window.mode === 'go') {
        goTo(N.x, N.z, 1, 0.5);
        const dir = N.clone().sub(C).setY(0).normalize(), along = P.pos.clone().sub(C).setY(0).dot(dir);
        if (P.grounded && along > (window.si === 0 ? 0.6 : 0.78)) { once.jump = true; window.mode = 'air'; }
      } else if (window.mode === 'air') { goTo(N.x, N.z, 1, 0.3); if (P.grounded && f % 2 === 0) { window.cur = window.S[window.si]; window.si++; window.mode = 'walk'; } }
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
    // the sky base's gap: he walks off the edge and the Float Boots hold him level on a gold path over the clouds;
    // the camera rides along beside him
    name: 'boots', frames: 190,
    setup: () => {
      g.begin(); g.step(5); runStory(); noFoes();
      g.act2({ boots: true, hammer: true, sky: true }); g.step(5); runStory();
      const S = g.skyBase, r = S.rooms.find((x) => x.type === 'floatgap'); r.named = true;
      window.FR = r; window.fw = S.yawIn(r);
      P.spawn(S.L(r, -0.3, -6.6), window.fw); g.rig.yaw = window.fw + Math.PI; g.rig.snap = true; g.step(3); runStory();
      G.mp = 32; window.wcam = -6.6;
      direct((dt) => {
        const q = P.pos.clone().sub(r.c), w = q.x * Math.sin(window.fw) + q.z * Math.cos(window.fw);
        window.wcam += (w - window.wcam) * (1 - Math.exp(-dt * 2.5));
        return [S.L(r, 4.2, Math.max(-7.4, Math.min(7.4, window.wcam - 1.9)), 0.9), P.pos.clone().add(v3(0, 0.25, 0)), 3];
      });
    },
    tick: (f) => {
      if (G.state !== 'play') { hold.iy = 0; return; }
      g.rig.yaw += wrapA(window.fw + Math.PI - g.rig.yaw) * 0.1;
      const q = P.pos.clone().sub(window.FR.c), w = q.x * Math.sin(window.fw) + q.z * Math.cos(window.fw);
      hold.iy = w < 6.4 ? 0.55 : 0;
    },
  },
  {
    name: 'summit', frames: 690,
    setup: () => {
      g.begin(); g.step(5); runStory(); invuln();
      g.act2({ boots: true, hammer: true, sky: true }); g.step(5); runStory();
      g.shade.hooks.defeated();
      direct(() => (P.target ? frame2(P.pos, P.target.pos, { side: 1, h: 2.6, min: 6.5, back: 0.4 }) : chase({ dist: 5, h: 2.4 })(1 / 30)));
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
    // Ollo's carpet: the short list, the horse bought (one row down from the first)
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
        if (window.sf === 34) once.down = true;
        if (window.sf === 62) once.confirm = true;
      }
    },
  },
  {
    // on horseback across open meadow: a kick to a gallop, arrows at beetles, a hop; the camera tracks alongside
    name: 'ride', frames: 300,
    setup: () => {
      g.begin(); g.step(5); runStory(); invuln();
      G.hasHorse = g.steed.owned = true; G.hasBow = true;
      const o = openRun(0, 70, 50, 140, 4.6) || openRun(0, 70, 50, 140) || [...landPoint(0, 70), 0];
      const [x, z, yaw] = o; window.ryaw = yaw;
      g.tp(x, z); g.step(3);
      g.steed.place(P.pos.clone().add(v3(Math.cos(yaw) * 1.4, 0, -Math.sin(yaw) * 1.4)), yaw);
      g.tp(x, z); g.step(2);
      once.use = true; g.step(30);
      P.setItem('bow'); g.hud.item('bow');
      for (const [s, f] of [[14, 6], [24, -5], [34, 7]]) g.enemies.spawn('beetle', x + Math.sin(yaw) * s + Math.cos(yaw) * f, z + Math.cos(yaw) * s - Math.sin(yaw) * f, {});
      direct((dt) => { const s = g.steed, F = v3(Math.sin(s.yaw), 0, Math.cos(s.yaw)), R = v3(-Math.cos(s.yaw), 0, Math.sin(s.yaw)); return [s.pos.clone().addScaledVector(R, 4.6).addScaledVector(F, -2.8).add(v3(0, 2.2, 0)), s.pos.clone().addScaledVector(F, 2.5).add(v3(0, 1.2, 0)), 3]; });
    },
    tick: (f) => {
      const s = g.steed, a = window.ryaw + Math.sin(f / 70) * 0.25;
      g.rig.yaw += wrapA(a + Math.PI - g.rig.yaw) * 0.08;
      hold.iy = 1; hold.ix = 0;
      if (f === 40 || f === 150) once.roll = true;
      if (f > 60 && f % 26 === 0) once.tech = true;
      if (f === 230) once.jump = true;
      void s;
    },
  },
  {
    // the ocarina: both hands on it at the lips, the fingers on the holes; the horse gallops in and rears
    name: 'ocarina', frames: 330,
    setup: () => {
      g.begin(); g.step(5); runStory(); noFoes();
      G.hasHorse = g.steed.owned = true; G.hasOcarina = true;
      const o = openRun(0, 30, 50, 120) || [...landPoint(0, 62), 0];
      g.tp(o[0], o[1]); g.step(3); g.rig.yaw = o[2] + Math.PI; P.facing = o[2]; g.rig.snap = true; g.step(3);
      hold.wheelHeld = true; g.step(2);
      const slots = [...document.querySelectorAll('#wheel .slot')].map((d) => d.querySelector(':scope > span').dataset.t);
      G.wheel.sel = slots.indexOf('OCARINA'); hold.wheelHeld = false;
    },
    tick: () => {},
  },
  {
    // the winged horse's song: the lead solo, then it comes down out of the sky beside him
    name: 'wingsong', frames: 330,
    setup: () => {
      g.begin(); g.step(5); runStory(); noFoes();
      G.won = true; G.hasPegasus = G.hasOcarina = true; g.pegasus.owned = true;
      const o = openRun(0, 30, 50, 120) || [...landPoint(0, 62), 0];
      g.tp(o[0], o[1]); g.step(3); P.facing = o[2]; g.rig.yaw = o[2] + Math.PI; g.rig.snap = true; g.step(3);
      g.pegasus.place(P.pos.clone().add(v3(80, 0, 0)), 0);
      g.ocarina('pegasus');
    },
    tick: () => {},
  },
  {
    // flying the winged horse: two wing beats off the ground, a climb over the hills, a long glide
    name: 'pegasus', frames: 330,
    setup: () => {
      g.begin(); g.step(5); runStory(); invuln(); noFoes();
      G.won = true; G.hasPegasus = true; g.pegasus.owned = true;
      const o = openRun(0, 30, 50, 140, 6.5) || openRun(0, 60, 50, 140) || [...landPoint(0, 70), 0];
      const [x, z, yaw] = o; window.ryaw = yaw;
      g.tp(x, z); g.step(3);
      g.pegasus.place(P.pos.clone().add(v3(Math.cos(yaw) * 1.4, 0, -Math.sin(yaw) * 1.4)), yaw);
      g.tp(x, z); g.step(2);
      once.use = true; g.step(30);
      window.tf = 0;
      direct((dt) => {
        window.tf += dt;
        const s = g.pegasus, F = v3(Math.sin(s.yaw), 0, Math.cos(s.yaw)), R = v3(-Math.cos(s.yaw), 0, Math.sin(s.yaw));
        const k = Math.min(1, Math.max(0, (window.tf - 2.6) / 2.5));   // from alongside the takeoff to behind and above in the air
        const side = 6.5 * (1 - k) + 2.2 * k, back = 1.0 * (1 - k) + 5.6 * k, up = 2.0 * (1 - k) + 2.4 * k;
        return [s.pos.clone().addScaledVector(R, side).addScaledVector(F, -back).add(v3(0, up, 0)), s.pos.clone().addScaledVector(F, 2 + 2 * k).add(v3(0, 1.1, 0)), 5];
      });
    },
    tick: (f) => {
      const a = window.ryaw + Math.sin(f / 90) * 0.35;
      g.rig.yaw += wrapA(a + Math.PI - g.rig.yaw) * 0.06;
      hold.iy = f < 20 ? 0.6 : 1; hold.ix = 0;
      if (f === 24) once.jump = true;
      hold.jumpHeld = f > 50 && f < 180;
    },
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
