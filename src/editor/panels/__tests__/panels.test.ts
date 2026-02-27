import { describe, it, expect } from "vitest";
import { EditorCamera } from "../../scene/EditorCamera";
import { EditorContext, type EditorContextValue } from "../../EditorContext";
import { EditorScene } from "../../scene/EditorScene";
import { EditorStore } from "../../store/EditorStore";

// ─── Helpers ─────────────────────────────────────────────────────────────────

function makeCanvas(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 800;
  canvas.height = 600;
  return canvas;
}

// ─── EditorCamera.attachToCanvas ─────────────────────────────────────────────

describe("EditorCamera.attachToCanvas", () => {
  it("replaces OrbitControls with new controls on the given canvas", () => {
    const cam = new EditorCamera(makeCanvas(), 1);
    const oldControls = cam.controls;

    const newCanvas = makeCanvas();
    cam.attachToCanvas(newCanvas);

    expect(cam.controls).not.toBe(oldControls);
    expect(cam.controls.enableDamping).toBe(true);
    expect(cam.controls.dampingFactor).toBe(0.08);
  });

  it("preserves camera position across attachToCanvas", () => {
    const cam = new EditorCamera(makeCanvas(), 1);
    const posBefore = cam.camera.position.clone();

    cam.attachToCanvas(makeCanvas());

    expect(cam.camera.position.x).toBeCloseTo(posBefore.x);
    expect(cam.camera.position.y).toBeCloseTo(posBefore.y);
    expect(cam.camera.position.z).toBeCloseTo(posBefore.z);
  });

  it("preserves controls constraints after re-attach", () => {
    const cam = new EditorCamera(makeCanvas(), 1);
    cam.attachToCanvas(makeCanvas());

    expect(cam.controls.minDistance).toBe(3);
    expect(cam.controls.maxDistance).toBe(120);
    expect(cam.controls.maxPolarAngle).toBeCloseTo(Math.PI / 2 - 0.05);
  });

  it("does not throw when called multiple times", () => {
    const cam = new EditorCamera(makeCanvas(), 1);
    expect(() => {
      cam.attachToCanvas(makeCanvas());
      cam.attachToCanvas(makeCanvas());
      cam.attachToCanvas(makeCanvas());
    }).not.toThrow();
  });
});

// ─── EditorContext ───────────────────────────────────────────────────────────

describe("EditorContext", () => {
  it("is a React context object", () => {
    expect(EditorContext).toBeDefined();
    expect(EditorContext.Provider).toBeDefined();
  });

  it("EditorContextValue interface accepts EditorScene, EditorCamera, and EditorStore", () => {
    const scene = new EditorScene();
    const camera = new EditorCamera(makeCanvas(), 1);
    const store = new EditorStore(scene);
    const value: EditorContextValue = {
      editorScene: scene,
      editorCamera: camera,
      editorStore: store,
      selectionManager: null as any,
      transformSystem: null as any,
      snapManager: null as any,
    };
    expect(value.editorScene).toBe(scene);
    expect(value.editorCamera).toBe(camera);
    expect(value.editorStore).toBe(store);
    camera.dispose();
    scene.dispose();
  });
});

// ─── Panel stubs ─────────────────────────────────────────────────────────────

describe("Panel stubs", () => {
  it("HierarchyPanel module exports a function component", async () => {
    const mod = await import("../HierarchyPanel");
    expect(typeof mod.HierarchyPanel).toBe("function");
  });

  it("InspectorPanel module exports a function component", async () => {
    const mod = await import("../InspectorPanel");
    expect(typeof mod.InspectorPanel).toBe("function");
  });

  it("ProjectExplorer module exports a function component", async () => {
    const mod = await import("../ProjectExplorer");
    expect(typeof mod.ProjectExplorer).toBe("function");
  });

  it("ViewportPanel module exports a function component", async () => {
    const mod = await import("../ViewportPanel");
    expect(typeof mod.ViewportPanel).toBe("function");
  });
});
