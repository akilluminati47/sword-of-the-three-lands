// Ground shadows under every foe and boss: a dark blob shaped to the body (a circle for the small and the upright, a pill
// along the long ones: the boar, the maw, a horse), lying on whatever floor is under it, shrinking as it leaves the
// ground. One pass over the enemy list each frame; far ones are skipped.
import * as THREE from 'three';
import { ps1Mat } from './ps1.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

// a flat pill L long (along +z) and W wide; L == W is a circle
const geos = new Map();
export function pillGeometry(L, W) {
  const key = `${L.toFixed(2)}x${W.toFixed(2)}`;
  if (geos.has(key)) return geos.get(key);
  const r = W / 2, h = Math.max(0, (L - W) / 2), s = new THREE.Shape();
  s.absarc(0, h, r, 0, Math.PI, false);
  s.absarc(0, -h, r, Math.PI, Math.PI * 2, false);
  const g = new THREE.ShapeGeometry(s, 8).rotateX(-Math.PI / 2);
  geos.set(key, g);
  return g;
}
const mats = new Map();
export function shadowMat(op = 0.45) {
  if (mats.has(op)) return mats.get(op);
  const m = ps1Mat({ color: 0x000000, transparent: true, opacity: op, fog: false });
  m.polygonOffset = true; m.polygonOffsetFactor = -3; m.depthWrite = false;
  mats.set(op, m);
  return m;
}

// [length, width, opacity] for a foe: by its kind, sized from its body
function shape(e) {
  const T = e.T, r = (T.r || 0.4) * (T.scale || 1);
  if (!e.isBoss) { const d = r * (T.shell === 'ice' ? 1.45 : T.build === 'crab' ? 2.4 : 2.1); return [d, d, T.fly ? 0.3 : 0.45]; }   // (crabs: a little wider; the ice crab's reach is wider than its body)
  switch (e.kind) {
    case 'goblin': case 'archer': return [0.72, 0.72, 0.45];
    case 'skeleton': return [0.85, 0.85, 0.45];
    case 'beast': {
      const k = e.boss?.kind;
      return k === 'boar' ? [r * 2.6, r * 1.3, 0.5] : k === 'maw' ? [r * 2.9, r * 1.15, 0.5] : [r * 2.2, r * 1.5, 0.5];
    }
    case 'boss': return [3.8, 2.8, 0.5];   // the Carapace Thief: a broad shell
    case 'ghost': return [1.1, 1.1, 0.22];   // (floating: faint)
    case 'rider': return null;   // (Gharn's horse: measured from the model, below)
    case 'gharn': return [1.3, 1.3, 0.45];
    case 'warlord': return [1.7, 1.7, 0.45];
    case 'wisp': return [2.0, 2.0, 0.25];
    case 'shell': return [3.4, 2.8, 0.5];
    case 'shade': return [0.7, 0.7, 0.45];
    case 'folk': return [0.72, 0.72, 0.42];   // villagers (Ollo is broader, the kids smaller)
    case 'ollo': return [0.95, 0.95, 0.42];
    case 'kid': return [0.52, 0.52, 0.42];
    case 'parasol': { const s = measure(e.root); const d = Math.max(1.2, Math.max(s[0], s[1]) * 0.95); return [d, d, 0.3]; }   // (its canopy, soft)
    default: return [r * 2, r * 2, 0.45];
  }
}

// the horse under Gharn: its length and width off the model, facing +z
function measure(root) {
  const ry = root.rotation.y;
  root.rotation.y = 0;
  root.updateMatrixWorld(true);
  const s = new THREE.Box3().setFromObject(root).getSize(V(0, 0, 0));
  root.rotation.y = ry;
  root.updateMatrixWorld(true);
  const L = Math.max(1.8, s.z * 0.9);
  return [L, Math.max(0.9, L * 0.42), 0.5];
}

const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };

export class Shadows {
  constructor(scene, world) {
    this.scene = scene; this.world = world;
    this.map = new Map();   // foe -> mesh
    this._d = V(0, 0, 0); this._q = new THREE.Quaternion(); this._qy = new THREE.Quaternion();
  }

  update(list, eye, far = 70) {
    const seen = new Set();
    for (const e of list) {
      seen.add(e);
      let m = this.map.get(e);
      const on = e.root && !e.removed && shown(e.root) && !(e.kind === 'beast' && e.boss?.state === 'under') && e.pos.distanceTo(eye) < far;
      if (!on) { if (m) m.visible = false; continue; }
      if (!m) {
        const sh = shape(e) || measure(e.root);
        m = new THREE.Mesh(pillGeometry(sh[0], sh[1]), shadowMat(sh[2]));
        m.renderOrder = 3;
        this.scene.add(m);
        this.map.set(e, m);
      }
      const { g, s } = this.world.groundSolid(e.pos.x, e.pos.z, e.pos.y + 0.3);
      const n = this.world.normalAt(e.pos.x, e.pos.z, s);
      e.root.getWorldDirection(this._d);
      m.position.set(e.pos.x, g, e.pos.z).addScaledVector(n, e.kind === 'ollo' || e.kind === 'parasol' ? 0.1 : 0.03);   // (Ollo and his parasol: over the carpet)
      m.quaternion.setFromUnitVectors(UP, n).multiply(this._qy.setFromAxisAngle(UP, Math.atan2(this._d.x, this._d.z)));
      m.scale.setScalar(Math.min(1, Math.max(0.35, 1 - (e.pos.y - g) * 0.12)));
      m.visible = e.pos.y - g < 12;
    }
    for (const [e, m] of this.map) if (!seen.has(e)) { this.scene.remove(m); this.map.delete(e); }
  }
}
