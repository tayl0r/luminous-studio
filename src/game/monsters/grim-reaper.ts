import * as THREE from "three";
import { emissiveMat, makeLabel } from "./shared.js";

export function makeGrimReaper(): THREE.Group {
  const g = new THREE.Group();
  const robeMat = emissiveMat(0x110022, 0x220044, 1.5);

  const robeBase = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 1.0, 2.0, 8), robeMat);
  robeBase.position.y = 1.0;
  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.58, 9, 7), robeMat);
  hood.position.y = 2.18;
  const skull = new THREE.Mesh(
    new THREE.SphereGeometry(0.34, 9, 7),
    emissiveMat(0xddd8aa, 0xbbaa77, 1.5)
  );
  skull.position.y = 2.15;

  const leftSleeve = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), robeMat);
  leftSleeve.position.set(-0.9, 1.55, 0);
  const rightSleeve = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), robeMat);
  rightSleeve.position.set(0.9, 1.55, 0);

  const shaftMat = emissiveMat(0x2a1a00, 0x110800, 1);
  const bladeMat = emissiveMat(0x9988bb, 0x6644aa, 3);
  const bladeEdgeMat = emissiveMat(0xccbbee, 0xaa88dd, 4);

  const shaftLower = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.5, 0.07), shaftMat);
  shaftLower.position.set(1.1, 0.75, 0);
  shaftLower.rotation.z = -0.1;
  const shaftUpper = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.2, 0.07), shaftMat);
  shaftUpper.position.set(1.25, 2.0, 0);
  shaftUpper.rotation.z = -0.1;

  const bladeBody = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.1, 0.06), bladeMat);
  bladeBody.position.set(0.92, 2.58, 0);
  bladeBody.rotation.z = 0.5;
  const bladeEdge = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.06), bladeEdgeMat);
  bladeEdge.position.set(0.72, 2.72, 0);
  bladeEdge.rotation.z = 0.8;

  const eyeMat = emissiveMat(0x9900ff, 0x6600cc, 8);
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), eyeMat);
  leftEye.position.set(-0.12, 2.17, 0.3);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), eyeMat);
  rightEye.position.set(0.12, 2.17, 0.3);

  g.add(robeBase, hood, skull, leftSleeve, rightSleeve,
        shaftLower, shaftUpper, bladeBody, bladeEdge, leftEye, rightEye);
  g.add(makeLabel("GRIM REAPER", 3.8));
  return g;
}
