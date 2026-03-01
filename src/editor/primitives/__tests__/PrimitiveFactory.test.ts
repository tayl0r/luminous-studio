import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { createObject3D, buildSceneGraph, applyTransform, disposeObject } from "../PrimitiveFactory";
import { createDefaultNode } from "../types";
import type { PrefabNode } from "../types";

describe("PrimitiveFactory", () => {
  // ── createObject3D ──────────────────────────────────────────────────────

  describe("createObject3D", () => {
    it("creates a Group for transform type", () => {
      const node = createDefaultNode("transform");
      const obj = createObject3D(node);
      expect(obj).toBeInstanceOf(THREE.Group);
      expect(obj.userData.prefabId).toBe(node.id);
    });

    it("creates a Mesh with BoxGeometry for cube", () => {
      const node = createDefaultNode("cube");
      const obj = createObject3D(node);
      expect(obj).toBeInstanceOf(THREE.Mesh);
      const mesh = obj as THREE.Mesh;
      expect(mesh.geometry).toBeInstanceOf(THREE.BoxGeometry);
    });

    it("creates a Mesh with SphereGeometry for sphere", () => {
      const node = createDefaultNode("sphere");
      const obj = createObject3D(node);
      expect(obj).toBeInstanceOf(THREE.Mesh);
      const mesh = obj as THREE.Mesh;
      expect(mesh.geometry).toBeInstanceOf(THREE.SphereGeometry);
    });

    it("creates a Mesh with PlaneGeometry for plane", () => {
      const node = createDefaultNode("plane");
      const obj = createObject3D(node);
      const mesh = obj as THREE.Mesh;
      expect(mesh.geometry).toBeInstanceOf(THREE.PlaneGeometry);
    });

    it("creates a Mesh with ConeGeometry (4 segments) for pyramid", () => {
      const node = createDefaultNode("pyramid");
      const obj = createObject3D(node);
      const mesh = obj as THREE.Mesh;
      expect(mesh.geometry).toBeInstanceOf(THREE.ConeGeometry);
    });

    it("creates a Mesh with CylinderGeometry for column", () => {
      const node = createDefaultNode("column");
      const obj = createObject3D(node);
      const mesh = obj as THREE.Mesh;
      expect(mesh.geometry).toBeInstanceOf(THREE.CylinderGeometry);
    });

    it("creates a Mesh with ConeGeometry for cone", () => {
      const node = createDefaultNode("cone");
      const obj = createObject3D(node);
      const mesh = obj as THREE.Mesh;
      expect(mesh.geometry).toBeInstanceOf(THREE.ConeGeometry);
    });

    it("creates a Mesh with TorusGeometry for torus", () => {
      const node = createDefaultNode("torus");
      const obj = createObject3D(node);
      const mesh = obj as THREE.Mesh;
      expect(mesh.geometry).toBeInstanceOf(THREE.TorusGeometry);
    });

    it("creates a Mesh with CapsuleGeometry for capsule", () => {
      const node = createDefaultNode("capsule");
      const obj = createObject3D(node);
      const mesh = obj as THREE.Mesh;
      expect(mesh.geometry).toBeInstanceOf(THREE.CapsuleGeometry);
    });

    it("creates a Mesh with RingGeometry for ring", () => {
      const node = createDefaultNode("ring");
      const obj = createObject3D(node);
      const mesh = obj as THREE.Mesh;
      expect(mesh.geometry).toBeInstanceOf(THREE.RingGeometry);
    });

    it("creates a Mesh with TorusKnotGeometry for torusKnot", () => {
      const node = createDefaultNode("torusKnot");
      const obj = createObject3D(node);
      const mesh = obj as THREE.Mesh;
      expect(mesh.geometry).toBeInstanceOf(THREE.TorusKnotGeometry);
    });

    it("creates a Mesh with ExtrudeGeometry for wedge", () => {
      const node = createDefaultNode("wedge");
      const obj = createObject3D(node);
      const mesh = obj as THREE.Mesh;
      expect(mesh.geometry).toBeInstanceOf(THREE.ExtrudeGeometry);
    });

    it("creates a Mesh with IcosahedronGeometry for icosphere", () => {
      const node = createDefaultNode("icosphere");
      const obj = createObject3D(node);
      const mesh = obj as THREE.Mesh;
      expect(mesh.geometry).toBeInstanceOf(THREE.IcosahedronGeometry);
    });

    it("applies MeshStandardMaterial with color, emissive, opacity", () => {
      const node = createDefaultNode("cube");
      node.color = "#00ff00";
      node.luminance = 0.7;
      node.opacity = 0.5;
      const obj = createObject3D(node) as THREE.Mesh;
      const mat = obj.material as THREE.MeshStandardMaterial;
      expect(mat).toBeInstanceOf(THREE.MeshStandardMaterial);
      expect(mat.emissiveIntensity).toBe(0.7);
      expect(mat.opacity).toBe(0.5);
      expect(mat.transparent).toBe(true);
    });

    it("sets transparent=false when opacity is 1", () => {
      const node = createDefaultNode("cube");
      node.opacity = 1;
      const obj = createObject3D(node) as THREE.Mesh;
      const mat = obj.material as THREE.MeshStandardMaterial;
      expect(mat.transparent).toBe(false);
    });

    it("sets userData.prefabId on the object", () => {
      const node = createDefaultNode("sphere");
      const obj = createObject3D(node);
      expect(obj.userData.prefabId).toBe(node.id);
    });

    it("sets the object name to the node name", () => {
      const node = createDefaultNode("cube", "MyCube");
      const obj = createObject3D(node);
      expect(obj.name).toBe("MyCube");
    });
  });

  // ── applyTransform ────────────────────────────────────────────────────

  describe("applyTransform", () => {
    it("applies position, rotation (degrees→radians), and scale", () => {
      const node = createDefaultNode("cube");
      node.transform = {
        position: [1, 2, 3],
        rotation: [0, 90, 0],
        scale: [2, 2, 2],
      };
      const obj = new THREE.Mesh();
      applyTransform(obj, node);
      expect(obj.position.x).toBe(1);
      expect(obj.position.y).toBe(2);
      expect(obj.position.z).toBe(3);
      expect(obj.rotation.y).toBeCloseTo(Math.PI / 2);
      expect(obj.scale.x).toBe(2);
    });
  });

  // ── buildSceneGraph ───────────────────────────────────────────────────

  describe("buildSceneGraph", () => {
    it("builds a tree with parent-child relationships", () => {
      const root: PrefabNode = {
        ...createDefaultNode("transform", "Root"),
        children: [
          createDefaultNode("cube", "Child1"),
          createDefaultNode("sphere", "Child2"),
        ],
      };

      const { root: rootObj, objectMap } = buildSceneGraph(root);
      expect(objectMap.size).toBe(3);
      expect(rootObj.children).toHaveLength(2);
      expect(rootObj).toBeInstanceOf(THREE.Group);
    });

    it("maps all node IDs in the objectMap", () => {
      const child = createDefaultNode("cube");
      const root: PrefabNode = {
        ...createDefaultNode("transform"),
        children: [child],
      };

      const { objectMap } = buildSceneGraph(root);
      expect(objectMap.has(root.id)).toBe(true);
      expect(objectMap.has(child.id)).toBe(true);
    });

    it("handles deeply nested trees", () => {
      const grandchild = createDefaultNode("sphere");
      const child: PrefabNode = {
        ...createDefaultNode("transform"),
        children: [grandchild],
      };
      const root: PrefabNode = {
        ...createDefaultNode("transform"),
        children: [child],
      };

      const { root: rootObj, objectMap } = buildSceneGraph(root);
      expect(objectMap.size).toBe(3);
      expect(rootObj.children[0].children[0].userData.prefabId).toBe(grandchild.id);
    });
  });

  // ── disposeObject ─────────────────────────────────────────────────────

  describe("disposeObject", () => {
    it("does not throw when disposing a mesh", () => {
      const node = createDefaultNode("cube");
      const obj = createObject3D(node);
      expect(() => disposeObject(obj)).not.toThrow();
    });

    it("does not throw when disposing a group", () => {
      const node = createDefaultNode("transform");
      const obj = createObject3D(node);
      expect(() => disposeObject(obj)).not.toThrow();
    });
  });
});
