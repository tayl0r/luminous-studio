import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { PropertyCommand } from "../PropertyCommand";
import type { PropertyEntry } from "../PropertyCommand";
import { EditorStore } from "../../store/EditorStore";
import { EditorScene } from "../../scene/EditorScene";

describe("PropertyCommand", () => {
  function createStore(): EditorStore {
    const scene = new EditorScene();
    return new EditorStore(scene);
  }

  function getMaterial(store: EditorStore, id: string): THREE.MeshStandardMaterial {
    const mesh = store.sceneObjects.get(id) as THREE.Mesh;
    return mesh.material as THREE.MeshStandardMaterial;
  }

  // ── color ─────────────────────────────────────────────────────────────

  describe("color", () => {
    it("execute applies the new color", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;

      const entries: PropertyEntry[] = [{
        id: node.id,
        propertyType: "color",
        before: "#ff00ff",
        after: "#00ff00",
      }];

      const cmd = new PropertyCommand(store, entries);
      cmd.execute();
      expect(node.color).toBe("#00ff00");
    });

    it("undo restores the original color", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;

      const entries: PropertyEntry[] = [{
        id: node.id,
        propertyType: "color",
        before: "#ff00ff",
        after: "#00ff00",
      }];

      const cmd = new PropertyCommand(store, entries);
      cmd.execute();
      cmd.undo();
      expect(node.color).toBe("#ff00ff");
    });

    it("syncs color to Three.js material on execute and undo", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;

      const entries: PropertyEntry[] = [{
        id: node.id,
        propertyType: "color",
        before: "#ff00ff",
        after: "#00ff00",
      }];

      const cmd = new PropertyCommand(store, entries);
      cmd.execute();
      expect(getMaterial(store, node.id).color.getHexString()).toBe("00ff00");

      cmd.undo();
      expect(getMaterial(store, node.id).color.getHexString()).toBe("ff00ff");
    });

    it("handles multiple nodes", () => {
      const store = createStore();
      const a = store.addNode(store.prefabTree.id, "cube")!;
      const b = store.addNode(store.prefabTree.id, "sphere")!;

      const entries: PropertyEntry[] = [
        { id: a.id, propertyType: "color", before: "#ff00ff", after: "#0000ff" },
        { id: b.id, propertyType: "color", before: "#ff00ff", after: "#0000ff" },
      ];

      const cmd = new PropertyCommand(store, entries);
      cmd.execute();
      expect(a.color).toBe("#0000ff");
      expect(b.color).toBe("#0000ff");

      cmd.undo();
      expect(a.color).toBe("#ff00ff");
      expect(b.color).toBe("#ff00ff");
    });
  });

  // ── luminance ─────────────────────────────────────────────────────────

  describe("luminance", () => {
    it("execute applies the new luminance", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;

      const entries: PropertyEntry[] = [{
        id: node.id,
        propertyType: "luminance",
        before: 0.3,
        after: 0.8,
      }];

      const cmd = new PropertyCommand(store, entries);
      cmd.execute();
      expect(node.luminance).toBe(0.8);
    });

    it("undo restores the original luminance", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;

      const entries: PropertyEntry[] = [{
        id: node.id,
        propertyType: "luminance",
        before: 0.3,
        after: 0.8,
      }];

      const cmd = new PropertyCommand(store, entries);
      cmd.execute();
      cmd.undo();
      expect(node.luminance).toBe(0.3);
    });

    it("syncs emissiveIntensity to Three.js material", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;

      const entries: PropertyEntry[] = [{
        id: node.id,
        propertyType: "luminance",
        before: 0.3,
        after: 0.9,
      }];

      const cmd = new PropertyCommand(store, entries);
      cmd.execute();
      expect(getMaterial(store, node.id).emissiveIntensity).toBe(0.9);

      cmd.undo();
      expect(getMaterial(store, node.id).emissiveIntensity).toBe(0.3);
    });
  });

  // ── opacity ───────────────────────────────────────────────────────────

  describe("opacity", () => {
    it("execute applies the new opacity", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;

      const entries: PropertyEntry[] = [{
        id: node.id,
        propertyType: "opacity",
        before: 1.0,
        after: 0.5,
      }];

      const cmd = new PropertyCommand(store, entries);
      cmd.execute();
      expect(node.opacity).toBe(0.5);
    });

    it("undo restores the original opacity", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;

      const entries: PropertyEntry[] = [{
        id: node.id,
        propertyType: "opacity",
        before: 1.0,
        after: 0.3,
      }];

      const cmd = new PropertyCommand(store, entries);
      cmd.execute();
      cmd.undo();
      expect(node.opacity).toBe(1.0);
    });

    it("syncs opacity and transparency to Three.js material", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;

      const entries: PropertyEntry[] = [{
        id: node.id,
        propertyType: "opacity",
        before: 1.0,
        after: 0.5,
      }];

      const cmd = new PropertyCommand(store, entries);
      cmd.execute();
      const mat = getMaterial(store, node.id);
      expect(mat.opacity).toBe(0.5);
      expect(mat.transparent).toBe(true);

      cmd.undo();
      expect(mat.opacity).toBe(1.0);
      expect(mat.transparent).toBe(false);
    });
  });

  // ── geometryParam ─────────────────────────────────────────────────────

  describe("geometryParam", () => {
    it("execute applies the new geometry param", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "sphere")!;

      const entries: PropertyEntry[] = [{
        id: node.id,
        propertyType: "geometryParam",
        paramKey: "segments",
        before: 16,
        after: 32,
      }];

      const cmd = new PropertyCommand(store, entries);
      cmd.execute();
      expect(node.geometryParams!.segments).toBe(32);
    });

    it("undo restores the original geometry param", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "sphere")!;

      const entries: PropertyEntry[] = [{
        id: node.id,
        propertyType: "geometryParam",
        paramKey: "segments",
        before: 16,
        after: 32,
      }];

      const cmd = new PropertyCommand(store, entries);
      cmd.execute();
      cmd.undo();
      expect(node.geometryParams!.segments).toBe(16);
    });

    it("rebuilds geometry on the Three.js mesh", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      const mesh = store.sceneObjects.get(node.id) as THREE.Mesh;
      const oldGeom = mesh.geometry;

      const entries: PropertyEntry[] = [{
        id: node.id,
        propertyType: "geometryParam",
        paramKey: "width",
        before: 1,
        after: 3,
      }];

      const cmd = new PropertyCommand(store, entries);
      cmd.execute();
      expect(mesh.geometry).not.toBe(oldGeom);
    });

    it("handles cube dimension params", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;

      const entries: PropertyEntry[] = [
        { id: node.id, propertyType: "geometryParam", paramKey: "width", before: 1, after: 2 },
        { id: node.id, propertyType: "geometryParam", paramKey: "height", before: 1, after: 3 },
      ];

      // Note: these are separate entries but will be applied in order
      const cmd = new PropertyCommand(store, entries);
      cmd.execute();
      expect(node.geometryParams!.width).toBe(2);
      expect(node.geometryParams!.height).toBe(3);

      cmd.undo();
      expect(node.geometryParams!.width).toBe(1);
      expect(node.geometryParams!.height).toBe(1);
    });
  });

  // ── description ───────────────────────────────────────────────────────

  describe("description", () => {
    it("describes single property change", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      const cmd = new PropertyCommand(store, [{
        id: node.id, propertyType: "color", before: "#ff00ff", after: "#00ff00",
      }]);
      expect(cmd.description).toBe("Change color");
    });

    it("describes multi-node property change", () => {
      const store = createStore();
      const a = store.addNode(store.prefabTree.id, "cube")!;
      const b = store.addNode(store.prefabTree.id, "sphere")!;
      const cmd = new PropertyCommand(store, [
        { id: a.id, propertyType: "luminance", before: 0, after: 0.5 },
        { id: b.id, propertyType: "luminance", before: 0, after: 0.5 },
      ]);
      expect(cmd.description).toBe("Change luminance on 2 objects");
    });
  });

  // ── integration with UndoManager ──────────────────────────────────────

  describe("integration with UndoManager", () => {
    it("undo/redo through EditorStore", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;

      const entries: PropertyEntry[] = [{
        id: node.id,
        propertyType: "color",
        before: "#ff00ff",
        after: "#00ff00",
      }];

      store.executeCommand(new PropertyCommand(store, entries));
      expect(node.color).toBe("#00ff00");

      store.undo();
      expect(node.color).toBe("#ff00ff");

      store.redo();
      expect(node.color).toBe("#00ff00");
    });
  });
});
