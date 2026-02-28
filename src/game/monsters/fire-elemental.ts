import * as THREE from "three";
import { glowMat, makeLabel } from "./shared.js";

export function makeFireElemental(): THREE.Group {
  const g = new THREE.Group();

  const base = new THREE.Mesh(
    new THREE.SphereGeometry(0.72, 9, 7),
    glowMat(0xff2200, 5)
  );
  base.position.y = 0.72;
  base.scale.set(1.0, 0.82, 1.0);
  const midBody = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 9, 7),
    glowMat(0xff6600, 5)
  );
  midBody.position.y = 1.55;
  const upper = new THREE.Mesh(
    new THREE.SphereGeometry(0.37, 8, 7),
    glowMat(0xff9900, 5)
  );
  upper.position.y = 2.22;

  const flameMat = glowMat(0xffcc00, 6);
  const flameL = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), flameMat);
  flameL.position.set(-0.22, 2.72, 0);
  const flameR = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), flameMat);
  flameR.position.set(0.18, 2.78, 0);
  const flameTip = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 8, 6),
    glowMat(0xffffff, 8)
  );
  flameTip.position.set(0, 2.98, 0);

  const armMat = glowMat(0xff6600, 4);
  const leftArm = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), armMat);
  leftArm.position.set(-0.85, 1.52, 0);
  const rightArm = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), armMat);
  rightArm.position.set(0.85, 1.52, 0);

  const eyeMat = glowMat(0xffffff, 10);
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), eyeMat);
  leftEye.position.set(-0.18, 1.62, 0.5);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), eyeMat);
  rightEye.position.set(0.18, 1.62, 0.5);

  g.add(base, midBody, upper, flameL, flameR, flameTip, leftArm, rightArm, leftEye, rightEye);
  g.add(makeLabel("FIRE ELEMENTAL", 3.8));
  return g;
}
