# Luminous Studio

A browser-based 3D prefab editor built with Three.js and React. Design low-poly models from geometric primitives, tweak materials with bloom and glow effects, and export baked GLB files — all from a single-page app.

![Editor overview](docs/screenshots/1.png)

## Features

- **Primitive-based modeling** — build models by combining boxes, spheres, cylinders, cones, tori, capsules, planes, and more in a scene hierarchy
- **Transform tools** — translate, rotate, and scale with snapping, plus full undo/redo history
- **Vertex color materials** — per-node color, luminance (for bloom glow), and opacity controls — no textures needed
- **Post-processing** — real-time bloom with adjustable strength, radius, and threshold, plus fog
- **Scene hierarchy** — drag-and-drop reparenting, grouping, and multi-select
- **Prefab management** — save, load, and organize prefabs through the built-in project explorer
- **GLB baking** — merge geometries and export optimized `.glb` files ready for use in games

![Wolf prefab with bloom and hierarchy](docs/screenshots/6.png)

![Colorful character close-up](docs/screenshots/4.png)

## AI Modeler

Luminous Studio includes a built-in AI assistant that can generate entire prefabs from a text description. Describe what you want and the AI modeler builds the full node hierarchy — geometry, colors, glow, and positioning — directly in the editor. You can then refine the result with follow-up prompts or by hand.

![AI Modeler generating a skeleton](docs/screenshots/2.png)

**Example prompt & response:**

> really simple basic skeleton

Built a basic skeleton (~5 units tall) with:

- **Head** — low-poly skull with a jaw and two glowing green eyes (luminance 3 for that eerie undead look)
- **Torso** — thin spine column, 3 ribs tapering downward, and a pelvis bone
- **Arms** — upper and lower arm bones on each side, hanging from the shoulders
- **Legs** — upper and lower leg bones on each side, standing on the ground

Everything in bone-white/tan tones (`#d4c9a8`, `#c4b998`) with no glow except the skull (subtle 0.2) and the eyes (bright green neon).

![Refined skeleton with muscular limbs](docs/screenshots/3.png)

Follow-up prompts let you iterate on the design — for example, asking to "make the arms and legs look more muscular" bulks up the limbs while keeping everything else intact.

## Getting Started

```bash
npm install
npm run dev
```

Open the editor at `http://localhost:<port>/editor`.

## Tech Stack

Three.js, React, Vite, TypeScript
