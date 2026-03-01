import type { EditorStore } from "../store/EditorStore";
import type { EditorCamera } from "../scene/EditorCamera";

// ─── URL state persistence — encode editor state in query params ─────────────

export interface UrlState {
  prefab?: string;
  selectedId?: string;
  camera?: { pos: [number, number, number]; target: [number, number, number] };
  renderConfig?: string;
}

/** Parse current URL search params into editor state. */
export function readUrlState(): UrlState {
  const params = new URLSearchParams(window.location.search);
  const state: UrlState = {};

  const prefab = params.get("prefab");
  if (prefab) state.prefab = prefab;

  const sel = params.get("sel");
  if (sel) state.selectedId = sel;

  const cam = params.get("cam");
  if (cam) {
    const parts = cam.split(",").map(Number);
    if (parts.length >= 6 && parts.every((n) => !Number.isNaN(n))) {
      const pos: [number, number, number] = [parts[0], parts[1], parts[2]];
      const target: [number, number, number] = [parts[3], parts[4], parts[5]];

      // 7th value = explicit zoom (orbit distance). Override position distance if present.
      if (parts.length >= 7 && parts[6] > 0) {
        const dx = pos[0] - target[0];
        const dy = pos[1] - target[1];
        const dz = pos[2] - target[2];
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (dist > 0) {
          const scale = parts[6] / dist;
          pos[0] = target[0] + dx * scale;
          pos[1] = target[1] + dy * scale;
          pos[2] = target[2] + dz * scale;
        }
      }

      state.camera = { pos, target };
    }
  }

  const rc = params.get("renderConfig");
  if (rc) state.renderConfig = rc;

  return state;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Build search params from current store + camera state and push to URL. */
function syncUrlState(store: EditorStore, camera: EditorCamera): void {
  const params = new URLSearchParams();

  if (store.currentPrefabName) {
    params.set("prefab", store.currentPrefabName);
  }

  const selId = store.selectedIds.size === 1 ? [...store.selectedIds][0] : null;
  if (selId) {
    params.set("sel", selId);
  }

  const p = camera.camera.position;
  const t = camera.controls.target;
  const zoom = r1(p.distanceTo(t));
  params.set("cam", [r1(p.x), r1(p.y), r1(p.z), r1(t.x), r1(t.y), r1(t.z), zoom].join(","));

  if (store.activeRenderConfigName) {
    params.set("renderConfig", store.activeRenderConfigName);
  }

  const search = params.toString();
  const newUrl = search ? `${window.location.pathname}?${search}` : window.location.pathname;
  history.replaceState(null, "", newUrl);
}

/** Debounced version of syncUrlState (~300ms). Returns a dispose function. */
export function createUrlSync(store: EditorStore, camera: EditorCamera): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;

  const flush = () => {
    timer = null;
    syncUrlState(store, camera);
  };

  const schedule = () => {
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(flush, 300);
  };

  const unsubStore = store.subscribe(schedule);
  const unsubCamera = camera.onChange(schedule);

  // Initial sync
  schedule();

  return () => {
    if (timer !== null) clearTimeout(timer);
    unsubStore();
    unsubCamera();
  };
}
