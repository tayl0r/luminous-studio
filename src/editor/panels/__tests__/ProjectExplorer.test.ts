import { describe, it, expect } from "vitest";
import { EditorStore } from "../../store/EditorStore";
import { EditorScene } from "../../scene/EditorScene";

/**
 * ProjectExplorer integration tests.
 * Since ProjectExplorer is a React component that relies on browser APIs (fetch, window.prompt, etc.),
 * we test the underlying EditorStore methods it calls, and verify the module exports.
 */

describe("ProjectExplorer", () => {
  function createStore(): EditorStore {
    const scene = new EditorScene();
    return new EditorStore(scene);
  }

  it("module exports a function component", async () => {
    const mod = await import("../ProjectExplorer");
    expect(typeof mod.ProjectExplorer).toBe("function");
  });

  // ── Store-level tests for the flows ProjectExplorer uses ────────────

  describe("newPrefab flow", () => {
    it("creates an empty prefab with the given name", () => {
      const store = createStore();
      store.newPrefab("TestPrefab");
      expect(store.currentPrefabName).toBe("TestPrefab");
      expect(store.prefabTree.children).toHaveLength(0);
      expect(store.isDirty).toBe(false);
    });
  });

  describe("loadPrefab flow", () => {
    it("opens a prefab from data", () => {
      const store = createStore();
      store.loadPrefab("LoadedPrefab", {
        id: "load-root",
        name: "Root",
        type: "transform" as const,
        transform: { position: [0, 0, 0] as [number, number, number], rotation: [0, 0, 0] as [number, number, number], scale: [1, 1, 1] as [number, number, number] },
        children: [],
      });
      expect(store.currentPrefabName).toBe("LoadedPrefab");
      expect(store.prefabTree.id).toBe("load-root");
      expect(store.isDirty).toBe(false);
    });
  });

  describe("rename tracking", () => {
    it("setCurrentPrefabName updates the name for an open prefab", () => {
      const store = createStore();
      store.newPrefab("OldName");
      expect(store.currentPrefabName).toBe("OldName");
      store.setCurrentPrefabName("NewName");
      expect(store.currentPrefabName).toBe("NewName");
    });
  });

  describe("delete tracking", () => {
    it("setCurrentPrefabName(null) clears after delete of open prefab", () => {
      const store = createStore();
      store.newPrefab("ToDelete");
      expect(store.currentPrefabName).toBe("ToDelete");
      store.setCurrentPrefabName(null);
      expect(store.currentPrefabName).toBeNull();
    });
  });

  describe("dirty indicator", () => {
    it("isDirty becomes true after mutation on an open prefab", () => {
      const store = createStore();
      store.newPrefab("DirtyTest");
      expect(store.isDirty).toBe(false);
      store.addNode(store.prefabTree.id, "cube");
      expect(store.isDirty).toBe(true);
    });

    it("isDirty resets when opening a new prefab", () => {
      const store = createStore();
      store.newPrefab("First");
      store.addNode(store.prefabTree.id, "cube");
      expect(store.isDirty).toBe(true);
      store.newPrefab("Second");
      expect(store.isDirty).toBe(false);
    });
  });
});
