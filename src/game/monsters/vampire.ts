import * as THREE from "three";
import { emissiveMat, makeLabel } from "./shared.js";

export function makeVampire(): THREE.Group {
  const g = new THREE.Group();
  const capeMat = emissiveMat(0x110011, 0x220022, 1.5);
  const bodyMat = emissiveMat(0x660011, 0x440008, 2);
  const skinMat = emissiveMat(0xfae0cc, 0xddaa88, 1.5);

  const capeBody = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.9, 0.12), capeMat);
  capeBody.position.y = 0.95;
  const leftCapeWing = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.0, 0.1), capeMat);
  leftCapeWing.position.set(-0.92, 0.85, 0);
  leftCapeWing.rotation.z = 0.25;
  const rightCapeWing = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.0, 0.1), capeMat);
  rightCapeWing.position.set(0.92, 0.85, 0);
  rightCapeWing.rotation.z = -0.25;

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.52, 9, 7), bodyMat);
  body.position.y = 0.85;
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.42, 9, 7), bodyMat);
  torso.position.y = 1.8;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 9, 7), skinMat);
  head.position.y = 2.65;

  const widowPeak = new THREE.Mesh(
    new THREE.BoxGeometry(0.35, 0.18, 0.1),
    emissiveMat(0x111111, 0x000000, 1)
  );
  widowPeak.position.set(0, 3.03, -0.1);

  const fangMat = emissiveMat(0xffffff, 0xeeeeff, 2);
  const leftFang = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.04), fangMat);
  leftFang.position.set(-0.1, 2.5, 0.4);
  const rightFang = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.04), fangMat);
  rightFang.position.set(0.1, 2.5, 0.4);

  const eyeMat = emissiveMat(0xff0022, 0xcc0011, 8);
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), eyeMat);
  leftEye.position.set(-0.16, 2.72, 0.38);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), eyeMat);
  rightEye.position.set(0.16, 2.72, 0.38);

  g.add(capeBody, leftCapeWing, rightCapeWing, body, torso, head,
        widowPeak, leftFang, rightFang, leftEye, rightEye);
  g.add(makeLabel("VAMPIRE", 3.8));
  return g;
}
