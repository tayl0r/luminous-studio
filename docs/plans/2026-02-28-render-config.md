# Render Config Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add Render Config as a first-class saved asset type with a generic object API, editor bloom conversion to HDR threshold, and a game debug overlay for real-time tuning.

**Architecture:** The backend API is generalized to handle any asset type via a `type` parameter. The editor's Project Explorer shows both prefabs and render configs. Double-clicking a render config makes it active and shows bloom/fog sliders in the Inspector. The editor viewport is converted to HDR threshold bloom matching the game. A game debug overlay (backtick toggle) provides real-time bloom/fog tuning.

**Tech Stack:** TypeScript, Three.js, React, Vite plugin API, Vitest

---

### Task 1: Generic Object API — Server

**Files:**
- Modify: `server/api.ts`
- Create: `data/render-configs/` (directory)

**Step 1: Create the render-configs directory**

```bash
mkdir -p data/render-configs
```

**Step 2: Rewrite `server/api.ts` to use generic object endpoints**

Replace the prefab-specific routes with generic `/api/objects` routes. The `type` parameter maps to a directory: `prefab` → `data/prefabs/`, `render-config` → `data/render-configs/`. Keep the bake endpoint unchanged.

Replace the entire file with:

```typescript
import { Plugin } from "vite";
import { access, constants, mkdir, readdir, readFile, writeFile, rename, unlink } from "fs/promises";
import { join, resolve } from "path";
import type { IncomingMessage, ServerResponse } from "http";

const TYPE_DIRS: Record<string, string> = {
  prefab: resolve("data/prefabs"),
  "render-config": resolve("data/render-configs"),
};
const DEFAULT_BAKED_DIR = resolve("data/prefabs/baked");

/** Optional configuration for the API plugin. */
export interface ApiPluginConfig {
  typeDirs?: Record<string, string>;
  bakedDir?: string;
}

/** Sanitize a name — must be non-empty, no path separators, no ".." */
function sanitizeName(name: string | undefined | null): string | null {
  if (!name || typeof name !== "string") return null;
  const trimmed = name.trim();
  if (
    trimmed.length === 0 ||
    trimmed.includes("/") ||
    trimmed.includes("\\") ||
    trimmed.includes("..") ||
    trimmed.includes("\0")
  ) {
    return null;
  }
  return trimmed;
}

/** Resolve a type string to its data directory. Returns null if invalid. */
function resolveTypeDir(
  type: string | undefined | null,
  dirs: Record<string, string>,
): string | null {
  if (!type || typeof type !== "string") return null;
  return dirs[type] ?? null;
}

/** Read the entire request body as a Buffer. */
function readBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

/** Parse a JSON body from the request. Returns null on failure. */
async function parseJsonBody(req: IncomingMessage): Promise<unknown> {
  try {
    const buf = await readBody(req);
    return JSON.parse(buf.toString("utf-8"));
  } catch {
    return null;
  }
}

/** Send a JSON response. */
function json(res: ServerResponse, status: number, data: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(data));
}

/** Check if a file exists using fs access(). */
async function fileExists(path: string): Promise<boolean> {
  try {
    await access(path, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

export function apiPlugin(config?: ApiPluginConfig): Plugin {
  const dirs = config?.typeDirs ?? TYPE_DIRS;
  const BAKED_DIR = config?.bakedDir ?? DEFAULT_BAKED_DIR;

  return {
    name: "luminous-studio-api",
    async configureServer(server) {
      // Ensure all type directories exist on startup
      for (const dir of Object.values(dirs)) {
        await mkdir(dir, { recursive: true });
      }
      await mkdir(BAKED_DIR, { recursive: true });

      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
        const pathname = url.pathname;
        const method = req.method?.toUpperCase() ?? "GET";

        try {
          // GET /api/objects — list objects, optionally filtered by type
          if (pathname === "/api/objects" && method === "GET") {
            const typeParam = url.searchParams.get("type");
            if (typeParam) {
              const dir = resolveTypeDir(typeParam, dirs);
              if (!dir) return json(res, 400, { error: `Invalid type '${typeParam}'` });
              const files = await readdir(dir);
              const objects = files
                .filter((f) => f.endsWith(".json"))
                .map((f) => ({ name: f.replace(/\.json$/, ""), type: typeParam }));
              return json(res, 200, { objects });
            }
            // No type filter — return all types
            const objects: { name: string; type: string }[] = [];
            for (const [type, dir] of Object.entries(dirs)) {
              const files = await readdir(dir);
              for (const f of files) {
                if (f.endsWith(".json")) {
                  objects.push({ name: f.replace(/\.json$/, ""), type });
                }
              }
            }
            return json(res, 200, { objects });
          }

          // GET /api/objects/:name?type= — load a single object
          const objectMatch = pathname.match(/^\/api\/objects\/([^/]+)$/);
          if (objectMatch && method === "GET") {
            const typeParam = url.searchParams.get("type");
            const dir = resolveTypeDir(typeParam, dirs);
            if (!dir) return json(res, 400, { error: "Missing or invalid 'type' query parameter" });
            const name = sanitizeName(decodeURIComponent(objectMatch[1]));
            if (!name) return json(res, 400, { error: "Invalid object name" });

            const filePath = join(dir, `${name}.json`);
            if (!(await fileExists(filePath))) {
              return json(res, 404, { error: `Object '${name}' of type '${typeParam}' not found` });
            }
            const content = await readFile(filePath, "utf-8");
            res.writeHead(200, { "Content-Type": "application/json" });
            return res.end(content);
          }

          // POST /api/objects/save — save an object
          if (pathname === "/api/objects/save" && method === "POST") {
            const body = await parseJsonBody(req) as { type?: string; name?: string; data?: unknown } | null;
            if (!body || typeof body !== "object") {
              return json(res, 400, { error: "Invalid JSON body" });
            }
            const dir = resolveTypeDir(body.type, dirs);
            if (!dir) return json(res, 400, { error: "Missing or invalid 'type'" });
            const name = sanitizeName(body.name);
            if (!name) return json(res, 400, { error: "Invalid or missing 'name'" });
            if (body.data === undefined) return json(res, 400, { error: "Missing 'data'" });

            const filePath = join(dir, `${name}.json`);
            await writeFile(filePath, JSON.stringify(body.data, null, 2), "utf-8");
            return json(res, 200, { ok: true });
          }

          // POST /api/objects/rename — rename an object
          if (pathname === "/api/objects/rename" && method === "POST") {
            const body = await parseJsonBody(req) as { type?: string; oldName?: string; newName?: string } | null;
            if (!body || typeof body !== "object") {
              return json(res, 400, { error: "Invalid JSON body" });
            }
            const dir = resolveTypeDir(body.type, dirs);
            if (!dir) return json(res, 400, { error: "Missing or invalid 'type'" });
            const oldName = sanitizeName(body.oldName);
            const newName = sanitizeName(body.newName);
            if (!oldName) return json(res, 400, { error: "Invalid or missing 'oldName'" });
            if (!newName) return json(res, 400, { error: "Invalid or missing 'newName'" });

            const oldPath = join(dir, `${oldName}.json`);
            if (!(await fileExists(oldPath))) {
              return json(res, 404, { error: `Object '${oldName}' not found` });
            }
            const newPath = join(dir, `${newName}.json`);
            await rename(oldPath, newPath);

            // For prefabs, also rename the baked GLB if it exists
            if (body.type === "prefab") {
              const oldGlb = join(BAKED_DIR, `${oldName}.glb`);
              if (await fileExists(oldGlb)) {
                const newGlb = join(BAKED_DIR, `${newName}.glb`);
                await rename(oldGlb, newGlb);
              }
            }

            return json(res, 200, { ok: true });
          }

          // POST /api/objects/duplicate — duplicate an object
          if (pathname === "/api/objects/duplicate" && method === "POST") {
            const body = await parseJsonBody(req) as { type?: string; source?: string; target?: string } | null;
            if (!body || typeof body !== "object") {
              return json(res, 400, { error: "Invalid JSON body" });
            }
            const dir = resolveTypeDir(body.type, dirs);
            if (!dir) return json(res, 400, { error: "Missing or invalid 'type'" });
            const source = sanitizeName(body.source);
            const target = sanitizeName(body.target);
            if (!source) return json(res, 400, { error: "Invalid or missing 'source'" });
            if (!target) return json(res, 400, { error: "Invalid or missing 'target'" });

            const srcPath = join(dir, `${source}.json`);
            if (!(await fileExists(srcPath))) {
              return json(res, 404, { error: `Source '${source}' not found` });
            }
            const content = await readFile(srcPath, "utf-8");
            const dstPath = join(dir, `${target}.json`);
            await writeFile(dstPath, content, "utf-8");
            return json(res, 200, { ok: true });
          }

          // POST /api/objects/delete — delete an object
          if (pathname === "/api/objects/delete" && method === "POST") {
            const body = await parseJsonBody(req) as { type?: string; name?: string } | null;
            if (!body || typeof body !== "object") {
              return json(res, 400, { error: "Invalid JSON body" });
            }
            const dir = resolveTypeDir(body.type, dirs);
            if (!dir) return json(res, 400, { error: "Missing or invalid 'type'" });
            const name = sanitizeName(body.name);
            if (!name) return json(res, 400, { error: "Invalid or missing 'name'" });

            const jsonPath = join(dir, `${name}.json`);
            if (!(await fileExists(jsonPath))) {
              return json(res, 404, { error: `Object '${name}' not found` });
            }
            await unlink(jsonPath);

            // For prefabs, also delete the optional baked .glb file
            if (body.type === "prefab") {
              const glbPath = join(BAKED_DIR, `${name}.glb`);
              if (await fileExists(glbPath)) {
                await unlink(glbPath);
              }
            }
            return json(res, 200, { ok: true });
          }

          // POST /api/bake?name=prefabName — upload a GLB binary (prefab-only)
          if (pathname === "/api/bake" && method === "POST") {
            const name = sanitizeName(url.searchParams.get("name"));
            if (!name) return json(res, 400, { error: "Invalid or missing 'name' query parameter" });

            const body = await readBody(req);
            if (body.length === 0) {
              return json(res, 400, { error: "Empty body — expected GLB binary data" });
            }

            const glbPath = join(BAKED_DIR, `${name}.glb`);
            await writeFile(glbPath, body);
            return json(res, 200, { ok: true });
          }

          // Not an API route — pass through to Vite
          next();
        } catch (err) {
          console.error("API error:", err);
          json(res, 500, { error: "Internal server error" });
        }
      });
    },
  };
}
```

**Step 3: Run the build to verify**

```bash
npm run build
```

**Step 4: Commit**

```bash
git add server/api.ts data/render-configs/
git commit -m "refactor(api): generic object API with type parameter"
```

---

### Task 2: Generic Object API — Server Tests

**Files:**
- Modify: `server/__tests__/api.test.ts`

**Step 1: Rewrite the test file for the new generic API**

The test must use the new config format (`typeDirs` instead of `prefabsDir`) and the new endpoints (`/api/objects`, `/api/objects/save`, etc.). Keep the same mock pattern.

Replace the entire file with:

```typescript
// @vitest-environment node
import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { mkdtemp, readdir, readFile, writeFile, rm } from "fs/promises";
import { join } from "path";
import { tmpdir } from "os";
import { IncomingMessage, ServerResponse } from "http";
import { EventEmitter } from "events";
import { apiPlugin } from "../api";

let PREFABS_DIR: string;
let RENDER_CONFIGS_DIR: string;
let BAKED_DIR: string;
let tmpRoot: string;

function mockReq(method: string, url: string, body?: string | Buffer): IncomingMessage {
  const emitter = new EventEmitter() as IncomingMessage;
  emitter.method = method;
  emitter.url = url;
  emitter.headers = { host: "localhost:5190" };
  process.nextTick(() => {
    if (body !== undefined) {
      const buf = typeof body === "string" ? Buffer.from(body, "utf-8") : body;
      emitter.emit("data", buf);
    }
    emitter.emit("end");
  });
  return emitter;
}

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

async function getMiddleware(): Promise<MiddlewareFn> {
  const plugin = apiPlugin({
    typeDirs: { prefab: PREFABS_DIR, "render-config": RENDER_CONFIGS_DIR },
    bakedDir: BAKED_DIR,
  });
  let middleware: MiddlewareFn | null = null;
  const fakeServer = {
    middlewares: {
      use(fn: MiddlewareFn) { middleware = fn; },
    },
  };
  await (plugin as { configureServer: (server: unknown) => Promise<void> }).configureServer(fakeServer);
  if (!middleware) throw new Error("Plugin did not register middleware");
  return middleware;
}

function callMiddleware(
  mw: MiddlewareFn,
  req: IncomingMessage,
  res: ReturnType<typeof mockRes>,
): Promise<{ passedThrough: boolean }> {
  return new Promise((resolve) => {
    let passedThrough = false;
    const next = () => { passedThrough = true; resolve({ passedThrough }); };
    res.on("finish", () => resolve({ passedThrough }));
    mw(req, res, next);
  });
}

function parseBody(res: ReturnType<typeof mockRes>): unknown {
  return JSON.parse(res._body);
}

describe("Generic Object API", () => {
  let mw: MiddlewareFn;

  beforeEach(async () => {
    tmpRoot = await mkdtemp(join(tmpdir(), "vs3d-api-test-"));
    PREFABS_DIR = join(tmpRoot, "prefabs");
    RENDER_CONFIGS_DIR = join(tmpRoot, "render-configs");
    BAKED_DIR = join(tmpRoot, "prefabs", "baked");
    mw = await getMiddleware();
  });

  afterAll(async () => {
    if (tmpRoot) {
      await rm(tmpRoot, { recursive: true, force: true }).catch(() => {});
    }
  });

  // ── GET /api/objects ──────────────────────────────────────────────────
  describe("GET /api/objects", () => {
    it("returns empty list when no objects exist", async () => {
      const req = mockReq("GET", "/api/objects");
      const res = mockRes();
      await callMiddleware(mw, req, res);
      expect(res._status).toBe(200);
      expect(parseBody(res)).toEqual({ objects: [] });
    });

    it("returns all objects across types when no type filter", async () => {
      await writeFile(join(PREFABS_DIR, "alpha.json"), "{}");
      await writeFile(join(RENDER_CONFIGS_DIR, "neon.json"), "{}");
      const req = mockReq("GET", "/api/objects");
      const res = mockRes();
      await callMiddleware(mw, req, res);
      expect(res._status).toBe(200);
      const data = parseBody(res) as { objects: { name: string; type: string }[] };
      expect(data.objects).toContainEqual({ name: "alpha", type: "prefab" });
      expect(data.objects).toContainEqual({ name: "neon", type: "render-config" });
    });

    it("filters by type when ?type= is provided", async () => {
      await writeFile(join(PREFABS_DIR, "alpha.json"), "{}");
      await writeFile(join(RENDER_CONFIGS_DIR, "neon.json"), "{}");
      const req = mockReq("GET", "/api/objects?type=render-config");
      const res = mockRes();
      await callMiddleware(mw, req, res);
      expect(res._status).toBe(200);
      const data = parseBody(res) as { objects: { name: string; type: string }[] };
      expect(data.objects).toEqual([{ name: "neon", type: "render-config" }]);
    });

    it("returns 400 for invalid type", async () => {
      const req = mockReq("GET", "/api/objects?type=bogus");
      const res = mockRes();
      await callMiddleware(mw, req, res);
      expect(res._status).toBe(400);
    });
  });

  // ── GET /api/objects/:name ────────────────────────────────────────────
  describe("GET /api/objects/:name", () => {
    it("returns object JSON content", async () => {
      const data = { bloomStrength: 3.5 };
      await writeFile(join(RENDER_CONFIGS_DIR, "neon.json"), JSON.stringify(data));
      const req = mockReq("GET", "/api/objects/neon?type=render-config");
      const res = mockRes();
      await callMiddleware(mw, req, res);
      expect(res._status).toBe(200);
      expect(parseBody(res)).toEqual(data);
    });

    it("returns 400 when type is missing", async () => {
      const req = mockReq("GET", "/api/objects/neon");
      const res = mockRes();
      await callMiddleware(mw, req, res);
      expect(res._status).toBe(400);
    });

    it("returns 404 for missing object", async () => {
      const req = mockReq("GET", "/api/objects/missing?type=prefab");
      const res = mockRes();
      await callMiddleware(mw, req, res);
      expect(res._status).toBe(404);
    });
  });

  // ── POST /api/objects/save ────────────────────────────────────────────
  describe("POST /api/objects/save", () => {
    it("creates a JSON file on disk for prefab", async () => {
      const body = JSON.stringify({ type: "prefab", name: "test", data: { root: true } });
      const req = mockReq("POST", "/api/objects/save", body);
      const res = mockRes();
      await callMiddleware(mw, req, res);
      expect(res._status).toBe(200);
      expect(parseBody(res)).toEqual({ ok: true });
      const content = await readFile(join(PREFABS_DIR, "test.json"), "utf-8");
      expect(JSON.parse(content)).toEqual({ root: true });
    });

    it("creates a render-config file on disk", async () => {
      const body = JSON.stringify({ type: "render-config", name: "neon", data: { bloomStrength: 3.5 } });
      const req = mockReq("POST", "/api/objects/save", body);
      const res = mockRes();
      await callMiddleware(mw, req, res);
      expect(res._status).toBe(200);
      const content = await readFile(join(RENDER_CONFIGS_DIR, "neon.json"), "utf-8");
      expect(JSON.parse(content)).toEqual({ bloomStrength: 3.5 });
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

  // ── POST /api/objects/rename ──────────────────────────────────────────
  describe("POST /api/objects/rename", () => {
    it("renames a prefab file and its GLB", async () => {
      await writeFile(join(PREFABS_DIR, "old.json"), '{"x":1}');
      await writeFile(join(BAKED_DIR, "old.glb"), Buffer.from([0x67]));
      const body = JSON.stringify({ type: "prefab", oldName: "old", newName: "new" });
      const req = mockReq("POST", "/api/objects/rename", body);
      const res = mockRes();
      await callMiddleware(mw, req, res);
      expect(res._status).toBe(200);
      const files = await readdir(PREFABS_DIR);
      expect(files).toContain("new.json");
      expect(files).not.toContain("old.json");
      const bakedFiles = await readdir(BAKED_DIR);
      expect(bakedFiles).toContain("new.glb");
    });

    it("renames a render-config file", async () => {
      await writeFile(join(RENDER_CONFIGS_DIR, "old.json"), '{"x":1}');
      const body = JSON.stringify({ type: "render-config", oldName: "old", newName: "new" });
      const req = mockReq("POST", "/api/objects/rename", body);
      const res = mockRes();
      await callMiddleware(mw, req, res);
      expect(res._status).toBe(200);
      const files = await readdir(RENDER_CONFIGS_DIR);
      expect(files).toContain("new.json");
      expect(files).not.toContain("old.json");
    });

    it("returns 404 when old name does not exist", async () => {
      const body = JSON.stringify({ type: "prefab", oldName: "ghost", newName: "solid" });
      const req = mockReq("POST", "/api/objects/rename", body);
      const res = mockRes();
      await callMiddleware(mw, req, res);
      expect(res._status).toBe(404);
    });
  });

  // ── POST /api/objects/duplicate ───────────────────────────────────────
  describe("POST /api/objects/duplicate", () => {
    it("copies source to target", async () => {
      await writeFile(join(PREFABS_DIR, "original.json"), '{"mesh":"box"}');
      const body = JSON.stringify({ type: "prefab", source: "original", target: "copy" });
      const req = mockReq("POST", "/api/objects/duplicate", body);
      const res = mockRes();
      await callMiddleware(mw, req, res);
      expect(res._status).toBe(200);
      const content = await readFile(join(PREFABS_DIR, "copy.json"), "utf-8");
      expect(JSON.parse(content)).toEqual({ mesh: "box" });
    });

    it("returns 404 when source does not exist", async () => {
      const body = JSON.stringify({ type: "prefab", source: "missing", target: "copy" });
      const req = mockReq("POST", "/api/objects/duplicate", body);
      const res = mockRes();
      await callMiddleware(mw, req, res);
      expect(res._status).toBe(404);
    });
  });

  // ── POST /api/objects/delete ──────────────────────────────────────────
  describe("POST /api/objects/delete", () => {
    it("deletes a prefab and its GLB", async () => {
      await writeFile(join(PREFABS_DIR, "doomed.json"), "{}");
      await writeFile(join(BAKED_DIR, "doomed.glb"), Buffer.from([0x00]));
      const body = JSON.stringify({ type: "prefab", name: "doomed" });
      const req = mockReq("POST", "/api/objects/delete", body);
      const res = mockRes();
      await callMiddleware(mw, req, res);
      expect(res._status).toBe(200);
      const files = await readdir(PREFABS_DIR);
      expect(files).not.toContain("doomed.json");
    });

    it("deletes a render-config", async () => {
      await writeFile(join(RENDER_CONFIGS_DIR, "old.json"), "{}");
      const body = JSON.stringify({ type: "render-config", name: "old" });
      const req = mockReq("POST", "/api/objects/delete", body);
      const res = mockRes();
      await callMiddleware(mw, req, res);
      expect(res._status).toBe(200);
      const files = await readdir(RENDER_CONFIGS_DIR);
      expect(files).not.toContain("old.json");
    });

    it("returns 404 when object does not exist", async () => {
      const body = JSON.stringify({ type: "prefab", name: "nope" });
      const req = mockReq("POST", "/api/objects/delete", body);
      const res = mockRes();
      await callMiddleware(mw, req, res);
      expect(res._status).toBe(404);
    });
  });

  // ── POST /api/bake (unchanged) ───────────────────────────────────────
  describe("POST /api/bake", () => {
    it("writes GLB binary to baked directory", async () => {
      const glbData = Buffer.from([0x67, 0x6c, 0x54, 0x46]);
      const req = mockReq("POST", "/api/bake?name=hero", glbData);
      const res = mockRes();
      await callMiddleware(mw, req, res);
      expect(res._status).toBe(200);
      const savedData = await readFile(join(BAKED_DIR, "hero.glb"));
      expect(savedData).toEqual(glbData);
    });

    it("returns 400 when name is missing", async () => {
      const req = mockReq("POST", "/api/bake", Buffer.from([0x00]));
      const res = mockRes();
      await callMiddleware(mw, req, res);
      expect(res._status).toBe(400);
    });
  });

  // ── Pass-through ─────────────────────────────────────────────────────
  describe("non-API routes", () => {
    it("calls next() for non-API paths", async () => {
      const req = mockReq("GET", "/index.html");
      const res = mockRes();
      const result = await callMiddleware(mw, req, res);
      expect(result.passedThrough).toBe(true);
    });
  });

  // ── Sanitization ─────────────────────────────────────────────────────
  describe("name sanitization", () => {
    it("rejects names with slashes", async () => {
      const body = JSON.stringify({ type: "prefab", name: "foo/bar", data: {} });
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
```

**Step 2: Run the tests**

```bash
npm test -- server/__tests__/api.test.ts
```

Expected: All tests pass.

**Step 3: Commit**

```bash
git add server/__tests__/api.test.ts
git commit -m "test(api): update tests for generic object API"
```

---

### Task 3: Generic Object API — Client + RenderConfigSerializer

**Files:**
- Modify: `src/editor/persistence/ApiClient.ts`
- Create: `src/editor/persistence/RenderConfigSerializer.ts`
- Modify: `src/editor/persistence/__tests__/ApiClient.test.ts`
- Create: `src/editor/persistence/__tests__/RenderConfigSerializer.test.ts`

**Step 1: Rewrite ApiClient with generic object functions**

Keep `ApiError`, `assertOk`, and `bakePrefab`. Replace all prefab-specific functions with generic ones. Keep backward-compat aliases so existing call sites (EditorStore.savePrefab, ProjectExplorer) don't break until they're updated in later tasks.

Replace `src/editor/persistence/ApiClient.ts` with:

```typescript
/**
 * ApiClient — typed async wrappers for the Luminous Studio generic object API.
 *
 * All methods throw an {@link ApiError} on non-2xx responses.
 */

/** Error thrown when an API call returns a non-2xx status. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly statusText: string,
    public readonly body: unknown,
  ) {
    super(`API ${status} ${statusText}`);
    this.name = "ApiError";
  }
}

/** Throw an {@link ApiError} if the response is not ok. */
async function assertOk(res: Response): Promise<void> {
  if (!res.ok) {
    const text = await res.text().catch(() => null);
    let body: unknown = text;
    if (text) {
      try { body = JSON.parse(text); } catch { /* keep as text */ }
    }
    throw new ApiError(res.status, res.statusText, body);
  }
}

/** Response shape for the list-objects endpoint. */
export interface ListObjectsResponse {
  objects: { name: string; type: string }[];
}

/** Response shape for mutation endpoints. */
export interface OkResponse {
  ok: true;
}

// ─── Generic Object API ─────────────────────────────────────────────────────

/** List all objects, optionally filtered by type. */
export async function listObjects(type?: string): Promise<ListObjectsResponse> {
  const url = type ? `/api/objects?type=${encodeURIComponent(type)}` : "/api/objects";
  const res = await fetch(url);
  await assertOk(res);
  return res.json() as Promise<ListObjectsResponse>;
}

/** Load a single object by name and type. Returns the parsed JSON data. */
export async function loadObject(type: string, name: string): Promise<unknown> {
  const res = await fetch(`/api/objects/${encodeURIComponent(name)}?type=${encodeURIComponent(type)}`);
  await assertOk(res);
  return res.json();
}

/** Save (create or overwrite) an object. */
export async function saveObject(type: string, name: string, data: unknown): Promise<OkResponse> {
  const res = await fetch("/api/objects/save", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type, name, data }),
  });
  await assertOk(res);
  return res.json() as Promise<OkResponse>;
}

/** Rename an object. */
export async function renameObject(type: string, oldName: string, newName: string): Promise<OkResponse> {
  const res = await fetch("/api/objects/rename", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type, oldName, newName }),
  });
  await assertOk(res);
  return res.json() as Promise<OkResponse>;
}

/** Duplicate an object. */
export async function duplicateObject(type: string, source: string, target: string): Promise<OkResponse> {
  const res = await fetch("/api/objects/duplicate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type, source, target }),
  });
  await assertOk(res);
  return res.json() as Promise<OkResponse>;
}

/** Delete an object. */
export async function deleteObject(type: string, name: string): Promise<OkResponse> {
  const res = await fetch("/api/objects/delete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type, name }),
  });
  await assertOk(res);
  return res.json() as Promise<OkResponse>;
}

// ─── Prefab convenience aliases ──────────────────────────────────────────────

export async function listPrefabs(): Promise<{ prefabs: string[] }> {
  const result = await listObjects("prefab");
  return { prefabs: result.objects.map((o) => o.name) };
}

export const loadPrefab = (name: string) => loadObject("prefab", name);
export const savePrefab = (name: string, data: unknown) => saveObject("prefab", name, data);
export const renamePrefab = (oldName: string, newName: string) => renameObject("prefab", oldName, newName);
export const duplicatePrefab = (source: string, target: string) => duplicateObject("prefab", source, target);
export const deletePrefab = (name: string) => deleteObject("prefab", name);

/** Upload a baked GLB binary for a prefab. */
export async function bakePrefab(name: string, glb: ArrayBuffer): Promise<OkResponse> {
  const res = await fetch(`/api/bake?name=${encodeURIComponent(name)}`, {
    method: "POST",
    headers: { "Content-Type": "application/octet-stream" },
    body: glb,
  });
  await assertOk(res);
  return res.json() as Promise<OkResponse>;
}
```

**Step 2: Create RenderConfigSerializer**

This module validates and provides defaults when loading render config JSON from disk, following the same pure-function pattern as PrefabSerializer.

Create `src/editor/persistence/RenderConfigSerializer.ts`:

```typescript
/**
 * RenderConfigSerializer — pure-function module for validating and
 * normalizing RenderConfig JSON loaded from disk.
 *
 * No side effects, no Three.js dependencies.
 */

export interface RenderConfig {
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;
  fogDensity: number;
}

export const DEFAULT_RENDER_CONFIG: RenderConfig = {
  bloomStrength: 3.5,
  bloomRadius: 0.1,
  bloomThreshold: 1.0,
  fogDensity: 0.012,
};

/** Clamp a number to a min/max range. */
function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Deserialize raw JSON into a validated RenderConfig.
 * Missing or invalid fields get defaults. Out-of-range values are clamped.
 */
export function deserializeRenderConfig(json: unknown): RenderConfig {
  if (!json || typeof json !== "object") {
    return { ...DEFAULT_RENDER_CONFIG };
  }

  const obj = json as Record<string, unknown>;

  return {
    bloomStrength: clamp(
      typeof obj.bloomStrength === "number" ? obj.bloomStrength : DEFAULT_RENDER_CONFIG.bloomStrength,
      0, 10,
    ),
    bloomRadius: clamp(
      typeof obj.bloomRadius === "number" ? obj.bloomRadius : DEFAULT_RENDER_CONFIG.bloomRadius,
      0, 2,
    ),
    bloomThreshold: clamp(
      typeof obj.bloomThreshold === "number" ? obj.bloomThreshold : DEFAULT_RENDER_CONFIG.bloomThreshold,
      0, 3,
    ),
    fogDensity: clamp(
      typeof obj.fogDensity === "number" ? obj.fogDensity : DEFAULT_RENDER_CONFIG.fogDensity,
      0, 0.1,
    ),
  };
}

/** Serialize a RenderConfig to a plain JSON-safe object. */
export function serializeRenderConfig(config: RenderConfig): Record<string, number> {
  return {
    bloomStrength: config.bloomStrength,
    bloomRadius: config.bloomRadius,
    bloomThreshold: config.bloomThreshold,
    fogDensity: config.fogDensity,
  };
}
```

**Step 3: Write RenderConfigSerializer tests**

Create `src/editor/persistence/__tests__/RenderConfigSerializer.test.ts`:

```typescript
import { describe, it, expect } from "vitest";
import {
  deserializeRenderConfig,
  serializeRenderConfig,
  DEFAULT_RENDER_CONFIG,
} from "../RenderConfigSerializer";

describe("RenderConfigSerializer", () => {
  describe("deserializeRenderConfig()", () => {
    it("returns defaults for null input", () => {
      expect(deserializeRenderConfig(null)).toEqual(DEFAULT_RENDER_CONFIG);
    });

    it("returns defaults for empty object", () => {
      expect(deserializeRenderConfig({})).toEqual(DEFAULT_RENDER_CONFIG);
    });

    it("parses valid config", () => {
      const input = { bloomStrength: 5, bloomRadius: 0.5, bloomThreshold: 2.0, fogDensity: 0.05 };
      expect(deserializeRenderConfig(input)).toEqual(input);
    });

    it("fills in missing fields with defaults", () => {
      const input = { bloomStrength: 2.0 };
      const result = deserializeRenderConfig(input);
      expect(result.bloomStrength).toBe(2.0);
      expect(result.bloomRadius).toBe(DEFAULT_RENDER_CONFIG.bloomRadius);
      expect(result.bloomThreshold).toBe(DEFAULT_RENDER_CONFIG.bloomThreshold);
      expect(result.fogDensity).toBe(DEFAULT_RENDER_CONFIG.fogDensity);
    });

    it("clamps out-of-range values", () => {
      const input = { bloomStrength: 99, bloomRadius: -1, bloomThreshold: 100, fogDensity: 1 };
      const result = deserializeRenderConfig(input);
      expect(result.bloomStrength).toBe(10);
      expect(result.bloomRadius).toBe(0);
      expect(result.bloomThreshold).toBe(3);
      expect(result.fogDensity).toBe(0.1);
    });

    it("uses defaults for non-number fields", () => {
      const input = { bloomStrength: "bad", bloomRadius: true };
      const result = deserializeRenderConfig(input);
      expect(result.bloomStrength).toBe(DEFAULT_RENDER_CONFIG.bloomStrength);
      expect(result.bloomRadius).toBe(DEFAULT_RENDER_CONFIG.bloomRadius);
    });
  });

  describe("serializeRenderConfig()", () => {
    it("produces a plain object with all four fields", () => {
      const config = { bloomStrength: 3.5, bloomRadius: 0.1, bloomThreshold: 1.0, fogDensity: 0.012 };
      const result = serializeRenderConfig(config);
      expect(result).toEqual(config);
    });
  });
});
```

**Step 4: Rewrite the ApiClient tests**

Replace `src/editor/persistence/__tests__/ApiClient.test.ts` with tests for the generic functions:

```typescript
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  listObjects,
  loadObject,
  saveObject,
  renameObject,
  duplicateObject,
  deleteObject,
  listPrefabs,
  bakePrefab,
  ApiError,
} from "../ApiClient";

const mockFetch = vi.fn<(...args: unknown[]) => Promise<Response>>();

beforeEach(() => { vi.stubGlobal("fetch", mockFetch); });
afterEach(() => { vi.restoreAllMocks(); });

function okResponse(data: unknown): Response {
  return {
    ok: true, status: 200, statusText: "OK",
    json: () => Promise.resolve(data),
    text: () => Promise.resolve(JSON.stringify(data)),
    headers: new Headers(),
  } as unknown as Response;
}

function errorResponse(status: number, statusText: string, body: unknown): Response {
  return {
    ok: false, status, statusText,
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(JSON.stringify(body)),
    headers: new Headers(),
  } as unknown as Response;
}

describe("ApiClient", () => {
  describe("listObjects()", () => {
    it("fetches all objects when no type specified", async () => {
      mockFetch.mockResolvedValueOnce(okResponse({ objects: [{ name: "a", type: "prefab" }] }));
      const result = await listObjects();
      expect(result).toEqual({ objects: [{ name: "a", type: "prefab" }] });
      expect(mockFetch).toHaveBeenCalledWith("/api/objects");
    });

    it("fetches objects filtered by type", async () => {
      mockFetch.mockResolvedValueOnce(okResponse({ objects: [{ name: "neon", type: "render-config" }] }));
      const result = await listObjects("render-config");
      expect(result).toEqual({ objects: [{ name: "neon", type: "render-config" }] });
      expect(mockFetch).toHaveBeenCalledWith("/api/objects?type=render-config");
    });

    it("throws ApiError on non-2xx response", async () => {
      mockFetch.mockResolvedValueOnce(errorResponse(500, "Internal Server Error", { error: "bad" }));
      await expect(listObjects()).rejects.toThrow(ApiError);
    });
  });

  describe("loadObject()", () => {
    it("fetches object with type and encoded name", async () => {
      mockFetch.mockResolvedValueOnce(okResponse({ bloomStrength: 3.5 }));
      const result = await loadObject("render-config", "my config");
      expect(result).toEqual({ bloomStrength: 3.5 });
      expect(mockFetch).toHaveBeenCalledWith("/api/objects/my%20config?type=render-config");
    });
  });

  describe("saveObject()", () => {
    it("sends POST with type, name, and data", async () => {
      mockFetch.mockResolvedValueOnce(okResponse({ ok: true }));
      await saveObject("render-config", "neon", { bloomStrength: 3.5 });
      expect(mockFetch).toHaveBeenCalledWith("/api/objects/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "render-config", name: "neon", data: { bloomStrength: 3.5 } }),
      });
    });
  });

  describe("renameObject()", () => {
    it("sends POST with type, oldName, newName", async () => {
      mockFetch.mockResolvedValueOnce(okResponse({ ok: true }));
      await renameObject("prefab", "old", "new");
      expect(mockFetch).toHaveBeenCalledWith("/api/objects/rename", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "prefab", oldName: "old", newName: "new" }),
      });
    });
  });

  describe("duplicateObject()", () => {
    it("sends POST with type, source, target", async () => {
      mockFetch.mockResolvedValueOnce(okResponse({ ok: true }));
      await duplicateObject("prefab", "src", "dst");
      expect(mockFetch).toHaveBeenCalledWith("/api/objects/duplicate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "prefab", source: "src", target: "dst" }),
      });
    });
  });

  describe("deleteObject()", () => {
    it("sends POST with type and name", async () => {
      mockFetch.mockResolvedValueOnce(okResponse({ ok: true }));
      await deleteObject("prefab", "doomed");
      expect(mockFetch).toHaveBeenCalledWith("/api/objects/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "prefab", name: "doomed" }),
      });
    });
  });

  describe("listPrefabs() alias", () => {
    it("returns { prefabs: string[] } shape", async () => {
      mockFetch.mockResolvedValueOnce(okResponse({ objects: [{ name: "a", type: "prefab" }, { name: "b", type: "prefab" }] }));
      const result = await listPrefabs();
      expect(result).toEqual({ prefabs: ["a", "b"] });
    });
  });

  describe("bakePrefab()", () => {
    it("sends POST /api/bake with GLB binary body", async () => {
      mockFetch.mockResolvedValueOnce(okResponse({ ok: true }));
      const glb = new ArrayBuffer(4);
      await bakePrefab("hero", glb);
      expect(mockFetch).toHaveBeenCalledWith("/api/bake?name=hero", {
        method: "POST",
        headers: { "Content-Type": "application/octet-stream" },
        body: glb,
      });
    });
  });

  describe("ApiError", () => {
    it("has correct properties", () => {
      const err = new ApiError(404, "Not Found", { error: "missing" });
      expect(err.name).toBe("ApiError");
      expect(err.status).toBe(404);
      expect(err.message).toBe("API 404 Not Found");
    });
  });
});
```

**Step 5: Run all tests**

```bash
npm test -- src/editor/persistence/__tests__/
```

**Step 6: Commit**

```bash
git add src/editor/persistence/ApiClient.ts src/editor/persistence/RenderConfigSerializer.ts src/editor/persistence/__tests__/
git commit -m "feat(client): generic object API client + RenderConfigSerializer with validation"
```

---

### Task 4: EditorStore — Render Config State

**Files:**
- Modify: `src/editor/store/EditorStore.ts`

**Step 1: Add render config imports and state**

At the top of `EditorStore.ts`, add after the existing imports:

```typescript
import { deserializeRenderConfig, serializeRenderConfig } from "../persistence/RenderConfigSerializer";
import type { RenderConfig } from "../persistence/RenderConfigSerializer";
export type { RenderConfig };
```

Add these properties to the `EditorStore` class (after `isSaving: boolean = false;`):

```typescript
/** Active render config data. */
activeRenderConfig: RenderConfig | null = null;

/** Name of the active render config. */
activeRenderConfigName: string | null = null;
```

**Step 2: Add render config methods**

Add these methods after `savePrefab()`:

```typescript
/** Load a render config as the active config. Validates and normalizes the data. */
loadRenderConfig(name: string, data: unknown): void {
  this.activeRenderConfig = deserializeRenderConfig(data);
  this.activeRenderConfigName = name;
  this.notify();
}

/** Update one or more fields of the active render config. */
updateRenderConfig(partial: Partial<RenderConfig>): void {
  if (!this.activeRenderConfig) return;
  Object.assign(this.activeRenderConfig, partial);
  this.notify();
}

/** Save the active render config to the server. */
async saveRenderConfig(): Promise<boolean> {
  if (!this.activeRenderConfigName || !this.activeRenderConfig) return false;
  try {
    const data = serializeRenderConfig(this.activeRenderConfig);
    await ApiClient.saveObject("render-config", this.activeRenderConfigName, data);
    return true;
  } catch (e) {
    console.error("Failed to save render config:", e);
    return false;
  }
}

/** Clear the active render config. */
clearRenderConfig(): void {
  this.activeRenderConfig = null;
  this.activeRenderConfigName = null;
  this.notify();
}
```

Note: `loadRenderConfig` accepts `unknown` (not typed `RenderConfig`) and passes it through `deserializeRenderConfig()` for validation. This means malformed data from disk won't cause crashes.

**Step 3: Run the build**

```bash
npm run build
```

**Step 4: Commit**

```bash
git add src/editor/store/EditorStore.ts
git commit -m "feat(store): add render config state with validated loading"
```

---

### Task 5: Project Explorer — Dual Asset Types

**Files:**
- Modify: `src/editor/panels/ProjectExplorer.tsx`
- Modify: `src/editor/editor-theme.css`

**Step 1: Replace the entire ProjectExplorer.tsx**

```typescript
import { useState, useEffect, useCallback, useRef } from "react";
import type { IDockviewPanelProps } from "dockview";
import { useEditorStore } from "../EditorContext";
import { ContextMenu, type MenuItem } from "../components/ContextMenu";
import * as ApiClient from "../persistence/ApiClient";
import { serialize } from "../persistence/PrefabSerializer";
import { deserialize } from "../persistence/PrefabSerializer";
import { DEFAULT_RENDER_CONFIG } from "../persistence/RenderConfigSerializer";

// ─── Types ───────────────────────────────────────────────────────────────────

interface AssetEntry {
  name: string;
  type: string;
}

type AssetType = "prefab" | "render-config";

const ASSET_TYPE_LABELS: Record<AssetType, string> = {
  prefab: "Prefab",
  "render-config": "Render Config",
};

// ─── ProjectExplorer — browse, open, and manage saved assets ─────────────────

export function ProjectExplorer(_props: IDockviewPanelProps) {
  const store = useEditorStore();
  const [assets, setAssets] = useState<AssetEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Context menu state
  const [ctxMenu, setCtxMenu] = useState<{
    x: number;
    y: number;
    asset: AssetEntry;
  } | null>(null);

  // Inline rename state
  const [renamingKey, setRenamingKey] = useState<string | null>(null);

  // Add dropdown state
  const [addDropdownOpen, setAddDropdownOpen] = useState(false);
  const addBtnRef = useRef<HTMLDivElement>(null);

  // Close Add dropdown on outside click
  useEffect(() => {
    if (!addDropdownOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (addBtnRef.current && !addBtnRef.current.contains(e.target as Node)) {
        setAddDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [addDropdownOpen]);

  // ── Fetch all assets ──────────────────────────────────────────────────

  const fetchAssets = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const result = await ApiClient.listObjects();
      setAssets(result.objects);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load assets");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAssets();
  }, [fetchAssets]);

  // ── Open asset (double-click) ─────────────────────────────────────────

  const handleOpen = useCallback(
    async (asset: AssetEntry) => {
      try {
        if (asset.type === "prefab") {
          const data = await ApiClient.loadObject("prefab", asset.name);
          const rootNode = deserialize(data);
          store.loadPrefab(asset.name, rootNode);
        } else if (asset.type === "render-config") {
          const data = await ApiClient.loadObject("render-config", asset.name);
          store.loadRenderConfig(asset.name, data);
          // Deselect nodes so Inspector shows render config
          store.deselectAll();
        }
      } catch (e) {
        console.error("Failed to open asset:", e);
      }
    },
    [store],
  );

  // ── New asset ─────────────────────────────────────────────────────────

  const handleNew = useCallback(async (type: AssetType) => {
    setAddDropdownOpen(false);
    const label = ASSET_TYPE_LABELS[type];
    const name = window.prompt(`New ${label} name:`);
    if (!name || !name.trim()) return;

    const trimmed = name.trim();

    try {
      if (type === "prefab") {
        store.newPrefab(trimmed);
        await ApiClient.saveObject("prefab", trimmed, serialize(store.prefabTree));
      } else if (type === "render-config") {
        await ApiClient.saveObject("render-config", trimmed, DEFAULT_RENDER_CONFIG);
        // Load the newly created config as active
        store.loadRenderConfig(trimmed, DEFAULT_RENDER_CONFIG);
        store.deselectAll();
      }
      await fetchAssets();
    } catch (e) {
      console.error(`Failed to create ${type}:`, e);
      if (type === "prefab") {
        store.clearScene();
        store.setCurrentPrefabName(null);
      }
    }
  }, [store, fetchAssets]);

  // ── Context menu handlers ─────────────────────────────────────────────

  const handleContextMenu = useCallback(
    (e: React.MouseEvent, asset: AssetEntry) => {
      e.preventDefault();
      e.stopPropagation();
      setCtxMenu({ x: e.clientX, y: e.clientY, asset });
    },
    [],
  );

  const closeCtxMenu = useCallback(() => setCtxMenu(null), []);

  const assetKey = (a: AssetEntry) => `${a.type}:${a.name}`;

  const handleRename = useCallback(
    async (asset: AssetEntry, newName: string) => {
      if (!newName.trim() || newName.trim() === asset.name) {
        setRenamingKey(null);
        return;
      }

      try {
        await ApiClient.renameObject(asset.type, asset.name, newName.trim());
        if (asset.type === "prefab" && store.currentPrefabName === asset.name) {
          store.setCurrentPrefabName(newName.trim());
        }
        if (asset.type === "render-config" && store.activeRenderConfigName === asset.name) {
          store.activeRenderConfigName = newName.trim();
        }
        await fetchAssets();
      } catch (e) {
        console.error("Failed to rename asset:", e);
      }
      setRenamingKey(null);
    },
    [store, fetchAssets],
  );

  const handleDelete = useCallback(
    async (asset: AssetEntry) => {
      const confirmed = window.confirm(`Delete ${ASSET_TYPE_LABELS[asset.type as AssetType] ?? asset.type} "${asset.name}"?`);
      if (!confirmed) return;

      try {
        await ApiClient.deleteObject(asset.type, asset.name);
        if (asset.type === "prefab" && store.currentPrefabName === asset.name) {
          store.clearScene();
          store.setCurrentPrefabName(null);
          store.isDirty = false;
        }
        if (asset.type === "render-config" && store.activeRenderConfigName === asset.name) {
          store.clearRenderConfig();
        }
        await fetchAssets();
      } catch (e) {
        console.error("Failed to delete asset:", e);
      }
    },
    [store, fetchAssets],
  );

  const handleDuplicate = useCallback(
    async (asset: AssetEntry) => {
      try {
        const names = assets.filter((a) => a.type === asset.type).map((a) => a.name);
        let target = `${asset.name} (Copy)`;
        let counter = 2;
        while (names.includes(target)) {
          target = `${asset.name} (Copy ${counter})`;
          counter++;
        }
        await ApiClient.duplicateObject(asset.type, asset.name, target);
        await fetchAssets();
      } catch (e) {
        console.error("Failed to duplicate asset:", e);
      }
    },
    [assets, fetchAssets],
  );

  const buildMenuItems = useCallback(
    (asset: AssetEntry): MenuItem[] => [
      { label: "Rename", action: () => setRenamingKey(assetKey(asset)) },
      { label: "Duplicate", action: () => handleDuplicate(asset) },
      { label: "Delete", action: () => handleDelete(asset) },
    ],
    [handleDuplicate, handleDelete],
  );

  // ── Separate assets by type ───────────────────────────────────────────

  const prefabs = assets.filter((a) => a.type === "prefab");
  const renderConfigs = assets.filter((a) => a.type === "render-config");

  // ── Render ────────────────────────────────────────────────────────────

  return (
    <div className="project-explorer" data-testid="project-explorer">
      <div className="project-explorer-header">
        <span className="project-explorer-title">Assets</span>
        <div className="project-explorer-add-wrapper" ref={addBtnRef}>
          <button
            className="project-explorer-new-btn"
            onClick={() => setAddDropdownOpen(!addDropdownOpen)}
            data-testid="add-asset-btn"
          >
            + Add
          </button>
          {addDropdownOpen && (
            <div className="project-explorer-add-dropdown">
              <button
                className="project-explorer-add-item"
                onClick={() => handleNew("prefab")}
                data-testid="add-prefab-btn"
              >
                Prefab
              </button>
              <button
                className="project-explorer-add-item"
                onClick={() => handleNew("render-config")}
                data-testid="add-render-config-btn"
              >
                Render Config
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="project-explorer-list">
        {loading && (
          <div className="project-explorer-status">Loading...</div>
        )}

        {error && (
          <div className="project-explorer-status project-explorer-error">
            {error}
          </div>
        )}

        {!loading && !error && assets.length === 0 && (
          <div className="project-explorer-status">No assets yet</div>
        )}

        {!loading && !error && prefabs.length > 0 && (
          <>
            <div className="project-explorer-type-label">Prefabs</div>
            {prefabs.map((asset) => (
              <AssetItem
                key={assetKey(asset)}
                asset={asset}
                isActive={store.currentPrefabName === asset.name}
                isDirty={store.currentPrefabName === asset.name && store.isDirty}
                isRenaming={renamingKey === assetKey(asset)}
                onOpen={handleOpen}
                onContextMenu={handleContextMenu}
                onRenameSubmit={(newName) => handleRename(asset, newName)}
              />
            ))}
          </>
        )}

        {!loading && !error && renderConfigs.length > 0 && (
          <>
            <div className="project-explorer-type-label">Render Configs</div>
            {renderConfigs.map((asset) => (
              <AssetItem
                key={assetKey(asset)}
                asset={asset}
                isActive={store.activeRenderConfigName === asset.name}
                isDirty={false}
                isRenaming={renamingKey === assetKey(asset)}
                onOpen={handleOpen}
                onContextMenu={handleContextMenu}
                onRenameSubmit={(newName) => handleRename(asset, newName)}
              />
            ))}
          </>
        )}
      </div>

      {ctxMenu && (
        <ContextMenu
          x={ctxMenu.x}
          y={ctxMenu.y}
          items={buildMenuItems(ctxMenu.asset)}
          onClose={closeCtxMenu}
        />
      )}
    </div>
  );
}

// ─── AssetItem — a single asset entry in the list ────────────────────────────

interface AssetItemProps {
  asset: AssetEntry;
  isActive: boolean;
  isDirty: boolean;
  isRenaming: boolean;
  onOpen: (asset: AssetEntry) => void;
  onContextMenu: (e: React.MouseEvent, asset: AssetEntry) => void;
  onRenameSubmit: (newName: string) => void;
}

function AssetItem({
  asset,
  isActive,
  isDirty,
  isRenaming,
  onOpen,
  onContextMenu,
  onRenameSubmit,
}: AssetItemProps) {
  const icon = asset.type === "render-config" ? "\u25C9" : "\u25A0";
  const iconClass = asset.type === "render-config"
    ? "project-explorer-item-icon project-explorer-item-icon-rc"
    : "project-explorer-item-icon";

  return (
    <div
      className={`project-explorer-item ${isActive ? "project-explorer-item-active" : ""}`}
      onDoubleClick={() => onOpen(asset)}
      onContextMenu={(e) => onContextMenu(e, asset)}
      data-testid={`asset-item-${asset.type}-${asset.name}`}
    >
      <span className={iconClass}>{icon}</span>
      {isRenaming ? (
        <InlineRenameInput initialValue={asset.name} onSubmit={onRenameSubmit} />
      ) : (
        <span className="project-explorer-item-name">
          {asset.name}
          {isDirty && <span className="project-explorer-dirty"> *</span>}
        </span>
      )}
    </div>
  );
}

// ─── InlineRenameInput ──────────────────────────────────────────────────────

function InlineRenameInput({
  initialValue,
  onSubmit,
}: {
  initialValue: string;
  onSubmit: (value: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, []);

  return (
    <input
      ref={inputRef}
      className="tree-rename-input"
      defaultValue={initialValue}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          onSubmit((e.target as HTMLInputElement).value);
        } else if (e.key === "Escape") {
          onSubmit(initialValue);
        }
      }}
      onBlur={(e) => onSubmit(e.target.value)}
      onClick={(e) => e.stopPropagation()}
      data-testid="asset-rename-input"
    />
  );
}
```

**Step 2: Add CSS for the Add dropdown and render config icon**

Append to `src/editor/editor-theme.css`:

```css
/* ─── Project Explorer — Add dropdown ─────────────────────────────────── */

.project-explorer-add-wrapper {
  position: relative;
}

.project-explorer-add-dropdown {
  position: absolute;
  top: 100%;
  right: 0;
  z-index: 100;
  background: #1a1a2e;
  border: 1px solid #2a2a44;
  border-radius: 4px;
  padding: 2px 0;
  min-width: 140px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.6);
}

.project-explorer-add-item {
  display: block;
  width: 100%;
  padding: 6px 12px;
  background: none;
  border: none;
  color: #aaaacc;
  font-family: monospace;
  font-size: 11px;
  text-align: left;
  cursor: pointer;
  letter-spacing: 1px;
}

.project-explorer-add-item:hover {
  background: rgba(255, 0, 255, 0.12);
  color: #ff00ff;
}

.project-explorer-type-label {
  font-size: 9px;
  color: #666688;
  letter-spacing: 1px;
  text-transform: uppercase;
  padding: 8px 10px 2px;
}

.project-explorer-item-icon-rc {
  color: #ff00ff;
}
```

**Step 3: Run build**

```bash
npm run build
```

**Step 4: Commit**

```bash
git add src/editor/panels/ProjectExplorer.tsx src/editor/editor-theme.css
git commit -m "feat(explorer): dual asset types with Add dropdown"
```

---

### Task 6: Inspector — Render Config Mode

**Files:**
- Modify: `src/editor/panels/InspectorPanel.tsx`

**Step 1: Add render config imports**

Add at the top of `InspectorPanel.tsx`:

```typescript
import type { RenderConfig } from "../store/EditorStore";
```

**Step 2: Modify InspectorPanel to show render config when active and nothing selected**

In the `InspectorPanel` function, replace the empty-selection early return:

```typescript
if (selectedNodes.length === 0) {
  return (
    <div className="inspector-panel inspector-empty">
      <span className="inspector-empty-text">No selection</span>
    </div>
  );
}
```

With:

```typescript
if (selectedNodes.length === 0) {
  // Render config mode: show config controls when active and nothing selected
  if (store.activeRenderConfig) {
    return (
      <div className="inspector-panel">
        <div className="inspector-header">
          <span className="inspector-header-name">{store.activeRenderConfigName}</span>
          <span className="inspector-header-type">RENDER CONFIG</span>
        </div>
        <RenderConfigSection store={store} />
      </div>
    );
  }
  return (
    <div className="inspector-panel inspector-empty">
      <span className="inspector-empty-text">No selection</span>
    </div>
  );
}
```

**Step 3: Add the RenderConfigSection component**

Add at the bottom of `InspectorPanel.tsx`, before the closing of the file:

```typescript
// ─── Render Config Section ──────────────────────────────────────────────────

function RenderConfigSection({ store }: { store: EditorStore }) {
  const config = store.activeRenderConfig;
  if (!config) return null;

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleChange = useCallback((partial: Partial<RenderConfig>) => {
    store.updateRenderConfig(partial);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => { store.saveRenderConfig(); }, 500);
  }, [store]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
        // Flush save on unmount
        store.saveRenderConfig();
      }
    };
  }, [store]);

  return (
    <>
      <CollapsibleSection title="Bloom">
        <Slider
          label="Strength"
          value={config.bloomStrength}
          onChange={(v) => handleChange({ bloomStrength: v })}
          min={0} max={10} step={0.1}
        />
        <Slider
          label="Radius"
          value={config.bloomRadius}
          onChange={(v) => handleChange({ bloomRadius: v })}
          min={0} max={2} step={0.01}
        />
        <Slider
          label="Threshold"
          value={config.bloomThreshold}
          onChange={(v) => handleChange({ bloomThreshold: v })}
          min={0} max={3} step={0.05}
        />
      </CollapsibleSection>
      <CollapsibleSection title="Atmosphere">
        <Slider
          label="Fog Density"
          value={config.fogDensity}
          onChange={(v) => handleChange({ fogDensity: v })}
          min={0} max={0.1} step={0.001}
        />
      </CollapsibleSection>
    </>
  );
}
```

**Step 4: Run build**

```bash
npm run build
```

**Step 5: Commit**

```bash
git add src/editor/panels/InspectorPanel.tsx
git commit -m "feat(inspector): render config editing mode with bloom/fog sliders"
```

---

### Task 7: Editor Viewport — HDR Threshold Bloom + Active Config

**Files:**
- Modify: `src/editor/panels/ViewportPanel.tsx`
- Modify: `src/editor/editor-theme.css`

**Step 1: Add bloom pass ref and store ref at component level**

Add after the existing refs (around line 30):

```typescript
const bloomPassRef = useRef<UnrealBloomPass | null>(null);
const storeRef = useRef(store);
```

Add a sync effect for storeRef (after the activeTabRef sync):

```typescript
useEffect(() => { storeRef.current = store; }, [store]);
```

**Step 2: Convert Scene tab to HDR threshold bloom**

In the Scene tab `useEffect` (starting around line 87), make these changes:

Replace:
```typescript
renderer.toneMapping = THREE.ReinhardToneMapping;
renderer.toneMappingExposure = 1.8;
```
With:
```typescript
renderer.toneMapping = THREE.NoToneMapping;
```

Replace:
```typescript
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(w, h),
  1.5,  // strength
  0.4,  // radius
  0.3,  // threshold
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());
composerRef.current = composer;
```
With:
```typescript
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(w, h),
  3.5,  // strength (HDR threshold default)
  0.1,  // radius
  1.0,  // threshold
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());
composerRef.current = composer;
bloomPassRef.current = bloomPass;
```

**Step 3: Apply active render config in the render loop**

In the `animate()` function, add before `composer.render();`:

```typescript
// Apply active render config to bloom/fog
const rc = storeRef.current.activeRenderConfig;
if (rc && bloomPassRef.current) {
  bloomPassRef.current.strength = rc.bloomStrength;
  bloomPassRef.current.radius = rc.bloomRadius;
  bloomPassRef.current.threshold = rc.bloomThreshold;
  const fog = editorScene.getScene().fog as THREE.FogExp2 | null;
  if (fog) fog.density = rc.fogDensity;
}
```

**Step 4: Clean up bloomPassRef in the cleanup return**

In the cleanup return of the Scene tab useEffect, add before `rendererRef.current = null;`:

```typescript
bloomPassRef.current = null;
```

**Step 5: Convert baked view to HDR threshold bloom**

In the baked view `useEffect` (around line 196), make the same changes:

Replace:
```typescript
renderer.toneMapping = THREE.ReinhardToneMapping;
renderer.toneMappingExposure = 1.8;
```
With:
```typescript
renderer.toneMapping = THREE.NoToneMapping;
```

Replace the baked bloom pass params:
```typescript
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(w, h),
  1.5,
  0.4,
  0.3,
);
```
With:
```typescript
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(w, h),
  3.5,
  0.1,
  1.0,
);
```

**Step 6: Add active render config name to the status bar**

In the status bar JSX (around line 527), add after the "Sel:" span:

```tsx
{store.activeRenderConfigName && (
  <span className="viewport-status-item viewport-status-rc">
    RC: {store.activeRenderConfigName}
  </span>
)}
```

**Step 7: Add CSS for the render config status indicator**

Append to `src/editor/editor-theme.css`:

```css
/* ─── Viewport status — render config indicator ───────────────────────── */

.viewport-status-rc {
  color: #ff00ff;
  text-shadow: none;
  margin-left: auto;
}
```

**Step 8: Run build**

```bash
npm run build
```

**Step 9: Commit**

```bash
git add src/editor/panels/ViewportPanel.tsx src/editor/editor-theme.css
git commit -m "feat(viewport): HDR threshold bloom + active render config display"
```

---

### Task 8: URL State — Render Config Param

**Files:**
- Modify: `src/editor/systems/UrlState.ts`
- Modify: `src/editor/Editor.tsx`

**Step 1: Add `renderConfig` to UrlState interface**

In `UrlState.ts`, change the interface to:

```typescript
export interface UrlState {
  prefab?: string;
  selectedId?: string;
  camera?: { pos: [number, number, number]; target: [number, number, number] };
  renderConfig?: string;
}
```

**Step 2: Read renderConfig from URL**

In `readUrlState()`, add after the `cam` parsing block (before `return state;`):

```typescript
const rc = params.get("renderConfig");
if (rc) state.renderConfig = rc;
```

**Step 3: Write renderConfig to URL**

In `syncUrlState()`, add after the `cam` param line (before `const search =`):

```typescript
if (store.activeRenderConfigName) {
  params.set("renderConfig", store.activeRenderConfigName);
}
```

**Step 4: Restore renderConfig on load in Editor.tsx**

In `Editor.tsx`, add the import at the top:

```typescript
import type { RenderConfig } from "./store/EditorStore";
```

In the URL restore `useEffect` (around line 80), add after the prefab restoration block (after the `.catch(...)` for prefab loading), before `const disposeSync`:

```typescript
if (urlState.renderConfig) {
  ApiClient.loadObject("render-config", urlState.renderConfig)
    .then((data) => {
      store.loadRenderConfig(urlState.renderConfig!, data);
    })
    .catch((e) => console.error("Failed to restore render config from URL:", e));
}
```

**Step 5: Run build**

```bash
npm run build
```

**Step 6: Commit**

```bash
git add src/editor/systems/UrlState.ts src/editor/Editor.tsx
git commit -m "feat(url): persist active render config name in URL"
```

---

### Task 9: Game Debug Overlay

**Files:**
- Modify: `index.html`
- Modify: `src/game/main.ts`

**Step 1: Add debug overlay HTML and CSS to index.html**

In `index.html`, add these styles inside the `<style>` block (before `</style>`):

```css
#debug-overlay {
  position: fixed;
  top: 80px;
  right: 16px;
  z-index: 1000;
  background: rgba(6, 0, 15, 0.92);
  border: 1px solid #4400aa;
  border-radius: 6px;
  padding: 12px 16px;
  font-family: monospace;
  font-size: 11px;
  color: #ccc;
  min-width: 240px;
  pointer-events: auto;
}

.debug-title {
  color: #ff00ff;
  text-shadow: 0 0 8px #ff00ff;
  letter-spacing: 3px;
  font-size: 10px;
  margin-bottom: 10px;
  text-transform: uppercase;
}

.debug-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
  cursor: pointer;
}

.debug-row span:first-child {
  flex: 0 0 110px;
  color: #888;
  letter-spacing: 1px;
  text-transform: uppercase;
  font-size: 9px;
}

.debug-row input[type="range"] {
  flex: 1;
  accent-color: #ff00ff;
  height: 4px;
}

.debug-row span:last-child {
  flex: 0 0 40px;
  text-align: right;
  color: #00eeff;
  text-shadow: 0 0 4px #00aaff;
}
```

Add the overlay HTML before the `<script>` tag:

```html
<div id="debug-overlay" style="display:none;">
  <div class="debug-title">RENDER CONFIG</div>
  <label class="debug-row">
    <span>Bloom Strength</span>
    <input type="range" id="dbg-bloom-str" min="0" max="10" step="0.1" value="3.5">
    <span id="dbg-bloom-str-val">3.50</span>
  </label>
  <label class="debug-row">
    <span>Bloom Radius</span>
    <input type="range" id="dbg-bloom-rad" min="0" max="2" step="0.01" value="0.1">
    <span id="dbg-bloom-rad-val">0.10</span>
  </label>
  <label class="debug-row">
    <span>Bloom Threshold</span>
    <input type="range" id="dbg-bloom-thr" min="0" max="3" step="0.05" value="1.0">
    <span id="dbg-bloom-thr-val">1.00</span>
  </label>
  <label class="debug-row">
    <span>Fog Density</span>
    <input type="range" id="dbg-fog-den" min="0" max="0.1" step="0.001" value="0.018">
    <span id="dbg-fog-den-val">0.018</span>
  </label>
</div>
```

**Step 2: Wire up the overlay in main.ts**

Add after the resize listener (around line 213), before the reusable vectors section:

```typescript
// ─── Debug overlay ──────────────────────────────────────────────────────────
const debugOverlay = document.getElementById("debug-overlay")!;

function bindDebugSlider(id: string, valId: string, apply: (v: number) => void) {
  const slider = document.getElementById(id) as HTMLInputElement;
  const valEl = document.getElementById(valId)!;
  slider.addEventListener("input", () => {
    const v = parseFloat(slider.value);
    valEl.textContent = v.toFixed(v < 1 ? 3 : 2);
    apply(v);
  });
}

bindDebugSlider("dbg-bloom-str", "dbg-bloom-str-val", (v) => { bloom.strength = v; });
bindDebugSlider("dbg-bloom-rad", "dbg-bloom-rad-val", (v) => { bloom.radius = v; });
bindDebugSlider("dbg-bloom-thr", "dbg-bloom-thr-val", (v) => { bloom.threshold = v; });
bindDebugSlider("dbg-fog-den", "dbg-fog-den-val", (v) => {
  (scene.fog as THREE.FogExp2).density = v;
});
```

**Step 3: Add backtick toggle + focus guard to keydown handler**

Replace the entire keydown handler:

```typescript
window.addEventListener("keydown", e => {
  // Debug overlay toggle
  if (e.key === "`") {
    debugOverlay.style.display = debugOverlay.style.display === "none" ? "block" : "none";
    e.preventDefault();
    return;
  }
  // Don't capture keys when a slider/input is focused
  if (document.activeElement instanceof HTMLInputElement) return;
  if (e.key === "q") { setActiveWeapon(activeWeaponIdx - 1); e.preventDefault(); return; }
  if (e.key === "e") { setActiveWeapon(activeWeaponIdx + 1); e.preventDefault(); return; }
  if (e.key === " ") { weapons[activeWeaponIdx].onFire(weaponCtx); e.preventDefault(); return; }
  keys.add(e.key.toLowerCase());
  e.preventDefault();
});
```

The `document.activeElement instanceof HTMLInputElement` guard ensures arrow keys adjust the slider value when a debug slider is focused, instead of being eaten by the game's movement handler.

**Step 4: Run build**

```bash
npm run build
```

**Step 5: Commit**

```bash
git add index.html src/game/main.ts
git commit -m "feat(game): debug overlay with bloom/fog sliders (backtick toggle)"
```

---

### Task 10: Run All Tests & Final Build

**Step 1: Run the full test suite**

```bash
npm test
```

Expected: All tests pass (existing + new).

**Step 2: Run the build**

```bash
npm run build
```

Expected: Clean build, zero errors.

**Step 3: Commit any remaining fixes**

If any tests fail or build errors arise, fix and commit.
