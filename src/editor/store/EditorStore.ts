import * as THREE from "three";
import type { EditorScene } from "../scene/EditorScene";
import type { PrefabNode, NodeType } from "../primitives/types";
import { createDefaultNode } from "../primitives/types";
import { createObject3D, createGeometry, disposeObject, buildSceneGraph } from "../primitives/PrimitiveFactory";
import { UndoManager } from "./UndoManager";
import type { ICommand } from "../commands/ICommand";
import { serialize } from "../persistence/PrefabSerializer";
import * as ApiClient from "../persistence/ApiClient";
import { deserializeRenderConfig, serializeRenderConfig } from "../persistence/RenderConfigSerializer";
import type { RenderConfig } from "../persistence/RenderConfigSerializer";
export type { RenderConfig };

// ─── EditorStore — central state for the prefab hierarchy ───────────────────

export type ToolMode = "pan" | "translate" | "rotate" | "scale";
export type TransformSpace = "world" | "local";
export type StoreListener = () => void;

export class EditorStore {
  private readonly editorScene: EditorScene;

  /** The root PrefabNode (always a transform group). */
  prefabTree: PrefabNode;

  /** Currently selected node IDs. */
  selectedIds: Set<string> = new Set();

  /** Maps PrefabNode ID -> Three.js Object3D. */
  sceneObjects: Map<string, THREE.Object3D> = new Map();

  /** Current transform gizmo mode. */
  toolMode: ToolMode = "translate";

  /** Whether snapping is enabled for transform operations. */
  snapEnabled: boolean = true;

  /** Transform space: world or local axes. */
  transformSpace: TransformSpace = "world";

  /** Undo/redo manager for command pattern. */
  readonly undoManager = new UndoManager();

  /** Name of the currently open prefab (null if none). */
  currentPrefabName: string | null = null;

  /** True if the scene has unsaved changes. */
  isDirty: boolean = false;

  /** True while a save operation is in-flight. */
  isSaving: boolean = false;

  /** Active render config data. */
  activeRenderConfig: RenderConfig | null = null;

  /** Name of the active render config. */
  activeRenderConfigName: string | null = null;

  /** Subscription listeners (for useSyncExternalStore). */
  private listeners: Set<StoreListener> = new Set();

  /** Monotonic version counter for snapshot identity. */
  private version = 0;

  /** Selection-change callbacks (fired whenever selectedIds mutates). */
  private selectionCallbacks: Set<() => void> = new Set();

  /** Monotonic counter incremented on every selection change. */
  private _selectionVersion = 0;
  get selectionVersion(): number { return this._selectionVersion; }

  constructor(editorScene: EditorScene) {
    this.editorScene = editorScene;

    // Create the root transform node
    this.prefabTree = {
      id: crypto.randomUUID(),
      name: "Root",
      type: "transform",
      transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      children: [],
    };

    // Build the root group and add to the scene
    const { root, objectMap } = buildSceneGraph(this.prefabTree);
    this.sceneObjects = objectMap;
    this.editorScene.addObject(root);
  }

  // ── Subscription API (for useSyncExternalStore) ─────────────────────────

  subscribe = (listener: StoreListener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): number => {
    return this.version;
  };

  private notify(): void {
    this.version++;
    for (const listener of this.listeners) {
      listener();
    }
  }

  /** Register a callback fired whenever selectedIds changes. Returns an unsubscribe function. */
  onSelectionChange = (cb: () => void): (() => void) => {
    this.selectionCallbacks.add(cb);
    return () => { this.selectionCallbacks.delete(cb); };
  };

  private fireSelectionChange(): void {
    this._selectionVersion++;
    for (const cb of this.selectionCallbacks) cb();
  }

  /** Public wrapper for notify — used by TransformSystem to trigger UI updates during gizmo drag. */
  notifyChange(): void {
    this.notify();
  }

  // ── Node lookup helpers ─────────────────────────────────────────────────

  /** Find a node by ID in the tree. Returns null if not found. */
  findNode(id: string, root: PrefabNode = this.prefabTree): PrefabNode | null {
    if (root.id === id) return root;
    for (const child of root.children) {
      const found = this.findNode(id, child);
      if (found) return found;
    }
    return null;
  }

  /** Find the parent of a node by ID. Returns null for root or not found. */
  findParent(id: string, root: PrefabNode = this.prefabTree): PrefabNode | null {
    for (const child of root.children) {
      if (child.id === id) return root;
      const found = this.findParent(id, child);
      if (found) return found;
    }
    return null;
  }

  // ── Mutation methods ────────────────────────────────────────────────────

  /** Add a new child node of the given type under parentId. Returns the new node. */
  addNode(parentId: string, type: NodeType): PrefabNode | null {
    const parent = this.findNode(parentId);
    if (!parent) return null;

    const node = createDefaultNode(type);
    parent.children.push(node);

    // Create Three.js object and attach to parent
    const obj = createObject3D(node);
    this.sceneObjects.set(node.id, obj);

    const parentObj = this.sceneObjects.get(parentId);
    if (parentObj) {
      parentObj.add(obj);
    }

    this.isDirty = true;
    this.notify();
    return node;
  }

  /** Remove a node and all its descendants. Cannot remove the root. */
  removeNode(id: string): boolean {
    if (id === this.prefabTree.id) return false;

    const parent = this.findParent(id);
    if (!parent) return false;

    const idx = parent.children.findIndex((c) => c.id === id);
    if (idx === -1) return false;

    // Remove from tree
    const [removed] = parent.children.splice(idx, 1);

    // Remove from Three.js scene
    const obj = this.sceneObjects.get(id);
    if (obj) {
      obj.removeFromParent();
      disposeObject(obj);
    }

    // Clean up all descendant entries from sceneObjects and selectedIds
    const sizeBefore = this.selectedIds.size;
    this.cleanupDescendants(removed);
    const selectionChanged = this.selectedIds.size !== sizeBefore;

    this.isDirty = true;
    this.notify();
    if (selectionChanged) this.fireSelectionChange();
    return true;
  }

  /** Recursively clean up sceneObjects and selectedIds for a removed subtree. */
  private cleanupDescendants(node: PrefabNode): void {
    this.sceneObjects.delete(node.id);
    this.selectedIds.delete(node.id);
    for (const child of node.children) {
      this.cleanupDescendants(child);
    }
  }

  /** Reparent a node under a new parent. Cannot reparent root. Cannot reparent to own descendant. */
  reparentNode(id: string, newParentId: string): boolean {
    if (id === this.prefabTree.id) return false;
    if (id === newParentId) return false;

    // Prevent reparenting to a descendant
    const node = this.findNode(id);
    if (!node) return false;
    if (this.findNode(newParentId, node)) return false;

    const newParent = this.findNode(newParentId);
    if (!newParent) return false;

    const oldParent = this.findParent(id);
    if (!oldParent) return false;

    // Remove from old parent
    const idx = oldParent.children.findIndex((c) => c.id === id);
    if (idx === -1) return false;
    oldParent.children.splice(idx, 1);

    // Add to new parent
    newParent.children.push(node);

    // Update Three.js scene graph
    const obj = this.sceneObjects.get(id);
    const newParentObj = this.sceneObjects.get(newParentId);
    if (obj && newParentObj) {
      obj.removeFromParent();
      newParentObj.add(obj);
    }

    this.isDirty = true;
    this.notify();
    return true;
  }

  /** Rename a node. */
  renameNode(id: string, name: string): boolean {
    const node = this.findNode(id);
    if (!node) return false;

    node.name = name;

    const obj = this.sceneObjects.get(id);
    if (obj) {
      obj.name = name;
    }

    this.isDirty = true;
    this.notify();
    return true;
  }

  /** Deep-clone a node and all its children, adding the clone as a sibling. */
  duplicateNode(id: string): PrefabNode | null {
    if (id === this.prefabTree.id) return null;

    const node = this.findNode(id);
    if (!node) return null;

    const parent = this.findParent(id);
    if (!parent) return null;

    const clone = this.deepCloneNode(node);
    clone.name = `${node.name} (copy)`;
    parent.children.push(clone);

    // Build Three.js objects for the clone subtree
    const { root: cloneObj, objectMap } = buildSceneGraph(clone);
    for (const [nid, obj] of objectMap) {
      this.sceneObjects.set(nid, obj);
    }

    const parentObj = this.sceneObjects.get(parent.id);
    if (parentObj) {
      parentObj.add(cloneObj);
    }

    this.isDirty = true;
    this.notify();
    return clone;
  }

  /** Deep clone a PrefabNode tree, assigning new IDs to all nodes. */
  private deepCloneNode(node: PrefabNode): PrefabNode {
    return {
      ...node,
      id: crypto.randomUUID(),
      transform: {
        position: [...node.transform.position],
        rotation: [...node.transform.rotation],
        scale: [...node.transform.scale],
      },
      geometryParams: node.geometryParams ? { ...node.geometryParams } : undefined,
      children: node.children.map((c) => this.deepCloneNode(c)),
    };
  }

  // ── Selection ───────────────────────────────────────────────────────────

  /** Select a single node (deselects all others). */
  selectNode(id: string): void {
    this.selectedIds.clear();
    this.selectedIds.add(id);
    this.notify();
    this.fireSelectionChange();
  }

  /** Toggle selection of a node (for multi-select via Ctrl/Cmd-click). */
  toggleSelect(id: string): void {
    if (this.selectedIds.has(id)) {
      this.selectedIds.delete(id);
    } else {
      this.selectedIds.add(id);
    }
    this.notify();
    this.fireSelectionChange();
  }

  /** Deselect all nodes. */
  deselectAll(): void {
    if (this.selectedIds.size === 0) return;
    this.selectedIds.clear();
    this.notify();
    this.fireSelectionChange();
  }

  /** Select a contiguous range from anchorId to endId within orderedIds. */
  selectRange(orderedIds: string[], anchorId: string, endId: string): void {
    const anchorIdx = orderedIds.indexOf(anchorId);
    const endIdx = orderedIds.indexOf(endId);
    if (anchorIdx === -1 || endIdx === -1) return;
    const start = Math.min(anchorIdx, endIdx);
    const end = Math.max(anchorIdx, endIdx);
    this.selectedIds.clear();
    for (let i = start; i <= end; i++) this.selectedIds.add(orderedIds[i]);
    this.notify();
    this.fireSelectionChange();
  }

  /** Replace the entire selection with a set of IDs. */
  selectSet(ids: string[]): void {
    this.selectedIds.clear();
    for (const id of ids) this.selectedIds.add(id);
    this.notify();
    this.fireSelectionChange();
  }

  // ── Tool / snap / space state ─────────────────────────────────────────

  /** Set the active transform tool mode. */
  setToolMode(mode: ToolMode): void {
    if (this.toolMode === mode) return;
    this.toolMode = mode;
    this.notify();
  }

  /** Toggle snapping on/off. */
  setSnapEnabled(enabled: boolean): void {
    if (this.snapEnabled === enabled) return;
    this.snapEnabled = enabled;
    this.notify();
  }

  /** Set transform space (world or local). */
  setTransformSpace(space: TransformSpace): void {
    if (this.transformSpace === space) return;
    this.transformSpace = space;
    this.notify();
  }

  // ── Property update methods ───────────────────────────────────────────

  private static readonly DEG2RAD = Math.PI / 180;

  /** Update a transform property (position, rotation, or scale) for a node. */
  updateTransform(
    id: string,
    property: "position" | "rotation" | "scale",
    value: [number, number, number],
  ): boolean {
    const node = this.findNode(id);
    if (!node) return false;

    node.transform[property] = [...value];

    const obj = this.sceneObjects.get(id);
    if (obj) {
      if (property === "position") {
        obj.position.set(value[0], value[1], value[2]);
      } else if (property === "rotation") {
        obj.rotation.set(
          value[0] * EditorStore.DEG2RAD,
          value[1] * EditorStore.DEG2RAD,
          value[2] * EditorStore.DEG2RAD,
        );
      } else if (property === "scale") {
        obj.scale.set(value[0], value[1], value[2]);
      }
    }

    this.isDirty = true;
    this.notify();
    return true;
  }

  /** Update the color (diffuse + emissive) for a primitive node. */
  updateColor(id: string, color: string): boolean {
    const node = this.findNode(id);
    if (!node || node.type === "transform") return false;

    node.color = color;

    const obj = this.sceneObjects.get(id);
    if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
      obj.material.color.set(color);
      obj.material.emissive.set(color);
    }

    this.isDirty = true;
    this.notify();
    return true;
  }

  /** Update the emissive intensity (luminance) for a primitive node. */
  updateLuminance(id: string, luminance: number): boolean {
    const node = this.findNode(id);
    if (!node || node.type === "transform") return false;

    node.luminance = luminance;

    const obj = this.sceneObjects.get(id);
    if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
      obj.material.emissiveIntensity = luminance;
    }

    this.isDirty = true;
    this.notify();
    return true;
  }

  /** Update the opacity for a primitive node. */
  updateOpacity(id: string, opacity: number): boolean {
    const node = this.findNode(id);
    if (!node || node.type === "transform") return false;

    node.opacity = opacity;

    const obj = this.sceneObjects.get(id);
    if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
      obj.material.opacity = opacity;
      obj.material.transparent = opacity < 1;
      obj.material.needsUpdate = true;
    }

    this.isDirty = true;
    this.notify();
    return true;
  }

  /** Update a geometry param and rebuild the geometry for a primitive node. */
  updateGeometryParam(id: string, param: string, value: number): boolean {
    const node = this.findNode(id);
    if (!node || node.type === "transform") return false;

    if (!node.geometryParams) {
      node.geometryParams = {};
    }
    node.geometryParams[param] = value;

    const obj = this.sceneObjects.get(id);
    if (obj instanceof THREE.Mesh) {
      // Dispose old geometry and build new one
      obj.geometry.dispose();
      obj.geometry = createGeometry(node);
    }

    this.isDirty = true;
    this.notify();
    return true;
  }

  // ── Undo / Redo API ──────────────────────────────────────────────────────

  /** Execute a command through the undo manager. */
  executeCommand(cmd: ICommand): void {
    this.undoManager.execute(cmd);
  }

  /** Undo the last command. */
  undo(): boolean {
    return this.undoManager.undo();
  }

  /** Redo the last undone command. */
  redo(): boolean {
    return this.undoManager.redo();
  }

  // ── Undo-support helpers ─────────────────────────────────────────────────

  /**
   * Restore a previously removed PrefabNode (and its subtree) under a parent.
   * Rebuilds Three.js objects for the entire subtree.
   * Used by HierarchyCommand undo to re-add deleted nodes.
   */
  restoreNode(parentId: string, node: PrefabNode, insertionIndex?: number): boolean {
    const parent = this.findNode(parentId);
    if (!parent) return false;

    // Insert at original index or append
    if (insertionIndex !== undefined && insertionIndex >= 0 && insertionIndex <= parent.children.length) {
      parent.children.splice(insertionIndex, 0, node);
    } else {
      parent.children.push(node);
    }

    // Build Three.js objects for the subtree
    const { root: obj, objectMap } = buildSceneGraph(node);
    for (const [nid, o] of objectMap) {
      this.sceneObjects.set(nid, o);
    }

    const parentObj = this.sceneObjects.get(parentId);
    if (parentObj) {
      parentObj.add(obj);
    }

    this.isDirty = true;
    this.notify();
    return true;
  }

  /**
   * Remove a node from the tree and Three.js scene without disposing its resources.
   * Used by HierarchyCommand undo of add/duplicate — the node data is kept for potential redo.
   */
  removeNodeKeepData(id: string): boolean {
    if (id === this.prefabTree.id) return false;

    const parent = this.findParent(id);
    if (!parent) return false;

    const idx = parent.children.findIndex((c) => c.id === id);
    if (idx === -1) return false;

    // Remove from tree
    const [removed] = parent.children.splice(idx, 1);

    // Remove from Three.js scene (dispose since we'll rebuild on redo)
    const obj = this.sceneObjects.get(id);
    if (obj) {
      obj.removeFromParent();
      disposeObject(obj);
    }

    // Clean up all descendant entries from sceneObjects and selectedIds
    const sizeBefore = this.selectedIds.size;
    this.cleanupDescendants(removed);
    const selectionChanged = this.selectedIds.size !== sizeBefore;

    this.isDirty = true;
    this.notify();
    if (selectionChanged) this.fireSelectionChange();
    return true;
  }

  // ── Prefab management ─────────────────────────────────────────────────────

  /** Mark the scene as having unsaved changes. */
  setDirty(): void {
    if (this.isDirty) return;
    this.isDirty = true;
    this.notify();
  }

  /** Clear the dirty flag (e.g. after save or delete). */
  clearDirty(): void {
    if (!this.isDirty) return;
    this.isDirty = false;
    this.notify();
  }

  /** Set the current prefab name (for rename tracking). */
  setCurrentPrefabName(name: string | null): void {
    this.currentPrefabName = name;
    this.notify();
  }

  /** Clear the entire scene, removing all objects and resetting to a fresh root Transform node. */
  clearScene(): void {
    // Remove the existing root from the Three.js scene
    const oldRoot = this.sceneObjects.get(this.prefabTree.id);
    if (oldRoot) {
      this.editorScene.removeObject(oldRoot);
      disposeObject(oldRoot);
    }

    // Clear all maps
    this.sceneObjects.clear();
    this.selectedIds.clear();
    this.undoManager.clear();

    // Create fresh root
    this.prefabTree = {
      id: crypto.randomUUID(),
      name: "Root",
      type: "transform",
      transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      children: [],
    };

    const { root, objectMap } = buildSceneGraph(this.prefabTree);
    this.sceneObjects = objectMap;
    this.editorScene.addObject(root);

    this.notify();
    this.fireSelectionChange();
  }

  /**
   * Load a prefab from JSON data. Clears the scene and rebuilds hierarchy from the root node.
   * This is a basic deserialization — Phase 9 will build the full PrefabSerializer.
   */
  loadPrefab(name: string, rootNode: PrefabNode): void {
    // Remove existing root from Three.js scene
    const oldRoot = this.sceneObjects.get(this.prefabTree.id);
    if (oldRoot) {
      this.editorScene.removeObject(oldRoot);
      disposeObject(oldRoot);
    }

    // Clear all maps
    this.sceneObjects.clear();
    this.selectedIds.clear();
    this.undoManager.clear();

    // Set the new tree
    this.prefabTree = rootNode;
    this.currentPrefabName = name;
    this.isDirty = false;

    // Build Three.js scene graph from the loaded tree
    const { root, objectMap } = buildSceneGraph(this.prefabTree);
    this.sceneObjects = objectMap;
    this.editorScene.addObject(root);

    this.notify();
    this.fireSelectionChange();
  }

  /** Create a new empty prefab with the given name. Clears scene and creates root Transform. */
  newPrefab(name: string): void {
    this.clearScene();
    this.currentPrefabName = name;
    this.isDirty = false;
    this.notify();
  }

  /**
   * Save the current prefab to the server.
   * Serializes the tree, calls the API, and clears the dirty flag on success.
   * Returns true on success, false if no prefab is open or the save fails.
   */
  async savePrefab(): Promise<boolean> {
    if (!this.currentPrefabName) return false;

    this.isSaving = true;
    this.notify();

    try {
      const data = serialize(this.prefabTree);
      await ApiClient.savePrefab(this.currentPrefabName, data);
      this.isDirty = false;
      this.isSaving = false;
      this.notify();
      return true;
    } catch (e) {
      console.error("Failed to save prefab:", e);
      this.isSaving = false;
      this.notify();
      return false;
    }
  }

  // ─── Render Config ──────────────────────────────────────────────────────

  /** Load a render config as the active config. Validates and normalizes the data. */
  loadRenderConfig(name: string, data: unknown): void {
    this.activeRenderConfig = deserializeRenderConfig(data);
    this.activeRenderConfigName = name;
    this.notify();
  }

  /** Update one or more fields of the active render config. */
  updateRenderConfig(partial: Partial<RenderConfig>): void {
    if (!this.activeRenderConfig) return;
    Object.assign(this.activeRenderConfig, partial);
    this.notify();
  }

  /** Save the active render config to the server. */
  async saveRenderConfig(): Promise<boolean> {
    if (!this.activeRenderConfigName || !this.activeRenderConfig) return false;
    try {
      const data = serializeRenderConfig(this.activeRenderConfig);
      await ApiClient.saveObject("render-config", this.activeRenderConfigName, data);
      return true;
    } catch (e) {
      console.error("Failed to save render config:", e);
      return false;
    }
  }

  /** Update the active render config name (e.g. after a rename). Calls notify(). */
  setActiveRenderConfigName(name: string): void {
    this.activeRenderConfigName = name;
    this.notify();
  }

  /** Clear the active render config. */
  clearRenderConfig(): void {
    this.activeRenderConfig = null;
    this.activeRenderConfigName = null;
    this.notify();
  }
}
