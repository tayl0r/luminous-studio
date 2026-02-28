import * as THREE from "three";

// ─── Origin axis gizmo — XYZ indicator at the origin ─────────────────────────

export class OriginAxes {
  readonly group: THREE.Group;

  constructor() {
    this.group = new THREE.Group();
    this.group.name = "OriginAxes";

    const axes: [THREE.ColorRepresentation, THREE.Vector3][] = [
      [0xff0000, new THREE.Vector3(3, 0, 0)],
      [0x00ff00, new THREE.Vector3(0, 3, 0)],
      [0x0000ff, new THREE.Vector3(0, 0, 3)],
    ];

    for (const [color, end] of axes) {
      const geometry = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        end,
      ]);
      const material = new THREE.LineBasicMaterial({
        color,
        depthTest: false,
      });
      this.group.add(new THREE.Line(geometry, material));
    }
  }

  dispose(): void {
    for (const child of this.group.children) {
      const line = child as THREE.Line;
      line.geometry.dispose();
      (line.material as THREE.Material).dispose();
    }
  }
}
