import { useState, useCallback, useEffect } from "react";
import { DockviewReact, type DockviewReadyEvent } from "dockview";
import "dockview/dist/styles/dockview.css";

import { EditorScene } from "./scene/EditorScene";
import { EditorCamera } from "./scene/EditorCamera";
import { EditorStore } from "./store/EditorStore";
import { SelectionManager } from "./systems/SelectionManager";
import { TransformSystem } from "./systems/TransformSystem";
import { SnapManager } from "./systems/SnapManager";
import { HotkeyManager } from "./hotkeys/HotkeyManager";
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
  const [ctx, setCtx] = useState<EditorContextValue | null>(null);

  // Construct EditorScene + EditorCamera + EditorStore + systems in an effect (safe for Strict Mode)
  useEffect(() => {
    const scene = new EditorScene();
    const tempCanvas = document.createElement("canvas");
    const camera = new EditorCamera(tempCanvas, 1);
    const store = new EditorStore(scene);
    const snapMgr = new SnapManager(store);
    const selectionMgr = new SelectionManager(scene, camera, store);
    const transformSys = new TransformSystem(scene, camera, store, snapMgr);
    const hotkeyMgr = new HotkeyManager({
      store,
      camera,
      transformSystem: transformSys,
      grid: scene.grid,
    });
    hotkeyMgr.attach();

    setCtx({
      editorScene: scene,
      editorCamera: camera,
      editorStore: store,
      selectionManager: selectionMgr,
      transformSystem: transformSys,
      snapManager: snapMgr,
    });

    return () => {
      hotkeyMgr.dispose();
      transformSys.dispose();
      selectionMgr.dispose();
      snapMgr.dispose();
      camera.dispose();
      scene.dispose();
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

  if (!ctx) return null;

  return (
    <EditorContext.Provider value={ctx}>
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
