import * as THREE from "three";
import { IWeapon, WeaponCtx, bMat, flash, disposeMesh } from "./shared.js";

export class SolarSentinel implements IWeapon {
  name = "SOLAR SENTINEL";
  fireCooldown = -1;
  protected orbitAngle = 0;
  protected orbitDir = -1; // CW
  protected startAngle = 0;
  protected color = 0xffcc00;
  protected emissive = 0xffaa00;

  protected octMesh: THREE.Mesh | null = null;
  protected reticleMesh: THREE.Mesh | null = null;
  protected sentinelTimer = 0;
  protected blobs: Array<{ mesh: THREE.Mesh; velY: number; alive: boolean }> = [];

  onActivate(ctx: WeaponCtx) {
    this.orbitAngle = this.startAngle;
    this.sentinelTimer = 0;
    this.blobs = [];

    this.octMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.4),
      bMat(this.color, this.emissive, 5)
    );
    this.reticleMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.5, 0.8, 16),
      new THREE.MeshBasicMaterial({ color: this.color, transparent: true, opacity: 0.5 })
    );
    this.reticleMesh.rotation.x = -Math.PI / 2;

    ctx.scene.add(this.octMesh, this.reticleMesh);
  }

  onDeactivate(ctx: WeaponCtx) {
    if (this.octMesh) {
      ctx.scene.remove(this.octMesh);
      disposeMesh(this.octMesh);
      this.octMesh = null;
    }
    if (this.reticleMesh) {
      ctx.scene.remove(this.reticleMesh);
      disposeMesh(this.reticleMesh);
      this.reticleMesh = null;
    }
    for (const b of this.blobs) {
      ctx.scene.remove(b.mesh);
      disposeMesh(b.mesh);
    }
    this.blobs = [];
  }

  onFire(_ctx: WeaponCtx) { /* no-op */ }

  update(ctx: WeaponCtx, dt: number, _t: number) {
    if (!this.octMesh || !this.reticleMesh) return;
    const { scene, player, monsters } = ctx;

    this.orbitAngle += this.orbitDir * 1.8 * dt;
    const ox = player.position.x + Math.cos(this.orbitAngle) * 3;
    const oz = player.position.z + Math.sin(this.orbitAngle) * 3;

    this.octMesh.position.set(ox, 2, oz);
    this.reticleMesh.position.set(ox, 0.03, oz);

    this.sentinelTimer += dt;
    if (this.sentinelTimer >= 1) {
      this.sentinelTimer = 0;
      // 4 blobs per set at level 1
      for (let i = 0; i < 4; i++) {
        const blobMesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.18, 6, 6),
          bMat(this.color, this.emissive, 4)
        );
        blobMesh.position.set(ox, 2, oz);
        scene.add(blobMesh);
        this.blobs.push({ mesh: blobMesh, velY: -8, alive: true });
      }
    }

    // Update blobs
    for (const b of this.blobs) {
      if (!b.alive) continue;
      b.mesh.position.y += b.velY * dt;
      if (b.mesh.position.y <= 0) {
        for (const m of monsters) {
          const d2 = new THREE.Vector2(b.mesh.position.x - m.position.x, b.mesh.position.z - m.position.z).length();
          if (d2 < 1.2) flash(m);
        }
        scene.remove(b.mesh);
        disposeMesh(b.mesh);
        b.alive = false;
      }
    }
    this.blobs = this.blobs.filter(b => b.alive);
  }
}
