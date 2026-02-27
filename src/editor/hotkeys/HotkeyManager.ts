import * as THREE from "three";
import type { EditorStore, ToolMode } from "../store/EditorStore";
import type { EditorCamera } from "../scene/EditorCamera";
import type { TransformSystem } from "../systems/TransformSystem";
import type { Grid } from "../scene/Grid";
import { DeleteNodeCommand, DuplicateNodeCommand } from "../commands/HierarchyCommand";

// ─── HotkeyManager — centralized keyboard shortcut handling ─────────────────

export interface HotkeyManagerDeps {
  store: EditorStore;
  camera: EditorCamera;
  transformSystem: TransformSystem;
  grid: Grid;
}

/**
 * Returns true if the active element is a text input, textarea, or contenteditable
 * — in these cases hotkeys should be suppressed.
 */
export function isInputFocused(event: KeyboardEvent): boolean {
  const target = event.target as HTMLElement | null;
  if (!target) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA") return true;
  if (target.isContentEditable) return true;
  return false;
}

export class HotkeyManager {
  private readonly store: EditorStore;
  private readonly camera: EditorCamera;
  private readonly transformSystem: TransformSystem;
  private readonly grid: Grid;

  /** Bound handler for cleanup. */
  private readonly boundHandleKeyDown: (e: KeyboardEvent) => void;

  constructor(deps: HotkeyManagerDeps) {
    this.store = deps.store;
    this.camera = deps.camera;
    this.transformSystem = deps.transformSystem;
    this.grid = deps.grid;

    this.boundHandleKeyDown = this.handleKeyDown.bind(this);
  }

  /** Register the global keydown listener. */
  attach(): void {
    window.addEventListener("keydown", this.boundHandleKeyDown);
  }

  /** Remove the global keydown listener. */
  detach(): void {
    window.removeEventListener("keydown", this.boundHandleKeyDown);
  }

  /** Convenience alias for detach. */
  dispose(): void {
    this.detach();
  }

  /** Central keyboard event handler. */
  handleKeyDown(event: KeyboardEvent): void {
    // Input guard: ignore hotkeys when focus is inside text inputs
    if (isInputFocused(event)) return;

    const isCtrlOrMeta = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();

    // ── Ctrl/Cmd shortcuts ────────────────────────────────────────────────

    if (isCtrlOrMeta) {
      // Save: Ctrl+S
      if (key === "s") {
        event.preventDefault();
        this.store.savePrefab();
        return;
      }

      // Undo: Ctrl+Z (without Shift)
      if (key === "z" && !event.shiftKey) {
        event.preventDefault();
        this.store.undo();
        this.transformSystem.attachToSelection();
        return;
      }

      // Redo: Ctrl+Shift+Z
      if (key === "z" && event.shiftKey) {
        event.preventDefault();
        this.store.redo();
        this.transformSystem.attachToSelection();
        return;
      }

      // Redo: Ctrl+Y
      if (key === "y") {
        event.preventDefault();
        this.store.redo();
        this.transformSystem.attachToSelection();
        return;
      }

      // Duplicate: Ctrl+D
      if (key === "d") {
        event.preventDefault();
        this.duplicateSelection();
        return;
      }

      // Don't process further if Ctrl/Cmd is held (avoid conflict with browser shortcuts)
      return;
    }

    // ── Single-key shortcuts (no Ctrl/Cmd) ───────────────────────────────

    switch (key) {
      case "q":
        this.transformSystem.setMode("pan");
        break;
      case "w":
        this.transformSystem.setMode("translate");
        break;
      case "e":
        this.transformSystem.setMode("rotate");
        break;
      case "r":
        this.transformSystem.setMode("scale");
        break;
      case "f":
        this.focusOnSelection();
        break;
      case " ":
        this.transformSystem.toggleSpace();
        break;
      case "delete":
      case "backspace":
        event.preventDefault();
        this.deleteSelection();
        break;
    }
  }

  // ── Action implementations ────────────────────────────────────────────────

  /** Focus camera on the currently selected objects with animation. */
  private focusOnSelection(): void {
    const objects: THREE.Object3D[] = [];
    for (const id of this.store.selectedIds) {
      const obj = this.store.sceneObjects.get(id);
      if (obj) objects.push(obj);
    }
    if (objects.length === 0) return;
    this.camera.focusOn(objects);
  }

  /** Delete all selected objects via undoable commands. */
  private deleteSelection(): void {
    const ids = Array.from(this.store.selectedIds);
    if (ids.length === 0) return;

    // Don't delete the root node
    const rootId = this.store.prefabTree.id;
    const deletableIds = ids.filter((id) => id !== rootId);
    if (deletableIds.length === 0) return;

    for (const id of deletableIds) {
      // Verify node still exists (earlier deletions in this batch may have removed children)
      const node = this.store.findNode(id);
      if (!node) continue;

      const cmd = new DeleteNodeCommand(this.store, id);
      this.store.executeCommand(cmd);
    }

    this.store.deselectAll();
    this.transformSystem.attachToSelection();
  }

  /** Duplicate all selected objects via undoable commands. */
  private duplicateSelection(): void {
    const ids = Array.from(this.store.selectedIds);
    if (ids.length === 0) return;

    // Don't duplicate the root node
    const rootId = this.store.prefabTree.id;
    const duplicableIds = ids.filter((id) => id !== rootId);
    if (duplicableIds.length === 0) return;

    const newIds: string[] = [];
    for (const id of duplicableIds) {
      const cmd = new DuplicateNodeCommand(this.store, id);
      this.store.executeCommand(cmd);
      const duped = cmd.getDuplicatedNode();
      if (duped) newIds.push(duped.id);
    }

    // Select the duplicated nodes
    if (newIds.length > 0) {
      this.store.deselectAll();
      for (const id of newIds) {
        this.store.toggleSelect(id);
      }
      this.transformSystem.attachToSelection();
    }
  }
}
