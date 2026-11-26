// The horse race (Bramble runs it from Mossgrove; Kip tells you about it). A ship comes up the river, you and the
// horse you chose go aboard, and it sails round to an island off Frostreach. Every race is a new course, generated
// from a seed: a fenced track winding through snow-covered hills, a few log hurdles across half its width (go round,
// or leap them), ending under an arch in the forest folk's town, a big crowd at the line. Three riders race you;
// they keep their own pace (fast enough that the brown horse can't stay with them), ease off when they're well
// ahead and push when they fall behind. The winged horse is quicker on the ground... but flying is out: leave the
// ground on wings and you're disqualified.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { Annex, sm } from './annex.js';
import { Steed } from './ride.js';
import { ps1Mat } from './ps1.js';
import { recolor } from './horse.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const WOOD = 0.62;   // (how far along the snow gives way to the woods)
export const RACE = { W: 11, finish: 26 };   // the track's half width (room for six abreast); the line, this far before the end
export const RIDERS = [
  { name: 'ROWAN', speed: 14.7, body: 'wren', coat: (r, g, b) => [r * 0.35, g * 0.33, b * 0.35] },   // (a black horse)
  { name: 'BIRCH', speed: 15.0, body: 'kip', coat: (r, g, b) => { const l = (r + g + b) / 3; return [l * 1.1, l * 1.1, l * 1.12]; } },   // (a grey)
  { name: 'HAZEL', speed: 15.3, body: 'tilda', coat: (r, g, b) => [r * 1.08, g * 0.72, b * 0.5] },   // (a chestnut)
  { name: 'ASH', speed: 14.9, body: 'oska', coat: (r, g, b) => [r * 0.9, g * 0.82, b * 0.7] },   // (a dun)
  { name: 'WILLOW', speed: 15.5, body: 'ollo', coat: (r, g, b) => { const l = (r + g + b) / 3; return [l * 1.25 + 20, l * 1.22 + 18, l * 1.2 + 16]; } },   // (a white-grey)
];

// Gharn's riders, on later races
const GRUNT_RIDERS = [{ name: 'SNAGTOOTH', kind: 'goblin' }, { name: 'RATTLES', kind: 'skeleton' }, { name: 'GRUK', kind: 'goblin' }, { name: 'BONEJACK', kind: 'skeleton' }];

export class Race {
  constructor({ world, scene, fx, sfx, npcs, srcs, glow, grunts, hayMats }) {
    Object.assign(this, { world, scene, fx, sfx, npcs, glow, grunts, hayMats });
    const W = world, c2 = W.centers[2];
    this.d = V(Math.cos(c2), 0, Math.sin(c2)); this.t = V(-Math.sin(c2), 0, Math.cos(c2));
    this.on = false; this.hooks = {};
    this.theme = 'snow';   // ('dunes': the black horse's race: the same course, in sand)
    // the three rivals' horses (their own copies of the horse) and riders
    this.bots = RIDERS.map((r, i) => {
      const s = new Steed(scene, world, fx, sfx, srcs[i]);
      recolor(s.root, (R, G, B) => r.coat(R, G, B).map((v) => Math.max(0, Math.min(255, v))));
      return { r, s, n: null, sAlong: 0, lane: 0, v: 0, leapT: -1, done: false, time: 0 };
    });
    this.finale = [];
    this.ship = null;   // (the trireme, ship.glb: setShip)
  }

  L(u, v, y = 0) { return V(this.d.x * u + this.t.x * v, y, this.d.z * u + this.t.z * v); }
  uv(x, z) { return [x * this.d.x + z * this.d.z, x * this.t.x + z * this.t.z]; }

  // a new course (seeded): a road that wanders from the dock, never turning tighter than ~45 m round, never
  // crossing back near itself, kept out at sea off Frostreach, and drawn in to the town at the end (~1.3-1.6 km)
  // a new course (seeded): five long rows across the island joined by wide turns, each row swinging gently from side to
  // side. Rows 92 m apart (their swings at most 24 m), so the road never comes near itself; ~3 km in all. The last
  // row runs out of the snow into the woods and the forest folk's town
  generate(seed) {
    let s = seed >>> 0 || 1;
    const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    const rows = 5, gap = 92, rowLen = 470 + rnd() * 60, u0 = 450, step = 8;
    const v0 = -((rows - 1) * gap) / 2 + (rnd() - 0.5) * 20, pts = [];
    for (let r = 0; r < rows; r++) {
      const dir = r % 2 ? -1 : 1, v = v0 + r * gap, ph = rnd() * 6, amp = 12 + rnd() * 12, waves = 2 + Math.floor(rnd() * 2), n = Math.round(rowLen / step);
      for (let i = r ? 1 : 0; i <= n; i++) {
        const k = i / n, along = dir > 0 ? k : 1 - k;
        pts.push(this.L(u0 + along * rowLen, v + Math.sin(k * waves * Math.PI * 2 + ph) * amp * Math.sin(Math.PI * k)));
      }
      if (r < rows - 1) {   // the turn: half a circle out past the row's end
        const uEnd = dir > 0 ? u0 + rowLen : u0, R = gap / 2;
        for (let j = 1; j < 14; j++) { const a = (Math.PI * j) / 14; pts.push(this.L(uEnd + dir * Math.sin(a) * R, v + R - Math.cos(a) * R)); }
      }
    }
    this.pts = pts; this.rnd = rnd;
    this.finishSetup(seed);
  }

  // one try: true if no two stretches of road come within 34 m of each other
  walk(seed) {
    let s = seed >>> 0 || 1;
    const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    const wrapA = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2)), cl = (v, a) => Math.max(-a, Math.min(a, v));
    const step = 8, Kmax = 1 / 45, total = 2700 + rnd() * 500;
    let p = this.L(440, -170 + rnd() * 60), hd = Math.atan2(this.d.z, this.d.x) + 0.5 * (rnd() < 0.5 ? 1 : -1), curv = 0;
    const goal = this.L(820 + rnd() * 120, 200 + rnd() * 120), pts = [p.clone()];
    for (let len = 0; len < total; len += step) {
      curv = cl(curv + (rnd() - 0.5) * 0.012, Kmax);
      let want = curv;
      const [u, v] = this.uv(p.x, p.z), toGoal = wrapA(Math.atan2(goal.z - p.z, goal.x - p.x) - hd);
      want += cl(toGoal, 1) * Kmax * sm(0.45, 0.95, len / total) * 1.2;   // home toward the town
      if (u < 430 || u > 1080 || Math.abs(v) > 470) want += cl(wrapA(Math.atan2(this.L(760, 0).z - p.z, this.L(760, 0).x - p.x) - hd), 1) * Kmax * 1.5;   // (keep out at sea, on the island)
      for (let k = 0; k < pts.length - 22; k += 2) {   // (never near the road behind)
        const q = pts[k], dd = Math.hypot(q.x - p.x, q.z - p.z);
        if (dd < 55) { const away = wrapA(Math.atan2(p.z - q.z, p.x - q.x) - hd); want += cl(away, 1) * Kmax * 1.5 * (1 - dd / 55); }
      }
      hd += cl(want, Kmax * 1.2) * step;
      p = p.clone().add(V(Math.cos(hd) * step, 0, Math.sin(hd) * step));
      pts.push(p.clone());
    }
    this.pts = pts; this.rnd = rnd;   // (kept even if it fails: the last try is used if none pass)
    for (let i = 0; i < pts.length; i++) for (let j = i + 9; j < pts.length; j++) if (Math.hypot(pts[i].x - pts[j].x, pts[i].z - pts[j].z) < 34) return false;
    return true;
  }

  finishSetup(seed) {
    const pts = this.pts, rnd = this.rnd;
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    this.len = curve.getLength();
    const n = Math.ceil(this.len / 4);
    this.P = curve.getSpacedPoints(n);   // every ~4 m
    this.T = this.P.map((p, i) => this.P[Math.min(n, i + 1)].clone().sub(this.P[Math.max(0, i - 1)]).setY(0).normalize());
    // the track's own height: rolling, never steep
    const a1 = rnd() * 6, a2 = rnd() * 6;
    this.H = this.P.map((p, i) => 6 + Math.sin(i * 0.045 + a1) * 2.2 + Math.sin(i * 0.11 + a2) * 0.8);
    // hurdles: logs across half the track, every 130-170 m, alternating sides
    this.hurdles = [];
    for (let at = 220, side = rnd() < 0.5 ? -1 : 1; at < this.len - 160; at += 230 + rnd() * 70, side = -side) this.hurdles.push({ i: Math.round(at / (this.len / n)), side });
    // the box it covers
    const xs = this.P.map((p) => p.x), zs = this.P.map((p) => p.z), m = 95;
    this.box = { x0: Math.min(...xs) - m, x1: Math.max(...xs) + m, z0: Math.min(...zs) - m, z1: Math.max(...zs) + m };
    this.seed = seed;
  }

  // nearest track sample to (x, z) (a window round `hint` when given), and how far off the line
  near(x, z, hint = -1) {
    let bi = 0, bd = 1e9;
    const a = hint < 0 ? 0 : Math.max(0, hint - 12), b = hint < 0 ? this.P.length : Math.min(this.P.length, hint + 12);
    for (let i = a; i < b; i++) { const p = this.P[i], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; bi = i; } }
    return { i: bi, d: Math.sqrt(bd) };
  }

  raw(x, z) {
    const { i, d } = this.near(x, z), n = this.world.noise, th = this.H[i];
    if (this.theme === 'dunes') {
      const dune = th + 1 + n.fbm(x * 0.014, z * 0.014, 3) * 5 + Math.sin(x * 0.045 + z * 0.02 + n.fbm(x * 0.01, z * 0.01, 2) * 3) * 2.6 * sm(20, 60, d) + (n.fbm(x * 0.006 + 7, z * 0.006, 2) ** 2) * 18 * sm(36, 90, d);
      const h = th + (dune - th) * sm(RACE.W + 6, RACE.W + 28, d), coast = 70 + n.fbm(x * 0.01, z * 0.01, 2) * 18;
      return h * sm(coast + 10, coast - 12, d) + -9 * (1 - sm(coast + 10, coast - 12, d));
    }
    const k = i / this.P.length, wood = sm(WOOD - 0.04, WOOD + 0.04, k);
    const hills = th + 1 + n.fbm(x * 0.02, z * 0.02, 3) * (4 - wood * 1.5) + (n.ridged(x * 0.012 + 3, z * 0.012, 4) ** 2) * 26 * sm(30, 80, d) * (1 - wood * 0.85);
    let h = th + (hills - th) * sm(RACE.W + 6, RACE.W + 28, d);
    // the coast: land a good way round the track, then down to the sea
    const coast = 70 + n.fbm(x * 0.01, z * 0.01, 2) * 18;
    return h * sm(coast + 10, coast - 12, d) + -9 * (1 - sm(coast + 10, coast - 12, d));
  }

  mat(x, z, h, slope) {
    const { i, d } = this.near(x, z), k = i / this.P.length;
    if (d < RACE.W - 0.5) return 5;
    if (this.theme === 'dunes') return slope > 1.3 ? 4 : 2;   // (sand, and the odd bare rock)
    if (slope > 1.0) return 4;
    if (k > WOOD + (this.world.noise.n2(x * 0.03, z * 0.03) * 0.03)) return 1;   // the Mossgrove-like woods to the end
    return 3;
  }

  // lay the course: the land, the fences, the hurdles, pines, the town at the end with its crowd; the ship's dock
  build(seed) {
    this.teardown();
    this.generate(seed);
    const dunes = this.theme === 'dunes';
    const W = this.world, A = (this.annex = new Annex(W, { ...this.box, cell: 5, raw: (x, z) => this.raw(x, z), mat: (x, z, h, sl) => this.mat(x, z, h, sl), tint: dunes ? [1.05, 1, 0.92] : [0.98, 1, 1.04] }));
    A.on = true;
    A.build();
    const g = A.group;
    this.solids = [];
    const solid = (...a) => { const so = W.addBox(...a); this.solids.push(so); return so; };
    // water under it all
    const water = W.water.clone(); water.position.set((this.box.x0 + this.box.x1) / 2, 0, (this.box.z0 + this.box.z1) / 2); g.add(water);
    // the fences: a post every 6 m both sides, two rails between
    const wood = W.M.wood, n = this.P.length, step = Math.max(1, Math.round(6 / (this.len / n)));
    const posts = [], rails = [];
    for (let i = 0; i < n - step; i += step) for (const sd of [-1, 1]) {
      const a = this.side(i, sd * (RACE.W + 0.4), true), b = this.side(i + step, sd * (RACE.W + 0.4), true);
      posts.push(a);
      rails.push([a, b]);
      const mid = a.clone().lerp(b, 0.5), len = a.distanceTo(b), yaw = Math.atan2(b.x - a.x, b.z - a.z);
      solid(mid.x, mid.z, 0.12, len / 2, yaw, Math.min(a.y, b.y) - 1, Math.max(a.y, b.y) + 3.2);   // (taller than a horse can step up: a wall, never a floor)
    }
    const postGeo = new THREE.BoxGeometry(0.2, 1.4, 0.2), railGeo = new THREE.BoxGeometry(0.08, 0.12, 1);
    const pim = new THREE.InstancedMesh(postGeo, wood, posts.length), rim = new THREE.InstancedMesh(railGeo, wood, rails.length * 2);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = V(1, 1, 1);
    posts.forEach((p, k) => { m4.compose(p.clone().add(V(0, 0.7, 0)), q.identity(), sc.set(1, 1, 1)); pim.setMatrixAt(k, m4); });
    rails.forEach(([a, b], k) => {
      const yaw = Math.atan2(b.x - a.x, b.z - a.z), len = a.distanceTo(b), pitch = -Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z));
      q.setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
      for (const [j, y] of [[0, 0.55], [1, 1.1]]) { m4.compose(a.clone().lerp(b, 0.5).add(V(0, y, 0)), q, sc.set(1, 1, len)); rim.setMatrixAt(k * 2 + j, m4); }
    });
    pim.frustumCulled = rim.frustumCulled = false;
    g.add(pim, rim);
    // the hurdles: a log on two crossed trestles across one half of the track
    const logM = ps1Mat({ color: 0x7a5232 });
    for (const h of this.hurdles) {
      const HL = RACE.W * 0.36, c = this.side(h.i, h.side * (RACE.W - HL)), tg = this.T[h.i];   // (a third of the width, from one fence)
      const across = V(tg.z, 0, -tg.x), ty = Math.atan2(tg.x, tg.z);
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, HL * 2 + 0.4, 7), logM);
      log.quaternion.setFromUnitVectors(V(0, 1, 0), across); log.position.copy(c).add(V(0, 0.85, 0)); g.add(log);
      for (const e of [-1, 1]) {
        const tr = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.1, 1.2), wood);
        tr.position.copy(c).addScaledVector(across, e * (HL - 0.4)).add(V(0, 0.55, 0));
        tr.rotation.y = ty; g.add(tr);
      }
      h.c = c; h.so = solid(c.x, c.z, HL, 0.4, ty, c.y - 1, c.y + 0.95);
    }
    // pines on the hills, trees by the town
    let s = seed >>> 0; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    if (dunes) {   // cacti, sandstone, a few spires, dry grass: nothing near the road (it's a wide one)
      const off = (m) => (x, z) => { const { i, d } = this.near(x, z); return d > RACE.W + m && !(i / n > 0.95 && d < 34); };
      A.plant('cactus', 1500, off(9), rnd);
      A.plant('rockD', 900, off(10), rnd);
      A.plant('spire', 60, off(30), rnd);
      A.plant('dry', 2200, off(4), rnd);
    } else {
      A.plant('pine', 4200, (x, z) => { const { i, d } = this.near(x, z); return d > RACE.W + 4 && i / n < WOOD; }, rnd);
      A.plant('tree', 3200, (x, z) => { const { i, d } = this.near(x, z); return d > RACE.W + 4 && i / n >= WOOD - 0.02 && !(i / n > 0.95 && d < 34); }, rnd);
      A.plant('bush', 1600, (x, z) => { const { i, d } = this.near(x, z); return d > RACE.W + 2 && i / n >= WOOD && !(i / n > 0.95 && d < 34); }, rnd);
    }
    A.settle();
    // the forest folk's town: an arch over the line, houses round a green, a palisade behind
    const fin = this.finishI = this.P.length - 1 - Math.round(RACE.finish / (this.len / n));
    const fp = this.side(fin, 0), ft = this.T[fin], fyaw = Math.atan2(ft.x, ft.z);
    const arch = new THREE.Group(), plaster = W.M.plaster, roof = ps1Mat({ color: dunes ? 0xc0643a : 0x5a8a3a });
    for (const sd of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.8, 6, 0.8), wood); p.position.set(sd * (RACE.W + 1), 3, 0); arch.add(p); }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(RACE.W * 2 + 3, 1.2, 0.6), wood); beam.position.y = 6.2; arch.add(beam);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(RACE.W * 2, 1.1), chequer()); flag.position.set(0, 6.2, 0.32); flag.material.side = THREE.DoubleSide; arch.add(flag);
    arch.position.copy(fp); arch.rotation.y = fyaw; g.add(arch);
    this.town = [];
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 1.6 - Math.PI * 0.8, r = 26 + (k % 2) * 6;
      const p = this.side(Math.min(n - 1, fin + 6), 0).add(V(Math.sin(fyaw + a) * r, 0, Math.cos(fyaw + a) * r));
      p.y = W.ground(p.x, p.z, 80);
      if (this.near(p.x, p.z).d < RACE.W + 5) continue;
      const hs = new THREE.Group(), body = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.2, 3.6), plaster), rf = new THREE.Mesh(new THREE.ConeGeometry(3.6, 2.4, 4), roof);
      body.position.y = 1.6; rf.position.y = 4.4; rf.rotation.y = Math.PI / 4; hs.add(body, rf);
      hs.position.copy(p); hs.rotation.y = Math.atan2(fp.x - p.x, fp.z - p.z); g.add(hs);
      this.solids.push(W.addBox(p.x, p.z, 2.1, 1.8, hs.rotation.y, p.y - 1, p.y + 3.2));
      this.town.push(p);
    }
    // the dock: planks out from the start into the water
    const st = this.side(2, 0), back = this.T[0].clone().negate(), end = st.clone();
    for (let k = 0; k < 160 && (this.annex.height(end.x, end.z) > -2.5); k++) end.addScaledVector(back, 1);   // (out to water a ship can float in)
    const dl = st.distanceTo(V(end.x, st.y, end.z)) + 4;
    const dock = new THREE.Mesh(new THREE.BoxGeometry(4, 0.4, dl), wood);
    dock.position.copy(st).addScaledVector(back, dl / 2); dock.position.y = Math.max(1.4, st.y - 0.2); dock.rotation.y = Math.atan2(back.x, back.z); g.add(dock);
    this.dockAt = end.clone().addScaledVector(back, 8); this.dockAt.y = 0;
    this.built = true;
  }

  // a point across the track at sample i (level: at the track's own height, for the fences)
  side(i, off, level = false) { const p = this.P[i], t = this.T[i], q = V(p.x + t.z * off, 0, p.z - t.x * off); q.y = level ? this.H[i] : this.world.ground(q.x, q.z, this.H[i] + 3); return q; }

  // the start: the hero (on `mount`) and the three rivals on the line; folk at the finish
  // who rides: the island's own villagers, and on later races (mix) one or two of Gharn's riders in their place. The
  // villagers sail out and back with you; Gharn's riders are only ever on the island
  pick(mix = 0, kinds = null) {
    const pool = kinds ? GRUNT_RIDERS.filter((x) => kinds.includes(x.kind)) : GRUNT_RIDERS;
    this.bots.forEach((b, k) => {
      b.folk ||= this.rider(b.r, k);
      if (b.n && b.n !== b.folk) this.hide(b.n);
      b.n = b.folk; b.name = b.r.name; b.sails = true;
    });
    const picks = this.bots.map((_, k) => k).sort(() => Math.random() - 0.5).slice(0, mix);
    for (const k of picks) {
      const b = this.bots[k], g = pool[Math.floor(Math.random() * pool.length)];
      b.gr ||= {};
      b.gr[g.name] ||= this.gruntRider(g);
      if (b.gr[g.name]) { this.hide(b.n); b.n = b.gr[g.name]; b.name = g.name; b.sails = false; }
    }
  }
  sailors() { return this.bots.filter((b) => b.sails); }

  start(mount, player) {
    this.on = true; this.mount = mount; this.t0 = null; this.order = []; this.dq = false; this.heroI = 2;
    const lanes = [-8.5, -5.1, -1.7, 1.7, 5.1, 8.5], botLanes = [0, 1, 3, 4, 5];
    const at = (i, off) => this.side(i, off), yaw0 = Math.atan2(this.T[3].x, this.T[3].z);
    mount.place(at(3, lanes[2]), yaw0);
    this.bots.forEach((b, k) => {
      b.s.place(at(3 - (k % 2), lanes[botLanes[k]]), yaw0);
      b.s.owned = false;
      b.sAlong = 3 * (this.len / this.P.length); b.lane = lanes[botLanes[k]]; b.v = 0; b.leapT = -1; b.done = false; b.time = 0; b.breath = 6 + k * 3;
    });
    this.makeCrowd();
    // stinkers: every horse leaves one on the course, somewhere from 15% to 95% of the way (yours too). Step in one and
    // the horse throws its rider: the riders here are back up in a moment; you have to scramble
    const fin = this.along(this.finishI), s0 = 3 * (this.len / this.P.length), drop = () => s0 + (fin - s0) * (0.15 + Math.random() * 0.8);
    this.stinks = []; this.clock = 0;
    for (const b of this.bots) { b.dropS = drop(); b.stunk = false; b.downT = 0; }
    this.heroDropS = drop(); this.heroStunk = false;
  }

  // a stinker on the course: where, whose (a rider, 'hero', 'peer'); the hooks put the model down and take it up
  addStink(p, by) {
    const q = p.clone(); q.y = this.world.ground(q.x, q.z, q.y + 2);
    const k = { p: q, by, t: this.clock || 0, live: true, pp: this.hooks.stink?.(q, by) };
    this.stinks.push(k);
    return k;
  }
  squish(k) { k.live = false; this.hooks.squish?.(k); this.fx.dust(k.p.clone(), 6, 0x6a4a20); }
  // a horse's hooves on a stinker? (not its own, just dropped)
  stinkUnder(pos, who) {
    for (const k of this.stinks || []) if (k.live && (k.by !== who || this.clock - k.t > 1.5) && Math.hypot(k.p.x - pos.x, k.p.z - pos.z) < 1.0) return k;
    return null;
  }

  rider(r, k) {
    const P = this.npcs.pristine;
    const n = this.npcs.build({ key: 'racer' + k, name: r.name, h: 1.4, voice: 1, color: '#fff', idle: 'Ride', noTalk: true }, V(0, -100, 0), SkeletonUtils.clone(P[r.body] || P.wren));
    if (!n) return null;
    n.puppet = true;
    if (n.blob) n.blob.visible = false;
    n.root.updateMatrixWorld(true);
    n.hips = n.bones.hips ? n.bones.hips.getWorldPosition(V()).y - n.root.position.y : 0.85;
    this.npcs.list.push(n);
    return n;
  }

  // a goblin or skeleton rider: a grunt puppet, a prop (no fight in it), driven like the villagers
  gruntRider(g) {
    const c = this.grunts?.spawn(g.kind, V(0, -100, 0), {});
    if (!c) return null;
    this.grunts.list = this.grunts.list.filter((x) => x !== c);
    this.grunts.enemies.list = this.grunts.enemies.list.filter((e) => e !== c.e);
    c.e.dead = true;
    c.root.updateMatrixWorld(true);
    const hips = c.g.bones.hips ? c.g.bones.hips.getWorldPosition(V()).y - c.root.position.y : 0.8;
    c.g.play('Ride', 0.01);
    return { grunt: c, root: c.root, pos: V(0, -100, 0), yaw: 0, hips, bones: c.g.bones, f: { name: g.name } };
  }

  hide(n) { if (!n) return; n.pos.set(0, -100, 0); n.root.position.copy(n.pos); }
  play(n, clip, fade = 0.2) { if (!n) return; if (n.grunt) n.grunt.g.play(clip, fade); else this.npcs.play(n, clip, fade); }
  // the grunt riders' own animation (they're not in the grunts' update)
  tick(dt) { for (const b of this.bots) if (b.n?.grunt) b.n.grunt.g.mixer.update(dt); }

  makeCrowd() {
    if (!this.crowd) {
      const P = this.npcs.pristine, bodies = ['wren', 'tilda', 'kip', 'oska', 'ollo'].filter((k) => P[k]);
      this.crowd = [];
      for (let k = 0; k < 18; k++) {
        const n = this.npcs.build({ key: 'rfan' + k, name: '', h: 1.5, voice: 1, color: '#fff', idle: k % 4 ? 'IdleRelaxed' : 'ArmsCrossed', noTalk: true }, V(0, -100, 0), SkeletonUtils.clone(P[bodies[k % bodies.length]]));
        if (n) { n.puppet = true; this.npcs.list.push(n); this.crowd.push(n); }
      }
    }
    const fin = this.finishI, fp = this.side(fin, 0);
    this.crowd.forEach((n, k) => {
      const sd = k % 2 ? 1 : -1, row = Math.floor(k / 6), along = (Math.floor(k / 2) % 3) * 2.2 - 3;
      const i = Math.max(0, Math.min(this.P.length - 1, fin + Math.round(along / 4)));
      const p = this.side(i, sd * (RACE.W + 1.6 + row * 1.4));
      n.pos.copy(p); n.home.copy(p); n.yaw = n.homeYaw = Math.atan2(fp.x - p.x, fp.z - p.z); n.root.position.copy(p); n.root.rotation.y = n.yaw;
      if (n.blob) { n.blob.visible = true; n.blob.position.set(p.x, p.y + 0.03, p.z); }
    });
  }

  // progress along the course, in metres
  along(i) { return i * (this.len / (this.P.length - 1)); }

  // each frame of the race: the rivals ride, the hero's place is worked out, the line is watched
  update(dt, t, player, go) {
    if (!this.on) return null;
    this.tick(dt);
    const hero = this.near(this.mount.pos.x, this.mount.pos.z, this.heroI);
    this.heroI = hero.i;
    const heroS = this.along(hero.i), finS = this.along(this.finishI);
    if (this.mount.flying && go && !this.dq) { this.dq = true; return 'dq'; }
    if (go) {
      this.clock += dt;
      // yours: dropped behind you on the way; one under your hooves throws you
      if (!this.heroStunk && heroS >= this.heroDropS) { this.heroStunk = true; const F = V(Math.sin(this.mount.yaw), 0, Math.cos(this.mount.yaw)); this.hooks.heroDrop?.(this.addStink(this.mount.pos.clone().addScaledVector(F, -1.6), 'hero')); }
      const k = this.mount.riding ? this.stinkUnder(this.mount.pos, 'hero') : null;
      if (k) { this.squish(k); this.hooks.heroStink?.(k); }
    }
    for (const b of this.bots) {
      if (!go) { b.s.m.animate(dt, 0, t, {}); this.seat(b); continue; }
      b.time += dt;
      // pace: their own speed, a breather now and then, pushing when you're ahead, easing when they're far ahead
      let want = b.r.speed;
      b.breath -= dt;
      if (b.breath < 0) { want *= 0.88; if (b.breath < -1.8) b.breath = 9 + Math.random() * 6; }
      const gap = heroS - b.sAlong;
      if (gap > 25) want *= 1 + Math.min(0.1, (gap - 25) / 300);
      else if (gap < -60) want *= 0.95;
      if (b.done) want = Math.max(0, b.v - 6 * dt);
      if (b.downT > 0) { b.downT -= dt; want = 0; b.v = Math.max(0, b.v - 14 * dt); if (b.downT <= 0) { this.play(b.n, 'Ride', 0.15); b.downT = 0; } }   // (thrown: the horse stands, the rider's back on in a moment)
      b.v += (want - b.v) * (1 - Math.exp(-dt * (b.v < 6 ? 0.8 : 1.6)));
      b.sAlong = Math.min(this.len - 2, b.sAlong + b.v * dt);
      const fi = b.sAlong / (this.len / (this.P.length - 1)), i = Math.min(this.P.length - 2, Math.floor(fi)), u = fi - i;
      // round the hurdles to the open side; a leap if it's right in the way
      let lane = b.lane;
      for (const h of this.hurdles) { const ds = this.along(h.i) - b.sAlong; if (ds > -6 && ds < 45 && b.lane * h.side > -1) lane = -h.side * (2 + (Math.abs(b.lane) % 5)); }
      b.off = (b.off ?? b.lane) + (lane - (b.off ?? b.lane)) * (1 - Math.exp(-dt * 1.2));
      const a = this.side(i, b.off), c = this.side(i + 1, b.off), p = a.clone().lerp(c, u);
      const tg = this.T[i].clone().lerp(this.T[i + 1], u), yaw = Math.atan2(tg.x, tg.z);
      b.s.pos.copy(p); b.s.yaw = yaw; b.s.sync();
      if (!b.stunk && b.sAlong >= b.dropS) { b.stunk = true; this.addStink(p.clone().addScaledVector(tg, -1.6), b); }
      if (!b.downT && !b.done) {
        const k = this.stinkUnder(p, b);
        if (k) { this.squish(k); b.downT = 1.2 + Math.random() * 0.5; b.downT0 = b.downT; b.v *= 0.3; this.play(b.n, 'Knockdown', 0.06); this.sfx('snort', { rate: 0.8, vol: 0.9 }); this.hooks.botThrown?.(b); }
      }
      b.s.m.animate(dt, b.v, t, {});
      if (Math.random() < dt * 10 && b.v > 9) this.fx.dust(p.clone().addScaledVector(tg, -0.8), 1);
      this.seat(b);
      if (!b.done && b.sAlong >= finS) { b.done = true; this.order.push(b); this.sfx('crowd', { vol: 0.5 }); this.hooks.botIn?.(b); }
    }
    if (!go) return null;
    // the crowd at the line cheers as riders come by
    if (heroS > finS - 60 && !this.cheered) { this.cheered = true; this.cheer(); }
    if (heroS >= finS && !this.heroIn) { this.heroIn = true; this.place = 1 + this.order.length; return 'finish'; }
    this.place = 1 + this.bots.filter((b) => b.sAlong > heroS).length;
    this.left = Math.max(0, finS - heroS);
    return null;
  }

  // a rider in the saddle (thrown: down in the snow beside the horse, then a spring back up into the saddle)
  seat(b) {
    const n = b.n;
    if (!n) return;
    const F = V(Math.sin(b.s.yaw), 0, Math.cos(b.s.yaw));
    n.pos.copy(b.s.pos).add(V(0, b.s.seatY - n.hips + 0.08, 0)).addScaledVector(F, 0.05);
    if (b.downT > 0) {
      const R = V(F.z, 0, -F.x), side = b.s.pos.clone().addScaledVector(R, 1.3);
      side.y = this.world.ground(side.x, side.z, b.s.pos.y + 2);
      const u = b.downT / (b.downT0 || 1.4), up = Math.min(1, Math.max(0, (0.35 - u) / 0.35));   // (the last third: up and in)
      if (u < 0.35 && !b.vaulting) { b.vaulting = true; this.play(b.n, 'Jump', 0.08); }
      if (u >= 0.35) b.vaulting = false;
      n.pos.copy(side).lerp(n.pos, up * up * (3 - 2 * up)); n.pos.y += Math.sin(up * Math.PI) * 0.6;
    }
    n.yaw = b.s.yaw; n.root.position.copy(n.pos); n.root.rotation.y = n.yaw;
    const hb = n.grunt ? null : n.bones;   // (the reins in the rider's hands)
    if (hb?.handL && hb?.handR && b.s.m && !b.s.m.reinHands) b.s.m.reinHands = () => (b.n === n && Math.hypot(n.pos.x - b.s.pos.x, n.pos.z - b.s.pos.z) < 0.6 ? [hb.handL.getWorldPosition(V(0, 0, 0)), hb.handR.getWorldPosition(V(0, 0, 0))] : null);
  }

  // the hero's mount and the rivals' horses: who's on them (for the finale)
  riders() { return this.bots.map((b) => ({ b, n: b.n, name: b.name })); }

  // ---- the finale. Past the line: the horses side by side (their riders down beside them), a bale of hay in front of
  // each as Kip comes along the row; further on, Ollo's kind of carpet for the first three
  podium() {
    const fin = this.finishI, n = this.P.length, i1 = Math.min(n - 1, fin + 4), i2 = Math.min(n - 1, fin + 6);
    const T = this.T[i1], A = V(T.z, 0, -T.x), base = this.side(i1, 0);
    const rows = [], W = this.world;
    for (let k = 0; k < 6; k++) { const p = base.clone().addScaledVector(A, -8 + k * 3.2); p.y = W.ground(p.x, p.z, p.y + 3); rows.push(p); }
    const face = Math.atan2(-T.x, -T.z);   // (facing back up the track, at the line)
    const c = this.side(i2, 0).addScaledVector(T, 6);
    // the carpet: deep red with a gold border and a pattern, three places on it (second, first, third)
    this.carpet ||= makeCarpet();
    this.carpet.position.copy(c).add(V(0, 0.14, 0)); this.carpet.rotation.y = Math.atan2(A.x, A.z) + Math.PI / 2;
    this.scene.add(this.carpet); this.finale.push(this.carpet);
    const spots = [0, -2.6, 2.6].map((o) => c.clone().addScaledVector(A, o).add(V(0, 0.2, 0)));   // first in the middle
    return { rows, face, spots, carpetAt: c, cam: base.clone().addScaledVector(T, -7).addScaledVector(A, 9).add(V(0, 3.4, 0)), look: base.clone().addScaledVector(T, 3).add(V(0, 1, 0)), camC: c.clone().addScaledVector(T, -7).add(V(0, 2.4, 0)), lookC: c.clone().add(V(0, 1.4, 0)), A, T };
  }

  // a bale in front of horse at p (facing yaw)
  bale(p, yaw) {
    const g = new THREE.Group(), [hay, fresh] = this.hayMats;
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 0.6), hay); b.position.y = 0.27; g.add(b);
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.08, 0.48), fresh); t.position.y = 0.56; g.add(t);
    g.position.copy(p).addScaledVector(V(Math.sin(yaw), 0, Math.cos(yaw)), 1.7); g.rotation.y = yaw + Math.PI / 2;
    this.scene.add(g); this.finale.push(g);
    this.fx.dust(g.position.clone(), 6, 0xc8b060);
    return g;
  }

  // Kip, come over to feed the horses
  kipNow(p) {
    if (!this.kip) {
      const n = this.npcs.build({ key: 'raceKip', name: 'KIP', h: 1.02, voice: 1.5, color: '#ff8a7a', idle: 'IdleRelaxed', noTalk: true, kid: true }, V(0, -100, 0), SkeletonUtils.clone(this.npcs.pristine.kip));
      if (n) { n.puppet = true; this.npcs.list.push(n); this.kip = n; }
    }
    if (this.kip) { this.kip.pos.copy(p); this.kip.root.position.copy(p); }
    return this.kip;
  }

  cheer() { for (const n of this.crowd || []) setTimeout(() => this.npcs.play(n, Math.random() < 0.6 ? 'Cheer' : 'Wave', 0.15), Math.random() * 600); }

  stop() {
    this.on = false; this.cheered = false; this.heroIn = false;
    for (const k of this.stinks || []) if (k.live) { k.live = false; this.hooks.squish?.(k); }
    this.stinks = [];
    for (const b of this.bots) { b.s.root.visible = false; b.s.blob.visible = false; this.hide(b.n); for (const h of b.hay || []) h.removeFromParent(); b.hay = []; }
    for (const x of this.finale || []) x.removeFromParent();
    this.finale = [];
    if (this.kip) this.hide(this.kip);
    for (const n of this.crowd || []) { n.pos.set(0, -100, 0); n.root.position.copy(n.pos); if (n.blob) n.blob.visible = false; }
  }

  // take the course down (its land, its solids) before a new one goes up
  teardown() {
    if (!this.annex) return;
    const W = this.world, grp = this.annex.group, kids = new Set(grp.children);
    W.annexes = W.annexes.filter((a) => a !== this.annex);
    for (const so of this.solids || []) W.removeSolid(so);
    // (the pines', trees' and cacti's solids: out of the grid too)
    const plants = new Set();
    for (const list of W.grid.values()) for (const so of list) if (so.im && kids.has(so.im)) plants.add(so);
    for (const so of plants) W.removeSolid(so);
    W.disposeGroup(grp, this.scene);   // (its terrain, fences, logs, houses, flag: freed; shared plant shapes and materials kept)
    W.group.remove(grp);
    this.solids = [];
    this.annex = null; this.built = false;
  }
}

// the ship that carries you there: a broad hull, a deck, a mast with a big square sail (Mossgrove green), a stern
// castle, rails
// ---------------------------------------------------------------- the trireme and the jetty at the river's mouth
Race.prototype.setShip = function (root) {
  this.ship = root;
  root.visible = false;
  this.scene.add(root);
  root.updateMatrixWorld(true);
  this.banks = [];
  for (const side of ['L', 'R']) for (let b = 0; b < 3; b++) { const o = root.getObjectByName(`Ship_Oars${side}${b}`); if (o) this.banks.push({ o, s: side === 'R' ? 1 : -1, b, r0: o.rotation.clone() }); }
  this.stalls = [0, 1, 2, 3, 4, 5].map((i) => root.getObjectByName(`Ship_Stall${i}`)?.position.clone() || V((i % 2 ? 1 : -1) * 1.1, 2.1, -8 + Math.floor(i / 2) * 7));
  this.gang = root.getObjectByName('Ship_Gang')?.position.clone() || V(3, 2.1, -4);
};
// the ship where it is: gently rocking; k: how hard the oars pull (0 shipped, 1 rowing)
Race.prototype.shipAt = function (pos, yaw, t, k = 0) {
  const s = this.ship;
  s.visible = true;
  s.position.set(pos.x, Math.sin(t * 1.1) * 0.15, pos.z);
  s.rotation.set(Math.sin(t * 0.7) * 0.015, yaw, Math.sin(t * 0.9) * 0.02, 'YXZ');
  const ph = t * 1.7 * Math.PI * 2 / 3;
  for (const { o, s: sd, b, r0 } of this.banks) {
    const p = ph + b * 0.5;
    o.rotation.set(r0.x, r0.y + sd * 0.28 * Math.cos(p) * k, r0.z + sd * (0.16 * Math.sin(p) + 0.04) * k);
  }
  s.updateMatrixWorld(true);
};
Race.prototype.stallAt = function (i) { return this.ship.localToWorld(this.stalls[i % 6].clone()); };
Race.prototype.gangAt = function () { return this.ship.localToWorld(this.gang.clone()); };
// a horse in its stall (or anywhere: at p), standing, as the ship moves
Race.prototype.aboard = function (m, p, yaw, dt, t, sp = 0) {
  m.pos.copy(p); m.yaw = yaw; m.root.visible = true; m.sync(); m.m.animate(dt, sp, t, {});
};
// the jetty: from Mossgrove's bank where the river meets the sea, out to water deep enough for the trireme, which
// rides at anchor beside its end (side on, its gangway toward the jetty)
Race.prototype.port = function () {
  if (this._port) return this._port;
  const W = this.world, R = W.river, n = R.length;
  const T = (p) => W.terrain(p.x, p.z), gw = this.gang;
  // the trireme at anchor off the jetty's end, side on, its gangway toward it
  const anchor = (E, dir) => {
    const yaw = Math.atan2(dir.z, -dir.x), off = V(gw.x * Math.cos(yaw) + gw.z * Math.sin(yaw), 0, -gw.x * Math.sin(yaw) + gw.z * Math.cos(yaw));
    const A = E.clone().addScaledVector(dir, 1.2).sub(off); A.y = 0;
    return { A, yaw };
  };
  // ...and all of it on the water: the hull (ram to stern) over 2 m and more, the oars out each side over water
  const clear = ({ A, yaw }) => {
    const f = V(Math.sin(yaw), 0, Math.cos(yaw)), s = V(f.z, 0, -f.x);
    for (let l = -22; l <= 22; l += 2.75) for (const w of Math.abs(l) <= 12 ? [-9, -4.5, 0, 4.5, 9] : [-3, 0, 3]) {
      const t = T(A.clone().addScaledVector(f, l).addScaledVector(s, w));
      if (t > (Math.abs(w) <= 3 ? -2 : 0)) return false;
    }
    return true;
  };
  // the bank where the river meets the sea: its last stretch can run on out over the shallows (and its own bed is low
  // all the way up), so walk back up the river, bend by bend, to the first dry ground beside it; from there a jetty
  // down the river, straight across, or between, out past the shallows to where the whole ship fits: the shortest
  let best = null;
  for (let k = n - 1; k >= 5 && !best; k--) {
    const M = V(R[k][0], 0, R[k][1]), o = M.clone().sub(V(R[k - 5][0], 0, R[k - 5][1])).setY(0).normalize(), sd = V(o.z, 0, -o.x);
    for (const s of [1, -1]) {
      let S = null;
      for (let w = 6; w <= 60 && !S; w += 2) { const p = M.clone().addScaledVector(sd, s * w); if (T(p) >= 1.2) S = p; }
      if (!S) continue;
      const across = sd.clone().multiplyScalar(-s);
      for (const dir of [o, across, o.clone().add(across).normalize()]) {
        const E = S.clone();
        for (let d = 1; d <= 120; d++) {
          E.addScaledVector(dir, 1);
          if (T(E) > -3.2) continue;
          const an = anchor(E, dir);
          if (clear(an)) { if (!best || d < best.d) best = { S, E, out: dir, d, ...an }; break; }
        }
      }
    }
  }
  if (!best) {   // (nowhere fits: the old way, back up the river's line to dry land and out to deep water)
    const M = V(R[n - 1][0], 0, R[n - 1][1]), out = M.clone().sub(V(R[n - 6][0], 0, R[n - 6][1])).setY(0).normalize(), S = M.clone();
    for (let k = 0; k < 120 && T(S) < 1.2; k++) S.addScaledVector(out, -1);
    const E = S.clone();
    for (let k = 0; k < 220 && T(E) > -3.2; k++) E.addScaledVector(out, 1);
    best = { S, E, out, ...anchor(E, out) };
  }
  const { S, E, out, yaw, A } = best;
  S.y = W.ground(S.x, S.z, 20); E.y = 1.4;
  // the jetty: boards on posts, solid to walk on
  const g = new THREE.Group(), wood = W.M.wood, len = S.distanceTo(V(E.x, S.y, E.z)), mid = S.clone().lerp(E, 0.5), jy = Math.max(1.4, S.y);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.3, len), wood);
  deck.position.set(mid.x, jy - 0.15, mid.z); deck.rotation.y = Math.atan2(out.x, out.z); g.add(deck);
  for (let d = 0; d <= len; d += 3) for (const sd of [-1, 1]) {
    const p = S.clone().addScaledVector(out, d).add(V(out.z * sd * 1.5, 0, -out.x * sd * 1.5));
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4, 0.3), wood); post.position.set(p.x, jy - 2, p.z); g.add(post);
  }
  W.group.add(g);
  W.addBox(mid.x, mid.z, 1.6, len / 2, Math.atan2(out.x, out.z), jy - 4, jy);
  this._port = { S, E: E.setY(jy), A, out, yaw, jy };
  return this._port;
};
// the gangway from the jetty's end up to the deck (shown while boarding)
// at anchor (open play) something to stand on: the deck in 2 m sections down its taper, the raised poop deck at the stern
// (a jump up), a rail each side you can hop, and the gangway from the jetty's end in steps. Built for the ship's steady
// pose (shipAt with t 0), and taken away whenever it's out of sight or sailing
const DECK = { y: 2.1, rail: 3.05, poop: { y: 3.03, x: 2.2, z0: -17.5, z1: -12 },
  w: [[-12, 1.8], [-10.2, 2.1], [-8.4, 2.2], [-6.6, 2.4], [-4.8, 2.5], [-3, 2.6], [-1.2, 2.7], [6, 2.7], [7.8, 2.6], [9.6, 2.5], [11.4, 2.3], [13.2, 2.1], [15, 1.8], [16.8, 1.4]] };
const deckHalf = (z) => { const w = DECK.w; for (let i = 1; i < w.length; i++) if (z <= w[i][0]) { const [z0, a] = w[i - 1], [z1, b] = w[i]; return a + (b - a) * (z - z0) / (z1 - z0); } return w[w.length - 1][1]; };
Race.prototype.anchorSolids = function (on) {
  if (!!this.anchorSo === !!on) return;
  const W = this.world;
  if (!on) { for (const so of this.anchorSo) W.removeSolid(so); this.anchorSo = null; return; }
  const sh = this.ship; sh.updateMatrixWorld(true);
  const yaw = sh.rotation.y, out = [];
  const box = (x, z, hx, hz, y0, y1) => { const c = sh.localToWorld(V(x, 0, z)); out.push(W.addBox(c.x, c.z, hx, hz, yaw, c.y + y0, c.y + y1)); };
  for (let z = DECK.poop.z1; z < 16.8; z += 2) {
    const hz = Math.min(1, (16.8 - z) / 2), hx = Math.min(deckHalf(z), deckHalf(z + hz * 2)) - 0.05;
    box(0, z + hz, hx, hz, DECK.y - 1.2, DECK.y);   // (the deck)
    for (const sd of [-1, 1]) {   // (the rail: a hop, not a step; open where the gangway comes aboard)
      if (sd === Math.sign(this.gang.x) && Math.abs(z + hz - this.gang.z) < hz + 0.6) continue;
      box(sd * (hx + 0.12), z + hz, 0.12, hz, DECK.y, DECK.rail);
    }
  }
  const P = DECK.poop; box(0, (P.z0 + P.z1) / 2, P.x, (P.z1 - P.z0) / 2, DECK.y - 1.2, P.y);
  { const gx = this.gang.x, s = Math.sign(gx) || 1; box(gx - s * 0.7, this.gang.z, 0.75, 1.1, DECK.y - 1.2, DECK.y); }   // (the landing: gangway to deck, no sea between)
  // the gangway, jetty end to the deck, in steps no taller than a stride
  const a = this._port.E.clone(), b = this.gangAt(), n = Math.max(3, Math.ceil(a.distanceTo(b) / 0.7)), gy = Math.atan2(b.x - a.x, b.z - a.z), half = a.distanceTo(b) / n / 2 + 0.05;
  for (let i = 0; i < n; i++) { const c = a.clone().lerp(b, (i + 0.5) / n), top = a.y + (b.y - a.y) * (i + 1) / n; out.push(W.addBox(c.x, c.z, 1.1, half, gy, top - 0.5, top)); }
  this.anchorSo = out;
};
Race.prototype.plank = function (on) {
  if (!this.gangway) {
    this.gangway = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.18, 1), this.world.M.wood);
    this.scene.add(this.gangway);
  }
  this.gangway.visible = !!on;
  if (!on) return;
  const a = this._port.E.clone(), b = this.gangAt();
  this.gangway.position.copy(a).lerp(b, 0.5);
  this.gangway.scale.z = a.distanceTo(b);
  this.gangway.lookAt(b);
};

export function makeShip() {
  const g = new THREE.Group(), hullM = ps1Mat({ color: 0x6a4428 }), deckM = ps1Mat({ color: 0xa07848 }), sailM = ps1Mat({ color: 0xe8e0c8, side: THREE.DoubleSide }), trim = ps1Mat({ color: 0x3f7a34 });
  const shape = new THREE.Shape();
  shape.moveTo(-2.4, -6); shape.lineTo(2.4, -6); shape.lineTo(2.8, 2); shape.quadraticCurveTo(2.4, 6.5, 0, 8.5); shape.quadraticCurveTo(-2.4, 6.5, -2.8, 2); shape.lineTo(-2.4, -6);
  const hull = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 2.4, bevelEnabled: false }), hullM);
  hull.rotation.x = Math.PI / 2; hull.position.y = 1.6; g.add(hull);
  const deck = new THREE.Mesh(new THREE.ShapeGeometry(shape), deckM); deck.rotation.x = -Math.PI / 2; deck.position.y = 1.62; g.add(deck);
  const band = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.3, bevelEnabled: false }), trim); band.rotation.x = Math.PI / 2; band.position.y = 1.0; band.scale.set(1.02, 1.02, 1); g.add(band);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 11, 6), hullM); mast.position.set(0, 7, 1.5); g.add(mast);
  const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 6.4, 5), hullM); yard.rotation.z = Math.PI / 2; yard.position.set(0, 10.6, 1.5); g.add(yard);
  const sail = new THREE.Mesh(new THREE.PlaneGeometry(6, 5.2, 4, 3), sailM); sail.position.set(0, 7.9, 1.62); g.add(sail);
  const stripe = new THREE.Mesh(new THREE.PlaneGeometry(6, 0.9), trim); stripe.position.set(0, 7.9, 1.6); stripe.material.side = THREE.DoubleSide; g.add(stripe);
  const castle = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.4, 3), deckM); castle.position.set(0, 2.3, -4.4); g.add(castle);
  for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.6, 9), hullM); r.position.set(s * 2.5, 2.0, 1); g.add(r); }
  g.userData.deckY = 1.62;
  return g;
}

// the winners' carpet: deep red, a gold border, a row of gold diamonds (8 x 3.4 m)
export function makeCarpet() {
  const cv = document.createElement('canvas'); cv.width = 48; cv.height = 24;
  const x = cv.getContext('2d');
  x.fillStyle = '#7a1420'; x.fillRect(0, 0, 48, 24); x.fillStyle = '#d8a030'; x.fillRect(0, 0, 48, 2); x.fillRect(0, 22, 48, 2); x.fillRect(0, 0, 2, 24); x.fillRect(46, 0, 2, 24);
  x.fillStyle = '#e8c060'; for (let k = 0; k < 6; k++) { x.beginPath(); x.moveTo(6 + k * 7, 12); x.lineTo(9 + k * 7, 7); x.lineTo(12 + k * 7, 12); x.lineTo(9 + k * 7, 17); x.fill(); }
  const tex = new THREE.CanvasTexture(cv); tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter;
  return new THREE.Mesh(new THREE.BoxGeometry(8, 0.12, 3.4), ps1Mat({ map: tex }));
}

function chequer() {
  const c = document.createElement('canvas'); c.width = 32; c.height = 4;
  const x = c.getContext('2d');
  for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#f4f0e0'; x.fillRect(i * 2, j * 2, 2, 2); }
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
  return ps1Mat({ map: t });
}
