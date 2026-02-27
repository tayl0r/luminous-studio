import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

// ─── Editor camera — wraps OrbitControls with editor-friendly defaults ──────

const DEFAULT_POSITION = new THREE.Vector3(0, 18, 14);
const DEFAULT_TARGET = new THREE.Vector3(0, 0, 0);

const MIN_DISTANCE = 3;
const MAX_DISTANCE = 120;
const MAX_POLAR_ANGLE = Math.PI / 2 - 0.05; // prevent flipping under ground

export class EditorCamera {
  readonly camera: THREE.PerspectiveCamera;
  controls: OrbitControls;

  constructor(canvas: HTMLCanvasElement, aspect: number) {
    this.camera = new THREE.PerspectiveCamera(55, aspect, 0.1, 200);
    this.camera.position.copy(DEFAULT_POSITION);
    this.camera.lookAt(DEFAULT_TARGET);

    this.controls = new OrbitControls(this.camera, canvas);
    this.initControls();
  }

  /** Re-attach OrbitControls to a new canvas (e.g. after panel migration). */
  attachToCanvas(canvas: HTMLCanvasElement): void {
    const oldTarget = this.controls.target.clone();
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
    this.controls.target.copy(DEFAULT_TARGET);
  }

  /** Enable camera interaction. */
  enable(): void {
    this.controls.enabled = true;
  }

  /** Disable camera interaction (e.g. during modal dialogs). */
  disable(): void {
    this.controls.enabled = false;
  }

  /** Focus the camera on a set of objects, fitting them in view. */
  focusOn(objects: THREE.Object3D[]): void {
    if (objects.length === 0) return;

    const box = new THREE.Box3();
    for (const obj of objects) {
      box.expandByObject(obj);
    }

    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z);
    const distance = Math.max(maxDim * 1.5, MIN_DISTANCE);

    this.controls.target.copy(center);
    this.camera.position.set(
      center.x,
      center.y + distance * 0.7,
      center.z + distance * 0.7,
    );
    this.controls.update();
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
    this.controls.dispose();
  }
}
