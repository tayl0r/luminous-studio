/**
 * ApiClient — typed async wrappers for the Luminous Studio generic object API.
 *
 * The server exposes generic /api/objects endpoints parameterised by `type`.
 * This module provides both generic functions and prefab-specific convenience
 * wrappers that maintain backward compatibility for existing callers.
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

/** A single object entry returned by the list endpoint. */
export interface ObjectEntry {
  name: string;
  type: string;
}

/** Response shape for the list-objects endpoint. */
export interface ListObjectsResponse {
  objects: ObjectEntry[];
}

/** Response shape for the legacy list-prefabs wrapper. */
export interface ListPrefabsResponse {
  prefabs: string[];
}

/** Response shape for mutation endpoints (save, duplicate, rename, delete, bake). */
export interface OkResponse {
  ok: true;
}

// ─── Generic Object API ───

/** List objects, optionally filtered by type. */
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

/** Duplicate an existing object under a new name. */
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

// ─── Prefab Convenience Wrappers ───

/** List all saved prefab names (without extension). */
export async function listPrefabs(): Promise<ListPrefabsResponse> {
  const result = await listObjects("prefab");
  return { prefabs: result.objects.map((o) => o.name) };
}

/** Load a single prefab by name. Returns the parsed JSON data. */
export async function loadPrefab(name: string): Promise<unknown> {
  return loadObject("prefab", name);
}

/** Save (create or overwrite) a prefab. */
export async function savePrefab(name: string, data: unknown): Promise<OkResponse> {
  return saveObject("prefab", name, data);
}

/** Duplicate an existing prefab under a new name. */
export async function duplicatePrefab(source: string, target: string): Promise<OkResponse> {
  return duplicateObject("prefab", source, target);
}

/** Rename a prefab. */
export async function renamePrefab(oldName: string, newName: string): Promise<OkResponse> {
  return renameObject("prefab", oldName, newName);
}

/** Delete a prefab (and its optional baked GLB). */
export async function deletePrefab(name: string): Promise<OkResponse> {
  return deleteObject("prefab", name);
}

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

// ─── AI Modeler ───

export interface AiMessageResponse { response: string }

export interface AiStreamCallbacks {
  onChunk: (text: string) => void;
  onThinking?: (text: string) => void;
  onTool?: (tool: { name: string; input: Record<string, unknown> }) => void;
  onToolInput?: (json: string) => void;
  onToolResult?: (result: { content: string; is_error: boolean }) => void;
  onPrompt?: (text: string) => void;
}

/** Send a message to the Claude CLI backend via SSE streaming. */
export async function sendAiMessageStreaming(
  sessionId: string,
  message: string,
  isNew: boolean,
  prefabName: string | undefined,
  callbacks: AiStreamCallbacks,
  signal?: AbortSignal,
): Promise<AiMessageResponse> {
  const res = await fetch("/api/ai/message", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionId, message, isNew, prefabName }),
    signal,
  });
  await assertOk(res);

  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let result: AiMessageResponse | null = null;
  let streamError: string | null = null;
  let accumulatedText = "";
  let accumulatedThinking = "";
  let accumulatedToolInput = "";
  const sentToolIds = new Set<string>();

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });

    // Split on double-newline (SSE block separator)
    const blocks = buf.split("\n\n");
    buf = blocks.pop()!;

    for (const block of blocks) {
      if (!block.trim()) continue;
      let event = "";
      let data = "";
      for (const line of block.split("\n")) {
        if (line.startsWith("event: ")) event = line.slice(7);
        else if (line.startsWith("data: ")) data = line.slice(6);
      }
      if (!event || !data) continue;
      try {
        const parsed = JSON.parse(data);
        if (event === "prompt") {
          callbacks.onPrompt?.(parsed.text);
        } else if (event === "message") {
          const evt = parsed;

          // stream_event: raw API deltas (--verbose mode)
          if (evt.type === "stream_event" && evt.event) {
            const inner = evt.event;
            if (inner.type === "content_block_delta") {
              if (inner.delta?.type === "text_delta" && inner.delta.text) {
                accumulatedText += inner.delta.text;
                callbacks.onChunk(accumulatedText);
              } else if (inner.delta?.type === "thinking_delta" && inner.delta.thinking) {
                accumulatedThinking += inner.delta.thinking;
                callbacks.onThinking?.(accumulatedThinking);
              } else if (inner.delta?.type === "input_json_delta" && inner.delta.partial_json) {
                accumulatedToolInput += inner.delta.partial_json;
                callbacks.onToolInput?.(accumulatedToolInput);
              }
            } else if (inner.type === "content_block_start") {
              if (inner.content_block?.type === "tool_use" && inner.content_block.id) {
                const id = inner.content_block.id as string;
                if (!sentToolIds.has(id)) {
                  sentToolIds.add(id);
                  accumulatedToolInput = "";
                  callbacks.onTool?.({ name: inner.content_block.name, input: {} });
                }
              } else if (inner.content_block?.type === "thinking") {
                accumulatedThinking = "";
              }
            }
          // assistant: accumulated partial messages (--include-partial-messages)
          } else if (evt.type === "assistant") {
            const content = evt.message?.content;
            if (Array.isArray(content)) {
              const textPart = content.filter((c: { type: string }) => c.type === "text").pop();
              if (textPart) {
                accumulatedText = textPart.text;
                callbacks.onChunk(accumulatedText);
              }
              for (const c of content) {
                if (c.type === "tool_use" && c.id && !sentToolIds.has(c.id)) {
                  sentToolIds.add(c.id);
                  callbacks.onTool?.({ name: c.name, input: c.input });
                }
              }
            }
          } else if (evt.type === "user") {
            const content = evt.message?.content;
            if (Array.isArray(content)) {
              for (const c of content) {
                if (c.type === "tool_result") {
                  callbacks.onToolResult?.({ content: c.content ?? "", is_error: !!c.is_error });
                }
              }
            }
          } else if (evt.type === "result" && evt.subtype === "success") {
            result = { response: evt.result ?? "" };
          }
        } else if (event === "error") {
          streamError = parsed.error;
        }
      } catch { /* skip malformed SSE data */ }
    }
  }

  if (streamError) {
    throw new Error(streamError);
  }
  return result ?? { response: "" };
}

/** Extract a meaningful error message, preferring the server-provided detail. */
export function getErrorMessage(err: unknown): string {
  if (
    err instanceof ApiError &&
    typeof err.body === "object" &&
    err.body !== null &&
    "error" in err.body
  ) {
    return (err.body as { error: string }).error;
  }
  return err instanceof Error ? err.message : String(err);
}
