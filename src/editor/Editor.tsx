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
import { readUrlState, createUrlSync } from "./systems/UrlState";
import * as ApiClient from "./persistence/ApiClient";
import { deserialize } from "./persistence/PrefabSerializer";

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
    });
    hotkeyMgr.attach();

    // Whenever selection changes (from any source), update the gizmo
    const unsubSelection = store.onSelectionChange(() => {
      transformSys.attachToSelection();
    });

    setCtx({
      editorScene: scene,
      editorCamera: camera,
      editorStore: store,
      selectionManager: selectionMgr,
      transformSystem: transformSys,
      snapManager: snapMgr,
    });

    return () => {
      unsubSelection();
      hotkeyMgr.dispose();
      transformSys.dispose();
      selectionMgr.dispose();
      snapMgr.dispose();
      camera.dispose();
      scene.dispose();
    };
  }, []);

  // ── Restore URL state & keep URL in sync ────────────────────────────────
  useEffect(() => {
    if (!ctx) return;

    const { editorStore: store, editorCamera: camera } = ctx;

    // Restore state from URL on first load
    const urlState = readUrlState();

    if (urlState.camera) {
      const { pos, target } = urlState.camera;
      camera.camera.position.set(pos[0], pos[1], pos[2]);
      camera.controls.target.set(target[0], target[1], target[2]);
      camera.controls.update();
    }

    if (urlState.prefab) {
      ApiClient.loadPrefab(urlState.prefab)
        .then((data) => {
          const rootNode = deserialize(data);
          store.loadPrefab(urlState.prefab!, rootNode);
          if (urlState.selectedId && store.findNode(urlState.selectedId)) {
            store.selectNode(urlState.selectedId);
          }
        })
        .catch((e) => console.error("Failed to restore prefab from URL:", e));
    }

    if (urlState.renderConfig) {
      ApiClient.loadObject("render-config", urlState.renderConfig)
        .then((data) => {
          store.loadRenderConfig(urlState.renderConfig!, data);
        })
        .catch((e) => console.error("Failed to restore render config from URL:", e));
    }

    // Sync editor state → URL (debounced)
    const disposeSync = createUrlSync(store, camera);
    return disposeSync;
  }, [ctx]);

  // ── Layout configuration via onReady ────────────────────────────────────
  //
  //  +------------+----------+---------------------------+
  //  | Hierarchy  | Inspector|                           |
  //  |            |          |        Viewport           |
  //  +------------+----------+      (full height)        |
  //  | Project Explorer      |                           |
  //  +-----------------------+---------------------------+
  //
  const onReady = useCallback((event: DockviewReadyEvent) => {
    // Start with Viewport (fills the whole space first)
    const viewport = event.api.addPanel({
      id: "viewport",
      component: "viewport",
      title: "Viewport",
    });

    // Project Explorer to the left of viewport (creates left column)
    const explorer = event.api.addPanel({
      id: "project-explorer",
      component: "project-explorer",
      title: "Project Explorer",
      position: {
        referencePanel: viewport,
        direction: "left",
      },
      initialWidth: 1000,
    });

    // Hierarchy above Project Explorer (splits left column vertically)
    const hierarchy = event.api.addPanel({
      id: "hierarchy",
      component: "hierarchy",
      title: "Hierarchy",
      position: {
        referencePanel: explorer,
        direction: "above",
      },
    });

    // Inspector to the right of Hierarchy (splits top section)
    event.api.addPanel({
      id: "inspector",
      component: "inspector",
      title: "Inspector",
      position: {
        referencePanel: hierarchy,
        direction: "right",
      },
      initialWidth: 500,
    });

    // Give Project Explorer a smaller height
    const explorerGroup = explorer.group;
    if (explorerGroup) {
      event.api.getGroup(explorerGroup.id)?.api.setSize({ height: 320 });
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
