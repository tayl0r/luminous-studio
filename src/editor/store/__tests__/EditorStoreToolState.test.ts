import { describe, it, expect, vi } from "vitest";
import { EditorStore } from "../EditorStore";
import { EditorScene } from "../../scene/EditorScene";

describe("EditorStore — tool/snap/space state", () => {
  function createStore(): EditorStore {
    const scene = new EditorScene();
    return new EditorStore(scene);
  }

  // ── toolMode ──────────────────────────────────────────────────────────

  describe("toolMode", () => {
    it("defaults to translate", () => {
      const store = createStore();
      expect(store.toolMode).toBe("translate");
    });

    it("setToolMode changes the value", () => {
      const store = createStore();
      store.setToolMode("rotate");
      expect(store.toolMode).toBe("rotate");
    });

    it("setToolMode notifies listeners", () => {
      const store = createStore();
      const listener = vi.fn();
      store.subscribe(listener);
      store.setToolMode("scale");
      expect(listener).toHaveBeenCalledTimes(1);
    });

    it("setToolMode is a no-op for same value", () => {
      const store = createStore();
      const listener = vi.fn();
      store.subscribe(listener);
      store.setToolMode("translate"); // same as default
      expect(listener).not.toHaveBeenCalled();
    });

    it("supports all modes", () => {
      const store = createStore();
      for (const mode of ["pan", "translate", "rotate", "scale"] as const) {
        store.setToolMode(mode);
        expect(store.toolMode).toBe(mode);
      }
    });
  });

  // ── snapEnabled ───────────────────────────────────────────────────────

  describe("snapEnabled", () => {
    it("defaults to true", () => {
      const store = createStore();
      expect(store.snapEnabled).toBe(true);
    });

    it("setSnapEnabled changes the value", () => {
      const store = createStore();
      store.setSnapEnabled(false);
      expect(store.snapEnabled).toBe(false);
    });

    it("setSnapEnabled notifies listeners", () => {
      const store = createStore();
      const listener = vi.fn();
      store.subscribe(listener);
      store.setSnapEnabled(false);
      expect(listener).toHaveBeenCalledTimes(1);
    });

    it("setSnapEnabled is a no-op for same value", () => {
      const store = createStore();
      const listener = vi.fn();
      store.subscribe(listener);
      store.setSnapEnabled(true); // same as default
      expect(listener).not.toHaveBeenCalled();
    });
  });

  // ── transformSpace ────────────────────────────────────────────────────

  describe("transformSpace", () => {
    it("defaults to world", () => {
      const store = createStore();
      expect(store.transformSpace).toBe("world");
    });

    it("setTransformSpace changes the value", () => {
      const store = createStore();
      store.setTransformSpace("local");
      expect(store.transformSpace).toBe("local");
    });

    it("setTransformSpace notifies listeners", () => {
      const store = createStore();
      const listener = vi.fn();
      store.subscribe(listener);
      store.setTransformSpace("local");
      expect(listener).toHaveBeenCalledTimes(1);
    });

    it("setTransformSpace is a no-op for same value", () => {
      const store = createStore();
      const listener = vi.fn();
      store.subscribe(listener);
      store.setTransformSpace("world"); // same as default
      expect(listener).not.toHaveBeenCalled();
    });
  });
});
