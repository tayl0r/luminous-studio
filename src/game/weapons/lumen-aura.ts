import * as THREE from "three";
import { IWeapon, WeaponCtx, flash, disposeMesh, tickCooldowns } from "./shared.js";

export class LumenAura implements IWeapon {
  name = "LUMEN AURA";
  fireCooldown = -1;
  private auraMesh: THREE.Mesh | null = null;
  private enemyCooldowns = new Map<THREE.Group, number>();

  onActivate(ctx: WeaponCtx) {
    this.enemyCooldowns.clear();
    this.auraMesh = new THREE.Mesh(
      new THREE.SphereGeometry(3, 16, 12),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(0x00ff44).multiplyScalar(4),
        transparent: true,
        opacity: 0.12,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ctx.player.add(this.auraMesh);
  }

  onDeactivate(ctx: WeaponCtx) {
    if (this.auraMesh) {
      ctx.player.remove(this.auraMesh);
      disposeMesh(this.auraMesh);
      this.auraMesh = null;
    }
    this.enemyCooldowns.clear();
  }

  onFire(_ctx: WeaponCtx) { /* no-op */ }

  update(ctx: WeaponCtx, dt: number, t: number) {
    if (this.auraMesh) {
      this.auraMesh.scale.setScalar(1 + 0.08 * Math.sin(t * 3));
    }

    tickCooldowns(this.enemyCooldowns, dt);

    // Damage monsters in range not on cooldown
    for (const m of ctx.monsters) {
      if (!this.enemyCooldowns.has(m) &&
          ctx.player.position.distanceTo(m.position) < 3.3) {
        flash(m);
        this.enemyCooldowns.set(m, 1.3);
      }
    }
  }
}
