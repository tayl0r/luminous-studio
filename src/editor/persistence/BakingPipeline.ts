/**
 * BakingPipeline — merges prefab geometry, bakes vertex colors from
 * node color + luminance, exports as GLB, and uploads via ApiClient.
 *
 * Steps:
 *   1. Flatten: walk PrefabNode tree, clone geometry, apply world matrix
 *   2. Inject vertex colors: write node color * luminance into RGB vertex data
 *   3. Merge: BufferGeometryUtils.mergeGeometries()
 *   4. Material: MeshStandardMaterial with vertexColors + emissive
 *   5. Export: GLTFExporter -> ArrayBuffer (GLB binary)
 *   6. Upload: ApiClient.bakePrefab(name, glb)
 */

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import type { PrefabNode } from "../primitives/types";
import * as ApiClient from "./ApiClient";

// ─── Helpers ────────────────────────────────────────────────────────────────

/** Parse a CSS hex color string (e.g. "#ff00ff") to [r, g, b] in 0-1 range. */
export function hexToRgb(hex: string): [number, number, number] {
  // Strip leading '#' if present
  const clean = hex.replace(/^#/, "");
  const n = parseInt(clean, 16);
  if (isNaN(n)) return [1, 0, 1]; // fallback magenta
  const r = ((n >> 16) & 0xff) / 255;
  const g = ((n >> 8) & 0xff) / 255;
  const b = (n & 0xff) / 255;
  return [r, g, b];
}

// ─── Flattened geometry with color info ─────────────────────────────────────

export interface FlattenedGeometry {
  geometry: THREE.BufferGeometry;
  color: string;
  luminance: number;
}

// ─── Step 1: Flatten ────────────────────────────────────────────────────────

/**
 * Walk the PrefabNode tree. For each primitive (skip transform-only nodes),
 * clone its geometry and apply the world matrix so transforms are baked into
 * vertex positions. Returns an array of flattened geometries with their colors.
 */
export function flattenTree(
  root: PrefabNode,
  sceneObjects: Map<string, THREE.Object3D>,
): FlattenedGeometry[] {
  const result: FlattenedGeometry[] = [];

  function walk(node: PrefabNode): void {
    if (node.type !== "transform") {
      const mesh = sceneObjects.get(node.id);
      if (mesh instanceof THREE.Mesh && mesh.geometry) {
        const cloned = mesh.geometry.clone();
        // Update world matrix to ensure it's current
        mesh.updateWorldMatrix(true, false);
        cloned.applyMatrix4(mesh.matrixWorld);

        result.push({
          geometry: cloned,
          color: node.color ?? "#ff00ff",
          luminance: node.luminance ?? 0.3,
        });
      }
    }
    for (const child of node.children) {
      walk(child);
    }
  }

  walk(root);
  return result;
}

// ─── Step 2: Inject vertex colors ───────────────────────────────────────────

/**
 * For each flattened geometry, create a `color` buffer attribute.
 * Write the node's color * luminance into RGB vertex data for emissive
 * contribution. The material will use vertexColors with emissive=white
 * so the vertex color directly drives the emissive look.
 */
export function injectVertexColors(flatGeometries: FlattenedGeometry[]): void {
  for (const entry of flatGeometries) {
    const { geometry, color, luminance } = entry;
    const posAttr = geometry.getAttribute("position");
    if (!posAttr) continue;

    const vertexCount = posAttr.count;
    const colors = new Float32Array(vertexCount * 3);
    const [r, g, b] = hexToRgb(color);

    // Multiply color by luminance for emissive contribution
    const fr = r * luminance;
    const fg = g * luminance;
    const fb = b * luminance;

    for (let i = 0; i < vertexCount; i++) {
      colors[i * 3] = fr;
      colors[i * 3 + 1] = fg;
      colors[i * 3 + 2] = fb;
    }

    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  }
}

// ─── Step 3: Merge ──────────────────────────────────────────────────────────

/**
 * Merge all flattened geometries into a single BufferGeometry.
 * Throws if the array is empty.
 */
export function mergeAllGeometries(
  flatGeometries: FlattenedGeometry[],
): THREE.BufferGeometry {
  if (flatGeometries.length === 0) {
    throw new Error("No primitive nodes to bake — the prefab is empty.");
  }

  const geometries = flatGeometries.map((fg) => fg.geometry);
  const merged = mergeGeometries(geometries, false);
  if (!merged) {
    throw new Error("mergeGeometries returned null — geometry attributes may be incompatible.");
  }

  return merged;
}

// ─── Step 4: Material ───────────────────────────────────────────────────────

/**
 * Create a MeshStandardMaterial configured for vertex-color-driven emissive.
 */
export function createBakedMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    vertexColors: true,
    emissive: 0xffffff,
    emissiveIntensity: 1.0,
  });
}

// ─── Step 5: Export ─────────────────────────────────────────────────────────

/**
 * Export a mesh to GLB binary (ArrayBuffer) using GLTFExporter.
 */
export async function exportToGlb(mesh: THREE.Mesh): Promise<ArrayBuffer> {
  const exporter = new GLTFExporter();
  return new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      mesh,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve(result);
        } else {
          // JSON result — shouldn't happen with binary: true, but handle it
          reject(new Error("GLTFExporter returned JSON instead of binary."));
        }
      },
      (error) => {
        reject(error);
      },
      { binary: true },
    );
  });
}

// ─── Step 6: Upload ─────────────────────────────────────────────────────────

/**
 * Upload the baked GLB to the server.
 */
export async function uploadGlb(name: string, glb: ArrayBuffer): Promise<void> {
  await ApiClient.bakePrefab(name, glb);
}

// ─── Full pipeline ──────────────────────────────────────────────────────────

export interface BakeResult {
  glb: ArrayBuffer;
  mesh: THREE.Mesh;
}

/**
 * Run the full baking pipeline:
 *   1. Flatten the PrefabNode tree
 *   2. Inject vertex colors
 *   3. Merge geometries
 *   4. Create material
 *   5. Export to GLB
 *   6. Upload to server
 *
 * Returns the baked mesh and the GLB ArrayBuffer.
 * Throws if the prefab has no primitive nodes.
 */
export async function bake(
  name: string,
  root: PrefabNode,
  sceneObjects: Map<string, THREE.Object3D>,
): Promise<BakeResult> {
  // Step 1: Flatten
  const flatGeometries = flattenTree(root, sceneObjects);

  if (flatGeometries.length === 0) {
    throw new Error("No primitive nodes to bake — the prefab is empty.");
  }

  // Step 2: Inject vertex colors
  injectVertexColors(flatGeometries);

  // Step 3: Merge
  const mergedGeometry = mergeAllGeometries(flatGeometries);

  // Step 4: Material
  const material = createBakedMaterial();

  // Step 5: Build mesh and export
  const mesh = new THREE.Mesh(mergedGeometry, material);
  mesh.name = `${name}_baked`;
  const glb = await exportToGlb(mesh);

  // Step 6: Upload
  await uploadGlb(name, glb);

  // Clean up flattened geometries (the merged one is kept in the mesh)
  for (const fg of flatGeometries) {
    fg.geometry.dispose();
  }

  return { glb, mesh };
}
