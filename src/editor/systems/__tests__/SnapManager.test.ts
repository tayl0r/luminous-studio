import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { SnapManager, SNAP_POSITION, SNAP_ROTATION_RAD, SNAP_SCALE } from "../SnapManager";
import { EditorStore } from "../../store/EditorStore";
import { EditorScene } from "../../scene/EditorScene";

describe("SnapManager", () => {
  function createSnapManager(): { snapMgr: SnapManager; store: EditorStore } {
    const scene = new EditorScene();
    const store = new EditorStore(scene);
    const snapMgr = new SnapManager(store);
    return { snapMgr, store };
  }

  // ── Static snapValue ──────────────────────────────────────────────────

  describe("snapValue", () => {
    it("snaps to nearest 0.5 increment", () => {
      expect(SnapManager.snapValue(0.3, SNAP_POSITION)).toBeCloseTo(0.5);
      expect(SnapManager.snapValue(0.2, SNAP_POSITION)).toBeCloseTo(0.0);
      expect(SnapManager.snapValue(1.7, SNAP_POSITION)).toBeCloseTo(1.5);
      expect(SnapManager.snapValue(2.0, SNAP_POSITION)).toBeCloseTo(2.0);
    });

    it("snaps negative values correctly", () => {
      expect(SnapManager.snapValue(-0.3, SNAP_POSITION)).toBeCloseTo(-0.5);
      expect(SnapManager.snapValue(-0.2, SNAP_POSITION)).toBeCloseTo(0.0);
    });

    it("snaps zero to zero", () => {
      expect(SnapManager.snapValue(0, SNAP_POSITION)).toBe(0);
    });
  });

  // ── Static snapPosition ──────────────────────────────────────────────

  describe("snapPosition", () => {
    it("snaps all three components of a Vector3", () => {
      const v = new THREE.Vector3(0.3, 1.7, -0.2);
      SnapManager.snapPosition(v);
      expect(v.x).toBeCloseTo(0.5);
      expect(v.y).toBeCloseTo(1.5);
      expect(v.z).toBeCloseTo(0.0);
    });
  });

  // ── Static snapRotation ──────────────────────────────────────────────

  describe("snapRotation", () => {
    it("snaps euler angles to 15-degree increments (in radians)", () => {
      const deg2rad = Math.PI / 180;
      const euler = new THREE.Euler(7 * deg2rad, 23 * deg2rad, 44 * deg2rad);
      SnapManager.snapRotation(euler);
      expect(euler.x).toBeCloseTo(0 * deg2rad);     // 7 rounds to 0
      expect(euler.y).toBeCloseTo(30 * deg2rad);     // 23 rounds to 30
      expect(euler.z).toBeCloseTo(45 * deg2rad);     // 44 rounds to 45
    });
  });

  // ── Static snapScale ─────────────────────────────────────────────────

  describe("snapScale", () => {
    it("snaps scale to 0.1 increments", () => {
      const v = new THREE.Vector3(1.03, 2.17, 0.55);
      SnapManager.snapScale(v);
      expect(v.x).toBeCloseTo(1.0);
      expect(v.y).toBeCloseTo(2.2);
      expect(v.z).toBeCloseTo(0.6);
    });
  });

  // ── applySnap (instance method) ──────────────────────────────────────

  describe("applySnap", () => {
    it("does nothing when snap is disabled", () => {
      const { snapMgr, store } = createSnapManager();
      store.setSnapEnabled(false);

      const obj = new THREE.Object3D();
      obj.position.set(0.3, 1.7, -0.2);
      snapMgr.applySnap(obj, "translate");

      // Values should remain unchanged
      expect(obj.position.x).toBe(0.3);
      expect(obj.position.y).toBe(1.7);
      expect(obj.position.z).toBe(-0.2);
    });

    it("snaps position when enabled and mode is translate", () => {
      const { snapMgr, store } = createSnapManager();
      store.setSnapEnabled(true);

      const obj = new THREE.Object3D();
      obj.position.set(0.3, 1.7, -0.2);
      snapMgr.applySnap(obj, "translate");

      expect(obj.position.x).toBeCloseTo(0.5);
      expect(obj.position.y).toBeCloseTo(1.5);
      expect(obj.position.z).toBeCloseTo(0.0);
    });

    it("snaps rotation when enabled and mode is rotate", () => {
      const { snapMgr, store } = createSnapManager();
      store.setSnapEnabled(true);

      const deg2rad = Math.PI / 180;
      const obj = new THREE.Object3D();
      obj.rotation.set(7 * deg2rad, 23 * deg2rad, 44 * deg2rad);
      snapMgr.applySnap(obj, "rotate");

      expect(obj.rotation.x).toBeCloseTo(0);
      expect(obj.rotation.y).toBeCloseTo(30 * deg2rad);
      expect(obj.rotation.z).toBeCloseTo(45 * deg2rad);
    });

    it("snaps scale when enabled and mode is scale", () => {
      const { snapMgr, store } = createSnapManager();
      store.setSnapEnabled(true);

      const obj = new THREE.Object3D();
      obj.scale.set(1.03, 2.17, 0.55);
      snapMgr.applySnap(obj, "scale");

      expect(obj.scale.x).toBeCloseTo(1.0);
      expect(obj.scale.y).toBeCloseTo(2.2);
      expect(obj.scale.z).toBeCloseTo(0.6);
    });
  });
});
