import * as THREE from "three";

export interface WeaponCtx {
  scene: THREE.Scene;
  player: THREE.Group;
  monsters: THREE.Group[];
}

export interface IWeapon {
  name: string;
  fireCooldown: number; // -1 = always-on (no auto-fire)
  onActivate(ctx: WeaponCtx): void;
  onDeactivate(ctx: WeaponCtx): void;
  onFire(ctx: WeaponCtx): void;
  update(ctx: WeaponCtx, dt: number, t: number): void;
}

export const BOUND = 30;

export function glowMat(color: number, intensity = 5): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).multiplyScalar(intensity),
  });
}

export function nearestMonster(player: THREE.Group, monsters: THREE.Group[]): THREE.Group | null {
  let best: THREE.Group | null = null, bestDist = Infinity;
  for (const m of monsters) {
    const d = player.position.distanceTo(m.position);
    if (d < bestDist) { bestDist = d; best = m; }
  }
  return best;
}

export function flash(m: THREE.Group) { m.userData.flashTimer = 0.15; }

export function disposeMesh(mesh: THREE.Mesh) {
  mesh.geometry.dispose();
  if (Array.isArray(mesh.material)) {
    for (const mat of mesh.material) mat.dispose();
  } else {
    (mesh.material as THREE.Material).dispose();
  }
}

export function tickCooldowns(map: Map<THREE.Group, number>, dt: number) {
  for (const [m, t] of map) {
    const next = t - dt;
    if (next <= 0) map.delete(m);
    else map.set(m, next);
  }
}
