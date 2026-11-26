// Gharn's jail: behind his roof door (the gold skull lock, his own key) a stair goes down into the cells. A long vault
// of rough stone lit by sconces: four cells down each side behind iron bars, a skeleton in each, rattling at you, and
// in front of every cell a wooden peg. Drive a peg down with the hammer and its bars drop: that skeleton comes out to
// fight. His guards walk the middle: dune goblins in turbans with swords (grunts.js 'dunegob'), no archers down here.
// At the far end, the last cell: a goblin in rags, kneeling, years in the dark (main.js: the prisoner, his potions and
// the way out). Its own level, far from everything, like his hall (gharnkeep.js).
import * as THREE from 'three';
import { ps1Mat } from './ps1.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
export const JAIL = { x: 7000, y: 2800, z: 7000, W: 7.5, L: 18, H: 6.5, DEEP: 3.2 };   // half width, half length, height; DEEP: the prisoner's cell runs on back past the far wall
// the cells: down each side (x: the side), z along the vault; the prisoner's at the far end, in the middle
const CELLS = [-11, -4, 3, 10].flatMap((z) => [[-1, z], [1, z]]);

// a box whose texture tiles every 2.4 m, cut into 1.2 m pieces: one big quad lets the PS1 affine warp smear the stone
// across a whole wall (every surface stretched). courses() lays its UVs by where it stands in the vault (put() calls it),
// so the courses run on one grid from box to box and round the corners, like the fortress's walls
const TILE = 2.4;
function tbox(w, h, d) {
  const n = (s) => Math.max(1, Math.round(s / (TILE / 2)));
  const g = new THREE.BoxGeometry(w, h, d, n(w), n(h), n(d));
  g.userData.tiled = true;
  return g;
}
function courses(g, ox, oy, oz) {
  const uv = g.attributes.uv, P = g.attributes.position, N = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const x = ox + P.getX(i), y = oy + P.getY(i), z = oz + P.getZ(i), nx = Math.abs(N.getX(i)), ny = Math.abs(N.getY(i));
    if (ny > 0.5) uv.setXY(i, x / TILE, z / TILE);         // (floors, the vault, tops)
    else if (nx > 0.5) uv.setXY(i, z / TILE, y / TILE);    // (faces looking across the vault: courses run along it)
    else uv.setXY(i, x / TILE, y / TILE);                  // (faces looking down it)
  }
  uv.needsUpdate = true;
}

export class Jail {
  constructor({ world, scene, fx, sfx, grunts, glow, T, keepTpl }) {
    Object.assign(this, { world, scene, fx, sfx, grunts, glow, T, keepTpl });
    this.built = false; this.on = false; this.cells = []; this.foes = []; this.hooks = {};
  }

  at(x, y, z) { return V(JAIL.x + x, JAIL.y + y, JAIL.z + z); }
  get entry() { return this.at(0, 0, JAIL.L - 5.6); }   // (on the floor at the stair's foot: the stair runs from L - 4.2 to the wall)
  get stairs() { return this.at(0, 0, JAIL.L - 0.6); }
  get prisonerAt() { return this.at(0, 0, -JAIL.L - JAIL.DEEP + 1.3); }   // (kneeling at the back: out of reach from the bars, Pip goes over)
  get prisonerUp() { return this.at(0, 0, -JAIL.L + 3.3); }   // (on his feet: up at the bars, near enough to talk to)
  get prisonerBars() { return this.at(0, 0, -JAIL.L + 4.4); }
  get hatch() { return this.at(0, JAIL.H, -JAIL.L + 6.4); }

  build() {
    if (this.built) return;
    this.built = true;
    const W = this.world, T = this.T, g = (this.g = new THREE.Group());
    const { W: HW, L: HL, H } = JAIL;
    const wallM = ps1Mat({ map: T.stone, color: 0x8e8496 }), floorM = ps1Mat({ map: T.tiles, color: 0x9a90a0, affine: 0.4 }), rockM = ps1Mat({ map: T.rock, color: 0x6e6476 });
    const iron = ps1Mat({ color: 0x4a4852 }), wood = W.M.wood, dark = ps1Mat({ color: 0x0c0a10 }), straw = ps1Mat({ color: 0xb89a4a });
    const put = (geo, mat, x, y, z, ry = 0) => { if (geo.userData.tiled) courses(geo, x, y, z); const m = new THREE.Mesh(geo, mat); m.position.copy(this.at(x, y, z)); m.rotation.y = ry; g.add(m); return m; };
    const solid = (x, z, hx, hz, y0, y1) => { const p = this.at(x, 0, z); return W.addBox(p.x, p.z, hx, hz, 0, JAIL.y + y0, JAIL.y + y1); };
    // the floor, the walls, a low vault overhead
    put(tbox(HW * 2 + 2, 1, HL * 2 + 2), floorM, 0, -0.5, 0); solid(0, 0, HW + 1, HL + 1, -2, 0);
    for (const s of [-1, 1]) { put(tbox(1, H, HL * 2 + 2), wallM, s * (HW + 0.5), H / 2, 0); solid(s * (HW + 0.5), 0, 0.5, HL + 1, -1, H + 1); }
    for (const s of [-1, 1]) { const w = HW + 1 - 2.9; put(tbox(w, H, 1), wallM, s * (2.9 + w / 2), H / 2, -(HL + 0.5)); solid(s * (2.9 + w / 2), -(HL + 0.5), w / 2, 0.5, -1, H + 1); }   // (open in the middle: the prisoner's cell goes on back)
    put(tbox(HW * 2 + 2, H, 1), wallM, 0, H / 2, HL + 0.5); solid(0, HL + 0.5, HW + 1, 0.5, -1, H + 1);
    put(tbox(HW * 2 + 2, 1, HL * 2 + 2), rockM, 0, H + 0.5, 0);
    for (let z = -HL + 3; z < HL - 1; z += 6) put(tbox(HW * 2, 0.6, 0.8), rockM, 0, H - 0.3, z);   // (ribs across the vault)
    // the stair up to the roof door: steps climbing into a dark arch at the near end
    for (let k = 0; k < 6; k++) { const z = HL - 0.35 - (5 - k) * 0.7; put(tbox(3.4, 0.35 * (k + 1), 0.7), wallM, 0, 0.175 * (k + 1), z); solid(0, z, 1.7, 0.35, -1, 0.35 * (k + 1)); }
    put(tbox(3.6, 3.6, 0.2), dark, 0, 2.1 + 1.2, HL - 0.05);
    for (const s of [-1, 1]) put(tbox(0.6, 4.6, 0.8), wallM, s * 2.1, 2.3, HL - 0.2);
    // the cells: a partition between each pair, bars across the front (Keep_Bars: 3 m wide, 4 m tall), straw on the
    // floor, a chain and manacles on the back wall, and a peg in front of each
    const CD = 4.2;   // (a cell's depth, in from the side wall)
    const bars = this.keepTpl?.Bars;
    this.cells = [];
    for (const [side, z] of CELLS) {
      const fx_ = side * (HW - CD);   // (the cell's front, its bars)
      for (const dz of [-3.5, 3.5]) { put(tbox(CD, H, 0.6), wallM, side * (HW - CD / 2), H / 2, z + dz); solid(side * (HW - CD / 2), z + dz, CD / 2, 0.3, -1, H); }
      put(new THREE.PlaneGeometry(CD - 0.6, 5.8).rotateX(-Math.PI / 2), straw, side * (HW - CD / 2), 0.03, z);
      put(new THREE.TorusGeometry(0.16, 0.035, 4, 8), iron, side * (HW - 0.12), 1.6, z - 1, side * Math.PI / 2);
      put(new THREE.TorusGeometry(0.16, 0.035, 4, 8), iron, side * (HW - 0.12), 1.6, z + 1, side * Math.PI / 2);
      const gate = new THREE.Group();
      if (bars) { const b = bars.clone(); b.scale.set(2.2, 1.45, 1.0); gate.add(b); }
      else for (let i = -6; i <= 6; i++) { const bar = new THREE.Mesh(new THREE.BoxGeometry(0.12, H, 0.12), iron); bar.position.set(0, H / 2, i * 0.5); gate.add(bar); }
      gate.position.copy(this.at(fx_, 0, z)); gate.rotation.y = Math.PI / 2;
      g.add(gate);
      const gs = solid(fx_, z, 0.25, 3.3, -1, H);
      // the peg: a fat wooden post with an iron cap, a hand high, out in front of the bars
      const peg = new THREE.Group();
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 1.0, 8), wood); post.position.y = 0.5; peg.add(post);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.12, 8), iron); cap.position.y = 1.02; peg.add(cap);
      peg.position.copy(this.at(fx_ - side * 1.4, 0, z));
      g.add(peg);
      this.cells.push({ side, z, front: fx_, gate, gs, peg, pegY: 0, open: false, drop: 0, foe: null, at: this.at(side * (HW - CD / 2), 0, z) });
    }
    // the prisoner's cell at the far end: deep (on back past the vault's far wall, so he kneels out of reach of the bars),
    // its own bars, no peg (only he can open it)
    { const z0 = -HL + 4.4, D = JAIL.DEEP, back = -HL - D, len = z0 - back;
      for (const s of [-1, 1]) { put(tbox(0.6, H, len), wallM, s * 2.6, H / 2, back + len / 2); solid(s * 2.6, back + len / 2, 0.3, len / 2, -1, H); }
      put(tbox(6.4, 1, D + 1), floorM, 0, -0.5, back + (D + 1) / 2); solid(0, back + D / 2, 2.9, D / 2 + 0.5, -2, 0);   // (its floor, its low roof and its back wall)
      put(tbox(6.4, 1, D + 1), rockM, 0, H + 0.5, back + (D + 1) / 2);
      put(tbox(6.4, H, 1), wallM, 0, H / 2, back - 0.5); solid(0, back - 0.5, 3.2, 0.5, -1, H + 1);
      put(new THREE.PlaneGeometry(4.6, len - 0.6).rotateX(-Math.PI / 2), straw, 0, 0.03, back + len / 2);
      for (const x of [-0.9, 0.9]) put(new THREE.TorusGeometry(0.16, 0.035, 4, 8), iron, x, 1.5, back + 0.12);   // (his chains on the back wall)
      const gate = new THREE.Group();
      if (bars) { const b = bars.clone(); b.scale.set(1.6, 1.45, 1.0); gate.add(b); }
      gate.position.copy(this.at(0, 0, z0)); g.add(gate);
      this.pGate = { gate, gs: solid(0, z0, 2.4, 0.25, -1, H), drop: 0, open: false }; }
    // gold rings up in the vault over the prisoner's bars, and a hatch in the roof above them: he can see them from his
    // cell (a Chainshot's claw would bite them); the way he goes
    const gold = ps1Mat({ color: 0xe8b040 });
    this.rings = [];
    for (const [x, z] of [[0, -HL + 6.4], [-2.6, -HL + 9.5], [2.6, -HL + 9.5]]) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.07, 5, 10), gold);
      r.position.copy(this.at(x, H - 0.75, z)); g.add(r);
      put(new THREE.CylinderGeometry(0.04, 0.04, 0.5, 4), iron, x, H - 0.25, z);
      this.rings.push(r);
    }
    put(new THREE.PlaneGeometry(1.8, 1.8).rotateX(Math.PI / 2), dark, 0, H - 0.02, -HL + 6.4);
    // sconces down both walls
    this.flames = [];
    for (let z = -HL + 6; z < HL - 2; z += 7) for (const s of [-1, 1]) {
      put(new THREE.CylinderGeometry(0.08, 0.1, 0.5, 5), iron, s * (HW - 0.2), 2.9, z + 3.5);
      if (this.glow) { const f = this.glow(0xff8a30, 1.4); f.position.copy(this.at(s * (HW - 0.3), 3.3, z + 3.5)); g.add(f); this.flames.push(f); }
    }
    { const f = this.glow?.(0xffa040, 1.6); if (f) { f.position.copy(this.at(0, 3.6, -HL + 5.2)); g.add(f); this.flames.push(f); } }
    { const f = this.glow?.(0xff9a50, 1.0); if (f) { f.position.copy(this.at(2.0, 2.6, -HL - JAIL.DEEP + 0.6)); g.add(f); this.flames.push(f); } }   // (a stub of candle at the back: he can be seen)
    g.visible = false;
    this.scene.add(g);
  }

  // in: the place shown, a skeleton behind each cell's bars, the guards on their round
  enter() {
    this.build();
    this.g.visible = true;
    this.on = true;
    this.clearFoes();
    for (const c of this.cells) {
      c.open = c.drop >= 1;
      if (c.open || c.done) continue;
      const s = this.grunts.spawn('skeleton', c.at.clone(), { yaw: c.side > 0 ? -Math.PI / 2 : Math.PI / 2 });
      if (s) { s.cage = c; this.grunts.go(s, 'caged'); c.foe = s; this.foes.push(s); }
    }
    if (!this.hooks.guardsGone?.()) {
      const route = (x) => [this.at(x, 0, JAIL.L - 6), this.at(x, 0, -JAIL.L + 7)];
      for (const [x, k] of [[-1.4, 0], [1.4, 1], [-1.0, 0], [1.2, 1]]) {
        const r = route(x), start = r[0].clone().lerp(r[1], rnd(0.1, 0.9));
        const c = this.grunts.spawn('dunegob', start, { patrol: k ? r.reverse() : r });
        if (c) { c.jailGuard = true; this.foes.push(c); }
      }
    }
  }
  leave() {
    this.on = false;
    if (this.g) this.g.visible = false;
    this.clearFoes();
  }
  clearFoes() {
    for (const c of this.foes) if (this.grunts.list.includes(c)) this.grunts.remove(c);
    this.foes = [];
    for (const c of this.cells) c.foe = null;
  }
  guards() { return this.foes.filter((c) => c.jailGuard && c.state !== 'gone' && !c.e.dead); }

  // the hammer's pound: a peg close by goes down, and its cell's bars drop into the floor
  pound(p) {
    for (const c of this.cells) {
      if (c.pegY > 0 || Math.hypot(c.peg.position.x - p.x, c.peg.position.z - p.z) > 1.8) continue;
      c.pegY = 0.001;
      this.sfx('peg', { vol: 1 }); setTimeout(() => this.sfx('gate', { rate: 0.8, vol: 0.9 }), 250);
      this.fx.dust(c.peg.position.clone(), 8, 0x8a7a5a);
      return true;
    }
    return false;
  }

  update(dt, t, player) {
    if (!this.on) return '';
    for (const f of this.flames) { const k = 1 + Math.sin(t * 9 + f.id) * 0.08 + Math.sin(t * 23 + f.id * 3) * 0.05; f.scale.setScalar(1.4 * k); }
    for (const c of this.cells) {
      if (c.pegY > 0 && c.pegY < 0.82) { c.pegY = Math.min(0.82, c.pegY + dt * 3.5); c.peg.position.y = JAIL.y - c.pegY; }
      if (c.pegY > 0 && c.drop < 1) {
        c.drop = Math.min(1, c.drop + dt * 0.9);
        c.gate.position.y = JAIL.y - c.drop * (JAIL.H - 0.3);
        if (c.drop > 0.6 && !c.open) { c.open = true; c.gs.off = true; this.hooks.opened?.(c); }
      }
    }
    if (this.pGate.open && this.pGate.drop < 1) {
      this.pGate.drop = Math.min(1, this.pGate.drop + dt * 1.6);
      this.pGate.gate.position.y = JAIL.y - this.pGate.drop * (JAIL.H - 0.3);
      if (this.pGate.drop > 0.6) this.pGate.gs.off = true;
    }
    // the way up: at the foot of the stair
    const st = this.stairs;
    if (player.state === 'free' && Math.hypot(player.pos.x - st.x, player.pos.z - st.z) < 2.4) return 'E / A  CLIMB TO THE ROOF';
    return '';
  }

  // the prisoner's bars open (he walks out)
  freeCell() { this.pGate.open = true; this.sfx('gate', { rate: 0.7, vol: 1 }); }
  // inside the vault? (y and the box): for falls and the camera
  inside(p) { return Math.abs(p.y - JAIL.y) < 8 && Math.abs(p.x - JAIL.x) < JAIL.W + 1 && Math.abs(p.z - JAIL.z) < JAIL.L + 1 + JAIL.DEEP; }
}
