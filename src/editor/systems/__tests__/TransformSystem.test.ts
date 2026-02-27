import { describe, it, expect, vi } from "vitest";
import * as THREE from "three";
import { TransformSystem } from "../TransformSystem";
import { SnapManager } from "../SnapManager";
import { EditorStore } from "../../store/EditorStore";
import { EditorScene } from "../../scene/EditorScene";
import { EditorCamera } from "../../scene/EditorCamera";

describe("TransformSystem", () => {
  function createSystem() {
    const scene = new EditorScene();
    const canvas = document.createElement("canvas");
    const camera = new EditorCamera(canvas, 1);
    const store = new EditorStore(scene);
    const snapMgr = new SnapManager(store);
    const transformSys = new TransformSystem(scene, camera, store, snapMgr);
    return { scene, camera, store, snapMgr, transformSys, canvas };
  }

  // ── setMode ──────────────────────────────────────────────────────────

  describe("setMode", () => {
    it("updates the store toolMode", () => {
      const { store, transformSys } = createSystem();
      transformSys.setMode("rotate");
      expect(store.toolMode).toBe("rotate");
    });

    it("sets pan mode in store", () => {
      const { store, transformSys } = createSystem();
      transformSys.setMode("pan");
      expect(store.toolMode).toBe("pan");
    });

    it("cycles through all modes", () => {
      const { store, transformSys } = createSystem();
      for (const mode of ["translate", "rotate", "scale", "pan"] as const) {
        transformSys.setMode(mode);
        expect(store.toolMode).toBe(mode);
      }
    });
  });

  // ── toggleSpace ──────────────────────────────────────────────────────

  describe("toggleSpace", () => {
    it("toggles from world to local", () => {
      const { store, transformSys } = createSystem();
      expect(store.transformSpace).toBe("world");
      transformSys.toggleSpace();
      expect(store.transformSpace).toBe("local");
    });

    it("toggles from local back to world", () => {
      const { store, transformSys } = createSystem();
      transformSys.toggleSpace();
      transformSys.toggleSpace();
      expect(store.transformSpace).toBe("world");
    });
  });

  // ── dispose ──────────────────────────────────────────────────────────

  describe("dispose", () => {
    it("can dispose without errors when not initialized", () => {
      const { transformSys } = createSystem();
      expect(() => transformSys.dispose()).not.toThrow();
    });
  });
});
