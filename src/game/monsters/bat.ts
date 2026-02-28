import * as THREE from "three";
import { glowMat, makeLabel } from "./shared.js";

export function makeBat(): THREE.Group {
  const g = new THREE.Group();

  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 8, 6),
    glowMat(0x440055, 3)
  );
  body.position.y = 0.55;

  const wingGeo = new THREE.BoxGeometry(0.9, 0.04, 0.45);
  const wingMat = glowMat(0x660088, 3);
  const leftWing = new THREE.Mesh(wingGeo, wingMat);
  leftWing.position.set(-0.55, 0.55, 0);
  leftWing.rotation.z = 0.4;
  const rightWing = new THREE.Mesh(wingGeo, wingMat);
  rightWing.position.set(0.55, 0.55, 0);
  rightWing.rotation.z = -0.4;

  const earGeo = new THREE.BoxGeometry(0.08, 0.18, 0.06);
  const earMat = glowMat(0x221133, 2);
  const leftEar = new THREE.Mesh(earGeo, earMat);
  leftEar.position.set(-0.14, 0.85, 0);
  const rightEar = new THREE.Mesh(earGeo, earMat);
  rightEar.position.set(0.14, 0.85, 0);

  const eyeMat = glowMat(0xff0000, 8);
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), eyeMat);
  leftEye.position.set(-0.1, 0.58, 0.25);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), eyeMat);
  rightEye.position.set(0.1, 0.58, 0.25);

  g.add(body, leftWing, rightWing, leftEar, rightEar, leftEye, rightEye);
  g.add(makeLabel("BAT", 1.6));
  return g;
}
