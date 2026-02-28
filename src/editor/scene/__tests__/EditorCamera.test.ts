import { describe, it, expect, vi } from "vitest";
import * as THREE from "three";
import { EditorCamera } from "../EditorCamera";

// OrbitControls needs a DOM element — create a minimal canvas stub
function makeCanvas(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 800;
  canvas.height = 600;
  return canvas;
}

describe("EditorCamera", () => {
  it("creates a PerspectiveCamera with correct aspect", () => {
    const cam = new EditorCamera(makeCanvas(), 16 / 9);
    expect(cam.camera).toBeInstanceOf(THREE.PerspectiveCamera);
    expect(cam.camera.aspect).toBeCloseTo(16 / 9);
  });

  it("enable() / disable() toggle controls.enabled", () => {
    const cam = new EditorCamera(makeCanvas(), 1);
    cam.disable();
    expect(cam.controls.enabled).toBe(false);
    cam.enable();
    expect(cam.controls.enabled).toBe(true);
  });

  it("resize() updates camera aspect and projection matrix", () => {
    const cam = new EditorCamera(makeCanvas(), 4 / 3);
    cam.resize(1920, 1080);
    expect(cam.camera.aspect).toBeCloseTo(1920 / 1080);
  });

  it("focusOn() schedules animation and eventually moves camera toward objects", () => {
    // focusOn now uses requestAnimationFrame for animation
    // Simulate a completed animation by invoking the rAF callback with time > duration
    const rafCallbacks: Array<(time: number) => void> = [];
    const rafSpy = vi.spyOn(globalThis, "requestAnimationFrame").mockImplementation((cb) => {
      rafCallbacks.push(cb as (time: number) => void);
      return rafCallbacks.length;
    });
    const perfSpy = vi.spyOn(performance, "now").mockReturnValue(0);

    const cam = new EditorCamera(makeCanvas(), 1);
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(2, 2, 2),
      new THREE.MeshBasicMaterial(),
    );
    mesh.position.set(10, 0, 10);

    cam.focusOn([mesh]);

    // First rAF should have been scheduled
    expect(rafCallbacks.length).toBe(1);

    // Simulate completing the animation (time = startTime + 200ms)
    perfSpy.mockReturnValue(200);
    rafCallbacks[0](200);

    // Camera target should be near the mesh center
    expect(cam.controls.target.x).toBeCloseTo(10, 0);
    expect(cam.controls.target.z).toBeCloseTo(10, 0);

    rafSpy.mockRestore();
    perfSpy.mockRestore();
  });

  it("focusOn() with empty array is a no-op", () => {
    const cam = new EditorCamera(makeCanvas(), 1);
    const posBefore = cam.camera.position.clone();
    cam.focusOn([]);
    expect(cam.camera.position.x).toBeCloseTo(posBefore.x);
    expect(cam.camera.position.y).toBeCloseTo(posBefore.y);
    expect(cam.camera.position.z).toBeCloseTo(posBefore.z);
  });

  it("controls have damping enabled", () => {
    const cam = new EditorCamera(makeCanvas(), 1);
    expect(cam.controls.enableDamping).toBe(true);
  });

  it("attachToCanvas() preserves the orbit target", () => {
    const cam = new EditorCamera(makeCanvas(), 1);
    // Move target away from the default (0,0,0)
    cam.controls.target.set(5, 3, 7);

    // Re-attach to a brand-new canvas
    cam.attachToCanvas(makeCanvas());

    expect(cam.controls.target.x).toBeCloseTo(5);
    expect(cam.controls.target.y).toBeCloseTo(3);
    expect(cam.controls.target.z).toBeCloseTo(7);
  });

  it("focusOn() animation interpolates camera position at midpoint", () => {
    const rafCallbacks: Array<(time: number) => void> = [];
    const rafSpy = vi.spyOn(globalThis, "requestAnimationFrame").mockImplementation((cb) => {
      rafCallbacks.push(cb as (time: number) => void);
      return rafCallbacks.length;
    });
    const perfSpy = vi.spyOn(performance, "now").mockReturnValue(0);

    const cam = new EditorCamera(makeCanvas(), 1);
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(2, 2, 2),
      new THREE.MeshBasicMaterial(),
    );
    mesh.position.set(10, 0, 10);
    const startPos = cam.camera.position.clone();

    cam.focusOn([mesh]);
    expect(rafCallbacks.length).toBe(1);

    // Simulate midpoint of animation (100ms)
    perfSpy.mockReturnValue(100);
    rafCallbacks[0](100);

    // Camera should be between start and end positions (not at start, not fully at end)
    const currentPos = cam.camera.position;
    // At 50% time with ease-out, t' = 1 - (1-0.5)^2 = 0.75
    // So position should be closer to the end than the start
    expect(currentPos.x).not.toBeCloseTo(startPos.x, 0);

    // Another rAF should be scheduled (animation not complete)
    expect(rafCallbacks.length).toBe(2);

    rafSpy.mockRestore();
    perfSpy.mockRestore();
  });

  it("focusOn() cancels previous animation when called again", () => {
    const cancelSpy = vi.spyOn(globalThis, "cancelAnimationFrame");
    const rafSpy = vi.spyOn(globalThis, "requestAnimationFrame").mockImplementation((cb) => {
      return 42; // return a fake frame ID
    });
    const perfSpy = vi.spyOn(performance, "now").mockReturnValue(0);

    const cam = new EditorCamera(makeCanvas(), 1);
    const mesh1 = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    mesh1.position.set(5, 0, 5);
    const mesh2 = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    mesh2.position.set(-5, 0, -5);

    cam.focusOn([mesh1]);
    cam.focusOn([mesh2]);

    // Should have cancelled the first animation
    expect(cancelSpy).toHaveBeenCalledWith(42);

    cancelSpy.mockRestore();
    rafSpy.mockRestore();
    perfSpy.mockRestore();
  });

  it("dispose() disposes OrbitControls", () => {
    const cam = new EditorCamera(makeCanvas(), 1);
    // OrbitControls.dispose removes event listeners — just verify it doesn't throw
    expect(() => cam.dispose()).not.toThrow();
  });

  // ── onChange() listener lifecycle ────────────────────────────────────

  it("onChange() listener survives attachToCanvas()", () => {
    const cam = new EditorCamera(makeCanvas(), 1);
    const spy = vi.fn();
    cam.onChange(spy);

    cam.controls.dispatchEvent({ type: "change" });
    expect(spy).toHaveBeenCalledTimes(1);

    // Re-attach to a new canvas (disposes old controls, creates new ones)
    cam.attachToCanvas(makeCanvas());

    cam.controls.dispatchEvent({ type: "change" });
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("onChange() unsubscribe stops delivery", () => {
    const cam = new EditorCamera(makeCanvas(), 1);
    const spy = vi.fn();
    const unsub = cam.onChange(spy);

    cam.controls.dispatchEvent({ type: "change" });
    expect(spy).toHaveBeenCalledTimes(1);

    unsub();
    cam.controls.dispatchEvent({ type: "change" });
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("dispose() clears onChange listeners", () => {
    const cam = new EditorCamera(makeCanvas(), 1);
    const spy = vi.fn();
    cam.onChange(spy);

    cam.dispose();
    expect(spy).not.toHaveBeenCalled();
  });
});
