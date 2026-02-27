import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { AddNodeCommand, DeleteNodeCommand, DuplicateNodeCommand, ReparentNodeCommand } from "../HierarchyCommand";
import { EditorStore } from "../../store/EditorStore";
import { EditorScene } from "../../scene/EditorScene";

describe("HierarchyCommand", () => {
  function createStore(): EditorStore {
    const scene = new EditorScene();
    return new EditorStore(scene);
  }

  // ── AddNodeCommand ────────────────────────────────────────────────────

  describe("AddNodeCommand", () => {
    it("execute adds a node to the parent", () => {
      const store = createStore();
      const cmd = new AddNodeCommand(store, store.prefabTree.id, "cube");
      cmd.execute();
      expect(store.prefabTree.children).toHaveLength(1);
      expect(store.prefabTree.children[0].type).toBe("cube");
    });

    it("creates a Three.js object for the new node", () => {
      const store = createStore();
      const cmd = new AddNodeCommand(store, store.prefabTree.id, "sphere");
      cmd.execute();
      const node = cmd.getCreatedNode()!;
      expect(store.sceneObjects.has(node.id)).toBe(true);
    });

    it("undo removes the added node", () => {
      const store = createStore();
      const cmd = new AddNodeCommand(store, store.prefabTree.id, "cube");
      cmd.execute();
      expect(store.prefabTree.children).toHaveLength(1);
      cmd.undo();
      expect(store.prefabTree.children).toHaveLength(0);
    });

    it("undo removes the Three.js object", () => {
      const store = createStore();
      const cmd = new AddNodeCommand(store, store.prefabTree.id, "cube");
      cmd.execute();
      const node = cmd.getCreatedNode()!;
      cmd.undo();
      expect(store.sceneObjects.has(node.id)).toBe(false);
    });

    it("redo re-adds the same node", () => {
      const store = createStore();
      const cmd = new AddNodeCommand(store, store.prefabTree.id, "cube");
      cmd.execute();
      const nodeId = cmd.getCreatedNode()!.id;
      cmd.undo();
      cmd.execute(); // redo
      expect(store.prefabTree.children).toHaveLength(1);
      expect(store.prefabTree.children[0].id).toBe(nodeId);
    });

    it("getCreatedNode returns the created node", () => {
      const store = createStore();
      const cmd = new AddNodeCommand(store, store.prefabTree.id, "pyramid");
      cmd.execute();
      const node = cmd.getCreatedNode();
      expect(node).not.toBeNull();
      expect(node!.type).toBe("pyramid");
    });

    it("description matches the type", () => {
      const store = createStore();
      const cmd = new AddNodeCommand(store, store.prefabTree.id, "sphere");
      expect(cmd.description).toBe("Add sphere");
    });
  });

  // ── DeleteNodeCommand ─────────────────────────────────────────────────

  describe("DeleteNodeCommand", () => {
    it("execute removes a node from the tree", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      const cmd = new DeleteNodeCommand(store, node.id);
      cmd.execute();
      expect(store.prefabTree.children).toHaveLength(0);
    });

    it("execute removes the Three.js object", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      const cmd = new DeleteNodeCommand(store, node.id);
      cmd.execute();
      expect(store.sceneObjects.has(node.id)).toBe(false);
    });

    it("undo restores the deleted node", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      const nodeId = node.id;
      const cmd = new DeleteNodeCommand(store, node.id);
      cmd.execute();
      cmd.undo();
      expect(store.prefabTree.children).toHaveLength(1);
      expect(store.prefabTree.children[0].id).toBe(nodeId);
    });

    it("undo restores the Three.js object", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      const nodeId = node.id;
      const cmd = new DeleteNodeCommand(store, node.id);
      cmd.execute();
      cmd.undo();
      expect(store.sceneObjects.has(nodeId)).toBe(true);
    });

    it("undo restores node at original insertion index", () => {
      const store = createStore();
      const a = store.addNode(store.prefabTree.id, "cube")!;
      const b = store.addNode(store.prefabTree.id, "sphere")!;
      const c = store.addNode(store.prefabTree.id, "plane")!;

      // Delete b (index 1)
      const cmd = new DeleteNodeCommand(store, b.id);
      cmd.execute();
      expect(store.prefabTree.children).toHaveLength(2);
      expect(store.prefabTree.children[0].id).toBe(a.id);
      expect(store.prefabTree.children[1].id).toBe(c.id);

      cmd.undo();
      expect(store.prefabTree.children).toHaveLength(3);
      expect(store.prefabTree.children[0].id).toBe(a.id);
      expect(store.prefabTree.children[1].id).toBe(b.id);
      expect(store.prefabTree.children[2].id).toBe(c.id);
    });

    it("undo restores an entire subtree", () => {
      const store = createStore();
      const parent = store.addNode(store.prefabTree.id, "transform")!;
      const childA = store.addNode(parent.id, "cube")!;
      const childB = store.addNode(parent.id, "sphere")!;

      const cmd = new DeleteNodeCommand(store, parent.id);
      cmd.execute();
      expect(store.prefabTree.children).toHaveLength(0);
      expect(store.sceneObjects.has(childA.id)).toBe(false);
      expect(store.sceneObjects.has(childB.id)).toBe(false);

      cmd.undo();
      expect(store.prefabTree.children).toHaveLength(1);
      const restoredParent = store.prefabTree.children[0];
      expect(restoredParent.id).toBe(parent.id);
      expect(restoredParent.children).toHaveLength(2);
      expect(restoredParent.children[0].id).toBe(childA.id);
      expect(restoredParent.children[1].id).toBe(childB.id);

      // Three.js objects should be restored too
      expect(store.sceneObjects.has(parent.id)).toBe(true);
      expect(store.sceneObjects.has(childA.id)).toBe(true);
      expect(store.sceneObjects.has(childB.id)).toBe(true);
    });

    it("undo preserves node properties (color, transform, etc.)", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      store.updateColor(node.id, "#00ff00");
      store.updateTransform(node.id, "position", [5, 10, 15]);
      store.updateLuminance(node.id, 0.7);
      store.updateOpacity(node.id, 0.5);

      const cmd = new DeleteNodeCommand(store, node.id);
      cmd.execute();
      cmd.undo();

      const restored = store.findNode(node.id)!;
      expect(restored.color).toBe("#00ff00");
      expect(restored.transform.position).toEqual([5, 10, 15]);
      expect(restored.luminance).toBe(0.7);
      expect(restored.opacity).toBe(0.5);
    });
  });

  // ── DuplicateNodeCommand ──────────────────────────────────────────────

  describe("DuplicateNodeCommand", () => {
    it("execute creates a duplicate sibling", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      const cmd = new DuplicateNodeCommand(store, node.id);
      cmd.execute();
      expect(store.prefabTree.children).toHaveLength(2);
      expect(store.prefabTree.children[1].type).toBe("cube");
      expect(store.prefabTree.children[1].id).not.toBe(node.id);
    });

    it("getDuplicatedNode returns the clone", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      const cmd = new DuplicateNodeCommand(store, node.id);
      cmd.execute();
      const clone = cmd.getDuplicatedNode();
      expect(clone).not.toBeNull();
      expect(clone!.name).toContain("(copy)");
    });

    it("undo removes the duplicate", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      const cmd = new DuplicateNodeCommand(store, node.id);
      cmd.execute();
      const clone = cmd.getDuplicatedNode()!;
      cmd.undo();
      expect(store.prefabTree.children).toHaveLength(1);
      expect(store.sceneObjects.has(clone.id)).toBe(false);
    });

    it("redo re-adds the same duplicate", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      const cmd = new DuplicateNodeCommand(store, node.id);
      cmd.execute();
      const cloneId = cmd.getDuplicatedNode()!.id;
      cmd.undo();
      cmd.execute(); // redo
      expect(store.prefabTree.children).toHaveLength(2);
      expect(store.prefabTree.children[1].id).toBe(cloneId);
    });

    it("duplicate with children", () => {
      const store = createStore();
      const parent = store.addNode(store.prefabTree.id, "transform")!;
      store.addNode(parent.id, "cube")!;
      store.addNode(parent.id, "sphere")!;

      const cmd = new DuplicateNodeCommand(store, parent.id);
      cmd.execute();
      const clone = cmd.getDuplicatedNode()!;
      expect(clone.children).toHaveLength(2);
      expect(store.sceneObjects.has(clone.id)).toBe(true);
      expect(store.sceneObjects.has(clone.children[0].id)).toBe(true);
      expect(store.sceneObjects.has(clone.children[1].id)).toBe(true);
    });
  });

  // ── ReparentNodeCommand ───────────────────────────────────────────────

  describe("ReparentNodeCommand", () => {
    it("execute moves a node to a new parent", () => {
      const store = createStore();
      const a = store.addNode(store.prefabTree.id, "transform")!;
      const b = store.addNode(store.prefabTree.id, "cube")!;

      const cmd = new ReparentNodeCommand(store, b.id, a.id);
      cmd.execute();

      expect(store.prefabTree.children).toHaveLength(1);
      expect(a.children).toHaveLength(1);
      expect(a.children[0].id).toBe(b.id);
    });

    it("undo returns node to original parent", () => {
      const store = createStore();
      const a = store.addNode(store.prefabTree.id, "transform")!;
      const b = store.addNode(store.prefabTree.id, "cube")!;

      const cmd = new ReparentNodeCommand(store, b.id, a.id);
      cmd.execute();
      cmd.undo();

      expect(store.prefabTree.children).toHaveLength(2);
      expect(a.children).toHaveLength(0);
    });

    it("undo restores original insertion index", () => {
      const store = createStore();
      const a = store.addNode(store.prefabTree.id, "cube")!;
      const b = store.addNode(store.prefabTree.id, "sphere")!;
      const c = store.addNode(store.prefabTree.id, "plane")!;
      const target = store.addNode(store.prefabTree.id, "transform")!;

      // Reparent b (originally at index 1) to target
      const cmd = new ReparentNodeCommand(store, b.id, target.id);
      cmd.execute();
      expect(store.prefabTree.children.map((n) => n.id)).toEqual([a.id, c.id, target.id]);

      cmd.undo();
      // b should be back at index 1
      expect(store.prefabTree.children.map((n) => n.id)).toEqual([a.id, b.id, c.id, target.id]);
    });

    it("updates the Three.js scene graph", () => {
      const store = createStore();
      const a = store.addNode(store.prefabTree.id, "transform")!;
      const b = store.addNode(store.prefabTree.id, "cube")!;

      const cmd = new ReparentNodeCommand(store, b.id, a.id);
      cmd.execute();

      const aObj = store.sceneObjects.get(a.id)!;
      const bObj = store.sceneObjects.get(b.id)!;
      expect(aObj.children).toContain(bObj);

      cmd.undo();
      const rootObj = store.sceneObjects.get(store.prefabTree.id)!;
      expect(rootObj.children).toContain(bObj);
      expect(aObj.children).not.toContain(bObj);
    });
  });

  // ── Integration with UndoManager ──────────────────────────────────────

  describe("integration with UndoManager", () => {
    it("add then undo through EditorStore", () => {
      const store = createStore();
      const cmd = new AddNodeCommand(store, store.prefabTree.id, "cube");
      store.executeCommand(cmd);
      expect(store.prefabTree.children).toHaveLength(1);

      store.undo();
      expect(store.prefabTree.children).toHaveLength(0);

      store.redo();
      expect(store.prefabTree.children).toHaveLength(1);
    });

    it("delete then undo through EditorStore", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;

      const cmd = new DeleteNodeCommand(store, node.id);
      store.executeCommand(cmd);
      expect(store.prefabTree.children).toHaveLength(0);

      store.undo();
      expect(store.prefabTree.children).toHaveLength(1);
      expect(store.prefabTree.children[0].id).toBe(node.id);
    });

    it("duplicate then undo through EditorStore", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;

      const cmd = new DuplicateNodeCommand(store, node.id);
      store.executeCommand(cmd);
      expect(store.prefabTree.children).toHaveLength(2);

      store.undo();
      expect(store.prefabTree.children).toHaveLength(1);
    });

    it("reparent then undo through EditorStore", () => {
      const store = createStore();
      const a = store.addNode(store.prefabTree.id, "transform")!;
      const b = store.addNode(store.prefabTree.id, "cube")!;

      const cmd = new ReparentNodeCommand(store, b.id, a.id);
      store.executeCommand(cmd);
      expect(a.children).toHaveLength(1);

      store.undo();
      expect(a.children).toHaveLength(0);
      expect(store.prefabTree.children).toHaveLength(2);
    });

    it("new action after undo clears redo stack", () => {
      const store = createStore();
      store.executeCommand(new AddNodeCommand(store, store.prefabTree.id, "cube"));
      store.executeCommand(new AddNodeCommand(store, store.prefabTree.id, "sphere"));
      store.undo(); // undo sphere
      expect(store.undoManager.canRedo()).toBe(true);

      store.executeCommand(new AddNodeCommand(store, store.prefabTree.id, "plane"));
      expect(store.undoManager.canRedo()).toBe(false);
    });

    it("multiple undo/redo cycles", () => {
      const store = createStore();
      store.executeCommand(new AddNodeCommand(store, store.prefabTree.id, "cube"));
      store.executeCommand(new AddNodeCommand(store, store.prefabTree.id, "sphere"));
      store.executeCommand(new AddNodeCommand(store, store.prefabTree.id, "plane"));

      expect(store.prefabTree.children).toHaveLength(3);

      store.undo(); // remove plane
      expect(store.prefabTree.children).toHaveLength(2);

      store.undo(); // remove sphere
      expect(store.prefabTree.children).toHaveLength(1);

      store.redo(); // re-add sphere
      expect(store.prefabTree.children).toHaveLength(2);

      store.redo(); // re-add plane
      expect(store.prefabTree.children).toHaveLength(3);
    });
  });
});
