// Tilda's Fish Grotto: under her hole in Hollowmere, a cave of fake snow round a frozen pond. Ice crystals stand on the
// ice; a hammer blow breaks one and three fish flop out. Carry fish (three at a time) to your corner and drop them
// there; the first corner with fifteen fish wins 200 gems. Three villagers with hammers play too: they grab fish from
// a burst and from anyone's corner (yours too). A hammer blow knocks the fish out of whoever carries them. All of it
// on ice: you keep sliding, and a swing carries you on. The cave floats far off the map at ICE_Y (see grotto.js).
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ps1Mat, tiledDisk } from './ps1.js';

export const ICE_Y = 1700, GOAL = 15, CARRY = 3, FEE = 100, PRIZE = 200;
const RCARRY = 2;   // (the rivals carry two at a time: your hands are bigger)
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const HALF = 24;          // the cave: a rounded square 48 m across (room to chase fish about)
const RC = 9;             // how round its corners are
export const POND = 14.8; // the frozen pond in the middle
const CORNER = 3.2;       // each player's pen
const CK = HALF - 4.6;    // the pens' centres, out in the four corners
const CRYSTALS = 10;      // crystals on the ice at once; a broken one grows back after a while
const CRYS = 1.5;         // the crystals' size, against the snow crystals out in Frostreach
const DOME_Y = 0.46;      // (the icy dome's height, of its width)
const PATCH = new THREE.Vector3(-2780, ICE_Y, -2400);   // Tilda's faux snowfield, its hole: off the map, only seen in her scenes
export const RIVALS = [
  { key: 'hugo', name: 'BIG HUGO', body: 'ollo', color: 0xd8503a, sp: 3.2, greed: 0.5, mean: 0.5 },
  { key: 'nell', name: 'NELL', body: 'tilda', color: 0x4aa8e8, sp: 3.35, greed: 0.3, mean: 0.25 },
  { key: 'pike', name: 'PIKE', body: 'kip', color: 0xe8c040, sp: 3.5, greed: 0.38, mean: 0.35 },
];
const HERO_COLOR = 0x5ad04a;
// the corners: yours by the way in (south-east), then round the cave
const PENS = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
// a model cut flat at height y0 (each triangle clipped, its attributes carried along): nothing hangs below the ice
function cutBelow(src, y0) {
  const geo = src.index ? src.toNonIndexed() : src, names = Object.keys(geo.attributes);
  const A = names.map((n) => geo.attributes[n]), out = names.map(() => []), py = names.indexOf('position');
  const vert = (i) => A.map((a) => Array.from(a.array.subarray(i * a.itemSize, (i + 1) * a.itemSize)));
  const mix = (u, v, t) => u.map((arr, k) => arr.map((x, c) => x + (v[k][c] - x) * t));
  const put = (v) => v.forEach((arr, k) => out[k].push(...arr));
  for (let i = 0; i < geo.attributes.position.count; i += 3) {
    const vs = [vert(i), vert(i + 1), vert(i + 2)], poly = [];
    for (let k = 0; k < 3; k++) {
      const a = vs[k], b = vs[(k + 1) % 3], ya = a[py][1], yb = b[py][1];
      if (ya >= y0) poly.push(a);
      if ((ya >= y0) !== (yb >= y0)) poly.push(mix(a, b, (y0 - ya) / (yb - ya)));
    }
    for (let k = 1; k + 1 < poly.length; k++) { put(poly[0]); put(poly[k]); put(poly[k + 1]); }
  }
  const g = new THREE.BufferGeometry();
  names.forEach((n, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(out[k], A[k].itemSize)));
  return g;
}
// the snow on the ice, painted once (the same every visit): smooth value noise, its octaves, a soft step
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const vnoise = (x, y) => {
  const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
  return a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv;
};
const fbm = (x, y) => vnoise(x, y) * 0.55 + vnoise(x * 2.1 + 5.2, y * 2.1 + 1.3) * 0.3 + vnoise(x * 4.3 + 9.1, y * 4.3 + 7.7) * 0.15;
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// how much snow lies at (x, z), the pond -1..1 across: built up along the bank, drifts, streaks brushed one way by
// the draught, a dusting of frost over the rest
function snowAt(x, z) {
  const r = Math.hypot(x, z);
  const bank = ss(0.84, 0.98, r + (fbm(x * 6, z * 6) - 0.5) * 0.14);
  const drift = ss(0.62, 0.74, fbm(x * 2.4 + 3, z * 2.4 + 7));
  const u = x * 0.85 + z * 0.52, v = -x * 0.52 + z * 0.85 + Math.sin(u * 3.2) * 0.08;
  const brush = ss(0.58, 0.76, fbm(u * 1.4 + 11, v * 10 + 2)) * 0.8;
  return Math.min(1, Math.max(bank, drift * 0.95, brush, 0.05 + fbm(x * 9, z * 9) * 0.12));
}
const snowCol = (h) => (h < 0.04 ? [0.8, 0.88, 0.98] : h > 0.985 ? [1, 1, 1] : [0.93 * (0.96 + h * 0.06), 0.96 * (0.96 + h * 0.06), 1]);
// a small nearest-filtered texture, fn(x, z, i, j) -> rgba with x and z -1..1 across it
function dataTex(w, h, fn) {
  const d = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const c = fn(((i + 0.5) / w) * 2 - 1, ((j + 0.5) / h) * 2 - 1, i, j), o = (j * w + i) * 4;
    for (let k = 0; k < 4; k++) d[o + k] = Math.max(0, Math.min(255, Math.round(c[k] * 255)));
  }
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat);
  t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
}
// a flat disc whose texture spans it once (uv from x and z): no stretching at the rim
function flatDisc(R, segs, rings) {
  const geo = new THREE.RingGeometry(0.01, R, segs, rings).rotateX(-Math.PI / 2), u = geo.attributes.uv, p = geo.attributes.position;
  for (let k = 0; k < u.count; k++) u.setXY(k, p.getX(k) / (2 * R) + 0.5, p.getZ(k) / (2 * R) + 0.5);
  return geo;
}

export class IceFish {
  constructor({ world, scene, fx, sfx, npcs, XT, T, hammer, gripRel }) {
    Object.assign(this, { world, scene, fx, sfx, npcs, XT, T, hammer, gripRel });
    this.C = V(-2400, ICE_Y, -2400);
    this.on = false; this.built = false;
    this.fish = []; this.crystals = []; this.flakes = null;
    this.hooks = {};
  }

  // ---------------------------------------------------------------- the cave
  inCave(x, z, m = 0) {   // inside the rounded square (m: a margin in from the walls)
    const h = HALF - m, r = RC - Math.min(m, RC - 0.5), ax = Math.abs(x) - (h - r), az = Math.abs(z) - (h - r);
    if (Math.abs(x) > h || Math.abs(z) > h) return false;
    return ax <= 0 || az <= 0 || Math.hypot(ax, az) <= r;
  }
  clampIn(p, m) {   // a local point pulled back inside (for the fish and the rivals)
    const h = HALF - m, r = Math.max(0.5, RC - m);
    p.x = Math.max(-h, Math.min(h, p.x)); p.z = Math.max(-h, Math.min(h, p.z));
    const ax = Math.abs(p.x) - (h - r), az = Math.abs(p.z) - (h - r);
    if (ax > 0 && az > 0) { const d = Math.hypot(ax, az); if (d > r) { p.x = Math.sign(p.x) * (h - r + ax * r / d); p.z = Math.sign(p.z) * (h - r + az * r / d); return true; } }
    return Math.abs(p.x) >= h || Math.abs(p.z) >= h;
  }
  pen(i) { const [sx, sz] = PENS[(i + (this.penOff || 0)) % 4];   // (penOff: in co-op each hero's pen is in their own corner)
    return this.C.clone().add(V(sx * CK, 0, sz * CK)); }
  local(p) { return V(p.x - this.C.x, 0, p.z - this.C.z); }

  build() {
    if (this.built) return;
    this.built = true;
    const W = this.world, C = this.C, Y = ICE_Y, T = this.T;
    const g = this.g = new THREE.Group();
    g.visible = false;
    this.scene.add(g);
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(C.x + x, Y + y, C.z + z); g.add(m); return m; };
    const M = {
      snow: ps1Mat({ map: T.snow, color: 0xf2f8ff }),
      bank: ps1Mat({ map: T.snowcap, color: 0xe8f2ff }),
      ice: ps1Mat({ map: T.ice, color: 0xd8f6ff, transparent: true, opacity: 0.45 }),
      sheen: ps1Mat({ map: T.water, color: 0x9fe8ff, transparent: true, additive: true, opacity: 0.12, scroll: new THREE.Vector2(0.02, 0.012), emissive: true }),
      deep: ps1Mat({ color: 0x0e3048, emissive: true }),
      // the world's sea (its texture, its drift), darker: the water under the ice
      water: ps1Mat({ map: T.water, color: 0x6aa8d0, scroll: new THREE.Vector2(0.03, 0.015), affine: 0, emissive: true }),
      wall: ps1Mat({ map: T.ice, color: 0xdcecfa, side: THREE.BackSide, emissive: true, fog: false }),
      rock: ps1Mat({ map: T.rock, color: 0xd8e4f0 }),
      // the snow crystals' look (world.js M.ice), clear enough to see the fish frozen inside
      crys: ps1Mat({ map: T.ice, emissive: true, transparent: true, opacity: 0.58, depthWrite: true }),
      icicle: ps1Mat({ color: 0xd8f6ff, emissive: true }),
      pole: ps1Mat({ map: T.wood, color: 0xa07850 }),
      shadowFish: ps1Mat({ color: 0x010509, emissive: true }),
      frozenFish: ps1Mat({ color: 0x06121c, emissive: true }),
    };
    this.M = M;
    // the floor: snow in small cells (no swimming), the pond's ice over dark water in the middle
    const fg = new THREE.PlaneGeometry(HALF * 2, HALF * 2, 44, 44).rotateX(-Math.PI / 2), uv = fg.attributes.uv, ps = fg.attributes.position;
    for (let k = 0; k < ps.count; k++) { const q = V(ps.getX(k), 0, ps.getZ(k)); this.clampIn(q, 0); ps.setXYZ(k, q.x, 0, q.z); uv.setXY(k, q.x / 2.4, q.z / 2.4); }
    // (no snow under the pond: the water sits in a basin below it, so no two layers share a height)
    { const R0 = POND - 0.25, ix = fg.index.array, keep = [], inside = [];
      for (let k = 0; k < ps.count; k++) {   // (a vertex inside the pond goes out onto its rim: a clean round edge)
        const x = ps.getX(k), z = ps.getZ(k), r = Math.hypot(x, z);
        inside[k] = r < R0;
        if (inside[k] && r > 1e-3) ps.setXYZ(k, (x / r) * R0, 0, (z / r) * R0);
      }
      for (let t = 0; t < ix.length; t += 3) if (!(inside[ix[t]] && inside[ix[t + 1]] && inside[ix[t + 2]])) keep.push(ix[t], ix[t + 1], ix[t + 2]);
      fg.setIndex(keep); }
    fg.computeVertexNormals();
    add(fg, M.snow, 0, 0, 0);
    W.addBox(C.x, C.z, HALF, HALF, 0, Y - 1, Y);
    // the layers, well apart: the water 0.6 down in a basin (the sea's own drifting texture), the fish swimming between
    // it and the ice, the ice (half clear: the water shows through it), and the sheen over it (drawn in that order)
    const wg = new THREE.CircleGeometry(POND - 0.2, 64).rotateX(-Math.PI / 2);
    { const u = wg.attributes.uv, p = wg.attributes.position; for (let k = 0; k < u.count; k++) u.setXY(k, p.getX(k) / 4, p.getZ(k) / 4); }
    add(wg, M.water, 0, -0.6, 0);
    add(new THREE.CylinderGeometry(POND - 0.22, POND - 0.22, 0.62, 64, 1, true), ps1Mat({ color: 0x0e3048, emissive: true, side: THREE.DoubleSide }), 0, -0.3, 0);
    const iceG = new THREE.RingGeometry(0.01, POND, 64, 12).rotateX(-Math.PI / 2);
    { const u = iceG.attributes.uv, p = iceG.attributes.position; for (let k = 0; k < u.count; k++) u.setXY(k, p.getX(k) / 3, p.getZ(k) / 3); }
    add(iceG, M.ice, 0, 0.04, 0).renderOrder = 1;
    add(iceG.clone(), M.sheen, 0, 0.14, 0).renderOrder = 2;
    // snow on the ice: built up along the bank, drifts, streaks brushed by the draught, frost over the rest (the water
    // shows between), and glints on it that come and go
    M.drift = ps1Mat({ map: dataTex(160, 160, (x, z, i, j) => [...snowCol(hash(i, j)), snowAt(x, z)]), color: 0xf2f8ff, transparent: true, affine: 0 });
    add(flatDisc(POND - 0.05, 64, 12), M.drift, 0, 0.08, 0).renderOrder = 1.5;
    this.glints = [0, 1, 2].map((k) => {
      const pts = [];
      for (let n = 0; n < 900 && pts.length < 70 * 3; n++) { const x = hash(n, k * 7 + 1) * 2 - 1, z = hash(k * 13 + 3, n + 0.5) * 2 - 1; if (Math.hypot(x, z) < 0.96 && snowAt(x, z) > 0.55) pts.push(C.x + x * POND, Y + 0.12, C.z + z * POND); }
      const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      const p = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xeaffff, size: 0.08, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      p.renderOrder = 2.5; g.add(p); return p;
    });
    // each crystal's snow: a drift round its foot, a few small mounds against it (three of them, one per crystal)
    M.skirt = ps1Mat({ map: dataTex(24, 24, (x, z, i, j) => [...snowCol(hash(i + 50, j)), 1 - ss(0.4, 0.95, Math.hypot(x, z) + (vnoise(x * 4 + 2, z * 4 + 5) - 0.5) * 0.4)]), color: 0xf2f8ff, transparent: true, affine: 0 });
    this.skirtGeo = flatDisc(1, 16, 3);
    this.moundGeo = [0, 1, 2].map((v) => cutBelow(mergeGeometries([0, 1, 2, 3, 4, 5].map((k) => {
      const a = k * 1.05 + v * 0.7 + hash(k, v) * 0.6, r = (0.42 + hash(v, k) * 0.35) * CRYS, s = (0.2 + hash(k + 9, v) * 0.16) * CRYS;
      return new THREE.DodecahedronGeometry(1, 0).scale(s * 1.3, s * 0.5, s).rotateY(-a).translate(Math.cos(a) * r, -s * 0.12, Math.sin(a) * r);
    })), 0));
    // a lip of packed snow round the pond
    for (let k = 0; k < 60; k++) { const a = (k / 60) * Math.PI * 2, b = add(new THREE.DodecahedronGeometry(0.42 + (k % 3) * 0.1, 0), M.bank, Math.cos(a) * (POND + 0.25), 0, Math.sin(a) * (POND + 0.25)); b.scale.set(1.4, 0.35, 1); b.rotation.y = -a; }
    // fish under the ice: dark shapes (the fish model) wandering about, tails going; a hammer blow scatters them
    this.under = [];
    for (let k = 0; k < 16; k++) {
      const f = this.XT.Fish.clone(); let tail = null;
      f.traverse((o) => { if (o.isMesh) o.material = M.shadowFish; if (o.name === 'Extra_FishTail') tail = o; });   // (solid, drawn first: the ice lies over them)
      { const s = 2.2 + (k % 3) * 0.5; f.scale.set(s, s * 0.35, s); } g.add(f);   // (flat shapes, seen from above)
      const a = k * 2.39, r = Math.sqrt((k + 0.5) / 16) * (POND - 2);
      this.under.push({ m: f, tail, x: Math.cos(a) * r, z: Math.sin(a) * r, h: rnd(0, 6.3), sp: rnd(0.7, 1.2), base: rnd(0.7, 1.2), to: null, t: rnd(0, 9), d: rnd(0.4, 0.52) });
    }
    // the walls: snowy boulders all round (they stop you and the camera), an icy dome over all of it, icicles
    const per = [];
    for (let k = 0; k < 120; k++) { const a = (k / 120) * Math.PI * 2, q = V(Math.cos(a) * HALF * 1.5, 0, Math.sin(a) * HALF * 1.5); this.clampIn(q, -0.9); per.push(q); }
    per.forEach((q, k) => {
      W.addCyl(C.x + q.x, C.z + q.z, 1.1, Y - 1, Y + 14);
      const b = add(new THREE.DodecahedronGeometry(1.2 + (k % 3) * 0.3, 0), k % 4 ? M.bank : M.rock, q.x, 0.2, q.z);
      b.rotation.set(k, k * 2, 0); b.scale.y = 0.9 + (k % 5) * 0.3;
    });
    const dome = new THREE.SphereGeometry(HALF * 1.45, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    { const u = dome.attributes.uv; for (let k = 0; k < u.count; k++) u.setXY(k, u.getX(k) * 10, u.getY(k) * 3); }
    const dm = add(dome, M.wall, 0, -0.3, 0); dm.scale.y = DOME_Y;
    for (let k = 0; k < 90; k++) {
      const a = k * 2.39, r = 4 + ((k * 7) % 23) * 0.9, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!this.inCave(x, z, 1)) continue;
      const top = Math.sqrt(Math.max(0, 1 - (r / (HALF * 1.45)) ** 2)) * HALF * 1.45 * DOME_Y - 0.3, len = 0.8 + (k % 4) * 0.5;
      const ic = add(new THREE.ConeGeometry(0.1 + (k % 3) * 0.05, len, 5), M.icicle, x, top - len / 2, z); ic.rotation.x = Math.PI;
    }
    // the four pens: a ring of snow (open toward the pond), a banner pole in each player's colour
    this.pens = [];
    const cols = [HERO_COLOR, ...RIVALS.map((r) => r.color)];
    PENS.forEach(([sx, sz], i) => {
      const cx = sx * CK, cz = sz * CK, inward = Math.atan2(-cx, -cz);
      const ring = add(new THREE.RingGeometry(CORNER - 0.25, CORNER, 24).rotateX(-Math.PI / 2), ps1Mat({ color: cols[i], emissive: true }), cx, 0.07, cz);
      for (let k = 0; k < 9; k++) {
        const a = inward + Math.PI * 0.42 + (k / 8) * Math.PI * 1.16;
        const b = add(new THREE.DodecahedronGeometry(0.36, 0), M.bank, cx + Math.sin(a) * (CORNER + 0.35), 0.05, cz + Math.cos(a) * (CORNER + 0.35)); b.scale.set(1.2, 0.55, 1.2);
      }
      const back = V(cx + Math.sin(inward + Math.PI) * (CORNER + 0.4), 0, cz + Math.cos(inward + Math.PI) * (CORNER + 0.4));
      add(new THREE.CylinderGeometry(0.06, 0.07, 3.2, 5), M.pole, back.x, 1.6, back.z);
      W.addCyl(C.x + back.x, C.z + back.z, 0.12, Y, Y + 3.2, { noCam: true });
      const flag = add(new THREE.PlaneGeometry(1.1, 0.7), ps1Mat({ color: cols[i], side: THREE.DoubleSide }), back.x, 2.75, back.z);
      flag.rotation.y = inward + Math.PI / 2; flag.translateX(0.56);
      this.pens.push({ i, c: this.C.clone().add(V(cx, 0, cz)), ring, flag, flag0: flag.rotation.y });
    });
    // falling snow: a slow drift over everything (Tilda's "snow": it's always snowing down here)
    const n = 760, pos = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) { pos[k * 3] = C.x + rnd(-HALF, HALF); pos[k * 3 + 1] = Y + rnd(0, 10); pos[k * 3 + 2] = C.z + rnd(-HALF, HALF); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.flakes = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.09, transparent: true, opacity: 0.85, depthWrite: false }));
    g.add(this.flakes);
    // where you land, where Tilda watches from
    this.entry = C.clone().add(V(0, 0, HALF - 1.6));
    this.host = C.clone().add(V(-1.6, 0, HALF - 1.5));
  }

  // ---------------------------------------------------------------- Tilda's snowfield (the way in and out)
  buildPatch() {
    if (this.pg) return;
    this.build();
    const W = this.world, P = PATCH, Y = ICE_Y, T = this.T, M = this.M;
    const g = this.pg = new THREE.Group(); g.visible = false; this.scene.add(g);
    const add = (geo, mat, x, y, z, parent = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(P.x + x, Y + y, P.z + z); parent.add(m); return m; };
    add(tiledDisk(60, 2.4, 48, 30), M.snow, 0, 0, 0);
    W.addCyl(P.x, P.z, 60, Y - 1, Y);
    // the hole: a ring of ice blocks, the dark water, an ice lid in six pieces over it
    this.ringBlocks = [];
    for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2, b = add(new THREE.BoxGeometry(0.5, 0.26 + (k % 3) * 0.08, 0.34), ps1Mat({ map: T.ice, color: 0xcff0ff }), Math.cos(a) * 1.35, 0.13, Math.sin(a) * 1.35); b.rotation.set(0, -a + (k % 2) * 0.3, (k % 3 - 1) * 0.15); }
    this.hole = add(new THREE.CircleGeometry(1.05, 16).rotateX(-Math.PI / 2), M.deep, 0, 0.04, 0);
    this.lid = [];
    for (let k = 0; k < 6; k++) {
      const w = add(new THREE.CircleGeometry(1.12, 3, (k / 6) * Math.PI * 2, Math.PI / 3).rotateX(-Math.PI / 2), ps1Mat({ map: T.ice, color: 0xdff6ff }), 0, 0.07, 0);
      w.userData.a = (k / 6 + 1 / 12) * Math.PI * 2; this.lid.push(w);
    }
    this.decor = new THREE.Group(); g.add(this.decor);
    const n = 380, pos = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) { pos[k * 3] = P.x + rnd(-22, 22); pos[k * 3 + 1] = Y + rnd(0, 12); pos[k * 3 + 2] = P.z + rnd(-22, 22); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.flakes2 = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.1, transparent: true, opacity: 0.9, depthWrite: false }));
    g.add(this.flakes2);
    this.PM = { bark: ps1Mat({ map: T.bark }), needles: ps1Mat({ map: T.needles }), cap: ps1Mat({ map: T.snowcap }), rock: ps1Mat({ map: T.rock, color: 0xdde4ee }) };
  }
  // a new look each time (somewhere you'd never find again): pines, rocks and drifts scattered round, hills beyond
  patchLayout() {
    const P = PATCH, Y = ICE_Y, M = this.M, PM = this.PM, d = this.decor;
    while (d.children.length) d.remove(d.children[0]);
    // (shapes made once, scaled per piece: a new look every visit, no new GPU buffers)
    const U = this.patchGeo ||= { trunk: new THREE.CylinderGeometry(0.14, 0.22, 1.6, 5), cones: [[1.6, 2.2], [1.25, 2.0], [0.85, 1.7]].map(([r, h]) => new THREE.ConeGeometry(r, h, 7)),
      cap: new THREE.ConeGeometry(0.55, 0.75, 7), rock: new THREE.DodecahedronGeometry(1, 0), hill: new THREE.SphereGeometry(1, 8, 5) };
    const add = (geo, mat, x, y, z, sc = 1) => { const m = new THREE.Mesh(geo, mat); m.position.set(P.x + x, Y + y, P.z + z); m.scale.setScalar(sc); d.add(m); return m; };
    const pine = (x, z, s) => {
      add(U.trunk, PM.bark, x, 0.8 * s, z, s);
      [2.2, 3.3, 4.3].forEach((y, i) => add(U.cones[i], PM.needles, x, y * s, z, s));
      add(U.cap, PM.cap, x, 5.0 * s, z, s);
    };
    const free = (x, z, r) => Math.hypot(x, z - 3) > r && Math.hypot(x, z) > r;   // (clear of the hole and where everyone stands)
    for (let k = 0; k < 46; k++) { const a = rnd(0, Math.PI * 2), r = rnd(9, 30), x = Math.cos(a) * r, z = Math.sin(a) * r; if (free(x, z, 8)) pine(x, z, rnd(0.8, 1.5)); }
    for (let k = 0; k < 18; k++) { const a = rnd(0, Math.PI * 2), r = rnd(6, 26), x = Math.cos(a) * r, z = Math.sin(a) * r; if (!free(x, z, 6)) continue; const b = add(U.rock, PM.rock, x, 0.2, z, rnd(0.5, 1.4)); b.rotation.set(rnd(0, 3), rnd(0, 3), 0); b.scale.y *= rnd(0.5, 0.9); }
    for (let k = 0; k < 22; k++) { const a = rnd(0, Math.PI * 2), r = rnd(5, 28), b = add(U.rock, M.bank, Math.cos(a) * r, -0.2, Math.sin(a) * r, rnd(0.8, 2.2)); b.scale.y *= rnd(0.25, 0.45); }
    for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2 + rnd(-0.1, 0.1), r = rnd(44, 54), b = add(U.hill, M.bank, Math.cos(a) * r, -3, Math.sin(a) * r, rnd(9, 16)); b.scale.y *= rnd(0.35, 0.6); }   // (snowy hills all round)
  }
  // the lid: k 0 shut, 1 burst open (its pieces flung out and sunk); the hole grows under it
  openHole(k) {
    if (!this.lid) return;
    const P = PATCH, Y = ICE_Y;
    this.hole.scale.setScalar(Math.max(0.01, Math.min(1, k * 1.4)));
    for (const w of this.lid) {
      const a = w.userData.a, u = Math.min(1, k), out = u * 2.4;
      w.position.set(P.x + Math.cos(a) * out, Y + 0.07 + Math.sin(u * Math.PI) * 0.8 - u * u * 0.25, P.z - Math.sin(a) * out);
      w.rotation.set(u * Math.cos(a) * 1.6, 0, u * Math.sin(a) * 1.6);
      w.visible = u < 0.98;
    }
  }
  patchAt(x, z) { return PATCH.clone().add(V(x, 0, z)); }
  showPatch(on) {
    this.buildPatch();
    this.pg.visible = on;
    if (on) { this.patchLayout(); this.openHole(0); }
  }
  updPatch(dt, t) {
    if (!this.pg?.visible) return;
    const fp = this.flakes2.geometry.attributes.position;
    for (let k = 0; k < fp.count; k++) { let y = fp.getY(k) - dt * 0.7; if (y < ICE_Y) y += 12; fp.setXYZ(k, fp.getX(k) + Math.sin(t * 0.6 + k) * dt * 0.2, y, fp.getZ(k)); }
    fp.needsUpdate = true;
  }

  // ---------------------------------------------------------------- the players
  makeFolk() {
    if (this.rivals) return;
    const P = this.npcs.pristine;
    this.rivals = RIVALS.map((r, k) => {
      const n = this.npcs.build({ key: 'ice' + r.key, name: r.name, h: 1.5, voice: 1, color: '#fff', idle: 'IdleRelaxed', noTalk: true }, V(0, -100, 0), SkeletonUtils.clone(P[r.body] || P.wren));
      if (!n) return null;
      n.puppet = true;
      this.npcs.list.push(n);
      // a hammer in the left hand, held the way the hero holds his
      const hand = n.bones.handL;
      if (hand && this.hammer) {
        const hg = new THREE.Group(); hg.matrixAutoUpdate = false; hg.matrix.copy(this.gripRel);
        const m = this.hammer.clone(true); m.scale.setScalar(0.5); m.rotation.y = Math.PI / 2; hg.add(m); hand.add(hg);
        m.traverse((o) => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map((x) => x.clone()) : o.material.clone(); });
      }
      return { n, def: r, i: k + 1, vel: V(0, 0, 0), carry: [], state: 'idle', t: 0, think: 0, stun: 0, swingT: -1, cool: rnd(2, 5), stealCool: rnd(6, 12), meanCool: rnd(4, 8), goal: null };
    }).filter(Boolean);
    // Tilda, down here to watch (a copy: the real one stays by her hole)
    const base = this.npcs.list.find((n) => n.f.key === 'tilda');
    this.tilda = this.npcs.build({ ...(base?.f || {}), key: 'tildaIce', name: 'TILDA', idle: 'IdleRelaxed', noTalk: true }, V(0, -100, 0), SkeletonUtils.clone(P.tilda));
    if (this.tilda) { this.tilda.puppet = true; this.npcs.list.push(this.tilda); }
  }
  play(n, clip, fade = 0.2) { this.npcs.play(n, clip, fade); }

  // ---------------------------------------------------------------- a match
  start(player) {
    this.build(); this.makeFolk();
    this.on = true; this.over = false; this.go = false;
    this.g.visible = true;
    for (const f of this.fish) this.scene.remove(f.m);
    for (const c of this.crystals) this.removeCrystal(c);
    this.fish = []; this.crystals = []; this.respawn = [];
    this.hero = { hero: true, i: 0, carry: [], pos: player.pos, knockCool: 0 };
    this.heroKnocks = 0;   // (Tilda's club rule: the hero may knock one rival a match; Oska's watching from up top)
    this.score = [0, 0, 0, 0];
    this.said = {}; this.leader = -1;
    this.T0 = 0;
    for (const r of this.rivals) {
      const p = this.pen(r.i); r.n.pos.copy(p); r.n.yaw = Math.atan2(this.C.x - p.x, this.C.z - p.z);
      r.vel.set(0, 0, 0); r.carry = []; r.state = 'idle'; r.stun = 0; r.rest = 0; r.swingT = -1; r.cool = rnd(0.2, 1.2); r.stealCool = rnd(10, 16); r.meanCool = rnd(6, 10); r.goal = null;
      r.n.root.visible = true; this.play(r.n, 'IdleRelaxed');
    }
    if (this.tilda) { this.tilda.pos.copy(this.host); this.tilda.yaw = Math.PI; this.tilda.root.visible = true; this.play(this.tilda, 'IdleRelaxed'); }
    for (let k = 0; k < CRYSTALS; k++) this.addCrystal();
  }
  stop() {
    this.on = false; this.go = false;
    if (this.g) this.g.visible = false;
    for (const f of this.fish) this.scene.remove(f.m);
    this.fish = [];
    for (const c of this.crystals) this.removeCrystal(c);
    this.crystals = [];
    for (const r of this.rivals || []) { r.n.pos.set(0, -100, 0); r.carry = []; }
    if (this.tilda) this.tilda.pos.set(0, -100, 0);
  }
  carriers() { return [this.hero, ...this.rivals]; }
  posOf(c) { return c.hero ? c.pos : c.n.pos; }
  nameOf(i) { const r = this.rivals?.find((x) => x.i === i); return i === 0 ? 'YOU' : r?.peer ? `HERO ${r.peer}` : RIVALS[i - 1].name; }

  // ---------------------------------------------------------------- crystals
  addCrystal() {
    const C = this.C;
    let at = null;
    for (let k = 0; k < 30 && !at; k++) {
      const a = rnd(0, Math.PI * 2), r = Math.sqrt(Math.random()) * (POND - 1.4), p = C.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r));
      if (this.crystals.some((c) => c.p.distanceTo(p) < 4)) continue;
      if (this.carriers().some((c) => Math.hypot(this.posOf(c).x - p.x, this.posOf(c).z - p.z) < 1.6)) continue;
      at = p;
    }
    if (!at) return null;
    const g = new THREE.Group();
    // the snow crystals' model (world.js plantDefs.ice, the ones fairies hide in), bigger
    this.crysGeo ||= cutBelow(this.world.plantDefs.ice.geo, 0.02);   // (out there their feet are in the ground; here the ice is clear)
    const s = new THREE.Mesh(this.crysGeo, this.M.crys);
    s.scale.setScalar(CRYS); s.renderOrder = 3;   // (after the ice and its sheen: they never wash over it)
    g.add(s);
    // the three fish frozen inside: dark shapes till the crystal breaks (then they flop out in their colours)
    for (const [y, tilt, yaw] of [[0.5, 0.15, 0.4], [0.82, -0.6, 2.3], [1.14, -1.0, 4.1]]) {
      const f = this.XT.Fish.clone(); f.traverse((o) => { if (o.isMesh) o.material = this.M.frozenFish; });
      f.scale.setScalar(1.3); f.position.y = y * CRYS; f.rotation.set(tilt, yaw, 0.3); g.add(f);
    }
    g.position.copy(at); g.position.y = ICE_Y + 0.05; g.scale.setScalar(0.01);
    g.rotation.y = rnd(0, 6.3);
    this.g.add(g);
    const snow = new THREE.Group(), sp = new THREE.Mesh(this.skirtGeo, this.M.skirt);
    sp.position.y = 0.04; sp.scale.setScalar(1.15 * CRYS); sp.renderOrder = 1.8; snow.add(sp);
    snow.add(new THREE.Mesh(this.moundGeo[(this.nCrys = (this.nCrys || 0) + 1) % 3], this.M.bank));
    snow.position.set(at.x, ICE_Y + 0.06, at.z); snow.rotation.y = g.rotation.y; snow.scale.setScalar(0.01);
    this.g.add(snow);
    const so = this.world.addCyl(at.x, at.z, 0.5 * CRYS, ICE_Y, ICE_Y + 1.8 * CRYS, { noCam: true });
    const c = { g, snow, p: at, so, grow: 0, hp: 2, wob: 0 };   // (your hammer breaks one in a blow; theirs take two)
    this.crystals.push(c);
    return c;
  }
  removeCrystal(c) { this.g?.remove(c.g); this.g?.remove(c.snow); if (c.so) { this.world.removeSolid(c.so); c.so = null; } }
  breakCrystal(c, by) {
    this.removeCrystal(c);
    this.crystals = this.crystals.filter((x) => x !== c);
    this.sfx('crystal', { rate: rnd(0.85, 1.1), vol: 1 });
    this.fx.sparks(c.p.clone().add(V(0, 0.8, 0)), 0xcff6ff, 22, 5);
    this.fx.dust?.(c.p.clone(), 10, 0xeaf6ff);
    for (let k = 0; k < 3; k++) {   // three fish fly out and come down flopping
      const a = rnd(0, Math.PI * 2), sp = rnd(1.6, 3.2);
      this.addFish(c.p.clone().add(V(0, 0.9, 0)), V(Math.cos(a) * sp, rnd(4.2, 5.8), Math.sin(a) * sp));
    }
    this.respawn.push(rnd(9, 14));   // (it grows back after a while)
    this.hooks.burst?.(c, by);
  }

  // ---------------------------------------------------------------- fish
  addFish(p, v) {
    const m = this.XT.Fish.clone(); m.scale.setScalar(1.35);
    let tail = null; m.traverse((o) => { if (o.name === 'Extra_FishTail') tail = o; });
    m.position.copy(p);
    this.scene.add(m);
    const f = { m, tail, pos: p.clone(), vel: v, state: 'air', owner: -1, carrier: null, hop: rnd(0.3, 0.8), spin: rnd(-8, 8), yaw: rnd(0, 6.3), t: rnd(0, 9) };
    this.fish.push(f);
    return f;
  }
  free(f) { return f.state === 'air' ? f.pos.y < ICE_Y + 0.9 : f.state === 'flop'; }
  take(c, f) {
    if (f.state === 'home' && f.owner >= 0) { this.score[f.owner]--; this.hooks.stolen?.(f.owner, c.i); }
    f.state = 'carried'; f.carrier = c; f.owner = -1;
    c.carry.push(f);
    this.sfx('fish', { rate: rnd(1.0, 1.25), vol: 0.7 });
  }
  drop(c, scatter = false) {
    const p = this.posOf(c);
    for (const f of c.carry) {
      const a = rnd(0, Math.PI * 2), sp = scatter ? rnd(2.2, 3.6) : rnd(0.4, 1.0);
      f.carrier = null; f.state = 'air'; f.pos.copy(p).add(V(0, 1.1, 0)); f.vel.set(Math.cos(a) * sp, scatter ? rnd(3.2, 4.4) : 1.6, Math.sin(a) * sp);
      if (!scatter) { f.state = 'home'; f.owner = c.i; this.score[c.i]++; f.pos.copy(this.pen(c.i)).add(V(rnd(-0.9, 0.9), 0.9, rnd(-0.9, 0.9))); }
    }
    c.carry = [];
    if (scatter && c.hero) c.noGrab = 1.4;   // (knocked loose: not caught again on the spot)
  }
  inPen(p, i) { const q = this.pen(i); return Math.hypot(p.x - q.x, p.z - q.z) < CORNER; }
  penOf(p) { for (let i = 0; i < 4; i++) if (this.inPen(p, i)) return i; return -1; }

  updFish(f, dt, t) {
    const Y = ICE_Y;
    f.t += dt;
    if (f.state === 'carried') {
      // strung on the carrier's back, dangling as they slide about
      const c = f.carrier, p = this.posOf(c), k = c.carry.indexOf(f), yaw = c.hero ? this.heroYaw : c.n.yaw;
      const back = V(-Math.sin(yaw), 0, -Math.cos(yaw)), side = V(Math.cos(yaw), 0, -Math.sin(yaw));
      f.pos.copy(p).addScaledVector(back, 0.32).addScaledVector(side, (k - 1) * 0.16).add(V(0, 0.95 + Math.sin(t * 9 + k) * 0.03, 0));
      f.m.position.copy(f.pos); f.m.rotation.set(Math.PI / 2 + Math.sin(t * 7 + k * 2) * 0.25, yaw + Math.PI / 2, 0);
      if (f.tail) f.tail.rotation.y = Math.sin(t * 16 + k) * 0.6;
      return;
    }
    f.vel.y -= 16 * dt;
    f.pos.addScaledVector(f.vel, dt);
    const L = this.local(f.pos);
    if (this.clampIn(L, 0.5)) { f.pos.x = this.C.x + L.x; f.pos.z = this.C.z + L.z; f.vel.x *= -0.5; f.vel.z *= -0.5; }
    const onIce = Math.hypot(L.x, L.z) < POND, floor = Y + (onIce ? 0.12 : 0.08);
    if (f.pos.y <= floor) {
      f.pos.y = floor;
      if (f.vel.y < -1.5) { f.vel.y *= -0.3; if (f.state === 'air') this.sfx('splat', { rate: rnd(1.5, 1.9), vol: 0.3 }); } else f.vel.y = 0;
      const fr = onIce ? 0.6 : 3.2;   // (it slides on the ice, stops in the snow)
      f.vel.x *= Math.exp(-dt * fr); f.vel.z *= Math.exp(-dt * fr);
      if (f.state === 'air') { f.state = 'flop'; const pen = this.penOf(f.pos); if (pen >= 0) { f.state = 'home'; f.owner = pen; this.score[pen]++; } }
      f.hop -= dt;
      if (f.hop <= 0 && Math.abs(f.vel.y) < 0.01) {   // flop!
        f.hop = rnd(0.45, 1.3);
        let a = rnd(0, Math.PI * 2);
        if (f.state === 'home') { const q = this.pen(f.owner), d = Math.hypot(f.pos.x - q.x, f.pos.z - q.z); if (d > CORNER - 0.9) a = Math.atan2(q.z - f.pos.z, q.x - f.pos.x) + rnd(-0.6, 0.6); }
        const sp = f.state === 'home' ? rnd(0.3, 0.8) : rnd(0.6, 1.4);
        f.vel.set(Math.cos(a) * sp, rnd(2.0, 3.0), Math.sin(a) * sp); f.spin = rnd(-9, 9);
      }
    }
    // a free fish that flops into a pen is that pen's
    if (f.state === 'flop') { const pen = this.penOf(f.pos); if (pen >= 0 && f.pos.y < Y + 0.4) { f.state = 'home'; f.owner = pen; this.score[pen]++; } }
    if (f.state === 'home') { const q = this.pen(f.owner); if (Math.hypot(f.pos.x - q.x, f.pos.z - q.z) > CORNER + 0.3) { f.state = 'flop'; this.score[f.owner]--; f.owner = -1; } }
    const air = f.pos.y > floor + 0.02;
    f.yaw += (air ? f.spin : 0) * dt;
    f.m.position.copy(f.pos);
    f.m.rotation.set(0, f.yaw, Math.PI / 2 + (air ? Math.sin(f.t * 20) * 0.5 : Math.sin(f.t * 14) * 0.25));   // (on its side, slapping)
    if (f.tail) f.tail.rotation.y = Math.sin(f.t * (air ? 22 : 12)) * 0.7;
  }

  // ---------------------------------------------------------------- a hammer coming down at p (by: who swung it)
  pound(p, reach, by) {
    if (!this.on || this.over) return;
    this.scare(p, reach + 4);
    for (const c of [...this.crystals]) {
      if (c.grow < 1 || Math.hypot(c.p.x - p.x, c.p.z - p.z) >= reach + 0.5 * CRYS + 0.1) continue;
      c.hp -= by?.hero ? 2 : 1;
      if (c.hp <= 0) this.breakCrystal(c, by);
      else { c.wob = 1; this.sfx('crystal', { rate: 1.5, vol: 0.5 }); this.fx.sparks(c.p.clone().add(V(0, 0.9, 0)), 0xcff6ff, 8, 3); }
    }
    for (const c of this.carriers()) {
      if (c === by || (c.hero && c.knockCool > 0)) continue;
      const q = this.posOf(c), d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d > reach + 0.5) continue;
      if (by?.hero && !c.hero) {   // a second knock from the hero: it doesn't land, and Oska shouts down the hole
        if (this.heroKnocks >= 1) { this.hooks.foul?.(c); continue; }
        this.heroKnocks++;
      }
      const away = V(q.x - p.x, 0, q.z - p.z); if (away.lengthSq() < 1e-4) away.set(rnd(-1, 1), 0, rnd(-1, 1)); away.normalize();
      if (c.carry.length) this.drop(c, true);
      if (c.hero) { c.knockCool = 1.4; this.hooks.knock?.(p.clone(), away); }
      else { if (c.carry.length || by?.hero) this.hooks.bash?.(by, c); c.stun = 1.3; c.vel.copy(away.multiplyScalar(6)); c.swingT = -1; this.play(c.n, 'Hurt', 0.08); this.sfx('punch', { rate: 0.8 }); }
    }
    for (const f of this.fish) if (f.state !== 'carried' && Math.hypot(f.pos.x - p.x, f.pos.z - p.z) < reach && f.pos.y < ICE_Y + 0.4) { f.vel.y = rnd(3, 4.5); f.vel.x += rnd(-1.5, 1.5); f.vel.z += rnd(-1.5, 1.5); }
  }

  // ---------------------------------------------------------------- the rivals
  think(r) {
    const p = r.n.pos, D = (q) => Math.hypot(q.x - p.x, q.z - p.z);
    if (r.carry.length >= RCARRY) { r.goal = { kind: 'home', p: this.pen(r.i) }; return; }
    const loose = this.fish.filter((f) => this.free(f) && !this.inPen(f.pos, r.i));
    let best = null, bc = Infinity;
    const consider = (goal, cost) => { cost *= rnd(0.85, 1.15); if (cost < bc) { bc = cost; best = goal; } };
    for (const f of loose) consider({ kind: 'fish', f }, D(f.pos) + (this.rivals.some((o) => o !== r && o.goal?.f === f) ? 3 : 0));
    if (r.carry.length) consider({ kind: 'home', p: this.pen(r.i) }, D(this.pen(r.i)) * 0.9);
    for (const c of this.crystals) if (c.grow >= 1) consider({ kind: 'crystal', c }, D(c.p) + 3.2);
    // a pen with fish in it: worth the trip if they're greedy and it's been a while
    if (r.stealCool <= 0) for (let i = 0; i < 4; i++) {
      if (i === r.i || this.score[i] < 2) continue;
      consider({ kind: 'steal', pen: i }, D(this.pen(i)) * (1.6 - r.def.greed) + (i === 0 ? 0 : 2) - this.score[i] * 0.4);
    }
    // someone close by carrying fish: knock them out of their hands
    if (r.meanCool <= 0) for (const c of this.carriers()) {
      if (c === r || c.carry.length < 2) continue;
      const d = D(this.posOf(c));
      if (d < 4.5) consider({ kind: 'bash', c }, d + 2.5 - r.def.mean * 3);
    }
    r.goal = best || { kind: 'wander', p: this.C.clone().add(V(rnd(-9, 9), 0, rnd(-9, 9))) };
    if (r.goal.kind === 'steal') r.stealCool = rnd(14, 22) * (1.2 - r.def.greed);
    if (r.goal.kind === 'bash') r.meanCool = rnd(7, 12);
  }
  swing(r) {
    r.swingT = 0; r.vel.multiplyScalar(0.6);
    this.play(r.n, 'Overhead', 0.08);
    this.sfx('swing', { rate: rnd(0.7, 0.85), vol: 0.6 });
  }
  updRival(r, dt, t) {
    if (r.peer) { r.carry = []; r.n.pos.set(this.C.x, -200, this.C.z); return; }   // (another hero has this corner: their score comes over the wire)
    const n = r.n, p = n.pos;
    r.stealCool -= dt; r.meanCool -= dt; r.cool -= dt;
    let want = V(0, 0, 0), sp = r.def.sp;
    if (r.stun > 0) {
      r.stun -= dt; sp = 0;
      if (r.stun <= 0) this.play(n, 'IdleRelaxed', 0.2);
    } else if (r.swingT >= 0) {
      r.swingT += dt; sp = 0;
      if (r.swingT >= 0.62 && !r.swung) {
        r.swung = true;
        const f = V(Math.sin(n.yaw), 0, Math.cos(n.yaw)), at = p.clone().addScaledVector(f, 1.1);
        this.sfx('pound', { rate: rnd(1.05, 1.25), vol: 0.75 });
        this.fx.ring(at.clone().add(V(0, 0.1, 0)), 0xcff6ff, 2.4, 0.4);
        this.fx.dust?.(at.clone(), 8, 0xeaf6ff);
        r.vel.addScaledVector(f, 2.2);   // (the swing carries them on, on the ice)
        this.pound(at, 1.25, r);
      }
      if (r.swingT > 1.2) { r.swingT = -1; r.swung = false; r.think = 0; }
    } else {
      r.think -= dt;
      if (r.rest > 0) r.rest -= dt;   // (a little cheer after banking)
      else {
      if (r.think <= 0 || !r.goal || (r.goal.kind === 'fish' && !this.free(r.goal.f)) || (r.goal.kind === 'crystal' && !this.crystals.includes(r.goal.c))) { this.think(r); r.think = rnd(0.5, 0.95); }
      const G0 = r.goal;
      let to = null, near = 0.6;
      if (G0.kind === 'fish') to = G0.f.pos;
      else if (G0.kind === 'home' || G0.kind === 'wander') to = G0.p;
      else if (G0.kind === 'crystal') { to = G0.c.p; near = 0.5 * CRYS + 0.95; }
      else if (G0.kind === 'steal') { const own = this.fish.filter((f) => f.state === 'home' && f.owner === G0.pen); to = own.length ? own.reduce((a, b) => (Math.hypot(a.pos.x - p.x, a.pos.z - p.z) < Math.hypot(b.pos.x - p.x, b.pos.z - p.z) ? a : b)).pos : this.pen(G0.pen); if (!own.length) r.think = 0; }
      else if (G0.kind === 'bash') { to = this.posOf(G0.c); near = 1.5; if (!G0.c.carry.length) r.think = 0; }
      const d = Math.hypot(to.x - p.x, to.z - p.z);
      if ((G0.kind === 'crystal' || G0.kind === 'bash') && d < near && r.cool <= 0) {
        n.yaw = Math.atan2(to.x - p.x, to.z - p.z); r.cool = rnd(1.9, 2.9); this.swing(r);
      } else if (d > 0.05) {
        want.set(to.x - p.x, 0, to.z - p.z).normalize();
        // steer with the slide: aim off by what the ice is carrying them
        want.multiplyScalar(sp).addScaledVector(r.vel, -0.35);
        if (d < 1.2 && G0.kind !== 'fish') want.multiplyScalar(d / 1.2);
      }
      if (G0.kind === 'wander' && d < 1) r.think = 0;
      }
    }
    // the ice: speed changes slowly; snow grips better
    const onIce = Math.hypot(p.x - this.C.x, p.z - this.C.z) < POND, acc = r.stun > 0 ? (onIce ? 0.6 : 2.5) : onIce ? 1.7 : 4.0;
    r.vel.x += (want.x - r.vel.x) * (1 - Math.exp(-dt * acc));
    r.vel.z += (want.z - r.vel.z) * (1 - Math.exp(-dt * acc));
    p.addScaledVector(r.vel, dt);
    // walls, crystals, the pens' poles, each other and the hero
    const L = this.local(p);
    if (this.clampIn(L, 0.6)) { p.x = this.C.x + L.x; p.z = this.C.z + L.z; r.vel.multiplyScalar(-0.3); }
    for (const c of this.crystals) { const dx = p.x - c.p.x, dz = p.z - c.p.z, d = Math.hypot(dx, dz), R = 0.5 * CRYS + 0.35; if (d < R && d > 1e-4) { p.x = c.p.x + dx / d * R; p.z = c.p.z + dz / d * R; } }
    for (const o of this.carriers()) {
      if (o === r) continue;
      const q = this.posOf(o), dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz);
      if (d < 0.75 && d > 1e-4) { const k = (0.75 - d) / d * (o.hero ? 1 : 0.5); p.x += dx * k; p.z += dz * k; }
    }
    p.y = ICE_Y + (onIce ? 0.05 : 0);
    // face where they go (or what they swing at); run or idle
    const v = Math.hypot(r.vel.x, r.vel.z);
    if (r.swingT < 0 && r.stun <= 0) {
      if (want.lengthSq() > 0.1) n.yaw += wrap(Math.atan2(want.x, want.z) - n.yaw) * (1 - Math.exp(-dt * 9));
      if (!(r.rest > 0)) this.play(n, want.lengthSq() > 0.5 ? (v > 3.2 ? 'Sprint' : 'Run') : 'IdleRelaxed', 0.25);
    }
    if (n.cur && (n.cur.getClip().name === 'Run' || n.cur.getClip().name === 'Sprint')) n.cur.timeScale = Math.max(0.4, Math.min(1.3, v / 3.6));
    // pick up and drop off
    if (r.carry.length < RCARRY && r.stun <= 0) for (const f of this.fish) {
      if (r.carry.length >= RCARRY) break;
      if ((this.free(f) || (f.state === 'home' && f.owner !== r.i)) && Math.hypot(f.pos.x - p.x, f.pos.z - p.z) < 0.85 && !this.inPen(f.pos, r.i)) { this.take(r, f); r.think = 0; }
    }
    if (r.carry.length && this.inPen(p, r.i)) { this.drop(r); this.sfx('fish', { rate: 0.9, vol: 0.5 }); r.think = 0; r.rest = 1.3; this.play(n, 'Cheer', 0.15); }
  }

  // ---------------------------------------------------------------- the fish under the ice
  // each wanders to a spot, picks another, turns slowly; a scare (a blow on the ice) sends it darting off
  swim(dt) {
    const R = POND - 1.6;
    for (const u of this.under) {
      u.t += dt;
      if (!u.to || Math.hypot(u.to.x - u.x, u.to.z - u.z) < 1.2) { const a = rnd(0, 6.3), r = Math.sqrt(Math.random()) * R; u.to = { x: Math.cos(a) * r, z: Math.sin(a) * r }; }
      const want = Math.atan2(u.to.x - u.x, u.to.z - u.z), turn = (u.sp > u.base * 1.5 ? 4 : 1.1) * dt;
      u.h += Math.max(-turn, Math.min(turn, wrap(want - u.h)));
      u.sp += (u.base - u.sp) * (1 - Math.exp(-dt * 0.8));
      u.x += Math.sin(u.h) * u.sp * dt; u.z += Math.cos(u.h) * u.sp * dt;
      const r = Math.hypot(u.x, u.z); if (r > R) { u.x *= R / r; u.z *= R / r; u.to = null; }
      u.m.position.set(this.C.x + u.x, ICE_Y - u.d - Math.sin(u.t * 0.7) * 0.03, this.C.z + u.z);
      u.m.rotation.y = u.h + Math.sin(u.t * 5) * 0.08;
      if (u.tail) u.tail.rotation.y = Math.sin(u.t * (5 + u.sp * 6)) * 0.5;
    }
  }
  scare(p, r) {
    for (const u of this.under || []) {
      const dx = this.C.x + u.x - p.x, dz = this.C.z + u.z - p.z, d = Math.hypot(dx, dz);
      if (d > r) continue;
      u.h = Math.atan2(dx, dz); u.sp = u.base * 4;
      const a = u.h + rnd(-0.4, 0.4); u.to = { x: u.x + Math.sin(a) * 6, z: u.z + Math.cos(a) * 6 };
    }
  }

  // ---------------------------------------------------------------- each frame
  update(dt, t, player, heroFree) {
    if (!this.on) return null;
    this.heroYaw = player.facing;
    // snow drifting down, fish under the ice, flags, crystals growing back
    const fp = this.flakes.geometry.attributes.position;
    for (let k = 0; k < fp.count; k++) {
      let y = fp.getY(k) - dt * 0.6; if (y < ICE_Y) y += 10;
      fp.setXYZ(k, fp.getX(k) + Math.sin(t * 0.7 + k) * dt * 0.15, y, fp.getZ(k));
    }
    fp.needsUpdate = true;
    this.swim(dt);
    for (const p of this.pens) p.flag.rotation.y = p.flag0 + Math.sin(t * 2.4 + p.i) * 0.12;
    this.glints.forEach((p, k) => { p.material.opacity = 0.9 * Math.max(0, Math.sin(t * 1.7 + k * 2.1)) ** 3; });
    for (const c of this.crystals) {
      if (c.grow < 1) { c.grow = Math.min(1, c.grow + dt * 1.6); c.g.scale.setScalar(Math.max(0.01, c.grow)); c.snow.scale.setScalar(Math.max(0.01, c.grow)); }
      if (c.wob > 0) { c.wob = Math.max(0, c.wob - dt * 2.5); c.g.rotation.z = Math.sin(c.wob * 30) * 0.08 * c.wob; }   // (cracked: it shivers)
    }
    if (!this.go) { for (const r of this.rivals) { r.n.pos.y = ICE_Y; } for (const f of this.fish) this.updFish(f, dt, t); return null; }
    this.T0 += dt;
    for (let k = this.respawn.length - 1; k >= 0; k--) { this.respawn[k] -= dt; if (this.respawn[k] <= 0) { this.respawn.splice(k, 1); if (this.crystals.length < CRYSTALS) this.addCrystal(); } }
    // the hero: picks up by running over fish, drops them in the pen
    const H = this.hero;
    H.knockCool = Math.max(0, H.knockCool - dt); H.noGrab = Math.max(0, (H.noGrab || 0) - dt);
    if (heroFree && !H.noGrab && H.carry.length < CARRY) for (const f of this.fish) {
      if (H.carry.length >= CARRY) break;
      if ((this.free(f) || (f.state === 'home' && f.owner !== 0)) && Math.hypot(f.pos.x - player.pos.x, f.pos.z - player.pos.z) < 1.0 && Math.abs(f.pos.y - player.pos.y) < 1.4 && !this.inPen(f.pos, 0)) this.take(H, f);
    }
    if (H.carry.length && this.inPen(player.pos, 0)) { const n = H.carry.length; this.drop(H); this.sfx('fish', { rate: 0.9 }); this.hooks.banked?.(n); }
    for (const r of this.rivals) this.updRival(r, dt, t);
    for (const f of this.fish) this.updFish(f, dt, t);
    if (this.tilda) this.tilda.yaw += wrap(Math.atan2(player.pos.x - this.tilda.pos.x, player.pos.z - this.tilda.pos.z) - this.tilda.yaw) * (1 - Math.exp(-dt * 3));
    // the board as Tilda sees it: twelve, fourteen, a new leader
    for (let i = 0; i < 4; i++) for (const m of [12, 14]) if (this.score[i] >= m && !this.said[m + ':' + i]) { this.said[m + ':' + i] = true; this.hooks.call?.(m, i); }
    const top = Math.max(...this.score), lead = this.score.filter((x) => x === top).length === 1 ? this.score.indexOf(top) : -1;
    if (lead >= 0 && top >= 4 && lead !== this.leader) { this.leader = lead; this.hooks.call?.('lead', lead); }
    const win = this.score.findIndex((s) => s >= GOAL);
    if (win >= 0) { this.over = true; this.go = false; return { winner: win }; }
    return null;
  }

  // the board, as the hud shows it
  board() { return [0, 1, 2, 3].map((i) => ({ i, name: this.nameOf(i), s: this.score[i] })).sort((a, b) => b.s - a.s); }

  // after the whistle: everyone into the middle for the toast (winner in front)
  podium(winner) {
    const C = this.C, spots = [];
    const order = [winner, ...[0, 1, 2, 3].filter((i) => i !== winner)];
    order.forEach((i, k) => { const a = (k - 1.5) * 0.55; spots[i] = C.clone().add(V(Math.sin(a) * 3.2, 0, 2.2 + Math.cos(a) * 1.2 - (k === 0 ? 0.6 : 0))); });
    for (const r of this.rivals) { r.vel.set(0, 0, 0); r.carry = []; r.stun = 0; r.swingT = -1; r.n.pos.copy(spots[r.i]); r.n.yaw = Math.atan2(C.x - r.n.pos.x, C.z + 8 - r.n.pos.z); }
    for (const f of this.fish) if (f.state === 'carried') { f.state = 'flop'; f.carrier = null; }
    this.hero.carry = [];
    if (this.tilda) { this.tilda.pos.copy(C).add(V(3.6, 0, 4.4)); this.tilda.yaw = Math.atan2(-3.6, -1.8); }   // (to one side, facing them)
    return { hero: spots[0], face: Math.atan2(C.x - spots[0].x, C.z + 8 - spots[0].z), cam: C.clone().add(V(0, 2.4, 8.6)), look: C.clone().add(V(0, 1.2, 2.4)) };   // (facing the camera, as the others do)
  }
}
