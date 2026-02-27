import * as THREE from "three";
import { emissiveMat, makeLabel } from "./shared.js";

export function makeSkeleton(): THREE.Group {
  const g = new THREE.Group();
  const boneMat = emissiveMat(0xddc88a, 0xbbaa66, 1.5);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 9, 7), boneMat);
  head.position.y = 2.15;
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.75, 0.18), boneMat);
  body.position.y = 1.38;
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.18), boneMat);
  pelvis.position.y = 0.9;

  const armGeo = new THREE.BoxGeometry(0.1, 0.6, 0.1);
  const leftArm = new THREE.Mesh(armGeo, boneMat);
  leftArm.position.set(-0.28, 1.45, 0);
  leftArm.rotation.z = 0.15;
  const rightArm = new THREE.Mesh(armGeo, boneMat);
  rightArm.position.set(0.28, 1.45, 0);
  rightArm.rotation.z = -0.15;

  const legGeo = new THREE.BoxGeometry(0.1, 0.62, 0.1);
  const leftLeg = new THREE.Mesh(legGeo, boneMat);
  leftLeg.position.set(-0.1, 0.35, 0);
  const rightLeg = new THREE.Mesh(legGeo, boneMat);
  rightLeg.position.set(0.1, 0.35, 0);

  const eyeMat = emissiveMat(0x00ff66, 0x00cc44, 7);
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), eyeMat);
  leftEye.position.set(-0.12, 2.2, 0.31);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), eyeMat);
  rightEye.position.set(0.12, 2.2, 0.31);

  g.add(head, body, pelvis, leftArm, rightArm, leftLeg, rightLeg, leftEye, rightEye);
  g.add(makeLabel("SKELETON", 3.2));
  return g;
}
