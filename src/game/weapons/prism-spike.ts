import * as THREE from "three";
import { IWeapon, WeaponCtx, BOUND, bMat, flash, disposeMesh, tickCooldowns } from "./shared.js";

export class PrismSpike implements IWeapon {
  name = "PRISM SPIKE";
  fireCooldown = 3.0;
  private spikes: Array<{
    mesh: THREE.Mesh;
    vel: THREE.Vector3;
    age: number;
    alive: boolean;
    hitCooldowns: Map<THREE.Group, number>;
  }> = [];

  onActivate(_ctx: WeaponCtx) { this.spikes = []; }
  onDeactivate(ctx: WeaponCtx) {
    for (const s of this.spikes) {
      ctx.scene.remove(s.mesh);
      disposeMesh(s.mesh);
    }
    this.spikes = [];
  }

  onFire(ctx: WeaponCtx) {
    const { scene, player } = ctx;
    const theta = Math.random() * Math.PI * 2;
    const vel = new THREE.Vector3(Math.cos(theta), 0, Math.sin(theta)).multiplyScalar(16);

    const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), bMat(0xff00aa, 0xcc0088, 5));
    mesh.scale.set(1, 1.6, 1);
    mesh.position.copy(player.position).add(new THREE.Vector3(0, 1.2, 0));

    scene.add(mesh);
    this.spikes.push({ mesh, vel, age: 0, alive: true, hitCooldowns: new Map() });
  }

  update(ctx: WeaponCtx, dt: number, _t: number) {
    const { scene, monsters } = ctx;

    for (const s of this.spikes) {
      if (!s.alive) continue;
      s.age += dt;
      s.mesh.rotation.y += 3 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);

      tickCooldowns(s.hitCooldowns, dt);

      const pos = s.mesh.position;
      let bounced = false;
      if (pos.x > BOUND - 1) { s.vel.x = -Math.abs(s.vel.x); pos.x = BOUND - 1; bounced = true; }
      if (pos.x < -(BOUND - 1)) { s.vel.x = Math.abs(s.vel.x); pos.x = -(BOUND - 1); bounced = true; }
      if (pos.z > BOUND - 1) { s.vel.z = -Math.abs(s.vel.z); pos.z = BOUND - 1; bounced = true; }
      if (pos.z < -(BOUND - 1)) { s.vel.z = Math.abs(s.vel.z); pos.z = -(BOUND - 1); bounced = true; }

      // Bounce clears all hit cooldowns so monsters can be hit again immediately
      if (bounced) s.hitCooldowns.clear();

      for (const m of monsters) {
        if (pos.distanceTo(m.position) < 1.5 && !s.hitCooldowns.has(m)) {
          flash(m);
          s.hitCooldowns.set(m, 0.5);
        }
      }

      // 2.25s lifetime, unlimited bounces
      if (s.age > 2.25) {
        s.alive = false;
        scene.remove(s.mesh);
        disposeMesh(s.mesh);
      }
    }

    this.spikes = this.spikes.filter(s => s.alive);
  }
}
