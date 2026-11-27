// Shots: seeds, stingers, ice shards, goblin arrows. The shield or a sword swing sends them back.
// The hero's arrows (friendly) fly the same way and hit bugs, bosses and the keep's targets.
import * as THREE from 'three';
import { ps1Mat } from './ps1.js';

const REFLECTED = { dmg: 2, kb: 6, arc: 360, range: 1, tech: true, reflected: true };
export const ARROW = { dmg: 2, kb: 3, arc: 360, range: 1, arrow: true };

export class Projectiles {
  constructor(scene, world, fx, T) {
    this.world = world;
    this.fx = fx;
    this.list = Array.from({ length: 64 }, () => {
      const g = new THREE.Group();
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), ps1Mat({ emissive: true, fog: false }));
      core.scale.set(1, 1, 1.8);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      glow.scale.setScalar(0.9);
      g.add(core, glow);
      g.visible = false;
      scene.add(g);
      return { g, core, glow, arrow: null, pos: new THREE.Vector3(), vel: new THREE.Vector3(), alive: false };
    });
  }

  // arrow: true draws the arrow model (set this.arrowModel); friendly: the hero's shot
  fire(pos, vel, { color = 0xffffff, grav = 0, dmg = 1, owner = null, r = 0.3, heavy = false, life = 4, arrow = false, friendly = false, fire = false, ghost = false } = {}) {
    const p = this.list.find((x) => !x.alive);
    if (!p) return null;
    Object.assign(p, { ts: 1, _prev: null, alive: true, grav, dmg, owner, r, heavy, life, reflected: false, friendly, color, fire, ghost, trail: 0, isArrow: arrow && !!this.arrowModel });
    p.pos.copy(pos);
    p.vel.copy(vel);
    p.core.material.uniforms.uColor.value.set(color);
    p.glow.material.color.set(color);
    if (p.isArrow && !p.arrow) { p.arrow = this.arrowModel.clone(); p.arrow.scale.setScalar(1.3); p.g.add(p.arrow); }
    if (p.arrow) p.arrow.visible = p.isArrow;
    p.core.visible = !p.isArrow;
    p.glow.scale.setScalar(p.isArrow ? 0.45 : 0.9);
    p.g.visible = true;
    p.g.position.copy(pos);
    return p;
  }

  pop(p, sparks = true) {
    p.alive = false;
    p.g.visible = false;
    if (sparks) this.fx.sparks(p.pos.clone(), p.color, 6, 3);
  }

  reflect(p, toward) {
    p.reflected = true;
    p.grav = 0;
    p.life = 3;
    const tgt = toward && !toward.dead ? toward.center : p.pos.clone().sub(p.vel);
    const dir = tgt.clone().sub(p.pos).normalize();
    p.vel.copy(dir.multiplyScalar(Math.max(17, p.vel.length() * 1.4)));
    p.color = 0xfff2a0;
    p.core.material.uniforms.uColor.value.set(p.color);
    p.glow.material.color.set(p.color);
    this.fx.sparks(p.pos.clone(), 0xffffff, 8, 5);
    this.onDeflect?.(p);
  }

  // a sword swing in its hit window bats shots back
  swordDeflect(player, move, enemies) {
    let n = 0;
    const fx = Math.sin(player.facing), fz = Math.cos(player.facing);
    for (const p of this.list) {
      if (!p.alive || p.reflected || p.friendly) continue;
      const dx = p.pos.x - player.pos.x, dz = p.pos.z - player.pos.z, d = Math.hypot(dx, dz);
      if (d > move.range + 0.5 || Math.abs(p.pos.y - player.pos.y - 0.6) > 1.6) continue;
      if (move.arc < 360 && d > 0.5 && (dx * fx + dz * fz) / d < Math.cos((move.arc * Math.PI) / 360)) continue;
      const to = p.owner && !p.owner.dead ? p.owner : enemies.nearest(player.pos, 25);
      this.reflect(p, to);
      n++;
    }
    return n;
  }

  update(dt0, player, enemies) {
    const w = this.world;
    for (const p of this.list) {
      if (!p.alive) continue;
      const dt = dt0 * (p.ts ?? 1);   // (one shot slowed on its own: the archery's arrow camera; the rest of the world runs on)
      p.life -= dt;
      p.vel.y -= p.grav * dt;
      p.pos.addScaledVector(p.vel, dt);
      p.g.position.copy(p.pos);
      p.core.lookAt(p.pos.clone().add(p.vel));
      if (p.isArrow) p.arrow.lookAt(p.pos.clone().add(p.vel));
      p.trail += dt;
      if (p.trail > 0.04) { p.trail = 0; this.fx.sprite(p.pos.clone(), p.color, { life: p.isArrow ? 0.12 : 0.22, size: p.isArrow ? 0.18 : 0.35 }); }
      if (p.fire && Math.random() < dt * 45) this.fx.sprite(p.pos.clone(), Math.random() < 0.5 ? 0xff7020 : 0xffc040, { v: new THREE.Vector3(0, 1.2, 0), life: 0.3, size: 0.32 });
      if (p.life <= 0) { this.pop(p, false); continue; }
      if (p.ghost) {   // (another hero's shot, seen here: it flies and lands; it never strikes, their game sends its hits)
        if (p.pos.y < w.ground(p.pos.x, p.pos.z, p.pos.y + 0.3) || w.pointSolid(p.pos) || enemies.list.some((e) => !e.dead && e.state !== 'dying' && p.pos.distanceTo(e.center) < e.T.r * e.T.scale + 0.35)) this.pop(p);
        continue;
      }
      if (p.friendly && this.onArrow?.(p)) { this.pop(p); continue; }   // the keep's eye switches, torches, ghosts
      if (p.pos.y < w.ground(p.pos.x, p.pos.z, p.pos.y + 0.3) || w.pointSolid(p.pos)) { if (p.friendly) this.onSolid?.(p); this.pop(p); continue; }   // (onSolid: a fire arrow into a crystal)
      if (!p.reflected && !p.friendly) {
        const c = player.pos.clone().add(new THREE.Vector3(0, 0.6, 0));
        if (!player.dead && p.pos.distanceTo(c) < 0.45 + p.r) {
          const r = player.hurt(p.dmg, p.pos.clone().sub(p.vel.clone().normalize()), p.heavy);
          if (r === 'blocked') this.reflect(p, p.owner);
          else if (r) this.pop(p);
        }
      } else {
        for (const e of enemies.list) {
          if (e.dead || e.state === 'dying') continue;
          if (p.pos.distanceTo(e.center) < e.T.r * e.T.scale + 0.35) {
            enemies.hit(e, { pos: p.pos.clone().sub(p.vel.clone().normalize()), facing: 0 }, p.friendly ? { ...ARROW, dmg: p.dmg, fire: p.fire } : REFLECTED, 0);
            if (p.friendly) this.onArrowHit?.(e, p); else this.onReflectHit?.(e, p);
            this.pop(p);
            break;
          }
        }
      }
    }
  }
}
