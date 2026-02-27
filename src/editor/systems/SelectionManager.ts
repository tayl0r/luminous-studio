import * as THREE from "three";
import type { EditorScene } from "../scene/EditorScene";
import type { EditorCamera } from "../scene/EditorCamera";
import type { EditorStore } from "../store/EditorStore";

// ─── SelectionManager — raycasting & visual selection feedback ──────────────

/** Names/userData keys used to identify non-selectable objects. */
const IGNORED_NAMES = new Set(["Ground", "GridHelper"]);

export class SelectionManager {
  private readonly editorScene: EditorScene;
  private readonly editorCamera: EditorCamera;
  private readonly store: EditorStore;

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();

  /** Active BoxHelper outlines keyed by prefab ID. */
  private readonly outlines = new Map<string, THREE.BoxHelper>();

  /** Outline color for selected objects. */
  private static readonly OUTLINE_COLOR = new THREE.Color(0x00ffff);

  constructor(
    editorScene: EditorScene,
    editorCamera: EditorCamera,
    store: EditorStore,
  ) {
    this.editorScene = editorScene;
    this.editorCamera = editorCamera;
    this.store = store;
  }

  // ── Raycasting ──────────────────────────────────────────────────────────

  /**
   * Handle a click event on the viewport canvas.
   * @param event - The mouse event from the canvas.
   * @param canvas - The renderer canvas element.
   */
  handleClick(event: MouseEvent, canvas: HTMLCanvasElement): void {
    // Compute NDC coordinates
    const rect = canvas.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.editorCamera.camera);

    // Collect all meshes from tracked objects (skip ground, grid, gizmo helpers)
    const meshes: THREE.Mesh[] = [];
    for (const obj of this.editorScene.getObjects()) {
      obj.traverse((child) => {
        if (child instanceof THREE.Mesh && this.isSelectable(child)) {
          meshes.push(child);
        }
      });
    }

    const intersects = this.raycaster.intersectObjects(meshes, false);

    if (intersects.length === 0) {
      // Clicked empty space → deselect all
      this.store.deselectAll();
      this.updateOutlines();
      return;
    }

    // Find the first intersected mesh that has a prefabId
    const hit = intersects[0].object as THREE.Object3D;
    const prefabId = this.findPrefabId(hit);

    if (!prefabId) {
      this.store.deselectAll();
      this.updateOutlines();
      return;
    }

    const isMultiSelect = event.shiftKey || event.ctrlKey || event.metaKey;

    if (isMultiSelect) {
      this.store.toggleSelect(prefabId);
    } else {
      this.store.selectNode(prefabId);
    }

    this.updateOutlines();
  }

  /**
   * Walk up the ancestor chain to find an object with a prefabId in userData.
   */
  private findPrefabId(obj: THREE.Object3D): string | null {
    let current: THREE.Object3D | null = obj;
    while (current) {
      if (current.userData.prefabId) {
        return current.userData.prefabId as string;
      }
      current = current.parent;
    }
    return null;
  }

  /**
   * Determine if an object is selectable (not ground, grid, or gizmo helper).
   */
  private isSelectable(obj: THREE.Object3D): boolean {
    // Walk up to check for ignored names or TransformControls markers
    let current: THREE.Object3D | null = obj;
    while (current) {
      if (IGNORED_NAMES.has(current.name)) return false;
      if (current.type === "GridHelper") return false;
      // TransformControls helper objects have isTransformControls = true
      if ((current as any).isTransformControls) return false;
      if (current.userData.isTransformHelper) return false;
      current = current.parent;
    }
    return true;
  }

  // ── Visual feedback ─────────────────────────────────────────────────────

  /** Sync BoxHelper outlines with the current selection. */
  updateOutlines(): void {
    const selectedIds = this.store.selectedIds;

    // Remove outlines for deselected objects
    for (const [id, outline] of this.outlines) {
      if (!selectedIds.has(id)) {
        this.editorScene.getScene().remove(outline);
        outline.dispose();
        this.outlines.delete(id);
      }
    }

    // Add outlines for newly selected objects
    for (const id of selectedIds) {
      if (!this.outlines.has(id)) {
        const obj = this.store.sceneObjects.get(id);
        if (obj) {
          const outline = new THREE.BoxHelper(obj, SelectionManager.OUTLINE_COLOR);
          outline.userData.isSelectionHelper = true;
          this.editorScene.getScene().add(outline);
          this.outlines.set(id, outline);
        }
      }
    }

    // Update existing outlines (object may have moved)
    for (const [_id, outline] of this.outlines) {
      outline.update();
    }
  }

  /** Call per-frame to keep outlines synced with object transforms. */
  tick(): void {
    for (const [_id, outline] of this.outlines) {
      outline.update();
    }
  }

  dispose(): void {
    for (const [_id, outline] of this.outlines) {
      this.editorScene.getScene().remove(outline);
      outline.dispose();
    }
    this.outlines.clear();
  }
}
