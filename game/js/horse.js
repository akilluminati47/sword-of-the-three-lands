// A horse from gharn.glb (Blender-built: Body, Neck, Head, Tail, Leg0-3, Shin0-3, Seat), posed in code: a rotary
// gallop by speed, a walk, the head and tail; optional black wings that fold and beat. Used for Gharn's winged horse and for the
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

const SHAKE = { dur: 1.0, hz: 5.2, amp: 0.55, decay: 3.2 };
const FACE = new THREE.Vector3(0, -0.47, 0.88).normalize(), _qr = new THREE.Quaternion();   // (the head's length, in its own frame)

export class HorseModel {
  constructor(horseRoot, { wings = null, fx = null, prefix = 'Horse' } = {}) {
    this.horse = horseRoot;
    this.horse.position.set(0, 0, 0);
    ps1ify(this.horse);
    this.root = new THREE.Group();
    this.root.add(this.horse);
    const H = (n) => this.horse.getObjectByName(`${prefix}_${n}`);
    this.shakeDir = prefix === 'Pegasus' ? -1 : 1;   // (the winged horse twists its head the other way)
    this.hb = { body: H('Body'), neck: H('Neck'), head: H('Head'), jaw: H('Jaw'), ears: [H('EarL'), H('EarR')], tail: H('Tail'), legs: [0, 1, 2, 3].map((i) => H('Leg' + i)), shins: [0, 1, 2, 3].map((i) => H('Shin' + i)) };
    this.seat = H('Seat')?.position.clone() || V(0, 2.4, 0);
    this.seatNode = H('Seat');   // (on the body: it rises and tips as the horse rears)
    this.phase = 0;
    this.fx = fx;
    this.wings = [];
    if (wings) for (const s of [-1, 1]) {   // black wings on the shoulders, each hand hinged at the wrist
      const w = wings.clone();   // (extras.glb props come already in PS1 materials)
      const pivot = new THREE.Group();
      pivot.position.set(s * WING.at[0], WING.at[1], WING.at[2]);
      w.scale.set(WING.size * s, WING.size, WING.size);
      pivot.add(w);
      (this.hb.body || this.horse).add(pivot);
      this.wings.push({ pivot, s, hand: w.getObjectByName('X_WingHand') });
    }
  }

  shakeHead() { this.shT = 0; }
  flickEar(i) { (this.flk ||= [null, null])[i] = 0; }

  // sp: ground speed (m/s); fly: 0..1 (wings beat, legs tuck); low: 0..1 (head hung low); rear: 0..1 (up on the hind legs);
  // leap: 0 off (else 0 takeoff .. 0.5 top .. 1 landing); kick: 0..1 the legs galloping slowly in the air;
  // chew: 0..1 the lower jaw working (grazing), bite: 0..1 the jaw dropped open; shake: 0..1 a toss of the head
  animate(dt, sp, t, { fly = 0, low = 0, flap = 1, rear = 0, beat = null, leap = 0, kick = 0, chew = 0, bite = 0, shake = 0, air = 0 } = {}) {   // air: its speed through the air (the tail streams on it)   // beat: the wings' phase by hand (0 top .. dn bottom .. 1)
    const hb = this.hb;
    this.phase = (this.phase + dt * Math.max(sp, 0.001) / 3.0) % 1;
    const amp = Math.min(1, sp / 6) * (1 - fly), off = [0, 0.12, 0.55, 0.68];
    hb.legs.forEach((l, i) => {
      const ph = (this.phase + off[i]) * TAU;
      l.rotation.x = Math.sin(ph) * 0.65 * amp - fly * (i < 2 ? 0.7 : -0.6);
      hb.shins[i].rotation.x = Math.max(0, Math.sin(ph + 1.3)) * 1.1 * amp * (i < 2 ? 1 : -0.7) + fly * (i < 2 ? 1.2 : -0.9);
      const down = Math.sin(ph) > 0.85;
      if (down && !this['f' + i] && sp > 2 && !fly && !leap) this.onHoof?.(sp);   // (no hoofbeats in the air: a leap lands with its own thud)
      this['f' + i] = down;
    });
    if (fly > 0 && kick > 0.001) {   // in the air, a carrot spent: the tucked legs run a slow-motion gallop
      this.kickPh = ((this.kickPh || 0) + dt * 0.75) % 1;
      const s = kick * kick * (3 - 2 * kick);
      hb.legs.forEach((l, i) => {
        const ph = (this.kickPh + off[i]) * TAU;
        l.rotation.x += (Math.sin(ph) * 0.75 - l.rotation.x - fly * (i < 2 ? 0.25 : -0.2)) * s;
        hb.shins[i].rotation.x += (Math.max(0, Math.sin(ph + 1.3)) * 1.2 * (i < 2 ? 1 : -0.7) - hb.shins[i].rotation.x) * s;
      });
    }
    if (hb.body) { this.bodyZ0 ??= hb.body.position.z; hb.body.position.y = Math.abs(Math.sin(this.phase * TAU)) * 0.12 * amp; hb.body.position.z = this.bodyZ0; hb.body.rotation.x = Math.sin(this.phase * TAU) * 0.05 * amp; }   // (z set, not nudged: rearing used to walk the body away)
    if (hb.neck) hb.neck.rotation.x = Math.sin(this.phase * TAU + 0.6) * 0.12 * amp + Math.sin(t * 1.3) * 0.03 + low * 0.55;
    if (hb.head) hb.head.rotation.x = Math.sin(t * 2.1) * 0.05 + low * 0.35;
    // a head shake, the way a horse does it: the skull twists back and forth about its own length, quick, dying away
    // (the neck barely moves)
    if (shake && !(this.shT < SHAKE.dur)) this.shakeHead();
    let roll = 0;
    if (this.shT < SHAKE.dur) {
      this.shT += dt;
      const u = this.shT, env = Math.exp(-u * SHAKE.decay) * Math.min(1, u * 14);
      roll = Math.sin(u * Math.PI * 2 * SHAKE.hz) * SHAKE.amp * env * this.shakeDir;
    }
    if (hb.neck) hb.neck.rotation.z = roll * 0.12;
    if (hb.head) {
      hb.head.rotation.set(hb.head.rotation.x, 0, 0);
      if (roll) hb.head.quaternion.multiply(_qr.setFromAxisAngle(FACE, roll));
    }
    // an ear flicks back and round, and comes forward again
    hb.ears?.forEach((ear, i) => {
      if (!ear) return;
      const f = this.flk?.[i];
      let a = 0;
      if (f != null && f < 0.4) { this.flk[i] = f + dt; a = Math.sin(Math.PI * Math.min(1, f / 0.4)); }
      ear.rotation.set(-0.75 * a, 0, (i ? 1 : -1) * 0.35 * a);
    });
    if (hb.jaw) {   // the lower lip and chin, hinged under the cheek: shut at rest, working as it chews, dropped for a bite
      const want = Math.max(bite * 0.3, chew * (0.03 + 0.12 * Math.max(0, Math.sin(t * 6.5))));
      this.jawA = (this.jawA || 0) + (want - (this.jawA || 0)) * (1 - Math.exp(-dt * 18));
      hb.jaw.rotation.x = this.jawA;
    }
    if (hb.tail) {   // it lifts with speed and streams out behind at a gallop, rippling
      const tsp = Math.max(sp, air), tamp = Math.min(1, tsp / 6);   // (in the air its airspeed: the same tail as on the ground)
      const gal = Math.min(1, Math.max(0, (tsp - 6) / 6));
      // faux physics: the ripple runs on its own phase (a rate that follows the speed, never sin(time x rate), which
      // jumped the wave about whenever the speed wobbled), the gallop lift is smoothed, and the pose eases to its target
      const k = 1 - Math.exp(-dt * 4);
      this.tGal = (this.tGal ?? gal) + (gal - (this.tGal ?? gal)) * k;
      const g2 = this.tGal;
      this.tPhX = ((this.tPhX || 0) + dt * (3 + g2 * 9)) % TAU;
      this.tPhZ = ((this.tPhZ || 0) + dt * (2.3 + g2 * 6)) % TAU;
      let wx = 0.35 * tamp + 0.75 * g2 + Math.sin(this.tPhX) * (0.08 + g2 * 0.06) - low * 0.2;   // (+x lifts it out behind)
      const wz = Math.sin(this.tPhZ) * (0.15 - g2 * 0.05);
      if (leap > 0) wx = 0.9 + 0.3 * Math.sin(Math.PI * leap);   // (streams up behind over the leap)
      const e = 1 - Math.exp(-dt * 14);
      this.tX = (this.tX ?? wx) + (wx - (this.tX ?? wx)) * e;
      this.tZ = (this.tZ ?? wz) + (wz - (this.tZ ?? wz)) * e;
      hb.tail.rotation.x = this.tX;
      hb.tail.rotation.z = this.tZ;
    }
    if (leap > 0 && hb.body) {   // a leap: hind legs push off, all four fold up over the top, forelegs reach for the landing
      const tuck = Math.sin(Math.PI * leap), push = Math.max(0, 1 - leap * 2.5), land = Math.max(0, (leap - 0.6) / 0.4);
      [0, 1].forEach((i) => { hb.legs[i].rotation.x = -0.8 * tuck - 0.55 * land - i * 0.08; hb.shins[i].rotation.x = 1.5 * tuck * (1 - land); });
      [2, 3].forEach((i) => { hb.legs[i].rotation.x = 0.55 * tuck - 0.75 * push + (i - 2) * 0.08; hb.shins[i].rotation.x = -1.0 * tuck; });
      hb.body.position.y = 0.08 * tuck;
      hb.body.rotation.x = -0.26 * (1 - 2 * leap);   // (nose up off the ground, down for the landing)
      if (hb.neck) hb.neck.rotation.x += -0.15 * push + 0.2 * land;
    }
    if (rear > 0.01 && hb.body) {   // up on the hind legs, forelegs pawing the air
      hb.body.position.y += rear * 0.7; hb.body.position.z -= rear * 0.35; hb.body.rotation.x -= rear * 0.55;
      if (rear > 0.2) {
        hb.legs[0].rotation.x = -0.9 * rear + Math.sin(t * 14) * 0.25 * (rear - 0.2);
        hb.legs[1].rotation.x = -0.9 * rear - Math.sin(t * 14) * 0.25 * (rear - 0.2);
        hb.shins[0].rotation.x = hb.shins[1].rotation.x = 1.2 * Math.min(1.2, rear);
      }
      if (hb.neck) hb.neck.rotation.x -= rear * 0.3;
    }
    if (!this.wings.length) return;
    // in the air: a long driving downstroke (the leading edge tips down, the hand trails up), then a quick upstroke
    // with the wrist folded back so the hand slips up through the air. On the ground: folded along the flanks.
    const C = WING, u = beat ?? (t * C.rate * flap) % 1, dn = u < C.dn;
    const k = dn ? u / C.dn : (u - C.dn) / (1 - C.dn), e = 0.5 - 0.5 * Math.cos(Math.PI * k), sk = Math.sin(Math.PI * k);
    const A = dn ? C.up + (C.down - C.up) * e : C.down + (C.up - C.down) * e;
    const wristFly = dn ? 0.08 * (1 - e) : sk * 0.8, droop = dn ? 0.22 * sk : -0.32 * sk, twist = dn ? 0.14 * sk : -0.08 * sk;
    const f = fly * fly * (3 - 2 * fly), breathe = Math.sin(t * 1.7) * 0.025;
    for (const w of this.wings) {
      const s = w.s;
      const qFold = Q(AX, C.slope + breathe).multiply(Q(AY, s * (Math.PI / 2 - C.flare))).multiply(Q(AX, -Math.PI / 2 - C.splay));
      const qFly = Q(AY, s * C.sweep).multiply(Q(AZ, s * A)).multiply(Q(AX, twist));
      w.pivot.quaternion.slerpQuaternions(qFold, qFly, f);
      if (w.hand) w.hand.quaternion.copy(Q(AY, C.wrist + (wristFly - C.wrist) * f)).multiply(Q(AZ, droop * f));
    }
  }
}

const AX = V(1, 0, 0), AY = V(0, 1, 0), AZ = V(0, 0, 1);
const Q = (ax, a) => new THREE.Quaternion().setFromAxisAngle(ax, a);
// the wings: root on the shoulder (x, y, z), folded (flare out from the flank, leading edge slope, feathers splayed out
// at the bottom, wrist bent down), in the air (beat up/down angles, sweep back, beats per second, downstroke share)
export const WING = { at: [0.47, 2.42, 0.5], size: 1.2, flare: 0.1, slope: -0.14, splay: 0.12, wrist: 0.9,
  up: 0.85, down: -0.55, sweep: 0.12, rate: 0.85, dn: 0.58 };
