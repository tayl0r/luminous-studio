import * as THREE from "three";
import { emissiveMat, makeLabel } from "./shared.js";

export function makeGoblin(): THREE.Group {
  const g = new THREE.Group();
  const gobMat = emissiveMat(0x55cc00, 0x2a6600, 2.2);
  const earMat = emissiveMat(0x44aa00, 0x224400, 2);

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.48, 9, 7), gobMat);
  body.position.y = 0.65;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.48, 9, 7), gobMat);
  head.position.y = 1.65;

  const leftEar = new THREE.Mesh(new THREE.SphereGeometry(0.2, 7, 5), earMat);
  leftEar.position.set(-0.54, 1.72, 0);
  const leftEarTip = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 5), earMat);
  leftEarTip.position.set(-0.65, 1.9, 0);
  const rightEar = new THREE.Mesh(new THREE.SphereGeometry(0.2, 7, 5), earMat);
  rightEar.position.set(0.54, 1.72, 0);
  const rightEarTip = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 5), earMat);
  rightEarTip.position.set(0.65, 1.9, 0);

  const nose = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 7, 6),
    emissiveMat(0x3a9900, 0x1e4d00, 2)
  );
  nose.position.set(0, 1.6, 0.44);

  const leftArm = new THREE.Mesh(new THREE.SphereGeometry(0.15, 7, 6), gobMat);
  leftArm.position.set(-0.65, 1.0, 0);
  const rightArm = new THREE.Mesh(new THREE.SphereGeometry(0.15, 7, 6), gobMat);
  rightArm.position.set(0.65, 1.0, 0);

  const eyeMat = emissiveMat(0xffdd00, 0xffaa00, 7);
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), eyeMat);
  leftEye.position.set(-0.18, 1.72, 0.42);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), eyeMat);
  rightEye.position.set(0.18, 1.72, 0.42);

  g.add(body, head, leftEar, leftEarTip, rightEar, rightEarTip,
        nose, leftArm, rightArm, leftEye, rightEye);
  g.add(makeLabel("GOBLIN", 2.6));
  return g;
}
