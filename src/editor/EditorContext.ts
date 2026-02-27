import { createContext, useContext } from "react";
import type { EditorScene } from "./scene/EditorScene";
import type { EditorCamera } from "./scene/EditorCamera";

// ─── Editor context — shares scene & camera across panels ────────────────────

export interface EditorContextValue {
  editorScene: EditorScene;
  editorCamera: EditorCamera;
}

export const EditorContext = createContext<EditorContextValue | null>(null);

/** Hook to access the shared editor scene and camera. */
export function useEditorContext(): EditorContextValue {
  const ctx = useContext(EditorContext);
  if (!ctx) {
    throw new Error("useEditorContext must be used within an EditorContext.Provider");
  }
  return ctx;
}
