import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  listPrefabs,
  loadPrefab,
  savePrefab,
  duplicatePrefab,
  renamePrefab,
  deletePrefab,
  bakePrefab,
  ApiError,
} from "../ApiClient";

/**
 * Tests for ApiClient — verifies type signatures, fetch calls, and error
 * handling using a mocked global fetch.
 */

// Mock fetch globally
const mockFetch = vi.fn<(...args: unknown[]) => Promise<Response>>();

beforeEach(() => {
  vi.stubGlobal("fetch", mockFetch);
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** Create a mock Response that returns JSON. */
function okResponse(data: unknown): Response {
  return {
    ok: true,
    status: 200,
    statusText: "OK",
    json: () => Promise.resolve(data),
    text: () => Promise.resolve(JSON.stringify(data)),
    headers: new Headers(),
  } as unknown as Response;
}

/** Create a mock error Response. */
function errorResponse(status: number, statusText: string, body: unknown): Response {
  return {
    ok: false,
    status,
    statusText,
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(JSON.stringify(body)),
    headers: new Headers(),
  } as unknown as Response;
}

describe("ApiClient", () => {
  // -------------------------------------------------------------------------
  // listPrefabs
  // -------------------------------------------------------------------------
  describe("listPrefabs()", () => {
    it("fetches GET /api/prefabs and returns prefab list", async () => {
      mockFetch.mockResolvedValueOnce(okResponse({ prefabs: ["a", "b"] }));

      const result = await listPrefabs();
      expect(result).toEqual({ prefabs: ["a", "b"] });
      expect(mockFetch).toHaveBeenCalledWith("/api/prefabs");
    });

    it("throws ApiError on non-2xx response", async () => {
      mockFetch.mockResolvedValueOnce(
        errorResponse(500, "Internal Server Error", { error: "disk full" }),
      );

      await expect(listPrefabs()).rejects.toThrow(ApiError);
    });

    it("ApiError contains correct status on non-2xx response", async () => {
      mockFetch.mockResolvedValueOnce(
        errorResponse(500, "Internal Server Error", { error: "disk full" }),
      );

      try {
        await listPrefabs();
        expect.unreachable("should have thrown");
      } catch (e) {
        expect(e).toBeInstanceOf(ApiError);
        expect((e as ApiError).status).toBe(500);
      }
    });
  });

  // -------------------------------------------------------------------------
  // loadPrefab
  // -------------------------------------------------------------------------
  describe("loadPrefab()", () => {
    it("fetches GET /api/prefabs/:name with encoded name", async () => {
      const data = { root: true, children: [] };
      mockFetch.mockResolvedValueOnce(okResponse(data));

      const result = await loadPrefab("my prefab");
      expect(result).toEqual(data);
      expect(mockFetch).toHaveBeenCalledWith("/api/prefabs/my%20prefab");
    });

    it("throws ApiError for 404", async () => {
      mockFetch.mockResolvedValueOnce(
        errorResponse(404, "Not Found", { error: "not found" }),
      );

      try {
        await loadPrefab("missing");
        expect.unreachable("should have thrown");
      } catch (e) {
        expect(e).toBeInstanceOf(ApiError);
        expect((e as ApiError).status).toBe(404);
      }
    });
  });

  // -------------------------------------------------------------------------
  // savePrefab
  // -------------------------------------------------------------------------
  describe("savePrefab()", () => {
    it("sends POST /api/save with name and data", async () => {
      mockFetch.mockResolvedValueOnce(okResponse({ ok: true }));

      const result = await savePrefab("test", { root: true });
      expect(result).toEqual({ ok: true });
      expect(mockFetch).toHaveBeenCalledWith("/api/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "test", data: { root: true } }),
      });
    });
  });

  // -------------------------------------------------------------------------
  // duplicatePrefab
  // -------------------------------------------------------------------------
  describe("duplicatePrefab()", () => {
    it("sends POST /api/duplicate with source and target", async () => {
      mockFetch.mockResolvedValueOnce(okResponse({ ok: true }));

      const result = await duplicatePrefab("src", "dst");
      expect(result).toEqual({ ok: true });
      expect(mockFetch).toHaveBeenCalledWith("/api/duplicate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source: "src", target: "dst" }),
      });
    });
  });

  // -------------------------------------------------------------------------
  // renamePrefab
  // -------------------------------------------------------------------------
  describe("renamePrefab()", () => {
    it("sends POST /api/rename with oldName and newName", async () => {
      mockFetch.mockResolvedValueOnce(okResponse({ ok: true }));

      const result = await renamePrefab("old", "new");
      expect(result).toEqual({ ok: true });
      expect(mockFetch).toHaveBeenCalledWith("/api/rename", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ oldName: "old", newName: "new" }),
      });
    });
  });

  // -------------------------------------------------------------------------
  // deletePrefab
  // -------------------------------------------------------------------------
  describe("deletePrefab()", () => {
    it("sends DELETE /api/delete with name", async () => {
      mockFetch.mockResolvedValueOnce(okResponse({ ok: true }));

      const result = await deletePrefab("doomed");
      expect(result).toEqual({ ok: true });
      expect(mockFetch).toHaveBeenCalledWith("/api/delete", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "doomed" }),
      });
    });
  });

  // -------------------------------------------------------------------------
  // bakePrefab
  // -------------------------------------------------------------------------
  describe("bakePrefab()", () => {
    it("sends POST /api/bake?name=... with GLB binary body", async () => {
      mockFetch.mockResolvedValueOnce(okResponse({ ok: true }));

      const glb = new ArrayBuffer(4);
      const result = await bakePrefab("hero", glb);
      expect(result).toEqual({ ok: true });
      expect(mockFetch).toHaveBeenCalledWith("/api/bake?name=hero", {
        method: "POST",
        headers: { "Content-Type": "application/octet-stream" },
        body: glb,
      });
    });

    it("encodes special characters in the name parameter", async () => {
      mockFetch.mockResolvedValueOnce(okResponse({ ok: true }));

      const glb = new ArrayBuffer(4);
      await bakePrefab("my hero", glb);
      expect(mockFetch).toHaveBeenCalledWith(
        "/api/bake?name=my%20hero",
        expect.objectContaining({ method: "POST" }),
      );
    });
  });

  // -------------------------------------------------------------------------
  // ApiError
  // -------------------------------------------------------------------------
  describe("ApiError", () => {
    it("has correct name, status, statusText, and body properties", () => {
      const err = new ApiError(404, "Not Found", { error: "missing" });
      expect(err.name).toBe("ApiError");
      expect(err.status).toBe(404);
      expect(err.statusText).toBe("Not Found");
      expect(err.body).toEqual({ error: "missing" });
      expect(err.message).toBe("API 404 Not Found");
      expect(err).toBeInstanceOf(Error);
    });
  });
});
