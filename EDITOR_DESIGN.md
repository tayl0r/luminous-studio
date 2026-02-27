# Luminous Studio — Phased Execution Plan

## For the Orchestrator

This document defines the implementation plan for **Luminous Studio**, a browser-based 3D prefab editor built within the Blob World project. It is divided into **11 phases**, each designed to be executed by a **fresh executor agent** in a single session.

### How to use this plan

1. Read `PROJECT_STATE.md` to determine which phase to execute next.
2. Spawn a fresh executor agent with:
   - This entire document as context
   - The current phase number
   - The current `PROJECT_STATE.md` content
3. After each phase completes, update `PROJECT_STATE.md` with:
   - The completed phase and its acceptance criteria results
   - Any architecture decisions made during execution
   - Any issues encountered
4. **Do not skip phases.** Execute phases sequentially, one at a time.

### Executor Instructions

When you are an executor agent:
- Read the **Project Context** section to understand the codebase.
- Read **your assigned phase** for what to build.
- Read **all completed phases** in `PROJECT_STATE.md` for context on what already exists.
- Follow the **file structure conventions** below.
- Run **acceptance criteria** checks before declaring the phase complete.
- Run **smoke tests from previous phases** to verify nothing is broken.
- Report back: what was built, any deviations from the plan, and any issues.

---

## Project Context

### What is this project?

**Blob World** is a 3D browser game (Vampire Survivors-style) built with Three.js + TypeScript + Vite. **Luminous Studio** is a new editor tool within the same project for building 3D models from primitives.

### Existing Code

| File | Description |
|------|-------------|
| `editor.html` | Editor entry point. Has `#viewport` and `#sidebar` divs. Dark theme with neon accents (magenta/cyan text-shadow, `#0a0a0a` background, monospace font). |
| `src/editor/main.ts` | Scaffolding: Three.js scene (`#0d0d1a` background), PerspectiveCamera, ambient + directional light, ground plane, grid helper, resize handler, render loop. No interaction code. |
| `vite.config.ts` | Dual-build: `{ game: "index.html", editor: "editor.html" }`. Reads dev port from `.devcontainer/config.json`. |
| `package.json` | Deps: `three@^0.172.0`. Dev: `typescript@^5.7.0`, `vite@^6.1.0`. No UI framework yet. |
| `src/game/` | Game code. Patterns to follow: one file per module, `shared.ts` for interfaces/utilities, factory functions, `emissiveMat()` helper for glowing materials. |

### Tech Stack

| Layer | Technology |
|-------|-----------|
| Language | TypeScript (strict, ES2020) |
| 3D Engine | Three.js r172 |
| UI Framework | **React** (editor only — game stays vanilla) |
| Panel System | **dockview** (React wrapper for dockview-core) |
| Build | Vite 6.1 |
| Backend | Vite dev server plugin (Node.js `fs` for file persistence) |

### Visual Style

Dark background (`#0d0d1a`), neon/emissive colors, UnrealBloomPass post-processing, monospace fonts. The editor UI should use the same dark theme with neon accents seen in `editor.html`.

---

## File Structure Convention

```
src/editor/
├── main.tsx                     # Entry point — React root + Editor mount
├── Editor.tsx                   # Top-level React component, dockview layout
├── store/
│   ├── EditorStore.ts           # Central state (selection, prefab tree, dirty flag, tool mode)
│   └── UndoManager.ts          # Command stack, undo/redo
├── panels/
│   ├── HierarchyPanel.tsx       # Prefab tree UI
│   ├── InspectorPanel.tsx       # Property editing UI
│   ├── ProjectExplorer.tsx      # Saved prefabs browser
│   └── ViewportPanel.tsx        # Three.js viewport wrapper (Scene / Baked tabs)
├── components/
│   ├── Vector3Input.tsx         # X/Y/Z number inputs with colored labels
│   ├── NumberInput.tsx          # Labeled number input with drag-to-scrub
│   ├── ColorPicker.tsx          # Color input wrapper
│   ├── Slider.tsx               # Labeled range slider
│   └── ContextMenu.tsx          # Right-click context menu
├── scene/
│   ├── EditorScene.ts           # Three.js scene setup (plain TS, not React)
│   ├── EditorCamera.ts          # OrbitControls wrapper
│   └── Grid.ts                  # Grid helper + toggle
├── systems/
│   ├── SelectionManager.ts      # Raycasting, multi-select, selection state
│   ├── TransformSystem.ts       # TransformControls, pivot group, gizmos
│   └── SnapManager.ts           # Grid snapping for position/rotation/scale
├── commands/
│   ├── ICommand.ts              # Command interface
│   ├── TransformCommand.ts      # Matrix change tracking
│   ├── PropertyCommand.ts       # Color/luminance/geometry changes
│   └── HierarchyCommand.ts      # Add/delete/reparent
├── persistence/
│   ├── PrefabSerializer.ts      # JSON ↔ Three.js hierarchy conversion
│   ├── BakingPipeline.ts        # Merge geometries + GLB export
│   └── ApiClient.ts             # Fetch wrappers for all backend endpoints
├── primitives/
│   ├── PrimitiveFactory.ts      # Create Three.js meshes from PrefabNode type
│   └── types.ts                 # PrefabNode, PrimitiveType, EditorState types
└── hotkeys/
    └── HotkeyManager.ts         # Keyboard shortcut registration

server/
└── api.ts                       # Vite plugin with API route handlers

data/
└── prefabs/                     # Saved prefab JSON files
    └── baked/                   # Exported GLB files
```

**Convention:** Three.js systems (`scene/`, `systems/`, `commands/`, `persistence/`, `primitives/`) are plain TypeScript classes — no React. UI panels (`panels/`, `components/`) are React components. The store bridges the two: React components read/subscribe to store state, Three.js systems write to it.

---

## Phase 1: Foundation & Scene Setup

**Dependencies:** None

### Objective

Extract the existing editor scaffolding into a proper class structure, add OrbitControls for camera interaction, set up post-processing to match the game's visual style, and mount a minimal React root.

### What to Build

1. **`EditorScene.ts`** — Extract scene, lighting, ground, and grid from `main.ts` into a class. Methods: `addObject()`, `removeObject()`, `getScene()`, `getObjects()`.
2. **`EditorCamera.ts`** — Wrap `THREE.OrbitControls` (from `three/addons/controls/OrbitControls`). Configure: damping enabled, min/max distance, pan limits. Methods: `enable()`, `disable()`, `focusOn(objects)`.
3. **`Grid.ts`** — Extract grid helper. Method: `toggle()` for show/hide. Match existing style (purple `#3300bb`, opacity 0.35).
4. **`main.tsx`** — Replace `main.ts`. Create React root (`ReactDOM.createRoot`), render `<Editor />` component. The Editor component creates the Three.js scene imperatively (via `useRef` + `useEffect`) and appends the renderer canvas to a container div.
5. **`Editor.tsx`** — Top-level component. For this phase, just a full-screen div that hosts the Three.js canvas. Dockview comes in Phase 3.
6. **Post-processing** — Add `EffectComposer` with `UnrealBloomPass` (strength ~1.5, radius ~0.4, threshold ~0.0) and `OutputPass`.
7. **`editor.html`** — Update: replace the existing sidebar/viewport structure with a single `<div id="root">` for React. Keep the existing dark theme styles.

### Install

```
npm install react react-dom @types/react @types/react-dom
```

### Files to Create/Modify

- **Create:** `src/editor/main.tsx`, `src/editor/Editor.tsx`, `src/editor/scene/EditorScene.ts`, `src/editor/scene/EditorCamera.ts`, `src/editor/scene/Grid.ts`
- **Modify:** `editor.html` (simplify to React mount point), `vite.config.ts` (no changes expected — Vite auto-detects JSX)
- **Delete:** `src/editor/main.ts` (replaced by `main.tsx`)

### Acceptance Criteria

- [ ] Editor loads at `/editor.html` with dark scene, grid, and lighting
- [ ] Can orbit, pan, and zoom the camera with mouse
- [ ] Bloom post-processing renders (emissive objects glow)
- [ ] Grid is visible with purple lines
- [ ] Window resize updates renderer and camera correctly
- [ ] React mounts without errors (check console)
- [ ] Code is structured per the file structure convention

### Smoke Tests

1. Load `/editor.html` — no console errors, scene renders with grid
2. Click and drag to orbit — camera moves smoothly
3. Resize browser window — no aspect ratio distortion

---

## Phase 2: Backend API

**Dependencies:** Phase 1

### Objective

Implement all server-side endpoints as a Vite dev server plugin, with a file-based persistence layer in `/data/prefabs/`.

### What to Build

1. **`server/api.ts`** — A Vite plugin that intercepts API routes during dev. Uses Node.js `fs/promises` to read/write files. Creates `/data/prefabs/` and `/data/prefabs/baked/` directories on startup if they don't exist.

2. **Endpoints:**

| Endpoint | Method | Request Body | Response |
|----------|--------|-------------|----------|
| `/api/prefabs` | GET | — | `{ prefabs: string[] }` — all `.json` filenames (without extension) |
| `/api/prefabs/:name` | GET | — | The JSON content of the named prefab |
| `/api/save` | POST | `{ name: string, data: object }` | `{ ok: true }` — writes to `/data/prefabs/{name}.json` |
| `/api/duplicate` | POST | `{ source: string, target: string }` | `{ ok: true }` — copies `.json` file |
| `/api/rename` | POST | `{ oldName: string, newName: string }` | `{ ok: true }` — renames file |
| `/api/delete` | DELETE | `{ name: string }` | `{ ok: true }` — deletes `.json` and optional `.glb` |
| `/api/bake` | POST | `{ name: string }` + GLB as binary body | `{ ok: true }` — writes to `/data/prefabs/baked/{name}.glb` |

3. **`ApiClient.ts`** — Client-side fetch wrappers. Fully typed async methods: `listPrefabs()`, `loadPrefab(name)`, `savePrefab(name, data)`, `duplicatePrefab(source, target)`, `renamePrefab(old, new)`, `deletePrefab(name)`, `bakePrefab(name, glb)`.

4. **Error handling** — Return 404 for missing prefabs, 400 for bad requests, 500 for fs errors. ApiClient throws typed errors.

### Files to Create/Modify

- **Create:** `server/api.ts`, `src/editor/persistence/ApiClient.ts`
- **Modify:** `vite.config.ts` (import and register the API plugin)
- **Create directories:** `data/prefabs/`, `data/prefabs/baked/`

### Acceptance Criteria

- [ ] All 7 endpoints respond correctly
- [ ] `POST /api/save` creates a `.json` file in `/data/prefabs/`
- [ ] `GET /api/prefabs` returns saved filenames
- [ ] `GET /api/prefabs/:name` returns the saved JSON
- [ ] Duplicate, rename, and delete work correctly
- [ ] ApiClient provides typed async methods for all endpoints
- [ ] Error cases return appropriate HTTP status codes (404, 400, 500)
- [ ] Directories are auto-created on server startup

### Smoke Tests

1. `POST /api/save` with `{ name: "test", data: { root: true } }` → file appears at `data/prefabs/test.json`
2. `GET /api/prefabs` → returns `{ prefabs: ["test"] }`
3. `DELETE /api/delete` with `{ name: "test" }` → file removed from disk

---

## Phase 3: Panel System & Layout

**Dependencies:** Phase 1

### Objective

Install dockview, create the 4-panel layout, and wire the Three.js viewport into a React-managed panel.

### What to Build

1. **Install dockview:**
   ```
   npm install dockview
   ```

2. **`Editor.tsx`** — Replace the Phase 1 full-screen viewport with a `DockviewReact` component. Register 4 panel types:
   - `hierarchy` — top-left
   - `inspector` — center
   - `project-explorer` — bottom-left
   - `viewport` — right (largest)

3. **Default layout** — Configure programmatically via `DockviewReact`'s `onReady` callback:
   ```
   +------------------+-------------+------------------------+
   | Hierarchy        | Inspector   |                        |
   | (top-left)       | (center)    |   Viewport             |
   |------------------|             |   (Scene / Baked tabs) |
   | Project Explorer |             |                        |
   | (bottom-left)    |             |                        |
   +------------------+-------------+------------------------+
   ```
   - Left column: ~250px, split vertically (Hierarchy 60% / Explorer 40%)
   - Center column: ~300px, full height (Inspector)
   - Right: fills remaining space (Viewport)

4. **Panel stubs** — Each panel renders its name and a neon-styled header. No functionality yet.

5. **`ViewportPanel.tsx`** — Mounts the Three.js renderer canvas inside the panel. On panel resize (dockview emits resize events), update `renderer.setSize()` and `camera.aspect`. Add two tabs: "Scene" (active, shows Three.js canvas) and "Baked" (placeholder text).

6. **Theming** — Override dockview's default CSS to match the dark/neon aesthetic: dark backgrounds (`#111118`), neon accent borders (`#2a2a44`), panel header text with glow.

### Files to Create/Modify

- **Create:** `src/editor/panels/HierarchyPanel.tsx` (stub), `src/editor/panels/InspectorPanel.tsx` (stub), `src/editor/panels/ProjectExplorer.tsx` (stub), `src/editor/panels/ViewportPanel.tsx`
- **Modify:** `src/editor/Editor.tsx` (add DockviewReact layout)
- **Add:** CSS for dockview theme overrides (either in `editor.html` `<style>` or a separate `.css` file imported by Editor.tsx)

### Acceptance Criteria

- [ ] All 4 panels render in the correct default positions
- [ ] Panels can be resized by dragging borders
- [ ] Panels can be rearranged (drag tab to dock elsewhere)
- [ ] Viewport panel shows the Three.js scene (not broken by layout)
- [ ] Resizing the viewport panel updates the 3D renderer correctly
- [ ] Dark/neon theme applied to all panel chrome
- [ ] "Scene" and "Baked" tabs visible in viewport (only Scene is functional)

### Smoke Tests

1. Load editor — all 4 panels visible in correct positions
2. Drag panel border to resize — panels resize, viewport updates
3. Drag a panel tab to rearrange — panel moves to new dock position

---

## Phase 4: Prefab Hierarchy & Primitives

**Dependencies:** Phases 1, 3

### Objective

Build the hierarchy tree UI and the primitive creation system. Users can add, nest, rename, and delete primitives.

### What to Build

1. **`types.ts`** — Core types:
   ```typescript
   type PrimitiveType = 'cube' | 'sphere' | 'plane' | 'pyramid' | 'column';

   interface PrefabNode {
     id: string;                    // crypto.randomUUID()
     name: string;                  // Display name (editable)
     type: 'transform' | PrimitiveType;
     transform: {
       position: [number, number, number];
       rotation: [number, number, number];  // Euler degrees
       scale: [number, number, number];
     };
     geometryParams?: Record<string, number>;  // e.g. { segments: 16 }
     color?: string;                // Hex string, e.g. "#ff00ff"
     luminance?: number;            // 0–1, controls emissive intensity
     opacity?: number;              // 0–1
     children: PrefabNode[];
   }
   ```

2. **`PrimitiveFactory.ts`** — Factory that creates `THREE.Mesh` (or `THREE.Group` for transforms) from a `PrefabNode`:
   - `cube` → `BoxGeometry(1, 1, 1)`
   - `sphere` → `SphereGeometry(0.5, segments, segments)` — default segments: 16
   - `plane` → `PlaneGeometry(1, 1)`
   - `pyramid` → `ConeGeometry(0.5, 1, 4)` — 4 radial segments = pyramid
   - `column` → `CylinderGeometry(radiusTop, radiusBottom, height, segments)` — defaults: 0.3, 0.3, 1, 12
   - `transform` → `THREE.Group` (no mesh)
   - Material: `MeshStandardMaterial({ color, emissive: color, emissiveIntensity: luminance, opacity, transparent: opacity < 1 })`

3. **`EditorStore.ts`** — Central state (can use Zustand or plain EventTarget for now — keep it simple):
   - `prefabTree: PrefabNode` — the root node
   - `selectedIds: Set<string>` — currently selected node IDs
   - `sceneObjects: Map<string, THREE.Object3D>` — maps node ID → Three.js object
   - Methods: `addNode(parentId, type)`, `removeNode(id)`, `reparentNode(id, newParentId)`, `renameNode(id, name)`, `duplicateNode(id)`, `selectNode(id)`, `deselectAll()`
   - When nodes are added/removed/reparented, update both the `PrefabNode` tree and the Three.js scene graph.

4. **`HierarchyPanel.tsx`**:
   - Renders `prefabTree` as a recursive tree with expand/collapse toggles.
   - Root Transform node always exists and cannot be deleted.
   - Click a node to select it (calls `store.selectNode(id)`).
   - **Right-click context menu** (`ContextMenu.tsx`):
     - On empty space or root: Add → Transform, Cube, Sphere, Plane, Pyramid, Column
     - On existing node: Add Child → (same list), Rename, Delete, Duplicate
   - **Drag-and-drop** to reparent nodes (HTML5 drag API or a lightweight React tree library).
   - Selected node(s) highlighted with accent color.

5. **`ContextMenu.tsx`** — Reusable right-click menu component. Positioned at cursor, closes on click outside.

### Files to Create/Modify

- **Create:** `src/editor/primitives/types.ts`, `src/editor/primitives/PrimitiveFactory.ts`, `src/editor/store/EditorStore.ts`, `src/editor/components/ContextMenu.tsx`
- **Modify:** `src/editor/panels/HierarchyPanel.tsx` (replace stub with tree UI), `src/editor/Editor.tsx` (integrate store, sync scene graph)

### Acceptance Criteria

- [ ] Root Transform node always exists in hierarchy panel
- [ ] Right-click → Add creates a new primitive visible in both hierarchy and viewport
- [ ] All 5 primitive types + Transform render correctly
- [ ] Primitives inherit parent transforms (child moves when parent moves)
- [ ] Can rename nodes via context menu (inline editing)
- [ ] Can delete nodes (removes from hierarchy and viewport, including children)
- [ ] Can duplicate nodes (deep clone with children)
- [ ] Drag-and-drop reparenting updates both tree and 3D scene
- [ ] Selecting a node highlights it in the hierarchy

### Smoke Tests

1. Right-click root → Add Cube → cube appears in viewport and hierarchy
2. Right-click cube → Add Child → Sphere → sphere appears nested under cube in tree
3. Delete the cube → both cube and child sphere disappear from viewport and hierarchy

---

## Phase 5: Inspector & Property Editing

**Dependencies:** Phases 3, 4

### Objective

Build the inspector panel that displays and allows editing of the selected node's properties with live preview.

### What to Build

1. **`InspectorPanel.tsx`**:
   - Subscribes to selection state from `EditorStore`.
   - When nothing is selected: shows "No selection" message.
   - When a node is selected, shows collapsible sections:
     - **Transform** — Position (X, Y, Z), Rotation (X, Y, Z in degrees), Scale (X, Y, Z)
     - **Appearance** (primitives only) — Color picker, Luminance slider (0–1), Opacity slider (0–1)
     - **Geometry** (primitives only) — Type-specific params:
       - Sphere: `segments` (4–64, default 16)
       - Column: `radiusTop`, `radiusBottom`, `height`, `segments`
       - Pyramid: `radius`, `height`
       - Cube: `width`, `height`, `depth`
       - Plane: `width`, `height`
   - **Live updates**: Changes apply on `input` event (not just `change`). The Three.js object updates in real-time as the user types or drags.
   - **Multi-edit**: When multiple nodes are selected, show properties they share. Mixed values show "—". Editing applies to all selected nodes.

2. **Reusable input components:**
   - `Vector3Input.tsx` — Three number inputs in a row with colored labels (X=red, Y=green, Z=blue).
   - `NumberInput.tsx` — Labeled number input with optional min/max/step. Supports click-and-drag to scrub values (pointer lock, horizontal drag adjusts value).
   - `ColorPicker.tsx` — Wraps `<input type="color">` with a preview swatch.
   - `Slider.tsx` — Labeled range input with current value display.

3. **Store integration**: Inspector writes to `EditorStore` which updates the Three.js objects. For geometry param changes, the factory rebuilds the geometry (dispose old, create new).

### Files to Create/Modify

- **Create:** `src/editor/components/Vector3Input.tsx`, `src/editor/components/NumberInput.tsx`, `src/editor/components/ColorPicker.tsx`, `src/editor/components/Slider.tsx`
- **Modify:** `src/editor/panels/InspectorPanel.tsx` (replace stub), `src/editor/store/EditorStore.ts` (add property update methods)

### Acceptance Criteria

- [ ] Selecting a node shows its properties in the Inspector
- [ ] Editing position/rotation/scale updates the 3D object in real-time
- [ ] Color picker changes the material color and emissive color
- [ ] Luminance slider adjusts emissive intensity (visible glow change)
- [ ] Opacity slider works (object becomes transparent)
- [ ] Geometry param changes rebuild the mesh (e.g., changing sphere segments)
- [ ] Multi-select shows shared properties; edits apply to all selected
- [ ] Deselecting clears the inspector ("No selection")
- [ ] Drag-to-scrub works on number inputs

### Smoke Tests

1. Select a cube → inspector shows Transform section with position, rotation, scale
2. Change X position in inspector → cube moves in viewport immediately
3. Change color to red → cube turns red in viewport

---

## Phase 6: Selection & Transform Controls

**Dependencies:** Phases 1, 4

### Objective

Add click-to-select in the viewport, TransformControls gizmos, and multi-select with a shared pivot.

### What to Build

1. **`SelectionManager.ts`**:
   - **Raycasting**: On mouse click in viewport, cast ray through camera. Intersect with all primitive meshes (ignore ground, grid, gizmo).
   - **Single select**: Click → select that object. Updates `EditorStore.selectedIds`, which triggers hierarchy highlight and inspector update.
   - **Multi-select**: Shift+click or Ctrl+click adds/removes from selection.
   - **Deselect**: Click empty space → `deselectAll()`.
   - **Visual feedback**: Selected objects get a highlight. Options: emissive boost, wireframe overlay, or `THREE.BoxHelper` outline. Pick whichever looks best with the neon aesthetic.

2. **`TransformSystem.ts`**:
   - Wrap `THREE.TransformControls` (from `three/addons/controls/TransformControls`).
   - Modes: Translate (W key), Rotate (E key), Scale (R key). Q = detach gizmo (pan mode).
   - **Single object**: Attach `TransformControls` directly to the selected object.
   - **Multi-object pivot**: Create a temporary `THREE.Group` at the average center of selected objects. Reparent selected objects to this pivot. On gizmo `mouseUp`, decompose the world matrices back to original parents, destroy pivot.
   - **Space toggle**: `transformControls.space = 'world'` or `'local'`. Toggle via a button or hotkey.
   - **Disable OrbitControls during gizmo drag**: Listen for `TransformControls` `dragging-changed` event, disable/enable OrbitControls accordingly.

3. **`SnapManager.ts`**:
   - Position snap: round to `0.5` units.
   - Rotation snap: round to `15°`.
   - Scale snap: round to `0.1`.
   - Toggle on/off (stored in EditorStore, toggled via UI button or hotkey).
   - Apply during `TransformControls` `objectChange` event: read current transform, snap, write back.

### Files to Create/Modify

- **Create:** `src/editor/systems/SelectionManager.ts`, `src/editor/systems/TransformSystem.ts`, `src/editor/systems/SnapManager.ts`
- **Modify:** `src/editor/Editor.tsx` (integrate selection + transform systems), `src/editor/scene/EditorCamera.ts` (add `enable()`/`disable()` for gizmo interaction), `src/editor/store/EditorStore.ts` (add `toolMode`, `snapEnabled`, `transformSpace` state)

### Acceptance Criteria

- [ ] Click an object in viewport → it's selected (hierarchy highlights, inspector shows properties)
- [ ] Shift+click adds to selection; click empty space deselects
- [ ] TransformControls gizmo appears on selected object
- [ ] Can translate, rotate, and scale objects via gizmo
- [ ] W/E/R keys switch gizmo mode; Q detaches gizmo
- [ ] Multi-select creates pivot; gizmo transforms all selected objects together
- [ ] Space toggle switches between world and local axes
- [ ] Snapping rounds transforms to defined increments when enabled
- [ ] OrbitControls disabled while dragging a gizmo handle

### Smoke Tests

1. Click a cube in viewport → gizmo appears, press W/E/R → gizmo mode changes
2. Drag the translate gizmo → cube moves; press Ctrl+Z later (Phase 7) to verify position captured
3. Shift+click two objects → both selected, gizmo appears at center

---

## Phase 7: Undo/Redo System

**Dependencies:** Phases 4, 5, 6

### Objective

Implement a command-pattern undo/redo stack that captures all user actions.

### What to Build

1. **`ICommand.ts`**:
   ```typescript
   interface ICommand {
     execute(): void;
     undo(): void;
     description: string;
   }
   ```

2. **`UndoManager.ts`** (in `store/`):
   - Two stacks: `undoStack: ICommand[]` and `redoStack: ICommand[]`.
   - `execute(cmd)`: Run `cmd.execute()`, push to undo stack, clear redo stack.
   - `undo()`: Pop from undo, call `undo()`, push to redo.
   - `redo()`: Pop from redo, call `execute()`, push to undo.
   - Max stack size: 100 (drop oldest when exceeded).

3. **`TransformCommand.ts`**: Captures before/after `{ position, rotation, scale }` for one or more objects. On undo, restores the before state to both the PrefabNode and the Three.js object.

4. **`PropertyCommand.ts`**: Captures before/after values for color, luminance, opacity, or geometry params. On undo, restores previous values and rebuilds geometry if needed.

5. **`HierarchyCommand.ts`**: Captures add, delete, duplicate, and reparent actions. Stores enough data to fully reverse the operation (the deleted subtree, the original parent, the insertion index).

6. **Integration** — Wire all existing interactions to emit commands:
   - `TransformControls` `mouseUp` → `TransformCommand`
   - Inspector property change `onBlur` or debounced → `PropertyCommand` (batch continuous scrubbing into one command)
   - Hierarchy add/delete/duplicate/reparent → `HierarchyCommand`

### Files to Create/Modify

- **Create:** `src/editor/commands/ICommand.ts`, `src/editor/commands/TransformCommand.ts`, `src/editor/commands/PropertyCommand.ts`, `src/editor/commands/HierarchyCommand.ts`, `src/editor/store/UndoManager.ts`
- **Modify:** `src/editor/systems/TransformSystem.ts` (emit TransformCommand on gizmo release), `src/editor/panels/InspectorPanel.tsx` (emit PropertyCommand on change), `src/editor/panels/HierarchyPanel.tsx` (emit HierarchyCommand on add/delete/reparent), `src/editor/store/EditorStore.ts` (integrate UndoManager)

### Acceptance Criteria

- [ ] Ctrl+Z undoes the last action
- [ ] Ctrl+Y (or Ctrl+Shift+Z) redoes
- [ ] Moving an object via gizmo → Ctrl+Z → object returns to original position
- [ ] Changing color in inspector → Ctrl+Z → original color restored
- [ ] Adding a node → Ctrl+Z → node removed
- [ ] Deleting a node → Ctrl+Z → node and all children reappear
- [ ] Reparenting → Ctrl+Z → node returns to original parent
- [ ] Redo stack clears when a new action is performed after undo
- [ ] Continuous scrubbing (drag-to-scrub a number) produces one undo step, not many

### Smoke Tests

1. Move a cube via gizmo → Ctrl+Z → cube snaps back to original position
2. Delete a node with children → Ctrl+Z → entire subtree reappears
3. Change color → undo → redo → color changes back and forth

---

## Phase 8: Project Explorer

**Dependencies:** Phases 2, 3

### Objective

Build the project explorer panel for managing saved prefab files, wired to the backend API.

### What to Build

1. **`ProjectExplorer.tsx`**:
   - On mount, calls `ApiClient.listPrefabs()` to fetch all saved prefabs.
   - Renders a list (or grid) of prefab names.
   - **Double-click**: Open a prefab → calls `ApiClient.loadPrefab(name)` → deserializes into hierarchy → populates scene.
   - **"New Prefab" button**: Creates empty prefab with root Transform node. Prompts for name.
   - **Right-click context menu**:
     - Rename → inline text editing → calls `ApiClient.renamePrefab()`
     - Delete → confirmation dialog → calls `ApiClient.deletePrefab()`
     - Duplicate → calls `ApiClient.duplicatePrefab()` with `"{name} (Copy)"` target
   - **Currently open indicator**: Highlight the active prefab.
   - **Dirty indicator**: Show `*` next to name when `EditorStore.isDirty` is true.
   - **Refresh**: Re-fetch list after any CRUD operation.

2. **Store integration**:
   - `EditorStore` gains: `currentPrefabName: string | null`, `isDirty: boolean`
   - `loadPrefab(name, data)` — clears scene, deserializes, sets `currentPrefabName`, sets `isDirty = false`
   - `newPrefab(name)` — clears scene, creates root Transform, sets name
   - Any mutation (add/delete/reparent/property change) sets `isDirty = true`

### Files to Create/Modify

- **Modify:** `src/editor/panels/ProjectExplorer.tsx` (replace stub), `src/editor/store/EditorStore.ts` (add prefab management state + methods)

### Acceptance Criteria

- [ ] Panel shows list of saved prefabs fetched from server
- [ ] Double-click opens a prefab (hierarchy populates, viewport shows objects)
- [ ] "New Prefab" creates an empty prefab with prompted name
- [ ] Rename updates the file on server and refreshes list
- [ ] Delete shows confirmation, removes file on server, refreshes list
- [ ] Duplicate creates a copy with "(Copy)" suffix
- [ ] Dirty indicator (`*`) shows when unsaved changes exist
- [ ] Currently open prefab is visually highlighted

### Smoke Tests

1. Click "New Prefab" → type name → appears in list
2. Add a cube, save (Phase 9), close, reopen → cube is still there
3. Right-click → Delete → confirm → prefab disappears from list

---

## Phase 9: Persistence (Save/Load)

**Dependencies:** Phases 2, 4

### Objective

Wire up save/load so prefabs survive page reloads. Convert between the in-memory PrefabNode tree and the JSON format stored on disk.

### What to Build

1. **`PrefabSerializer.ts`**:
   - `serialize(root: PrefabNode): object` — Recursively convert the PrefabNode tree to a JSON-serializable structure. Include all properties: type, name, transform, geometryParams, color, luminance, opacity, children.
   - `deserialize(json: object): PrefabNode` — Reconstruct the PrefabNode tree and create corresponding Three.js objects via `PrimitiveFactory`. Returns the root node.
   - **Round-trip fidelity**: `deserialize(serialize(node))` must produce identical results.

2. **Save flow**: Ctrl+S → `PrefabSerializer.serialize(root)` → `ApiClient.savePrefab(name, data)` → set `isDirty = false`.

3. **Load flow**: Open from Project Explorer → `ApiClient.loadPrefab(name)` → `PrefabSerializer.deserialize(json)` → populate EditorStore + Three.js scene.

4. **Dirty tracking**: `EditorStore.isDirty` set to `true` on any mutation, `false` on save/load.

5. **Unsaved changes warning**: `window.addEventListener('beforeunload', ...)` — prompt if `isDirty`.

### Files to Create/Modify

- **Create:** `src/editor/persistence/PrefabSerializer.ts`
- **Modify:** `src/editor/store/EditorStore.ts` (add save/load methods, dirty tracking, Ctrl+S handler), `src/editor/panels/ProjectExplorer.tsx` (wire open action to deserialize)

### Acceptance Criteria

- [ ] Ctrl+S saves the current prefab to server
- [ ] Reload page → open same prefab → all objects restored with correct transforms, colors, geometry params
- [ ] Nested hierarchies serialize/deserialize correctly (parent-child preserved)
- [ ] Dirty flag tracks changes, clears on save
- [ ] `beforeunload` warns when closing with unsaved changes
- [ ] Round-trip: create complex prefab → save → load → visually identical

### Smoke Tests

1. Create prefab with nested colored objects → Ctrl+S → reload page → open → everything looks identical
2. Modify after save → close tab → browser warns about unsaved changes
3. Save → no further changes → dirty indicator is clear

---

## Phase 10: Baking Pipeline

**Dependencies:** Phases 2, 9

### Objective

Implement the geometry merge + vertex color baking pipeline and wire up the "Baked" tab to display the result.

### What to Build

1. **`BakingPipeline.ts`**:
   - **Step 1 — Flatten**: Walk the PrefabNode tree. For each primitive (skip transform-only nodes), clone its geometry and apply the world matrix so all transforms are baked into vertex positions.
   - **Step 2 — Inject vertex colors**: For each flattened geometry, create a `color` buffer attribute. Write the node's color and luminance into RGB vertex data (`rgb = hexToRgb(color) * luminance` for emissive contribution).
   - **Step 3 — Merge**: Use `BufferGeometryUtils.mergeGeometries()` (from `three/addons/utils/BufferGeometryUtils`) to combine all geometries into one.
   - **Step 4 — Material**: Create `MeshStandardMaterial({ vertexColors: true, emissive: 0xffffff, emissiveIntensity: 1.0 })` so vertex colors drive the emissive look.
   - **Step 5 — Export**: Use `GLTFExporter` (from `three/addons/exporters/GLTFExporter`) to export the merged mesh as `.glb` binary.
   - **Step 6 — Upload**: Send the GLB ArrayBuffer to `ApiClient.bakePrefab(name, glb)`.

2. **Baked View tab** (in `ViewportPanel.tsx`):
   - Second tab in the viewport panel.
   - Loads the baked `.glb` using `GLTFLoader` (from `three/addons/loaders/GLTFLoader`) and displays it in the same scene with hierarchy objects hidden (or a separate scene — whichever is simpler).
   - Read-only: no gizmos, no selection. Just orbit camera.
   - **"Bake" button** in the viewport toolbar triggers the pipeline. Show a loading spinner during export.

### Files to Create/Modify

- **Create:** `src/editor/persistence/BakingPipeline.ts`
- **Modify:** `src/editor/panels/ViewportPanel.tsx` (implement Baked tab, add Bake button)

### Acceptance Criteria

- [ ] "Bake" button triggers the pipeline and produces a `.glb` file on disk
- [ ] Baked mesh has correct geometry (all transforms baked into vertices)
- [ ] Vertex colors match the original primitive colors and luminance
- [ ] Baked View tab loads and displays the `.glb` correctly
- [ ] Baked view has orbit camera, no editing controls
- [ ] Re-baking overwrites the previous `.glb`
- [ ] Baked `.glb` can be loaded by the game (compatible format)

### Smoke Tests

1. Create prefab with 3 differently-colored primitives → click Bake → switch to Baked tab → single mesh with correct colors
2. Move a primitive → re-bake → baked view reflects the new position
3. Check `data/prefabs/baked/` → `.glb` file exists with expected name

---

## Phase 11: Hotkeys & Polish

**Dependencies:** All previous phases

### Objective

Add all keyboard shortcuts and perform a final UX polish pass.

### What to Build

1. **`HotkeyManager.ts`** — Register global keyboard shortcuts:

   | Key | Action |
   |-----|--------|
   | Q | Pan mode (detach gizmo) |
   | W | Translate mode |
   | E | Rotate mode |
   | R | Scale mode |
   | F | Focus camera on selection |
   | Ctrl+D | Duplicate selection |
   | Delete / Backspace | Delete selection |
   | Ctrl+Z | Undo |
   | Ctrl+Y / Ctrl+Shift+Z | Redo |
   | Ctrl+S | Save |

   - **Input guard**: Ignore hotkeys when focus is inside an `<input>`, `<textarea>`, or `[contenteditable]` element.

2. **Focus camera (F key)**: Calculate bounding box of selected objects. Set OrbitControls target to bounding box center. Animate camera distance to fit the selection. Use a short tween (~200ms).

3. **Polish items:**
   - **Selection highlight**: Outline or wireframe effect on selected objects.
   - **Status bar** at bottom of viewport: current tool mode (Pan/Move/Rotate/Scale), snap on/off, selection count.
   - **Toolbar** in viewport: visual buttons for tool modes + snap toggle + grid toggle. Icons or single-letter labels.
   - **Loading states**: Spinner during save/bake operations.
   - **Empty state**: When no prefab is open, show a centered message: "Open or create a prefab to begin."

### Files to Create/Modify

- **Create:** `src/editor/hotkeys/HotkeyManager.ts`
- **Modify:** `src/editor/Editor.tsx` (integrate hotkeys), `src/editor/scene/EditorCamera.ts` (add `focusOn(objects)` with animation), `src/editor/panels/ViewportPanel.tsx` (add toolbar and status bar)

### Acceptance Criteria

- [ ] All hotkeys listed above work correctly
- [ ] Hotkeys don't fire when typing in input fields
- [ ] F key smoothly animates camera to focus on selection
- [ ] Ctrl+D duplicates selection (creates HierarchyCommand for undo)
- [ ] Delete key removes selection (creates HierarchyCommand for undo)
- [ ] Status bar shows current tool mode, snap state, and selection count
- [ ] Viewport toolbar has clickable buttons for all tool modes + snap + grid toggles
- [ ] Empty state message shown when no prefab is loaded

### Smoke Tests

1. Press W, E, R → gizmo mode switches (visible in toolbar and status bar)
2. Select an object → press F → camera smoothly zooms to frame it
3. Select object → Ctrl+D → duplicate appears → Ctrl+Z → duplicate removed
