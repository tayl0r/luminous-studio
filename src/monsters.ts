import * as THREE from "three";
import { CSS2DObject } from "three/examples/jsm/renderers/CSS2DRenderer.js";

// ─── Shared helpers ───────────────────────────────────────────────────────────

function emissiveMat(color: number, emissive: number, ei = 2.5) {
  return new THREE.MeshStandardMaterial({
    color,
    emissive,
    emissiveIntensity: ei,
    roughness: 0.4,
    metalness: 0,
  });
}

function makeLabel(text: string, yOffset: number): CSS2DObject {
  const div = document.createElement("div");
  div.textContent = text;
  Object.assign(div.style, {
    fontFamily: "monospace",
    fontSize: "11px",
    color: "#ffdd44",
    textShadow: "0 0 8px #ffaa00",
    letterSpacing: "2px",
    textTransform: "uppercase",
    textAlign: "center",
    whiteSpace: "nowrap",
  });
  const label = new CSS2DObject(div);
  label.position.y = yOffset;
  return label;
}

// ─── 1. BAT ───────────────────────────────────────────────────────────────────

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

// ─── 2. SKELETON ──────────────────────────────────────────────────────────────

export function makeSkeleton(): THREE.Group {
  const g = new THREE.Group();
  const boneMat = emissiveMat(0xddc88a, 0xbbaa66, 1.5);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 9, 7), boneMat);
  head.position.y = 2.15;
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.75, 0.18), boneMat);
  body.position.y = 1.38;
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.18), boneMat);
  pelvis.position.y = 0.9;

  const armGeo = new THREE.BoxGeometry(0.1, 0.6, 0.1);
  const leftArm = new THREE.Mesh(armGeo, boneMat);
  leftArm.position.set(-0.28, 1.45, 0);
  leftArm.rotation.z = 0.15;
  const rightArm = new THREE.Mesh(armGeo, boneMat);
  rightArm.position.set(0.28, 1.45, 0);
  rightArm.rotation.z = -0.15;

  const legGeo = new THREE.BoxGeometry(0.1, 0.62, 0.1);
  const leftLeg = new THREE.Mesh(legGeo, boneMat);
  leftLeg.position.set(-0.1, 0.35, 0);
  const rightLeg = new THREE.Mesh(legGeo, boneMat);
  rightLeg.position.set(0.1, 0.35, 0);

  const eyeMat = emissiveMat(0x00ff66, 0x00cc44, 7);
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), eyeMat);
  leftEye.position.set(-0.12, 2.2, 0.31);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), eyeMat);
  rightEye.position.set(0.12, 2.2, 0.31);

  g.add(head, body, pelvis, leftArm, rightArm, leftLeg, rightLeg, leftEye, rightEye);
  g.add(makeLabel("SKELETON", 3.2));
  return g;
}

// ─── 3. SLIME ─────────────────────────────────────────────────────────────────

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

// ─── 4. ORC ───────────────────────────────────────────────────────────────────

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

// ─── 5. TROLL ─────────────────────────────────────────────────────────────────

export function makeTroll(): THREE.Group {
  const g = new THREE.Group();
  const trollMat = emissiveMat(0x556655, 0x334433, 1.8);

  const body = new THREE.Mesh(new THREE.SphereGeometry(1.1, 9, 7), trollMat);
  body.position.y = 1.1;
  body.scale.set(1.0, 1.15, 1.0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.68, 9, 7), trollMat);
  head.position.y = 2.6;
  const leftArm = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), trollMat);
  leftArm.position.set(-1.45, 1.05, 0);
  const leftFist = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), trollMat);
  leftFist.position.set(-1.65, 0.42, 0);
  const rightArm = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), trollMat);
  rightArm.position.set(1.45, 1.05, 0);
  const rightFist = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), trollMat);
  rightFist.position.set(1.65, 0.42, 0);

  const noseMat = emissiveMat(0x445544, 0x223322, 1.5);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.18, 7, 6), noseMat);
  nose.position.set(0, 2.58, 0.6);

  const eyeMat = emissiveMat(0xdddd00, 0xaaaa00, 5);
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), eyeMat);
  leftEye.position.set(-0.25, 2.75, 0.58);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), eyeMat);
  rightEye.position.set(0.25, 2.75, 0.58);

  g.add(body, head, leftArm, leftFist, rightArm, rightFist, nose, leftEye, rightEye);
  g.add(makeLabel("TROLL", 4.0));
  return g;
}

// ─── 6. WATER ELEMENTAL ───────────────────────────────────────────────────────

export function makeWaterElemental(): THREE.Group {
  const g = new THREE.Group();

  const base = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 10, 8),
    emissiveMat(0x00aaff, 0x0055ff, 3.5)
  );
  base.position.y = 0.85;
  const upper = new THREE.Mesh(
    new THREE.SphereGeometry(0.48, 10, 8),
    emissiveMat(0x00ccff, 0x0088ff, 3.5)
  );
  upper.position.y = 1.85;

  const waveMat = emissiveMat(0x44ddff, 0x00aaff, 3);
  const leftWave = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), waveMat);
  leftWave.position.set(-0.88, 1.35, 0);
  const rightWave = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), waveMat);
  rightWave.position.set(0.88, 1.35, 0);

  const dropMat = emissiveMat(0x88eeff, 0x44ccff, 4);
  const dropletL = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), dropMat);
  dropletL.position.set(-0.45, 2.45, 0);
  const dropletR = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), dropMat);
  dropletR.position.set(0.45, 2.45, 0);
  const crest = new THREE.Mesh(
    new THREE.SphereGeometry(0.1, 8, 6),
    emissiveMat(0xaaffff, 0x88ffff, 5)
  );
  crest.position.set(0, 2.65, 0);

  const eyeMat = emissiveMat(0xffffff, 0x88ffff, 8);
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), eyeMat);
  leftEye.position.set(-0.2, 1.92, 0.44);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), eyeMat);
  rightEye.position.set(0.2, 1.92, 0.44);

  const light = new THREE.PointLight(0x0088ff, 4, 6);
  g.add(base, upper, leftWave, rightWave, dropletL, dropletR, crest, leftEye, rightEye, light);
  g.add(makeLabel("WATER ELEMENTAL", 3.4));
  return g;
}

// ─── 7. FIRE ELEMENTAL ────────────────────────────────────────────────────────

export function makeFireElemental(): THREE.Group {
  const g = new THREE.Group();

  const base = new THREE.Mesh(
    new THREE.SphereGeometry(0.72, 9, 7),
    emissiveMat(0xff2200, 0xcc1100, 3)
  );
  base.position.y = 0.72;
  base.scale.set(1.0, 0.82, 1.0);
  const midBody = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 9, 7),
    emissiveMat(0xff6600, 0xdd4400, 3.5)
  );
  midBody.position.y = 1.55;
  const upper = new THREE.Mesh(
    new THREE.SphereGeometry(0.37, 8, 7),
    emissiveMat(0xff9900, 0xff6600, 4)
  );
  upper.position.y = 2.22;

  const flameMat = emissiveMat(0xffcc00, 0xffaa00, 5);
  const flameL = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), flameMat);
  flameL.position.set(-0.22, 2.72, 0);
  const flameR = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), flameMat);
  flameR.position.set(0.18, 2.78, 0);
  const flameTip = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 8, 6),
    emissiveMat(0xffffff, 0xffffaa, 6)
  );
  flameTip.position.set(0, 2.98, 0);

  const armMat = emissiveMat(0xff6600, 0xff4400, 3);
  const leftArm = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), armMat);
  leftArm.position.set(-0.85, 1.52, 0);
  const rightArm = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), armMat);
  rightArm.position.set(0.85, 1.52, 0);

  const eyeMat = emissiveMat(0xffffff, 0xffff00, 9);
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), eyeMat);
  leftEye.position.set(-0.18, 1.62, 0.5);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), eyeMat);
  rightEye.position.set(0.18, 1.62, 0.5);

  const light = new THREE.PointLight(0xff6600, 5, 7);
  g.add(base, midBody, upper, flameL, flameR, flameTip, leftArm, rightArm, leftEye, rightEye, light);
  g.add(makeLabel("FIRE ELEMENTAL", 3.8));
  return g;
}

// ─── 8. EARTH ELEMENTAL ───────────────────────────────────────────────────────

export function makeEarthElemental(): THREE.Group {
  const g = new THREE.Group();
  const rockMat = emissiveMat(0x7a5c3a, 0x4a3520, 1.5);
  const armMat = emissiveMat(0x6a4c2a, 0x3a2c10, 1.5);

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.35, 1.0), rockMat);
  body.position.y = 0.88;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.78, 0.78), rockMat);
  head.position.y = 2.1;
  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.85, 0.48), armMat);
  leftArm.position.set(-1.02, 0.9, 0);
  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.85, 0.48), armMat);
  rightArm.position.set(1.02, 0.9, 0);
  const leftFist = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.5, 0.52), armMat);
  leftFist.position.set(-1.12, 0.25, 0);
  const rightFist = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.5, 0.52), armMat);
  rightFist.position.set(1.12, 0.25, 0);

  const browMat = emissiveMat(0x5a4030, 0x3a2820, 1.2);
  const rockBrow = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.15, 0.25), browMat);
  rockBrow.position.set(0, 2.35, 0.3);

  const eyeMat = emissiveMat(0xff7700, 0xff4400, 6);
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), eyeMat);
  leftEye.position.set(-0.2, 2.12, 0.42);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), eyeMat);
  rightEye.position.set(0.2, 2.12, 0.42);

  g.add(body, head, leftArm, rightArm, leftFist, rightFist, rockBrow, leftEye, rightEye);
  g.add(makeLabel("EARTH ELEMENTAL", 3.2));
  return g;
}

// ─── 9. GHOST ─────────────────────────────────────────────────────────────────

export function makeGhost(): THREE.Group {
  const g = new THREE.Group();
  const ghostMat = emissiveMat(0xddeeff, 0x99bbff, 3);

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), ghostMat);
  body.position.y = 0.85;
  body.scale.set(1.0, 1.7, 1.0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 9, 7), ghostMat);
  head.position.y = 2.0;

  const leftArm = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), ghostMat);
  leftArm.position.set(-0.7, 1.55, 0);
  leftArm.scale.set(1, 1.6, 1);
  const rightArm = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), ghostMat);
  rightArm.position.set(0.7, 1.55, 0);
  rightArm.scale.set(1, 1.6, 1);

  const tailL = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), ghostMat);
  tailL.position.set(-0.28, 0.22, 0);
  tailL.scale.set(0.8, 1.5, 0.8);
  const tailR = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), ghostMat);
  tailR.position.set(0.22, 0.2, 0);
  tailR.scale.set(0.7, 1.4, 0.7);
  const tailC = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), ghostMat);
  tailC.position.set(0, 0.28, 0);

  const eyeMat = emissiveMat(0x001155, 0x000033, 0.5);
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), eyeMat);
  leftEye.position.set(-0.17, 2.05, 0.38);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), eyeMat);
  rightEye.position.set(0.17, 2.05, 0.38);

  g.add(body, head, leftArm, rightArm, tailL, tailR, tailC, leftEye, rightEye);
  g.add(makeLabel("GHOST", 3.3));
  return g;
}

// ─── 10. GRIM REAPER ──────────────────────────────────────────────────────────

export function makeGrimReaper(): THREE.Group {
  const g = new THREE.Group();
  const robeMat = emissiveMat(0x110022, 0x220044, 1.5);
  const sleeveMat = emissiveMat(0x110022, 0x220044, 1.5);

  const robeBase = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 1.0, 2.0, 8), robeMat);
  robeBase.position.y = 1.0;
  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.58, 9, 7), robeMat);
  hood.position.y = 2.18;
  const skull = new THREE.Mesh(
    new THREE.SphereGeometry(0.34, 9, 7),
    emissiveMat(0xddd8aa, 0xbbaa77, 1.5)
  );
  skull.position.y = 2.15;

  const leftSleeve = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), sleeveMat);
  leftSleeve.position.set(-0.9, 1.55, 0);
  const rightSleeve = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), sleeveMat);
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

// ─── 11. VAMPIRE ──────────────────────────────────────────────────────────────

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

// ─── 12. GHOUL ────────────────────────────────────────────────────────────────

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

// ─── 13. GOBLIN ───────────────────────────────────────────────────────────────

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
