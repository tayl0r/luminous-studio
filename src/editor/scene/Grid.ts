import * as THREE from "three";

// ─── Grid helper with toggle visibility ─────────────────────────────────────

const GRID_SIZE = 128;
const GRID_DIVISIONS = 64;
const GRID_COLOR = 0x3300bb;
const GRID_OPACITY = 0.35;

export class Grid {
  readonly helper: THREE.GridHelper;

  constructor() {
    this.helper = new THREE.GridHelper(
      GRID_SIZE,
      GRID_DIVISIONS,
      GRID_COLOR,
      GRID_COLOR,
    );
    (this.helper.material as THREE.Material).opacity = GRID_OPACITY;
    (this.helper.material as THREE.Material).transparent = true;
  }

  /** Toggle grid visibility. Returns new visibility state. */
  toggle(): boolean {
    this.helper.visible = !this.helper.visible;
    return this.helper.visible;
  }
}
