import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

// ─── Editor camera — wraps OrbitControls with editor-friendly defaults ──────

const DEFAULT_POSITION = new THREE.Vector3(0, 18, 14);
const DEFAULT_TARGET = new THREE.Vector3(0, 0, 0);

const MIN_DISTANCE = 3;
const MAX_DISTANCE = 120;
const MAX_POLAR_ANGLE = Math.PI / 2 - 0.05; // prevent flipping under ground

export type CameraPreset = "front" | "back" | "left" | "right" | "top" | "down" | "perspective";

const PRESET_OFFSETS: Record<CameraPreset, (d: number) => THREE.Vector3> = {
  front:       (d) => new THREE.Vector3(0, 0, d),
  back:        (d) => new THREE.Vector3(0, 0, -d),
  left:        (d) => new THREE.Vector3(-d, 0, 0),
  right:       (d) => new THREE.Vector3(d, 0, 0),
  top:         (d) => new THREE.Vector3(0, d, 0.001),
  down:        (d) => new THREE.Vector3(0, -d, 0.001),
  perspective: (d) => new THREE.Vector3(-d * 0.402, d * 0.823, d * 0.402),
};

export class EditorCamera {
  readonly camera: THREE.PerspectiveCamera;
  controls: OrbitControls;

  /** External change listeners — survive controls re-creation. */
  private changeListeners: Set<() => void> = new Set();

  /** Bound handler forwarding OrbitControls "change" to our listeners. */
  private readonly onControlsChange = () => {
    for (const fn of this.changeListeners) fn();
  };

  constructor(canvas: HTMLCanvasElement, aspect: number) {
    this.camera = new THREE.PerspectiveCamera(55, aspect, 0.1, 200);
    this.camera.position.copy(DEFAULT_POSITION);
    this.camera.lookAt(DEFAULT_TARGET);

    this.controls = new OrbitControls(this.camera, canvas);
    this.initControls();
    this.controls.target.copy(DEFAULT_TARGET);
  }

  /** Re-attach OrbitControls to a new canvas (e.g. after panel migration). */
  attachToCanvas(canvas: HTMLCanvasElement): void {
    const oldTarget = this.controls.target.clone();
    this.controls.removeEventListener("change", this.onControlsChange);
    this.controls.dispose();
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.copy(oldTarget);
    this.initControls();
  }

  private initControls(): void {
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = MIN_DISTANCE;
    this.controls.maxDistance = MAX_DISTANCE;
    this.controls.maxPolarAngle = MAX_POLAR_ANGLE;
    this.controls.addEventListener("change", this.onControlsChange);
  }

  /** Subscribe to camera changes (survives controls re-creation). Returns unsubscribe function. */
  onChange(listener: () => void): () => void {
    this.changeListeners.add(listener);
    return () => { this.changeListeners.delete(listener); };
  }

  /** Enable camera interaction. */
  enable(): void {
    this.controls.enabled = true;
  }

  /** Disable camera interaction (e.g. during modal dialogs). */
  disable(): void {
    this.controls.enabled = false;
  }

  /** Active focus animation frame ID (0 = no animation). */
  private focusAnimationId = 0;

  /** Whether the "down" preset relaxed maxPolarAngle (needs restoration). */
  private polarAngleRelaxed = false;

  /** Animate camera to a standard view preset, preserving orbit distance and target. */
  setPreset(preset: CameraPreset): void {
    // Cancel any in-progress animation and restore constraints
    if (this.focusAnimationId) {
      cancelAnimationFrame(this.focusAnimationId);
      this.focusAnimationId = 0;
    }
    this.controls.maxPolarAngle = MAX_POLAR_ANGLE;
    this.polarAngleRelaxed = false;

    if (preset === "down") {
      this.controls.maxPolarAngle = Math.PI;
      this.polarAngleRelaxed = true;
    }

    const target = this.controls.target.clone();
    const distance = this.camera.position.distanceTo(target);
    const offset = PRESET_OFFSETS[preset](distance);
    const targetPos = target.clone().add(offset);

    const startPos = this.camera.position.clone();
    const duration = 200;
    const startTime = performance.now();

    const animate = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(elapsed / duration, 1);
      const eased = 1 - (1 - t) * (1 - t);

      this.camera.position.lerpVectors(startPos, targetPos, eased);
      this.controls.update();

      if (t < 1) {
        this.focusAnimationId = requestAnimationFrame(animate);
      } else {
        this.focusAnimationId = 0;
        // maxPolarAngle is restored at the entry of setPreset/focusOn,
        // so we leave it relaxed here to avoid snapping back from "down" view.
      }
    };

    this.focusAnimationId = requestAnimationFrame(animate);
  }

  /**
   * Focus the camera on a set of objects, fitting them in view.
   * Animates the transition over ~200ms using lerp.
   */
  focusOn(objects: THREE.Object3D[]): void {
    if (objects.length === 0) return;

    // Cancel any in-progress animation and restore constraints
    if (this.focusAnimationId) {
      cancelAnimationFrame(this.focusAnimationId);
      this.focusAnimationId = 0;
    }
    if (this.polarAngleRelaxed) {
      this.controls.maxPolarAngle = MAX_POLAR_ANGLE;
      this.polarAngleRelaxed = false;
    }

    const box = new THREE.Box3();
    for (const obj of objects) {
      box.expandByObject(obj);
    }

    const targetCenter = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z);
    const distance = Math.max(maxDim * 1.5, MIN_DISTANCE);

    const targetPos = new THREE.Vector3(
      targetCenter.x,
      targetCenter.y + distance * 0.7,
      targetCenter.z + distance * 0.7,
    );

    const startPos = this.camera.position.clone();
    const startTarget = this.controls.target.clone();
    const duration = 200; // ms
    const startTime = performance.now();

    const animate = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(elapsed / duration, 1);
      // Smooth ease-out: t' = 1 - (1 - t)^2
      const eased = 1 - (1 - t) * (1 - t);

      this.camera.position.lerpVectors(startPos, targetPos, eased);
      this.controls.target.lerpVectors(startTarget, targetCenter, eased);
      this.controls.update();

      if (t < 1) {
        this.focusAnimationId = requestAnimationFrame(animate);
      } else {
        this.focusAnimationId = 0;
      }
    };

    this.focusAnimationId = requestAnimationFrame(animate);
  }

  /** Update controls (call once per frame). */
  update(): void {
    this.controls.update();
  }

  /** Handle viewport resize. */
  resize(width: number, height: number): void {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  /** Dispose of controls and release event listeners. */
  dispose(): void {
    if (this.focusAnimationId) {
      cancelAnimationFrame(this.focusAnimationId);
      this.focusAnimationId = 0;
    }
    this.controls.removeEventListener("change", this.onControlsChange);
    this.controls.dispose();
    this.changeListeners.clear();
  }
}
