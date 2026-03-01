/** Render Config data model — all fields are required at runtime. */
export interface RenderConfig {
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;
  fogDensity: number;
}

/** Default values matching the game's HDR threshold bloom settings. */
export const DEFAULT_RENDER_CONFIG: Readonly<RenderConfig> = {
  bloomStrength: 3.5,
  bloomRadius: 0.1,
  bloomThreshold: 1.0,
  fogDensity: 0.012,
};

/** Clamp a number to [min, max]. */
function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Deserialize raw JSON (from disk or API) into a validated RenderConfig.
 * Missing fields get defaults; out-of-range values are clamped.
 */
export function deserializeRenderConfig(json: unknown): RenderConfig {
  const obj = (json && typeof json === "object" && !Array.isArray(json)) ? json as Record<string, unknown> : {};

  const num = (key: string, fallback: number): number => {
    const v = obj[key];
    return typeof v === "number" && Number.isFinite(v) ? v : fallback;
  };

  return {
    bloomStrength: clamp(num("bloomStrength", DEFAULT_RENDER_CONFIG.bloomStrength), 0, 10),
    bloomRadius: clamp(num("bloomRadius", DEFAULT_RENDER_CONFIG.bloomRadius), 0, 2),
    bloomThreshold: clamp(num("bloomThreshold", DEFAULT_RENDER_CONFIG.bloomThreshold), 0, 3),
    fogDensity: clamp(num("fogDensity", DEFAULT_RENDER_CONFIG.fogDensity), 0, 0.1),
  };
}

/**
 * Serialize a RenderConfig for saving to disk.
 */
export function serializeRenderConfig(config: RenderConfig): Record<string, number> {
  return {
    bloomStrength: config.bloomStrength,
    bloomRadius: config.bloomRadius,
    bloomThreshold: config.bloomThreshold,
    fogDensity: config.fogDensity,
  };
}
