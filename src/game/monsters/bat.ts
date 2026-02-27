import * as THREE from "three";
import { emissiveMat, makeLabel } from "./shared.js";

export function makeBat(): THREE.Group {
  const g = new THREE.Group();

  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 8, 6),
    emissiveMat(0x221133, 0x440055, 2)
  );
  body.position.y = 0.55;

  const wingGeo = new THREE.BoxGeometry(0.9, 0.04, 0.45);
  const wingMat = emissiveMat(0x330044, 0x660088, 1.5);
  const leftWing = new THREE.Mesh(wingGeo, wingMat);
  leftWing.position.set(-0.55, 0.55, 0);
  leftWing.rotation.z = 0.4;
  const rightWing = new THREE.Mesh(wingGeo, wingMat);
  rightWing.position.set(0.55, 0.55, 0);
  rightWing.rotation.z = -0.4;

  const earGeo = new THREE.BoxGeometry(0.08, 0.18, 0.06);
  const earMat = emissiveMat(0x221133, 0x221133, 1);
  const leftEar = new THREE.Mesh(earGeo, earMat);
  leftEar.position.set(-0.14, 0.85, 0);
  const rightEar = new THREE.Mesh(earGeo, earMat);
  rightEar.position.set(0.14, 0.85, 0);

  const eyeMat = emissiveMat(0xff0000, 0xcc0000, 7);
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), eyeMat);
  leftEye.position.set(-0.1, 0.58, 0.25);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), eyeMat);
  rightEye.position.set(0.1, 0.58, 0.25);

  g.add(body, leftWing, rightWing, leftEar, rightEar, leftEye, rightEye);
  g.add(makeLabel("BAT", 1.6));
  return g;
}
