# Weapons Alignment — Implementation Notes

Implemented 2026-02-26. All changes align `src/weapons.ts` with GAME_DESIGN.md.

## Summary of changes

### Interface
- `IWeapon` gains `fireCooldown: number` (-1 = always-on, >0 = auto-fire interval)

### Auto-fire (main.ts)
- `weaponFireTimer` resets to 0 on `setActiveWeapon()` → fires immediately on switch
- `animate()` decrements timer and calls `onFire()` when ≤ 0 for weapons with `fireCooldown > 0`
- Spacebar still works as manual-fire fallback

### Per-weapon fireCooldown values
| Weapon | fireCooldown |
|---|---|
| PhotonSlash | 1.35 |
| HomingSpark | 1.2 |
| VectorDart | 1.0 |
| OrbitalCore | -1 |
| LumenAura | -1 |
| StaticStrike | 4.5 |
| PrismSpike | 3.0 |
| PlasmaDropWeapon | 4.5 |
| EchoBoomerang | 2.0 |
| NovaArc | 4.0 |
| KineticFragment | 3.0 |
| SolarSentinel | -1 |
| LunarSentinel | -1 |

### Key mechanic changes
1. **PhotonSlash** — hit-scan moved to `onFire()`; update loop handles visual strobe only
2. **HomingSpark** — despawns at BOUND boundary (added check)
3. **VectorDart** — 1 dart (was 5); removed delay/stagger
4. **OrbitalCore** — 1 sphere (was 3); 3s on/3s off cycle; per-enemy 1.7s hitCooldowns Map
5. **LumenAura** — per-enemy 1.3s cooldown in update(); `onFire()` is no-op
6. **StaticStrike** — 2 bolts per volley (was 1); `cylinderDisposed` flag prevents double-dispose
7. **PrismSpike** — no bounces counter; 2.25s lifetime; per-spike hitCooldowns (0.5s); bounce clears hitCooldowns
8. **PlasmaDropWeapon** — 1 drop at nearest enemy (was 4 random); 2.0s active + 0.5s fade; per-pool hitCooldowns (0.5s)
9. **EchoBoomerang** — return phase passes through player; despawns at BOUND (not on player contact)
10. **NovaArc** — random horizontal scatter velocity; pierce 3 enemies
11. **KineticFragment** — 75% speed (10.5), 2.0s lifetime, 120% collision radius (1.56)
12. **SolarSentinel** — 4 blobs per second (was 2)
13. **LunarSentinel** — inherits all SolarSentinel fixes

### Disposal
All `scene.remove()` sites call `disposeMesh()` (geometry + material) to prevent GPU leaks.
