import type { ICommand } from "./ICommand";
import type { EditorStore } from "../store/EditorStore";

// ─── PropertyCommand — captures before/after values for appearance/geometry ──

export type PropertyType = "color" | "luminance" | "opacity" | "geometryParam";

export interface PropertyEntry {
  id: string;
  propertyType: PropertyType;
  /** For geometryParam, the specific param key (e.g. "segments", "width"). */
  paramKey?: string;
  before: string | number;
  after: string | number;
}

export class PropertyCommand implements ICommand {
  readonly description: string;
  private readonly store: EditorStore;
  private readonly entries: PropertyEntry[];

  constructor(store: EditorStore, entries: PropertyEntry[]) {
    this.store = store;
    this.entries = entries;

    const type = entries[0]?.propertyType ?? "property";
    this.description =
      entries.length === 1
        ? `Change ${type}`
        : `Change ${type} on ${entries.length} objects`;
  }

  execute(): void {
    for (const entry of this.entries) {
      this.applyValue(entry, entry.after);
    }
  }

  undo(): void {
    for (const entry of this.entries) {
      this.applyValue(entry, entry.before);
    }
  }

  private applyValue(entry: PropertyEntry, value: string | number): void {
    switch (entry.propertyType) {
      case "color":
        this.store.updateColor(entry.id, value as string);
        break;
      case "luminance":
        this.store.updateLuminance(entry.id, value as number);
        break;
      case "opacity":
        this.store.updateOpacity(entry.id, value as number);
        break;
      case "geometryParam":
        if (entry.paramKey) {
          this.store.updateGeometryParam(entry.id, entry.paramKey, value as number);
        }
        break;
    }
  }
}
