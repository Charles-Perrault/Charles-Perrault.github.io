import * as THREE from "three";
import { createPieceMesh } from "./piece-factory.mjs";

let studio = null;
const spriteCache = new Map();

function ensureStudio() {
  if (studio) return studio;
  const size = 192;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true
  });
  renderer.setSize(size, size, false);
  renderer.setPixelRatio(1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  camera.position.set(1.45, 1.38, 2.35);
  camera.lookAt(0, 0.68, 0);

  // Studio 3-point lighting tuned for small-scale 2D silhouette & rim clarity
  scene.add(new THREE.HemisphereLight(0xf6f9ff, 0x3b3328, 1.15));
  const key = new THREE.DirectionalLight(0xfff6e5, 2.1);
  key.position.set(2.4, 3.6, 2.8);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xd9e8ff, 1.35);
  rim.position.set(-2.6, 2.2, -2.4);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0xffe6ba, 0.65);
  fill.position.set(-1.5, 0.9, 2.2);
  scene.add(fill);

  const pivot = new THREE.Group();
  scene.add(pivot);

  // Outlining post-process canvas for crisp 2D contrast on both light & dark squares
  const outCanvas = document.createElement("canvas");
  outCanvas.width = size;
  outCanvas.height = size;
  const outCtx = outCanvas.getContext("2d");

  studio = { size, canvas, renderer, scene, camera, pivot, outCanvas, outCtx };
  return studio;
}

/**
 * Renders a bespoke 3D piece sculpture into a high-contrast transparent 2D PNG data URL.
 */
export function renderPieceSprite(type, side, definition = { mark: "?", name: type, value: 300, rules: [] }) {
  const ruleSig = definition?.rules ? definition.rules.map(r => `${r.type}${r.dx},${r.dy}`).join(";") : "";
  const key = `${type}|${side}|${definition?.mark || ""}|${ruleSig}`;
  if (spriteCache.has(key)) return spriteCache.get(key);

  const st = ensureStudio();
  while (st.pivot.children.length) st.pivot.remove(st.pivot.children[0]);

  const mesh = createPieceMesh(type, side, definition);
  // Turn piece slightly toward studio camera so silhouettes (horse/camel/elephant/shield/wings) read cleanly in 2D
  mesh.rotation.y = side === "white" ? -0.35 : -0.35;
  st.pivot.add(mesh);

  // Auto-frame vertically based on exact bounding box
  const box = new THREE.Box3().setFromObject(mesh);
  const center = box.getCenter(new THREE.Vector3());
  const sizeVec = box.getSize(new THREE.Vector3());
  const maxSpan = Math.max(sizeVec.x, sizeVec.y, sizeVec.z, 0.9);
  const dist = maxSpan * 2.25;
  st.camera.position.set(dist * 0.42, center.y + dist * 0.34, dist * 0.94);
  st.camera.lookAt(0, center.y * 0.96, 0);

  st.renderer.clear();
  st.renderer.render(st.scene, st.camera);

  // Composite onto output canvas with a subtle contrast rim shadow so black pieces pop on dark squares
  // and white pieces pop on light squares
  const ctx = st.outCtx;
  ctx.clearRect(0, 0, st.size, st.size);
  ctx.save();
  ctx.shadowColor = side === "white" ? "rgba(18, 14, 10, 0.72)" : "rgba(246, 234, 206, 0.68)";
  ctx.shadowBlur = 5;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 1;
  ctx.drawImage(st.canvas, 0, 0);
  ctx.restore();
  ctx.drawImage(st.canvas, 0, 0);

  const url = st.outCanvas.toDataURL("image/png");
  spriteCache.set(key, url);
  return url;
}

export function getSpriteCacheSize() {
  return spriteCache.size;
}
