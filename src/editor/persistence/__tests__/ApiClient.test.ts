import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  listPrefabs,
  loadPrefab,
  savePrefab,
  duplicatePrefab,
  renamePrefab,
  deletePrefab,
  bakePrefab,
  listObjects,
  loadObject,
  saveObject,
  renameObject,
  duplicateObject,
  deleteObject,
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
  // Generic: listObjects
  // -------------------------------------------------------------------------
  describe("listObjects()", () => {
    it("fetches GET /api/objects with type filter", async () => {
      mockFetch.mockResolvedValueOnce(
        okResponse({ objects: [{ name: "a", type: "prefab" }] }),
      );

      const result = await listObjects("prefab");
      expect(result).toEqual({ objects: [{ name: "a", type: "prefab" }] });
      expect(mockFetch).toHaveBeenCalledWith("/api/objects?type=prefab");
    });

    it("fetches GET /api/objects without filter when no type given", async () => {
      mockFetch.mockResolvedValueOnce(
        okResponse({ objects: [{ name: "a", type: "prefab" }, { name: "b", type: "render-config" }] }),
      );

      const result = await listObjects();
      expect(result.objects).toHaveLength(2);
      expect(mockFetch).toHaveBeenCalledWith("/api/objects");
    });
  });

  // -------------------------------------------------------------------------
  // Generic: loadObject
  // -------------------------------------------------------------------------
  describe("loadObject()", () => {
    it("fetches GET /api/objects/:name?type= with encoded name", async () => {
      const data = { root: true };
      mockFetch.mockResolvedValueOnce(okResponse(data));

      const result = await loadObject("prefab", "my hero");
      expect(result).toEqual(data);
      expect(mockFetch).toHaveBeenCalledWith("/api/objects/my%20hero?type=prefab");
    });
  });

  // -------------------------------------------------------------------------
  // Generic: saveObject
  // -------------------------------------------------------------------------
  describe("saveObject()", () => {
    it("sends POST /api/objects/save with type, name, and data", async () => {
      mockFetch.mockResolvedValueOnce(okResponse({ ok: true }));

      const result = await saveObject("render-config", "sunset", { bloom: 1.5 });
      expect(result).toEqual({ ok: true });
      expect(mockFetch).toHaveBeenCalledWith("/api/objects/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "render-config", name: "sunset", data: { bloom: 1.5 } }),
      });
    });
  });

  // -------------------------------------------------------------------------
  // Generic: renameObject
  // -------------------------------------------------------------------------
  describe("renameObject()", () => {
    it("sends POST /api/objects/rename with type, oldName, newName", async () => {
      mockFetch.mockResolvedValueOnce(okResponse({ ok: true }));

      const result = await renameObject("prefab", "old", "new");
      expect(result).toEqual({ ok: true });
      expect(mockFetch).toHaveBeenCalledWith("/api/objects/rename", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "prefab", oldName: "old", newName: "new" }),
      });
    });
  });

  // -------------------------------------------------------------------------
  // Generic: duplicateObject
  // -------------------------------------------------------------------------
  describe("duplicateObject()", () => {
    it("sends POST /api/objects/duplicate with type, source, target", async () => {
      mockFetch.mockResolvedValueOnce(okResponse({ ok: true }));

      const result = await duplicateObject("prefab", "src", "dst");
      expect(result).toEqual({ ok: true });
      expect(mockFetch).toHaveBeenCalledWith("/api/objects/duplicate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "prefab", source: "src", target: "dst" }),
      });
    });
  });

  // -------------------------------------------------------------------------
  // Generic: deleteObject
  // -------------------------------------------------------------------------
  describe("deleteObject()", () => {
    it("sends POST /api/objects/delete with type and name", async () => {
      mockFetch.mockResolvedValueOnce(okResponse({ ok: true }));

      const result = await deleteObject("prefab", "doomed");
      expect(result).toEqual({ ok: true });
      expect(mockFetch).toHaveBeenCalledWith("/api/objects/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "prefab", name: "doomed" }),
      });
    });
  });

  // -------------------------------------------------------------------------
  // Prefab wrappers: listPrefabs
  // -------------------------------------------------------------------------
  describe("listPrefabs()", () => {
    it("fetches GET /api/objects?type=prefab and returns prefab names", async () => {
      mockFetch.mockResolvedValueOnce(
        okResponse({ objects: [{ name: "a", type: "prefab" }, { name: "b", type: "prefab" }] }),
      );

      const result = await listPrefabs();
      expect(result).toEqual({ prefabs: ["a", "b"] });
      expect(mockFetch).toHaveBeenCalledWith("/api/objects?type=prefab");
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
  // Prefab wrappers: loadPrefab
  // -------------------------------------------------------------------------
  describe("loadPrefab()", () => {
    it("fetches GET /api/objects/:name?type=prefab with encoded name", async () => {
      const data = { root: true, children: [] };
      mockFetch.mockResolvedValueOnce(okResponse(data));

      const result = await loadPrefab("my prefab");
      expect(result).toEqual(data);
      expect(mockFetch).toHaveBeenCalledWith("/api/objects/my%20prefab?type=prefab");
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
  // Prefab wrappers: savePrefab
  // -------------------------------------------------------------------------
  describe("savePrefab()", () => {
    it("sends POST /api/objects/save with type=prefab, name, and data", async () => {
      mockFetch.mockResolvedValueOnce(okResponse({ ok: true }));

      const result = await savePrefab("test", { root: true });
      expect(result).toEqual({ ok: true });
      expect(mockFetch).toHaveBeenCalledWith("/api/objects/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "prefab", name: "test", data: { root: true } }),
      });
    });
  });

  // -------------------------------------------------------------------------
  // Prefab wrappers: duplicatePrefab
  // -------------------------------------------------------------------------
  describe("duplicatePrefab()", () => {
    it("sends POST /api/objects/duplicate with type=prefab, source, target", async () => {
      mockFetch.mockResolvedValueOnce(okResponse({ ok: true }));

      const result = await duplicatePrefab("src", "dst");
      expect(result).toEqual({ ok: true });
      expect(mockFetch).toHaveBeenCalledWith("/api/objects/duplicate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "prefab", source: "src", target: "dst" }),
      });
    });
  });

  // -------------------------------------------------------------------------
  // Prefab wrappers: renamePrefab
  // -------------------------------------------------------------------------
  describe("renamePrefab()", () => {
    it("sends POST /api/objects/rename with type=prefab, oldName, newName", async () => {
      mockFetch.mockResolvedValueOnce(okResponse({ ok: true }));

      const result = await renamePrefab("old", "new");
      expect(result).toEqual({ ok: true });
      expect(mockFetch).toHaveBeenCalledWith("/api/objects/rename", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "prefab", oldName: "old", newName: "new" }),
      });
    });
  });

  // -------------------------------------------------------------------------
  // Prefab wrappers: deletePrefab
  // -------------------------------------------------------------------------
  describe("deletePrefab()", () => {
    it("sends POST /api/objects/delete with type=prefab and name", async () => {
      mockFetch.mockResolvedValueOnce(okResponse({ ok: true }));

      const result = await deletePrefab("doomed");
      expect(result).toEqual({ ok: true });
      expect(mockFetch).toHaveBeenCalledWith("/api/objects/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "prefab", name: "doomed" }),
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
