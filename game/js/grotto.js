// Holes in the three lands and what's under them: a grotto (a puddle with fish, light falling in from the
// hole) or, under one of them, the fairy fountain (a ring of Florentine columns and arches round a fountain,
// fairies drifting about). The rooms float far off the map at GROTTO_Y, so the outdoor physics only sees
// their floors and walls. Also the fairies themselves (built like Pip), in the fountain or out in the lands.
import * as THREE from 'three';
import { ps1Mat, tiledDisk } from './ps1.js';
import { mulberry32 } from './noise.js';
import { placeDens, buildDen, denSetup, DEN_Y } from './dens.js';

export const GROTTO_Y = 1300;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
export const FAIRY_TINTS = [0xffa8e0, 0x9fd8ff];

// a fairy, built like Pip: a bright bead, a halo, two wings
export function makeFairy(T, tint) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.05, 0), ps1Mat({ color: 0xffffff, emissive: true, fog: false })));
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: tint, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.scale.setScalar(0.62);
  g.add(halo);
  const wm = ps1Mat({ map: T.wing, color: tint, emissive: true, alphaTest: 0.5, side: THREE.DoubleSide, fog: false });
  g.userData.wings = [-1, 1].map((s) => { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.08).translate(s * 0.055, 0.02, 0), wm); g.add(w); return w; });
  g.userData.halo = halo;
  g.userData.tint = tint;
  return g;
}

// every fairy about: 'idle' (drifting round its home, or hovering where it popped out), 'fly' (into the hero),
// 'leave' (a wild one that waited too long)
export class Fairies {
  constructor(scene, T, fx) {
    Object.assign(this, { scene, T, fx });
    this.list = [];
  }

  add(p, { home = null, r = 0, wild = false, tint = null } = {}) {
    const g = makeFairy(this.T, tint ?? FAIRY_TINTS[this.list.length % 2]);
    g.position.copy(p);
    this.scene.add(g);
    const f = { g, home: (home || p).clone(), r, a: Math.random() * 6.28, h: rnd(0.9, 2.3), sp: rnd(0.3, 0.6) * (Math.random() < 0.5 ? -1 : 1),
      ph: Math.random() * 9, wild, life: wild ? 32 : Infinity, state: 'idle', t: 0, tint: g.userData.tint };
    this.list.push(f);
    return f;
  }

  remove(f) { this.scene.remove(f.g); const i = this.list.indexOf(f); if (i >= 0) this.list.splice(i, 1); }
  clear(test = () => true) { for (const f of [...this.list]) if (test(f)) this.remove(f); }

  // the nearest one that can be taken
  nearest(p, r = 1.5) {
    let best = null, bd = r;
    for (const f of this.list) {
      if (f.state !== 'idle' || !f.g.visible) continue;
      const d = Math.hypot(f.g.position.x - p.x, f.g.position.z - p.z);
      if (d < bd && Math.abs(f.g.position.y - p.y - 1) < 2) { bd = d; best = f; }
    }
    return best;
  }

  fly(f, onArrive) { f.state = 'fly'; f.t = 0; f.onArrive = onArrive; }

  update(dt, t, player, camera) {
    const chest = player.pos.clone().add(V(0, 1.0, 0));
    for (const f of [...this.list]) {
      const g = g_(f), p = g.position;
      f.t += dt;
      g.userData.wings.forEach((w, i) => { w.rotation.y = (i ? -1 : 1) * (0.3 + Math.sin(t * 42 + f.ph) * 0.6); });
      g.lookAt(camera.position);
      if (f.state === 'idle') {
        let want;
        if (f.wild) {
          f.life -= dt;
          want = f.home.clone().add(V(Math.sin(t * 1.3 + f.ph) * 0.45, 1.1 + Math.sin(t * 2.1 + f.ph) * 0.15, Math.cos(t * 1.1 + f.ph) * 0.45));
          if (f.life <= 0) { f.state = 'leave'; f.t = 0; }
        } else {
          const near = Math.hypot(player.pos.x - p.x, player.pos.z - p.z) < 2.4;
          f.a += f.sp * dt * (near ? 0.15 : 0.5);   // slows down beside the hero, so it can be taken
          want = f.home.clone().add(V(Math.cos(f.a) * f.r, f.h + Math.sin(t * 1.7 + f.ph) * 0.25, Math.sin(f.a) * f.r));
        }
        p.lerp(want, 1 - Math.exp(-dt * 2.5));
      } else if (f.state === 'fly') {
        const k = Math.min(1, f.t / 0.55), a = f.t * 14;
        const w = chest.clone().add(V(Math.cos(a) * 0.5 * (1 - k), Math.sin(f.t * 6) * 0.2 * (1 - k), Math.sin(a) * 0.5 * (1 - k)));
        p.lerp(w, 1 - Math.exp(-dt * (4 + k * 10)));
        if (p.distanceTo(chest) < 0.22 || f.t > 1.4) { const cb = f.onArrive; this.remove(f); cb?.(f); continue; }
      } else if (f.state === 'leave') {
        p.y += dt * 2.5;
        p.x += Math.sin(f.t * 3 + f.ph) * dt;
        g.userData.halo.material.opacity = Math.max(0, 1 - f.t / 2);
        if (f.t > 2) { this.remove(f); continue; }
      }
      if (Math.random() < dt * 7) this.fx.sprite(p.clone().add(V(rnd(-0.05, 0.05), -0.05, rnd(-0.05, 0.05))), f.tint, { v: V(0, -0.35, 0), life: 0.5, size: 0.1 });
    }
  }
}
const g_ = (f) => f.g;

export class Grottos {
  // avoid: [{ x, z, r }] places to keep holes away from (the castle, the treehouse...)
  constructor(scene, world, fx, T, tpl, seed, avoid = []) {
    Object.assign(this, { scene, world, fx, T, tpl });
    this.holes = this.place(seed, avoid);
    this.avoid = avoid;
    this.nGrottos = this.holes.length;
    this.M = {
      black: ps1Mat({ color: 0x000000 }),
      rock: ps1Mat({ map: T.rock, color: 0x7a6e62 }), roof: ps1Mat({ map: T.rock, color: 0x5a5048, side: THREE.BackSide }),
      water: ps1Mat({ map: T.water, color: 0xa8dcff, transparent: true, opacity: 0.82, scroll: new THREE.Vector2(0.05, 0.03), emissive: true }),
      fall: ps1Mat({ map: T.water, color: 0xc8ecff, transparent: true, opacity: 0.55, scroll: new THREE.Vector2(0, -0.9), side: THREE.DoubleSide, emissive: true }),
      beam: ps1Mat({ color: 0xd8f0ff, emissive: true, transparent: true, additive: true, opacity: 0.22, side: THREE.DoubleSide, fog: false }),
      cap: ps1Mat({ color: 0x5affd8, emissive: true }), stem: ps1Mat({ color: 0xd8e8e0 }), crys: ps1Mat({ color: 0x8ae8ff, emissive: true }),
      tiles: ps1Mat({ map: T.tiles, color: 0xf2dce4, affine: 0.4 }),
      pool: ps1Mat({ map: T.water, color: 0xffd8f0, transparent: true, opacity: 0.42, scroll: new THREE.Vector2(0.02, 0.015), emissive: true }),
      dirt: ps1Mat({ map: T.path, color: 0x9a8064 }), pinkRock: ps1Mat({ map: T.rock, color: 0x8a6a80, side: THREE.BackSide }),
    };
    this.holes.push(...placeDens(this, avoid));   // (the beasts' dens: after the grottos, so a saved hole's number never moves)
    for (const h of this.holes) h.den != null ? denSetup.dressDen(this, h) : this.dressHole(h);
    this.rooms = this.holes.map((h, i) => (h.den != null ? buildDen(this, i, h) : this.build(i, h)));
    this.cur = null;
  }

  // a room with a door instead of a hole (the dens, and anything added later such as the Windworn Vault): its hole goes
  // on the end of the list (saved hole numbers never move), dressed and built by its own module
  addDoorHole(h, dress, build) {
    h.doorRoom = true;
    const i = this.holes.push(h) - 1;
    dress(this, h);
    const r = build(this, i, h);
    r.door = true;
    this.rooms.push(r);
    return i;
  }

  // ---------------------------------------------------------------- the holes: 2 per land, and the fountain's
  place(seed, avoid) {
    const R = mulberry32(seed * 31 + 7), W = this.world, out = [];
    const ok = (x, z, k) => {
      const h = W.terrain(x, z);
      if (h < 1.5 || W.reserved(x, z) || W.region(x, z).idx !== k) return false;
      for (let j = 0; j < 8; j++) { const a = j * Math.PI / 4; if (Math.abs(W.terrain(x + Math.cos(a) * 1.7, z + Math.sin(a) * 1.7) - h) > 0.35) return false; }
      if (W.river && W.riverAt(x, z).d < 8) return false;
      if (W.mesaAt(x, z) > 0.5) return false;
      for (const s of W.shrines) if (Math.hypot(s.x - x, s.z - z) < 30) return false;
      for (const a of avoid) if (Math.hypot(a.x - x, a.z - z) < a.r) return false;
      for (const o of out) if (Math.hypot(o.p.x - x, o.p.z - z) < 45) return false;
      return !this.solidNear(x, z, 2.6);
    };
    const find = (k, fountain) => {
      for (let tries = 0; tries < 600; tries++) {
        const a = W.centers[k] + (R() - 0.5) * 1.7, rr = 70 + R() * 150, x = Math.cos(a) * rr, z = Math.sin(a) * rr;
        if (ok(x, z, k)) { out.push({ p: V(x, W.terrain(x, z), z), k, fountain }); return; }
      }
    };
    // each land its kind: Mossgrove a grotto and a fountain, Sunscar fountains only, Frostreach grottos only
    const KINDS = [[false, true], [true, true], [false, false]];
    for (let k = 0; k < 3; k++) for (const f of KINDS[k]) find(k, f);
    return out;
  }

  solidNear(x, z, r) {
    const W = this.world;
    for (let gx = Math.floor((x - r - 2) / 8); gx <= Math.floor((x + r + 2) / 8); gx++) for (let gz = Math.floor((z - r - 2) / 8); gz <= Math.floor((z + r + 2) / 8); gz++) {
      for (const s of W.grid.get(gx * 4096 + gz) || []) {
        if (s.y0 > 200) continue;   // (the keep, the sky base and the grottos float far overhead)
        const sr = s.k === 0 ? s.r : Math.hypot(s.hx, s.hz);
        if (Math.hypot(s.x - x, s.z - z) - sr < r) return true;
      }
    }
    return false;
  }

  dressHole(h) {
    const W = this.world, p = h.p;
    // sit it on the slope: the average height round it, tilted to the ground, a skirt of dirt down into the earth so
    // no edge hangs in the air on the low side
    let sum = 0;
    for (let j = 0; j < 8; j++) { const a = j * Math.PI / 4; sum += W.terrain(p.x + Math.cos(a) * 1.2, p.z + Math.sin(a) * 1.2); }
    const top = sum / 8;
    const gx = (W.terrain(p.x + 1.2, p.z) - W.terrain(p.x - 1.2, p.z)) / 2.4, gz = (W.terrain(p.x, p.z + 1.2) - W.terrain(p.x, p.z - 1.2)) / 2.4;
    const g = new THREE.Group();
    g.position.set(p.x, top + 0.02, p.z);
    g.quaternion.setFromUnitVectors(V(0, 1, 0), V(-gx, 1, -gz).normalize());
    g.add(this.tpl.Hole.clone());
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.7, 2.2, 12, 1, true), this.M.dirt);
    skirt.position.y = -1.1;
    g.add(skirt);
    const pit = new THREE.Mesh(new THREE.CircleGeometry(0.92, 14).rotateX(-Math.PI / 2), this.M.black);
    pit.position.y = 0.015;
    g.add(pit);
    if (h.fountain) {   // a soft pink glow down there
      const glow = W.glow(0xff9ad8, 2.2);
      glow.position.y = 0.3;
      glow.material.opacity = 0.55;
      g.add(glow);
      h.glow = glow;
    }
    W.group.add(g);
    h.mesh = g;
    h.top = top;
    // no grass growing over the pit
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const { im, list } of W.cuttable) {
      let hit = false;
      list.forEach((o, i) => { if (!o.cut && Math.hypot(o.x - p.x, o.z - p.z) < 1.7) { o.cut = true; im.setMatrixAt(i, zero); hit = true; } });
      if (hit) im.instanceMatrix.needsUpdate = true;
    }
  }

  // where the hero stands after climbing out: beside the hole, on the side away from the land's centre
  exitOf(h) {
    if (h.den != null || h.doorRoom) return V(h.door.x, this.world.ground(h.door.x, h.door.z, h.top + 3), h.door.z);
    const a = Math.atan2(h.p.z, h.p.x) + Math.PI;
    for (let k = 0; k < 8; k++) {
      const aa = a + k * 0.8, x = h.p.x + Math.cos(aa) * 2.4, z = h.p.z + Math.sin(aa) * 2.4;
      if (!this.solidNear(x, z, 0.6)) return V(x, this.world.ground(x, z, h.top + 3), z);
    }
    return V(h.p.x + 2.4, this.world.ground(h.p.x + 2.4, h.p.z, h.top + 3), h.p.z);
  }

  // ---------------------------------------------------------------- the rooms
  build(i, h) {
    const W = this.world, Y = GROTTO_Y, C = V(1000 + i * 60, Y, 0), M = this.M;
    const g = new THREE.Group();
    g.visible = false;
    this.scene.add(g);
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(C.x + x, Y + y, C.z + z); g.add(m); return m; };
    const uvs = (geo, su, sv) => { const uv = geo.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * su, uv.getY(k) * sv); return geo; };
    const fountain = h.fountain;
    // a grotto is a pill: half-width R, the straight run 2 * SL long along x (the fountain stays round)
    const R = fountain ? 10 : 6.6, SL = fountain ? 0 : 7.2;
    const room = { i, h, C, g, R, SL, fountain, fish: [], props: [], fairyHome: C.clone(), beams: [] };
    if (fountain) {
      add(tiledDisk(R + 0.2, 1.6, 32), M.tiles, 0, 0, 0);
      W.addCyl(C.x, C.z, R + 0.2, Y - 1, Y);
    } else {   // the floor: a stadium of rock
      // a grid of ~1.2 m cells pulled in to the pill's outline: small triangles, so the PS1 affine warp can't stretch the
      // dirt (one big shape's long slivers smeared it right across the room)
      const R2 = R + 0.2, nx = Math.ceil((SL + R2) * 2 / 1.2), nz = Math.ceil(R2 * 2 / 1.2);
      const fg = new THREE.PlaneGeometry((SL + R2) * 2, R2 * 2, nx, nz).rotateX(-Math.PI / 2), uv = fg.attributes.uv, ps = fg.attributes.position;
      for (let k = 0; k < ps.count; k++) {
        let x = ps.getX(k), z = ps.getZ(k);
        if (Math.abs(x) <= SL) z = Math.max(-R2, Math.min(R2, z));
        else { const dx = Math.abs(x) - SL, d = Math.hypot(dx, z); if (d > R2) { x = Math.sign(x) * (SL + dx * R2 / d); z *= R2 / d; } }
        ps.setXYZ(k, x, 0, z);
        uv.setXY(k, x / 2.4, z / 2.4);
      }
      fg.computeVertexNormals();
      add(fg, M.dirt, 0, 0, 0);
      W.addBox(C.x, C.z, SL, R + 0.2, 0, Y - 1, Y);
      for (const s of [-1, 1]) W.addCyl(C.x + s * SL, C.z, R + 0.2, Y - 1, Y);
    }
    // the dome (stretched over the pill), and boulders round the edge for walls (they stop the hero and the camera)
    const dome = uvs(new THREE.SphereGeometry(R + 0.6, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), 8 * (R + SL + 0.6) / (R + 0.6), 3);
    const dm = add(dome, fountain ? M.pinkRock : M.roof, 0, -0.2, 0);
    dm.scale.set((R + SL + 0.6) / (R + 0.6), fountain ? 0.85 : 0.78, 1);
    // light off the water rippling over the walls and the roof: two scrolling layers over the dome
    for (const [k, sp] of [[0.985, [0.035, 0.05]], [0.97, [-0.045, 0.03]]]) {
      const cm = ps1Mat({ map: this.T.water, color: fountain ? 0xffc8f0 : 0x7ae0ff, transparent: true, additive: true, opacity: fountain ? 0.2 : 0.17, scroll: new THREE.Vector2(...sp), side: THREE.BackSide, emissive: true, fog: false });
      const cd = add(uvs(dome.clone(), 5, 2.4), cm, 0, -0.2, 0);
      cd.scale.set(dm.scale.x * k, dm.scale.y * k, k);
    }
    const edge = [];   // points round the outline, out past the floor
    const per = (o) => {
      const pts = [], nArc = Math.round((R + o) * 2.2), nRun = Math.round(SL * 2 / 2.2);
      for (let k = 0; k <= nArc; k++) { const a = -Math.PI / 2 + (k / nArc) * Math.PI; pts.push([SL + Math.cos(a) * (R + o), Math.sin(a) * (R + o)]); }
      for (let k = 1; k < nRun; k++) pts.push([SL - (k / nRun) * 2 * SL, R + o]);
      for (let k = 0; k <= nArc; k++) { const a = Math.PI / 2 + (k / nArc) * Math.PI; pts.push([-SL + Math.cos(a) * (R + o), Math.sin(a) * (R + o)]); }
      for (let k = 1; k < nRun; k++) pts.push([-SL + (k / nRun) * 2 * SL, -R - o]);
      return pts;
    };
    per(0.8).forEach(([x, z], k) => {
      edge.push([x, z]);
      const br = 1.1 + (k % 3) * 0.25;
      W.addCyl(C.x + x, C.z + z, 1.0, Y - 1, Y + 14, { mat: 'rock' });
      W.addCyl(C.x + x * 0.98, C.z + z * 0.98, br * 0.88, Y - 1, Y + 0.3 + br * (0.8 + (k % 4) * 0.25) * 0.8, { mat: 'rock' });   // (the boulder itself)
      const b = add(new THREE.DodecahedronGeometry(br, 0), M.rock, x * 0.98, 0.3, z * 0.98);
      b.rotation.set(k, k * 2, 0);
      b.scale.y = 0.8 + (k % 4) * 0.25;
    });
    // where you land, and the light you climb out by: at opposite ends (walk into the light and you're out)
    const land = fountain ? V(0, 0, R - 2.2) : V(-SL - R + 2.4, 0, 0), out = fountain ? V(0, 0, -(R - 2.2)) : V(SL + R - 2.4, 0, 0);
    room.entry = C.clone().add(land);
    room.exitP = C.clone().add(out);
    const beam = add(new THREE.CylinderGeometry(0.9, 1.5, 7, 12, 1, true), M.beam, out.x, 3.5, out.z);
    const pool = add(new THREE.CircleGeometry(1.5, 14).rotateX(-Math.PI / 2), M.beam, out.x, 0.03, out.z);
    room.beams.push(beam, pool);
    // a breakable cluster: crystals or glowing mushrooms; each one cut drops a green coin
    const cluster = (x, z, kind, n) => {
      for (let k = 0; k < n; k++) {
        const a = k * 2.4 + x, rr = 0.25 + (k % 3) * 0.32, px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr, meshes = [];
        if (kind === 'crystal') { const c = add(new THREE.OctahedronGeometry(0.22 + (k % 2) * 0.1, 0), M.crys, px, 0.4, pz); c.scale.y = 2.0 + (k % 3) * 0.4; c.rotation.set((k % 2 ? 1 : -1) * 0.3, k, (k % 3 - 1) * 0.25); meshes.push(c); }
        else { const s = 0.8 + (k % 3) * 0.25; meshes.push(add(new THREE.CylinderGeometry(0.05 * s, 0.07 * s, 0.3 * s, 5), M.stem, px, 0.15 * s, pz), add(new THREE.ConeGeometry(0.24 * s, 0.16 * s, 6), M.cap, px, 0.36 * s, pz)); }
        room.props.push({ kind, p: C.clone().add(V(px, 0.4, pz)), meshes, alive: true });
      }
    };
    if (!fountain) {
      // the pond in the middle, three times the old puddle: a ring of stones, five fish
      const PR = 4.3;
      room.puddle = C.clone();
      room.pondR = PR;
      add(tiledDisk(PR, PR * 2, 24), M.water, 0, 0.2, 0);   // (small triangles: the water doesn't swim either)
      const rim = this.tpl.Hole.clone();
      rim.scale.setScalar(PR);
      rim.position.set(C.x, Y + 0.01, C.z);
      g.add(rim);
      rim.updateMatrixWorld(true);
      { const bb = new THREE.Box3().setFromObject(rim), rr = Math.max(bb.max.x - C.x, C.x - bb.min.x, bb.max.z - C.z, C.z - bb.min.z), top = Math.max(0.2, Math.min(0.55, bb.max.y - Y)), n = Math.max(16, Math.round(rr * 4.2));
        for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; W.addCyl(C.x + Math.cos(a) * (rr - 0.32), C.z + Math.sin(a) * (rr - 0.32), 0.34, Y - 1, Y + top, { mat: 'rock', noCam: true }); }
        room.rimR = rr; }
      for (let k = 0; k < 5; k++) {
        const f = this.tpl.Fish.clone();
        f.scale.setScalar(1.8);
        g.add(f);
        let tail = null;
        f.traverse((o) => { if (o.name === 'Extra_FishTail') tail = o; });
        room.fish.push({ m: f, tail, a: k * 1.3, r: 0.9 + k * 0.62, sp: (0.55 + k * 0.12) * (k % 2 ? -1 : 1) });
      }
      // clusters along the walls, and a few stalagmites at the ends
      const side = R - 1.3;
      cluster(-SL * 0.6, side, 'crystal', 5); cluster(SL * 0.5, side - 0.2, 'mushroom', 4);
      cluster(-SL * 0.3, -side, 'mushroom', 5); cluster(SL * 0.7, -side + 0.2, 'crystal', 4);
      cluster(-SL - R + 1.6, side * 0.7, 'crystal', 3); cluster(SL + R - 1.8, -side * 0.6, 'mushroom', 3);
      for (const [x, z, hh] of [[-SL - 2.6, -side * 0.9, 1.8], [SL + 2.2, side * 0.9, 2.4], [-1.2, side + 0.3, 1.6], [2.0, -side - 0.3, 2.0]]) { add(new THREE.ConeGeometry(0.45, hh, 6), M.rock, x, hh / 2, z); W.addCyl(C.x + x, C.z + z, 0.4, Y - 1, Y + hh * 0.85, { mat: 'rock' }); }
      for (const [x, z] of [[-SL * 0.5, 0], [SL * 0.5, 0]]) {
        const glow = W.glow(0x5affd8, 3.5);
        glow.position.set(C.x + x, Y + 0.6, C.z + z * 0.8 + (x < 0 ? -2.5 : 2.5));
        glow.material.opacity = 0.32;
        g.add(glow);
      }
    } else {
      // twelve columns round the fountain, an arch between each pair, all standing in a shallow pool
      const CR = 6.2, NC = 12;
      const cols = [];
      add(new THREE.CircleGeometry(CR + 1.4, 32).rotateX(-Math.PI / 2), M.pool, 0, 0.15, 0);
      const rimG = new THREE.TorusGeometry(CR + 1.45, 0.16, 4, 40);
      rimG.rotateX(Math.PI / 2);
      add(rimG, M.tiles, 0, 0.12, 0);
      for (let k = 0; k < 28; k++) { const a = (k / 28) * Math.PI * 2; W.addCyl(C.x + Math.cos(a) * (CR + 1.45), C.z + Math.sin(a) * (CR + 1.45), 0.3, Y - 1, Y + 0.24, { noCam: true }); }
      room.poolR = CR + 1.4;
      for (let k = 0; k < NC; k++) {
        const a = (k / NC) * Math.PI * 2 + Math.PI / NC, x = Math.cos(a) * CR, z = Math.sin(a) * CR;
        const c = this.tpl.Column.clone();
        c.position.set(C.x + x, Y, C.z + z);
        g.add(c);
        W.addCyl(C.x + x, C.z + z, 0.45, Y - 1, Y + 4, { mat: 'masonry' });
        cols.push(V(x, 0, z));
      }
      for (let k = 0; k < NC; k++) {
        const p1 = cols[k], p2 = cols[(k + 1) % NC], d = p2.clone().sub(p1), m = p1.clone().add(p2).multiplyScalar(0.5);
        const arch = this.tpl.Arch.clone();
        arch.position.set(C.x + m.x, Y, C.z + m.z);
        arch.rotation.y = Math.atan2(-d.z, d.x);
        arch.scale.set(d.length() / 3, 1, 1);
        g.add(arch);
      }
      const fo = this.tpl.Fountain.clone();
      fo.position.copy(C);
      g.add(fo);
      W.addCyl(C.x, C.z, 1.8, Y - 1, Y + 0.24, { noCam: true });                       // the basin floor (its water at 0.48)
      for (let k = 0; k < 18; k++) { const a = (k / 18) * Math.PI * 2; W.addCyl(C.x + Math.cos(a) * 1.92, C.z + Math.sin(a) * 1.92, 0.22, Y - 1, Y + 0.52, { noCam: true }); }
      W.addCyl(C.x, C.z, 0.32, Y - 1, Y + 1.3, { noCam: true });                        // the column up the middle
      W.addCyl(C.x, C.z, 0.82, Y + 1.15, Y + 1.38, { noCam: true });                   // the top bowl (water at 1.63)
      for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; W.addCyl(C.x + Math.cos(a) * 0.9, C.z + Math.sin(a) * 0.9, 0.12, Y + 1.15, Y + 1.6, { noCam: true }); }
      room.basin = C.clone();
      room.spear = { p: V(C.x, Y + 1.95, C.z), y0: Y + 1.5, y1: Y + 2.4 };   // the golden spire on top (only an arrow may touch it)
      add(new THREE.CircleGeometry(1.85, 18).rotateX(-Math.PI / 2), M.water, 0, 0.48, 0);
      add(new THREE.CircleGeometry(0.8, 14).rotateX(-Math.PI / 2), M.water, 0, 1.63, 0);
      add(new THREE.CylinderGeometry(0.88, 1.2, 1.12, 14, 1, true), M.fall, 0, 1.06, 0);
      for (const [x, z, c] of [[0, 0, 0xff9ad8], [4, 3, 0x9fd8ff], [-4, -3, 0xff9ad8]]) {
        const gl = W.glow(c, 5);
        gl.position.set(C.x + x, Y + 2.2, C.z + z);
        gl.material.opacity = 0.3;
        g.add(gl);
      }
    }
    return room;
  }

  // a blow in the grotto: crystals and mushrooms in reach come apart (a green coin each), fish in reach are struck
  strike(pos, facing, reach) {
    const r = this.cur, out = [];
    if (!r) return out;
    if (r.door) return r.strike?.(pos, facing, reach) || out;
    const fx = Math.sin(facing), fz = Math.cos(facing);
    const inFront = (p, rr) => { const dx = p.x - pos.x, dz = p.z - pos.z, d = Math.hypot(dx, dz); return d < rr && (d < 0.4 || (dx * fx + dz * fz) / d > 0.1); };
    for (const pr of r.props) if (pr.alive && inFront(pr.p, reach + 0.3)) { pr.alive = false; for (const m of pr.meshes) m.visible = false; out.push({ kind: pr.kind, p: pr.p.clone() }); }
    for (const f of r.fish) if (!f.caught && inFront(f.m.position, reach + 0.6)) { f.caught = true; f.m.visible = false; out.push({ kind: 'fish', p: f.m.position.clone().add(V(0, 0.4, 0)) }); }
    const sp = r.spear;   // (the fountain's golden spire, if the blow can reach up to it)
    if (sp && pos.y + 2.3 > sp.y0 && pos.y + 0.2 < sp.y1 && inFront(sp.p, reach)) out.push({ kind: 'spear', p: sp.p.clone() });
    return out;
  }

  // an arrow in the grotto: fish it passes through
  arrowAt(p) {
    const r = this.cur;
    if (!r) return null;
    for (const f of r.fish) if (!f.caught && f.m.position.distanceTo(p) < 0.55) { f.caught = true; f.m.visible = false; return { kind: 'fish', p: f.m.position.clone().add(V(0, 0.4, 0)) }; }
    const sp = r.spear;   // (an arrow on the golden spire: it only rings)
    if (sp && Math.hypot(p.x - sp.p.x, p.z - sp.p.z) < 0.3 && p.y > sp.y0 && p.y < sp.y1) return { kind: 'ping', p: p.clone() };
    return null;
  }

  enter(i) {
    const r = this.rooms[i];
    for (const x of this.rooms) x.g.visible = x === r;
    for (const f of r.fish) f.caught = false, f.m.visible = true;
    r.reset?.();
    if (r.den != null && this.api?.solved?.(r.den)) r.presolve?.();
    for (const pr of r.props || []) if (!pr.alive) { pr.alive = true; for (const m of pr.meshes) m.visible = true; }
    this.cur = r;
    return r;
  }

  leave() { if (this.cur) { this.cur.g.visible = false; this.cur.clearFoes?.(); } this.cur = null; }

  // the hero is on a hole outdoors? (feet on the pit)
  holeAt(p) {
    for (const h of this.holes) if (h.den == null && !h.doorRoom && Math.hypot(p.x - h.p.x, p.z - h.p.z) < 0.72 && Math.abs(p.y - h.top) < 0.8) return h;
    return null;
  }

  update(dt, t, player) {
    for (const h of this.holes) if (h.glow) h.glow.material.opacity = 0.45 + Math.sin(t * 2) * 0.15;
    // a pink sparkle rises out of the fountain's hole when you're close
    for (const h of this.holes) if (h.fountain && !this.cur && Math.hypot(player.pos.x - h.p.x, player.pos.z - h.p.z) < 30 && Math.random() < dt * 4)
      this.fx.sprite(h.p.clone().add(V(rnd(-0.5, 0.5), 0.2 + h.top - h.p.y, rnd(-0.5, 0.5))), Math.random() < 0.5 ? 0xff9ad8 : 0xffffff, { v: V(0, 1.2, 0), life: 1.2, size: 0.18 });
    const r = this.cur;
    if (!r) return;
    r.tick?.(dt, t, player);
    for (const b of r.beams) b.material.uniforms.uOpacity.value = 0.18 + Math.sin(t * 1.7) * 0.05;
    if (Math.random() < dt * 5) {   // dust in the light
      const e = r.entry;
      this.fx.sprite(e.clone().add(V(rnd(-0.8, 0.8), rnd(0.3, 4), rnd(-0.8, 0.8))), 0xfff8e0, { v: V(rnd(-0.1, 0.1), -0.2, rnd(-0.1, 0.1)), life: 2, size: 0.07 });
    }
    for (const f of r.fish) {
      if (f.caught) continue;
      f.a += f.sp * dt;
      const x = r.puddle.x + Math.cos(f.a) * f.r, z = r.puddle.z + Math.sin(f.a) * f.r;
      f.m.position.set(x, GROTTO_Y + 0.1 + Math.sin(t * 3 + f.a) * 0.015, z);
      f.m.rotation.y = Math.atan2(-Math.sin(f.a) * Math.sign(f.sp), Math.cos(f.a) * Math.sign(f.sp));
      if (f.tail) f.tail.rotation.y = Math.sin(t * 9 + f.a * 3) * 0.55;
    }
    if (r.fountain && Math.random() < dt * 6) {   // drops off the bowl
      const a = Math.random() * 6.28;
      this.fx.sprite(r.C.clone().add(V(Math.cos(a) * 1.0, 1.4, Math.sin(a) * 1.0)), 0xd8f0ff, { v: V(Math.cos(a) * 0.4, -2, Math.sin(a) * 0.4), life: 0.45, size: 0.08 });
    }
  }
}
