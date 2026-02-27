import { useState, useEffect, useCallback, useRef } from "react";
import type { IDockviewPanelProps } from "dockview";
import { useEditorStore } from "../EditorContext";
import { ContextMenu, type MenuItem } from "../components/ContextMenu";
import * as ApiClient from "../persistence/ApiClient";
import type { PrefabNode } from "../primitives/types";

// ─── ProjectExplorer — browse, open, and manage saved prefab files ──────────

export function ProjectExplorer(_props: IDockviewPanelProps) {
  const store = useEditorStore();
  const [prefabs, setPrefabs] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Context menu state
  const [ctxMenu, setCtxMenu] = useState<{
    x: number;
    y: number;
    prefabName: string;
  } | null>(null);

  // Inline rename state
  const [renamingName, setRenamingName] = useState<string | null>(null);

  // ── Fetch prefab list ─────────────────────────────────────────────────

  const fetchPrefabs = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const result = await ApiClient.listPrefabs();
      setPrefabs(result.prefabs);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load prefabs");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPrefabs();
  }, [fetchPrefabs]);

  // ── Open prefab (double-click) ────────────────────────────────────────

  const handleOpen = useCallback(
    async (name: string) => {
      try {
        const data = await ApiClient.loadPrefab(name);
        const rootNode = deserializePrefabData(data);
        store.loadPrefab(name, rootNode);
      } catch (e) {
        console.error("Failed to open prefab:", e);
      }
    },
    [store],
  );

  // ── New prefab ────────────────────────────────────────────────────────

  const handleNewPrefab = useCallback(async () => {
    const name = window.prompt("New prefab name:");
    if (!name || !name.trim()) return;

    const trimmed = name.trim();
    store.newPrefab(trimmed);

    // Save the empty prefab to the server
    try {
      await ApiClient.savePrefab(trimmed, store.prefabTree);
      await fetchPrefabs();
    } catch (e) {
      console.error("Failed to save new prefab:", e);
      // Roll back: clear the prefab name since it wasn't saved
      store.clearScene();
      store.setCurrentPrefabName(null);
    }
  }, [store, fetchPrefabs]);

  // ── Context menu handlers ─────────────────────────────────────────────

  const handleContextMenu = useCallback(
    (e: React.MouseEvent, prefabName: string) => {
      e.preventDefault();
      e.stopPropagation();
      setCtxMenu({ x: e.clientX, y: e.clientY, prefabName });
    },
    [],
  );

  const closeCtxMenu = useCallback(() => setCtxMenu(null), []);

  const handleRename = useCallback(
    async (oldName: string, newName: string) => {
      if (!newName.trim() || newName.trim() === oldName) {
        setRenamingName(null);
        return;
      }

      try {
        await ApiClient.renamePrefab(oldName, newName.trim());
        // If the renamed prefab is currently open, update the name
        if (store.currentPrefabName === oldName) {
          store.setCurrentPrefabName(newName.trim());
        }
        await fetchPrefabs();
      } catch (e) {
        console.error("Failed to rename prefab:", e);
      }
      setRenamingName(null);
    },
    [store, fetchPrefabs],
  );

  const handleDelete = useCallback(
    async (name: string) => {
      const confirmed = window.confirm(`Delete prefab "${name}"?`);
      if (!confirmed) return;

      try {
        await ApiClient.deletePrefab(name);
        // If the deleted prefab was open, clear the scene and reset state
        if (store.currentPrefabName === name) {
          store.clearScene();
          store.setCurrentPrefabName(null);
          store.isDirty = false;
        }
        await fetchPrefabs();
      } catch (e) {
        console.error("Failed to delete prefab:", e);
      }
    },
    [store, fetchPrefabs],
  );

  const handleDuplicate = useCallback(
    async (name: string) => {
      try {
        let target = `${name} (Copy)`;
        // Check for collisions and increment
        let counter = 2;
        while (prefabs.includes(target)) {
          target = `${name} (Copy ${counter})`;
          counter++;
        }
        await ApiClient.duplicatePrefab(name, target);
        await fetchPrefabs();
      } catch (e) {
        console.error("Failed to duplicate prefab:", e);
      }
    },
    [prefabs, fetchPrefabs],
  );

  const buildMenuItems = useCallback(
    (prefabName: string): MenuItem[] => [
      {
        label: "Rename",
        action: () => setRenamingName(prefabName),
      },
      {
        label: "Duplicate",
        action: () => handleDuplicate(prefabName),
      },
      {
        label: "Delete",
        action: () => handleDelete(prefabName),
      },
    ],
    [handleDuplicate, handleDelete],
  );

  // ── Render ─────────────────────────────────────────────────────────────

  return (
    <div className="project-explorer" data-testid="project-explorer">
      {/* Header with New Prefab button */}
      <div className="project-explorer-header">
        <span className="project-explorer-title">Prefabs</span>
        <button
          className="project-explorer-new-btn"
          onClick={handleNewPrefab}
          data-testid="new-prefab-btn"
        >
          + New
        </button>
      </div>

      {/* Prefab list */}
      <div className="project-explorer-list">
        {loading && (
          <div className="project-explorer-status">Loading...</div>
        )}

        {error && (
          <div className="project-explorer-status project-explorer-error">
            {error}
          </div>
        )}

        {!loading && !error && prefabs.length === 0 && (
          <div className="project-explorer-status">No prefabs yet</div>
        )}

        {prefabs.map((name) => (
          <PrefabItem
            key={name}
            name={name}
            isActive={store.currentPrefabName === name}
            isDirty={store.currentPrefabName === name && store.isDirty}
            isRenaming={renamingName === name}
            onOpen={handleOpen}
            onContextMenu={handleContextMenu}
            onRenameSubmit={(newName) => handleRename(name, newName)}
          />
        ))}
      </div>

      {ctxMenu && (
        <ContextMenu
          x={ctxMenu.x}
          y={ctxMenu.y}
          items={buildMenuItems(ctxMenu.prefabName)}
          onClose={closeCtxMenu}
        />
      )}
    </div>
  );
}

// ─── PrefabItem — a single prefab entry in the list ─────────────────────────

interface PrefabItemProps {
  name: string;
  isActive: boolean;
  isDirty: boolean;
  isRenaming: boolean;
  onOpen: (name: string) => void;
  onContextMenu: (e: React.MouseEvent, name: string) => void;
  onRenameSubmit: (newName: string) => void;
}

function PrefabItem({
  name,
  isActive,
  isDirty,
  isRenaming,
  onOpen,
  onContextMenu,
  onRenameSubmit,
}: PrefabItemProps) {
  return (
    <div
      className={`project-explorer-item ${isActive ? "project-explorer-item-active" : ""}`}
      onDoubleClick={() => onOpen(name)}
      onContextMenu={(e) => onContextMenu(e, name)}
      data-testid={`prefab-item-${name}`}
    >
      <span className="project-explorer-item-icon">{"\u25A0"}</span>
      {isRenaming ? (
        <InlineRenameInput initialValue={name} onSubmit={onRenameSubmit} />
      ) : (
        <span className="project-explorer-item-name">
          {name}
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
          onSubmit(initialValue); // cancel = keep old name
        }
      }}
      onBlur={(e) => onSubmit(e.target.value)}
      onClick={(e) => e.stopPropagation()}
      data-testid="prefab-rename-input"
    />
  );
}

// ─── Basic deserialization helper ────────────────────────────────────────────

/**
 * Basic deserialization of prefab JSON data into a PrefabNode tree.
 * Phase 9 will build the full PrefabSerializer; this is just enough for open to work.
 */
function deserializePrefabData(data: unknown): PrefabNode {
  if (!data || typeof data !== "object") {
    return createFreshRoot();
  }

  const obj = data as Record<string, unknown>;

  // If the data already looks like a PrefabNode (has id, name, type, transform, children)
  if (
    typeof obj.id === "string" &&
    typeof obj.name === "string" &&
    typeof obj.type === "string" &&
    obj.transform &&
    Array.isArray(obj.children)
  ) {
    return deserializeNode(obj);
  }

  // If the data is wrapped in a { root: ... } envelope
  if (obj.root && typeof obj.root === "object") {
    return deserializePrefabData(obj.root);
  }

  // Fallback: create a fresh root
  return createFreshRoot();
}

/** Recursively deserialize a node object into a PrefabNode. */
function deserializeNode(obj: Record<string, unknown>): PrefabNode {
  const transform = obj.transform as Record<string, unknown> | undefined;
  const children = (obj.children as unknown[]) ?? [];

  const node: PrefabNode = {
    id: (typeof obj.id === "string" && obj.id) || crypto.randomUUID(),
    name: (typeof obj.name === "string" && obj.name) || "Node",
    type: (typeof obj.type === "string" ? obj.type : "transform") as PrefabNode["type"],
    transform: {
      position: parseVec3(transform?.position) ?? [0, 0, 0],
      rotation: parseVec3(transform?.rotation) ?? [0, 0, 0],
      scale: parseVec3(transform?.scale) ?? [1, 1, 1],
    },
    children: children
      .filter((c): c is Record<string, unknown> => !!c && typeof c === "object")
      .map(deserializeNode),
  };

  if (typeof obj.color === "string") node.color = obj.color;
  if (typeof obj.luminance === "number") node.luminance = obj.luminance;
  if (typeof obj.opacity === "number") node.opacity = obj.opacity;
  if (obj.geometryParams && typeof obj.geometryParams === "object") {
    node.geometryParams = { ...(obj.geometryParams as Record<string, number>) };
  }

  return node;
}

function parseVec3(val: unknown): [number, number, number] | null {
  if (Array.isArray(val) && val.length >= 3) {
    return [Number(val[0]) || 0, Number(val[1]) || 0, Number(val[2]) || 0];
  }
  return null;
}

function createFreshRoot(): PrefabNode {
  return {
    id: crypto.randomUUID(),
    name: "Root",
    type: "transform",
    transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    children: [],
  };
}
