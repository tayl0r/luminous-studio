import * as THREE from "three";
import type { PrefabNode } from "./types";

// ─── PrimitiveFactory — creates Three.js objects from PrefabNode descriptors ─

const DEG2RAD = Math.PI / 180;

/** Create a THREE.Object3D from a PrefabNode (non-recursive — single node only). */
export function createObject3D(node: PrefabNode): THREE.Object3D {
  let obj: THREE.Object3D;

  if (node.type === "transform") {
    obj = new THREE.Group();
  } else {
    const geometry = createGeometry(node);
    const material = createMaterial(node);
    obj = new THREE.Mesh(geometry, material);
  }

  applyTransform(obj, node);
  obj.name = node.name;
  obj.userData.prefabId = node.id;

  return obj;
}

/** Build the appropriate geometry for a primitive type. */
export function createGeometry(node: PrefabNode): THREE.BufferGeometry {
  const params = node.geometryParams ?? {};

  switch (node.type) {
    case "cube": {
      const width = params.width ?? 1;
      const height = params.height ?? 1;
      const depth = params.depth ?? 1;
      return new THREE.BoxGeometry(width, height, depth);
    }

    case "sphere": {
      const segments = params.segments ?? 16;
      return new THREE.SphereGeometry(0.5, segments, segments);
    }

    case "plane": {
      const width = params.width ?? 1;
      const height = params.height ?? 1;
      return new THREE.PlaneGeometry(width, height);
    }

    case "pyramid": {
      const radius = params.radius ?? 0.5;
      const height = params.height ?? 1;
      return new THREE.ConeGeometry(radius, height, 4);
    }

    case "column": {
      const radiusTop = params.radiusTop ?? 0.3;
      const radiusBottom = params.radiusBottom ?? 0.3;
      const height = params.height ?? 1;
      const segments = params.segments ?? 12;
      return new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments);
    }

    case "cone": {
      const radius = params.radius ?? 0.5;
      const height = params.height ?? 1;
      const segments = params.segments ?? 16;
      return new THREE.ConeGeometry(radius, height, segments);
    }

    case "torus": {
      const radius = params.radius ?? 0.4;
      const tube = params.tube ?? 0.15;
      const radialSegments = params.radialSegments ?? 12;
      const tubularSegments = params.tubularSegments ?? 24;
      return new THREE.TorusGeometry(radius, tube, radialSegments, tubularSegments);
    }

    case "capsule": {
      const radius = params.radius ?? 0.25;
      const length = params.length ?? 0.5;
      const capSegments = params.capSegments ?? 8;
      const radialSegments = params.radialSegments ?? 12;
      return new THREE.CapsuleGeometry(radius, length, capSegments, radialSegments);
    }

    case "ring": {
      const innerRadius = params.innerRadius ?? 0.25;
      const outerRadius = params.outerRadius ?? 0.5;
      const segments = params.segments ?? 24;
      return new THREE.RingGeometry(innerRadius, outerRadius, segments);
    }

    case "torusKnot": {
      const radius = params.radius ?? 0.35;
      const tube = params.tube ?? 0.1;
      const tubularSegments = params.tubularSegments ?? 48;
      const radialSegments = params.radialSegments ?? 8;
      const p = params.p ?? 2;
      const q = params.q ?? 3;
      return new THREE.TorusKnotGeometry(radius, tube, tubularSegments, radialSegments, p, q);
    }

    case "wedge": {
      const width = params.width ?? 1;
      const height = params.height ?? 1;
      const depth = params.depth ?? 1;
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.lineTo(width, 0);
      shape.lineTo(0, height);
      shape.closePath();
      const geom = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
      geom.translate(-width / 2, -height / 2, -depth / 2);
      return geom;
    }

    case "icosphere": {
      const radius = params.radius ?? 0.5;
      const detail = params.detail ?? 1;
      return new THREE.IcosahedronGeometry(radius, detail);
    }

    default:
      return new THREE.BoxGeometry(1, 1, 1);
  }
}

/** Build a MeshStandardMaterial from the node's visual properties. */
function createMaterial(node: PrefabNode): THREE.MeshStandardMaterial {
  const color = node.color ?? "#ff00ff";
  const luminance = node.luminance ?? 0;
  const opacity = node.opacity ?? 1;

  return new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: luminance,
    opacity,
    transparent: opacity < 1,
  });
}

/** Apply position / rotation / scale from a PrefabNode's transform to a Three.js object. */
export function applyTransform(obj: THREE.Object3D, node: PrefabNode): void {
  const { position, rotation, scale } = node.transform;
  obj.position.set(position[0], position[1], position[2]);
  obj.rotation.set(rotation[0] * DEG2RAD, rotation[1] * DEG2RAD, rotation[2] * DEG2RAD);
  obj.scale.set(scale[0], scale[1], scale[2]);
}

/**
 * Recursively build the full Three.js scene graph from a PrefabNode tree.
 * Returns a map of node ID -> THREE.Object3D for every node in the subtree.
 */
export function buildSceneGraph(
  node: PrefabNode,
): { root: THREE.Object3D; objectMap: Map<string, THREE.Object3D> } {
  const objectMap = new Map<string, THREE.Object3D>();

  function build(n: PrefabNode): THREE.Object3D {
    const obj = createObject3D(n);
    objectMap.set(n.id, obj);

    for (const child of n.children) {
      const childObj = build(child);
      obj.add(childObj);
    }

    return obj;
  }

  const root = build(node);
  return { root, objectMap };
}

/**
 * Dispose of geometry and material resources for a Three.js object and all descendants.
 */
export function disposeObject(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
      if (Array.isArray(child.material)) {
        child.material.forEach((m) => m.dispose());
      } else {
        child.material.dispose();
      }
    }
  });
}
