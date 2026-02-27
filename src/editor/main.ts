import * as THREE from "three";

// ─── Editor viewport setup ────────────────────────────────────────────────────
const viewport = document.getElementById("viewport")!;

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(viewport.clientWidth, viewport.clientHeight);
renderer.setPixelRatio(window.devicePixelRatio);
renderer.toneMapping = THREE.ReinhardToneMapping;
renderer.toneMappingExposure = 1.8;
viewport.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0d0d1a);
scene.fog = new THREE.FogExp2(0x0d0d1a, 0.012);

// ─── Camera — orbit-style top-down ───────────────────────────────────────────
const camera = new THREE.PerspectiveCamera(
  55,
  viewport.clientWidth / viewport.clientHeight,
  0.1,
  200
);
camera.position.set(0, 18, 14);
camera.lookAt(0, 0, 0);

// ─── Lighting ─────────────────────────────────────────────────────────────────
scene.add(new THREE.AmbientLight(0x222244, 3));
const sun = new THREE.DirectionalLight(0xffffff, 0.8);
sun.position.set(5, 12, 4);
scene.add(sun);

// ─── Ground + grid ───────────────────────────────────────────────────────────
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(128, 128),
  new THREE.MeshStandardMaterial({ color: 0x07001a, roughness: 1 })
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

const grid = new THREE.GridHelper(128, 64, 0x3300bb, 0x3300bb);
(grid.material as THREE.Material).opacity = 0.35;
(grid.material as THREE.Material).transparent = true;
scene.add(grid);

// ─── Resize handling ─────────────────────────────────────────────────────────
window.addEventListener("resize", () => {
  const w = viewport.clientWidth;
  const h = viewport.clientHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
});

// ─── Render loop ─────────────────────────────────────────────────────────────
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const _dt = clock.getDelta();
  renderer.render(scene, camera);
}

animate();
