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

  // ── handleKeyDown ─────────────────────────────────────────────────────

  describe("handleKeyDown", () => {
    function makeKeyEvent(key: string, target?: Partial<HTMLElement>): KeyboardEvent {
      const event = new KeyboardEvent("keydown", { key });
      if (target) {
        Object.defineProperty(event, "target", { value: target });
      }
      return event;
    }

    it("W key sets translate mode", () => {
      const { store, transformSys } = createSystem();
      transformSys.handleKeyDown(makeKeyEvent("w"));
      expect(store.toolMode).toBe("translate");
    });

    it("E key sets rotate mode", () => {
      const { store, transformSys } = createSystem();
      transformSys.handleKeyDown(makeKeyEvent("e"));
      expect(store.toolMode).toBe("rotate");
    });

    it("R key sets scale mode", () => {
      const { store, transformSys } = createSystem();
      transformSys.handleKeyDown(makeKeyEvent("r"));
      expect(store.toolMode).toBe("scale");
    });

    it("Q key sets pan mode", () => {
      const { store, transformSys } = createSystem();
      transformSys.handleKeyDown(makeKeyEvent("q"));
      expect(store.toolMode).toBe("pan");
    });

    it("ignores keys when target is an INPUT element", () => {
      const { store, transformSys } = createSystem();
      store.setToolMode("translate");
      transformSys.handleKeyDown(
        makeKeyEvent("e", { tagName: "INPUT" } as HTMLElement),
      );
      // Should NOT have changed to rotate
      expect(store.toolMode).toBe("translate");
    });

    it("ignores keys when target is a TEXTAREA element", () => {
      const { store, transformSys } = createSystem();
      store.setToolMode("translate");
      transformSys.handleKeyDown(
        makeKeyEvent("r", { tagName: "TEXTAREA" } as HTMLElement),
      );
      expect(store.toolMode).toBe("translate");
    });

    it("ignores keys when target is contentEditable", () => {
      const { store, transformSys } = createSystem();
      store.setToolMode("translate");
      transformSys.handleKeyDown(
        makeKeyEvent("q", {
          tagName: "DIV",
          isContentEditable: true,
        } as unknown as HTMLElement),
      );
      expect(store.toolMode).toBe("translate");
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
