// The Gale Mother's four: Barkback, Dunemaw and Frosthorn as they were the day they hatched, and the one that hadn't.
// Round and fluffy, all of them, with a bit of what they'll grow into: moss has his tusks, sand his fin, ice her horns,
// and gold has proper wings (and the top of its own egg, still on its head). The flock is here for the whole game:
// Elder Bram's telling (nestfilm.js), the hatching, the homecoming, and after it, when the three keep to the nest and
// the gold one spends its days in Hollowmere with Kip.
import * as THREE from 'three';
import { ps1Mat } from './ps1.js';
import { KIT } from './wardens.js';

const { part, grp, ico, cone, cyl, skin, feathers, rgb, blend, textures } = KIT;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-dt * k));
const wrap = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
export const CHICKS = ['moss', 'sand', 'ice', 'gold'];
const COL = { moss: [0x8ab85e, 0xd4e0a0], sand: [0xe0b068, 0xfbe8bc], ice: [0xa4d4f4, 0xf4fbff], gold: [0xffc830, 0xfff0b0] };

// the top of an eggshell, zigzag all round, worn as a hat
function shellCap(mat) {
  const n = 12, P = [], I = [], rows = 4;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= rows; j++) {
    const a = i / n * Math.PI * 2, low = j === 0 ? (i % 2 ? 0.05 : -0.03) : 0, u = j / rows * Math.PI / 2, r = 0.27 * Math.cos(u);
    P.push(Math.sin(a) * r, 0.25 * Math.sin(u) + low, Math.cos(a) * r);
    if (i < n && j < rows) { const k = i * (rows + 1) + j, m = k + rows + 1; I.push(k, m, k + 1, m, m + 1, k + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(P.map((v, q) => v * 3).filter((v, q) => q % 3 < 2), 2)); g.setIndex(I); g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}

class Chick {
  constructor(scene, kind) {
    this.kind = kind; this.pos = V(0, -500, 0); this.yaw = 0; this.hop = 0; this.ph = Math.random() * 6; this.peepT = 0; this.sc = 1; this.y = 0; this.sleep = 0; this.lookX = 0;
    const X = textures(), [c0, c1] = COL[kind].map(rgb), gold = kind === 'gold';
    const fluff = ps1Mat({ map: X.plume, vertexColors: true, affine: 0.4 }), dark = ps1Mat({ color: 0x14100c }), white = ps1Mat({ color: 0xffffff, emissive: true }), beak = ps1Mat({ color: 0xf0902c }), bone = ps1Mat({ color: 0xf2e8c8 });
    const r = this.root = new THREE.Group(); r.visible = false; scene.add(r);
    const b = this.body = grp(r);
    const coat = (k, u) => blend([c1, c1, c0, c0], (u + 0.9) / 1.5);
    // a ball of a body, a ball of a head
    part(b, skin([[0.3, -0.3, 0.05, 0.05], [0.31, -0.25, 0.17, 0.15], [0.32, -0.12, 0.28, 0.26], [0.31, 0.03, 0.31, 0.29], [0.31, 0.16, 0.26, 0.25], [0.32, 0.26, 0.15, 0.15], [0.33, 0.3, 0.03, 0.03]], coat, 10, 4), fluff);
    const h = this.head = grp(b, 0, 0.62, 0.12);
    part(h, skin([[0, -0.25, 0.04, 0.04], [0.01, -0.2, 0.15, 0.14], [0.02, -0.08, 0.24, 0.22], [0.02, 0.06, 0.25, 0.23], [0, 0.17, 0.19, 0.18], [-0.01, 0.24, 0.1, 0.1], [-0.01, 0.26, 0.02, 0.02]], coat, 10, 4), fluff);
    for (const s of [-1, 1]) { const e = grp(h, s * 0.145, 0.06, 0.155); e.rotation.y = s * 0.55; part(e, ico(0.072, 1), dark, 0, 0, 0, 1, 1.15, 0.6); part(e, ico(0.022, 0), white, -s * 0.012, 0.03, 0.045); part(e, ico(0.011, 0), white, s * 0.02, -0.02, 0.045); }
    const bk = part(h, cone(0.07, 0.13, 5), beak, 0, -0.03, 0.29); bk.rotation.x = Math.PI / 2; bk.scale.set(1.15, 1, 0.75);
    this.jaw = grp(h, 0, -0.06, 0.22); const jw = part(this.jaw, cone(0.055, 0.09, 5), beak, 0, -0.012, 0.045); jw.rotation.x = Math.PI / 2; jw.scale.set(1.1, 1, 0.5);
    // wings too small to be any use (gold's are nearly some use)
    this.wings = [-1, 1].map((s) => {
      const w = grp(b, s * 0.27, 0.4, 0.02), f = feathers(), n = gold ? 4 : 3;
      for (let i = 0; i < n; i++) f.add((gold ? 0.36 : 0.22) - i * 0.03, 0.15, gold ? [c0, [0.54, 0.69, 0.42], [0.7, 0.89, 1]] : [c0, c0, c1], [s * (0.03 + i * 0.05), 0, 0.02], -s * (0.5 + i * 0.28), s * 0.1, -0.3);
      part(w, f.geo(), fluff); w.rotation.order = 'YXZ';
      return { w, s };
    });
    for (const s of [-1, 1]) { part(b, cyl(0.03, 0.03, 0.12, 5), beak, s * 0.12, 0.07, 0.02); for (const a of [-0.5, 0, 0.5]) { const t = part(b, cone(0.026, 0.13, 4), beak, s * 0.12 + Math.sin(a) * 0.06, 0.025, 0.06 + Math.cos(a) * 0.04); t.rotation.set(Math.PI / 2, 0, -a); } }
    const tl = feathers(); for (const i of [-1, 0, 1]) tl.add(0.2, 0.12, [c0, c0, c1], [i * 0.04, 0.36, -0.24], -i * 0.4, 0, 0.5); part(b, tl.geo(), fluff);
    // a tuft, and what they'll grow into
    const tuft = (x, z, hh, rx, rz, m) => { const t = part(h, cone(0.035, hh, 4), m, x, 0.24 + hh * 0.35, z); t.rotation.set(rx, 0, rz); };
    if (kind === 'moss') {
      for (const s of [-1, 1]) { const t = part(h, cone(0.028, 0.15, 5), bone, s * 0.11, 0.0, 0.26); t.rotation.set(0.35, 0, -s * 0.35); const ear = part(h, cone(0.075, 0.15, 4), ps1Mat({ color: COL.moss[0] }), s * 0.19, 0.2, -0.02); ear.rotation.set(-0.2, 0, -s * 0.8); }
      const leaf = ps1Mat({ color: 0x6ce04a }); tuft(-0.03, 0, 0.16, 0, 0.5, leaf); tuft(0.04, 0, 0.13, 0, -0.6, leaf);
    } else if (kind === 'sand') {
      const fin = ps1Mat({ color: 0xb87a38 });
      for (let i = 0; i < 3; i++) { const t = part(b, cone(0.07 - i * 0.012, 0.2 - i * 0.03, 4), fin, 0, 0.6 - i * 0.07, -0.14 - i * 0.1); t.rotation.x = -0.5 - i * 0.25; t.scale.x = 0.5; }
      const top = part(h, cone(0.075, 0.26, 4), fin, 0, 0.28, -0.04); top.rotation.x = -0.4; top.scale.x = 0.5;
      for (const s of [-1, 1]) { const t = part(h, cone(0.016, 0.2, 3), fin, s * 0.15, -0.05, 0.24); t.rotation.set(0.5, 0, -s * 1.9); }
    } else if (kind === 'ice') {
      for (const s of [-1, 1]) { const t = part(h, cone(0.042, 0.22, 5), bone, s * 0.15, 0.24, -0.03); t.rotation.set(-0.15, 0, -s * 0.75); }
      for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, t = part(b, cone(0.06, 0.16, 4), ps1Mat({ color: COL.ice[1] }), Math.sin(a) * 0.21, 0.5, 0.06 + Math.cos(a) * 0.2); t.rotation.set(Math.cos(a) * 2.1, 0, -Math.sin(a) * 2.1); }   // (a ruff)
      tuft(0, 0.02, 0.12, 0.2, 0, ps1Mat({ color: 0xffffff }));
    } else {
      const ft = ps1Mat({ color: 0xffe878 }); for (const [x, a] of [[-0.06, 0.5], [0, 0], [0.06, -0.5]]) tuft(x, -0.1, 0.18, -0.7, a, ft);
      this.hat = shellCap(ps1Mat({ color: 0xfff2c0, side: THREE.DoubleSide })); this.hat.position.set(0, 0.13, 0.0); this.hat.rotation.set(-0.12, 0, 0.16); h.add(this.hat);
    }
  }

  at(p, yaw) { this.pos.copy(p); if (yaw !== undefined) this.yaw = yaw; this.root.visible = true; return this; }
  hide() { this.root.visible = false; }
  peep(sfx, o = {}) { if (!this.root.visible) return; this.peepT = 0.35; const r = { moss: 1.9, sand: 1.7, ice: 2.15, gold: 2.4 }[this.kind]; sfx?.('pluck', { rate: r, vol: 0.5, at: this.pos, ref: 8, ...o }); sfx?.('blip', { rate: r * 1.1, vol: 0.5, at: this.pos, ref: 8, ...o }); }
  // hop toward a point at a run of `sp` m/s; true when it's there
  to(p, sp, dt, near = 0.15) {
    const dx = p.x - this.pos.x, dz = p.z - this.pos.z, d = Math.hypot(dx, dz);
    if (d < near) { this.hop = damp(this.hop, 0, 8, dt); return true; }
    const s = Math.min(d, sp * dt); this.pos.x += dx / d * s; this.pos.z += dz / d * s;
    this.yaw += wrap(Math.atan2(dx, dz) - this.yaw) * (1 - Math.exp(-dt * 12)); this.hop = damp(this.hop, 1, 10, dt);
    return false;
  }
  face(p, dt, k = 8) { this.yaw += wrap(Math.atan2(p.x - this.pos.x, p.z - this.pos.z) - this.yaw) * (1 - Math.exp(-dt * k)); }

  // how it looks: bouncing as it goes, the wings buzzing, the beak going when it peeps
  show(dt, t) {
    if (!this.root.visible) return;
    this.ph += dt * (6 + this.hop * 8);
    this.peepT = Math.max(0, this.peepT - dt);
    const up = Math.abs(Math.sin(this.ph)) * this.hop, br = Math.sin(t * 3 + this.ph * 0.01) * 0.02, q = 1 - up * 0.0 + (1 - up) * this.hop * -0.1 + br;
    this.root.position.set(this.pos.x, this.pos.y + this.y + up * 0.2, this.pos.z); this.root.rotation.y = this.yaw;
    this.root.scale.setScalar(this.sc);
    this.body.scale.set(1 / Math.sqrt(q), q, 1 / Math.sqrt(q)); this.body.position.y = this.sleep * -0.06;
    const p = this.peepT > 0 ? 1 : 0;
    this.head.rotation.set(this.lookX + (p ? -0.35 : 0) + this.sleep * 0.5 + Math.sin(t * 1.3 + this.ph * 0.02) * 0.05, Math.sin(t * 0.9 + this.sc * 3) * 0.25 * (1 - this.hop), Math.sin(t * 1.7) * 0.06);
    this.jaw.rotation.x = p ? 0.5 + Math.sin(t * 50) * 0.2 : 0;
    for (const { w, s } of this.wings) w.rotation.set(0, 0, s * (0.35 + (this.hop > 0.2 || p ? Math.sin(t * 34) * 0.7 : Math.sin(t * 2) * 0.05)));
  }
}

export class Flock {
  constructor(scene) { this.list = CHICKS.map((k) => new Chick(scene, k)); this.by = Object.fromEntries(CHICKS.map((k, i) => [k, this.list[i]])); }
  hide() { for (const c of this.list) { c.hide(); c.sc = 1; c.y = 0; c.sleep = 0; c.lookX = 0; c.hop = 0; } }
  show(dt, t) { for (const c of this.list) c.show(dt, t); }
  // where they are, for the party's other games (and theirs, put where HERO 1's are)
  out() { return this.list.map((c) => (c.root.visible ? [c.pos.x, c.pos.y + c.y, c.pos.z, c.yaw, c.hop, c.peepT > 0 ? 1 : 0, c.sc].map((v) => Math.round(v * 100) / 100) : 0)); }
  put(m, sfx) { this.list.forEach((c, i) => { const x = m?.[i]; if (!Array.isArray(x) || !x.every(Number.isFinite)) { c.hide(); return; } if (!c.root.visible || c.pos.distanceTo(V(x[0], x[1], x[2])) > 3) c.pos.set(x[0], x[1], x[2]); else c.pos.lerp(V(x[0], x[1], x[2]), 0.5); c.y = 0; c.yaw = x[3]; c.hop = x[4]; c.sc = x[6]; if (x[5] && c.peepT <= 0) c.peep(sfx); c.root.visible = true; }); }
}
