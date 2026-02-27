import * as THREE from "three";
import { IWeapon, WeaponCtx, bMat, flash, disposeMesh } from "./shared.js";

export class PhotonSlash implements IWeapon {
  name = "PHOTON SLASH";
  fireCooldown = 1.35;
  private active: Array<{ meshL: THREE.Mesh; meshR: THREE.Mesh; age: number; alive: boolean }> = [];

  onActivate(_ctx: WeaponCtx) { this.active = []; }
  onDeactivate(ctx: WeaponCtx) {
    for (const e of this.active) {
      ctx.scene.remove(e.meshL, e.meshR);
      disposeMesh(e.meshL);
      disposeMesh(e.meshR);
    }
    this.active = [];
  }

  onFire(ctx: WeaponCtx) {
    const { scene, player, monsters } = ctx;
    const pos = player.position;
    const ry = player.rotation.y;
    const fwd = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));
    const left = fwd.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
    const right = fwd.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2);

    const mat = bMat(0x00ffff, 0x00aadd, 5);

    const meshL = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 0.25), mat.clone());
    meshL.rotation.x = -Math.PI / 2;
    meshL.position.copy(pos).addScaledVector(fwd, 1.2).addScaledVector(left, 0.8);
    meshL.position.y = 1.2;

    const meshR = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 0.25), mat.clone());
    meshR.rotation.x = -Math.PI / 2;
    meshR.position.copy(pos).addScaledVector(fwd, 1.2).addScaledVector(right, 0.8);
    meshR.position.y = 1.2;
    meshR.visible = false;

    scene.add(meshL, meshR);
    this.active.push({ meshL, meshR, age: 0, alive: true });

    // Immediate hit-scan at spawn positions
    for (const m of monsters) {
      if (meshL.position.distanceTo(m.position) < 1.5 ||
          meshR.position.distanceTo(m.position) < 1.5) {
        flash(m);
      }
    }
  }

  update(ctx: WeaponCtx, dt: number, _t: number) {
    for (const e of this.active) {
      e.age += dt;
      const frame = Math.floor(e.age * 30) % 2;

      // Visual strobe only — hit-scan happens in onFire
      if (e.age < 0.15) {
        e.meshL.visible = frame === 0;
        e.meshR.visible = false;
      } else if (e.age < 0.25) {
        e.meshL.visible = false;
        e.meshR.visible = frame === 0;
      } else {
        e.meshL.visible = false;
        e.meshR.visible = false;
      }

      if (e.age > 0.35) {
        ctx.scene.remove(e.meshL, e.meshR);
        disposeMesh(e.meshL);
        disposeMesh(e.meshR);
        e.alive = false;
      }
    }
    this.active = this.active.filter(e => e.alive);
  }
}
