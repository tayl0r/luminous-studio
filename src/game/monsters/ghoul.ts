import * as THREE from "three";
import { emissiveMat, makeLabel } from "./shared.js";

export function makeGhoul(): THREE.Group {
  const g = new THREE.Group();
  const ghoulMat = emissiveMat(0x445533, 0x2a3520, 2);
  const headMat = emissiveMat(0x3d4c2c, 0x253020, 2);

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.7, 9, 7), ghoulMat);
  body.position.y = 0.85;
  body.scale.set(1.1, 0.88, 0.95);
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.52, 9, 7), ghoulMat);
  torso.position.y = 1.88;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.44, 9, 7), headMat);
  head.position.y = 2.68;

  const leftArm = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), ghoulMat);
  leftArm.position.set(-0.92, 1.45, 0);
  leftArm.scale.set(1, 1.3, 1);
  const leftClaw = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), ghoulMat);
  leftClaw.position.set(-1.15, 0.8, 0);
  const rightArm = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), ghoulMat);
  rightArm.position.set(0.92, 1.45, 0);
  rightArm.scale.set(1, 1.3, 1);
  const rightClaw = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), ghoulMat);
  rightClaw.position.set(1.15, 0.8, 0);

  const eyeMat = emissiveMat(0xccdd00, 0xaaaa00, 7);
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), eyeMat);
  leftEye.position.set(-0.17, 2.74, 0.4);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), eyeMat);
  rightEye.position.set(0.17, 2.74, 0.4);

  g.add(body, torso, head, leftArm, leftClaw, rightArm, rightClaw, leftEye, rightEye);
  g.add(makeLabel("GHOUL", 3.5));
  return g;
}
