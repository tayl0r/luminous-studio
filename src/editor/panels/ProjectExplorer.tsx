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
          store.setActiveRenderConfigName(newName.trim());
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
