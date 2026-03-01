# Render Config Asset + Render Options

## Goal

Add Render Config as a first-class saved asset type alongside Prefabs. Convert the editor viewport to HDR threshold bloom. Add a game debug overlay for real-time bloom/fog tuning.

## Architecture

Render Configs are saved JSON files in `data/render-configs/`. The backend API is generalized to handle any asset type via a `type` parameter. The Project Explorer shows both prefabs and render configs. Double-clicking a render config opens it in the Inspector with bloom/fog sliders. An active render config is applied to the editor viewport and persisted in the URL.

## Render Config Data Model

Saved as JSON in `data/render-configs/`:
```json
{
  "bloomStrength": 3.5,
  "bloomRadius": 0.1,
  "bloomThreshold": 1.0,
  "fogDensity": 0.012
}
```

## Generic Object API

All asset types use the same endpoints. Type is passed as query param (GET) or body field (POST/DELETE). Valid types: `prefab`, `render-config`.

Each type maps to a directory: `prefab` → `data/prefabs/`, `render-config` → `data/render-configs/`.

| Method | Route | Params | Response |
|--------|-------|--------|----------|
| GET | `/api/objects` | `?type=` (optional) | `{ objects: [{ name, type }] }` |
| GET | `/api/objects/:name` | `?type=` (required) | Raw JSON content |
| POST | `/api/objects/save` | body: `{ type, name, data }` | `{ ok: true }` |
| POST | `/api/objects/rename` | body: `{ type, oldName, newName }` | `{ ok: true }` |
| POST | `/api/objects/duplicate` | body: `{ type, source, target }` | `{ ok: true }` |
| POST | `/api/objects/delete` | body: `{ type, name }` | `{ ok: true }` |

The bake endpoint stays as `POST /api/bake?name=` (prefab-only).

Old prefab endpoints (`/api/prefabs`, `/api/save`, etc.) are removed. ApiClient is updated with generic functions: `listObjects(type?)`, `loadObject(type, name)`, `saveObject(type, name, data)`, etc.

## Editor Bloom Conversion

ViewportPanel.tsx switches to match the game's HDR threshold system:
- `toneMapping` → `NoToneMapping`
- Remove `toneMappingExposure`
- Bloom defaults: strength 3.5, radius 0.1, threshold 1.0

Editor keeps its AmbientLight + DirectionalLight (editor objects are MeshStandardMaterial, need lights for shading). The luminance slider (0-5) controls whether an object blooms above the threshold.

## Project Explorer Changes

- The `+ New` button becomes a dropdown: **Add → [Prefab, Render Config]**
- List shows both types with distinct icons (square for prefabs, gear/circle for render configs)
- Same context menu for both (Rename, Duplicate, Delete)
- Double-click a render config → sets it as active, Inspector shows its controls
- Double-click a prefab → opens prefab for editing (existing behavior)

## Inspector — Render Config Mode

When a render config is active/opened:
- **Header**: config name + "RENDER CONFIG" type label
- **Sliders**:
  - Bloom Strength: 0–10, step 0.1, default 3.5
  - Bloom Radius: 0–2, step 0.01, default 0.1
  - Bloom Threshold: 0–3, step 0.05, default 1.0
  - Fog Density: 0–0.1, step 0.001, default 0.012
- **"Apply to Scene" button**: applies slider values to the viewport
- Changes debounce-save to disk (same pattern as property edits)

## EditorStore Changes

New properties:
- `activeRenderConfig: RenderConfig | null`
- `activeRenderConfigName: string | null`

New methods:
- `loadRenderConfig(name, data)` — sets active config
- `updateRenderConfig(partial)` — updates active config fields, marks dirty
- `saveRenderConfig()` — saves to API

## Viewport — Active Config Display

- Active render config name shown in the viewport status bar
- Viewport applies active config's bloom/fog values each frame
- URL param: `&renderConfig=configName`

## URL State

Add `renderConfig` param to UrlState:
- Read on load: restore active render config from URL
- Sync on change: save active config name to URL (debounced)

## Game Debug Overlay

Separate from editor. HTML panel overlaid on game canvas:
- Toggle with backtick key
- Same four sliders (bloom strength/radius/threshold, fog density)
- Sliders directly mutate bloom pass + scene.fog in main.ts
- Styled neon (dark bg, monospace, glow accents)
- Values not persisted (debug-only)

## Files to Create/Modify

### Create
- `data/render-configs/` — directory for saved configs
- `src/editor/persistence/RenderConfigSerializer.ts` — serialize/deserialize

### Modify
- `server/api.ts` — replace prefab-specific endpoints with generic object API
- `src/editor/persistence/ApiClient.ts` — generic object API functions
- `src/editor/panels/ProjectExplorer.tsx` — show both types, Add dropdown
- `src/editor/panels/InspectorPanel.tsx` — render config editing mode
- `src/editor/panels/ViewportPanel.tsx` — HDR bloom, apply active config
- `src/editor/store/EditorStore.ts` — render config state + methods
- `src/editor/systems/UrlState.ts` — renderConfig param
- `src/editor/editor-theme.css` — styles for new UI elements
- `src/game/main.ts` — debug overlay panel
- `index.html` — debug overlay HTML container
- `server/__tests__/api.test.ts` — update for generic API
- `src/editor/persistence/__tests__/ApiClient.test.ts` — update
