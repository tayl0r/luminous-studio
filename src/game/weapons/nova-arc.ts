import * as THREE from "three";
import { IWeapon, WeaponCtx, bMat, flash, disposeMesh } from "./shared.js";

export class NovaArc implements IWeapon {
  name = "NOVA ARC";
  fireCooldown = 4.0;
  private arcs: Array<{
    mesh: THREE.Mesh;
    vel: THREE.Vector3;
    age: number;
    alive: boolean;
    pierceCount: number;
    hitMonsters: Set<THREE.Group>;
  }> = [];

  onActivate(_ctx: WeaponCtx) { this.arcs = []; }
  onDeactivate(ctx: WeaponCtx) {
    for (const a of this.arcs) {
      ctx.scene.remove(a.mesh);
      disposeMesh(a.mesh);
    }
    this.arcs = [];
  }

  onFire(ctx: WeaponCtx) {
    const { scene, player } = ctx;
    // Horizontal scatter (intentional Blob World adaptation — VS Axe fires straight up,
    // but that never reaches static monsters; scatter creates "zones of denial" coverage)
    const vel = new THREE.Vector3(
      (Math.random() - 0.5) * 3,
      6,
      (Math.random() - 0.5) * 3
    );

    const mesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.55, 0.12, 6, 8, Math.PI * 0.75),
      bMat(0xff8800, 0xff5500, 5)
    );
    mesh.position.copy(player.position).add(new THREE.Vector3(0, 1.5, 0));
    scene.add(mesh);
    this.arcs.push({ mesh, vel, age: 0, alive: true, pierceCount: 0, hitMonsters: new Set() });
  }

  update(ctx: WeaponCtx, dt: number, _t: number) {
    const { scene, monsters } = ctx;

    for (const a of this.arcs) {
      if (!a.alive) continue;
      a.age += dt;
      a.vel.y -= 9 * dt;
      a.mesh.position.addScaledVector(a.vel, dt);
      a.mesh.rotation.x += 5 * dt;
      a.mesh.rotation.y += 3 * dt;
      a.mesh.rotation.z += 7 * dt;

      for (const m of monsters) {
        if (!a.hitMonsters.has(m) && a.mesh.position.distanceTo(m.position) < 1.2) {
          flash(m);
          a.hitMonsters.add(m);
          a.pierceCount++;
          if (a.pierceCount >= 3) {
            a.alive = false;
            scene.remove(a.mesh);
            disposeMesh(a.mesh);
            break;
          }
        }
      }

      if (a.alive && (a.mesh.position.y < 0 || a.age > 4)) {
        a.alive = false;
        scene.remove(a.mesh);
        disposeMesh(a.mesh);
      }
    }

    this.arcs = this.arcs.filter(a => a.alive);
  }
}
