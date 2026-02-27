import { describe, it, expect, vi } from "vitest";
import * as THREE from "three";
import { EditorStore } from "../EditorStore";
import { EditorScene } from "../../scene/EditorScene";
import type { PrefabNode } from "../../primitives/types";

describe("EditorStore — prefab management", () => {
  function createStore(): EditorStore {
    const scene = new EditorScene();
    return new EditorStore(scene);
  }

  // ── Initial state ──────────────────────────────────────────────────────

  describe("initial state", () => {
    it("currentPrefabName starts as null", () => {
      const store = createStore();
      expect(store.currentPrefabName).toBeNull();
    });

    it("isDirty starts as false", () => {
      const store = createStore();
      expect(store.isDirty).toBe(false);
    });
  });

  // ── isDirty tracking ──────────────────────────────────────────────────

  describe("isDirty tracking", () => {
    it("addNode sets isDirty to true", () => {
      const store = createStore();
      store.addNode(store.prefabTree.id, "cube");
      expect(store.isDirty).toBe(true);
    });

    it("removeNode sets isDirty to true", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      store.isDirty = false; // reset
      store.removeNode(node.id);
      expect(store.isDirty).toBe(true);
    });

    it("reparentNode sets isDirty to true", () => {
      const store = createStore();
      const a = store.addNode(store.prefabTree.id, "transform")!;
      const b = store.addNode(store.prefabTree.id, "cube")!;
      store.isDirty = false; // reset
      store.reparentNode(b.id, a.id);
      expect(store.isDirty).toBe(true);
    });

    it("renameNode sets isDirty to true", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      store.isDirty = false;
      store.renameNode(node.id, "Renamed");
      expect(store.isDirty).toBe(true);
    });

    it("duplicateNode sets isDirty to true", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      store.isDirty = false;
      store.duplicateNode(node.id);
      expect(store.isDirty).toBe(true);
    });

    it("updateTransform sets isDirty to true", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      store.isDirty = false;
      store.updateTransform(node.id, "position", [1, 2, 3]);
      expect(store.isDirty).toBe(true);
    });

    it("updateColor sets isDirty to true", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      store.isDirty = false;
      store.updateColor(node.id, "#00ff00");
      expect(store.isDirty).toBe(true);
    });

    it("updateLuminance sets isDirty to true", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      store.isDirty = false;
      store.updateLuminance(node.id, 0.5);
      expect(store.isDirty).toBe(true);
    });

    it("updateOpacity sets isDirty to true", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      store.isDirty = false;
      store.updateOpacity(node.id, 0.5);
      expect(store.isDirty).toBe(true);
    });

    it("updateGeometryParam sets isDirty to true", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      store.isDirty = false;
      store.updateGeometryParam(node.id, "width", 2);
      expect(store.isDirty).toBe(true);
    });

    it("restoreNode sets isDirty to true", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      const savedNode = { ...node, children: [] as PrefabNode[] };
      store.removeNode(node.id);
      store.isDirty = false;
      store.restoreNode(store.prefabTree.id, savedNode);
      expect(store.isDirty).toBe(true);
    });

    it("removeNodeKeepData sets isDirty to true", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      store.isDirty = false;
      store.removeNodeKeepData(node.id);
      expect(store.isDirty).toBe(true);
    });
  });

  // ── setDirty ──────────────────────────────────────────────────────────

  describe("setDirty", () => {
    it("sets isDirty to true", () => {
      const store = createStore();
      store.setDirty();
      expect(store.isDirty).toBe(true);
    });

    it("notifies listeners when changing from false to true", () => {
      const store = createStore();
      const listener = vi.fn();
      store.subscribe(listener);
      store.setDirty();
      expect(listener).toHaveBeenCalledTimes(1);
    });

    it("is a no-op when already dirty", () => {
      const store = createStore();
      store.setDirty();
      const listener = vi.fn();
      store.subscribe(listener);
      store.setDirty();
      expect(listener).not.toHaveBeenCalled();
    });
  });

  // ── setCurrentPrefabName ──────────────────────────────────────────────

  describe("setCurrentPrefabName", () => {
    it("sets the current prefab name", () => {
      const store = createStore();
      store.setCurrentPrefabName("MyPrefab");
      expect(store.currentPrefabName).toBe("MyPrefab");
    });

    it("can be set to null", () => {
      const store = createStore();
      store.setCurrentPrefabName("MyPrefab");
      store.setCurrentPrefabName(null);
      expect(store.currentPrefabName).toBeNull();
    });

    it("notifies listeners", () => {
      const store = createStore();
      const listener = vi.fn();
      store.subscribe(listener);
      store.setCurrentPrefabName("Test");
      expect(listener).toHaveBeenCalledTimes(1);
    });
  });

  // ── clearScene ────────────────────────────────────────────────────────

  describe("clearScene", () => {
    it("creates a fresh root node", () => {
      const store = createStore();
      const oldRootId = store.prefabTree.id;
      store.addNode(store.prefabTree.id, "cube");
      store.clearScene();

      expect(store.prefabTree.id).not.toBe(oldRootId);
      expect(store.prefabTree.name).toBe("Root");
      expect(store.prefabTree.type).toBe("transform");
      expect(store.prefabTree.children).toHaveLength(0);
    });

    it("clears selection", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      store.selectNode(node.id);
      store.clearScene();
      expect(store.selectedIds.size).toBe(0);
    });

    it("sceneObjects only contains the new root", () => {
      const store = createStore();
      store.addNode(store.prefabTree.id, "cube");
      store.addNode(store.prefabTree.id, "sphere");
      store.clearScene();
      expect(store.sceneObjects.size).toBe(1);
      expect(store.sceneObjects.has(store.prefabTree.id)).toBe(true);
    });

    it("root Three.js object is a Group", () => {
      const store = createStore();
      store.clearScene();
      const rootObj = store.sceneObjects.get(store.prefabTree.id);
      expect(rootObj).toBeInstanceOf(THREE.Group);
    });

    it("notifies listeners", () => {
      const store = createStore();
      const listener = vi.fn();
      store.subscribe(listener);
      store.clearScene();
      expect(listener).toHaveBeenCalled();
    });

    it("clears undo/redo stacks", () => {
      const store = createStore();
      store.addNode(store.prefabTree.id, "cube");
      store.clearScene();
      expect(store.undoManager.canUndo()).toBe(false);
      expect(store.undoManager.canRedo()).toBe(false);
    });
  });

  // ── newPrefab ─────────────────────────────────────────────────────────

  describe("newPrefab", () => {
    it("sets currentPrefabName", () => {
      const store = createStore();
      store.newPrefab("MyPrefab");
      expect(store.currentPrefabName).toBe("MyPrefab");
    });

    it("sets isDirty to false", () => {
      const store = createStore();
      store.addNode(store.prefabTree.id, "cube");
      expect(store.isDirty).toBe(true);
      store.newPrefab("Clean");
      expect(store.isDirty).toBe(false);
    });

    it("creates a fresh empty root", () => {
      const store = createStore();
      store.addNode(store.prefabTree.id, "cube");
      store.newPrefab("Fresh");
      expect(store.prefabTree.children).toHaveLength(0);
      expect(store.prefabTree.name).toBe("Root");
    });

    it("clears selection", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      store.selectNode(node.id);
      store.newPrefab("New");
      expect(store.selectedIds.size).toBe(0);
    });
  });

  // ── loadPrefab ────────────────────────────────────────────────────────

  describe("loadPrefab", () => {
    function makeTestTree(): PrefabNode {
      return {
        id: "root-123",
        name: "TestRoot",
        type: "transform",
        transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        children: [
          {
            id: "child-456",
            name: "TestCube",
            type: "cube",
            transform: { position: [1, 2, 3], rotation: [0, 0, 0], scale: [1, 1, 1] },
            color: "#ff0000",
            luminance: 0.5,
            opacity: 1,
            geometryParams: { width: 1, height: 1, depth: 1 },
            children: [],
          },
        ],
      };
    }

    it("sets currentPrefabName", () => {
      const store = createStore();
      store.loadPrefab("Loaded", makeTestTree());
      expect(store.currentPrefabName).toBe("Loaded");
    });

    it("sets isDirty to false", () => {
      const store = createStore();
      store.addNode(store.prefabTree.id, "cube");
      expect(store.isDirty).toBe(true);
      store.loadPrefab("Loaded", makeTestTree());
      expect(store.isDirty).toBe(false);
    });

    it("replaces the prefab tree with the provided root node", () => {
      const store = createStore();
      const tree = makeTestTree();
      store.loadPrefab("Loaded", tree);
      expect(store.prefabTree.id).toBe("root-123");
      expect(store.prefabTree.name).toBe("TestRoot");
      expect(store.prefabTree.children).toHaveLength(1);
      expect(store.prefabTree.children[0].name).toBe("TestCube");
    });

    it("creates Three.js objects for all nodes in the tree", () => {
      const store = createStore();
      store.loadPrefab("Loaded", makeTestTree());
      expect(store.sceneObjects.has("root-123")).toBe(true);
      expect(store.sceneObjects.has("child-456")).toBe(true);
    });

    it("root Three.js object is a Group", () => {
      const store = createStore();
      store.loadPrefab("Loaded", makeTestTree());
      const rootObj = store.sceneObjects.get("root-123");
      expect(rootObj).toBeInstanceOf(THREE.Group);
    });

    it("child Three.js object is a Mesh", () => {
      const store = createStore();
      store.loadPrefab("Loaded", makeTestTree());
      const childObj = store.sceneObjects.get("child-456");
      expect(childObj).toBeInstanceOf(THREE.Mesh);
    });

    it("clears selection", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      store.selectNode(node.id);
      store.loadPrefab("Loaded", makeTestTree());
      expect(store.selectedIds.size).toBe(0);
    });

    it("clears undo/redo stacks", () => {
      const store = createStore();
      store.addNode(store.prefabTree.id, "cube");
      store.loadPrefab("Loaded", makeTestTree());
      expect(store.undoManager.canUndo()).toBe(false);
    });

    it("notifies listeners", () => {
      const store = createStore();
      const listener = vi.fn();
      store.subscribe(listener);
      store.loadPrefab("Loaded", makeTestTree());
      expect(listener).toHaveBeenCalled();
    });

    it("mutations after load mark as dirty again", () => {
      const store = createStore();
      store.loadPrefab("Loaded", makeTestTree());
      expect(store.isDirty).toBe(false);
      store.addNode(store.prefabTree.id, "sphere");
      expect(store.isDirty).toBe(true);
    });
  });
});
