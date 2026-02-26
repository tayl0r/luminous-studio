# BLOB WORLD — Game Design Reference

## Weapons

| # | Original (Vampire Survivors) | Blob World Name | Visual | Behaviour |
|---|---|---|---|---|
| 1 | Whip | Photon Slash | Flickering neon-cyan ribbons. | Two horizontal planes flicker into existence. One flashes front-left, then a 0.1s delay, then one flashes front-right. They do not move; they "strobe" and damage anything in their volume before vanishing. |
| 2 | Magic Wand | Homing Spark | Small, intense white-blue sphere. | Spawns at player center. Instantly calculates lookAt(nearestMonster) and translates forward on the local Z-axis with high velocity. Despawns on first collision. |
| 3 | Knife | Vector Dart | Sharp yellow glowing wedges. | Fires a rapid stream of 3–5 wedges in a straight line toward the player's current movement vector. Parallel trajectories with high speed and short lifetime. |
| 4 | King Bible | Orbital Core | Three glowing violet spheres. | Spheres are parented to a central pivot that rotates on the Y-axis. They maintain a fixed orbital radius, acting as a rotating shield that knocks back any monster they touch. |
| 5 | Garlic | Lumen Aura | Pulsing green translucent dome. | A static semi-transparent sphere centered on the player. The radius oscillates (breathes) slightly. Deals tick-damage to any monster overlapping the sphere's boundary. |
| 6 | Lightning Ring | Static Strike | Vertical pillar of jagged white light. | A vertical cylinder "drops" from the sky to the ground at a random monster's coordinates. Upon impact, the floor grid at that position flashes white for 0.2s. |
| 7 | Runetracer | Prism Spike | Glowing magenta diamond. | Launched in a random direction; pierces all enemies. On hitting a defined scene boundary, it reflects its velocity vector to "bounce" and continue its path. |
| 8 | Santa Water | Plasma Drop | Blue droplets and floor pools. | Phase 1: Small spheres fall vertically. Phase 2: On hitting Y=0, they swap to flat circular planes that expand and linger on the ground for 3 seconds. |
| 9 | Cross | Echo Boomerang | Glowing teal "X" shape. | Thrown toward the nearest enemy. Its velocity decreases until it stops, then it accelerates in the opposite direction, flying back past the player while rotating on its center. |
| 10 | Axe | Nova Arc | Glowing orange crescent. | Launched with an upward arc. It tumbles (rotates rapidly on all axes) while moving forward, eventually falling downward due to simulated gravity. |
| 11 | Bone | Kinetic Fragment | Glowing white capsule. | Thrown in a random direction. Does not pierce; instead, it reflects its velocity instantly upon hitting any monster or boundary, "pinballing" around for 3 seconds. |
| 12 | Peachone | Solar Sentinel | Hovering gold octahedron. | Orbits the player clockwise at Y=2. It projects a circular reticle on the floor that orbits independently; every 1s, it fires light-blobs down into that floor zone. |
| 13 | Ebony Wings | Lunar Sentinel | Hovering indigo octahedron. | Orbits the player counter-clockwise at Y=2. Mirrors the Solar Sentinel logic but its firing pattern and position are 180° offset. |

---

## Weapon Reference — Vampire Survivors Level 1 Mechanics

The following sections document the **exact level 1 behavior** of each source weapon in Vampire Survivors, gathered from the VS wiki. Use these as the ground truth for implementing Blob World equivalents as faithfully as possible.

---

### 1. Photon Slash (VS: Whip)

**Level 1 Stats:**
- Damage: 10
- Cooldown: 1.35 seconds
- Amount: 1
- Pierce: Full AoE — hits all enemies in the swept area simultaneously
- Area: 100% (governs width/thickness of the slash band)
- Knockback: 1
- Speed: **Ignored** (has no effect)
- Duration: **Ignored** (has no effect)

**Direction & targeting:**
Fires in the direction the player is currently facing (last movement direction). No homing, no aim assist. At Amount = 1 (level 1), fires in **one direction only** — front. The "two-direction" behavior where it alternates left/right only appears at Amount > 1.

**Pierce:**
Full AoE pierce — hits every enemy caught in the horizontal sweep zone simultaneously. Not blocked by walls.

**Projectile motion:**
None. The slash is **instantaneous** — a hit-scan or single-frame AoE. There is no traveling projectile. The 1.35s cooldown is the only timing element.

**Bounces:** No.

**Area:**
The slash covers a broad horizontal band in front of the player. The Area stat affects the width/thickness of the band. No exact unit measurements published.

**Blob World notes:**
- The "two-slash" visual (front-left then front-right with 0.1s delay) is our own embellishment. In VS it's truly one direction.
- The instantaneous hit-scan nature means we should damage monsters the moment the visual appears, not when a projectile reaches them.
- Ignoring Speed and Duration is accurate — no passive speed/duration items should affect this weapon.

---

### 2. Homing Spark (VS: Magic Wand)

**Level 1 Stats:**
- Damage: 10
- Cooldown: 1.2 seconds
- Amount: 1 (one projectile per volley at level 1)
- Pierce: 1 — hits exactly one enemy then dissipates
- Speed: 100% base
- Area: 100% base
- Knockback: 1
- Projectile Interval: 0.1s between projectiles (irrelevant at Amount 1)
- Pool Limit: 60 on-screen projectiles
- Duration: **Ignored**

**Targeting:**
Aims at the **nearest enemy at the moment of firing**. This is **NOT true homing** — the projectile does not curve or track. It fires in a straight line toward wherever the nearest enemy was at the instant the shot was fired. If the enemy moves after the shot is fired, the projectile does not adjust.

**Projectile motion:**
Straight-line travel at 100% base speed. No arc. No bounce. Disappears on hitting a wall.

**Pierce:**
Pierce = 1. Hits exactly one enemy and dissipates. Cannot pass through multiple enemies.

**Bounces:** No.

**Blob World notes:**
- Our "lookAt(nearestMonster) then translate forward" is the correct implementation.
- Single enemy despawn on first collision is correct.
- Magic Wand fires at nearest target at shoot-time; do NOT add any mid-flight steering.
- Duration is correctly ignored.

---

### 3. Vector Dart (VS: Knife)

**Level 1 Stats:**
- Damage: 6.5
- Cooldown: 1.0 second
- Amount: 1 (one knife per volley at level 1)
- Pierce: 1 — hits one enemy then disappears
- Speed: 100% base (fast — visually faster than Magic Wand)
- Area: 100% base
- Knockback: 0.5 (half-normal)
- Critical Multiplier: 3x
- Projectile Interval: 0.1s (irrelevant at Amount 1)
- Pool Limit: 70
- Duration: **Ignored**

**Direction & targeting:**
Fires in the direction the player is **currently facing** (last movement direction). **No targeting** — it does not aim at enemies. If the player is not moving, it fires in the last movement direction. With 8-directional input it fires along one of the 8 cardinal/ordinal directions.

**Pierce:**
Pierce = 1. Each knife hits one enemy and disappears. Cannot pass through multiple enemies.

**Projectile motion:**
Straight-line travel. Fast speed. Blocked by walls.

**Bounces:** No.

**Blob World notes:**
- Our current design fires "toward the player's current movement vector" — this is correct VS behavior.
- "3–5 wedges" in our visual description is artistic license; VS fires exactly 1 at level 1. The parallel-trajectory multi-shot only happens at Amount > 1.
- Consider whether our damage value should be lower (knife is the weakest per-hit of the set at 6.5 vs 10 for most others).

---

### 4. Orbital Core (VS: King Bible)

**Level 1 Stats:**
- Damage: 10 per hit (once per 1.7s per bible per enemy)
- Cooldown: 3.0s inactive gap after 3.0s active phase (full cycle = 6.0s)
- Duration: 3.0 seconds active orbiting phase
- Amount: 1 (one bible orbiting at level 1)
- Pierce: Full AoE — damages all enemies it physically overlaps
- Area: 100% (governs orbital radius and bible visual size)
- Speed: 100% (governs rotation speed)
- Knockback: 1
- Hitbox Delay: **1.7 seconds** per enemy per bible — the same enemy cannot be hit more than once per 1.7s by the same bible

**Orbital mechanics:**
The bible orbits the player in a circular path. Orbital radius is set by Area (100% base). Speed (100%) governs rotation speed — at base speed it makes roughly 1–2 full orbits in its 3-second active window. The orbit is in a horizontal plane around the player.

**Active / cooldown cycle:**
- Active: 3.0 seconds (bible orbits and can damage)
- Inactive: 3.0 seconds (bible disappears, cooldown)
- Full cycle: 6.0 seconds

**Number at level 1:** 1 bible.

**Bounces:** No.

**Blob World notes:**
- Our design has 3 spheres always active — VS has only 1 at level 1, with a 3s active / 3s inactive cycle.
- The 1.7s hitbox delay is important — a single bible overlapping an enemy continuously should only deal damage every 1.7s.
- All stats (Area, Speed, Duration, Amount) affect this weapon — none are ignored.

---

### 5. Lumen Aura (VS: Garlic)

**Level 1 Stats:**
- Damage: 5 per hit
- Per-enemy hit cooldown: 1.3 seconds (each individual enemy has its own 1.3s timer after being hit)
- Area: 100% (governs aura radius)
- Knockback: Accumulative +0.3 per hit (up to enemy max)
- Amount: **Ignored**
- Speed: **Ignored**
- Duration: **Ignored** (aura is permanent / always active)

**Aura type:**
Garlic creates a **permanent always-active aura** around the player. It never turns off. The visual is three rotating concentric circles (rings). The aura does not have a global pulse cooldown.

**Damage mechanism (critical detail):**
- When an enemy first enters the aura (or after their personal cooldown expires), they take 5 damage.
- That enemy then has a **1.3-second personal cooldown** — they cannot be damaged again by this aura for 1.3s, even if they leave and re-enter the radius.
- Effective single-target DPS: 5 / 1.3s ≈ 3.85 DPS.
- Dense hordes are hit more in aggregate (many enemies, each with their own timer).

**Aura radius:**
Governed by Area (100% base). No exact unit radius published. Visually extends a few character-widths around the player. At max level with Area bonuses it fills nearly the entire screen.

**Knockback accumulation:**
Each hit applies +0.3 knockback to the enemy cumulatively. Each hit also reduces enemy freeze resistance by -0.1.

**Bounces:** N/A — no projectile.

**Blob World notes:**
- Our "pulsing dome that breathes" is a good visual interpretation of the always-on aura.
- The per-enemy cooldown model (not a global pulse) is important to implement correctly.
- Amount, Speed, and Duration must be ignored (no passive items should affect those stats for this weapon).
- The aura is the only weapon with no projectile — it is a pure persistent damage zone.

---

### 6. Static Strike (VS: Lightning Ring)

**Level 1 Stats:**
- Damage: 15 per bolt (highest base damage of these weapons)
- Cooldown: 4.5 seconds (longest cooldown of the set)
- Amount: **2** bolts per volley at level 1 (unusual — starts with Amount = 2, not 1)
- Area: 100% (governs radius of each strike's ground impact zone)
- Knockback: 1
- Speed: **Ignored**
- Duration: **Ignored**

**Targeting:**
Strikes **random enemies** on screen. No proximity weighting — any active enemy can be struck. Each of the 2 bolts selects an independent random target. It is theoretically possible for both bolts to hit the same enemy (30 total damage in one volley), but this is probabilistic.

**Strike mechanics:**
The lightning bolt animation descends onto the target's position. Damage is dealt by the **ground impact zone** at that location, not by the bolt's path. The Area stat controls the size of that impact zone — a larger area can hit enemies clustered around the primary target, making this an AoE weapon despite appearing single-target.

**Bounces:** No.

**Per-volley damage:**
- 2 bolts × 15 = 30 total damage per 4.5s (spread across 1–2 targets).
- Effective DPS: ~6.67 (2 × 15 / 4.5s).

**Blob World notes:**
- Our design hits a random monster's coordinates — that's correct.
- The ground-flash effect for 0.2s is our addition; VS has just the lightning bolt visual.
- Starting with 2 bolts per volley (not 1) is accurate to VS level 1.
- Speed and Duration are correctly ignored.
- The slow 4.5s cooldown makes this weapon feel unreliable early on, which is intentional.

---

### 7. Prism Spike (VS: Runetracer)

**Level 1 Stats:**
- Damage: 10 per hit
- Cooldown: 3.0 seconds
- Amount: 1
- Pierce: **Infinite** — passes through all enemies without limit
- Speed: 100% base
- Duration: 2.25 seconds (rune expires after this long)
- Area: 100% (governs rune physical size)
- Knockback: 1
- Hitbox Delay: **0.5 seconds** per enemy per rune — same enemy cannot be hit more than once per 0.5s

**Firing direction:**
**Completely random** — fires in a random direction each cast. Not player-direction-based, not aimed at enemies. Can fire directly away from all enemies.

**Pierce:**
Infinite pierce — passes through every enemy it contacts. There is no pierce limit.

**Bounce behavior:**
Bounces off screen edges and solid obstacles. **Bounces continue for the full 2.25-second duration** — there is no maximum bounce count; it simply bounces until it expires. Reflections are angle-of-incidence.

**Hitbox delay / bounce interaction:**
The 0.5s per-enemy hitbox delay resets for all active delays simultaneously when any one elapses, or when a bounce occurs. This means a rune that just bounced can immediately re-hit enemies it had recently passed through — potentially faster than 0.5s effective rate in packed crowds near walls.

**Bounces:** Yes, unlimited within 2.25s duration.

**Blob World notes:**
- Random direction is correct — our design already fires in a random direction.
- "Reflects its velocity vector" bounce is accurate.
- The infinite pierce + bounce combination makes this powerful in dense crowds.
- 2.25s lifetime is shorter than our current 3s assumption — consider adjusting.
- Hitbox delay of 0.5s (not continuous damage) is important to implement.

---

### 8. Plasma Drop (VS: Santa Water)

**Level 1 Stats:**
- Damage: 10 per tick
- Cooldown: 4.5 seconds
- Amount: 1 bottle per cast
- Duration: 2.0 seconds (how long the ground pool persists)
- Area: 100% (governs puddle hitbox radius)
- Hitbox Delay: 0.5 seconds (same enemy cannot be hit by same puddle more than once per 0.5s)
- Projectile Interval: 0.3s (between bottles when Amount > 1; irrelevant at level 1)
- Knockback: 0
- Speed: **Ignored**
- Pool Limit: 20 simultaneous puddles on screen

**How droplets fall:**
Bottles of holy water fall **vertically from above** (off-screen top) straight down onto the target position. Fixed fall velocity regardless of Speed bonuses. They shatter on impact with the ground, creating a stationary puddle of water and blue flames.

**Targeting:**
At level 1 (Amount = 1), **targets the nearest enemy's position** at time of cast. When Amount reaches 4+, targeting switches to a clockwise rotating ring pattern. At level 1 it always drops on the nearest enemy.

**Pool mechanics:**
Each bottle creates a stationary ground puddle that **persists for 2.0 seconds**. Enemies standing in the puddle take damage governed by the 0.5s hitbox delay. The puddle does not move or track. All active hitbox delay timers reset simultaneously when any one elapses (can cause rapid multi-hits in edge cases).

**Damage tick rate:**
Effectively every 0.5 seconds per puddle per enemy (governed purely by hitbox delay — no separate tick rate).

**Knockback:** 0 — no knockback from puddles.

**Bounces:** No.

**Blob World notes:**
- Our "fall then expand as floor plane" is a good match for the bottle-drop-then-puddle mechanic.
- Targeting nearest enemy is correct for level 1.
- 2.0s pool duration (not 3s as our current description says) — consider aligning.
- No knockback is correct.
- Speed being ignored is correct.

---

### 9. Echo Boomerang (VS: Cross)

**Level 1 Stats:**
- Damage: 5 per hit (both outbound and return trips)
- Cooldown: 2.0 seconds
- Amount: 1
- Pierce: **Full AoE** — hits all enemies it passes through on both trips
- Speed: 100% base (governs outbound travel distance before reversal)
- Area: 100% base
- Knockback: 1
- Pool Limit: 100
- Duration: **Ignored**

**Targeting:**
Automatic — fires at the **nearest enemy** at the moment of cast. Player has no control.

**Movement pattern:**
1. Launches as a spinning projectile toward the nearest enemy.
2. Travels outward in a straight line.
3. After reaching its Speed-determined range, it **reverses direction completely** (180°) — like a boomerang.
4. Returns in the exact opposite direction, continuing until it exits the far side of the screen.

**Boomerang return:**
Speed determines how far the cross travels outward before reversing. At base 100% Speed, the outbound leg is relatively short. The return trip sweeps back through whatever enemies are now in the path.

**Pierce:**
Hits all enemies it passes through on both the outbound and return legs. The same enemy can be hit twice (once going out, once coming back) if still in the path. No wall blocking.

**Does it bounce?**
No wall bouncing. It reverses direction **once** at its turnaround point, then exits the screen on return.

**Blob World notes:**
- Our "velocity decreases to zero then accelerates in opposite direction" is a reasonable visual approximation of the sharp turnaround.
- Fires at nearest enemy, not in a fixed direction — this is important.
- Pierces all enemies on both trips — our design should implement hit detection on the return leg too.
- Duration is correctly ignored.
- Lower damage (5) than most weapons — accurately a lower-damage AoE sweeper.

---

### 10. Nova Arc (VS: Axe)

**Level 1 Stats:**
- Damage: 20 (highest base damage of any weapon in the set)
- Cooldown: 4.0 seconds
- Amount: 1
- Pierce: 3 (hits up to 3 enemies per axe before dissipating)
- Speed: 100% (governs arc height — higher Speed = higher peak = greater horizontal travel)
- Area: 100% × 1.3 multiplier (Area bonuses are amplified 30% beyond normal)
- Knockback: 1
- Critical Multiplier: 2x (requires Slash Arcana; irrelevant at base)
- Projectile Interval: 0.2s
- Pool Limit: 70
- Duration: **Ignored**

**Arc trajectory:**
The axe is thrown **directly upward** from the player position and follows a **parabolic arc**. It does not travel horizontally in a targeted direction — it goes straight up, peaks, then falls back down. Speed controls arc height (higher Speed = higher peak = longer air time = more horizontal distance covered as it falls).

**Direction:**
At Amount = 1 (level 1), the axe launches **straight up** directly overhead. It relies on enemies walking into its falling arc. No targeting.

**Pierce:**
Each axe pierces up to **3 enemies** then disappears. Does not bounce.

**Not targeted:**
The axe fires upward regardless of where enemies are. It is a zone-denial / arc weapon, not an aimed weapon.

**Bounces:** No.

**Blob World notes:**
- Our "upward arc with simulated gravity" is correct — the parabolic trajectory is accurate to VS.
- "Toward nearest enemy" in our current design is NOT accurate to VS — the axe goes straight up, not toward any target.
- Pierce of 3 enemies should be implemented.
- Highest base damage (20) of the set — make sure damage feels impactful.
- Duration is correctly ignored.

---

### 11. Kinetic Fragment (VS: Bone)

**Level 1 Stats:**
- Damage: 5 per hit
- Cooldown: 3.0 seconds
- Amount: 1
- Duration: 2.0 seconds (bone expires after this long)
- Area: **120%** base (unusually large hitbox for a level 1 weapon)
- Speed: **75%** base (slower than most projectiles)
- Knockback: 1
- Pierce: **None** — bounces off enemies rather than passing through them
- Pool Limit: 50
- Projectile Interval: 0s

**Targeting / direction:**
Fires in a **completely random direction** each cast. No player control, no enemy targeting.

**Movement pattern:**
Travels in a straight line at 75% speed. When it contacts an enemy, a wall, or the screen edge, it **bounces** — reflecting off the surface like a billiard ball and continuing in a new straight-line direction. Continues bouncing for the full 2.0-second Duration.

**Bounce mechanics:**
No fixed bounce count limit. Bounces as many times as it can within the 2.0-second Duration window. Elastic reflection — angle of incidence equals angle of reflection off walls. Reverses direction off enemies (billiard stop-and-redirect). Dense enemy groups produce rapid successive bounces.

**Does it pierce?**
**No** — explicitly bounces off enemies rather than piercing through them. This distinguishes it from Runetracer (which has infinite pierce). Each enemy contact redirects the fragment.

**Blob World notes:**
- Our "pinballing around for 3 seconds" is close — VS uses 2.0s duration, not 3s. Consider aligning.
- "Does not pierce; reflects" is accurately captured in our design.
- 120% base Area (larger hitbox) and 75% Speed (slower) are distinctive — implement these characteristics.
- Random direction is correct.
- Same damage tier as Cross (5), both lower-damage weapons.

---

### 12. Solar Sentinel (VS: Peachone)

**Level 1 Stats:**
- Damage: 10 per projectile
- Cooldown: 1.0 second
- Amount: 4 (projectiles per set)
- Duration: 4.0 seconds
- Speed: 80% (bird orbit speed; slower than player)
- Area: 100% base
- Knockback: 2 (highest knockback of the set)
- Pierce: Full AoE — infinite pierce, hits all enemies projectiles contact
- Projectile Interval: 0.025s (between projectiles within one set)
- Pool Limit: 60

**How it orbits:**
A bird entity orbits the player **clockwise** continuously at a fixed radius. It moves at 80% Speed, maintaining a relative position around the player (not lagging behind in world space — it orbits at reduced angular velocity).

**Bomb zone:**
A visible circular reticle/zone precedes the bird in the clockwise direction. This is the **targeting zone** — it orbits slightly ahead of the bird.

**What it fires:**
Every 1.0s cooldown, the zone activates and fires approximately **4 sets of 4 projectiles** (16 total per activation) downward from the zone's current position. Projectiles within each set fire at 0.025s intervals (all 4 within ~0.075s). Total: 16 projectiles per second at level 1.

**Projectile behavior:**
Fired **downward** from the zone position (bombing run style). Infinite pierce — hits all enemies in the zone's ground footprint. No tracking after release — fires at the fixed ground position of the zone at the instant of activation.

**Knockback:** 2 — highest knockback in the set.

**Blob World notes:**
- Our design orbits at Y=2 and fires "light-blobs down into that floor zone every 1s" — this matches the VS mechanic closely.
- "Clockwise at Y=2" orbit direction is correct.
- Infinite pierce on projectiles is correct.
- Amount = 4 projectiles per set is important — we currently imply a single blob drop per second, but VS fires 4 per activation set.
- The bomb-zone-precedes-bird behavior adds visual interest.

---

### 13. Lunar Sentinel (VS: Ebony Wings)

**Level 1 Stats (identical to Peachone / Solar Sentinel in all numeric values):**
- Damage: 10 per projectile
- Cooldown: 1.0 second
- Amount: 4 (projectiles per set)
- Duration: 4.0 seconds
- Speed: 80%
- Area: 100% base
- Knockback: 2
- Pierce: Full AoE — infinite pierce
- Projectile Interval: 0.025s

**How it differs from Solar Sentinel / Peachone:**
The **only functional difference** at level 1 is orbital direction: Ebony Wings' bomb zone orbits **counterclockwise**, while Peachone orbits clockwise. Every other stat — damage, area, amount, cooldown, speed, interval, knockback, pool limit, pierce — is **identical**.

**Firing sequence:**
Identical to Solar Sentinel: 4 sets of 4 projectiles per cooldown cycle (16 total per second), fired from the counterclockwise-orbiting zone position. Infinite pierce. Targets ground position of zone at fire time. No tracking.

**Evolution:**
Peachone + Ebony Wings combine into **Vandalier**, which bombards two zones simultaneously (one clockwise, one counterclockwise). This requires the player to hold both weapons simultaneously.

**Blob World notes:**
- "Counter-clockwise at Y=2" and "180° offset" from Solar Sentinel is close to correct — in VS they are two independent weapons that can both be active simultaneously, not necessarily 180° apart.
- The "mirrors Solar Sentinel logic" approach is accurate for our prototype.
- Both weapons being numerically identical except for orbit direction is accurate.
- The combined Vandalier evolution is worth noting for future design.

---

## Weapon Implementation Priority Notes

Based on the VS reference data, the following corrections/alignments are most important:

1. **Whip/Photon Slash** — Instantaneous hit-scan (no traveling projectile). 1 direction only at level 1.
2. **Magic Wand/Homing Spark** — NOT truly homing. Aims at nearest enemy at fire-time, then straight line. Despawns on first hit.
3. **Knife/Vector Dart** — Player-direction-based (not aimed at enemies). 1 projectile at level 1.
4. **King Bible/Orbital Core** — 3s active / 3s inactive cycle. 1 orbiting object at level 1. Per-enemy 1.7s hitbox delay.
5. **Garlic/Lumen Aura** — Permanent aura (never turns off). Per-enemy 1.3s damage cooldown, not global pulse.
6. **Lightning Ring/Static Strike** — **2 bolts** at level 1 (starts at Amount 2). Random targets. Ground AoE on impact.
7. **Runetracer/Prism Spike** — Infinite pierce. Unlimited bounces within 2.25s lifetime. Random direction.
8. **Santa Water/Plasma Drop** — Targets nearest enemy. 2.0s pool duration (not 3s). 0.5s hitbox delay. No knockback.
9. **Cross/Echo Boomerang** — Fires at nearest enemy. Straight-line reversal (boomerang), no gradual slowdown. Pierces all on both legs.
10. **Axe/Nova Arc** — Fires **straight up** (not at a target). Pierce 3 enemies. Parabolic arc.
11. **Bone/Kinetic Fragment** — Bounces off enemies (no pierce). 2.0s lifetime (not 3s). 75% speed, 120% area.
12. **Peachone/Solar Sentinel** — 4 projectiles per fire set, fires sets ~every 1s. Infinite pierce.
13. **Ebony Wings/Lunar Sentinel** — Identical to Solar Sentinel except counterclockwise orbit.
