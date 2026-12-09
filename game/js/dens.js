// The beasts' dens: once a beast falls, its tracks lead from its shrine to a barrow that rises out of the ground, and
// under it a small chamber that plays the beast's own habit back at you. Each is a room far off the map, like a grotto
// (grotto.js builds and enters them: they are extra "holes" with `den: k`), with one puzzle and a prize:
//   0 BARKBACK'S WALLOW (Mossgrove)  four heartwood stumps knock out a rhythm: cut them back in the same order.
//                                    The roots part; a heart container waits behind them
//   1 DUNEMAW'S SINK (Sunscar)       a floor of sand tiles that sink under you (it breaches where you stand): keep moving
//                                    over the pit. At the far end the beast's chart: every hole and fountain in the
//                                    lands shows on Wren's map
//   2 FROSTHORN'S CAIRN (Frostreach) three stomping pillars send out rings of ice spikes, as the beast does:
//                                    jump them, run the hall. A heart container at the end
// No soft locks: a fall puts you back at the door without a heart, a wrong cut only replays the rhythm, leaving
// resets a half-done room, and a solved den stays open.
import * as THREE from 'three';
import { ps1Mat } from './ps1.js';
import { mulberry32 } from './noise.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const DEN_Y = 1600;
export const DENS = [
  { key: 'wallow', name: "BARKBACK'S WALLOW", tint: 0x6f8a52, glow: 0xb6ff6a, hint: 'Hoofprints! Barkback came this way... and they lead off, away from his shrine.' },
  { key: 'sink', name: "DUNEMAW'S SINK", tint: 0xc9a468, glow: 0xffc070, hint: 'Claw-furrows in the sand. Dunemaw dragged something this way.' },
  { key: 'cairn', name: "FROSTHORN'S CAIRN", tint: 0x9fc4d8, glow: 0x9feaff, hint: 'Cloven prints in the snow. Frosthorn walked off from his shrine.' },
];
const RISE_AT = 62;   // the barrow rises when you come this close, once its beast is down

// ------------------------------------------------------------------ outdoors: where, the barrow, the tracks
export function placeDens(g, avoid) {
  const W = g.world, out = [];
  for (let k = 0; k < 3; k++) {
    const s = W.shrines[k], R = mulberry32(k * 7717 + 101 + Math.floor(Math.abs(s.x))), tol = [0.9, 1.0, 1.7][k];
    let tries = 0;
    const flat = (x, z, h) => { for (let j = 0; j < 10; j++) { const a = j * Math.PI / 5, rr = j % 2 ? 6.2 : 4; if (Math.abs(W.terrain(x + Math.cos(a) * rr, z + Math.sin(a) * rr) - h) > tol + tries / 250) return false; } return true; };
    const ok = (x, z) => {
      const h = W.terrain(x, z);
      if (h < 1.5 || W.reserved(x, z) || W.region(x, z).idx !== k || !flat(x, z, h)) return false;
      const fa = Math.atan2(s.x - x, s.z - z);   // (the door's footing: level with the mound, or it hangs in the air)
      if (Math.abs(W.terrain(x + Math.sin(fa) * 6.6, z + Math.cos(fa) * 6.6) - h) > 0.8 + Math.min(1.2, tries / 300)) return false;
      if (W.river && W.riverAt(x, z).d < 10) return false;
      if (W.mesaAt(x, z) > 0.5 || g.solidNear(x, z, 7)) return false;
      for (const o of W.shrines) if (Math.hypot(o.x - x, o.z - z) < 40) return false;
      for (const a of avoid) if (Math.hypot(a.x - x, a.z - z) < a.r) return false;
      for (const o of g.holes) if (Math.hypot(o.p.x - x, o.p.z - z) < 28) return false;
      return true;
    };
    for (tries = 0; tries < 1400; tries++) {
      const a = R() * Math.PI * 2, rr = 56 + R() * 50 + tries * 0.06, x = s.x + Math.cos(a) * rr, z = s.z + Math.sin(a) * rr;
      if (!ok(x, z)) continue;
      const face = Math.atan2(s.x - x, s.z - z);   // the door looks back toward the shrine
      const door = V(x + Math.sin(face) * 6.6, 0, z + Math.cos(face) * 6.6);
      const top = Math.min(W.terrain(x, z), W.terrain(door.x, door.z));   // (sunk to the lower of the two: a mound is allowed to be buried on its uphill side)
      out.push({ p: V(x, top, z), k, den: k, top, face, door, shrine: V(s.x, 0, s.z), found: false, state: 0, rise: 0 });
      break;
    }
    if (out.length <= k) console.warn('[dens] no place for den', k);
  }
  return out;
}

function dressDen(g, h) {
  const W = g.world, D = DENS[h.den], M = g.M;
  const stone = ps1Mat({ map: g.T.stone, color: D.tint }), earth = ps1Mat({ map: g.T.path, color: 0x7a6a50 });
  const mound = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(5.2, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), g.T.rock ? ps1Mat({ map: g.T.rock, color: D.tint }) : stone);
  dome.scale.y = 0.62;
  mound.add(dome);
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(5.1, 5.7, 3.2, 14, 1, true), earth);
  skirt.position.y = -1.4;
  mound.add(skirt);
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); mound.add(m); return m; };
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.9, 3.1, 0.9, 1, 3, 1), stone, s * 1.55, 1.55, 4.9);
  add(new THREE.BoxGeometry(4.2, 0.8, 1.1, 3, 1, 1), stone, 0, 3.35, 4.9);
  add(new THREE.BoxGeometry(2.2, 3.0, 0.4), M.black, 0, 1.5, 4.55);
  const brazier = (s) => { const f = W.glow(D.glow, 2.4); f.position.set(s * 1.55, 3.4, 5.5); f.material.opacity = 0.7; mound.add(f); return f; };
  h.flames = [brazier(-1), brazier(1)];
  const root = new THREE.Group();
  root.add(mound);
  root.position.set(h.p.x, h.top - 4, h.p.z);
  root.rotation.y = h.face;
  root.visible = false;
  W.group.add(root);
  h.mesh = root;
  // the tracks: cloven prints from beside the shrine to the door, alternating left and right of the line
  const print = ps1Mat({ color: 0x3a2c20, emissive: false }), tg = new THREE.Group(), s0 = h.shrine, d0 = h.door;
  const n = Math.max(8, Math.floor(Math.hypot(d0.x - s0.x, d0.z - s0.z) / 3.4));
  const dir = V(d0.x - s0.x, 0, d0.z - s0.z).normalize(), side = V(dir.z, 0, -dir.x);
  h.prints = [];
  for (let j = 3; j < n; j++) {
    const u = j / n, sway = Math.sin(u * 7 + h.den) * 2.2 * Math.sin(u * Math.PI), o = (j % 2 ? 0.7 : -0.7) + sway;
    const x = s0.x + (d0.x - s0.x) * u + side.x * o, z = s0.z + (d0.z - s0.z) * u + side.z * o;
    if (W.terrain(x, z) < 0.3 || W.reserved(x, z)) continue;
    const pg = new THREE.Group();
    for (const lx of [-0.13, 0.13]) { const hoof = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.5), print); hoof.position.x = lx; pg.add(hoof); }
    pg.position.set(x, W.terrain(x, z) + 0.05, z);
    pg.rotation.y = Math.atan2(dir.x, dir.z);
    tg.add(pg);
    h.prints.push(pg);
  }
  tg.visible = false;
  W.group.add(tg);
  h.tracks = tg;
}

// the colliders of a risen barrow: posts on either side of the door and the mound itself
export function solidify(g, h) {
  if (h.solids) return;
  const W = g.world, c = Math.cos(h.face), s = Math.sin(h.face);
  const at = (lx, lz) => [h.p.x + lx * c + lz * s, h.p.z - lx * s + lz * c];   // local (x right, z door-ward) -> world
  h.solids = [];
  const [mx, mz] = at(0, -0.6);
  h.solids.push(W.addCyl(mx, mz, 4.6, h.top - 3, h.top + 2.8, { mat: 'rock' }));
  for (const sx of [-1.55, 1.55]) { const [px, pz] = at(sx, 4.9); h.solids.push(W.addCyl(px, pz, 0.55, h.top - 1, h.top + 3.2, { mat: 'masonry' })); }
}

// ------------------------------------------------------------------ the chambers
const TILE = 2;
function seg(n) { return Math.max(1, Math.min(24, Math.round(n / TILE))); }

export function buildDen(g, i, h) {
  const W = g.world, M = g.M, D = DENS[h.den], Y = DEN_Y, C = V(1500 + h.den * 70, Y, 300);
  const grp = new THREE.Group();
  grp.visible = false;
  g.scene.add(grp);
  const stone = ps1Mat({ map: g.T.stone, color: D.tint }), floorM = ps1Mat({ map: g.T.tiles, color: D.tint, affine: 0.4 }), dark = ps1Mat({ color: 0x07060a });
  const slabGeo = (w, hh, d, x, z) => {   // world-tiled UVs so texels stay one size however big the slab is
    const geo = new THREE.BoxGeometry(w, hh, d, seg(w), seg(hh), seg(d)), uv = geo.attributes.uv, ps = geo.attributes.position, nr = geo.attributes.normal;
    for (let k = 0; k < uv.count; k++) {
      const wx = x + ps.getX(k), wz = z + ps.getZ(k), wy = ps.getY(k);
      if (Math.abs(nr.getY(k)) > 0.5) uv.setXY(k, wx / 3, wz / 3); else if (Math.abs(nr.getX(k)) > 0.5) uv.setXY(k, wz / 3, wy / 3); else uv.setXY(k, wx / 3, wy / 3);
    }
    return geo;
  };
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(C.x + x, Y + y, C.z + z); grp.add(m); return m; };
  // a solid slab: its picture and its collider (top at y + hh/2)
  const slab = (w, hh, d, x, y, z, mat = stone, solid = true) => {
    const m = add(slabGeo(w, hh, d, x, z), mat, x, y, z);
    const so = solid ? W.addBox(C.x + x, C.z + z, w / 2, d / 2, 0, Y + y - hh / 2, Y + y + hh / 2, { mat: 'masonry' }) : null;
    return { m, so };
  };
  const room = { i, h, den: h.den, door: true, C, g: grp, Y, fish: [], props: [], beams: [], solids: [], timers: {} };
  const hx = h.den === 2 ? 5.5 : 7, L = h.den === 0 ? 11 : h.den === 1 ? 15 : 16;
  // the shell: floor (not for the sink: its own), walls, a low ceiling
  if (h.den !== 1) slab(hx * 2 + 1.6, 1, L * 2 + 1.6, 0, -0.5, 0, floorM);
  else {
    slab(hx * 2 + 1.6, 1, 4.6, 0, -0.5, -L + 2.3, floorM);   // the door platform
    slab(hx * 2 + 1.6, 1, 4.6, 0, -0.5, L - 2.3, floorM);   // the far one, with the chart
  }
  slab(1, 9, L * 2 + 2, -hx - 0.5, 4, 0); slab(1, 9, L * 2 + 2, hx + 0.5, 4, 0);
  slab(hx * 2 + 2, 9, 1, 0, 4, -L - 0.5); const north = slab(hx * 2 + 2, 9, 1, 0, 4, L + 0.5);
  add(slabGeo(hx * 2 + 2, 1, L * 2 + 2, 0, 0), dark, 0, 8.6, 0);
  // the way out: a shaft of daylight at the door end
  room.entry = C.clone().add(V(0, 0, -L + 3.2));
  room.exitP = C.clone().add(V(0, 0, -L + 1.1));
  room.face = 0;
  const beam = add(new THREE.CylinderGeometry(0.9, 1.5, 7, 12, 1, true), M.beam, 0, 3.5, -L + 1.1), pool = add(new THREE.CircleGeometry(1.5, 14).rotateX(-Math.PI / 2), M.beam, 0, 0.03, -L + 1.1);
  room.beams.push(beam, pool);
  for (const [x, z] of [[-hx + 0.6, -L / 2], [hx - 0.6, -L / 2], [-hx + 0.6, L / 2], [hx - 0.6, L / 2]]) { const f = W.glow(D.glow, 3.2); f.position.set(C.x + x, Y + 2.6, C.z + z); f.material.opacity = 0.5; grp.add(f); }
  const R = mulberry32(h.den * 131 + 17);
  const api = () => g.api || {};
  // the den's bugs: summoned on the den's floor when you come in, cleared when you leave (a fall into a pit kills them)
  room.foes = [];
  room.spawnFoes = (list) => { for (const [k, x, z] of list) { const e = api().spawn?.(k, C.x + x, C.z + z, Y); if (e) { e.den = h.den; room.foes.push(e); } } };
  room.clearFoes = () => { for (const e of room.foes) if (!e.dead) { e.dead = true; e.root.visible = false; } room.foes = []; };
  room.foesAlive = () => room.foes.filter((e) => !e.dead && e.state !== 'dying').length;
  room.foeTick = (dt) => {
    if (!room.spawned && !room.taken && (room.timers.age || 0) > 1.0) { room.spawned = true; room.spawnFoes(room.foeList || []); }
    for (const e of room.foes) if (!e.dead && e.pos.y < Y - 6) { e.dead = true; e.root.visible = false; }
  };
  const reward = () => { if (room.taken) return; if (api().reward?.(h.den, room) === false) return; room.taken = true; if (room.heart) room.heart.visible = false; if (room.chart) room.chart.visible = false; };

  // ---- 0 the wallow: a rhythm of stumps
  if (h.den === 0) {
    const seq = [0, 1, 2, 3].sort(() => R() - 0.5), stumps = [];
    for (let j = 0; j < 4; j++) {
      const x = -4.5 + j * 3, s = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.78, 1.5, 8), ps1Mat({ map: g.T.path, color: 0x7a5a3a }));
      s.position.set(C.x + x, Y + 0.75, C.z + 0.5); grp.add(s);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.12, 8), ps1Mat({ color: 0x2c4a22, emissive: true }));
      cap.position.set(C.x + x, Y + 1.52, C.z + 0.5); grp.add(cap);
      W.addCyl(C.x + x, C.z + 0.5, 0.7, Y - 1, Y + 1.5, { mat: 'rock', noCam: true });
      stumps.push({ x, p: V(C.x + x, Y + 1, C.z + 0.5), cap, lit: 0 });
      // tusk-marks on the wall behind each, a notch more for each place in the rhythm
      for (let n = 0; n <= seq.indexOf(j); n++) add(new THREE.BoxGeometry(0.12, 0.7, 0.1), ps1Mat({ color: 0xd8cfae }), x - 0.3 + n * 0.2, 3.1, 2.6);
    }
    room.seq = seq; room.st = { mode: 'show', t: 0, idx: 0, hitT: 0 };
    room.foeList = [['beetle', -3, -3], ['beetle', 3, -3], ['wasp', 0, 4]];
    room.wallowSolved = false;
    const col = (st, c, k) => st.cap.material.uniforms.uColor.value.set(c).multiplyScalar(k);
    room.tick = (dt, t, player) => {
      const s = room.st;
      s.hitT -= dt; s.t += dt;
      for (const st of stumps) { st.lit = Math.max(0, st.lit - dt * 2.2); }
      if (!room.solved && room.foesAlive() + (room.spawned ? 0 : 1) > 0) {   // (the stumps only knock once the bugs are down)
        s.mode = 'show'; s.t = 0; s.last = -1;
        if (room.spawned && !room.toldFoes) { room.toldFoes = true; api().say?.('Bugs! Clear them out. The stumps are listening for something.', 'wallowfoes'); }
      } else if (!room.solved && s.mode === 'show') {
        const step = Math.floor((s.t - 1.2) / 0.85), ph = (s.t - 1.2) % 0.85;
        if (s.t > 1.2 && step < 4 && ph < 0.55) { const st = stumps[seq[step]]; if (s.last !== step) { s.last = step; api().sfx?.('pluck', { rate: 0.8 + step * 0.18, vol: 0.7 }); } st.lit = 1; }
        if (step >= 4) { s.mode = 'input'; s.idx = 0; s.t = 0; s.last = -1; }
      } else if (!room.solved && s.mode === 'input' && s.t > 16 && s.idx === 0) { s.mode = 'show'; s.t = 0; s.last = -1; }   // (idle a while: it plays again)
      for (const [j, st] of stumps.entries()) {
        const done = room.solved || (s.mode === 'input' && seq.indexOf(j) < s.idx);
        col(st, st.bad > 0 ? 0xff4a3a : 0xb6ff6a, done ? 1 : Math.max(0.18, st.lit));
        if (st.bad > 0) st.bad -= dt;
      }
      if (room.solved) { if (room.gate) { room.gate.m.position.y = Math.max(Y - 4.2, room.gate.m.position.y - dt * 2.4); } if (!room.taken && Math.hypot(player.pos.x - C.x, player.pos.z - (C.z + L - 1.8)) < 1.6) reward(); }
    };
    room.strike = (pos, facing, reach) => {
      const s = room.st;
      if (room.solved || s.mode !== 'input' || s.hitT > 0 || room.foesAlive()) return [];
      const fx = Math.sin(facing), fz = Math.cos(facing);
      for (const [j, st] of stumps.entries()) {
        const dx = st.p.x - pos.x, dz = st.p.z - pos.z, d = Math.hypot(dx, dz);
        if (d > reach + 0.7 || (d > 0.5 && (dx * fx + dz * fz) / d < 0.2)) continue;
        s.hitT = 0.4; s.t = 0;
        if (j === seq[s.idx]) {
          st.lit = 1; s.idx++; api().sfx?.('pluck', { rate: 0.8 + s.idx * 0.18, vol: 0.9 }); api().fx?.sparks(st.p.clone().add(V(0, 0.6, 0)), 0xb6ff6a, 8, 3);
          if (s.idx >= 4) { room.solved = true; api().sfx?.('sigil', { vol: 0.8 }); api().fx?.shake && (api().fx.shake = Math.max(api().fx.shake, 0.6)); room.open(); api().say?.('The roots are parting! Something is shining back there.', 'wallowopen'); }
        } else {
          for (const o of stumps) o.bad = 0.7;
          s.mode = 'show'; s.t = 0; s.last = -1; api().sfx?.('deny', { vol: 0.8 });
          api().say?.('Wrong one! It will play again. Watch the order.', 'wallowbad', 12);
        }
        return [];
      }
      return [];
    };
    // the root-wall at the far end, and the heart behind it
    room.gate = slab(hx * 2, 5, 0.8, 0, 2.5, L - 4.2, ps1Mat({ map: g.T.path, color: 0x6a4a30 }));
    room.solids.push(room.gate.so);
    room.pedestal = add(new THREE.CylinderGeometry(0.5, 0.7, 0.9, 8), stone, 0, 0.45, L - 1.8);
    W.addCyl(C.x, C.z + L - 1.8, 0.7, Y - 1, Y + 0.9, { mat: 'masonry', noCam: true });
    room.heart = add(new THREE.OctahedronGeometry(0.4, 0), ps1Mat({ color: 0xff3048, emissive: true }), 0, 1.7, L - 1.8);
    room.open = () => { if (room.gate.so) { W.removeSolid(room.gate.so); room.gate.so = null; } };
    room.reset = () => {
      room.st = { mode: 'show', t: 0, idx: 0, hitT: 0 };
      room.solved = false; room.taken = false;
      if (!room.gate.so) { room.gate.m.position.y = Y + 2.5; room.gate.so = W.addBox(C.x, C.z + L - 4.2, hx, 0.4, 0, Y, Y + 5, { mat: 'masonry' }); }
      room.heart.visible = true;
    };
  }

  // ---- 1 the sink: sand tiles that go under
  if (h.den === 1) {
    const tiles = [], cols = [-3.6, 0, 3.6], rows = [-8.4, -5, -1.6, 1.8, 5.2, 8.6];
    const sand = ps1Mat({ map: g.T.path, color: 0xd8b878 });
    const pitTop = add(new THREE.PlaneGeometry(hx * 2, L * 2 - 9).rotateX(-Math.PI / 2), dark, 0, -9, 0);
    let prev = 1;
    rows.forEach((z, r) => {
      let gap; do { gap = Math.floor(R() * 3); } while (gap === prev && r > 0); prev = gap;   // (one tile missing per row, never above the last gap)
      cols.forEach((x, c) => {
        if (c === gap && r > 0) return;
        const m = add(new THREE.BoxGeometry(3.0, 0.6, 3.0, 2, 1, 2), sand, x, -0.3, z);
        const t = { x, z, m, so: null, mode: 'up', t: 0, demo: r === 1 && c !== gap && !tiles.some((q) => q.demo) };
        t.so = W.addBox(C.x + x, C.z + z, 1.5, 1.5, 0, Y - 0.8, Y, { mat: 'sand', noCam: true });
        tiles.push(t);
      });
    });
    const fin = add(new THREE.ConeGeometry(0.35, 1.0, 4), ps1Mat({ color: 0x8a6a40 }), 0, -3, 0);
    room.tiles = tiles;
    room.foeList = [['stinger', -3.5, L - 3], ['scarab', 3, L - 2.6]];   // (the stinger shoots at you over the sand; the scarab waits)
    room.tick = (dt, t, player) => {
      room.timers.life = (room.timers.life || 0) + dt;
      const p = player.pos, stand = player.grounded && p.y > Y - 0.4 && p.y < Y + 0.6;
      for (const tl of tiles) {
        const on = stand && Math.abs(p.x - (C.x + tl.x)) < 1.5 && Math.abs(p.z - (C.z + tl.z)) < 1.5;
        if (tl.mode === 'up') {
          if (on || (tl.demo && room.timers.life > 3.5 && room.timers.life < 3.6)) { tl.mode = 'warn'; tl.t = 0; api().sfx?.('slam', { rate: 1.6, vol: 0.4 }); }
        } else if (tl.mode === 'warn') {
          tl.t += dt; tl.m.position.x = C.x + tl.x + Math.sin(tl.t * 60) * 0.05;
          if (Math.random() < dt * 12) api().fx?.dust(V(C.x + tl.x, Y + 0.1, C.z + tl.z), 1, 0xd8b878);
          if (tl.t > 0.8) { tl.mode = 'down'; tl.t = 0; W.removeSolid(tl.so); tl.so = null; api().sfx?.('whoosh', { rate: 0.5, vol: 0.8 }); api().fx?.dust(V(C.x + tl.x, Y + 0.1, C.z + tl.z), 10, 0xd8b878); fin.position.set(tl.x, -0.1, tl.z); fin.userData.t = 0; }
        } else if (tl.mode === 'down') {
          tl.t += dt; tl.m.position.y = Y - 0.3 - Math.min(6, tl.t * 14); tl.m.position.x = C.x + tl.x;
          if (tl.t > 4) { tl.mode = 'up'; tl.m.position.set(C.x + tl.x, Y - 0.3, C.z + tl.z); tl.so = W.addBox(C.x + tl.x, C.z + tl.z, 1.5, 1.5, 0, Y - 0.8, Y, { mat: 'sand', noCam: true }); }
        }
      }
      if (fin.userData.t !== undefined) { fin.userData.t += dt; fin.position.y = Y - 0.1 - Math.max(0, fin.userData.t - 0.8) * 4; fin.position.z += dt * 0.0; }
      // the chart, on its stand at the far end
      if (!room.taken && Math.hypot(p.x - C.x, p.z - (C.z + L - 2)) < 1.6 && Math.abs(p.y - Y) < 1.2) reward();
    };
    room.chart = add(new THREE.BoxGeometry(0.9, 0.06, 0.65), ps1Mat({ color: 0xf2e2b0, emissive: true }), 0, 1.4, L - 2);
    add(new THREE.CylinderGeometry(0.4, 0.55, 1.3, 8), stone, 0, 0.65, L - 2);
    W.addCyl(C.x, C.z + L - 2, 0.55, Y - 1, Y + 1.3, { mat: 'masonry', noCam: true });
    room.reset = () => { room.taken = false; room.timers.life = 0; for (const tl of tiles) { tl.mode = 'up'; tl.t = 0; tl.m.position.set(C.x + tl.x, Y - 0.3, C.z + tl.z); if (!tl.so) tl.so = W.addBox(C.x + tl.x, C.z + tl.z, 1.5, 1.5, 0, Y - 0.8, Y, { mat: 'sand', noCam: true }); } };
  }

  // ---- 2 the cairn: pillars that stomp rings of ice spikes outward
  if (h.den === 2) {
    const ice = ps1Mat({ color: 0x9feaff, emissive: true }), emit = [[-2.2, -5.5, 3.0, 0], [2.4, 0.5, 3.4, 1.1], [-1.4, 6.8, 2.8, 0.5]].map(([x, z, per, ph]) => {
      const pil = add(new THREE.CylinderGeometry(0.55, 0.7, 3.2, 8), ps1Mat({ map: g.T.stone, color: 0x8ab4c8 }), x, 1.6, z);
      W.addCyl(C.x + x, C.z + z, 0.7, Y - 1, Y + 3.2, { mat: 'masonry', noCam: true });
      const orb = add(new THREE.OctahedronGeometry(0.4, 0), ice, x, 3.5, z);
      const spikes = []; for (let k = 0; k < 22; k++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.9, 4), ice); sp.visible = false; grp.add(sp); spikes.push(sp); }
      return { x, z, per, ph, orb, spikes, r: -1, last: -1 };
    });
    room.hurtT = 0;
    room.foeList = [['mite', 1.5, -3], ['mite', -1.5, 3.5], ['mite', 1, 10]];
    room.emit = emit;   // (the stompers: the playtest bot reads them)
    room.ringR = (e) => { const ph = ((room.timers.life || 0) + e.ph) % e.per; return ph < 1.1 ? ph * 5.2 + 0.8 : -1; };
    room.tick = (dt, t, player) => {
      room.timers.life = (room.timers.life || 0) + dt; room.hurtT -= dt;
      const p = player.pos, T0 = room.timers.life;
      for (const e of emit) {
        const ph = ((T0 + e.ph) % e.per), tele = ph > e.per - 0.7;
        const k = tele ? 1 + Math.sin(T0 * 40) * 0.3 : 0.7; e.orb.scale.setScalar(k);
        const age = ph;   // 0 right after the stomp
        const r = age < 1.1 ? age * 5.2 + 0.8 : -1;   // (out to ~6.5 m: the door and the prize stay out of reach)
        if (e.last > ph) { api().sfx?.('slam', { rate: 0.8, vol: 0.9 }); api().fx?.dust(V(C.x + e.x, Y + 0.2, C.z + e.z), 8, 0xd8f0ff); if (api().fx) api().fx.shake = Math.max(api().fx.shake, 0.3); }
        e.last = ph;
        e.spikes.forEach((sp, j) => {
          sp.visible = r > 0;
          if (r > 0) { const a = (j / e.spikes.length) * Math.PI * 2; sp.position.set(C.x + e.x + Math.cos(a) * r, Y + 0.4, C.z + e.z + Math.sin(a) * r); sp.scale.y = Math.max(0.2, 1 - age / 1.3); }
        });
        // the rings bite the mites too: one caught in a ring is frozen a moment, no worse: strike it then
        if (r > 0) for (const f of room.foes) {
          if (f.dead || f.state === 'dying' || (f.ringT || 0) > T0) continue;
          if (Math.abs(Math.hypot(f.pos.x - (C.x + e.x), f.pos.z - (C.z + e.z)) - r) < 0.5) { f.ringT = T0 + 2.5; f.flash = 1; api().fx?.sparks(f.center, 0x9feaff, 8, 3); api().freeze?.(f, 2.2); }
        }
        // a ring only bites feet on the floor: jump it
        if (r > 0 && room.hurtT <= 0 && player.grounded && p.y < Y + 0.5 && Math.abs(Math.hypot(p.x - (C.x + e.x), p.z - (C.z + e.z)) - r) < 0.55) {
          room.hurtT = 1.4;
          if (api().hurt?.(V(C.x + e.x, p.y, C.z + e.z))) api().say?.('Jump the ring! Frosthorn does that too.', 'cairnring', 25);
        }
      }
      if (!room.taken && Math.hypot(p.x - C.x, p.z - (C.z + L - 2)) < 1.6 && Math.abs(p.y - Y) < 1.2) reward();
    };
    room.pedestal = add(new THREE.CylinderGeometry(0.5, 0.7, 0.9, 8), stone, 0, 0.45, L - 2);
    W.addCyl(C.x, C.z + L - 2, 0.7, Y - 1, Y + 0.9, { mat: 'masonry', noCam: true });
    room.heart = add(new THREE.OctahedronGeometry(0.4, 0), ps1Mat({ color: 0xff3048, emissive: true }), 0, 1.7, L - 2);
    room.reset = () => { room.taken = false; room.timers.life = 0; room.hurtT = 0; room.heart.visible = true; };
  }
  // every den: its clock, its bugs, then its own puzzle
  const tick0 = room.tick, reset0 = room.reset;
  room.tick = (dt, t, player) => { room.timers.age = (room.timers.age || 0) + dt; room.foeTick(dt); tick0(dt, t, player); };
  room.reset = () => { room.clearFoes(); room.spawned = false; room.toldFoes = false; room.timers.age = 0; reset0(); };
  room.reset();
  // a den already solved: open, and nothing left to take
  room.presolve = () => {
    room.taken = true;
    if (room.heart) room.heart.visible = false;
    if (room.chart) room.chart.visible = false;
    if (h.den === 0) { room.solved = true; room.open(); room.gate.m.position.y = Y - 4.2; }
  };
  return room;
}

// ------------------------------------------------------------------ per-frame (outdoors)
// unlocked: the beasts that are down. active: whether the hero is out in the lands (not in a dungeon)
export function updateDens(g, dt, t, player, unlocked, api) {
  for (const h of g.holes) {
    if (h.den == null) continue;
    const up = !!unlocked[h.den];
    if (!h.mesh) continue;
    h.tracks.visible = up;
    if (up && h.state === 0 && Math.hypot(player.pos.x - h.p.x, player.pos.z - h.p.z) < RISE_AT) { h.state = 1; h.rise = 0; h.mesh.visible = true; api.rising?.(h); }
    if (h.state >= 1) {
      h.mesh.visible = true;
      if (h.rise < 1) {
        h.rise = Math.min(1, h.rise + dt / 3.2);
        const e = h.rise * h.rise * (3 - 2 * h.rise);
        h.mesh.position.y = h.top - 4 + 4 * e;
        if (Math.random() < dt * 14) api.fx?.dust(V(h.p.x + (Math.random() - 0.5) * 8, h.top + 0.2, h.p.z + (Math.random() - 0.5) * 8), 2, 0x8a7a6a);
        if (h.rise >= 1) { api.fx && (api.fx.shake = Math.max(api.fx.shake, 0.5)); solidify(g, h); api.risen?.(h); }
      } else solidify(g, h);
    } else h.mesh.visible = false;
    if (up && h.prints) {
      const near = Math.hypot(player.pos.x - h.p.x, player.pos.z - h.p.z) < 70 || Math.hypot(player.pos.x - h.shrine.x, player.pos.z - h.shrine.z) < 40;
      const glow = (h.den != null && api.solved?.(h.den)) ? 0 : near ? 0.5 + Math.sin(t * 2 + h.den) * 0.2 : 0;
      for (const pg of h.prints) for (const m of pg.children) m.material.uniforms.uColor.value.setRGB(0.23 + glow * 0.5, 0.17 + glow * 0.25, 0.12);
    }
    if (h.flames) for (const f of h.flames) f.material.opacity = 0.55 + Math.sin(t * 7 + h.den) * 0.12;
  }
}

// the door a hero stands at (in front of a risen barrow, on the ground)
export function denAt(g, p) {
  for (const h of g.holes) if (h.den != null && h.rise >= 1 && Math.hypot(p.x - h.door.x, p.z - h.door.z) < 1.7 && Math.abs(p.y - g.world.terrain(h.door.x, h.door.z)) < 1.6) return h;
  return null;
}

export const denSetup = { dressDen };
