// PS1 look: Gouraud vertex lighting and fog, screen-space vertex snap,
// affine texture warp, low-res target, 15-bit colour with the PS1 dither.
import * as THREE from 'three';
import { mulberry32 } from './noise.js';

THREE.ColorManagement.enabled = false;   // everything stays in gamma space, like the console

export const U = {
  uRes: { value: new THREE.Vector2(320, 240) },
  uSunDir: { value: new THREE.Vector3(0.45, 0.8, 0.35).normalize() },
  uSunCol: { value: new THREE.Color(1.0, 0.95, 0.85) },
  uAmb: { value: new THREE.Color(0.45, 0.48, 0.55) },
  uFogCol: { value: new THREE.Color(0.8, 0.84, 0.86) },
  uFogNear: { value: 40 },
  uFogFar: { value: 170 },
  uPtPos: { value: new THREE.Vector3(0, -999, 0) },
  uPtCol: { value: new THREE.Color(0.55, 0.72, 1.0) },
  uPtRange: { value: 3.5 },
  uPt2Pos: { value: new THREE.Vector3(0, -999, 0) },   // (a jarred fairy's glow: adds to Pip's)
  uPt2Col: { value: new THREE.Color(1.15, 0.72, 1.05) },
  uPt2Range: { value: 2.8 },
  uTime: { value: 0 },
  uSnap: { value: 1 },
};

const VS = /* glsl */`
#include <common>
#include <skinning_pars_vertex>
uniform vec2 uRes; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uAmb;
uniform float uFogNear; uniform float uFogFar;
uniform vec3 uPtPos; uniform vec3 uPtCol; uniform float uPtRange;
uniform vec3 uPt2Pos; uniform vec3 uPt2Col; uniform float uPt2Range;
uniform float uSnap; uniform vec2 uScroll; uniform float uTime;
varying vec3 vLight; varying float vFog; varying vec3 vUvA; varying vec2 vUvP; varying vec3 vCol;
#ifdef CUT
varying vec3 vWorldC;
#endif
void main() {
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  #ifdef CUT
  vWorldC = (modelMatrix * vec4(transformed, 1.0)).xyz;
  #endif
  vec3 n = normalize(transformedNormal);
  vec3 sunV = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
  vec3 ptV = (viewMatrix * vec4(uPtPos, 1.0)).xyz - mvPosition.xyz;
  float att = clamp(1.0 - length(ptV) / uPtRange, 0.0, 1.0);
  vec3 pt2V = (viewMatrix * vec4(uPt2Pos, 1.0)).xyz - mvPosition.xyz;
  float att2 = clamp(1.0 - length(pt2V) / uPt2Range, 0.0, 1.0);
  vLight = uAmb + uSunCol * max(dot(n, sunV), 0.0)
         + uPtCol * att * att * (0.35 + 0.65 * max(dot(n, normalize(ptV + 1e-5)), 0.0))
         + uPt2Col * att2 * att2 * (0.35 + 0.65 * max(dot(n, normalize(pt2V + 1e-5)), 0.0));
  #ifdef EMISSIVE
  vLight = vec3(1.0);
  #endif
  #ifdef NOFOG
  vFog = 0.0;
  #else
  vFog = smoothstep(uFogNear, uFogFar, -mvPosition.z);
  #endif
  #ifdef USE_COLOR
  vCol = color;
  #else
  vCol = vec3(1.0);
  #endif
  #ifdef USE_INSTANCING_COLOR
  vCol *= instanceColor;
  #endif
  vec2 uvv = uv + uScroll * uTime;
  if (uSnap > 0.5 && gl_Position.w > 0.0) {
    vec2 hr = uRes * 0.5;
    gl_Position.xy = floor(gl_Position.xy / gl_Position.w * hr + 0.5) / hr * gl_Position.w;
  }
  vUvP = uvv;
  vUvA = vec3(uvv * gl_Position.w, gl_Position.w);
}`;

const FS = /* glsl */`
uniform sampler2D tMap; uniform vec3 uColor; uniform vec3 uFogCol;
uniform float uAlphaTest; uniform float uOpacity; uniform float uAffine;
uniform float uFlash; uniform vec3 uFlashCol;
varying vec3 vLight; varying float vFog; varying vec3 vUvA; varying vec2 vUvP; varying vec3 vCol;
#ifdef CUT
uniform vec4 uCut; uniform vec3 uCutCol; uniform float uCutW; varying vec3 vWorldC;
#endif
void main() {
  vec4 tex = vec4(1.0);
  #ifdef USE_TMAP
  vec2 uvA = vUvA.xy / vUvA.z;
  tex = texture2D(tMap, mix(vUvP, uvA, uAffine));
  #endif
  if (tex.a < uAlphaTest) discard;
  #ifdef CUT
  float cd = dot(vWorldC, uCut.xyz) - uCut.w;
  if (cd < 0.0) discard;
  #endif
  vec3 c = tex.rgb * uColor * vCol * vLight;
  c = mix(c, uFogCol, vFog);
  c = mix(c, uFlashCol, uFlash);
  #ifdef CUT
  float eg = 1.0 - smoothstep(0.0, uCutW, cd);
  c = mix(c, uCutCol * (0.85 + eg * 0.45), eg * eg * 0.9);
  #endif
  gl_FragColor = vec4(c, tex.a * uOpacity);
}`;

// a flat disk in rings and wedges (small triangles, so the affine warp can't swim), UVs in metres / tile
export function tiledDisk(R, tile = 1.6, segs = 32, rings = Math.max(2, Math.round(R / 1.4))) {
  const g = new THREE.RingGeometry(0.001, R, segs, rings), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / tile, p.getY(i) / tile);
  return g.rotateX(-Math.PI / 2);
}

// a cylinder or cone whose texture keeps its size (tiles round and up by the metre), in rows of about 2 m
export function tiledCyl(rt, rb, h, segs, tile = 3, open = false) {
  const hs = Math.max(1, Math.round(h / 2)), g = new THREE.CylinderGeometry(rt, rb, h, segs, hs, open), uv = g.attributes.uv;
  const side = (segs + 1) * (hs + 1), su = (Math.PI * (rt + rb)) / tile, sv = h / tile, sc = (Math.max(rt, rb) * 2) / tile;
  for (let i = 0; i < uv.count; i++) {
    if (i < side) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
    else uv.setXY(i, (uv.getX(i) - 0.5) * sc, (uv.getY(i) - 0.5) * sc);   // (the caps)
  }
  return g;
}

// a dissolve for one material: everything behind a world plane (n . p < w) is gone, a band of uCutW along it burns
// uCutCol. Turns the CUT define on (a recompile, once); set(n, w) moves the plane each frame
export function ps1Cut(mat, col = 0xc070ff, width = 0.14) {
  if (!mat?.uniforms) return null;
  if (!mat.uniforms.uCut) {
    mat.uniforms.uCut = { value: new THREE.Vector4(0, 1, 0, -1e5) };
    mat.uniforms.uCutCol = { value: new THREE.Color(col) };
    mat.uniforms.uCutW = { value: width };
    mat.defines = { ...mat.defines, CUT: '' };
    mat.needsUpdate = true;
  }
  return { set: (n, w) => mat.uniforms.uCut.value.set(n.x, n.y, n.z, w) };
}

export function ps1Mat(o = {}) {
  const uniforms = Object.assign({}, U, {
    tMap: { value: o.map || null },
    uColor: { value: new THREE.Color(o.color ?? 0xffffff) },
    uAlphaTest: { value: o.alphaTest ?? 0 },
    uOpacity: { value: o.opacity ?? 1 },
    uAffine: { value: o.affine ?? 0.8 },
    uScroll: { value: o.scroll || new THREE.Vector2(0, 0) },
    uFlash: { value: 0 },
    uFlashCol: { value: new THREE.Color(1, 1, 1) },
  });
  const defines = {};
  if (o.map) defines.USE_TMAP = '';
  if (o.emissive) defines.EMISSIVE = '';
  if (o.fog === false) defines.NOFOG = '';
  return new THREE.ShaderMaterial({
    uniforms, defines, vertexShader: VS, fragmentShader: FS,
    vertexColors: !!o.vertexColors,
    side: o.side ?? THREE.FrontSide,
    transparent: !!o.transparent,
    depthWrite: o.depthWrite ?? !o.transparent,
    blending: o.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
}

const POST_FS = /* glsl */`
uniform sampler2D tSrc; uniform vec2 uRes; uniform float uDither; varying vec2 vUv;
void main() {
  vec3 c = texture2D(tSrc, vUv).rgb;
  vec2 p = floor(vUv * uRes);
  int x = int(mod(p.x, 4.0));
  int y = int(mod(uRes.y - 1.0 - p.y, 4.0));
  mat4 D = mat4(-4.0, 2.0, -3.0, 3.0,  0.0, -2.0, 1.0, -1.0,  -3.0, 3.0, -4.0, 2.0,  1.0, -1.0, 0.0, -2.0);
  float d = D[x][y] * uDither;
  vec3 q = clamp(floor((floor(c * 255.0 + 0.5) + d) / 8.0), 0.0, 31.0);
  gl_FragColor = vec4((q * 8.0 + floor(q / 4.0)) / 255.0, 1.0);
}`;

export class PS1Pipeline {
  constructor(renderer, lines = 240) {
    this.r = renderer;
    this.lines = lines;
    this.rt = new THREE.WebGLRenderTarget(320, lines, {
      minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: true,
    });
    this.post = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { tSrc: { value: this.rt.texture }, uRes: U.uRes, uDither: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: POST_FS, depthTest: false, depthWrite: false,
    }));
    this.post.frustumCulled = false;
    this.postScene = new THREE.Scene();
    this.postScene.add(this.post);
    this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }

  setSize(w, h) {
    const W = Math.max(2, Math.round(this.lines * w / h / 2) * 2);
    this.rt.setSize(W, this.lines);
    U.uRes.value.set(W, this.lines);
  }

  render(scene, camera) {
    this.r.setRenderTarget(this.rt);
    this.r.render(scene, camera);
    this.r.setRenderTarget(null);
    this.r.render(this.postScene, this.postCam);
  }
}

export function makeSky() {
  const m = new THREE.ShaderMaterial({
    uniforms: { uFogCol: U.uFogCol, uZen: { value: new THREE.Color(0.4, 0.58, 0.86) } },
    vertexShader: `varying vec3 vDir;
      void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: `uniform vec3 uFogCol; uniform vec3 uZen; varying vec3 vDir;
      void main(){ float t = smoothstep(-0.02, 0.5, vDir.y); gl_FragColor = vec4(mix(uFogCol, uZen, t), 1.0); }`,
    side: THREE.BackSide, depthWrite: false,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(300, 16, 8), m);
  s.frustumCulled = false;
  s.renderOrder = -10;
  return s;
}

// ---------------------------------------------------------------- tiny textures (row 0 = bottom)
export function makeTextures() {
  const r = mulberry32(1234);
  const N = () => r() - 0.5;
  const T = {};
  const tex = (w, h, fn) => {
    const d = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = fn(x, y), i = (y * w + x) * 4;
      for (let k = 0; k < 4; k++) d[i + k] = Math.max(0, Math.min(255, Math.round((c[k] ?? 1) * 255)));
    }
    const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat);
    t.magFilter = t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.needsUpdate = true;
    return t;
  };
  const sh = (c, f) => [c[0] * f, c[1] * f, c[2] * f, 1];
  const blades = (pal, flowers) => {
    const w = 32, d = new Uint8Array(w * w * 4);
    for (let b = 0; b < 9; b++) {
      const x0 = 4 + r() * 24, x1 = x0 + (r() - 0.5) * 14, hgt = 15 + r() * 16, w0 = 2 + r() * 1.6;
      const c = pal[Math.floor(r() * pal.length)];
      for (let y = 0; y < w; y++) {
        const t = y / hgt;
        if (t > 1) break;
        const cx = x0 + (x1 - x0) * t ** 1.5, half = (w0 * (1 - t) + 0.6) / 2;
        for (let x = 0; x < w; x++) if (Math.abs(x + 0.5 - cx) < half) {
          const i = (y * w + x) * 4, f = 0.7 + 0.4 * t;
          d[i] = c[0] * f * 255; d[i + 1] = c[1] * f * 255; d[i + 2] = c[2] * f * 255; d[i + 3] = 255;
        }
      }
      if (flowers && r() < 0.6) {
        const fx = Math.round(x1), fy = Math.min(30, Math.round(hgt));
        const fc = flowers[Math.floor(r() * flowers.length)];
        for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
          const xx = fx + dx, yy = fy + dy;
          if (xx < 0 || xx >= w || yy >= w) continue;
          const i = (yy * w + xx) * 4;
          d[i] = fc[0] * 255; d[i + 1] = fc[1] * 255; d[i + 2] = fc[2] * 255; d[i + 3] = 255;
        }
      }
    }
    const t = new THREE.DataTexture(d, w, w, THREE.RGBAFormat);
    t.magFilter = t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.needsUpdate = true;
    return t;
  };

  T.meadow = tex(32, 32, () => r() < 0.012 ? [0.96, 0.9, 0.5, 1] : r() < 0.01 ? [0.96, 0.96, 0.96, 1]
    : sh([0.36, 0.56, 0.2], 0.86 + 0.24 * N()));
  T.forest = tex(32, 32, () => r() < 0.05 ? [0.46, 0.31, 0.15, 1] : sh([0.2, 0.36, 0.13], 0.78 + 0.38 * N()));
  T.sand = tex(32, 32, (x, y) => sh([0.88, 0.74, 0.48], 0.93 + 0.1 * N() + 0.06 * Math.sin((x + y * 0.5) * 0.8)));
  T.snow = tex(32, 32, () => r() < 0.03 ? [0.78, 0.86, 0.97, 1] : sh([0.93, 0.96, 1.0], 0.95 + 0.07 * N()));
  T.rock = tex(32, 32, (x, y) => sh([0.5, 0.48, 0.46], 0.84 + 0.26 * N() - ((x * 7 + y * 3) % 11 === 0 ? 0.22 : 0)));
  T.path = tex(32, 32, () => r() < 0.04 ? [0.72, 0.66, 0.56, 1] : r() < 0.03 ? [0.3, 0.23, 0.16, 1]
    : sh([0.54, 0.42, 0.29], 0.86 + 0.2 * N()));
  T.beach = tex(32, 32, () => sh([0.9, 0.82, 0.6], 0.92 + 0.1 * N()));
  T.tiles = tex(32, 32, (x, y) => (x % 16 === 0 || y % 16 === 0) ? [0.3, 0.29, 0.27, 1]
    : sh([0.64, 0.62, 0.57], 0.9 + 0.1 * Math.sin((x >> 4) * 3.1 + (y >> 4) * 1.7) + 0.1 * N()));
  T.stone = tex(32, 32, (x, y) => {
    const row = y >> 3, bx = (x + (row % 2) * 8) % 16;
    return (y % 8 === 0 || bx === 0) ? [0.32, 0.31, 0.3, 1] : sh([0.66, 0.64, 0.6], 0.88 + 0.16 * N());
  });
  T.bark = tex(16, 32, (x) => sh([0.36, 0.25, 0.15], 0.8 + 0.25 * N() - (x % 4 === 0 ? 0.15 : 0)));
  T.leaves = tex(16, 16, () => sh([0.22, 0.44, 0.15], 0.68 + 0.6 * r()));
  T.needles = tex(16, 16, (x, y) => sh([0.12, 0.32, 0.2], 0.74 + 0.36 * r() - (y % 3 === 0 ? 0.12 : 0)));
  T.snowcap = tex(16, 16, () => sh([0.95, 0.97, 1.0], 0.9 + 0.1 * r()));
  T.cactus = tex(16, 32, (x) => r() < 0.03 ? [0.95, 0.92, 0.75, 1] : sh([0.3, 0.56, 0.26], 0.85 + (x % 6 < 2 ? 0.2 : 0) + 0.1 * N()));
  T.sandstone = tex(32, 32, (x, y) => sh([0.82, 0.56, 0.36], 0.86 + 0.12 * Math.sin(y * 0.9) + 0.1 * N()));
  T.ice = tex(16, 32, (x, y) => sh([0.62, 0.88, 1.0], 0.9 + 0.2 * N() + ((x + y) % 9 === 0 ? 0.3 : 0)));
  T.plaster = tex(32, 32, (x, y) => (x % 16 === 0 || y % 16 === 0) ? [0.38, 0.27, 0.16, 1] : sh([0.86, 0.8, 0.68], 0.92 + 0.1 * N()));
  T.roof = tex(32, 32, (x, y) => sh([0.55, 0.26, 0.17], (y % 6 === 0 ? 0.62 : ((x + 4 * ((y / 6 | 0) % 2)) % 8 === 0) ? 0.7 : 0.88 + 0.1 * N())));
  T.wood = tex(32, 32, (x, y) => sh([0.47, 0.32, 0.18], 0.88 + 0.12 * Math.sin(y * 1.1 + 1.5 * Math.sin(x * 0.35)) + 0.08 * N()));
  // hay: packed straw in streaks, two twine bands round the bale; the fresh green inside of a torn one, same weave
  const straw = (c) => (x, y) => ((x >= 9 && x <= 10) || (x >= 21 && x <= 22) ? [0.36, 0.25, 0.12, 1]
    : sh(c, 0.82 + 0.16 * Math.sin(y * 0.9 + x * 2.3 + 2 * Math.sin(x * 0.7)) + 0.12 * N()));
  T.hay = tex(32, 32, straw([0.86, 0.72, 0.36]));
  T.hayFresh = tex(32, 32, (x, y) => sh([0.55, 0.72, 0.28], 0.8 + 0.18 * Math.sin(y * 0.9 + x * 2.3 + 2 * Math.sin(x * 0.7)) + 0.12 * N()));
  T.water = tex(32, 32, (x, y) => { const c = sh([0.2, 0.45, 0.64], 0.9 + 0.22 * Math.sin(x * 0.6 + Math.sin(y * 0.4) * 2) + 0.06 * N()); c[3] = 0.85; return c; });
  T.shroom = tex(16, 16, () => r() < 0.1 ? [0.97, 0.95, 0.9, 1] : sh([0.82, 0.12, 0.1], 0.9 + 0.15 * N()));
  T.white = tex(4, 4, () => [1, 1, 1, 1]);
  T.tuft = blades([[0.3, 0.55, 0.18], [0.38, 0.62, 0.2], [0.24, 0.46, 0.14]]);
  T.flower = blades([[0.32, 0.56, 0.18], [0.4, 0.62, 0.22]], [[0.98, 0.9, 0.3], [0.95, 0.95, 0.95], [0.9, 0.4, 0.6]]);
  T.dry = blades([[0.72, 0.62, 0.32], [0.62, 0.5, 0.26], [0.8, 0.7, 0.4]]);
  T.wing = tex(16, 16, (x, y) => { const u = (x + 0.5) / 16 - 0.5, v = (y + 0.5) / 16 - 0.5; return [0.86, 0.95, 1, (u * u + v * v) * 4 <= 1 ? 1 : 0]; });
  T.glow = tex(32, 32, (x, y) => { const u = (x + 0.5) / 16 - 1, v = (y + 0.5) / 16 - 1, d = Math.min(1, Math.hypot(u, v)); return [1, 1, 1, (1 - d) ** 2]; });
  T.barrier = tex(16, 32, (x, y) => [1, 1, 1, (x % 8 < 3 ? 0.95 : 0.35) * (1 - y / 32) * (0.85 + 0.3 * N())]);
  T.beam = tex(4, 32, (x, y) => [1, 1, 1, (1 - y / 32) ** 1.5]);
  // a knotted rope net: diagonal cords, a knot where they cross (alpha-cut)
  T.net = tex(32, 32, (x, y) => { const a = (x + y) % 8, b = (x - y + 64) % 8, knot = a === 0 && b === 0;
    return a === 0 || b === 0 ? sh([0.62, 0.5, 0.32], knot ? 0.7 : 0.95 + 0.1 * N()).slice(0, 3).concat([1]) : [0, 0, 0, 0]; });
  return T;
}
