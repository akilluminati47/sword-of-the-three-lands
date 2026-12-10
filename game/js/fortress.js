// Gharn's true fortress: once every land is free, Elder Bram shows where the goblin king really lives. A range rises
// out of the sea past Mossgrove's coast (annex.js): a wooded neck of land from the forest, a ring of peaks, and in
// the valley behind them a great castle. Its gate pours out Gharn's army (goblins, again and again) until you come
// near: then the guards drop the portcullis and nothing more comes out, and nobody gets in. The walls are too tall
// to climb; the keep's flat roof, guarded by archers, is for the winged horse. On the roof a squat tower, and in it
// a door with a lock the size of a shield, watched by skeletons. That door needs Gharn's own key (main.js: the key
// quest). Inside: not yet.
import * as THREE from 'three';
import { Annex, sm } from './annex.js';
import { ps1Mat, tiledCyl } from './ps1.js';

// a box with its texture tiled at one even size on every face, its faces cut into a grid about a tile apart: the PS1
// shader's affine warp (ps1.js uAffine) drags a texture across a big triangle, so a 60 m wall in two triangles had its
// courses sloping and a crease corner to corner. at: [u, v, y], the box's centre in the fortress's frame (put() places
// it there, turned to the frame): then the UVs come from where each corner is in that frame, so every wall's courses
// lie level on one height grid and carry on from box to box and round the corners
const FORT_H = 18;   // (the curtain wall's height over the valley floor)
function tBox(w, h, d, tile = 2.4, at = null) {
  const n = (s) => Math.max(1, Math.round(s / tile));
  const g = new THREE.BoxGeometry(w, h, d, n(w), n(h), n(d)), uv = g.attributes.uv, P = g.attributes.position, N = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), nx = Math.abs(N.getX(i)), ny = Math.abs(N.getY(i));
    // (local +z is along u, local +x is -v: put() turns the box by the frame's yaw)
    const fu = (at ? at[0] : 0) + z, fv = (at ? at[1] : 0) - x, fy = (at ? at[2] : 0) + y;
    if (ny > 0.5) uv.setXY(i, fu / tile, fv / tile);          // (tops and bottoms)
    else if (nx > 0.5) uv.setXY(i, fu / tile, fy / tile);     // (faces looking along v: courses run along u)
    else uv.setXY(i, fv / tile, fy / tile);                   // (faces looking along u: courses run along v)
  }
  return g;
}

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
export const FORT = { B: 8, ROOF: 30, rise: 7.5 };
const MOAT = { floor: FORT.B - 5, water: FORT.B - 0.3 };
const ARMY = { cap: 20, every: [1.6, 2.8] };   // (his army out of the gate: twenty at most, one every couple of seconds)   // (the moat inside the walls: its floor, its surface)   // the valley floor, the keep's roof above it, how long it takes to rise

export class Fortress {
  constructor({ world, scene, fx, sfx, grunts, glow }) {
    Object.assign(this, { world, scene, fx, sfx, grunts, glow });
    const W = world, c0 = W.centers[0], end = W.river[W.river.length - 1];
    // out past Mossgrove's coast, on the side away from where the river meets the sea
    const aR = Math.atan2(end[1], end[0]), a = c0 + (angDiff(aR, c0) > 0 ? -0.42 : 0.42);
    this.d = V(Math.cos(a), 0, Math.sin(a)); this.t = V(-Math.sin(a), 0, Math.cos(a));
    this.on = false; this.gateOpen = true; this.gateY = 1; this.army = []; this.garrison = []; this.guards = [];
    this.spawnT = 3; this.shutT = 0; this.hooks = {};
    const B = FORT.B;
    this.F = this.L(458, 0);
    this.gate = this.L(428, 0); this.gate.y = B;
    this.mouth = this.L(420, 0); this.mouth.y = B;
    this.roofY = B + FORT.ROOF;
    this.door = this.L(466.6, 0); this.door.y = this.roofY;
    // the box of land it covers
    const cs = [[225, -140], [225, 140], [535, -140], [535, 140]].map(([u, v]) => this.L(u, v));
    const box = { x0: Math.min(...cs.map((p) => p.x)), x1: Math.max(...cs.map((p) => p.x)), z0: Math.min(...cs.map((p) => p.z)), z1: Math.max(...cs.map((p) => p.z)) };
    this.annex = new Annex(world, { ...box, cell: 5, raw: (x, z) => this.raw(x, z), mat: (x, z, h, sl) => this.mat(x, z, h, sl), tint: [0.9, 1.0, 0.92] });
  }

  // u: out from the island's centre, v: across
  L(u, v, y = 0) { return V(this.d.x * u + this.t.x * v, y, this.d.z * u + this.t.z * v); }
  uv(x, z) { return [x * this.d.x + z * this.d.z, x * this.t.x + z * this.t.z]; }

  raw(x, z) {
    const n = this.world.noise, [u, v] = this.uv(x, z), B = FORT.B;
    let h = -9;
    // the neck of land from Mossgrove's coast, rising gently
    if (u < 350) {
      const w = 22 + n.fbm(u * 0.03, 3.1, 2) * 6, top = 3.4 + Math.max(0, u - 225) / 125 * (B - 3.4) + n.fbm(x * 0.05, z * 0.05, 2) * 0.7;
      h = Math.max(h, top - 12.4 * (1 - sm(w + 12, w, Math.abs(v))));
    }
    // the valley, its ring of peaks (a pass where the neck comes in), cliffs down to the sea
    const du = u - 430, dist = Math.hypot(du, v), ang = Math.atan2(v, du);
    const pass = sm(0.55, 0.3, Math.abs(angDiff(ang, Math.PI)));   // (toward the island: the way in)
    const rim = 88 + n.fbm(Math.cos(ang) * 2 + 7, Math.sin(ang) * 2, 3) * 14;
    if (dist < rim + 40) {
      let g = B + n.fbm(x * 0.03, z * 0.03, 2) * 1.2;
      const peaks = (n.ridged(x * 0.012 + 4, z * 0.012 - 2, 5) ** 1.6) * 46 + 10;
      g += peaks * sm(rim - 30, rim - 4, dist) * (1 - pass * sm(rim - 30, rim, dist) * 0.92);
      g = g * sm(rim + 34, rim + 14, dist) + -9 * (1 - sm(rim + 34, rim + 14, dist));
      h = Math.max(h, g);
    }
    // the castle stands on a flat; inside its walls the ground drops away into the moat (five metres down)
    const fu = Math.abs(u - 458), fv = Math.abs(v);
    if (fu < 46 && fv < 40) h = h + (B - h) * sm(46, 36, fu) * sm(40, 32, fv);
    if (u > 428 && u < 488 && fv < 27) h = MOAT.floor;
    // the road: from the neck to the gate, eased flat
    if (u > 230 && u < 430 && Math.abs(v) < 6) h = h + ((3.4 + Math.min(1, (u - 225) / 125) * (B - 3.4)) - h) * sm(6, 2.5, Math.abs(v)) * 0.8;
    return h;
  }

  mat(x, z, h, slope) {
    const [u, v] = this.uv(x, z);
    if (u > 228 && u < 430 && Math.abs(v) < 2.6) return 5;
    if (Math.abs(u - 458) < 34 && Math.abs(v) < 30) return 7;
    if (h > 50) return 3;
    if (slope > 0.9 || h > 20) return 4;
    return 1;
  }

  // set it up: rising true starts it under the sea (reveal() lifts it), false: already standing (a loaded save)
  build(rising) {
    if (this.on) return;
    this.on = true;
    const A = this.annex, W = this.world;
    A.on = true;
    A.setLift(rising ? -70 : 0);
    A.build();
    const g = A.group, M = W.M, B = FORT.B;
    const purple = ps1Mat({ color: 0x5a2a78 }), iron = ps1Mat({ color: 0x4a4852 }), roofM = ps1Mat({ color: 0x2a2234 }), wallM = M.stone;
    const yaw = Math.atan2(this.d.x, this.d.z);
    const put = (geo, mat, u, v, y, ry = 0) => { const m = new THREE.Mesh(geo, mat); const p = this.L(u, v, y); m.position.copy(p); m.rotation.y = yaw + ry; g.add(m); return m; };
    // a wall: a box along u (or across), and its solid
    const wall = (u0, u1, v0, v1, y0, y1, mat = wallM) => {
      const u = (u0 + u1) / 2, v = (v0 + v1) / 2, hu = Math.abs(u1 - u0) / 2, hv = Math.abs(v1 - v0) / 2;
      put(tBox(hv * 2, y1 - y0, hu * 2, 2.4, [u, v, (y0 + y1) / 2]), mat, u, v, (y0 + y1) / 2);   // (y0: down to the moat's floor for the walls round it)
      const p = this.L(u, v);
      return A.box(p.x, p.z, hv, hu, yaw, y0, y1);
    };
    const tower = (u, v, r, h, cap = true) => {
      const parts = [put(tiledCyl(r * 1.08, r * 1.08, 3.6, 10, 2.4), wallM, u, v, B - 3.7),   // (its foot, down in the moat)
        put(tiledCyl(r, r * 1.08, h, 10, 2.4), wallM, u, v, B - 2 + h / 2)];
      if (cap) parts.push(put(new THREE.ConeGeometry(r * 1.25, r * 1.6, 10), roofM, u, v, B - 2 + h + r * 0.8));
      const p = this.L(u, v);
      A.cyl(p.x, p.z, r, B - 3, B - 2 + h);
      A.faces(parts);
    };
    // the curtain wall: front (with the gate), back, two sides; towers at the corners and either side of the gate
    const H = FORT_H;
    const D = MOAT.floor - 1;
    wall(426.5, 429.5, -27, -4.5, D, B + H); wall(426.5, 429.5, 4.5, 27, D, B + H);
    wall(486.5, 489.5, -27, 27, D, B + H);
    wall(426.5, 489.5, -28.5, -25.5, D, B + H); wall(426.5, 489.5, 25.5, 28.5, D, B + H);
    const over = [put(tBox(9, H - 10, 3, 2.4, [428, 0, B + 10 + (H - 10) / 2]), wallM, 428, 0, B + 10 + (H - 10) / 2)];   // over the gate (and all the dressing that's solid to its own faces)
    for (const [u, v] of [[428, -27], [428, 27], [488, -27], [488, 27]]) tower(u, v, 5, 26);
    for (const s of [-1, 1]) tower(428, s * 8, 3.6, 23);
    // the ramparts: a broad stone walk along the inside of every wall top (a landing anyone can find, on the way up)
    const walk = (u0, u1, v0, v1) => { const u = (u0 + u1) / 2, v = (v0 + v1) / 2; put(tBox(Math.abs(v1 - v0), 0.8, Math.abs(u1 - u0), 2.4, [u, v, B + H - 0.4]), wallM, u, v, B + H - 0.4); const p = this.L(u, v); A.box(p.x, p.z, Math.abs(v1 - v0) / 2, Math.abs(u1 - u0) / 2, yaw, B + H - 0.8, B + H); };
    walk(429.5, 433.5, -25.5, 25.5); walk(482.5, 486.5, -25.5, 25.5); walk(433.5, 482.5, -25.5, -21.5); walk(433.5, 482.5, 21.5, 25.5);
    this.walks = [[431.5, -23.5], [431.5, 23.5], [484.5, 23.5], [484.5, -23.5]];   // (its corners: the patrols' way round)
    // merlons along the wall tops
    for (let v = -24; v <= 24; v += 3) { if (Math.abs(v) < 6) continue; over.push(put(tBox(1.4, 1.6, 1.4, 2.4, [427.6, v, B + H + 0.8]), wallM, 427.6, v, B + H + 0.8)); }
    // the gate: a dark arch and the portcullis (down: a solid; up: gone)
    put(tBox(9, 10, 0.4), M.dark, 429.8, 0, B + 5);
    const pc = this.portcullis = new THREE.Group();
    for (let i = -4; i <= 4; i++) { const b = new THREE.Mesh(tBox(0.22, 10.4, 0.22), iron); b.position.set(i, 0, 0); pc.add(b); }
    for (let j = 0; j < 5; j++) { const b = new THREE.Mesh(tBox(9, 0.22, 0.22), iron); b.position.set(0, -4.5 + j * 2.2, 0); pc.add(b); }
    for (let i = -4; i <= 4; i++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 4), iron); sp.position.set(i, -5.4, 0); sp.rotation.x = Math.PI; pc.add(sp); }
    pc.position.copy(this.L(427.4, 0, B + 5 + 9)); pc.rotation.y = yaw;
    g.add(pc);
    { const p = this.L(428, 0); this.gateSolid = { args: [p.x, p.z, 4.5, 1.6, yaw, B - 1, B + 11] }; }
    // the keep: a great block, its flat roof the plateau the archers hold; crenellated, a brazier at each corner
    const k0 = 447, k1 = 477, kv = 13, R = this.roofY;
    wall(k0, k1, -kv, kv, D, R);
    // the moat's water, all round the keep inside the walls: 54 across (v) and 60 along (u), so it meets every wall and
    // its edges end inside them (it lay turned a quarter, short of the gate wall and the back by 3 m: a dry strip)
    { const w = new THREE.Mesh(new THREE.PlaneGeometry(54, 60, 12, 12), ps1Mat({ map: W.T.water, transparent: true, opacity: 0.86, scroll: new THREE.Vector2(0.02, 0.01), affine: 0 }));
      w.rotation.x = -Math.PI / 2; w.rotation.z = yaw; w.position.copy(this.L(458, 0, MOAT.water)); w.renderOrder = 1; g.add(w); this.moatWater = w; }
    // the hallway from the gate to the keep: in under the front wall, across the moat half under water, into the keep's
    // foot (where his hall really lies: through the roof door, down). Stone walls, a pitched roof, a dark door each end
    { const hu0 = 429.5, hu1 = k0, hw = 3.8, top = B + 4.6;
      wall(hu0, hu1, -hw - 0.8, -hw, D, top); wall(hu0, hu1, hw, hw + 0.8, D, top);
      wall(426.5, hu1, -hw, hw, D, B + 0.1);   // (its floor, dry, level with the gate: the moat's held out)
      wall(hu0, hu1, -hw - 0.8, hw + 0.8, top, top + 0.7);
      over.push(put(tBox(hw * 2 - 1.2, 1.4, hu1 - hu0, 2.4, [(hu0 + hu1) / 2, 0, top + 1.4]), roofM, (hu0 + hu1) / 2, 0, top + 1.4));
      for (let u = hu0 + 2; u < hu1 - 1; u += 4) for (const s of [-1, 1]) over.push(put(tBox(0.6, 1.2, 0.9, 2.4, [u, s * (hw + 0.85), top - 0.3]), wallM, u, s * (hw + 0.85), top - 0.3));   // (buttresses along it)
      put(tBox(5.4, 4.4, 0.2), M.dark, k0 - 0.1, 0, B + 2.2); }
    for (let u = k0 + 1.5; u <= k1 - 1.5; u += 3) for (const s of [-1, 1]) { put(tBox(1.2, 1.4, 1.2, 2.4, [u, s * (kv - 0.6), R + 0.7]), wallM, u, s * (kv - 0.6), R + 0.7); const p = this.L(u, s * (kv - 0.6)); A.box(p.x, p.z, 0.6, 0.6, yaw, R, R + 1.4); }
    for (let v = -kv + 1.5; v <= kv - 1.5; v += 3) for (const u of [k0 + 0.6, k1 - 0.6]) { put(tBox(1.2, 1.4, 1.2, 2.4, [u, v, R + 0.7]), wallM, u, v, R + 0.7); const p = this.L(u, v); A.box(p.x, p.z, 0.6, 0.6, yaw, R, R + 1.4); }
    this.flames = [];
    for (const [u, v] of [[k0 + 2.5, -kv + 2.5], [k0 + 2.5, kv - 2.5], [k1 - 2.5, -kv + 2.5], [k1 - 2.5, kv - 2.5]]) {
      put(new THREE.CylinderGeometry(0.15, 0.2, 1.2, 6), iron, u, v, R + 0.6);
      put(new THREE.CylinderGeometry(0.55, 0.25, 0.4, 8), iron, u, v, R + 1.3);
      { const p = this.L(u, v); A.box(p.x, p.z, 0.3, 0.3, yaw, R, R + 1.5); }   // (solid: no one stands in the fire)
      if (this.glow) { const f = this.glow(0xff8a30, 2.2); f.position.copy(this.L(u, v, R + 1.8)); g.add(f); this.flames.push(f); }
    }
    // a high window on the keep's side (over the moat), facing the gate: the prisoner's way out
    put(tBox(0.25, 2.4, 1.6, 2.4, [458, -13.05, B + 21.5]), M.dark, 458, -13.05, B + 21.5);   // (on the gate side: he goes for the gold ring over the gate)
    over.push(put(tBox(0.5, 0.3, 2.2, 2.4, [458, 13.2, B + 20.2]), wallM, 458, 13.2, B + 20.2));
    // his banners down the keep's front
    for (const v of [-8, 0, 8]) { const b = put(new THREE.PlaneGeometry(3, 12), purple, k0 - 0.05, v, R - 8, Math.PI); b.material.side = THREE.DoubleSide; put(tBox(3.4, 0.3, 0.3), M.gold, k0 - 0.2, v, R - 1.9); }
    for (const v of [-14, 14]) { const b = put(new THREE.PlaneGeometry(2.4, 9), purple, 425.9, v, B + 11, Math.PI); b.material.side = THREE.DoubleSide; }
    // the roof tower and its door (faces the gate)
    wall(467, 473, -3.5, 3.5, R, R + 5.5, ps1Mat({ map: wallM.uniforms.tMap.value, color: 0x5e5068 }));   // (Gharn's own dark stone)
    over.push(put(new THREE.ConeGeometry(5.2, 4, 4), roofM, 470, 0, R + 7.5, Math.PI / 4));
    A.faces(over);
    const door = this.doorMesh = new THREE.Group();
    const planks = new THREE.Mesh(tBox(2.6, 3.6, 0.2), M.wood); door.add(planks);
    for (const y of [-1.2, 0, 1.2]) { const s = new THREE.Mesh(tBox(2.7, 0.18, 0.26), iron); s.position.y = y; door.add(s); }
    // his own lock: the gold skull (keep.glb, main.js hands it over), else a plain gold plate
    const lock = this.lockTpl ? this.lockTpl.clone() : new THREE.Mesh(tBox(0.9, 1.1, 0.3), M.gold);
    if (this.lockTpl) { lock.scale.setScalar(1.15); lock.rotation.y = Math.PI; lock.position.set(0, -0.2, -0.2); } else lock.position.set(0, -0.1, -0.15);
    door.add(lock); this.lockMesh = lock;
    const hole = new THREE.Mesh(tBox(0.16, 0.42, 0.32), M.dark); hole.position.set(0, -0.2, -0.17); door.add(hole); this.holeMesh = hole;
    door.position.copy(this.L(466.85, 0, R + 1.8)); door.rotation.y = yaw;
    g.add(door);
    this.doorDark = put(tBox(2.4, 3.4, 0.1), M.dark, 466.97, 0, R + 1.8);   // (its face 7 cm proud of the tower's: never level with the stone)
    // pines in the valley and along the neck; a few up the lower slopes
    let s = 9001; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    A.plant('pine', 2600, (x, z, h) => { const [u, v] = this.uv(x, z); return !(u > 222 && u < 432 && Math.abs(v) < 7) && !(Math.abs(u - 458) < 40 && Math.abs(v) < 36) && h < 26; }, rnd);
    A.plant('tree', 500, (x, z, h) => { const [u, v] = this.uv(x, z); return u < 330 && Math.abs(v) > 7 && h < 12; }, rnd);
    // the gold ring: a post on the front wall walk (from the keep's roof, the Chainshot carries you over the moat to it).
    // From there the way down is off the outer wall (a roll at the bottom). From outside it's out of reach: the way in
    // is still the winged horse (or the gate, once it's open)
    this.grapples = [];
    if (this.postTpl) {
      const post = (u, v, y, lu, lv, ly, on) => {
        const p = this.L(u, v, y), o = this.postTpl.clone(); o.position.copy(p); o.rotation.y = yaw; g.add(o);
        A.cyl(p.x, p.z, 0.32, p.y - 1, p.y + 2.8);
        this.grapples.push({ p: p.clone().add(V(0, 3.15, 0)), r: 0.8, land: this.L(lu, lv, ly), on });
      };
      const R = this.roofY;
      post(431.6, -14, B + H, 433.0, -12.6, B + H + 0.05, (q = this.who?.()) => !!q && q.y > R - 2 && this.inside(q));   // (the Chainshot asks with no one in mind: the hero, then)
      // (no ring down on the grass outside: the way down off the outer wall is a jump, and the roll at the bottom)
      for (const gp of this.grapples) gp.land.y = Math.max(gp.land.y, this.world.ground(gp.land.x, gp.land.z, gp.land.y + 2));
    }
    if (!rising) A.settle();
    this.setGate(true, true);
  }

  // the land comes up out of the sea (u 0..1); at the top, everything solid lands
  reveal(u) {
    const k = sm(0, 1, u);
    this.annex.setLift(-70 * (1 - k));
    if (u >= 1 && this.annex.later.length) this.annex.settle();
  }

  setGate(open, now = false) {
    if (this.gateOpen === open && !now) return;
    this.gateOpen = open;
    if (!open && !this.gateSolid.s) this.gateSolid.s = this.world.addBox(...this.gateSolid.args);
    if (this.gateSolid.s) this.gateSolid.s.off = open;
    if (now) this.gateY = open ? 1 : 0;
  }

  spawn(kind, u, v, y, o = {}) {
    const p = this.L(u, v); p.y = y ?? this.world.ground(p.x, p.z, FORT.B + 3);
    const c = this.grunts.spawn(kind, p, { yaw: Math.atan2(-this.d.x, -this.d.z), ...o });
    if (c) c.fort = true;
    return c;
  }

  // in the moat? (too deep to stand in: main.js puts you back up on the wall)
  inMoat(p) {
    if (!this.on || this.annex.lift !== 0) return false;
    const [u, v] = this.uv(p.x, p.z), av = Math.abs(v);
    if (!(u > 429.5 && u < 486.5 && av < 25.5) || (u > 447 && u < 477 && av < 13) || (u < 447 && av < 4.6)) return false;
    return p.y < MOAT.water - 0.5;
  }
  // the nearest spot on the wall walk (back out of the moat)
  wallSpot(p) {
    let best = null, bd = 1e9;
    for (const [u, v] of [[431.5, -15], [431.5, 15], [458, -23.5], [458, 23.5], [484.5, -12], [484.5, 12]]) { const q = this.L(u, v, FORT.B + FORT_H + 0.2); const d = q.distanceTo(p); if (d < bd) { bd = d; best = q; } }
    return best;
  }

  remove(c) {
    this.scene.remove(c.root);
    this.grunts.list = this.grunts.list.filter((x) => x !== c);
    this.grunts.enemies.list = this.grunts.enemies.list.filter((e) => e !== c.e);
  }

  // what the fortress does each frame; returns a prompt for the door
  update(dt, t, player) {
    if (!this.on || this.annex.lift !== 0) return '';
    const p = player.pos, B = FORT.B, dGate = Math.hypot(p.x - this.gate.x, p.z - this.gate.z), dF = Math.hypot(p.x - this.F.x, p.z - this.F.z);
    this.near = dF < 260;
    for (const c of this.props || []) { c.g.mixer.update(dt); if (c.sinkT != null && (c.sinkT += dt) > 2.5) { c.root.position.y -= dt * 0.4; } }
    if (this.peace) return this.near && !this.doorOpen ? '' : (Math.hypot(p.x - this.door.x, p.z - this.door.z) < 3.2 && Math.abs(p.y - this.roofY) < 1.5 && player.state === 'free' && !this.hooks.done?.() ? this.hooks.enterPrompt?.() || '' : '');
    // the garrison: archers on the roof, skeletons at the door, two guards inside the gate (only while you're near)
    if (this.near && !this.garrison.length) {
      const R = this.roofY;
      for (const [u, v] of [[452.5, -9.2], [452.5, 9.2], [471.5, -9.2], [471.5, 9.2]]) { const c = this.spawn('archer', u, v, R); if (c) this.garrison.push(c); }   // (in plain sight, clear of the corner fires)
      for (const v of [-2.6, 0, 2.6]) { const c = this.spawn('skeleton', 463.5, v, R, { respawn: true }); if (c) this.garrison.push(c); }
      for (const v of [-9, 9]) { const c = this.spawn('goblin', 431.5, v, B + FORT_H); if (c) { c.guard = true; this.guards.push(c); this.garrison.push(c); } }   // (on the wall walk over the gate: the grounds are a moat)
      // two skeletons walk the ramparts, round and round (land up there and they come for you; fly off and they go back)
      const ring = (this.walks || []).map(([u, v]) => { const p = this.L(u, v); p.y = B + FORT_H; return p; });
      if (ring.length) for (const k of [0, 2]) { const at = ring[k], c = this.spawn('skeleton', 0, 0, B + FORT_H, { respawn: true, patrol: [...ring.slice(k), ...ring.slice(0, k)] }); if (c) { c.e.pos.copy(at); c.home.copy(at); this.garrison.push(c); } }
    } else if (dF > 330 && (this.garrison.length || this.army.length)) {
      for (const c of [...this.garrison, ...this.army]) this.remove(c);
      this.garrison = []; this.guards = []; this.army = [];
    }
    if (!this.near) return '';
    // the gate: come near on the ground and the guards drop it; go well away and it opens again
    const low = p.y < B + 8;
    if (this.gateOpen && low && dGate < 30) {
      this.setGate(false);
      this.sfx('gob_grunt', { at: this.gate, ref: 12, far: 160, rate: 1.2, vol: 1 }); setTimeout(() => this.sfx('gate', { at: this.gate, ref: 14, far: 180, vol: 1.1, rate: 0.8 }), 250);
      for (const c of this.guards) { c.g.play('Point', 0.1); setTimeout(() => c.g.play('IdleRelaxed', 0.3), 1500); }
      this.hooks.shut?.();
    } else if (!this.gateOpen && dGate > 90) { this.shutT += dt; if (this.shutT > 4) { this.shutT = 0; this.setGate(true); } }
    else this.shutT = 0;
    const want = this.gateOpen ? 1 : 0;
    if (this.gateY !== want) {
      this.gateY += Math.sign(want - this.gateY) * dt * (want ? 0.4 : 3.5);
      this.gateY = Math.min(1, Math.max(0, this.gateY));
      if (!want && this.gateY === 0) { this.fx.dust(this.gate.clone(), 14); this.fx.shake = Math.max(this.fx.shake, 0.35); this.sfx('slam', { at: this.gate, ref: 14, far: 180, rate: 0.7 }); }
    }
    this.portcullis.position.y = B + 5 + 9 * this.gateY + this.annex.lift;
    // Gharn's army: out of the open gate, a goblin every few seconds, marching on you from afar
    for (const c of this.army) if (c.state === 'gone') this.remove(c);
    this.army = this.army.filter((c) => c.state !== 'gone');
    const alive = this.army.filter((c) => !c.e.dead);
    this.spawnT -= dt;
    if (this.gateOpen && this.gateY > 0.9 && dGate < 300 && alive.length < ARMY.cap && this.spawnT <= 0) {
      this.spawnT = ARMY.every[0] + Math.random() * (ARMY.every[1] - ARMY.every[0]);
      const r = (a, b) => a + Math.random() * (b - a), at = (u, v) => { const q = this.L(u, v); q.y = this.world.ground(q.x, q.z, 40); return q; };
      // out down the road at a march, then round and round a spot of its own in the trees on the neck
      const g0 = [r(236, 318), r(5, 15) * (Math.random() < 0.5 ? -1 : 1)];
      const march = [at(400, r(-2, 2)), at(350, r(-3, 3)), at(g0[0] + 18, g0[1] * 0.5)];
      const loop = [at(...g0), at(g0[0] + r(6, 12), g0[1] + r(-5, 5)), at(g0[0] + r(-8, 4), g0[1] + r(-6, 6))];
      const c = this.spawn('goblin', 422, (Math.random() - 0.5) * 5, B, { patrol: [...march, ...loop], loopFrom: march.length, pace: 0.85 });
      if (c) { this.army.push(c); this.sfx('gob_grunt', { at: c.e.pos, rate: 1.4, vol: 0.6 }); }
    }
    for (const c of alive) {   // the march: straight at you till it's close enough to see you, then its own way
      const e = c.e, dx = p.x - e.pos.x, dz = p.z - e.pos.z, d = Math.hypot(dx, dz);
      if (c.state !== 'idle' || d < 11 || Math.abs(p.y - e.pos.y) > 6) continue;
      const sp = c.K.speed * 0.9, nx = e.pos.x + (dx / d) * sp * dt, nz = e.pos.z + (dz / d) * sp * dt, gy = this.world.ground(nx, nz, e.pos.y + 1);
      if (Math.abs(gy - e.pos.y) < 1.2) { e.pos.x = nx; e.pos.z = nz; e.pos.y = gy; }
      c.yaw = e.yaw = Math.atan2(dx, dz); c.root.rotation.y = c.yaw; c.root.position.copy(e.pos);
      if (c.g.cur !== c.g.acts.Run) c.g.play('Run', 0.2);
    }
    // the flames on the roof
    this.flames.forEach((f, i) => f.scale.setScalar(2.1 + Math.sin(t * 9 + i * 1.3) * 0.2));
    // the door, from the roof
    const dd = Math.hypot(p.x - this.door.x, p.z - this.door.z);
    if (dd < 3.2 && Math.abs(p.y - this.roofY) < 1.5 && player.state === 'free') return (this.doorOpen ? this.hooks.enterPrompt?.() : this.hooks.doorPrompt?.()) || '';
    return '';
  }

  // Gharn gone: his skeletons fall where they stand, his goblins turn on each other; no more army out of the gate
  ending(quiet = false) {
    this.peace = true;
    for (const c of [...this.garrison, ...this.army]) this.remove(c);
    this.garrison = []; this.guards = []; this.army = [];
    this.setGate(true, true);
    if (quiet) return;
    this.props = [];
    const prop = (kind, u, v, y) => { const c = this.spawn(kind, u, v, y); if (!c) return null; c.root.position.copy(c.e.pos); c.root.rotation.y = c.yaw ?? 0; this.grunts.list = this.grunts.list.filter((x) => x !== c); this.grunts.enemies.list = this.grunts.enemies.list.filter((e) => e !== c.e); c.e.dead = true; this.props.push(c); return c; };
    const B = FORT.B;
    for (const [u, v] of [[402, -6], [398, 5], [410, 2], [394, -2], [405, 9], [415, -8]]) {
      const c = prop('skeleton', u, v);
      if (c) { c.g.play('IdleRelaxed', 0.01); setTimeout(() => { c.g.play(Math.random() < 0.5 ? 'Faint' : 'Knockdown', 0.1); c.sinkT = 0; this.sfx('crumble', { at: c.root.position, rate: 1.3, vol: 0.5 }); }, 400 + Math.random() * 2200); }
    }
    const gobs = [[388, -3], [389, -1.2], [384, 6], [385.5, 7.2], [392, 12], [393.2, 10.8]].map(([u, v]) => prop('goblin', u, v));
    for (let i = 0; i < gobs.length; i += 2) {
      const a = gobs[i], b = gobs[i + 1];
      if (!a || !b) continue;
      a.root.rotation.y = Math.atan2(b.root.position.x - a.root.position.x, b.root.position.z - a.root.position.z); b.root.rotation.y = a.root.rotation.y + Math.PI;
      let n = 0;
      const brawl = () => { if (!this.props.includes(a)) return; (n++ % 2 ? a : b).g.play(['Slash', 'Backhand', 'Taunt', 'Overhead'][n % 4], 0.08); if (n % 3 === 0) this.sfx('gob_grunt', { rate: 1.2 + Math.random() * 0.4, vol: 0.6, at: a.root.position }); setTimeout(brawl, 500 + Math.random() * 500); };
      setTimeout(brawl, Math.random() * 600);
    }
  }

  // the prisoner out (main.js): his army gone after him into the lands, the garrison with it, the gate left open
  free() { this.freed = true; this.ending(true); }
  // at the hallway's end, by the keep's door (the way to his hall once the gate's open)
  atHall(p) { const [u, v] = this.uv(p.x, p.z); return !!this.freed && u > 439 && u < 447.5 && Math.abs(v) < 3.6 && Math.abs(p.y - FORT.B) < 2.5; }
  get hallAt() { return this.L(446.2, 0, FORT.B + 2.4); }
  // inside the walls, or up on them or the keep's roof
  inside(p) { const [u, v] = this.uv(p.x, p.z); return u > 427 && u < 489 && Math.abs(v) < 28.5 && p.y > FORT.B - 1; }

  // the key turns: the door swings in on the dark (u 0 shut .. 1 open, on its hinge, inward: away from the roof)
  swingTo(u) {
    const d = this.doorMesh;
    if (!this.hinge) {
      d.updateMatrixWorld(true);
      this.yaw0 = d.rotation.y; this.c0 = d.position.clone(); this.hinge = d.localToWorld(V(1.3, 0, 0));
      const at = (a) => this.hinge.clone().add(V(-1.3, 0, 0).applyAxisAngle(V(0, 1, 0), a));
      this.swingDir = at(this.yaw0 + 0.6).sub(this.c0).dot(this.d) > 0 ? 1 : -1;
      this.swingAt = at;
    }
    const a = this.yaw0 + Math.min(1, Math.max(0, u)) * 1.75 * this.swingDir;
    d.rotation.y = a; d.position.copy(this.swingAt(a));
    if (this.lockMesh) this.lockMesh.visible = false;
  }
  open(quiet = false) {
    this.doorOpen = true;
    this.swingTo(1);   // (swung right back against the inside wall: the dark doorway open)
    if (quiet) return;
    this.sfx('door', { at: this.door, rate: 0.8 });
  }
}
