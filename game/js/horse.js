// A horse from gharn.glb (Blender-built: Body, Neck, Head, Tail, Leg0-3, Shin0-3, Seat), posed in code: a rotary
// gallop by speed, a walk, the head and tail; optional white wings. Used for Gharn's winged horse and for the
// horse Ollo sells. recolor() repaints the painted textures (brighter, or brown and white).
import * as THREE from 'three';
import { ps1ify } from './puppet.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;

// repaint every texture on a model through fn(r, g, b, x, y, w, h) -> [r, g, b] (0..255), each texture once
export function recolor(root, fn) {
  const done = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const list = Array.isArray(o.material) ? o.material : [o.material];
    const out = list.map((m) => {
      if (done.has(m)) return done.get(m);
      const n = m.clone();
      const src = m.uniforms?.tMap?.value;
      if (src?.image) {
        const img = src.image, w = img.width, h = img.height, c = document.createElement('canvas');
        c.width = w; c.height = h;
        const g = c.getContext('2d');
        g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, w, h), p = d.data;
        for (let i = 0; i < p.length; i += 4) { const k = i / 4, [r, gg, b] = fn(p[i], p[i + 1], p[i + 2], k % w, Math.floor(k / w), w, h); p[i] = r; p[i + 1] = gg; p[i + 2] = b; }
        g.putImageData(d, 0, 0);
        const t = new THREE.CanvasTexture(c);
        t.flipY = src.flipY; t.colorSpace = THREE.NoColorSpace; t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
        t.wrapS = src.wrapS; t.wrapT = src.wrapT;
        n.uniforms.tMap.value = t;
      } else if (n.uniforms?.uColor) {
        const col = n.uniforms.uColor.value, [r, gg, b] = fn(col.r * 255, col.g * 255, col.b * 255, 0, 0, 1, 1);
        col.setRGB(r / 255, gg / 255, b / 255);
      }
      n.name = m.name;
      done.set(m, n);
      return n;
    });
    o.material = Array.isArray(o.material) ? out : out[0];
  });
}

// more saturated and a touch brighter: the same colours, louder
export function vivid(r, g, b) {
  const l = (r + g + b) / 3, s = 1.9, k = 1.18;
  return [r, g, b].map((v) => Math.max(0, Math.min(255, (l + (v - l) * s) * k)));
}

export class HorseModel {
  constructor(horseRoot, { wings = null, fx = null, prefix = 'Horse' } = {}) {
    this.horse = horseRoot;
    this.horse.position.set(0, 0, 0);
    ps1ify(this.horse);
    this.root = new THREE.Group();
    this.root.add(this.horse);
    const H = (n) => this.horse.getObjectByName(`${prefix}_${n}`);
    this.hb = { body: H('Body'), neck: H('Neck'), head: H('Head'), tail: H('Tail'), legs: [0, 1, 2, 3].map((i) => H('Leg' + i)), shins: [0, 1, 2, 3].map((i) => H('Shin' + i)) };
    this.seat = H('Seat')?.position.clone() || V(0, 2.4, 0);
    this.phase = 0;
    this.fx = fx;
    this.wings = [];
    if (wings) for (const s of [-1, 1]) {   // white wings at the shoulders
      const w = wings.clone();   // (extras.glb props come already in PS1 materials)
      const pivot = new THREE.Group();
      pivot.position.set(s * 0.32, this.seat.y - 0.05, 0.55);
      w.scale.set(1.5 * s, 1.5, 1.5);
      pivot.add(w);
      (this.hb.body || this.horse).add(pivot);
      this.wings.push({ pivot, s });
    }
  }

  // sp: ground speed (m/s); fly: 0..1 (wings beat, legs tuck); low: 0..1 (head hung low); rear: 0..1 (up on the hind legs)
  animate(dt, sp, t, { fly = 0, low = 0, flap = 1, rear = 0 } = {}) {
    const hb = this.hb;
    this.phase = (this.phase + dt * Math.max(sp, 0.001) / 3.0) % 1;
    const amp = Math.min(1, sp / 6) * (1 - fly), off = [0, 0.12, 0.55, 0.68];
    hb.legs.forEach((l, i) => {
      const ph = (this.phase + off[i]) * TAU;
      l.rotation.x = Math.sin(ph) * 0.65 * amp - fly * (i < 2 ? 0.7 : -0.6);
      hb.shins[i].rotation.x = Math.max(0, Math.sin(ph + 1.3)) * 1.1 * amp * (i < 2 ? 1 : -0.7) + fly * (i < 2 ? 1.2 : -0.9);
      const down = Math.sin(ph) > 0.85;
      if (down && !this['f' + i] && sp > 2 && !fly) this.onHoof?.(sp);
      this['f' + i] = down;
    });
    if (hb.body) { hb.body.position.y = Math.abs(Math.sin(this.phase * TAU)) * 0.12 * amp; hb.body.rotation.x = Math.sin(this.phase * TAU) * 0.05 * amp; }
    if (hb.neck) hb.neck.rotation.x = Math.sin(this.phase * TAU + 0.6) * 0.12 * amp + Math.sin(t * 1.3) * 0.03 + low * 0.55;
    if (hb.head) hb.head.rotation.x = Math.sin(t * 2.1) * 0.05 + low * 0.35;
    if (hb.tail) { hb.tail.rotation.x = -0.5 * amp + Math.sin(t * 3) * 0.08 + low * 0.3; hb.tail.rotation.z = Math.sin(t * 2.3) * 0.15; }
    if (rear > 0.01 && hb.body) {   // up on the hind legs, forelegs pawing the air
      hb.body.position.y += rear * 0.7; hb.body.position.z -= rear * 0.35; hb.body.rotation.x -= rear * 0.55;
      if (rear > 0.2) {
        hb.legs[0].rotation.x = -0.9 * rear + Math.sin(t * 14) * 0.25 * (rear - 0.2);
        hb.legs[1].rotation.x = -0.9 * rear - Math.sin(t * 14) * 0.25 * (rear - 0.2);
        hb.shins[0].rotation.x = hb.shins[1].rotation.x = 1.2 * Math.min(1.2, rear);
      }
      if (hb.neck) hb.neck.rotation.x -= rear * 0.3;
    }
    for (const w of this.wings) {   // folded on the ground, a slow strong beat in the air
      const beat = fly > 0.05 ? Math.sin(t * 5.5 * flap) * 0.75 : 0;
      w.pivot.rotation.z = w.s * (fly > 0.05 ? 0.15 + beat : -1.25 + 0.05 * Math.sin(t * 2));
      w.pivot.rotation.y = w.s * (fly > 0.05 ? 0.1 : 0.9);
    }
  }
}
