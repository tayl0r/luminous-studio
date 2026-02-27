import * as THREE from "three";
import { emissiveMat, makeLabel } from "./shared.js";

export function makeTroll(): THREE.Group {
  const g = new THREE.Group();
  const trollMat = emissiveMat(0x556655, 0x334433, 1.8);

  const body = new THREE.Mesh(new THREE.SphereGeometry(1.1, 9, 7), trollMat);
  body.position.y = 1.1;
  body.scale.set(1.0, 1.15, 1.0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.68, 9, 7), trollMat);
  head.position.y = 2.6;
  const leftArm = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), trollMat);
  leftArm.position.set(-1.45, 1.05, 0);
  const leftFist = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), trollMat);
  leftFist.position.set(-1.65, 0.42, 0);
  const rightArm = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), trollMat);
  rightArm.position.set(1.45, 1.05, 0);
  const rightFist = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), trollMat);
  rightFist.position.set(1.65, 0.42, 0);

  const noseMat = emissiveMat(0x445544, 0x223322, 1.5);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.18, 7, 6), noseMat);
  nose.position.set(0, 2.58, 0.6);

  const eyeMat = emissiveMat(0xdddd00, 0xaaaa00, 5);
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), eyeMat);
  leftEye.position.set(-0.25, 2.75, 0.58);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), eyeMat);
  rightEye.position.set(0.25, 2.75, 0.58);

  g.add(body, head, leftArm, leftFist, rightArm, rightFist, nose, leftEye, rightEye);
  g.add(makeLabel("TROLL", 4.0));
  return g;
}
