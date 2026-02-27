import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { Grid } from "../Grid";

describe("Grid", () => {
  it("creates a visible grid helper", () => {
    const grid = new Grid();
    expect(grid.helper).toBeDefined();
    expect(grid.helper.visible).toBe(true);
  });

  it("toggle() hides a visible grid and returns false", () => {
    const grid = new Grid();
    const result = grid.toggle();
    expect(result).toBe(false);
    expect(grid.helper.visible).toBe(false);
  });

  it("toggle() shows a hidden grid and returns true", () => {
    const grid = new Grid();
    grid.toggle(); // hide
    const result = grid.toggle(); // show
    expect(result).toBe(true);
    expect(grid.helper.visible).toBe(true);
  });

  it("grid material is transparent with correct opacity", () => {
    const grid = new Grid();
    const mat = grid.helper.material as THREE.Material;
    expect(mat.transparent).toBe(true);
    expect(mat.opacity).toBeCloseTo(0.35);
  });
});
