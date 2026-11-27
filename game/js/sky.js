// Act 2: the sky base that forms over the old keep once the three beasts fall, and what waits in it.
// The base is a fixed run of rooms on the keep's machinery (dungeon.js), 800 m up:
//   entry     - the landing; the lift beam goes back down
//   bootvault - the Float Boots in a big chest on a ledge: chain up to it, or shoot the eye to drop the ladder
//   floatgap  - a gap no jump clears: hold jump in the air to float across (it drinks magic)
//   wisp      - the Storm Wisp over a ring of floor: its gusts blow you off; a fire arrow to its lantern drops
//               it on the middle platform, which only floating reaches. Its chest holds the Quake Hammer
//   pegs      - pegs block the way on: pound them flat
//   heavy     - a heavy floor switch only a pound presses
//   combo     - float out to the island, pound its switch
//   shell     - the Iron Shell: blades and arrows clank off; a pound flips it on its back
//   shade     - the hero's dark mirror. It copies you and parries the sword; a pound floors it. At half health
//               the floor breaks into islands: float between them; a fire arrow or its own beam sent back opens it up
// No soft locks: magic always creeps back to one fire arrow's worth, every pit puts you back at the door,
// a bridge rises to the wisp's platform once it falls, and the shade's islands are a short float apart.
import * as THREE from 'three';
import { ps1Mat, tiledCyl } from './ps1.js';
import { mulberry32 } from './noise.js';
import { Keep, DIRS, HALF, LEDGE, KINDS, P, SEAM } from './dungeon.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const wrap = (a) => (Number.isFinite(a) ? a - Math.PI * 2 * Math.round(a / (Math.PI * 2)) : 0);
export const SKY_Y = 800;
let CARPET = null;
const carpetMat = () => (CARPET ||= ps1Mat({ color: 0x8a1a2a }));   // (a red runner: solid ground the way in)
// how far a heavy switch's plate sinks (model units): its face comes to rest 0.04 above the stone ring's inner floor
// (z 0.04), never on it, so the two never fight; the plate's face is at 0.2 raised, the ring's rim at 0.18
const PLATE_SINK = 0.12;
const NAMES = { entry: 'SKY LANDING', maproom: 'COMPASS HALL', pegwalls: 'THREE GATES', eye: 'WATCHING HALL', crystal: 'CRYSTAL SPIRE', wind: 'GALE WALK', trial: 'SINKING STONES',
  swing: 'LANTERN HALL', twist: 'TURNING HALL', chasm: 'CLOUD CHASM', lever: 'DRAWBRIDGE', bootvault: 'BOOT VAULT', floatgap: 'THE DRIFT', wisp: 'STORM HALL', pegs: 'PEG HALL',
  heavy: 'WEIGHT ROOM', window: 'LANTERN WINDOW', chains: 'CHAIN HALL', combo: 'THE ANVIL', shell: 'IRON NEST', shade: 'MIRROR HALL' };
// twenty halls, the keep's own puzzles among them made harder (skeletons, archers, shorter timers, stronger gusts), and
// the long lantern hall. The map and compass wait in the Compass Hall: light every torch and the chest shows
const ORDER = ['entry', 'maproom', 'bootvault', 'floatgap', 'eye', 'wisp', 'pegs', 'pegwalls', 'crystal', 'heavy', 'wind', 'window', 'trial', 'swing', 'chains',
  'twist', 'combo', 'chasm', 'lever', 'shell', 'shade'];
const STRAIGHT = new Set(['pegwalls', 'floatgap', 'window', 'combo', 'lever', 'wind', 'twist', 'chasm', 'swing', 'trial']);   // (pit halls run straight through)
const LONG = new Set(['swing']);
const BIG = new Set(['wisp', 'shade']);   // (11 m halls: never side by side)
const BARRED = new Set(['eye', 'crystal', 'wisp', 'heavy', 'window', 'combo']);   // (their way out opens when they're solved)
// door out of each room; the mirror hall's is the boss door (its key is up the chain hall's balcony); the lantern
// window's bars lift when its high brazier burns

// the boss record the enemy system hits (sword, arrows, reflected bolts all land in onHit)
function bossRecord(boss, kind, T, pos, root, mats, centerY) {
  const e = { isBoss: true, boss, kind, T: { r: 0.9, scale: 1, h: 2.4, biome: 0, goo: 0x9a40ff, heavy: true, ...T }, pos, vel: V(0, 0, 0), vy: 0, yaw: 0,
    hp: 1, state: 'dormant', dead: true, flash: 0, guarding: false, mats, root };
  Object.defineProperty(e, 'center', { get: () => pos.clone().add(V(0, centerY(), 0)) });
  return e;
}

export class SkyBase extends Keep {
  init(opts) {
    Object.assign(this.names, NAMES);
    this.sky = opts.skyTpl;
    this.roomH = { wisp: 11, shade: 11, shell: 9 };
    this.wallH = { wisp: 11 };   // the storm hall: room over the wisp's head
    this.exitText = 'E / A  RIDE THE BEAM DOWN';
    this.pegs = [];
    this.plates = [];
    this.steps = [];
    this.tiles = [];
    // the keep's rooms, harder up here: the eye hall's chest is gems (the map is the Compass Hall's), the turning hall's
    // secret is magic (the boss key is the chain hall's), crystals hold the bars 6 s, the stones sink sooner, gusts shove harder
    Object.assign(this, { eyeChest: 'gems', twistChest: 'magic', crystalT: 6, trialK: 0.8, windK: 1.35 });
  }

  // the halls on the grid: a seeded walk that never crosses itself, pit halls straight through, the lantern hall two
  // cells long, the two 11 m halls never side by side
  gen(seed) {
    for (let attempt = 0; attempt < 400; attempt++) {
      const R = mulberry32(seed * 31 + 5 + attempt * 977);
      const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
      const rooms = [{ type: 'entry', gx: 0, gz: 0, din: 0 }], used = new Set(['0,0']), big = new Set();
      let ok = true, dir = 0;
      for (let i = 1; i < ORDER.length && ok; i++) {
        const prev = rooms[i - 1], type = ORDER[i], long = LONG.has(type);
        const opts = STRAIGHT.has(prev.type) || prev.type === 'entry' ? [dir] : shuffle([dir, (dir + 1) % 4, (dir + 3) % 4]);
        ok = false;
        for (const d of opts) {
          const bx = prev.long ? prev.ex : prev.gx, bz = prev.long ? prev.ez : prev.gz;
          const gx = bx + DIRS[d][0], gz = bz + DIRS[d][1], ex = gx + DIRS[d][0], ez = gz + DIRS[d][1];
          if (used.has(`${gx},${gz}`) || (long && used.has(`${ex},${ez}`))) continue;
          const lx = long ? ex : gx, lz = long ? ez : gz;
          if (STRAIGHT.has(type) && used.has(`${lx + DIRS[d][0]},${lz + DIRS[d][1]}`)) continue;   // (its straight way out must be free)
          if (BIG.has(type) && DIRS.some(([x, z]) => big.has(`${gx + x},${gz + z}`))) continue;
          rooms.push(long ? { type, gx, gz, din: d, long, ex, ez } : { type, gx, gz, din: d });
          used.add(`${gx},${gz}`); if (long) used.add(`${ex},${ez}`);
          if (BIG.has(type)) big.add(`${gx},${gz}`);
          prev.dout = d; dir = d; ok = true;
          break;
        }
      }
      if (!ok) continue;
      rooms[rooms.length - 1].dout = -1;
      this.rooms = rooms;
      this.doors = rooms.slice(0, -1).map((r, i) => ({ a: i, b: i + 1, d: r.dout, req: rooms[i + 1].type === 'shade' ? 'boss' : BARRED.has(r.type) ? 'barred' : 'open' }));
      this.R = R;
      this.attempts = attempt + 1;
      return;
    }
    throw new Error('sky base: no layout');
  }

  // (the keep's build, minus the gate out: the landing has the lift beam instead)
  build() {
    this.rooms.forEach((r, i) => { r.i = i; r.c = this.center(r); r.h = this.roomH[r.type] || HALF; r.hl = r.long ? P / 2 + r.h : r.h; r.name = this.names[r.type]; r.solved = false; r.visited = false; });
    for (const dr of this.doors) {
      const a = this.rooms[dr.a], b = this.rooms[dr.b];
      (a.doorSides ||= {})[dr.d] = dr;
      (b.doorSides ||= {})[(dr.d + 2) % 4] = dr;
      dr.ra = a; dr.rb = b;
    }
    for (const r of this.rooms) if (r.type === 'window') {   // the lantern window: a square recess high in a side wall
      const sg = this.freeSide(r, 1) || 1, f = DIRS[r.din];
      r.niche = { sg, d: DIRS.findIndex((d) => d[0] === sg * f[1] && d[1] === -sg * f[0]), p: this.L(r, sg * HALF, 0.4), w: 2.2, y0: 4.2, y1: 6.3 };
    }
    for (const r of this.rooms) this.buildShell(r);
    for (const dr of this.doors) this.buildDoor(dr);
    for (const r of this.rooms) this['room_' + r.type]?.(r);
    this.cleanLamps();
    // clouds drifting under the open floors
    const cm = ps1Mat({ color: 0xf2f4ff, transparent: true, opacity: 0.85, fog: true });
    for (const r of this.rooms) if (this.PITS.has(r.type)) for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), cm);
      m.scale.set(rnd(2.5, 4.5), rnd(0.8, 1.3), rnd(2, 3.5));
      m.position.set(r.c.x + rnd(-r.h, r.h), this.Y - rnd(5, 12), r.c.z + rnd(-r.h, r.h));
      m.userData.drift = rnd(0.3, 0.7);
      this.group.add(m);
      (this.clouds ||= []).push(m);
    }
  }

  // a slab in room-local terms (u across, w along the way in)
  bx(r, su, h, sw, mat, u, w, y, solid = true) {
    const p = this.L(r, u, w, y), along = DIRS[r.din][0] === 0;
    return along ? this.box(su, h, sw, mat, p.x, p.y, p.z, solid) : this.box(sw, h, su, mat, p.x, p.y, p.z, solid);
  }

  skyProp(name, p, yaw = 0, s = 1) {
    const o = this.sky[name].clone();
    o.position.copy(p);
    o.rotation.y = yaw;
    o.scale.setScalar(s);
    this.group.add(o);
    return o;
  }

  // goblin archers among the skeletons: up on a balcony on a side wall with no door (base: where its pillars stand,
  // 0 on the room's floor, -LEDGE down in a pit), or standing on a floor or a ledge
  freeSide(r, prefer = 1) {
    const f = DIRS[r.din], at = (sg) => DIRS.findIndex((d) => d[0] === sg * f[1] && d[1] === -sg * f[0]);
    for (const sg of [prefer, -prefer]) if (!r.doorSides?.[at(sg)]) return sg;
    return 0;
  }
  archerUp(r, w, base = 0, prefer = 1) {
    const s = this.freeSide(r, prefer);
    if (!s) return 0;
    this.balcony(r, s * 6.4, w, 4.0, base, s * 5.2);
    (r.archers ||= []).push(this.L(r, s * 6.7, w, 4.0));
    return s;
  }
  archerAt(r, u, w, y = 0) { (r.archers ||= []).push(this.L(r, u, w, y)); }

  // ---------------------------------------------------------------- rooms
  room_entry(r) {
    for (const [u, w] of [[-5, -2], [5, -2], [-5, 4], [5, 4]]) { this.prop('Pillar', this.L(r, u, w), 0, 1.2); this.cyl(this.L(r, u, w), 0.85, 6); }
    for (const s of [-1, 1]) this.banner(this.L(r, s * 7.4, 1, 3.5), this.yawIn(r) + s * Math.PI / 2);
    const pad = this.L(r, 0, -4.5);
    this.skyProp('Lift', pad, 0, 0.9);
    this.beamAt(pad);
    r.exitDoor = { pos: pad, outside: true };
  }

  // a soft column of light standing on a lift pad
  beamAt(p) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 9, 12, 1, true),
      ps1Mat({ color: 0xbfe8ff, emissive: true, transparent: true, additive: true, opacity: 0.35, side: THREE.DoubleSide, fog: false }));
    m.position.copy(p).add(V(0, 4.5, 0));
    this.group.add(m);
    (this.beams ||= []).push(m);
  }

  // the Compass Hall: the keep's torch room (a plain arrow through the brazier's flame catches; carry it to each cold
  // torch on the walls), and when every torch burns the map and compass show in their chest
  room_maproom(r) {
    this.room_torch(r);
    this.chestAt(r, -4.6, 4.6, 'map');
    r.chest.hidden = true; r.chest.o.visible = false; r.chest.solid.off = true; r.torchChest = true;
    this.archerAt(r, 5.5, 6.5);
  }

  // the keep's halls, harder: an archer watching each
  room_eye(r) { super.room_eye(r); this.archerAt(r, 5.5, 6.5); }
  room_crystal(r) { super.room_crystal(r); this.archerAt(r, -5.5, 6.5); }
  room_twist(r) { super.room_twist(r); this.archerAt(r, 5.5, -6.5); }

  // the Gale Walk up here: the walk breaks off over the clouds, six metres too far to float with the gusts shoving you
  // off; the Chainshot bites the ringed post across the gap and hauls you over
  room_wind(r) {
    const M = this.M, along = DIRS[r.din][0] === 0;
    const seg = (w0, w1) => { const p = this.L(r, 0, (w0 + w1) / 2); (along ? this.box(3.6, 1, w1 - w0, M.floor, p.x, this.Y - 0.5, p.z) : this.box(w1 - w0, 1, 3.6, M.floor, p.x, this.Y - 0.5, p.z)).m.position.y -= SEAM * 2; };
    seg(-HALF - 1, -2.2); seg(3.8, HALF + 1);
    for (const w of [-7.5, 7.5]) {   // landings at both doors
      const p = this.L(r, 0, w);
      if (along) this.box(HALF * 2 + 2, 1, 2, M.floor, p.x, this.Y - 0.5, p.z); else this.box(2, 1, HALF * 2 + 2, M.floor, p.x, this.Y - 0.5, p.z);
    }
    r.posts = [];
    for (const [u, w] of [[-1.3, -5.6], [1.3, -3.3], [-1.3, 5.6]]) {
      const p = this.L(r, u, w);
      this.prop('Pillar', p, 0, 0.55);
      this.cyl(p, 0.45, 6);
      r.posts.push({ u, w });
    }
    this.grapplePost(r, 0.9, 4.9, 0, 0, 4.3);
    r.gust = 0; r.gustDir = 1;
    this.windAir = true;   // (up here the gusts take you in the air too: no floating across)
  }

  // Three Gates: three walls across the hall, each sunk by its own peg (its colour on both), and only two stay down: pound
  // a third peg and the oldest wall comes back up, its peg with it. The first wall's peg and the last wall's wait by the way
  // in, the middle wall's between the first two walls: the order is the puzzle (first, last, then middle)
  room_pegwalls(r) {
    const M = this.M, along = DIRS[r.din][0] === 0, cols = [0xff5a4a, 0x5aff7a, 0x5a9aff];
    r.gates = []; r.order = [];
    [-3, 1.5, 5.5].forEach((w, i) => {
      const p = this.L(r, 0, w, 1.7);
      const b = along ? this.box(HALF * 2, 3.4, 0.8, M.wall, p.x, p.y, p.z) : this.box(0.8, 3.4, HALF * 2, M.wall, p.x, p.y, p.z);
      const band = new THREE.Mesh(along ? new THREE.BoxGeometry(HALF * 2 + 0.02, 0.28, 0.84) : new THREE.BoxGeometry(0.84, 0.28, HALF * 2 + 0.02), ps1Mat({ color: cols[i], emissive: true }));
      band.position.set(0, 0.95, 0);
      b.m.add(band);
      r.gates.push({ i, w, m: b.m, s: b.s, y0: b.m.position.y, down: false, k: 0 });
    });
    for (const [u, w, gi] of [[-4.6, -5.6, 0], [4.6, -5.6, 2], [0, -0.8, 1]]) {
      const p = this.L(r, u, w), o = this.skyProp('Peg', p, 0, 1.25);
      const solid = this.world.addCyl(p.x, p.z, 0.42, this.Y - 1, this.Y + 1.2, { mat: 'wood' });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.82, 16).rotateX(-Math.PI / 2), ps1Mat({ color: cols[gi], emissive: true }));
      ring.position.copy(p).add(V(0, 0.06, 0));
      this.group.add(ring);
      (this.gatePegs ||= []).push({ r, p, o, solid, down: false, sink: 0, gate: gi });
    }
  }

  room_bootvault(r) {
    const M = this.M;
    // a stone ledge on the far left, far too high to jump; the big chest waits up there
    this.bx(r, 3.4, LEDGE, 5.5, M.wall, -6.3, 4.5, LEDGE / 2);
    this.bx(r, 3.6, 0.22, 5.7, M.trim, -6.3, 4.5, LEDGE - 0.11 + SEAM * 2, false);   // (the lip, flush with the top: what stands up there stands on it)
    this.chestAt(r, -6.5, 5.2, 'boots', true, LEDGE);
    // two ways up: bite the post on the ledge, or shoot the eye and the ladder drops
    this.grapplePost(r, -6.3, 2.6, LEDGE, -6.0, 3.5);
    const f = DIRS[r.din], lp = this.L(r, -4.45, 6.4);
    const o = this.prop('Ladder', lp, Math.atan2(-f[1], f[0]), 1);
    o.scale.y *= (LEDGE + 0.4) / 4.2;   // (just over the lip)
    r.ladder = { o, y0: lp.y, up: LEDGE - 0.5, y: LEDGE - 0.5, base: this.L(r, -3.95, 6.4), top: this.L(r, -5.5, 6.4, LEDGE), fell: false };
    o.position.y = lp.y + r.ladder.y;
    r.eyes = [this.eye({ p: this.L(r, 4.5, -HALF + 0.05, 4.3), yaw: this.yawIn(r) }, false)];
    r.spawn = [[3, -3], [4, 3]];
    this.archerAt(r, -7.2, 6.9, LEDGE);   // an archer up on the ledge, by the boots
  }

  // the chain hall: lanterns on chains over the drop, a ladder back up from the catwalk below, the boss chest
  // on the balcony the second chain climbs to
  room_chains(r) {
    this.balconyChest = 'boss';
    this.room_swing(r);
    this.balconyChest = null;
    if (r.long) this.grapplePost(r, -6.2, -1.9, 4.0, -6.0, -0.5); else this.grapplePost(r, -6.2, 1.2, 4.0, -6.0, 2.6);   // (or bite this post and zip up)
    if (!r.long && this.freeSide(r, 1) === 1) this.archerUp(r, -1.5, -LEDGE, 1);   // an archer across the pit from the chest
  }

  room_floatgap(r) {
    const M = this.M;
    this.bx(r, HALF * 2 + 2, 1, 5, M.floor, 0, -6.5, -0.5);
    this.bx(r, HALF * 2 + 2, 1, 6, M.floor, 0, 6, -0.5);
    this.bx(r, 2.6, 0.04, 6, carpetMat(), 0, 6, 0.02, false);
    this.archerUp(r, 5.6, 0);   // an archer on a balcony over the far side, loosing at you as you float over
    // a few stones hanging in the gap (no footing, just a sense of the drop)
    for (const [u, w, y] of [[-4, 0, -2.5], [3.5, 1.5, -3.5], [0.5, -1, -6]]) {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.9, 0), M.wall);
      m.position.copy(this.L(r, u, w, y));
      this.group.add(m);
    }
  }

  room_wisp(r) {
    const M = this.M, c = r.c, Y = this.Y;
    // the middle platform: raised, ringed by a pit too wide to jump
    const col = new THREE.Mesh(tiledCyl(2.3, 1.8, 14, 10), M.wall);
    col.position.set(c.x, Y + 0.9 - 7, c.z);
    this.group.add(col);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(2.45, 2.35, 0.3, 10), M.trim);
    cap.position.set(c.x, Y + 0.75, c.z);
    this.group.add(cap);
    this.world.addCyl(c.x, c.z, 2.35, Y - 30, Y + 0.9);
    r.top = V(c.x, Y + 0.9, c.z);
    for (const s of [1, -1]) { const cn = this.box(4.6, 1, 4.6, M.floor, c.x + s * 9.0, Y - 0.5, c.z + s * 9.0); cn.m.position.y -= SEAM * 2; }   // (under the ring's slabs where they overlap: no z-fighting)
    // the ring: four slabs between 7 and 9.6 out; past it, another drop to the walls
    this.box(19.2, 1, 2.6, M.floor, c.x, Y - 0.5, c.z + 8.3);
    this.box(19.2, 1, 2.6, M.floor, c.x, Y - 0.5, c.z - 8.3);
    this.box(2.6, 1, 14, M.floor, c.x + 8.3, Y - 0.5, c.z);
    this.box(2.6, 1, 14, M.floor, c.x - 8.3, Y - 0.5, c.z);
    for (const d of Object.keys(r.doorSides || {})) {   // footbridges from the doors to the ring
      const [dx, dz] = DIRS[d];
      const fb = dx === 0 ? this.box(4.6, 1, 3.4, M.floor, c.x, Y - 0.5, c.z + dz * 10.1) : this.box(3.4, 1, 4.6, M.floor, c.x + dx * 10.1, Y - 0.5, c.z);
      fb.m.position.y -= SEAM * 2;   // (under the ring's edge and the passage's end)
      if (dx === 0) this.box(2.4, 0.04, 3.4, carpetMat(), c.x, Y + 0.02, c.z + dz * 10.1, false); else this.box(3.4, 0.04, 2.4, carpetMat(), c.x + dx * 10.1, Y + 0.02, c.z, false);
    }
    // the steps that rise to the platform once the wisp falls (out-door side)
    const [ox, oz] = DIRS[r.dout];
    for (let k = 0; k < 4; k++) {
      const d = 6.3 - k * 1.05, y = Y - 0.5 + (k + 1) * 0.22;
      const m = ox === 0 ? this.box(2.6, 1, 1.1, M.trim, c.x, y, c.z + oz * d) : this.box(1.1, 1, 2.6, M.trim, c.x + ox * d, y, c.z);
      m.s.off = true;
      m.m.visible = false;
      m.y1 = y;
      this.steps.push({ ...m, r, k, y, show: 0 });
    }
    this.chestAt(r, 0, 0, 'hammer', true, 0.9);
    const ch = r.chest;
    ch.p.set(c.x, Y + 0.9, c.z);
    ch.o.position.copy(ch.p);
    ch.hidden = true; ch.o.visible = false; ch.solid.off = true;
  }

  room_pegs(r) {
    // three fat pegs stand in the passage out
    const [dx, dz] = DIRS[r.dout];
    for (const u of [-1.2, 0, 1.2]) {
      const w = HALF + 1.4;
      const p = V(r.c.x + dx * w + (dx === 0 ? u : 0), this.Y, r.c.z + dz * w + (dx === 0 ? 0 : u));
      const o = this.skyProp('Peg', p, 0, 1.25);
      const solid = this.world.addCyl(p.x, p.z, 0.42, this.Y - 1, this.Y + 1.2, { mat: 'wood' });
      this.pegs.push({ r, p, o, solid, down: false, sink: 0 });
    }
    // two cold braziers you can stand on: fire arrows light them (then they burn you), and both lit, a red gem chest
    // shows in the middle of the hall
    for (const [u, w] of [[-5, 5], [5, 5]]) this.standBrazier(r, this.L(r, u, w), 1);
    this.chestAt(r, 0, 1.5, 'gems');
    r.chest.hidden = true; r.chest.o.visible = false; r.chest.solid.off = true; r.brazChest = true;
    r.crabs = [[-3, 2], [3, 2], [0, -2]];
    this.archerAt(r, -6.2, 2.5);
  }

  // the lantern window: a pit with a pillar in the middle. Pound the plate by the door in and steps rise to the
  // pillar's top; from up there (only from there: the window's iron grate turns low shots) a fire arrow lights the
  // brazier in the high window, and the bars on the far door lift. Float across to it
  room_window(r) {
    const M = this.M, Y = this.Y, c = r.c;
    this.pitRoom(r, -4.6, 5);
    const top = 2.6;
    const col = new THREE.Mesh(tiledCyl(1.7, 1.5, top + LEDGE + 0.2, 8), M.wall);
    col.position.copy(this.L(r, 0, 0.4, (top - LEDGE) / 2 - 0.1));
    this.group.add(col);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.75, 0.3, 10), M.trim);
    cap.position.copy(this.L(r, 0, 0.4, top - 0.15));
    this.group.add(cap);
    const cp = this.L(r, 0, 0.4);
    this.world.addCyl(cp.x, cp.z, 1.75, Y - 30, Y + top);
    r.perch = this.L(r, 0, 0.4, top);
    // the steps up (risen by the plate): out over the pit from the near floor's edge
    for (let k = 0; k < 3; k++) {
      const w = -3.7 + k * 1.25, y = Y - 0.5 + 0.75 * (k + 1), p = this.L(r, 1.6, w);
      const along = DIRS[r.din][0] === 0, m = along ? this.box(1.5, 1, 1.2, M.trim, p.x, y, p.z) : this.box(1.2, 1, 1.5, M.trim, p.x, y, p.z);
      m.s.off = true; m.m.visible = false; m.y1 = y;
      this.steps.push({ ...m, r, k, y, show: 0 });
    }
    this.plate(r, this.L(r, 1.6, -6.4));
    this.plates[this.plates.length - 1].lift = true;
    // the high window: a square recess in the side wall (buildShell cut it), a cold brazier sat in it on the sill. Its
    // stone lip turns a shot from the floor; from up on the pillar you see right in
    const nz = r.niche, side = nz?.sg || 1, bp = this.L(r, side * (HALF + 0.38), 0.4, nz?.y0 ?? 4.2);
    this.prop('Brazier', bp, 0, 0.62);
    const sill = this.L(r, side * (HALF - 0.08), 0.4, (nz?.y0 ?? 4.2) - 0.09), lint = this.L(r, side * (HALF - 0.08), 0.4, (nz?.y1 ?? 6.3) + 0.09);
    for (const q of [sill, lint]) this.bx(r, 0.36, 0.2, (nz?.w ?? 2.2) + 0.5, M.trim, 0, 0, 0, false).m.position.copy(q);   // (sill and lintel: the frame)
    const fp = bp.clone().add(V(0, 0.95, 0));
    const fl = this.flame(fp, 0.8);
    fl.m.visible = fl.g.visible = false;
    r.torches = [{ p: fp, fl, lit: false, high: Y + top - 0.4 }];   // (high: shot from below that, it chips off the lip)
    r.spawn = [[-4, -6.5]];
    r.crabs = null;
  }

  // an arrow in the lantern window: the grate turns a low shot; from up on the pillar, fire lights it
  onArrow(p) {
    const r = this.roomAt(p.pos);
    const t = r?.type === 'window' ? r.torches?.[0] : null;
    if (t && !t.lit && p.pos.distanceTo(t.p) < 1.0 && (this.player?.pos.y ?? 1e9) < t.high) {
      this.sfx('clank', { rate: 1.4 }); this.fx.sparks(t.p.clone(), 0xffffff, 8, 4); this.hooks.lowShot?.(r);
      return true;
    }
    return super.onArrow(p);
  }

  room_heavy(r) {
    const p = this.L(r, 0, 1);
    this.plate(r, p);
    r.spawn = [[-4, -3], [4, -3]];
    for (const [u, w] of [[-5, 5], [5, 5]]) { this.prop('Pillar', this.L(r, u, w), 0, 1.0); this.cyl(this.L(r, u, w), 0.75, 6); }
    this.archerUp(r, -2, 0);
  }

  plate(r, p) {
    const o = this.skyProp('Plate', p, 0, 1.15);
    o.position.y += 0.035;
    const top = o.getObjectByName('Sky_PlateTop');
    this.plates.push({ r, p, o, top, down: false, sink: 0 });
  }

  room_combo(r) {
    const M = this.M;
    this.bx(r, HALF * 2 + 2, 1, 3, M.floor, 0, -7.5, -0.5);
    this.bx(r, HALF * 2 + 2, 1, 3.5, M.floor, 0, 7.25, -0.5);
    // the island
    const ic = this.L(r, 0, 1);
    const col = new THREE.Mesh(tiledCyl(2.1, 1.4, 12, 9), M.wall);
    col.position.set(ic.x, this.Y - 6, ic.z);
    this.group.add(col);
    this.world.addCyl(ic.x, ic.z, 2.1, this.Y - 30, this.Y);
    this.plate(r, ic);
    this.archerAt(r, -5, 7);   // an archer on the far side of the gap
  }

  room_shell(r) {
    for (const [u, w] of [[-5.5, -4], [5.5, -4], [-5.5, 4], [5.5, 4]]) { this.prop('Pillar', this.L(r, u, w), 0, 1.1); this.cyl(this.L(r, u, w), 0.8, 6); }
    for (const s of [-1, 1]) this.banner(this.L(r, s * (r.h - 0.6), 0, 3.5), this.yawIn(r) + s * Math.PI / 2);
  }

  room_shade(r) {
    // a floor of 6 x 6 tiles; at half health most of them fall and leave islands
    const S = 3.6, keep = new Set(['2,2', '2,3', '3,2', '3,3', '0,2', '0,3', '5,2', '5,3', '2,0', '3,0', '2,5', '3,5']);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
      const u = (i - 2.5) * S, w = (j - 2.5) * S;
      // (the solid is the full tile, so the seams between them never let a foot through)
      const b = this.bx(r, S - 0.08, 1, S - 0.08, (i + j) % 2 ? this.M.floor : this.M.trim, u, w, -0.5, false);
      const c = this.L(r, u, w);
      b.s = this.world.addBox(c.x, c.z, S / 2 + 0.01, S / 2 + 0.01, 0, this.Y - 1, this.Y);
      this.tiles.push({ ...b, r, u, w, i, j, keep: keep.has(`${i},${j}`), fall: -1, y0: b.m.position.y });
    }
    r.islands = [[0, 0], [-9, 0.0], [9, 0], [0, -9], [0, 9]].map(([u, w]) => this.L(r, u, w));
    for (const [u, w] of [[-9.6, -9.6], [9.6, -9.6], [-9.6, 9.6], [9.6, 9.6]]) {
      const m = this.prop('Pillar', this.L(r, u, w, -20), 0, 3.5);
      m.position.y = this.Y - 20;   // (tops just under the floor: they hold the islands up)
    }
  }

  // the floor breaks: the tiles that aren't islands crack, shake and drop
  breakFloor(r) {
    for (const t of this.tiles) if (t.r === r && !t.keep && t.fall < 0) t.fall = rnd(0, 0.9);
    this.sfx('crumble');
    this.sfx('quake');
  }

  // ---------------------------------------------------------------- the hammer
  pound(p) {
    let any = false;
    for (const g of this.gatePegs || []) if (!g.down && Math.hypot(p.x - g.p.x, p.z - g.p.z) < 1.9 && Math.abs(p.y - g.p.y) < 2) {
      g.down = true; g.solid.off = true; g.sink = 0; any = true;
      this.sfx('peg'); this.fx.dust(g.p.clone(), 8, 0x8a7a6a); this.sfx('gate', { rate: 0.8 });
      const r = g.r, gate = r.gates[g.gate];
      gate.down = true; r.order = r.order.filter((x) => x !== gate); r.order.push(gate);
      if (r.order.length > 2) {   // only two stay down: the oldest wall comes back up, and its peg with it
        const old = r.order.shift(); old.down = false;
        const op = this.gatePegs.find((x) => x.r === r && x.gate === old.i);
        if (op) { op.down = false; op.sink = 0; op.o.position.y = op.p.y; op.solid.off = false; this.fx.dust(op.p.clone(), 6, 0x8a7a6a); }
        this.hooks.gateUp?.(r);
      }
    }
    for (const g of this.pegs) if (!g.down && Math.hypot(p.x - g.p.x, p.z - g.p.z) < 1.9 && Math.abs(p.y - g.p.y) < 2) {
      g.down = true;
      g.solid.off = true;
      this.sfx('peg');
      this.fx.dust(g.p.clone(), 8, 0x8a7a6a);
      any = true;
      if (this.pegs.filter((x) => x.r === g.r).every((x) => x.down)) { g.r.solved = true; this.sfx('puzzle'); this.hooks.pegs?.(g.r); }
    }
    for (const pl of this.plates) if (!pl.down && Math.hypot(p.x - pl.p.x, p.z - pl.p.z) < 2.1 && Math.abs(p.y - pl.p.y) < 1.5) {
      pl.down = true;
      this.sfx('plate');
      this.fx.ring(pl.p.clone().add(V(0, 0.3, 0)), 0xffa040, 3, 0.5);
      if (pl.lift) { this.raiseSteps(pl.r); this.hooks.lift?.(pl.r); } else this.solve(pl.r);
      any = true;
    }
    return any;
  }

  // stepping on a heavy switch does nothing; say so once in a while
  plateUnder(p) { return this.plates.find((pl) => !pl.down && Math.hypot(p.x - pl.p.x, p.z - pl.p.z) < 1.3 && Math.abs(p.y - pl.p.y) < 0.6); }

  raiseSteps(r) { for (const s of this.steps) if (s.r === r && s.show === 0) s.show = 0.01 + s.k * 0.25; }

  openChest(r, player) {
    const c = r.chest;
    if (c.kind !== 'boots' && c.kind !== 'hammer') return super.openChest(r, player);
    c.open = true;
    if (c.lid) c.lid.rotation.x = -1.6;
    this.sfx('chest');
    const name = c.kind === 'boots' ? 'Boots' : 'Hammer';
    const o = this.skyProp(name, c.p.clone().add(V(0, c.kind === 'boots' ? 1.7 : 1.5, 0)), 0, c.kind === 'boots' ? 2.6 : 2.0);
    (this.shows ||= []).push({ o, t: 2.6 });
    this.hooks[c.kind]?.(c);
  }

  update(dt, t, player, inp) {
    const prompt = super.update(dt, t, player, inp);
    if (!this.active) return prompt;
    for (const g of this.pegs) if (g.down && g.sink < 1) { g.sink = Math.min(1, g.sink + dt * 4); g.o.position.y = g.p.y - g.sink * 1.05; }
    for (const g of this.gatePegs || []) if (g.down && g.sink < 1) { g.sink = Math.min(1, g.sink + dt * 4); g.o.position.y = g.p.y - g.sink * 1.05; }
    // the Three Gates' walls sinking and rising (passable once mostly down; one rising through you puts you back out)
    for (const r of this.rooms) for (const gt of r.gates || []) {
      const want = gt.down ? 1 : 0;
      if (gt.k === want) continue;
      gt.k += Math.sign(want - gt.k) * Math.min(Math.abs(want - gt.k), dt * 1.6);
      gt.m.position.y = gt.y0 - gt.k * 3.45;
      gt.s.off = gt.k > 0.6;
      if (!gt.down && this.cur === r) {
        const f = DIRS[r.din], loc = player.pos.clone().sub(r.c), w = loc.x * f[0] + loc.z * f[1];
        if (Math.abs(w - gt.w) < 0.8 && Math.abs(player.pos.y - this.Y) < 2) player.pos.addScaledVector(V(f[0], 0, f[1]), gt.w + (w < gt.w ? -0.85 : 0.85) - w);
      }
    }
    for (const pl of this.plates) if (pl.down && pl.sink < 1) { pl.sink = Math.min(1, pl.sink + dt * 1.2); if (pl.top) pl.top.position.y = -pl.sink * PLATE_SINK; }
    for (const s of this.steps) if (s.show > 0 && s.show < 2) {
      s.show += dt;
      if (s.show > 1 && !s.m.visible) {
        s.m.visible = true; s.s.off = false;
        this.sfx('door', { rate: 1.4, vol: 0.6 });
        this.fx.dust(s.m.position.clone(), 6, 0xc8d0e8);
      }
      if (s.m.visible) s.m.position.y = s.y - Math.max(0, 1.6 - s.show) * 2;
    }
    for (const tl of this.tiles) if (tl.fall >= 0 && tl.fall < 9) {
      tl.fall += dt;
      if (tl.fall > 1.0) {
        tl.s.off = true;
        tl.vy = (tl.vy || 0) + 18 * dt;
        tl.m.position.y -= tl.vy * dt;
        if (tl.m.position.y < this.Y - 60) { tl.m.visible = false; tl.fall = 9; }
      } else if (tl.fall > 0.3) tl.m.position.x += Math.sin(t * 70 + tl.i) * 0.01;
    }
    for (const b of this.beams || []) b.material.uniforms.uOpacity.value = 0.28 + Math.sin(t * 3) * 0.08;
    for (const m of this.clouds || []) { m.position.x += Math.sin(t * 0.1 + m.userData.drift * 9) * dt * m.userData.drift; }
    return prompt;
  }

  respawnPoint() {
    const r = this.cur;
    // the mirror hall's door tile always stays
    const p = (r?.entryPos || this.entry).clone();
    p.y = Math.max(p.y, this.world.ground(p.x, p.z, p.y + 4));   // (on the floor that's there: the Storm Wisp's room floor is raised)
    return p;
  }

  get entry() { return this.L(this.rooms[0], 0, 1); }

  enterRoom(r, player) {
    super.enterRoom(r, player);
    if (r.crabs && !r.crabsUp) {
      r.crabsUp = true;
      for (const [u, w] of r.crabs) { const p = this.L(r, u, w); this.enemies.spawn('crab', p.x, p.z, { y: this.Y, dark: true }); }
    }
  }

  snapshot() {
    const s = super.snapshot();
    s.pegs = this.pegs.map((g) => (g.down ? 1 : 0));
    s.plates = this.plates.map((p) => (p.down ? 1 : 0));
    s.steps = this.steps.some((x) => x.show > 0) ? 1 : 0;
    return s;
  }

  restore(s) {
    if (!super.restore(s)) return false;
    (s.pegs || []).forEach((v, i) => { const g = this.pegs[i]; if (g && v) { g.down = true; g.solid.off = true; g.sink = 1; g.o.position.y = g.p.y - 1.05; } });
    (s.plates || []).forEach((v, i) => { const p = this.plates[i]; if (p && v) { p.down = true; p.sink = 1; if (p.top) p.top.position.y = -PLATE_SINK; } });
    if (s.steps) for (const st of this.steps) { st.show = 2; st.m.visible = true; st.s.off = false; st.m.position.y = st.y; }
    for (const r of this.rooms) if (r.chest && (r.type === 'wisp') && r.solved) { r.chest.hidden = false; r.chest.o.visible = true; r.chest.solid.off = false; }
    return true;
  }
}

// ---------------------------------------------------------------- the Storm Wisp
// A great storm-blue lantern ghost over the ring. It drifts round the middle, throws sleet and, every few
// seconds, a gust that shoves you away from it (off the ring: float back). A fire arrow into its lantern
// snuffs it: it drops onto the middle platform for a while. Only blades hurt it there. Twice at least.
export class Wisp {
  constructor(scene, fx, enemies, proj, sfx, ghosts) {
    Object.assign(this, { scene, fx, enemies, proj, sfx });
    this.sfx = (n, o = {}) => sfx(n, o.at || o.flat ? o : { at: this.pos, ref: 9, ...o });   // (its sounds from it)
    this.m = ghosts.model({ color: 0x5a8cff, flame: 0xd8f4ff });
    this.g = this.m.g;
    this.g.scale.setScalar(2.3);
    this.g.visible = false;
    scene.add(this.g);
    if (this.m.lantern) this.m.lantern.scale.multiplyScalar(1.15);   // (held in its hand, as the sisters hold theirs; a touch bigger)
    this.hpMax = 16;
    this.pos = V(0, 0, 0);
    this.hooks = {};
    this.state = 'dormant';
    this.e = bossRecord(this, 'wisp', { r: 1.3, h: 4, goo: 0x9fd8ff, name: 'STORM WISP' }, this.pos, this.g, this.m.mats, () => (this.state === 'down' ? 0.9 : 2.6));
    this.e.aimAt = () => (['drift', 'gust', 'throw'].includes(this.state) ? this.lantern : null);   // (a bow locked on it aims at the lantern)
  }

  setup(room, y) {
    this.room = room;
    this.y = y;
    this.c = room.c.clone().setY(y);
    this.a = 0;
    this.pos.set(this.c.x, y + 3, this.c.z + 3);
    this.g.visible = true;
    this.state = 'idle';
    for (const mat of this.m.mats) mat.uniforms.uOpacity.value = 0.9;
    this.sync(0, 0);
  }

  startFight() {
    const e = this.e;
    e.dead = false;
    e.hp = this.hpMax;
    this.windows = 0;
    this.go('drift');
    if (!this.enemies.list.includes(e)) this.enemies.list.push(e);
    this.hooks.hp?.(e.hp, this.hpMax);
  }

  go(s) { this.state = s; this.t = 0; this.done = false; this.e.state = s === 'die' ? 'dying' : 'boss'; }

  get lantern() { return this.m.flame ? this.m.flame.getWorldPosition(V(0, 0, 0)) : this.pos.clone().add(V(0, 1.6, 0)); }

  aimTarget() { return ['drift', 'gust', 'throw'].includes(this.state) ? this.lantern : null; }

  // arrows near the lantern: fire snuffs it, anything else rings off
  onArrow(p) {
    if (!['drift', 'gust', 'throw'].includes(this.state)) return false;
    if (p.pos.distanceTo(this.lantern) > 1.7) return false;
    if (!p.fire) { this.fx.sparks(p.pos.clone(), 0xffffff, 8, 4); this.sfx('clank', { rate: 1.6 }); this.hooks.needFire?.(); return true; }
    this.fx.sparks(this.lantern, 0xff9030, 20, 6);
    this.fx.ring(this.lantern, 0xffc070, 2.5, 0.4);
    this.sfx('fire', { rate: 0.6 });
    this.sfx('ghost_die', { rate: 0.6, vol: 0.6 });
    this.go('fall');
    this.hooks.snuffed?.();
    return true;
  }

  onHit(move, front, breaker, at) {
    if (this.state !== 'down') { if (this.state !== 'dormant' && this.state !== 'die') this.fx.sparks(at, 0x9fd8ff, 6, 3); return; }
    this.damage(move.dmg, at);
  }

  damage(n, at) {
    const e = this.e, floor = this.windows <= 1 ? this.hpMax / 2 : 0;
    e.hp = Math.max(floor, e.hp - n);
    e.flash = 0.14;
    this.fx.sparks(at, 0x9fd8ff, 12, 6);
    this.hooks.hp?.(e.hp, this.hpMax);
    this.sfx('ghost_swoosh', { rate: 0.7 });
    if (e.hp <= 0) { this.go('die'); this.sfx('ghost_die', { rate: 0.5 }); this.hooks.dying?.(); }
    else if (e.hp <= floor) { this.go('rise'); this.hooks.recover?.(); }
  }

  sync(dt, t) {
    this.g.position.copy(this.pos);
    const toP = this.player ? Math.atan2(this.player.pos.x - this.pos.x, this.player.pos.z - this.pos.z) : 0;
    this.g.rotation.y = toP;
    if (this.m.lantern) this.m.lantern.rotation.x = Math.sin(t * 3) * 0.3;
    if (this.m.armL) this.m.armL.rotation.x = this.state === 'gust' ? -1.4 : Math.sin(t * 2) * 0.2;
    if (this.m.armR) this.m.armR.rotation.x = this.state === 'gust' ? -1.4 : Math.sin(t * 2 + 1) * 0.2;
    if (this.m.flame) this.m.flame.visible = !['fall', 'down', 'rise', 'die'].includes(this.state);
  }

  update(dt, player, t) {
    if (this.state === 'dormant') return;
    this.player = player;
    this.t += dt;
    const c = this.c, H = this.y + 3.0;
    const toP = V(player.pos.x - this.pos.x, 0, player.pos.z - this.pos.z);
    const phase2 = this.e.hp <= this.hpMax / 2;
    // its gusts and bolts reach only its own hall: never a hero a room away (on the chain hall's swings, say)
    const here = Math.hypot(player.pos.x - c.x, player.pos.z - c.z) < 12.5 && Math.abs(player.pos.y - this.y) < 9;
    switch (this.state) {
      case 'idle': this.pos.y = H + Math.sin(t * 1.5) * 0.2; break;
      case 'drift': {
        this.a += dt * (phase2 ? 0.55 : 0.4);
        const want = V(c.x + Math.cos(this.a) * 3.2, H + Math.sin(t * 1.5) * 0.3, c.z + Math.sin(this.a) * 3.2);
        this.pos.lerp(want, 1 - Math.exp(-dt * 2));
        if (this.t > (phase2 ? 1.7 : 2.4)) this.go(Math.random() < 0.72 ? 'gust' : 'throw');
        break;
      }
      case 'throw':
        if (this.t > 0.6 && !this.done) {
          this.done = true;
          const n = here ? (phase2 ? 3 : 1) : 0;
          for (let i = 0; i < n; i++) {
            const from = this.pos.clone().add(V(0, 2.2, 0)), tgt = player.pos.clone().add(V(0, 0.6, 0)).addScaledVector(player.hv, 0.4);
            const d = tgt.sub(from), a = (i - (n - 1) / 2) * 0.25, sp = 16;
            d.applyAxisAngle(V(0, 1, 0), a).normalize().multiplyScalar(sp);
            this.proj.fire(from, d, { color: 0xbfe8ff, grav: 0, dmg: 1, owner: this.e, r: 0.35, life: 3 });
          }
          this.sfx('whoosh', { rate: 1.3 });
        }
        if (this.t > 1.2) this.go('drift');
        break;
      case 'gust': {
        if (this.t < 0.9) {   // it draws breath
          if (Math.random() < dt * 30) this.fx.sprite(this.pos.clone().add(V(rnd(-2, 2), rnd(1, 4), rnd(-2, 2))), 0xd8f0ff, { v: this.pos.clone().add(V(0, 2.5, 0)).sub(player.pos).multiplyScalar(0.15), life: 0.4, size: 0.3 });
          break;
        }
        if (!this.done) { this.done = true; this.sfx('gust'); this.hooks.gust?.(); }
        // the blast: shoves the hero straight away from it, harder close up
        if (this.t < 2.2 && player.state !== 'cine' && here) {
          const away = toP.clone().normalize(), fwd = V(Math.sin(player.facing), 0, Math.cos(player.facing));
          const braced = player.blocking && fwd.dot(away) < -0.5;   // (shield up, facing it: you hold your ground)
          const d = Math.max(1, toP.length()), push = toP.normalize().multiplyScalar((phase2 ? 5.4 : 4.2) * Math.min(1.3, 9 / d) * (braced ? 0.12 : 1));
          const was = player.pos.clone();
          player.pos.addScaledVector(push, dt);
          // the blast slides you to the edge, never over it: falling is only ever your own step (or a float that runs out)
          const probe = player.pos.clone().addScaledVector(away, 0.5);   // (half a metre ahead: stopped short of any rim, the platform's too)
          if (this.world && !player.floating && this.world.ground(probe.x, probe.z, was.y + 1) < was.y - 0.8) {
            player.pos.x = was.x; player.pos.z = was.z;
            if (Math.random() < dt * 20) this.fx.dust(player.pos.clone(), 2, 0xd8d8e8);
          }
          if (Math.random() < dt * 50) this.fx.sprite(player.pos.clone().add(V(rnd(-3, 3), rnd(0.3, 2.5), rnd(-3, 3))), 0xe8f4ff, { v: push.clone().multiplyScalar(2.2), life: 0.5, size: 0.25 });
        }
        if (this.t > 2.4) this.go(phase2 && !this.twice && Math.random() < 0.5 ? (this.twice = true, 'gust') : (this.twice = false, 'drift'));   // (angry: a second gust straight after)
        break;
      }
      case 'fall': {   // snuffed: it drops onto the platform
        const tgt = V(c.x, this.y + 0.9, c.z);
        this.pos.lerp(tgt, 1 - Math.exp(-dt * 5));
        if (this.t > 0.7) { this.go('down'); this.windows++; this.sfx('slam', { rate: 1.4 }); this.fx.dust(tgt.clone(), 10, 0xc8d0e8); this.hooks.down?.(); }
        break;
      }
      case 'down':
        this.pos.y = this.y + 0.9 + Math.sin(t * 6) * 0.03;
        if (Math.random() < dt * 8) this.fx.sprite(this.pos.clone().add(V(rnd(-1, 1), rnd(0.5, 1.6), rnd(-1, 1))), 0x8090a0, { v: V(0, 1, 0), life: 0.6, size: 0.3 });
        if (this.t > 6.5) { this.go('rise'); this.hooks.recover?.(); }
        break;
      case 'rise':
        this.pos.y += (H - this.pos.y) * (1 - Math.exp(-dt * 2.5));
        if (this.t > 1.2) { this.go('drift'); this.sfx('ghost_laugh', { rate: 0.55 }); }
        break;
      case 'die':
        this.pos.y += dt * 1.2;
        for (const mat of this.m.mats) mat.uniforms.uOpacity.value = Math.max(0, 0.9 - this.t * 0.5);
        if (Math.random() < dt * 30) this.fx.sprite(this.pos.clone().add(V(rnd(-1.5, 1.5), rnd(0, 3), rnd(-1.5, 1.5))), 0x9fd8ff, { v: V(0, 2, 0), life: 0.6, size: 0.35 });
        if (this.t > 2 && this.state !== 'dead') {
          this.state = 'dead';
          this.e.dead = true;
          this.enemies.list = this.enemies.list.filter((x) => x !== this.e);
          this.g.visible = false;
          this.hooks.defeated?.();
        }
        break;
    }
    if (this.state !== 'dead') this.sync(dt, t);
  }
}

// ---------------------------------------------------------------- the Iron Shell
// The carapace thief's iron cousin. It stalks, snaps and charges; blades and arrows clank off the plates.
// A hammer pound close by flips it onto its back: legs kicking, the soft belly glowing. Twice at least.
export class IronShell {
  constructor(scene, fx, enemies, proj, sfx, tpl, world) {
    Object.assign(this, { scene, fx, enemies, proj, sfx, world });
    this.sfx = (n, o = {}) => sfx(n, o.at || o.flat ? o : { at: this.pos, ref: 9, ...o });   // (its sounds from it)
    this.g = tpl.clone(true);   // (the template is already on PS1 materials)
    this.g.scale.setScalar(1.15);
    this.g.visible = false;
    this.root = new THREE.Group();
    this.root.add(this.g);
    scene.add(this.root);
    const N = (n) => this.g.getObjectByName(n);
    this.body = N('Sky_ShellBody'); this.head = N('Sky_ShellHead'); this.belly = N('Sky_ShellBelly');
    this.jaws = [N('Sky_ShellJawL'), N('Sky_ShellJawR')];
    this.legs = [0, 1, 2, 3, 4, 5].map((i) => N('Sky_ShellLeg' + i));
    this.horns = N('Sky_ShellHornT');   // (the long horn, off the pronotum: it flails on its back, digs in to right itself)
    this.tips = [N('Sky_ShellTipT'), N('Sky_ShellTipC')];   // (where the zap comes from)
    this.cases = [N('Sky_ShellCaseL'), N('Sky_ShellCaseR')];   // (the wing cases: up and out in the air)
    this.wings = [N('Sky_ShellWingL'), N('Sky_ShellWingR')];   // (the membranes: folded away on the ground)
    this.fly = 0; this.alt = 0; this.shortT = 0; this.flyCD = 12; this.sweepCD = 0;
    // the belly plate: dull steel the right way up; the glow shows only when it's on its back (the opening)
    { let steel = null; this.g.traverse((m) => { if (m.isMesh && m.material?.name === 'Sky Steel') steel = m.material; });
      this.bellyMesh = []; this.belly?.traverse((m) => { if (m.isMesh && m.material?.name === 'Sky Belly Glow') this.bellyMesh.push(m); });
      for (const m of this.bellyMesh) { m.userData.hot = m.material; m.userData.cold = steel || m.material; m.material = m.userData.cold; } }
    // the membranes: see-through amber, both faces
    for (const w of this.wings) w?.traverse((m) => { if (!m.isMesh) return; m.material = m.material.clone(); m.material.transparent = true; m.material.depthWrite = false; m.material.side = THREE.DoubleSide; if (m.material.uniforms?.uOpacity) m.material.uniforms.uOpacity.value = 0.62; m.renderOrder = 3; });
    this.arc = this.makeArc();
    this.mats = [];
    this.g.traverse((o) => { if (o.isMesh) this.mats.push(o.material); });
    this.hpMax = 48;   // (twice the old shell: the horns make it a proper fight)
    this.pos = V(0, 0, 0);
    this.yaw = 0;
    this.hooks = {};
    this.state = 'dormant';
    this.e = bossRecord(this, 'shell', { r: 1.5, h: 1.8, goo: 0xffa040, name: 'IRON SHELL' }, this.pos, this.root, this.mats, () => 0.9);
  }

  // the horns' crackle: a jagged line between the two tips while it charges, redrawn every frame
  makeArc() {
    const m = new THREE.LineBasicMaterial({ color: 0xcffaff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
    const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 9 }, () => V(0, 0, 0))), m);
    ln.frustumCulled = false; ln.visible = false;
    this.scene.add(ln);
    return ln;
  }

  tipAt(o) { return o ? o.getWorldPosition(V(0, 0, 0)) : this.pos.clone().add(V(0, 1, 0)); }

  // a bolt: a jagged line from the horns to where it strikes, there and gone in a blink
  bolt(a, b) {
    const pts = [];
    for (let i = 0; i <= 12; i++) { const p = a.clone().lerp(b, i / 12); if (i && i < 12) p.add(V(rnd(-0.35, 0.35), rnd(-0.3, 0.3), rnd(-0.35, 0.35))); pts.push(p); }
    const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xe8fdff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    ln.frustumCulled = false;
    this.scene.add(ln);
    (this.bolts ||= []).push({ ln, t: 0.22 });
    this.fx.sparks(b.clone(), 0xbff8ff, 16, 7);
    this.fx.ring?.(b.clone().setY(this.y + 0.1), 0x9ff0ff, 1.6, 0.3);
  }

  setup(room, y) {
    this.room = room;
    this.y = y;
    this.pos.copy(room.c).setY(y);
    const f = DIRS[room.din];
    this.pos.x += f[0] * 4; this.pos.z += f[1] * 4;
    this.yaw = Math.atan2(-f[0], -f[1]);
    this.root.visible = this.g.visible = true;
    this.state = 'idle';
    this.flipT = 0;
    this.fly = 0; this.alt = 0; this.shortT = 0; this.flyCD = 12; this.sweepCD = 0;
    this.sync(0, 0);
  }

  startFight() {
    const e = this.e;
    e.dead = false;
    e.hp = this.hpMax;
    this.windows = 0;
    this.go('stalk');
    if (!this.enemies.list.includes(e)) this.enemies.list.push(e);
    this.hooks.hp?.(e.hp, this.hpMax);
  }

  go(s) { this.state = s; this.t = 0; this.done = false; this.e.state = s === 'die' ? 'dying' : 'boss'; }

  onHit(move, front, breaker, at) {
    if (['dormant', 'idle', 'die', 'dead'].includes(this.state)) return;
    if (this.alt > 0.6 && move.fire && !this.shortT) {   // in the air, a fire arrow at its horn: the coils short out
      const near = Math.min(this.tipAt(this.tips[0]).distanceTo(at), this.tipAt(this.tips[1]).distanceTo(at), (this.horns ? this.horns.getWorldPosition(V(0, 0, 0)).distanceTo(at) : 9));
      if (near < 2.2) {
        this.shortT = 9;
        this.fx.sparks(at, 0xffe070, 24, 7); this.fx.ring?.(at.clone(), 0xffd040, 2, 0.4);
        this.sfx('thunder', { rate: 2.2, vol: 0.6 });
        this.hooks.shorted?.();
        return;
      }
    }
    this.fx.sparks(at, 0xffffff, 10, 5);
    this.sfx('clank', { rate: 0.75 });
    this.e.flash = 0.03;
    if (this.state === 'flipped') this.hooks.bellyClank?.(); else this.hooks.clank?.();   // (on its back too: only the hammer's pound hurts the belly)
  }

  // in the air its horn is a mark for the Chainshot's claw: shorted, the yank brings it crashing down on its back;
  // still live, the zap runs back up the chain
  hornGrapple() {
    if (!['lift', 'hover'].includes(this.state) || this.alt < 1.4) return [];
    return [{ p: this.tipAt(this.tips[0]), r: 0.8, yank: (pl) => this.yanked(pl) }];
  }
  yanked() {
    if (this.shortT > 0) { this.go('fall'); this.vy = 0; this.sfx('chain_yank'); this.hooks.downed?.(); }
    else { this.bolt(this.tipAt(this.tips[0]), this.hooks.chainFrom?.() || this.pos.clone()); this.sfx('thunder', { rate: 1.6, vol: 0.8 }); this.hooks.zapChain?.(); }
  }

  // the hammer, close by: over it goes
  onPound(p, k = 1) {
    if (this.state === 'flipped' && Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 3.8) {   // on its back: the pound on the belly is the blow that counts
      const at = this.pos.clone().add(V(0, 1.4, 0));
      this.damage(Math.round(9 * k), at);
      this.fx.shake = Math.max(this.fx.shake, 0.8);
      this.sfx('clank', { rate: 0.5, vol: 1.2 });
      return true;
    }
    if (['dormant', 'idle', 'die', 'dead', 'flipped', 'flip', 'right', 'lift', 'hover', 'land', 'fall'].includes(this.state) || this.alt > 0.4) return false;
    if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) > 3.6) return false;
    this.go('flip');
    this.windows++;
    this.sfx('shell_flip');
    this.fx.shake = Math.max(this.fx.shake, 1);
    this.hooks.flipped?.();
    return true;
  }

  damage(n, at) {
    const e = this.e, floor = this.windows <= 1 ? this.hpMax / 2 : 0;
    e.hp = Math.max(floor, e.hp - n);
    e.flash = 0.14;
    this.fx.sparks(at, 0xffa040, 12, 6);
    this.fx.sparks(at, 0xffffff, 5, 4);
    this.hooks.hp?.(e.hp, this.hpMax);
    this.hooks.hurt?.();
    if (e.hp <= 0) { this.go('die'); this.hooks.dying?.(); }
    else if (e.hp <= floor && this.state === 'flipped') { this.go('right'); this.hooks.recover?.(); }
  }

  sync(dt, t) {
    this.root.position.copy(this.pos);
    this.root.position.y += this.alt;
    this.root.rotation.y = this.yaw;
    const k = this.flipT;   // 0 upright, 1 on its back
    const fl = this.fly;
    this.cases.forEach((c, i) => { if (!c) return; const s = i ? 1 : -1; c.rotation.x = 1.25 * fl; c.rotation.z = s * 0.75 * fl; c.rotation.y = -s * 0.25 * fl; });
    const hot = k > 0.5 || this.state === 'die';
    for (const m of this.bellyMesh || []) { const want = hot ? m.userData.hot : m.userData.cold; if (m.material !== want) m.material = want; }
    this.wings.forEach((w, i) => {
      if (!w) return;
      const s = i ? 1 : -1;
      w.visible = fl > 0.04;
      w.scale.setScalar(Math.max(0.05, fl));
      w.rotation.y = -s * (1 - fl) * 1.4;   // (folded: swept back along the body)
      w.rotation.z = s * (Math.sin(t * 44) * 0.55 + 0.42) * fl;   // (open: a blur of beats, held up in a V)
      w.rotation.x = 0.25 * fl;   // (swept a little back)
    });
    this.g.rotation.x = -0.58 * fl;   // (nose well up in the air, about its own middle)
    this.g.rotation.y = 0;
    this.root.rotation.z = this.state === 'hover' ? Math.sin(this.ha || 0) * 0.12 + 0.18 * fl : 0;   // (banked into its circle)
    this.g.rotation.z = Math.PI * k;
    if (this.horns) this.horns.rotation.x = this.state === 'right' ? -Math.sin(Math.PI * k) * 0.5 : this.state === 'flipped' ? Math.sin(t * 6) * 0.12 : 0;   // (on its back they flail; righting, they dig in)
    this.g.position.y = Math.sin(Math.PI * k) * 1.2 + k * 1.75;
    const walk = ['stalk', 'charge'].includes(this.state) ? (this.state === 'charge' ? 14 : 7) : 0;
    this.legs.forEach((L, i) => {
      if (!L) return;
      const side = i % 2 ? 1 : -1, ph = t * (k > 0.5 ? 16 : walk) + i * 1.7;
      L.rotation.x = (walk || k > 0.5 ? Math.sin(ph) * 0.35 : 0) + fl * (0.55 + Math.sin(t * 3 + i) * 0.08);   // (in the air: hanging down and back)
      L.rotation.y = side * (k > 0.5 ? Math.sin(ph * 1.3) * 0.4 : 0);
    });
    const open = this.state === 'snap' ? Math.max(0, Math.sin(Math.min(1, this.t / 0.5) * Math.PI)) : 0.1 + Math.sin(t * 3) * 0.05;
    if (this.jaws[0]) this.jaws[0].rotation.z = -open * 0.6;
    if (this.jaws[1]) this.jaws[1].rotation.z = open * 0.6;
    if (this.head) this.head.rotation.x = this.state === 'snap' ? -open * 0.3 : 0;
    if (this.belly) this.belly.scale.setScalar(1 + (k > 0.5 ? Math.sin(t * 8) * 0.04 : 0));
  }

  update(dt, player, t) {
    if (this.state === 'dormant' || this.state === 'dead') return;
    this.t += dt;
    const toP = V(player.pos.x - this.pos.x, 0, player.pos.z - this.pos.z), d = toP.length();
    const want = Math.atan2(toP.x, toP.z), phase2 = this.e.hp <= this.hpMax / 2;
    const turn = (k) => { this.yaw += wrap(want - this.yaw) * (1 - Math.exp(-dt * k)); };
    const F = V(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const move = (sp) => {
      const nx = this.pos.x + F.x * sp * dt, nz = this.pos.z + F.z * sp * dt;
      const rc = this.room.c, lim = this.room.h - 1.8;
      const blocked = Math.abs(nx - rc.x) > lim || Math.abs(nz - rc.z) > lim || this.world.pointSolid(V(nx, this.y + 0.8, nz));
      if (!blocked) { this.pos.x = nx; this.pos.z = nz; }
      return !blocked;
    };
    switch (this.state) {
      case 'idle': break;
      case 'stalk': {
        // close in on its flank (or come at it with the hammer) and it whips round, the horn sweeping
        const off = Math.abs(wrap(want - this.yaw));
        if (d < 3.7 && this.sweepCD <= 0 && (off > 0.7 || player.state === 'pound' || player.item === 'hammer')) {
          this.go('twist'); this.sweepDir = Math.sign(wrap(want - this.yaw)) || 1; this.sweepCD = phase2 ? 2.2 : 3.0;
          this.sfx('snort', { rate: 0.7 });
          break;
        }
        // now and then: up on its wings
        this.flyCD -= dt;
        if (this.flyCD <= 0 && d > 2.8) { this.flyCD = phase2 ? rnd(13, 17) : rnd(17, 22); this.go('lift'); this.sfx('gust', { rate: 0.8 }); this.hooks.lift?.(); break; }
      }
        turn(3);
        if (d > 2.6) move(phase2 ? 3.2 : 2.4);
        if (d < 3.0 && this.t > 0.8) this.go('snap');
        else if (this.t > (phase2 ? 2.2 : 3.2) && d > 5) {
          this.zapNext = !this.zapNext;
          if (this.zapNext && d < 15) { this.go('zap'); this.sfx('magic', { rate: 0.55, vol: 0.9 }); this.hooks.zapCharge?.(); }
          else { this.go('aim'); this.sfx('snort', { rate: 0.6 }); }
        }
        break;
      case 'snap':
        turn(2);
        if (this.t > 0.32 && !this.done) {
          this.done = true;
          this.sfx('clank', { rate: 0.5 });
          if (d < 3.2 && Math.abs(wrap(want - this.yaw)) < 0.9) player.hurt(2, this.pos, true);
        }
        if (this.t > 0.9) this.go('stalk');
        break;
      case 'aim':
        turn(6);
        if (Math.random() < dt * 20) this.fx.dust(this.pos.clone().addScaledVector(F, -1.4), 1, 0x8a8aa0);
        if (this.t > 0.8) { this.go('charge'); this.sfx('whoosh', { rate: 0.5 }); this.hooks.charge?.(); }
        break;
      case 'charge': {
        const ok = move(phase2 ? 15 : 12);
        if (d < 2.2 && !this.done) { this.done = true; player.hurt(2, this.pos, true); }
        if (Math.random() < dt * 25) this.fx.dust(this.pos.clone(), 2, 0x8a8aa0);
        if (!ok) {   // into a wall or pillar: it reels a moment
          this.sfx('slam', { rate: 0.8 });
          this.fx.shake = Math.max(this.fx.shake, 0.8);
          this.go('daze');
        } else if (this.t > 1.6) this.go('stalk');
        break;
      }
      case 'daze': if (this.t > 1.2) this.go('stalk'); break;
      case 'twist':   // round on you, fast
        turn(18);
        if (this.t > 0.22) { this.go('sweep'); this.sfx('whoosh', { rate: 0.55, vol: 1 }); }
        break;
      case 'sweep': {   // the horn swung across in a wide arc: anything close on that side gets it
        this.yaw += this.sweepDir * dt * (this.t < 0.32 ? 7 : -3);
        if (!this.done && this.t > 0.12) {
          this.done = true;
          const off2 = Math.abs(wrap(want - this.yaw));
          if (d < 3.9 && off2 < 1.6) { player.hurt(2, this.pos, true); this.fx.sparks(player.pos.clone().add(V(0, 1, 0)), 0xffffff, 10, 5); this.sfx('clank', { rate: 0.6 }); }
        }
        if (this.t > 0.7) this.go('stalk');
        break;
      }
      case 'lift': {   // the cases lift, the wings open, and up it goes
        this.fly = Math.min(1, this.t / 0.5);
        const u = Math.min(1, this.t / 1.2); this.alt = 3.4 * u * u * (3 - 2 * u);
        turn(4);
        if (Math.random() < dt * 30) this.fx.dust(this.pos.clone(), 2, 0x8a8aa0);
        if (this.t > 1.2) { this.go('hover'); this.ha = Math.atan2(this.pos.x - this.room.c.x, this.pos.z - this.room.c.z); this.zapT = 1.2; }
        break;
      }
      case 'hover': {   // round the hall up high, bolts off the horn; a fire arrow shorts it, the Chainshot drags it down
        this.fly = 1;
        this.ha += dt * 0.55;
        const hc = this.room.c, r0 = Math.min(4.6, (this.room.h || 8) - 2.4), gx = hc.x + Math.sin(this.ha) * r0, gz = hc.z + Math.cos(this.ha) * r0;
        this.pos.x += (gx - this.pos.x) * (1 - Math.exp(-dt * 1.5)); this.pos.z += (gz - this.pos.z) * (1 - Math.exp(-dt * 1.5));
        this.alt = 3.4 + Math.sin(this.t * 2.2) * 0.25;
        turn(5);
        if (Math.random() < dt * 4) this.sfx('wingbeat', { rate: 2.4, vol: 0.25 });
        this.zapT -= dt;
        if (this.zapT <= 0 && !this.shortT) {
          this.zapT = phase2 ? 1.9 : 2.6;
          const from = this.tipAt(this.tips[0]).lerp(this.tipAt(this.tips[1]), 0.5), to = player.pos.clone().add(V(0, 0.6, 0)), dv = to.clone().sub(from);
          this.bolt(from, from.clone().add(dv.clone().setLength(Math.min(dv.length(), 14))));
          this.proj.fire(from.clone(), dv.normalize().multiplyScalar(24), { color: 0xbff8ff, grav: 0, dmg: 2, owner: this.e, r: 0.5, life: 0.8 });
          this.sfx('thunder', { rate: 1.8, vol: 0.6 });
          this.hooks.zap?.();
        }
        if (this.t > 11) this.go('land');
        break;
      }
      case 'land':   // back down, the wings away
        this.alt = Math.max(0, this.alt - dt * 4);
        this.fly = Math.max(0, this.fly - dt * 2.5);
        if (this.alt <= 0 && this.fly <= 0) { this.fx.dust(this.pos.clone(), 12, 0x8a8aa0); this.sfx('land', { rate: 0.5 }); this.go('stalk'); }
        break;
      case 'fall': {   // dragged down by the horn: it drops, wings flailing, and lands on its back
        this.vy = (this.vy || 0) - 26 * dt;
        this.alt = Math.max(0, this.alt + this.vy * dt);
        this.fly = Math.max(0, this.fly - dt * 1.5);
        this.flipT = Math.min(1, this.t / 0.5);
        if (this.alt <= 0) {
          this.alt = 0; this.fly = 0; this.flipT = 1;
          this.fx.dust(this.pos.clone(), 22, 0x8a8aa0); this.fx.shake = Math.max(this.fx.shake, 1.2); this.sfx('slam', { rate: 0.6 });
          this.windows++; this.go('flipped'); this.hooks.flipped?.();
        }
        break;
      }
      case 'zap': {   // the horns crackle a second (it squares up to you), then lightning off their tips
        turn(this.t < 0.8 ? 5 : 0.5);
        if (!this.done && this.t > 1.0) {
          this.done = true;
          const from = this.tipAt(this.tips[0]).lerp(this.tipAt(this.tips[1]), 0.5), n = phase2 ? 3 : 1;
          for (let i = 0; i < n; i++) {
            const to = player.pos.clone().add(V(0, 0.6, 0)), dv = to.sub(from).applyAxisAngle(V(0, 1, 0), (i - (n - 1) / 2) * 0.28);
            this.bolt(from, from.clone().add(dv.clone().setLength(Math.min(dv.length(), 13))));
            this.proj.fire(from.clone(), dv.normalize().multiplyScalar(26), { color: 0xbff8ff, grav: 0, dmg: 2, owner: this.e, r: 0.5, life: 0.7 });
          }
          this.sfx('thunder', { rate: 1.7, vol: 0.7 });
          this.fx.shake = Math.max(this.fx.shake, 0.35);
          this.hooks.zap?.();
        }
        if (this.t > 1.5) this.go('stalk');
        break;
      }
      case 'flip':
        this.flipT = Math.min(1, this.t / 0.45);
        if (this.flipT >= 1) { this.go('flipped'); this.fx.dust(this.pos.clone(), 14, 0x8a8aa0); this.sfx('land', { rate: 0.5, vol: 1.3 }); }
        break;
      case 'flipped':
        if (this.t > 5.5) { this.go('right'); this.hooks.recover?.(); }
        break;
      case 'right':   // the horns dig into the floor and lever it back over
        this.flipT = Math.max(0, 1 - this.t / 0.6);
        if (!this.done) { this.done = true; this.fx.dust(this.pos.clone(), 16, 0x8a8aa0); this.sfx('rockhit', { rate: 0.6 }); }
        if (this.flipT <= 0) {
          this.go('stalk');
          if (phase2 && !this.angry) { this.angry = true; this.hooks.phase2?.(); }
        }
        break;
      case 'die':
        this.flipT = 1;
        if (Math.random() < dt * 20) this.fx.sparks(this.pos.clone().add(V(rnd(-1, 1), 1, rnd(-1, 1))), 0xffa040, 4, 3);
        if (this.t > 2.4) {
          this.state = 'dead';
          this.e.dead = true;
          this.enemies.list = this.enemies.list.filter((x) => x !== this.e);
          this.fx.shatter?.(this.pos.clone().add(V(0, 1, 0)), [0x5a5a6a, 0x3a3a48, 0xffa040], 40, 7);
          this.root.visible = false;
          if (this.arc) this.arc.visible = false;
          this.hooks.defeated?.();
        }
        break;
    }
    this.shortT = Math.max(0, this.shortT - dt); this.sweepCD -= dt;
    if (this.shortT > 0 && Math.random() < dt * 12) this.fx.sparks(this.tipAt(this.tips[Math.random() < 0.5 ? 0 : 1]), 0xffd040, 2, 2);   // (shorted: the coils spit gold)
    if (!['lift', 'hover', 'land', 'fall'].includes(this.state)) { this.alt = Math.max(0, this.alt - dt * 4); this.fly = Math.max(0, this.fly - dt * 3); }
    this.pos.y = this.y;
    this.sync(dt, t);
    // the crackle between the tips: charging, and a flicker as it stalks in its anger
    const arcOn = this.state === 'zap' && this.t < 1.1 || (phase2 && this.state === 'stalk' && Math.sin(t * 9) > 0.7);
    if (this.arc) {
      this.arc.visible = arcOn;
      if (arcOn) {
        const a = this.tipAt(this.tips[0]), b = this.tipAt(this.tips[1]), pos = this.arc.geometry.attributes.position, j = this.state === 'zap' ? 0.06 + this.t * 0.14 : 0.06;
        for (let i = 0; i < pos.count; i++) { const p = a.clone().lerp(b, i / (pos.count - 1)); if (i && i < pos.count - 1) p.add(V(rnd(-j, j), rnd(-j, j), rnd(-j, j))); pos.setXYZ(i, p.x, p.y, p.z); }
        pos.needsUpdate = true;
        if (Math.random() < dt * (this.state === 'zap' ? 40 : 10)) this.fx.sparks(Math.random() < 0.5 ? a : b, 0xbff8ff, 3, 2.5);
      }
    }
    for (const bo of this.bolts || []) { bo.t -= dt; bo.ln.material.opacity = Math.max(0, bo.t / 0.22); if (bo.t <= 0) { bo.ln.removeFromParent(); bo.ln.geometry.dispose(); } }
    if (this.bolts) this.bolts = this.bolts.filter((bo) => bo.t > 0);
  }
}

// ---------------------------------------------------------------- Shade, the hero's dark mirror
// A clone of the hero's own body, dark through, red-eyed, with a dark copy of the sword from the stone.
// Phase 1: it stands mirrored across the hall from you, matches your steps, swings when you're close and
//          parries every blade. A hammer pound nearby floors it; then the sword gets through.
// Phase 2 (half health): the floor falls into islands. It hops between them and throws dark beams; a fire
//          arrow, or a beam blocked back at it, staggers it. Float across and cut. Each window is capped.
export class Shade {
  // rig: a skeleton clone of hero.glb taken before the hero's props came off it, on PS1 materials
  constructor(scene, fx, enemies, proj, sfx, rig, clips) {
    Object.assign(this, { scene, fx, enemies, proj, sfx });
    this.sfx = (n, o = {}) => sfx(n, o.at || o.flat ? o : { at: this.pos, ref: 9, ...o });   // (its sounds from it)
    this.root = rig;
    this.root.visible = false;
    scene.add(this.root);
    this.mats = [];
    for (const n of ['Sword', 'Shield']) rig.getObjectByName(n)?.removeFromParent();
    const blade = rig.getObjectByName('LegendSword');
    const darkBlade = ps1Mat({ color: 0x9a40ff, emissive: true });
    blade?.traverse((o) => { if (o.isMesh) { o.material = darkBlade; o.userData.blade = true; } });
    rig.traverse((o) => {
      if (!o.isMesh || o.userData.blade) return;
      o.frustumCulled = false;
      const list = Array.isArray(o.material) ? o.material : [o.material];
      const out = list.map((m) => {
        const c = m.clone();
        if (c.uniforms?.uColor) c.uniforms.uColor.value.set(0x2a1838);
        this.mats.push(c);
        return c;
      });
      o.material = Array.isArray(o.material) ? out : out[0];
    });
    this.bones = {};
    rig.traverse((o) => { if (o.isBone) this.bones[o.name.replace(/\W/g, '')] = o; });
    // red eyes on the head
    const eyeM = ps1Mat({ color: 0xff2a1a, emissive: true, fog: false });
    this.eyes = [-1, 1].map((s) => {
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.035, 0), eyeM);
      m.userData.s = s;
      scene.add(m);
      m.visible = false;
      return m;
    });
    this.mixer = new THREE.AnimationMixer(rig);
    this.acts = {};
    for (const c of clips) this.acts[c.name] = this.mixer.clipAction(c);
    for (const n of ['Slash', 'Overhead', 'Hurt', 'Knockdown', 'SideHopL', 'SideHopR', 'Backflip', 'Faint', 'Jump']) {
      const a = this.acts[n];
      if (a) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; }
    }
    this.hpMax = 30;
    this.pos = V(0, 0, 0);
    this.yaw = 0;
    this.vy = 0;
    this.hooks = {};
    this.state = 'dormant';
    this.e = bossRecord(this, 'shade', { r: 0.6, h: 1.7, goo: 0x8a30ff, heavy: true, name: 'SHADE' }, this.pos, this.root, this.mats, () => (this.state === 'floored' ? 0.4 : 0.9));
  }

  play(name, fade = 0.12, ts = 1) {
    const a = this.acts[name];
    if (!a || this.cur === a) return;
    a.reset().setEffectiveTimeScale(ts).setEffectiveWeight(1).fadeIn(fade).play();
    this.cur?.fadeOut(fade);
    this.cur = a;
  }

  setup(room, y, sky) {
    this.room = room;
    this.y = y;
    this.sky = sky;
    this.c = room.c.clone().setY(y);
    const f = DIRS[room.din];
    this.pos.set(this.c.x + f[0] * 5, y, this.c.z + f[1] * 5);
    this.yaw = Math.atan2(-f[0], -f[1]);
    this.root.visible = true;
    for (const m of this.eyes) m.visible = true;
    this.state = 'idle';
    this.play('LockIdle', 0.01);
    this.sync(0, 0);
  }

  startFight() {
    const e = this.e;
    e.dead = false;
    e.hp = this.hpMax;
    this.windows = 0;
    this.phase2 = false;
    this.go('mirror');
    if (!this.enemies.list.includes(e)) this.enemies.list.push(e);
    this.hooks.hp?.(e.hp, this.hpMax);
  }

  go(s) { this.state = s; this.t = 0; this.done = false; this.e.state = s === 'die' ? 'dying' : 'boss'; }

  // what one weak window may take it down to
  get floor() { return this.windows <= 1 ? this.hpMax / 2 : this.windows === 2 ? this.hpMax / 4 : 0; }

  onHit(move, front, breaker, at) {
    if (['dormant', 'idle', 'die', 'dead', 'break'].includes(this.state)) return;
    if (move.reflected || (move.fire && this.phase2)) { this.stagger(at); return; }
    if (this.state === 'floored' || this.state === 'stagger') {
      const G = window.__game?.G;
      if (!G?.nightLight) { this.hooks.noLight?.(at); return; }
      this.damage(move.dmg, at); return;
    }
    // parried
    this.fx.sparks(at, 0xb050ff, 12, 6);
    this.fx.sparks(at, 0xffffff, 4, 4);
    this.sfx('block', { rate: 0.8 });
    if (this.state === 'mirror' || this.state === 'perch') this.play(Math.random() < 0.5 ? 'SideHopL' : 'SideHopR', 0.06, 1.4);
    this.hooks.parry?.();
  }

  stagger(at) {
    if (!this.phase2 || this.state === 'stagger') return;
    this.windows++;
    this.go('stagger');
    this.play('Hurt', 0.05);
    this.fx.sparks(at || this.pos.clone().add(V(0, 1, 0)), 0xff9030, 16, 6);
    this.sfx('shade_laugh', { rate: 0.7 });
    this.hooks.stagger?.();
  }

  onPound(p) {
    if (this.phase2 || !['mirror', 'swing'].includes(this.state)) return false;
    if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) > 4) return false;
    this.windows++;
    this.go('floored');
    this.play('Knockdown', 0.05);
    this.sfx('slam', { rate: 0.8 });
    this.hooks.floored?.();
    return true;
  }

  damage(n, at) {
    const e = this.e, floor = this.floor;
    e.hp = Math.max(floor, e.hp - n);
    e.flash = 0.14;
    this.fx.sparks(at, 0x8a30ff, 12, 6);
    this.fx.sparks(at, 0xffffff, 5, 4);
    this.hooks.hp?.(e.hp, this.hpMax);
    this.hooks.hurt?.();
    if (e.hp <= 0) { this.go('die'); this.play('Faint', 0.1); this.hooks.dying?.(); return; }
    if (e.hp <= floor) {
      if (!this.phase2) { this.phase2 = true; this.go('break'); this.play('Backflip', 0.05); this.hooks.phase2?.(); }
      else { this.go('hop'); this.hooks.recover?.(); }
    }
  }

  // which island it stands on next: never the one the hero is on
  nextIsland(player) {
    const isl = this.room.islands;
    const mine = isl.reduce((b, p) => (p.distanceTo(player.pos) < b.distanceTo(player.pos) ? p : b), isl[0]);
    const opts = isl.filter((p) => p !== mine && p.distanceTo(this.pos) > 1);
    return opts[Math.floor(Math.random() * opts.length)] || isl[0];
  }

  sync(dt, t) {
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    this.mixer.update(dt);
    this.root.updateMatrixWorld(true);
    const h = this.bones.head;
    if (h) {
      const hp = h.getWorldPosition(V(0, 0, 0)), f = V(Math.sin(this.yaw), 0, Math.cos(this.yaw)), r = V(f.z, 0, -f.x);
      for (const m of this.eyes) m.position.copy(hp).addScaledVector(f, 0.13).addScaledVector(r, m.userData.s * 0.055).add(V(0, 0.06, 0));
    }
  }

  update(dt, player, t) {
    if (this.state === 'dormant' || this.state === 'dead') return;
    this.t += dt;
    const c = this.c;
    const toP = V(player.pos.x - this.pos.x, 0, player.pos.z - this.pos.z), d = toP.length();
    const want = Math.atan2(toP.x, toP.z);
    const turn = (k) => { this.yaw += wrap(want - this.yaw) * (1 - Math.exp(-dt * k)); };
    switch (this.state) {
      case 'idle': turn(4); break;
      case 'mirror': {
        // your reflection across the middle of the hall
        const m = V(2 * c.x - player.pos.x, this.y, 2 * c.z - player.pos.z);
        const lim = this.room.h - 1.5;
        m.x = Math.max(c.x - lim, Math.min(c.x + lim, m.x)); m.z = Math.max(c.z - lim, Math.min(c.z + lim, m.z));
        const before = this.pos.clone();
        this.pos.lerp(m, 1 - Math.exp(-dt * 6));
        turn(10);
        const sp = before.distanceTo(this.pos) / Math.max(dt, 1e-3);
        if (!['SideHopL', 'SideHopR'].includes(this.cur?.getClip().name) || !this.cur.isRunning()) this.play(sp > 1 ? 'LockFwd' : 'LockIdle', 0.15);
        if (d < 2.8 && this.t > 0.7) { this.go('swing'); this.play(Math.random() < 0.5 ? 'Slash' : 'Overhead', 0.06, 1.1); this.sfx('swing', { rate: 0.7 }); }
        break;
      }
      case 'swing':
        turn(4);
        if (this.t > 0.32 && !this.done) {
          this.done = true;
          if (d < 2.6 && Math.abs(wrap(want - this.yaw)) < 1.0) player.hurt(2, this.pos, false);
        }
        if (this.t > 0.8) this.go('mirror');
        break;
      case 'floored':
        if (this.t > 3.6) { this.go('mirror'); this.play('LockIdle', 0.3); this.sfx('shade_laugh'); this.hooks.recover?.(); }
        break;
      case 'break':   // it leaps to the middle; the floor goes
        this.pos.lerp(V(c.x, this.y, c.z), 1 - Math.exp(-dt * 4));
        if (this.t > 0.6 && !this.done) { this.done = true; this.sky.breakFloor(this.room); this.sfx('shade_laugh', { rate: 0.8 }); }
        if (this.t > 2.6) { this.go('hop'); }
        break;
      case 'hop': {
        if (!this.hopTo) { this.hopTo = this.nextIsland(player); this.hopFrom = this.pos.clone(); this.play('Jump', 0.08); this.sfx('whoosh', { rate: 0.8 }); }
        const k = Math.min(1, this.t / 0.9);
        this.pos.lerpVectors(this.hopFrom, this.hopTo, k);
        this.pos.y = this.y + Math.sin(k * Math.PI) * 3;
        turn(6);
        if (k >= 1) { this.pos.y = this.y; this.hopTo = null; this.go('perch'); this.play('LockIdle', 0.15); this.fx.dust(this.pos.clone(), 6, 0x4a3a5a); }
        break;
      }
      case 'perch':
        turn(6);
        if (this.t > 1.0 && !this.done) {
          this.done = true;
          this.play('Overhead', 0.06, 1.2);
          const from = this.pos.clone().add(V(0, 1.3, 0)), tgt = player.pos.clone().add(V(0, 0.7, 0));
          this.proj.fire(from, tgt.sub(from).normalize().multiplyScalar(14), { color: 0x9a40ff, grav: 0, dmg: 2, owner: this.e, r: 0.4, life: 3, heavy: false });
          this.sfx('fire', { rate: 0.6 });
        }
        if (this.t > 2.2) this.go(Math.random() < 0.5 ? 'perch' : 'hop');
        // too close on its island: a swing
        if (d < 2.4 && this.t > 0.4 && this.t < 1.0) { this.go('swing2'); this.play('Slash', 0.06, 1.2); }
        break;
      case 'swing2':
        turn(4);
        if (this.t > 0.32 && !this.done) { this.done = true; if (d < 2.6) player.hurt(2, this.pos, false); }
        if (this.t > 0.9) this.go('hop');
        break;
      case 'stagger':
        if (Math.random() < dt * 10) this.fx.sprite(this.pos.clone().add(V(rnd(-0.4, 0.4), rnd(0.6, 1.8), rnd(-0.4, 0.4))), 0xff9030, { v: V(0, 1, 0), life: 0.4, size: 0.25 });
        if (this.t > 4.5) { this.go('hop'); this.hooks.recover?.(); }
        break;
      case 'die':
        if (this.t > 2.6) {
          this.state = 'dead';
          this.e.dead = true;
          this.enemies.list = this.enemies.list.filter((x) => x !== this.e);
          this.fx.sparks(this.pos.clone().add(V(0, 1, 0)), 0x8a30ff, 30, 7);
          this.root.visible = false;
          for (const m of this.eyes) m.visible = false;
          this.hooks.defeated?.();
        }
        break;
    }
    this.sync(dt, t);
  }
}
