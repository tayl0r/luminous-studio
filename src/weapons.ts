import * as THREE from "three";

export interface WeaponCtx {
  scene: THREE.Scene;
  player: THREE.Group;
  monsters: THREE.Group[];
}

export interface IWeapon {
  name: string;
  fireCooldown: number; // -1 = always-on (no auto-fire)
  onActivate(ctx: WeaponCtx): void;
  onDeactivate(ctx: WeaponCtx): void;
  onFire(ctx: WeaponCtx): void;
  update(ctx: WeaponCtx, dt: number, t: number): void;
}

export const BOUND = 30;

function bMat(color: number, emissive: number, ei = 3): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: ei, roughness: 0.4 });
}

function nearestMonster(player: THREE.Group, monsters: THREE.Group[]): THREE.Group | null {
  let best: THREE.Group | null = null, bestDist = Infinity;
  for (const m of monsters) {
    const d = player.position.distanceTo(m.position);
    if (d < bestDist) { bestDist = d; best = m; }
  }
  return best;
}

function flash(m: THREE.Group) { m.userData.flashTimer = 0.15; }

function disposeMesh(mesh: THREE.Mesh) {
  mesh.geometry.dispose();
  if (Array.isArray(mesh.material)) {
    for (const mat of mesh.material) mat.dispose();
  } else {
    (mesh.material as THREE.Material).dispose();
  }
}

// ─── 1. Photon Slash ─────────────────────────────────────────────────────────
class PhotonSlash implements IWeapon {
  name = "PHOTON SLASH";
  fireCooldown = 1.35;
  private active: Array<{ meshL: THREE.Mesh; meshR: THREE.Mesh; age: number }> = [];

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
    this.active.push({ meshL, meshR, age: 0 });

    // Immediate hit-scan at spawn positions
    for (const m of monsters) {
      if (meshL.position.distanceTo(m.position) < 1.5 ||
          meshR.position.distanceTo(m.position) < 1.5) {
        flash(m);
      }
    }
  }

  update(ctx: WeaponCtx, dt: number, _t: number) {
    const toRemove: typeof this.active = [];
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
        toRemove.push(e);
      }
    }
    this.active = this.active.filter(e => !toRemove.includes(e));
  }
}

// ─── 2. Homing Spark ─────────────────────────────────────────────────────────
class HomingSpark implements IWeapon {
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

    let vel: THREE.Vector3;
    if (target) {
      const dir = target.position.clone().sub(spawnPos);
      if (dir.length() > 0.01) {
        vel = dir.normalize().multiplyScalar(22);
      } else {
        const ry = player.rotation.y;
        vel = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry)).multiplyScalar(22);
      }
    } else {
      const ry = player.rotation.y;
      vel = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry)).multiplyScalar(22);
    }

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

// ─── 3. Vector Dart ──────────────────────────────────────────────────────────
class VectorDart implements IWeapon {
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
    const fwdFallback = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));

    // Aim toward nearest monster; fall back to facing direction
    const nearest = nearestMonster(player, monsters);
    let dir = fwdFallback;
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

// ─── 4. Orbital Core ─────────────────────────────────────────────────────────
class OrbitalCore implements IWeapon {
  name = "ORBITAL CORE";
  fireCooldown = -1;
  private pivot: THREE.Group | null = null;
  private tmpVec = new THREE.Vector3();
  private cycleTimer = 0;
  private phaseActive = true;
  private hitCooldowns = new Map<THREE.Group, number>();

  onActivate(ctx: WeaponCtx) {
    this.pivot = new THREE.Group();
    this.pivot.position.copy(ctx.player.position);
    this.cycleTimer = 0;
    this.phaseActive = true;
    this.hitCooldowns.clear();

    // 1 sphere at level 1
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 8, 6),
      bMat(0x8800ff, 0x6600cc, 4)
    );
    mesh.position.set(2, 1.5, 0);
    this.pivot.add(mesh);
    // Add to scene (not player) so player rotation doesn't affect orbit direction
    ctx.scene.add(this.pivot);
  }

  onDeactivate(ctx: WeaponCtx) {
    if (this.pivot) {
      ctx.scene.remove(this.pivot);
      this.pivot = null;
    }
    this.hitCooldowns.clear();
  }

  onFire(_ctx: WeaponCtx) { /* no-op */ }

  update(ctx: WeaponCtx, dt: number, _t: number) {
    if (!this.pivot) return;
    const { player, monsters } = ctx;

    // Follow player in world space (no rotation inheritance)
    this.pivot.position.copy(player.position);
    this.pivot.rotation.y += 1.8 * dt;

    // 3s on / 3s off cycle
    this.cycleTimer += dt;
    if (this.cycleTimer >= 3) {
      this.phaseActive = !this.phaseActive;
      this.cycleTimer = 0;
      this.pivot.visible = this.phaseActive;
    }

    // Decrement per-enemy hit cooldowns
    for (const [m, t] of this.hitCooldowns) {
      const next = t - dt;
      if (next <= 0) this.hitCooldowns.delete(m);
      else this.hitCooldowns.set(m, next);
    }

    // Only check collisions during active phase
    if (this.phaseActive) {
      const sphere = this.pivot.children[0] as THREE.Mesh;
      sphere.getWorldPosition(this.tmpVec);
      for (const m of monsters) {
        const dist = this.tmpVec.distanceTo(m.position);
        if (dist < 1.8 && !this.hitCooldowns.has(m)) {
          flash(m);
          this.hitCooldowns.set(m, 1.7);
          const dir = m.position.clone().sub(this.tmpVec).normalize();
          m.userData.knockVel = dir.multiplyScalar(7);
        }
      }
    }

    // Apply knockback (regardless of active phase)
    for (const m of monsters) {
      if (m.userData.knockVel) {
        m.position.addScaledVector(m.userData.knockVel, dt);
        // Clamp to arena and zero velocity component on boundary contact
        if (Math.abs(m.position.x) >= BOUND) {
          m.position.x = Math.sign(m.position.x) * BOUND;
          (m.userData.knockVel as THREE.Vector3).x = 0;
        }
        if (Math.abs(m.position.z) >= BOUND) {
          m.position.z = Math.sign(m.position.z) * BOUND;
          (m.userData.knockVel as THREE.Vector3).z = 0;
        }
        m.userData.knockVel.multiplyScalar(Math.max(0, 1 - 5 * dt));
        if ((m.userData.knockVel as THREE.Vector3).length() < 0.01) {
          delete m.userData.knockVel;
        }
      }
    }
  }
}

// ─── 5. Lumen Aura ───────────────────────────────────────────────────────────
class LumenAura implements IWeapon {
  name = "LUMEN AURA";
  fireCooldown = -1;
  private auraMesh: THREE.Mesh | null = null;
  private enemyCooldowns = new Map<THREE.Group, number>();

  onActivate(ctx: WeaponCtx) {
    this.enemyCooldowns.clear();
    this.auraMesh = new THREE.Mesh(
      new THREE.SphereGeometry(3, 16, 12),
      new THREE.MeshStandardMaterial({
        color: 0x00ff44,
        transparent: true,
        opacity: 0.12,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ctx.player.add(this.auraMesh);
  }

  onDeactivate(ctx: WeaponCtx) {
    if (this.auraMesh) {
      ctx.player.remove(this.auraMesh);
      disposeMesh(this.auraMesh);
      this.auraMesh = null;
    }
    this.enemyCooldowns.clear();
  }

  onFire(_ctx: WeaponCtx) { /* no-op */ }

  update(ctx: WeaponCtx, dt: number, t: number) {
    if (this.auraMesh) {
      this.auraMesh.scale.setScalar(1 + 0.08 * Math.sin(t * 3));
    }

    // Decrement per-enemy cooldowns
    for (const [m, remaining] of this.enemyCooldowns) {
      const next = remaining - dt;
      if (next <= 0) this.enemyCooldowns.delete(m);
      else this.enemyCooldowns.set(m, next);
    }

    // Damage monsters in range not on cooldown
    for (const m of ctx.monsters) {
      if (!this.enemyCooldowns.has(m) &&
          ctx.player.position.distanceTo(m.position) < 3.3) {
        flash(m);
        this.enemyCooldowns.set(m, 1.3);
      }
    }
  }
}

// ─── 6. Static Strike ────────────────────────────────────────────────────────
class StaticStrike implements IWeapon {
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
    this.active.push({ cylinder, flashMesh, age: 0, tx, tz, hitOnce: false, cylinderDisposed: false });
  }

  onFire(ctx: WeaponCtx) {
    // 2 bolts per volley
    this.spawnBolt(ctx);
    this.spawnBolt(ctx);
  }

  update(ctx: WeaponCtx, dt: number, _t: number) {
    const { scene, monsters } = ctx;
    const toRemove: typeof this.active = [];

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
        if (!e.flashMesh.visible) {
          e.flashMesh.visible = true;
        }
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
        toRemove.push(e);
      }
    }

    this.active = this.active.filter(e => !toRemove.includes(e));
  }
}

// ─── 7. Prism Spike ──────────────────────────────────────────────────────────
class PrismSpike implements IWeapon {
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

      // Decrement per-enemy hit cooldowns
      for (const [m, t] of s.hitCooldowns) {
        const next = t - dt;
        if (next <= 0) s.hitCooldowns.delete(m);
        else s.hitCooldowns.set(m, next);
      }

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

// ─── 8. Plasma Drop ──────────────────────────────────────────────────────────
class PlasmaDropWeapon implements IWeapon {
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
      bMat(0x0088ff, 0x0044cc, 4)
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
          color: 0x00aaff,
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

      // Decrement per-enemy hit cooldowns
      for (const [m, t] of p.hitCooldowns) {
        const next = t - dt;
        if (next <= 0) p.hitCooldowns.delete(m);
        else p.hitCooldowns.set(m, next);
      }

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

// ─── 9. Echo Boomerang ───────────────────────────────────────────────────────
class EchoBoomerang implements IWeapon {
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
    const fwdFallback = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));

    let dir: THREE.Vector3;
    if (target) {
      dir = target.position.clone().sub(player.position).normalize();
      if (dir.length() < 0.01) dir = fwdFallback;
    } else {
      dir = fwdFallback;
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

      // Decrement per-enemy hit cooldowns
      for (const [m, t] of b.hitCooldowns) {
        const next = t - dt;
        if (next <= 0) b.hitCooldowns.delete(m);
        else b.hitCooldowns.set(m, next);
      }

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

// ─── 10. Nova Arc ────────────────────────────────────────────────────────────
class NovaArc implements IWeapon {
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

// ─── 11. Kinetic Fragment ────────────────────────────────────────────────────
class KineticFragment implements IWeapon {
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
      for (const [m, t] of f.hitCooldowns) {
        const next = t - dt;
        if (next <= 0) f.hitCooldowns.delete(m);
        else f.hitCooldowns.set(m, next);
      }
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

// ─── 12. Solar Sentinel ──────────────────────────────────────────────────────
class SolarSentinel implements IWeapon {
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
  protected blobs: Array<{ mesh: THREE.Mesh; alive: boolean }> = [];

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
        blobMesh.userData.velY = -8;
        scene.add(blobMesh);
        this.blobs.push({ mesh: blobMesh, alive: true });
      }
    }

    // Update blobs
    for (const b of this.blobs) {
      if (!b.alive) continue;
      b.mesh.position.y += b.mesh.userData.velY * dt;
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

// ─── 13. Lunar Sentinel ──────────────────────────────────────────────────────
class LunarSentinel extends SolarSentinel {
  name = "LUNAR SENTINEL";

  constructor() {
    super();
    this.orbitDir = 1; // CCW
    this.startAngle = Math.PI;
    this.color = 0x6600ff;
    this.emissive = 0x4400cc;
  }
}

// ─── Factory ─────────────────────────────────────────────────────────────────
export function createWeapons(): IWeapon[] {
  return [
    new PhotonSlash(),
    new HomingSpark(),
    new VectorDart(),
    new OrbitalCore(),
    new LumenAura(),
    new StaticStrike(),
    new PrismSpike(),
    new PlasmaDropWeapon(),
    new EchoBoomerang(),
    new NovaArc(),
    new KineticFragment(),
    new SolarSentinel(),
    new LunarSentinel(),
  ];
}
