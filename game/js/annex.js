// Land beyond the island's grid: Gharn's range past Mossgrove (fortress.js) and the race island off Frostreach
// (race.js). Each is a height field of its own (raw(x, z) sampled once on a grid, read back the way the island's is,
// so the ground and the mesh agree), drawn with the island's terrain materials, and hooked into World.terrain while
// it's on. `lift` moves the whole of it up or down (the fortress range rises out of the sea).
import * as THREE from 'three';

export const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Annex {
  // raw(x, z): the height; mat(x, z, h, slope): which terrain material (0 meadow, 1 forest, 2 sand, 3 snow, 4 rock,
  // 5 path, 6 beach, 7 tiles)
  constructor(world, { x0, z0, x1, z1, cell = 5, raw, mat, tint = [1, 1, 1] }) {
    Object.assign(this, { world, x0, z0, x1, z1, cell, raw, mat, tint });
    this.on = false;
    this.lift = 0;
    this.group = new THREE.Group();
    this.later = [];   // solids waiting for the land to finish rising
    this.built = false;
  }

  build() {
    if (this.built) return this;
    this.built = true;
    const { x0, z0, cell } = this, nx = Math.ceil((this.x1 - x0) / cell), nz = Math.ceil((this.z1 - z0) / cell);
    this.nx = nx; this.nz = nz;
    const W = nx + 1, H = (this.H = new Float32Array(W * (nz + 1)));
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) H[j * W + i] = this.raw(x0 + i * cell, z0 + j * cell);
    const pos = new Float32Array(W * (nz + 1) * 3), uv = new Float32Array(W * (nz + 1) * 2), col = new Float32Array(W * (nz + 1) * 3);
    const n = this.world.noise;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const v = j * W + i, x = x0 + i * cell, z = z0 + j * cell, h = H[v];
      pos.set([x, h, z], v * 3);
      uv.set([x / 2, z / 2], v * 2);
      const b = 0.86 + 0.14 * n.n2(x * 0.15, z * 0.15), under = sm(0.2, -6, h), wet = [0.45, 0.62, 0.8];
      col.set([0, 1, 2].map((c) => b * this.tint[c] * (1 + (wet[c] - 1) * under)), v * 3);
    }
    const lists = this.world.M.terrain.map(() => []);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
      const hs = [H[a], H[b], H[c], H[d]], hc = (hs[0] + hs[1] + hs[2] + hs[3]) / 4;
      if (Math.max(...hs) < -6) continue;   // (open sea: nothing to draw)
      const slope = (Math.max(...hs) - Math.min(...hs)) / cell;
      const m = hc < 0.7 ? 6 : this.mat(x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell, hc, slope);
      lists[m].push(a, c, b, b, c, d);
    }
    const index = [], geo = new THREE.BufferGeometry();
    lists.forEach((l, m) => { geo.addGroup(index.length, l.length, m); for (const x of l) index.push(x); });
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, this.world.M.terrain);
    mesh.frustumCulled = false;
    this.group.add(mesh);
    this.world.group.add(this.group);
    this.world.annexes.push(this);
    return this;
  }

  // the grid height, read back like the island's (two triangles a cell), plus the lift
  height(x, z) {
    const fx = (x - this.x0) / this.cell, fz = (z - this.z0) / this.cell;
    if (fx < 0 || fz < 0 || fx >= this.nx || fz >= this.nz) return -Infinity;
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, W = this.nx + 1, H = this.H;
    const ha = H[j * W + i], hb = H[j * W + i + 1], hc = H[(j + 1) * W + i], hd = H[(j + 1) * W + i + 1];
    const h = u + v <= 1 ? ha + (hb - ha) * u + (hc - ha) * v : hd + (hc - hd) * (1 - u) + (hb - hd) * (1 - v);
    return h < -6 ? -Infinity : h + this.lift;   // (sea: leave it to the island's)
  }

  setLift(y) { this.lift = y; this.group.position.y = y; }

  // solids now, or once it's up (rising: they'd sit in the wrong place)
  box(...a) { if (this.lift === 0 && this.on) return this.world.addBox(...a); this.later.push(['addBox', a]); return null; }
  cyl(...a) { if (this.lift === 0 && this.on) return this.world.addCyl(...a); this.later.push(['addCyl', a]); return null; }
  // solid to its own triangles, once it's standing (always last: the meshes must be where they'll stay)
  faces(meshes, extra) { this.later.push(['addMesh', [meshes, extra]]); }
  settle() { this.group.updateMatrixWorld(true); for (const [f, a] of this.later) this.world[f](...a); this.later = []; }

  // pines (or trees) scattered where where(x, z, h) says, n tries
  plant(key, n, where, rnd = Math.random) {
    const list = [];
    for (let k = 0; k < n; k++) {
      const x = this.x0 + rnd() * (this.x1 - this.x0), z = this.z0 + rnd() * (this.z1 - this.z0), h = this.height(x, z) - this.lift;
      if (!(h > 1.2) || !where(x, z, h)) continue;
      const sl = Math.abs(this.height(x + 1.5, z) - this.height(x - 1.5, z)) + Math.abs(this.height(x, z + 1.5) - this.height(x, z - 1.5));
      if (sl > 2.2) continue;
      list.push({ x, y: h - 0.05, z, ry: rnd() * Math.PI * 2, s: 0.8 + rnd() * 0.6 });
    }
    for (const a of this.world.addPlants(key, list, this.group, false)) this.later.push(['addCyl', a]);
    return list;
  }
}
