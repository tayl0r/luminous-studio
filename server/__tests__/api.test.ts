// @vitest-environment node
import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { mkdtemp, readdir, readFile, writeFile, rm } from "fs/promises";
import { join } from "path";
import { tmpdir } from "os";
import { IncomingMessage, ServerResponse } from "http";
import { EventEmitter } from "events";
import { apiPlugin } from "../api";

/**
 * These tests exercise the API plugin's middleware handler directly by
 * constructing minimal mock IncomingMessage / ServerResponse objects and
 * calling the middleware function.
 *
 * We use a temporary directory to avoid contaminating real data.
 */

let PREFABS_DIR: string;
let RENDER_CONFIGS_DIR: string;
let BAKED_DIR: string;
let tmpRoot: string;

/** Create a minimal IncomingMessage-like object. */
function mockReq(
  method: string,
  url: string,
  body?: string | Buffer,
): IncomingMessage {
  const emitter = new EventEmitter() as IncomingMessage;
  emitter.method = method;
  emitter.url = url;
  emitter.headers = { host: "localhost:5190" };

  // Simulate readable stream behavior
  process.nextTick(() => {
    if (body !== undefined) {
      const buf = typeof body === "string" ? Buffer.from(body, "utf-8") : body;
      emitter.emit("data", buf);
    }
    emitter.emit("end");
  });

  return emitter;
}

/** Create a minimal ServerResponse-like object and capture output. */
function mockRes(): ServerResponse & { _status: number; _headers: Record<string, string>; _body: string } {
  const res = new EventEmitter() as ServerResponse & {
    _status: number;
    _headers: Record<string, string>;
    _body: string;
  };
  res._status = 200;
  res._headers = {};
  res._body = "";

  res.writeHead = function (status: number, headers?: Record<string, string>) {
    res._status = status;
    if (headers) Object.assign(res._headers, headers);
    return res;
  } as never;

  res.end = function (data?: string | Buffer) {
    if (data) res._body = typeof data === "string" ? data : data.toString("utf-8");
    res.emit("finish");
    return res;
  } as never;

  return res;
}

type MiddlewareFn = (req: IncomingMessage, res: ServerResponse, next: () => void) => void;

/** Extract the middleware from the plugin configured with temp dirs. */
async function getMiddleware(): Promise<MiddlewareFn> {
  const plugin = apiPlugin({
    typeDirs: {
      prefab: PREFABS_DIR,
      "render-config": RENDER_CONFIGS_DIR,
    },
    bakedDir: BAKED_DIR,
  });
  let middleware: MiddlewareFn | null = null;

  // Simulate the configureServer call
  const fakeServer = {
    middlewares: {
      use(fn: MiddlewareFn) {
        middleware = fn;
      },
    },
  };

  await (plugin as { configureServer: (server: unknown) => Promise<void> }).configureServer(fakeServer);

  if (!middleware) throw new Error("Plugin did not register middleware");
  return middleware;
}

/** Call middleware and wait for it to finish. */
function callMiddleware(
  mw: MiddlewareFn,
  req: IncomingMessage,
  res: ReturnType<typeof mockRes>,
): Promise<{ passedThrough: boolean }> {
  return new Promise((resolve) => {
    let passedThrough = false;
    const next = () => {
      passedThrough = true;
      resolve({ passedThrough });
    };

    res.on("finish", () => resolve({ passedThrough }));

    mw(req, res, next);
  });
}

/** Helper: parse the JSON from a mock response body. */
function parseBody(res: ReturnType<typeof mockRes>): unknown {
  return JSON.parse(res._body);
}

describe("API Plugin", () => {
  let mw: MiddlewareFn;

  beforeEach(async () => {
    // Create a fresh temp directory for each test
    tmpRoot = await mkdtemp(join(tmpdir(), "vs3d-api-test-"));
    PREFABS_DIR = join(tmpRoot, "prefabs");
    RENDER_CONFIGS_DIR = join(tmpRoot, "render-configs");
    BAKED_DIR = join(tmpRoot, "prefabs", "baked");
    // getMiddleware calls configureServer which creates the dirs via mkdir
    mw = await getMiddleware();
  });

  afterAll(async () => {
    // Clean up any remaining temp directories
    if (tmpRoot) {
      await rm(tmpRoot, { recursive: true, force: true }).catch(() => {});
    }
  });

  // -------------------------------------------------------------------------
  // GET /api/objects — list
  // -------------------------------------------------------------------------
  describe("GET /api/objects", () => {
    it("returns empty list when no objects exist", async () => {
      const req = mockReq("GET", "/api/objects?type=prefab");
      const res = mockRes();
      await callMiddleware(mw, req, res);

      expect(res._status).toBe(200);
      expect(parseBody(res)).toEqual({ objects: [] });
    });

    it("returns saved object names with type when filtered", async () => {
      await writeFile(join(PREFABS_DIR, "alpha.json"), "{}");
      await writeFile(join(PREFABS_DIR, "beta.json"), "{}");
      // Non-json files should be excluded
      await writeFile(join(PREFABS_DIR, "readme.txt"), "hello");

      const req = mockReq("GET", "/api/objects?type=prefab");
      const res = mockRes();
      await callMiddleware(mw, req, res);

      expect(res._status).toBe(200);
      const data = parseBody(res) as { objects: { name: string; type: string }[] };
      expect(data.objects).toContainEqual({ name: "alpha", type: "prefab" });
      expect(data.objects).toContainEqual({ name: "beta", type: "prefab" });
      expect(data.objects.map((o) => o.name)).not.toContain("readme");
    });

    it("returns objects across all types when no type filter", async () => {
      await writeFile(join(PREFABS_DIR, "hero.json"), "{}");
      await writeFile(join(RENDER_CONFIGS_DIR, "default.json"), "{}");

      const req = mockReq("GET", "/api/objects");
      const res = mockRes();
      await callMiddleware(mw, req, res);

      expect(res._status).toBe(200);
      const data = parseBody(res) as { objects: { name: string; type: string }[] };
      expect(data.objects).toContainEqual({ name: "hero", type: "prefab" });
      expect(data.objects).toContainEqual({ name: "default", type: "render-config" });
    });

    it("returns 400 for invalid type", async () => {
      const req = mockReq("GET", "/api/objects?type=bogus");
      const res = mockRes();
      await callMiddleware(mw, req, res);

      expect(res._status).toBe(400);
    });
  });

  // -------------------------------------------------------------------------
  // GET /api/objects/:name?type=
  // -------------------------------------------------------------------------
  describe("GET /api/objects/:name", () => {
    it("returns object JSON content", async () => {
      const data = { root: true, children: [] };
      await writeFile(join(PREFABS_DIR, "hero.json"), JSON.stringify(data));

      const req = mockReq("GET", "/api/objects/hero?type=prefab");
      const res = mockRes();
      await callMiddleware(mw, req, res);

      expect(res._status).toBe(200);
      expect(parseBody(res)).toEqual(data);
    });

    it("returns 404 for missing object", async () => {
      const req = mockReq("GET", "/api/objects/nonexistent?type=prefab");
      const res = mockRes();
      await callMiddleware(mw, req, res);

      expect(res._status).toBe(404);
    });

    it("returns 400 for missing type parameter", async () => {
      const req = mockReq("GET", "/api/objects/something");
      const res = mockRes();
      await callMiddleware(mw, req, res);

      expect(res._status).toBe(400);
    });

    it("returns 400 for path-traversal attempt", async () => {
      const req = mockReq("GET", "/api/objects/..%2F..%2Fetc%2Fpasswd?type=prefab");
      const res = mockRes();
      await callMiddleware(mw, req, res);

      expect(res._status).toBe(400);
    });
  });

  // -------------------------------------------------------------------------
  // POST /api/objects/save
  // -------------------------------------------------------------------------
  describe("POST /api/objects/save", () => {
    it("creates a JSON file on disk", async () => {
      const body = JSON.stringify({ type: "prefab", name: "test", data: { root: true } });
      const req = mockReq("POST", "/api/objects/save", body);
      const res = mockRes();
      await callMiddleware(mw, req, res);

      expect(res._status).toBe(200);
      expect(parseBody(res)).toEqual({ ok: true });

      // Verify file on disk
      const content = await readFile(join(PREFABS_DIR, "test.json"), "utf-8");
      expect(JSON.parse(content)).toEqual({ root: true });
    });

    it("saves a render-config object", async () => {
      const body = JSON.stringify({ type: "render-config", name: "sunset", data: { bloom: 1.5 } });
      const req = mockReq("POST", "/api/objects/save", body);
      const res = mockRes();
      await callMiddleware(mw, req, res);

      expect(res._status).toBe(200);
      const content = await readFile(join(RENDER_CONFIGS_DIR, "sunset.json"), "utf-8");
      expect(JSON.parse(content)).toEqual({ bloom: 1.5 });
    });

    it("returns 400 when name is missing", async () => {
      const body = JSON.stringify({ type: "prefab", data: { root: true } });
      const req = mockReq("POST", "/api/objects/save", body);
      const res = mockRes();
      await callMiddleware(mw, req, res);

      expect(res._status).toBe(400);
    });

    it("returns 400 when data is missing", async () => {
      const body = JSON.stringify({ type: "prefab", name: "test" });
      const req = mockReq("POST", "/api/objects/save", body);
      const res = mockRes();
      await callMiddleware(mw, req, res);

      expect(res._status).toBe(400);
    });

    it("returns 400 when type is missing", async () => {
      const body = JSON.stringify({ name: "test", data: {} });
      const req = mockReq("POST", "/api/objects/save", body);
      const res = mockRes();
      await callMiddleware(mw, req, res);

      expect(res._status).toBe(400);
    });

    it("returns 400 for path-traversal name", async () => {
      const body = JSON.stringify({ type: "prefab", name: "../evil", data: {} });
      const req = mockReq("POST", "/api/objects/save", body);
      const res = mockRes();
      await callMiddleware(mw, req, res);

      expect(res._status).toBe(400);
    });
  });

  // -------------------------------------------------------------------------
  // POST /api/objects/duplicate
  // -------------------------------------------------------------------------
  describe("POST /api/objects/duplicate", () => {
    it("copies source object to target", async () => {
      const data = { mesh: "box" };
      await writeFile(join(PREFABS_DIR, "original.json"), JSON.stringify(data));

      const body = JSON.stringify({ type: "prefab", source: "original", target: "copy" });
      const req = mockReq("POST", "/api/objects/duplicate", body);
      const res = mockRes();
      await callMiddleware(mw, req, res);

      expect(res._status).toBe(200);
      expect(parseBody(res)).toEqual({ ok: true });

      // Verify both files exist
      const copyContent = await readFile(join(PREFABS_DIR, "copy.json"), "utf-8");
      expect(JSON.parse(copyContent)).toEqual(data);
    });

    it("returns 404 when source does not exist", async () => {
      const body = JSON.stringify({ type: "prefab", source: "missing", target: "copy" });
      const req = mockReq("POST", "/api/objects/duplicate", body);
      const res = mockRes();
      await callMiddleware(mw, req, res);

      expect(res._status).toBe(404);
    });

    it("returns 400 when target is missing", async () => {
      const body = JSON.stringify({ type: "prefab", source: "a" });
      const req = mockReq("POST", "/api/objects/duplicate", body);
      const res = mockRes();
      await callMiddleware(mw, req, res);

      expect(res._status).toBe(400);
    });
  });

  // -------------------------------------------------------------------------
  // POST /api/objects/rename
  // -------------------------------------------------------------------------
  describe("POST /api/objects/rename", () => {
    it("renames an object file", async () => {
      await writeFile(join(PREFABS_DIR, "old.json"), '{"x":1}');

      const body = JSON.stringify({ type: "prefab", oldName: "old", newName: "new" });
      const req = mockReq("POST", "/api/objects/rename", body);
      const res = mockRes();
      await callMiddleware(mw, req, res);

      expect(res._status).toBe(200);
      expect(parseBody(res)).toEqual({ ok: true });

      // Old file gone, new file exists
      const files = await readdir(PREFABS_DIR);
      expect(files).toContain("new.json");
      expect(files).not.toContain("old.json");
    });

    it("also renames the baked GLB if it exists (prefab type)", async () => {
      await writeFile(join(PREFABS_DIR, "hero.json"), '{"x":1}');
      await writeFile(join(BAKED_DIR, "hero.glb"), Buffer.from([0x67, 0x6c, 0x54, 0x46]));

      const body = JSON.stringify({ type: "prefab", oldName: "hero", newName: "champion" });
      const req = mockReq("POST", "/api/objects/rename", body);
      const res = mockRes();
      await callMiddleware(mw, req, res);

      expect(res._status).toBe(200);

      const bakedFiles = await readdir(BAKED_DIR);
      expect(bakedFiles).toContain("champion.glb");
      expect(bakedFiles).not.toContain("hero.glb");
    });

    it("does not touch baked GLBs for non-prefab types", async () => {
      await writeFile(join(RENDER_CONFIGS_DIR, "old-cfg.json"), '{"bloom":1}');
      await writeFile(join(BAKED_DIR, "old-cfg.glb"), Buffer.from([0x00]));

      const body = JSON.stringify({ type: "render-config", oldName: "old-cfg", newName: "new-cfg" });
      const req = mockReq("POST", "/api/objects/rename", body);
      const res = mockRes();
      await callMiddleware(mw, req, res);

      expect(res._status).toBe(200);

      // GLB should remain untouched
      const bakedFiles = await readdir(BAKED_DIR);
      expect(bakedFiles).toContain("old-cfg.glb");
    });

    it("returns 404 when oldName does not exist", async () => {
      const body = JSON.stringify({ type: "prefab", oldName: "ghost", newName: "solid" });
      const req = mockReq("POST", "/api/objects/rename", body);
      const res = mockRes();
      await callMiddleware(mw, req, res);

      expect(res._status).toBe(404);
    });

    it("returns 400 when newName is missing", async () => {
      const body = JSON.stringify({ type: "prefab", oldName: "x" });
      const req = mockReq("POST", "/api/objects/rename", body);
      const res = mockRes();
      await callMiddleware(mw, req, res);

      expect(res._status).toBe(400);
    });
  });

  // -------------------------------------------------------------------------
  // POST /api/objects/delete
  // -------------------------------------------------------------------------
  describe("POST /api/objects/delete", () => {
    it("deletes an object JSON file", async () => {
      await writeFile(join(PREFABS_DIR, "doomed.json"), "{}");

      const body = JSON.stringify({ type: "prefab", name: "doomed" });
      const req = mockReq("POST", "/api/objects/delete", body);
      const res = mockRes();
      await callMiddleware(mw, req, res);

      expect(res._status).toBe(200);
      expect(parseBody(res)).toEqual({ ok: true });

      const files = await readdir(PREFABS_DIR);
      expect(files).not.toContain("doomed.json");
    });

    it("also deletes baked GLB if it exists (prefab type)", async () => {
      await writeFile(join(PREFABS_DIR, "baked-thing.json"), "{}");
      await writeFile(join(BAKED_DIR, "baked-thing.glb"), Buffer.from([0x00]));

      const body = JSON.stringify({ type: "prefab", name: "baked-thing" });
      const req = mockReq("POST", "/api/objects/delete", body);
      const res = mockRes();
      await callMiddleware(mw, req, res);

      expect(res._status).toBe(200);

      const bakedFiles = await readdir(BAKED_DIR);
      expect(bakedFiles).not.toContain("baked-thing.glb");
    });

    it("returns 404 when object does not exist", async () => {
      const body = JSON.stringify({ type: "prefab", name: "nope" });
      const req = mockReq("POST", "/api/objects/delete", body);
      const res = mockRes();
      await callMiddleware(mw, req, res);

      expect(res._status).toBe(404);
    });
  });

  // -------------------------------------------------------------------------
  // POST /api/bake
  // -------------------------------------------------------------------------
  describe("POST /api/bake", () => {
    it("writes GLB binary to baked directory", async () => {
      const glbData = Buffer.from([0x67, 0x6c, 0x54, 0x46]); // "glTF" magic
      const req = mockReq("POST", "/api/bake?name=hero", glbData);
      const res = mockRes();
      await callMiddleware(mw, req, res);

      expect(res._status).toBe(200);
      expect(parseBody(res)).toEqual({ ok: true });

      const savedData = await readFile(join(BAKED_DIR, "hero.glb"));
      expect(savedData).toEqual(glbData);
    });

    it("returns 400 when name query parameter is missing", async () => {
      const req = mockReq("POST", "/api/bake", Buffer.from([0x00]));
      const res = mockRes();
      await callMiddleware(mw, req, res);

      expect(res._status).toBe(400);
    });

    it("returns 400 for empty body", async () => {
      const req = mockReq("POST", "/api/bake?name=test", Buffer.alloc(0));
      const res = mockRes();
      await callMiddleware(mw, req, res);

      expect(res._status).toBe(400);
    });
  });

  // -------------------------------------------------------------------------
  // Pass-through for non-API routes
  // -------------------------------------------------------------------------
  describe("non-API routes", () => {
    it("calls next() for non-API paths", async () => {
      const req = mockReq("GET", "/index.html");
      const res = mockRes();
      const result = await callMiddleware(mw, req, res);

      expect(result.passedThrough).toBe(true);
    });
  });

  // -------------------------------------------------------------------------
  // Sanitization
  // -------------------------------------------------------------------------
  describe("name sanitization", () => {
    it("rejects names with slashes", async () => {
      const body = JSON.stringify({ type: "prefab", name: "foo/bar", data: {} });
      const req = mockReq("POST", "/api/objects/save", body);
      const res = mockRes();
      await callMiddleware(mw, req, res);
      expect(res._status).toBe(400);
    });

    it("rejects names with backslashes", async () => {
      const body = JSON.stringify({ type: "prefab", name: "foo\\bar", data: {} });
      const req = mockReq("POST", "/api/objects/save", body);
      const res = mockRes();
      await callMiddleware(mw, req, res);
      expect(res._status).toBe(400);
    });

    it("rejects names with double dots", async () => {
      const body = JSON.stringify({ type: "prefab", name: "..", data: {} });
      const req = mockReq("POST", "/api/objects/save", body);
      const res = mockRes();
      await callMiddleware(mw, req, res);
      expect(res._status).toBe(400);
    });

    it("rejects empty names", async () => {
      const body = JSON.stringify({ type: "prefab", name: "", data: {} });
      const req = mockReq("POST", "/api/objects/save", body);
      const res = mockRes();
      await callMiddleware(mw, req, res);
      expect(res._status).toBe(400);
    });
  });
});
