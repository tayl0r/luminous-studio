import * as THREE from "three";
import { IWeapon, WeaponCtx, BOUND, bMat, nearestMonster, flash, disposeMesh } from "./shared.js";

export class HomingSpark implements IWeapon {
  name = "HOMING SPARK";
  fireCooldown = 1.2;
  private sparks: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3; age: number; alive: boolean }> = [];

  onActivate(_ctx: WeaponCtx) { this.sparks = []; }
  onDeactivate(ctx: WeaponCtx) {
    for (const s of this.sparks) {
      ctx.scene.remove(s.mesh);
      disposeMesh(s.mesh);
    }
    this.sparks = [];
  }

  onFire(ctx: WeaponCtx) {
    const { scene, player, monsters } = ctx;
    const spawnPos = player.position.clone().add(new THREE.Vector3(0, 1.5, 0));
    const target = nearestMonster(player, monsters);
    const ry = player.rotation.y;
    let dir = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));
    if (target) {
      const toTarget = target.position.clone().sub(spawnPos);
      if (toTarget.length() > 0.01) dir = toTarget.normalize();
    }
    const vel = dir.multiplyScalar(22);

    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 8, 6),
      bMat(0xaaddff, 0x88ccff, 6)
    );
    mesh.position.copy(spawnPos);
    scene.add(mesh);
    this.sparks.push({ mesh, vel, age: 0, alive: true });
  }

  update(ctx: WeaponCtx, dt: number, _t: number) {
    const { scene, monsters } = ctx;
    for (const s of this.sparks) {
      if (!s.alive) continue;
      s.age += dt;
      s.mesh.position.addScaledVector(s.vel, dt);

      const pos = s.mesh.position;
      if (Math.abs(pos.x) > BOUND || Math.abs(pos.z) > BOUND) {
        s.alive = false;
        scene.remove(s.mesh);
        disposeMesh(s.mesh);
        continue;
      }

      for (const m of monsters) {
        if (s.mesh.position.distanceTo(m.position) < 1.2) {
          flash(m);
          s.alive = false;
          scene.remove(s.mesh);
          disposeMesh(s.mesh);
          break;
        }
      }

      if (s.alive && s.age > 5) {
        s.alive = false;
        scene.remove(s.mesh);
        disposeMesh(s.mesh);
      }
    }
    this.sparks = this.sparks.filter(s => s.alive);
  }
}
