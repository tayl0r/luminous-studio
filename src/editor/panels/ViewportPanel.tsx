import { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { IDockviewPanelProps } from "dockview";

import { useEditorContext, useEditorStore } from "../EditorContext";
import { bake } from "../persistence/BakingPipeline";
import type { ToolMode } from "../store/EditorStore";
import type { CameraPreset } from "../scene/EditorCamera";
import { DEFAULT_RENDER_CONFIG } from "../persistence/RenderConfigSerializer";
import { AiModelerConsole } from "./AiModelerConsole";

// ─── Viewport panel — hosts the Three.js renderer canvas ─────────────────────

type ViewportTab = "scene" | "baked";

export function ViewportPanel(props: IDockviewPanelProps) {
  const {
    editorScene,
    editorCamera,
    selectionManager,
    transformSystem,
  } = useEditorContext();
  const store = useEditorStore();
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const composerRef = useRef<EffectComposer | null>(null);
  const bloomPassRef = useRef<UnrealBloomPass | null>(null);
  const storeRef = useRef(store);
  const [activeTab, setActiveTab] = useState<ViewportTab>("scene");
  const [aiExpanded, setAiExpanded] = useState(true);

  useEffect(() => {
    const name = store.currentPrefabName;
    props.api.setTitle(name ? `Viewport — ${name}` : "Viewport");
  }, [store.currentPrefabName, props.api]);
  const activeTabRef = useRef<ViewportTab>(activeTab);
  useEffect(() => { activeTabRef.current = activeTab; }, [activeTab]);
  useEffect(() => { storeRef.current = store; }, [store]);
  const [isBaking, setIsBaking] = useState(false);
  const [bakeError, setBakeError] = useState<string | null>(null);
  const isSaving = store.isSaving;

  // ── Baked view state ───────────────────────────────────────────────────
  const bakedContainerRef = useRef<HTMLDivElement>(null);
  const bakedRendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const bakedSceneRef = useRef<THREE.Scene | null>(null);
  const bakedCameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const bakedControlsRef = useRef<OrbitControls | null>(null);
  const bakedComposerRef = useRef<EffectComposer | null>(null);
  const bakedBloomPassRef = useRef<UnrealBloomPass | null>(null);
  const bakedMeshRef = useRef<THREE.Object3D | null>(null);
  const bakedFrameIdRef = useRef<number>(0);
  const [hasBakedContent, setHasBakedContent] = useState(false);

  // ── Reset baked content when switching prefabs ──────────────────────
  useEffect(() => {
    setHasBakedContent(false);
    setBakeError(null);
    if (bakedMeshRef.current) {
      const scene = bakedSceneRef.current;
      if (scene) scene.remove(bakedMeshRef.current);
      bakedMeshRef.current.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          if (Array.isArray(child.material)) {
            child.material.forEach((m) => m.dispose());
          } else {
            child.material.dispose();
          }
        }
      });
      bakedMeshRef.current = null;
    }
  }, [store.currentPrefabName]);

  // ── beforeunload warning when there are unsaved changes ──────────────
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (store.isDirty) {
        e.preventDefault();
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [store.isDirty]);

  // ── Three.js setup & render loop (Scene tab) ──────────────────────────
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const w = container.clientWidth || 1;
    const h = container.clientHeight || 1;

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(w, h);
    renderer.toneMapping = THREE.NoToneMapping;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Re-attach OrbitControls to the real renderer canvas
    editorCamera.attachToCanvas(renderer.domElement);

    // Initialize TransformSystem with the real canvas
    transformSystem.init(renderer.domElement);

    // Origin axes scene (rendered separately to avoid bloom)
    const originAxesScene = new THREE.Scene();
    originAxesScene.add(editorScene.originAxes.group);

    // Post-processing
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(editorScene.getScene(), editorCamera.camera));

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(w, h),
      3.5,  // strength (HDR threshold default)
      0.1,  // radius
      1.0,  // threshold
    );
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());
    composerRef.current = composer;
    bloomPassRef.current = bloomPass;

    // Camera aspect
    editorCamera.resize(w, h);

    // ── Mouse click handler for selection ────────────────────────────────
    let mouseDownPos: { x: number; y: number } | null = null;

    const onPointerDown = (e: PointerEvent) => {
      if (e.button === 0) mouseDownPos = { x: e.clientX, y: e.clientY };
    };
    renderer.domElement.addEventListener("pointerdown", onPointerDown);

    const onCanvasClick = (event: MouseEvent) => {
      if (event.button !== 0) return;
      if (mouseDownPos) {
        const dx = event.clientX - mouseDownPos.x;
        const dy = event.clientY - mouseDownPos.y;
        if (Math.sqrt(dx * dx + dy * dy) > 5) return; // was a drag, not a click
      }
      selectionManager.handleClick(event, renderer.domElement);
    };
    renderer.domElement.addEventListener("click", onCanvasClick);

    // ── ResizeObserver for panel resizes ─────────────────────────────────
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width === 0 || height === 0) continue;
        renderer.setSize(width, height);
        composer.setSize(width, height);
        editorCamera.resize(width, height);
      }
    });
    resizeObserver.observe(container);

    // ── Render loop ─────────────────────────────────────────────────────
    let frameId = 0;
    function animate() {
      frameId = requestAnimationFrame(animate);
      if (activeTabRef.current !== "scene") return;
      editorCamera.update();
      selectionManager.tick();
      // Apply active render config to bloom/fog (reset to defaults when cleared)
      const rc = storeRef.current.activeRenderConfig;
      if (bloomPassRef.current) {
        const cfg = rc ?? DEFAULT_RENDER_CONFIG;
        bloomPassRef.current.strength = cfg.bloomStrength;
        bloomPassRef.current.radius = cfg.bloomRadius;
        bloomPassRef.current.threshold = cfg.bloomThreshold;
        const fog = editorScene.getScene().fog as THREE.FogExp2 | null;
        if (fog) fog.density = cfg.fogDensity;
      }
      composer.render();
      // Render overlays on top without bloom (clear depth so they are never occluded)
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(selectionManager.overlayScene, editorCamera.camera);
      renderer.render(originAxesScene, editorCamera.camera);
      renderer.render(transformSystem.gizmoScene, editorCamera.camera);
      renderer.autoClear = true;
    }
    animate();

    // ── Cleanup ─────────────────────────────────────────────────────────
    return () => {
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("click", onCanvasClick);
      renderer.dispose();
      composer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      bloomPassRef.current = null;
      rendererRef.current = null;
      composerRef.current = null;
    };
  }, [editorScene, editorCamera, selectionManager, transformSystem]);

  // ── Baked view Three.js setup ─────────────────────────────────────────
  useEffect(() => {
    const container = bakedContainerRef.current;
    if (!container) return;

    const w = container.clientWidth || 1;
    const h = container.clientHeight || 1;

    // Scene with same background
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0d0d1a);
    scene.fog = new THREE.FogExp2(0x0d0d1a, 0.012);

    // Lighting (matching editor scene)
    scene.add(new THREE.AmbientLight(0x222244, 3));
    const sun = new THREE.DirectionalLight(0xffffff, 0.8);
    sun.position.set(5, 12, 4);
    scene.add(sun);

    // Ground plane
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(128, 128),
      new THREE.MeshStandardMaterial({ color: 0x07001a, roughness: 1 }),
    );
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);

    bakedSceneRef.current = scene;

    // Camera
    const camera = new THREE.PerspectiveCamera(50, w / h, 0.1, 500);
    camera.position.set(6, 5, 8);
    bakedCameraRef.current = camera;

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(w, h);
    renderer.toneMapping = THREE.NoToneMapping;
    container.appendChild(renderer.domElement);
    bakedRendererRef.current = renderer;

    // OrbitControls (read-only orbit only)
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 3;
    controls.maxDistance = 120;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    bakedControlsRef.current = controls;

    // Post-processing (bloom for baked view too)
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(w, h),
      3.5,  // strength (HDR threshold default)
      0.1,  // radius
      1.0,  // threshold
    );
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());
    bakedComposerRef.current = composer;
    bakedBloomPassRef.current = bloomPass;

    // ResizeObserver
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width === 0 || height === 0) continue;
        renderer.setSize(width, height);
        composer.setSize(width, height);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
      }
    });
    resizeObserver.observe(container);

    // Render loop
    function animate() {
      bakedFrameIdRef.current = requestAnimationFrame(animate);
      if (activeTabRef.current !== "baked") return;
      // Apply active render config to baked bloom + fog
      if (bakedBloomPassRef.current) {
        const cfg = storeRef.current.activeRenderConfig ?? DEFAULT_RENDER_CONFIG;
        bakedBloomPassRef.current.strength = cfg.bloomStrength;
        bakedBloomPassRef.current.radius = cfg.bloomRadius;
        bakedBloomPassRef.current.threshold = cfg.bloomThreshold;
        const fog = bakedSceneRef.current?.fog as THREE.FogExp2 | null;
        if (fog) fog.density = cfg.fogDensity;
      }
      controls.update();
      composer.render();
    }
    animate();

    // Cleanup
    return () => {
      cancelAnimationFrame(bakedFrameIdRef.current);
      resizeObserver.disconnect();
      controls.dispose();
      renderer.dispose();
      composer.dispose();
      ground.geometry.dispose();
      (ground.material as THREE.Material).dispose();
      if (bakedMeshRef.current) {
        bakedMeshRef.current.traverse((child) => {
          if ((child as any).geometry) (child as any).geometry.dispose();
          if ((child as any).material) {
            const mat = (child as any).material;
            if (Array.isArray(mat)) mat.forEach((m: THREE.Material) => m.dispose());
            else mat.dispose();
          }
        });
        bakedMeshRef.current = null;
      }
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      bakedRendererRef.current = null;
      bakedSceneRef.current = null;
      bakedCameraRef.current = null;
      bakedControlsRef.current = null;
      bakedComposerRef.current = null;
      bakedBloomPassRef.current = null;
    };
  }, []);

  // ── Load baked GLB into the baked scene ───────────────────────────────
  const loadBakedGlb = useCallback((glb: ArrayBuffer) => {
    const scene = bakedSceneRef.current;
    if (!scene) return;

    // Remove previous baked mesh
    if (bakedMeshRef.current) {
      scene.remove(bakedMeshRef.current);
      bakedMeshRef.current.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          if (Array.isArray(child.material)) {
            child.material.forEach((m) => m.dispose());
          } else {
            child.material.dispose();
          }
        }
      });
      bakedMeshRef.current = null;
    }

    const loader = new GLTFLoader();
    const blob = new Blob([glb], { type: "model/gltf-binary" });
    const url = URL.createObjectURL(blob);

    loader.load(
      url,
      (gltf) => {
        scene.add(gltf.scene);
        bakedMeshRef.current = gltf.scene;
        setHasBakedContent(true);
        URL.revokeObjectURL(url);
      },
      undefined,
      (error) => {
        console.error("Failed to load baked GLB:", error);
        setBakeError("Failed to load baked GLB preview.");
        URL.revokeObjectURL(url);
      },
    );
  }, []);

  // ── Bake handler ──────────────────────────────────────────────────────
  const handleBake = useCallback(async () => {
    if (!store.currentPrefabName) return;

    setIsBaking(true);
    setBakeError(null);

    try {
      const result = await bake(
        store.currentPrefabName,
        store.prefabTree,
        store.sceneObjects,
      );

      // Load the baked result into the baked view
      loadBakedGlb(result.glb);

      // Dispose the pipeline mesh (we loaded the GLB into the baked scene)
      result.mesh.geometry.dispose();
      (result.mesh.material as THREE.Material).dispose();

      // Switch to baked tab
      setActiveTab("baked");
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setBakeError(msg);
      console.error("Bake failed:", e);
    } finally {
      setIsBaking(false);
    }
  }, [store, loadBakedGlb]);

  const noPrefabOpen = !store.currentPrefabName;

  // ── Toolbar action handlers ────────────────────────────────────────────
  const handleToolMode = useCallback((mode: ToolMode) => {
    transformSystem.setMode(mode);
  }, [transformSystem]);

  const handleSnapToggle = useCallback(() => {
    store.setSnapEnabled(!store.snapEnabled);
    transformSystem.syncFromStore();
  }, [store, transformSystem]);

  const handleCameraPreset = useCallback((preset: CameraPreset) => {
    editorCamera.setPreset(preset);
  }, [editorCamera]);

  // ── Tool mode display labels ──────────────────────────────────────────
  const toolModeLabel: Record<ToolMode, string> = {
    pan: "Pan",
    translate: "Move",
    rotate: "Rotate",
    scale: "Scale",
  };

  const toolModeKey: Record<ToolMode, string> = {
    pan: "Q",
    translate: "W",
    rotate: "E",
    scale: "R",
  };

  return (
    <div className={`viewport-panel ${aiExpanded ? "ai-expanded" : ""}`}>
      <div className="viewport-tabs">
        <button
          className={`viewport-tab ${activeTab === "scene" ? "viewport-tab-active" : ""}`}
          onClick={() => setActiveTab("scene")}
        >
          Scene
        </button>
        <button
          className={`viewport-tab ${activeTab === "baked" ? "viewport-tab-active" : ""}`}
          onClick={() => setActiveTab("baked")}
        >
          Baked
        </button>
        <button
          className="viewport-tab viewport-bake-btn"
          onClick={handleBake}
          disabled={noPrefabOpen || isBaking}
          title={noPrefabOpen ? "Open a prefab first" : "Bake prefab to GLB"}
        >
          {isBaking ? "Baking..." : "Bake"}
        </button>
      </div>

      {/* ── Viewport toolbar ──────────────────────────────────────────── */}
      {activeTab === "scene" && (
        <div className="viewport-toolbar" data-testid="viewport-toolbar">
          {(["pan", "translate", "rotate", "scale"] as ToolMode[]).map((mode) => (
            <button
              key={mode}
              className={`viewport-tool-btn ${store.toolMode === mode ? "viewport-tool-btn-active" : ""}`}
              onClick={() => handleToolMode(mode)}
              title={`${toolModeLabel[mode]} (${toolModeKey[mode]})`}
            >
              {toolModeKey[mode]}
            </button>
          ))}
          <span className="viewport-toolbar-divider" />
          <button
            className={`viewport-tool-btn ${store.snapEnabled ? "viewport-tool-btn-active" : ""}`}
            onClick={handleSnapToggle}
            title="Toggle snapping"
          >
            SNAP
          </button>
        </div>
      )}

      {/* Always mount the canvas container so Three.js stays alive across tab switches */}
      <div
        ref={containerRef}
        className="viewport-canvas-container"
        style={{ display: activeTab === "scene" ? "block" : "none" }}
      />

      {/* Baked view — separate scene/renderer */}
      <div
        ref={bakedContainerRef}
        className="viewport-canvas-container"
        style={{ display: activeTab === "baked" ? "block" : "none" }}
      />

      {/* ── Empty state ───────────────────────────────────────────────── */}
      {noPrefabOpen && activeTab === "scene" && (
        <div className="viewport-empty-state" data-testid="viewport-empty-state">
          Open or create a prefab to begin
        </div>
      )}

      {activeTab === "baked" && !hasBakedContent && !isBaking && !bakeError && (
        <div className="viewport-baked-placeholder">
          No baked content — press Bake to generate
        </div>
      )}

      {activeTab === "baked" && isBaking && (
        <div className="viewport-baked-placeholder">
          <span className="bake-spinner" /> Baking...
        </div>
      )}

      {activeTab === "baked" && bakeError && (
        <div className="viewport-baked-placeholder viewport-bake-error">
          {bakeError}
        </div>
      )}

      {/* ── Saving spinner ────────────────────────────────────────────── */}
      {isSaving && (
        <div className="viewport-saving-overlay">
          <span className="bake-spinner" /> Saving...
        </div>
      )}

      {/* ── AI Modeler Console ──────────────────────────────────────── */}
      {activeTab === "scene" && (
        <AiModelerConsole expanded={aiExpanded} onToggle={() => setAiExpanded(!aiExpanded)} />
      )}

      {/* ── Camera preset buttons (grid layout) ─────────────────────── */}
      {activeTab === "scene" && (
        <div className="viewport-camera-presets">
          <button className="viewport-tool-btn" onClick={() => handleCameraPreset("front")} title="Front view">F</button>
          <button className="viewport-tool-btn" onClick={() => handleCameraPreset("top")} title="Top view">T</button>
          <button className="viewport-tool-btn" onClick={() => handleCameraPreset("back")} title="Back view">B</button>
          <button className="viewport-tool-btn" onClick={() => handleCameraPreset("left")} title="Left view">L</button>
          <button className="viewport-tool-btn" onClick={() => handleCameraPreset("perspective")} title="Perspective view">P</button>
          <button className="viewport-tool-btn" onClick={() => handleCameraPreset("right")} title="Right view">R</button>
          <button className="viewport-tool-btn viewport-camera-preset-bottom" onClick={() => handleCameraPreset("down")} title="Down view">D</button>
        </div>
      )}

      {/* ── Status bar ────────────────────────────────────────────────── */}
      {activeTab === "scene" && (
        <div className="viewport-status-bar" data-testid="viewport-status-bar">
          <span className="viewport-status-item viewport-status-tool">
            {toolModeLabel[store.toolMode]}
          </span>
          <span className="viewport-status-item">
            Snap: {store.snapEnabled ? "ON" : "OFF"}
          </span>
          <button
            className="viewport-status-item viewport-status-btn"
            onClick={() => transformSystem.toggleSpace()}
            title="Toggle transform space (Spacebar)"
          >
            {store.transformSpace === "world" ? "World" : "Local"}
          </button>
          <span className="viewport-status-item">
            Sel: {store.selectedIds.size}
          </span>
          {store.activeRenderConfigName && (
            <span className="viewport-status-item viewport-status-rc">
              RC: {store.activeRenderConfigName}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
