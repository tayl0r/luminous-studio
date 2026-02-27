import { useEffect, useRef } from "react";

// ─── ContextMenu — reusable right-click menu positioned at cursor ───────────

export interface MenuItem {
  label: string;
  action?: () => void;
  children?: MenuItem[];
}

export interface ContextMenuProps {
  x: number;
  y: number;
  items: MenuItem[];
  onClose: () => void;
}

export function ContextMenu({ x, y, items, onClose }: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

  // Close on click outside or Escape
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }

    document.addEventListener("mousedown", handleClick, true);
    document.addEventListener("keydown", handleKey, true);

    return () => {
      document.removeEventListener("mousedown", handleClick, true);
      document.removeEventListener("keydown", handleKey, true);
    };
  }, [onClose]);

  return (
    <div
      ref={menuRef}
      className="ctx-menu"
      style={{ left: x, top: y }}
      data-testid="context-menu"
    >
      {items.map((item, i) => (
        <ContextMenuItem key={i} item={item} onClose={onClose} />
      ))}
    </div>
  );
}

function ContextMenuItem({ item, onClose }: { item: MenuItem; onClose: () => void }) {
  if (item.children && item.children.length > 0) {
    return (
      <div className="ctx-menu-sub">
        <div className="ctx-menu-item ctx-menu-item-parent">
          {item.label}
          <span className="ctx-menu-arrow">{"\u25B6"}</span>
        </div>
        <div className="ctx-menu-submenu">
          {item.children.map((child, i) => (
            <ContextMenuItem key={i} item={child} onClose={onClose} />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      className="ctx-menu-item"
      onClick={() => {
        item.action?.();
        onClose();
      }}
    >
      {item.label}
    </div>
  );
}
