// The bugs' castle: rips up out of the ground after the boss falls.
// Walls you can walk on (stairs up the front), corner towers, gatehouse, keep and a glowing spire.
import * as THREE from 'three';
import { ps1Mat, tiledCyl } from './ps1.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// a box gridded about a tile apart, its UVs laid in the castle's own frame from where the box sits (x, y, z): courses
// level and carried box to box, no one picture stretched across a big face (the fortress's fix, here too)
function tBox(w, h, d, x, y, z, tile = 2.4) {
  const n = (s) => Math.max(1, Math.round(s / tile));
  const g = new THREE.BoxGeometry(w, h, d, n(w), n(h), n(d)), uv = g.attributes.uv, P = g.attributes.position, N = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const px = x + P.getX(i), py = y + P.getY(i), pz = z + P.getZ(i);
    if (Math.abs(N.getY(i)) > 0.5) uv.setXY(i, px / tile, pz / tile);
    else if (Math.abs(N.getX(i)) > 0.5) uv.setXY(i, pz / tile, py / tile);
    else uv.setXY(i, px / tile, py / tile);
  }
  return g;
}

export class Castle {
  constructor(scene, world, fx, T) {
    Object.assign(this, { scene, world, fx });
    // opposite the start, between the hub and the coast
    const cs = world.castleSpot, a = cs ? cs.a : -Math.PI / 2 + (world.R() - 0.5) * 0.6, r = cs ? cs.r : 92;
    this.c = V(Math.cos(a) * r, 0, Math.sin(a) * r);
    let lo = 1e9;
    for (let i = 0; i < 16; i++) { const b = (i / 16) * Math.PI * 2; lo = Math.min(lo, world.terrain(this.c.x + Math.cos(b) * 18, this.c.z + Math.sin(b) * 18)); }
    this.base = Math.max(1.5, lo) - 0.5;
    this.yaw = Math.atan2(-this.c.x, -this.c.z);   // gate faces the hub
    this.group = new THREE.Group();
    this.group.position.set(this.c.x, this.base - 45, this.c.z);
    this.group.rotation.y = this.yaw;
    this.group.visible = false;
    scene.add(this.group);
    this.progress = 0;
    this.solidsAdded = false;
    const stone = ps1Mat({ map: T.stone, color: 0x6a5c78 }), dark = ps1Mat({ color: 0x0c0810 });
    const roof = ps1Mat({ map: T.roof, color: 0x8a50a0 }), glow = ps1Mat({ color: 0xffa040, emissive: true });
    const orb = ps1Mat({ color: 0xd070ff, emissive: true }), banner = ps1Mat({ color: 0x8a1428, side: THREE.DoubleSide });
    this.parts = [];
    const add = (geo, mat, x, y, z, solid) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      this.group.add(m);
      if (solid) this.parts.push({ ...solid, x, z });
      return m;
    };
    const H = 18, WALL = 9, TH = 2;
    // curtain walls (walkable tops) with crenellations
    for (const [x, z, w, d] of [[0, H, 2 * H + TH, TH], [0, -H, 2 * H + TH, TH], [H, 0, TH, 2 * H], [-H, 0, TH, 2 * H]]) {
      add(tBox(w, WALL, d, x, WALL / 2, z), stone, x, WALL / 2, z, { k: 'box', hx: w / 2, hz: d / 2, top: WALL });
      const n = Math.floor(Math.max(w, d) / 2.2);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n - 0.5;
        const cx = w > d ? x + t * w : x + (x > 0 ? 0.6 : -0.6), cz = w > d ? z + (z > 0 ? 0.6 : -0.6) : z + t * d;
        add(tBox(0.9, 1.0, 0.9, cx, WALL + 0.5, cz), stone, cx, WALL + 0.5, cz);
      }
    }
    // corner towers
    for (const [x, z] of [[H, H], [-H, H], [H, -H], [-H, -H]]) {
      add(tiledCyl(4, 4.4, 15, 12, 2.4), stone, x, 7.5, z, { k: 'cyl', r: 4.2, top: 15 });
      add(new THREE.ConeGeometry(4.8, 6, 8), roof, x, 18, z);
      for (let i = 0; i < 3; i++) { const b = i * 2.1; add(new THREE.BoxGeometry(0.6, 1.2, 0.2), glow, x + Math.sin(b) * 4.05, 10 + i, z + Math.cos(b) * 4.05).rotation.y = b; }
    }
    // gatehouse on the hub side (+Z local), portcullis and banners
    add(tBox(9, 12, 4, 0, 6, H), stone, 0, 6, H, { k: 'box', hx: 4.5, hz: 2, top: 12 });
    add(new THREE.BoxGeometry(4, 6, 0.4), dark, 0, 3, H + 2.05);
    // portcullis: rises when Gharn rides out
    this.portcullis = new THREE.Group();
    this.portcullis.position.set(0, 0, H + 2.3);
    this.group.add(this.portcullis);
    for (let i = -3; i <= 3; i++) { const bar = new THREE.Mesh(new THREE.BoxGeometry(0.15, 6, 0.15), stone); bar.position.set(i * 0.55, 3, 0); this.portcullis.add(bar); }
    for (const y of [1.2, 3, 4.8]) { const bar = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.15, 0.15), stone); bar.position.set(0, y, 0); this.portcullis.add(bar); }
    for (const s of [-1, 1]) add(new THREE.PlaneGeometry(1.6, 4), banner, s * 3.4, 8, H + 2.05);
    // stairs up the front wall (left of the gate)
    for (let i = 0; i < 12; i++) {
      const h = 0.75 * (i + 1), x = -16 + i * 0.9, z = H + TH / 2 + 0.8;
      add(tBox(0.9, h, 1.6, x, h / 2, z), stone, x, h / 2, z, { k: 'box', hx: 0.45, hz: 0.8, top: h });
    }
    // keep and spire
    add(tBox(14, 20, 14, 0, 10, -2), stone, 0, 10, -2, { k: 'box', hx: 7, hz: 7, top: 20 });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) {
      const s = i % 2 ? 1 : -1, along = (j / 4 - 0.5) * 12;
      add(tBox(1, 1.2, 1, i < 2 ? along : s * 6.6, 20.6, i < 2 ? -2 + s * 6.6 : -2 + along), stone, i < 2 ? along : s * 6.6, 20.6, i < 2 ? -2 + s * 6.6 : -2 + along);
    }
    add(tiledCyl(3, 3.4, 14, 10, 2.4), stone, 0, 27, -2);
    add(new THREE.ConeGeometry(3.8, 9, 8), roof, 0, 38.5, -2);
    this.orb = add(new THREE.IcosahedronGeometry(1.2, 0), orb, 0, 44, -2);
    for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(0.7, 1.4, 0.2), glow, Math.sin(i) * 7.05, 8 + (i % 3) * 4, -2 + Math.cos(i) * 7.05).rotation.y = i;
    // rock skirt hiding the seam
    for (let i = 0; i < 14; i++) {
      const b = (i / 14) * Math.PI * 2, rr = 22 + Math.random() * 3;
      const rock = add(new THREE.DodecahedronGeometry(3 + Math.random() * 2.5, 0), ps1Mat({ map: T.rock, color: 0x6a6070 }), Math.cos(b) * rr, -0.5, Math.sin(b) * rr);
      rock.scale.y = 0.6;
    }
    this.rift = new THREE.Group();   // (no ground ring: it never lay flat on the hills)
    this.beacon = this.orb;
  }

  get top() { return V(this.c.x, this.base + 44, this.c.z); }

  // world point at castle-local (x, z): +z is out of the gate toward the hub
  at(lx, lz) {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const x = this.c.x + lx * c + lz * s, z = this.c.z - lx * s + lz * c;
    return V(x, this.world.terrain(x, z), z);
  }

  get fwd() { return V(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }

  openGate() { this.gateOpening = true; }

  // Gharn falls: the keep sinks back into the rift and the rift closes
  sink() {
    this.sinking = true;
    this.sinkT = 0;
    this.world.rift = null;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    for (const list of this.world.grid.values()) for (const so of list) {
      if (Math.hypot(so.x - this.c.x, so.z - this.c.z) < 30 && so.y1 > this.base + 2 && !so.im && !so.tri) so.off = true;   // (the castle's own; never the trees and stumps about it)
    }
  }

  start() {
    this.group.visible = true;
    this.rising = true;
    this.progress = 0;
  }

  update(dt, t) {
    if (this.orb) { this.orb.rotation.y += dt; this.orb.scale.setScalar(1 + Math.sin(t * 3) * 0.12); }
    if (this.gateOpening && this.portcullis.position.y < 5.6) this.portcullis.position.y = Math.min(5.6, this.portcullis.position.y + dt * 2.2);
    if (this.sinking) {
      this.sinkT += dt;
      const k = Math.min(1, this.sinkT / 14), ease = k * k * (3 - 2 * k);
      this.group.position.y = this.base - 48 * ease;
      this.fx.shake = Math.max(this.fx.shake, 0.4 * (1 - k));
      this.rift.scale.setScalar(Math.max(0.01, 1 - ease));
      if (Math.random() < dt * 20 * (1 - k)) { const b = Math.random() * Math.PI * 2, rr = 18 + Math.random() * 10; this.fx.dust(V(this.c.x + Math.cos(b) * rr, this.base, this.c.z + Math.sin(b) * rr), 3, 0x4a3a40); }
      if (k >= 1) { this.sinking = false; this.group.visible = false; this.rift.visible = false; }
    }
    if (!this.rising) return;
    this.progress = Math.min(1, this.progress + dt / 11);
    const p = this.progress, ease = 1 - (1 - p) ** 3;
    this.group.position.y = this.base - 45 * (1 - ease);
    this.fx.shake = Math.max(this.fx.shake, 0.5 * (1 - p) + 0.15);
    if (Math.random() < dt * 30 * (1 - p * 0.7)) {
      const b = Math.random() * Math.PI * 2, rr = 18 + Math.random() * 12;
      const at = V(this.c.x + Math.cos(b) * rr, this.base, this.c.z + Math.sin(b) * rr);
      this.fx.dust(at, 3, 0x4a3a40);
      if (Math.random() < 0.3) this.fx.shatter(at.add(V(0, 1, 0)), [0x5a5060, 0x3a3040, 0x8a7a70], 6, 8);
    }
    if (p >= 1) {
      this.rising = false;
      this.addSolids();
    }
  }

  addSolids() {
    if (this.solidsAdded) return;
    this.solidsAdded = true;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    for (const q of this.parts) {
      const wx = this.c.x + q.x * c + q.z * s, wz = this.c.z - q.x * s + q.z * c;
      if (q.k === 'cyl') this.world.addCyl(wx, wz, q.r, this.base - 2, this.base + q.top);
      else this.world.addBox(wx, wz, q.hx, q.hz, this.yaw, this.base - 2, this.base + q.top);
    }
  }
}
