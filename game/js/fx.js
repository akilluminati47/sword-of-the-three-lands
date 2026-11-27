// Eye candy: shatter shards, sparks, goo splats, shockwave rings, dust, motes, sword trail, screen shake.
import * as THREE from 'three';
import { ps1Mat, U } from './ps1.js';

const rnd = (a, b) => a + Math.random() * (b - a);

export class Fx {
  constructor(scene, world, T) {
    this.scene = scene;
    this.world = world;
    this.T = T;
    this.shake = 0;

    // shards: one instanced mesh, coloured per instance
    this.SN = 360;
    this.shardMesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.075, 0), ps1Mat({ emissive: false }), this.SN);
    this.shardMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.SN * 3), 3);
    this.shardMesh.frustumCulled = false;
    this.shards = Array.from({ length: this.SN }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), s: 1 }));
    this.si = 0;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < this.SN; i++) this.shardMesh.setMatrixAt(i, zero);
    scene.add(this.shardMesh);

    // additive glow sprites (sparks, dust, motes)
    this.sprites = Array.from({ length: 280 }, () => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      s.visible = false;
      s.userData = { v: new THREE.Vector3(), life: 0, max: 1, size: 0.3, grav: 0, home: null, die: -1e9 };
      scene.add(s);
      return s;
    });
    this.spi = 0;

    // shockwave rings
    this.rings = Array.from({ length: 10 }, () => {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.75, 1, 28).rotateX(-Math.PI / 2),
        ps1Mat({ emissive: true, transparent: true, additive: true, side: THREE.DoubleSide, fog: false }));
      m.visible = false;
      m.userData = { life: 0, max: 0.5, size: 3 };
      m.renderOrder = 4;
      scene.add(m);
      return m;
    });
    this.ri = 0;

    // ripples on water: thin low-poly rings that spread on the surface and fade (additive: light off the water)
    this.ripples = Array.from({ length: 32 }, () => {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.84, 1, 16, 1).rotateX(-Math.PI / 2),
        ps1Mat({ color: 0xd8f0ff, emissive: true, transparent: true, additive: true, side: THREE.DoubleSide }));
      m.visible = false;
      m.userData = { life: 0, max: 1, size: 1, op: 0.5, delay: 0 };
      m.renderOrder = 3;
      scene.add(m);
      return m;
    });
    this.rpi = 0;

    // goo splats
    this.splats = Array.from({ length: 36 }, () => {
      const pts = [];
      for (let i = 0; i < 11; i++) { const a = (i / 11) * Math.PI * 2, r = rnd(0.5, 1.0); pts.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r)); }
      const g = new THREE.ShapeGeometry(new THREE.Shape(pts)).rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(g, ps1Mat({ transparent: true, opacity: 0.85 }));
      m.material.polygonOffset = true;
      m.material.polygonOffsetFactor = -2;
      m.visible = false;
      m.userData = { life: 0 };
      m.renderOrder = 2;
      scene.add(m);
      return m;
    });
    this.spl = 0;

    // sword trail ribbon
    this.TN = 12;
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.TN * 2 * 3), 3));
    tg.setAttribute('a', new THREE.BufferAttribute(new Float32Array(this.TN * 2), 1));
    const idx = [];
    for (let i = 0; i < this.TN - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    tg.setIndex(idx);
    this.trailMat = new THREE.ShaderMaterial({
      uniforms: { uCol: { value: new THREE.Color(0.75, 0.95, 1.0) }, uOn: { value: 0 } },
      vertexShader: 'attribute float a; varying float vA; void main(){ vA = a; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 uCol; uniform float uOn; varying float vA; void main(){ gl_FragColor = vec4(uCol * vA * uOn, 1.0); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    this.trail = new THREE.Mesh(tg, this.trailMat);
    this.trail.frustumCulled = false;
    this.trail.renderOrder = 5;
    scene.add(this.trail);
    this.trailPts = [];
  }

  // the floor under p: the terrain outdoors; up in the keep, the sky base or a grotto, the floor itself
  floor(p) { return p.y > 300 ? this.world.ground(p.x, p.z, p.y + 0.5) : this.world.terrain(p.x, p.z); }

  sprite(p, color, { v = null, life = 0.4, size = 0.3, grav = 0, add = true, home = null, die = -1e9 } = {}) {
    const s = this.sprites[this.spi++ % this.sprites.length];
    s.position.copy(p);
    s.material.color.set(color);
    s.material.blending = add ? THREE.AdditiveBlending : THREE.NormalBlending;
    s.material.opacity = 1;
    const u = s.userData;
    u.v.copy(v || new THREE.Vector3());
    u.life = u.max = life;
    u.size = size;
    u.grav = grav;
    u.home = home;
    u.die = die;   // (a drop that falls back under the water's surface is gone)
    s.scale.setScalar(size);
    s.visible = true;
    return s;
  }

  sparks(p, color = 0xfff2b0, n = 10, speed = 6) {
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3(rnd(-1, 1), rnd(-0.2, 1), rnd(-1, 1)).normalize().multiplyScalar(rnd(speed * 0.4, speed));
      this.sprite(p, color, { v, life: rnd(0.15, 0.35), size: rnd(0.12, 0.28), grav: 6 });
    }
    this.sprite(p, 0xffffff, { life: 0.12, size: 1.1 });
  }

  dust(p, n = 4, color = 0xc9b48a) {
    for (let i = 0; i < n; i++) {
      this.sprite(p.clone().add(new THREE.Vector3(rnd(-0.2, 0.2), 0.05, rnd(-0.2, 0.2))), color,
        { v: new THREE.Vector3(rnd(-0.6, 0.6), rnd(0.3, 0.9), rnd(-0.6, 0.6)), life: rnd(0.35, 0.6), size: rnd(0.3, 0.5), add: false });
    }
  }

  // a ring spreading on water at height y (delay: a second ring after the first)
  ripple(x, y, z, size = 1.2, life = 1.0, op = 0.5, delay = 0) {
    const r = this.ripples[this.rpi++ % this.ripples.length], u = r.userData;
    r.position.set(x, y + 0.025, z);
    u.life = u.max = life; u.size = size; u.op = op; u.delay = delay;
    r.scale.setScalar(0.12);
    r.material.uniforms.uOpacity.value = 0;
    r.visible = true;
  }
  // water thrown up where p meets the surface (y): drops that arc and fall back in, a flash on the water, rings.
  // power: a step 0.4, a run 0.7, a roll or a swing 1-1.3, a landing or a hammer up to 2.5. dir: thrown that way
  splash(p, y, power = 1, dir = null) {
    const n = Math.round(3 + power * 6), dx = dir ? dir.x : 0, dz = dir ? dir.z : 0;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, out = rnd(0.4, 1.3) * (0.6 + power * 0.5);
      const v = new THREE.Vector3(Math.cos(a) * out + dx * power * 1.6, rnd(1.6, 3.2) * (0.55 + power * 0.35), Math.sin(a) * out + dz * power * 1.6);
      this.sprite(new THREE.Vector3(p.x + Math.cos(a) * 0.15, y + 0.06, p.z + Math.sin(a) * 0.15), i % 3 ? 0xcfeaff : 0xffffff,
        { v, life: rnd(0.35, 0.65), size: rnd(0.07, 0.15) * (0.75 + power * 0.25), grav: 10, die: y - 0.02 });
    }
    this.sprite(new THREE.Vector3(p.x, y + 0.12, p.z), 0xe8f6ff, { life: 0.14, size: 0.35 + power * 0.3 });
    this.ripple(p.x, y, p.z, 0.7 + power * 0.8, 0.85 + power * 0.25, 0.5);
    if (power >= 1) this.ripple(p.x, y, p.z, 0.5 + power * 0.55, 1.1, 0.32, 0.18);
  }
  // snow or sand kicked up from p: a soft cloud that hangs a moment, and grains that fall straight back
  puff(p, color, power = 1, dir = null) {
    const n = Math.round(2 + power * 3), dx = dir ? dir.x : 0, dz = dir ? dir.z : 0;
    { const a = U.uAmb.value, sc = U.uSunCol.value, lit = Math.min(1, (a.r + a.g + a.b) / 3 * 1.15 + (sc.r + sc.g + sc.b) / 3 * 0.45); color = new THREE.Color(color).multiplyScalar(lit); }   // (lit as the ground is: no glowing snow in a storm)
    for (let i = 0; i < n; i++) {
      this.sprite(p.clone().add(new THREE.Vector3(rnd(-0.22, 0.22), 0.06, rnd(-0.22, 0.22))), color,
        { v: new THREE.Vector3(rnd(-0.6, 0.6) * power + dx * power, rnd(0.35, 0.9) * (0.6 + power * 0.4), rnd(-0.6, 0.6) * power + dz * power), life: rnd(0.45, 0.8), size: rnd(0.2, 0.34) * (0.7 + power * 0.3), grav: 0.8, add: false });
    }
    for (let i = 0; i < n; i++) {
      this.sprite(p.clone().add(new THREE.Vector3(0, 0.05, 0)), color,
        { v: new THREE.Vector3(rnd(-1.4, 1.4) * power + dx * power * 1.5, rnd(1.4, 2.8) * (0.5 + power * 0.4), rnd(-1.4, 1.4) * power + dz * power * 1.5), life: rnd(0.3, 0.45), size: rnd(0.05, 0.09), grav: 10, add: false, die: p.y - 0.02 });
    }
  }

  ring(p, color = 0xfff0c0, size = 3.5, life = 0.45) {
    const r = this.rings[this.ri++ % this.rings.length];
    r.position.set(p.x, this.floor(p) + 0.08, p.z);
    r.material.uniforms.uColor.value.set(color);
    r.userData.life = r.userData.max = life;
    r.userData.size = size;
    r.scale.setScalar(0.1);
    r.visible = true;
  }

  splat(p, color, size = 1) {
    const s = this.splats[this.spl++ % this.splats.length];
    s.position.set(p.x, this.floor(p) + 0.04, p.z);
    s.rotation.y = Math.random() * Math.PI * 2;
    s.scale.setScalar(size * rnd(0.7, 1.1));
    s.material.uniforms.uColor.value.set(color);
    s.material.uniforms.uOpacity.value = 0.85;
    s.userData.life = 10;
    s.visible = true;
  }

  // burst an enemy into coloured shards
  shatter(p, colors, n = 22, power = 5) {
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const k = this.si++ % this.SN, s = this.shards[k];
      s.p.copy(p).add(new THREE.Vector3(rnd(-0.2, 0.2), rnd(0, 0.3), rnd(-0.2, 0.2)));
      s.v.set(rnd(-1, 1), rnd(0.6, 1.6), rnd(-1, 1)).normalize().multiplyScalar(rnd(power * 0.5, power));
      s.r.set(rnd(0, 6), rnd(0, 6), rnd(0, 6));
      s.w.set(rnd(-14, 14), rnd(-14, 14), rnd(-14, 14));
      s.s = rnd(0.7, 1.8);
      s.life = rnd(1.0, 1.6);
      this.shardMesh.setColorAt(k, c.set(colors[i % colors.length]));
    }
    this.shardMesh.instanceColor.needsUpdate = true;
  }

  motes(p, target, n = 5, color = 0x9fffe0) {
    for (let i = 0; i < n; i++) {
      this.sprite(p.clone().add(new THREE.Vector3(rnd(-0.3, 0.3), rnd(0.2, 0.6), rnd(-0.3, 0.3))), color,
        { v: new THREE.Vector3(rnd(-1.5, 1.5), rnd(2, 4), rnd(-1.5, 1.5)), life: 1.4, size: 0.22, home: target });
    }
  }

  // the legendary blade leaves a gold trail; the old one a pale blue
  setTrail(legend) { this.trailMat.uniforms.uCol.value.set(legend ? 0xffd870 : 0xbff2ff).multiplyScalar(legend ? 1.5 : 1); }

  // another sword trail of its own (each other hero in co-op swings one): push(base, tip, on) each frame, color(legend)
  makeTrail() {
    const TN = this.TN, tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TN * 2 * 3), 3));
    tg.setAttribute('a', new THREE.BufferAttribute(new Float32Array(TN * 2), 1));
    tg.setIndex(this.trail.geometry.index.clone());
    const mat = this.trailMat.clone(); mat.uniforms.uOn.value = 0;
    const mesh = new THREE.Mesh(tg, mat); mesh.frustumCulled = false; mesh.renderOrder = 5; this.scene.add(mesh);
    const pts = [], pos = tg.attributes.position, a = tg.attributes.a;
    return {
      mesh,
      color: (legend) => mat.uniforms.uCol.value.set(legend ? 0xffd870 : 0xbff2ff).multiplyScalar(legend ? 1.5 : 1),
      push: (base, tip, on) => {
        mat.uniforms.uOn.value += ((on ? 1 : 0) - mat.uniforms.uOn.value) * (on ? 1 : 0.25);
        pts.unshift([base.clone(), tip.clone()]); if (pts.length > TN) pts.pop();
        for (let i = 0; i < TN; i++) {
          const [b, t] = pts[Math.min(i, pts.length - 1)], f = (1 - i / (TN - 1)) ** 1.6;
          pos.setXYZ(i * 2, b.x, b.y, b.z); pos.setXYZ(i * 2 + 1, t.x, t.y, t.z); a.setX(i * 2, f * 0.15); a.setX(i * 2 + 1, f * 0.95);
        }
        pos.needsUpdate = a.needsUpdate = true;
      },
      dispose: () => { this.scene.remove(mesh); tg.dispose(); mat.dispose(); },
    };
  }

  // sword trail: call each frame with blade base/tip (world) and whether it should draw
  trailPush(base, tip, on) {
    this.trailMat.uniforms.uOn.value += ((on ? 1 : 0) - this.trailMat.uniforms.uOn.value) * (on ? 1 : 0.25);
    this.trailPts.unshift([base.clone(), tip.clone()]);
    if (this.trailPts.length > this.TN) this.trailPts.pop();
    const pos = this.trail.geometry.attributes.position, a = this.trail.geometry.attributes.a;
    for (let i = 0; i < this.TN; i++) {
      const [b, t] = this.trailPts[Math.min(i, this.trailPts.length - 1)];
      pos.setXYZ(i * 2, b.x, b.y, b.z);
      pos.setXYZ(i * 2 + 1, t.x, t.y, t.z);
      const f = (1 - i / (this.TN - 1)) ** 1.6;
      a.setX(i * 2, f * 0.15);
      a.setX(i * 2 + 1, f * 0.95);
    }
    pos.needsUpdate = a.needsUpdate = true;
  }

  update(dt, camera) {
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
    let dirty = false;
    for (let i = 0; i < this.SN; i++) {
      const s = this.shards[i];
      if (s.life <= 0) continue;
      s.life -= dt;
      s.v.y -= 16 * dt;
      s.p.addScaledVector(s.v, dt);
      const g = (s.p.y > 300 ? this.world.ground(s.p.x, s.p.z, s.p.y + 0.3) : this.world.terrain(s.p.x, s.p.z)) + 0.04;
      if (s.p.y < g) { s.p.y = g; s.v.y = Math.abs(s.v.y) * 0.35; s.v.x *= 0.6; s.v.z *= 0.6; s.w.multiplyScalar(0.6); }
      s.r.x += s.w.x * dt; s.r.y += s.w.y * dt; s.r.z += s.w.z * dt;
      const k = s.life > 0 ? s.s * Math.min(1, s.life / 0.4) : 0;
      m4.compose(s.p, q.setFromEuler(s.r), sc.setScalar(k));
      this.shardMesh.setMatrixAt(i, m4);
      dirty = true;
    }
    if (dirty) this.shardMesh.instanceMatrix.needsUpdate = true;

    for (const s of this.sprites) {
      if (!s.visible) continue;
      const u = s.userData;
      u.life -= dt;
      if (u.life <= 0) { s.visible = false; continue; }
      if (u.home) {
        const t = u.home();
        const d = t.clone().sub(s.position);
        if (u.max - u.life > 0.45) u.v.lerp(d.normalize().multiplyScalar(14), 1 - Math.exp(-dt * 8));
        if (s.position.distanceTo(t) < 0.35) { u.life = 0; s.visible = false; continue; }
      } else u.v.y -= u.grav * dt;
      s.position.addScaledVector(u.v, dt);
      if (s.position.y < u.die && u.v.y < 0) { u.life = 0; s.visible = false; continue; }
      const f = u.life / u.max;
      s.material.opacity = Math.min(1, f * 1.6);
      s.scale.setScalar(u.size * (u.home ? 1 : 0.4 + 0.6 * f));
    }

    for (const r of this.rings) {
      if (!r.visible) continue;
      const u = r.userData;
      u.life -= dt;
      if (u.life <= 0) { r.visible = false; continue; }
      const f = 1 - u.life / u.max;
      r.scale.setScalar(0.2 + u.size * (1 - (1 - f) ** 3));
      r.material.uniforms.uOpacity.value = 1 - f;
    }

    for (const r of this.ripples) {
      if (!r.visible) continue;
      const u = r.userData;
      if (u.delay > 0) { u.delay -= dt; continue; }
      u.life -= dt;
      if (u.life <= 0) { r.visible = false; continue; }
      const f = 1 - u.life / u.max;
      r.scale.setScalar(0.12 + u.size * (1 - (1 - f) ** 2.2));
      r.material.uniforms.uOpacity.value = u.op * Math.min(1, f * 6) * (1 - f);
    }

    for (const s of this.splats) {
      if (!s.visible) continue;
      s.userData.life -= dt;
      s.material.uniforms.uOpacity.value = Math.min(0.85, s.userData.life * 0.4);
      if (s.userData.life <= 0) s.visible = false;
    }

    // screen shake (decays)
    if (this.shake > 0) {
      const a = this.shake * 0.12;
      camera.position.x += rnd(-a, a);
      camera.position.y += rnd(-a, a);
      camera.position.z += rnd(-a, a);
      this.shake = Math.max(0, this.shake - dt * 3.5);
    }
  }
}
