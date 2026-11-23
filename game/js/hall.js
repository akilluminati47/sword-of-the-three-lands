// Gharn's hall, for a flashback in Elder Bram's telling: a long hallway of braziers and banners, then a dark round hall far above the world (built when the scene
// starts, torn down after), torches on the pillars, his purple banners, Gharn on a dais haranguing a crowd of goblins
// and skeletons who cheer and rattle back. Nothing here plays outside the cutscene.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { ps1Mat } from './ps1.js';
import { puppet, ps1ify } from './puppet.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const HALL_Y = 2000;   // (clear of the keep at 400, the sky base at 800, the grottos at 1300)
const GHARN_CLIPS = ['IdleRelaxed', 'Taunt', 'Point', 'Overhead', 'Raise', 'LockIdle'];

export class GharnHall {
  constructor(scene, fx, grunts, gharnScene, clips, heroRest, glowSprite) {
    Object.assign(this, { scene, fx, grunts, gharnScene, clips, heroRest, glowSprite });
    this.c = V(0, HALL_Y, 0);
    this.built = false;
  }

  build() {
    if (this.built) return;
    this.built = true;
    const g = this.g = new THREE.Group(), c = this.c;
    g.position.copy(c);
    const stone = ps1Mat({ color: 0x3a3546 }), dark = ps1Mat({ color: 0x1c1826 }), purple = ps1Mat({ color: 0x5a2a78 }), iron = ps1Mat({ color: 0x55525e });
    // the shell: a dark dome all round (no sky), a flagged floor, a ring of pillars
    const shell = new THREE.Mesh(new THREE.SphereGeometry(17, 16, 10), ps1Mat({ color: 0x0b0910, side: THREE.BackSide }));
    shell.position.y = 3;
    g.add(shell);
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(13, 13, 0.4, 20), stone);
    floor.position.y = -0.2;
    g.add(floor);
    // the dais at the back, steps up to it, a throne of iron
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 1.2, 12), dark);
    dais.position.set(0, 0.6, -6.5);
    g.add(dais);
    const step = new THREE.Mesh(new THREE.BoxGeometry(3, 0.6, 1.2), dark);
    step.position.set(0, 0.3, -3.2);
    g.add(step);
    const throne = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.5, 1.2), iron);
    seat.position.set(0, 0.25, 0);
    throne.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.6, 0.25), iron);
    back.position.set(0, 1.5, -0.5);
    throne.add(back);
    for (const s of [-1, 1]) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.7, 4), iron); sp.position.set(s * 0.65, 3.1, -0.5); throne.add(sp); }
    throne.position.set(0, 1.2, -8.3);
    g.add(throne);
    // pillars with torches; banners between them
    this.flames = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8, x = Math.sin(a) * 11, z = Math.cos(a) * 11;
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.7, 9, 8), stone);
      p.position.set(x, 4.5, z);
      g.add(p);
      const t = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 5), iron);
      t.position.set(x * 0.93, 2.6, z * 0.93); t.rotation.x = Math.PI;
      g.add(t);
      const f = this.glowSprite(0xff8a30, 1.6);
      f.position.set(x * 0.93, 3.0, z * 0.93);
      g.add(f);
      this.flames.push(f);
      const b = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 4.2), purple);
      const ab = a + Math.PI / 8, bx = Math.sin(ab) * 12.4, bz = Math.cos(ab) * 12.4;
      b.position.set(bx, 5.2, bz); b.lookAt(0, 5.2, 0);
      b.material.side = THREE.DoubleSide;
      g.add(b);
    }
    // the hallway in: from the far door to the hall's mouth, braziers and his banners down both walls
    const HW = 2.4, z0 = 12.5, z1 = 48;
    const corr = (w, h, d, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b); return b; };
    corr(HW * 2 + 0.6, 0.4, z1 - z0, 0, -0.2, (z0 + z1) / 2, stone);                     // floor
    corr(HW * 2 - 1.2, 0.05, z1 - z0, 0, 0.02, (z0 + z1) / 2, purple);                   // the long runner
    for (const s of [-1, 1]) corr(0.6, 6.5, z1 - z0, s * (HW + 0.3), 3.2, (z0 + z1) / 2, dark);   // walls
    corr(HW * 2 + 1.2, 0.5, z1 - z0, 0, 6.4, (z0 + z1) / 2, dark);                       // ceiling
    corr(HW * 2 + 1.2, 6.5, 0.6, 0, 3.2, z1 + 0.3, dark);                                // the far door's wall
    const gold = ps1Mat({ color: 0xc8a040 });
    for (let z = z0 + 2.5, i = 0; z < z1 - 1; z += 4.2, i++) {
      for (const s of [-1, 1]) {
        if (i % 2 === 0) {   // a brazier: a stem, a bowl, a flame
          corr(0.22, 1.1, 0.22, s * (HW - 0.45), 0.55, z, iron);
          const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.22, 0.3, 8), iron);
          bowl.position.set(s * (HW - 0.45), 1.2, z); g.add(bowl);
          const f = this.glowSprite(0xff8a30, 1.3); f.position.set(s * (HW - 0.45), 1.55, z); g.add(f); this.flames.push(f);
        } else {             // a banner on the wall: his purple, a gold bar and his mark
          const b = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 3.6), purple);
          b.position.set(s * (HW - 0.01), 3.6, z); b.rotation.y = -s * Math.PI / 2; b.material.side = THREE.DoubleSide; g.add(b);
          corr(0.08, 0.12, 1.5, s * (HW - 0.04), 5.45, z, gold);
          const mark = new THREE.Mesh(new THREE.CircleGeometry(0.32, 3), gold);
          mark.position.set(s * (HW - 0.03), 3.9, z); mark.rotation.y = -s * Math.PI / 2; g.add(mark);
        }
      }
    }
    this.scene.add(g);
    // Gharn on the dais: his own copy (not the boss's)
    const rig = SkeletonUtils.clone(this.gharnScene).getObjectByName('Rig_gharn');
    rig.removeFromParent();
    rig.position.set(0, 0, 0);
    ps1ify(rig);
    this.gh = puppet(rig, this.clips, this.heroRest, GHARN_CLIPS, ['Taunt', 'Point', 'Overhead', 'Raise']);
    this.ghRig = rig;
    rig.position.copy(c).add(V(0, 1.2, -6));
    rig.rotation.y = 0;   // (facing the hall: +z)
    this.scene.add(rig);
    this.gh.play('IdleRelaxed', 0.01);
    // the crowd: goblins in front, skeletons behind, in a fan facing the dais
    this.crowd = [];
    const spots = [];
    for (let row = 0; row < 3; row++) for (let i = 0; i < 6 + row; i++) {
      const a = (i / (5 + row) - 0.5) * (1.6 + row * 0.15), r = 1.5 + row * 1.6;
      spots.push({ x: Math.sin(a) * r * 2.1, z: -1.4 + row * 1.9 + Math.abs(Math.sin(a)) * 0.8, kind: row === 2 ? 'skeleton' : 'goblin' });
    }
    for (const s of spots) {
      const p = c.clone().add(V(s.x + (Math.random() - 0.5) * 0.4, 0, s.z + (Math.random() - 0.5) * 0.3));
      const yaw = Math.atan2(0 - s.x, -6.5 - s.z);   // (facing the dais)
      const k = this.grunts.spawn(s.kind, p, { yaw });
      if (!k) continue;
      k.yaw = k.e.yaw = yaw; k.root.rotation.y = yaw;
      k.root.position.copy(p);
      k.e.dead = true;   // (props in a cutscene: no lock-on, no hits)
      k.ph = Math.random() * 6;
      this.crowd.push(k);
    }
  }

  // the crowd cheers (or rattles), on and off
  cheer() {
    for (const k of this.crowd) {
      const n = k.kind === 'skeleton' ? (Math.random() < 0.5 ? 'Taunt' : 'Point') : (Math.random() < 0.6 ? 'Cheer' : 'Taunt');
      const d = Math.random() * 400;
      setTimeout(() => k.g.play(n, 0.12), d);
      setTimeout(() => k.g.play('IdleRelaxed', 0.3), d + 1700);
    }
  }

  update(dt, t) {
    if (!this.built) return;
    this.gh.mixer.update(dt);
    for (const k of this.crowd) k.g.mixer.update(dt);
    this.flames.forEach((f, i) => f.scale.setScalar(1.5 + Math.sin(t * 11 + i * 1.7) * 0.15));
    if (Math.random() < dt * 8) {   // embers off the torches
      const f = this.flames[Math.floor(Math.random() * this.flames.length)];
      this.fx.sprite(f.getWorldPosition(V(0, 0, 0)), 0xffa040, { v: V((Math.random() - 0.5) * 0.4, 0.9, (Math.random() - 0.5) * 0.4), life: 0.8, size: 0.12 });
    }
  }

  // the way in: down the hallway (u 0..1) to the room's mouth, looking on to Gharn on his dais
  walkIn(u) {
    const k = u * u * (3 - 2 * u), z = 45 - k * 36;
    return [this.at(0, 2.3 + Math.sin(u * Math.PI) * 0.15, z), this.at(0, 2.2, -6)];
  }

  // where the eye goes: the dais, the crowd
  at(x, y, z) { return this.c.clone().add(V(x, y, z)); }
  gharnHead() { return this.ghRig.position.clone().add(V(0, 2.1, 0)); }

  teardown() {
    if (!this.built) return;
    this.built = false;
    this.scene.remove(this.g);
    this.scene.remove(this.ghRig);
    for (const k of this.crowd) {
      this.scene.remove(k.root);
      this.grunts.enemies.list = this.grunts.enemies.list.filter((e) => e !== k.e);
      this.grunts.list = this.grunts.list.filter((x) => x !== k);
    }
    this.crowd = [];
  }
}
