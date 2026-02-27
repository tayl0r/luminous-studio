import * as THREE from "three";
import { IWeapon, WeaponCtx, flash, disposeMesh } from "./shared.js";

export class StaticStrike implements IWeapon {
  name = "STATIC STRIKE";
  fireCooldown = 4.5;
  private active: Array<{
    cylinder: THREE.Mesh;
    flashMesh: THREE.Mesh;
    age: number;
    tx: number;
    tz: number;
    hitOnce: boolean;
    cylinderDisposed: boolean;
    alive: boolean;
  }> = [];

  onActivate(_ctx: WeaponCtx) { this.active = []; }
  onDeactivate(ctx: WeaponCtx) {
    for (const e of this.active) {
      if (!e.cylinderDisposed) {
        ctx.scene.remove(e.cylinder);
        disposeMesh(e.cylinder);
      }
      ctx.scene.remove(e.flashMesh);
      disposeMesh(e.flashMesh);
    }
    this.active = [];
  }

  private spawnBolt(ctx: WeaponCtx) {
    const { scene, monsters } = ctx;
    if (monsters.length === 0) return;

    const target = monsters[Math.floor(Math.random() * monsters.length)];
    const tx = target.position.x;
    const tz = target.position.z;

    const cylMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 8,
      roughness: 0.4,
      transparent: true,
      opacity: 0,
    });
    const cylinder = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 10, 6), cylMat);
    cylinder.position.set(tx, 5, tz);

    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 1,
    });
    const flashMesh = new THREE.Mesh(new THREE.CircleGeometry(1.2, 16), flashMat);
    flashMesh.rotation.x = -Math.PI / 2;
    flashMesh.position.set(tx, 0.02, tz);
    flashMesh.visible = false;

    scene.add(cylinder, flashMesh);
    this.active.push({ cylinder, flashMesh, age: 0, tx, tz, hitOnce: false, cylinderDisposed: false, alive: true });
  }

  onFire(ctx: WeaponCtx) {
    // 2 bolts per volley
    this.spawnBolt(ctx);
    this.spawnBolt(ctx);
  }

  update(ctx: WeaponCtx, dt: number, _t: number) {
    const { scene, monsters } = ctx;

    for (const e of this.active) {
      e.age += dt;
      const cylMat = e.cylinder.material as THREE.MeshStandardMaterial;
      const flashMat = e.flashMesh.material as THREE.MeshBasicMaterial;

      if (e.age < 0.35) {
        e.cylinder.position.y -= 22 * dt;
        cylMat.opacity = Math.min(1, e.age / 0.1);
      } else {
        if (!e.cylinderDisposed) {
          scene.remove(e.cylinder);
          disposeMesh(e.cylinder);
          e.cylinderDisposed = true;
        }
        e.flashMesh.visible = true;
      }

      if (e.age > 0.35 && e.age < 0.55) {
        flashMat.opacity = 1 - (e.age - 0.35) / 0.2;
        if (!e.hitOnce) {
          const hitPos = new THREE.Vector3(e.tx, 0, e.tz);
          for (const m of monsters) {
            if (m.position.distanceTo(hitPos) < 1.5) flash(m);
          }
          e.hitOnce = true;
        }
      }

      if (e.age > 0.55) {
        scene.remove(e.flashMesh);
        disposeMesh(e.flashMesh);
        e.alive = false;
      }
    }

    this.active = this.active.filter(e => e.alive);
  }
}
