import * as THREE from "three";
import { IWeapon, WeaponCtx, BOUND, bMat, flash, disposeMesh, tickCooldowns } from "./shared.js";

export class OrbitalCore implements IWeapon {
  name = "ORBITAL CORE";
  fireCooldown = -1;
  private pivot: THREE.Group | null = null;
  private tmpVec = new THREE.Vector3();
  private cycleTimer = 0;
  private phaseActive = true;
  private hitCooldowns = new Map<THREE.Group, number>();

  onActivate(ctx: WeaponCtx) {
    this.pivot = new THREE.Group();
    this.pivot.position.copy(ctx.player.position);
    this.cycleTimer = 0;
    this.phaseActive = true;
    this.hitCooldowns.clear();

    // 1 sphere at level 1
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 8, 6),
      bMat(0x8800ff, 0x6600cc, 4)
    );
    mesh.position.set(2, 1.5, 0);
    this.pivot.add(mesh);
    // Add to scene (not player) so player rotation doesn't affect orbit direction
    ctx.scene.add(this.pivot);
  }

  onDeactivate(ctx: WeaponCtx) {
    if (this.pivot) {
      ctx.scene.remove(this.pivot);
      this.pivot = null;
    }
    this.hitCooldowns.clear();
  }

  onFire(_ctx: WeaponCtx) { /* no-op */ }

  update(ctx: WeaponCtx, dt: number, _t: number) {
    if (!this.pivot) return;
    const { player, monsters } = ctx;

    // Follow player in world space (no rotation inheritance)
    this.pivot.position.copy(player.position);
    this.pivot.rotation.y += 1.8 * dt;

    // 3s on / 3s off cycle
    this.cycleTimer += dt;
    if (this.cycleTimer >= 3) {
      this.phaseActive = !this.phaseActive;
      this.cycleTimer = 0;
      this.pivot.visible = this.phaseActive;
    }

    tickCooldowns(this.hitCooldowns, dt);

    // Only check collisions during active phase
    if (this.phaseActive) {
      const sphere = this.pivot.children[0] as THREE.Mesh;
      sphere.getWorldPosition(this.tmpVec);
      for (const m of monsters) {
        const dist = this.tmpVec.distanceTo(m.position);
        if (dist < 1.8 && !this.hitCooldowns.has(m)) {
          flash(m);
          this.hitCooldowns.set(m, 1.7);
          const dir = m.position.clone().sub(this.tmpVec).normalize();
          m.userData.knockVel = dir.multiplyScalar(7);
        }
      }
    }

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
  }
}
