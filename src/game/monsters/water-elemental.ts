import * as THREE from "three";
import { emissiveMat, makeLabel } from "./shared.js";

export function makeWaterElemental(): THREE.Group {
  const g = new THREE.Group();

  const base = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 10, 8),
    emissiveMat(0x00aaff, 0x0055ff, 3.5)
  );
  base.position.y = 0.85;
  const upper = new THREE.Mesh(
    new THREE.SphereGeometry(0.48, 10, 8),
    emissiveMat(0x00ccff, 0x0088ff, 3.5)
  );
  upper.position.y = 1.85;

  const waveMat = emissiveMat(0x44ddff, 0x00aaff, 3);
  const leftWave = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), waveMat);
  leftWave.position.set(-0.88, 1.35, 0);
  const rightWave = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), waveMat);
  rightWave.position.set(0.88, 1.35, 0);

  const dropMat = emissiveMat(0x88eeff, 0x44ccff, 4);
  const dropletL = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), dropMat);
  dropletL.position.set(-0.45, 2.45, 0);
  const dropletR = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), dropMat);
  dropletR.position.set(0.45, 2.45, 0);
  const crest = new THREE.Mesh(
    new THREE.SphereGeometry(0.1, 8, 6),
    emissiveMat(0xaaffff, 0x88ffff, 5)
  );
  crest.position.set(0, 2.65, 0);

  const eyeMat = emissiveMat(0xffffff, 0x88ffff, 8);
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), eyeMat);
  leftEye.position.set(-0.2, 1.92, 0.44);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), eyeMat);
  rightEye.position.set(0.2, 1.92, 0.44);

  const light = new THREE.PointLight(0x0088ff, 4, 6);
  g.add(base, upper, leftWave, rightWave, dropletL, dropletR, crest, leftEye, rightEye, light);
  g.add(makeLabel("WATER ELEMENTAL", 3.4));
  return g;
}
