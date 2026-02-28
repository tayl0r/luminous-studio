import * as THREE from "three";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import type { EditorScene } from "../scene/EditorScene";
import type { EditorCamera } from "../scene/EditorCamera";
import type { EditorStore } from "../store/EditorStore";
import type { ToolMode } from "../store/EditorStore";
import type { SnapManager } from "./SnapManager";
import { TransformCommand, snapshotTransform } from "../commands/TransformCommand";
import type { TransformSnapshot } from "../commands/TransformCommand";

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

  /** Separate scene for the gizmo (rendered after bloom to avoid glow). */
  readonly gizmoScene: THREE.Scene = new THREE.Scene();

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

  /** Captured transforms at drag start, keyed by node ID. */
  private dragBeforeSnapshots: Map<string, TransformSnapshot> = new Map();

  /** Bound event handlers for cleanup. */
  private onDraggingChanged: ((event: any) => void) | null = null;
  private onObjectChange: ((event: any) => void) | null = null;

  /** rAF dedup flag and ID for live inspector sync. */
  private rafPending = false;
  private rafId = 0;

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
    this.controls.setSize(0.75);
    this.helper = this.controls.getHelper();
    this.helper.userData.isTransformHelper = true;
    // Mark the entire helper tree so raycasting can ignore it
    this.helper.traverse((child) => {
      child.userData.isTransformHelper = true;
    });
    // Add helper to separate gizmo scene (rendered after bloom to avoid glow)
    this.gizmoScene.add(this.helper);

    // Disable OrbitControls while dragging gizmo
    this.onDraggingChanged = (event: any) => {
      if (event.value) {
        // Drag start: capture before-state for all selected objects
        this.editorCamera.disable();
        this.dragBeforeSnapshots.clear();
        for (const id of this.store.selectedIds) {
          const snap = snapshotTransform(this.store, id);
          if (snap) {
            this.dragBeforeSnapshots.set(id, snap);
          }
        }
      } else {
        this.editorCamera.enable();
        // Clean up pivot first (reparent back to original parents preserving world transform)
        this.destroyPivot();
        // Then sync transforms to store (now reading correct local transforms)
        this.syncTransformsToStore();

        // Drag end: create TransformCommand with before/after states
        if (this.dragBeforeSnapshots.size > 0) {
          const entries = [];
          for (const [id, before] of this.dragBeforeSnapshots) {
            const after = snapshotTransform(this.store, id);
            if (after) {
              entries.push({ id, before, after });
            }
          }
          if (entries.length > 0) {
            // Push directly to undo stack (execute already happened via gizmo drag)
            const cmd = new TransformCommand(this.store, entries);
            this.store.undoManager.pushExecuted(cmd);
          }
          this.dragBeforeSnapshots.clear();
        }

        // Re-attach gizmo (creates new pivot if multi-select still active)
        this.attachToSelection();
      }
    };
    this.controls.addEventListener("dragging-changed", this.onDraggingChanged);

    // Apply snapping during drag + live inspector sync
    this.onObjectChange = () => {
      if (!this.controls) return;

      const obj = this.controls.object;
      if (!obj) return;

      if (this.store.snapEnabled) {
        const mode = this.controls.mode as "translate" | "rotate" | "scale";
        this.snapManager.applySnap(obj, mode);
      }

      // Throttled live sync to update inspector during drag
      if (!this.rafPending) {
        this.rafPending = true;
        this.rafId = requestAnimationFrame(() => {
          this.rafPending = false;
          this.rafId = 0;
          this.syncLiveTransforms();
        });
      }
    };
    this.controls.addEventListener("objectChange", this.onObjectChange);

    // Apply current store state
    this.syncFromStore();

    // Attach to any pre-existing selection (e.g. URL-restored)
    this.attachToSelection();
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

  /** Live-sync transforms to the store during gizmo drag (rAF-throttled). */
  private syncLiveTransforms(): void {
    if (this.pivot) {
      // Multi-select: compute correct local transforms relative to each object's original parent
      for (const child of this.pivotChildren) {
        child.obj.updateWorldMatrix(true, false);
        child.originalParent.updateWorldMatrix(true, false);
        const parentInverse = child.originalParent.matrixWorld.clone().invert();
        const localMatrix = child.obj.matrixWorld.clone().premultiply(parentInverse);
        const pos = new THREE.Vector3();
        const quat = new THREE.Quaternion();
        const scl = new THREE.Vector3();
        localMatrix.decompose(pos, quat, scl);
        const euler = new THREE.Euler().setFromQuaternion(quat);
        // Write directly to PrefabNode (not via store.updateTransform which touches Three.js objects)
        const node = this.store.findNode(child.id);
        if (node) {
          node.transform.position = [pos.x, pos.y, pos.z];
          node.transform.rotation = [euler.x * RAD2DEG, euler.y * RAD2DEG, euler.z * RAD2DEG];
          node.transform.scale = [scl.x, scl.y, scl.z];
        }
      }
      this.store.isDirty = true;
      this.store.notifyChange();
    } else {
      // Single select: write directly to PrefabNode (1 findNode + 1 notify instead of 3+3)
      const selectedIds = Array.from(this.store.selectedIds);
      if (selectedIds.length === 1) {
        const obj = this.store.sceneObjects.get(selectedIds[0]);
        const node = obj ? this.store.findNode(selectedIds[0]) : null;
        if (obj && node) {
          const pos = obj.position;
          const rot = obj.rotation;
          const scl = obj.scale;
          node.transform.position = [pos.x, pos.y, pos.z];
          node.transform.rotation = [rot.x * RAD2DEG, rot.y * RAD2DEG, rot.z * RAD2DEG];
          node.transform.scale = [scl.x, scl.y, scl.z];
          this.store.isDirty = true;
          this.store.notifyChange();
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

  dispose(): void {
    this.destroyPivot();

    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
      this.rafPending = false;
    }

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
      this.gizmoScene.remove(this.helper);
    }

    this.controls = null;
    this.helper = null;
    this.onDraggingChanged = null;
    this.onObjectChange = null;
  }
}
