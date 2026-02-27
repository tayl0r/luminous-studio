import { Plugin } from "vite";
import { access, constants, mkdir, readdir, readFile, writeFile, rename, unlink } from "fs/promises";
import { join, resolve } from "path";
import type { IncomingMessage, ServerResponse } from "http";

const DEFAULT_PREFABS_DIR = resolve("data/prefabs");
const DEFAULT_BAKED_DIR = resolve("data/prefabs/baked");

/** Optional configuration for the API plugin. */
export interface ApiPluginConfig {
  prefabsDir?: string;
  bakedDir?: string;
}

/** Sanitize a prefab name — must be non-empty, no path separators, no ".." */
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
  const PREFABS_DIR = config?.prefabsDir ?? DEFAULT_PREFABS_DIR;
  const BAKED_DIR = config?.bakedDir ?? DEFAULT_BAKED_DIR;

  return {
    name: "luminous-studio-api",
    async configureServer(server) {
      // Ensure directories exist on startup
      await mkdir(PREFABS_DIR, { recursive: true });
      await mkdir(BAKED_DIR, { recursive: true });

      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
        const pathname = url.pathname;
        const method = req.method?.toUpperCase() ?? "GET";

        try {
          // GET /api/prefabs — list all prefab names
          if (pathname === "/api/prefabs" && method === "GET") {
            const files = await readdir(PREFABS_DIR);
            const prefabs = files
              .filter((f) => f.endsWith(".json"))
              .map((f) => f.replace(/\.json$/, ""));
            return json(res, 200, { prefabs });
          }

          // GET /api/prefabs/:name — load a single prefab
          const prefabMatch = pathname.match(/^\/api\/prefabs\/([^/]+)$/);
          if (prefabMatch && method === "GET") {
            const name = sanitizeName(decodeURIComponent(prefabMatch[1]));
            if (!name) return json(res, 400, { error: "Invalid prefab name" });

            const filePath = join(PREFABS_DIR, `${name}.json`);
            if (!(await fileExists(filePath))) {
              return json(res, 404, { error: `Prefab '${name}' not found` });
            }
            const content = await readFile(filePath, "utf-8");
            res.writeHead(200, { "Content-Type": "application/json" });
            return res.end(content);
          }

          // POST /api/save — save a prefab
          if (pathname === "/api/save" && method === "POST") {
            const body = await parseJsonBody(req) as { name?: string; data?: unknown } | null;
            if (!body || typeof body !== "object") {
              return json(res, 400, { error: "Invalid JSON body" });
            }
            const name = sanitizeName(body.name);
            if (!name) return json(res, 400, { error: "Invalid or missing 'name'" });
            if (body.data === undefined) return json(res, 400, { error: "Missing 'data'" });

            const filePath = join(PREFABS_DIR, `${name}.json`);
            await writeFile(filePath, JSON.stringify(body.data, null, 2), "utf-8");
            return json(res, 200, { ok: true });
          }

          // POST /api/duplicate — duplicate a prefab
          if (pathname === "/api/duplicate" && method === "POST") {
            const body = await parseJsonBody(req) as { source?: string; target?: string } | null;
            if (!body || typeof body !== "object") {
              return json(res, 400, { error: "Invalid JSON body" });
            }
            const source = sanitizeName(body.source);
            const target = sanitizeName(body.target);
            if (!source) return json(res, 400, { error: "Invalid or missing 'source'" });
            if (!target) return json(res, 400, { error: "Invalid or missing 'target'" });

            const srcPath = join(PREFABS_DIR, `${source}.json`);
            if (!(await fileExists(srcPath))) {
              return json(res, 404, { error: `Source prefab '${source}' not found` });
            }
            const content = await readFile(srcPath, "utf-8");
            const dstPath = join(PREFABS_DIR, `${target}.json`);
            await writeFile(dstPath, content, "utf-8");
            return json(res, 200, { ok: true });
          }

          // POST /api/rename — rename a prefab
          if (pathname === "/api/rename" && method === "POST") {
            const body = await parseJsonBody(req) as { oldName?: string; newName?: string } | null;
            if (!body || typeof body !== "object") {
              return json(res, 400, { error: "Invalid JSON body" });
            }
            const oldName = sanitizeName(body.oldName);
            const newName = sanitizeName(body.newName);
            if (!oldName) return json(res, 400, { error: "Invalid or missing 'oldName'" });
            if (!newName) return json(res, 400, { error: "Invalid or missing 'newName'" });

            const oldPath = join(PREFABS_DIR, `${oldName}.json`);
            if (!(await fileExists(oldPath))) {
              return json(res, 404, { error: `Prefab '${oldName}' not found` });
            }
            const newPath = join(PREFABS_DIR, `${newName}.json`);
            await rename(oldPath, newPath);

            // Also rename the baked GLB if it exists
            const oldGlb = join(BAKED_DIR, `${oldName}.glb`);
            if (await fileExists(oldGlb)) {
              const newGlb = join(BAKED_DIR, `${newName}.glb`);
              await rename(oldGlb, newGlb);
            }

            return json(res, 200, { ok: true });
          }

          // DELETE /api/delete — delete a prefab
          if (pathname === "/api/delete" && method === "DELETE") {
            const body = await parseJsonBody(req) as { name?: string } | null;
            if (!body || typeof body !== "object") {
              return json(res, 400, { error: "Invalid JSON body" });
            }
            const name = sanitizeName(body.name);
            if (!name) return json(res, 400, { error: "Invalid or missing 'name'" });

            const jsonPath = join(PREFABS_DIR, `${name}.json`);
            if (!(await fileExists(jsonPath))) {
              return json(res, 404, { error: `Prefab '${name}' not found` });
            }
            await unlink(jsonPath);

            // Also delete the optional baked .glb file
            const glbPath = join(BAKED_DIR, `${name}.glb`);
            if (await fileExists(glbPath)) {
              await unlink(glbPath);
            }
            return json(res, 200, { ok: true });
          }

          // POST /api/bake?name=prefabName — upload a GLB binary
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
