import type { ICommand } from "./ICommand";
import type { EditorStore } from "../store/EditorStore";
import type { PrefabNode, NodeType } from "../primitives/types";

// ─── HierarchyCommand — undoable add/delete/duplicate/reparent ──────────────

export type HierarchyAction = "add" | "delete" | "duplicate" | "reparent";

// ── Add command ─────────────────────────────────────────────────────────────

export class AddNodeCommand implements ICommand {
  readonly description: string;
  private readonly store: EditorStore;
  private readonly parentId: string;
  private readonly type: NodeType;
  /** The node that was created (set after first execute). */
  private createdNode: PrefabNode | null = null;

  constructor(store: EditorStore, parentId: string, type: NodeType) {
    this.store = store;
    this.parentId = parentId;
    this.type = type;
    this.description = `Add ${type}`;
  }

  execute(): void {
    if (this.createdNode) {
      // Re-add the previously created node (redo path)
      this.store.restoreNode(this.parentId, this.createdNode);
    } else {
      // First execution
      this.createdNode = this.store.addNode(this.parentId, this.type);
    }
  }

  undo(): void {
    if (this.createdNode) {
      this.store.removeNodeKeepData(this.createdNode.id);
    }
  }

  /** Get the node that was created (for callers that need the result). */
  getCreatedNode(): PrefabNode | null {
    return this.createdNode;
  }
}

// ── Delete command ──────────────────────────────────────────────────────────

export class DeleteNodeCommand implements ICommand {
  readonly description: string;
  private readonly store: EditorStore;
  private readonly nodeId: string;
  /** Stored subtree for restoration on undo. */
  private deletedNode: PrefabNode | null = null;
  private parentId: string | null = null;
  private insertionIndex: number = -1;

  constructor(store: EditorStore, nodeId: string) {
    this.store = store;
    this.nodeId = nodeId;
    this.description = "Delete node";
  }

  execute(): void {
    if (!this.deletedNode) {
      // First execution: capture the subtree and parent info before deleting
      const node = this.store.findNode(this.nodeId);
      if (!node) return;

      const parent = this.store.findParent(this.nodeId);
      if (!parent) return;

      this.parentId = parent.id;
      this.insertionIndex = parent.children.indexOf(node);
      // Deep clone the node tree for later restoration
      this.deletedNode = deepClonePrefabNode(node);
    }

    this.store.removeNode(this.nodeId);
  }

  undo(): void {
    if (!this.deletedNode || !this.parentId) return;
    this.store.restoreNode(this.parentId, this.deletedNode, this.insertionIndex);
  }
}

// ── Duplicate command ───────────────────────────────────────────────────────

export class DuplicateNodeCommand implements ICommand {
  readonly description: string;
  private readonly store: EditorStore;
  private readonly sourceId: string;
  /** The duplicated node (set after first execute). */
  private duplicatedNode: PrefabNode | null = null;

  constructor(store: EditorStore, sourceId: string) {
    this.store = store;
    this.sourceId = sourceId;
    this.description = "Duplicate node";
  }

  execute(): void {
    if (this.duplicatedNode) {
      // Redo: re-add the previously duplicated node
      const parent = this.store.findParent(this.sourceId);
      if (parent) {
        this.store.restoreNode(parent.id, this.duplicatedNode);
      }
    } else {
      // First execution
      this.duplicatedNode = this.store.duplicateNode(this.sourceId);
    }
  }

  undo(): void {
    if (this.duplicatedNode) {
      this.store.removeNodeKeepData(this.duplicatedNode.id);
    }
  }

  /** Get the node that was duplicated (for callers that need the result). */
  getDuplicatedNode(): PrefabNode | null {
    return this.duplicatedNode;
  }
}

// ── Reparent command ────────────────────────────────────────────────────────

export class ReparentNodeCommand implements ICommand {
  readonly description: string;
  private readonly store: EditorStore;
  private readonly nodeId: string;
  private readonly newParentId: string;
  private oldParentId: string | null = null;
  private oldIndex: number = -1;
  private captured = false;

  constructor(store: EditorStore, nodeId: string, newParentId: string) {
    this.store = store;
    this.nodeId = nodeId;
    this.newParentId = newParentId;
    this.description = "Reparent node";
  }

  execute(): void {
    if (!this.captured) {
      // First execution: capture old parent info before reparenting
      const oldParent = this.store.findParent(this.nodeId);
      if (oldParent) {
        this.oldParentId = oldParent.id;
        const node = this.store.findNode(this.nodeId);
        if (node) {
          this.oldIndex = oldParent.children.indexOf(node);
        }
      }
      this.captured = true;
    }

    this.store.reparentNode(this.nodeId, this.newParentId);
  }

  undo(): void {
    if (!this.oldParentId) return;
    // Reparent back and restore original index
    this.store.reparentNode(this.nodeId, this.oldParentId);

    // Restore original insertion index
    const parent = this.store.findNode(this.oldParentId);
    if (parent && this.oldIndex >= 0) {
      const node = this.store.findNode(this.nodeId);
      if (node) {
        const currentIdx = parent.children.indexOf(node);
        if (currentIdx !== -1 && currentIdx !== this.oldIndex) {
          parent.children.splice(currentIdx, 1);
          parent.children.splice(this.oldIndex, 0, node);
        }
      }
    }
  }
}

// ── Helpers ─────────────────────────────────────────────────────────────────

/** Deep clone a PrefabNode tree, preserving all IDs (for undo restoration). */
function deepClonePrefabNode(node: PrefabNode): PrefabNode {
  return {
    ...node,
    transform: {
      position: [...node.transform.position],
      rotation: [...node.transform.rotation],
      scale: [...node.transform.scale],
    },
    geometryParams: node.geometryParams ? { ...node.geometryParams } : undefined,
    children: node.children.map((c) => deepClonePrefabNode(c)),
  };
}
