import * as THREE from "three";
import { CSS2DObject } from "three/examples/jsm/renderers/CSS2DRenderer.js";

export function glowMat(color: number, intensity = 5) {
  return new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).multiplyScalar(intensity),
  });
}

export function makeLabel(text: string, yOffset: number): CSS2DObject {
  const div = document.createElement("div");
  div.textContent = text;
  Object.assign(div.style, {
    fontFamily: "monospace",
    fontSize: "11px",
    color: "#ffdd44",
    textShadow: "0 0 8px #ffaa00",
    letterSpacing: "2px",
    textTransform: "uppercase",
    textAlign: "center",
    whiteSpace: "nowrap",
  });
  const label = new CSS2DObject(div);
  label.position.y = yOffset;
  return label;
}
