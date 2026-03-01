import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import type { IDockviewPanelProps } from "dockview";
import { useEditorStore } from "../EditorContext";
import { Vector3Input } from "../components/Vector3Input";
import { NumberInput } from "../components/NumberInput";
import { ColorPicker } from "../components/ColorPicker";
import { Slider } from "../components/Slider";
import type { RenderConfig } from "../store/EditorStore";
import type { PrefabNode, PrimitiveType } from "../primitives/types";
import { TransformCommand, snapshotTransform } from "../commands/TransformCommand";
import type { TransformSnapshot } from "../commands/TransformCommand";
import { PropertyCommand } from "../commands/PropertyCommand";
import type { PropertyEntry, PropertyType } from "../commands/PropertyCommand";
import { SNAP_POSITION, SNAP_ROTATION_DEG, SNAP_SCALE } from "../systems/SnapManager";

// ─── InspectorPanel — displays and edits selected node properties ────────────

export function InspectorPanel(props: IDockviewPanelProps) {
  const store = useEditorStore();

  useEffect(() => {
    const name = store.currentPrefabName;
    props.api.setTitle(name ? `Inspector — ${name}` : "Inspector");
  }, [store.currentPrefabName, props.api]);

  // Collect selected nodes (computed inline — selectedIds is a mutable Set
  // whose reference never changes, so useMemo would never recompute)
  const selectedNodes: PrefabNode[] = [];
  for (const id of store.selectedIds) {
    const node = store.findNode(id);
    if (node) selectedNodes.push(node);
  }

  if (selectedNodes.length === 0) {
    // Render config mode: show config controls when active and nothing selected
    if (store.activeRenderConfig) {
      return (
        <div className="inspector-panel">
          <div className="inspector-header">
            <span className="inspector-header-name">{store.activeRenderConfigName}</span>
            <span className="inspector-header-type">RENDER CONFIG</span>
          </div>
          <RenderConfigSection store={store} />
        </div>
      );
    }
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

  // Before-state snapshots for batching continuous scrubbing into one undo step
  const beforeSnapshotsRef = useRef<Map<string, TransformSnapshot> | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  const flushTransformCommand = useCallback(() => {
    if (!beforeSnapshotsRef.current) return;
    const entries = [];
    for (const [id, before] of beforeSnapshotsRef.current) {
      const after = snapshotTransform(store, id);
      if (after) {
        entries.push({ id, before, after });
      }
    }
    if (entries.length > 0) {
      const cmd = new TransformCommand(store, entries);
      store.undoManager.pushExecuted(cmd);
    }
    beforeSnapshotsRef.current = null;
  }, [store]);

  // For multi-select, only update the axis that actually changed so we don't
  // clobber each node's other axes with the first node's values.
  const handleTransform = useCallback(
    (property: "position" | "rotation" | "scale", value: [number, number, number]) => {
      // Capture before state on first change in a batch
      if (!beforeSnapshotsRef.current) {
        beforeSnapshotsRef.current = new Map();
        for (const node of nodes) {
          const snap = snapshotTransform(store, node.id);
          if (snap) {
            beforeSnapshotsRef.current.set(node.id, snap);
          }
        }
      }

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

      // Debounce: flush after 500ms of inactivity
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = setTimeout(flushTransformCommand, 500);
    },
    [nodes, store, flushTransformCommand],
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

  // Cancel pending debounce timers on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      flushTransformCommand();
    };
  }, [flushTransformCommand]);

  return (
    <CollapsibleSection title="Transform">
      <Vector3Input
        label="Position"
        value={first.transform.position as [number, number, number]}
        onChange={handlePositionChange}
        step={0.1}
        snapStep={store.snapEnabled ? SNAP_POSITION : undefined}
        mixed={posMixed}
      />
      <Vector3Input
        label="Rotation"
        value={first.transform.rotation as [number, number, number]}
        onChange={handleRotationChange}
        step={1}
        snapStep={store.snapEnabled ? SNAP_ROTATION_DEG : undefined}
        mixed={rotMixed}
      />
      <Vector3Input
        label="Scale"
        value={first.transform.scale as [number, number, number]}
        onChange={handleScaleChange}
        step={0.1}
        snapStep={store.snapEnabled ? SNAP_SCALE : undefined}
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

  // Before-state refs for batching continuous edits
  const colorBeforeRef = useRef<Map<string, string> | null>(null);
  const luminanceBeforeRef = useRef<Map<string, number> | null>(null);
  const opacityBeforeRef = useRef<Map<string, number> | null>(null);
  const debounceRefs = useRef<{ color?: ReturnType<typeof setTimeout>; luminance?: ReturnType<typeof setTimeout>; opacity?: ReturnType<typeof setTimeout> }>({});

  const flushPropertyCommand = useCallback(
    (
      propertyType: PropertyType,
      beforeMap: Map<string, string | number>,
      getAfter: (node: PrefabNode) => string | number,
      clearRef: () => void,
    ) => {
      const entries: PropertyEntry[] = [];
      for (const [id, before] of beforeMap) {
        const node = store.findNode(id);
        if (node) {
          entries.push({ id, propertyType, before, after: getAfter(node) });
        }
      }
      if (entries.length > 0) {
        const cmd = new PropertyCommand(store, entries);
        store.undoManager.pushExecuted(cmd);
      }
      clearRef();
    },
    [store],
  );

  // Cancel pending debounce timers on unmount and flush pending commands
  useEffect(() => {
    return () => {
      if (debounceRefs.current.color) clearTimeout(debounceRefs.current.color);
      if (debounceRefs.current.luminance) clearTimeout(debounceRefs.current.luminance);
      if (debounceRefs.current.opacity) clearTimeout(debounceRefs.current.opacity);
      debounceRefs.current = {};
      if (colorBeforeRef.current) {
        flushPropertyCommand("color", colorBeforeRef.current, (n) => n.color ?? "#ff00ff", () => { colorBeforeRef.current = null; });
      }
      if (luminanceBeforeRef.current) {
        flushPropertyCommand("luminance", luminanceBeforeRef.current, (n) => n.luminance ?? 0, () => { luminanceBeforeRef.current = null; });
      }
      if (opacityBeforeRef.current) {
        flushPropertyCommand("opacity", opacityBeforeRef.current, (n) => n.opacity ?? 1, () => { opacityBeforeRef.current = null; });
      }
    };
  }, [flushPropertyCommand]);

  return (
    <CollapsibleSection title="Appearance">
      <ColorPicker
        label="Color"
        value={first.color ?? "#ff00ff"}
        onChange={(color) => {
          if (!colorBeforeRef.current) {
            colorBeforeRef.current = new Map();
            for (const node of primitives) {
              colorBeforeRef.current.set(node.id, node.color ?? "#ff00ff");
            }
          }
          for (const node of primitives) {
            store.updateColor(node.id, color);
          }
          if (debounceRefs.current.color) clearTimeout(debounceRefs.current.color);
          debounceRefs.current.color = setTimeout(() => {
            if (colorBeforeRef.current) {
              flushPropertyCommand("color", colorBeforeRef.current, (n) => n.color ?? "#ff00ff", () => { colorBeforeRef.current = null; });
            }
          }, 500);
        }}
        mixed={colorMixed}
      />
      <Slider
        label="Luminance"
        value={first.luminance ?? 0}
        onChange={(luminance) => {
          if (!luminanceBeforeRef.current) {
            luminanceBeforeRef.current = new Map();
            for (const node of primitives) {
              luminanceBeforeRef.current.set(node.id, node.luminance ?? 0);
            }
          }
          for (const node of primitives) {
            store.updateLuminance(node.id, luminance);
          }
          if (debounceRefs.current.luminance) clearTimeout(debounceRefs.current.luminance);
          debounceRefs.current.luminance = setTimeout(() => {
            if (luminanceBeforeRef.current) {
              flushPropertyCommand("luminance", luminanceBeforeRef.current, (n) => n.luminance ?? 0, () => { luminanceBeforeRef.current = null; });
            }
          }, 500);
        }}
        min={0}
        max={5}
        step={0.01}
        mixed={luminanceMixed}
      />
      <Slider
        label="Opacity"
        value={first.opacity ?? 1}
        onChange={(opacity) => {
          if (!opacityBeforeRef.current) {
            opacityBeforeRef.current = new Map();
            for (const node of primitives) {
              opacityBeforeRef.current.set(node.id, node.opacity ?? 1);
            }
          }
          for (const node of primitives) {
            store.updateOpacity(node.id, opacity);
          }
          if (debounceRefs.current.opacity) clearTimeout(debounceRefs.current.opacity);
          debounceRefs.current.opacity = setTimeout(() => {
            if (opacityBeforeRef.current) {
              flushPropertyCommand("opacity", opacityBeforeRef.current, (n) => n.opacity ?? 1, () => { opacityBeforeRef.current = null; });
            }
          }, 500);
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
  cone: [
    { key: "radius", label: "Radius", min: 0.01, max: 10, step: 0.1, default: 0.5 },
    { key: "height", label: "Height", min: 0.01, max: 20, step: 0.1, default: 1 },
    { key: "segments", label: "Segments", min: 3, max: 64, step: 1, default: 16 },
  ],
  torus: [
    { key: "radius", label: "Radius", min: 0.01, max: 10, step: 0.1, default: 0.4 },
    { key: "tube", label: "Tube", min: 0.01, max: 5, step: 0.01, default: 0.15 },
    { key: "radialSegments", label: "Radial Seg", min: 3, max: 64, step: 1, default: 12 },
    { key: "tubularSegments", label: "Tubular Seg", min: 3, max: 128, step: 1, default: 24 },
  ],
  capsule: [
    { key: "radius", label: "Radius", min: 0.01, max: 10, step: 0.1, default: 0.25 },
    { key: "length", label: "Length", min: 0, max: 20, step: 0.1, default: 0.5 },
    { key: "capSegments", label: "Cap Seg", min: 1, max: 32, step: 1, default: 8 },
    { key: "radialSegments", label: "Radial Seg", min: 3, max: 64, step: 1, default: 12 },
  ],
  ring: [
    { key: "innerRadius", label: "Inner R", min: 0, max: 10, step: 0.1, default: 0.25 },
    { key: "outerRadius", label: "Outer R", min: 0.01, max: 10, step: 0.1, default: 0.5 },
    { key: "segments", label: "Segments", min: 3, max: 128, step: 1, default: 24 },
  ],
  torusKnot: [
    { key: "radius", label: "Radius", min: 0.01, max: 10, step: 0.1, default: 0.35 },
    { key: "tube", label: "Tube", min: 0.01, max: 5, step: 0.01, default: 0.1 },
    { key: "tubularSegments", label: "Tubular Seg", min: 3, max: 256, step: 1, default: 48 },
    { key: "radialSegments", label: "Radial Seg", min: 3, max: 64, step: 1, default: 8 },
    { key: "p", label: "P", min: 1, max: 20, step: 1, default: 2 },
    { key: "q", label: "Q", min: 1, max: 20, step: 1, default: 3 },
  ],
  wedge: [
    { key: "width", label: "Width", min: 0.01, max: 20, step: 0.1, default: 1 },
    { key: "height", label: "Height", min: 0.01, max: 20, step: 0.1, default: 1 },
    { key: "depth", label: "Depth", min: 0.01, max: 20, step: 0.1, default: 1 },
  ],
  icosphere: [
    { key: "radius", label: "Radius", min: 0.01, max: 10, step: 0.1, default: 0.5 },
    { key: "detail", label: "Detail", min: 0, max: 5, step: 1, default: 1 },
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

  // Before-state refs for geometry param batching
  const geomBeforeRef = useRef<Map<string, Map<string, number>>>( new Map());
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Cancel pending debounce timer on unmount and flush pending geometry commands
  useEffect(() => {
    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
      // Flush any pending geometry changes
      if (geomBeforeRef.current.size > 0) {
        const allEntries: PropertyEntry[] = [];
        for (const [paramKey, beforeMap] of geomBeforeRef.current) {
          const paramSchema = schema.find((s) => s.key === paramKey);
          const defaultVal = paramSchema?.default ?? 0;
          for (const [id, before] of beforeMap) {
            const node = store.findNode(id);
            if (node) {
              allEntries.push({
                id,
                propertyType: "geometryParam",
                paramKey,
                before,
                after: node.geometryParams?.[paramKey] ?? defaultVal,
              });
            }
          }
        }
        if (allEntries.length > 0) {
          const cmd = new PropertyCommand(store, allEntries);
          store.undoManager.pushExecuted(cmd);
        }
        geomBeforeRef.current.clear();
      }
    };
  }, [store, schema]);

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
            labelWidth={72}
            value={currentValue}
            min={param.min}
            max={param.max}
            step={param.step}
            mixed={isMixed}
            onChange={(value) => {
              // Capture before state on first change per param
              if (!geomBeforeRef.current.has(param.key)) {
                const beforeMap = new Map<string, number>();
                for (const node of primitives) {
                  beforeMap.set(node.id, node.geometryParams?.[param.key] ?? param.default);
                }
                geomBeforeRef.current.set(param.key, beforeMap);
              }

              for (const node of primitives) {
                store.updateGeometryParam(node.id, param.key, value);
              }

              if (debounceRef.current) clearTimeout(debounceRef.current);
              debounceRef.current = setTimeout(() => {
                const allEntries: PropertyEntry[] = [];
                for (const [paramKey, beforeMap] of geomBeforeRef.current) {
                  const paramSchema = schema.find((s) => s.key === paramKey);
                  const defaultVal = paramSchema?.default ?? 0;
                  for (const [id, before] of beforeMap) {
                    const node = store.findNode(id);
                    if (node) {
                      allEntries.push({
                        id,
                        propertyType: "geometryParam",
                        paramKey,
                        before,
                        after: node.geometryParams?.[paramKey] ?? defaultVal,
                      });
                    }
                  }
                }
                if (allEntries.length > 0) {
                  const cmd = new PropertyCommand(store, allEntries);
                  store.undoManager.pushExecuted(cmd);
                }
                geomBeforeRef.current.clear();
              }, 500);
            }}
          />
        );
      })}
    </CollapsibleSection>
  );
}

// ─── Render Config Section ──────────────────────────────────────────────────

function RenderConfigSection({ store }: { store: EditorStore }) {
  const config = store.activeRenderConfig;
  if (!config) return null;

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleChange = useCallback((partial: Partial<RenderConfig>) => {
    store.updateRenderConfig(partial);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => { store.saveRenderConfig().catch(() => {}); }, 500);
  }, [store]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
        // Flush save on unmount — catch to avoid unhandled rejection
        store.saveRenderConfig().catch(() => {});
      }
    };
  }, [store]);

  return (
    <>
      <CollapsibleSection title="Bloom">
        <Slider
          label="Strength"
          value={config.bloomStrength}
          onChange={(v) => handleChange({ bloomStrength: v })}
          min={0} max={10} step={0.1}
        />
        <Slider
          label="Radius"
          value={config.bloomRadius}
          onChange={(v) => handleChange({ bloomRadius: v })}
          min={0} max={2} step={0.01}
        />
        <Slider
          label="Threshold"
          value={config.bloomThreshold}
          onChange={(v) => handleChange({ bloomThreshold: v })}
          min={0} max={3} step={0.05}
        />
      </CollapsibleSection>
      <CollapsibleSection title="Atmosphere">
        <Slider
          label="Fog Density"
          value={config.fogDensity}
          onChange={(v) => handleChange({ fogDensity: v })}
          min={0} max={0.1} step={0.001}
        />
      </CollapsibleSection>
    </>
  );
}
