import { createContext, useContext, useSyncExternalStore } from "react";
import type { EditorScene } from "./scene/EditorScene";
import type { EditorCamera } from "./scene/EditorCamera";
import type { EditorStore } from "./store/EditorStore";
import type { SelectionManager } from "./systems/SelectionManager";
import type { TransformSystem } from "./systems/TransformSystem";
import type { SnapManager } from "./systems/SnapManager";

// ─── Editor context — shares scene, camera, store, and systems across panels ─

export interface EditorContextValue {
  editorScene: EditorScene;
  editorCamera: EditorCamera;
  editorStore: EditorStore;
  selectionManager: SelectionManager;
  transformSystem: TransformSystem;
  snapManager: SnapManager;
}

export const EditorContext = createContext<EditorContextValue | null>(null);

/** Hook to access the shared editor scene, camera, and store. */
export function useEditorContext(): EditorContextValue {
  const ctx = useContext(EditorContext);
  if (!ctx) {
    throw new Error("useEditorContext must be used within an EditorContext.Provider");
  }
  return ctx;
}

/**
 * Hook that subscribes to EditorStore changes and triggers re-renders.
 * Returns the store instance (the snapshot version is used internally for identity).
 */
export function useEditorStore(): EditorStore {
  const { editorStore } = useEditorContext();
  useSyncExternalStore(editorStore.subscribe, editorStore.getSnapshot);
  return editorStore;
}
