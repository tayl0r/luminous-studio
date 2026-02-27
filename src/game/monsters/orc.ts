import * as THREE from "three";
import { emissiveMat, makeLabel } from "./shared.js";

export function makeOrc(): THREE.Group {
  const g = new THREE.Group();
  const orcMat = emissiveMat(0x264d00, 0x1a3300, 2);

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.78, 9, 7), orcMat);
  body.position.y = 0.85;
  body.scale.set(1.25, 1.0, 1.0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.52, 9, 7), orcMat);
  head.position.y = 1.98;
  const leftShoulder = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), orcMat);
  leftShoulder.position.set(-0.95, 1.55, 0);
  const rightShoulder = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), orcMat);
  rightShoulder.position.set(0.95, 1.55, 0);
  const leftArm = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), orcMat);
  leftArm.position.set(-1.18, 0.9, 0);
  const rightArm = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), orcMat);
  rightArm.position.set(1.18, 0.9, 0);

  const tuskMat = emissiveMat(0xf5e6c8, 0xddcc99, 1);
  const tuskGeo = new THREE.BoxGeometry(0.07, 0.22, 0.07);
  const leftTusk = new THREE.Mesh(tuskGeo, tuskMat);
  leftTusk.position.set(-0.17, 1.78, 0.44);
  const rightTusk = new THREE.Mesh(tuskGeo, tuskMat);
  rightTusk.position.set(0.17, 1.78, 0.44);

  const eyeMat = emissiveMat(0xff2200, 0xcc0000, 6);
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), eyeMat);
  leftEye.position.set(-0.2, 2.07, 0.45);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), eyeMat);
  rightEye.position.set(0.2, 2.07, 0.45);

  g.add(body, head, leftShoulder, rightShoulder, leftArm, rightArm,
        leftTusk, rightTusk, leftEye, rightEye);
  g.add(makeLabel("ORC", 3.1));
  return g;
}
