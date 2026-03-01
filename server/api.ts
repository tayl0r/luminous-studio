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
