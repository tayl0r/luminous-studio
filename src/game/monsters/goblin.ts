import * as THREE from "three";
import { glowMat, makeLabel } from "./shared.js";

export function makeGoblin(): THREE.Group {
  const g = new THREE.Group();
  const gobMat = glowMat(0x55cc00, 4);
  const earMat = glowMat(0x44aa00, 3);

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
    glowMat(0x3a9900, 3)
  );
  nose.position.set(0, 1.6, 0.44);

  const leftArm = new THREE.Mesh(new THREE.SphereGeometry(0.15, 7, 6), gobMat);
  leftArm.position.set(-0.65, 1.0, 0);
  const rightArm = new THREE.Mesh(new THREE.SphereGeometry(0.15, 7, 6), gobMat);
  rightArm.position.set(0.65, 1.0, 0);

  const eyeMat = glowMat(0xffdd00, 8);
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), eyeMat);
  leftEye.position.set(-0.18, 1.72, 0.42);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), eyeMat);
  rightEye.position.set(0.18, 1.72, 0.42);

  g.add(body, head, leftEar, leftEarTip, rightEar, rightEarTip,
        nose, leftArm, rightArm, leftEye, rightEye);
  g.add(makeLabel("GOBLIN", 2.6));
  return g;
}
