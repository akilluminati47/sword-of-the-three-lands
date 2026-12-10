// Seeded island: a hub village with the sealed sword, three biome lands, one shrine (sigil) per land,
// paths, props, colliders and walkable platforms. Each land has its own geography:
//   Mossgrove   rolling woods and clearings; a river runs from the hills through a lake to the sea
//               (paths cross it at shallow fords)
//   Sunscar     a basin of wind-combed dunes with flat-topped mesas (each has one ramp up)
//   Frostreach  foothills climbing to a ridged massif; a glacial valley runs down the middle to the shrine
// The lands meet in broad belts (taiga, savanna, badlands) instead of a speckled seam, the coast has bays
// and points, and the bugs' castle and Gharn's field get flat ground.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32, makeNoise } from './noise.js';
import { ps1Mat } from './ps1.js';
import { TriMesh, bakeTris, bakeGeo } from './trimesh.js';

export const N = 156, CELL = 4, HALF = (N * CELL) / 2;
const W1 = N + 1;
export const ISLAND_R = 262, HUB_R = 42, HUB_H = 3;

export const BIOMES = [
  { key: 'forest', name: 'MOSSGROVE', sigil: 'LEAF SIGIL', color: 0x7dff5a,
    fog: [0.55, 0.68, 0.55], zen: [0.32, 0.52, 0.42], near: 22, far: 115, sun: [0.95, 0.95, 0.8], amb: [0.36, 0.46, 0.36] },
  { key: 'desert', name: 'SUNSCAR DUNES', sigil: 'SUN SIGIL', color: 0xffa83a,
    fog: [0.94, 0.8, 0.58], zen: [0.45, 0.62, 0.88], near: 40, far: 170, sun: [1.12, 0.98, 0.78], amb: [0.55, 0.48, 0.4] },
  { key: 'snow', name: 'FROSTREACH', sigil: 'FROST SIGIL', color: 0x9feaff,
    fog: [0.86, 0.9, 0.96], zen: [0.55, 0.66, 0.85], near: 20, far: 120, sun: [0.92, 0.96, 1.05], amb: [0.55, 0.58, 0.66] },
];
export const HUB = { name: 'HOLLOWMERE', fog: [0.8, 0.84, 0.86], zen: [0.4, 0.58, 0.86], near: 40, far: 170,
  sun: [1.0, 0.95, 0.85], amb: [0.45, 0.48, 0.55] };

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const angSigned = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const angDiff = (a, b) => Math.abs(angSigned(a, b));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// geometry helpers: every part non-indexed, tagged with a material slot
function P(geo, mat, o = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.scale(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1);
  if (o.rx) g.rotateX(o.rx);
  if (o.ry) g.rotateY(o.ry);
  if (o.rz) g.rotateZ(o.rz);
  g.translate(o.x ?? 0, o.y ?? 0, o.z ?? 0);
  g.userData.mat = mat;
  return g;
}
function merged(parts) {
  const g = mergeGeometries(parts, true);
  parts.forEach((p, i) => { g.groups[i].materialIndex = p.userData.mat; });
  return g;
}
const cyl = (a, b, h, s) => new THREE.CylinderGeometry(a, b, h, s);
const cone = (r, h, s) => new THREE.ConeGeometry(r, h, s);
const ico = (r) => new THREE.IcosahedronGeometry(r, 0);
const octa = (r) => new THREE.OctahedronGeometry(r, 0);
const dodec = (r) => new THREE.DodecahedronGeometry(r, 0);
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
// a cactus that comes apart: the trunk (0..2.4 m up) and two arms, each joined to the trunk at `at`
let CACTUS = null;
const cactusParts = () => (CACTUS ||= {
  trunk: merged([P(cyl(0.3, 0.34, 2.4, 7), 0, { y: 1.2 })]), h: 2.4,
  arms: [{ geo: merged([P(cyl(0.16, 0.16, 0.7, 6), 0, { x: 0.55, y: 1.1, rz: Math.PI / 2 }), P(cyl(0.15, 0.15, 0.8, 6), 0, { x: 0.85, y: 1.5 })]), at: 1.1, top: 1.9 },
    { geo: merged([P(cyl(0.14, 0.14, 0.5, 6), 0, { x: -0.45, y: 1.5, rz: Math.PI / 2 }), P(cyl(0.13, 0.13, 0.6, 6), 0, { x: -0.7, y: 1.8 })]), at: 1.5, top: 2.1 }],
});
// a bark tube along a smooth curve through pts, r0 at the start tapering to r1
function limb(pts, r0, r1, seg = 8, radial = 7) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const g = new THREE.TubeGeometry(curve, seg, 1, radial, false), pos = g.attributes.position, uv = g.attributes.uv;
  const len = curve.getLength(), c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    curve.getPointAt(i / seg, c);
    const r = r0 + (r1 - r0) * (i / seg);
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j;
      v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r).add(c);
      pos.setXYZ(k, v.x, v.y, v.z);
      uv.setXY(k, (i / seg) * len / 1.6, j / radial * 2);
    }
  }
  g.computeVertexNormals();
  return g;
}

// a gabled roof: two slopes, the gable ends in line with the walls (gw: the wall's half-width), and a
// soffit underneath so it reads as one solid piece from below (no peeking into a hollow shell)
function roofGeo(w, d, h, gw = w / 2, soffit = true) {
  const hw = w / 2, hd = d / 2;
  const q = (a, b, c, e) => [...a, ...b, ...c, ...a, ...c, ...e];
  const pos = [
    ...q([-hw, 0, hd], [hw, 0, hd], [hw, h, 0], [-hw, h, 0]),
    ...q([hw, 0, -hd], [-hw, 0, -hd], [-hw, h, 0], [hw, h, 0]),
    gw, 0, hd, gw, 0, -hd, gw, h, 0,
    -gw, 0, -hd, -gw, 0, hd, -gw, h, 0,
    ...(soffit ? q([-hw, 0.01, -hd], [hw, 0.01, -hd], [hw, 0.01, hd], [-hw, 0.01, hd]) : []),
  ];
  const s = w / 3;
  const uq = [0, 0, s, 0, s, 1, 0, 0, s, 1, 0, 1];
  const uv = [...uq, ...uq, 0, 0, 1, 0, 0.5, 0.6, 0, 0, 1, 0, 0.5, 0.6, ...(soffit ? uq : [])];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

const HAM_CRATES = [[2.55, 0.45, 0.7], [2.55, 1.35, 0.7], [2.55, 0.45, -0.35], [3.5, 0.45, 0.7]];   // a settlement house's crate stack

const HARD = new Set(['stone', 'rock', 'masonry', 'metal', 'ice', 'crystal']), ROCKY = new Set(['rockD', 'rockS', 'spire', 'ice']);   // (what breaks a jar: World.matOf)
export class World {
  constructor(seed, T) {
    this.seed = seed;
    this.T = T;
    this.R = mulberry32(seed);
    this.noise = makeNoise(mulberry32(seed * 7919 + 13));
    this.group = new THREE.Group();
    this.grid = new Map();
    this.houses = [];
    this.perches = [];
    this.fallers = [];
    this.unlocked = false;
    this.a0 = this.R() * Math.PI * 2;
    this.centers = [0, 1, 2].map((k) => this.a0 + (k * Math.PI * 2) / 3);
    this.pads = [];
    this.annexes = [];
    this.windA = this.R() * Math.PI;            // the dunes run across the desert wind
    this.valleyBend = 0.12 + this.R() * 0.16;   // the glacial valley's swing
    this.valleyPh = this.R() * 6.28;
    this.makeMaterials();
    this.placeCastle();
    this.placeShrines();
    this.makePaths();
    this.makeRiver();
    this.makeMesas();
    this.H = new Float32Array(W1 * W1);
    for (let j = 0; j < W1; j++) for (let i = 0; i < W1; i++) this.H[j * W1 + i] = this.heightRaw(-HALF + i * CELL, -HALF + j * CELL);
    this.buildTerrain();
    this.buildWater();
    this.buildDais();
    this.buildShrines();
    this.buildVillage();
    this.buildTreehouse();
    this.buildPlatforms();
    this.scatter();
    this.start = new THREE.Vector3(0, 0, 24);
    this.start.y = this.ground(0, 24);
  }

  makeMaterials() {
    const T = this.T;
    const t = (map, o = {}) => ps1Mat({ map, ...o });
    this.M = {
      terrain: [T.meadow, T.forest, T.sand, T.snow, T.rock, T.path, T.beach, T.tiles].map((m) => t(m, { vertexColors: true, affine: 0.35 })),
      bark: t(T.bark), leaves: t(T.leaves), needles: t(T.needles), snowcap: t(T.snowcap),
      cactus: t(T.cactus), sandstone: t(T.sandstone), rockSnow: t(T.rock, { color: 0xdde4ee }),
      ice: t(T.ice, { emissive: true }), white: t(T.white, { color: 0xeee6d6 }), shroom: t(T.shroom),
      tuft: t(T.tuft, { alphaTest: 0.5, side: THREE.DoubleSide, affine: 0.3 }),
      flower: t(T.flower, { alphaTest: 0.5, side: THREE.DoubleSide, affine: 0.3 }),
      dry: t(T.dry, { alphaTest: 0.5, side: THREE.DoubleSide, affine: 0.3 }),
      plaster: t(T.plaster), roof: t(T.roof, { side: THREE.DoubleSide }), wood: t(T.wood), stone: t(T.stone), tiles: t(T.tiles, { affine: 0.4 }),
      dark: ps1Mat({ color: 0x15100c }), gold: ps1Mat({ color: 0xe0a83a }), blade: ps1Mat({ color: 0xdfe6f0 }),
      grip: ps1Mat({ color: 0x8c1d12 }), gem: ps1Mat({ color: 0xff3a24, emissive: true }),
    };
    // doorways, windows, the keyhole: the dark of an opening always wins over the wall it's set in (no z-fighting
    // where a face lies level with the stone)
    Object.assign(this.M.dark, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  }

  // ---------------------------------------------------------------- terrain
  weights(x, z) {
    const r = Math.hypot(x, z);
    // the borders sweep and bend as they run out from the hub (a slow warp, bigger further out)
    const warp = this.noise.fbm(x * 0.0055 + 11.3, z * 0.0055 - 7.1, 3) * (0.35 + Math.min(1, r / 160) * 0.65);
    const th = Math.atan2(z, x) + warp, sharp = 2 + r / 15;
    const w = [0, 0, 0];
    let s = 0;
    for (let k = 0; k < 3; k++) { w[k] = Math.exp(sharp * (Math.cos(angDiff(th, this.centers[k])) - 1)); s += w[k]; }
    for (let k = 0; k < 3; k++) w[k] /= s || 1;
    const hub = smooth(HUB_R + 22, HUB_R - 4, r + this.noise.n2(x * 0.05, z * 0.05) * 6);
    return { w, hub };
  }

  region(x, z) {
    const { w, hub } = this.weights(x, z);
    let idx = -1;
    if (hub < 0.5) idx = w[0] >= w[1] && w[0] >= w[2] ? 0 : w[1] >= w[2] ? 1 : 2;
    return { idx, w, hub };
  }

  // what's underfoot, for hoof and step sounds
  groundKind(x, z) {
    if (this.rift && Math.hypot(x - this.rift.x, z - this.rift.z) < 31) return 'stone';
    const r = Math.hypot(x, z), h = this.terrain(x, z);
    if (r < 10.5) return 'stone';
    if (h < 0.7) return 'sand';
    const { w, hub } = this.weights(x, z);
    if (hub > 0.55) return 'grass';
    const k = w[0] >= w[1] && w[0] >= w[2] ? 0 : w[1] >= w[2] ? 1 : 2;
    return ['grass', 'sand', 'snow'][k];
  }

  heightRaw(x, z) {
    const n = this.noise, r = Math.hypot(x, z);
    const { w, hub } = this.weights(x, z);
    const pd = this.paths ? this.pathDist(x, z) : 1e9, onPath = smooth(13, 3, pd);
    // Mossgrove: rolling hills
    let hills = n.fbm(x * 0.011 + 5, z * 0.011 + 5, 4);
    if (hills < -0.25) hills = -0.25 + (hills + 0.25) * 0.25;   // dells, not puddles: the river and lake hold the water
    const hF = 3.4 + hills * 7.5 + n.fbm(x * 0.04, z * 0.04, 2) * 0.8;
    // Sunscar: dunes combed across the wind, a low basin, mesas standing out of it
    const wx = Math.cos(this.windA), wz = Math.sin(this.windA);
    const dune = Math.abs(Math.sin((x * wx + z * wz) * 0.075 + n.fbm(x * 0.009, z * 0.009, 2) * 4));
    let hD = 2.4 + dune * 3.2 * (0.6 + 0.4 * n.fbm(x * 0.02 + 3, z * 0.02, 2)) + n.fbm(x * 0.012 - 9, z * 0.012, 3) * 2.2;
    if (w[1] > 0.02) hD = Math.max(hD, this.mesaAt(x, z));
    // Frostreach: foothills, then a ridged massif, cut by the glacial valley the path runs up
    let hS = 4.6 + n.fbm(x * 0.02, z * 0.02, 3) * 2.6 + n.fbm(x * 0.06, z * 0.06, 2) * 1.0;
    if (w[2] > 0.02) {
      const massif = smooth(66, 150, r) * smooth(9, 30, this.valleyDist(x, z));
      hS += n.ridged(x * 0.009 + 3, z * 0.009 - 4, 5) ** 2.1 * 48 * massif;
    }
    let h = w[0] * hF + w[1] * hD + w[2] * hS;
    // paths ease the ground under them: never a cliff on the way to a shrine
    if (onPath > 0) {
      const low = w[0] * (3.4 + hills * 2.4) + w[1] * (2.4 + dune * 1.2) + w[2] * (5.2 + n.fbm(x * 0.02, z * 0.02, 3) * 1.6);
      h = lerp(h, low, onPath * 0.85);
    }
    // the river and its lake (shallow fords where a path crosses)
    if (this.river && r > 55) {
      const rv = this.riverAt(x, z);
      if (rv.d < 34) {
        const wd = 2.4 + rv.t * 3.4, bed = pd < 7 ? 0.3 : -0.7;
        h = lerp(h, Math.min(h, 3.2), smooth(wd + 24, wd + 6, rv.d) * 0.55);   // the valley it has cut
        h = lerp(h, Math.min(h, bed), smooth(wd + 12, wd, rv.d));   // gently shelving banks
      }
      const L = this.lake, ld = Math.hypot(x - L.x, z - L.z) + n.n2(x * 0.08, z * 0.08) * 3;
      if (ld < L.r + 26) {
        h = lerp(h, Math.min(h, 3), smooth(L.r + 24, L.r + 6, ld) * 0.6);
        h = lerp(h, Math.min(h, pd < 7 ? 0.3 : -1.3), smooth(L.r + 6, L.r, ld));
      }
    }
    h = lerp(h, HUB_H + n.fbm(x * 0.03, z * 0.03, 2) * 0.6 * smooth(12, 30, r), hub);
    // a ragged coast: bays and points
    const coast = ISLAND_R + n.fbm(x * 0.0058 + 40, z * 0.0058, 3) * 46 + n.fbm(x * 0.028, z * 0.028, 2) * 6;
    h = lerp(-9, h, smooth(coast + 10, coast - 34, r));
    for (const p of this.pads) h = lerp(h, p.h, smooth(p.r + 10, p.r + 1, Math.hypot(x - p.x, z - p.z)));
    return h;
  }

  // ---------------------------------------------------------------- geography
  // the bugs' castle rises between the hub and the coast: it and Gharn's field in front get flat ground
  placeCastle() {
    const a = -Math.PI / 2 + (this.R() - 0.5) * 0.6, r = 112;
    this.castleSpot = { a, r };
    for (const [d, pr] of [[0, 30], [36, 24]]) {
      const x = Math.cos(a) * (r - d), z = Math.sin(a) * (r - d);
      this.pads.push({ x, z, h: clamp(this.heightRaw(x, z), 2.2, 6), r: pr });
    }
  }

  // the glacial valley: from the hub out along Frostreach, swinging gently
  valleyAxis(r) { return this.centers[2] + this.valleyBend * Math.sin(r * 0.011 + this.valleyPh); }
  valleyDist(x, z) { const r = Math.hypot(x, z); return angDiff(Math.atan2(z, x), this.valleyAxis(r)) * r; }

  // Mossgrove's river: springs from the hills near Frostreach, runs out to sea on the side away from the shrine
  makeRiver() {
    const R = this.R, c0 = this.centers[0], s0 = this.shrines[0];
    const side = angSigned(Math.atan2(s0.z, s0.x), c0) > 0 ? -1 : 1;
    const aS = c0 + side * 0.4, aE = c0 + side * 0.14 + (R() - 0.5) * 0.16, ph = R() * 50;
    const pts = [];
    for (let i = 0; i <= 48; i++) {
      const t = i / 48, r = lerp(70, ISLAND_R + 44, t);
      const a = lerp(aS, aE, t) + this.noise.n2(t * 3.4 + ph, 41.7) * 0.15;
      pts.push([Math.cos(a) * r, Math.sin(a) * r, t]);
    }
    this.river = pts;
    const li = Math.round(48 * (0.3 + R() * 0.16));   // a lake partway down
    this.lake = { x: pts[li][0], z: pts[li][1], r: 12 + R() * 5 };
  }

  // distance to the river's line, and how far down it (0 spring .. 1 sea)
  riverAt(x, z) {
    let best = 1e9, bt = 0;
    const P = this.river;
    for (let i = 0; i < P.length - 1; i++) {
      const [ax, az, at] = P[i], [bx, bz, b2] = P[i + 1], vx = bx - ax, vz = bz - az;
      if (Math.abs(x - ax) > 60 && Math.abs(x - bx) > 60) continue;
      const t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz), 0, 1);
      const d = Math.hypot(x - ax - t * vx, z - az - t * vz);
      if (d < best) { best = d; bt = at + (b2 - at) * t; }
    }
    return { d: best, t: bt };
  }

  // Sunscar's mesas: clear of paths, shrines, the castle field and each other
  makeMesas() {
    const R = this.R, c1 = this.centers[1];
    this.mesas = [];
    for (let t = 0; t < 160 && this.mesas.length < 4; t++) {
      const a = c1 + (R() - 0.5) * 1.6, r = 80 + R() * 150, x = Math.cos(a) * r, z = Math.sin(a) * r;
      const mr = 15 + R() * 9, top = 7 + R() * 5;   // wide enough to read as a table at 4 m terrain cells
      if (this.region(x, z).idx !== 1 || r + mr > ISLAND_R - 28) continue;
      if (this.pathDist(x, z) < mr + 14) continue;
      if (this.pads.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + mr + 16)) continue;
      if (this.mesas.some((m) => Math.hypot(x - m.x, z - m.z) < m.r + mr + 18)) continue;
      this.mesas.push({ x, z, r: mr, top, ramp: R() * Math.PI * 2, ph: R() * 10 });
    }
  }

  // a flat-topped table rock with steep sides and one ramp up its flank (0 = not on one)
  mesaAt(x, z) {
    let h = 0;
    for (const m of this.mesas || []) {
      const dx = x - m.x, dz = z - m.z, d = Math.hypot(dx, dz);
      if (d > m.r + 30) continue;
      const a = Math.atan2(dz, dx);
      const edge = m.r * (1 + 0.15 * this.noise.n2(Math.cos(a) * 1.3 + m.ph, Math.sin(a) * 1.3));
      let v = m.top * smooth(edge + 2.2, edge - 0.6, d);
      const rx = Math.cos(m.ramp), rz = Math.sin(m.ramp), along = dx * rx + dz * rz, across = Math.abs(-dx * rz + dz * rx);
      if (along > 0 && across < 3.4) {
        const k = 1 - (along - edge + 1) / 24;
        if (k > 0) v = Math.max(v, m.top * Math.min(1, k) * smooth(3.4, 2.4, across));
      }
      if (v > 0.05) h = Math.max(h, 2.4 + v);
    }
    return h;
  }

  // land beyond the island's grid (annex.js: Gharn's range past Mossgrove, the race island): each a height function
  // over a box, on while it's in play. Where one is higher than the sea or the coast, it's the ground
  annexAt(x, z) {
    let h = -Infinity;
    for (const a of this.annexes) if (a.on && x > a.x0 && x < a.x1 && z > a.z0 && z < a.z1) h = Math.max(h, a.height(x, z));
    return h;
  }

  // walkable for a horse: on the grid, or on an annex
  onMap(x, z) {
    const e = HALF - 8;
    return (Math.abs(x) < e && Math.abs(z) < e) || this.annexAt(x, z) > -1;
  }

  terrain(x, z) {
    if (this.annexes.length) { const a = this.annexAt(x, z); if (a > -1e9) { const b = this.terrainGrid(x, z); return a > b ? a : b; } }
    return this.terrainGrid(x, z);
  }

  terrainGrid(x, z) {
    const fx = (x + HALF) / CELL, fz = (z + HALF) / CELL;
    if (fx < 0 || fz < 0 || fx >= N || fz >= N) return -9;
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, H = this.H;
    const ha = H[j * W1 + i], hb = H[j * W1 + i + 1], hc = H[(j + 1) * W1 + i], hd = H[(j + 1) * W1 + i + 1];
    if (u + v <= 1) return ha + (hb - ha) * u + (hc - ha) * v;
    return hd + (hc - hd) * (1 - u) + (hb - hd) * (1 - v);
  }

  // highest walkable surface at (x, z) that is no more than a step above refY
  ground(x, z, refY = 1e9) { return this.groundSolid(x, z, refY).g; }

  groundSolid(x, z, refY = 1e9) {
    let g = this.terrain(x, z), hit = null;
    const list = this.grid.get(this.cellKey(x, z));
    if (list) for (const s of list) {
      if (s.off) continue;
      if (s.tri || s.mk) {   // (a model's own triangles: the highest of its faces you could stand on)
        const f = this.triOf(s).floor(x, z, refY + 0.62);
        if (f && f.y > g) { g = f.y; hit = s; s.face = f.t; }
        continue;
      }
      if (!this.inside(s, x, z, 0)) continue;
      const t = this.topAt(s, x, z);
      if (t > g && t <= refY + 0.62) { g = t; hit = s; }
    }
    return { g, s: hit };
  }

  normalAt(x, z, s) {
    if (s) {
      if (s.tri && s.face) return new THREE.Vector3(s.face.nx, s.face.ny, s.face.nz);   // (the face groundSolid found)
      if (s.k !== 2) return new THREE.Vector3(0, 1, 0);
      const [, lz] = this.local(s, x, z), slope = (s.y1 - s.eave) / s.hz * Math.sign(lz || 1);
      const n = new THREE.Vector3(0, 1, slope);   // local roof normal, then into world
      return new THREE.Vector3(n.z * s.s, 1, n.z * s.c).normalize();
    }
    const e = 0.6, hx = this.terrain(x + e, z) - this.terrain(x - e, z), hz = this.terrain(x, z + e) - this.terrain(x, z - e);
    return new THREE.Vector3(-hx / (2 * e), 1, -hz / (2 * e)).normalize();
  }

  placeShrines() {
    this.shrines = [];
    for (let k = 0; k < 3; k++) {
      let best = null;
      for (let t = 0; t < 30; t++) {
        const rad = 150 + this.R() * 46;
        const a = k === 2 ? this.valleyAxis(rad) + (this.R() - 0.5) * 0.08 : this.centers[k] + (this.R() - 0.5) * 0.7;
        const x = Math.cos(a) * rad, z = Math.sin(a) * rad, h = this.heightRaw(x, z);
        const sl = Math.abs(this.heightRaw(x + 4, z) - this.heightRaw(x - 4, z)) + Math.abs(this.heightRaw(x, z + 4) - this.heightRaw(x, z - 4));
        const score = sl + (h < 2 ? 50 : 0) + (h > 22 ? (h - 22) * 0.6 : 0);
        if (!best || score < best.score) best = { x, z, h: Math.max(2, h), score };
      }
      this.pads.push({ x: best.x, z: best.z, h: best.h, r: 6 });
      this.shrines.push({ k, x: best.x, z: best.z, y: best.h, collected: false });
    }
  }

  makePaths() {
    this.paths = this.shrines.map((s, k) => {
      const a = Math.atan2(s.z, s.x), pts = [];
      const sx = Math.cos(a) * 11, sz = Math.sin(a) * 11, ex = s.x - Math.cos(a) * 5, ez = s.z - Math.sin(a) * 5;
      const px = -Math.sin(a), pz = Math.cos(a);
      const sr = Math.hypot(s.x, s.z);
      for (let i = 0; i <= 24; i++) {
        const t = i / 24;
        if (k === 2) {   // up the glacial valley's floor
          const rr = lerp(11, sr - 5, t), va = this.valleyAxis(rr), aa = va + angSigned(a, va) * smooth(0.75, 1, t);
          pts.push([Math.cos(aa) * rr, Math.sin(aa) * rr]);
          continue;
        }
        const off = this.noise.n2(t * 2.5, k * 9.1) * 18 * Math.sin(Math.PI * t);
        pts.push([lerp(sx, ex, t) + px * off, lerp(sz, ez, t) + pz * off]);
      }
      return pts;
    });
  }

  pathDist(x, z) {
    let best = 1e9;
    for (const pts of this.paths) for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], vx = bx - ax, vz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz)));
      best = Math.min(best, Math.hypot(x - ax - t * vx, z - az - t * vz));
    }
    return best;
  }

  buildTerrain() {
    const pos = new Float32Array(W1 * W1 * 3), uv = new Float32Array(W1 * W1 * 2), col = new Float32Array(W1 * W1 * 3);
    const tints = [[0.92, 1.0, 0.9], [1.04, 1.0, 0.92], [0.96, 0.98, 1.04]];
    for (let j = 0; j < W1; j++) for (let i = 0; i < W1; i++) {
      const v = j * W1 + i, x = -HALF + i * CELL, z = -HALF + j * CELL, h = this.H[v];
      pos.set([x, h, z], v * 3);
      uv.set([x / 2, z / 2], v * 2);
      const { w, hub } = this.weights(x, z);
      const b = 0.86 + 0.14 * this.noise.n2(x * 0.15, z * 0.15);
      const c = [0, 1, 2].map((ch) => b * lerp(w[0] * tints[0][ch] + w[1] * tints[1][ch] + w[2] * tints[2][ch], 1, hub));
      const under = smooth(0.2, -6, h), wet = [0.45, 0.62, 0.8];
      col.set(c.map((cv, ch) => cv * lerp(1, wet[ch], under)), v * 3);
    }
    const lists = this.M.terrain.map(() => []);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = j * W1 + i, b = a + 1, c = a + W1, d = c + 1;
      const cx = -HALF + (i + 0.5) * CELL, cz = -HALF + (j + 0.5) * CELL;
      const hs = [this.H[a], this.H[b], this.H[c], this.H[d]], hc = (hs[0] + hs[1] + hs[2] + hs[3]) / 4;
      const slope = (Math.max(...hs) - Math.min(...hs)) / CELL;
      const r = Math.hypot(cx, cz);
      let m;
      if (r < 10.5) m = 7;
      else if (hc < 0.7) m = 6;
      else if (r < ISLAND_R + 40 && this.pathDist(cx, cz) < 2.6) m = 5;
      else if (slope > 0.85) m = 4;
      else {
        const { w, hub } = this.weights(cx, cz);
        if (hub > 0.55) m = 0;
        else {
          const jit = this.noise.n2(cx * 0.2, cz * 0.2) * 0.12;
          const k = w[0] + jit >= w[1] && w[0] + jit >= w[2] ? 0 : w[1] >= w[2] ? 1 : 2;
          m = 1 + k;
        }
      }
      lists[m].push(a, c, b, b, c, d);
    }
    const index = [];
    const geo = new THREE.BufferGeometry();
    lists.forEach((l, m) => { geo.addGroup(index.length, l.length, m); for (const x of l) index.push(x); });
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, this.M.terrain);
    mesh.frustumCulled = false;
    this.group.add(mesh);
  }

  buildWater() {
    const g = new THREE.PlaneGeometry(1400, 1400, 56, 56);
    g.rotateX(-Math.PI / 2);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 175, uv.getY(i) * 175);
    const m = ps1Mat({ map: this.T.water, transparent: true, opacity: 0.82, scroll: new THREE.Vector2(0.03, 0.015), affine: 0 });
    const water = new THREE.Mesh(g, m);
    water.renderOrder = 1;
    water.frustumCulled = false;
    this.group.add(water);
    this.water = water;   // (the race island borrows it)
  }

  // ---------------------------------------------------------------- solids (land on tops, walls below)
  // k 0 cylinder, k 1 box (yaw), k 2 house roof (box walls up to eave, sloped to the ridge)
  cellKey(x, z) { return Math.floor(x / 8) * 4096 + Math.floor(z / 8); }

  addSolid(s) {
    if (s.mat === undefined && this.mat) s.mat = this.mat;   // (what it's made of: see matOf)
    const br = (s.k === 0 ? s.r : Math.hypot(s.hx, s.hz)) + 1.2, g = 8;
    for (let gx = Math.floor((s.x - br) / g); gx <= Math.floor((s.x + br) / g); gx++)
      for (let gz = Math.floor((s.z - br) / g); gz <= Math.floor((s.z + br) / g); gz++) {
        const k = gx * 4096 + gz;
        if (!this.grid.has(k)) this.grid.set(k, []);
        this.grid.get(k).push(s);
      }
    return s;
  }

  // out of the grid for good (what's torn down: a race course, a broken crystal), so the grid never fills with the dead
  // dispose of a torn-down group's geometries, materials and textures, keeping anything something else still uses
  disposeGroup(group, root) {
    const keepG = new Set(), keepM = new Set(), keepT = new Set();
    const texOf = (m) => Object.values(m).filter((v) => v && v.isTexture).concat(Object.values(m.uniforms || {}).map((u) => u.value).filter((v) => v && v.isTexture));
    root.traverse((o) => {
      if (o === group) return;
      let p = o; while (p && p !== group) p = p.parent;
      if (p === group) return;
      if (o.geometry) keepG.add(o.geometry);
      for (const m of [].concat(o.material || [])) { keepM.add(m); for (const t of texOf(m)) keepT.add(t); }
    });
    group.traverse((o) => {
      if (o.geometry && !keepG.has(o.geometry)) { o.geometry.dispose(); keepG.add(o.geometry); }
      for (const m of [].concat(o.material || [])) {
        if (keepM.has(m)) continue;
        keepM.add(m);
        for (const t of texOf(m)) if (!keepT.has(t)) { t.dispose(); keepT.add(t); }
        m.dispose();
      }
    });
  }
  removeSolid(s) {
    if (!s) return;
    s.off = true;
    const br = (s.k === 0 ? s.r : Math.hypot(s.hx, s.hz)) + 1.2, g = 8;
    for (let gx = Math.floor((s.x - br) / g); gx <= Math.floor((s.x + br) / g); gx++)
      for (let gz = Math.floor((s.z - br) / g); gz <= Math.floor((s.z + br) / g); gz++) {
        const k = gx * 4096 + gz, list = this.grid.get(k);
        if (!list) continue;
        const i = list.indexOf(s);
        if (i >= 0) list.splice(i, 1);
        if (!list.length) this.grid.delete(k);
      }
  }
  addCyl(x, z, r, y0, y1, extra = {}) { return this.addSolid({ k: 0, x, z, r, y0, y1, ...extra }); }
  addBox(x, z, hx, hz, yaw, y0, y1, extra = {}) { return this.addSolid({ k: 1, x, z, hx, hz, c: Math.cos(yaw), s: Math.sin(yaw), y0, y1, ...extra }); }
  addRoof(x, z, hx, hz, yaw, y0, eave, ridge) { return this.addSolid({ k: 2, x, z, hx, hz, c: Math.cos(yaw), s: Math.sin(yaw), y0, eave, y1: ridge }); }
  // solid to its own triangles (trimesh.js): where its models are drawn now. A thing that moves gets its solid once it's
  // still. skip(mesh) leaves a part out; the rest of extra goes on the solid (mat, noCam...)
  addMesh(objs, { skip = null, ...extra } = {}) {
    const T = new TriMesh(bakeTris(objs, skip));
    if (!T.tris.length) return null;
    return this.addSolid({ k: 1, x: (T.x0 + T.x1) / 2, z: (T.z0 + T.z1) / 2, hx: (T.x1 - T.x0) / 2, hz: (T.z1 - T.z0) / 2, c: 1, s: 0, y0: T.y0, y1: T.y1, tri: T, ...extra });
  }
  // a solid's triangles, if it has them (`mk`: baked the first time anyone comes near)
  triOf(s) { if (s.mk) { s.tri = new TriMesh(s.mk()); s.mk = null; } return s.tri; }
  addCol(x, z, r) { return this.addCyl(x, z, r, -50, 60); }

  local(s, x, z) { const dx = x - s.x, dz = z - s.z; return [dx * s.c - dz * s.s, dx * s.s + dz * s.c]; }

  inside(s, x, z, pad) {
    if (s.k === 0) return Math.hypot(x - s.x, z - s.z) < s.r + pad;
    const [lx, lz] = this.local(s, x, z);
    return Math.abs(lx) < s.hx + pad && Math.abs(lz) < s.hz + pad;
  }

  topAt(s, x, z) {
    if (s.k !== 2) return s.y1;
    const [, lz] = this.local(s, x, z);
    return s.eave + (s.y1 - s.eave) * Math.max(0, 1 - Math.abs(lz) / s.hz);
  }

  // push a body (feet at feetY, height h) out of anything it can't step onto
  resolve(p, rad, feetY = -1e9, h = 1.2) {
    const list = this.grid.get(this.cellKey(p.x, p.z));
    this.lastPush = null;
    this.ceil = Infinity;
    if (!list) return false;
    let pushed = false;
    for (const s of list) {
      if (s.off) continue;
      if (s.tri || s.mk) {   // its triangles: the walls beside you, the roof over your head
        const T = this.triOf(s);
        if (T.y0 > feetY + 2.2 || T.y1 < feetY) continue;
        const c = T.ceil(p.x, p.z, feetY + 0.9);
        if (c < feetY + 2.2) this.ceil = Math.min(this.ceil, c);
        if (T.y1 > feetY + 0.62 && T.push(p, rad, feetY + 0.62, feetY + Math.max(h, 0.9))) { pushed = true; this.lastPush = s; }
        continue;
      }
      if (s.y0 > feetY + h) continue;
      if (s.y0 > feetY + 0.3 && this.inside(s, p.x, p.z, 0)) {   // under it: a ceiling (the head bumps; see Player.physics)
        this.ceil = Math.min(this.ceil, s.k === 2 ? this.topAt(s, p.x, p.z) - 0.25 : s.y0);
        continue;
      }
      if (s.k === 0) {
        if (s.y1 <= feetY + 0.62) continue;
        let dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz);
        const m = s.r + rad;
        if (d < m) {
          if (d < 1e-4) { dx = 1; dz = 0; d = 1; }
          p.x += (dx / d) * (m - d); p.z += (dz / d) * (m - d); pushed = true; this.lastPush = s;
        }
        continue;
      }
      const [lx, lz] = this.local(s, p.x, p.z);
      const over = Math.abs(lx) <= s.hx && Math.abs(lz) <= s.hz;
      if (s.k === 1 && s.y1 <= feetY + 0.62) continue;                                   // box top is a step
      if (s.k === 2 && (s.eave <= feetY + 0.62 || (over && this.topAt(s, p.x, p.z) <= feetY + 0.62))) continue;   // on the roof
      const qx = Math.max(-s.hx, Math.min(s.hx, lx)), qz = Math.max(-s.hz, Math.min(s.hz, lz));
      let px = 0, pz = 0;
      const ddx = lx - qx, ddz = lz - qz, d = Math.hypot(ddx, ddz);
      if (d < 1e-5) {
        const ex = s.hx - Math.abs(lx) + rad, ez = s.hz - Math.abs(lz) + rad;
        if (ex < ez) px = Math.sign(lx || 1) * ex; else pz = Math.sign(lz || 1) * ez;
      } else if (d < rad) { px = ddx / d * (rad - d); pz = ddz / d * (rad - d); }
      else continue;
      p.x += px * s.c + pz * s.s;
      p.z += -px * s.s + pz * s.c;
      pushed = true;
      this.lastPush = s;
    }
    return pushed;
  }

  // what a solid's made of. Stone, rock, masonry, metal, ice and crystal are hard: a swung glass jar breaks on them.
  // Wood, plants, clay, people and the soft things don't. Untagged walls and floors are stone (the castle, the keep...)
  matOf(s) {
    if (s.mat) return s.mat;
    if (s.horse || (s.noCam && s.k === 0 && s.r <= 0.36 && !s.kind)) return 'flesh';
    if (s.kind === 'pot') return 'clay';
    if (s.kind) return s.kind === 'ice' ? 'ice' : ROCKY.has(s.kind) ? 'rock' : 'plant';
    return s.bounce ? 'soft' : 'stone';
  }
  // the hard solid at p (or within pad of it), if any
  hardAt(p, pad = 0.12) {
    const list = this.grid.get(this.cellKey(p.x, p.z));
    if (list) for (const s of list) if (!s.off && this.holds(s, p, pad) && HARD.has(this.matOf(s))) return s;
    return null;
  }
  pointSolid(p) {
    const list = this.grid.get(this.cellKey(p.x, p.z));
    if (list) for (const s of list) if (!s.off && this.holds(s, p, 0)) return true;
    return false;
  }
  // is p inside the solid (or within pad of it)?
  holds(s, p, pad) {
    if (s.tri || s.mk) return this.triOf(s).has(p.x, p.y - pad, p.z);
    return p.y > s.y0 - pad && p.y < this.topAt(s, p.x, p.z) + pad && this.inside(s, p.x, p.z, pad);
  }

  // first blocked fraction along a -> b (terrain or solids), for the camera
  rayBlock(a, b, steps = 18) {
    const p = new THREE.Vector3(), tris = new Set();
    let near = 1;   // (the first face of a model's triangles on the way)
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      if ((i - 1) / steps >= near) return near;
      p.lerpVectors(a, b, t);
      if (p.y < this.terrain(p.x, p.z) + 0.25) return Math.min(near, (i - 1) / steps);
      const list = this.grid.get(this.cellKey(p.x, p.z));
      if (list) for (const s of list) {
        if (s.off || s.noCam) continue;
        if (s.tri || s.mk) { if (!tris.has(s)) { tris.add(s); near = Math.min(near, this.triOf(s).seg(a, b)); } continue; }
        if (p.y > s.y0 && p.y < this.topAt(s, p.x, p.z) + 0.1 && this.inside(s, p.x, p.z, 0.2)) return Math.min(near, (i - 1) / steps);
      }
    }
    return near;
  }

  // ---------------------------------------------------------------- set pieces
  mesh(geo, mat, x, y, z, parent = this.group) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }

  glow(color, scale) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.T.glow, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    s.scale.setScalar(scale);
    return s;
  }

  buildDais() {
    const y0 = HUB_H, M = this.M;
    [7, 5.5, 4].forEach((r, i) => {
      const step = this.mesh(cyl(r, r, 0.5, 8), M.tiles, 0, y0 + 0.25 + i * 0.5, 0);
      step.rotation.y = Math.PI / 8;
      this.addCyl(0, 0, r * 0.92, y0 - 2, y0 + 0.5 * (i + 1));
    });
    const top = y0 + 1.5;
    this.daisTop = top;
    this.mesh(box(1.3, 0.6, 1.3), M.stone, 0, top + 0.3, 0);
    this.addBox(0, 0, 0.65, 0.65, 0, top, top + 0.6);
    // the sword in the stone
    const s = new THREE.Group();
    s.position.set(0, top + 0.6, 0);
    this.mesh(box(0.075, 0.9, 0.022), M.blade, 0, 0.2, 0, s);
    this.mesh(box(0.42, 0.06, 0.07), M.gold, 0, 0.68, 0, s);
    const disc = this.mesh(cyl(0.1, 0.1, 0.06, 8), M.gold, 0, 0.68, 0, s);
    disc.rotation.x = Math.PI / 2;
    this.mesh(octa(0.045), M.gem, 0, 0.68, 0.04, s);
    this.mesh(cyl(0.026, 0.026, 0.24, 6), M.grip, 0, 0.83, 0, s);
    this.mesh(box(0.065, 0.05, 0.065), M.gold, 0, 0.97, 0, s);
    this.group.add(s);
    this.swordStone = s;
    const beamMat = ps1Mat({ map: this.T.beam, color: 0xffe9a8, emissive: true, transparent: true, additive: true, opacity: 0.7, side: THREE.DoubleSide, fog: false });
    this.swordBeam = this.mesh(new THREE.CylinderGeometry(0.4, 1.4, 30, 8, 1, true), beamMat, 0, top + 15, 0);
    this.swordBeam.visible = false;
    // braziers point at their lands
    this.braziers = this.centers.map((a, k) => {
      const x = Math.cos(a) * 9.6, z = Math.sin(a) * 9.6;
      this.mesh(cyl(0.3, 0.4, 1.2, 6), M.stone, x, y0 + 0.6, z);
      this.mesh(cyl(0.55, 0.3, 0.3, 6), M.dark, x, y0 + 1.35, z);
      const flame = this.mesh(octa(0.3), ps1Mat({ color: BIOMES[k].color, emissive: true }), x, y0 + 1.75, z);
      flame.scale.set(1, 1.6, 1);
      const g = this.glow(BIOMES[k].color, 2.4);
      g.position.set(x, y0 + 1.8, z);
      this.group.add(g);
      flame.visible = g.visible = false;
      this.addCyl(x, z, 0.45, y0 - 1, y0 + 1.5);
      return { flame, glow: g };
    });
    // the seal
    const bg = new THREE.CylinderGeometry(7.4, 7.4, 7, 24, 1, true);
    const uv = bg.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 8);
    this.barrierMat = ps1Mat({ map: this.T.barrier, color: 0xffe2a0, emissive: true, transparent: true, additive: true,
      opacity: 0.6, side: THREE.DoubleSide, fog: false, scroll: new THREE.Vector2(0, -0.25), affine: 0.2 });
    this.barrier = this.mesh(bg, this.barrierMat, 0, y0 + 3.5, 0);
    this.barrier.renderOrder = 2;
  }

  buildShrines() {
    const M = this.M;
    for (const s of this.shrines) {
      const b = BIOMES[s.k];
      const tint = new THREE.Color(0xffffff).lerp(new THREE.Color(b.color), 0.3);
      const stone = ps1Mat({ map: this.T.stone, color: tint });
      const g = new THREE.Group();
      g.position.set(s.x, s.y, s.z);
      this.group.add(g);
      this.mesh(cyl(4, 4.4, 0.5, 8), stone, 0, 0.25, 0, g);
      this.addCyl(s.x, s.z, 3.8, s.y - 2, s.y + 0.5);
      for (let i = 0; i < 4; i++) {
        const a = Math.PI / 4 + (i * Math.PI) / 2, px = Math.cos(a) * 3.1, pz = Math.sin(a) * 3.1;
        this.mesh(box(0.7, 3.6, 0.7), stone, px, 0.5 + 1.8, pz, g);
        this.mesh(box(1.0, 0.35, 1.0), stone, px, 0.5 + 3.6 + 0.17, pz, g);
        this.addBox(s.x + px, s.z + pz, 0.5, 0.5, 0, s.y, s.y + 4.45);
      }
      // a stepping stone beside the shrine
      const sx = s.x + Math.cos(s.k) * 5.2, sz = s.z + Math.sin(s.k) * 5.2, sy = this.terrain(sx, sz);
      // a low ruin pillar beside the shrine (Barkback smashes its own on the way out)
      s.stone = { x: sx, z: sz, y: sy, r: 0.9, mat: stone, m: this.mesh(cyl(0.9, 1.0, 2.4, 6), stone, sx, sy + 0.4, sz), solid: this.addCyl(sx, sz, 0.9, sy - 1, sy + 1.6) };
      s.sigil = this.mesh(octa(0.45), ps1Mat({ color: b.color, emissive: true }), 0, 2.3, 0, g);
      s.sigil.scale.set(1, 1.4, 1);
      s.glow = this.glow(b.color, 2.6);
      s.glow.position.set(0, 2.3, 0);
      g.add(s.glow);
      const beamMat = ps1Mat({ map: this.T.beam, color: b.color, emissive: true, transparent: true, additive: true, opacity: 0.55, side: THREE.DoubleSide, fog: false });
      s.beam = this.mesh(new THREE.CylinderGeometry(0.45, 0.45, 160, 8, 1, true), beamMat, 0, 80, 0, g);
      s.group = g;
    }
  }

  buildVillage() {
    const M = this.M, R = this.R;
    const pathAngles = this.shrines.map((s) => Math.atan2(s.z, s.x));
    const roof = roofGeo(4.6, 3.8, 1.6, 2.0);
    for (let t = 0; t < 60 && this.houses.length < 6; t++) {
      const a = R() * Math.PI * 2, r = 22 + R() * 12;
      if (pathAngles.some((p) => angDiff(p, a) < 0.42) || angDiff(a, Math.PI / 2) < 0.35) continue;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (this.houses.some((h) => Math.hypot(h.x - x, h.z - z) < 9)) continue;
      const y = this.terrain(x, z);
      const g = new THREE.Group();
      g.position.set(x, y, z);
      g.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a));
      this.mesh(box(4, 2.6, 3.2), M.plaster, 0, 1.3, 0, g);
      this.mesh(roof, M.roof, 0, 2.6, 0, g);
      this.mesh(box(0.8, 1.4, 0.06), M.wood, 0.6, 0.7, 1.61, g);
      this.mesh(box(0.6, 0.5, 0.06), M.dark, -0.9, 1.5, 1.61, g);
      // crates to climb onto the roof
      const crates = [[2.55, 0.45, 0.7], [2.55, 1.35, 0.7], [2.55, 0.45, -0.35], [3.5, 0.45, 0.7]];
      for (const [cx, cy, cz] of crates) this.mesh(box(0.9, 0.9, 0.9), M.wood, cx, cy, cz, g);
      this.group.add(g);
      const yaw = g.rotation.y, c = Math.cos(yaw), s = Math.sin(yaw);
      const wp = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
      for (const [cx, cy, cz] of crates) { const [wx, wz] = wp(cx, cz); this.addBox(wx, wz, 0.45, 0.45, yaw, y + cy - 0.45, y + cy + 0.45, { mat: 'wood' }); }
      this.houses.push({ x, z });
      this.addRoof(x, z, 2.3, 1.9, yaw, y - 1, y + 2.6, y + 4.2);
      this.perches.push(new THREE.Vector3(x, y + 4.2, z));
    }
  }

  // the hero's treehouse: hut on a deck, straw bed, porch facing the square, spiral stairs down
  buildTreehouse() {
    const M = this.M, T = this.T;
    const pathAngles = this.shrines.map((s) => Math.atan2(s.z, s.x));
    let a = Math.PI / 2, best = -1;
    for (let k = -6; k <= 6; k++) {
      const c = Math.PI / 2 + k * 0.05, m = Math.min(...pathAngles.map((p) => angDiff(p, c)));
      const crowded = this.houses.some((h) => Math.hypot(h.x - Math.cos(c) * 31, h.z - Math.sin(c) * 31) < 10.5);
      if (!crowded && m > best) { best = m; a = c; }
    }
    const r = 31, tx = Math.cos(a) * r, tz = Math.sin(a) * r, g0 = this.terrain(tx, tz), H = 4.2;
    const yaw = Math.atan2(-tx, -tz), c = Math.cos(yaw), s = Math.sin(yaw);
    const W = (lx, lz) => [tx + lx * c + lz * s, tz - lx * s + lz * c];
    const g = new THREE.Group();
    g.position.set(tx, g0, tz);
    g.rotation.y = yaw;
    this.group.add(g);
    const straw = ps1Mat({ map: T.wood, color: 0xf0d878 }), cloth = ps1Mat({ map: T.white, color: 0xd8d0f0 });
    const TZ = -2.55;   // where the trunk comes up through the deck, just behind the hut's back wall
    this.mesh(limb([[0, -0.6, 0.3], [0, 1.2, 0.05], [0, 2.8, -1.1], [0, H + 0.4, TZ]], 1.35, 0.95, 10, 8), M.bark, 0, 0, 0, g);
    for (let i = 0; i < 5; i++) {   // roots flaring into the ground
      const a = i * 1.26 + 0.3;
      this.mesh(limb([[Math.sin(a) * 0.5, 1.1, Math.cos(a) * 0.5 + 0.2], [Math.sin(a) * 1.3, 0.35, Math.cos(a) * 1.3 + 0.2], [Math.sin(a) * 2.1, -0.15, Math.cos(a) * 2.1 + 0.2]], 0.45, 0.12, 5, 5), M.bark, 0, 0, 0, g);
    }
    this.mesh(cyl(3.4, 3.2, 0.3, 10), M.wood, 0, H - 0.15, 0, g);
    // hut: open front (toward the square), walls, window, roof
    this.mesh(box(3.4, 2.2, 0.15), M.wood, 0, H + 1.1, -1.8, g);
    for (const sx of [-1, 1]) this.mesh(box(0.15, 2.2, 2.6), M.wood, sx * 1.7, H + 1.1, -0.5, g);
    this.mesh(box(0.06, 0.6, 0.7), M.dark, 1.78, H + 1.3, -0.5, g);
    this.mesh(box(0.06, 0.6, 0.7), M.dark, -1.78, H + 1.3, -0.5, g);
    // the roof is open underneath: from inside you look up into the peak, over the rafters
    this.mesh(roofGeo(4.0, 3.2, 1.3, 1.72, false), M.roof, 0, H + 2.2, -0.5, g);
    const ridge = this.mesh(box(3.5, 0.12, 0.12), M.bark, 0, H + 3.38, -0.5, g);
    ridge.rotation.y = 0;
    for (const rx of [-1.15, 0, 1.15]) for (const sd of [-1, 1]) {   // rafters following the slopes
      const r = this.mesh(box(0.09, 0.09, 2.05), M.bark, rx, H + 2.83, -0.5 + sd * 0.8, g);
      r.rotation.x = sd * Math.atan2(1.3, 1.6);
    }
    this.mesh(box(3.4, 0.1, 0.1), M.bark, 0, H + 2.2, 1.0, g);   // tie beam across the open front
    // a rope net strung across the back corner, sagging, with two cork floats caught in it
    const ng = new THREE.PlaneGeometry(1.5, 1.3, 6, 6), np = ng.attributes.position;
    for (let i = 0; i < np.count; i++) { const u = np.getX(i) / 0.75, v = (np.getY(i) + 0.65) / 1.3; np.setZ(i, -Math.sin(Math.PI * (u + 1) / 2) * (1 - v) * 0.35); }
    ng.computeVertexNormals();
    const net = this.mesh(ng, ps1Mat({ map: T.net, alphaTest: 0.5, side: THREE.DoubleSide }), 1.13, H + 1.6, -1.22, g);
    net.rotation.y = -Math.PI / 4 + Math.PI;
    for (const [fx, fy] of [[0.95, H + 1.3], [1.35, H + 1.12]]) this.mesh(ico(0.09), ps1Mat({ color: 0xc89a5a }), fx, fy, -1.05 - (fx - 0.95) * 0.6, g);
    // bed: straw mattress, pillow, blanket; a lantern and a stool
    this.mesh(box(1.0, 0.22, 1.9), straw, -0.95, H + 0.11, -0.75, g);
    this.mesh(box(0.7, 0.12, 0.35), cloth, -0.95, H + 0.28, -1.5, g);
    this.mesh(box(1.02, 0.06, 0.9), ps1Mat({ map: T.white, color: 0x6a8ad8 }), -0.95, H + 0.25, -0.35, g);
    this.mesh(box(0.4, 0.45, 0.4), M.wood, 1.1, H + 0.22, -1.3, g);
    const lamp = this.mesh(octa(0.12), ps1Mat({ color: 0xffd080, emissive: true }), 1.1, H + 0.62, -1.3, g);
    lamp.scale.y = 1.4;
    const lg = this.glow(0xffc060, 1.6);
    lg.position.set(1.1, H + 0.62, -1.3);
    g.add(lg);
    // porch rail posts and branches up to the canopy
    for (let i = 0; i < 12; i++) {
      const pa = (i / 12) * Math.PI * 2;
      if (Math.cos(pa) > 0.55 || (pa > 0.6 && pa < 1.4)) continue;   // open front and the stair landing
      this.mesh(box(0.08, 0.7, 0.08), M.wood, Math.sin(pa) * 3.25, H + 0.35, Math.cos(pa) * 3.25, g);
    }
    // the same trunk carries on above the deck behind the hut, forks, and its limbs hold one wide crown
    // over the roof (the roof is open underneath, so nothing comes through the hut)
    this.mesh(limb([[0, H, TZ], [0, H + 2.2, TZ - 0.15], [0, H + 4.2, TZ + 0.35], [0, H + 5.6, -1.4]], 0.95, 0.42, 9, 8), M.bark, 0, 0, 0, g);
    const LIMBS = [
      [[0, H + 2.6, TZ], [-1.4, H + 3.6, TZ + 0.2], [-2.6, H + 4.8, -1.2]],
      [[0, H + 2.9, TZ], [1.5, H + 3.8, TZ + 0.1], [2.7, H + 4.9, -1.0]],
      [[0, H + 3.6, TZ + 0.2], [-0.8, H + 4.6, -0.6], [-1.5, H + 5.5, 0.8]],
      [[0, H + 3.8, TZ + 0.25], [0.9, H + 4.8, -0.4], [1.6, H + 5.6, 0.9]],
      [[0, H + 2.2, TZ - 0.1], [0.4, H + 3.4, TZ - 1.2], [0.6, H + 4.6, TZ - 1.9]],
    ];
    for (const L of LIMBS) this.mesh(limb(L, 0.38, 0.12, 6, 6), M.bark, 0, 0, 0, g);
    // the crown: overlapping clumps round the limb ends, one dome over everything
    for (const [x, y, z, r] of [[0, H + 6.5, -1.0, 2.8], [-2.6, H + 5.4, -1.3, 1.9], [2.7, H + 5.5, -1.1, 1.9], [-1.6, H + 6.0, 0.9, 1.8],
      [1.7, H + 6.1, 1.0, 1.8], [0.6, H + 5.4, TZ - 2.0, 1.7], [0, H + 7.6, -0.4, 1.9], [-1.2, H + 7.0, -2.4, 1.6], [1.3, H + 7.1, -2.3, 1.6]]) {
      const lf = this.mesh(ico(r), M.leaves, x, y, z, g);
      lf.rotation.set(x, z, y);
      lf.scale.y = 0.78;
    }
    // colliders: trunk wall, deck floor, hut walls, roof, bed (all wood)
    this.mat = 'wood';
    for (const [lz, y0, y1] of [[0.1, -1, 1.6], [-0.8, 1.6, 2.9], [-1.9, 2.9, H - 0.35]]) { const [cx, cz] = W(0, lz); this.addCyl(cx, cz, 1.1, g0 + y0, g0 + y1); }
    { const [cx, cz] = W(0, TZ); this.addCyl(cx, cz, 0.8, g0 + H, g0 + H + 5); }
    this.addCyl(tx, tz, 3.4, g0 + H - 0.35, g0 + H, { noCam: true });
    let [wx, wz] = W(0, -1.8); this.addBox(wx, wz, 1.7, 0.09, yaw, g0 + H, g0 + H + 2.2);
    for (const sx of [-1, 1]) { [wx, wz] = W(sx * 1.7, -0.5); this.addBox(wx, wz, 0.09, 1.3, yaw, g0 + H, g0 + H + 2.2); }
    [wx, wz] = W(0, -0.5); this.addRoof(wx, wz, 2.0, 1.6, yaw, g0 + H + 2.1, g0 + H + 2.2, g0 + H + 3.5);
    [wx, wz] = W(-0.95, -0.75); this.addBox(wx, wz, 0.5, 0.95, yaw, g0 + H, g0 + H + 0.22);
    [wx, wz] = W(1.1, -1.3); this.addBox(wx, wz, 0.2, 0.2, yaw, g0 + H, g0 + H + 0.45);
    // stairs: from behind the tree, round the side, up to the porch
    const N = 10, rise = H / N, R = 4.1;
    for (let i = 0; i < N; i++) {
      const ph = 3.5 - i * 0.28, lx = Math.sin(ph) * R, lz = Math.cos(ph) * R, top = rise * (i + 1);
      const st = this.mesh(box(1.25, 0.2, 0.8), M.wood, lx, top - 0.1, lz, g);
      st.rotation.y = ph;
      this.mesh(cyl(0.05, 0.05, top, 4), M.bark, lx, top / 2, lz, g);
      [wx, wz] = W(lx, lz);
      this.addBox(wx, wz, 0.62, 0.42, yaw + ph, g0 + top - 0.25, g0 + top);
    }
    const clay = ps1Mat({ map: T.wood, color: 0xc0784a });
    this.pots = [];
    for (const [lx, lz, sc] of [[1.25, -0.2, 1], [1.3, 0.35, 0.8], [-1.35, 0.55, 0.9], [2.3, 1.2, 1.1]]) {
      const pg = new THREE.LatheGeometry([[0.01, 0], [0.17, 0.03], [0.22, 0.16], [0.19, 0.3], [0.1, 0.36], [0.12, 0.42], [0.01, 0.42]].map(([r, y]) => new THREE.Vector2(r * sc, y * sc)), 7);
      const m = this.mesh(pg, clay, lx, H, lz, g);
      [wx, wz] = W(lx, lz);
      const so = this.addCyl(wx, wz, 0.2 * sc, g0 + H, g0 + H + 0.42 * sc, { kind: 'pot', m, noCam: true });
      so.x = wx; so.z = wz;
      this.pots.push(so);
    }
    this.mat = undefined;
    const [bxw, bzw] = W(-0.95, -0.7), [px, pz] = W(0, 2.2), [ox, oz] = W(Math.sin(3.5) * 6, Math.cos(3.5) * 6);
    this.treehouse = { x: tx, z: tz, yaw, H, g0, top: g0 + H,
      bed: new THREE.Vector3(bxw, g0 + H + 0.22, bzw), porch: new THREE.Vector3(px, g0 + H, pz),
      front: new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), foot: new THREE.Vector3(ox, this.terrain(ox, oz), oz), W };
    this.pads.push({ x: tx, z: tz, h: g0, r: 2.5 });
  }

  // Mario-ish climbing: bouncy mushrooms (forest), sandstone steps (dunes), ice steps (snow)
  buildPlatforms() {
    const R = this.R, T = this.T;
    const cap = ps1Mat({ map: T.shroom }), stem = ps1Mat({ map: T.white, color: 0xeee6d6 });
    const sand = ps1Mat({ map: T.sandstone }), ice = ps1Mat({ map: T.ice, color: 0xcfefff });
    this.rewards = []; this.platforms = [];   // (each climb: its meshes and solids, so a tournament can put it away)
    for (let k = 0; k < 3; k++) {
      let made = 0;
      for (let t = 0; t < 200 && made < 7; t++) {
        const a = this.centers[k] + (R() - 0.5) * 1.5, rr = 60 + R() * (ISLAND_R - 90);
        const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
        if (this.region(x, z).idx !== k || this.terrain(x, z) < 1.5 || this.reserved(x, z)) continue;
        const dir = R() * Math.PI * 2, n = 4 + Math.floor(R() * 3);
        let ok = true;
        const steps = [];
        for (let i = 0; i < n; i++) {
          const sx = x + Math.cos(dir) * i * 2.4 + Math.cos(dir + 1.4) * Math.sin(i) * 0.8;
          const sz = z + Math.sin(dir) * i * 2.4 + Math.sin(dir + 1.4) * Math.sin(i) * 0.8;
          const g = this.terrain(sx, sz);
          if (g < 1 || this.reserved(sx, sz)) { ok = false; break; }
          steps.push([sx, sz, g, 0.9 + i * 0.85]);
        }
        if (!ok) continue;
        const pl = { k, x, z, meshes: [], solids: [] };
        for (const [sx, sz, g, h] of steps) {
          if (k === 0) {
            pl.meshes.push(this.mesh(cyl(0.3, 0.42, h, 6), stem, sx, g + h / 2, sz));
            const c = this.mesh(cyl(1.3, 1.5, 0.45, 8), cap, sx, g + h + 0.1, sz);
            c.scale.y = 1; pl.meshes.push(c);
            pl.solids.push(this.addCyl(sx, sz, 1.35, g + h - 0.2, g + h + 0.32, { bounce: true }));
            pl.solids.push(this.addCyl(sx, sz, 0.38, g - 1, g + h - 0.2, { mat: 'plant' }));
          } else {
            const hw = k === 1 ? 0.85 : 0.75;
            const b = this.mesh(box(hw * 2, h, hw * 2), k === 1 ? sand : ice, sx, g + h / 2, sz);
            b.rotation.y = dir; pl.meshes.push(b);
            pl.solids.push(this.addBox(sx, sz, hw, hw, dir, g - 1, g + h));
          }
        }
        this.platforms.push(pl);
        const [lx, lz, lg, lh] = steps.at(-1);
        this.rewards.push(new THREE.Vector3(lx, lg + lh + (k === 0 ? 0.9 : 0.6), lz));
        this.pads.push({ x: lx, z: lz, h: lg, r: 1 });   // keep props off it
        made++;
      }
    }
  }

  reserved(x, z) {
    for (const p of this.pads) if (Math.hypot(x - p.x, z - p.z) < p.r + 4) return true;
    for (const h of this.houses) if (Math.hypot(x - h.x, z - h.z) < 4.5) return true;
    return this.pathDist(x, z) < 2.8;
  }

  scatter() {
    const R = this.R, M = this.M;
    const tuftGeo = merged([P(new THREE.PlaneGeometry(0.8, 0.6), 0, { y: 0.3 }), P(new THREE.PlaneGeometry(0.8, 0.6), 0, { y: 0.3, ry: Math.PI / 2 })]);
    const defs = {
      tree: { geo: merged([P(cyl(0.18, 0.28, 2.4, 6), 0, { y: 1.2 }), P(ico(1.5), 1, { y: 3.3 }), P(ico(1.1), 1, { x: 0.7, y: 3.9, z: 0.3 }), P(ico(1.0), 1, { x: -0.7, y: 3.6, z: -0.5 })]), mats: [M.bark, M.leaves], col: 0.4, top: 9, noCam: true },
      bush: { geo: merged([P(ico(0.7), 0, { y: 0.45, sy: 0.7 })]), mats: [M.leaves], col: 0.5, top: 0.85, noCam: true },
      shroom: { geo: merged([P(cyl(0.07, 0.09, 0.35, 5), 0, { y: 0.17 }), P(cone(0.26, 0.2, 6), 1, { y: 0.42 })]), mats: [M.white, M.shroom], col: 0, cut: true },
      cactus: { geo: merged([P(cyl(0.3, 0.34, 2.4, 7), 0, { y: 1.2 }), P(cyl(0.16, 0.16, 0.7, 6), 0, { x: 0.55, y: 1.1, rz: Math.PI / 2 }),
        P(cyl(0.15, 0.15, 0.8, 6), 0, { x: 0.85, y: 1.5 }), P(cyl(0.14, 0.14, 0.5, 6), 0, { x: -0.45, y: 1.5, rz: Math.PI / 2 }),
        P(cyl(0.13, 0.13, 0.6, 6), 0, { x: -0.7, y: 1.8 })]), mats: [M.cactus], col: 0.42, top: 2.4 },
      rockD: { geo: merged([P(dodec(1), 0, { y: 0.3, sx: 1.3, sy: 0.75, sz: 1.0 })]), mats: [M.sandstone], col: 1.0, top: 1.0 },
      spire: { geo: merged([P(cyl(0.9, 1.5, 6, 6), 0, { y: 3 }), P(cyl(1.4, 0.9, 0.9, 6), 0, { y: 6.4 })]), mats: [M.sandstone], col: 1.3, top: 6.85 },
      pine: { geo: merged([P(cyl(0.14, 0.22, 1.6, 5), 0, { y: 0.8 }), P(cone(1.6, 2.2, 7), 1, { y: 2.2 }), P(cone(1.25, 2.0, 7), 1, { y: 3.3 }),
        P(cone(0.85, 1.7, 7), 1, { y: 4.3 }), P(cone(0.5, 0.7, 7), 2, { y: 5.0 })]), mats: [M.bark, M.needles, M.snowcap], col: 0.35, top: 9, noCam: true },
      ice: { geo: merged([P(octa(0.5), 0, { y: 0.7, sx: 0.7, sy: 2.2, sz: 0.7 }), P(octa(0.35), 0, { x: 0.5, y: 0.45, sy: 2, rz: -0.4 }),
        P(octa(0.3), 0, { x: -0.4, z: 0.3, y: 0.4, sy: 2, rz: 0.5 })]), mats: [M.ice], col: 0.5, top: 1.5 },
      rockS: { geo: merged([P(dodec(1), 0, { y: 0.3, sx: 1.2, sy: 0.8, sz: 1.1 })]), mats: [M.rockSnow], col: 0.9, top: 1.05 },
      tuft: { geo: tuftGeo, mats: [M.tuft], col: 0, cut: true },
      flower: { geo: tuftGeo, mats: [M.flower], col: 0, cut: true },
      dry: { geo: tuftGeo, mats: [M.dry], col: 0, cut: true },
    };
    this.plantDefs = defs;   // (annex.js plants its own pines and trees from these)
    const L = {}, FACED = new Set(['rockD', 'rockS', 'spire', 'ice']), PLANTS = new Set(['tree', 'pine', 'cactus', 'bush']);   // a charging Barkback knocks these down
    for (const k in defs) L[k] = [];
    const nScatter = Math.round(9500 * ((ISLAND_R + 15) / 230) ** 2);
    for (let i = 0; i < nScatter; i++) {
      const a = R() * Math.PI * 2, rr = Math.sqrt(R()) * (ISLAND_R + 15);
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      if (rr < 13) continue;
      const h = this.terrain(x, z);
      if (h < 1.0 || this.reserved(x, z)) continue;
      const { w, hub } = this.weights(x, z);
      const o = { x, y: h - 0.05, z, ry: R() * Math.PI * 2, s: 0.8 + R() * 0.6 };
      const q = R();
      if (hub > 0.55) {
        if (q < 0.45) L.tuft.push(o); else if (q < 0.56) L.flower.push(o); else if (q < 0.59 && rr > 30) L.tree.push(o); else if (q < 0.64 && rr > 19) L.bush.push(o);
        continue;
      }
      const slope = (Math.abs(this.terrain(x + 1.5, z) - this.terrain(x - 1.5, z)) + Math.abs(this.terrain(x, z + 1.5) - this.terrain(x, z - 1.5))) / 3;
      const steep = slope > 0.7;
      const ord = [0, 1, 2].sort((p, r2) => w[r2] - w[p]), k = ord[0];
      const belt = w[k] < 0.78 ? [k, ord[1]].sort().join('') : '';
      const put = (key) => { if (!steep || key.startsWith('rock') || key === 'ice' || key === 'dry' || key === 'tuft') L[key].push(o); };
      if (belt === '02') {   // taiga: forest meeting the snow
        if (q < 0.2) put('pine'); else if (q < 0.27) put('tree'); else if (q < 0.33) put('rockS'); else if (q < 0.6) put('tuft');
      } else if (belt === '01') {   // savanna: scattered trees in dry grass
        if (q < 0.045) put('tree'); else if (q < 0.17) put('bush'); else if (q < 0.5) put('dry'); else if (q < 0.6) put('tuft');
      } else if (belt === '12') {   // badlands: rock and dry scrub
        if (q < 0.1) put('rockD'); else if (q < 0.16) put('rockS'); else if (q < 0.42) put('dry');
      } else if (k === 0) {   // woods and clearings; reeds and bushes along the river
        const woods = this.noise.fbm(x * 0.018 + 3, z * 0.018 - 8, 2) > -0.12;
        const bank = this.river && this.riverAt(x, z).d < 12;
        if (bank) { if (q < 0.05) put('tree'); else if (q < 0.3) put('bush'); else if (q < 0.75) put('tuft'); }
        else if (woods) { if (q < 0.38) put('tree'); else if (q < 0.56) put('bush'); else if (q < 0.61) put('shroom'); else put('tuft'); }
        else { if (q < 0.04) put('tree'); else if (q < 0.12) put('bush'); else if (q < 0.3) put('flower'); else if (q < 0.64) put('tuft'); }
      } else if (k === 1) {
        if (this.mesaAt(x, z) > 4) { if (q < 0.08) put('rockD'); else if (q < 0.25) put('dry'); }
        else if (q < 0.08) put('cactus'); else if (q < 0.16) put('rockD'); else if (q < 0.19) put('spire'); else if (q < 0.46) put('dry');
      } else {   // pines below the snow line, bare rock and ice above
        if (h < 15) { if (q < 0.32) put('pine'); else if (q < 0.38) put('rockS'); else if (q < 0.43) put('ice'); }
        else if (h < 26) { if (q < 0.08) put('pine'); else if (q < 0.2) put('rockS'); else if (q < 0.26) put('ice'); }
        else if (q < 0.08) put('rockS'); else if (q < 0.16) put('ice');
      }
    }
    // grass grows in clumps where it makes sense: round the trunks, under the bushes, about the flowers (which come in
    // little patches); far fewer loose tufts dotted about on their own
    L.tuft = L.tuft.filter(() => R() < 0.4);
    const sprout = (src, n, r0, r1, key = 'tuft') => {
      for (const c of src.slice()) for (let k = 0; k < n; k++) {
        const a = R() * Math.PI * 2, d = r0 + R() * (r1 - r0), x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d;
        const h = this.terrain(x, z);
        if (h < 1.0 || this.reserved(x, z) || Math.hypot(x, z) < 13 || Math.abs(h - c.y) > 0.8) continue;
        L[key].push({ x, y: h - 0.05, z, ry: R() * Math.PI * 2, s: 0.65 + R() * 0.55 });
      }
    };
    sprout(L.flower, 2, 0.3, 1.1, 'flower');
    sprout(L.tree, 5, 0.9, 2.3); sprout(L.pine, 3, 0.9, 2.0); sprout(L.bush, 4, 0.5, 1.5); sprout(L.flower, 3, 0.25, 1.0);
    const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p = new THREE.Vector3();
    this.cuttable = [];
    for (const key in defs) {
      const list = L[key], def = defs[key];
      if (!list.length) continue;
      const im = new THREE.InstancedMesh(def.geo, def.mats, list.length);
      list.forEach((o, i) => {
        qt.setFromEuler(e.set(0, o.ry, 0));
        m4.compose(p.set(o.x, o.y, o.z), qt, sc.setScalar(o.s));
        im.setMatrixAt(i, m4);
        if (def.col) this.addCyl(o.x, o.z, def.col * o.s, o.y - 1, o.y + def.top * o.s, { noCam: !!def.noCam, kind: key, im, idx: i, o, ...(PLANTS.has(key) ? { plant: key } : {}), ...(FACED.has(key) ? { mk: () => bakeGeo(def.geo, new THREE.Matrix4().compose(new THREE.Vector3(o.x, o.y, o.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, o.ry, 0)), new THREE.Vector3(o.s, o.s, o.s))) } : {}) });
      });
      im.frustumCulled = false;
      this.group.add(im);
      if (def.cut) this.cuttable.push({ im, list, key });
    }
    this.counts = Object.fromEntries(Object.entries(L).map(([k, v]) => [k, v.length]));
  }

  // plants from the scatter's kinds, somewhere else (annex.js): one instanced mesh under parent. With solid false the
  // trunks' solids come back as a list to add later (land still rising)
  addPlants(key, list, parent = this.group, solid = true) {
    const def = this.plantDefs[key], later = [];
    if (!def || !list.length) return later;
    const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p = new THREE.Vector3();
    const im = new THREE.InstancedMesh(def.geo, def.mats, list.length);
    list.forEach((o, i) => {
      qt.setFromEuler(e.set(0, o.ry, 0));
      m4.compose(p.set(o.x, o.y, o.z), qt, sc.setScalar(o.s));
      im.setMatrixAt(i, m4);
      if (def.col) { const a = [o.x, o.z, def.col * o.s, o.y - 1, o.y + def.top * o.s, { noCam: !!def.noCam, kind: key, im, idx: i, o }]; if (solid) this.addCyl(...a); else later.push(a); }
    });
    im.frustumCulled = false;
    parent.add(im);
    return later;
  }

  // a sword swing meets the scenery in front: bushes and cacti come apart; trees, rocks and ice only shed a little
  // (the sword from the stone fells trees). done: one set per swing, so each thing is struck once.
  // Returns [{ kind, p, cut, fell, s }]
  strike(pos, facing, reach, legend, done, bash = false) {   // (bash: a shield bash, which shatters crystals)
    const fx = Math.sin(facing), fz = Math.cos(facing), out = [], R = reach + 2;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let gx = Math.floor((pos.x - R) / 8); gx <= Math.floor((pos.x + R) / 8); gx++) for (let gz = Math.floor((pos.z - R) / 8); gz <= Math.floor((pos.z + R) / 8); gz++) {
      for (const so of this.grid.get(gx * 4096 + gz) || []) {
        if (!so.kind || so.off || done.has(so)) continue;
        const dx = so.x - pos.x, dz = so.z - pos.z, cd = Math.hypot(dx, dz), d = cd - so.r;
        if (d > reach || (cd > 0.3 && (dx * fx + dz * fz) / cd < -0.2)) continue;
        if (so.y1 < pos.y - 0.4 || so.y0 > pos.y + 2.2) continue;
        done.add(so);
        const p = new THREE.Vector3(so.x - (dx / (cd || 1)) * so.r, pos.y + 0.9, so.z - (dz / (cd || 1)) * so.r);
        if (so.kind === 'bush') {
          so.off = true;
          so.im.setMatrixAt(so.idx, zero);
          so.im.instanceMatrix.needsUpdate = true;
          out.push({ kind: so.kind, p: new THREE.Vector3(so.x, so.o.y + 0.5 * so.o.s, so.z), cut: true, s: so });
        } else if (so.kind === 'cactus') {
          const res = this.damage(so, dx, dz, legend ? 2 : 1);
          out.push({ kind: so.kind, p, cut: res === 'gone', piece: true, s: so });
        } else if (so.kind === 'pot') {
          so.off = true; so.m.visible = false; so.offT = 0;
          out.push({ kind: 'pot', p: new THREE.Vector3(so.x, so.y0 + 0.2, so.z), s: so });
        } else if (so.kind === 'ice' && bash) {
          this.shatterIce(so, new THREE.Vector3(so.x, pos.y + 0.6, so.z));
          out.push({ kind: 'ice', p: new THREE.Vector3(so.x, pos.y + 0.6, so.z), res: 'gone', s: so });
        } else if ((so.kind === 'tree' || so.kind === 'pine') && legend) {
          this.fell(so, dx, dz);
          out.push({ kind: so.kind, p, fell: true, s: so });
        } else out.push({ kind: so.kind, p, s: so });
      }
    }
    return out;
  }

  cutTufts(pos, facing) {
    const fx = Math.sin(facing), fz = Math.cos(facing), out = [];
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const { im, list, key } of this.cuttable) {
      let hit = false;
      list.forEach((o, i) => {
        if (o.cut) return;
        const dx = o.x - pos.x, dz = o.z - pos.z, d = Math.hypot(dx, dz);
        if (d < 1.6 && (dx * fx + dz * fz) > -0.2 * d && Math.abs(o.y - pos.y) < 1.5) {
          o.cut = true; im.setMatrixAt(i, zero);
          const v = new THREE.Vector3(o.x, o.y + 0.25, o.z);
          v.kind = key;
          out.push(v); hit = true;
        }
      });
      if (hit) im.instanceMatrix.needsUpdate = true;
    }
    return out;
  }

  // a sigil: taken from its shrine, then set in its brazier at the stone (Elder Bram's magic); the seal opens with all three set
  collect(k) { this.take(k); this.place(k); }
  take(k) {
    const s = this.shrines[k];
    s.collected = true;
    s.sigil.visible = s.glow.visible = s.beam.visible = false;
  }
  place(k) {
    this.shrines[k].placed = true;
    this.braziers[k].flame.visible = this.braziers[k].glow.visible = true;
    if (this.shrines.every((x) => x.placed)) this.unlocked = true;
  }

  // the ruin pillar by a shrine, knocked down to a stub and a few chunks
  smashRuin(s, dx, dz) {
    if (s.broken) return;
    s.broken = true;
    s.solid.off = true;
    s.m.scale.y = 0.2;
    s.m.position.y = s.y + 0.05;
    const a0 = Math.atan2(dx, dz);
    for (let i = 0; i < 4; i++) {
      const a = a0 + (i - 1.5) * 0.5, r = 1.5 + i * 0.6, x = s.x + Math.sin(a) * r, z = s.z + Math.cos(a) * r;
      const c = this.mesh(dodec(0.3 + (i % 2) * 0.14), s.mat, x, this.terrain(x, z) + 0.12, z);
      c.rotation.set(i, i * 2, 0);
    }
  }

  // ---------------------------------------------------------------- things that come apart over several blows
  // A cactus loses a piece from the top with each cut; a rock (to the hammer) cracks smaller and smaller. Every
  // piece that comes off is a chunk (this.debris): it tumbles, settles, can be cut or smashed smaller again,
  // then shrinks away. Returns 'piece' or 'gone'.
  damage(so, dx, dz, dmg = 1) {
    if (so.off) return 'gone';
    const HP = { cactus: 3, rockD: 3, rockS: 3, spire: 5 }, max = HP[so.kind] || 1;
    if (so.hp === undefined) { so.hp = max; so.r0 = so.r; so.top0 = so.y1 - so.o.y; }
    if (!so.mesh) {   // swap the instance for a mesh of its own, to shape (a cactus: a trunk and two arms)
      so.im.setMatrixAt(so.idx, new THREE.Matrix4().makeScale(0, 0, 0));
      so.im.instanceMatrix.needsUpdate = true;
      if (so.kind === 'cactus') {
        const C = cactusParts();
        so.mesh = new THREE.Group();
        so.trunk = new THREE.Mesh(C.trunk, so.im.material);
        so.mesh.add(so.trunk);
        so.arms = C.arms.map((a) => { const m = new THREE.Mesh(a.geo, so.im.material); so.mesh.add(m); return { m, at: a.at, top: a.top }; });
        so.trunkH = C.h;
      } else so.mesh = new THREE.Mesh(so.im.geometry, so.im.material);
      so.mesh.position.set(so.o.x, so.o.y, so.o.z);
      so.mesh.rotation.y = so.o.ry;
      so.mesh.scale.setScalar(so.o.s);
      this.group.add(so.mesh);
    }
    so.hp = Math.max(0, so.hp - dmg);
    const f = so.hp / max, l = Math.hypot(dx, dz) || 1, ax = dx / l, az = dz / l;
    const rock = so.kind !== 'cactus', topY = so.y1;
    const n = so.hp <= 0 ? (rock ? 6 : 4) : (rock ? 3 : 2);
    for (let i = 0; i < n; i++) {
      const at = new THREE.Vector3(so.x + (Math.random() - 0.5) * so.r, topY - Math.random() * (so.y1 - so.o.y) * (so.hp <= 0 ? 0.9 : 0.35), so.z + (Math.random() - 0.5) * so.r);
      const v = new THREE.Vector3(ax * (2 + Math.random() * 2.5) + (Math.random() - 0.5) * 3, 2.5 + Math.random() * 3, az * (2 + Math.random() * 2.5) + (Math.random() - 0.5) * 3);
      this.chunk(rock ? so.kind : 'cactus', at, v, (rock ? 0.9 : 1) * (0.7 + Math.random() * 0.6) * Math.min(1.6, so.o.s * (so.kind === 'spire' ? 1.6 : 1)));
    }
    if (so.hp <= 0) {
      so.off = true;
      for (const a of so.arms || []) if (a.m) this.dropArm(so, a, ax, az);
      this.group.remove(so.mesh);
      return 'gone';
    }
    if (rock) { const k = 0.45 + 0.55 * f; so.mesh.scale.setScalar(so.o.s * k); so.r = so.r0 * k; so.y1 = so.o.y + so.top0 * k; so.tri = null; so.mk = () => bakeTris(so.mesh); }
    else {   // the trunk is cut lower; an arm joined above the cut has nothing holding it and falls
      so.trunkH = 2.4 * (f > 0.5 ? 0.73 : 0.4);
      so.trunk.scale.y = so.trunkH / 2.4;
      let top = so.trunkH;
      for (const a of so.arms) {
        if (!a.m) continue;
        if (a.at < so.trunkH - 0.05) top = Math.max(top, a.top);
        else this.dropArm(so, a, ax, az);
      }
      so.y1 = so.o.y + top * so.o.s;
    }
    return 'piece';
  }

  // a cactus arm with nothing holding it up: it comes off whole and falls (centred on itself so it lands right)
  dropArm(so, a, ax, az) {
    so.mesh.updateMatrixWorld(true);
    const geo = a.m.geometry.clone();
    geo.computeBoundingBox();
    const ctr = geo.boundingBox.getCenter(new THREE.Vector3());
    geo.translate(-ctr.x, -ctr.y, -ctr.z);
    const piece = new THREE.Mesh(geo, a.m.material);
    a.m.matrixWorld.decompose(piece.position, piece.quaternion, piece.scale);
    piece.position.copy(ctr.applyMatrix4(a.m.matrixWorld));
    so.mesh.remove(a.m);
    a.m = null;
    this.loose(piece, 'cactus', so.o.s, new THREE.Vector3(ax * 1.2 + (Math.random() - 0.5), 1.2, az * 1.2 + (Math.random() - 0.5)));
  }

  // a piece of something that came off whole (a cactus arm): it falls, tumbles and lies like any chunk
  loose(m, kind, size, v) {
    this.debris ||= [];
    m.rotation.setFromQuaternion(m.quaternion);
    this.group.add(m);
    const c = { m, kind, size, v: v.clone(), w: new THREE.Vector3((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 3), rest: false, t: 0, whole: true };
    this.debris.push(c);
    if (this.debris.length > 90) { const old = this.debris.shift(); this.group.remove(old.m); }
    return c;
  }

  // a chunk: kind picks its shape and material; size ~1 is a fist-to-head sized piece
  chunk(kind, p, v, size = 1) {
    this.debris ||= [];
    this.chunkGeo ||= { cactus: cyl(0.15, 0.17, 0.5, 6), rockD: dodec(0.3), rockS: dodec(0.3), spire: dodec(0.3), ice: octa(0.22), log: cyl(0.17, 0.2, 0.9, 6) };
    const mat = { cactus: this.M.cactus, rockD: this.M.sandstone, rockS: this.M.rockSnow, spire: this.M.sandstone, ice: this.M.ice, log: this.M.bark }[kind];
    if (!mat) return null;
    const m = new THREE.Mesh(this.chunkGeo[kind], mat);
    m.position.copy(p);
    m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    m.scale.setScalar(size);
    this.group.add(m);
    const c = { m, kind, size, v: v.clone(), w: new THREE.Vector3((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12), rest: false, t: 0 };
    this.debris.push(c);
    if (this.debris.length > 90) { const old = this.debris.shift(); this.group.remove(old.m); }
    return c;
  }

  // a blow lands on the chunks: in front (facing) within reach, or all round (facing null). Big ones split,
  // small ones pop. Returns [{ p, kind, split }]
  hitDebris(pos, facing, reach, power = 1) {
    const out = [];
    if (!this.debris) return out;
    const fx = facing == null ? 0 : Math.sin(facing), fz = facing == null ? 0 : Math.cos(facing);
    for (const c of [...this.debris]) {
      const dx = c.m.position.x - pos.x, dz = c.m.position.z - pos.z, d = Math.hypot(dx, dz);
      if (d > reach || Math.abs(c.m.position.y - pos.y) > 1.6) continue;
      if (facing != null && d > 0.3 && (dx * fx + dz * fz) / d < -0.1) continue;
      this.debris.splice(this.debris.indexOf(c), 1);
      this.group.remove(c.m);
      const split = c.size > 0.42;
      if (split) for (let i = 0; i < 2 + (power > 1 ? 1 : 0); i++) {
        const a = Math.random() * Math.PI * 2;
        this.chunk(c.kind, c.m.position.clone().add(new THREE.Vector3(0, 0.15, 0)), new THREE.Vector3(Math.cos(a) * 2.5 + (dx / (d || 1)) * 2, 3 + Math.random() * 2, Math.sin(a) * 2.5 + (dz / (d || 1)) * 2), c.size * 0.58);
      }
      out.push({ p: c.m.position.clone(), kind: c.kind, split });
    }
    return out;
  }

  updateDebris(dt) {
    if (!this.debris) return;
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const c = this.debris[i], m = c.m, p = m.position;
      if (!c.rest) {
        c.v.y -= 18 * dt;
        p.addScaledVector(c.v, dt);
        m.rotation.x += c.w.x * dt; m.rotation.y += c.w.y * dt; m.rotation.z += c.w.z * dt;
        const g = this.ground(p.x, p.z, p.y + 0.4) + 0.12 * c.size;
        if (p.y < g) {
          p.y = g;
          if (Math.abs(c.v.y) < 1.8 && Math.hypot(c.v.x, c.v.z) < 1.2) { c.rest = true; c.t = 0; }
          c.v.y = Math.abs(c.v.y) * 0.32; c.v.x *= 0.55; c.v.z *= 0.55; c.w.multiplyScalar(0.5);
        }
        if (p.y < -20) c.t = 99;
      } else {
        c.t += dt;
        // nothing under it any more (the cactus or rock it lay on was cut down or smashed): it drops again
        if (c.t < 9 && p.y > this.ground(p.x, p.z, p.y + 0.4) + 0.12 * c.size + 0.06) { c.rest = false; c.v.set((Math.random() - 0.5) * 0.6, 0, (Math.random() - 0.5) * 0.6); }
      }
      if (c.rest && c.t > 9) { const k = Math.max(0, 1 - (c.t - 9) / 1.5); m.scale.setScalar(c.size * k); p.y -= dt * 0.08; }   // lies a while (cut it smaller), then shrinks away
      if (c.t > 10.5) { this.group.remove(m); this.debris.splice(i, 1); }
    }
  }

  // the crystal at a point, if there is one standing (for a fire arrow that struck something)
  iceAt(p) {
    for (let gx = Math.floor((p.x - 3) / 8); gx <= Math.floor((p.x + 3) / 8); gx++) for (let gz = Math.floor((p.z - 3) / 8); gz <= Math.floor((p.z + 3) / 8); gz++) {
      for (const so of this.grid.get(gx * 4096 + gz) || []) {
        if (so.kind !== 'ice' || so.off) continue;
        if (Math.hypot(so.x - p.x, so.z - p.z) < so.r + 0.35 && p.y > so.y0 - 0.3 && p.y < so.y1 + 0.4) return so;
      }
    }
    return null;
  }

  // a crystal comes apart (the hammer's shock, a shield bash, a fire arrow): gone, in chunks
  shatterIce(so, at) {
    so.off = true;
    so.im.setMatrixAt(so.idx, new THREE.Matrix4().makeScale(0, 0, 0));
    so.im.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < 6; i++) this.chunk('ice', at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, Math.random() * 0.8, (Math.random() - 0.5) * 0.6)), new THREE.Vector3((Math.random() - 0.5) * 6, 3 + Math.random() * 3, (Math.random() - 0.5) * 6), 0.6 + Math.random() * 0.5);
  }

  // the Quake Hammer's shock: trees go over, rocks crack (a piece at a time), crystals shatter, bushes and cacti
  // come apart. Returns [{ kind, p, res }]
  pound(p, reach) {
    const out = [];
    this.poundN = (this.poundN || 0) + 1;   // (each thing is struck once per pound)
    for (let gx = Math.floor((p.x - reach - 2) / 8); gx <= Math.floor((p.x + reach + 2) / 8); gx++) for (let gz = Math.floor((p.z - reach - 2) / 8); gz <= Math.floor((p.z + reach + 2) / 8); gz++) {
      for (const so of this.grid.get(gx * 4096 + gz) || []) {
        if (!so.kind || so.off || so.poundT === this.poundN) continue;
        const dx = so.x - p.x, dz = so.z - p.z, d = Math.hypot(dx, dz) - so.r;
        if (d > reach || so.y1 < p.y - 0.5 || so.y0 > p.y + 2) continue;
        so.poundT = this.poundN;
        const at = new THREE.Vector3(so.x, p.y + 0.6, so.z);
        if (so.kind === 'tree' || so.kind === 'pine') { this.fell(so, dx, dz); out.push({ kind: so.kind, p: at, res: 'fell' }); }
        else if (so.kind === 'ice') {
          this.shatterIce(so, at);
          out.push({ kind: 'ice', p: at, res: 'gone' });
        } else if (so.kind === 'bush') {
          so.off = true;
          so.im.setMatrixAt(so.idx, new THREE.Matrix4().makeScale(0, 0, 0));
          so.im.instanceMatrix.needsUpdate = true;
          out.push({ kind: 'bush', p: new THREE.Vector3(so.x, so.o.y + 0.5 * so.o.s, so.z), res: 'gone' });
        } else if (so.kind === 'cactus' || so.kind.startsWith('rock') || so.kind === 'spire') out.push({ kind: so.kind, p: at, res: this.damage(so, dx, dz, so.kind === 'cactus' ? 3 : 1) });
        else if (so.kind === 'pot') { so.off = true; so.m.visible = false; so.offT = 0; out.push({ kind: 'pot', p: new THREE.Vector3(so.x, so.y0 + 0.2, so.z), s: so }); }
      }
    }
    return out;
  }

  // a charging beast knocks a tree flat: it tips away from the hit, lies a while, then sinks
  fell(s, dx, dz) {
    if (s.off) return;
    s.off = true;
    const { im, idx, o } = s;
    im.setMatrixAt(idx, new THREE.Matrix4().makeScale(0, 0, 0));
    im.instanceMatrix.needsUpdate = true;
    if (s.plant === 'bush') return;
    const g = new THREE.Group(), m = new THREE.Mesh(im.geometry, im.material);
    m.rotation.y = o.ry;
    m.scale.setScalar(o.s);
    g.add(m);
    g.position.set(o.x, o.y, o.z);
    this.group.add(g);
    const l = Math.hypot(dx, dz) || 1;
    this.fallers.push({ g, s: o.s, axis: new THREE.Vector3(dz / l, 0, -dx / l), t: 0, landed: false });
  }

  // a land's folk build a hamlet by its shrine once its beast is down: three houses rise out of the
  // ground (plants under them go), roofs tinted for the land. Returns the hamlet (houses, two folk spots).
  buildHamlet(k, instant = false) {
    this.hamlets ||= [];
    if (this.hamlets[k]) return this.hamlets[k];
    const s = this.shrines[k], M = this.M;
    let r = 1013904223 + k * 7919;
    const rand = () => ((r = (r * 1664525 + 1013904223) >>> 0) / 4294967296);
    const roof = M.roof.clone();
    roof.uniforms.uColor.value.set(BIOMES[k].color).lerp(new THREE.Color(0x8a4a2a), 0.45);
    const a0 = Math.atan2(-s.z, -s.x), geo = roofGeo(4.6, 3.8, 1.6, 2.0);
    const out = { k, houses: [], folk: [] };
    for (const da of [-0.95, 0, 0.95]) {
      let best = null;
      for (let t = 0; t < 14 && !best; t++) {
        const a = a0 + da + (rand() - 0.5) * 0.5, rr = 13 + rand() * 6;
        const x = s.x + Math.cos(a) * rr, z = s.z + Math.sin(a) * rr, y = this.terrain(x, z);
        if (y < 1.2) continue;
        const slope = Math.max(...[[2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5]].map(([dx, dz]) => Math.abs(this.terrain(x + dx, z + dz) - y)));
        if (slope > 1.3 && t < 12) continue;
        if (out.houses.some((h) => Math.hypot(h.x - x, h.z - z) < 7.5)) continue;
        best = { x, z, y: Math.min(y, ...[[2, 1.6], [-2, 1.6], [2, -1.6], [-2, -1.6]].map(([dx, dz]) => this.terrain(x + dx, z + dz))) };
      }
      if (!best) continue;
      const { x, z, y } = best, yaw = Math.atan2(s.x - x, s.z - z);
      // clear the plot
      const cell = this.grid;
      for (let gx = Math.floor((x - 5) / 8); gx <= Math.floor((x + 5) / 8); gx++) for (let gz = Math.floor((z - 5) / 8); gz <= Math.floor((z + 5) / 8); gz++) {
        for (const so of cell.get(gx * 4096 + gz) || []) if (so.plant && !so.off && Math.hypot(so.x - x, so.z - z) < 4.2) {
          so.off = true;
          so.im.setMatrixAt(so.idx, new THREE.Matrix4().makeScale(0, 0, 0));
          so.im.instanceMatrix.needsUpdate = true;
        }
      }
      const g = new THREE.Group();
      g.rotation.y = yaw;
      this.mesh(box(4, 3.4, 3.2), M.plaster, 0, 0.9, 0, g);
      this.mesh(geo, roof, 0, 2.6, 0, g);
      this.mesh(box(0.8, 1.4, 0.06), M.wood, 0.6, 0.7, 1.61, g);
      this.mesh(box(0.6, 0.5, 0.06), M.dark, -0.9, 1.5, 1.61, g);
      // the same stack of crates as the village houses: solid, up onto the roof
      for (const [cx, cy, cz] of HAM_CRATES) this.mesh(box(0.9, 0.9, 0.9), M.wood, cx, cy, cz, g);
      g.position.set(x, y - (instant ? 0 : 4.6), z);
      this.group.add(g);
      out.houses.push({ g, x, z, y, yaw, t: instant ? 99 : -out.houses.length * 1.1, solid: null });
    }
    for (const sd of [-1, 1]) {   // the two folk stand between the houses and the shrine
      const a = a0 + sd * 0.45, rr = 8.5, x = s.x + Math.cos(a) * rr, z = s.z + Math.sin(a) * rr;
      out.folk.push(new THREE.Vector3(x, this.ground(x, z), z));
    }
    this.hamlets[k] = out;
    if (instant) for (const h of out.houses) this.settleHouse(h);
    return out;
  }

  settleHouse(h) {
    h.g.position.y = h.y;
    if (h.solid) return;
    h.solid = this.addRoof(h.x, h.z, 2.3, 1.9, h.yaw, h.y - 1, h.y + 2.6, h.y + 4.2);
    const c = Math.cos(h.yaw), sn = Math.sin(h.yaw);
    for (const [cx, cy, cz] of HAM_CRATES) this.addBox(h.x + cx * c + cz * sn, h.z - cx * sn + cz * c, 0.45, 0.45, h.yaw, h.y + cy - 0.45, h.y + cy + 0.45, { mat: 'wood' });
    this.perches.push(new THREE.Vector3(h.x, h.y + 4.2, h.z));
  }

  // a clay pot like the treehouse's, anywhere (the keep, the sky base, Gharn's hall, the Sunscar shrine): smash it for
  // its loot ('heart', 'magic', 'blue' gems; none: the treehouse's luck)
  addPot(x, y, z, sc = 1, loot = null, parent = this.group) {
    this.potMat ||= ps1Mat({ map: this.T.wood, color: 0xc0784a });
    this.potGeo ||= new THREE.LatheGeometry([[0.01, 0], [0.17, 0.03], [0.22, 0.16], [0.19, 0.3], [0.1, 0.36], [0.12, 0.42], [0.01, 0.42]].map(([r, h]) => new THREE.Vector2(r, h)), 7);
    const m = new THREE.Mesh(this.potGeo, this.potMat);
    m.scale.setScalar(sc); m.position.set(x, y, z); m.rotation.y = x * 1.7;
    parent.add(m);
    const so = this.addCyl(x, z, 0.2 * sc, y, y + 0.42 * sc, { kind: 'pot', m, noCam: true, loot });
    (this.pots ||= []).push(so);
    return so;
  }

  // a pot at a point (a chain's claw, an arrow), or the pots within r of one (a roll)
  potAt(p) { return (this.pots || []).find((s) => !s.off && Math.hypot(s.x - p.x, s.z - p.z) < s.r + 0.15 && p.y > s.y0 - 0.1 && p.y < s.y1 + 0.15) || null; }
  potsNear(p, r) { return (this.pots || []).filter((s) => !s.off && Math.hypot(s.x - p.x, s.z - p.z) < s.r + r && p.y > s.y0 - 1 && p.y < s.y1 + 0.5); }

  // smashed pots come back once you've been away a while
  updatePots(dt, pos) {
    for (const so of this.pots || []) if (so.off && (so.offT += dt) > 40 && Math.hypot(pos.x - so.x, pos.z - so.z) > 30) { so.off = false; so.m.visible = true; }
  }

  takeSword() {
    this.swordStone.visible = false;
  }

  update(dt, t) {
    this.updateDebris(dt);
    for (let i = this.fallers.length - 1; i >= 0; i--) {
      const f = this.fallers[i];
      f.t += dt;
      const k = Math.min(1, f.t / 0.85);
      f.g.quaternion.setFromAxisAngle(f.axis, k * k * (Math.PI / 2 - 0.12));
      if (k >= 1 && !f.landed) {
        f.landed = true;
        this.onFall?.(f.g.position.clone().add(new THREE.Vector3(-f.axis.z, 0.3, f.axis.x).multiplyScalar(3 * f.s)));
      }
      if (f.t > 4) f.g.position.y -= dt * 0.9;
      if (f.t > 6.5) { this.group.remove(f.g); this.fallers.splice(i, 1); }
    }
    for (const s of this.shrines) if (!s.collected) {
      s.sigil.rotation.y += dt * 1.6;
      s.sigil.position.y = s.glow.position.y = 2.3 + Math.sin(t * 2 + s.k) * 0.15;
    }
    this.braziers.forEach((b, k) => { if (b.flame.visible) b.flame.scale.set(1, 1.5 + Math.sin(t * 13 + k * 2) * 0.25, 1); });
    if (this.unlocked && this.barrier.visible) {
      this.barrierMat.uniforms.uOpacity.value -= dt * 0.35;
      if (this.barrierMat.uniforms.uOpacity.value <= 0) this.barrier.visible = false;
    }
    if (this.swordBeam.visible) this.swordBeam.material.uniforms.uOpacity.value = 0.55 + Math.sin(t * 5) * 0.15;
    for (const hm of this.hamlets || []) for (const h of hm?.houses || []) {
      if (h.t >= 99) continue;
      h.t += dt;
      if (h.t < 0) continue;
      const k = Math.min(1, h.t / 2.6), e = k * k * (3 - 2 * k);
      h.g.position.y = h.y - 4.6 * (1 - e);
      h.g.position.x = h.x + (k < 1 ? Math.sin(t * 40) * 0.04 : 0);
      if (Math.random() < dt * 12 && k < 1) this.onRise?.(new THREE.Vector3(h.x + (Math.random() - 0.5) * 4, h.y, h.z + (Math.random() - 0.5) * 4), h);
      if (k >= 1) { h.t = 99; h.g.position.x = h.x; this.settleHouse(h); this.onRisen?.(h); }
    }
  }
}
