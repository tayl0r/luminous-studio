import * as THREE from "three";
import { IWeapon, WeaponCtx, BOUND, bMat, nearestMonster, flash, disposeMesh } from "./shared.js";

export class VectorDart implements IWeapon {
  name = "VECTOR DART";
  fireCooldown = 1.0;
  private darts: Array<{
    mesh: THREE.Mesh;
    vel: THREE.Vector3;
    age: number;
    alive: boolean;
  }> = [];

  onActivate(_ctx: WeaponCtx) { this.darts = []; }
  onDeactivate(ctx: WeaponCtx) {
    for (const d of this.darts) {
      ctx.scene.remove(d.mesh);
      disposeMesh(d.mesh);
    }
    this.darts = [];
  }

  onFire(ctx: WeaponCtx) {
    const { scene, player, monsters } = ctx;
    const ry = player.rotation.y;

    // Aim toward nearest monster; fall back to facing direction
    const nearest = nearestMonster(player, monsters);
    let dir = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));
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

  update(ctx: WeaponCtx, dt: number, _t: number) {
    const { scene, monsters } = ctx;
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
  }
}
