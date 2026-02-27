import * as THREE from "three";
import { IWeapon, WeaponCtx, BOUND, bMat, flash, disposeMesh, tickCooldowns } from "./shared.js";

export class KineticFragment implements IWeapon {
  name = "KINETIC FRAGMENT";
  fireCooldown = 3.0;
  private frags: Array<{
    mesh: THREE.Mesh;
    vel: THREE.Vector3;
    age: number;
    alive: boolean;
    hitCooldowns: Map<THREE.Group, number>;
  }> = [];

  onActivate(_ctx: WeaponCtx) { this.frags = []; }
  onDeactivate(ctx: WeaponCtx) {
    for (const f of this.frags) {
      ctx.scene.remove(f.mesh);
      disposeMesh(f.mesh);
    }
    this.frags = [];
  }

  onFire(ctx: WeaponCtx) {
    const { scene, player } = ctx;
    const theta = Math.random() * Math.PI * 2;
    const vel = new THREE.Vector3(Math.cos(theta), 0, Math.sin(theta)).multiplyScalar(10.5); // 75% speed

    const mesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.1, 0.45, 4, 8),
      bMat(0xffffff, 0xaaaaff, 4)
    );
    mesh.position.copy(player.position).add(new THREE.Vector3(0, 1, 0));
    scene.add(mesh);
    this.frags.push({ mesh, vel, age: 0, alive: true, hitCooldowns: new Map() });
  }

  update(ctx: WeaponCtx, dt: number, _t: number) {
    const { scene, monsters } = ctx;

    for (const f of this.frags) {
      if (!f.alive) continue;
      f.age += dt;
      f.mesh.position.addScaledVector(f.vel, dt);

      const pos = f.mesh.position;

      // Monster collision — reflect (120% collision radius), per-enemy 0.3s cooldown
      tickCooldowns(f.hitCooldowns, dt);
      for (const m of monsters) {
        if (pos.distanceTo(m.position) < 1.56 && !f.hitCooldowns.has(m)) {
          const normal = pos.clone().sub(m.position).normalize();
          f.vel.reflect(normal);
          flash(m);
          f.hitCooldowns.set(m, 0.3);
        }
      }

      // Boundary reflect
      if (pos.x > BOUND - 1) { f.vel.x = -Math.abs(f.vel.x); pos.x = BOUND - 1; }
      if (pos.x < -(BOUND - 1)) { f.vel.x = Math.abs(f.vel.x); pos.x = -(BOUND - 1); }
      if (pos.z > BOUND - 1) { f.vel.z = -Math.abs(f.vel.z); pos.z = BOUND - 1; }
      if (pos.z < -(BOUND - 1)) { f.vel.z = Math.abs(f.vel.z); pos.z = -(BOUND - 1); }

      // 2.0s lifetime
      if (f.age > 2.0) {
        f.alive = false;
        scene.remove(f.mesh);
        disposeMesh(f.mesh);
      }
    }

    this.frags = this.frags.filter(f => f.alive);
  }
}
