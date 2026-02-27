import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import * as THREE from "three";
import type { PrefabNode } from "../../primitives/types";
import { createObject3D, buildSceneGraph } from "../../primitives/PrimitiveFactory";
import {
  hexToRgb,
  flattenTree,
  injectVertexColors,
  mergeAllGeometries,
  createBakedMaterial,
  type FlattenedGeometry,
} from "../BakingPipeline";

// ─── hexToRgb ─────────────────────────────────────────────────────────────────

describe("hexToRgb", () => {
  it("parses #ff0000 to [1, 0, 0]", () => {
    const [r, g, b] = hexToRgb("#ff0000");
    expect(r).toBeCloseTo(1);
    expect(g).toBeCloseTo(0);
    expect(b).toBeCloseTo(0);
  });

  it("parses #00ff00 to [0, 1, 0]", () => {
    const [r, g, b] = hexToRgb("#00ff00");
    expect(r).toBeCloseTo(0);
    expect(g).toBeCloseTo(1);
    expect(b).toBeCloseTo(0);
  });

  it("parses #0000ff to [0, 0, 1]", () => {
    const [r, g, b] = hexToRgb("#0000ff");
    expect(r).toBeCloseTo(0);
    expect(g).toBeCloseTo(0);
    expect(b).toBeCloseTo(1);
  });

  it("parses #ffffff to [1, 1, 1]", () => {
    const [r, g, b] = hexToRgb("#ffffff");
    expect(r).toBeCloseTo(1);
    expect(g).toBeCloseTo(1);
    expect(b).toBeCloseTo(1);
  });

  it("parses #000000 to [0, 0, 0]", () => {
    const [r, g, b] = hexToRgb("#000000");
    expect(r).toBeCloseTo(0);
    expect(g).toBeCloseTo(0);
    expect(b).toBeCloseTo(0);
  });

  it("handles hex without # prefix", () => {
    const [r, g, b] = hexToRgb("ff00ff");
    expect(r).toBeCloseTo(1);
    expect(g).toBeCloseTo(0);
    expect(b).toBeCloseTo(1);
  });

  it("returns fallback magenta for invalid hex", () => {
    const [r, g, b] = hexToRgb("not-a-color");
    expect(r).toBeCloseTo(1);
    expect(g).toBeCloseTo(0);
    expect(b).toBeCloseTo(1);
  });

  it("parses #808080 to approximately [0.502, 0.502, 0.502]", () => {
    const [r, g, b] = hexToRgb("#808080");
    expect(r).toBeCloseTo(0.502, 2);
    expect(g).toBeCloseTo(0.502, 2);
    expect(b).toBeCloseTo(0.502, 2);
  });
});

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makePrefabTree(): { root: PrefabNode; sceneObjects: Map<string, THREE.Object3D> } {
  const root: PrefabNode = {
    id: "root-1",
    name: "Root",
    type: "transform",
    transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    children: [
      {
        id: "cube-1",
        name: "RedCube",
        type: "cube",
        transform: { position: [2, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        color: "#ff0000",
        luminance: 0.5,
        opacity: 1,
        geometryParams: { width: 1, height: 1, depth: 1 },
        children: [],
      },
      {
        id: "sphere-1",
        name: "GreenSphere",
        type: "sphere",
        transform: { position: [0, 2, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        color: "#00ff00",
        luminance: 0.8,
        opacity: 1,
        geometryParams: { segments: 8 },
        children: [],
      },
    ],
  };

  const { objectMap } = buildSceneGraph(root);
  return { root, sceneObjects: objectMap };
}

function makeEmptyTree(): { root: PrefabNode; sceneObjects: Map<string, THREE.Object3D> } {
  const root: PrefabNode = {
    id: "root-empty",
    name: "Root",
    type: "transform",
    transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    children: [],
  };

  const { objectMap } = buildSceneGraph(root);
  return { root, sceneObjects: objectMap };
}

function makeNestedTree(): { root: PrefabNode; sceneObjects: Map<string, THREE.Object3D> } {
  const root: PrefabNode = {
    id: "root-nested",
    name: "Root",
    type: "transform",
    transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [2, 2, 2] },
    children: [
      {
        id: "group-1",
        name: "Group",
        type: "transform",
        transform: { position: [3, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        children: [
          {
            id: "cube-nested",
            name: "NestedCube",
            type: "cube",
            transform: { position: [1, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
            color: "#0000ff",
            luminance: 0.3,
            opacity: 1,
            geometryParams: { width: 1, height: 1, depth: 1 },
            children: [],
          },
        ],
      },
    ],
  };

  const { objectMap } = buildSceneGraph(root);
  return { root, sceneObjects: objectMap };
}

// ─── flattenTree ──────────────────────────────────────────────────────────────

describe("flattenTree", () => {
  it("returns one FlattenedGeometry per primitive node", () => {
    const { root, sceneObjects } = makePrefabTree();
    const result = flattenTree(root, sceneObjects);
    expect(result).toHaveLength(2);
  });

  it("skips transform-only nodes", () => {
    const { root, sceneObjects } = makePrefabTree();
    const result = flattenTree(root, sceneObjects);
    // All results should have non-null geometry
    for (const fg of result) {
      expect(fg.geometry).toBeDefined();
      expect(fg.geometry.getAttribute("position")).toBeDefined();
    }
  });

  it("returns empty array for an empty tree", () => {
    const { root, sceneObjects } = makeEmptyTree();
    const result = flattenTree(root, sceneObjects);
    expect(result).toHaveLength(0);
  });

  it("preserves color and luminance from the node", () => {
    const { root, sceneObjects } = makePrefabTree();
    const result = flattenTree(root, sceneObjects);
    expect(result[0].color).toBe("#ff0000");
    expect(result[0].luminance).toBe(0.5);
    expect(result[1].color).toBe("#00ff00");
    expect(result[1].luminance).toBe(0.8);
  });

  it("bakes world transform into vertex positions (translation)", () => {
    const { root, sceneObjects } = makePrefabTree();
    const result = flattenTree(root, sceneObjects);

    // The cube at [2, 0, 0] should have its geometry shifted
    const posAttr = result[0].geometry.getAttribute("position");
    // Check that at least one vertex has x close to 2 (the center of the cube at x=2)
    let foundShifted = false;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      // BoxGeometry vertices range from -0.5 to +0.5, shifted by 2 -> 1.5 to 2.5
      if (x >= 1.4 && x <= 2.6) {
        foundShifted = true;
        break;
      }
    }
    expect(foundShifted).toBe(true);
  });

  it("bakes nested parent transforms into vertex positions", () => {
    const { root, sceneObjects } = makeNestedTree();
    const result = flattenTree(root, sceneObjects);
    expect(result).toHaveLength(1);

    // Root scale=2, group at [3,0,0], cube at [1,0,0]
    // World position of cube center: scale(2) * (3 + 1) = 8
    // The cube geometry has verts at -0.5..+0.5, scaled by 2 -> -1..+1 around center 8
    // So we expect vertices near x=7..9
    const posAttr = result[0].geometry.getAttribute("position");
    let foundDeepNested = false;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      if (x >= 6.5 && x <= 9.5) {
        foundDeepNested = true;
        break;
      }
    }
    expect(foundDeepNested).toBe(true);
  });

  it("clones geometry (does not modify the original scene object)", () => {
    const { root, sceneObjects } = makePrefabTree();
    const originalMesh = sceneObjects.get("cube-1") as THREE.Mesh;
    const originalPosAttr = originalMesh.geometry.getAttribute("position");
    const originalX0 = originalPosAttr.getX(0);

    flattenTree(root, sceneObjects);

    // Original geometry should be unchanged
    const afterPosAttr = originalMesh.geometry.getAttribute("position");
    expect(afterPosAttr.getX(0)).toBeCloseTo(originalX0);
  });
});

// ─── injectVertexColors ───────────────────────────────────────────────────────

describe("injectVertexColors", () => {
  it("adds a 'color' attribute to each geometry", () => {
    const { root, sceneObjects } = makePrefabTree();
    const flat = flattenTree(root, sceneObjects);
    injectVertexColors(flat);

    for (const fg of flat) {
      const colorAttr = fg.geometry.getAttribute("color");
      expect(colorAttr).toBeDefined();
      expect(colorAttr.itemSize).toBe(3);
    }
  });

  it("sets color to rgb * luminance", () => {
    const { root, sceneObjects } = makePrefabTree();
    const flat = flattenTree(root, sceneObjects);
    injectVertexColors(flat);

    // First entry: #ff0000, luminance=0.5 => rgb = [1*0.5, 0*0.5, 0*0.5] = [0.5, 0, 0]
    const colorAttr0 = flat[0].geometry.getAttribute("color");
    expect(colorAttr0.getX(0)).toBeCloseTo(0.5);
    expect(colorAttr0.getY(0)).toBeCloseTo(0);
    expect(colorAttr0.getZ(0)).toBeCloseTo(0);

    // Second entry: #00ff00, luminance=0.8 => rgb = [0, 0.8, 0]
    const colorAttr1 = flat[1].geometry.getAttribute("color");
    expect(colorAttr1.getX(0)).toBeCloseTo(0);
    expect(colorAttr1.getY(0)).toBeCloseTo(0.8);
    expect(colorAttr1.getZ(0)).toBeCloseTo(0);
  });

  it("sets the same color for all vertices of a geometry", () => {
    const { root, sceneObjects } = makePrefabTree();
    const flat = flattenTree(root, sceneObjects);
    injectVertexColors(flat);

    const colorAttr = flat[0].geometry.getAttribute("color");
    const r0 = colorAttr.getX(0);
    const g0 = colorAttr.getY(0);
    const b0 = colorAttr.getZ(0);

    for (let i = 1; i < colorAttr.count; i++) {
      expect(colorAttr.getX(i)).toBeCloseTo(r0);
      expect(colorAttr.getY(i)).toBeCloseTo(g0);
      expect(colorAttr.getZ(i)).toBeCloseTo(b0);
    }
  });

  it("handles luminance=0 by setting all vertex colors to 0", () => {
    const flat: FlattenedGeometry[] = [{
      geometry: new THREE.BoxGeometry(1, 1, 1),
      color: "#ff0000",
      luminance: 0,
    }];
    injectVertexColors(flat);

    const colorAttr = flat[0].geometry.getAttribute("color");
    for (let i = 0; i < colorAttr.count; i++) {
      expect(colorAttr.getX(i)).toBeCloseTo(0);
      expect(colorAttr.getY(i)).toBeCloseTo(0);
      expect(colorAttr.getZ(i)).toBeCloseTo(0);
    }
  });

  it("handles luminance=1 by using full color values", () => {
    const flat: FlattenedGeometry[] = [{
      geometry: new THREE.BoxGeometry(1, 1, 1),
      color: "#ff8040",
      luminance: 1,
    }];
    injectVertexColors(flat);

    const [r, g, b] = hexToRgb("#ff8040");
    const colorAttr = flat[0].geometry.getAttribute("color");
    expect(colorAttr.getX(0)).toBeCloseTo(r);
    expect(colorAttr.getY(0)).toBeCloseTo(g);
    expect(colorAttr.getZ(0)).toBeCloseTo(b);
  });
});

// ─── mergeAllGeometries ───────────────────────────────────────────────────────

describe("mergeAllGeometries", () => {
  it("merges two geometries into one", () => {
    const { root, sceneObjects } = makePrefabTree();
    const flat = flattenTree(root, sceneObjects);
    injectVertexColors(flat);

    const merged = mergeAllGeometries(flat);
    expect(merged).toBeDefined();

    // Total vertex count should be the sum of individual vertex counts
    const expectedVertexCount = flat.reduce(
      (sum, fg) => sum + fg.geometry.getAttribute("position").count,
      0,
    );
    expect(merged.getAttribute("position").count).toBe(expectedVertexCount);
  });

  it("preserves 'color' attribute in merged geometry", () => {
    const { root, sceneObjects } = makePrefabTree();
    const flat = flattenTree(root, sceneObjects);
    injectVertexColors(flat);

    const merged = mergeAllGeometries(flat);
    const colorAttr = merged.getAttribute("color");
    expect(colorAttr).toBeDefined();
    expect(colorAttr.itemSize).toBe(3);
  });

  it("throws when given an empty array", () => {
    expect(() => mergeAllGeometries([])).toThrow("No primitive nodes to bake");
  });

  it("works with a single geometry", () => {
    const flat: FlattenedGeometry[] = [{
      geometry: new THREE.BoxGeometry(1, 1, 1),
      color: "#ff0000",
      luminance: 0.5,
    }];
    injectVertexColors(flat);

    const merged = mergeAllGeometries(flat);
    expect(merged).toBeDefined();
    expect(merged.getAttribute("position").count).toBe(
      flat[0].geometry.getAttribute("position").count,
    );
  });
});

// ─── createBakedMaterial ──────────────────────────────────────────────────────

describe("createBakedMaterial", () => {
  it("creates a MeshStandardMaterial with vertexColors enabled", () => {
    const mat = createBakedMaterial();
    expect(mat).toBeInstanceOf(THREE.MeshStandardMaterial);
    expect(mat.vertexColors).toBe(true);
  });

  it("has emissive set to white", () => {
    const mat = createBakedMaterial();
    expect(mat.emissive.getHex()).toBe(0xffffff);
  });

  it("has emissiveIntensity set to 1.0", () => {
    const mat = createBakedMaterial();
    expect(mat.emissiveIntensity).toBe(1.0);
  });
});
