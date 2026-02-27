import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import type { IDockviewPanelProps } from "dockview";

import { useEditorContext, useEditorStore } from "../EditorContext";

// ─── Viewport panel — hosts the Three.js renderer canvas ─────────────────────

type ViewportTab = "scene" | "baked";

export function ViewportPanel(_props: IDockviewPanelProps) {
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
  const [activeTab, setActiveTab] = useState<ViewportTab>("scene");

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

  // ── Three.js setup & render loop ────────────────────────────────────────
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const w = container.clientWidth || 1;
    const h = container.clientHeight || 1;

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(w, h);
    renderer.toneMapping = THREE.ReinhardToneMapping;
    renderer.toneMappingExposure = 1.8;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Re-attach OrbitControls to the real renderer canvas
    editorCamera.attachToCanvas(renderer.domElement);

    // Initialize TransformSystem with the real canvas
    transformSystem.init(renderer.domElement);

    // Post-processing
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(editorScene.getScene(), editorCamera.camera));

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(w, h),
      1.5,  // strength
      0.4,  // radius
      0.0,  // threshold
    );
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());
    composerRef.current = composer;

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
      transformSystem.attachToSelection();
    };
    renderer.domElement.addEventListener("click", onCanvasClick);

    // ── Keyboard shortcuts for transform tools ──────────────────────────
    const onKeyDown = (event: KeyboardEvent) => {
      transformSystem.handleKeyDown(event);
    };
    window.addEventListener("keydown", onKeyDown);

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
      editorCamera.update();
      selectionManager.tick();
      composer.render();
    }
    animate();

    // ── Cleanup ─────────────────────────────────────────────────────────
    return () => {
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("click", onCanvasClick);
      window.removeEventListener("keydown", onKeyDown);
      renderer.dispose();
      composer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      rendererRef.current = null;
      composerRef.current = null;
    };
  }, [editorScene, editorCamera, selectionManager, transformSystem]);

  return (
    <div className="viewport-panel">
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
      </div>

      {/* Always mount the canvas container so Three.js stays alive across tab switches */}
      <div
        ref={containerRef}
        className="viewport-canvas-container"
        style={{ display: activeTab === "scene" ? "block" : "none" }}
      />

      {activeTab === "baked" && (
        <div className="viewport-baked-placeholder">
          Baked view — not yet implemented
        </div>
      )}
    </div>
  );
}
