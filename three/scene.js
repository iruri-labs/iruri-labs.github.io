import * as THREE from "three";
import { createIntroWorld } from "./intro.js";
import { createStudioEnvironment, setupLights } from "./lights.js";
import {
  createUniverse,
  createDocument,
  createGraph,
  createPipeline,
} from "./objects.js";

export function initScene() {
  const canvas = document.querySelector("#webgl");
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: "low-power",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.autoClear = false;
  const environment = createStudioEnvironment(renderer);
  const makeWorld = (model, position, universe = false) => {
    const scene = new THREE.Scene();
    scene.add(model.group);
    setupLights(scene, universe);
    if (!universe) scene.environment = environment.texture;
    const camera = new THREE.PerspectiveCamera(universe ? 75 : 36, 1, 0.1, 100);
    camera.position.set(...position);
    camera.lookAt(0, 0, 0);
    return { scene, camera, model };
  };
  const worlds = {
    intro: createIntroWorld(),
    universe: makeWorld(createUniverse(), [0, 0, 5.4], true),
    document: makeWorld(createDocument(), [0, 0, 8.8]),
    graph: makeWorld(createGraph(), [0, 0, 8.9]),
    pipeline: makeWorld(createPipeline(), [7.7, 5.5, 9.6]),
  };
  return { renderer, worlds, environment };
}
export function onWindowResize(renderer) {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
}
