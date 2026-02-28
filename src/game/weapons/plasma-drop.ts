import * as THREE from "three";
import { IWeapon, WeaponCtx, glowMat, nearestMonster, flash, disposeMesh, tickCooldowns } from "./shared.js";

export class PlasmaDropWeapon implements IWeapon {
  name = "PLASMA DROP";
  fireCooldown = 4.5;
  private drops: Array<{ mesh: THREE.Mesh; velY: number; age: number; alive: boolean }> = [];
  private pools: Array<{
    mesh: THREE.Mesh;
    age: number;
    alive: boolean;
    hitCooldowns: Map<THREE.Group, number>;
  }> = [];

  onActivate(_ctx: WeaponCtx) { this.drops = []; this.pools = []; }
  onDeactivate(ctx: WeaponCtx) {
    for (const d of this.drops) {
      ctx.scene.remove(d.mesh);
      disposeMesh(d.mesh);
    }
    for (const p of this.pools) {
      ctx.scene.remove(p.mesh);
      disposeMesh(p.mesh);
    }
    this.drops = [];
    this.pools = [];
  }

  onFire(ctx: WeaponCtx) {
    const { scene, player, monsters } = ctx;
    const nearest = nearestMonster(player, monsters);
    const targetX = nearest ? nearest.position.x : player.position.x;
    const targetZ = nearest ? nearest.position.z : player.position.z - 2;

    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 8, 6),
      glowMat(0x0088ff, 5)
    );
    mesh.position.set(targetX, 5, targetZ);
    scene.add(mesh);
    this.drops.push({ mesh, velY: -9, age: 0, alive: true });
  }

  update(ctx: WeaponCtx, dt: number, _t: number) {
    const { scene, monsters } = ctx;

    // Update drops
    for (const d of this.drops) {
      if (!d.alive) continue;
      d.age += dt;
      d.mesh.position.y += d.velY * dt;

      if (d.mesh.position.y <= 0) {
        const px = d.mesh.position.x;
        const pz = d.mesh.position.z;
        scene.remove(d.mesh);
        disposeMesh(d.mesh);
        d.alive = false;

        const poolMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(0x00aaff).multiplyScalar(5),
          transparent: true,
          opacity: 0.6,
        });
        const pool = new THREE.Mesh(new THREE.CircleGeometry(0.8, 16), poolMat);
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(px, 0.02, pz);
        scene.add(pool);
        this.pools.push({ mesh: pool, age: 0, alive: true, hitCooldowns: new Map() });
      }
    }
    this.drops = this.drops.filter(d => d.alive);

    // Update pools
    for (const p of this.pools) {
      if (!p.alive) continue;
      p.age += dt;
      const poolMat = p.mesh.material as THREE.MeshBasicMaterial;

      tickCooldowns(p.hitCooldowns, dt);

      if (p.age < 2.0) {
        // Active damage phase
        const s = Math.min(p.age * 3, 1.5);
        p.mesh.scale.setScalar(s);
        for (const m of monsters) {
          const pd = new THREE.Vector2(p.mesh.position.x - m.position.x, p.mesh.position.z - m.position.z).length();
          if (pd < s * 0.8 && !p.hitCooldowns.has(m)) {
            flash(m);
            p.hitCooldowns.set(m, 0.5);
          }
        }
      } else if (p.age < 2.5) {
        // 0.5s fade
        poolMat.opacity = 0.6 * (1 - (p.age - 2.0) / 0.5);
      } else {
        scene.remove(p.mesh);
        disposeMesh(p.mesh);
        p.alive = false;
      }
    }
    this.pools = this.pools.filter(p => p.alive);
  }
}
