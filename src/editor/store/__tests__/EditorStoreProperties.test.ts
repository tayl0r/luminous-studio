import { describe, it, expect, vi } from "vitest";
import * as THREE from "three";
import { EditorStore } from "../EditorStore";
import { EditorScene } from "../../scene/EditorScene";

describe("EditorStore — property update methods", () => {
  function createStore(): EditorStore {
    const scene = new EditorScene();
    return new EditorStore(scene);
  }

  function addCube(store: EditorStore) {
    return store.addNode(store.prefabTree.id, "cube")!;
  }

  function addSphere(store: EditorStore) {
    return store.addNode(store.prefabTree.id, "sphere")!;
  }

  function addColumn(store: EditorStore) {
    return store.addNode(store.prefabTree.id, "column")!;
  }

  function getMesh(store: EditorStore, id: string): THREE.Mesh {
    return store.sceneObjects.get(id) as THREE.Mesh;
  }

  function getMaterial(store: EditorStore, id: string): THREE.MeshStandardMaterial {
    return getMesh(store, id).material as THREE.MeshStandardMaterial;
  }

  // ── toggleSelect ──────────────────────────────────────────────────────

  describe("toggleSelect", () => {
    it("adds a node to the selection", () => {
      const store = createStore();
      const a = addCube(store);
      const b = addSphere(store);
      store.selectNode(a.id);
      store.toggleSelect(b.id);
      expect(store.selectedIds.has(a.id)).toBe(true);
      expect(store.selectedIds.has(b.id)).toBe(true);
      expect(store.selectedIds.size).toBe(2);
    });

    it("removes a node from the selection if already selected", () => {
      const store = createStore();
      const a = addCube(store);
      store.selectNode(a.id);
      store.toggleSelect(a.id);
      expect(store.selectedIds.has(a.id)).toBe(false);
      expect(store.selectedIds.size).toBe(0);
    });

    it("notifies listeners", () => {
      const store = createStore();
      const a = addCube(store);
      const listener = vi.fn();
      store.subscribe(listener);
      store.toggleSelect(a.id);
      expect(listener).toHaveBeenCalledTimes(1);
    });
  });

  // ── updateTransform ───────────────────────────────────────────────────

  describe("updateTransform", () => {
    it("updates the node's position data", () => {
      const store = createStore();
      const node = addCube(store);
      store.updateTransform(node.id, "position", [3, 5, 7]);
      expect(node.transform.position).toEqual([3, 5, 7]);
    });

    it("syncs position to the Three.js object", () => {
      const store = createStore();
      const node = addCube(store);
      store.updateTransform(node.id, "position", [1, 2, 3]);
      const obj = store.sceneObjects.get(node.id)!;
      expect(obj.position.x).toBe(1);
      expect(obj.position.y).toBe(2);
      expect(obj.position.z).toBe(3);
    });

    it("updates the node's rotation data", () => {
      const store = createStore();
      const node = addCube(store);
      store.updateTransform(node.id, "rotation", [45, 90, 0]);
      expect(node.transform.rotation).toEqual([45, 90, 0]);
    });

    it("syncs rotation to the Three.js object (degrees to radians)", () => {
      const store = createStore();
      const node = addCube(store);
      store.updateTransform(node.id, "rotation", [0, 90, 0]);
      const obj = store.sceneObjects.get(node.id)!;
      expect(obj.rotation.y).toBeCloseTo(Math.PI / 2);
    });

    it("updates the node's scale data", () => {
      const store = createStore();
      const node = addCube(store);
      store.updateTransform(node.id, "scale", [2, 3, 4]);
      expect(node.transform.scale).toEqual([2, 3, 4]);
    });

    it("syncs scale to the Three.js object", () => {
      const store = createStore();
      const node = addCube(store);
      store.updateTransform(node.id, "scale", [2, 3, 4]);
      const obj = store.sceneObjects.get(node.id)!;
      expect(obj.scale.x).toBe(2);
      expect(obj.scale.y).toBe(3);
      expect(obj.scale.z).toBe(4);
    });

    it("deep-copies the value array (no aliasing)", () => {
      const store = createStore();
      const node = addCube(store);
      const input: [number, number, number] = [1, 2, 3];
      store.updateTransform(node.id, "position", input);
      input[0] = 999;
      expect(node.transform.position[0]).toBe(1);
    });

    it("returns false for non-existent node", () => {
      const store = createStore();
      expect(store.updateTransform("nonexistent", "position", [0, 0, 0])).toBe(false);
    });

    it("notifies listeners", () => {
      const store = createStore();
      const node = addCube(store);
      const listener = vi.fn();
      store.subscribe(listener);
      store.updateTransform(node.id, "position", [1, 0, 0]);
      expect(listener).toHaveBeenCalledTimes(1);
    });
  });

  // ── updateColor ───────────────────────────────────────────────────────

  describe("updateColor", () => {
    it("updates the node's color property", () => {
      const store = createStore();
      const node = addCube(store);
      store.updateColor(node.id, "#00ff00");
      expect(node.color).toBe("#00ff00");
    });

    it("syncs color to the material (diffuse + emissive)", () => {
      const store = createStore();
      const node = addCube(store);
      store.updateColor(node.id, "#00ff00");
      const mat = getMaterial(store, node.id);
      expect(mat.color.getHexString()).toBe("00ff00");
      expect(mat.emissive.getHexString()).toBe("00ff00");
    });

    it("returns false for transform nodes", () => {
      const store = createStore();
      const group = store.addNode(store.prefabTree.id, "transform")!;
      expect(store.updateColor(group.id, "#ff0000")).toBe(false);
    });

    it("returns false for non-existent node", () => {
      const store = createStore();
      expect(store.updateColor("nonexistent", "#ff0000")).toBe(false);
    });

    it("notifies listeners", () => {
      const store = createStore();
      const node = addCube(store);
      const listener = vi.fn();
      store.subscribe(listener);
      store.updateColor(node.id, "#00ff00");
      expect(listener).toHaveBeenCalledTimes(1);
    });
  });

  // ── updateLuminance ───────────────────────────────────────────────────

  describe("updateLuminance", () => {
    it("updates the node's luminance property", () => {
      const store = createStore();
      const node = addCube(store);
      store.updateLuminance(node.id, 0.8);
      expect(node.luminance).toBe(0.8);
    });

    it("syncs emissiveIntensity to the material", () => {
      const store = createStore();
      const node = addCube(store);
      store.updateLuminance(node.id, 0.6);
      const mat = getMaterial(store, node.id);
      expect(mat.emissiveIntensity).toBe(0.6);
    });

    it("returns false for transform nodes", () => {
      const store = createStore();
      const group = store.addNode(store.prefabTree.id, "transform")!;
      expect(store.updateLuminance(group.id, 0.5)).toBe(false);
    });

    it("notifies listeners", () => {
      const store = createStore();
      const node = addCube(store);
      const listener = vi.fn();
      store.subscribe(listener);
      store.updateLuminance(node.id, 0.5);
      expect(listener).toHaveBeenCalledTimes(1);
    });
  });

  // ── updateOpacity ─────────────────────────────────────────────────────

  describe("updateOpacity", () => {
    it("updates the node's opacity property", () => {
      const store = createStore();
      const node = addCube(store);
      store.updateOpacity(node.id, 0.5);
      expect(node.opacity).toBe(0.5);
    });

    it("syncs opacity to the material", () => {
      const store = createStore();
      const node = addCube(store);
      store.updateOpacity(node.id, 0.3);
      const mat = getMaterial(store, node.id);
      expect(mat.opacity).toBe(0.3);
    });

    it("sets transparent=true when opacity < 1", () => {
      const store = createStore();
      const node = addCube(store);
      store.updateOpacity(node.id, 0.5);
      const mat = getMaterial(store, node.id);
      expect(mat.transparent).toBe(true);
    });

    it("sets transparent=false when opacity is 1", () => {
      const store = createStore();
      const node = addCube(store);
      store.updateOpacity(node.id, 0.5); // first make transparent
      store.updateOpacity(node.id, 1.0); // then restore
      const mat = getMaterial(store, node.id);
      expect(mat.transparent).toBe(false);
    });

    it("returns false for transform nodes", () => {
      const store = createStore();
      const group = store.addNode(store.prefabTree.id, "transform")!;
      expect(store.updateOpacity(group.id, 0.5)).toBe(false);
    });

    it("notifies listeners", () => {
      const store = createStore();
      const node = addCube(store);
      const listener = vi.fn();
      store.subscribe(listener);
      store.updateOpacity(node.id, 0.5);
      expect(listener).toHaveBeenCalledTimes(1);
    });
  });

  // ── updateGeometryParam ───────────────────────────────────────────────

  describe("updateGeometryParam", () => {
    it("updates the geometry param on the node", () => {
      const store = createStore();
      const node = addSphere(store);
      store.updateGeometryParam(node.id, "segments", 32);
      expect(node.geometryParams!.segments).toBe(32);
    });

    it("rebuilds the geometry on the Three.js mesh", () => {
      const store = createStore();
      const node = addSphere(store);
      const mesh = getMesh(store, node.id);
      const oldGeometry = mesh.geometry;
      store.updateGeometryParam(node.id, "segments", 32);
      expect(mesh.geometry).not.toBe(oldGeometry);
      expect(mesh.geometry).toBeInstanceOf(THREE.SphereGeometry);
    });

    it("all primitive types have default geometryParams", () => {
      const store = createStore();
      const cube = addCube(store);
      expect(cube.geometryParams).toBeDefined();
      expect(cube.geometryParams!.width).toBe(1);
      expect(cube.geometryParams!.height).toBe(1);
      expect(cube.geometryParams!.depth).toBe(1);
      store.updateGeometryParam(cube.id, "width", 2);
      expect(cube.geometryParams!.width).toBe(2);
    });

    it("works for column params", () => {
      const store = createStore();
      const node = addColumn(store);
      store.updateGeometryParam(node.id, "radiusTop", 0.8);
      expect(node.geometryParams!.radiusTop).toBe(0.8);
      const mesh = getMesh(store, node.id);
      expect(mesh.geometry).toBeInstanceOf(THREE.CylinderGeometry);
    });

    it("returns false for transform nodes", () => {
      const store = createStore();
      const group = store.addNode(store.prefabTree.id, "transform")!;
      expect(store.updateGeometryParam(group.id, "segments", 32)).toBe(false);
    });

    it("returns false for non-existent node", () => {
      const store = createStore();
      expect(store.updateGeometryParam("nonexistent", "segments", 32)).toBe(false);
    });

    it("notifies listeners", () => {
      const store = createStore();
      const node = addSphere(store);
      const listener = vi.fn();
      store.subscribe(listener);
      store.updateGeometryParam(node.id, "segments", 32);
      expect(listener).toHaveBeenCalledTimes(1);
    });
  });
});
