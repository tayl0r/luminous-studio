import * as THREE from "three";
import { OriginAxes } from "./OriginAxes";

// ─── Editor scene — owns scene graph, lighting, and origin axes ─────────────

export class EditorScene {
  readonly scene: THREE.Scene;
  readonly originAxes: OriginAxes;

  private readonly objects: THREE.Object3D[] = [];

  constructor() {
    // Scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0d0d1a);
    this.scene.fog = new THREE.FogExp2(0x0d0d1a, 0.012);

    // Lighting
    this.scene.add(new THREE.AmbientLight(0x222244, 3));
    const sun = new THREE.DirectionalLight(0xffffff, 0.8);
    sun.position.set(5, 12, 4);
    this.scene.add(sun);

    // Origin axes (not added to scene — rendered in a separate pass to avoid bloom)
    this.originAxes = new OriginAxes();
  }

  /** Add an object to the scene and track it. */
  addObject(obj: THREE.Object3D): void {
    this.objects.push(obj);
    this.scene.add(obj);
  }

  /** Remove a tracked object from the scene. */
  removeObject(obj: THREE.Object3D): void {
    const idx = this.objects.indexOf(obj);
    if (idx !== -1) {
      this.objects.splice(idx, 1);
      this.scene.remove(obj);
    }
  }

  /** Get the underlying Three.js scene. */
  getScene(): THREE.Scene {
    return this.scene;
  }

  /** Get all tracked objects (does not include origin axes / lights). */
  getObjects(): readonly THREE.Object3D[] {
    return this.objects;
  }

  /** Dispose of scene resources (origin axes). */
  dispose(): void {
    this.originAxes.dispose();
  }
}
