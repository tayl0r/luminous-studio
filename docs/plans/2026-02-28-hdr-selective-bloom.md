# HDR Threshold Selective Bloom Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace the game's "everything glows" bloom with selective HDR threshold bloom — only objects with overdriven colors (>1.0) bloom, everything else stays clean.

**Architecture:** Switch to `NoToneMapping` + bloom threshold=1.0. Replace all `MeshStandardMaterial` with `MeshBasicMaterial` using overdriven colors (multiplyScalar). Remove all scene lights (MeshBasicMaterial ignores them). Update hit-flash system to work with the new material type.

**Tech Stack:** Three.js, UnrealBloomPass, MeshBasicMaterial

---

### Task 1: Update shared material helpers

**Files:**
- Modify: `src/game/monsters/shared.ts:4-12`
- Modify: `src/game/weapons/shared.ts:20-22`

**Step 1: Update monsters/shared.ts**

Replace:
```typescript
export function emissiveMat(color: number, emissive: number, ei = 2.5) {
  return new THREE.MeshStandardMaterial({
    color,
    emissive,
    emissiveIntensity: ei,
    roughness: 0.4,
    metalness: 0,
  });
}
```

With:
```typescript
export function glowMat(color: number, intensity = 5) {
  return new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).multiplyScalar(intensity),
  });
}
```

**Step 2: Update weapons/shared.ts**

Replace:
```typescript
export function bMat(color: number, emissive: number, ei = 3): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: ei, roughness: 0.4 });
}
```

With:
```typescript
export function glowMat(color: number, intensity = 5): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).multiplyScalar(intensity),
  });
}
```

**Step 3: Run `npm run build` to check for compile errors (expected: many errors from call sites — confirms helper is wired up)**

**Step 4: Commit**

```bash
git add src/game/monsters/shared.ts src/game/weapons/shared.ts
git commit -m "refactor(game): replace emissiveMat/bMat with glowMat MeshBasicMaterial helpers"
```

---

### Task 2: Update renderer, bloom, and lighting in main.ts

**Files:**
- Modify: `src/game/main.ts:17-21` (renderer)
- Modify: `src/game/main.ts:54` (bloom)
- Modify: `src/game/main.ts:58-62` (lighting)

**Step 1: Update renderer tone mapping**

Replace lines 20-21:
```typescript
renderer.toneMapping = THREE.ReinhardToneMapping;
renderer.toneMappingExposure = 2.2;
```

With:
```typescript
renderer.toneMapping = THREE.NoToneMapping;
```

**Step 2: Update bloom pass parameters**

Replace line 54:
```typescript
const bloom = new UnrealBloomPass(new THREE.Vector2(GW, GH), 0.6, 0.4, 0.3);
```

With:
```typescript
const bloom = new UnrealBloomPass(new THREE.Vector2(GW, GH), 3.5, 0.1, 1.0);
```

**Step 3: Remove lighting**

Remove lines 59-62:
```typescript
scene.add(new THREE.AmbientLight(0x220044, 2));
const sun = new THREE.DirectionalLight(0xffffff, 0.5);
sun.position.set(5, 12, 4);
scene.add(sun);
```

**Step 4: Remove player PointLight**

Remove lines 132-134:
```typescript
const playerLight = new THREE.PointLight(0x00aaff, 5, 8);
playerLight.position.y = 1.5;
player.add(playerLight);
```

**Step 5: Remove decoration PointLights**

In the decoration loop (~line 175), remove:
```typescript
if (i % 4 === 0) mesh.add(new THREE.PointLight(e, 2, 5));
```

**Step 6: Commit**

```bash
git add src/game/main.ts
git commit -m "refactor(game): switch to NoToneMapping, HDR bloom threshold, remove lights"
```

---

### Task 3: Update main.ts materials

**Files:**
- Modify: `src/game/main.ts`

**Step 1: Replace local emissiveMat helper**

Replace lines 84-92:
```typescript
function emissiveMat(color: number, emissive: number, ei = 2.5) {
  return new THREE.MeshStandardMaterial({
    color,
    emissive,
    emissiveIntensity: ei,
    roughness: 0.4,
    metalness: 0,
  });
}
```

With:
```typescript
function glowMat(color: number, intensity = 5) {
  return new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).multiplyScalar(intensity),
  });
}
```

**Step 2: Update player materials**

Replace:
```typescript
const bodyMat = emissiveMat(0x00eeff, 0x0066cc, 2.8);
```
With:
```typescript
const bodyMat = glowMat(0x00eeff, 5);
```

Replace:
```typescript
const eyeMat = emissiveMat(0xffee00, 0xffaa00, 6);
```
With:
```typescript
const eyeMat = glowMat(0xffee00, 8);
```

Replace:
```typescript
const noseMat = emissiveMat(0xff3300, 0xff1100, 5);
```
With:
```typescript
const noseMat = glowMat(0xff3300, 6);
```

Replace:
```typescript
const armMat = emissiveMat(0x00ccff, 0x004499, 2.2);
```
With:
```typescript
const armMat = glowMat(0x00ccff, 4);
```

**Step 3: Update decoration materials**

In the decoration loop, replace:
```typescript
const mesh = new THREE.Mesh(geo, emissiveMat(c, e, 2.8));
```
With:
```typescript
const mesh = new THREE.Mesh(geo, glowMat(c, 5));
```

**Step 4: Update ground material**

Replace:
```typescript
new THREE.MeshStandardMaterial({ color: 0x07001a, roughness: 1 })
```
With:
```typescript
new THREE.MeshBasicMaterial({ color: 0x07001a })
```

**Step 5: Update shadow material (already MeshBasicMaterial — no change needed)**

**Step 6: Update eye glow pulse in animate loop**

Replace:
```typescript
eyeMat.emissiveIntensity = 5.5 + Math.sin(t * 2.8) * 1.8;
```
With:
```typescript
const pulse = 8 + Math.sin(t * 2.8) * 3;
(eyeMat as THREE.MeshBasicMaterial).color.set(0xffee00).multiplyScalar(pulse);
```

Note: `eyeMat` is already typed from `glowMat()` return so the cast may be unnecessary. Keep it simple — if TS infers the type, skip the cast.

**Step 7: Commit**

```bash
git add src/game/main.ts
git commit -m "refactor(game): convert main.ts materials to MeshBasicMaterial with HDR colors"
```

---

### Task 4: Update hit-flash system in main.ts

**Files:**
- Modify: `src/game/main.ts:342-369`

**Step 1: Replace the hit-flash traversal**

Replace the entire monster hit-flash block:
```typescript
for (const m of monsters) {
    if ((m.userData.flashTimer ?? 0) > 0) {
      m.userData.flashTimer -= dt;
      const on = m.userData.flashTimer > 0;
      m.traverse(c => {
        if (!(c instanceof THREE.Mesh)) return;
        const mat = c.material as THREE.MeshStandardMaterial;
        if (!mat.isMeshStandardMaterial) return;
        if (on) {
          if (c.userData.origMat === undefined) {
            const cloned = mat.clone();
            c.userData.origMat = c.material; // store reference to original
            c.material = cloned;
          }
          const orig = c.userData.origMat as THREE.MeshStandardMaterial;
          (c.material as THREE.MeshStandardMaterial).emissiveIntensity = orig.emissiveIntensity + 5;
          (c.material as THREE.MeshStandardMaterial).emissive.setHex(0xffffff);
        } else {
          if (c.userData.origMat !== undefined) {
            (c.material as THREE.Material).dispose(); // dispose the clone
            c.material = c.userData.origMat;
            delete c.userData.origMat;
          }
        }
      });
    }
  }
```

With:
```typescript
for (const m of monsters) {
    if ((m.userData.flashTimer ?? 0) > 0) {
      m.userData.flashTimer -= dt;
      const on = m.userData.flashTimer > 0;
      m.traverse(c => {
        if (!(c instanceof THREE.Mesh)) return;
        const mat = c.material as THREE.MeshBasicMaterial;
        if (!mat.isMeshBasicMaterial) return;
        if (on) {
          if (c.userData.origColor === undefined) {
            c.userData.origColor = mat.color.clone();
          }
          mat.color.set(0xffffff).multiplyScalar(10);
        } else {
          if (c.userData.origColor !== undefined) {
            mat.color.copy(c.userData.origColor);
            delete c.userData.origColor;
          }
        }
      });
    }
  }
```

Key differences from old system:
- No material cloning — just swap the color in place
- Store/restore `origColor` (THREE.Color) instead of `origMat`
- Flash = overdriven white (`0xffffff * 10`)
- Check `isMeshBasicMaterial` instead of `isMeshStandardMaterial`

**Step 2: Commit**

```bash
git add src/game/main.ts
git commit -m "refactor(game): update hit-flash system for MeshBasicMaterial"
```

---

### Task 5: Update all monster files

**Files:**
- Modify: all 13 files in `src/game/monsters/`

**Step 1: Update imports in every monster file**

In each monster file, replace:
```typescript
import { emissiveMat, makeLabel } from "./shared.js";
```
With:
```typescript
import { glowMat, makeLabel } from "./shared.js";
```

Some files may only import `emissiveMat` (no `makeLabel`). Adjust accordingly.

**Step 2: Replace all emissiveMat calls using this mapping**

Pattern: `emissiveMat(color, emissive, ei)` → `glowMat(color, intensity)`

Use the old `color` (first param) as the new color. The intensity mapping:

**bat.ts:**
| Variable | Old | New |
|----------|-----|-----|
| body mat | `emissiveMat(0x221133, 0x440055, 2)` | `glowMat(0x440055, 3)` |
| wing mat | `emissiveMat(0x330044, 0x660088, 1.5)` | `glowMat(0x660088, 3)` |
| ear mat | `emissiveMat(0x221133, 0x221133, 1)` | `glowMat(0x221133, 2)` |
| eye mat | `emissiveMat(0xff0000, 0xcc0000, 7)` | `glowMat(0xff0000, 8)` |

**skeleton.ts:**
| Variable | Old | New |
|----------|-----|-----|
| boneMat | `emissiveMat(0xddc88a, 0xbbaa66, 1.5)` | `glowMat(0xddc88a, 3)` |
| eye mat | `emissiveMat(0x00ff66, 0x00cc44, 7)` | `glowMat(0x00ff66, 8)` |

**slime.ts:**
| Variable | Old | New |
|----------|-----|-----|
| baseBody | `emissiveMat(0x33dd33, 0x00aa00, 2.5)` | `glowMat(0x33dd33, 4)` |
| slimeMat2 | `emissiveMat(0x44ff44, 0x00cc00, 2.5)` | `glowMat(0x44ff44, 4)` |
| eye mat | `emissiveMat(0xffffff, 0x99ff99, 5)` | `glowMat(0xffffff, 5)` |
| pupil mat | `emissiveMat(0x001100, 0x002200, 1)` | `glowMat(0x001100, 1)` |

**orc.ts:**
| Variable | Old | New |
|----------|-----|-----|
| orcMat | `emissiveMat(0x264d00, 0x1a3300, 2)` | `glowMat(0x264d00, 3)` |
| tuskMat | `emissiveMat(0xf5e6c8, 0xddcc99, 1)` | `glowMat(0xf5e6c8, 2)` |
| eye mat | `emissiveMat(0xff2200, 0xcc0000, 6)` | `glowMat(0xff2200, 8)` |

**troll.ts:**
| Variable | Old | New |
|----------|-----|-----|
| trollMat | `emissiveMat(0x556655, 0x334433, 1.8)` | `glowMat(0x556655, 3)` |
| noseMat | `emissiveMat(0x445544, 0x223322, 1.5)` | `glowMat(0x445544, 2)` |
| eye mat | `emissiveMat(0xdddd00, 0xaaaa00, 5)` | `glowMat(0xdddd00, 6)` |

**water-elemental.ts:**
| Variable | Old | New |
|----------|-----|-----|
| base | `emissiveMat(0x00aaff, 0x0055ff, 3.5)` | `glowMat(0x00aaff, 5)` |
| upper | `emissiveMat(0x00ccff, 0x0088ff, 3.5)` | `glowMat(0x00ccff, 5)` |
| waveMat | `emissiveMat(0x44ddff, 0x00aaff, 3)` | `glowMat(0x44ddff, 4)` |
| dropMat | `emissiveMat(0x88eeff, 0x44ccff, 4)` | `glowMat(0x88eeff, 5)` |
| crest | `emissiveMat(0xaaffff, 0x88ffff, 5)` | `glowMat(0xaaffff, 6)` |
| eye mat | `emissiveMat(0xffffff, 0x88ffff, 8)` | `glowMat(0xffffff, 8)` |
| **Remove:** `PointLight(0x0088ff, 4, 6)` and its `group.add(light)` call |

**fire-elemental.ts:**
| Variable | Old | New |
|----------|-----|-----|
| base | `emissiveMat(0xff2200, 0xcc1100, 3)` | `glowMat(0xff2200, 5)` |
| midBody | `emissiveMat(0xff6600, 0xdd4400, 3.5)` | `glowMat(0xff6600, 5)` |
| upper | `emissiveMat(0xff9900, 0xff6600, 4)` | `glowMat(0xff9900, 5)` |
| flameMat | `emissiveMat(0xffcc00, 0xffaa00, 5)` | `glowMat(0xffcc00, 6)` |
| flameTip | `emissiveMat(0xffffff, 0xffffaa, 6)` | `glowMat(0xffffff, 8)` |
| armMat | `emissiveMat(0xff6600, 0xff4400, 3)` | `glowMat(0xff6600, 4)` |
| eye mat | `emissiveMat(0xffffff, 0xffff00, 9)` | `glowMat(0xffffff, 10)` |
| **Remove:** `PointLight(0xff6600, 5, 7)` and its `group.add(light)` call |

**earth-elemental.ts:**
| Variable | Old | New |
|----------|-----|-----|
| rockMat | `emissiveMat(0x7a5c3a, 0x4a3520, 1.5)` | `glowMat(0x7a5c3a, 3)` |
| armMat | `emissiveMat(0x6a4c2a, 0x3a2c10, 1.5)` | `glowMat(0x6a4c2a, 3)` |
| browMat | `emissiveMat(0x5a4030, 0x3a2820, 1.2)` | `glowMat(0x5a4030, 2)` |
| eye mat | `emissiveMat(0xff7700, 0xff4400, 6)` | `glowMat(0xff7700, 8)` |

**ghost.ts:**
| Variable | Old | New |
|----------|-----|-----|
| ghostMat | `emissiveMat(0xddeeff, 0x99bbff, 3)` | `glowMat(0xddeeff, 4)` |
| eye mat | `emissiveMat(0x001155, 0x000033, 0.5)` | `glowMat(0x001155, 1)` |

**grim-reaper.ts:**
| Variable | Old | New |
|----------|-----|-----|
| robeMat | `emissiveMat(0x110022, 0x220044, 1.5)` | `glowMat(0x220044, 2)` |
| skull | `emissiveMat(0xddd8aa, 0xbbaa77, 1.5)` | `glowMat(0xddd8aa, 3)` |
| shaftMat | `emissiveMat(0x2a1a00, 0x110800, 1)` | `glowMat(0x2a1a00, 2)` |
| bladeMat | `emissiveMat(0x9988bb, 0x6644aa, 3)` | `glowMat(0x9988bb, 4)` |
| bladeEdgeMat | `emissiveMat(0xccbbee, 0xaa88dd, 4)` | `glowMat(0xccbbee, 5)` |
| eye mat | `emissiveMat(0x9900ff, 0x6600cc, 8)` | `glowMat(0x9900ff, 8)` |

**vampire.ts:**
| Variable | Old | New |
|----------|-----|-----|
| capeMat | `emissiveMat(0x110011, 0x220022, 1.5)` | `glowMat(0x220022, 2)` |
| bodyMat | `emissiveMat(0x660011, 0x440008, 2)` | `glowMat(0x660011, 3)` |
| skinMat | `emissiveMat(0xfae0cc, 0xddaa88, 1.5)` | `glowMat(0xfae0cc, 2)` |
| widowPeak | `emissiveMat(0x111111, 0x000000, 1)` | `glowMat(0x111111, 1)` |
| fangMat | `emissiveMat(0xffffff, 0xeeeeff, 2)` | `glowMat(0xffffff, 3)` |
| eye mat | `emissiveMat(0xff0022, 0xcc0011, 8)` | `glowMat(0xff0022, 8)` |

**ghoul.ts:**
| Variable | Old | New |
|----------|-----|-----|
| ghoulMat | `emissiveMat(0x445533, 0x2a3520, 2)` | `glowMat(0x445533, 3)` |
| headMat | `emissiveMat(0x3d4c2c, 0x253020, 2)` | `glowMat(0x3d4c2c, 3)` |
| eye mat | `emissiveMat(0xccdd00, 0xaaaa00, 7)` | `glowMat(0xccdd00, 8)` |

**goblin.ts:**
| Variable | Old | New |
|----------|-----|-----|
| gobMat | `emissiveMat(0x55cc00, 0x2a6600, 2.2)` | `glowMat(0x55cc00, 4)` |
| earMat | `emissiveMat(0x44aa00, 0x224400, 2)` | `glowMat(0x44aa00, 3)` |
| nose | `emissiveMat(0x3a9900, 0x1e4d00, 2)` | `glowMat(0x3a9900, 3)` |
| eye mat | `emissiveMat(0xffdd00, 0xffaa00, 7)` | `glowMat(0xffdd00, 8)` |

**Step 3: Run `npm run build` to verify no compile errors**

**Step 4: Commit**

```bash
git add src/game/monsters/
git commit -m "refactor(game): convert all monster materials to glowMat MeshBasicMaterial"
```

---

### Task 6: Update all weapon files

**Files:**
- Modify: all weapon files in `src/game/weapons/`

**Step 1: Update imports in every weapon file that uses `bMat`**

Replace `bMat` with `glowMat` in imports. Files that import `bMat`:
- `photon-slash.ts`
- `homing-spark.ts`
- `vector-dart.ts`
- `orbital-core.ts`
- `prism-spike.ts`
- `plasma-drop.ts`
- `echo-boomerang.ts`
- `nova-arc.ts`
- `kinetic-fragment.ts`
- `solar-sentinel.ts`

Pattern:
```typescript
// Old:
import { ..., bMat, ... } from "./shared.js";
// New:
import { ..., glowMat, ... } from "./shared.js";
```

**Step 2: Replace all `bMat` calls**

| File | Old | New |
|------|-----|-----|
| photon-slash.ts | `bMat(0x00ffff, 0x00aadd, 5)` | `glowMat(0x00ffff, 6)` |
| homing-spark.ts | `bMat(0xaaddff, 0x88ccff, 6)` | `glowMat(0xaaddff, 7)` |
| vector-dart.ts | `bMat(0xffee00, 0xffaa00, 5)` | `glowMat(0xffee00, 6)` |
| orbital-core.ts | `bMat(0x8800ff, 0x6600cc, 4)` | `glowMat(0x8800ff, 5)` |
| prism-spike.ts | `bMat(0xff00aa, 0xcc0088, 5)` | `glowMat(0xff00aa, 6)` |
| plasma-drop.ts (sphere) | `bMat(0x0088ff, 0x0044cc, 4)` | `glowMat(0x0088ff, 5)` |
| echo-boomerang.ts | `bMat(0x00ffcc, 0x00aa88, 5)` | `glowMat(0x00ffcc, 6)` |
| nova-arc.ts | `bMat(0xff8800, 0xff5500, 5)` | `glowMat(0xff8800, 6)` |
| kinetic-fragment.ts | `bMat(0xffffff, 0xaaaaff, 4)` | `glowMat(0xffffff, 5)` |

**Step 3: Update solar-sentinel.ts**

Remove `protected emissive` property (no longer needed).

Replace sentinel mesh material:
```typescript
// Old:
bMat(this.color, this.emissive, 5)
// New:
glowMat(this.color, 6)
```

Replace blob material:
```typescript
// Old:
bMat(this.color, this.emissive, 4)
// New:
glowMat(this.color, 5)
```

Update reticle to use overdriven color:
```typescript
// Old:
new THREE.MeshBasicMaterial({ color: this.color, transparent: true, opacity: 0.5 })
// New — keep as-is (already MeshBasicMaterial, stays below threshold since no multiplyScalar, which is fine for a ground reticle)
```

**Step 4: Update lunar-sentinel.ts**

Remove `this.emissive = 0x4400cc;` from constructor. The rest inherits from the updated SolarSentinel.

**Step 5: Handle special case — static-strike.ts cylinder**

Replace the cylinder material:
```typescript
// Old:
const cylMat = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  emissive: 0xffffff,
  emissiveIntensity: 8,
  roughness: 0.4,
  transparent: true,
  opacity: 0,
});
// New:
const cylMat = new THREE.MeshBasicMaterial({
  color: new THREE.Color(0xffffff).multiplyScalar(10),
  transparent: true,
  opacity: 0,
});
```

Update the type assertion in `update()`:
```typescript
// Old:
const cylMat = e.cylinder.material as THREE.MeshStandardMaterial;
// New:
const cylMat = e.cylinder.material as THREE.MeshBasicMaterial;
```

The flash mesh is already `MeshBasicMaterial` — update its color to be overdriven:
```typescript
// Old:
const flashMat = new THREE.MeshBasicMaterial({
  color: 0xffffff,
  transparent: true,
  opacity: 1,
});
// New:
const flashMat = new THREE.MeshBasicMaterial({
  color: new THREE.Color(0xffffff).multiplyScalar(8),
  transparent: true,
  opacity: 1,
});
```

**Step 6: Handle special case — lumen-aura.ts**

Replace the aura material:
```typescript
// Old:
new THREE.MeshStandardMaterial({
  color: 0x00ff44,
  transparent: true,
  opacity: 0.12,
  side: THREE.DoubleSide,
  depthWrite: false,
})
// New:
new THREE.MeshBasicMaterial({
  color: new THREE.Color(0x00ff44).multiplyScalar(4),
  transparent: true,
  opacity: 0.12,
  side: THREE.DoubleSide,
  depthWrite: false,
})
```

**Step 7: Handle special case — plasma-drop.ts pool**

The pool circle is already `MeshBasicMaterial`. Update color to be overdriven:
```typescript
// Old:
new THREE.MeshBasicMaterial({ color: 0x00aaff, transparent: true, opacity: 0.6 })
// New:
new THREE.MeshBasicMaterial({ color: new THREE.Color(0x00aaff).multiplyScalar(5), transparent: true, opacity: 0.6 })
```

**Step 8: Run `npm run build` to verify no compile errors**

**Step 9: Commit**

```bash
git add src/game/weapons/
git commit -m "refactor(game): convert all weapon materials to glowMat MeshBasicMaterial"
```

---

### Task 7: Visual verification and tuning

**Step 1: Run `npm run dev` and open the game in browser**

**Step 2: Verify the following:**
- Non-glowing objects (ground, grid) have zero bloom halo
- Player character glows with tight neon bloom
- Monster eyes are brightest elements
- Decorations (crystals, blobs) glow appropriately
- Weapons fire with visible bloom
- Hit-flash produces bright white flash on monsters
- Overall look is "punchy neon" not "hazy fog"

**Step 3: Tune bloom parameters if needed**

Adjust in main.ts:
- `strength` (3.5): increase for more intense glow, decrease for subtlety
- `radius` (0.1): increase for wider/softer glow, keep low for tight neon
- Individual material intensities: increase multiplyScalar for more bloom, decrease for less

**Step 4: Final commit if any tuning was done**

```bash
git add src/game/
git commit -m "feat(game): tune HDR selective bloom values"
```
