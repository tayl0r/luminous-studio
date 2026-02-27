import * as THREE from "three";
import type { EditorStore } from "../store/EditorStore";

// ─── SnapManager — snaps transform values to configurable increments ────────

export const SNAP_POSITION = 0.5;
export const SNAP_ROTATION_DEG = 15;
export const SNAP_ROTATION_RAD = THREE.MathUtils.degToRad(SNAP_ROTATION_DEG);
export const SNAP_SCALE = 0.1;

export class SnapManager {
  private readonly store: EditorStore;

  constructor(store: EditorStore) {
    this.store = store;
  }

  /** Snap a value to the nearest increment. */
  static snapValue(value: number, increment: number): number {
    return Math.round(value / increment) * increment;
  }

  /** Snap a Vector3 position in-place. */
  static snapPosition(vec: THREE.Vector3): void {
    vec.x = SnapManager.snapValue(vec.x, SNAP_POSITION);
    vec.y = SnapManager.snapValue(vec.y, SNAP_POSITION);
    vec.z = SnapManager.snapValue(vec.z, SNAP_POSITION);
  }

  /** Snap an Euler rotation (in radians) in-place. */
  static snapRotation(euler: THREE.Euler): void {
    euler.x = SnapManager.snapValue(euler.x, SNAP_ROTATION_RAD);
    euler.y = SnapManager.snapValue(euler.y, SNAP_ROTATION_RAD);
    euler.z = SnapManager.snapValue(euler.z, SNAP_ROTATION_RAD);
  }

  /** Snap a Vector3 scale in-place. */
  static snapScale(vec: THREE.Vector3): void {
    vec.x = SnapManager.snapValue(vec.x, SNAP_SCALE);
    vec.y = SnapManager.snapValue(vec.y, SNAP_SCALE);
    vec.z = SnapManager.snapValue(vec.z, SNAP_SCALE);
  }

  /** Apply snapping to a Three.js object's current transform, if snapping is enabled. */
  applySnap(object: THREE.Object3D, mode: "translate" | "rotate" | "scale"): void {
    if (!this.store.snapEnabled) return;

    if (mode === "translate") {
      SnapManager.snapPosition(object.position);
    } else if (mode === "rotate") {
      SnapManager.snapRotation(object.rotation);
    } else if (mode === "scale") {
      SnapManager.snapScale(object.scale);
    }
  }

  dispose(): void {
    // No resources to clean up
  }
}
