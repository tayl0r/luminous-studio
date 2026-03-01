/**
 * PrefabSerializer — pure-function module for converting between
 * in-memory PrefabNode trees and JSON-serializable data.
 *
 * No side effects, no Three.js dependencies.
 */

import type { PrefabNode, PrimitiveType } from "../primitives/types";

// ─── Valid primitive types for validation ─────────────────────────────────────

const VALID_TYPES = new Set<string>([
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
]);

// ─── Serialized shape (mirrors PrefabNode but all plain JSON) ─────────────────

export interface SerializedNode {
  id: string;
  name: string;
  type: string;
  transform: {
    position: [number, number, number];
    rotation: [number, number, number];
    scale: [number, number, number];
  };
  geometryParams?: Record<string, number>;
  color?: string;
  luminance?: number;
  opacity?: number;
  children: SerializedNode[];
}

// ─── Serialize ────────────────────────────────────────────────────────────────

/**
 * Recursively convert a PrefabNode tree to a JSON-serializable structure.
 * Includes all properties: type, name, transform, geometryParams, color,
 * luminance, opacity, children.
 */
export function serialize(root: PrefabNode): SerializedNode {
  const node: SerializedNode = {
    id: root.id,
    name: root.name,
    type: root.type,
    transform: {
      position: [...root.transform.position],
      rotation: [...root.transform.rotation],
      scale: [...root.transform.scale],
    },
    children: root.children.map(serialize),
  };

  // Include optional properties only when present
  if (root.geometryParams !== undefined) {
    node.geometryParams = { ...root.geometryParams };
  }
  if (root.color !== undefined) {
    node.color = root.color;
  }
  if (root.luminance !== undefined) {
    node.luminance = root.luminance;
  }
  if (root.opacity !== undefined) {
    node.opacity = root.opacity;
  }

  return node;
}

// ─── Deserialize ──────────────────────────────────────────────────────────────

/**
 * Reconstruct a PrefabNode tree from JSON. Returns the root node.
 * Validates and sanitizes input, providing sensible defaults for missing fields.
 *
 * Handles three input shapes:
 *   1. A raw PrefabNode-like object (has id, name, type, transform, children)
 *   2. An envelope `{ root: ... }` wrapping case 1
 *   3. Invalid/empty data -> returns a fresh root transform node
 */
export function deserialize(json: unknown): PrefabNode {
  if (!json || typeof json !== "object") {
    return createFreshRoot();
  }

  const obj = json as Record<string, unknown>;

  // Unwrap envelope if present
  if (obj.root && typeof obj.root === "object") {
    return deserialize(obj.root);
  }

  // If it looks like a node, deserialize it
  if (typeof obj.type === "string" || typeof obj.name === "string") {
    return deserializeNode(obj);
  }

  return createFreshRoot();
}

/** Recursively deserialize a single node from a plain object. */
function deserializeNode(obj: Record<string, unknown>): PrefabNode {
  const transform = obj.transform as Record<string, unknown> | undefined;
  const children = (obj.children as unknown[]) ?? [];

  const type = typeof obj.type === "string" && VALID_TYPES.has(obj.type)
    ? (obj.type as PrefabNode["type"])
    : "transform";

  const node: PrefabNode = {
    id: typeof obj.id === "string" && obj.id ? obj.id : crypto.randomUUID(),
    name: typeof obj.name === "string" && obj.name ? obj.name : "Node",
    type,
    transform: {
      position: parseVec3(transform?.position) ?? [0, 0, 0],
      rotation: parseVec3(transform?.rotation) ?? [0, 0, 0],
      scale: parseVec3(transform?.scale) ?? [1, 1, 1],
    },
    children: children
      .filter((c): c is Record<string, unknown> => !!c && typeof c === "object")
      .map(deserializeNode),
  };

  // Optional properties — only set when present in the source data
  if (typeof obj.color === "string") {
    node.color = obj.color;
  }
  if (typeof obj.luminance === "number") {
    node.luminance = obj.luminance;
  }
  if (typeof obj.opacity === "number") {
    node.opacity = obj.opacity;
  }
  if (obj.geometryParams && typeof obj.geometryParams === "object") {
    node.geometryParams = { ...(obj.geometryParams as Record<string, number>) };
  }

  return node;
}

/** Parse a value as a [number, number, number] tuple, or return null. */
function parseVec3(val: unknown): [number, number, number] | null {
  if (Array.isArray(val) && val.length >= 3) {
    return [Number(val[0]) || 0, Number(val[1]) || 0, Number(val[2]) || 0];
  }
  return null;
}

/** Create a fresh root transform node (fallback for invalid input). */
function createFreshRoot(): PrefabNode {
  return {
    id: crypto.randomUUID(),
    name: "Root",
    type: "transform",
    transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    children: [],
  };
}
