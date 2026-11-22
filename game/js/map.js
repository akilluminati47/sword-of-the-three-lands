// Wren's map of the three lands. The island is drawn once from the terrain into a small pixel picture; the parts you
// have walked near show in colour, the rest stays a parchment blur. The corner minimap is north up with the hero's
// arrow; SELECT / M opens the big view (pan with the stick or WASD, zoom with the attack button). Markers come from
// main.js each frame: shrines, holes found, villages, the hunt's zones, the way to go.
const N = 128;

export class WorldMap {
  constructor(world, islandR, biomes) {
    this.world = world;
    this.R = islandR + 24;
    this.cell = (this.R * 2) / N;
    this.seen = new Uint8Array(N * N);
    this.land = new Uint8Array(N * N);
    this.base = document.createElement('canvas');
    this.base.width = this.base.height = N;
    this.paint(biomes);
    // the blur for unmapped land: the picture squashed small and stretched back, washed toward parchment
    this.fogC = document.createElement('canvas');
    this.fogC.width = this.fogC.height = N;
    const small = document.createElement('canvas');
    small.width = small.height = 12;
    const sx = small.getContext('2d');
    sx.imageSmoothingEnabled = true;
    sx.drawImage(this.base, 0, 0, 12, 12);
    const fx = this.fogC.getContext('2d');
    fx.imageSmoothingEnabled = true;
    fx.drawImage(small, 0, 0, N, N);
    fx.fillStyle = 'rgba(214, 192, 140, 0.62)';
    fx.fillRect(0, 0, N, N);
    this.view = document.createElement('canvas');   // the picture as you know it (rebuilt as you explore)
    this.view.width = this.view.height = N;
    this.dirty = true;
    this.landN = this.land.reduce((a, b) => a + b, 0) || 1;
    this.seenN = 0;
  }

  // world x, z -> map cell
  ix(x) { return Math.floor((x + this.R) / this.cell); }

  paint(biomes) {
    const W = this.world, ctx = this.base.getContext('2d'), img = ctx.createImageData(N, N);
    const BC = biomes.map((b) => hex(b.map ?? b.color));
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = -this.R + (i + 0.5) * this.cell, z = -this.R + (j + 0.5) * this.cell, o = (j * N + i) * 4;
      const t = W.terrain(x, z), r = Math.hypot(x, z);
      let c;
      if (t < -0.9 || r > this.R - 20) c = [42, 82, 140];
      else if (W.river && W.riverAt(x, z).d < 3.5) c = [70, 120, 190];
      else {
        const reg = W.region(x, z).idx;
        c = reg < 0 ? [150, 168, 110] : BC[reg].slice();
        const k = 0.72 + Math.max(0, Math.min(1, t / 14)) * 0.4;
        c = c.map((v) => Math.min(255, v * k));
        if (W.mesaAt && W.mesaAt(x, z) > 0.5) c = c.map((v) => v * 0.8);
        this.land[j * N + i] = 1;
      }
      img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    ctx.fillStyle = '#5a3a24';
    for (const h of W.houses || []) ctx.fillRect(this.ix(h.x) - 1, this.ix(h.z) - 1, 2, 2);
    ctx.fillStyle = '#b8b0a0';
    ctx.beginPath(); ctx.arc(this.ix(0), this.ix(0), 4, 0, Math.PI * 2); ctx.fill();   // the square
  }

  // walk near land and it's mapped
  reveal(x, z, r = 30) {
    const c0 = this.ix(x), c1 = this.ix(z), n = Math.ceil(r / this.cell);
    for (let dj = -n; dj <= n; dj++) for (let di = -n; di <= n; di++) {
      if (di * di + dj * dj > n * n) continue;
      const i = c0 + di, j = c1 + dj;
      if (i < 0 || j < 0 || i >= N || j >= N) continue;
      const k = j * N + i;
      if (!this.seen[k]) { this.seen[k] = 1; this.dirty = true; if (this.land[k]) this.seenN++; }
    }
  }

  get pct() { return this.seenN / this.landN; }

  rebuild() {
    if (!this.dirty) return;
    this.dirty = false;
    const v = this.view.getContext('2d');
    v.drawImage(this.fogC, 0, 0);
    const b = this.base.getContext('2d').getImageData(0, 0, N, N), f = v.getImageData(0, 0, N, N);
    for (let k = 0; k < N * N; k++) if (this.seen[k]) for (let c = 0; c < 4; c++) f.data[k * 4 + c] = b.data[k * 4 + c];
    v.putImageData(f, 0, 0);
  }

  // save: the seen cells as a run-length string
  save() {
    const out = [];
    let cur = 0, run = 0;
    for (let k = 0; k < N * N; k++) { if (this.seen[k] === cur) run++; else { out.push(run); cur = this.seen[k]; run = 1; } }
    out.push(run);
    return out.join('.');
  }

  load(str) {
    this.seen.fill(0); this.seenN = 0;
    if (str) {
      let k = 0, cur = 0;
      for (const n of str.split('.').map(Number)) { for (let i = 0; i < n && k < N * N; i++, k++) { this.seen[k] = cur; if (cur && this.land[k]) this.seenN++; } cur ^= 1; }
    }
    this.dirty = true;
  }

  // a marker: { x, z, kind: 'shrine' | 'hole' | 'home' | 'goal' | 'hunt' | 'shop' | 'keep', color, done }
  mark(ctx, m, X, Z, s, t) {
    const x = X(m.x), z = Z(m.z);
    ctx.save();
    if (m.kind === 'hunt') {   // a beast's ground: a red ring, pulsing
      ctx.strokeStyle = `rgba(255, 60, 40, ${0.55 + 0.35 * Math.sin(t * 4)})`; ctx.lineWidth = Math.max(1, s * 0.5);
      ctx.beginPath(); ctx.arc(x, z, (m.r || 30) / this.cell * s, 0, Math.PI * 2); ctx.stroke();
      ctx.restore(); return;
    }
    const r = Math.max(2, s * (m.kind === 'goal' ? 2.4 : 1.8));
    ctx.translate(x, z);
    ctx.fillStyle = m.color || '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = Math.max(1, s * 0.35);
    if (m.kind === 'goal') {
      if (Math.floor(t * 3) % 2) { ctx.restore(); return; }
      ctx.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (m.kind === 'hole') {
      ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = m.color || '#bfefff'; ctx.stroke();
    } else if (m.kind === 'hero') {   // another hero in a lobby: a dot in their colour; a soft ring while their fairy's light is on
      if (m.light) {
        ctx.save(); ctx.globalAlpha = 0.45; ctx.fillStyle = '#d8ecff';
        ctx.beginPath(); ctx.arc(0, 0, r * 1.6, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      }
      ctx.beginPath(); ctx.arc(0, 0, r * 0.75, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (m.kind === 'home' || m.kind === 'shop') {
      ctx.fillRect(-r * 0.7, -r * 0.2, r * 1.4, r); ctx.strokeRect(-r * 0.7, -r * 0.2, r * 1.4, r);
      ctx.beginPath(); ctx.moveTo(-r, -r * 0.1); ctx.lineTo(0, -r); ctx.lineTo(r, -r * 0.1); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else {   // a shrine (diamond; hollow once done), the keep (a big dark diamond)
      ctx.rotate(Math.PI / 4);
      if (m.done) { ctx.strokeStyle = m.color; ctx.strokeRect(-r * 0.6, -r * 0.6, r * 1.2, r * 1.2); }
      else { ctx.fillRect(-r * 0.6, -r * 0.6, r * 1.2, r * 1.2); ctx.strokeRect(-r * 0.6, -r * 0.6, r * 1.2, r * 1.2); }
    }
    ctx.restore();
  }

  arrow(ctx, x, z, yaw, s) {
    ctx.save();
    ctx.translate(x, z); ctx.rotate(-yaw + Math.PI);
    ctx.fillStyle = '#ffd040'; ctx.strokeStyle = '#000'; ctx.lineWidth = Math.max(1, s * 0.4);
    const r = Math.max(3, s * 2.4);
    ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * 0.7, r * 0.8); ctx.lineTo(0, r * 0.35); ctx.lineTo(-r * 0.7, r * 0.8); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  // the corner map: `span` metres across, centred on the hero
  drawMini(cv, pos, yaw, marks, t, span = 150) {
    this.rebuild();
    const ctx = cv.getContext('2d'), S = cv.width, cells = span / this.cell, s = S / cells;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#2a528c'; ctx.fillRect(0, 0, S, S);
    const ci = (pos.x + this.R) / this.cell, cj = (pos.z + this.R) / this.cell;
    ctx.drawImage(this.view, ci - cells / 2, cj - cells / 2, cells, cells, 0, 0, S, S);
    const X = (x) => ((x + this.R) / this.cell - (ci - cells / 2)) * s, Z = (z) => ((z + this.R) / this.cell - (cj - cells / 2)) * s;
    for (const m of marks) {
      const x = X(m.x), z = Z(m.z);
      if (m.kind !== 'hunt' && (x < 2 || z < 2 || x > S - 2 || z > S - 2)) continue;
      this.mark(ctx, m, X, Z, s * 0.9, t);
    }
    this.arrow(ctx, S / 2, S / 2, yaw, s * 0.9);
  }

  // the big map: the whole island, `zoom` times over, panned to (cx, cz)
  drawBig(cv, cx, cz, zoom, pos, yaw, marks, t) {
    this.rebuild();
    const ctx = cv.getContext('2d'), S = cv.width, cells = N / zoom, s = S / cells;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#2a528c'; ctx.fillRect(0, 0, S, S);
    const ci = (cx + this.R) / this.cell, cj = (cz + this.R) / this.cell;
    const i0 = ci - cells / 2, j0 = cj - cells / 2;
    ctx.drawImage(this.view, i0, j0, cells, cells, 0, 0, S, S);
    const X = (x) => ((x + this.R) / this.cell - i0) * s, Z = (z) => ((z + this.R) / this.cell - j0) * s;
    for (const m of marks) this.mark(ctx, m, X, Z, s * Math.min(1.6, 0.9 + zoom * 0.25) / Math.max(1, zoom * 0.6), t);
    this.arrow(ctx, X(pos.x), Z(pos.z), yaw, Math.max(2, s * 0.9 / Math.max(1, zoom * 0.6)));
  }
}

function hex(c) { return [(c >> 16) & 255, (c >> 8) & 255, c & 255]; }
