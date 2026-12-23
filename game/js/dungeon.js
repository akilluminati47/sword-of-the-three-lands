// Lord Gharn's keep: a generated run of rooms floating far above the island (the outdoor
// physics just sees floors and walls). Layout and puzzle order come from the world seed;
// every layout is checked before use (the throne must be reachable from the gate).
//   entry   - the gate hall (the way out is always open)
//   eye     - shoot the eye targets to raise the bars
//   kill    - the bars drop; beat the dark guards
//   lever   - a pit splits the room; the lever on the near side runs a bridge out
//   torch   - shoot an arrow through the brazier flame to light the torches
//   crystal - shoot the crystal on its pillar: the bars rise for a while
//   key     - a side store room with a chest and a small key; a locked door further on
//   (the hall of eyes also keeps a chest: the map and the compass)
//   vault   - a pit, and the big chest up on a ledge: shoot the eye to drop the ladder, climb, take the
//             Chainshot, then bite the ringed post across the pit to get out
//   chasm   - a wide chasm: chain to the ringed post on a high pillar, then to the far side
//   wind    - a narrow walk over pits with gusts; shelter behind pillars
//   twist   - spinning arches, the view rolls
//   dining  - the ghosts' hall, a big room in the middle of the keep: the last sister's lantern lights
//             the hero's arrows (magic and fire arrows from then on)
//   swing   - lanterns on chains over a pit: jump on, swing, jump off to the next; one chain climbs to a balcony
//             with a chest. Fall in and a ladder takes you back up
//   trial   - pull the lever and stones rise out of the pit for a few seconds: cross before they sink
//   throne  - Gharn, behind the boss door: the BOSS KEY is in the twisting hall's hidden chest
// Secret torches: unlit sconces that open no door. Light them all with fire and a hidden chest appears
// (twisting hall: the throne key; the chasm: a magic refill). Red eyes only wake to a fire arrow.
// No soft locks: puzzle elements are always on the reachable side, arrows never run out,
// doors stay open once solved, the crystal can be struck again, pits put you back at the door.
import * as THREE from 'three';
import { ps1Mat, tiledCyl } from './ps1.js';
import { ps1ify } from './puppet.js';
import { mulberry32 } from './noise.js';
import { BIOME_MIX } from './enemies.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));   // (an angle, the short way round)
export const KEEP_Y = 400;
export const P = 22, HALF = 8, WALL = 7, DOOR = 1.6;
const WALL0 = WALL;
const CR_GREEN = new THREE.Color(0.3, 1.0, 0.45), CR_WHITE = new THREE.Color(1, 1, 1), CR_ICE = new THREE.Color(0.55, 0.85, 1.0);
const ROOM_H = { dining: 11 };   // half-size per room type (the dining hall is the big one)
export const DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0]];   // grid steps: N(+z) E(+x) S(-z) W(-x)
const NAMES = { entry: 'GATE HALL', eye: 'HALL OF EYES', kill: 'GUARD ROOM', lever: 'THE PIT', torch: 'EMBER ROOM', crystal: 'CRYSTAL ROOM',
  key: 'STORE ROOM', wind: 'WIND HALL', twist: 'TWISTING HALL', dining: 'DINING HALL', throne: 'THRONE ROOM', vault: 'CHAIN VAULT', chasm: 'THE CHASM',
  swing: 'LANTERN HALL', trial: 'RISING HALL', guard: 'GUARD HALL' };
const STRAIGHT = new Set(['lever', 'wind', 'twist', 'vault', 'chasm', 'swing', 'trial']);
const TRIAL_T = 8;   // seconds the rising hall's stones stay up (the long hall: more, by the number of stones)
// the lantern hall and the rising hall run two grid cells long: a long drop to cross, a few swings or many stones
const LONG = new Set(['swing', 'trial', 'lever']);
export const LEDGE = 3.4;
export const KINDS = BIOME_MIX.flat().filter((k) => !['spitter'].includes(k));

// keep slabs: cut into ~2 m pieces (big PS1 polygons swim under the affine warp) and tiled by
// world size, so floors and walls keep the same texel size however big they are (no stretching)
const TILE = 3;
export const SEAM = 0.004;   // floors that overlap another floor's edge sit this much lower (no z-fighting)
function slab(w, h, d, x, y, z, yaw) {
  const seg = (n) => Math.max(1, Math.min(32, Math.round(n / 2)));   // (cells about 2 m apart however long: no affine stretch)
  const g = new THREE.BoxGeometry(w, h, d, seg(w), seg(h), seg(d));
  const pos = g.attributes.position, nrm = g.attributes.normal, uv = g.attributes.uv;
  const c = Math.cos(yaw), s = Math.sin(yaw), ox = x * c - z * s, oz = x * s + z * c;
  for (let i = 0; i < pos.count; i++) {
    const hx = ox + pos.getX(i), hz = oz + pos.getZ(i), wy = y + pos.getY(i);
    if (Math.abs(nrm.getY(i)) > 0.5) uv.setXY(i, hx / TILE, hz / TILE);
    else if (Math.abs(nrm.getX(i)) > 0.5) uv.setXY(i, hz / TILE, wy / TILE);
    else uv.setXY(i, hx / TILE, wy / TILE);
  }
  return g;
}

export function shuffle(a, R) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

export class Keep {
  // opts: Y (floor height), tpl (shared prop templates), colors (wall/floor/trim/dark tints)
  constructor(scene, world, fx, enemies, proj, sfx, gltf, T, seed, opts = {}) {
    Object.assign(this, { scene, world, fx, enemies, proj, sfx, T });
    this.Y = opts.Y ?? KEEP_Y;
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);
    this.tpl = opts.tpl || {};
    if (!opts.tpl) for (const c of [...gltf.scene.children]) if (c.name.startsWith('Keep_')) { c.removeFromParent(); c.position.set(0, 0, 0); ps1ify(c); this.tpl[c.name.slice(5)] = c; }
    Object.assign(this.tpl, opts.extra || {});   // lantern, chain link, boss chest, boss key (extras.glb)
    this.bossKey = false;
    const C = { wall: 0x8a7a9a, floor: 0x7a6a7a, dark: 0x0a0610, trim: 0x5a4a6a, ...opts.colors };
    this.PITS = new Set(['lever', 'wind', 'vault', 'chasm', 'swing', 'trial', ...(opts.pits || [])]);
    this.names = { ...NAMES, ...opts.names };
    this.M = {
      wall: ps1Mat({ map: T.stone, color: C.wall }), floor: ps1Mat({ map: T.tiles, color: C.floor, affine: 0.4 }),
      dark: ps1Mat({ color: C.dark }), carpet: ps1Mat({ map: T.white, color: 0x7a1424 }), trim: ps1Mat({ map: T.stone, color: C.trim }),
      banner: ps1Mat({ color: 0x8a1428, side: THREE.DoubleSide }), flame: ps1Mat({ color: 0xffa040, emissive: true }),
      glowRed: ps1Mat({ color: 0xff3a1a, emissive: true }),
    };
    this.keys = 0;
    this.grapples = [];   // everything with the gold rings: { p, r, land, room }
    this.hasMap = this.hasCompass = false;
    this.active = false;
    this.hooks = {};
    this.init?.(opts);
    this.gen(seed);
    this.build();
  }

  // ---------------------------------------------------------------- layout
  gen(seed) {
    for (let attempt = 0; attempt < 80; attempt++) {
      const R = mulberry32(seed * 977 + attempt * 131 + 7);
      // early on: a guard room to clear and the lantern hall to swing across
      const order = ['entry', 'kill', 'eye', 'swing', ...shuffle([['lever', 'guard'], ['crystal'], ['trial', 'guard', 'trial']], R).flat(), 'dining', 'torch', 'vault', 'chasm', 'wind', 'twist', 'throne'];
      const rooms = [{ type: 'entry', gx: 0, gz: 0, din: 0 }];
      const used = new Map([['0,0', 0]]);
      let ok = true, dir = 0;
      for (let i = 1; i < order.length && ok; i++) {
        const prev = rooms[i - 1], long = LONG.has(order[i]);
        const opts = STRAIGHT.has(prev.type) || prev.type === 'entry' ? [dir] : shuffle([dir, (dir + 1) % 4, (dir + 3) % 4], R);
        ok = false;
        for (const d of opts) {
          if (d === 2) continue;   // keep heading away from the gate
          const bx = prev.long ? prev.ex : prev.gx, bz = prev.long ? prev.ez : prev.gz;
          const gx = bx + DIRS[d][0], gz = bz + DIRS[d][1], ex = gx + DIRS[d][0], ez = gz + DIRS[d][1];
          if (used.has(`${gx},${gz}`) || (long && used.has(`${ex},${ez}`))) continue;
          prev.dout = d;
          rooms.push(long ? { type: order[i], gx, gz, din: d, long, ex, ez } : { type: order[i], gx, gz, din: d });
          used.set(`${gx},${gz}`, i);
          if (long) used.set(`${ex},${ez}`, i);
          dir = d;
          ok = true;
          break;
        }
      }
      if (!ok) continue;
      rooms[rooms.length - 1].dout = -1;
      // store room with the small key off one of the early puzzle rooms; the lock goes on a later door
      const kOpts = [];
      for (let i = 1; i <= 3; i++) for (let d = 0; d < 4; d++) {
        const r = rooms[i], gx = r.gx + DIRS[d][0], gz = r.gz + DIRS[d][1];
        if (STRAIGHT.has(r.type)) continue;   // no side door over a pit
        if (d === (r.din + 2) % 4 || d === r.dout || used.has(`${gx},${gz}`)) continue;
        kOpts.push({ i, d, gx, gz });
      }
      if (!kOpts.length) continue;
      const ko = kOpts[Math.floor(R() * kOpts.length)];
      const keyRoom = { type: 'key', gx: ko.gx, gz: ko.gz, din: ko.d, dout: -1, side: true };
      rooms.push(keyRoom);
      used.set(`${ko.gx},${ko.gz}`, rooms.length - 1);
      // the lock goes on a later door that isn't already barred by a puzzle
      const lockOpts = [];
      for (let i = ko.i + 1; i < rooms.length - 2; i++) if (['lever', 'wind', 'chasm', 'trial'].includes(rooms[i].type)) lockOpts.push(i);
      if (!lockOpts.length) continue;
      const lockAt = lockOpts[Math.floor(R() * lockOpts.length)];
      // doors
      const doors = [];
      const main = rooms.filter((r) => !r.side);
      const bossAt = main.findIndex((r) => r.type === 'twist');   // the throne door: the boss key is the twisting hall's secret
      for (let i = 0; i < main.length - 1; i++) {
        const a = main[i];
        const req = i === bossAt ? 'boss' : i === lockAt ? 'locked' : ['eye', 'kill', 'guard', 'torch', 'crystal', 'dining'].includes(a.type) ? 'barred' : 'open';
        doors.push({ a: i, b: i + 1, d: a.dout, req });
      }
      doors.push({ a: ko.i, b: rooms.indexOf(keyRoom), d: ko.d, req: 'open' });
      this.R = R;
      if (!this.validate(rooms, doors)) continue;
      this.rooms = rooms;
      this.doors = doors;
      this.attempts = attempt + 1;
      return;
    }
    throw new Error('keep: no layout');
  }

  // can the throne be reached from the gate? (every puzzle's parts are inside its own room)
  validate(rooms, doors) {
    const reach = new Set([0]), solved = new Set(), unlocked = new Set();
    let keys = 0, gotKey = false, changed = true, bossKey = false;
    while (changed) {
      changed = false;
      for (const i of reach) if (!solved.has(i)) {
        solved.add(i);
        changed = true;
        if (rooms[i].type === 'key' && !gotKey) { gotKey = true; keys++; }
        if (rooms[i].type === 'twist') bossKey = true;   // the hidden chest's boss key (fire arrows come before it, from the dining hall)
      }
      for (const dr of doors) {
        if (!reach.has(dr.a) || reach.has(dr.b)) continue;
        let pass = dr.req === 'open' || (dr.req === 'barred' && solved.has(dr.a)) || (dr.req === 'boss' && bossKey) || unlocked.has(dr);
        if (!pass && dr.req === 'locked' && keys > 0) { keys--; unlocked.add(dr); pass = true; }
        if (pass) { reach.add(dr.b); changed = true; }
      }
    }
    const throne = rooms.findIndex((r) => r.type === 'throne');
    return reach.has(throne) && gotKey;
  }

  // ---------------------------------------------------------------- geometry
  center(r) { return r.long ? V(((r.gx + r.ex) / 2) * P, this.Y, ((r.gz + r.ez) / 2) * P) : V(r.gx * P, this.Y, r.gz * P); }
  // half the room's size toward direction d: the long rooms run long along the way through them
  ext(r, d) { return (d % 4) % 2 === r.din % 2 ? (r.hl ?? r.h) : r.h; }

  // room-local (u right, w forward along the way in) -> world
  L(r, u, w, y = 0) {
    const f = DIRS[r.din], c = this.center(r);
    return V(c.x + f[1] * u + f[0] * w, this.Y + y, c.z - f[0] * u + f[1] * w);
  }

  yawIn(r) { const f = DIRS[r.din]; return Math.atan2(f[0], f[1]); }

  box(w, h, d, mat, x, y, z, solid = true, yaw = 0) {
    const m = new THREE.Mesh(slab(w, h, d, x, y, z, yaw), mat);
    m.position.set(x, y, z);
    m.rotation.y = yaw;
    this.group.add(m);
    let s = null;
    if (solid) s = this.world.addBox(x, z, w / 2, d / 2, yaw, y - h / 2, y + h / 2);
    return { m, s };
  }

  prop(name, p, yaw = 0, s = 1) {
    const o = this.tpl[name].clone();
    o.position.copy(p);
    o.rotation.y = yaw;
    o.scale.setScalar(s);
    this.group.add(o);
    return o;
  }

  build() {
    const M = this.M;
    this.rooms.forEach((r, i) => { r.i = i; r.c = this.center(r); r.h = this.roomH?.[r.type] || ROOM_H[r.type] || HALF; r.hl = r.long ? P / 2 + r.h : r.h; r.name = this.names[r.type]; r.solved = false; r.visited = false; });
    // which sides of each room have doors
    for (const dr of this.doors) {
      const a = this.rooms[dr.a], b = this.rooms[dr.b];
      (a.doorSides ||= {})[dr.d] = dr;
      (b.doorSides ||= {})[(dr.d + 2) % 4] = dr;
      dr.ra = a; dr.rb = b;
    }
    this.rooms[0].doorSides[2] = { outside: true };   // the gate back out
    for (const r of this.rooms) this.buildShell(r);
    for (const dr of this.doors) this.buildDoor(dr);
    for (const r of this.rooms) this['room_' + r.type]?.(r);
    this.cleanLamps();
  }

  buildShell(r) {
    const M = this.M, c = r.c, H = r.h, pits = this.PITS.has(r.type), EX = this.ext(r, 1), EZ = this.ext(r, 0);
    const WALL = this.wallH?.[r.type] || WALL0;
    if (!pits) this.box(EX * 2 + 2, 1, EZ * 2 + 2, M.floor, c.x, this.Y - 0.5, c.z);
    for (let d = 0; d < 4; d++) {
      const [dx, dz] = DIRS[d], door = r.doorSides?.[d], E = this.ext(r, d), S = this.ext(r, d + 1);   // out to this wall; half its length
      const wx = c.x + dx * (E + 0.5), wz = c.z + dz * (E + 0.5);
      const along = dx === 0;   // wall runs along x
      const seg = (from, to) => {
        const mid = (from + to) / 2, len = to - from;
        if (along) this.box(len, WALL, 1, M.wall, c.x + mid, this.Y + WALL / 2, wz);
        else this.box(1, WALL, len, M.wall, wx, this.Y + WALL / 2, c.z + mid);
      };
      const nz = !door && r.niche?.d === d ? r.niche : null;
      if (nz) {   // a square recess in this wall (the lantern window's): the wall either side, under it, over it, and its back
        const a = along ? nz.p.x - c.x : nz.p.z - c.z, hw = nz.w / 2;
        seg(-S - 1, a - hw); seg(a + hw, S + 1);
        const part = (h, y, t, off) => along ? this.box(nz.w, h, t, M.wall, c.x + a, this.Y + y, wz + dz * off) : this.box(t, h, nz.w, M.wall, wx + dx * off, this.Y + y, c.z + a);
        part(nz.y0, nz.y0 / 2, 1, 0); part(WALL - nz.y1, (nz.y1 + WALL) / 2, 1, 0); part(nz.y1 - nz.y0, (nz.y0 + nz.y1) / 2, 0.3, 0.35);
      } else if (!door) seg(-S - 1, S + 1);
      else {
        seg(-S - 1, -DOOR); seg(DOOR, S + 1);
        if (along) this.box(DOOR * 2, WALL - 4, 1, M.wall, c.x, this.Y + 4 + (WALL - 4) / 2, wz);
        else this.box(1, WALL - 4, DOOR * 2, M.wall, wx, this.Y + 4 + (WALL - 4) / 2, c.z);
        // trim round the door
        for (const s of [-1, 1]) {
          if (along) this.box(0.4, 4, 1.3, M.trim, c.x + s * DOOR, this.Y + 2, wz, false);
          else this.box(1.3, 4, 0.4, M.trim, wx, this.Y + 2, c.z + s * DOOR, false);
        }
      }
    }
    // a band of trim and torches round the top, dark beams overhead
    const glow = (p) => { const g = this.world.glow(0xff9a40, 2.2); g.position.copy(p); this.group.add(g); return g; };
    for (const [u, w] of [[-H + 0.3, -4], [H - 0.3, 4]]) {
      const side = u < 0 ? 3 : 1;
      const d = (r.din + side) % 4;
      if (r.doorSides?.[d] && Math.abs(w) < 2.5) continue;
      if (r.type === 'torch') continue;
      const p = this.L(r, u, w, 3.2);
      const yaw = this.yawIn(r) + (u < 0 ? Math.PI / 2 : -Math.PI / 2), o = this.prop('Sconce', p, yaw, 1.6);
      const f = this.box(0.18, 0.34, 0.18, this.M.flame, p.x, p.y + 0.95, p.z, false);
      f.m.position.copy(this.L(r, u + (u < 0 ? 0.4 : -0.4), w, 4.15));
      (this.lamps ||= []).push({ r, o, p, yaw, parts: [f.m, glow(f.m.position)] });
    }
    for (let k = -3; k <= 3; k++) if (Math.abs(k * 6) < EZ - 1) this.box(EX * 2 + 2, 0.5, 0.6, this.M.dark, c.x, this.Y + WALL + 0.25, c.z + k * 6, false);
  }

  buildDoor(dr) {
    const a = dr.ra, b = dr.rb, c = a.c, [dx, dz] = DIRS[dr.d];
    // short passage between the two rooms (from a's wall to b's)
    const D = Math.abs((b.c.x - a.c.x) * dx + (b.c.z - a.c.z) * dz);   // (centre to centre along the way)
    const s0 = this.ext(a, dr.d), s1 = D - this.ext(b, dr.d), mid = (s0 + s1) / 2, len = s1 - s0;
    const mx = c.x + dx * mid, mz = c.z + dz * mid, along = dx === 0;
    if (along) {
      this.box(DOOR * 2 + 0.4, 1, len, this.M.floor, mx, this.Y - 0.5, mz).m.position.y -= SEAM;
      for (const s of [-1, 1]) this.box(1, WALL, len - 2, this.M.wall, mx + s * (DOOR + 0.5), this.Y + WALL / 2, mz);
    } else {
      this.box(len, 1, DOOR * 2 + 0.4, this.M.floor, mx, this.Y - 0.5, mz).m.position.y -= SEAM;
      for (const s of [-1, 1]) this.box(len - 2, WALL, 1, this.M.wall, mx, this.Y + WALL / 2, mz + s * (DOOR + 0.5));
    }
    dr.barAt = { p: V(c.x + dx * (s0 + 0.5), this.Y, c.z + dz * (s0 + 0.5)), yaw: Math.atan2(dx, dz), along };   // (where bars go, even on an open door: lockIn)
    if (dr.req === 'open') return;
    // bars across the doorway on room a's side
    const yaw = Math.atan2(dx, dz);
    const p = V(c.x + dx * (s0 + 0.5), this.Y, c.z + dz * (s0 + 0.5));
    dr.bars = this.prop('Bars', p, yaw, 1.05);
    dr.solid = this.world.addBox(p.x, p.z, along ? DOOR : 0.3, along ? 0.3 : DOOR, 0, this.Y - 1, this.Y + 4.2);
    dr.lift = 0;
    if (dr.req === 'locked' || dr.req === 'boss') {
      // a gold padlock (keep.glb Keep_Lock); a boss door's is the gold skull with horns and red eyes (Keep_LockSkull)
      const boss = dr.req === 'boss' && this.tpl.LockSkull;
      dr.lock = this.prop(boss ? 'LockSkull' : 'Lock', p.clone().add(V(-dx * 0.25, dr.req === 'boss' ? 1.9 : 1.6, -dz * 0.25)), yaw, dr.req === 'boss' ? (boss ? 1.55 : 2.2) : 1.3);
      dr.lock.rotation.x = 0; dr.lock.rotation.y = yaw + Math.PI;   // (its face toward the way you come: room a's side)
      if (dr.req === 'boss') {   // the boss lock: a red glow about the skull
        const g = this.world.glow(0xff6040, 1.8); g.position.copy(dr.lock.position); this.group.add(g); dr.glow = g;
        dr.lock.userData.glow = g;   // (unlockScene takes it with the lock when it springs off)
      }
    }
  }

  // ---------------------------------------------------------------- rooms
  room_entry(r) {
    for (const [u, w] of [[-5, -2], [5, -2], [-5, 4], [5, 4]]) { this.prop('Pillar', this.L(r, u, w), 0, 1.2); this.cyl(this.L(r, u, w), 0.85, 6); }
    for (const s of [-1, 1]) this.banner(this.L(r, s * 7.4, 1, 3.5), this.yawIn(r) + s * Math.PI / 2);
    r.spawn = [[-3, 3], [3, 3], [0, 5.5]];
    r.exitDoor = { pos: this.L(r, 0, -HALF - 0.2), outside: true };
    // the gate back out: a dark archway you can't fall through
    const g = this.L(r, 0, -HALF - 0.6, 2);
    const along = DIRS[r.din][0] === 0;
    this.box(along ? DOOR * 2 : 0.3, 4, along ? 0.3 : DOOR * 2, this.M.dark, g.x, g.y, g.z);
  }

  room_eye(r) {
    r.eyes = [];
    const out = this.exitSide(r);
    r.eyes.push(this.eye(out.top));
    const sides = [1, 3].map((s) => (r.din + s) % 4).filter((d) => !r.doorSides?.[d]);
    if (sides.length && this.R() < 0.7) {
      const d = sides[Math.floor(this.R() * sides.length)], [dx, dz] = DIRS[d], w = (this.R() - 0.5) * 8;
      const c = r.c, along = dx === 0;
      const p = V(c.x + dx * (HALF - 0.05) + (along ? w : 0), this.Y + 3.6 + this.R() * 1.4, c.z + dz * (HALF - 0.05) + (along ? 0 : w));
      r.eyes.push(this.eye({ p, yaw: Math.atan2(-dx, -dz) }));
    }
    r.spawn = [[-4, 0], [4, 1]];
    this.chestAt(r, -5.6, -5.6, this.eyeChest ?? 'map');
  }

  // a chest facing the middle of its room (kind: key, map, chain)
  chestAt(r, u, w, kind, big = false, y = 0, face = null) {
    const p = this.L(r, u, w, y), yaw = face ?? Math.atan2(r.c.x - p.x, r.c.z - p.z), boss = kind === 'boss';
    const s = boss ? 1.15 : big ? 1.25 : 1.3, o = this.prop(boss ? 'BossChest' : big ? 'BigChest' : 'Chest', p, yaw, s);
    const [hx, hz, h] = boss ? [0.9, 0.6, 1.05] : big ? [1.08, 0.68, 1.15] : [0.75, 0.5, 0.8];
    const solid = this.world.addBox(p.x, p.z, hx, hz, yaw, p.y - 1, p.y + h);
    r.chest = { p, o, s, solid, lid: o.getObjectByName(boss ? 'Extra_BossChestLid' : big ? 'Keep_BigChestLid' : 'Keep_ChestLid'), open: false, kind, big: big || boss, boss };
    // its lock on the front, under the lid (the hero punches it off): a little gold padlock, or for the boss key the
    // gold skull, small
    const lt = boss && this.tpl.LockSkull ? 'LockSkull' : this.tpl.Lock ? 'Lock' : null;
    if (lt) {
      const f = V(Math.sin(yaw), 0, Math.cos(yaw)), lk = this.prop(lt, V(0, 0, 0), yaw, 1);
      lk.rotation.x = 0; lk.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(lk), k = (boss ? 0.34 : big ? 0.3 : 0.24) / Math.max(0.01, bb.max.y - bb.min.y);
      lk.scale.setScalar(k);
      lk.position.copy(p).addScaledVector(f, hz + 0.04).add(V(0, h * 0.62 - ((bb.min.y + bb.max.y) / 2) * k, 0));
      o.updateMatrixWorld(true); o.attach(lk);   // (on the chest: hidden with it, grows in with it)
      r.chest.lock = lk;
    }
    if (boss) { const g = this.world.glow(0xff5040, 2.4); g.position.copy(p).add(V(0, 0.8, 0)); g.material.opacity = 0.6; this.group.add(g); r.chest.glow = g; }
  }

  // unlit sconces that open no door: light them all with fire and the hidden chest appears.
  // spots: [u, w, wall] (wall: 'l', 'r', 'far')
  secretTorches(r, spots, cu, cw, kind) {
    this.chestAt(r, cu, cw, kind);
    const c = r.chest;
    c.hidden = true;
    c.o.visible = false;
    c.solid.off = true;
    r.secret = {
      torches: spots.map(([u, w, wall]) => {
        const yaw = this.yawIn(r) + (wall === 'l' ? Math.PI / 2 : wall === 'r' ? -Math.PI / 2 : Math.PI);
        const p = this.L(r, u, w, 2.4);
        this.prop('Sconce', p, yaw, 1.6);
        const fp = p.clone().add(V(Math.sin(yaw) * 0.4, 0.9, Math.cos(yaw) * 0.4));
        const fl = this.flame(fp, 0.8);
        fl.m.visible = fl.g.visible = false;
        return { p: fp, fl, lit: false };
      }),
    };
  }

  reveal(r, quiet = false) {
    const c = r.chest;
    if (!c?.hidden) return;
    c.hidden = false;
    c.o.visible = true;
    c.solid.off = false;
    if (quiet) return;
    c.grow = 0;
    c.o.scale.setScalar(0.01);
    this.fx.ring(c.p.clone().add(V(0, 0.4, 0)), 0xffe8a0, 2.6, 0.5);
    this.fx.sparks(c.p.clone().add(V(0, 0.8, 0)), 0xffe070, 20, 5);
    this.sfx('puzzle');
    this.hooks.secret?.(r);
  }

  // what the bow's sight may snap to in this room
  aimTargets() {
    const r = this.cur, out = [];
    if (!r || !this.active) return out;
    for (const e of r.eyes || []) if (!e.hit && !e.fire) out.push(e.p);
    if (r.trialEye && !r.trialEye.hit) out.push(r.trialEye.p);
    for (const cr of r.crystals || []) if (cr.act <= 0 && !r.solved) out.push(cr.hitP);
    if (r.flame) out.push(r.flame.p);   // (the torch room's brazier: a plain arrow through it catches)
    return out;
  }
  // what only fire lights or wakes here: the room's cold braziers (where their fire goes), its unlit wall torches (the
  // torch room's and the hidden ones), its fire eyes - the bow's sight turns to flame on them
  fireTargets() {
    const r = this.cur;
    if (!r || !this.active) return [];
    const out = (this.braz || []).filter((b) => b.r === r && !b.lit && !b.keep).map((b) => b.fl.m.position);
    for (const t of r.torches || []) if (!t.lit) out.push(t.p);
    for (const t of r.secret?.torches || []) if (!t.lit) out.push(t.p);
    for (const e of r.eyes || []) if (!e.hit && e.fire) out.push(e.p);
    return out;
  }

  // a post with the crossed gold rings; the Chainshot bites the rings and hauls you to `land`
  grapplePost(r, u, w, y, lu, lw) {
    const p = this.L(r, u, w, y);
    this.prop('GrapplePost', p, this.yawIn(r), 1);
    this.world.addCyl(p.x, p.z, 0.32, p.y - 1, p.y + 2.8, { mat: 'wood' });
    const g = { p: p.clone().add(V(0, 3.15, 0)), r: 0.8, land: this.L(r, lu, lw, y), room: r };
    this.grapples.push(g);
    return g;
  }

  room_vault(r) {
    const M = this.M, along = DIRS[r.din][0] === 0;
    const bx = (su, h, sw, mat, u, w, y, solid = true) => { const p = this.L(r, u, w, y); return along ? this.box(su, h, sw, mat, p.x, p.y, p.z, solid) : this.box(sw, h, su, mat, p.x, p.y, p.z, solid); };
    // floors: the near side and a narrow far landing; a 6 m pit between (too far to jump)
    bx(HALF * 2 + 2, 1, HALF, M.floor, 0, (-HALF - 1 - 1) / 2, -0.5);
    bx(HALF * 2 + 2, 1, HALF + 1 - 5, M.floor, 0, (5 + HALF + 1) / 2, -0.5);
    // a stone ledge on the near left, far too high to jump; the big chest waits up there
    bx(3.4, LEDGE, 5.5, M.wall, -6.3, -5.25, LEDGE / 2);
    bx(3.6, 0.22, 5.7, M.trim, -6.3, -5.25, LEDGE - 0.11 + SEAM * 2, false);   // (the lip, flush with the top: what stands up there stands on it)
    this.chestAt(r, -6.5, -5.3, 'chain', true, LEDGE);
    // the ladder is hauled up on the ledge; the eye across the pit lets it drop
    const f = DIRS[r.din], lp = this.L(r, -4.45, -3.8);
    const o = this.prop('Ladder', lp, Math.atan2(-f[1], f[0]), 1);
    o.scale.y *= (LEDGE + 0.4) / 4.2;   // (just over the lip)
    r.ladder = { o, y0: lp.y, up: LEDGE - 0.5, y: LEDGE - 0.5, base: this.L(r, -3.95, -3.8), top: this.L(r, -5.5, -3.8, LEDGE), fell: false };
    o.position.y = lp.y + r.ladder.y;
    r.eyes = [this.eye({ p: this.L(r, -3.2, HALF - 0.05, 4.3), yaw: this.yawIn(r) + Math.PI }, true)];
    // the way out: bite the post on the far landing
    this.grapplePost(r, 3.2, 6.9, 0, 3.2, 5.9);
  }

  room_chasm(r) {
    const M = this.M, along = DIRS[r.din][0] === 0;
    const bx = (su, h, sw, mat, u, w, y, solid = true) => { const p = this.L(r, u, w, y); return along ? this.box(su, h, sw, mat, p.x, p.y, p.z, solid) : this.box(sw, h, su, mat, p.x, p.y, p.z, solid); };
    bx(HALF * 2 + 2, 1, HALF + 1 - 5, M.floor, 0, (-HALF - 1 - 5) / 2, -0.5);
    bx(HALF * 2 + 2, 1, HALF + 1 - 5.5, M.floor, 0, (5.5 + HALF + 1) / 2, -0.5);
    // a lone pillar in the middle, its top well above the floor
    const PH = 2.2, pc = this.L(r, 0, 0);
    const col = new THREE.Mesh(tiledCyl(1.5, 1.1, 16, 8), M.wall);
    col.position.set(pc.x, this.Y + PH - 8, pc.z);
    this.group.add(col);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.55, 0.3, 8), M.trim);
    cap.position.set(pc.x, this.Y + PH - 0.15, pc.z);
    this.group.add(cap);
    this.world.addCyl(pc.x, pc.z, 1.6, this.Y - 30, this.Y + PH);
    this.grapplePost(r, 0, 0.55, PH, 0, -0.5);
    this.grapplePost(r, -3.2, 6.9, 0, -3.2, 5.9);
    this.secretTorches(r, [[-4.5, HALF - 0.3, 'far'], [4.5, HALF - 0.3, 'far']], 4.6, 6.6, 'magic');
  }

  // a brazier on its tripod: cold, you can jump up on it; a fire arrow lights it (the room brightens), and then it
  // throws anyone who stands in the fire
  standBrazier(r, p, sc = 1, lit = false) {
    this.prop('Brazier', p, 0, sc);
    const h = 1.12 * sc, rad = 0.46 * sc;
    this.world.addCyl(p.x, p.z, rad, p.y - 0.2, p.y + h);
    const fl = this.flame(p.clone().add(V(0, h + 0.3 * sc, 0)), 0.9 * sc);
    fl.m.visible = fl.g.visible = lit;
    const b = { r, p: p.clone(), top: p.y + h, rad, fl, lit };
    (this.braz ||= []).push(b);
    return b;
  }

  // how much of a room's fire burns (0..1: its braziers lit)
  litLevel(r) { const list = (this.braz || []).filter((b) => b.r === r); return list.length ? list.filter((b) => b.lit).length / list.length : 0; }

  room_kill(r) {
    for (const [u, w] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) this.standBrazier(r, this.L(r, u, w), 1);
    r.guards = [[-4, 2], [4, 2], [0, 5], [-2, -1], [2, -1]].slice(0, 4 + Math.floor(this.R() * 2));
  }

  room_guard(r) {
    for (const [u, w] of [[-4.5, -4], [4.5, -4], [-4.5, 4], [4.5, 4]]) this.standBrazier(r, this.L(r, u, w), 1);
    this.balcony(r, -6.4, 1.5, 3.6);
    r.archers = [this.L(r, -6.7, 1.5, 3.6)];
    r.gang = [[-2.5, 0], [2.5, 0.5], [0, 3], [-1, -2.5], [2, -2]];
  }

  room_lever(r) {
    if (r.long) return this.room_leverLong(r);
    // floor: near side, far side; the pit between; the bridge runs out over it
    const M = this.M;
    const near = this.L(r, 0, -4.5), far = this.L(r, 0, 6.5);
    const along = DIRS[r.din][0] === 0;
    const fb = (p, lenW) => (along ? this.box(HALF * 2 + 2, 1, lenW, M.floor, p.x, this.Y - 0.5, p.z) : this.box(lenW, 1, HALF * 2 + 2, M.floor, p.x, this.Y - 0.5, p.z));
    fb(near, 9); fb(far, 5);
    // the bridge: six planks stepping side to side in an S from lip to lip (a little past each)
    r.planks = [];
    for (let i = 0; i < 6; i++) {
      const w = -0.6 + i * 0.95 + 0.48, u = Math.sin((i / 5) * Math.PI * 2) * 0.75, bc = this.L(r, u, w);
      const pl = along ? this.box(2.3, 0.5, 1.15, M.trim, bc.x, this.Y - 0.265, bc.z) : this.box(1.15, 0.5, 2.3, M.trim, bc.x, this.Y - 0.265, bc.z);   // (a hair under the floor: where the end planks lie on the lips, the floor shows, no flicker)
      pl.s.off = true; pl.m.visible = false;
      r.planks.push(pl);
    }
    r.bridge = { m: { scale: V(1, 1, 1) }, s: {} };   // (the old single slab's slot: the planks stand in for it)
    r.bridgeT = 0;
    // the timing: an axe and a fireball on long arms, swinging across the walk
    const uax = V(DIRS[r.din][1], 0, -DIRS[r.din][0]);
    r.swings = [[1.0, 'axe', 0], [3.1, 'fire', 1.7]].map(([w, kind, ph]) => {
      const pivot = this.L(r, 0, w, 6.8), g = new THREE.Group();
      g.position.copy(pivot);
      g.rotation.y = this.yawIn(r);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 5.6, 5), M.dark);
      arm.position.y = -2.8; g.add(arm);
      let head;
      if (kind === 'axe') head = this.axeOn(g, arm);
      if (head) { /* the crescent pendulum axe */ } else if (kind === 'axe') {
        const sh = new THREE.Shape(); sh.moveTo(0, 0.28); sh.absarc(0, 0, 0.8, Math.PI * 0.5, Math.PI * 1.5, false); sh.lineTo(0, -0.28);
        sh.absarc(0, 0, 0.8, -Math.PI * 0.5, Math.PI * 0.5, false);
        head = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: false }), ps1Mat({ color: 0xc8ccd8 }));
        head.scale.set(1, 0.7, 1); head.position.set(0, -5.6, -0.04);
      } else {
        head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 0), ps1Mat({ color: 0xff7020, emissive: true }));
        head.position.y = -5.6;
        const gl = this.world.glow(0xff8030, 2.4); gl.position.y = -5.6; g.add(gl);
      }
      if (!head.parent) g.add(head);
      g.visible = false;
      this.group.add(g);
      return { g, head, kind, ph, uax, pivot, w };
    });
    r.lever = { p: this.L(r, -6, -5.5), o: this.prop('Lever', this.L(r, -6, -5.5), this.yawIn(r) + Math.PI / 2, 1.2) };
    r.lever.handle = r.lever.o.getObjectByName('Keep_LeverHandle');
    if (r.lever.handle) r.lever.handle.rotation.x = 0.7;
    this.world.addBox(r.lever.p.x, r.lever.p.z, 0.45, 0.45, 0, this.Y - 1, this.Y + 0.85);
    r.spawn = [[3, -3], [-3, -6]];
  }

  // the long pit: a bridge three times the length runs out in an S over the drop, an axe, a fireball and another axe
  // swing across it; a goblin archer watches from a balcony
  room_leverLong(r) {
    const M = this.M, nearTo = -6.6, farFrom = 8.6;
    this.pitRoom(r, nearTo, farFrom);
    const along = DIRS[r.din][0] === 0;
    r.planks = [];
    const n = 17, span = farFrom - nearTo + 1.2, step = span / n;
    for (let i = 0; i < n; i++) {
      const w = nearTo - 0.6 + (i + 0.5) * step, u = Math.sin((i / (n - 1)) * Math.PI * 3) * 0.8, bc = this.L(r, u, w);
      const pl = along ? this.box(2.3, 0.5, step + 0.15, M.trim, bc.x, this.Y - 0.265, bc.z) : this.box(step + 0.15, 0.5, 2.3, M.trim, bc.x, this.Y - 0.265, bc.z);   // (a hair under the floor: no flicker at the lips)
      pl.s.off = true; pl.m.visible = false;
      r.planks.push(pl);
    }
    r.bridge = { m: { scale: V(1, 1, 1) }, s: {} };
    r.bridgeT = 0;
    r.swings = this.swingers(r, [[-3.4, 'axe', 0], [1.0, 'fire', 1.7], [5.2, 'axe', 3.1]]);
    r.lever = { p: this.L(r, -6, nearTo - 2.5), o: this.prop('Lever', this.L(r, -6, nearTo - 2.5), this.yawIn(r) + Math.PI / 2, 1.2) };
    r.lever.handle = r.lever.o.getObjectByName('Keep_LeverHandle');
    if (r.lever.handle) r.lever.handle.rotation.x = 0.7;
    this.world.addBox(r.lever.p.x, r.lever.p.z, 0.45, 0.45, 0, this.Y - 1, this.Y + 0.85);
    r.spawn = [[3, nearTo - 5], [-3, nearTo - 8]];
    this.balcony(r, -6.4, 3.0, 4.0);
    r.archers = [this.L(r, -6.7, 3.0, 4.0)];
  }

  // a pendulum's axe: the Blender one (keep.glb Keep_PendulumAxe: a brass pole, a collar, a crescent blade with a bright
  // edge, after the old pit-and-pendulum blade), its own pole in place of the plain arm. Returns the blade
  axeOn(g, arm) {
    const m = this.tpl.PendulumAxe?.clone();
    if (!m) return null;
    m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.setScalar(1);
    g.add(m); arm.visible = false;
    return m.getObjectByName('K_AxeBlade') || m;
  }

  // pendulums over a walk: [w, 'axe' | 'fire', phase]. A double-bitted axe swings flat across (its broad blade to you);
  // a fireball on a chain
  swingers(r, list) {
    const M = this.M, uax = V(DIRS[r.din][1], 0, -DIRS[r.din][0]);
    return list.map(([w, kind, ph]) => {
      const pivot = this.L(r, 0, w, 6.8), g = new THREE.Group();
      g.position.copy(pivot);
      g.rotation.y = this.yawIn(r);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 5.6, 5), M.dark);
      arm.position.y = -2.8; g.add(arm);
      let head;
      if (kind === 'axe') head = this.axeOn(g, arm);
      if (head) { /* the crescent pendulum axe */ } else if (kind === 'axe') {
        const sh = new THREE.Shape();
        sh.moveTo(0, 0.28); sh.absarc(0, 0, 0.8, Math.PI * 0.5, Math.PI * 1.5, false); sh.lineTo(0, -0.28);
        sh.absarc(0, 0, 0.8, -Math.PI * 0.5, Math.PI * 0.5, false);
        head = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: false }), ps1Mat({ color: 0xc8ccd8 }));
        head.scale.set(1, 0.7, 1);
        head.position.set(0, -5.6, -0.04);
      } else {
        head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 0), ps1Mat({ color: 0xff7020, emissive: true }));
        head.position.y = -5.6;
        const gl = this.world.glow(0xff8030, 2.4); gl.position.y = -5.6; g.add(gl);
      }
      if (!head.parent) g.add(head);
      g.visible = false;
      this.group.add(g);
      return { g, head, kind, ph, uax, pivot, w };
    });
  }

  room_torch(r) {
    r.brazier = this.L(r, 0, 0);
    this.prop('Brazier', r.brazier, 0, 1.3);
    this.cyl(r.brazier, 0.5, 1.4);
    (this.braz ||= []).push({ r, p: r.brazier.clone(), top: r.brazier.y + 1.4, rad: 0.5, fl: { m: { visible: true, position: r.brazier.clone().add(V(0, 1.75, 0)) }, g: {} }, lit: true, keep: true });   // (already burning)
    r.flame = this.flame(r.brazier.clone().add(V(0, 1.75, 0)), 1.4);
    // unlit torches on walls with no door, a little high
    const slots = [];
    for (const side of [1, 3, 0, 2]) {
      const d = (r.din + side) % 4;
      for (const w of [-4.5, 4.5]) {
        if (r.doorSides?.[d] && Math.abs(w) < 2.5) continue;
        const [dx, dz] = DIRS[d], c = r.c, along = dx === 0;
        slots.push({ p: V(c.x + dx * (HALF - 0.3) + (along ? w : 0), this.Y + 2.6, c.z + dz * (HALF - 0.3) + (along ? 0 : w)), yaw: Math.atan2(-dx, -dz) });
      }
    }
    shuffle(slots, this.R);
    r.torches = slots.slice(0, 2 + Math.floor(this.R() * 3)).map((s) => {
      const o = this.prop('Sconce', s.p, s.yaw, 1.6);
      const fp = s.p.clone().add(V(Math.sin(s.yaw) * 0.4, 0.9, Math.cos(s.yaw) * 0.4));
      const fl = this.flame(fp, 0.8);
      fl.m.visible = fl.g.visible = false;
      return { p: fp, fl, lit: false };
    });
  }

  room_crystal(r) {
    const s = this.R() < 0.5 ? -1 : 1;
    r.crystals = [[s * 4.6, 2.5, 0.8], [-s * 4.6, -1.5, 0.8], [0, 5.6, 0.35]].map(([u, w, ps]) => {
      const pil = this.L(r, u, w), ph = ps * 5;   // two up on tall pillars (arrows), one low enough for a blade
      this.prop('Pillar', pil, 0, ps);
      this.cyl(pil, 0.7 * Math.max(ps, 0.6), ph);
      const o = this.prop('Crystal', pil.clone().add(V(0, ph - 0.05, 0)), 0, 1);
      const gem = o.getObjectByName('Keep_CrystalGem');
      const mats = [];
      gem?.traverse((m) => { if (m.isMesh) { m.material = m.material.clone(); mats.push(m.material); } });
      return { o, gem, mats, hitP: pil.clone().add(V(0, ph + 1.55, 0)), act: 0 };
    });
    r.crystal = r.crystals[0];   // (the first, for older code paths)
    r.spawn = [[-3, -2], [3, -2]];
    r.openT = 0;
  }

  room_key(r) {
    this.chestAt(r, 0, 1.5, 'key');
    r.spawn = [[-3, 4], [3, 4]];
  }

  room_wind(r) {
    const M = this.M, along = DIRS[r.din][0] === 0;
    const walk = this.L(r, 0, 0);
    (along ? this.box(3.6, 1, HALF * 2 + 2, M.floor, walk.x, this.Y - 0.5, walk.z) : this.box(HALF * 2 + 2, 1, 3.6, M.floor, walk.x, this.Y - 0.5, walk.z)).m.position.y -= SEAM * 2;   // (under the landings and the passages)
    for (const w of [-7.5, 7.5]) {   // landings at both doors
      const p = this.L(r, 0, w);
      if (along) this.box(HALF * 2 + 2, 1, 2, M.floor, p.x, this.Y - 0.5, p.z); else this.box(2, 1, HALF * 2 + 2, M.floor, p.x, this.Y - 0.5, p.z);
    }
    r.posts = [];
    for (const [u, w] of [[-1.3, -4], [1.3, -1], [-1.3, 2], [1.3, 5]]) {
      const p = this.L(r, u, w);
      this.prop('Pillar', p, 0, 0.55);
      this.cyl(p, 0.45, 6);
      r.posts.push({ u, w });
    }
    r.gust = 0; r.gustDir = 1;
  }

  room_twist(r) {
    r.rings = [];
    for (let k = 0; k < 6; k++) {
      const g = new THREE.Group();
      g.position.copy(this.L(r, 0, -6 + k * 2.4, 3.2));
      g.rotation.y = this.yawIn(r);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), i % 2 ? this.M.trim : this.M.glowRed);
        b.position.set(Math.cos(a) * 4.2, Math.sin(a) * 4.2, 0);
        b.rotation.z = a;
        g.add(b);
      }
      this.group.add(g);
      r.rings.push(g);
    }
    r.spawn = [[-3, 2], [3, -2]];
    this.secretTorches(r, [[-HALF + 0.3, 2.5, 'l'], [HALF - 0.3, -2.5, 'r']], -5.2, 6.2, this.twistChest ?? 'boss');
  }

  room_dining(r) {
    const yaw = this.yawIn(r);
    this.prop('Table', this.L(r, 0, 0), yaw + Math.PI / 2, 1.3);
    this.world.addBox(r.c.x, r.c.z, ...(DIRS[r.din][0] === 0 ? [1.2, 3.3] : [3.3, 1.2]), 0, this.Y - 1, this.Y + 1.1);
    for (const w of [-2.4, -0.8, 0.8, 2.4]) for (const s of [-1, 1]) this.prop('Chair', this.L(r, s * 1.9, w), yaw + (s < 0 ? Math.PI / 2 : -Math.PI / 2), 1.2);
    for (const w of [-5, 0, 5]) {
      const p = this.L(r, 0, w, 5.2);
      this.prop('Chandelier', p, 0, 1.2);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; this.flame(p.clone().add(V(Math.cos(a) * 1.08, -0.15, Math.sin(a) * 1.08)), 0.35, false); }
    }
    for (const s of [-1, 1]) for (const w of [-4, 4]) this.banner(this.L(r, s * (r.h - 0.6), w, 3.5), yaw + s * Math.PI / 2);
    for (const [u, w] of [[-7, -7], [7, -7], [-7, 7], [7, 7]]) { this.prop('Pillar', this.L(r, u, w), 0, 1.2); this.cyl(this.L(r, u, w), 0.85, 6); }
  }

  room_throne(r) {
    const yaw = this.yawIn(r);
    r.throne = this.L(r, 0, 6);
    this.prop('Throne', r.throne, yaw + Math.PI, 1.4);
    this.world.addBox(r.throne.x, r.throne.z, 1.6, 1.2, yaw, this.Y - 1, this.Y + 1.0);
    for (const [u, w] of [[-6, -4], [6, -4], [-6, 3], [6, 3]]) { this.prop('Pillar', this.L(r, u, w), 0, 1.2); this.cyl(this.L(r, u, w), 0.85, 6); }
    const cp = this.L(r, 0, -1);
    const carpet = new THREE.Mesh(new THREE.PlaneGeometry(3, 14).rotateX(-Math.PI / 2), this.M.carpet);
    carpet.position.set(cp.x, this.Y + 0.02, cp.z);
    carpet.rotation.y = yaw;
    this.group.add(carpet);
    for (const s of [-1, 1]) this.banner(this.L(r, s * 7.4, 2, 3.5), yaw + s * Math.PI / 2);
  }

  // a room with a pit you can climb out of: the near floor up to w = nearTo, the far floor from w = farFrom, the pit
  // floor LEDGE below with a ladder back up the near side, lamps along the walls
  pitRoom(r, nearTo, farFrom) {
    const M = this.M, H = HALF, HL = r.hl ?? r.h;
    const blk = (w0, w1) => this.bx2(r, H * 2 + 2, LEDGE + 1, w1 - w0, M.floor, 0, (w0 + w1) / 2, -(LEDGE + 1) / 2);
    blk(-HL - 1, nearTo); blk(farFrom, HL + 1);
    this.bx2(r, H * 2 + 2, 1, HL * 2 + 2, M.floor, 0, 0, -LEDGE - 0.5);
    // the walls go on down to the pit floor (from up top you'd see out under them)
    const dh = LEDGE + 1, dy = -dh / 2 - 0.01;   // (tops a hair under the floors they meet)
    for (const s of [-1, 1]) {
      this.bx2(r, 1, dh, HL * 2 + 2, M.wall, s * (H + 0.5), 0, dy, false);
      this.bx2(r, H * 2 + 2, dh, 1, M.wall, 0, s * (HL + 0.5), dy, false);
    }
    const f = DIRS[r.din], lp = this.L(r, 6.2, nearTo + 0.15, -LEDGE);
    const o = this.prop('Ladder', lp, Math.atan2(-f[0], -f[1]), 1);
    o.scale.y *= (LEDGE + 0.4) / 4.2;
    r.ladder = { o, y0: lp.y, up: 0, y: 0, base: this.L(r, 6.2, nearTo + 0.65, -LEDGE), top: this.L(r, 6.2, nearTo - 0.9, 0), fell: true };
    const lamps = HL > H ? Array.from({ length: Math.floor((HL * 2 - 6) / 3.2) }, (_, i) => [i % 2 ? H - 0.3 : -H + 0.3, -HL + 3 + i * 3.2])
      : [[-H + 0.3, -1], [H - 0.3, 1.5], [-H + 0.3, 4], [H - 0.3, -3.5]];
    for (const [u, w] of lamps) this.wallLamp(r, u, w, 2.2);
  }

  // room-local slab (u across, w along the way in)
  bx2(r, su, h, sw, mat, u, w, y, solid = true) {
    const p = this.L(r, u, w, y), along = DIRS[r.din][0] === 0;
    return along ? this.box(su, h, sw, mat, p.x, p.y, p.z, solid) : this.box(sw, h, su, mat, p.x, p.y, p.z, solid);
  }

  // is (u, w) on a wall, over one of the room's doorways? (a side wall's door is at w = 0, an end wall's at u = 0)
  inDoorway(r, u, w, pad = 1.2) {
    const f = DIRS[r.din], HL = r.hl ?? r.h, side = (sg) => DIRS.findIndex((d) => d[0] === sg * f[1] && d[1] === -sg * f[0]);
    if (Math.abs(u) > r.h - 1.5 && r.doorSides?.[side(Math.sign(u))] && Math.abs(w) < DOOR + pad) return true;
    if (Math.abs(w) > HL - 1.5 && r.doorSides?.[w > 0 ? r.din : (r.din + 2) % 4] && Math.abs(u) < DOOR + pad) return true;
    return false;
  }

  // a lit sconce on a side wall (never over a doorway: slid along the wall clear of it)
  wallLamp(r, u, w, y) {
    if (this.inDoorway(r, u, w)) w = (w >= 0 ? 1 : -1) * (DOOR + 1.6);
    const p = this.L(r, u, w, y), yaw = this.yawIn(r) + (u < 0 ? Math.PI / 2 : -Math.PI / 2);
    const o = this.prop('Sconce', p, yaw, 1.6);
    const fl = this.flame(p.clone().add(V(Math.sin(yaw) * 0.4, 0.9, Math.cos(yaw) * 0.4)), 0.8);
    (this.lamps ||= []).push({ r, o, p, yaw, u, w, fl, parts: [fl.m, fl.g] });
    return fl;
  }

  // the walls' lamps (just for light: a puzzle's torches are never touched): one that clips anything, a doorway, a
  // balcony, a ladder, a banner, a chest, a pillar, another lamp, comes down, so the rest read clean
  cleanLamps() {
    const lamps = this.lamps || [];
    if (!lamps.length) return;
    const own = new Set();
    for (const l of lamps) for (const o of [l.o, ...l.parts]) if (o?.isObject3D) o.traverse((x) => own.add(x));
    this.group.updateMatrixWorld(true);
    const obst = [];
    for (const m of this.group.children) {
      if (own.has(m) || m.isSprite || m.isPoints || m.isLine) continue;
      const b = new THREE.Box3().setFromObject(m);
      if (!b.isEmpty()) obst.push(b);
    }
    for (const l of lamps) {
      // the lamp's room in front of its wall: from 0.2 off the wall's face (the wall it hangs on never counts) out 0.7
      const n = V(Math.sin(l.yaw), 0, Math.cos(l.yaw)), c = l.p.clone().addScaledVector(n, 0.15);
      const ex = Math.abs(n.x) * 0.25 + Math.abs(n.z) * 0.32, ez = Math.abs(n.z) * 0.25 + Math.abs(n.x) * 0.32;
      const box = new THREE.Box3(V(c.x - ex, l.p.y - 0.2, c.z - ez), V(c.x + ex, l.p.y + 1.25, c.z + ez));
      const loc = l.u != null ? [l.u, l.w] : null;
      if ((loc && this.inDoorway(l.r, loc[0], loc[1], 0.9)) || obst.some((b) => b.intersectsBox(box))) { this.dropLamp(l); continue; }
      obst.push(box.clone().expandByVector(V(Math.abs(n.z) * 0.8 + 0.1, 0.4, Math.abs(n.x) * 0.8 + 0.1)));   // (kept: the next lamp keeps its distance)
    }
  }

  dropLamp(l) {
    for (const o of [l.o, ...l.parts]) if (o?.isObject3D) o.removeFromParent();
    if (l.fl) this.flames = (this.flames || []).filter((f) => f !== l.fl);
  }

  room_swing(r) {
    if (r.long) {
      this.pitRoom(r, -13.8, 12.6);
      const W = [-10.7, -5.7, -0.7, 4.3, 9.3], U = [0.0, -0.25, -0.6, -0.2, 0.25], PH = [0, 1.6, 0.6, 2.3, 1.1];
      W.forEach((w, i) => this.chainLantern(r, U[i], w, 5.9, PH[i]));
      // the bonus: a lit ledge out from the side wall, square across from the middle lantern, its chest facing it. Turn
      // the swing out to the side and jump off onto it (its top is just under the feet of a good swing); a run and a
      // jump takes the lantern back
      const lu = -6.3, lw = W[2], ly = 1.0, hgt = ly - 0.5 + LEDGE;
      this.bx2(r, 3.4, 0.5, 5.2, this.M.floor, lu, lw, ly - 0.25);
      this.bx2(r, 3.6, 0.2, 5.4, this.M.trim, lu, lw, ly - 0.1 + SEAM * 2, false);   // (the lip, flush with the top)
      for (const dw of [-2, 2]) this.bx2(r, 0.7, hgt, 0.7, this.M.trim, lu + 1.2, lw + dw, -LEDGE + hgt / 2);
      this.chestAt(r, -7.2, lw, this.balconyChest || 'gems', false, ly, this.yawIn(r) + Math.PI / 2);
      // (a lamp either side of the chest, in place of the wall's own near it)
      const wall = this.L(r, -HALF, lw);
      this.lamps = this.lamps.filter((l) => { const near = l.r === r && Math.hypot(l.p.x - wall.x, l.p.z - wall.z) < 5; if (near) this.dropLamp(l); return !near; });
      for (const s of [-1, 1]) this.wallLamp(r, -HALF + 0.3, lw + s * 1.9, 2.2);
      return;
    }
    this.pitRoom(r, -4.6, 5);
    // two lanterns on chains across the pit; the second climbs to a balcony with a chest
    this.chainLantern(r, -1.2, -1.5, 5.9, 0);
    const up = this.L(r, -5.8, 2.6, 4.0);
    this.chainLantern(r, -2.4, 2.4, 5.9, 1.7, up);
    this.balcony(r, -6.4, 2.6, 4.0);
    this.chestAt(r, -6.6, 4.2, this.balconyChest || 'gems', false, 4.0, this.yawIn(r) + Math.PI / 2);
  }

  // a stone balcony up on the side wall, on two pillars down to the pit floor (base: where the pillars stand, 0 for a
  // room's own floor; pu: the pillars' row across the room)
  balcony(r, u, w, y, base = -LEDGE, pu = u + 1.2) {
    this.bx2(r, 3.4, 0.5, 4.6, this.M.floor, u, w, y - 0.25);
    this.bx2(r, 3.6, 0.2, 4.8, this.M.trim, u, w, y + 0.1, false);
    const hgt = y - 0.5 - base;
    for (const dw of [-1.8, 1.8]) this.bx2(r, 0.7, hgt, 0.7, this.M.trim, pu, w + dw, base + hgt / 2);
  }

  room_trial(r) {
    const long = !!r.long;
    this.pitRoom(r, long ? -13.8 : -4.6, long ? 11.7 : 3.8);
    const lp = long ? this.L(r, 5.4, -16.2) : this.L(r, 5.4, -6.2);
    r.trial = { lever: lp, o: this.prop('Lever', lp, this.yawIn(r) - Math.PI / 2, 1.2), t: 0, plats: [] };
    r.trial.handle = r.trial.o.getObjectByName('Keep_LeverHandle');
    if (r.trial.handle) r.trial.handle.rotation.x = 0.7;
    this.world.addBox(lp.x, lp.z, 0.45, 0.45, 0, this.Y - 1, this.Y + 0.85);
    r.trial.hitP = lp.clone().add(V(0, 1.0, 0));
    const stones = long ? [[0, -11.75], [0.7, -8.65], [-0.6, -5.55], [0.6, -2.45], [-0.7, 0.65], [0.5, 3.75], [-0.5, 6.85], [0.4, 9.95]] : [[0, -3.3], [1.7, -0.6], [-1.1, 2.0]];
    r.trial.T = long ? 10 + stones.length * 1.5 : TRIAL_T;   // (careful hops, with time to spare)
    if (long) { this.balcony(r, 6.4, -3, 4.0); r.archers = [this.L(r, 6.7, -3, 4.0)]; }
    for (const [u, w] of stones) {
      const p = this.L(r, u, w), m = new THREE.Mesh(slab(1.9, LEDGE, 1.9, p.x, 0, p.z, 0), this.M.trim);
      m.position.set(p.x, this.Y - LEDGE * 1.5 - 0.02, p.z);
      this.group.add(m);
      const s = this.world.addBox(p.x, p.z, 0.95, 0.95, 0, this.Y - LEDGE * 2, this.Y - LEDGE);
      r.trial.plats.push({ m, s, k: 0 });
    }
    // an eye high on the side wall over the middle: it only takes an arrow shot from up on a risen stone. It raises a
    // chest on the far side
    if (!r.chest) {
      const f = DIRS[r.din], far = long ? 14.2 : 6.2;
      r.trialEye = this.eye({ p: this.L(r, -(r.h - 0.05), long ? 0 : 0.5, 4.6), yaw: Math.atan2(f[1], -f[0]) });
      this.chestAt(r, -3.6, far, 'gems');
      Object.assign(r.chest, { hidden: true }); r.chest.o.visible = false; r.chest.solid.off = true;
      r.trialFar = long ? 11.7 : 3.8; r.trialNear = long ? -13.8 : -4.6;
    }
  }

  // ---------------------------------------------------------------- lanterns on chains: hang, swing, climb, jump off
  // A chain from the ceiling with a lantern on the end swings along the way through the room. Jump at it to grab on
  // (whatever you hold is put away); push the way you want to swing, forward or back, to pump it higher (a push that's a
  // bit off still counts as straight; a push well off turns the whole swing that way, its speed kept); E / A climbs,
  // Shift / B slides down; jump lets go with the swing's speed. Low on the chain swings wider and faster. `upper`: the
  // floor the top climbs to.
  chainLantern(r, u, w, len, phase = 0, upper = null) {
    const A = this.L(r, u, w, WALL - 0.15), f = DIRS[r.din];
    let geo = null, mat = null;
    this.tpl.ChainLink.traverse((o) => { if (o.isMesh && !geo) { geo = o.geometry; mat = o.material; } });
    const n = Math.round(len / 0.105);
    const im = new THREE.InstancedMesh(geo, mat, n);
    im.frustumCulled = false;
    this.group.add(im);
    const lantern = this.tpl.Lantern.clone();
    this.group.add(lantern);
    const glow = this.world.glow(0xffb050, 2.8);
    this.group.add(glow);
    const ch = { r, A, axis: V(f[0], 0, f[1]), side: V(-f[1], 0, f[0]), len, theta: 0.15 * Math.sin(phase), omega: 0, theta2: 0, omega2: 0, phase, im, n, lantern, glow, upper };
    (this.chains ||= []).push(ch);
    this.placeChain(ch);
    return ch;
  }

  chainDir(ch) {
    const a = Math.sin(ch.theta), b = Math.sin(ch.theta2 || 0);
    return ch.axis.clone().multiplyScalar(a).addScaledVector(ch.side, b).add(V(0, -Math.sqrt(Math.max(0.04, 1 - a * a - b * b)), 0)).normalize();
  }

  placeChain(ch) {
    const d = this.chainDir(ch), m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d);
    const tw = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI / 2), one = V(1, 1, 1), p = V(0, 0, 0);
    for (let i = 0; i < ch.n; i++) {
      p.copy(ch.A).addScaledVector(d, i * 0.105 + 0.05);
      m4.compose(p, i % 2 ? q.clone().multiply(tw) : q, one);
      ch.im.setMatrixAt(i, m4);
    }
    ch.im.instanceMatrix.needsUpdate = true;
    ch.lantern.position.copy(ch.A).addScaledVector(d, ch.len + 0.08);
    ch.lantern.quaternion.setFromUnitVectors(V(0, 1, 0), d.clone().negate());
    ch.glow.position.copy(ch.A).addScaledVector(d, ch.len + 0.28);
  }

  updateChains(dt, t, player, inp) {
    const H = this.hang;
    for (const ch of this.chains || []) {
      const on = H?.ch === ch, L = on ? H.s + 0.9 : ch.len * 0.75;
      let acc = -(16 / L) * Math.sin(ch.theta) - (on ? 0.18 : 0.7) * ch.omega;
      let acc2 = -(16 / L) * Math.sin(ch.theta2) - (on ? 0.2 : 0.9) * ch.omega2;
      if (on) { acc += H.pump; acc2 += H.pump2; }
      else acc += Math.sin(t * 1.3 + ch.phase) * 0.22;   // a draught keeps the idle ones moving
      ch.omega += acc * dt; ch.omega2 += acc2 * dt;
      const spin = Math.hypot(ch.omega, ch.omega2);
      if (spin > 1.7) { ch.omega *= 1.7 / spin; ch.omega2 *= 1.7 / spin; }   // (a cap on how wild it gets, the same whichever way it swings)
      ch.theta += ch.omega * dt;
      ch.theta2 += ch.omega2 * dt;
      const reach = Math.hypot(ch.theta, ch.theta2);   // swinging round in a ring: never past 1.15 rad from straight down
      if (reach > 1.15) { const k = 1.15 / reach; ch.theta *= k; ch.theta2 *= k; const rx = ch.theta / 1.15, rz = ch.theta2 / 1.15, out = ch.omega * rx + ch.omega2 * rz; if (out > 0) { ch.omega -= out * rx * 1.25; ch.omega2 -= out * rz * 1.25; } }
      this.placeChain(ch);
    }
    this.grabCool = Math.max(0, (this.grabCool || 0) - dt);
    this.lastCool = Math.max(0, (this.lastCool || 0) - dt);
    // grab: in the air, hands near a chain
    if (!H && !this.hangUp && player.state === 'free' && !player.grounded && this.grabCool <= 0) {
      // (forgiving: hands or chest within a metre of the chain)
      for (const ch of this.chains || []) {
        if (ch === this.lastChain && this.lastCool > 0) continue;
        const d = this.chainDir(ch);
        let got = null;
        for (const hy of [1.75, 1.2]) {
          const rel = player.pos.clone().add(V(0, hy, 0)).sub(ch.A), s = Math.max(0.9, Math.min(ch.len - 0.3, rel.dot(d)));
          if (rel.distanceTo(d.clone().multiplyScalar(s)) < 1.0) { got = Math.max(0.9, Math.min(ch.len - 0.3, s - (1.75 - hy))); break; }
        }
        if (got !== null) { this.grab(ch, got, player); break; }
      }
    }
    if (this.hang) return this.updateHang(dt, player, inp);
    if (this.hangUp) {   // stepping off the top of a chain onto the floor above
      const U = this.hangUp;
      U.t += dt;
      const k = Math.min(1, U.t / 0.55);
      if (k < 0.5) player.pos.lerpVectors(U.from, V(U.from.x, U.to.y + 0.3, U.from.z), k * 2);
      else player.pos.lerpVectors(V(U.from.x, U.to.y + 0.3, U.from.z), U.to, (k - 0.5) * 2);
      if (k >= 1) { this.hangUp = null; player.toFree(0.15); }
    }
    return '';
  }

  grab(ch, s, player) {
    const va = player.hv.x * ch.axis.x + player.hv.z * ch.axis.z;
    const fa = Math.sin(player.facing) * ch.axis.x + Math.cos(player.facing) * ch.axis.z;
    const side = Math.abs(va) > 0.5 ? Math.sign(va) : fa >= 0 ? 1 : -1;
    this.hang = { ch, s, pump: 0, pump2: 0, turn: 0, way: 0, want: player.facing, side, prevItem: player.item, anim: '', downT: 0, prev: null, vel: V(0, 0, 0) };
    ch.omega += (va * 0.75) / (s + 0.9);
    player.state = 'hang';
    player.stateT = 0;
    player.hv.set(0, 0, 0);
    player.vy = 0;
    player.aiming = false;
    player.target = null;
    if (player.item !== 'sword') player.setItem('sword');
    if (player.armed) player.setArmed(false);
    player.clearLayers(0.06);
    this.sfx('chain_pull', { rate: 1.3, vol: 0.6 });
    this.fx.sparks(player.pos.clone().add(V(0, 1.8, 0)), 0xfff0c0, 5, 2);
    this.hooks.hang?.(ch);
  }

  // the ways a swing on this chain is most likely meant to go: at the chains either side of it, else straight along the room
  swingLines(ch) {
    if (ch.lines) return ch.lines;
    const yaw = (v) => Math.atan2(v.x, v.z), L = this.chains.filter((c) => c !== ch && c.r === ch.r && Math.hypot(c.A.x - ch.A.x, c.A.z - ch.A.z) < 8).map((c) => yaw(c.A.clone().sub(ch.A)));
    for (const a of [yaw(ch.axis), yaw(ch.axis.clone().negate())]) if (!L.some((b) => Math.abs(wrapPi(b - a)) < 0.35)) L.push(a);
    return (ch.lines = L);
  }

  // the stick steers and pumps the swing. Forward and back are the two ends of one line, so neither turns him round; a
  // push near a likely way (swingLines) is a push straight along it; a little off the line only eases it over, and a
  // push out to the side brings the whole swing round with him, its height and speed kept
  steerSwing(dt, player) {
    const H = this.hang, ch = H.ch, I = player.inDir, ss = THREE.MathUtils.smoothstep, k = 16 / (H.s + 0.9);
    const mag = I.mag > 0.25 ? I.mag : 0;
    let off = 0;   // how far round the line has to go
    if (mag) {
      const st = Math.atan2(I.mx, I.mz), near = this.swingLines(ch).map((a) => wrapPi(a - st)).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
      H.want = st + near * (1 - ss(Math.abs(near), 0.35, 0.85));
      off = wrapPi(H.want - H.aim);
      H.way = Math.abs(off) > (H.way < 0 ? 1.75 : 2.1) ? -1 : 1;   // (pulling back, not turning: well behind him, and it sticks)
      if (H.way < 0) off = wrapPi(off + Math.PI);
    } else H.way = 0;
    const side = ss(Math.abs(off), 0.35, 1.2), big = Math.min(1, Math.hypot(ch.theta, ch.theta2, ch.omega / Math.sqrt(k), ch.omega2 / Math.sqrt(k)) / 0.8);
    const rate = mag * (off * 1.6 * (1 - side) + Math.sign(off) * side * (2.4 - big));   // (quick hanging still, gentler in full swing)
    H.turn += (rate - H.turn) * (1 - Math.exp(-dt * 10));
    // the swing as seen along his line and across it; round with him, and what's across it settles while he pushes
    const line = () => [Math.sin(H.aim) * ch.axis.x + Math.cos(H.aim) * ch.axis.z, Math.sin(H.aim) * ch.side.x + Math.cos(H.aim) * ch.side.z];
    let [a1, a2] = line();
    const th = ch.theta * a1 + ch.theta2 * a2, om = ch.omega * a1 + ch.omega2 * a2, calm = mag ? Math.exp(-dt * 1.2) : 1;
    const thX = (ch.theta2 * a1 - ch.theta * a2) * calm, omX = (ch.omega2 * a1 - ch.omega * a2) * calm;
    const da = H.turn * dt, t1 = ch.theta, t2 = ch.theta2;
    H.aim += da;
    [a1, a2] = line();
    ch.theta = th * a1 - thX * a2; ch.theta2 = th * a2 + thX * a1;
    const d = this.chainDir(ch), at = (s) => ch.A.clone().addScaledVector(d, H.s + s);
    if (this.world.pointSolid(at(1.1)) || this.world.pointSolid(at(2.2))) { const q = Math.exp(-dt * 3); ch.theta = t1 * q; ch.theta2 = t2 * q; H.prev = null; }   // (a wall that way: drawn in, not round into it)
    else {
      ch.omega = om * a1 - omX * a2; ch.omega2 = om * a2 + omX * a1;
      if (H.prev) { const x = H.prev.x - ch.A.x, z = H.prev.z - ch.A.z, c = Math.cos(da), s = Math.sin(da); H.prev.x = ch.A.x + x * c + z * s; H.prev.z = ch.A.z + z * c - x * s; }   // (coming round isn't speed: a jump mid-turn still goes along the line)
    }
    // pump: with the swing whichever way it's going; from a standstill, off the way he pushes (and if he's only leaning
    // on it there, let it drop back and start)
    const push = H.way * mag * (1 - (1 - big * 0.5) * ss(Math.abs(off), 0.6, 1.4)) * 0.55;   // (a slow build: several pumps to full swing; a turn in full swing keeps half of it)
    const p0 = Math.abs(om) > 0.05 ? Math.sign(om) * Math.abs(push) : th * push > 0.5 * push * push / k ? 0 : push;
    H.pump = p0 * a1; H.pump2 = p0 * a2;
    if (!mag) { ch.omega *= Math.exp(-dt * 0.7); ch.omega2 *= Math.exp(-dt * 0.7); }   // (let go: it dies down)
  }

  updateHang(dt, player, inp) {
    const H = this.hang, ch = H.ch;
    if (player.state !== 'hang') { this.hang = null; player.hangTilt = null; return ''; }   // knocked off
    H.aim ??= player.facing;
    this.steerSwing(dt, player);
    const up = !!inp?.useHeld, down = !!inp?.rollHeld;
    if (up) H.s = Math.max(0.85, H.s - dt * 1.5);
    else if (down) H.s = Math.min(ch.len - 0.3, H.s + dt * 2.4);
    H.downT = down && H.s >= ch.len - 0.31 ? H.downT + dt : 0;
    const anim = up || down ? 'ChainClimb' : 'Hang';
    if (anim !== H.anim) { H.anim = anim; player.clearLayers(0.1); player.layer(anim, { loop: true, fadeIn: 0.12 }); }
    const d = this.chainDir(ch), grip = ch.A.clone().addScaledVector(d, H.s);
    if (H.prev) H.vel.copy(grip).sub(H.prev).divideScalar(Math.max(dt, 1e-3));
    H.prev = grip.clone();
    // hands on the grip, the body hanging on down the line of the chain and tilted with it; never into a wall (a
    // swing that would put the body in one stops dead and comes back)
    const body = grip.clone().addScaledVector(d, 1.1), feet = grip.clone().addScaledVector(d, 1.8);
    if (this.world.pointSolid(body) || this.world.pointSolid(feet)) {
      ch.theta -= ch.omega * dt * 2; ch.theta2 -= ch.omega2 * dt * 2;
      ch.omega *= -0.35; ch.omega2 *= -0.35;
      H.vel.multiplyScalar(-0.35); H.prev = null;   // (the step back isn't speed either)
    }
    player.pos.copy(grip).addScaledVector(d, 1.9);
    player.hangTilt = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().negate());
    player.facing += Math.atan2(Math.sin(H.aim - player.facing), Math.cos(H.aim - player.facing)) * (1 - Math.exp(-dt * 8));   // (facing the way you've aimed)
    if (ch.upper && up && H.s <= 0.86) {   // the top: onto the floor above
      player.hangTilt = null;
      player.pos.copy(grip).add(V(0, -1.9, 0));
      this.hangUp = { from: player.pos.clone(), to: ch.upper.clone(), t: 0 };
      this.hang = null;
      player.state = 'climb';
      this.lastChain = ch; this.grabCool = 0.5; this.lastCool = 0.7;
      this.sfx('step', { rate: 1.2 });
      return '';
    }
    if (inp?.jump) { this.release(player, true); return ''; }
    if (H.downT > 0.35) { this.release(player, false); return ''; }
    return ch.upper && H.s < 2.2 ? 'E / A  CLIMB UP \u00b7 SPACE / Y  JUMP' : 'SPACE / Y  JUMP \u00b7 E / A  CLIMB UP \u00b7 SHIFT / B  DROP DOWN';
  }

  startClimb(r, player, h) {
    const L = r.ladder;
    this.climb = { r, h, off: null, step: 0 };
    player.state = 'climb';
    player.stateT = 0;
    player.aiming = false;
    player.vy = 0; player.hv.set(0, 0, 0);
    if (player.armed) player.setArmed(false);
    player.clearLayers(0.06);
    this.climb.L = player.layer('LadderClimb', { loop: true, fadeIn: 0.1 });
    player.facing = Math.atan2(L.top.x - L.base.x, L.top.z - L.base.z);
    this.sfx('step', { rate: 1.3 });
  }

  updateClimb(dt, player, inp) {
    const C = this.climb, L = C.r.ladder, b = L.base, tp = L.top, top = tp.y - b.y;
    if (player.state !== 'climb') { this.climb = null; return ''; }
    if (C.off) {   // stepping off at the top: up over the lip, then forward onto the ledge
      C.off.t += dt;
      const k = Math.min(1, C.off.t / 0.5);
      if (k < 0.55) player.pos.set(b.x, b.y + top + 0.1 + 0.25 * (k / 0.55), b.z);
      else { const q = (k - 0.55) / 0.45; player.pos.set(b.x + (tp.x - b.x) * q, tp.y + 0.35 * (1 - q), b.z + (tp.z - b.z) * q); }
      if (k >= 1) { this.climb = null; player.pos.copy(tp); player.toFree(0.15); }
      return '';
    }
    const fwd = Math.atan2(tp.x - b.x, tp.z - b.z);
    const push = player.inDir.mag > 0.25 ? (player.inDir.mx * Math.sin(fwd) + player.inDir.mz * Math.cos(fwd)) * player.inDir.mag : 0;
    const sp = push > 0.2 ? 1.7 : push < -0.2 ? -2.0 : 0;
    C.h = Math.max(0, C.h + sp * dt);
    if (C.L) C.L.ts = sp === 0 ? 0 : sp > 0 ? 1.15 : -1.2;   // (hands and feet go round with the climb, and stop with it: the layer's own clock)
    player.facing = fwd;
    player.pos.set(b.x + Math.sin(fwd) * 0.3, b.y + C.h, b.z + Math.cos(fwd) * 0.3);   // (up against the rungs)
    if (sp === 0 && C.L) {   // stopped: settle on the nearest grip (a hand high, a foot on a rung), not mid-step
      const dur = C.L.dur, q = dur / 2, tgt = Math.round((C.L.t - dur * 0.25) / q) * q + dur * 0.25;
      C.L.t += (tgt - C.L.t) * Math.min(1, dt * 10);
    }
    if (C.L && C.L.t < 0) C.L.t += C.L.dur;   // (climbing down runs the loop backwards)
    C.step += Math.abs(sp) * dt;
    if (C.step > 0.32) { C.step = 0; this.sfx('step', { rate: 1.25 + Math.random() * 0.15, vol: 0.6 }); }
    if (C.h >= top - 0.25 && sp > 0) { C.off = { t: 0 }; player.clearLayers(0.1); player.layer('Land', { ts: 1.2, fadeIn: 0.08 }); this.sfx('step', { rate: 1.1 }); return ''; }
    if (C.h <= 0 && sp < 0) { this.climb = null; player.toFree(0.15); return ''; }
    if (inp?.jump) {   // hop off backwards
      this.climb = null; player.toFree(0.1);
      player.hv.set(-Math.sin(fwd) * 3, 0, -Math.cos(fwd) * 3); player.vy = 4; player.grounded = false;
      return '';
    }
    return 'UP / DOWN / LSTICK  CLIMB \u00b7 SPACE / Y  LET GO';
  }

  // let go: fly off with the speed of the grip, plus a hop if it was a jump
  release(player, jump) {
    const H = this.hang, ch = H.ch, d = this.chainDir(ch);
    const v = H.vel.clone().multiplyScalar((H.s + 0.3) / Math.max(0.5, H.s));
    player.toFree(0.12);
    player.hangTilt = null;
    player.pos.copy(ch.A).addScaledVector(d, H.s).add(V(0, -1.9, 0));   // (upright again, hands where they were)
    for (let k = 0; k < 6 && this.world.pointSolid(player.pos.clone().add(V(0, 1, 0))); k++) player.pos.lerp(V(ch.A.x, player.pos.y, ch.A.z), 0.35);
    this.world.resolve(player.pos, 0.3, player.pos.y, 1.2);
    player.hv.set(v.x, 0, v.z);
    player.vy = Math.min(7, Math.max(0, v.y) * 0.55 + (jump ? 4.4 : 0));
    if (jump) { const a = H.way ? H.want : player.facing; player.hv.addScaledVector(V(Math.sin(a), 0, Math.cos(a)), 1.3); }   // (the hop goes the way you push, back too)
    player.grounded = false;
    player.launchT = 1.1;
    player.jbuf = 0;
    // (you land with the sword away, whatever you held before the grab)
    this.hang = null;
    this.lastChain = ch;
    this.grabCool = 0.2;
    this.lastCool = 0.7;
    this.sfx('whoosh', { rate: 1.1, vol: 0.7 });
    void d;
  }

  // the rising hall: pull the lever, the stones come up out of the pit for TRIAL_T seconds
  updateTrial(r, dt, player, inp) {
    const T = r.trial;
    let prompt = '';
    if (player.state === 'free' && player.grounded && player.pos.distanceTo(T.lever) < 1.9) {
      prompt = T.t > 0 ? 'E / A  START THE CLOCK AGAIN' : 'E / A  PULL THE LEVER'; this.promptAt = T.lever.clone().add(V(0, 1, 0));
      if (inp?.use) { player.faceTo(T.lever.x, T.lever.z, 99, 0); this.pullTrial(r); }
    }
    if (T.t > 0) {
      T.t -= dt;
      const n = Math.ceil(T.t);
      if (n !== T.last && n >= 0) { T.last = n; this.sfx('tick', { rate: n <= 3 ? 1.5 : 1.0, vol: 0.9 }); this.hooks.trialTick?.(n); }
      if (T.t <= 0) { this.sfx('door', { rate: 0.8 }); this.hooks.trialEnd?.(r); }
    }
    if (T.handle) T.handle.rotation.x += ((T.t > 0 ? -0.7 : 0.7) - T.handle.rotation.x) * (1 - Math.exp(-dt * 8));
    T.plats.forEach((pl, i) => {
      const want = T.t > 0 && (T.T || TRIAL_T) - T.t > i * 0.22 ? 1 : 0;
      pl.k += (want - pl.k) * (1 - Math.exp(-dt * (want ? 5 : 2.2)));
      const top = this.Y - LEDGE + LEDGE * pl.k - (1 - pl.k) * 0.02;
      pl.m.position.y = top - LEDGE / 2;
      pl.s.y1 = top; pl.s.y0 = top - LEDGE;
      if (want && pl.k < 0.98 && Math.random() < dt * 20) this.fx.dust(V(pl.m.position.x, top, pl.m.position.z), 1, 0x8a7a8a);
    });
    return prompt;
  }

  // the rising hall's switch: pulled, struck with the sword or shot, the stones rise and the clock starts (again)
  pullTrial(r) {
    const T = r.trial, again = T.t > 0, D = (T.T || TRIAL_T) * (this.trialK || 1);
    T.t = D; T.last = Math.ceil(D);
    T.handle && (T.handle.rotation.x = 0.7);   // (it snaps back and goes over again)
    this.sfx('lever'); this.sfx('quake', { vol: 0.5, rate: 1.3 });
    if (again) this.sfx('switch', { rate: 1.2 });
    this.hooks.trial?.(r, D, again);
  }

  // a sword blow near the rising hall's switch throws it
  swordHit(pos, facing, reach) {
    const r = this.cur, T = r?.trial;
    for (const cr of r?.crystals || []) {   // the low crystal takes a blade
      const dx = cr.hitP.x - pos.x, dz = cr.hitP.z - pos.z, d = Math.hypot(dx, dz);
      if (d < reach + 0.5 && Math.abs(cr.hitP.y - pos.y - 1) < 1.3 && (d < 0.4 || (dx * Math.sin(facing) + dz * Math.cos(facing)) / d > 0.2)) { this.strikeCrystal(r, cr); return true; }
    }
    if (!T) return false;
    const dx = T.hitP.x - pos.x, dz = T.hitP.z - pos.z, d = Math.hypot(dx, dz);
    if (d > reach + 0.4 || Math.abs(T.hitP.y - pos.y - 1) > 1.4 || (d > 0.4 && (dx * Math.sin(facing) + dz * Math.cos(facing)) / d < 0.2)) return false;
    this.fx.sparks(T.hitP.clone(), 0xffd070, 10, 4);
    this.pullTrial(r);
    return true;
  }

  // ---------------------------------------------------------------- bits
  cyl(p, r, h) { return this.world.addCyl(p.x, p.z, r, this.Y - 1, this.Y + h); }

  banner(p, yaw) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 3.2), this.M.banner);
    m.position.copy(p);
    m.rotation.y = yaw;
    this.group.add(m);
  }

  flame(p, size, glow = true) {
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.16 * size, 0), this.M.flame);
    m.position.copy(p);
    m.scale.y = 1.6;
    this.group.add(m);
    let g = null;
    if (glow) { g = this.world.glow(0xff9a40, 2.4 * size); g.position.copy(p); this.group.add(g); }
    const f = { m, g: g || { visible: true }, p };
    (this.flames ||= []).push(f);
    return f;
  }

  exitSide(r) {
    const [dx, dz] = DIRS[r.dout], c = r.c;
    return { top: { p: V(c.x + dx * (HALF - 0.05), this.Y + 5.2, c.z + dz * (HALF - 0.05)), yaw: Math.atan2(-dx, -dz) } };
  }

  // fire: a red eye that only wakes to a burning arrow
  eye({ p, yaw }, fire = false) {
    const o = this.prop('EyeTarget', p, yaw, 1.5);
    o.rotation.x = Math.PI / 2;   // the target faces out of the wall
    o.rotation.order = 'YXZ';
    o.rotation.y = yaw;
    const ball = o.getObjectByName('Keep_EyeBall');
    if (fire) o.traverse((m) => {
      if (!m.isMesh || !/Eye/.test(m.material?.name || '') || /Pupil/.test(m.material.name)) return;
      m.material = m.material.clone();
      m.material.uniforms?.uColor?.value.set(0xff4a1a);
    });
    const at = p.clone().add(V(Math.sin(yaw) * 0.4, 0, Math.cos(yaw) * 0.4));
    if (fire) { const g = this.world.glow(0xff5020, 1.6); g.position.copy(at); this.group.add(g); }
    return { p: at, o, ball, hit: false, fire };
  }

  doorOf(r, out = true) { return this.doors.find((d) => (out ? d.ra === r : d.rb === r)); }

  // ---------------------------------------------------------------- play
  get entry() { return this.L(this.rooms[0], 0, -HALF + 2); }

  roomAt(p) {
    for (const r of this.rooms) if (Math.abs(p.x - r.c.x) < this.ext(r, 1) + 1 && Math.abs(p.z - r.c.z) < this.ext(r, 0) + 1) return r;
    return null;
  }

  // a boss room: the way in bars behind you (do or die), and lifts once it's beaten
  lockIn(r) {
    const dr = this.doors.find((d) => d.b === r.i);
    if (!dr || dr.lockedIn || !dr.barAt) return;
    const { p, yaw, along } = dr.barAt;
    if (!dr.bars) { dr.bars = this.prop('Bars', p, yaw, 1.05); dr.lift = 4.2; }
    if (!dr.solid) dr.solid = this.world.addBox(p.x, p.z, along ? DOOR : 0.3, along ? 0.3 : DOOR, 0, this.Y - 1, this.Y + 4.2);
    if (dr.lock) { dr.lock.visible = false; dr.lock = null; }
    if (dr.glow) dr.glow.visible = false;
    dr.opened = false; dr.solid.off = false; dr.lockedIn = true;
    this.sfx('gate', { vol: 1, rate: 0.75 });
  }
  unlockOut(type) {
    for (const dr of this.doors) if (dr.lockedIn && this.rooms[dr.b]?.type === type) { dr.lockedIn = false; dr.opened = true; if (dr.solid) dr.solid.off = true; this.sfx('door'); }
  }

  openDoor(dr, quiet) {
    if (!dr || dr.opened) return;
    dr.opened = true;
    if (dr.solid) dr.solid.off = true;
    if (!quiet) { this.sfx('door'); this.sfx('puzzle'); this.hooks.solved?.(dr); }
  }

  solve(r) {
    if (r.solved) return;
    r.solved = true;
    const dr = this.doorOf(r);
    if (dr?.req === 'barred') this.openDoor(dr);
  }

  enterRoom(r, player) {
    r.visited = true;
    this.cur = r;
    r.entryPos = player.pos.clone();
    this.hooks.room?.(r);
    if (r.spawn && !r.spawned) {
      r.spawned = true;
      for (const [u, w] of r.spawn) this.enemies.spawn(KINDS[Math.floor(Math.random() * KINDS.length)], this.L(r, u, w).x, this.L(r, u, w).z, { y: this.Y, dark: true });
    }
    if (r.archers && !r.archersUp) { r.archersUp = true; this.hooks.archers?.(r); }
    if (r.type === 'guard' && !r.guardsUp && !r.solved) {
      r.guardsUp = this.hooks.gang?.(r) || [];
      this.sfx('door');
      this.hooks.guards?.(r);
    }
    if (r.type === 'kill' && !r.guardsUp && !r.solved) {
      r.guardsUp = r.guards.map(([u, w]) => { const p = this.L(r, u, w); return this.enemies.spawn(KINDS[Math.floor(Math.random() * KINDS.length)], p.x, p.z, { y: this.Y, dark: true }); });
      this.sfx('door');
      this.hooks.guards?.(r);
    }
  }

  // an arrow in flight: eyes, crystal, brazier fire, torches. true = the arrow is spent
  onArrow(p) {
    if (!this.active) return false;
    const r = this.roomAt(p.pos);
    if (!r) return false;
    if (p.fire) for (const b of this.braz || []) if (b.r === r && !b.lit && p.pos.distanceTo(b.fl.m.position) < 0.9) {
      b.lit = true; b.fl.m.visible = b.fl.g.visible = true;
      this.sfx('torch', { at: b.fl.m.position }); this.fx.sparks(b.fl.m.position.clone(), 0xffa040, 14, 4);
      this.hooks.brazier?.(r, this.litLevel(r));
      if (r.brazChest && this.litLevel(r) >= 1) this.reveal(r);   // (a room's cold braziers, all lit: its hidden chest)
      return true;
    }
    if (r.eyes) for (const e of r.eyes) if (!e.hit && p.pos.distanceTo(e.p) < 0.85) {
      if (e.fire && !p.fire) { this.sfx('clank', { at: e.p, rate: 1.5 }); this.fx.sparks(e.p.clone(), 0xffffff, 8, 4); this.hooks.needFire?.(); return true; }
      e.hit = true;
      this.sfx('target', { at: e.p });
      this.fx.sparks(e.p.clone(), 0xffd040, 14, 5);
      if (r.eyes.every((x) => x.hit)) this.solve(r);
      return true;
    }
    if (r.crystals) for (const cr of r.crystals) if (p.pos.distanceTo(cr.hitP) < 0.9) { this.strikeCrystal(r, cr); return true; }
    if (r.trialEye && !r.trialEye.hit && p.pos.distanceTo(r.trialEye.p) < 0.9) {   // only from a risen stone
      const pl = this.player, loc = pl ? pl.pos.clone().sub(r.c) : null, f = DIRS[r.din], w = loc ? loc.x * f[0] + loc.z * f[1] : -99;
      const onStone = pl && pl.grounded && w > r.trialNear + 0.3 && w < r.trialFar - 0.3 && Math.abs(pl.pos.y - this.Y) < 0.6;
      if (!onStone) { this.sfx('clank', { at: r.trialEye.p, rate: 1.5 }); this.fx.sparks(r.trialEye.p.clone(), 0xffffff, 8, 4); this.hooks.toast?.("IT WON'T WAKE FROM DOWN THERE. SHOOT FROM A RISEN STONE"); return true; }
      r.trialEye.hit = true;
      this.sfx('target', { at: r.trialEye.p });
      this.fx.sparks(r.trialEye.p.clone(), 0xffd040, 14, 5);
      this.reveal(r);
      return true;
    }
    if (r.trial && p.pos.distanceTo(r.trial.hitP) < 0.8) { this.fx.sparks(r.trial.hitP.clone(), 0xffd070, 10, 4); this.pullTrial(r); return true; }
    if (r.brazier && !p.fire && p.pos.distanceTo(r.flame.p) < 0.9) {
      p.fire = true;
      p.color = 0xff8020;
      p.glow.material.color.set(p.color);
      this.sfx('torch', { at: r.flame.p, vol: 0.6 });
    }
    if (r.secret && p.fire) for (const t of r.secret.torches) if (!t.lit && p.pos.distanceTo(t.p) < 0.8) {
      t.lit = true;
      t.fl.m.visible = t.fl.g.visible = true;
      this.sfx('torch', { at: t.p });
      this.fx.sparks(t.p.clone(), 0xffa040, 12, 4);
      if (r.secret.torches.every((x) => x.lit)) this.reveal(r);
      return true;
    }
    if (r.torches && p.fire) for (const t of r.torches) if (!t.lit && p.pos.distanceTo(t.p) < 0.8) {
      t.lit = true;
      t.fl.m.visible = t.fl.g.visible = true;
      this.sfx('torch', { at: t.p });
      this.fx.sparks(t.p.clone(), 0xffa040, 12, 4);
      if (r.torches.every((x) => x.lit)) { this.solve(r); if (r.torchChest) this.reveal(r); }   // (the Compass Hall's map)
      return true;
    }
    return false;
  }

  // opening a chest: the hero squares up and punches the lock off with his bracelet hand (the left: a cross); the lid
  // swings up and what's inside shows. The boss key's chest takes longer: a hook that only rattles the gold skull, an
  // uppercut that bursts it, then the lid creaks up slow on a red light
  beginChest(r, player) {
    const c = r.chest, yaw = c.o.rotation.y, f = V(Math.sin(yaw), 0, Math.cos(yaw));
    const stand = c.p.clone().addScaledVector(f, c.big ? 1.55 : 1.2); stand.y = player.pos.y;
    this.opening = { r, t: 0, from: player.pos.clone(), stand, f, hit: 0 };
    player.faceTo(c.p.x, c.p.z, 99, 0);
    player.state = 'cine'; player.hv.set(0, 0, 0); player.vy = 0;
    player.clearLayers(0.05);
    player.layer(c.boss ? 'Hook' : 'Cross', { ts: c.boss ? 0.8 : 0.85, fadeIn: 0.05, auto: true });
    this.hooks.chestStart?.(c);
  }
  stepChest(dt, player) {
    for (const L of this.flyLocks || []) {   // (locks knocked off, tumbling to the floor and lying there)
      if (L.rest) continue;
      L.v.y -= 18 * dt; L.o.position.addScaledVector(L.v, dt);
      L.o.rotation.x += L.spin.x * dt; L.o.rotation.z += L.spin.z * dt;
      if (L.o.position.y < this.Y + 0.08) { L.o.position.y = this.Y + 0.08; if (Math.abs(L.v.y) > 2) { L.v.y *= -0.35; L.v.x *= 0.5; L.v.z *= 0.5; this.sfx('clank', { at: L.o.position, rate: 1.7, vol: 0.5 }); } else { L.rest = true; L.o.rotation.x = Math.PI / 2; } }
    }
    const O = this.opening;
    if (!O) return;
    const c = O.r.chest, boss = c.boss, lk = c.lock;
    O.t += dt;
    const t = O.t, ease = (u) => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };
    player.pos.lerp(O.stand.clone().setY(player.pos.y), Math.min(1, dt * 10)); player.hv.set(0, 0, 0);
    const knock = (burst) => {   // the lock off: flung out past him, tumbling
      if (!lk) return;
      c.lockFlew = true;
      this.group.attach(lk);   // (off the chest: its own way to the floor)
      const at = lk.getWorldPosition(V(0, 0, 0));
      this.fx.sparks(at, burst ? 0xff5040 : 0xffd060, burst ? 26 : 14, burst ? 7 : 5);
      if (burst) { this.fx.shatter?.(at, [0xffd060, 0xffe9a0, 0xff4030], 14, 6); this.fx.ring(at, 0xff5040, 2.2, 0.5); this.fx.shake = Math.max(this.fx.shake, 0.45); }
      this.sfx('unlock', { at }); this.sfx(burst ? 'crumble' : 'clank', { at, rate: burst ? 1.2 : 1.4 });
      (this.flyLocks ||= []).push({ o: lk, v: O.f.clone().multiplyScalar(2.2).add(V((Math.random() - 0.5) * 1.5, 4, 0)), spin: V(9 + Math.random() * 4, 0, (Math.random() - 0.5) * 8), rest: false });
    };
    const lidUp = (u) => { if (c.lid) c.lid.rotation.x = -1.6 * u; };
    if (!boss) {
      if (t > 0.21 && O.hit === 0) { O.hit = 1; knock(false); }
      if (t > 0.3 && O.hit === 1) { O.hit = 2; this.sfx('chest', { at: c.p }); }
      lidUp(ease((t - 0.3) / 0.35));
      if (t > 0.72) { this.opening = null; this.openChest(O.r); player.state = 'attack'; player.toFree(0.2); }
      return;
    }
    // the boss key's: a hook that rattles it, an uppercut that bursts it, the lid slow on a red light
    if (lk && !c.lockFlew) lk.rotation.z = O.hit >= 1 ? Math.sin(t * 40) * 0.25 * Math.max(0, 1 - (t - 0.3) * 2.5) : 0;
    if (t > 0.3 && O.hit === 0) { O.hit = 1; const at = lk ? lk.getWorldPosition(V(0, 0, 0)) : c.p; this.fx.sparks(at, 0xffd060, 12, 5); this.sfx('clank', { at, rate: 0.75 }); this.fx.shake = Math.max(this.fx.shake, 0.2); }
    if (t > 0.8 && O.hit === 1) { O.hit = 2; player.clearLayers(0.05); player.layer('Uppercut', { ts: 0.9, fadeIn: 0.05, auto: true }); }
    if (t > 1.08 && O.hit === 2) { O.hit = 3; knock(true); this.hooks.chestBurst?.(c); }
    if (t > 1.35 && O.hit === 3) { O.hit = 4; this.sfx('door', { at: c.p, rate: 0.55, vol: 0.9 }); this.sfx('chest', { at: c.p, rate: 0.8 }); }
    lidUp(ease((t - 1.35) / 1.25) * (0.92 + 0.08 * ease((t - 2.4) / 0.2)));
    if (c.glow) { const u = ease((t - 1.35) / 1.2); c.glow.scale.setScalar(2.4 * (1 + u * 1.6)); c.glow.material.opacity = 0.6 + u * 0.4; }
    if (t > 2.75) { this.opening = null; if (c.glow) c.glow.scale.setScalar(2.4); this.openChest(O.r); player.state = 'attack'; player.toFree(0.2); }
  }

  openChest(r) {
    const c = r.chest;
    c.open = true;
    if (c.lid) c.lid.rotation.x = -1.6;
    if (c.lock && !c.lockFlew) c.lock.visible = false;
    this.sfx('chest');
    const show = (name, du, dy, s) => {
      const o = this.prop(name, c.p.clone().add(V(Math.cos(c.o.rotation.y) * du, dy, -Math.sin(c.o.rotation.y) * du)), 0, s);
      (this.shows ||= []).push({ o, t: 2.6 });
    };
    if (c.kind === 'key') { this.keys++; this.sfx('key'); this.hooks.key?.(this.keys); show('Key', 0, 1.6, 2); }
    else if (c.kind === 'map') { this.hasMap = this.hasCompass = true; show('Map', -0.4, 1.7, 1.8); show('Compass', 0.45, 1.75, 2); this.hooks.map?.(); }
    else if (c.kind === 'chain') { show('Chainshot', 0, 2.0, 2.2); this.hooks.chain?.(c); }
    else if (c.kind === 'magic') this.hooks.magic?.(c);
    else if (c.kind === 'gems') this.hooks.gems?.(c);
    else if (c.kind === 'boss') { this.bossKey = true; if (c.glow) c.glow.visible = false; this.sfx('key'); show('BossKey', 0, 2.0, 1.5); this.hooks.bossKey?.(c); }
  }

  strikeCrystal(r, cr = r.crystal) {
    if (r.solved) return;
    cr.act = this.crystalT ?? 9;
    this.sfx('crystal', { rate: 1.1 + r.crystals.filter((c) => c.act > 0).length * 0.15 });
    this.fx.sparks(cr.hitP.clone(), 0x50ff80, 16, 6);
    if (r.crystals.every((c) => c.act > 0)) { this.solve(r); this.sfx('puzzle'); this.hooks.crystal?.(r); }
  }


  // where you come back after a fall: the room's way in, stood on the floor that's really there (a raised floor, a dais:
  // never inside it, or you'd drop straight through and fall again, and again)
  respawnPoint() { const p = (this.cur?.entryPos || this.entry).clone(); p.y = Math.max(p.y, this.world.ground(p.x, p.z, p.y + 4)); return p; }

  // ---------------------------------------------------------------- saves
  snapshot() {
    return {
      sig: this.sig,
      keys: this.keys,
      bossKey: !!this.bossKey,
      rooms: this.rooms.map((r) => [r.solved ? 1 : 0, r.chest?.open ? 1 : 0, (r.torches || []).map((t) => (t.lit ? 1 : 0)), (r.eyes || []).map((e) => (e.hit ? 1 : 0)),
        (r.secret?.torches || []).map((t) => (t.lit ? 1 : 0))]),
      doors: this.doors.map((d) => (d.opened && !d.timed ? 1 : 0)),
    };
  }

  get sig() { return this.rooms.map((r) => r.type.slice(0, 2) + (r.long ? 'L' : '')).join(''); }   // (a save from another layout starts the keep fresh)

  restore(s) {
    if (!s || s.sig !== this.sig) return false;   // a save from an older keep: start it fresh
    this.keys = s.keys || 0;
    this.bossKey = !!s.bossKey;
    s.rooms.forEach(([solved, chest, torches, eyes, secret], i) => {
      const r = this.rooms[i];
      if (!r) return;
      (r.secret?.torches || []).forEach((t, k) => { if (secret?.[k]) { t.lit = true; t.fl.m.visible = t.fl.g.visible = true; } });
      if (r.secret && r.secret.torches.every((t) => t.lit)) this.reveal(r, true);
      r.solved = !!solved;
      if (r.guards && solved) r.guardsUp = [];
      if (r.chest && chest) { r.chest.open = true; if (r.chest.lid) r.chest.lid.rotation.x = -1.6; if (r.chest.lock) r.chest.lock.visible = false; if (r.chest.kind === 'map') this.hasMap = this.hasCompass = true; if (r.chest.glow) r.chest.glow.visible = false; }
      (r.torches || []).forEach((t, k) => { if (torches[k]) { t.lit = true; t.fl.m.visible = t.fl.g.visible = true; } });
      (r.eyes || []).forEach((e, k) => { if (eyes[k]) { e.hit = true; if (e.ball) e.ball.scale.y = 0.05; } });
      if (r.bridge && solved) r.bridgeT = 1;
      if (r.lever?.handle && solved) r.lever.handle.rotation.x = -0.7;
    });
    s.doors.forEach((o, i) => { const d = this.doors[i]; if (d && o) { d.opened = true; if (d.solid) d.solid.off = true; d.lift = 4.2; } });
    for (const r of this.rooms) if (r.ladder && r.solved) { r.ladder.y = 0; r.ladder.fell = true; r.ladder.o.position.y = r.ladder.y0; }
    for (const r of this.rooms) if (r.trialEye && r.chest?.open) { r.trialEye.hit = true; this.reveal(r, true); }
    for (const r of this.rooms) if (r.torchChest && (r.chest?.open || r.torches?.every((t) => t.lit))) this.reveal(r, true);
    for (const r of this.rooms) if (r.brazChest && r.chest?.open) { this.reveal(r, true); for (const b of this.braz || []) if (b.r === r) { b.lit = true; b.fl.m.visible = b.fl.g.visible = true; } }
    return true;
  }

  update(dt, t, player, inp) {
    this.player = player;
    if (!this.active) return '';
    for (const b of this.braz || []) if (b.lit && b.r === this.cur && player.grounded && Math.abs(player.pos.y - b.top) < 0.3 && Math.hypot(player.pos.x - b.p.x, player.pos.z - b.p.z) < b.rad + 0.15) { this.hooks.burn?.(b); break; }
    const r = this.roomAt(player.pos);
    if (r && r !== this.cur) this.enterRoom(r, player);
    let prompt = '';
    this.promptAt = null;   // (where the prompt's thing is: Pip flies there)
    // doors: bars slide up when open (the crystal's come back down)
    for (const dr of this.doors) {
      if (!dr.bars) continue;
      const want = dr.opened ? 4.2 : 0;
      dr.lift += (want - dr.lift) * (1 - Math.exp(-dt * (want > dr.lift ? 2.2 : 6)));
      dr.bars.position.y = this.Y + dr.lift;
      dr.bars.visible = dr.lift < 3.3;
      if (dr.lock) dr.lock.visible = !dr.opened;
      if (dr.req === 'locked' && !dr.opened && !dr.lockedIn && player.state === 'free' && player.pos.distanceTo(dr.bars.position) < 2.6) {
        if (this.keys > 0) { prompt = 'E / A  UNLOCK THE DOOR'; this.promptAt = V(dr.bars.position.x, this.Y + 1.6, dr.bars.position.z); } else this.hooks.toast?.('Locked. We need a small key.');
        if (inp.use && this.keys > 0) {   // (the key in, a turn, the lock springs: main.js unlockScene)
          this.keys--; this.hooks.keys?.(this.keys);
          const open = () => this.openDoor(dr);
          if (this.hooks.unlock && dr.lock) this.hooks.unlock(dr.lock, 'Key', open); else { this.sfx('unlock'); open(); }
        }
      }
      if (dr.req === 'boss' && !dr.opened && !dr.lockedIn && player.state === 'free' && player.pos.distanceTo(dr.bars.position) < 2.8) {   // (shut behind you in a boss fight: no prompt)
        const busy = dr.ra.type === 'shell' && !dr.ra.solved;
        if (busy) this.hooks.toast?.('Not while it\'s still alive!'); else if (this.bossKey) { prompt = 'E / A  OPEN THE BOSS DOOR'; this.promptAt = V(dr.bars.position.x, this.Y + 1.8, dr.bars.position.z); } else this.hooks.toast?.('The boss key opens this one.');
        if (inp.use && this.bossKey && !busy) {
          this.bossKey = false;
          const open = () => { this.sfx('gate', { vol: 0.7 }); this.openDoor(dr, true); }, after = () => this.hooks.bossDoor?.(dr);
          if (this.hooks.unlock && dr.lock) this.hooks.unlock(dr.lock, 'BossKey', open, after); else { this.sfx('unlock'); open(); after(); }
        }
      }
      if (dr.glow) dr.glow.visible = !dr.opened && !dr.glow.userData.gone;
    }
    for (const rm of this.rooms) {
      // crystals: green when struck, fading to white, then back to ice blue (off); all three lit opens the room
      if (rm.crystals) for (const cr of rm.crystals) {
        if (!rm.solved && cr.act > 0) { cr.act -= dt; if (cr.act <= 0) this.sfx('tick', { rate: 0.6, vol: 0.7 }); }
        const k = rm.solved ? -1 : cr.act;
        const col = k < 0 ? CR_WHITE : k <= 0 ? CR_ICE : k > 6 ? CR_GREEN : k > 2 ? CR_WHITE.clone().lerp(CR_GREEN, (k - 2) / 4) : CR_ICE.clone().lerp(CR_WHITE, k / 2);
        for (const m of cr.mats) m.uniforms?.uColor?.value.copy(col);
        if (cr.gem) { cr.gem.rotation.y += dt * (k > 0 || k < 0 ? 5 : 1); cr.gem.position.y = 1.55 + Math.sin(t * 2 + cr.hitP.x) * 0.08; }
      }
      // the pit's planks come out one by one; then the axe and the fireball swing across
      if (rm.planks) rm.planks.forEach((pl, i) => { const on = rm.bridgeT > i / rm.planks.length; if (on !== pl.m.visible) { pl.m.visible = on; pl.s.off = !on; if (on) this.sfx('step', { rate: 0.7 }); } });
      if (rm.swings && rm.solved) for (const S of rm.swings) {
        S.g.visible = true;
        const th = Math.sin(t * 1.6 + S.ph) * 1.05;
        S.g.rotation.z = th;
        if (this.cur !== rm || player.state === 'dead') continue;
        const tip = S.pivot.clone().addScaledVector(S.uax, Math.sin(th) * 5.6).add(V(0, -Math.cos(th) * 5.6, 0));
        const dw = Math.abs((player.pos.x - S.pivot.x) * DIRS[rm.din][0] + (player.pos.z - S.pivot.z) * DIRS[rm.din][1]);
        const du = (player.pos.x - tip.x) * S.uax.x + (player.pos.z - tip.z) * S.uax.z, dy = tip.y - player.pos.y;
        if (dw < 0.75 && Math.abs(du) < (S.kind === 'axe' ? 1.05 : 0.8) && dy > -0.4 && dy < 2.0 && player.iframes <= 0) {   // (the crescent: a broad blade)
          const dir = Math.cos(t * 1.6 + S.ph) >= 0 ? 1 : -1;
          if (player.hurt(1, tip.clone().addScaledVector(S.uax, -dir), true)) {
            player.hv.addScaledVector(S.uax, dir * 7);
            this.sfx(S.kind === 'axe' ? 'clank' : 'fire', { rate: 0.8 });
            this.fx.sparks(tip, S.kind === 'axe' ? 0xffffff : 0xff8030, 14, 5);
          }
        }
      }
      if (rm.eyes) for (const e of rm.eyes) if (e.ball) e.ball.scale.y += ((e.hit ? 0.05 : 1) - e.ball.scale.y) * (1 - Math.exp(-dt * 10));
      if (rm.trialEye?.ball) rm.trialEye.ball.scale.y += ((rm.trialEye.hit ? 0.05 : 1) - rm.trialEye.ball.scale.y) * (1 - Math.exp(-dt * 10));
      if (rm.chest && rm.chest.grow !== undefined && rm.chest.grow < 1) {
        rm.chest.grow = Math.min(1, rm.chest.grow + dt * 2.2);
        const k = rm.chest.grow;
        rm.chest.o.scale.setScalar(rm.chest.s * (1 + Math.sin(k * Math.PI) * 0.25) * k);
      }
      if (rm.ladder && rm.solved && !rm.ladder.fell) {
        const L = rm.ladder;
        if (L.y === L.up) { this.sfx('door', { at: L.base, rate: 1.5 }); this.sfx('lever', { at: L.base, rate: 0.8 }); this.hooks.ladder?.(); }
        L.vy = (L.vy || 0) + 18 * dt;
        L.y = Math.max(0, L.y - L.vy * dt);
        L.o.position.y = L.y0 + L.y;
        if (L.y <= 0) { L.fell = true; this.sfx('land', { at: L.base, rate: 0.6, vol: 1.4 }); this.sfx('clank', { at: L.base, rate: 0.7 }); this.fx.dust(L.base.clone(), 10, 0x6a5a6a); }
      }
      if (rm.guardsUp && !rm.solved && rm.guardsUp.every((e) => e.dead)) { this.solve(rm); this.hooks.cleared?.(rm); }
      if (rm.rings) rm.rings.forEach((g, k) => { g.rotation.z = t * 0.5 * (k % 2 ? 1 : -1) + k * 0.5; });
      if (rm.bridge) {
        rm.bridgeT = Math.min(1, rm.bridgeT + (rm.solved ? dt * 0.8 : 0));
        const along = DIRS[rm.din][0] === 0, k = Math.max(0.02, rm.bridgeT);
        if (!rm.planks) { rm.bridge.m.scale.set(along ? 1 : k, 1, along ? k : 1); rm.bridge.s.off = rm.bridgeT < 0.98; }
      }
    }
    for (const f of this.flames || []) if (f.m.visible) f.m.scale.set(1, 1.5 + Math.sin(t * 13 + f.p.x) * 0.25, 1);
    const cp = this.updateChains(dt, t, player, inp);
    if (cp) return cp;
    for (const rm of this.rooms) if (rm.trial && (rm === r || rm.trial.t > 0 || rm.trial.plats.some((p) => p.k > 0.01))) { const tp = this.updateTrial(rm, dt, player, inp); if (tp && rm === r) prompt = tp; }
    if (!r) return prompt;
    // lever
    if (r.lever && !r.solved && player.state === 'free' && player.pos.distanceTo(r.lever.p) < 1.9) {
      prompt = 'E / A  PULL THE LEVER'; this.promptAt = r.lever.p.clone().add(V(0, 1, 0));
      if (inp.use) {
        r.solved = true;
        player.faceTo(r.lever.p.x, r.lever.p.z, 99, 0);
        player.clearLayers(0.05);
        player.layer('LeverPull', { ts: 1.2, fadeIn: 0.08, auto: true });
        player.state = 'cine';
        player.hv.set(0, 0, 0);
        this.leverT = 0.95;
        this.sfx('lever');
        this.hooks.lever?.(r);
      }
    }
    if (this.leverT > 0) {
      this.leverT -= dt;
      const h = this.rooms.find((x) => x.lever)?.lever.handle;
      if (h) h.rotation.x = 0.7 - 1.4 * Math.min(1, (0.95 - this.leverT) / 0.4);
      if (this.leverT <= 0) { player.state = 'attack'; player.toFree(0.2); this.sfx('door'); this.sfx('puzzle'); }
    }
    // chest
    if (r.chest && !r.chest.open && !r.chest.hidden && player.state === 'free' && player.grounded && player.pos.distanceTo(r.chest.p) < (r.chest.big ? 2.5 : 1.9)) {
      prompt = 'E / A  OPEN THE CHEST'; this.promptAt = r.chest.p.clone().add(V(0, 0.9, 0));
      if (inp.use) this.beginChest(r, player);
    }
    this.stepChest(dt, player);
    this.shows = (this.shows || []).filter((s) => {
      s.t -= dt;
      s.o.rotation.y += dt * 4;
      s.o.position.y += dt * 0.15;
      if (s.t <= 0) this.group.remove(s.o);
      return s.t > 0;
    });
    // the ladders: climb on and off by hand
    const L0 = r.ladder;
    if (L0?.fell && !this.climb && player.state === 'free' && !this.hang) {
      const b = L0.base, dx = player.pos.x - b.x, dz = player.pos.z - b.z, flat = Math.hypot(dx, dz);
      const into = player.inDir.mag > 0.4 && (player.inDir.mx * (L0.top.x - b.x) + player.inDir.mz * (L0.top.z - b.z)) > 0;
      const hgt = player.pos.y - b.y;
      if (player.grounded && flat < 1.3 && hgt < 0.5) { prompt = 'E / A  CLIMB THE LADDER'; this.promptAt = L0.base.clone().add(V(0, 1.6, 0)); if (inp.use || (into && flat < 0.9)) this.startClimb(r, player, 0); }
      else if (!player.grounded && flat < 0.85 && hgt > 0.4 && hgt < L0.top.y - b.y - 0.2) this.startClimb(r, player, hgt);   // caught mid-jump
    }
    if (this.climb) { const cp = this.updateClimb(dt, player, inp); if (cp) { prompt = cp; this.promptAt = null; } }
    // the way out
    if (r.type === 'entry' && player.pos.distanceTo(r.exitDoor.pos) < 2.6 && player.state === 'free') {
      prompt = this.exitText || 'E / A  LEAVE THE KEEP'; this.promptAt = r.exitDoor.pos.clone().add(V(0, 1.6, 0));
      if (inp.use) { this.hooks.leave?.(); return ''; }   // gone: nothing else in here may touch the hero this frame
    }
    // wind hall: gusts across the walk, pillars give shelter
    if (r.type === 'wind') {
      r.gust += dt;
      const cyc = r.gust % 3.4, on = cyc > 1.4;
      if (cyc < dt) { r.gustDir = -r.gustDir; }
      const f = DIRS[r.din], side = V(f[1], 0, -f[0]).multiplyScalar(r.gustDir);
      const loc = player.pos.clone().sub(r.c), w = loc.x * f[0] + loc.z * f[1], u = loc.x * f[1] - loc.z * f[0];
      const shelter = r.posts.some((p) => Math.abs(p.w - w) < 0.9 && Math.sign(p.u - u) === -r.gustDir * 1 && Math.abs(p.u - u) < 1.8);
      const air = this.windAir && !player.grounded && player.state !== 'zip';   // (up in the sky base the gusts take you in the air too)
      if (on && !shelter && (player.grounded || air) && Math.abs(w) < 6.6) player.pos.addScaledVector(side, dt * (air ? 6.5 : 3.0) * (this.windK || 1));
      if (on && Math.random() < dt * 40) {
        const a = this.L(r, -r.gustDir * 8, (Math.random() - 0.5) * 14, 0.5 + Math.random() * 3);
        this.fx.sprite(a, 0xd8d0ff, { v: side.clone().multiplyScalar(14), life: 1.1, size: 0.25 });
      }
      this.wind = on ? 1 : 0.4;
    } else this.wind = 0;
    this.twist = r.type === 'twist' ? 1 : 0;
    // anything that walks off into a pit is gone
    for (const e of this.enemies.list) if (!e.dead && e.summoned && e.home.y === this.Y && e.pos.y < this.Y - 9) { e.dead = true; e.root.visible = false; }
    // fell into a pit: back to the door you came in by
    if (this.active && player.pos.y < this.Y - 9 && !player.dead) this.hooks.fell?.(this.respawnPoint());
    return prompt;
  }
}
