// A heart container to find and take: the game's own heart (the one your health is drawn with), a gold rim and a glow.
import * as THREE from 'three';
import { ps1Mat } from './ps1.js';

export const heartShape = new THREE.Shape();
heartShape.moveTo(0, -0.12);
heartShape.bezierCurveTo(-0.02, -0.08, -0.16, -0.02, -0.14, 0.06);
heartShape.bezierCurveTo(-0.12, 0.14, -0.02, 0.13, 0, 0.06);
heartShape.bezierCurveTo(0.02, 0.13, 0.12, 0.14, 0.14, 0.06);
heartShape.bezierCurveTo(0.16, -0.02, 0.02, -0.08, 0, -0.12);
const geo = new THREE.ShapeGeometry(heartShape, 4);

export function heartModel(world) {
  const g = new THREE.Group();
  const red = new THREE.Mesh(geo, ps1Mat({ color: 0xff3048, emissive: true, side: THREE.DoubleSide }));
  red.scale.setScalar(3.2);
  const back = red.clone(); back.position.z = -0.04;
  const rim = new THREE.Mesh(geo, ps1Mat({ color: 0xffd060, emissive: true, side: THREE.DoubleSide }));
  rim.scale.setScalar(3.8); rim.position.z = -0.02;
  g.add(red, rim, back);
  if (world?.glow) g.add(world.glow(0xff6070, 3.4));
  return g;
}
