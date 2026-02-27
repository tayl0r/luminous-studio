import { useEffect, useRef } from "react";
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

import { EditorScene } from "./scene/EditorScene";
import { EditorCamera } from "./scene/EditorCamera";

// ─── Editor — top-level component hosting the Three.js canvas ───────────────

export function Editor() {
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<EditorScene | null>(null);
  const cameraRef = useRef<EditorCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // ── Renderer ──────────────────────────────────────────────────────────
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.toneMapping = THREE.ReinhardToneMapping;
    renderer.toneMappingExposure = 1.8;
    container.appendChild(renderer.domElement);

    // ── Scene & camera ────────────────────────────────────────────────────
    const editorScene = new EditorScene();
    const editorCamera = new EditorCamera(
      renderer.domElement,
      container.clientWidth / container.clientHeight,
    );

    // Store refs for access outside this effect
    rendererRef.current = renderer;
    sceneRef.current = editorScene;
    cameraRef.current = editorCamera;

    // ── Post-processing ───────────────────────────────────────────────────
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(editorScene.getScene(), editorCamera.camera));

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(container.clientWidth, container.clientHeight),
      1.5,  // strength
      0.4,  // radius
      0.0,  // threshold
    );
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());

    // ── Resize handling ───────────────────────────────────────────────────
    const onResize = () => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      renderer.setSize(w, h);
      composer.setSize(w, h);
      editorCamera.resize(w, h);
    };
    window.addEventListener("resize", onResize);

    // ── Render loop ───────────────────────────────────────────────────────
    let frameId = 0;

    function animate() {
      frameId = requestAnimationFrame(animate);
      editorCamera.update();
      composer.render();
    }
    animate();

    // ── Cleanup ───────────────────────────────────────────────────────────
    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("resize", onResize);
      editorCamera.dispose();
      editorScene.dispose();
      renderer.dispose();
      composer.dispose();
      container.removeChild(renderer.domElement);

      rendererRef.current = null;
      sceneRef.current = null;
      cameraRef.current = null;
    };
  }, []);

  return (
    <div
      ref={containerRef}
      style={{
        width: "100vw",
        height: "100vh",
        overflow: "hidden",
      }}
    />
  );
}
