import * as THREE from "three";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import type { EditorScene } from "../scene/EditorScene";
import type { EditorCamera } from "../scene/EditorCamera";
import type { EditorStore } from "../store/EditorStore";
import type { ToolMode } from "../store/EditorStore";
import type { SnapManager } from "./SnapManager";

// ─── TransformSystem — wraps TransformControls with multi-select pivot ──────

const RAD2DEG = 180 / Math.PI;

export class TransformSystem {
  private readonly editorScene: EditorScene;
  private readonly editorCamera: EditorCamera;
  private readonly store: EditorStore;
  private readonly snapManager: SnapManager;

  /** The Three.js TransformControls instance. */
  controls: TransformControls | null = null;

  /** The helper root (visual gizmo) added to the scene. */
  private helper: THREE.Object3D | null = null;

  /** Temporary pivot group used for multi-select transforms. */
  private pivot: THREE.Group | null = null;

  /** Original parent info for objects reparented to pivot. */
  private pivotChildren: Array<{
    id: string;
    obj: THREE.Object3D;
    originalParent: THREE.Object3D;
    originalPosition: THREE.Vector3;
    originalRotation: THREE.Euler;
    originalScale: THREE.Vector3;
  }> = [];

  /** Bound event handlers for cleanup. */
  private onDraggingChanged: ((event: any) => void) | null = null;
  private onObjectChange: ((event: any) => void) | null = null;

  constructor(
    editorScene: EditorScene,
    editorCamera: EditorCamera,
    store: EditorStore,
    snapManager: SnapManager,
  ) {
    this.editorScene = editorScene;
    this.editorCamera = editorCamera;
    this.store = store;
    this.snapManager = snapManager;
  }

  /** Initialize TransformControls. Must be called after the renderer canvas is available. */
  init(canvas: HTMLCanvasElement): void {
    if (this.controls) return;

    this.controls = new TransformControls(this.editorCamera.camera, canvas);
    this.helper = this.controls.getHelper();
    this.helper.userData.isTransformHelper = true;
    // Mark the entire helper tree so raycasting can ignore it
    this.helper.traverse((child) => {
      child.userData.isTransformHelper = true;
    });
    this.editorScene.getScene().add(this.helper);

    // Disable OrbitControls while dragging gizmo
    this.onDraggingChanged = (event: any) => {
      if (event.value) {
        this.editorCamera.disable();
      } else {
        this.editorCamera.enable();
        // On drag end, sync transforms back to store
        this.syncTransformsToStore();
        // Clean up pivot if multi-select
        this.destroyPivot();
      }
    };
    this.controls.addEventListener("dragging-changed", this.onDraggingChanged);

    // Apply snapping during drag
    this.onObjectChange = () => {
      if (!this.controls || !this.store.snapEnabled) return;

      const obj = this.controls.object;
      if (!obj) return;

      const mode = this.controls.mode as "translate" | "rotate" | "scale";
      this.snapManager.applySnap(obj, mode);
    };
    this.controls.addEventListener("objectChange", this.onObjectChange);

    // Apply current store state
    this.syncFromStore();
  }

  /** Sync TransformControls mode/space from the EditorStore. */
  syncFromStore(): void {
    if (!this.controls) return;

    const mode = this.store.toolMode;
    if (mode === "pan") {
      this.controls.detach();
      return;
    }

    this.controls.setMode(mode);
    this.controls.setSpace(this.store.transformSpace);

    // Update snapping on TransformControls (used for visual snapping indicators)
    if (this.store.snapEnabled) {
      this.controls.setTranslationSnap(0.5);
      this.controls.setRotationSnap(THREE.MathUtils.degToRad(15));
      this.controls.setScaleSnap(0.1);
    } else {
      this.controls.setTranslationSnap(null);
      this.controls.setRotationSnap(null);
      this.controls.setScaleSnap(null);
    }
  }

  /** Set tool mode and update controls. */
  setMode(mode: ToolMode): void {
    this.store.setToolMode(mode);
    if (!this.controls) return;

    if (mode === "pan") {
      this.controls.detach();
      return;
    }

    this.controls.setMode(mode);
    // Re-attach to selection if there is one
    this.attachToSelection();
  }

  /** Toggle transform space between world and local. */
  toggleSpace(): void {
    const newSpace = this.store.transformSpace === "world" ? "local" : "world";
    this.store.setTransformSpace(newSpace);
    if (this.controls) {
      this.controls.setSpace(newSpace);
    }
  }

  /** Attach TransformControls to the current selection. */
  attachToSelection(): void {
    if (!this.controls) return;
    if (this.store.toolMode === "pan") {
      this.controls.detach();
      return;
    }

    const selectedIds = Array.from(this.store.selectedIds);

    if (selectedIds.length === 0) {
      this.controls.detach();
      return;
    }

    if (selectedIds.length === 1) {
      // Single object selection
      const obj = this.store.sceneObjects.get(selectedIds[0]);
      if (obj) {
        this.controls.attach(obj);
      }
      return;
    }

    // Multi-select: create pivot at average center
    this.createPivot(selectedIds);
  }

  /** Create a temporary pivot group for multi-select transforms. */
  private createPivot(selectedIds: string[]): void {
    this.destroyPivot();

    // Compute average world position of selected objects
    const center = new THREE.Vector3();
    const objects: THREE.Object3D[] = [];

    for (const id of selectedIds) {
      const obj = this.store.sceneObjects.get(id);
      if (obj) {
        const worldPos = new THREE.Vector3();
        obj.getWorldPosition(worldPos);
        center.add(worldPos);
        objects.push(obj);
      }
    }

    if (objects.length === 0) return;
    center.divideScalar(objects.length);

    // Create pivot group at center
    this.pivot = new THREE.Group();
    this.pivot.position.copy(center);
    this.pivot.userData.isPivot = true;
    this.editorScene.getScene().add(this.pivot);

    // Reparent selected objects to pivot
    for (const obj of objects) {
      const id = obj.userData.prefabId as string;
      const originalParent = obj.parent!;

      this.pivotChildren.push({
        id,
        obj,
        originalParent,
        originalPosition: obj.position.clone(),
        originalRotation: obj.rotation.clone(),
        originalScale: obj.scale.clone(),
      });

      // Save world transform, reparent, then restore world position relative to pivot
      const worldPos = new THREE.Vector3();
      const worldQuat = new THREE.Quaternion();
      const worldScale = new THREE.Vector3();
      obj.getWorldPosition(worldPos);
      obj.getWorldQuaternion(worldQuat);
      obj.getWorldScale(worldScale);

      this.pivot.attach(obj);
    }

    // Attach gizmo to pivot
    this.controls!.attach(this.pivot);
  }

  /** Decompose world transforms back to original parents and destroy pivot. */
  private destroyPivot(): void {
    if (!this.pivot) return;

    for (const child of this.pivotChildren) {
      // Get current world transform
      const worldPos = new THREE.Vector3();
      const worldQuat = new THREE.Quaternion();
      const worldScale = new THREE.Vector3();
      child.obj.getWorldPosition(worldPos);
      child.obj.getWorldQuaternion(worldQuat);
      child.obj.getWorldScale(worldScale);

      // Reparent back to original parent
      child.originalParent.attach(child.obj);
    }

    // Clean up pivot
    this.editorScene.getScene().remove(this.pivot);
    this.pivot = null;
    this.pivotChildren = [];

    // Re-attach to selection if still multi-selected
    const selectedIds = Array.from(this.store.selectedIds);
    if (selectedIds.length === 1) {
      const obj = this.store.sceneObjects.get(selectedIds[0]);
      if (obj && this.controls) {
        this.controls.attach(obj);
      }
    }
  }

  /** Sync the current gizmo object transform back to the EditorStore. */
  private syncTransformsToStore(): void {
    if (this.pivot) {
      // Multi-select: sync each child's world transform to store
      for (const child of this.pivotChildren) {
        this.syncObjectToStore(child.id, child.obj);
      }
    } else {
      // Single select
      const selectedIds = Array.from(this.store.selectedIds);
      if (selectedIds.length === 1) {
        const obj = this.store.sceneObjects.get(selectedIds[0]);
        if (obj) {
          this.syncObjectToStore(selectedIds[0], obj);
        }
      }
    }
  }

  /** Write a Three.js object's local transform back to the store as PrefabNode data. */
  private syncObjectToStore(id: string, obj: THREE.Object3D): void {
    const pos = obj.position;
    const rot = obj.rotation;
    const scl = obj.scale;

    // Position: direct copy
    this.store.updateTransform(id, "position", [pos.x, pos.y, pos.z]);

    // Rotation: convert radians → degrees for PrefabNode
    this.store.updateTransform(id, "rotation", [
      rot.x * RAD2DEG,
      rot.y * RAD2DEG,
      rot.z * RAD2DEG,
    ]);

    // Scale: direct copy
    this.store.updateTransform(id, "scale", [scl.x, scl.y, scl.z]);
  }

  /** Handle keyboard shortcuts for tool mode switching. */
  handleKeyDown(event: KeyboardEvent): void {
    // Ignore if typing in an input field
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
      return;
    }

    switch (event.key.toLowerCase()) {
      case "w":
        this.setMode("translate");
        break;
      case "e":
        this.setMode("rotate");
        break;
      case "r":
        this.setMode("scale");
        break;
      case "q":
        this.setMode("pan");
        break;
    }
  }

  dispose(): void {
    this.destroyPivot();

    if (this.controls) {
      if (this.onDraggingChanged) {
        this.controls.removeEventListener("dragging-changed", this.onDraggingChanged);
      }
      if (this.onObjectChange) {
        this.controls.removeEventListener("objectChange", this.onObjectChange);
      }
      this.controls.detach();
      this.controls.dispose();
    }

    if (this.helper) {
      this.editorScene.getScene().remove(this.helper);
    }

    this.controls = null;
    this.helper = null;
    this.onDraggingChanged = null;
    this.onObjectChange = null;
  }
}
