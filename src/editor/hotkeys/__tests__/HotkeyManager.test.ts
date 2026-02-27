import { describe, it, expect, vi, beforeEach } from "vitest";
import * as THREE from "three";
import { HotkeyManager, isInputFocused } from "../HotkeyManager";
import { EditorStore } from "../../store/EditorStore";
import { EditorScene } from "../../scene/EditorScene";
import { EditorCamera } from "../../scene/EditorCamera";
import { TransformSystem } from "../../systems/TransformSystem";
import { SnapManager } from "../../systems/SnapManager";

// ─── Helpers ─────────────────────────────────────────────────────────────────

function makeCanvas(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 800;
  canvas.height = 600;
  return canvas;
}

function createHotkeyManager() {
  const scene = new EditorScene();
  const canvas = makeCanvas();
  const camera = new EditorCamera(canvas, 1);
  const store = new EditorStore(scene);
  const snapMgr = new SnapManager(store);
  const transformSys = new TransformSystem(scene, camera, store, snapMgr);
  const hotkeyMgr = new HotkeyManager({
    store,
    camera,
    transformSystem: transformSys,
    grid: scene.grid,
  });
  return { scene, camera, store, snapMgr, transformSys, hotkeyMgr };
}

function makeKeyEvent(
  key: string,
  opts?: {
    ctrlKey?: boolean;
    metaKey?: boolean;
    shiftKey?: boolean;
    target?: Partial<HTMLElement>;
  },
): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    key,
    ctrlKey: opts?.ctrlKey ?? false,
    metaKey: opts?.metaKey ?? false,
    shiftKey: opts?.shiftKey ?? false,
    bubbles: true,
    cancelable: true,
  });
  if (opts?.target) {
    Object.defineProperty(event, "target", { value: opts.target });
  }
  return event;
}

// ─── isInputFocused ──────────────────────────────────────────────────────────

describe("isInputFocused", () => {
  it("returns true when target is an INPUT element", () => {
    const event = makeKeyEvent("w", { target: { tagName: "INPUT" } as HTMLElement });
    expect(isInputFocused(event)).toBe(true);
  });

  it("returns true when target is a TEXTAREA element", () => {
    const event = makeKeyEvent("w", { target: { tagName: "TEXTAREA" } as HTMLElement });
    expect(isInputFocused(event)).toBe(true);
  });

  it("returns true when target is contentEditable", () => {
    const event = makeKeyEvent("w", {
      target: { tagName: "DIV", isContentEditable: true } as unknown as HTMLElement,
    });
    expect(isInputFocused(event)).toBe(true);
  });

  it("returns false for normal DIV targets", () => {
    const event = makeKeyEvent("w", {
      target: { tagName: "DIV", isContentEditable: false } as unknown as HTMLElement,
    });
    expect(isInputFocused(event)).toBe(false);
  });

  it("returns false when target is null", () => {
    const event = makeKeyEvent("w");
    // default target is the window, which should be fine
    Object.defineProperty(event, "target", { value: null });
    expect(isInputFocused(event)).toBe(false);
  });
});

// ─── HotkeyManager ──────────────────────────────────────────────────────────

describe("HotkeyManager", () => {
  // ── Tool mode shortcuts ─────────────────────────────────────────────────

  describe("tool mode shortcuts", () => {
    it("Q sets pan mode", () => {
      const { store, hotkeyMgr } = createHotkeyManager();
      hotkeyMgr.handleKeyDown(makeKeyEvent("q"));
      expect(store.toolMode).toBe("pan");
    });

    it("W sets translate mode", () => {
      const { store, hotkeyMgr } = createHotkeyManager();
      store.setToolMode("pan");
      hotkeyMgr.handleKeyDown(makeKeyEvent("w"));
      expect(store.toolMode).toBe("translate");
    });

    it("E sets rotate mode", () => {
      const { store, hotkeyMgr } = createHotkeyManager();
      hotkeyMgr.handleKeyDown(makeKeyEvent("e"));
      expect(store.toolMode).toBe("rotate");
    });

    it("R sets scale mode", () => {
      const { store, hotkeyMgr } = createHotkeyManager();
      hotkeyMgr.handleKeyDown(makeKeyEvent("r"));
      expect(store.toolMode).toBe("scale");
    });
  });

  // ── Input guard ───────────────────────────────────────────────────────────

  describe("input guard", () => {
    it("ignores hotkeys when target is an INPUT element", () => {
      const { store, hotkeyMgr } = createHotkeyManager();
      store.setToolMode("translate");
      hotkeyMgr.handleKeyDown(
        makeKeyEvent("e", { target: { tagName: "INPUT" } as HTMLElement }),
      );
      expect(store.toolMode).toBe("translate");
    });

    it("ignores hotkeys when target is a TEXTAREA element", () => {
      const { store, hotkeyMgr } = createHotkeyManager();
      store.setToolMode("translate");
      hotkeyMgr.handleKeyDown(
        makeKeyEvent("r", { target: { tagName: "TEXTAREA" } as HTMLElement }),
      );
      expect(store.toolMode).toBe("translate");
    });

    it("ignores hotkeys when target is contentEditable", () => {
      const { store, hotkeyMgr } = createHotkeyManager();
      store.setToolMode("translate");
      hotkeyMgr.handleKeyDown(
        makeKeyEvent("q", {
          target: { tagName: "DIV", isContentEditable: true } as unknown as HTMLElement,
        }),
      );
      expect(store.toolMode).toBe("translate");
    });
  });

  // ── Undo / Redo ──────────────────────────────────────────────────────────

  describe("undo/redo shortcuts", () => {
    it("Ctrl+Z triggers undo", () => {
      const { store, hotkeyMgr } = createHotkeyManager();
      const spy = vi.spyOn(store, "undo");
      hotkeyMgr.handleKeyDown(makeKeyEvent("z", { ctrlKey: true }));
      expect(spy).toHaveBeenCalledOnce();
    });

    it("Ctrl+Shift+Z triggers redo", () => {
      const { store, hotkeyMgr } = createHotkeyManager();
      const spy = vi.spyOn(store, "redo");
      hotkeyMgr.handleKeyDown(makeKeyEvent("z", { ctrlKey: true, shiftKey: true }));
      expect(spy).toHaveBeenCalledOnce();
    });

    it("Ctrl+Y triggers redo", () => {
      const { store, hotkeyMgr } = createHotkeyManager();
      const spy = vi.spyOn(store, "redo");
      hotkeyMgr.handleKeyDown(makeKeyEvent("y", { ctrlKey: true }));
      expect(spy).toHaveBeenCalledOnce();
    });

    it("Meta+Z triggers undo (macOS)", () => {
      const { store, hotkeyMgr } = createHotkeyManager();
      const spy = vi.spyOn(store, "undo");
      hotkeyMgr.handleKeyDown(makeKeyEvent("z", { metaKey: true }));
      expect(spy).toHaveBeenCalledOnce();
    });
  });

  // ── Save ──────────────────────────────────────────────────────────────────

  describe("save shortcut", () => {
    it("Ctrl+S triggers savePrefab", () => {
      const { store, hotkeyMgr } = createHotkeyManager();
      const spy = vi.spyOn(store, "savePrefab").mockResolvedValue(true);
      hotkeyMgr.handleKeyDown(makeKeyEvent("s", { ctrlKey: true }));
      expect(spy).toHaveBeenCalledOnce();
    });
  });

  // ── Delete ────────────────────────────────────────────────────────────────

  describe("delete shortcut", () => {
    it("Delete key removes selected nodes", () => {
      const { store, hotkeyMgr } = createHotkeyManager();
      // Add a node then select it
      const node = store.addNode(store.prefabTree.id, "cube");
      expect(node).not.toBeNull();
      store.selectNode(node!.id);
      expect(store.selectedIds.size).toBe(1);

      hotkeyMgr.handleKeyDown(makeKeyEvent("Delete"));

      // Node should be removed
      expect(store.findNode(node!.id)).toBeNull();
      expect(store.selectedIds.size).toBe(0);
    });

    it("Backspace key removes selected nodes", () => {
      const { store, hotkeyMgr } = createHotkeyManager();
      const node = store.addNode(store.prefabTree.id, "sphere");
      expect(node).not.toBeNull();
      store.selectNode(node!.id);

      hotkeyMgr.handleKeyDown(makeKeyEvent("Backspace"));

      expect(store.findNode(node!.id)).toBeNull();
      expect(store.selectedIds.size).toBe(0);
    });

    it("does not delete root node", () => {
      const { store, hotkeyMgr } = createHotkeyManager();
      store.selectNode(store.prefabTree.id);

      hotkeyMgr.handleKeyDown(makeKeyEvent("Delete"));

      // Root should still exist
      expect(store.prefabTree).toBeDefined();
      expect(store.findNode(store.prefabTree.id)).not.toBeNull();
    });

    it("does nothing with no selection", () => {
      const { store, hotkeyMgr } = createHotkeyManager();
      const node = store.addNode(store.prefabTree.id, "cube");
      expect(node).not.toBeNull();

      // No selection
      store.deselectAll();
      hotkeyMgr.handleKeyDown(makeKeyEvent("Delete"));

      // Node should still exist
      expect(store.findNode(node!.id)).not.toBeNull();
    });
  });

  // ── Duplicate ─────────────────────────────────────────────────────────────

  describe("duplicate shortcut", () => {
    it("Ctrl+D duplicates selected node", () => {
      const { store, hotkeyMgr } = createHotkeyManager();
      const node = store.addNode(store.prefabTree.id, "cube");
      expect(node).not.toBeNull();
      store.selectNode(node!.id);

      const childCountBefore = store.prefabTree.children.length;
      hotkeyMgr.handleKeyDown(makeKeyEvent("d", { ctrlKey: true }));
      const childCountAfter = store.prefabTree.children.length;

      expect(childCountAfter).toBe(childCountBefore + 1);
    });

    it("Ctrl+D selects the duplicated nodes", () => {
      const { store, hotkeyMgr } = createHotkeyManager();
      const node = store.addNode(store.prefabTree.id, "sphere");
      expect(node).not.toBeNull();
      store.selectNode(node!.id);

      hotkeyMgr.handleKeyDown(makeKeyEvent("d", { ctrlKey: true }));

      // Selection should have changed to the new node(s)
      expect(store.selectedIds.has(node!.id)).toBe(false);
      expect(store.selectedIds.size).toBe(1);
    });

    it("does not duplicate root node", () => {
      const { store, hotkeyMgr } = createHotkeyManager();
      store.selectNode(store.prefabTree.id);

      const childCountBefore = store.prefabTree.children.length;
      hotkeyMgr.handleKeyDown(makeKeyEvent("d", { ctrlKey: true }));

      expect(store.prefabTree.children.length).toBe(childCountBefore);
    });
  });

  // ── Focus camera (F key) ──────────────────────────────────────────────────

  describe("focus camera shortcut", () => {
    it("F key calls camera.focusOn with selected objects", () => {
      const { store, camera, hotkeyMgr } = createHotkeyManager();
      const spy = vi.spyOn(camera, "focusOn");

      const node = store.addNode(store.prefabTree.id, "cube");
      expect(node).not.toBeNull();
      store.selectNode(node!.id);

      hotkeyMgr.handleKeyDown(makeKeyEvent("f"));

      expect(spy).toHaveBeenCalledOnce();
      expect(spy.mock.calls[0][0]).toHaveLength(1);
    });

    it("F key does nothing with no selection", () => {
      const { camera, hotkeyMgr } = createHotkeyManager();
      const spy = vi.spyOn(camera, "focusOn");

      hotkeyMgr.handleKeyDown(makeKeyEvent("f"));

      // focusOn should not be called because there are no selected objects
      expect(spy).not.toHaveBeenCalled();
    });
  });

  // ── Space toggles transform space ─────────────────────────────────────────

  describe("space key toggles transform space", () => {
    it("toggles from world to local", () => {
      const { store, hotkeyMgr } = createHotkeyManager();
      expect(store.transformSpace).toBe("world");
      hotkeyMgr.handleKeyDown(makeKeyEvent(" "));
      expect(store.transformSpace).toBe("local");
    });
  });

  // ── attach / detach ───────────────────────────────────────────────────────

  describe("attach / detach", () => {
    it("attach registers a window keydown listener", () => {
      const { hotkeyMgr } = createHotkeyManager();
      const addSpy = vi.spyOn(window, "addEventListener");
      hotkeyMgr.attach();
      expect(addSpy).toHaveBeenCalledWith("keydown", expect.any(Function));
      hotkeyMgr.detach();
      addSpy.mockRestore();
    });

    it("detach removes the window keydown listener", () => {
      const { hotkeyMgr } = createHotkeyManager();
      const removeSpy = vi.spyOn(window, "removeEventListener");
      hotkeyMgr.attach();
      hotkeyMgr.detach();
      expect(removeSpy).toHaveBeenCalledWith("keydown", expect.any(Function));
      removeSpy.mockRestore();
    });

    it("dispose is an alias for detach", () => {
      const { hotkeyMgr } = createHotkeyManager();
      const removeSpy = vi.spyOn(window, "removeEventListener");
      hotkeyMgr.attach();
      hotkeyMgr.dispose();
      expect(removeSpy).toHaveBeenCalledWith("keydown", expect.any(Function));
      removeSpy.mockRestore();
    });
  });

  // ── Delete is undoable ────────────────────────────────────────────────────

  describe("delete is undoable", () => {
    it("deleted nodes can be restored via undo", () => {
      const { store, hotkeyMgr } = createHotkeyManager();
      const node = store.addNode(store.prefabTree.id, "column");
      expect(node).not.toBeNull();
      const nodeId = node!.id;
      store.selectNode(nodeId);

      hotkeyMgr.handleKeyDown(makeKeyEvent("Delete"));
      expect(store.findNode(nodeId)).toBeNull();

      store.undo();
      expect(store.findNode(nodeId)).not.toBeNull();
    });
  });

  // ── Duplicate is undoable ─────────────────────────────────────────────────

  describe("duplicate is undoable", () => {
    it("duplicated nodes can be removed via undo", () => {
      const { store, hotkeyMgr } = createHotkeyManager();
      const node = store.addNode(store.prefabTree.id, "cube");
      expect(node).not.toBeNull();
      store.selectNode(node!.id);

      const childCountBefore = store.prefabTree.children.length;
      hotkeyMgr.handleKeyDown(makeKeyEvent("d", { ctrlKey: true }));
      expect(store.prefabTree.children.length).toBe(childCountBefore + 1);

      store.undo();
      expect(store.prefabTree.children.length).toBe(childCountBefore);
    });
  });
});
