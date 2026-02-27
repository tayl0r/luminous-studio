import { describe, it, expect, vi } from "vitest";
import * as THREE from "three";
import { EditorStore } from "../EditorStore";
import { EditorScene } from "../../scene/EditorScene";

describe("EditorStore", () => {
  function createStore(): EditorStore {
    const scene = new EditorScene();
    return new EditorStore(scene);
  }

  // ── Initialization ──────────────────────────────────────────────────────

  describe("initialization", () => {
    it("creates a root transform node", () => {
      const store = createStore();
      expect(store.prefabTree).toBeDefined();
      expect(store.prefabTree.type).toBe("transform");
      expect(store.prefabTree.name).toBe("Root");
    });

    it("root node has no children initially", () => {
      const store = createStore();
      expect(store.prefabTree.children).toHaveLength(0);
    });

    it("sceneObjects contains the root node", () => {
      const store = createStore();
      expect(store.sceneObjects.has(store.prefabTree.id)).toBe(true);
    });

    it("root Three.js object is a Group", () => {
      const store = createStore();
      const rootObj = store.sceneObjects.get(store.prefabTree.id);
      expect(rootObj).toBeInstanceOf(THREE.Group);
    });

    it("selectedIds starts empty", () => {
      const store = createStore();
      expect(store.selectedIds.size).toBe(0);
    });
  });

  // ── addNode ─────────────────────────────────────────────────────────────

  describe("addNode", () => {
    it("adds a child node to the specified parent", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube");
      expect(node).not.toBeNull();
      expect(store.prefabTree.children).toHaveLength(1);
      expect(store.prefabTree.children[0].type).toBe("cube");
    });

    it("creates a Three.js object for the new node", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "sphere")!;
      expect(store.sceneObjects.has(node.id)).toBe(true);
    });

    it("attaches the Three.js object as child of parent object", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      const rootObj = store.sceneObjects.get(store.prefabTree.id)!;
      const childObj = store.sceneObjects.get(node.id)!;
      expect(rootObj.children).toContain(childObj);
    });

    it("returns null for non-existent parent", () => {
      const store = createStore();
      const result = store.addNode("nonexistent", "cube");
      expect(result).toBeNull();
    });

    it("supports all primitive types", () => {
      const store = createStore();
      const types = ["cube", "sphere", "plane", "pyramid", "column", "transform"] as const;
      for (const type of types) {
        const node = store.addNode(store.prefabTree.id, type);
        expect(node).not.toBeNull();
        expect(node!.type).toBe(type);
      }
      expect(store.prefabTree.children).toHaveLength(6);
    });

    it("notifies listeners when a node is added", () => {
      const store = createStore();
      const listener = vi.fn();
      store.subscribe(listener);
      store.addNode(store.prefabTree.id, "cube");
      expect(listener).toHaveBeenCalledTimes(1);
    });
  });

  // ── removeNode ──────────────────────────────────────────────────────────

  describe("removeNode", () => {
    it("removes a node from the tree", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      const result = store.removeNode(node.id);
      expect(result).toBe(true);
      expect(store.prefabTree.children).toHaveLength(0);
    });

    it("removes the Three.js object from sceneObjects", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      store.removeNode(node.id);
      expect(store.sceneObjects.has(node.id)).toBe(false);
    });

    it("removes the Three.js object from its parent", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      const rootObj = store.sceneObjects.get(store.prefabTree.id)!;
      store.removeNode(node.id);
      expect(rootObj.children).toHaveLength(0);
    });

    it("cannot remove the root node", () => {
      const store = createStore();
      const result = store.removeNode(store.prefabTree.id);
      expect(result).toBe(false);
    });

    it("returns false for non-existent node", () => {
      const store = createStore();
      const result = store.removeNode("nonexistent");
      expect(result).toBe(false);
    });

    it("removes descendants from sceneObjects", () => {
      const store = createStore();
      const parent = store.addNode(store.prefabTree.id, "transform")!;
      const child = store.addNode(parent.id, "cube")!;
      store.removeNode(parent.id);
      expect(store.sceneObjects.has(parent.id)).toBe(false);
      expect(store.sceneObjects.has(child.id)).toBe(false);
    });

    it("clears selection for removed nodes", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      store.selectNode(node.id);
      store.removeNode(node.id);
      expect(store.selectedIds.has(node.id)).toBe(false);
    });

    it("notifies listeners", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      const listener = vi.fn();
      store.subscribe(listener);
      store.removeNode(node.id);
      expect(listener).toHaveBeenCalledTimes(1);
    });
  });

  // ── reparentNode ────────────────────────────────────────────────────────

  describe("reparentNode", () => {
    it("moves a node to a new parent", () => {
      const store = createStore();
      const a = store.addNode(store.prefabTree.id, "transform")!;
      const b = store.addNode(store.prefabTree.id, "cube")!;

      const result = store.reparentNode(b.id, a.id);
      expect(result).toBe(true);
      expect(a.children).toHaveLength(1);
      expect(a.children[0].id).toBe(b.id);
      expect(store.prefabTree.children).toHaveLength(1); // only 'a' remains
    });

    it("updates the Three.js scene graph", () => {
      const store = createStore();
      const a = store.addNode(store.prefabTree.id, "transform")!;
      const b = store.addNode(store.prefabTree.id, "cube")!;

      store.reparentNode(b.id, a.id);

      const aObj = store.sceneObjects.get(a.id)!;
      const bObj = store.sceneObjects.get(b.id)!;
      expect(aObj.children).toContain(bObj);
    });

    it("cannot reparent root", () => {
      const store = createStore();
      const a = store.addNode(store.prefabTree.id, "transform")!;
      const result = store.reparentNode(store.prefabTree.id, a.id);
      expect(result).toBe(false);
    });

    it("cannot reparent node to itself", () => {
      const store = createStore();
      const a = store.addNode(store.prefabTree.id, "cube")!;
      const result = store.reparentNode(a.id, a.id);
      expect(result).toBe(false);
    });

    it("cannot reparent to a descendant", () => {
      const store = createStore();
      const a = store.addNode(store.prefabTree.id, "transform")!;
      const b = store.addNode(a.id, "transform")!;
      const result = store.reparentNode(a.id, b.id);
      expect(result).toBe(false);
    });

    it("returns false for non-existent nodes", () => {
      const store = createStore();
      expect(store.reparentNode("nonexistent", store.prefabTree.id)).toBe(false);
      const a = store.addNode(store.prefabTree.id, "cube")!;
      expect(store.reparentNode(a.id, "nonexistent")).toBe(false);
    });
  });

  // ── renameNode ──────────────────────────────────────────────────────────

  describe("renameNode", () => {
    it("renames a node", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      store.renameNode(node.id, "MyCube");
      expect(node.name).toBe("MyCube");
    });

    it("updates the Three.js object name", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      store.renameNode(node.id, "NewName");
      const obj = store.sceneObjects.get(node.id)!;
      expect(obj.name).toBe("NewName");
    });

    it("returns false for non-existent node", () => {
      const store = createStore();
      expect(store.renameNode("nonexistent", "test")).toBe(false);
    });

    it("notifies listeners", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      const listener = vi.fn();
      store.subscribe(listener);
      store.renameNode(node.id, "renamed");
      expect(listener).toHaveBeenCalledTimes(1);
    });
  });

  // ── duplicateNode ───────────────────────────────────────────────────────

  describe("duplicateNode", () => {
    it("creates a deep clone with a new ID", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      const clone = store.duplicateNode(node.id)!;
      expect(clone).not.toBeNull();
      expect(clone.id).not.toBe(node.id);
      expect(clone.type).toBe("cube");
      expect(clone.name).toBe("Cube (copy)");
    });

    it("adds the clone as a sibling", () => {
      const store = createStore();
      store.addNode(store.prefabTree.id, "cube");
      const node = store.prefabTree.children[0];
      store.duplicateNode(node.id);
      expect(store.prefabTree.children).toHaveLength(2);
    });

    it("deep clones children with new IDs", () => {
      const store = createStore();
      const parent = store.addNode(store.prefabTree.id, "transform")!;
      const child = store.addNode(parent.id, "sphere")!;

      const clone = store.duplicateNode(parent.id)!;
      expect(clone.children).toHaveLength(1);
      expect(clone.children[0].id).not.toBe(child.id);
      expect(clone.children[0].type).toBe("sphere");
    });

    it("creates Three.js objects for all cloned nodes", () => {
      const store = createStore();
      const parent = store.addNode(store.prefabTree.id, "transform")!;
      store.addNode(parent.id, "cube");

      const clone = store.duplicateNode(parent.id)!;
      expect(store.sceneObjects.has(clone.id)).toBe(true);
      expect(store.sceneObjects.has(clone.children[0].id)).toBe(true);
    });

    it("cloned node transform arrays are independent from the original", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      node.transform.position[0] = 5;
      node.transform.rotation[1] = 45;
      node.transform.scale[2] = 3;

      const clone = store.duplicateNode(node.id)!;

      // Verify the clone copied the current values
      expect(clone.transform.position[0]).toBe(5);
      expect(clone.transform.rotation[1]).toBe(45);
      expect(clone.transform.scale[2]).toBe(3);

      // Mutate the original's arrays in-place
      node.transform.position[0] = 99;
      node.transform.rotation[1] = 99;
      node.transform.scale[2] = 99;

      // Clone must be unaffected
      expect(clone.transform.position[0]).toBe(5);
      expect(clone.transform.rotation[1]).toBe(45);
      expect(clone.transform.scale[2]).toBe(3);
    });

    it("cannot duplicate root", () => {
      const store = createStore();
      expect(store.duplicateNode(store.prefabTree.id)).toBeNull();
    });

    it("returns null for non-existent node", () => {
      const store = createStore();
      expect(store.duplicateNode("nonexistent")).toBeNull();
    });
  });

  // ── Selection ───────────────────────────────────────────────────────────

  describe("selection", () => {
    it("selectNode selects a single node", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      store.selectNode(node.id);
      expect(store.selectedIds.has(node.id)).toBe(true);
      expect(store.selectedIds.size).toBe(1);
    });

    it("selectNode deselects previously selected nodes", () => {
      const store = createStore();
      const a = store.addNode(store.prefabTree.id, "cube")!;
      const b = store.addNode(store.prefabTree.id, "sphere")!;
      store.selectNode(a.id);
      store.selectNode(b.id);
      expect(store.selectedIds.has(a.id)).toBe(false);
      expect(store.selectedIds.has(b.id)).toBe(true);
    });

    it("deselectAll clears selection", () => {
      const store = createStore();
      const node = store.addNode(store.prefabTree.id, "cube")!;
      store.selectNode(node.id);
      store.deselectAll();
      expect(store.selectedIds.size).toBe(0);
    });

    it("deselectAll is a no-op when nothing is selected", () => {
      const store = createStore();
      const listener = vi.fn();
      store.subscribe(listener);
      store.deselectAll();
      expect(listener).not.toHaveBeenCalled();
    });
  });

  // ── Subscription ────────────────────────────────────────────────────────

  describe("subscription", () => {
    it("subscribe returns an unsubscribe function", () => {
      const store = createStore();
      const listener = vi.fn();
      const unsub = store.subscribe(listener);
      store.addNode(store.prefabTree.id, "cube");
      expect(listener).toHaveBeenCalledTimes(1);

      unsub();
      store.addNode(store.prefabTree.id, "sphere");
      expect(listener).toHaveBeenCalledTimes(1); // not called again
    });

    it("getSnapshot increments on each mutation", () => {
      const store = createStore();
      const v1 = store.getSnapshot();
      store.addNode(store.prefabTree.id, "cube");
      const v2 = store.getSnapshot();
      expect(v2).toBeGreaterThan(v1);
    });
  });

  // ── findNode / findParent ───────────────────────────────────────────────

  describe("findNode / findParent", () => {
    it("findNode returns the root", () => {
      const store = createStore();
      expect(store.findNode(store.prefabTree.id)).toBe(store.prefabTree);
    });

    it("findNode returns a nested child", () => {
      const store = createStore();
      const a = store.addNode(store.prefabTree.id, "transform")!;
      const b = store.addNode(a.id, "cube")!;
      expect(store.findNode(b.id)).toBe(b);
    });

    it("findNode returns null for non-existent ID", () => {
      const store = createStore();
      expect(store.findNode("nonexistent")).toBeNull();
    });

    it("findParent returns parent of a child", () => {
      const store = createStore();
      const a = store.addNode(store.prefabTree.id, "cube")!;
      expect(store.findParent(a.id)).toBe(store.prefabTree);
    });

    it("findParent returns null for root", () => {
      const store = createStore();
      expect(store.findParent(store.prefabTree.id)).toBeNull();
    });
  });
});
