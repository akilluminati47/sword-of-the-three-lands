// Seeded island: a hub village with the sealed sword, three biome sectors,
// one shrine (sigil) per biome, paths, props, colliders and walkable platforms.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32, makeNoise } from './noise.js';
import { ps1Mat } from './ps1.js';

export const N = 128, CELL = 4, HALF = (N * CELL) / 2;
const W1 = N + 1;
export const ISLAND_R = 215, HUB_R = 42, HUB_H = 3;

export const BIOMES = [
  { key: 'forest', name: 'MOSSGROVE', sigil: 'LEAF SIGIL', color: 0x7dff5a,
    fog: [0.55, 0.68, 0.55], zen: [0.32, 0.52, 0.42], near: 18, far: 95, sun: [0.95, 0.95, 0.8], amb: [0.36, 0.46, 0.36] },
  { key: 'desert', name: 'SUNSCAR DUNES', sigil: 'SUN SIGIL', color: 0xffa83a,
    fog: [0.94, 0.8, 0.58], zen: [0.45, 0.62, 0.88], near: 40, far: 170, sun: [1.12, 0.98, 0.78], amb: [0.55, 0.48, 0.4] },
  { key: 'snow', name: 'FROSTREACH', sigil: 'FROST SIGIL', color: 0x9feaff,
    fog: [0.86, 0.9, 0.96], zen: [0.55, 0.66, 0.85], near: 14, far: 85, sun: [0.92, 0.96, 1.05], amb: [0.55, 0.58, 0.66] },
];
export const HUB = { name: 'HOLLOWMERE', fog: [0.8, 0.84, 0.86], zen: [0.4, 0.58, 0.86], near: 40, far: 170,
  sun: [1.0, 0.95, 0.85], amb: [0.45, 0.48, 0.55] };

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const angDiff = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return Math.abs(d); };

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

function roofGeo(w, d, h) {
  const hw = w / 2, hd = d / 2;
  const q = (a, b, c, e) => [...a, ...b, ...c, ...a, ...c, ...e];
  const pos = [
    ...q([-hw, 0, hd], [hw, 0, hd], [hw, h, 0], [-hw, h, 0]),
    ...q([hw, 0, -hd], [-hw, 0, -hd], [-hw, h, 0], [hw, h, 0]),
    hw, 0, hd, hw, 0, -hd, hw, h, 0,
    -hw, 0, -hd, -hw, 0, hd, -hw, h, 0,
  ];
  const s = w / 3;
  const uq = [0, 0, s, 0, s, 1, 0, 0, s, 1, 0, 1];
  const uv = [...uq, ...uq, 0, 0, 1, 0, 0.5, 0.6, 0, 0, 1, 0, 0.5, 0.6];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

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
    this.makeMaterials();
    this.placeShrines();
    this.H = new Float32Array(W1 * W1);
    for (let j = 0; j < W1; j++) for (let i = 0; i < W1; i++) this.H[j * W1 + i] = this.heightRaw(-HALF + i * CELL, -HALF + j * CELL);
    this.makePaths();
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
      plaster: t(T.plaster), roof: t(T.roof), wood: t(T.wood), stone: t(T.stone), tiles: t(T.tiles, { affine: 0.4 }),
      dark: ps1Mat({ color: 0x15100c }), gold: ps1Mat({ color: 0xe0a83a }), blade: ps1Mat({ color: 0xdfe6f0 }),
      grip: ps1Mat({ color: 0x8c1d12 }), gem: ps1Mat({ color: 0xff3a24, emissive: true }),
    };
  }

  // ---------------------------------------------------------------- terrain
  weights(x, z) {
    const warp = this.noise.fbm(x * 0.006 + 11.3, z * 0.006 - 7.1, 3) * 0.7;
    const th = Math.atan2(z, x) + warp;
    const w = [0, 0, 0];
    let s = 0;
    for (let k = 0; k < 3; k++) { w[k] = Math.max(0, Math.cos(angDiff(th, this.centers[k]))) ** 6; s += w[k]; }
    for (let k = 0; k < 3; k++) w[k] /= s || 1;
    const r = Math.hypot(x, z);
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
    const hF = 3.5 + n.fbm(x * 0.022 + 5, z * 0.022 + 5, 4) * 6;
    const dune = Math.abs(Math.sin((x * 0.7 + z * 0.7) * 0.07 + n.fbm(x * 0.01, z * 0.01, 2) * 4));
    const hD = 2.5 + dune * 3.5 + n.fbm(x * 0.013 - 9, z * 0.013, 3) * 3;
    const ridge = n.ridged(x * 0.011 + 3, z * 0.011 - 4, 4);
    const hS = 4 + ridge ** 2.4 * 36 * smooth(HUB_R + 10, HUB_R + 90, r) + n.fbm(x * 0.05, z * 0.05, 2) * 1.5;
    let h = w[0] * hF + w[1] * hD + w[2] * hS;
    h = lerp(h, HUB_H + n.fbm(x * 0.03, z * 0.03, 2) * 0.6 * smooth(12, 30, r), hub);
    const coast = ISLAND_R + n.fbm(x * 0.012 + 40, z * 0.012, 3) * 22;
    h = lerp(-9, h, smooth(coast + 12, coast - 38, r));
    for (const p of this.pads) h = lerp(h, p.h, smooth(p.r + 10, p.r + 1, Math.hypot(x - p.x, z - p.z)));
    return h;
  }

  terrain(x, z) {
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
      if (s.off || !this.inside(s, x, z, 0)) continue;
      const t = this.topAt(s, x, z);
      if (t > g && t <= refY + 0.62) { g = t; hit = s; }
    }
    return { g, s: hit };
  }

  normalAt(x, z, s) {
    if (s) {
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
        const a = this.centers[k] + (this.R() - 0.5) * 0.7, rad = 125 + this.R() * 45;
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
      for (let i = 0; i <= 24; i++) {
        const t = i / 24, off = this.noise.n2(t * 2.5, k * 9.1) * 18 * Math.sin(Math.PI * t);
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
  }

  // ---------------------------------------------------------------- solids (land on tops, walls below)
  // k 0 cylinder, k 1 box (yaw), k 2 house roof (box walls up to eave, sloped to the ridge)
  cellKey(x, z) { return Math.floor(x / 8) * 4096 + Math.floor(z / 8); }

  addSolid(s) {
    const br = (s.k === 0 ? s.r : Math.hypot(s.hx, s.hz)) + 1.2, g = 8;
    for (let gx = Math.floor((s.x - br) / g); gx <= Math.floor((s.x + br) / g); gx++)
      for (let gz = Math.floor((s.z - br) / g); gz <= Math.floor((s.z + br) / g); gz++) {
        const k = gx * 4096 + gz;
        if (!this.grid.has(k)) this.grid.set(k, []);
        this.grid.get(k).push(s);
      }
    return s;
  }

  addCyl(x, z, r, y0, y1, extra = {}) { return this.addSolid({ k: 0, x, z, r, y0, y1, ...extra }); }
  addBox(x, z, hx, hz, yaw, y0, y1, extra = {}) { return this.addSolid({ k: 1, x, z, hx, hz, c: Math.cos(yaw), s: Math.sin(yaw), y0, y1, ...extra }); }
  addRoof(x, z, hx, hz, yaw, y0, eave, ridge) { return this.addSolid({ k: 2, x, z, hx, hz, c: Math.cos(yaw), s: Math.sin(yaw), y0, eave, y1: ridge }); }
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
    if (!list) return false;
    let pushed = false;
    for (const s of list) {
      if (s.y0 > feetY + h || s.off) continue;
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

  pointSolid(p) {
    const list = this.grid.get(this.cellKey(p.x, p.z));
    if (list) for (const s of list) if (!s.off && p.y > s.y0 && p.y < this.topAt(s, p.x, p.z) && this.inside(s, p.x, p.z, 0)) return true;
    return false;
  }

  // first blocked fraction along a -> b (terrain or solids), for the camera
  rayBlock(a, b, steps = 18) {
    const p = new THREE.Vector3();
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      p.lerpVectors(a, b, t);
      if (p.y < this.terrain(p.x, p.z) + 0.25) return (i - 1) / steps;
      const list = this.grid.get(this.cellKey(p.x, p.z));
      if (list) for (const s of list) {
        if (s.off || s.noCam) continue;
        if (p.y > s.y0 && p.y < this.topAt(s, p.x, p.z) + 0.1 && this.inside(s, p.x, p.z, 0.2)) return (i - 1) / steps;
      }
    }
    return 1;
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
    const roof = roofGeo(4.6, 3.8, 1.6);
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
      for (const [cx, cy, cz] of crates) { const [wx, wz] = wp(cx, cz); this.addBox(wx, wz, 0.45, 0.45, yaw, y + cy - 0.45, y + cy + 0.45); }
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
    this.mesh(cyl(0.9, 1.25, H + 0.4, 7), M.bark, 0, H / 2 - 0.2, 0, g);
    for (let i = 0; i < 4; i++) { const rt = this.mesh(cone(0.5, 1.6, 5), M.bark, Math.sin(i * 1.6) * 1.1, 0.25, Math.cos(i * 1.6) * 1.1, g); rt.rotation.set(Math.cos(i * 1.6) * 1.1, 0, -Math.sin(i * 1.6) * 1.1); }
    this.mesh(cyl(3.4, 3.2, 0.3, 10), M.wood, 0, H - 0.15, 0, g);
    // hut: open front (toward the square), walls, window, roof
    this.mesh(box(3.4, 2.2, 0.15), M.wood, 0, H + 1.1, -1.8, g);
    for (const sx of [-1, 1]) this.mesh(box(0.15, 2.2, 2.6), M.wood, sx * 1.7, H + 1.1, -0.5, g);
    this.mesh(box(0.06, 0.6, 0.7), M.dark, 1.78, H + 1.3, -0.5, g);
    this.mesh(box(0.06, 0.6, 0.7), M.dark, -1.78, H + 1.3, -0.5, g);
    this.mesh(roofGeo(4.0, 3.2, 1.3), M.roof, 0, H + 2.2, -0.5, g);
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
    for (const [bx, bz] of [[-2.2, -2.2], [2.3, -2.0], [0, -2.9]]) {
      const b = this.mesh(cyl(0.16, 0.28, 4.6, 5), M.bark, bx * 0.8, H + 2.2, bz * 0.8, g);
      b.rotation.set(bz * -0.12, 0, bx * 0.12);
    }
    this.mesh(ico(2.7), M.leaves, 0, H + 5.0, -0.8, g);
    this.mesh(ico(2.0), M.leaves, 1.9, H + 4.3, -1.6, g);
    this.mesh(ico(1.9), M.leaves, -2.0, H + 4.5, -1.2, g);
    // colliders: trunk wall, deck floor, hut walls, roof, bed
    this.addCyl(tx, tz, 1.1, g0 - 1, g0 + H - 0.35);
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
    this.rewards = [];
    for (let k = 0; k < 3; k++) {
      let made = 0;
      for (let t = 0; t < 200 && made < 7; t++) {
        const a = this.centers[k] + (R() - 0.5) * 1.5, rr = 60 + R() * 130;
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
        for (const [sx, sz, g, h] of steps) {
          if (k === 0) {
            this.mesh(cyl(0.3, 0.42, h, 6), stem, sx, g + h / 2, sz);
            const c = this.mesh(cyl(1.3, 1.5, 0.45, 8), cap, sx, g + h + 0.1, sz);
            c.scale.y = 1;
            this.addCyl(sx, sz, 1.35, g + h - 0.2, g + h + 0.32, { bounce: true });
            this.addCyl(sx, sz, 0.38, g - 1, g + h - 0.2);
          } else {
            const hw = k === 1 ? 0.85 : 0.75;
            const b = this.mesh(box(hw * 2, h, hw * 2), k === 1 ? sand : ice, sx, g + h / 2, sz);
            b.rotation.y = dir;
            this.addBox(sx, sz, hw, hw, dir, g - 1, g + h);
          }
        }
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
      shroom: { geo: merged([P(cyl(0.07, 0.09, 0.35, 5), 0, { y: 0.17 }), P(cone(0.26, 0.2, 6), 1, { y: 0.42 })]), mats: [M.white, M.shroom], col: 0 },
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
    const L = {}, PLANTS = new Set(['tree', 'pine', 'cactus', 'bush']);   // a charging Barkback knocks these down
    for (const k in defs) L[k] = [];
    for (let i = 0; i < 9500; i++) {
      const a = R() * Math.PI * 2, rr = Math.sqrt(R()) * (ISLAND_R + 15);
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      if (rr < 13) continue;
      const h = this.terrain(x, z);
      if (h < 1.0 || this.reserved(x, z)) continue;
      const { w, hub } = this.weights(x, z);
      const o = { x, y: h - 0.05, z, ry: R() * Math.PI * 2, s: 0.8 + R() * 0.6 };
      const q = R();
      if (hub > 0.55) {
        if (q < 0.45) L.tuft.push(o); else if (q < 0.56) L.flower.push(o); else if (q < 0.59 && rr > 30) L.tree.push(o);
        continue;
      }
      const u = R();
      const k = u < w[0] ? 0 : u < w[0] + w[1] ? 1 : 2;
      if (k === 0) { if (q < 0.3) L.tree.push(o); else if (q < 0.42) L.bush.push(o); else if (q < 0.46) L.shroom.push(o); else L.tuft.push(o); }
      else if (k === 1) { if (q < 0.09) L.cactus.push(o); else if (q < 0.19) L.rockD.push(o); else if (q < 0.225) L.spire.push(o); else if (q < 0.5) L.dry.push(o); }
      else { if (q < 0.3) L.pine.push(o); else if (q < 0.38) L.rockS.push(o); else if (q < 0.44) L.ice.push(o); }
    }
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
        if (def.col) this.addCyl(o.x, o.z, def.col * o.s, o.y - 1, o.y + def.top * o.s, { noCam: !!def.noCam, ...(PLANTS.has(key) ? { plant: key, im, idx: i, o } : {}) });
      });
      im.frustumCulled = false;
      this.group.add(im);
      if (def.cut) this.cuttable.push({ im, list });
    }
    this.counts = Object.fromEntries(Object.entries(L).map(([k, v]) => [k, v.length]));
  }

  cutTufts(pos, facing) {
    const fx = Math.sin(facing), fz = Math.cos(facing), out = [];
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const { im, list } of this.cuttable) {
      let hit = false;
      list.forEach((o, i) => {
        if (o.cut) return;
        const dx = o.x - pos.x, dz = o.z - pos.z, d = Math.hypot(dx, dz);
        if (d < 1.6 && (dx * fx + dz * fz) > -0.2 * d) { o.cut = true; im.setMatrixAt(i, zero); out.push(new THREE.Vector3(o.x, o.y + 0.25, o.z)); hit = true; }
      });
      if (hit) im.instanceMatrix.needsUpdate = true;
    }
    return out;
  }

  collect(k) {
    const s = this.shrines[k];
    s.collected = true;
    s.sigil.visible = s.glow.visible = s.beam.visible = false;
    this.braziers[k].flame.visible = this.braziers[k].glow.visible = true;
    if (this.shrines.every((x) => x.collected)) this.unlocked = true;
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

  takeSword() {
    this.swordStone.visible = false;
    this.swordBeam.visible = true;
  }

  update(dt, t) {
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
  }
}
