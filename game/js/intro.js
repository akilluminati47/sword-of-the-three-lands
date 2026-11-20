// The opening, in 3D through the game's own PS1 pipeline: brown specks fly in out of the dark and
// settle onto the swirl emblem (title.glb, Blender-built), it shines, the title fades in, the sword
// from the stone (the hero's own model) drops and sticks in the top with a splat and a flash, and the
// island fades in behind. Everything hangs in front of the title camera.
import * as THREE from 'three';
import { ps1Mat } from './ps1.js';
import { ps1ify } from './puppet.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ease = (t) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;
const DIST = 5.6, BASE = -0.85;   // emblem distance in front of the camera, and where its base sits
// the assembly: specks set off over SPREAD s and each takes FLY s to land; every later beat is shifted by D
const SPREAD = 1.7, FLY = 2.0, D = 1.5;
const SHADES = [0x5a3214, 0x7a4a22, 0x3e200b, 0x96602e, 0x6a3c18];

function fadeable(m) {
  m.transparent = true;
  m.depthWrite = true;
  return m;
}

export class Intro {
  // swirlScene: title.glb's scene; swordProp: player.props.LegendSword (a mesh in rest-pose coords)
  constructor(scene, camera, swirlScene, swordProp, fx, sfx) {
    Object.assign(this, { camera, fx, sfx });
    if (!camera.parent) scene.add(camera);
    const g = this.group = new THREE.Group();
    camera.add(g);
    // the dark, until the island shows through (drawn over the world, under the emblem)
    this.dark = new THREE.Mesh(new THREE.PlaneGeometry(40, 24), ps1Mat({ color: 0x000000, emissive: true, transparent: true, fog: false }));
    this.dark.material.depthTest = false;
    this.dark.material.depthWrite = false;
    this.dark.position.set(0, 0, -DIST - 1.2);
    this.dark.renderOrder = 50;
    g.add(this.dark);
    // the emblem
    const em = swirlScene.getObjectByName('Title_Swirl') || swirlScene.children[0];
    this.em = em.clone();
    ps1ify(this.em);
    this.mats = [];
    this.em.traverse((o) => { if (o.isMesh) { o.material = fadeable(o.material.clone()); o.renderOrder = 60; this.mats.push(o.material); } });
    this.emHolder = new THREE.Group();
    this.emHolder.position.set(0, BASE, -DIST);
    this.emHolder.rotation.x = 0.22;
    this.emHolder.add(this.em);
    g.add(this.emHolder);
    // the specks: points on the emblem's surface they fly to
    this.emHolder.updateMatrixWorld(true);
    const mesh = this.em.isMesh ? this.em : this.em.getObjectByProperty('isMesh', true);
    const geo = mesh.geometry, pos = geo.attributes.position, idx = geo.index;
    const toG = new THREE.Matrix4().copy(this.emHolder.matrix).multiply(this.em.matrix);
    const N = 900, tri = idx ? idx.count / 3 : pos.count / 3;
    this.specks = [];
    const a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0);
    for (let i = 0; i < N; i++) {
      const f = Math.floor(Math.random() * tri) * 3, k = (j) => (idx ? idx.getX(f + j) : f + j);
      a.fromBufferAttribute(pos, k(0)); b.fromBufferAttribute(pos, k(1)); c.fromBufferAttribute(pos, k(2));
      let u = Math.random(), v = Math.random();
      if (u + v > 1) { u = 1 - u; v = 1 - v; }
      const p = a.clone().addScaledVector(b.clone().sub(a), u).addScaledVector(c.clone().sub(a), v).applyMatrix4(toG);
      const dir = V(Math.random() - 0.5, Math.random() - 0.5, Math.random() * 0.4).normalize();
      this.specks.push({ to: p, from: dir.multiplyScalar(5 + Math.random() * 5), spin: 2 + Math.random() * 2.5, delay: Math.random() * SPREAD, size: 0.6 + Math.random() * 0.8 });
    }
    this.inst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.06, 0.06), ps1Mat({ color: 0xffffff, transparent: true, fog: false }), N);
    this.inst.renderOrder = 61;
    this.inst.frustumCulled = false;
    const col = new THREE.Color();
    this.specks.forEach((s, i) => this.inst.setColorAt(i, col.set(SHADES[i % SHADES.length])));
    g.add(this.inst);
    // the sword from the stone: the hero's own blade, centred, long axis up (CHECK: tip must point down;
    // flip with sw.rotation.z = Math.PI if it comes out hilt-down)
    this.sword = new THREE.Group();
    // (the prop is a group of rigid meshes: blade, hilt, gem)
    const sw = new THREE.Group(), parts = [], bb = new THREE.Box3();
    swordProp.traverse((o) => {
      if (!o.isMesh) return;
      const mat = Array.isArray(o.material) ? o.material.map((x) => fadeable(x.clone())) : fadeable(o.material.clone());
      const m = new THREE.Mesh(o.geometry.clone(), mat);
      m.renderOrder = 62;
      m.frustumCulled = false;
      m.geometry.computeBoundingBox();
      bb.union(m.geometry.boundingBox);
      parts.push(m);
      sw.add(m);
    });
    const mid = bb.getCenter(V(0, 0, 0));
    for (const m of parts) m.geometry.translate(-mid.x, -mid.y, -mid.z);
    // the blade sits at a slant in the hand's rest pose: find its long axis (the two points farthest apart)
    // and which end is the tip (the narrow one; the crossguard makes the hilt end wide), then stand it tip-down
    const pts = [];
    for (const m of parts) { const pa = m.geometry.attributes.position; for (let i = 0; i < pa.count; i++) pts.push(V(0, 0, 0).fromBufferAttribute(pa, i)); }
    const far = (from) => pts.reduce((best, p) => (p.distanceToSquared(from) > best.distanceToSquared(from) ? p : best), pts[0]);
    const e1 = far(V(0, 0, 0)), e2 = far(e1), dir = e2.clone().sub(e1).normalize();
    const along = pts.map((p) => p.dot(dir)), lo = Math.min(...along), hi = Math.max(...along), len = hi - lo;
    const spread = (a, b) => { let s = 0; pts.forEach((p, i) => { if (along[i] >= a && along[i] <= b) s = Math.max(s, p.clone().addScaledVector(dir, -along[i]).length()); }); return s; };
    const tipDir = spread(hi - len * 0.35, hi) < spread(lo, lo + len * 0.35) ? dir : dir.clone().negate();
    sw.quaternion.setFromUnitVectors(tipDir, V(0, -1, 0));
    // re-centre along the axis so the stuck height maths holds
    const cc = (lo + hi) / 2;
    for (const m of parts) m.geometry.translate(-dir.x * cc, -dir.y * cc, -dir.z * cc);
    this.swordLen = len;
    this.swordInner = sw;
    this.sword.add(sw);
    this.sword.scale.setScalar(2.3);
    this.sword.visible = false;
    g.add(this.sword);
    // stink puffs
    this.puffs = Array.from({ length: 6 }, (_, i) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xb8d090, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
      s.renderOrder = 63;
      s.userData.ph = i / 6;
      g.add(s);
      return s;
    });
    this.splatMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.07, 0.07), ps1Mat({ color: 0x5a3214, transparent: true, fog: false }), 24);
    this.splatMesh.renderOrder = 63;
    this.splatMesh.frustumCulled = false;
    this.splatMesh.count = 0;
    g.add(this.splatMesh);
    this.splats = [];
    this.t = -1;
    this.done = false;
    this.setOpacity(0);
    this.inst.count = 0;
  }

  setOpacity(o) { for (const m of this.mats) { if (m.uniforms?.uOpacity) m.uniforms.uOpacity.value = o; m.visible = o > 0.002; } }

  // where the sword's middle sits once stuck (its tip in the coil's top)
  stuck() { return V(0.06, BASE + 2.05 + this.swordLen * 2.3 * 0.5 - 0.42, -DIST + 0.25); }

  start() { this.t = 0; this.done = false; this.sfx('wind', { rate: 1.7, vol: 0.5 }); }

  skip() { if (this.t < 0) this.t = 0; this.t = Math.max(this.t, 6.2 + D); this.title?.(); this.music?.(); this.menu?.(); this.done = true; this.pose(0); }

  hide() { this.group.visible = false; this.camera.remove(this.group); }

  update(dt) {
    const t0 = this.t;
    if (this.t >= 0) this.t += dt;
    const at = (s) => t0 < s + D && this.t >= s + D;   // beats after the assembly
    if (t0 < 1.2 && this.t >= 1.2) this.sfx('whoosh', { rate: 0.5, vol: 0.8 });
    if (t0 < 2.4 && this.t >= 2.4) this.sfx('whoosh', { rate: 0.4, vol: 0.6 });
    if (at(2.15)) { this.sfx('splat', { rate: 0.55 }); this.sfx('bonk', { rate: 0.5, vol: 0.6 }); }
    if (at(2.5)) this.sfx('lting', { rate: 0.9, vol: 0.7 });
    if (at(2.7)) this.title?.();
    if (at(3.7)) this.sfx('whoosh', { rate: 1.2 });
    if (at(4.0)) {
      this.sfx('splat', { rate: 0.8 }); this.sfx('slam', { vol: 0.8 }); this.sfx('sword', { vol: 0.8 });
      this.flash?.();
      const tip = this.stuck().add(V(0, -this.swordLen * 2.3 * 0.5, 0));
      for (let i = 0; i < 18; i++) this.splats.push({ p: tip.clone().add(V(0, 0.3, 0)), v: V((Math.random() - 0.5) * 3, 1 + Math.random() * 2.5, (Math.random() - 0.3) * 1.5), life: 0.8 });
    }
    if (at(4.25)) this.music?.();
    if (at(5.4)) { this.menu?.(); this.done = true; }
    this.pose(dt);
  }

  pose(dt) {
    const t0 = Math.max(0, this.t), pre = this.t < 0;
    const t = t0 - D;   // beat time: 2.1 is when the solid emblem takes over
    const dark = pre ? 1 : 1 - ease((t - 4.25) / 1.1);
    this.dark.material.uniforms.uOpacity.value = dark;
    this.dark.visible = dark > 0.002;
    // specks fly in, spiralling, then the solid emblem takes over
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s3 = V(1, 1, 1), p = V(0, 0, 0), up = V(0, 1, 0);
    if (!pre && t < 2.45) {
      this.inst.count = this.specks.length;
      this.specks.forEach((s, i) => {
        const k = ease((t0 - s.delay) / FLY);
        p.copy(s.from).multiplyScalar(1 - k).applyAxisAngle(up, (1 - k) * s.spin).add(s.to);
        if (k <= 0) p.set(0, 0, 50);   // not yet: behind the camera, out of sight
        s3.setScalar(s.size * (k < 1 ? 1 : 1 - Math.min(1, (t - 2.15) / 0.3)));
        q.setFromAxisAngle(up, t0 * 6 + i);
        this.inst.setMatrixAt(i, m.compose(p, q, s3));
      });
      this.inst.instanceMatrix.needsUpdate = true;
    } else this.inst.count = 0;
    this.setOpacity(pre ? 0 : Math.min(1, Math.max(0, (t - 2.1) / 0.3)));
    this.emHolder.rotation.y = pre ? 0 : (1 - ease((t - 2.1) / 1.6)) * 2.2 + Math.sin(t * 0.6) * 0.12;
    for (const mm of this.mats) if (mm.uniforms?.uFlash) mm.uniforms.uFlash.value = t > 2.45 && t < 2.85 ? Math.sin((t - 2.45) / 0.4 * Math.PI) * 0.35 : 0;
    // the sword drops and sticks
    this.sword.visible = !pre && t >= 3.7;
    if (this.sword.visible) {
      const f = Math.min(1, (t - 3.7) / 0.3), end = this.stuck();
      this.sword.position.set(end.x, end.y + (1 - f * f) * 6, end.z);
      this.sword.rotation.set(0, 0, t > 4 && t < 4.4 ? Math.sin((t - 4) * 40) * 0.05 * (4.4 - t) : 0);
    }
    const sh = t > 4 && t < 4.35;
    this.group.position.set(sh ? (Math.random() - 0.5) * 0.12 : 0, sh ? (Math.random() - 0.5) * 0.08 : 0, 0);
    for (const s of this.splats) { s.v.y -= 9 * dt; s.p.addScaledVector(s.v, dt); s.life -= dt; }
    this.splats = this.splats.filter((s) => s.life > 0);
    this.splats.forEach((s, i) => this.splatMesh.setMatrixAt(i, m.compose(s.p, q.identity(), s3.setScalar(1))));
    this.splatMesh.count = this.splats.length;
    this.splatMesh.instanceMatrix.needsUpdate = true;
    // stink puffs rise once the island shows
    this.puffs.forEach((s) => {
      const ph = (t * 0.35 + s.userData.ph) % 1, on = t > 4.6 ? Math.min(1, (t - 4.6) * 0.8) : 0;
      s.position.set(Math.sin(ph * 9 + s.userData.ph * 20) * 0.35 + (s.userData.ph - 0.5) * 0.9, BASE + 2.2 + ph * 1.2, -DIST + 0.2);
      s.scale.setScalar(0.25 + ph * 0.35);
      s.material.opacity = on * Math.sin(ph * Math.PI) * 0.45;
    });
  }
}
