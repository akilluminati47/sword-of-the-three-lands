// The beasts' dens: once a beast falls, its tracks lead from its shrine to a barrow that rises out of the ground, and
// under it a small chamber that plays the beast's own habit back at you. Each is a room far off the map, like a grotto
// (grotto.js builds and enters them: they are extra "holes" with `den: k`), with one puzzle and a prize:
//   0 BARKBACK'S WALLOW (Mossgrove)  four vines, each strung from a stump to another hanging over it, hold the root wall
//                                    shut (a root runs from each to its knot on the wall). They light up in turn: cut
//                                    them in that order and it sinks; out of order, they grow back. KING GLOOP past it
//   1 DUNEMAW'S SINK (Sunscar)       sand tiles over a pit: the pale ones hold a moment, the dark ones hardly at all.
//                                    Past it, DIGSBY, and the beast's chart: every hole and fountain in the lands shows
//                                    on Wren's map
//   2 FROSTHORN'S CAIRN (Frostreach) three stomping pillars send out rings of ice spikes and rows of them bar the hall.
//                                    Clear its mites for the bars to lift: past them, BIG CHILL; a heart container
// Each den's far hall is where its squatter lives (wardens.js; main.js runs the fight): a door that bars behind you.
// The puzzles are the world's own: its seed picks the order and the way over the sand.
// No soft locks: a fall puts you back at the door without a heart, a wrong cut only grows the vines back, leaving
// resets a half-done room, and a solved den stays open.
import * as THREE from 'three';
import { ps1Mat } from './ps1.js';
import { mulberry32 } from './noise.js';
import { heartModel } from './hearts.js';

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

// the collider of a risen barrow: the mound and its door, as they're drawn
export function solidify(g, h) {
  if (h.solids) return;
  h.solids = [g.world.addMesh(h.mesh, { mat: 'rock' })];   // (its own faces: the dome, the skirt, the door's stones)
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
  slab(hx * 2 + 2, 9, 1, 0, 4, -L - 0.5);
  add(slabGeo(hx * 2 + 2, 1, L * 2 + 2, 0, 0), dark, 0, 8.6, 0);
  // the way out: a shaft of daylight at the door end
  room.entry = C.clone().add(V(0, 0, -L + 3.2));
  room.exitP = C.clone().add(V(0, 0, -L + 1.1));
  room.face = 0;
  const beam = add(new THREE.CylinderGeometry(0.9, 1.5, 7, 12, 1, true), M.beam, 0, 3.5, -L + 1.1), pool = add(new THREE.CircleGeometry(1.5, 14).rotateX(-Math.PI / 2), M.beam, 0, 0.03, -L + 1.1);
  room.beams.push(beam, pool);
  for (const [x, z] of [[-hx + 0.6, -L / 2], [hx - 0.6, -L / 2], [-hx + 0.6, L / 2], [hx - 0.6, L / 2]]) { const f = W.glow(D.glow, 3.2); f.position.set(C.x + x, Y + 2.6, C.z + z); f.material.opacity = 0.5; grp.add(f); }
  const R = mulberry32((W.seed | 0) * 101 + h.den * 131 + 17);   // (the world's own puzzle, the same for everyone in it)
  // ---- the hall past the room: the squatter's. A doorway in the end wall with bars, four posts, the prize at the end
  const AH = 8.5, AL = 18, DW = 2.2, Z1 = L + AL, ew = AH + 1 - DW, zp = Z1 - 2.4;
  for (const sx of [-1, 1]) { slab(ew, 12, 1, sx * (DW + ew / 2), 5.5, L + 0.5); slab(1, 12, AL + 2, sx * (AH + 0.5), 5.5, L + AL / 2); }
  slab(DW * 2, 7, 1, 0, 8, L + 0.5);
  slab(AH * 2 + 2, 12, 1, 0, 5.5, Z1 + 0.5);
  {
    const z0 = h.den === 1 ? L : L + 0.8, m = ps1Mat({ map: [g.T.path, g.T.sand, g.T.snow][h.den], color: [0x6e5634, 0xffe6bc, 0xd8ecf8][h.den], affine: 0.4 });
    slab(AH * 2 + 1.6, 1, Z1 + 0.8 - z0, 0, -0.5, (z0 + Z1 + 0.8) / 2, m);
  }
  add(slabGeo(AH * 2 + 2, 1, AL + 2, 0, 0), dark, 0, 11.6, L + AL / 2);
  room.arena = { c: V(C.x, Y, C.z + (L + 1 + Z1) / 2), y: Y, hx: AH, hz: (Z1 - L - 1) / 2, posts: [], door: V(C.x, Y, C.z + L + 0.5), prize: V(C.x, Y, C.z + zp) };
  for (const x of [-5.2, 5.2]) for (const z of [L + 5.5, L + 13.5]) {
    const post = add(new THREE.CylinderGeometry(0.62, 0.85, 12, 7), ps1Mat({ map: [g.T.bark, g.T.sandstone, g.T.stone][h.den], color: [0xb09070, 0xffffff, 0x9fc4d8][h.den] }), x, 5.5, z);
    post.rotation.y = x + z;
    W.addCyl(C.x + x, C.z + z, 0.78, Y - 1, Y + 11, { mat: 'masonry' });
    room.arena.posts.push({ x: C.x + x, z: C.z + z, r: 0.85 });
  }
  for (const [x, z] of [[-AH + 0.6, L + 4], [AH - 0.6, L + 4], [-AH + 0.6, L + 9.5], [AH - 0.6, L + 9.5], [-AH + 0.6, L + 15], [AH - 0.6, L + 15], [-3, Z1 - 0.6], [3, Z1 - 0.6]]) { const f = W.glow(D.glow, 3.6); f.position.set(C.x + x, Y + 2.8, C.z + z); f.material.opacity = 0.5; grp.add(f); }
  // what's lying about: mud and toadstools, ribs in the sand, standing ice
  for (let n = 0; n < 12; n++) {
    const sx = R() < 0.5 ? -1 : 1, x = sx * (AH - 0.5 - R() * 1.3), z = L + 2 + (n + R()) * (AL - 3) / 12, k = 0.6 + R() * 0.8;
    if (h.den === 0) {
      const pud = add(new THREE.CircleGeometry(0.9 * k, 9).rotateX(-Math.PI / 2), ps1Mat({ color: 0x33240f }), sx * R() * 6, 0.02 + n * 0.002, z); pud.rotation.y = n;
      add(new THREE.CylinderGeometry(0.08, 0.12, 0.5 * k, 5), ps1Mat({ color: 0xd8cfae }), x, 0.25 * k, z);
      add(new THREE.ConeGeometry(0.34 * k, 0.28 * k, 7), ps1Mat({ color: n % 3 ? 0x9cff7a : 0xd86a4a, emissive: n % 3 > 0 }), x, 0.6 * k, z);
    } else if (h.den === 1) {
      const rib = add(new THREE.TorusGeometry(0.9 * k, 0.09, 4, 8, Math.PI * 0.8), ps1Mat({ color: 0xe8dcb8 }), x, 0.05, z); rib.rotation.set(0, sx * 0.5 + n, 0.3);
      if (n % 2) add(new THREE.ConeGeometry(0.9 * k, 0.5 * k, 7), ps1Mat({ map: g.T.path, color: 0xd8b878 }), sx * (AH - 0.4), 0.2, z);
    } else {
      const ic = add(new THREE.ConeGeometry(0.32 * k, 1.9 * k, 5), ps1Mat({ map: g.T.ice, color: 0xbfe8ff, emissive: n % 3 === 0 }), x, 0.9 * k, z); ic.rotation.z = -sx * 0.18;
    }
  }
  // the bars over its doorway: roots, ribs or ice, up out of the floor
  const barG = new THREE.Group(), barM = ps1Mat({ map: [g.T.bark, null, g.T.ice][h.den], color: [0x8a6a48, 0xe8dcb8, 0xbfe8ff][h.den], emissive: h.den === 2 });
  for (let n = 0; n < 6; n++) { const b = new THREE.Mesh(new THREE.ConeGeometry(0.28, 4.4, 5), barM); b.position.set(-DW + 0.4 + n * (DW * 2 - 0.8) / 5, 2.2, (n % 2) * 0.15); b.rotation.set(0, n, (n % 2 ? 1 : -1) * 0.05); barG.add(b); }
  barG.position.set(C.x, Y, C.z + L + 0.5); grp.add(barG);
  const bars = room.bars = { shut: true, so: null, k: 0 };   // (k: 0 up, 1 sunk)
  bars.close = () => { bars.shut = true; if (!bars.so) bars.so = W.addBox(C.x, C.z + L + 0.5, DW, 0.4, 0, Y - 1, Y + 4.4, { mat: 'masonry' }); };
  bars.open = (now) => { bars.shut = false; if (bars.so) { W.removeSolid(bars.so); bars.so = null; } if (now) bars.k = 1; };
  bars.tick = (dt) => { bars.k = bars.shut ? Math.max(0, bars.k - dt * 3) : Math.min(1, bars.k + dt * 1.1); barG.position.y = Y - 4.7 * bars.k; barG.visible = bars.k < 1; };
  room.bossGone = false; room.fight = false;
  // the fight's over (main.js): the bars sink, the prize is there to take
  room.won = () => { room.fight = false; room.bossGone = true; bars.open(); if (!room.taken) room.prize.visible = true; };
  const api = () => g.api || {};
  // the den's bugs: summoned on the den's floor when you come in, cleared when you leave (a fall into a pit kills them)
  room.foes = [];
  room.spawnFoes = (list) => { for (const [k, x, z] of list) { const e = api().spawn?.(k, C.x + x, C.z + z, Y); if (e) { e.den = h.den; e.pack = room.foes; room.foes.push(e); } } };
  room.clearFoes = () => { for (const e of room.foes) if (!e.dead) { e.dead = true; e.root.visible = false; } room.foes = []; };
  room.foesAlive = () => room.foes.filter((e) => !e.dead && e.state !== 'dying').length;
  room.foeTick = (dt) => {
    if (!room.spawned && !room.taken && (room.timers.age || 0) > 1.0) { room.spawned = true; room.spawnFoes(room.foeList || []); }
    for (const e of room.foes) if (!e.dead && e.pos.y < Y - 6) { e.dead = true; e.root.visible = false; }
  };
  const reward = () => { if (room.taken) return; if (api().reward?.(h.den, room) === false) return; room.taken = true; room.prize.visible = false; };

  // ---- 0 the wallow: vines to cut, in the order they light
  if (h.den === 0) {
    const seq = [0, 1, 2, 3], vines = [];
    do { for (let n = 3; n > 0; n--) { const q = Math.floor(R() * (n + 1)); [seq[n], seq[q]] = [seq[q], seq[n]]; } } while (seq.every((v, n) => v === n) || seq.every((v, n) => v === 3 - n));   // (never straight along the row)
    // the root-wall at the far end
    const GZ = L - 4.2, WZ = 0.5;
    room.gate = slab(hx * 2, 5, 0.8, 0, 2.5, GZ, ps1Mat({ map: g.T.path, color: 0x6a4a30 }));
    room.solids.push(room.gate.so);
    room.open = () => { if (room.gate.so) { W.removeSolid(room.gate.so); room.gate.so = null; } };
    // (a sword swing crosses at about 0.55 m, its tip 0.65 m out: so the stumps are low and slim, and the vine's cut there)
    const LOW = 0.28, CUT = 0.56, TOP = 2.3, bark = ps1Mat({ map: g.T.bark, color: new THREE.Color(1.5, 1.2, 0.9) }), wood = ps1Mat({ map: g.T.path, color: 0xf0c888 }), sap = ps1Mat({ color: 0xbfe88a, emissive: true });
    const tube = (pts, r, n, mat, into) => { const geo = new THREE.TubeGeometry(pts, n, r, 5), uv = geo.attributes.uv, len = pts.getLength(); for (let q = 0; q < uv.count; q++) uv.setX(q, uv.getX(q) * len * 1.2); const m = new THREE.Mesh(geo, mat); into.add(m); return m; };
    const twist = (y0, y1, ph) => { const c = new THREE.Curve(); c.getPoint = (u) => { const y = y0 + (y1 - y0) * u, a = y * 5 + ph; return V(Math.cos(a) * 0.075, y, Math.sin(a) * 0.075); }; return c; };
    for (let j = 0; j < 4; j++) {
      const x = -4.5 + j * 3, gx = x * 0.5, green = ps1Mat({ map: g.T.path, color: 0x7cc850 }), lamp = ps1Mat({ color: 0xb6ff6a, emissive: true }), knot = ps1Mat({ color: 0xff9a3a, emissive: true });
      // the stump it grows from, and the one it hangs from
      add(new THREE.CylinderGeometry(0.33, 0.48, LOW, 9), bark, x, LOW / 2, WZ); add(new THREE.CylinderGeometry(0.28, 0.28, 0.03, 9), wood, x, LOW, WZ);
      const hang = new THREE.CylinderGeometry(0.42, 0.36, 8.2 - TOP, 9, 8), hp = hang.attributes.position, hu = hang.attributes.uv;
      for (let q = 0; q < hp.count; q++) { hu.setY(q, hu.getY(q) * 3); const low = hp.getY(q) < -2.8 ? 1.55 : hp.getY(q) < -2 ? 1.22 : 1; hp.setX(q, hp.getX(q) * low); hp.setZ(q, hp.getZ(q) * low); }
      add(hang, bark, x, (8.2 + TOP) / 2, WZ); add(new THREE.CylinderGeometry(0.46, 0.46, 0.03, 9), wood, x, TOP, WZ);
      // its lights: a ring round each stump, and a glow
      const ring = (r, y) => add(new THREE.TorusGeometry(r, 0.06, 5, 12).rotateX(Math.PI / 2), lamp, x, y, WZ), gl = [[0.3, 1.5], [TOP, 2.0]].map(([y, k2]) => { const q = W.glow(D.glow, k2); q.position.set(C.x + x, Y + y, C.z + WZ); q.material.opacity = 0; grp.add(q); return q; });
      ring(0.36, LOW); ring(0.56, TOP + 0.04);
      // the vine, in the two pieces it's cut into: one rooted below, one above
      const piece = (y, len, leaves) => {
        const q = new THREE.Group(); q.position.set(C.x + x, Y + y, C.z + WZ); grp.add(q);
        for (const ph of [0, 2.1, 4.2]) tube(twist(0, len, ph + (y === TOP ? (TOP - CUT) * 5 : 0)), 0.062, Math.max(4, Math.round(Math.abs(len) * 12)), green, q);
        for (let n = 0; n < leaves; n++) { const lf = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), green), a = n * 2.4 + j; lf.position.set(Math.cos(a) * 0.17, len * (0.16 + n * 0.17), Math.sin(a) * 0.17); lf.scale.set(1.1, 0.25, 0.6); lf.rotation.set(0.3, -a, 0.5); q.add(lf); }
        const end = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.03, 7), sap); end.position.y = len; end.visible = false; q.add(end);
        return { q, end };
      };
      const lo = piece(LOW, CUT - LOW, 0), up = piece(TOP, CUT - TOP, 5);
      // its root, along the floor and up the wall to its knot (the wall's own, so they sink with it)
      tube(new THREE.CatmullRomCurve3([V(x, 0.02, WZ + 0.35), V(x + 0.25, 0.04, WZ + 2), V((x + gx) / 2 - 0.2, 0.04, WZ + 4), V(gx, 0.03, GZ - 0.4)].map((v) => v.add(C))), 0.1, 14, green, grp);
      tube(new THREE.CatmullRomCurve3([V(gx, -2.5, -0.44), V(gx + 0.12, -1.8, -0.44), V(gx - 0.08, -1.2, -0.44), V(gx, -0.7, -0.44)]), 0.1, 8, green, room.gate.m);
      const kn = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), knot); kn.position.set(gx, -0.55, -0.48); room.gate.m.add(kn);
      vines.push({ j, x, p: V(C.x + x, Y + CUT, C.z + WZ), green, lamp, knot, gl, lo, up, lit: 0, bad: 0, cut: false, k: 0, hold: 0, sway: 0, so: null });
      W.addCyl(C.x + x, C.z + WZ, 0.36, Y - 1, Y + LOW, { mat: 'wood', noCam: true });
    }
    room.vines = vines; room.seq = seq;
    const fresh = () => ({ mode: 'show', t: 0, idx: 0, hitT: 0, last: -1 });
    room.st = fresh();
    room.foeList = [['gloop', -3, -3], ['beetle', 3, -3], ['gloop', 0, 4]];
    const grown = (v) => { if (!v.so) v.so = W.addCyl(v.p.x, v.p.z, 0.34, Y, Y + TOP, { mat: 'wood', noCam: true }); }, gone = (v) => { if (v.so) { W.removeSolid(v.so); v.so = null; } };
    const snip = (v) => {
      v.cut = true; v.sway = 1; gone(v);
      api().sfx?.('cut', { vol: 1 }); api().sfx?.('leaves', { rate: 1.2, vol: 0.7 });
      api().fx?.shatter?.(v.p.clone(), [0x7cc850, 0xa8e070, 0x4a8a34], 12, 3); api().fx?.sparks(v.p.clone(), 0xe8ffc0, 8, 3);
    };
    const regrow = (wait) => { let any = false; for (const v of vines) if (v.cut) { v.cut = false; v.k = 1; v.hold = wait; any = true; } if (any) api().sfx?.('leaves', { rate: 0.6, vol: 1 }); };
    const paint = (m, c, k) => m.uniforms.uColor.value.set(c).multiplyScalar(k);
    room.tick = (dt, t, player) => {
      const s = room.st, bugs = !room.solved && room.foesAlive() + (room.spawned ? 0 : 1) > 0;
      s.hitT -= dt; s.t += dt;
      for (const v of vines) v.lit = Math.max(0, v.lit - dt * 2.2);
      if (bugs) {   // (they only light once the bugs are down)
        s.mode = 'show'; s.t = 0; s.last = -1;
        if (room.spawned && !room.toldFoes) { room.toldFoes = true; api().say?.('Bugs! Clear them out first. THEN we see about those vines.', 'wallowfoes'); }
      } else if (!room.solved && s.mode === 'show') {
        const step = Math.floor((s.t - 1.2) / 0.85), ph = (s.t - 1.2) % 0.85;
        if (s.t > 0.4 && !room.toldVines) { room.toldVines = true; api().say?.('Those vines are holding the door shut! Watch which ones light up, then cut them in that order.', 'wallowvines'); }
        if (s.t > 1.2 && step < 4 && ph < 0.55) { const v = vines[seq[step]]; if (s.last !== step) { s.last = step; api().sfx?.('pluck', { rate: 0.8 + step * 0.18, vol: 0.8 }); } v.lit = 1; }
        if (step >= 4) { s.mode = 'input'; s.t = 0; s.last = -1; }
      } else if (!room.solved && s.mode === 'input' && s.t > 5) { s.mode = 'show'; s.t = 0; s.last = -1; }   // (it plays again, and again, till you cut)
      for (const v of vines) {
        if (room.solved && !v.cut) { v.cut = true; v.k = 1; gone(v); }
        v.hold = Math.max(0, v.hold - dt); v.bad = Math.max(0, v.bad - dt); v.sway = Math.max(0, v.sway - dt * 0.9);
        if (v.cut) v.k = Math.min(1, v.k + dt * 7);
        else if (!v.hold && v.k > 0) { v.k = Math.max(0, v.k - dt * 1.7); if (v.k === 0) v.sway = 0.4; }
        if (!v.cut && v.k === 0 && !v.so) grown(v);
        // a cut one shrinks back to its stumps, swinging; growing back, it reaches for itself again
        const sw = Math.sin(t * 9 + v.j) * v.sway * 0.16 + Math.sin(t * 1.4 + v.j * 2) * 0.03 * v.k;
        v.up.q.scale.set(1, 1 - v.k * 0.6, 1); v.up.q.rotation.set(sw * 0.6, 0, sw); v.lo.q.scale.set(1, 1 - v.k * 0.4, 1);
        v.up.end.visible = v.lo.end.visible = v.k > 0.02;
        const done = v.cut && (room.solved || seq.indexOf(v.j) < s.idx), glow = v.bad > 0 ? 1 : done ? 0.8 : v.lit;
        paint(v.lamp, v.bad > 0 ? 0xff4a3a : 0xb6ff6a, Math.max(0.3, glow));
        paint(v.green, v.bad > 0 ? 0xd06a4a : 0x7cc850, done ? 0.45 : 1.05 + v.lit * 1.3);
        paint(v.knot, done ? 0xb6ff6a : v.bad > 0 ? 0xff4a3a : 0xff9a3a, done ? 1 : 0.8 + v.lit * 0.5);
        for (const q of v.gl) { q.material.opacity = glow * 0.85; q.material.color.set(v.bad > 0 ? 0xff4a3a : D.glow); }
      }
      if (room.solved && room.gate) room.gate.m.position.y = Math.max(Y - 4.2, room.gate.m.position.y - dt * 2.4);
    };
    room.strike = (pos, facing, reach) => {
      const s = room.st;
      if (room.solved || s.hitT > 0 || pos.y > Y + 1.8) return [];
      const fx = Math.sin(facing), fz = Math.cos(facing);
      let v = null, best = Math.min(reach, 2.2) * 0.4 + 0.5;   // (the one nearest the blade)
      for (const q of vines) {
        const dx = q.p.x - pos.x, dz = q.p.z - pos.z, d = Math.hypot(dx, dz);
        if (!q.cut && q.k < 0.3 && d < best && (d < 0.4 || (dx * fx + dz * fz) / d > 0.25)) { v = q; best = d; }
      }
      if (!v) return [];
      s.hitT = 0.4; s.t = 0; snip(v);
      if (room.foesAlive()) { regrow(0.5); return []; }   // (not yet: it just grows back)
      if (v.j === seq[s.idx]) {
        s.mode = 'input'; s.idx++; v.lit = 1; api().sfx?.('pluck', { rate: 0.8 + s.idx * 0.18, vol: 0.9 });
        if (s.idx >= 4) { room.solved = true; api().sfx?.('sigil', { vol: 0.8 }); api().fx?.shake && (api().fx.shake = Math.max(api().fx.shake, 0.6)); room.open(); api().say?.('The roots are parting! Hero, do you smell that? Something stinks.', 'wallowopen'); }
      } else {
        for (const o of vines) o.bad = 0.8;
        s.mode = 'show'; s.t = -0.8; s.last = -1; s.idx = 0; regrow(0.45); api().sfx?.('deny', { vol: 0.8 });
        api().say?.('Wrong vine! They all grew back. Watch the lights again.', 'wallowbad', 12);
      }
      return [];
    };
    room.reset = () => {
      room.st = fresh(); room.toldVines = false;
      for (const v of vines) { v.cut = false; v.k = v.hold = v.bad = v.lit = v.sway = 0; grown(v); }
      room.solved = false; room.taken = false;
      if (!room.gate.so) { room.gate.m.position.y = Y + 2.5; room.gate.so = W.addBox(C.x, C.z + GZ, hx, 0.4, 0, Y, Y + 5, { mat: 'masonry' }); }
    };
  }

  // ---- 1 the sink: sand tiles that go under
  if (h.den === 1) {
    const tiles = [], cols = [-3.6, 0, 3.6], rows = [-8.4, -5, -1.6, 1.8, 5.2, 8.6];
    const sand = ps1Mat({ map: g.T.path, color: 0xd8b878 });
    const softM = ps1Mat({ map: g.T.path, color: 0x8f7240 });
    add(new THREE.PlaneGeometry(hx * 2, L * 2 - 9).rotateX(-Math.PI / 2), dark, 0, -9, 0);
    // one firm tile a row, side to middle to side (no line runs straight through: you have to turn and jump for them),
    // and beside it, as often as not, a dark one that gives the moment you touch it
    const side = R() < 0.5 ? 0 : 2, way = [2 - side, 1, side, side, 1, 2 - side];
    rows.forEach((z, r) => {
      const at = way[r], decoy = R() < 0.85 ? (at === 1 ? (R() < 0.5 ? 0 : 2) : 2 - at) : -1;
      cols.forEach((x, c) => {
        if (c !== at && c !== decoy) return;
        const soft = c === decoy;
        const m = add(new THREE.BoxGeometry(3.0, 0.6, 3.0, 2, 1, 2), soft ? softM : sand, x, -0.3, z);
        const t = { x, z, m, so: null, mode: 'up', t: 0, soft, hold: soft ? 0.12 : 0.85, demo: soft && !tiles.some((q) => q.demo) };
        t.so = W.addBox(C.x + x, C.z + z, 1.5, 1.5, 0, Y - 0.8, Y, { mat: 'sand', noCam: true });
        tiles.push(t);
      });
    });
    const fin = add(new THREE.ConeGeometry(0.35, 1.0, 4), ps1Mat({ color: 0x8a6a40 }), 0, -3, 0);
    room.tiles = tiles;
    room.foeList = [['stinger', -3.5, L - 2.6], ['fusebug', 3, L - 2.6]];   // (the stinger shoots at you over the sand; the fusebug waits, lit)
    room.tick = (dt, t, player) => {
      room.timers.life = (room.timers.life || 0) + dt;
      const p = player.pos, stand = player.grounded && p.y > Y - 0.4 && p.y < Y + 0.6;
      for (const tl of tiles) {
        const on = stand && Math.abs(p.x - (C.x + tl.x)) < 1.5 && Math.abs(p.z - (C.z + tl.z)) < 1.5;
        if (tl.mode === 'up') {
          if (on || (tl.demo && room.timers.life > 2.2 && room.timers.life < 2.3)) { tl.mode = 'warn'; tl.t = 0; api().sfx?.('slam', { rate: 1.6, vol: 0.4 }); }
        } else if (tl.mode === 'warn') {
          tl.t += dt; tl.m.position.x = C.x + tl.x + Math.sin(tl.t * 60) * 0.05;
          if (Math.random() < dt * 12) api().fx?.dust(V(C.x + tl.x, Y + 0.1, C.z + tl.z), 1, 0xd8b878);
          if (tl.t > tl.hold) { tl.mode = 'down'; tl.t = 0; W.removeSolid(tl.so); tl.so = null; api().sfx?.('whoosh', { rate: 0.5, vol: 0.8 }); api().fx?.dust(V(C.x + tl.x, Y + 0.1, C.z + tl.z), 10, 0xd8b878); fin.position.set(tl.x, -0.1, tl.z); fin.userData.t = 0; }
        } else if (tl.mode === 'down') {
          tl.t += dt; tl.m.position.y = Y - 0.3 - Math.min(6, tl.t * 14); tl.m.position.x = C.x + tl.x;
          if (tl.t > 4) { tl.mode = 'up'; tl.m.position.set(C.x + tl.x, Y - 0.3, C.z + tl.z); tl.so = W.addBox(C.x + tl.x, C.z + tl.z, 1.5, 1.5, 0, Y - 0.8, Y, { mat: 'sand', noCam: true }); }
        }
      }
      if (fin.userData.t !== undefined) { fin.userData.t += dt; fin.position.y = Y - 0.1 - Math.max(0, fin.userData.t - 0.8) * 4; fin.position.z += dt * 0.0; }
      if (!room.toldSand && !room.taken && room.timers.life > 2.2) { room.toldSand = true; api().say?.('Did you see that? The dark sand drops right away. Stick to the pale ones, and keep moving!', 'sinksand'); }
    };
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
    // rows of ice spikes across the hall, up and down in turn
    const ROW_T = 3.4, ROW_UP = 1.7, rowsOf = [-2.4, 3.8, 10.6].map((z, n) => ({ z, ph: n * 1.15, so: null, sp: Array.from({ length: 10 }, (_, k) => {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.5, 2.5, 5), ice); sp.userData.x = C.x - hx + 0.55 + k * (hx * 2 - 1.1) / 9; sp.position.set(sp.userData.x, Y - 1.25, C.z + z + (k % 2 ? 0.18 : -0.18)); sp.rotation.y = k; grp.add(sp); return sp;
    }) }));
    room.rows = rowsOf;
    room.hurtT = 0;
    room.foeList = [['mite', 1.5, -3.6], ['rockling', -1.5, 2], ['mite', 1, 9]];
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
      // the rows: a shiver and a glitter on the floor, then up they come, a wall of ice till they sink again
      for (const w of rowsOf) {
        const ph = (T0 + w.ph) % ROW_T, up = ph < ROW_UP, tele = ph > ROW_T - 0.6;
        const k = up ? Math.min(1, ph / 0.12) : Math.max(0, 1 - (ph - ROW_UP) / 0.35);
        for (const sp of w.sp) { sp.visible = k > 0.02 || tele; sp.position.y = Y - 1.25 + 2.3 * k + (tele ? 0.22 : 0); sp.position.x = sp.userData.x + (tele ? Math.sin(T0 * 50 + sp.userData.x) * 0.04 : 0); }
        if (up && !w.so) {
          w.so = W.addBox(C.x, C.z + w.z, hx, 0.35, 0, Y - 1, Y + 2.3, { mat: 'ice', noCam: true });
          api().sfx?.('crystal', { rate: 0.7, vol: 0.5, at: V(C.x, Y + 1, C.z + w.z) });
          if (Math.abs(p.z - (C.z + w.z)) < 0.7 && p.y < Y + 1.6) { api().hurt?.(V(p.x, p.y, C.z + w.z + 0.75)); player.pos.z = C.z + w.z - 0.75; }
        }
        if (!up && w.so) { W.removeSolid(w.so); w.so = null; }
      }
    };
    room.reset = () => { room.taken = false; room.timers.life = 0; room.hurtT = 0; for (const w of rowsOf) if (w.so) { W.removeSolid(w.so); w.so = null; } };
  }
  // the prize, at the far end of the squatter's hall
  if (h.den === 1) room.prize = add(new THREE.BoxGeometry(0.9, 0.06, 0.65), ps1Mat({ color: 0xf2e2b0, emissive: true }), 0, 1.4, zp);
  else { room.prize = heartModel(W); room.prize.position.set(C.x, Y + 1.8, C.z + zp); grp.add(room.prize); }
  add(new THREE.CylinderGeometry(0.5, 0.7, 0.9, 8), stone, 0, 0.45, zp);
  W.addCyl(C.x, C.z + zp, 0.7, Y - 1, Y + 0.9, { mat: 'masonry', noCam: true });
  // every den: its clock, its bugs, its own puzzle, then the hall past it
  const tick0 = room.tick, reset0 = room.reset;
  room.tick = (dt, t, player) => {
    room.timers.age = (room.timers.age || 0) + dt; room.foeTick(dt); tick0(dt, t, player);
    bars.tick(dt);
    const p = player.pos;
    if (h.den === 2 && bars.shut && !room.fight && (room.taken || (room.spawned && !room.foesAlive()))) { bars.open(); if (!room.taken) { api().sfx?.('door', { rate: 0.8 }); api().say?.('That did it! The ice bars are sinking.', 'cairnbars'); } }
    if (!room.bossGone && !room.fight && !bars.shut && p.z > C.z + L + 4 && Math.abs(p.y - Y) < 2 && api().boss?.(h.den, room)) { room.fight = true; bars.close(); }
    room.prize.rotation.y += dt * (h.den === 1 ? 0.8 : 2);
    if (room.bossGone && !room.taken && !room.fight && Math.hypot(p.x - C.x, p.z - (C.z + zp)) < 1.7 && Math.abs(p.y - Y) < 1.4) reward();
  };
  room.reset = () => {
    room.clearFoes(); room.spawned = false; room.toldFoes = false; room.timers.age = 0; reset0();
    room.boss?.sleep(); room.fight = false; room.bossGone = !!api().beaten?.(h.den); room.prize.visible = room.bossGone;
    if (h.den === 2) { bars.close(); bars.k = 0; } else bars.open(true);
    bars.tick(0);
  };
  room.reset();
  // a den already solved: open, and nothing left to take
  room.presolve = () => {
    room.taken = true;
    room.prize.visible = false;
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
