import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { EditorScene } from "../EditorScene";

describe("EditorScene", () => {
  it("creates a scene with the correct background color", () => {
    const es = new EditorScene();
    const bg = es.getScene().background as THREE.Color;
    expect(bg.getHex()).toBe(0x0d0d1a);
  });

  it("starts with no tracked objects", () => {
    const es = new EditorScene();
    expect(es.getObjects()).toHaveLength(0);
  });

  it("addObject() adds to tracked list and scene", () => {
    const es = new EditorScene();
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial(),
    );
    es.addObject(mesh);
    expect(es.getObjects()).toHaveLength(1);
    expect(es.getObjects()[0]).toBe(mesh);
    expect(es.getScene().children).toContain(mesh);
  });

  it("removeObject() removes from tracked list and scene", () => {
    const es = new EditorScene();
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial(),
    );
    es.addObject(mesh);
    es.removeObject(mesh);
    expect(es.getObjects()).toHaveLength(0);
    expect(es.getScene().children).not.toContain(mesh);
  });

  it("removeObject() is a no-op for untracked objects", () => {
    const es = new EditorScene();
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial(),
    );
    // Should not throw
    es.removeObject(mesh);
    expect(es.getObjects()).toHaveLength(0);
  });

  it("getScene() returns the THREE.Scene instance", () => {
    const es = new EditorScene();
    expect(es.getScene()).toBeInstanceOf(THREE.Scene);
  });

  it("scene has fog configured", () => {
    const es = new EditorScene();
    expect(es.getScene().fog).toBeDefined();
  });

  it("grid is added to the scene", () => {
    const es = new EditorScene();
    expect(es.grid).toBeDefined();
    expect(es.getScene().children).toContain(es.grid.helper);
  });

  it("dispose() cleans up ground and grid resources without throwing", () => {
    const es = new EditorScene();
    expect(() => es.dispose()).not.toThrow();
  });
});
