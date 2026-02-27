import { useRef, useCallback, useEffect } from "react";
import { DockviewReact, type DockviewReadyEvent } from "dockview";
import "dockview/dist/styles/dockview.css";

import { EditorScene } from "./scene/EditorScene";
import { EditorCamera } from "./scene/EditorCamera";
import { EditorContext, type EditorContextValue } from "./EditorContext";

import { HierarchyPanel } from "./panels/HierarchyPanel";
import { InspectorPanel } from "./panels/InspectorPanel";
import { ProjectExplorer } from "./panels/ProjectExplorer";
import { ViewportPanel } from "./panels/ViewportPanel";

import "./editor-theme.css";

// ─── Panel component registry ────────────────────────────────────────────────

const components = {
  hierarchy: HierarchyPanel,
  inspector: InspectorPanel,
  "project-explorer": ProjectExplorer,
  viewport: ViewportPanel,
};

// ─── Editor — top-level component hosting the dockview layout ────────────────

export function Editor() {
  const editorSceneRef = useRef<EditorScene | null>(null);
  const editorCameraRef = useRef<EditorCamera | null>(null);
  const contextRef = useRef<EditorContextValue | null>(null);

  // Lazily create EditorScene (does not need a canvas)
  if (!editorSceneRef.current) {
    editorSceneRef.current = new EditorScene();
  }

  // EditorCamera requires a canvas for OrbitControls at construction.
  // We create with a temporary offscreen canvas; ViewportPanel re-attaches to the real one.
  if (!editorCameraRef.current) {
    const tempCanvas = document.createElement("canvas");
    editorCameraRef.current = new EditorCamera(tempCanvas, 1);
  }

  if (!contextRef.current) {
    contextRef.current = {
      editorScene: editorSceneRef.current,
      editorCamera: editorCameraRef.current,
    };
  }

  // Clean up scene & camera on unmount
  useEffect(() => {
    return () => {
      editorCameraRef.current?.dispose();
      editorSceneRef.current?.dispose();
    };
  }, []);

  // ── Layout configuration via onReady ────────────────────────────────────
  const onReady = useCallback((event: DockviewReadyEvent) => {
    // Left column, top: Hierarchy
    const hierarchy = event.api.addPanel({
      id: "hierarchy",
      component: "hierarchy",
      title: "Hierarchy",
    });

    // Left column, bottom: Project Explorer (below Hierarchy)
    event.api.addPanel({
      id: "project-explorer",
      component: "project-explorer",
      title: "Project Explorer",
      position: {
        referencePanel: hierarchy,
        direction: "below",
      },
      initialHeight: 200,
    });

    // Center column: Inspector (right of Hierarchy group)
    event.api.addPanel({
      id: "inspector",
      component: "inspector",
      title: "Inspector",
      position: {
        referencePanel: hierarchy,
        direction: "right",
      },
      initialWidth: 300,
    });

    // Right: Viewport (fills remaining space)
    event.api.addPanel({
      id: "viewport",
      component: "viewport",
      title: "Viewport",
      position: {
        referencePanel: "inspector",
        direction: "right",
      },
    });

    // Set left column width
    const hierarchyGroup = hierarchy.group;
    if (hierarchyGroup) {
      event.api.getGroup(hierarchyGroup.id)?.api.setSize({ width: 250 });
    }
  }, []);

  return (
    <EditorContext.Provider value={contextRef.current}>
      <div
        style={{
          width: "100vw",
          height: "100vh",
          overflow: "hidden",
        }}
      >
        <DockviewReact
          className="dockview-theme-luminous"
          components={components}
          onReady={onReady}
        />
      </div>
    </EditorContext.Provider>
  );
}
