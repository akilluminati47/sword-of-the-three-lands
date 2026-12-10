// Collision against a model's own triangles. A solid (world.js) with a `tri` stands, walls and roofs exactly where its
// model is drawn, rather than where a cylinder or a box roughly is: you walk its slopes, bump its overhangs, and slide
// along its faces. Facing the faces only: a wall is solid from its front, so nothing is ever trapped or flung inside one.
import * as THREE from 'three';

export const WALK = 0.66;   // (a face this level or more is ground, about 49 degrees; anything steeper is a wall)
const CEIL = -0.85;         // (a face this far over is a ceiling; between the two, walls: a leaning one slides you out from under)
const HEAD = 1.08;          // (from the top of a step to the head: how high a leaning wall is felt)
const CELL = 2;             // (the model's triangles, bucketed every 2 m)

// every triangle of some models, where they stand now: nine numbers each. `skip(mesh)` leaves a part out
export function bakeTris(objs, skip = null) {
  const out = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (const o of Array.isArray(objs) ? objs : [objs]) {
    o.updateWorldMatrix(true, true);
    o.traverse((m) => {
      if (!m.isMesh || m.isSkinnedMesh || m.isInstancedMesh || skip?.(m)) return;
      bakeGeo(m.geometry, m.matrixWorld, out, a, b, c);
    });
  }
  return out;
}

// one geometry's triangles under a matrix (a mirrored one keeps its faces facing out)
export function bakeGeo(geo, mat, out = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()) {
  const P = geo.attributes.position, I = geo.index, n = I ? I.count : P.count, flip = mat.determinant() < 0;
  for (let i = 0; i + 2 < n; i += 3) {
    a.fromBufferAttribute(P, I ? I.getX(i) : i).applyMatrix4(mat);
    b.fromBufferAttribute(P, I ? I.getX(i + 1) : i + 1).applyMatrix4(mat);
    c.fromBufferAttribute(P, I ? I.getX(i + 2) : i + 2).applyMatrix4(mat);
    const p = flip ? c : b, q = flip ? b : c;
    out.push(a.x, a.y, a.z, p.x, p.y, p.z, q.x, q.y, q.z);
  }
  return out;
}

export class TriMesh {
  constructor(v) {
    this.tris = [];
    this.cells = new Map();
    this.x0 = this.y0 = this.z0 = Infinity; this.x1 = this.y1 = this.z1 = -Infinity;
    for (let i = 0; i < v.length; i += 9) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = v.slice(i, i + 9);
      const ux = bx - ax, uy = by - ay, uz = bz - az, wx = cx - ax, wy = cy - ay, wz = cz - az;
      let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      const l = Math.hypot(nx, ny, nz);
      if (!(l > 1e-6)) continue;   // (a sliver)
      nx /= l; ny /= l; nz /= l;
      const t = { ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz,
        x0: Math.min(ax, bx, cx), x1: Math.max(ax, bx, cx), y0: Math.min(ay, by, cy), y1: Math.max(ay, by, cy), z0: Math.min(az, bz, cz), z1: Math.max(az, bz, cz) };
      this.tris.push(t);
      this.x0 = Math.min(this.x0, t.x0); this.x1 = Math.max(this.x1, t.x1);
      this.y0 = Math.min(this.y0, t.y0); this.y1 = Math.max(this.y1, t.y1);
      this.z0 = Math.min(this.z0, t.z0); this.z1 = Math.max(this.z1, t.z1);
      for (let gx = Math.floor(t.x0 / CELL); gx <= Math.floor(t.x1 / CELL); gx++) for (let gz = Math.floor(t.z0 / CELL); gz <= Math.floor(t.z1 / CELL); gz++) {
        const k = gx * 65536 + gz;
        let L = this.cells.get(k);
        if (!L) this.cells.set(k, L = []);
        L.push(t);
      }
    }
  }

  at(x, z) { return this.cells.get(Math.floor(x / CELL) * 65536 + Math.floor(z / CELL)); }

  // the face's height over (x, z), or null off its edges
  static over(t, x, z) {
    if (Math.abs(t.ny) < 0.02 || x < t.x0 - 1e-3 || x > t.x1 + 1e-3 || z < t.z0 - 1e-3 || z > t.z1 + 1e-3) return null;
    const d1 = (t.bx - t.ax) * (z - t.az) - (t.bz - t.az) * (x - t.ax);
    const d2 = (t.cx - t.bx) * (z - t.bz) - (t.cz - t.bz) * (x - t.bx);
    const d3 = (t.ax - t.cx) * (z - t.cz) - (t.az - t.cz) * (x - t.cx);
    const e = 1e-3;   // (a seam between two faces is never a hole)
    if ((d1 < -e || d2 < -e || d3 < -e) && (d1 > e || d2 > e || d3 > e)) return null;
    return t.ay - (t.nx * (x - t.ax) + t.nz * (z - t.az)) / t.ny;
  }

  // the highest ground here no higher than maxY: { y, t } or null
  floor(x, z, maxY = Infinity) {
    const L = this.at(x, z);
    let y = -Infinity, hit = null;
    if (L) for (const t of L) {
      if (t.ny < WALK || t.y0 > maxY || t.y1 <= y) continue;
      const h = TriMesh.over(t, x, z);
      if (h !== null && h <= maxY && h > y) { y = h; hit = t; }
    }
    return hit ? { y, t: hit } : null;
  }

  // the lowest ceiling here at or over minY (Infinity if none)
  ceil(x, z, minY) {
    const L = this.at(x, z);
    let y = Infinity;
    if (L) for (const t of L) {
      if (t.ny > CEIL || t.y1 < minY || t.y0 >= y) continue;
      const h = TriMesh.over(t, x, z);
      if (h !== null && h >= minY && h < y) y = h;
    }
    return y;
  }

  // is the point in the model's stone? (the first face straight up from it faces up: coming out of it)
  has(x, y, z) {
    if (y < this.y0 || y > this.y1) return false;
    const L = this.at(x, z);
    let best = Infinity, up = false;
    if (L) for (const t of L) {
      if (t.y1 < y) continue;
      const h = TriMesh.over(t, x, z);
      if (h !== null && h >= y && h < best) { best = h; up = t.ny > 0; }
    }
    return up;
  }

  // a body standing at p (a circle `rad` wide, from y0 to y1): out of the walls it's in. True if it moved
  push(p, rad, y0, y1) {
    let moved = false;
    for (let pass = 0; pass < 2; pass++) {   // (twice: out of one face and into the next, in a corner)
      let hit = false;
      for (let gx = Math.floor((p.x - rad) / CELL), gx1 = Math.floor((p.x + rad) / CELL); gx <= gx1; gx++) for (let gz = Math.floor((p.z - rad) / CELL), gz1 = Math.floor((p.z + rad) / CELL); gz <= gz1; gz++) {
        const L = this.cells.get(gx * 65536 + gz);
        if (L) for (const t of L) {
          if (t.ny >= WALK || t.ny < CEIL || t.y1 <= y0) continue;
          const top = t.ny < -0.05 ? Math.max(y1, y0 + HEAD) : y1;
          if (t.y0 >= top) continue;
          if (p.x < t.x0 - rad || p.x > t.x1 + rad || p.z < t.z0 - rad || p.z > t.z1 + rad) continue;
          if (shove(t, p, rad, y0, top)) hit = moved = true;
        }
      }
      if (!hit) break;
    }
    return moved;
  }

  // the first face a -> b runs into, as a fraction (1: none). `dx..` is b - a; only within one step's cell
  static cross(t, ax, ay, az, dx, dy, dz) {
    const dn = dx * t.nx + dy * t.ny + dz * t.nz;
    if (dn > -1e-9) return 1;   // (from behind: out of it, not into it)
    const u = ((t.ax - ax) * t.nx + (t.ay - ay) * t.ny + (t.az - az) * t.nz) / dn;
    if (u < 0 || u >= 1) return 1;
    const x = ax + dx * u, y = ay + dy * u, z = az + dz * u;
    const side = (x0, y0, z0, x1, y1, z1) => ((y1 - y0) * (z - z0) - (z1 - z0) * (y - y0)) * t.nx + ((z1 - z0) * (x - x0) - (x1 - x0) * (z - z0)) * t.ny + ((x1 - x0) * (y - y0) - (y1 - y0) * (x - x0)) * t.nz;
    const e = -1e-4;
    return side(t.ax, t.ay, t.az, t.bx, t.by, t.bz) >= e && side(t.bx, t.by, t.bz, t.cx, t.cy, t.cz) >= e && side(t.cx, t.cy, t.cz, t.ax, t.ay, t.az) >= e ? u : 1;
  }
  seg(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    let best = 1;
    for (let gx = Math.floor(Math.min(a.x, b.x) / CELL), gx1 = Math.floor(Math.max(a.x, b.x) / CELL); gx <= gx1; gx++) for (let gz = Math.floor(Math.min(a.z, b.z) / CELL), gz1 = Math.floor(Math.max(a.z, b.z) / CELL); gz <= gz1; gz++) {
      const L = this.cells.get(gx * 65536 + gz);
      if (L) for (const t of L) { const u = TriMesh.cross(t, a.x, a.y, a.z, dx, dy, dz); if (u < best) best = u; }
    }
    return best;
  }
}

// p out of one wall: the part of the face beside the body (clipped to its height), seen from above
const PX = new Float64Array(8), PZ = new Float64Array(8);
function shove(t, p, rad, y0, y1) {
  const hl = Math.hypot(t.nx, t.nz);
  if (hl < 0.05) return false;
  // the face, cut at y0 and y1
  const clip = (src, keep, yc) => {
    const out = [];
    for (let i = 0; i < src.length; i++) {
      const a = src[i], b = src[(i + 1) % src.length], ka = keep(a[1]), kb = keep(b[1]);
      if (ka) out.push(a);
      if (ka !== kb) { const u = (yc - a[1]) / (b[1] - a[1]); out.push([a[0] + (b[0] - a[0]) * u, yc, a[2] + (b[2] - a[2]) * u]); }
    }
    return out;
  };
  let poly = [[t.ax, t.ay, t.az], [t.bx, t.by, t.bz], [t.cx, t.cy, t.cz]];
  if (t.y0 < y0) poly = clip(poly, (y) => y >= y0, y0);
  if (poly.length && t.y1 > y1) poly = clip(poly, (y) => y <= y1, y1);
  let n = poly.length;
  if (n < 2) return false;
  for (let i = 0; i < n && i < 8; i++) { PX[i] = poly[i][0]; PZ[i] = poly[i][2]; }
  n = Math.min(n, 8);
  const hx = t.nx / hl, hz = t.nz / hl;
  // its nearest point to the body, from above; and whether the body's middle is right over it (a leaning wall)
  let bd = Infinity, qx = 0, qz = 0, pos = false, neg = false;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ex = PX[j] - PX[i], ez = PZ[j] - PZ[i], l2 = ex * ex + ez * ez;
    const u = l2 > 1e-12 ? Math.max(0, Math.min(1, ((p.x - PX[i]) * ex + (p.z - PZ[i]) * ez) / l2)) : 0;
    const x = PX[i] + ex * u, z = PZ[i] + ez * u, d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < bd) { bd = d; qx = x; qz = z; }
    const cr = ex * (p.z - PZ[i]) - ez * (p.x - PX[i]);
    if (cr > 1e-6) pos = true; else if (cr < -1e-6) neg = true;
  }
  if (n > 2 && pos !== neg && area(n) > 1e-4) {   // over the leaning face: out along its slope, past its foot
    let far = -Infinity;
    for (let i = 0; i < n; i++) far = Math.max(far, PX[i] * hx + PZ[i] * hz);
    const out = Math.min(0.3, far - (p.x * hx + p.z * hz) + rad);
    if (out <= 0) return false;
    p.x += hx * out; p.z += hz * out;
    return true;
  }
  const d = Math.sqrt(bd);
  if (d >= rad) return false;
  const dx = p.x - qx, dz = p.z - qz;
  if (dx * hx + dz * hz < -0.02) return false;   // (behind it: that's the model's inside, and no wall from there)
  if (d < 1e-4) { p.x += hx * rad; p.z += hz * rad; }
  else { p.x += dx / d * (rad - d); p.z += dz / d * (rad - d); }
  return true;
}
function area(n) {
  let a = 0;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; a += PX[i] * PZ[j] - PX[j] * PZ[i]; }
  return Math.abs(a) / 2;
}
