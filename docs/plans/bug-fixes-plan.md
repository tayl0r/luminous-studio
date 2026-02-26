# Bug Fix Plan — Blob World
Generated 2026-02-26. One fix per phase; each phase is self-contained for a sub-agent.

---

## Phase 1 — Flash GPU material leak (CRITICAL)
**File:** `src/main.ts`
**Lines:** 347–374

### Root cause
Every time `flash(m)` fires while a monster is *already* flashing, the code hits `if (c.userData.origEI === undefined)` — which is **true** because `origEI` was deleted when the previous flash ended. A new clone is created from the *previous clone* (not the original material), and the previous clone is abandoned without calling `.dispose()`. GPU-allocated material resources accumulate with each re-hit. After the first flash, `c.material` permanently points to a clone; the original is unreachable and itself leaked.

### Fix
Replace the two cached fields (`origEI`, `origEHex`) with a single `origMat` field that stores the **original material object reference**. On flash start, clone once and store origMat. On flash end, dispose the clone and restore origMat.

### Exact code to replace in `src/main.ts`

**OLD (lines 357–371):**
```typescript
        if (on) {
          if (c.userData.origEI === undefined) {
            const cloned = mat.clone();
            c.material = cloned;
            c.userData.origEI   = cloned.emissiveIntensity;
            c.userData.origEHex = cloned.emissive.getHex();
          }
          (c.material as THREE.MeshStandardMaterial).emissiveIntensity = (c.userData.origEI ?? 0) + 5;
          (c.material as THREE.MeshStandardMaterial).emissive.setHex(0xffffff);
        } else {
          (c.material as THREE.MeshStandardMaterial).emissiveIntensity = c.userData.origEI ?? 0;
          (c.material as THREE.MeshStandardMaterial).emissive.setHex(c.userData.origEHex ?? 0);
          delete c.userData.origEI;
          delete c.userData.origEHex;
        }
```

**NEW:**
```typescript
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
```

### Why this is correct
- `origMat` is set exactly once per flash cycle (first hit). Re-hits while flashing skip the `if` and just re-apply the white emissive to the existing clone.
- On flash end, the clone is properly disposed and the original material is restored.
- `origMat` is deleted so the next flash starts fresh with a new clean clone.
- No double-dispose: `origMat` is only non-undefined if a clone was created; the guard `if (c.userData.origMat !== undefined)` prevents disposing twice.

### Verification
Press any auto-fire weapon. Hit the same monster repeatedly. Open browser DevTools → Performance → Memory. The material count should not grow unboundedly across many weapon cycles.

---

## Phase 2 — PlasmaDropWeapon pool visual/damage radius mismatch (CRITICAL)
**File:** `src/weapons.ts`
**Line:** 666

### Root cause
The pool mesh is created with `new THREE.CircleGeometry(0.1, 16)` — a circle of radius 0.1. It is then scaled in `update()` by `s = Math.min(p.age * 3, 1.5)`, reaching a **visual radius of 0.15** world units at full size. However, the damage check uses `pd < s * 0.8` — a **damage radius of 1.2** world units. The damage zone is 8× wider than what the player sees.

### Fix
Change the geometry radius from `0.1` to `0.8`. Then at full scale (`s = 1.5`): visual radius = `0.8 * 1.5 = 1.2`, damage radius = `1.5 * 0.8 = 1.2`. Visual exactly matches damage.

### Exact code to replace in `src/weapons.ts`

**OLD (line 666):**
```typescript
        const pool = new THREE.Mesh(new THREE.CircleGeometry(0.1, 16), poolMat);
```

**NEW:**
```typescript
        const pool = new THREE.Mesh(new THREE.CircleGeometry(0.8, 16), poolMat);
```

### Verification
Fire Plasma Drop (weapon 8, press Q/E to cycle). Walk near a monster. The blue pool should visually reach to the edge of the monster model exactly when it starts flashing.

---

## Phase 3 — EchoBoomerang perpetual flash: no per-enemy hit cooldown (MAJOR)
**File:** `src/weapons.ts`
**Lines:** 716–812

### Root cause
Both the outbound and return phases call `flash(m)` unconditionally every frame for any monster within range (lines 780, 790). `flash(m)` sets `m.userData.flashTimer = 0.15`. If the boomerang lingers near a monster for multiple frames (e.g. during the slow-down at the apex), the timer is reset to 0.15 each frame — the monster is permanently locked in flash state.

### Fix
Add `hitCooldowns: Map<THREE.Group, number>` to each boomerang entry. Only call `flash(m)` when the monster is not in the map. Set a 0.5s cooldown on hit. Decrement the map each frame.

### Exact changes in `src/weapons.ts`

**1. Extend the boomerang type (lines 716–723):**

OLD:
```typescript
  private boomerangs: Array<{
    group: THREE.Group;
    vel: THREE.Vector3;
    initDir: THREE.Vector3;
    phase: 'out' | 'return';
    age: number;
    alive: boolean;
  }> = [];
```

NEW:
```typescript
  private boomerangs: Array<{
    group: THREE.Group;
    vel: THREE.Vector3;
    initDir: THREE.Vector3;
    phase: 'out' | 'return';
    age: number;
    alive: boolean;
    hitCooldowns: Map<THREE.Group, number>;
  }> = [];
```

**2. Initialize hitCooldowns in onFire (line 759):**

OLD:
```typescript
    this.boomerangs.push({
      group,
      vel,
      initDir: dir.clone(),
      phase: 'out',
      age: 0,
      alive: true,
    });
```

NEW:
```typescript
    this.boomerangs.push({
      group,
      vel,
      initDir: dir.clone(),
      phase: 'out',
      age: 0,
      alive: true,
      hitCooldowns: new Map(),
    });
```

**3. Replace the update loop body (lines 772–811):**

OLD:
```typescript
    for (const b of this.boomerangs) {
      if (!b.alive) continue;
      b.age += dt;
      b.group.rotation.z += 4 * dt;

      if (b.phase === 'out') {
        b.vel.multiplyScalar(Math.max(0, 1 - 2.5 * dt));
        for (const m of monsters) {
          if (b.group.position.distanceTo(m.position) < 1.2) flash(m);
        }
        if (b.vel.length() < 0.5) {
          b.phase = 'return';
          b.vel = b.initDir.clone().negate().multiplyScalar(11);
        }
      } else {
        const mult = Math.min(3, 1 + 2.5 * dt);
        b.vel.multiplyScalar(mult);
        for (const m of monsters) {
          if (b.group.position.distanceTo(m.position) < 1.2) flash(m);
        }
        // Pass through player and exit — despawn at boundary
        const pos = b.group.position;
        if (Math.abs(pos.x) > BOUND || Math.abs(pos.z) > BOUND) {
          b.alive = false;
          scene.remove(b.group);
          b.group.traverse(c => { if (c instanceof THREE.Mesh) disposeMesh(c); });
          continue;
        }
      }

      b.group.position.addScaledVector(b.vel, dt);

      if (b.age > 5) {
        b.alive = false;
        scene.remove(b.group);
        b.group.traverse(c => { if (c instanceof THREE.Mesh) disposeMesh(c); });
      }
    }
```

NEW:
```typescript
    for (const b of this.boomerangs) {
      if (!b.alive) continue;
      b.age += dt;
      b.group.rotation.z += 4 * dt;

      // Decrement per-enemy hit cooldowns
      for (const [m, t] of b.hitCooldowns) {
        const next = t - dt;
        if (next <= 0) b.hitCooldowns.delete(m);
        else b.hitCooldowns.set(m, next);
      }

      if (b.phase === 'out') {
        b.vel.multiplyScalar(Math.max(0, 1 - 2.5 * dt));
        for (const m of monsters) {
          if (b.group.position.distanceTo(m.position) < 1.2 && !b.hitCooldowns.has(m)) {
            flash(m);
            b.hitCooldowns.set(m, 0.5);
          }
        }
        if (b.vel.length() < 0.5) {
          b.phase = 'return';
          b.vel = b.initDir.clone().negate().multiplyScalar(11);
        }
      } else {
        const mult = Math.min(3, 1 + 2.5 * dt);
        b.vel.multiplyScalar(mult);
        for (const m of monsters) {
          if (b.group.position.distanceTo(m.position) < 1.2 && !b.hitCooldowns.has(m)) {
            flash(m);
            b.hitCooldowns.set(m, 0.5);
          }
        }
        // Pass through player and exit — despawn at boundary
        const pos = b.group.position;
        if (Math.abs(pos.x) > BOUND || Math.abs(pos.z) > BOUND) {
          b.alive = false;
          scene.remove(b.group);
          b.group.traverse(c => { if (c instanceof THREE.Mesh) disposeMesh(c); });
          continue;
        }
      }

      b.group.position.addScaledVector(b.vel, dt);

      if (b.age > 5) {
        b.alive = false;
        scene.remove(b.group);
        b.group.traverse(c => { if (c instanceof THREE.Mesh) disposeMesh(c); });
      }
    }
```

### Verification
Fire EchoBoomerang (weapon 9). When the boomerang slows down near a monster, that monster should flash once, recover (un-flash), and stay un-flashed until the next 0.5s cooldown expires.

---

## Phase 4 — EchoBoomerang return velocity grows exponentially → tunneling (MAJOR)
**File:** `src/weapons.ts`
**Lines:** ~799–800 after Phase 3 (line numbers shift; search by text — see note)

> **Note:** Phase 3 inserts ~13 lines into the EchoBoomerang update loop before this point. The pre-Phase-3 file had these lines at 787–788. After Phase 3 is applied the exact line numbers shift. **Do not rely on line numbers for this phase — use the OLD text snippet below to locate the target.**

### Root cause
The return phase multiplies velocity by `Math.min(3, 1 + 2.5 * dt)` every frame. At 60 FPS this is ×1.042 per frame — exponential compound growth. Speed goes from 11 m/s → ~130 m/s after 1 second → ~450 m/s after 1.5 seconds. At 130 m/s with dt=0.016, the boomerang moves 2.08 units per frame, wider than the monster hit radius (1.2). Monsters in the return path are silently skipped.

### Fix
Replace compounding growth with linear acceleration capped at 18 m/s. Use `b.vel.setLength()` to modify speed while preserving direction. At 18 m/s max, the boomerang moves at most 18×0.05 = 0.9 units per frame (at worst-case dt of 50ms), safely within the 1.2 hit radius. Note: this fix must be applied **after** Phase 3 since they both touch the return-phase `else` block.

### Exact code to replace in the return-phase `else` block

OLD (inside the `else` block — search for this exact text):
```typescript
        const mult = Math.min(3, 1 + 2.5 * dt);
        b.vel.multiplyScalar(mult);
```

NEW:
```typescript
        // Linear acceleration on return, capped at 18 m/s to prevent tunneling
        const newSpeed = Math.min(b.vel.length() + 25 * dt, 18);
        b.vel.setLength(newSpeed);
```

### Verification
Fire EchoBoomerang. On return, the boomerang should travel smoothly and visibly hit monsters it passes near — including those it flew *over* on the way out. It should exit the boundary and despawn within ~2s of starting the return.

---

## Phase 5 — OrbitalCore knockback ejects monsters from play area (MAJOR)
**File:** `src/weapons.ts`
**Lines:** 345–354

### Root cause
`m.userData.knockVel` pushes monster positions with no boundary clamp. Monsters struck by the orbital sphere can be knocked past `BOUND = 30` and drift into the void permanently.

### Fix
After `addScaledVector`, clamp monster x and z to `[-BOUND, BOUND]` **and zero the corresponding velocity component** so the monster does not vibrate at the wall each frame.

### Exact code to replace in `src/weapons.ts`

**OLD (lines 346–354):**
```typescript
    // Apply knockback (regardless of active phase)
    for (const m of monsters) {
      if (m.userData.knockVel) {
        m.position.addScaledVector(m.userData.knockVel, dt);
        m.userData.knockVel.multiplyScalar(Math.max(0, 1 - 5 * dt));
        if ((m.userData.knockVel as THREE.Vector3).length() < 0.01) {
          delete m.userData.knockVel;
        }
      }
    }
```

**NEW:**
```typescript
    // Apply knockback (regardless of active phase)
    for (const m of monsters) {
      if (m.userData.knockVel) {
        m.position.addScaledVector(m.userData.knockVel, dt);
        // Clamp to arena and zero velocity component on boundary contact
        if (Math.abs(m.position.x) >= BOUND) {
          m.position.x = Math.sign(m.position.x) * BOUND;
          (m.userData.knockVel as THREE.Vector3).x = 0;
        }
        if (Math.abs(m.position.z) >= BOUND) {
          m.position.z = Math.sign(m.position.z) * BOUND;
          (m.userData.knockVel as THREE.Vector3).z = 0;
        }
        m.userData.knockVel.multiplyScalar(Math.max(0, 1 - 5 * dt));
        if ((m.userData.knockVel as THREE.Vector3).length() < 0.01) {
          delete m.userData.knockVel;
        }
      }
    }
```

### Verification
Select OrbitalCore (weapon 4) and walk directly into a monster. The monster should bounce away but stop at the edge of the visible play area, not disappear off-screen.

---

## Phase 6 — VectorDart has no boundary despawn (MAJOR)
**File:** `src/weapons.ts`
**Lines:** 244–264 (the `for` loop only; the `this.darts.filter` line at 265 and closing `}` at 266 are NOT part of this replacement)

### Root cause
VectorDart fires at 28 m/s with a 1.5s lifetime, letting darts travel up to 42 units — past the BOUND of 30. Darts that miss all monsters silently continue off-screen for the remainder of their lifetime (up to 1.5s). HomingSpark has this boundary check; VectorDart does not.

### Fix
Add a boundary check after the position update, before the monster collision loop. Pattern is identical to HomingSpark (lines 172–178).

### Exact code to replace in `src/weapons.ts`

**OLD (lines 244–265, the for loop + filter line):**
```typescript
    for (const d of this.darts) {
      if (!d.alive) continue;
      d.age += dt;
      d.mesh.position.addScaledVector(d.vel, dt);

      for (const m of monsters) {
        if (d.mesh.position.distanceTo(m.position) < 1.2) {
          flash(m);
          d.alive = false;
          scene.remove(d.mesh);
          disposeMesh(d.mesh);
          break;
        }
      }

      if (d.alive && d.age > 1.5) {
        d.alive = false;
        scene.remove(d.mesh);
        disposeMesh(d.mesh);
      }
    }
    this.darts = this.darts.filter(d => d.alive);
```

**NEW:**
```typescript
    for (const d of this.darts) {
      if (!d.alive) continue;
      d.age += dt;
      d.mesh.position.addScaledVector(d.vel, dt);

      const pos = d.mesh.position;
      if (Math.abs(pos.x) > BOUND || Math.abs(pos.z) > BOUND) {
        d.alive = false;
        scene.remove(d.mesh);
        disposeMesh(d.mesh);
        continue;
      }

      for (const m of monsters) {
        if (d.mesh.position.distanceTo(m.position) < 1.2) {
          flash(m);
          d.alive = false;
          scene.remove(d.mesh);
          disposeMesh(d.mesh);
          break;
        }
      }

      if (d.alive && d.age > 1.5) {
        d.alive = false;
        scene.remove(d.mesh);
        disposeMesh(d.mesh);
      }
    }
    this.darts = this.darts.filter(d => d.alive);
```

### Verification
Select VectorDart (weapon 3). Fire several times toward the open field (no monsters in path). Darts should disappear when they cross the boundary, not linger for 1.5s.

---

## Phase 7 — KineticFragment: no per-enemy cooldown on reflection (MAJOR)
**File:** `src/weapons.ts`
**Lines:** 892–961

### Root cause
When the fragment collides with a monster, it calls `vel.reflect(normal)` and `flash(m)`. If the reflected velocity is small, the fragment may remain within the 1.56-unit hit radius on the next frame(s), triggering reflect+flash again. This causes burst-flashing and erratic velocity direction changes that can trap the fragment near a monster.

### Fix
Add `hitCooldowns: Map<THREE.Group, number>` to each frag. Only reflect+flash when the monster is not on cooldown. Use a 0.3s cooldown (enough time for the fragment to clear the collision radius at minimum speed). Decrement map each frame.

### Exact changes in `src/weapons.ts`

**1. Extend the frag type (lines 896–901):**

OLD:
```typescript
  private frags: Array<{
    mesh: THREE.Mesh;
    vel: THREE.Vector3;
    age: number;
    alive: boolean;
  }> = [];
```

NEW:
```typescript
  private frags: Array<{
    mesh: THREE.Mesh;
    vel: THREE.Vector3;
    age: number;
    alive: boolean;
    hitCooldowns: Map<THREE.Group, number>;
  }> = [];
```

**2. Initialize hitCooldowns in onFire (line 923):**

OLD:
```typescript
    this.frags.push({ mesh, vel, age: 0, alive: true });
```

NEW:
```typescript
    this.frags.push({ mesh, vel, age: 0, alive: true, hitCooldowns: new Map() });
```

**3. Replace the monster collision block in update (lines 936–943):**

OLD:
```typescript
      // Monster collision — reflect (120% collision radius)
      for (const m of monsters) {
        if (pos.distanceTo(m.position) < 1.56) {
          const normal = pos.clone().sub(m.position).normalize();
          f.vel.reflect(normal);
          flash(m);
        }
      }
```

NEW:
```typescript
      // Monster collision — reflect (120% collision radius), per-enemy 0.3s cooldown
      for (const [m, t] of f.hitCooldowns) {
        const next = t - dt;
        if (next <= 0) f.hitCooldowns.delete(m);
        else f.hitCooldowns.set(m, next);
      }
      for (const m of monsters) {
        if (pos.distanceTo(m.position) < 1.56 && !f.hitCooldowns.has(m)) {
          const normal = pos.clone().sub(m.position).normalize();
          f.vel.reflect(normal);
          flash(m);
          f.hitCooldowns.set(m, 0.3);
        }
      }
```

### Verification
Select KineticFragment (weapon 11). Fire near a cluster of monsters. Fragments should bounce cleanly off each monster once, then move away before the next hit. No fragment should get stuck jittering against a single monster.

---

## Phase 8 — Fix misleading `_ctx` / `_dt` parameter naming convention (MINOR)
**File:** `src/weapons.ts`
**Lines:** 93, 391, 398

### Root cause
In TypeScript/JS, a leading underscore (`_param`) conventionally signals an *unused* parameter. Two weapons use underscore-prefixed names for parameters that are *actually used*:
- `PhotonSlash.update(_ctx, dt, _t)` — uses `_ctx.scene.remove(...)` at line 112
- `LumenAura.update(ctx, _dt, t)` — uses `remaining - _dt` at line 398 only (`_dt` appears once)

This misleads readers and will trigger `noUnusedParameters` linter rules.

### Exact changes in `src/weapons.ts`

**PhotonSlash.update signature (line 93):**

OLD:
```typescript
  update(_ctx: WeaponCtx, dt: number, _t: number) {
```

NEW:
```typescript
  update(ctx: WeaponCtx, dt: number, _t: number) {
```

**PhotonSlash.update body (line 112):** rename all uses of `_ctx` to `ctx`:

OLD:
```typescript
        _ctx.scene.remove(e.meshL, e.meshR);
```

NEW:
```typescript
        ctx.scene.remove(e.meshL, e.meshR);
```

**LumenAura.update signature (line 391):**

OLD:
```typescript
  update(ctx: WeaponCtx, _dt: number, t: number) {
```

NEW:
```typescript
  update(ctx: WeaponCtx, dt: number, t: number) {
```

**LumenAura.update body (line 398):** rename `_dt` to `dt` (only this one line uses the parameter):

OLD:
```typescript
      const next = remaining - _dt;
```

NEW:
```typescript
      const next = remaining - dt;
```

### Verification
`npx tsc --noEmit` should pass with zero errors. No runtime change.

---

## Phase 9 — Camera lerp is frame-count–dependent (MINOR)
**File:** `src/main.ts`
**Line:** 330

### Root cause
`camera.position.lerp(_camTarget, 0.12)` applies a fixed 12% blend *per frame*. At 30 FPS the camera covers 12% of the gap per frame instead of per 1/60 s — effectively half the lag of 60 FPS. The correct formula uses the exponential decay `1 - exp(-k*dt)` which produces the same time-domain behaviour at any framerate.

Calibration: at 60 FPS, `dt ≈ 0.0167`. To match alpha = 0.12: `k = -ln(0.88) / 0.0167 ≈ 8`.

### Exact code to replace in `src/main.ts`

**OLD (line 330):**
```typescript
  camera.position.lerp(_camTarget, 0.12);
```

**NEW:**
```typescript
  camera.position.lerp(_camTarget, 1 - Math.exp(-8 * dt));
```

### Verification
At 60 FPS the camera lag is visually identical to before. If you throttle to 30 FPS (browser CPU throttle), the lag should still feel the same rather than doubling.

---

## Phase 10 — Monster facing rotation is frame-count–dependent (MINOR)
**File:** `src/main.ts`
**Line:** 325

### Root cause
`m.rotation.y += delta * Math.min(1, 6 * dt)` has the same problem as the camera lerp. At variable framerates, monsters turn at different angular speeds in world-time. Same fix: use `1 - Math.exp(-k*dt)` with k=6 (matching the original feel at 60 FPS: `1-exp(-0.1)≈0.095` ≈ current `6*0.016=0.096`).

### Exact code to replace in `src/main.ts`

**OLD (line 325):**
```typescript
    m.rotation.y += delta * Math.min(1, 6 * dt);
```

**NEW:**
```typescript
    m.rotation.y += delta * (1 - Math.exp(-6 * dt));
```

### Verification
`npx tsc --noEmit` passes. Monsters still smoothly face the player.

---

## Phase 11 — `BOUND = 30` defined independently in two files (MINOR)
**Files:** `src/weapons.ts` line 18, `src/main.ts` line 247

### Root cause
Both files independently define `const BOUND = 30`. If one is changed (e.g. to expand the arena), the other silently diverges: weapon projectiles would use a different boundary than the player movement clamp.

### Fix
Export `BOUND` from `weapons.ts` (it already owns the concept). Import it in `main.ts` and remove the local definition.

### Exact changes

**`src/weapons.ts` line 18:**

OLD:
```typescript
const BOUND = 30;
```

NEW:
```typescript
export const BOUND = 30;
```

**`src/main.ts` line 12 (the weapons import):**

OLD:
```typescript
import { createWeapons, IWeapon, WeaponCtx } from "./weapons.js";
```

NEW:
```typescript
import { createWeapons, IWeapon, WeaponCtx, BOUND } from "./weapons.js";
```

**`src/main.ts` line 247:**

Remove this line entirely:
```typescript
const BOUND = 30;
```

### Verification
`npx tsc --noEmit` passes. Player boundary and all weapon boundaries remain at 30.

---

## Phase 12 — VectorDart fires in stale facing direction when player is stationary (MINOR)
**File:** `src/weapons.ts`
**Lines:** 220–240

### Root cause
`onFire` uses `player.rotation.y` to determine dart direction. When the player is not moving, `rotation.y` holds the last-moved direction — which may point away from all monsters. In the static gallery demo, the player frequently stops to observe.

### Fix
Aim toward the nearest monster when one exists; fall back to `player.rotation.y` only when the monster list is empty.

### Exact code to replace in `src/weapons.ts`

**OLD `onFire` body (lines 220–240):**
```typescript
  onFire(ctx: WeaponCtx) {
    const { scene, player } = ctx;
    const ry = player.rotation.y;
    const fwd = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));
    const spawnPos = player.position.clone().add(new THREE.Vector3(0, 1.2, 0));

    const mesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.12, 0.35, 4),
      bMat(0xffee00, 0xffaa00, 5)
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.copy(spawnPos);
    scene.add(mesh);

    this.darts.push({
      mesh,
      vel: fwd.clone().multiplyScalar(28),
      age: 0,
      alive: true,
    });
  }
```

**NEW:**
```typescript
  onFire(ctx: WeaponCtx) {
    const { scene, player, monsters } = ctx;
    const ry = player.rotation.y;
    const fwdFallback = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));

    // Aim toward nearest monster; fall back to facing direction
    const nearest = nearestMonster(player, monsters);
    let dir = fwdFallback;
    if (nearest) {
      const toTarget = nearest.position.clone().sub(player.position);
      toTarget.y = 0;
      if (toTarget.lengthSq() > 0.0001) dir = toTarget.normalize();
    }

    const spawnPos = player.position.clone().add(new THREE.Vector3(0, 1.2, 0));

    const mesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.12, 0.35, 4),
      bMat(0xffee00, 0xffaa00, 5)
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.copy(spawnPos);
    scene.add(mesh);

    this.darts.push({
      mesh,
      vel: dir.clone().multiplyScalar(28),
      age: 0,
      alive: true,
    });
  }
```

### Verification
Stand still facing sideways. Fire VectorDart. The yellow dart should fly toward the nearest monster, not in the direction the player last walked.

---

## Phase 13 — NovaArc fires horizontal scatter instead of straight up (MINOR — intentional deviation, no code change)
**File:** `src/weapons.ts`
**Lines:** 837–844

### Status: No fix required

The weapons-alignment plan (commit f1ba7c8, `docs/plans/weapons-alignment.md`) explicitly states:

> *"Velocity: `new THREE.Vector3((Math.random()-0.5)*3, 6, (Math.random()-0.5)*3)` — random horizontal scatter so arc can reach nearby monsters in the static gallery, matching the VS 'zones of denial' intent"*

GAME_DESIGN.md describes VS Axe firing "straight up", but that behaviour only makes sense in VS's moving-enemy context. In Blob World's static gallery, a purely vertical arc would never reach any monster. The scatter is a deliberate adaptation. **Document the deviation in a code comment and close the issue.**

### Change: add comment to `src/weapons.ts` line 839

OLD:
```typescript
    // Random horizontal scatter so arc can reach different monsters each fire
    const vel = new THREE.Vector3(
```

NEW:
```typescript
    // Horizontal scatter (intentional Blob World adaptation — VS Axe fires straight up,
    // but that never reaches static monsters; scatter creates "zones of denial" coverage)
    const vel = new THREE.Vector3(
```

---

## Execution order summary

| Phase | Severity | File | Change |
|---|---|---|---|
| 1 | CRITICAL | main.ts | Flash loop: store origMat ref, dispose clone on end |
| 2 | CRITICAL | weapons.ts | PlasmaDropWeapon: CircleGeometry radius 0.1→0.8 |
| 3 | MAJOR | weapons.ts | EchoBoomerang: add hitCooldowns map, 0.5s per enemy |
| 4 | MAJOR | weapons.ts | EchoBoomerang: linear vel cap 18 m/s on return |
| 5 | MAJOR | weapons.ts | OrbitalCore: clamp monster pos to BOUND after knockback |
| 6 | MAJOR | weapons.ts | VectorDart: add BOUND boundary despawn check |
| 7 | MAJOR | weapons.ts | KineticFragment: add hitCooldowns map, 0.3s per enemy |
| 8 | MINOR | weapons.ts | Rename `_ctx`→`ctx` in PhotonSlash, `_dt`→`dt` in LumenAura |
| 9 | MINOR | main.ts | Camera lerp: 0.12 → `1-exp(-8*dt)` |
| 10 | MINOR | main.ts | Monster rotation: `Math.min(1,6*dt)` → `1-exp(-6*dt)` |
| 11 | MINOR | weapons.ts + main.ts | Export BOUND from weapons.ts, import in main.ts |
| 12 | MINOR | weapons.ts | VectorDart: aim toward nearest monster |
| 13 | MINOR | weapons.ts | NovaArc: add comment documenting intentional deviation |

Each phase is independent except **Phase 4 must be applied after Phase 3** (both edit the EchoBoomerang return-phase `else` block — applying Phase 3 first gives Phase 4 the correct baseline code to edit).
