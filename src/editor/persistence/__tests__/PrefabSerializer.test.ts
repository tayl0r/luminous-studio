import { describe, it, expect } from "vitest";
import { serialize, deserialize } from "../PrefabSerializer";
import type { PrefabNode } from "../../primitives/types";
import { createDefaultNode } from "../../primitives/types";

/**
 * Round-trip tests for PrefabSerializer.
 *
 * The critical invariant: deserialize(serialize(node)) must produce
 * an identical PrefabNode tree (same IDs, same properties, same structure).
 */

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Deep-compare two PrefabNode trees, checking all properties.
 * Throws if they differ.
 */
function assertNodesEqual(a: PrefabNode, b: PrefabNode): void {
  expect(b.id).toBe(a.id);
  expect(b.name).toBe(a.name);
  expect(b.type).toBe(a.type);
  expect(b.transform.position).toEqual(a.transform.position);
  expect(b.transform.rotation).toEqual(a.transform.rotation);
  expect(b.transform.scale).toEqual(a.transform.scale);
  expect(b.color).toBe(a.color);
  expect(b.luminance).toBe(a.luminance);
  expect(b.opacity).toBe(a.opacity);
  expect(b.geometryParams).toEqual(a.geometryParams);
  expect(b.children.length).toBe(a.children.length);
  for (let i = 0; i < a.children.length; i++) {
    assertNodesEqual(a.children[i], b.children[i]);
  }
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("PrefabSerializer", () => {
  // ── Simple round-trip ─────────────────────────────────────────────────

  describe("simple node round-trip", () => {
    it("serialize then deserialize a single transform node produces identical result", () => {
      const node: PrefabNode = {
        id: "root-abc",
        name: "Root",
        type: "transform",
        transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        children: [],
      };

      const result = deserialize(serialize(node));
      assertNodesEqual(node, result);
    });

    it("serialize then deserialize a single cube node with all properties", () => {
      const node: PrefabNode = {
        id: "cube-1",
        name: "MyCube",
        type: "cube",
        transform: { position: [1, 2, 3], rotation: [45, 90, 0], scale: [2, 2, 2] },
        color: "#ff00ff",
        luminance: 0.5,
        opacity: 0.8,
        geometryParams: { width: 2, height: 3, depth: 4 },
        children: [],
      };

      const result = deserialize(serialize(node));
      assertNodesEqual(node, result);
    });
  });

  // ── Nested hierarchy round-trip ───────────────────────────────────────

  describe("nested hierarchy round-trip", () => {
    it("preserves parent-child structure through round-trip", () => {
      const tree: PrefabNode = {
        id: "root-1",
        name: "Root",
        type: "transform",
        transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        children: [
          {
            id: "group-1",
            name: "Group",
            type: "transform",
            transform: { position: [5, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
            children: [
              {
                id: "cube-1",
                name: "NestedCube",
                type: "cube",
                transform: { position: [0, 1, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
                color: "#00ff00",
                luminance: 0.3,
                opacity: 1,
                geometryParams: { width: 1, height: 1, depth: 1 },
                children: [],
              },
            ],
          },
          {
            id: "sphere-1",
            name: "TopSphere",
            type: "sphere",
            transform: { position: [-5, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
            color: "#0000ff",
            luminance: 0.7,
            opacity: 0.5,
            geometryParams: { segments: 32 },
            children: [],
          },
        ],
      };

      const result = deserialize(serialize(tree));
      assertNodesEqual(tree, result);
    });

    it("deeply nested hierarchy (3+ levels) survives round-trip", () => {
      const tree: PrefabNode = {
        id: "r",
        name: "Root",
        type: "transform",
        transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        children: [
          {
            id: "l1",
            name: "Level1",
            type: "transform",
            transform: { position: [1, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
            children: [
              {
                id: "l2",
                name: "Level2",
                type: "transform",
                transform: { position: [2, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
                children: [
                  {
                    id: "l3",
                    name: "Level3Cube",
                    type: "cube",
                    transform: { position: [3, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
                    color: "#ffffff",
                    luminance: 1,
                    opacity: 1,
                    geometryParams: { width: 1, height: 1, depth: 1 },
                    children: [],
                  },
                ],
              },
            ],
          },
        ],
      };

      const result = deserialize(serialize(tree));
      assertNodesEqual(tree, result);
    });
  });

  // ── All node properties survive round-trip ────────────────────────────

  describe("all node properties survive round-trip", () => {
    it("type is preserved", () => {
      const node = createDefaultNode("sphere");
      const result = deserialize(serialize(node));
      expect(result.type).toBe("sphere");
    });

    it("name is preserved", () => {
      const node = createDefaultNode("cube", "CustomName");
      const result = deserialize(serialize(node));
      expect(result.name).toBe("CustomName");
    });

    it("id is preserved", () => {
      const node = createDefaultNode("cube");
      const result = deserialize(serialize(node));
      expect(result.id).toBe(node.id);
    });

    it("transform.position is preserved", () => {
      const node = createDefaultNode("cube");
      node.transform.position = [10.5, -3.2, 7.8];
      const result = deserialize(serialize(node));
      expect(result.transform.position).toEqual([10.5, -3.2, 7.8]);
    });

    it("transform.rotation is preserved", () => {
      const node = createDefaultNode("cube");
      node.transform.rotation = [45, 90, 180];
      const result = deserialize(serialize(node));
      expect(result.transform.rotation).toEqual([45, 90, 180]);
    });

    it("transform.scale is preserved", () => {
      const node = createDefaultNode("cube");
      node.transform.scale = [2.5, 0.5, 3];
      const result = deserialize(serialize(node));
      expect(result.transform.scale).toEqual([2.5, 0.5, 3]);
    });

    it("geometryParams is preserved", () => {
      const node = createDefaultNode("column");
      // column has: radiusTop, radiusBottom, height, segments
      const result = deserialize(serialize(node));
      expect(result.geometryParams).toEqual(node.geometryParams);
    });

    it("color is preserved", () => {
      const node = createDefaultNode("cube");
      node.color = "#aabbcc";
      const result = deserialize(serialize(node));
      expect(result.color).toBe("#aabbcc");
    });

    it("luminance is preserved", () => {
      const node = createDefaultNode("cube");
      node.luminance = 0.75;
      const result = deserialize(serialize(node));
      expect(result.luminance).toBe(0.75);
    });

    it("opacity is preserved", () => {
      const node = createDefaultNode("cube");
      node.opacity = 0.33;
      const result = deserialize(serialize(node));
      expect(result.opacity).toBe(0.33);
    });
  });

  // ── All 6 types survive round-trip ────────────────────────────────────

  describe("all 13 node types survive round-trip", () => {
    const types = ["transform", "cube", "sphere", "plane", "pyramid", "column", "cone", "torus", "capsule", "ring", "torusKnot", "wedge", "icosphere"] as const;

    for (const type of types) {
      it(`${type} type survives round-trip`, () => {
        const node = createDefaultNode(type);
        const result = deserialize(serialize(node));
        assertNodesEqual(node, result);
      });
    }
  });

  // ── Edge cases ────────────────────────────────────────────────────────

  describe("edge cases", () => {
    it("empty children array is preserved", () => {
      const node: PrefabNode = {
        id: "empty-node",
        name: "Empty",
        type: "transform",
        transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        children: [],
      };

      const result = deserialize(serialize(node));
      expect(result.children).toEqual([]);
    });

    it("node without optional fields (no color, luminance, opacity, geometryParams)", () => {
      const node: PrefabNode = {
        id: "bare-transform",
        name: "Bare",
        type: "transform",
        transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        children: [],
      };

      const result = deserialize(serialize(node));
      expect(result.color).toBeUndefined();
      expect(result.luminance).toBeUndefined();
      expect(result.opacity).toBeUndefined();
      expect(result.geometryParams).toBeUndefined();
    });

    it("deserialize handles null input gracefully", () => {
      const result = deserialize(null);
      expect(result.type).toBe("transform");
      expect(result.name).toBe("Root");
      expect(result.children).toEqual([]);
    });

    it("deserialize handles undefined input gracefully", () => {
      const result = deserialize(undefined);
      expect(result.type).toBe("transform");
      expect(result.name).toBe("Root");
      expect(result.children).toEqual([]);
    });

    it("deserialize handles empty object gracefully", () => {
      const result = deserialize({});
      expect(result.type).toBe("transform");
      expect(result.name).toBe("Root");
    });

    it("deserialize handles { root: ... } envelope", () => {
      const node = createDefaultNode("cube");
      const serialized = serialize(node);
      const envelope = { root: serialized };

      const result = deserialize(envelope);
      assertNodesEqual(node, result);
    });

    it("deserialize provides default values for missing transform fields", () => {
      const partial = {
        id: "partial-1",
        name: "Partial",
        type: "cube",
        transform: {},
        children: [],
      };

      const result = deserialize(partial);
      expect(result.transform.position).toEqual([0, 0, 0]);
      expect(result.transform.rotation).toEqual([0, 0, 0]);
      expect(result.transform.scale).toEqual([1, 1, 1]);
    });

    it("deserialize provides default values for missing transform object", () => {
      const partial = {
        id: "no-transform",
        name: "NoTransform",
        type: "cube",
        children: [],
      };

      const result = deserialize(partial);
      expect(result.transform.position).toEqual([0, 0, 0]);
      expect(result.transform.rotation).toEqual([0, 0, 0]);
      expect(result.transform.scale).toEqual([1, 1, 1]);
    });

    it("deserialize assigns new UUID when id is missing", () => {
      const partial = {
        name: "NoId",
        type: "cube",
        transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        children: [],
      };

      const result = deserialize(partial);
      expect(result.id).toBeTruthy();
      expect(typeof result.id).toBe("string");
    });

    it("deserialize defaults invalid type to transform", () => {
      const partial = {
        id: "bad-type",
        name: "BadType",
        type: "invalid_type",
        transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        children: [],
      };

      const result = deserialize(partial);
      expect(result.type).toBe("transform");
    });

    it("zero values for transform are preserved (not replaced by defaults)", () => {
      const node: PrefabNode = {
        id: "zero-test",
        name: "ZeroTest",
        type: "cube",
        transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [0, 0, 0] },
        color: "#000000",
        luminance: 0,
        opacity: 0,
        children: [],
      };

      const result = deserialize(serialize(node));
      expect(result.transform.scale).toEqual([0, 0, 0]);
      expect(result.luminance).toBe(0);
      expect(result.opacity).toBe(0);
    });

    it("negative transform values are preserved", () => {
      const node: PrefabNode = {
        id: "neg-test",
        name: "NegTest",
        type: "cube",
        transform: { position: [-1, -2, -3], rotation: [-45, -90, -180], scale: [-1, -1, -1] },
        color: "#ff00ff",
        luminance: 0.3,
        opacity: 1,
        children: [],
      };

      const result = deserialize(serialize(node));
      expect(result.transform.position).toEqual([-1, -2, -3]);
      expect(result.transform.rotation).toEqual([-45, -90, -180]);
      expect(result.transform.scale).toEqual([-1, -1, -1]);
    });

    it("round-trip through JSON.stringify/parse preserves fidelity", () => {
      const tree: PrefabNode = {
        id: "json-test",
        name: "JSONRoot",
        type: "transform",
        transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        children: [
          {
            id: "json-cube",
            name: "JSONCube",
            type: "cube",
            transform: { position: [1.5, 2.5, 3.5], rotation: [30, 60, 90], scale: [1, 1, 1] },
            color: "#abcdef",
            luminance: 0.42,
            opacity: 0.99,
            geometryParams: { width: 3, height: 4, depth: 5 },
            children: [],
          },
        ],
      };

      // Simulate actual save/load: serialize -> JSON.stringify -> JSON.parse -> deserialize
      const serialized = serialize(tree);
      const jsonString = JSON.stringify(serialized);
      const parsed = JSON.parse(jsonString);
      const result = deserialize(parsed);

      assertNodesEqual(tree, result);
    });
  });

  // ── serialize output shape ────────────────────────────────────────────

  describe("serialize output", () => {
    it("produces a plain object (JSON-serializable)", () => {
      const node = createDefaultNode("cube");
      const serialized = serialize(node);

      // Should survive JSON round-trip without loss
      const jsonRt = JSON.parse(JSON.stringify(serialized));
      expect(jsonRt).toEqual(serialized);
    });

    it("does not include undefined values in output", () => {
      const node: PrefabNode = {
        id: "clean-output",
        name: "Clean",
        type: "transform",
        transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        children: [],
      };

      const serialized = serialize(node);
      expect("color" in serialized).toBe(false);
      expect("luminance" in serialized).toBe(false);
      expect("opacity" in serialized).toBe(false);
      expect("geometryParams" in serialized).toBe(false);
    });

    it("does not mutate the original node", () => {
      const node = createDefaultNode("cube");
      const originalPos = [...node.transform.position];
      const originalParams = { ...node.geometryParams };

      serialize(node);

      expect(node.transform.position).toEqual(originalPos);
      expect(node.geometryParams).toEqual(originalParams);
    });
  });

  // ── Complex prefab round-trip ─────────────────────────────────────────

  describe("complex prefab round-trip", () => {
    it("complex multi-type hierarchy survives round-trip", () => {
      const tree: PrefabNode = {
        id: "complex-root",
        name: "ComplexPrefab",
        type: "transform",
        transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        children: [
          {
            id: "body-group",
            name: "Body",
            type: "transform",
            transform: { position: [0, 1, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
            children: [
              {
                id: "torso",
                name: "Torso",
                type: "cube",
                transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1.5, 0.5] },
                color: "#886644",
                luminance: 0.2,
                opacity: 1,
                geometryParams: { width: 1, height: 1, depth: 1 },
                children: [],
              },
              {
                id: "head",
                name: "Head",
                type: "sphere",
                transform: { position: [0, 2, 0], rotation: [0, 0, 0], scale: [0.5, 0.5, 0.5] },
                color: "#ffddbb",
                luminance: 0.1,
                opacity: 1,
                geometryParams: { segments: 24 },
                children: [],
              },
            ],
          },
          {
            id: "platform",
            name: "Platform",
            type: "plane",
            transform: { position: [0, 0, 0], rotation: [-90, 0, 0], scale: [3, 3, 1] },
            color: "#333333",
            luminance: 0,
            opacity: 0.9,
            geometryParams: { width: 1, height: 1 },
            children: [],
          },
          {
            id: "hat",
            name: "Hat",
            type: "pyramid",
            transform: { position: [0, 3, 0], rotation: [0, 45, 0], scale: [0.8, 0.8, 0.8] },
            color: "#ff0000",
            luminance: 0.6,
            opacity: 1,
            geometryParams: { radius: 0.5, height: 1 },
            children: [],
          },
          {
            id: "pillar",
            name: "Pillar",
            type: "column",
            transform: { position: [3, 1, 0], rotation: [0, 0, 0], scale: [1, 2, 1] },
            color: "#aaaaaa",
            luminance: 0.15,
            opacity: 1,
            geometryParams: { radiusTop: 0.3, radiusBottom: 0.3, height: 1, segments: 12 },
            children: [],
          },
        ],
      };

      const result = deserialize(serialize(tree));
      assertNodesEqual(tree, result);
    });
  });
});
