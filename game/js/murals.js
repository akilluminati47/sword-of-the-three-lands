// What's scratched on the wall at the back of each den: a beast's own drawing, done with whatever it had (a tusk, a
// claw, a horn). One a den, a third of the story each, in whatever order you find them: where they hatched, who their
// mother was, and who came for them. They show once the den's squatter is gone (main.js, after its last scene).
import * as THREE from 'three';
import { ps1Mat } from './ps1.js';

const W = 256, H = 128;
const INK = [0xd8f0a8, 0xffdca0, 0xd0f0ff];

function draw(k) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d');
  let q = 91 + k * 37;
  const r = () => { q = (q * 16807) % 2147483647; return q / 2147483647; }, j = (n = 1.6) => (r() - 0.5) * n;
  x.lineCap = 'round'; x.imageSmoothingEnabled = false;
  // one claw stroke: gone over twice, never quite in the same place
  const stroke = (pts, w = 2.4, col = '#fff') => { for (let g = 0; g < 2; g++) { x.strokeStyle = col; x.lineWidth = w * (g ? 0.6 : 1); x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a + j(), b + j()) : x.moveTo(a + j(), b + j()))); x.stroke(); } };
  const arc = (cx, cy, rx, ry, a0, a1, w, col) => { const p = []; for (let i = 0; i <= 14; i++) { const a = a0 + (a1 - a0) * i / 14; p.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); } stroke(p, w, col); };
  const oval = (cx, cy, rx, ry, w, col) => arc(cx, cy, rx, ry, 0, Math.PI * 2.05, w, col);
  const cloud = (cx, cy, s) => { for (let i = -1; i <= 1; i++) arc(cx + i * 9 * s, cy, 6 * s, 6 * s, Math.PI, Math.PI * 2, 2); stroke([[cx - 15 * s, cy], [cx + 15 * s, cy]], 2); };
  const GOLD = '#ffc838';
  if (k === 0) {   // the nest, up over the clouds: four in it
    for (const [a, b, s] of [[44, 104, 1.3], [128, 114, 1.5], [214, 102, 1.3], [24, 70, 0.9], [236, 62, 0.9]]) cloud(a, b, s);
    for (let i = 0; i < 4; i++) arc(128, 66, 62 - i * 3, 34 - i * 5, 0.06 + j(0.08), Math.PI - 0.06 + j(0.08), 2.6);
    for (let i = 0; i < 26; i++) { const a = 0.15 + i / 26 * (Math.PI - 0.3), e = 0.82 + r() * 0.3; stroke([[128 + Math.cos(a) * 62 * e, 66 + Math.sin(a) * 32 * e], [128 + Math.cos(a + 0.25) * 62 * (e + 0.1), 66 + Math.sin(a + 0.25) * 32 * (e - 0.06)]], 1.6); }
    for (const [ex, ey] of [[94, 56], [120, 50], [146, 52]]) oval(ex, ey, 11, 15, 2.4);
    oval(168, 58, 10, 14, 3, GOLD); oval(168, 58, 5, 8, 4, GOLD);
    for (let i = 0; i < 7; i++) { const a = -2.6 + i * 0.36; stroke([[168 + Math.cos(a) * 17, 58 + Math.sin(a) * 21], [168 + Math.cos(a) * 24, 58 + Math.sin(a) * 29]], 2, GOLD); }
  } else if (k === 1) {   // her: wings over everything, and three little ones under them
    arc(128, 66, 30, 26, -Math.PI, 0, 1.6, GOLD); for (let i = 0; i < 9; i++) { const a = -Math.PI + i * Math.PI / 8; stroke([[128 + Math.cos(a) * 36, 60 + Math.sin(a) * 34], [128 + Math.cos(a) * 46, 60 + Math.sin(a) * 44]], 2, GOLD); }
    oval(128, 58, 15, 22, 3); oval(128, 30, 10, 10, 3); stroke([[122, 30], [128, 40], [134, 30]], 2.4); stroke([[124, 27], [124.5, 27.5]], 3); stroke([[132, 27], [132.5, 27.5]], 3);
    for (const a of [-0.5, 0, 0.5]) stroke([[128 + a * 8, 20], [128 + a * 18, 9]], 2.4);
    for (const s of [-1, 1]) {
      stroke([[128 + s * 13, 46], [128 + s * 48, 30], [128 + s * 86, 36], [128 + s * 112, 58]], 3.2);
      for (let i = 0; i < 9; i++) { const u = i / 8, a = 128 + s * (22 + u * 90), b = 42 - Math.sin(u * 2.2) * 10 + u * 18; stroke([[a, b], [a - s * 3, b + 34 - u * 12]], 2.2); }
    }
    for (const d of [-26, 0, 26]) { oval(128 + d, 106, 9, 9, 2.6); stroke([[128 + d - 3, 104], [128 + d - 2.5, 104]], 3); stroke([[128 + d + 3, 104], [128 + d + 3.5, 104]], 3); stroke([[128 + d - 2, 109], [128 + d, 112], [128 + d + 2, 109]], 2); }
  } else {   // goblins, sacks, and the one with the crown waiting at the bottom
    cloud(60, 26, 1.7); cloud(104, 20, 1.2); for (let i = 0; i < 12; i++) stroke([[34 + i * 5, 14 + (i % 2) * 2], [39 + i * 5, 18]], 1.6);
    stroke([[78, 28], [92, 58], [120, 84], [170, 104]], 1.8);
    for (const [gx, gy] of [[88, 46], [120, 74], [158, 92]]) {
      oval(gx, gy, 7, 7, 2.4); stroke([[gx - 6, gy - 3], [gx - 16, gy - 8], [gx - 6, gy + 2]], 2.2); stroke([[gx + 6, gy - 3], [gx + 16, gy - 8], [gx + 6, gy + 2]], 2.2);
      stroke([[gx, gy + 7], [gx, gy + 20], [gx - 5, gy + 28]], 2.6); stroke([[gx, gy + 20], [gx + 6, gy + 27]], 2.6);
      oval(gx - 15, gy + 12, 8, 9, 2.4); stroke([[gx, gy + 10], [gx - 11, gy + 5]], 2.2); stroke([[gx - 17, gy + 11], [gx - 16.5, gy + 11]], 3, GOLD); stroke([[gx - 13, gy + 11], [gx - 12.5, gy + 11]], 3, GOLD);
    }
    oval(214, 64, 15, 15, 3.4); stroke([[200, 60], [182, 48], [200, 70]], 3); stroke([[228, 60], [246, 48], [228, 70]], 3);
    stroke([[202, 50], [200, 34], [208, 43], [214, 30], [220, 43], [228, 34], [226, 50]], 3, GOLD);
    stroke([[206, 62], [211, 65]], 3); stroke([[222, 62], [217, 65]], 3); stroke([[205, 73], [210, 70], [214, 73], [218, 70], [223, 73]], 2.2);
    stroke([[214, 80], [214, 108], [204, 124]], 3.4); stroke([[214, 108], [226, 124]], 3.4); stroke([[214, 88], [196, 98]], 3); stroke([[214, 88], [238, 80]], 3);
  }
  // worn: flecks out of it
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 420; i++) x.fillRect(Math.floor(r() * W), Math.floor(r() * H), 1 + (r() < 0.2 ? 1 : 0), 1);
  const t = new THREE.CanvasTexture(cv);
  t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  return t;
}

// on the wall of den room `R` (dens.js): .glow(0..1) sets how bright it is
export function denMural(R) {
  const A = R.arena, k = R.den, mat = ps1Mat({ map: draw(k), transparent: true, alphaTest: 0.3, emissive: true, affine: 0.2 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(10.4, 5.2, 6, 3), mat);
  m.position.set(A.c.x, A.y + 4.7, A.c.z + A.hz - 0.06); m.rotation.y = Math.PI;
  R.g.add(m);
  const ink = new THREE.Color(INK[k]);
  const M = R.mural = { m, at: m.position.clone(), on: 0, want: 0,
    glow(v) { M.on = v; m.visible = v > 0.01; mat.uniforms.uColor.value.copy(ink).multiplyScalar(0.25 + v * 0.95); mat.uniforms.uOpacity.value = Math.min(1, v * 1.2); },
    tick(dt) { if (Math.abs(M.want - M.on) > 0.005) M.glow(M.on + Math.sign(M.want - M.on) * Math.min(Math.abs(M.want - M.on), dt * 0.7)); } };
  M.glow(0);
  return M;
}
