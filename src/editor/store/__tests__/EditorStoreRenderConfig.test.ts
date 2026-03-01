import { describe, it, expect, vi, beforeEach } from "vitest";
import { EditorStore } from "../EditorStore";
import { EditorScene } from "../../scene/EditorScene";
import { DEFAULT_RENDER_CONFIG } from "../../persistence/RenderConfigSerializer";

describe("EditorStore — Render Config", () => {
  let store: EditorStore;

  beforeEach(() => {
    const scene = new EditorScene();
    store = new EditorStore(scene);
  });

  // ─── Initial state ──────────────────────────────────────────────────────

  it("has no active render config initially", () => {
    expect(store.activeRenderConfig).toBeNull();
    expect(store.activeRenderConfigName).toBeNull();
  });

  // ─── loadRenderConfig ───────────────────────────────────────────────────

  it("loads a render config with valid data", () => {
    const data = { bloomStrength: 2.0, bloomRadius: 0.5, bloomThreshold: 0.8, fogDensity: 0.02 };
    store.loadRenderConfig("test-config", data);

    expect(store.activeRenderConfigName).toBe("test-config");
    expect(store.activeRenderConfig).toEqual(data);
  });

  it("validates and fills defaults for missing fields", () => {
    store.loadRenderConfig("partial", { bloomStrength: 1.5 });

    expect(store.activeRenderConfig!.bloomStrength).toBe(1.5);
    expect(store.activeRenderConfig!.bloomRadius).toBe(DEFAULT_RENDER_CONFIG.bloomRadius);
    expect(store.activeRenderConfig!.bloomThreshold).toBe(DEFAULT_RENDER_CONFIG.bloomThreshold);
    expect(store.activeRenderConfig!.fogDensity).toBe(DEFAULT_RENDER_CONFIG.fogDensity);
  });

  it("clamps out-of-range values on load", () => {
    store.loadRenderConfig("clamped", { bloomStrength: 999, bloomRadius: -5, bloomThreshold: 100, fogDensity: 1 });

    expect(store.activeRenderConfig!.bloomStrength).toBe(10);
    expect(store.activeRenderConfig!.bloomRadius).toBe(0);
    expect(store.activeRenderConfig!.bloomThreshold).toBe(3);
    expect(store.activeRenderConfig!.fogDensity).toBe(0.1);
  });

  it("fires notify on load", () => {
    const listener = vi.fn();
    store.subscribe(listener);

    store.loadRenderConfig("test", {});
    expect(listener).toHaveBeenCalled();
  });

  // ─── updateRenderConfig ─────────────────────────────────────────────────

  it("updates individual fields", () => {
    store.loadRenderConfig("test", { bloomStrength: 2.0, bloomRadius: 0.3, bloomThreshold: 1.0, fogDensity: 0.01 });

    store.updateRenderConfig({ bloomStrength: 5.0 });

    expect(store.activeRenderConfig!.bloomStrength).toBe(5.0);
    expect(store.activeRenderConfig!.bloomRadius).toBe(0.3); // unchanged
  });

  it("is a no-op when no config is active", () => {
    const listener = vi.fn();
    store.subscribe(listener);

    store.updateRenderConfig({ bloomStrength: 1.0 });

    expect(listener).not.toHaveBeenCalled();
    expect(store.activeRenderConfig).toBeNull();
  });

  // ─── setActiveRenderConfigName ──────────────────────────────────────────

  it("updates the config name and fires notify", () => {
    store.loadRenderConfig("original", {});
    const listener = vi.fn();
    store.subscribe(listener);

    store.setActiveRenderConfigName("renamed");

    expect(store.activeRenderConfigName).toBe("renamed");
    expect(listener).toHaveBeenCalled();
  });

  // ─── clearRenderConfig ──────────────────────────────────────────────────

  it("clears the active config", () => {
    store.loadRenderConfig("test", { bloomStrength: 2.0, bloomRadius: 0.3, bloomThreshold: 1.0, fogDensity: 0.01 });

    store.clearRenderConfig();

    expect(store.activeRenderConfig).toBeNull();
    expect(store.activeRenderConfigName).toBeNull();
  });

  it("fires notify on clear", () => {
    store.loadRenderConfig("test", {});
    const listener = vi.fn();
    store.subscribe(listener);

    store.clearRenderConfig();
    expect(listener).toHaveBeenCalled();
  });

  // ─── saveRenderConfig ───────────────────────────────────────────────────

  it("returns false when no config is active", async () => {
    const result = await store.saveRenderConfig();
    expect(result).toBe(false);
  });

  it("calls the API and returns true on success", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve({ success: true }) });

    store.loadRenderConfig("my-config", { bloomStrength: 2.0, bloomRadius: 0.3, bloomThreshold: 1.0, fogDensity: 0.01 });
    const result = await store.saveRenderConfig();

    expect(result).toBe(true);
    expect(globalThis.fetch).toHaveBeenCalledWith(
      "/api/objects/save",
      expect.objectContaining({
        method: "POST",
        body: expect.stringContaining("my-config"),
      }),
    );
  });

  it("returns false and logs error on API failure", async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new Error("Network error"));
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    store.loadRenderConfig("failing", {});
    const result = await store.saveRenderConfig();

    expect(result).toBe(false);
    expect(consoleSpy).toHaveBeenCalledWith("Failed to save render config:", expect.any(Error));
    consoleSpy.mockRestore();
  });
});
