// ─── Core types for prefab hierarchy & primitives ───────────────────────────

export type PrimitiveType = "cube" | "sphere" | "plane" | "pyramid" | "column";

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
  luminance?: number; // 0–1, controls emissive intensity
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
};

/** All creatable node types, in menu display order. */
export const CREATABLE_TYPES: NodeType[] = [
  "transform",
  "cube",
  "sphere",
  "plane",
  "pyramid",
  "column",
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
  }

  return node;
}
