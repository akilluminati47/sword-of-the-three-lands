// Frame cost: three.js recomputes every object's matrices every frame (r160 Object3D.updateMatrixWorld: compose the
// local matrix, multiply into the world one, force every child to do the same). Thousands of objects here never move,
// so most of that is wasted: it was ~40% of the game's CPU.
//
// The same two functions with one check: an object's local matrix is composed again only when its position, rotation
// or scale changed since it was last composed (by either function); its world matrix only when that happened, its
// parent's world matrix changed, or something asked for it (matrixWorldNeedsUpdate). Anything whose matrix is set by
// hand (matrixAutoUpdate off: props on bones, a flying shield) is still recomputed every frame, exactly as before.
// Nothing looks or moves any differently.
import * as THREE from 'three';

const proto = THREE.Object3D.prototype;
// compose the local matrix if position / rotation / scale changed since the last compose: true if it did
function recompose(o) {
  const p = o.position, q = o.quaternion, s = o.scale;
  let c = o._trs;
  if (c === undefined) c = o._trs = new Float64Array(10).fill(NaN);
  if (c[0] === p.x && c[1] === p.y && c[2] === p.z && c[3] === q._x && c[4] === q._y && c[5] === q._z && c[6] === q._w
    && c[7] === s.x && c[8] === s.y && c[9] === s.z) return false;
  o.matrix.compose(p, q, s);
  c[0] = p.x; c[1] = p.y; c[2] = p.z; c[3] = q._x; c[4] = q._y; c[5] = q._z; c[6] = q._w; c[7] = s.x; c[8] = s.y; c[9] = s.z;
  o.matrixWorldNeedsUpdate = true;
  return true;
}
proto.updateMatrix = function () { recompose(this); };   // (getWorldPosition and Box3 come through here, every frame)
// Hidden groups (the keep, the sky base, the grottos, the ice cave... ~85% of all objects while you're outside) aren't
// drawn, so they're not walked: a hidden one catches up the moment it's shown (anything that moved while it was hidden
// is recomposed then; if its parent moved, it's flagged to recompute). On-demand reads (getWorldPosition, Box3) always
// compute fresh anyway.
proto.updateMatrixWorld = function (force) {
  if (this.visible === false && this.parent !== null) { if (force) this.matrixWorldNeedsUpdate = true; return; }
  if (this.matrixAutoUpdate) recompose(this);
  else this.matrixWorldNeedsUpdate = true;   // (set by hand: recomputed every frame, as three always did)
  if (this.matrixWorldNeedsUpdate || force) {
    if (this.parent === null) this.matrixWorld.copy(this.matrix);
    else this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
    this.matrixWorldNeedsUpdate = false;
    force = true;
  }
  const children = this.children;
  for (let i = 0, l = children.length; i < l; i++) {
    const child = children[i];
    if (child.matrixWorldAutoUpdate === true || force === true) child.updateMatrixWorld(force);
  }
};
