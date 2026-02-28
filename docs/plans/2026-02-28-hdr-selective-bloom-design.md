# HDR Threshold Selective Bloom

## Goal

Replace the current "everything glows" bloom with a selective HDR threshold system. Only objects with overdriven colors (>1.0) bloom; everything else stays clean.

## Approach

Follow the single-pass threshold bloom technique:
- Set bloom threshold to 1.0
- Use `MeshBasicMaterial` with overdriven colors (multiplyScalar) for glowing objects
- Use `NoToneMapping` so HDR values pass through unclamped
- Non-glowing objects use colors below 1.0 and get zero bloom

## Renderer Changes

- `toneMapping`: `ReinhardToneMapping` -> `NoToneMapping`
- Remove `toneMappingExposure`

## Bloom Pass Changes

- `threshold`: 0.3 -> 1.0
- `strength`: 0.6 -> 3.5
- `radius`: 0.4 -> 0.1

## Material Changes

Replace `emissiveMat()` helper with `glowMat(color, intensity)`:
- Returns `MeshBasicMaterial` with `new THREE.Color(color).multiplyScalar(intensity)`
- Affects: player body/eyes/nose/arms, all monsters, world decorations
- Non-glowing objects (ground, grid) keep colors below 1.0

Update both:
- `src/game/main.ts` — local `emissiveMat()` + all inline materials
- `src/game/monsters/shared.ts` — exported `emissiveMat()`

## Lighting Removal

Remove from `main.ts`:
- `AmbientLight` (MeshBasicMaterial ignores lights)
- `DirectionalLight` (same reason)
- `PointLight` on player and decorations (no longer needed)

## Hit-Flash Update

Current system clones MeshStandardMaterial. Update to work with MeshBasicMaterial:
- Flash: temporarily set color to overdriven white
- Restore: reset to original color

## Unchanged

- 320x180 pixelated resolution
- EffectComposer pipeline (RenderPass -> UnrealBloomPass -> OutputPass)
- Scene fog and background
- All game logic (movement, weapons, monster AI)
- CSS2D label renderer
