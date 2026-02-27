import { SolarSentinel } from "./solar-sentinel.js";

export class LunarSentinel extends SolarSentinel {
  name = "LUNAR SENTINEL";

  constructor() {
    super();
    this.orbitDir = 1; // CCW
    this.startAngle = Math.PI;
    this.color = 0x6600ff;
    this.emissive = 0x4400cc;
  }
}
