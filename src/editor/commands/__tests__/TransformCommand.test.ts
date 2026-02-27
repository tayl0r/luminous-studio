import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { TransformCommand, snapshotTransform } from "../TransformCommand";
import type { TransformEntry } from "../TransformCommand";
import { EditorStore } from "../../store/EditorStore";
import { EditorScene } from "../../scene/EditorScene";

describe("TransformCommand", () => {
  function createStore(): EditorStore {
    const scene = new EditorScene();
    return new EditorStore(scene);
  }

  // ── snapshotTransform ─────────────────────────────────────────────────

  describe("snapshotTransform", () => {
    it("returns a snapshot of the current transform", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      store.updateTransform(node.id, "position", [1, 2, 3]);
      store.updateTransform(node.id, "rotation", [10, 20, 30]);
      store.updateTransform(node.id, "scale", [2, 3, 4]);

      const snap = snapshotTransform(store, node.id);
      expect(snap).not.toBeNull();
      expect(snap!.position).toEqual([1, 2, 3]);
      expect(snap!.rotation).toEqual([10, 20, 30]);
      expect(snap!.scale).toEqual([2, 3, 4]);
    });

    it("returns null for non-existent node", () => {
      const store = createStore();
      expect(snapshotTransform(store, "nonexistent")).toBeNull();
    });

    it("returns a deep copy (not aliased to original arrays)", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      const snap = snapshotTransform(store, node.id)!;
      snap.position[0] = 999;
      expect(node.transform.position[0]).toBe(0); // original unchanged
    });
  });

  // ── execute ───────────────────────────────────────────────────────────

  describe("execute", () => {
    it("applies the after transform to the node", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;

      const entries: TransformEntry[] = [{
        id: node.id,
        before: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        after: { position: [5, 10, 15], rotation: [45, 90, 0], scale: [2, 2, 2] },
      }];

      const cmd = new TransformCommand(store, entries);
      cmd.execute();

      expect(node.transform.position).toEqual([5, 10, 15]);
      expect(node.transform.rotation).toEqual([45, 90, 0]);
      expect(node.transform.scale).toEqual([2, 2, 2]);
    });

    it("syncs the transform to the Three.js object", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;

      const entries: TransformEntry[] = [{
        id: node.id,
        before: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        after: { position: [3, 4, 5], rotation: [0, 0, 0], scale: [1, 1, 1] },
      }];

      const cmd = new TransformCommand(store, entries);
      cmd.execute();

      const obj = store.sceneObjects.get(node.id)!;
      expect(obj.position.x).toBe(3);
      expect(obj.position.y).toBe(4);
      expect(obj.position.z).toBe(5);
    });

    it("applies transform to multiple objects", () => {
      const store = createStore();
      const nodeA = store.addNode(store.prefabTree.id, "cube")!;
      const nodeB = store.addNode(store.prefabTree.id, "sphere")!;

      const entries: TransformEntry[] = [
        {
          id: nodeA.id,
          before: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
          after: { position: [1, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        },
        {
          id: nodeB.id,
          before: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
          after: { position: [0, 1, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        },
      ];

      const cmd = new TransformCommand(store, entries);
      cmd.execute();

      expect(nodeA.transform.position).toEqual([1, 0, 0]);
      expect(nodeB.transform.position).toEqual([0, 1, 0]);
    });
  });

  // ── undo ──────────────────────────────────────────────────────────────

  describe("undo", () => {
    it("restores the before transform to the node", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;

      const entries: TransformEntry[] = [{
        id: node.id,
        before: { position: [1, 2, 3], rotation: [10, 20, 30], scale: [2, 2, 2] },
        after: { position: [5, 10, 15], rotation: [45, 90, 0], scale: [3, 3, 3] },
      }];

      const cmd = new TransformCommand(store, entries);
      cmd.execute();
      cmd.undo();

      expect(node.transform.position).toEqual([1, 2, 3]);
      expect(node.transform.rotation).toEqual([10, 20, 30]);
      expect(node.transform.scale).toEqual([2, 2, 2]);
    });

    it("syncs the before transform to the Three.js object", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;

      const entries: TransformEntry[] = [{
        id: node.id,
        before: { position: [7, 8, 9], rotation: [0, 0, 0], scale: [1, 1, 1] },
        after: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      }];

      const cmd = new TransformCommand(store, entries);
      cmd.execute();
      cmd.undo();

      const obj = store.sceneObjects.get(node.id)!;
      expect(obj.position.x).toBe(7);
      expect(obj.position.y).toBe(8);
      expect(obj.position.z).toBe(9);
    });

    it("restores multiple objects on undo", () => {
      const store = createStore();
      const nodeA = store.addNode(store.prefabTree.id, "cube")!;
      const nodeB = store.addNode(store.prefabTree.id, "sphere")!;

      const entries: TransformEntry[] = [
        {
          id: nodeA.id,
          before: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
          after: { position: [1, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        },
        {
          id: nodeB.id,
          before: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
          after: { position: [0, 1, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        },
      ];

      const cmd = new TransformCommand(store, entries);
      cmd.execute();
      cmd.undo();

      expect(nodeA.transform.position).toEqual([0, 0, 0]);
      expect(nodeB.transform.position).toEqual([0, 0, 0]);
    });
  });

  // ── execute after undo (redo path) ────────────────────────────────────

  describe("execute after undo (redo)", () => {
    it("re-applies the after transform on second execute", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;

      const entries: TransformEntry[] = [{
        id: node.id,
        before: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        after: { position: [5, 5, 5], rotation: [0, 0, 0], scale: [1, 1, 1] },
      }];

      const cmd = new TransformCommand(store, entries);
      cmd.execute();
      cmd.undo();
      cmd.execute(); // redo

      expect(node.transform.position).toEqual([5, 5, 5]);
    });
  });

  // ── description ───────────────────────────────────────────────────────

  describe("description", () => {
    it("describes single object transform", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      const cmd = new TransformCommand(store, [{
        id: node.id,
        before: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        after: { position: [1, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      }]);
      expect(cmd.description).toBe("Transform object");
    });

    it("describes multi-object transform", () => {
      const store = createStore();
      const a = store.addNode(store.prefabTree.id, "cube")!;
      const b = store.addNode(store.prefabTree.id, "sphere")!;
      const cmd = new TransformCommand(store, [
        { id: a.id, before: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] }, after: { position: [1, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] } },
        { id: b.id, before: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] }, after: { position: [0, 1, 0], rotation: [0, 0, 0], scale: [1, 1, 1] } },
      ]);
      expect(cmd.description).toBe("Transform 2 objects");
    });
  });

  // ── integration with UndoManager ──────────────────────────────────────

  describe("integration with UndoManager via EditorStore", () => {
    it("undo through EditorStore restores transform", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      store.updateTransform(node.id, "position", [1, 2, 3]);

      const entries: TransformEntry[] = [{
        id: node.id,
        before: { position: [1, 2, 3], rotation: [0, 0, 0], scale: [1, 1, 1] },
        after: { position: [10, 20, 30], rotation: [0, 0, 0], scale: [1, 1, 1] },
      }];

      const cmd = new TransformCommand(store, entries);
      store.executeCommand(cmd);
      expect(node.transform.position).toEqual([10, 20, 30]);

      store.undo();
      expect(node.transform.position).toEqual([1, 2, 3]);

      store.redo();
      expect(node.transform.position).toEqual([10, 20, 30]);
    });
  });
});
