import { describe, it, expect } from "vitest";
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

  it("focusOn() moves camera toward the objects", () => {
    const cam = new EditorCamera(makeCanvas(), 1);
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(2, 2, 2),
      new THREE.MeshBasicMaterial(),
    );
    mesh.position.set(10, 0, 10);
    const posBefore = cam.camera.position.clone();
    cam.focusOn([mesh]);
    expect(cam.camera.position).not.toEqual(posBefore);
    // Camera target should be near the mesh center
    expect(cam.controls.target.x).toBeCloseTo(10, 0);
    expect(cam.controls.target.z).toBeCloseTo(10, 0);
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

  it("dispose() disposes OrbitControls", () => {
    const cam = new EditorCamera(makeCanvas(), 1);
    // OrbitControls.dispose removes event listeners — just verify it doesn't throw
    expect(() => cam.dispose()).not.toThrow();
  });
});
