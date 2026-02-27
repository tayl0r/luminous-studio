import * as THREE from "three";
import { emissiveMat, makeLabel } from "./shared.js";

export function makeGhost(): THREE.Group {
  const g = new THREE.Group();
  const ghostMat = emissiveMat(0xddeeff, 0x99bbff, 3);

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), ghostMat);
  body.position.y = 0.85;
  body.scale.set(1.0, 1.7, 1.0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 9, 7), ghostMat);
  head.position.y = 2.0;

  const leftArm = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), ghostMat);
  leftArm.position.set(-0.7, 1.55, 0);
  leftArm.scale.set(1, 1.6, 1);
  const rightArm = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), ghostMat);
  rightArm.position.set(0.7, 1.55, 0);
  rightArm.scale.set(1, 1.6, 1);

  const tailL = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), ghostMat);
  tailL.position.set(-0.28, 0.22, 0);
  tailL.scale.set(0.8, 1.5, 0.8);
  const tailR = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), ghostMat);
  tailR.position.set(0.22, 0.2, 0);
  tailR.scale.set(0.7, 1.4, 0.7);
  const tailC = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), ghostMat);
  tailC.position.set(0, 0.28, 0);

  const eyeMat = emissiveMat(0x001155, 0x000033, 0.5);
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), eyeMat);
  leftEye.position.set(-0.17, 2.05, 0.38);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), eyeMat);
  rightEye.position.set(0.17, 2.05, 0.38);

  g.add(body, head, leftArm, rightArm, tailL, tailR, tailC, leftEye, rightEye);
  g.add(makeLabel("GHOST", 3.3));
  return g;
}
