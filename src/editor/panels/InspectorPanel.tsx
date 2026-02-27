import { useState, useCallback, useMemo } from "react";
import type { IDockviewPanelProps } from "dockview";
import { useEditorStore } from "../EditorContext";
import { Vector3Input } from "../components/Vector3Input";
import { NumberInput } from "../components/NumberInput";
import { ColorPicker } from "../components/ColorPicker";
import { Slider } from "../components/Slider";
import type { PrefabNode, PrimitiveType } from "../primitives/types";

// ─── InspectorPanel — displays and edits selected node properties ────────────

export function InspectorPanel(_props: IDockviewPanelProps) {
  const store = useEditorStore();

  // Collect selected nodes (computed inline — selectedIds is a mutable Set
  // whose reference never changes, so useMemo would never recompute)
  const selectedNodes: PrefabNode[] = [];
  for (const id of store.selectedIds) {
    const node = store.findNode(id);
    if (node) selectedNodes.push(node);
  }

  if (selectedNodes.length === 0) {
    return (
      <div className="inspector-panel inspector-empty">
        <span className="inspector-empty-text">No selection</span>
      </div>
    );
  }

  return (
    <div className="inspector-panel">
      <InspectorHeader nodes={selectedNodes} />
      <TransformSection nodes={selectedNodes} store={store} />
      <AppearanceSection nodes={selectedNodes} store={store} />
      <GeometrySection nodes={selectedNodes} store={store} />
    </div>
  );
}

// ─── Inspector Header ────────────────────────────────────────────────────────

function InspectorHeader({ nodes }: { nodes: PrefabNode[] }) {
  if (nodes.length === 1) {
    return (
      <div className="inspector-header">
        <span className="inspector-header-name">{nodes[0].name}</span>
        <span className="inspector-header-type">{nodes[0].type}</span>
      </div>
    );
  }
  return (
    <div className="inspector-header">
      <span className="inspector-header-name">{nodes.length} objects selected</span>
    </div>
  );
}

// ─── Collapsible Section ─────────────────────────────────────────────────────

function CollapsibleSection({
  title,
  children,
  defaultOpen = true,
}: {
  title: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="inspector-section">
      <div
        className="inspector-section-header"
        onClick={() => setOpen(!open)}
      >
        <span className="inspector-section-toggle">{open ? "\u25BE" : "\u25B8"}</span>
        <span className="inspector-section-title">{title}</span>
      </div>
      {open && <div className="inspector-section-body">{children}</div>}
    </div>
  );
}

// ─── Transform Section ───────────────────────────────────────────────────────

type EditorStore = ReturnType<typeof useEditorStore>;

function TransformSection({
  nodes,
  store,
}: {
  nodes: PrefabNode[];
  store: EditorStore;
}) {
  const isSingle = nodes.length === 1;
  const first = nodes[0];

  // Compute mixed state for each vector component
  const posMixed = useMemo(
    () =>
      isSingle
        ? undefined
        : ([0, 1, 2] as const).map(
            (i) => !nodes.every((n) => n.transform.position[i] === first.transform.position[i]),
          ) as [boolean, boolean, boolean],
    [nodes, first, isSingle],
  );
  const rotMixed = useMemo(
    () =>
      isSingle
        ? undefined
        : ([0, 1, 2] as const).map(
            (i) => !nodes.every((n) => n.transform.rotation[i] === first.transform.rotation[i]),
          ) as [boolean, boolean, boolean],
    [nodes, first, isSingle],
  );
  const scaleMixed = useMemo(
    () =>
      isSingle
        ? undefined
        : ([0, 1, 2] as const).map(
            (i) => !nodes.every((n) => n.transform.scale[i] === first.transform.scale[i]),
          ) as [boolean, boolean, boolean],
    [nodes, first, isSingle],
  );

  // For multi-select, only update the axis that actually changed so we don't
  // clobber each node's other axes with the first node's values.
  const handleTransform = useCallback(
    (property: "position" | "rotation" | "scale", value: [number, number, number]) => {
      const ref = nodes[0].transform[property];
      for (const node of nodes) {
        const current = [...node.transform[property]] as [number, number, number];
        for (let i = 0; i < 3; i++) {
          if (value[i] !== ref[i]) {
            current[i] = value[i];
          }
        }
        store.updateTransform(node.id, property, current);
      }
    },
    [nodes, store],
  );

  const handlePositionChange = useCallback(
    (value: [number, number, number]) => handleTransform("position", value),
    [handleTransform],
  );

  const handleRotationChange = useCallback(
    (value: [number, number, number]) => handleTransform("rotation", value),
    [handleTransform],
  );

  const handleScaleChange = useCallback(
    (value: [number, number, number]) => handleTransform("scale", value),
    [handleTransform],
  );

  return (
    <CollapsibleSection title="Transform">
      <Vector3Input
        label="Position"
        value={first.transform.position as [number, number, number]}
        onChange={handlePositionChange}
        step={0.1}
        mixed={posMixed}
      />
      <Vector3Input
        label="Rotation"
        value={first.transform.rotation as [number, number, number]}
        onChange={handleRotationChange}
        step={1}
        mixed={rotMixed}
      />
      <Vector3Input
        label="Scale"
        value={first.transform.scale as [number, number, number]}
        onChange={handleScaleChange}
        step={0.1}
        mixed={scaleMixed}
      />
    </CollapsibleSection>
  );
}

// ─── Appearance Section (primitives only) ────────────────────────────────────

function AppearanceSection({
  nodes,
  store,
}: {
  nodes: PrefabNode[];
  store: EditorStore;
}) {
  // Only show for primitives (not transform groups)
  const primitives = nodes.filter((n) => n.type !== "transform");
  if (primitives.length === 0) return null;

  const first = primitives[0];
  const isSingle = primitives.length === 1;

  const colorMixed = !isSingle && !primitives.every((n) => n.color === first.color);
  const luminanceMixed = !isSingle && !primitives.every((n) => n.luminance === first.luminance);
  const opacityMixed = !isSingle && !primitives.every((n) => n.opacity === first.opacity);

  return (
    <CollapsibleSection title="Appearance">
      <ColorPicker
        label="Color"
        value={first.color ?? "#ff00ff"}
        onChange={(color) => {
          for (const node of primitives) {
            store.updateColor(node.id, color);
          }
        }}
        mixed={colorMixed}
      />
      <Slider
        label="Luminance"
        value={first.luminance ?? 0}
        onChange={(luminance) => {
          for (const node of primitives) {
            store.updateLuminance(node.id, luminance);
          }
        }}
        min={0}
        max={1}
        step={0.01}
        mixed={luminanceMixed}
      />
      <Slider
        label="Opacity"
        value={first.opacity ?? 1}
        onChange={(opacity) => {
          for (const node of primitives) {
            store.updateOpacity(node.id, opacity);
          }
        }}
        min={0}
        max={1}
        step={0.01}
        mixed={opacityMixed}
      />
    </CollapsibleSection>
  );
}

// ─── Geometry Section (primitives only, type-specific params) ────────────────

/** Schema for geometry parameters per primitive type. */
const GEOMETRY_PARAM_SCHEMA: Record<
  PrimitiveType,
  { key: string; label: string; min: number; max: number; step: number; default: number }[]
> = {
  sphere: [{ key: "segments", label: "Segments", min: 4, max: 64, step: 1, default: 16 }],
  column: [
    { key: "radiusTop", label: "Radius Top", min: 0, max: 10, step: 0.1, default: 0.3 },
    { key: "radiusBottom", label: "Radius Bottom", min: 0, max: 10, step: 0.1, default: 0.3 },
    { key: "height", label: "Height", min: 0.01, max: 20, step: 0.1, default: 1 },
    { key: "segments", label: "Segments", min: 3, max: 64, step: 1, default: 12 },
  ],
  pyramid: [
    { key: "radius", label: "Radius", min: 0.01, max: 10, step: 0.1, default: 0.5 },
    { key: "height", label: "Height", min: 0.01, max: 20, step: 0.1, default: 1 },
  ],
  cube: [
    { key: "width", label: "Width", min: 0.01, max: 20, step: 0.1, default: 1 },
    { key: "height", label: "Height", min: 0.01, max: 20, step: 0.1, default: 1 },
    { key: "depth", label: "Depth", min: 0.01, max: 20, step: 0.1, default: 1 },
  ],
  plane: [
    { key: "width", label: "Width", min: 0.01, max: 20, step: 0.1, default: 1 },
    { key: "height", label: "Height", min: 0.01, max: 20, step: 0.1, default: 1 },
  ],
};

function GeometrySection({
  nodes,
  store,
}: {
  nodes: PrefabNode[];
  store: EditorStore;
}) {
  // Only show for primitives, and only if all selected are the same type
  const primitives = nodes.filter((n) => n.type !== "transform");
  if (primitives.length === 0) return null;

  const firstType = primitives[0].type as PrimitiveType;
  const allSameType = primitives.every((n) => n.type === firstType);
  if (!allSameType) return null;

  const schema = GEOMETRY_PARAM_SCHEMA[firstType];
  if (!schema || schema.length === 0) return null;

  const first = primitives[0];
  const isSingle = primitives.length === 1;

  return (
    <CollapsibleSection title="Geometry">
      {schema.map((param) => {
        const currentValue = first.geometryParams?.[param.key] ?? param.default;
        const isMixed =
          !isSingle &&
          !primitives.every(
            (n) => (n.geometryParams?.[param.key] ?? param.default) === currentValue,
          );

        return (
          <NumberInput
            key={param.key}
            label={param.label}
            value={currentValue}
            min={param.min}
            max={param.max}
            step={param.step}
            mixed={isMixed}
            onChange={(value) => {
              for (const node of primitives) {
                store.updateGeometryParam(node.id, param.key, value);
              }
            }}
          />
        );
      })}
    </CollapsibleSection>
  );
}
