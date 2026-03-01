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
