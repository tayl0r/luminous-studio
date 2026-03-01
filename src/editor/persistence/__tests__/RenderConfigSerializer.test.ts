import { describe, it, expect } from "vitest";
import {
  deserializeRenderConfig,
  serializeRenderConfig,
  DEFAULT_RENDER_CONFIG,
  RenderConfig,
} from "../RenderConfigSerializer";

describe("RenderConfigSerializer", () => {
  describe("deserializeRenderConfig", () => {
    it("returns defaults for empty object", () => {
      const result = deserializeRenderConfig({});
      expect(result).toEqual(DEFAULT_RENDER_CONFIG);
    });

    it("passes through valid values", () => {
      const input = { bloomStrength: 5, bloomRadius: 1.0, bloomThreshold: 2.0, fogDensity: 0.05 };
      const result = deserializeRenderConfig(input);
      expect(result).toEqual(input);
    });

    it("clamps out-of-range values", () => {
      const result = deserializeRenderConfig({
        bloomStrength: 999,
        bloomRadius: -5,
        bloomThreshold: 100,
        fogDensity: 1,
      });
      expect(result).toEqual({
        bloomStrength: 10,
        bloomRadius: 0,
        bloomThreshold: 3,
        fogDensity: 0.1,
      });
    });

    it("handles non-object input gracefully", () => {
      expect(deserializeRenderConfig(null)).toEqual(DEFAULT_RENDER_CONFIG);
      expect(deserializeRenderConfig(undefined)).toEqual(DEFAULT_RENDER_CONFIG);
      expect(deserializeRenderConfig("hello")).toEqual(DEFAULT_RENDER_CONFIG);
      expect(deserializeRenderConfig(42)).toEqual(DEFAULT_RENDER_CONFIG);
      expect(deserializeRenderConfig([1, 2, 3])).toEqual(DEFAULT_RENDER_CONFIG);
    });

    it("ignores extra keys", () => {
      const input = { bloomStrength: 2, extra: "ignored", nested: { foo: 1 } };
      const result = deserializeRenderConfig(input);
      expect(result.bloomStrength).toBe(2);
      expect(result).not.toHaveProperty("extra");
      expect(result).not.toHaveProperty("nested");
    });
  });

  describe("serializeRenderConfig", () => {
    it("round-trips serialize then deserialize", () => {
      const config: RenderConfig = { bloomStrength: 4, bloomRadius: 0.5, bloomThreshold: 1.5, fogDensity: 0.02 };
      const serialized = serializeRenderConfig(config);
      const deserialized = deserializeRenderConfig(serialized);
      expect(deserialized).toEqual(config);
    });
  });
});
