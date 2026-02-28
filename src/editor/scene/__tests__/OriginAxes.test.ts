import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { OriginAxes } from "../OriginAxes";

describe("OriginAxes", () => {
  it("group has 3 children", () => {
    const axes = new OriginAxes();
    expect(axes.group.children).toHaveLength(3);
  });

  it("children are THREE.Line instances", () => {
    const axes = new OriginAxes();
    for (const child of axes.group.children) {
      expect(child).toBeInstanceOf(THREE.Line);
    }
  });

  it("axes have correct colors (red, green, blue)", () => {
    const axes = new OriginAxes();
    const colors = axes.group.children.map((child) => {
      const line = child as THREE.Line;
      return (line.material as THREE.LineBasicMaterial).color.getHex();
    });
    expect(colors).toEqual([0xff0000, 0x00ff00, 0x0000ff]);
  });

  it("materials have depthTest disabled", () => {
    const axes = new OriginAxes();
    for (const child of axes.group.children) {
      const line = child as THREE.Line;
      expect((line.material as THREE.Material).depthTest).toBe(false);
    }
  });

  it("dispose() does not throw", () => {
    const axes = new OriginAxes();
    expect(() => axes.dispose()).not.toThrow();
  });
});
