import type { ICommand } from "./ICommand";
import type { EditorStore } from "../store/EditorStore";

// ─── TransformCommand — captures before/after transforms for one or more objects

export interface TransformSnapshot {
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
}

export interface TransformEntry {
  id: string;
  before: TransformSnapshot;
  after: TransformSnapshot;
}

export class TransformCommand implements ICommand {
  readonly description: string;
  private readonly store: EditorStore;
  private readonly entries: TransformEntry[];

  constructor(store: EditorStore, entries: TransformEntry[]) {
    this.store = store;
    this.entries = entries;
    this.description =
      entries.length === 1
        ? `Transform object`
        : `Transform ${entries.length} objects`;
  }

  execute(): void {
    for (const entry of this.entries) {
      this.store.updateTransform(entry.id, "position", [...entry.after.position]);
      this.store.updateTransform(entry.id, "rotation", [...entry.after.rotation]);
      this.store.updateTransform(entry.id, "scale", [...entry.after.scale]);
    }
  }

  undo(): void {
    for (const entry of this.entries) {
      this.store.updateTransform(entry.id, "position", [...entry.before.position]);
      this.store.updateTransform(entry.id, "rotation", [...entry.before.rotation]);
      this.store.updateTransform(entry.id, "scale", [...entry.before.scale]);
    }
  }
}

/** Helper: snapshot the current transform of a node. */
export function snapshotTransform(store: EditorStore, id: string): TransformSnapshot | null {
  const node = store.findNode(id);
  if (!node) return null;
  return {
    position: [...node.transform.position] as [number, number, number],
    rotation: [...node.transform.rotation] as [number, number, number],
    scale: [...node.transform.scale] as [number, number, number],
  };
}
