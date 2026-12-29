import * as THREE from "three";
import { createIntroWorld } from "./intro.js";
import { createStudioEnvironment, setupLights } from "./lights.js";
import { createDocument, createGraph, createPipeline } from "./objects.js";

// The canvas covers the whole window, so its pixel count is budgeted: a 4K or
// high-density window is rendered a little below native instead of at 8M+ pixels.
const PIXEL_BUDGET = 2880 * 1800;
function pixelRatio() {
  const area = window.innerWidth * window.innerHeight;
  return Math.max(
    1,
    Math.min(window.devicePixelRatio, 2, Math.sqrt(PIXEL_BUDGET / area)),
  );
}

export function initScene() {
  const canvas = document.querySelector("#webgl");
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(pixelRatio());
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.autoClear = false;
  const environment = createStudioEnvironment(renderer);
  const makeWorld = (model, position) => {
    const scene = new THREE.Scene();
    scene.add(model.group);
    setupLights(scene);
    scene.environment = environment.texture;
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
    camera.position.set(...position);
    camera.lookAt(0, 0, 0);
    return { scene, camera, model };
  };
  const worlds = {
    intro: createIntroWorld(),
    document: makeWorld(createDocument(), [0, 0, 8.8]),
    graph: makeWorld(createGraph(), [0, 0, 8.9]),
    pipeline: makeWorld(createPipeline(), [7.7, 5.5, 9.6]),
  };
  return { renderer, worlds, environment };
}
export function onWindowResize(renderer) {
  renderer.setPixelRatio(pixelRatio());
  renderer.setSize(window.innerWidth, window.innerHeight);
}
