/**
 * ApiClient — typed async wrappers for the Luminous Studio prefab API.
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

/** Response shape for the list-prefabs endpoint. */
export interface ListPrefabsResponse {
  prefabs: string[];
}

/** Response shape for mutation endpoints (save, duplicate, rename, delete, bake). */
export interface OkResponse {
  ok: true;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** List all saved prefab names (without extension). */
export async function listPrefabs(): Promise<ListPrefabsResponse> {
  const res = await fetch("/api/prefabs");
  await assertOk(res);
  return res.json() as Promise<ListPrefabsResponse>;
}

/** Load a single prefab by name. Returns the parsed JSON data. */
export async function loadPrefab(name: string): Promise<unknown> {
  const res = await fetch(`/api/prefabs/${encodeURIComponent(name)}`);
  await assertOk(res);
  return res.json();
}

/** Save (create or overwrite) a prefab. */
export async function savePrefab(name: string, data: unknown): Promise<OkResponse> {
  const res = await fetch("/api/save", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, data }),
  });
  await assertOk(res);
  return res.json() as Promise<OkResponse>;
}

/** Duplicate an existing prefab under a new name. */
export async function duplicatePrefab(source: string, target: string): Promise<OkResponse> {
  const res = await fetch("/api/duplicate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ source, target }),
  });
  await assertOk(res);
  return res.json() as Promise<OkResponse>;
}

/** Rename a prefab. */
export async function renamePrefab(oldName: string, newName: string): Promise<OkResponse> {
  const res = await fetch("/api/rename", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ oldName, newName }),
  });
  await assertOk(res);
  return res.json() as Promise<OkResponse>;
}

/** Delete a prefab (and its optional baked GLB). */
export async function deletePrefab(name: string): Promise<OkResponse> {
  const res = await fetch("/api/delete", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  await assertOk(res);
  return res.json() as Promise<OkResponse>;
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
