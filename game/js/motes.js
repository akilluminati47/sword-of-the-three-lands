// Mossgrove's air: pollen dust and fireflies, PS1 style (square points on the low-res grid, no soft blobs).
// They live in a box that travels with the camera and wraps across the ground, so the wood is full of them wherever
// you are and nowhere else. Everything moves in the vertex shader; the CPU only sets a few uniforms.
// A light draws them in: Pip's (a few, and many once Pip lights up bright), and a fairy in a jar in your hand (its own
// share), so the two together gather more than either. They take a while to find a light and give up on it slowly.
import * as THREE from 'three';
import { U } from './ps1.js';

const BOX = new THREE.Vector3(36, 6, 36);
const DUST = 1500, BUGS = 260;

export class Motes {
  constructor(scene) {
    const n = DUST + BUGS, seed = new Float32Array(n * 3), wob = new Float32Array(n * 3), kind = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      seed.set([Math.random(), Math.random(), Math.random()], i * 3);
      wob.set([Math.random() * 6.2831853, 0.4 + Math.random() * 1.6, Math.random()], i * 3);
      kind[i] = i < DUST ? 0 : 1;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute('seed', new THREE.BufferAttribute(seed, 3));
    geo.setAttribute('wob', new THREE.BufferAttribute(wob, 3));
    geo.setAttribute('kind', new THREE.BufferAttribute(kind, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    this.u = {
      uTime: { value: 0 }, uEye: { value: new THREE.Vector3() }, uBox: { value: BOX.clone() }, uGround: { value: 0 },
      uOn: { value: 0 }, uDark: { value: 0 },
      uL1: { value: new THREE.Vector3(0, -999, 0) }, uLure1: { value: 0 },   // Pip
      uL2: { value: new THREE.Vector3(0, -999, 0) }, uLure2: { value: 0 },   // a jarred fairy
      uRes: U.uRes, uFogCol: U.uFogCol, uFogNear: U.uFogNear, uFogFar: U.uFogFar,
      uDust: { value: new THREE.Color(0xe8f2c8) }, uBug: { value: new THREE.Color(0xd8ff70) },
    };
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.u,
      vertexShader: /* glsl */`
        uniform float uTime, uGround, uOn, uDark, uLure1, uLure2, uFogNear, uFogFar;
        uniform vec3 uEye, uBox, uL1, uL2; uniform vec2 uRes;
        attribute vec3 seed, wob; attribute float kind;
        varying float vGlow, vBug, vFog;
        vec3 orbit(vec3 c, float r0) {   // round a light, each at its own radius, speed and tilt
          float a = uTime * (0.7 + wob.y * 0.9) + wob.x, e = sin(uTime * (0.4 + wob.z) + wob.x * 2.0) * 0.8;
          float r = r0 * (0.25 + fract(wob.x * 1.7) * 0.85);
          return c + vec3(cos(a) * cos(e), sin(e) * 0.7, sin(a) * cos(e)) * r;
        }
        void main() {
          vBug = kind;
          vec3 drift = kind > 0.5
            ? vec3(sin(uTime * wob.y * 0.5 + wob.x) * 1.6, sin(uTime * wob.y * 0.8 + wob.z * 6.28) * 0.6, cos(uTime * wob.y * 0.45 + wob.x * 1.7) * 1.6)
            : vec3(uTime * 0.12, 0.0, uTime * 0.07) + vec3(sin(uTime * 0.3 + wob.x) * 0.3, sin(uTime * 0.21 + wob.x * 2.3) * 0.3, cos(uTime * 0.27 + wob.x) * 0.3);
          vec2 g = mod(seed.xz * uBox.xz + drift.xz - uEye.xz + uBox.xz * 0.5, uBox.xz) - uBox.xz * 0.5;
          float h = 0.25 + seed.y * seed.y * uBox.y + drift.y;
          vec3 world = vec3(uEye.x + g.x, uGround + h, uEye.z + g.y);
          float edge = 1.0 - smoothstep(0.32, 0.5, length(g / uBox.xz));
          // drawn to the lights: each mote has its own threshold for each light, so as a light's lure grows more of them
          // come in, one by one, from wherever they were (bugs first; the dust follows thinner)
          float w = kind > 0.5 ? 1.0 : 0.35;
          float p1 = smoothstep(fract(wob.z * 7.31), fract(wob.z * 7.31) + 0.2, uLure1 * w);
          float p2 = smoothstep(fract(wob.x * 3.17), fract(wob.x * 3.17) + 0.2, uLure2 * w) * (1.0 - p1);
          float lit = 0.0;
          if (p1 > 0.001) { world = mix(world, orbit(uL1, 1.1), p1); edge = mix(edge, 1.0, p1); }
          if (p2 > 0.001) { world = mix(world, orbit(uL2, 0.8), p2); edge = mix(edge, 1.0, p2); }
          lit = max(1.0 - clamp(length(world - uL1) / 3.0, 0.0, 1.0), 1.0 - clamp(length(world - uL2) / 2.4, 0.0, 1.0));
          float base = kind > 0.5 ? 0.5 + 0.4 * uDark + 0.2 * sin(uTime * (2.0 + wob.y * 3.0) + wob.x * 9.0) + 0.2 : 0.42 + 0.2 * uDark;   // (by day too: a haze of pollen in the light, as the slendytubbies wasteland's dust)
          vGlow = (base + lit * (kind > 0.5 ? 0.7 : 0.55)) * edge * uOn;
          vec4 mv = modelViewMatrix * vec4(world, 1.0);
          vFog = smoothstep(uFogNear, uFogFar, -mv.z);
          gl_Position = projectionMatrix * mv;
          if (gl_Position.w > 0.0) {   // (on the low-res grid, like every vertex in the game)
            vec2 hr = uRes * 0.5;
            gl_Position.xy = floor(gl_Position.xy / gl_Position.w * hr + 0.5) / hr * gl_Position.w;
          }
          gl_PointSize = kind > 0.5 ? (-mv.z < 12.0 ? 2.0 : 1.0) : (-mv.z < 5.0 ? 2.0 : 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uDust, uBug, uFogCol;
        varying float vGlow, vBug, vFog;
        void main() {
          if (vGlow < 0.01) discard;
          vec3 c = mix(uDust, uBug, vBug) * vGlow;
          gl_FragColor = vec4(c * (1.0 - vFog * 0.85), 1.0);
        }`,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
    this.points.visible = false;
    scene.add(this.points);
    this.lure1 = 0; this.lure2 = 0;
  }

  // on: in the wood (fades in and out). pip: Pip's light at all; bright: Pip lit up; jar: a fairy in a jar, and where
  update(dt, t, camera, ground, { on, dark = 0, pip, bright, jar }) {
    const u = this.u, k = (want, cur, up, down) => cur + (want - cur) * (1 - Math.exp(-dt * (want > cur ? up : down)));
    u.uOn.value = k(on ? 1 : 0, u.uOn.value, 0.8, 1.5);
    this.points.visible = u.uOn.value > 0.01;
    if (!this.points.visible) { this.lure1 = this.lure2 = 0; return; }
    u.uTime.value = t;
    u.uEye.value.copy(camera.position);
    u.uGround.value = ground;
    u.uDark.value = k(dark, u.uDark.value, 1, 1);
    this.lure1 = k(pip ? (bright ? 0.95 : 0.3) : 0, this.lure1, 0.12, 0.6);   // (they find a light slowly, and drift off from it faster)
    this.lure2 = k(jar ? 0.75 : 0, this.lure2, 0.16, 0.6);
    u.uLure1.value = this.lure1; u.uLure2.value = this.lure2;
    u.uL1.value.copy(U.uPtPos.value);
    if (jar) u.uL2.value.copy(U.uPt2Pos.value);
  }
}
