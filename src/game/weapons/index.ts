import { PhotonSlash } from "./photon-slash.js";
import { HomingSpark } from "./homing-spark.js";
import { VectorDart } from "./vector-dart.js";
import { OrbitalCore } from "./orbital-core.js";
import { LumenAura } from "./lumen-aura.js";
import { StaticStrike } from "./static-strike.js";
import { PrismSpike } from "./prism-spike.js";
import { PlasmaDropWeapon } from "./plasma-drop.js";
import { EchoBoomerang } from "./echo-boomerang.js";
import { NovaArc } from "./nova-arc.js";
import { KineticFragment } from "./kinetic-fragment.js";
import { SolarSentinel } from "./solar-sentinel.js";
import { LunarSentinel } from "./lunar-sentinel.js";

export type { IWeapon, WeaponCtx } from "./shared.js";
export { BOUND } from "./shared.js";

export function createWeapons() {
  return [
    new PhotonSlash(),
    new HomingSpark(),
    new VectorDart(),
    new OrbitalCore(),
    new LumenAura(),
    new StaticStrike(),
    new PrismSpike(),
    new PlasmaDropWeapon(),
    new EchoBoomerang(),
    new NovaArc(),
    new KineticFragment(),
    new SolarSentinel(),
    new LunarSentinel(),
  ];
}
