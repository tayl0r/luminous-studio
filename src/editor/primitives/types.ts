// ─── Core types for prefab hierarchy & primitives ───────────────────────────

export type PrimitiveType = "cube" | "sphere" | "plane" | "pyramid" | "column" | "cone" | "torus" | "capsule" | "ring" | "torusKnot" | "wedge" | "icosphere";

export interface PrefabNode {
  id: string; // crypto.randomUUID()
  name: string; // Display name (editable)
  type: "transform" | PrimitiveType;
  transform: {
    position: [number, number, number];
    rotation: [number, number, number]; // Euler degrees
    scale: [number, number, number];
  };
  geometryParams?: Record<string, number>; // e.g. { segments: 16 }
  color?: string; // Hex string, e.g. "#ff00ff"
  luminance?: number; // 0–5, controls emissive intensity
  opacity?: number; // 0–1
  children: PrefabNode[];
}

/** All node types that can be created (including transform groups). */
export type NodeType = PrefabNode["type"];

/** Default transform values for new nodes. */
export const DEFAULT_TRANSFORM: PrefabNode["transform"] = {
  position: [0, 0, 0],
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
};

/** Human-readable labels for each node type. */
export const NODE_TYPE_LABELS: Record<NodeType, string> = {
  transform: "Transform",
  cube: "Cube",
  sphere: "Sphere",
  plane: "Plane",
  pyramid: "Pyramid",
  column: "Column",
  cone: "Cone",
  torus: "Torus",
  capsule: "Capsule",
  ring: "Ring",
  torusKnot: "Torus Knot",
  wedge: "Wedge",
  icosphere: "Icosphere",
};

/** All creatable node types, in menu display order. */
export const CREATABLE_TYPES: NodeType[] = [
  "transform",
  "cube",
  "sphere",
  "plane",
  "pyramid",
  "column",
  "cone",
  "torus",
  "capsule",
  "ring",
  "torusKnot",
  "wedge",
  "icosphere",
];

/** Create a default PrefabNode of the given type. */
export function createDefaultNode(type: NodeType, name?: string): PrefabNode {
  const node: PrefabNode = {
    id: crypto.randomUUID(),
    name: name ?? NODE_TYPE_LABELS[type],
    type,
    transform: {
      position: [...DEFAULT_TRANSFORM.position],
      rotation: [...DEFAULT_TRANSFORM.rotation],
      scale: [...DEFAULT_TRANSFORM.scale],
    },
    children: [],
  };

  if (type !== "transform") {
    node.color = "#ff00ff";
    node.luminance = 0.3;
    node.opacity = 1;
  }

  if (type === "cube") {
    node.geometryParams = { width: 1, height: 1, depth: 1 };
  } else if (type === "sphere") {
    node.geometryParams = { segments: 16 };
  } else if (type === "plane") {
    node.geometryParams = { width: 1, height: 1 };
  } else if (type === "pyramid") {
    node.geometryParams = { radius: 0.5, height: 1 };
  } else if (type === "column") {
    node.geometryParams = { radiusTop: 0.3, radiusBottom: 0.3, height: 1, segments: 12 };
  } else if (type === "cone") {
    node.geometryParams = { radius: 0.5, height: 1, segments: 16 };
  } else if (type === "torus") {
    node.geometryParams = { radius: 0.4, tube: 0.15, radialSegments: 12, tubularSegments: 24 };
  } else if (type === "capsule") {
    node.geometryParams = { radius: 0.25, length: 0.5, capSegments: 8, radialSegments: 12 };
  } else if (type === "ring") {
    node.geometryParams = { innerRadius: 0.25, outerRadius: 0.5, segments: 24 };
  } else if (type === "torusKnot") {
    node.geometryParams = { radius: 0.35, tube: 0.1, tubularSegments: 48, radialSegments: 8, p: 2, q: 3 };
  } else if (type === "wedge") {
    node.geometryParams = { width: 1, height: 1, depth: 1 };
  } else if (type === "icosphere") {
    node.geometryParams = { radius: 0.5, detail: 1 };
  }

  return node;
}
