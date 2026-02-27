import * as THREE from "three";
import { IWeapon, WeaponCtx, BOUND, bMat, nearestMonster, flash, disposeMesh, tickCooldowns } from "./shared.js";

export class EchoBoomerang implements IWeapon {
  name = "ECHO BOOMERANG";
  fireCooldown = 2.0;
  private boomerangs: Array<{
    group: THREE.Group;
    vel: THREE.Vector3;
    initDir: THREE.Vector3;
    phase: 'out' | 'return';
    age: number;
    alive: boolean;
    hitCooldowns: Map<THREE.Group, number>;
  }> = [];

  onActivate(_ctx: WeaponCtx) { this.boomerangs = []; }
  onDeactivate(ctx: WeaponCtx) {
    for (const b of this.boomerangs) {
      ctx.scene.remove(b.group);
      b.group.traverse(c => { if (c instanceof THREE.Mesh) disposeMesh(c); });
    }
    this.boomerangs = [];
  }

  onFire(ctx: WeaponCtx) {
    const { scene, player, monsters } = ctx;
    const target = nearestMonster(player, monsters);
    const ry = player.rotation.y;
    let dir = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));
    if (target) {
      const toTarget = target.position.clone().sub(player.position);
      if (toTarget.length() > 0.01) dir = toTarget.normalize();
    }

    const vel = dir.clone().multiplyScalar(11);
    const group = new THREE.Group();

    const mat = bMat(0x00ffcc, 0x00aa88, 5);
    const armH = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.12, 0.12), mat.clone());
    const armV = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.12, 0.12), mat.clone());
    armV.rotation.z = Math.PI / 2;
    group.add(armH, armV);
    group.position.copy(player.position).add(new THREE.Vector3(0, 1.2, 0));
    scene.add(group);

    this.boomerangs.push({
      group,
      vel,
      initDir: dir.clone(),
      phase: 'out',
      age: 0,
      alive: true,
      hitCooldowns: new Map(),
    });
  }

  update(ctx: WeaponCtx, dt: number, _t: number) {
    const { scene, monsters } = ctx;

    for (const b of this.boomerangs) {
      if (!b.alive) continue;
      b.age += dt;
      b.group.rotation.z += 4 * dt;

      tickCooldowns(b.hitCooldowns, dt);

      if (b.phase === 'out') {
        b.vel.multiplyScalar(Math.max(0, 1 - 2.5 * dt));
        for (const m of monsters) {
          if (b.group.position.distanceTo(m.position) < 1.2 && !b.hitCooldowns.has(m)) {
            flash(m);
            b.hitCooldowns.set(m, 0.5);
          }
        }
        if (b.vel.length() < 0.5) {
          b.phase = 'return';
          b.vel = b.initDir.clone().negate().multiplyScalar(11);
        }
      } else {
        // Linear acceleration on return, capped at 18 m/s to prevent tunneling
        const newSpeed = Math.min(b.vel.length() + 25 * dt, 18);
        b.vel.setLength(newSpeed);
        for (const m of monsters) {
          if (b.group.position.distanceTo(m.position) < 1.2 && !b.hitCooldowns.has(m)) {
            flash(m);
            b.hitCooldowns.set(m, 0.5);
          }
        }
        // Pass through player and exit — despawn at boundary
        const pos = b.group.position;
        if (Math.abs(pos.x) > BOUND || Math.abs(pos.z) > BOUND) {
          b.alive = false;
          scene.remove(b.group);
          b.group.traverse(c => { if (c instanceof THREE.Mesh) disposeMesh(c); });
          continue;
        }
      }

      b.group.position.addScaledVector(b.vel, dt);

      if (b.age > 5) {
        b.alive = false;
        scene.remove(b.group);
        b.group.traverse(c => { if (c instanceof THREE.Mesh) disposeMesh(c); });
      }
    }

    this.boomerangs = this.boomerangs.filter(b => b.alive);
  }
}
