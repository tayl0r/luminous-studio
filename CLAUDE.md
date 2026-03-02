# CLAUDE.md — Blob World + Luminous Studio

## Commands

```bash
npm run dev          # Vite dev server — game at /, editor at /editor (port from .devcontainer/config.json)
npm run build        # tsc && vite build (dual: game + editor)
npm run build:game   # Game-only build (vite.game.config.ts)
npm test             # vitest run (single run, ~430 tests)
```

## Project Structure

```
index.html                  # Game entry → src/game/main.ts
editor.html                 # Editor entry → src/editor/main.tsx
vite.config.ts              # Dual build (game + editor), API plugin, vitest config
vite.game.config.ts         # Game-only build
server/api.ts               # REST API as Vite plugin (no Express)
data/prefabs/               # Saved prefab JSON files
data/prefabs/baked/         # Exported GLB files

src/game/                   # Game code — vanilla TS, no React
  main.ts                   # Renderer, scene, camera, bloom, monsters, weapons
  monsters/                 # make*() factory functions per monster type
  weapons/                  # IWeapon implementations

src/editor/                 # Editor code — React UI + plain TS systems
  main.tsx                  # React root (ReactDOM.createRoot)
  Editor.tsx                # Top-level: constructs systems in useEffect, hosts DockviewReact
  EditorContext.ts          # React context providing scene/camera/store/systems to panels
  editor-theme.css          # All editor CSS (dockview overrides + panel styles)
  store/                    # EditorStore (plain TS class), UndoManager
  scene/                    # EditorScene, EditorCamera, OriginAxes — pure TS
  systems/                  # SelectionManager, TransformSystem, SnapManager, UrlState — pure TS
  panels/                   # React: HierarchyPanel, InspectorPanel, ProjectExplorer, ViewportPanel
  commands/                 # ICommand, TransformCommand, PropertyCommand, HierarchyCommand
  persistence/              # PrefabSerializer, ApiClient, BakingPipeline
  primitives/               # types.ts (PrefabNode), PrimitiveFactory
  components/               # Reusable React inputs (Vector3Input, NumberInput, ColorPicker, Slider, ContextMenu)
  hotkeys/                  # HotkeyManager
```

## Architecture

### Game (src/game/)
- Standalone vanilla TypeScript — no React, no shared state with editor
- 320x180 pixelated resolution, isometric PerspectiveCamera (55 FOV)
- PostProcessing: EffectComposer + UnrealBloomPass + OutputPass
- Monsters: `make*()` factory functions returning THREE.Group
- Weapons: `IWeapon` interface with `onFire()` / `update()` / `fireCooldown`

### Editor (src/editor/)
- **Three.js systems are plain TS classes** — not React components
- **React is only for UI panels** (hierarchy, inspector, explorer, viewport)
- Systems constructed once in `Editor.tsx` useEffect, shared via `EditorContext`
- **EditorStore**: plain TS class with `subscribe()`/`getSnapshot()` → consumed via `useSyncExternalStore`
  - Holds `prefabTree: PrefabNode` and `sceneObjects: Map<string, THREE.Object3D>` in sync
  - All mutations call `notify()` (increments version counter, fires listeners)
- **Command pattern** for undo/redo: `ICommand { execute(), undo(), description }`, `UndoManager` (max 100)
- **API**: Vite plugin in server/api.ts, endpoints at `/api/prefabs`, `/api/save`, `/api/bake`, etc.
- **Baking**: merge geometries + vertex colors → GLB via GLTFExporter
- **TransformSystem + OriginAxes** render in separate passes (after bloom) to avoid glow on gizmos

### Panel layout (DockviewReact)
- Hierarchy (top-left), Inspector (center), Project Explorer (bottom-left), Viewport (right)
- Custom theme class: `dockview-theme-luminous`

## Code Conventions

- `strict: true`, `target: ES2020`, `jsx: react-jsx`
- `import * as THREE from "three"` — always namespace import
- Three.js addons: `"three/addons/..."` (editor) or `"three/examples/jsm/..."` (game)
- Named exports only — no default exports from class/module files
- Relative imports only — no path aliases
- `readonly` / `private` on class properties; arrow functions for `subscribe`/`getSnapshot` (auto-bound)
- Section banners: `// ─── Description ───`

## Testing

- Vitest + jsdom, config inline in vite.config.ts
- Tests in `__tests__/` subdirectories next to source
- Tests instantiate real classes — no mocking of Three.js
- `npm test` runs all ~430 tests

## Visual Style

- Dark purple-black backgrounds: `#0a0a14`, `#0e0e1c`, `#111118`, `#1a1a2e`
- Neon accents: magenta `#ff00ff` (selection), cyan `#00eeff` (labels)
- Glow via `text-shadow: 0 0 Xpx color`
- Monospace font, uppercase text, letter-spacing
- All CSS in `editor-theme.css` — flat class names prefixed by component (`.hierarchy-panel`, `.inspector-header`, etc.)

## Gotchas

- Game and editor are separate Vite entry points — changes to editor should never affect game
- Game code (`src/game/`) is off-limits when working on the editor
- Dev port comes from `.devcontainer/config.json` (`portStart`), not hardcoded
- `EditorStore.notify()` must be called at the end of every mutation for React to re-render
- Geometry param changes require dispose + rebuild (see `updateGeometryParam`)
- TransformSystem captures before-state on drag start, creates command on drag end
- `PrefabSerializer` is pure functions with no Three.js dependency — object creation delegated to store/factory

## Dev Server Ports

This project is managed by Catalyst Agent. Dev server ports are defined in
`PORTS.LOCAL.md` (auto-generated per worktree from `PORTS.md`). The server is
started via `start.local.sh` (auto-generated from `start.sh`).

**Template variables:** Use `__PORT_N__` (double underscores, integer N) in
`PORTS.md` and `start.sh` as port placeholders. These are replaced with real
port numbers (range 3000-5000) when a worktree is created. The regex used is
`/__PORT_(\d+)__/g`.

**Rules:**
- Edit `PORTS.md` and `start.sh` (templates with `__PORT_N__` variables)
- Do NOT edit `PORTS.LOCAL.md` or `start.local.sh` (generated, gitignored)
- If you need more ports, add `__PORT_N__` entries to both `PORTS.md` and `start.sh`
- Port numbers are sequentially numbered starting from 1 (`__PORT_1__`, `__PORT_2__`, etc.)
