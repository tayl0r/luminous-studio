import * as THREE from "three";
import { emissiveMat, makeLabel } from "./shared.js";

export function makeEarthElemental(): THREE.Group {
  const g = new THREE.Group();
  const rockMat = emissiveMat(0x7a5c3a, 0x4a3520, 1.5);
  const armMat = emissiveMat(0x6a4c2a, 0x3a2c10, 1.5);

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.35, 1.0), rockMat);
  body.position.y = 0.88;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.78, 0.78), rockMat);
  head.position.y = 2.1;
  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.85, 0.48), armMat);
  leftArm.position.set(-1.02, 0.9, 0);
  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.85, 0.48), armMat);
  rightArm.position.set(1.02, 0.9, 0);
  const leftFist = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.5, 0.52), armMat);
  leftFist.position.set(-1.12, 0.25, 0);
  const rightFist = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.5, 0.52), armMat);
  rightFist.position.set(1.12, 0.25, 0);

  const browMat = emissiveMat(0x5a4030, 0x3a2820, 1.2);
  const rockBrow = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.15, 0.25), browMat);
  rockBrow.position.set(0, 2.35, 0.3);

  const eyeMat = emissiveMat(0xff7700, 0xff4400, 6);
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), eyeMat);
  leftEye.position.set(-0.2, 2.12, 0.42);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), eyeMat);
  rightEye.position.set(0.2, 2.12, 0.42);

  g.add(body, head, leftArm, rightArm, leftFist, rightFist, rockBrow, leftEye, rightEye);
  g.add(makeLabel("EARTH ELEMENTAL", 3.2));
  return g;
}
