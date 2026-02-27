import * as THREE from "three";
import { emissiveMat, makeLabel } from "./shared.js";

export function makeSlime(): THREE.Group {
  const g = new THREE.Group();
  const slimeMat = emissiveMat(0x33dd33, 0x00aa00, 2.5);
  const slimeMat2 = emissiveMat(0x44ff44, 0x00cc00, 2.5);

  const baseBody = new THREE.Mesh(new THREE.SphereGeometry(0.72, 10, 8), slimeMat);
  baseBody.position.y = 0.43;
  baseBody.scale.set(1.2, 0.58, 1.2);
  const topBlob = new THREE.Mesh(new THREE.SphereGeometry(0.4, 9, 7), slimeMat2);
  topBlob.position.y = 0.68;
  const bloblet1 = new THREE.Mesh(new THREE.SphereGeometry(0.16, 7, 5), slimeMat2);
  bloblet1.position.set(0.55, 0.25, 0.3);
  const bloblet2 = new THREE.Mesh(new THREE.SphereGeometry(0.12, 7, 5), slimeMat2);
  bloblet2.position.set(-0.45, 0.22, 0.38);

  const eyeMat = emissiveMat(0xffffff, 0x99ff99, 5);
  const pupilMat = emissiveMat(0x001100, 0x002200, 1);
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), eyeMat);
  leftEye.position.set(-0.2, 0.73, 0.36);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), eyeMat);
  rightEye.position.set(0.2, 0.73, 0.36);
  const leftPupil = new THREE.Mesh(new THREE.SphereGeometry(0.045, 7, 5), pupilMat);
  leftPupil.position.set(-0.2, 0.73, 0.44);
  const rightPupil = new THREE.Mesh(new THREE.SphereGeometry(0.045, 7, 5), pupilMat);
  rightPupil.position.set(0.2, 0.73, 0.44);

  g.add(baseBody, topBlob, bloblet1, bloblet2, leftEye, rightEye, leftPupil, rightPupil);
  g.add(makeLabel("SLIME", 1.6));
  return g;
}
