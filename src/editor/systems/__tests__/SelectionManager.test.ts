import { describe, it, expect, vi } from "vitest";
import * as THREE from "three";
import { SelectionManager } from "../SelectionManager";
import { EditorStore } from "../../store/EditorStore";
import { EditorScene } from "../../scene/EditorScene";
import { EditorCamera } from "../../scene/EditorCamera";

describe("SelectionManager", () => {
  function createSystem() {
    const scene = new EditorScene();
    const canvas = document.createElement("canvas");
    const camera = new EditorCamera(canvas, 1);
    const store = new EditorStore(scene);
    const selMgr = new SelectionManager(scene, camera, store);
    return { scene, camera, store, selMgr };
  }

  // ── Outline management ─────────────────────────────────────────────────

  describe("updateOutlines", () => {
    it("creates a BoxHelper for each selected object", () => {
      const { scene, store, selMgr } = createSystem();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      store.selectNode(node.id);
      selMgr.updateOutlines();

      // Look for BoxHelper in the overlay scene
      let found = false;
      selMgr.overlayScene.traverse((child) => {
        if (child instanceof THREE.BoxHelper) {
          found = true;
        }
      });
      expect(found).toBe(true);
    });

    it("removes BoxHelper when node is deselected", () => {
      const { store, selMgr } = createSystem();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      store.selectNode(node.id);
      selMgr.updateOutlines();

      store.deselectAll();
      selMgr.updateOutlines();

      let found = false;
      selMgr.overlayScene.traverse((child) => {
        if (child instanceof THREE.BoxHelper) {
          found = true;
        }
      });
      expect(found).toBe(false);
    });

    it("handles multi-select outlines", () => {
      const { store, selMgr } = createSystem();
      const a = store.addNode(store.prefabTree.id, "cube")!;
      const b = store.addNode(store.prefabTree.id, "sphere")!;
      store.selectNode(a.id);
      store.toggleSelect(b.id);
      selMgr.updateOutlines();

      let count = 0;
      selMgr.overlayScene.traverse((child) => {
        if (child instanceof THREE.BoxHelper) count++;
      });
      expect(count).toBe(2);
    });
  });

  // ── dispose ──────────────────────────────────────────────────────────────

  describe("dispose", () => {
    it("removes all outlines from overlay scene", () => {
      const { store, selMgr } = createSystem();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      store.selectNode(node.id);
      selMgr.updateOutlines();

      selMgr.dispose();

      let found = false;
      selMgr.overlayScene.traverse((child) => {
        if (child instanceof THREE.BoxHelper) {
          found = true;
        }
      });
      expect(found).toBe(false);
    });
  });
});
