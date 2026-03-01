import { Plugin } from "vite";
import { access, constants, mkdir, readdir, readFile, writeFile, rename, unlink } from "fs/promises";
import { join, resolve } from "path";
import { spawn } from "child_process";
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

/** Track in-flight AI requests per session to prevent concurrent calls. */
const aiInflight = new Set<string>();

// ─── NDJSON event filtering for AI Modeler ───

/** Events dropped entirely — never forwarded to the client. */
const IGNORED_EVENTS: Record<string, Set<string> | true> = {
  "rate_limit_event": true,
  "system": new Set(["hook_started", "hook_response", "init"]),
};

function isIgnoredEvent(evt: { type?: string; subtype?: string }): boolean {
  const rule = IGNORED_EVENTS[evt.type ?? ""];
  if (!rule) return false;
  if (rule === true) return true;
  return rule.has(evt.subtype ?? "");
}

/** Keys stripped recursively from all objects. */
const GLOBALLY_STRIPPED_KEYS = new Set([
  "tool_use_id", "usage", "modelUsage", "total_cost_usd",
  "fast_mode_state", "noOutputExpected",
]);

/** Top-level keys removed from all events. */
const GLOBAL_TOP_DENY = new Set(["session_id", "uuid"]);

/** Top-level keys removed from assistant events only. */
const ASSISTANT_TOP_DENY = new Set(["type"]);

/** Keys removed from message sub-object on assistant events. */
const MESSAGE_DENY = new Set(["model", "id", "type", "usage"]);

/** Keys removed from message.content[] blocks. */
const CONTENT_BLOCK_DENY = new Set(["signature"]);

/** Recursively strip denied keys and null/empty values. */
function stripKeys(obj: unknown, denyKeys: Set<string>): unknown {
  if (Array.isArray(obj)) {
    const arr = obj.map((item) => stripKeys(item, denyKeys)).filter((v) => v !== undefined);
    return arr.length > 0 ? arr : undefined;
  }
  if (obj !== null && typeof obj === "object") {
    const out: Record<string, unknown> = {};
    let hasKeys = false;
    for (const [k, v] of Object.entries(obj)) {
      if (denyKeys.has(k) || GLOBALLY_STRIPPED_KEYS.has(k)) continue;
      if (v === null || v === "") continue;
      const cleaned = stripKeys(v, denyKeys);
      if (cleaned === undefined) continue;
      out[k] = cleaned;
      hasKeys = true;
    }
    return hasKeys ? out : undefined;
  }
  return obj;
}

/** Clean an NDJSON event before forwarding to the client. */
function cleanEvent(raw: Record<string, unknown>): Record<string, unknown> | null {
  if (isIgnoredEvent(raw as { type?: string; subtype?: string })) return null;

  // Top-level deny
  const evt: Record<string, unknown> = {};
  const isAssistant = raw.type === "assistant";
  const topDeny = isAssistant ? ASSISTANT_TOP_DENY : new Set<string>();
  for (const [k, v] of Object.entries(raw)) {
    if (GLOBAL_TOP_DENY.has(k) || topDeny.has(k)) continue;
    evt[k] = v;
  }

  // Clean message sub-object for assistant events
  if (isAssistant && evt.message && typeof evt.message === "object") {
    const msg = evt.message as Record<string, unknown>;
    const cleanedMsg: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(msg)) {
      if (MESSAGE_DENY.has(k)) continue;
      cleanedMsg[k] = v;
    }
    // Clean content blocks
    if (Array.isArray(cleanedMsg.content)) {
      cleanedMsg.content = cleanedMsg.content.map((block: Record<string, unknown>) => {
        if (typeof block !== "object" || block === null) return block;
        const cleanedBlock: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(block)) {
          if (CONTENT_BLOCK_DENY.has(k)) continue;
          cleanedBlock[k] = v;
        }
        return cleanedBlock;
      });
    }
    evt.message = cleanedMsg;
  }

  // Recursive strip of globally denied keys + nulls/empties
  const result = stripKeys(evt, new Set()) as Record<string, unknown> | undefined;
  return result ?? null;
}

/** Build the system prompt for the AI Modeler, given a prefab name and its JSON content. */
function buildAiSystemPrompt(prefabName: string, prefabJson: string): string {
  return `You are an AI modeler for a low-poly 3D editor. \
You build models by composing primitive shapes (cubes, spheres, planes, pyramids, columns, cones, tori, capsules, rings, torus knots, wedges, icospheres) \
into a tree of nodes with transforms, colors, and glow.

You are working on a prefab called "${prefabName}". \
Based on the user's input, create or modify this prefab and \
write the prefab JSON to:
\`data/prefabs/${prefabName}.json\`

## Prefab JSON format

A prefab is a tree of nodes. The root is always type "transform". Each node:

\`\`\`ts
{
  id: string,          // UUID — you MUST generate unique UUIDs for every node
  name: string,        // display name
  type: "transform" | "cube" | "sphere" | "plane" | "pyramid" | "column" | "cone" | "torus" | "capsule" | "ring" | "torusKnot" | "wedge" | "icosphere",
  transform: {
    position: [x, y, z],   // world-relative to parent
    rotation: [x, y, z],   // Euler degrees
    scale:    [x, y, z],
  },
  geometryParams?: { ... },  // type-specific, see below
  color?: string,            // hex e.g. "#ff00ff" (primitives only)
  luminance?: number,        // 0–5, emissive glow intensity (primitives only)
  opacity?: number,          // 0–1 (primitives only)
  children: Node[],
}
\`\`\`

### Primitive types and their geometryParams

- **cube**: \`{ width, height, depth }\` — default 1 each
- **sphere**: \`{ segments }\` — default 16 (radius is always 0.5, use scale to size)
- **plane**: \`{ width, height }\` — default 1 each
- **pyramid**: \`{ radius, height }\` — default 0.5, 1 (4-sided cone)
- **column**: \`{ radiusTop, radiusBottom, height, segments }\` — default 0.3, 0.3, 1, 12
- **cone**: \`{ radius, height, segments }\` — default 0.5, 1, 16
- **torus**: \`{ radius, tube, radialSegments, tubularSegments }\` — default 0.4, 0.15, 12, 24
- **capsule**: \`{ radius, length, capSegments, radialSegments }\` — default 0.25, 0.5, 8, 12
- **ring**: \`{ innerRadius, outerRadius, segments }\` — default 0.25, 0.5, 24
- **torusKnot**: \`{ radius, tube, tubularSegments, radialSegments, p, q }\` — default 0.35, 0.1, 48, 8, 2, 3
- **wedge**: \`{ width, height, depth }\` — default 1, 1, 1 (right-triangle prism, centered)
- **icosphere**: \`{ radius, detail }\` — default 0.5, 1 (icosahedron-based sphere)

### Transform nodes

Type "transform" is a group with no geometry — used to organize and transform children together. Transform nodes do NOT have color/luminance/opacity.

### Coordinate system

Y is up. Models should sit on the ground plane (y=0). A unit cube at position [0, 0.5, 0] with scale [1,1,1] rests exactly on the ground. A typical model is around 5 units tall.

## Example: simple character

\`\`\`json
{
  "id": "a0000000-0000-0000-0000-000000000000",
  "name": "Root",
  "type": "transform",
  "transform": { "position": [0,0,0], "rotation": [0,0,0], "scale": [1,1,1] },
  "children": [
    {
      "id": "a0000000-0000-0000-0000-000000000001",
      "name": "body",
      "type": "cube",
      "transform": { "position": [0,1.5,0], "rotation": [0,0,0], "scale": [1,2,0.6] },
      "geometryParams": { "width": 1, "height": 1, "depth": 1 },
      "color": "#1100fa",
      "luminance": 1,
      "opacity": 1,
      "children": []
    },
    {
      "id": "a0000000-0000-0000-0000-000000000002",
      "name": "head",
      "type": "sphere",
      "transform": { "position": [0,3,0], "rotation": [0,0,0], "scale": [0.8,0.8,0.8] },
      "geometryParams": { "segments": 8 },
      "color": "#00eeff",
      "luminance": 0.5,
      "opacity": 1,
      "children": []
    }
  ]
}
\`\`\`

## Example: tree

\`\`\`json
{
  "id": "b0000000-0000-0000-0000-000000000000",
  "name": "Root",
  "type": "transform",
  "transform": { "position": [0,0,0], "rotation": [0,0,0], "scale": [1,1,1] },
  "children": [
    {
      "id": "b0000000-0000-0000-0000-000000000001",
      "name": "trunk",
      "type": "column",
      "transform": { "position": [0,1,0], "rotation": [0,0,0], "scale": [1,1,1] },
      "geometryParams": { "radiusTop": 0.15, "radiusBottom": 0.25, "height": 2, "segments": 8 },
      "color": "#553311",
      "luminance": 0,
      "opacity": 1,
      "children": []
    },
    {
      "id": "b0000000-0000-0000-0000-000000000002",
      "name": "canopy",
      "type": "sphere",
      "transform": { "position": [0,2.8,0], "rotation": [0,0,0], "scale": [2,1.5,2] },
      "geometryParams": { "segments": 8 },
      "color": "#00aa44",
      "luminance": 0.3,
      "opacity": 1,
      "children": []
    }
  ]
}
\`\`\`

## Current prefab

\`\`\`json
${prefabJson}
\`\`\`

## Rules

1. Write the FULL prefab JSON tree (root included) directly to the file. Do NOT print the JSON to the chat.
2. Every node MUST have a unique UUID in its \`id\` field.
3. Keep models low-poly and stylized — this is a retro/neon aesthetic game.
4. Use luminance (glow) tastefully: 0 for non-glowing parts, 0.3–1.5 for subtle glow, 2+ for bright neon.
5. Name nodes descriptively (e.g. "left arm", "roof", "wheel").
6. Keep the tree organized — use transform groups to logically group parts.
7. Reply with a brief summary of what you built/changed. Do NOT include the JSON in your response.`;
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

          // POST /api/ai/message — send a message to Claude CLI (SSE streaming)
          if (pathname === "/api/ai/message" && method === "POST") {
            const body = await parseJsonBody(req) as {
              sessionId?: string;
              message?: string;
              isNew?: boolean;
              prefabName?: string;
            } | null;
            if (!body || typeof body !== "object") {
              return json(res, 400, { error: "Invalid JSON body" });
            }
            const { sessionId, message, isNew, prefabName } = body;
            if (
              !sessionId ||
              typeof sessionId !== "string" ||
              !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sessionId)
            ) {
              return json(res, 400, { error: "Invalid or missing 'sessionId' (UUID)" });
            }
            if (!message || typeof message !== "string") {
              return json(res, 400, { error: "Invalid or missing 'message'" });
            }
            if (aiInflight.has(sessionId)) {
              return json(res, 409, { error: "A request is already in-flight for this session" });
            }

            // Build the full prompt: on new sessions, prepend the system prompt
            let fullMessage = message;
            if (isNew) {
              const safeName = sanitizeName(prefabName);
              if (!safeName) {
                return json(res, 400, { error: "Invalid or missing 'prefabName' for new session" });
              }
              const prefabPath = join(dirs.prefab, `${safeName}.json`);
              if (!(await fileExists(prefabPath))) {
                return json(res, 404, { error: `Prefab '${safeName}' not found` });
              }
              const prefabJson = await readFile(prefabPath, "utf-8");
              const systemPrompt = buildAiSystemPrompt(safeName, prefabJson);
              fullMessage = systemPrompt + "\n\n---\n\nUser request: " + message;
            }

            aiInflight.add(sessionId);
            const tag = `[AI ${sessionId.slice(0, 8)}]`;
            console.log(`${tag} ← [${prefabName ?? "no prefab"}] ${message}`);

            // SSE headers
            res.writeHead(200, {
              "Content-Type": "text/event-stream",
              "Cache-Control": "no-cache",
              "Connection": "keep-alive",
            });

            /** Write an SSE event to the client and log it. */
            const sendSSE = (event: string, data: unknown) => {
              if (event === "message") {
                const d = data as Record<string, unknown>;
                const preview = JSON.stringify(data).slice(0, 300);
                console.log(`${tag} → message type=${d.type} subtype=${d.subtype ?? "-"} | ${preview}`);
              } else {
                console.log(`${tag} → ${event}`);
              }
              res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
            };

            // Send the full prompt to the client so the {i} modal can show it
            if (isNew) {
              sendSSE("prompt", { text: fullMessage });
            }

            const baseArgs = ["-p", "--verbose", "--output-format", "stream-json", "--include-partial-messages"];

            // Always try --resume first. If the session doesn't exist yet,
            // the CLI will fail and we retry with --session-id.
            const startChild = (mode: "resume" | "new") => {
              const args = [...baseArgs, mode === "resume" ? "--resume" : "--session-id", sessionId];
              console.log(`${tag} spawning (${mode}): claude ${args.join(" ")}`);

              let settled = false;
              let lineBuf = "";
              let doneSent = false;
              let sessionNotFound = false;
              let sessionAlreadyInUse = false;
              const stderrChunks: Buffer[] = [];
              const child = spawn("claude", args, { stdio: ["pipe", "pipe", "pipe"] });

              const timeout = setTimeout(() => {
                if (!settled) {
                  sendSSE("error", { error: "Request timed out after 600 seconds" });
                  child.kill();
                }
              }, 600_000);

              req.on("close", () => {
                if (!settled) {
                  console.log(`${tag} client disconnected, killing child`);
                  child.kill();
                }
              });

              child.stdin.write(fullMessage);
              child.stdin.end();
              child.stdin.on("error", () => { /* swallow EPIPE */ });

              child.stdout.on("data", (chunk: Buffer) => {
                lineBuf += chunk.toString("utf-8");
                const lines = lineBuf.split("\n");
                lineBuf = lines.pop()!;
                for (const line of lines) {
                  if (!line.trim()) continue;
                  try {
                    const raw = JSON.parse(line);
                    console.log(`${tag} raw: type=${raw.type} subtype=${raw.subtype ?? "-"}`);
                    // Detect session errors in stdout for retry logic
                    if (raw.type === "result" && raw.subtype === "error_during_execution" && Array.isArray(raw.errors)) {
                      const errText = raw.errors.join(" ");
                      if (errText.includes("No conversation found") || errText.includes("No session found")) {
                        sessionNotFound = true;
                        continue;
                      }
                      if (errText.includes("already in use")) {
                        sessionAlreadyInUse = true;
                        continue;
                      }
                    }
                    if (raw.type === "result" && raw.subtype === "success") {
                      doneSent = true;
                    }
                    const cleaned = cleanEvent(raw);
                    if (cleaned) {
                      sendSSE("message", cleaned);
                    }
                  } catch {
                    console.warn(`${tag} malformed NDJSON line: ${line.slice(0, 200)}`);
                  }
                }
              });

              child.stderr.on("data", (chunk: Buffer) => {
                stderrChunks.push(chunk);
                console.warn(`${tag} stderr: ${chunk.toString("utf-8").trimEnd()}`);
              });

              const cleanup = (reason: string) => {
                console.log(`${tag} cleanup (${reason})`);
                aiInflight.delete(sessionId);
                clearTimeout(timeout);
                res.end();
              };

              child.on("error", (err: NodeJS.ErrnoException) => {
                if (settled) return;
                settled = true;
                const msg = err.code === "ENOENT"
                  ? "Claude CLI not found on PATH"
                  : err.message;
                sendSSE("error", { error: msg });
                cleanup("spawn error");
              });

              child.on("close", (code) => {
                if (settled) return;
                settled = true;
                console.log(`${tag} process closed with code ${code}`);

                const stderr = Buffer.concat(stderrChunks).toString("utf-8");

                // Flush remaining buffer FIRST so session-error flags are up-to-date
                if (lineBuf.trim()) {
                  try {
                    const raw = JSON.parse(lineBuf);
                    if (raw.type === "result" && raw.subtype === "error_during_execution" && Array.isArray(raw.errors)) {
                      const errText = raw.errors.join(" ");
                      if (errText.includes("No conversation found") || errText.includes("No session found")) {
                        sessionNotFound = true;
                      } else if (errText.includes("already in use")) {
                        sessionAlreadyInUse = true;
                      }
                    }
                    if (raw.type === "result" && raw.subtype === "success") {
                      doneSent = true;
                    }
                    if (!sessionNotFound && !sessionAlreadyInUse) {
                      const cleaned = cleanEvent(raw);
                      if (cleaned) {
                        sendSSE("message", cleaned);
                      }
                    }
                  } catch {
                    console.warn(`${tag} unparseable lineBuf: ${lineBuf.slice(0, 200)}`);
                  }
                }

                // Retry: --resume failed because session doesn't exist → try --session-id
                if (code !== 0 && mode === "resume" && isNew && (sessionNotFound || stderr.includes("No session found") || stderr.includes("No conversation found"))) {
                  console.log(`${tag} session not found, retrying with --session-id`);
                  startChild("new");
                  return;
                }
                // Retry: --session-id failed because session already exists → try --resume
                if (code !== 0 && mode === "new" && (sessionAlreadyInUse || stderr.includes("already in use"))) {
                  console.log(`${tag} session already exists, retrying with --resume`);
                  startChild("resume");
                  return;
                }

                if (code !== 0) {
                  sendSSE("error", { error: stderr || `Process exited with code ${code}` });
                } else if (!doneSent) {
                  sendSSE("error", { error: "CLI exited without a result event" });
                }
                cleanup(`exit ${code}`);
              });
            };

            // Always try --resume first to handle the case where a previous
            // attempt created the session but the client never got confirmation
            startChild(isNew ? "resume" : "resume");

            return;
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
