import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { CSS2DRenderer } from "three/examples/jsm/renderers/CSS2DRenderer.js";
import {
  makeBat, makeSkeleton, makeSlime, makeOrc, makeTroll,
  makeWaterElemental, makeFireElemental, makeEarthElemental,
  makeGhost, makeGrimReaper, makeVampire, makeGhoul, makeGoblin,
} from "./monsters/index.js";
import { createWeapons, IWeapon, WeaponCtx, BOUND } from "./weapons/index.js";
// ─── Resolution (pixelated) ───────────────────────────────────────────────────
const GW = 320, GH = 180;

// ─── Renderer ────────────────────────────────────────────────────────────────
const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.setSize(GW, GH);
renderer.setPixelRatio(1);
renderer.toneMapping = THREE.NoToneMapping;

Object.assign(renderer.domElement.style, {
  width: "100vw",
  height: "100vh",
  imageRendering: "pixelated",
  display: "block",
});
document.body.appendChild(renderer.domElement);

// ─── CSS2D Label Renderer ─────────────────────────────────────────────────────
const labelRenderer = new CSS2DRenderer();
labelRenderer.setSize(window.innerWidth, window.innerHeight);
Object.assign(labelRenderer.domElement.style, {
  position: "absolute",
  top: "0",
  left: "0",
  pointerEvents: "none",
});
document.body.appendChild(labelRenderer.domElement);

// ─── Scene ───────────────────────────────────────────────────────────────────
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x06000f);
scene.fog = new THREE.FogExp2(0x06000f, 0.018);

// ─── Camera (Diablo isometric) ───────────────────────────────────────────────
const camera = new THREE.PerspectiveCamera(55, GW / GH, 0.1, 80);
const CAM_OFFSET = new THREE.Vector3(0, 13, 9);

// ─── Post-processing ─────────────────────────────────────────────────────────
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(GW, GH), 3.5, 0.1, 1.0);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// ─── Ground ──────────────────────────────────────────────────────────────────
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(64, 64),
  new THREE.MeshBasicMaterial({ color: 0x07001a })
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

// Glowing grid overlays (two scales)
function addGrid(size: number, divs: number, color: number, opacity: number) {
  const grid = new THREE.GridHelper(size, divs, color, color);
  (grid.material as THREE.Material).transparent = true;
  (grid.material as THREE.Material).opacity = opacity;
  (grid.material as THREE.Material).depthWrite = false;
  scene.add(grid);
}
addGrid(64, 32, 0x3300bb, 0.35);
addGrid(64, 8, 0x8822ff, 0.65);

// ─── Material helper ─────────────────────────────────────────────────────────
function glowMat(color: number, intensity = 5) {
  return new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).multiplyScalar(intensity),
  });
}

// ─── Player — Snowman blobs ───────────────────────────────────────────────────
const player = new THREE.Group();
scene.add(player);

const bodyMat = glowMat(0x00eeff, 5);

const bodyBlob  = new THREE.Mesh(new THREE.SphereGeometry(0.85, 9, 7), bodyMat);
const torsoBlob = new THREE.Mesh(new THREE.SphereGeometry(0.65, 9, 7), bodyMat);
const headBlob  = new THREE.Mesh(new THREE.SphereGeometry(0.52, 9, 7), bodyMat);

const BASE = { body: 0.85, torso: 2.05, head: 2.90 };
bodyBlob.position.y  = BASE.body;
torsoBlob.position.y = BASE.torso;
headBlob.position.y  = BASE.head;

// Eyes
const eyeMat = glowMat(0xffee00, 8);
const eyeL   = new THREE.Mesh(new THREE.SphereGeometry(0.10, 7, 6), eyeMat);
const eyeR   = new THREE.Mesh(new THREE.SphereGeometry(0.10, 7, 6), eyeMat);
eyeL.position.set(-0.22, 2.97, 0.45);
eyeR.position.set( 0.22, 2.97, 0.45);

// Nose
const noseMat = glowMat(0xff3300, 6);
const nose    = new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 6), noseMat);
nose.position.set(0, 2.83, 0.50);

// Stubby arms
const armMat = glowMat(0x00ccff, 4);
for (const side of [-1, 1]) {
  const arm = new THREE.Mesh(new THREE.SphereGeometry(0.23, 8, 6), armMat);
  arm.position.set(side * 1.02, 2.08, 0.1);
  player.add(arm);
}

player.add(bodyBlob, torsoBlob, headBlob, eyeL, eyeR, nose);

player.position.set(0, 0, 4);

// ─── Player shadow ────────────────────────────────────────────────────────────
const shadow = new THREE.Mesh(
  new THREE.CircleGeometry(0.9, 16),
  new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false })
);
shadow.rotation.x = -Math.PI / 2;
shadow.position.y = 0.01;
scene.add(shadow);

// ─── World decorations ───────────────────────────────────────────────────────
const palette = [0xff00ff, 0x00ff99, 0xff8800, 0xff0066, 0xaaff00, 0x00ffff];

const rng = (min: number, max: number) => min + Math.random() * (max - min);

for (let i = 0; i < 30; i++) {
  const c = palette[i % palette.length];
  const r = rng(0.18, 0.58);
  const isCrystal = Math.random() < 0.4;
  const geo = isCrystal
    ? new THREE.BoxGeometry(r, r * rng(2, 5), r)
    : new THREE.SphereGeometry(r, 8, 6);
  const mesh = new THREE.Mesh(geo, glowMat(c, 5));
  const angle = Math.random() * Math.PI * 2;
  const dist  = 5 + Math.random() * 19;
  mesh.position.set(
    Math.cos(angle) * dist,
    isCrystal ? r * rng(1, 2.5) : r,
    Math.sin(angle) * dist
  );
  scene.add(mesh);
}

// ─── Monster gallery grid ─────────────────────────────────────────────────────
//  x: -7.5  -2.5   2.5   7.5
//  z= -6   bat  skel  slime  orc
//  z=-13   troll waterE fireE earthE
//  z=-20   ghost reaper vampire ghoul
//  z=-27         goblin(x=0)
const monsterDefs: [() => THREE.Group, number, number][] = [
  [makeBat,           -7.5,  -6],
  [makeSkeleton,      -2.5,  -6],
  [makeSlime,          2.5,  -6],
  [makeOrc,            7.5,  -6],
  [makeTroll,         -7.5, -13],
  [makeWaterElemental,-2.5, -13],
  [makeFireElemental,  2.5, -13],
  [makeEarthElemental, 7.5, -13],
  [makeGhost,         -7.5, -20],
  [makeGrimReaper,    -2.5, -20],
  [makeVampire,        2.5, -20],
  [makeGhoul,          7.5, -20],
  [makeGoblin,         0,   -27],
];

const monsters: THREE.Group[] = [];
for (const [factory, mx, mz] of monsterDefs) {
  const m = factory();
  m.position.set(mx, 0, mz);
  scene.add(m);
  monsters.push(m);
}

// ─── Weapons ─────────────────────────────────────────────────────────────────
const weaponCtx: WeaponCtx = { scene, player, monsters };
const weapons: IWeapon[] = createWeapons();
let activeWeaponIdx = -1;
let weaponFireTimer = 0;
const weaponNameEl = document.getElementById("weapon-name")!;

function setActiveWeapon(idx: number) {
  if (activeWeaponIdx >= 0) weapons[activeWeaponIdx].onDeactivate(weaponCtx);
  activeWeaponIdx = ((idx % weapons.length) + weapons.length) % weapons.length;
  weapons[activeWeaponIdx].onActivate(weaponCtx);
  weaponNameEl.textContent = weapons[activeWeaponIdx].name;
  weaponFireTimer = 0; // fire immediately on weapon switch
}
setActiveWeapon(0);

// ─── Input ───────────────────────────────────────────────────────────────────
const keys = new Set<string>();
window.addEventListener("keydown", e => {
  // Debug overlay toggle
  if (e.key === "`") {
    debugOverlay.style.display = debugOverlay.style.display === "none" ? "block" : "none";
    e.preventDefault();
    return;
  }
  // Don't capture keys when a slider/input is focused
  if (document.activeElement instanceof HTMLInputElement) return;
  if (e.key === "q") { setActiveWeapon(activeWeaponIdx - 1); e.preventDefault(); return; }
  if (e.key === "e") { setActiveWeapon(activeWeaponIdx + 1); e.preventDefault(); return; }
  if (e.key === " ") { weapons[activeWeaponIdx].onFire(weaponCtx); e.preventDefault(); return; }
  keys.add(e.key.toLowerCase());
  e.preventDefault();
});
window.addEventListener("keyup", e => keys.delete(e.key.toLowerCase()));

window.addEventListener("resize", () => {
  labelRenderer.setSize(window.innerWidth, window.innerHeight);
});

// ─── Debug overlay ──────────────────────────────────────────────────────────
const debugOverlay = document.getElementById("debug-overlay")!;

function bindDebugSlider(id: string, valId: string, apply: (v: number) => void) {
  const slider = document.getElementById(id) as HTMLInputElement;
  const valEl = document.getElementById(valId)!;
  slider.addEventListener("input", () => {
    const v = parseFloat(slider.value);
    valEl.textContent = v.toFixed(v < 1 ? 3 : 2);
    apply(v);
  });
}

bindDebugSlider("dbg-bloom-str", "dbg-bloom-str-val", (v) => { bloom.strength = v; });
bindDebugSlider("dbg-bloom-rad", "dbg-bloom-rad-val", (v) => { bloom.radius = v; });
bindDebugSlider("dbg-bloom-thr", "dbg-bloom-thr-val", (v) => { bloom.threshold = v; });
bindDebugSlider("dbg-fog-den", "dbg-fog-den-val", (v) => {
  (scene.fog as THREE.FogExp2).density = v;
});

// ─── Reusable vectors (avoid allocs per frame) ───────────────────────────────
const _camTarget  = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();

function wrapAngle(a: number): number {
  while (a >  Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// ─── Game loop ───────────────────────────────────────────────────────────────
const clock = new THREE.Clock();
const SPEED = 6;
let prevMoving = false;
let landSquashTimer = 0;
let landSquashAmt   = 0; // magnitude captured at moment of stopping (0–1)
let walkPhaseVel = 0; // angular velocity of walk oscillator (rad/s)
let walkPhase    = 0; // accumulated phase

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t  = clock.elapsedTime;

  // Movement
  let dx = 0, dz = 0;
  if (keys.has("w") || keys.has("arrowup"))    dz -= 1;
  if (keys.has("s") || keys.has("arrowdown"))  dz += 1;
  if (keys.has("a") || keys.has("arrowleft"))  dx -= 1;
  if (keys.has("d") || keys.has("arrowright")) dx += 1;

  const moving = dx !== 0 || dz !== 0;
  if (moving) {
    const len = Math.sqrt(dx * dx + dz * dz);
    dx /= len; dz /= len;
    player.position.x = Math.max(-BOUND, Math.min(BOUND, player.position.x + dx * SPEED * dt));
    player.position.z = Math.max(-BOUND, Math.min(BOUND, player.position.z + dz * SPEED * dt));
    // Smooth turn: lerp toward target angle, handling ±π wrap-around
    player.rotation.y += wrapAngle(Math.atan2(dx, dz) - player.rotation.y) * Math.min(1, 14 * dt);
  }

  // Squash & stretch — bell-curve envelope: eases in AND out, never snaps
  if (prevMoving && !moving) {
    landSquashAmt   = walkPhaseVel / 11; // proportional to how fast we were going
    landSquashTimer = 0.3;
  }
  prevMoving = moving;
  landSquashTimer = Math.max(0, landSquashTimer - dt);
  const squash = Math.sin((1 - landSquashTimer / 0.3) * Math.PI) * 0.08 * landSquashAmt;

  // Walk oscillator smoothly accelerates / decelerates — prevents high-frequency
  // ringing as the amplitude fades. walkBlend is derived from speed, not a
  // separate counter, so amplitude and frequency drop together.
  walkPhaseVel = THREE.MathUtils.lerp(walkPhaseVel, moving ? 11 : 0, Math.min(1, 10 * dt));
  walkPhase   += walkPhaseVel * dt;
  const walkBlend = walkPhaseVel / 11; // 0 when stopped, 1 at full speed

  const walkSin = Math.sin(walkPhase);
  const idleSin = Math.sin(t * 2.2);
  const ss     = THREE.MathUtils.lerp(idleSin * 0.015, walkSin * 0.08,          walkBlend);
  const bounce = THREE.MathUtils.lerp(idleSin * 0.02,  Math.abs(walkSin) * 0.10, walkBlend);
  player.scale.set(1 - ss * 0.45 + squash * 0.5, 1 + ss - squash, 1 - ss * 0.45 + squash * 0.5);
  bodyBlob.scale.y     = 1 + bounce * 0.5;
  bodyBlob.position.y  = BASE.body  + bounce * 0.15;
  torsoBlob.position.y = BASE.torso + bounce * 0.55;
  headBlob.position.y  = BASE.head  + bounce * 0.9;

  const headY = BASE.head + bounce * 0.9;
  eyeL.position.y = headY + 0.07;
  eyeR.position.y = headY + 0.07;
  nose.position.y = headY - 0.07;

  // Eye glow pulse
  const pulse = 8 + Math.sin(t * 2.8) * 3;
  eyeMat.color.set(0xffee00).multiplyScalar(pulse);

  // Shadow tracks player on the ground
  shadow.position.set(player.position.x, 0.01, player.position.z);

  // Monsters face player (smooth Y-axis rotation)
  const px = player.position.x, pz = player.position.z;
  for (const m of monsters) {
    const ty = Math.atan2(px - m.position.x, pz - m.position.z);
    m.rotation.y += wrapAngle(ty - m.rotation.y) * (1 - Math.exp(-6 * dt));
  }

  // Camera follow (Diablo — fixed angle, smooth lag)
  _camTarget.copy(player.position).add(CAM_OFFSET);
  camera.position.lerp(_camTarget, 1 - Math.exp(-8 * dt));
  _lookTarget.copy(player.position).setY(player.position.y + 1.5);
  camera.lookAt(_lookTarget);

  // Weapon update + auto-fire (always-on weapons use fireCooldown = -1 and self-tick in update)
  const aw = weapons[activeWeaponIdx];
  aw.update(weaponCtx, dt, t);
  if (aw.fireCooldown > 0) {
    weaponFireTimer -= dt;
    if (weaponFireTimer <= 0) {
      aw.onFire(weaponCtx);
      weaponFireTimer = aw.fireCooldown;
    }
  }

  // Monster hit-flash loop
  for (const m of monsters) {
    if ((m.userData.flashTimer ?? 0) > 0) {
      m.userData.flashTimer -= dt;
      const on = m.userData.flashTimer > 0;
      m.traverse(c => {
        if (!(c instanceof THREE.Mesh)) return;
        const mat = c.material as THREE.MeshBasicMaterial;
        if (!mat.isMeshBasicMaterial) return;
        if (on) {
          if (c.userData.origColor === undefined) {
            c.userData.origColor = mat.color.clone();
          }
          mat.color.set(0xffffff).multiplyScalar(10);
        } else {
          if (c.userData.origColor !== undefined) {
            mat.color.copy(c.userData.origColor);
            delete c.userData.origColor;
          }
        }
      });
    }
  }

  composer.render();
  labelRenderer.render(scene, camera);
}

animate();
