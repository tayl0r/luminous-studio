import { useState, useCallback, useEffect, useRef } from "react";
import type { IDockviewPanelProps } from "dockview";
import { useEditorStore } from "../EditorContext";
import { ContextMenu, type MenuItem } from "../components/ContextMenu";
import type { PrefabNode, NodeType } from "../primitives/types";
import { CREATABLE_TYPES, NODE_TYPE_LABELS } from "../primitives/types";
import { AddNodeCommand, DeleteNodeCommand, DuplicateNodeCommand, ReparentNodeCommand } from "../commands/HierarchyCommand";

// ─── HierarchyPanel — recursive tree view of the prefab hierarchy ───────────

/** Walk the tree, returning an ordered list of visible node IDs (skipping children of collapsed nodes). */
function flattenVisible(node: PrefabNode, expandedMap: Map<string, boolean>): string[] {
  const result: string[] = [node.id];
  const isExpanded = expandedMap.get(node.id) ?? true; // default expanded
  if (isExpanded) {
    for (const child of node.children) {
      result.push(...flattenVisible(child, expandedMap));
    }
  }
  return result;
}

export function HierarchyPanel(props: IDockviewPanelProps) {
  const store = useEditorStore();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const name = store.currentPrefabName;
    props.api.setTitle(name ? `Hierarchy — ${name}` : "Hierarchy");
  }, [store.currentPrefabName, props.api]);

  // Context menu state
  const [ctxMenu, setCtxMenu] = useState<{
    x: number;
    y: number;
    nodeId: string | null;
  } | null>(null);

  // Inline rename state
  const [renamingId, setRenamingId] = useState<string | null>(null);

  // Lifted expanded state — shared across all TreeNodes so keyboard nav can flatten visible nodes
  const [expandedMap, setExpandedMap] = useState<Map<string, boolean>>(() => new Map());

  // Anchor for shift-click range selection
  const [anchorId, setAnchorId] = useState<string | null>(null);

  const toggleExpanded = useCallback((nodeId: string) => {
    setExpandedMap((prev) => {
      const next = new Map(prev);
      const current = next.get(nodeId) ?? true; // default expanded
      next.set(nodeId, !current);
      return next;
    });
  }, []);

  // ── Auto-expand ancestors of selected nodes (e.g. viewport click on collapsed child)
  // Note: selectionVersion works as a useEffect dependency because every selection
  // mutation calls notify() (triggering re-render) before fireSelectionChange().
  const selectionVersion = store.selectionVersion;

  useEffect(() => {
    if (store.selectedIds.size === 0) return;
    setExpandedMap((prev) => {
      let changed = false;
      const next = new Map(prev);
      for (const id of store.selectedIds) {
        let parent = store.findParent(id);
        while (parent) {
          if (!(next.get(parent.id) ?? true)) {
            next.set(parent.id, true);
            changed = true;
          }
          parent = store.findParent(parent.id);
        }
      }
      return changed ? next : prev;
    });
    // Scroll first selected into view after expand
    const firstId = [...store.selectedIds][0];
    requestAnimationFrame(() => {
      const row = panelRef.current?.querySelector(`[data-node-id="${firstId}"]`);
      if (row) row.scrollIntoView({ block: "nearest" });
    });
  }, [selectionVersion, store]);

  // ── Arrow-key navigation ──────────────────────────────────────────
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (renamingId) return; // don't navigate while renaming
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      e.preventDefault();

      const visible = flattenVisible(store.prefabTree, expandedMap);
      if (visible.length === 0) return;

      // Find current selection in visible list
      const currentId = store.selectedIds.size === 1 ? [...store.selectedIds][0] : null;
      const currentIdx = currentId ? visible.indexOf(currentId) : -1;

      let nextIdx: number;
      if (e.key === "ArrowUp") {
        nextIdx = currentIdx <= 0 ? 0 : currentIdx - 1;
      } else {
        nextIdx = currentIdx >= visible.length - 1 ? visible.length - 1 : currentIdx + 1;
      }

      const nextId = visible[nextIdx];

      if (e.shiftKey && anchorId && visible.indexOf(anchorId) !== -1) {
        store.selectRange(visible, anchorId, nextId);
      } else {
        store.selectNode(nextId);
        setAnchorId(nextId);
      }

      // Scroll the selected row into view
      requestAnimationFrame(() => {
        const row = panelRef.current?.querySelector(`[data-node-id="${nextId}"]`);
        if (row) row.scrollIntoView({ block: "nearest" });
      });
    },
    [store, expandedMap, renamingId, anchorId],
  );

  const handleContextMenu = useCallback(
    (e: React.MouseEvent, nodeId: string | null) => {
      e.preventDefault();
      e.stopPropagation();
      setCtxMenu({ x: e.clientX, y: e.clientY, nodeId });
    },
    [],
  );

  const closeCtxMenu = useCallback(() => setCtxMenu(null), []);

  // Build context menu items
  const buildMenuItems = useCallback(
    (nodeId: string | null): MenuItem[] => {
      const addItems: MenuItem[] = CREATABLE_TYPES.map((type: NodeType) => ({
        label: NODE_TYPE_LABELS[type],
        action: () => {
          const parentId = nodeId ?? store.prefabTree.id;
          const cmd = new AddNodeCommand(store, parentId, type);
          store.executeCommand(cmd);
        },
      }));

      // Right-click on empty space or root
      if (!nodeId || nodeId === store.prefabTree.id) {
        return [{ label: "Add", children: addItems }];
      }

      // Right-click on a non-root node
      return [
        { label: "Add Child", children: addItems },
        {
          label: "Rename",
          action: () => setRenamingId(nodeId),
        },
        {
          label: "Duplicate",
          action: () => {
            const cmd = new DuplicateNodeCommand(store, nodeId);
            store.executeCommand(cmd);
          },
        },
        {
          label: "Delete",
          action: () => {
            const cmd = new DeleteNodeCommand(store, nodeId);
            store.executeCommand(cmd);
          },
        },
      ];
    },
    [store],
  );

  // Quick-add is enabled when exactly one node is selected
  const quickAddParentId = store.selectedIds.size === 1
    ? [...store.selectedIds][0]
    : null;

  const handleQuickAdd = useCallback(
    (type: NodeType) => {
      if (!quickAddParentId) return;
      const cmd = new AddNodeCommand(store, quickAddParentId, type);
      store.executeCommand(cmd);
    },
    [store, quickAddParentId],
  );

  if (!store.currentPrefabName) {
    return (
      <div ref={panelRef} className="hierarchy-panel hierarchy-empty">
        <span className="hierarchy-empty-text">No prefab open</span>
      </div>
    );
  }

  return (
    <div
      ref={panelRef}
      className="hierarchy-panel"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onContextMenu={(e) => handleContextMenu(e, null)}
    >
      <div className="hierarchy-quick-add">
        {CREATABLE_TYPES.map((type) => (
          <button
            key={type}
            className="hierarchy-quick-add-btn"
            onClick={() => handleQuickAdd(type)}
            title={`Add ${NODE_TYPE_LABELS[type]}`}
            disabled={!quickAddParentId}
          >
            {NODE_TYPE_LABELS[type]}
          </button>
        ))}
      </div>
      <TreeNode
        node={store.prefabTree}
        store={store}
        depth={0}
        onContextMenu={handleContextMenu}
        renamingId={renamingId}
        setRenamingId={setRenamingId}
        expandedMap={expandedMap}
        toggleExpanded={toggleExpanded}
        anchorId={anchorId}
        setAnchorId={setAnchorId}
      />

      {ctxMenu && (
        <ContextMenu
          x={ctxMenu.x}
          y={ctxMenu.y}
          items={buildMenuItems(ctxMenu.nodeId)}
          onClose={closeCtxMenu}
        />
      )}
    </div>
  );
}

// ─── TreeNode — recursive component for a single node ───────────────────────

interface TreeNodeProps {
  node: PrefabNode;
  store: ReturnType<typeof useEditorStore>;
  depth: number;
  onContextMenu: (e: React.MouseEvent, nodeId: string) => void;
  renamingId: string | null;
  setRenamingId: (id: string | null) => void;
  expandedMap: Map<string, boolean>;
  toggleExpanded: (nodeId: string) => void;
  anchorId: string | null;
  setAnchorId: (id: string | null) => void;
}

function TreeNode({ node, store, depth, onContextMenu, renamingId, setRenamingId, expandedMap, toggleExpanded, anchorId, setAnchorId }: TreeNodeProps) {
  const expanded = expandedMap.get(node.id) ?? true; // default expanded
  const isSelected = store.selectedIds.has(node.id);
  const isRenaming = renamingId === node.id;
  const hasChildren = node.children.length > 0;
  const isRoot = node.id === store.prefabTree.id;

  // ── Drag & drop ──────────────────────────────────────────────────────
  const handleDragStart = useCallback(
    (e: React.DragEvent) => {
      if (isRoot) {
        e.preventDefault();
        return;
      }
      e.dataTransfer.setData("text/plain", node.id);
      e.dataTransfer.effectAllowed = "move";
    },
    [node.id, isRoot],
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const draggedId = e.dataTransfer.getData("text/plain");
      if (draggedId && draggedId !== node.id) {
        const cmd = new ReparentNodeCommand(store, draggedId, node.id);
        store.executeCommand(cmd);
      }
    },
    [node.id, store],
  );

  // ── Click to select (with Cmd+click and Shift+click support) ────────
  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (e.metaKey || e.ctrlKey) {
        store.toggleSelect(node.id);
        setAnchorId(node.id);
      } else if (e.shiftKey && anchorId) {
        const visible = flattenVisible(store.prefabTree, expandedMap);
        if (visible.indexOf(anchorId) === -1) {
          // Anchor was deleted or collapsed — fall back to single select
          store.selectNode(node.id);
          setAnchorId(node.id);
        } else {
          store.selectRange(visible, anchorId, node.id);
        }
      } else {
        store.selectNode(node.id);
        setAnchorId(node.id);
      }
    },
    [node.id, store, anchorId, setAnchorId, expandedMap],
  );

  // ── Double-click to rename ────────────────────────────────────────
  const handleDoubleClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (isRoot) return;
      setRenamingId(node.id);
    },
    [node.id, isRoot, setRenamingId],
  );

  // ── Inline rename ────────────────────────────────────────────────────
  const handleRenameSubmit = useCallback(
    (newName: string) => {
      if (newName.trim()) {
        store.renameNode(node.id, newName.trim());
      }
      setRenamingId(null);
    },
    [node.id, store, setRenamingId],
  );

  const typeIcon = getTypeIcon(node.type);

  return (
    <div className="tree-node">
      <div
        className={`tree-node-row ${isSelected ? "tree-node-selected" : ""}`}
        style={{ paddingLeft: depth * 16 + 4 }}
        data-node-id={node.id}
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
        onContextMenu={(e) => onContextMenu(e, node.id)}
        draggable={!isRoot && !isRenaming}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
      >
        {/* Expand/collapse toggle */}
        <span
          className={`tree-toggle ${hasChildren ? "" : "tree-toggle-hidden"}`}
          onClick={(e) => {
            e.stopPropagation();
            toggleExpanded(node.id);
          }}
        >
          {expanded ? "\u25BE" : "\u25B8"}
        </span>

        {/* Type icon */}
        <span className="tree-icon">{typeIcon}</span>

        {/* Name (editable or static) */}
        {isRenaming ? (
          <InlineRenameInput
            initialValue={node.name}
            onSubmit={handleRenameSubmit}
          />
        ) : (
          <span className="tree-label">{node.name}</span>
        )}
      </div>

      {/* Children */}
      {expanded &&
        node.children.map((child) => (
          <TreeNode
            key={child.id}
            node={child}
            store={store}
            depth={depth + 1}
            onContextMenu={onContextMenu}
            renamingId={renamingId}
            setRenamingId={setRenamingId}
            expandedMap={expandedMap}
            toggleExpanded={toggleExpanded}
            anchorId={anchorId}
            setAnchorId={setAnchorId}
          />
        ))}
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
  return (
    <input
      ref={(el) => {
        if (el) {
          el.focus();
          el.select();
        }
      }}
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
    />
  );
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function getTypeIcon(type: PrefabNode["type"]): string {
  switch (type) {
    case "transform":
      return "\u2316"; // ⌖
    case "cube":
      return "\u25A1"; // □
    case "sphere":
      return "\u25CB"; // ○
    case "plane":
      return "\u25AD"; // ▭
    case "pyramid":
      return "\u25B3"; // △
    case "column":
      return "\u2502"; // │
    case "cone":
      return "\u25B2"; // ▲
    case "torus":
      return "\u25CE"; // ◎
    case "capsule":
      return "\u2B2D"; // ⬭
    case "ring":
      return "\u25CD"; // ◍
    case "torusKnot":
      return "\u221E"; // ∞
    case "wedge":
      return "\u25E2"; // ◢
    case "icosphere":
      return "\u2B21"; // ⬡
    default:
      return "\u25C6"; // ◆
  }
}
