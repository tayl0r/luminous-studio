# PROJECT_STATE.md — Luminous Studio

> This file is read by the orchestrator before each phase to determine what to execute next.
> Executors should read this to understand what already exists.

## Completed Phases

### Phase 1: Foundation & Scene Setup ✅
- EditorScene.ts — scene, lighting, ground plane, grid, fog. Methods: addObject(), removeObject(), getScene(), getObjects(), dispose().
- EditorCamera.ts — OrbitControls wrapper with damping, distance limits, polar angle limit. Methods: enable(), disable(), focusOn(), update(), resize(), dispose().
- Grid.ts — Grid helper (purple #3300bb, opacity 0.35). Method: toggle().
- Editor.tsx — Top-level React component. useRef + useEffect for imperative Three.js setup. Post-processing: EffectComposer + UnrealBloomPass (1.5/0.4/0.0) + OutputPass.
- main.tsx — React root entry point (replaces old main.ts).
- editor.html — Simplified to single `<div id="root">` mount point.
- tsconfig.json — Added `"jsx": "react-jsx"`.
- 20 unit tests (Grid, EditorScene, EditorCamera) — all passing.
- Deps added: react, react-dom, @types/react, @types/react-dom, vitest, jsdom.

### Phase 2: Backend API ✅
- server/api.ts — Vite dev server plugin with 7 endpoints (list, load, save, duplicate, rename, delete, bake). Path traversal prevention via sanitizeName(). Configurable base dir for test isolation. Async ensureDirs() properly awaited.
- ApiClient.ts — Typed fetch wrappers for all 7 endpoints. Throws ApiError with status/statusText/body. Body read as text first to avoid stream double-consumption.
- Rename also renames baked GLB to avoid orphans.
- fileExists() uses access() not readFile().
- data/prefabs/ and data/prefabs/baked/ directories with .gitkeep, contents gitignored.
- 27 API tests + 12 ApiClient tests — all passing.
- Deps added: @types/node.

### Phase 3: Panel System & Layout ✅
- Editor.tsx — DockviewReact with 4 panels. EditorScene/EditorCamera created in useEffect (Strict Mode safe), shared via EditorContext.
- EditorContext.ts — React context providing EditorScene + EditorCamera to all panels.
- ViewportPanel.tsx — Three.js renderer in dockview panel. ResizeObserver for panel-level resize. Post-processing (bloom). Scene/Baked tab buttons.
- HierarchyPanel.tsx, InspectorPanel.tsx, ProjectExplorer.tsx — Stub panels with neon styling.
- editor-theme.css — Custom dockview theme (dockview-theme-luminous) with dark/neon colors.
- EditorCamera.ts — Added attachToCanvas() for re-binding OrbitControls. initControls() no longer clobbers target.
- 70 tests passing (10 new panel tests).
- Deps added: dockview@^5.0.0.

### Phase 4: Prefab Hierarchy & Primitives ✅
- types.ts — PrefabNode, PrimitiveType, createDefaultNode() with deep-copied transform arrays.
- PrimitiveFactory.ts — Creates THREE.Mesh/Group from PrefabNode. All 5 primitives + transform. buildSceneGraph(), applyTransform(), disposeObject().
- EditorStore.ts — Central state: prefabTree, selectedIds, sceneObjects. Methods: addNode, removeNode, reparentNode (cycle prevention), renameNode, duplicateNode (deep clone with independent arrays). subscribe/getSnapshot as stable arrow fields for useSyncExternalStore.
- HierarchyPanel.tsx — Recursive tree with expand/collapse, click-to-select, inline rename, drag-and-drop reparenting.
- ContextMenu.tsx — Reusable right-click menu with submenu support, neon styling.
- EditorContext extended with editorStore.
- 133 tests passing (46 EditorStore + 16 PrimitiveFactory + prior).

### Phase 5: Inspector & Property Editing ✅
- InspectorPanel.tsx — Full property editor: Transform (Vector3Input for pos/rot/scale), Appearance (ColorPicker, Luminance/Opacity sliders), Geometry (type-specific params via GEOMETRY_PARAM_SCHEMA). Multi-select support with per-axis change detection. No stale useMemo.
- Vector3Input.tsx, NumberInput.tsx (drag-to-scrub), ColorPicker.tsx, Slider.tsx — Reusable input components.
- EditorStore — Added: toggleSelect, updateTransform (deg→rad), updateColor, updateLuminance, updateOpacity (with material.needsUpdate), updateGeometryParam (dispose+rebuild).
- PrimitiveFactory — Exported createGeometry(). Cube/plane/pyramid respect geometryParams.
- types.ts — All primitive types now get default geometryParams on creation.
- 167 tests passing (34 new property tests).

### Phase 6: Selection & Transform Controls ✅
- SelectionManager.ts — Raycasting click-to-select with BoxHelper outlines (cyan). Filters ground/grid/gizmo. Drag threshold (5px) prevents orbit-drag false selects.
- TransformSystem.ts — TransformControls wrapper. Modes: W/E/R/Q. Space key toggles world/local. Multi-select pivot with correct sync order (destroyPivot → syncToStore → reattach). Disables OrbitControls during drag.
- SnapManager.ts — Position 0.5, rotation 15°, scale 0.1. Toggle via store.snapEnabled.
- EditorStore — Added: toolMode, snapEnabled, transformSpace state + setters.
- EditorContext — Extended with selectionManager, transformSystem, snapManager.
- ViewportPanel — Canvas click/pointerdown handlers, keydown for tool modes, tick() in render loop.
- 207 tests passing (40 new: 10 snap, 4 selection, 13 transform, 13 tool state).

### Phase 7: Undo/Redo System ✅
- ICommand.ts — Command interface (execute, undo, description).
- UndoManager.ts — Two-stack system, max 100 entries. execute(), pushExecuted(), undo(), redo().
- TransformCommand.ts — Before/after snapshots for multi-object transforms.
- PropertyCommand.ts — Before/after for color/luminance/opacity/geometry params.
- HierarchyCommand.ts — AddNodeCommand, DeleteNodeCommand (stores full subtree), DuplicateNodeCommand, ReparentNodeCommand. First-execute guards prevent redo fragility.
- EditorStore — Added executeCommand(), undo(), redo(), restoreNode(), removeNodeKeepData().
- TransformSystem — Captures before-state on drag start, creates TransformCommand on drag end. Ctrl+Z/Y shortcuts.
- InspectorPanel — Debounced property commands (500ms). Geometry params batched into single command. Timer cleanup on unmount.
- HierarchyPanel — All actions (add/delete/duplicate/reparent) go through commands.
- 290 tests passing (83 new: 24 UndoManager, 13 TransformCmd, 17 PropertyCmd, 29 HierarchyCmd).

### Phase 8: Project Explorer ✅
- ProjectExplorer.tsx — Full panel: fetch/list prefabs, double-click open, "New" button with prompt, right-click context menu (rename/delete/duplicate). Currently-open highlight, dirty indicator (*). Duplicate handles name collisions (Copy, Copy 2, etc.). Delete clears scene when active. New prefab rolls back on save failure.
- EditorStore — Added: currentPrefabName, isDirty, setDirty(), clearScene() (disposes all, resets undo), loadPrefab() (clears + rebuilds), newPrefab(), setCurrentPrefabName(). All 13 mutation methods set isDirty.
- Basic deserializer in ProjectExplorer for JSON→PrefabNode conversion (Phase 9 builds full PrefabSerializer).
- 337 tests passing (40 store prefab + 7 explorer tests).

### Phase 9: Persistence (Save/Load) ✅
- PrefabSerializer.ts — Pure-function serialize/deserialize. Handles missing fields, invalid types, envelope format. No Three.js deps (object creation delegated to store/factory).
- EditorStore — Added savePrefab() (serialize → API → isDirty=false). Ctrl+S in TransformSystem keyboard handler (prevents browser default).
- ProjectExplorer — Replaced inline deserializer with PrefabSerializer.deserialize(). Save uses serialize().
- ViewportPanel — beforeunload warning when isDirty.
- 374 tests passing (37 new serializer round-trip tests).

### Phase 10: Baking Pipeline ✅
- BakingPipeline.ts — 6-step pipeline: flatten tree (world matrix bake), inject vertex colors (rgb * luminance), merge geometries (BufferGeometryUtils), baked material (vertexColors + emissive), GLB export (GLTFExporter binary), upload (ApiClient.bakePrefab).
- ViewportPanel — Baked tab with separate scene/renderer/camera/bloom. GLTFLoader for .glb display. Bake button (disabled during bake). Render loops gated on active tab (no dual rendering). Baked content resets on prefab switch. Full mesh disposal on unmount.
- 401 tests passing (27 new baking pipeline tests).

### Phase 11: Hotkeys & Polish ✅
- HotkeyManager.ts — Centralized keyboard handler. All hotkeys: Q/W/E/R (tool modes), F (focus), Ctrl+D (duplicate), Delete/Backspace (delete), Ctrl+Z/Y (undo/redo), Ctrl+S (save), Space (transform space toggle). Input field guard.
- EditorCamera — focusOn() now animates over 200ms with quadratic ease-out. Cancels previous animation on re-invocation.
- ViewportPanel — Toolbar (Q/W/E/R buttons, SNAP toggle, GRID toggle), status bar (tool mode, snap state, selection count), empty state message, save spinner (wired to store.isSaving).
- EditorStore — Added isSaving observable for save spinner feedback.
- TransformSystem — Removed old handleKeyDown (consolidated into HotkeyManager).
- 428 tests passing (32 HotkeyManager + animation tests, -7 removed TransformSystem keyboard tests).

## Current Phase

**All phases complete. ✅**

## Phase Dependency Graph

```
Phase 1 (Foundation)
  → Phase 2 (Backend API)
    → Phase 3 (Panels)
      → Phase 4 (Hierarchy & Primitives)
        → Phase 5 (Inspector)
          → Phase 6 (Selection & Transform)
            → Phase 7 (Undo/Redo)
              → Phase 8 (Project Explorer)
                → Phase 9 (Persistence)
                  → Phase 10 (Baking)
                    → Phase 11 (Hotkeys & Polish)
```

## Implemented Features

- [x] Three.js scene with orbit camera
- [x] Bloom post-processing
- [x] Grid with toggle
- [x] React mount + Editor component
- [x] Backend API (7 endpoints)
- [x] ApiClient (typed fetch wrappers)
- [x] Dockview panel layout (4 panels)
- [x] Dark/neon theme for panels
- [x] Prefab hierarchy tree UI
- [x] Primitive creation (Cube, Sphere, Plane, Pyramid, Column)
- [x] Context menu (add, rename, delete, duplicate)
- [x] Drag-and-drop reparenting
- [x] PrefabNode ↔ Three.js scene sync
- [x] Inspector: transform editing (position, rotation, scale)
- [x] Inspector: appearance editing (color, luminance, opacity)
- [x] Inspector: geometry params editing
- [x] Multi-edit support
- [x] Reusable input components (Vector3, NumberInput, ColorPicker, Slider)
- [x] Click-to-select (raycasting)
- [x] Multi-select (Shift/Ctrl+click)
- [x] TransformControls gizmo (translate, rotate, scale)
- [x] Multi-object pivot transform
- [x] Global/Local space toggle
- [x] Grid snapping (position, rotation, scale)
- [x] Undo/Redo (command pattern)
- [x] TransformCommand, PropertyCommand, HierarchyCommand
- [x] Project Explorer (list, open, create, rename, delete, duplicate)
- [x] Dirty state indicator
- [x] Save/Load (Ctrl+S, PrefabSerializer)
- [x] beforeunload warning
- [x] Baking pipeline (merge geometries, vertex colors, GLB export)
- [x] Baked View tab
- [x] Hotkeys (Q/W/E/R/F/Del/Ctrl+D/Ctrl+Z/Ctrl+Y/Ctrl+S)
- [x] Focus camera (F key)
- [x] Viewport toolbar + status bar

## Architecture Decisions

| Decision | Choice | Phase | Rationale |
|----------|--------|-------|-----------|
| UI Framework | React (editor only) | Pre-Phase 1 | Complex panel UIs (trees, forms, lists) are much easier with React. Game stays vanilla TS. |
| Panel Library | dockview (React) | Pre-Phase 1 | Most actively maintained, VSCode-inspired, zero deps, best React docs. ~50KB gzip. |
| State Management | Plain class + useSyncExternalStore | Phase 4 | EditorStore is a plain TS class with subscribe/getSnapshot. React components use useSyncExternalStore for reactivity. |
| Scene/Camera sharing | EditorContext (React context) | Phase 3 | Scene and camera created in Editor.tsx useEffect, shared via React context. Replaced Phase 1's useRef approach. |
| Resize Strategy | ResizeObserver on viewport container | Phase 3 | Replaced Phase 1's window resize. Handles dockview panel resizing correctly. |
| Bake endpoint format | `POST /api/bake?name=prefabName` with binary body | Phase 2 | Design doc says name in body, but can't mix JSON + binary. Query param is correct approach. |
| API test isolation | Temp dirs via mkdtemp | Phase 2 | Tests use isolated temp directories, never touch real data/prefabs/. |

## Known Issues

- `focusOn()` snaps instantly; Phase 11 requires animated tween (~200ms).
- Reparenting does not preserve world position (preserves local transform). May want to add world-position preservation in a future pass.

## Notes for Executors

- The game code in `src/game/` is off-limits. Do not modify it.
- The editor is a separate Vite entry point (`editor.html`). Changes to the editor should not affect the game build.
- Three.js scene/systems code should be plain TypeScript classes (not React components). React is only for UI panels and components.
- Match the existing dark/neon visual style: backgrounds `#0d0d1a` / `#111118`, neon accents with `text-shadow` glow, monospace fonts.
- Follow existing project patterns: one module per file, `shared.ts` or `types.ts` for shared interfaces.
