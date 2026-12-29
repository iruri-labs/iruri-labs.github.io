import * as THREE from "three";

// Hero and About renderer restored from 96e2b91.
// Keep its original geometry, lighting, camera, and transition values independent
// of the three custom technical exhibits.

function setupLights(scene) {
  const ambientLight = new THREE.AmbientLight(0xffffff, 1.4);
  scene.add(ambientLight);

  const hemi = new THREE.HemisphereLight(0x58a6ff, 0x050505, 0.9);
  hemi.position.set(0, 8, 0);
  scene.add(hemi);

  const dirLight = new THREE.DirectionalLight(0x00f3ff, 4.0);
  dirLight.position.set(6, 7, 6);
  scene.add(dirLight);

  const fillLight = new THREE.DirectionalLight(0x7000ff, 1.6);
  fillLight.position.set(-6, 3, -4);
  scene.add(fillLight);

  const pointLight1 = new THREE.PointLight(0x7000ff, 22, 60);
  pointLight1.position.set(-4.5, 0.8, 3);
  scene.add(pointLight1);

  const pointLight2 = new THREE.PointLight(0x00f3ff, 20, 60);
  pointLight2.position.set(4.5, -0.8, 3);
  scene.add(pointLight2);

  return {
    ambientLight,
    hemi,
    dirLight,
    fillLight,
    pointLight1,
    pointLight2,
  };
}

export function createIntroWorld() {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x050505, 0.0012);
  const camera = new THREE.PerspectiveCamera(
    75,
    window.innerWidth / window.innerHeight,
    0.1,
    1000,
  );
  camera.position.z = 5;
  const lights = setupLights(scene);
  const objects = {};
  const isMobile = window.matchMedia("(max-width: 768px)").matches;
  // 1. Particle Cloud (Neural Network representation)
  const particleGeometry = new THREE.BufferGeometry();
  const count = isMobile ? 1000 : 3500;
  const posArray = new Float32Array(count * 3);

  for (let i = 0; i < count * 3; i++) {
    // Spread particles in a large volume
    posArray[i] = (Math.random() - 0.5) * 20;
  }

  particleGeometry.setAttribute(
    "position",
    new THREE.BufferAttribute(posArray, 3),
  );

  const particleMaterial = new THREE.PointsMaterial({
    size: 0.02,
    color: 0xc4d0d4,
    transparent: true,
    opacity: 0.8,
    blending: THREE.AdditiveBlending,
  });
  // A point that drifts right past the camera would otherwise draw as a large square.
  particleMaterial.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      "#include <logdepthbuf_vertex>",
      "gl_PointSize = min(gl_PointSize, scale * 0.011);\n#include <logdepthbuf_vertex>",
    );
  };

  const particles = new THREE.Points(particleGeometry, particleMaterial);
  scene.add(particles);
  objects.particles = particles;

  // 2. Central Core (Abstract Shape)
  const coreGeometry = new THREE.IcosahedronGeometry(1, 1); // Low poly look
  const coreMaterial = new THREE.MeshPhongMaterial({
    color: 0x111111,
    emissive: 0x000000,
    specular: 0xffffff,
    shininess: 100,
    flatShading: true,
    wireframe: true,
  });

  // Wireframe overlay for "Tech" feel
  const wireframeMaterial = new THREE.MeshBasicMaterial({
    color: 0x00f3ff,
    wireframe: true,
    transparent: true,
    opacity: 0.1,
  });

  const core = new THREE.Mesh(coreGeometry, coreMaterial);
  const coreWireframe = new THREE.Mesh(coreGeometry, wireframeMaterial);
  core.add(coreWireframe);

  scene.add(core);
  objects.core = core;

  const lerp = (a, b, t) => a + (b - a) * t;
  const desiredCameraPos = new THREE.Vector3();
  const desiredLookAt = new THREE.Vector3(0, 0, 0);
  const smoothLookAt = new THREE.Vector3(0, 0, 0);
  const darkFog = new THREE.Color(0x050505);
  const lightFog = new THREE.Color(0xf1f1ef);
  const darkClear = new THREE.Color(0x080808);
  const lightClear = new THREE.Color(0xfafafa);
  const tmpColor = new THREE.Color();
  const env = { mix: 0 };
  const lightScenes = new Set([
    "about",
    "doc-parse",
    "rag",
    "services",
    "pipeline",
  ]);
  const lightRig = {
    ambient: { dark: 1.1, light: 2.1 },
    hemi: { dark: 0.75, light: 1.35 },
    dir: { dark: 3.2, light: 5.4 },
    fill: { dark: 1.3, light: 2.4 },
    point1: { dark: 14, light: 26 },
    point2: { dark: 12, light: 24 },
  };
  const lightRigPos = {
    dir: {
      dark: new THREE.Vector3(6, 7, 6),
      light: new THREE.Vector3(0.2, 9.2, 3.6),
    },
    fill: {
      dark: new THREE.Vector3(-6, 3, -4),
      light: new THREE.Vector3(-2.6, 7.4, -2.2),
    },
    point1: {
      dark: new THREE.Vector3(-4.5, 0.8, 3),
      light: new THREE.Vector3(-2.4, 6.6, 1.8),
    },
    point2: {
      dark: new THREE.Vector3(4.5, -0.8, 3),
      light: new THREE.Vector3(2.4, 6.8, 1.8),
    },
  };

  let activeScene = "intro";
  let renderer;
  let lastTime = 0;
  const updateEnvironment = (dt) => {
    const wantsLight = lightScenes.has(activeScene);
    // Reaches 95% in about a third of a second at any refresh rate.
    env.mix = lerp(env.mix, wantsLight ? 1 : 0, 1 - Math.exp(-9 * dt));

    tmpColor.copy(darkFog).lerp(lightFog, env.mix);
    if (scene.fog) {
      scene.fog.color.copy(tmpColor);
      scene.fog.density = lerp(0.0012, 0.00085, env.mix);
    }

    tmpColor.copy(darkClear).lerp(lightClear, env.mix);
    renderer.setClearColor(tmpColor, 1);
    const lightExposure = activeScene === "pipeline" ? 1.0 : 1.15;
    renderer.toneMappingExposure = lerp(1.55, lightExposure, env.mix);

    if (lights) {
      const pipelineDim = activeScene === "pipeline" ? 0.5 : 1;
      lights.ambientLight.intensity =
        lerp(lightRig.ambient.dark, lightRig.ambient.light, env.mix) *
        pipelineDim;
      lights.hemi.intensity =
        lerp(lightRig.hemi.dark, lightRig.hemi.light, env.mix) * pipelineDim;
      lights.dirLight.intensity =
        lerp(lightRig.dir.dark, lightRig.dir.light, env.mix) * pipelineDim;
      lights.fillLight.intensity =
        lerp(lightRig.fill.dark, lightRig.fill.light, env.mix) * pipelineDim;
      const pointDim = 0.7;
      lights.pointLight1.intensity =
        lerp(lightRig.point1.dark, lightRig.point1.light, env.mix) *
        pipelineDim *
        pointDim;
      lights.pointLight2.intensity =
        lerp(lightRig.point2.dark, lightRig.point2.light, env.mix) *
        pipelineDim *
        pointDim;

      lights.dirLight.position.lerpVectors(
        lightRigPos.dir.dark,
        lightRigPos.dir.light,
        env.mix,
      );
      lights.fillLight.position.lerpVectors(
        lightRigPos.fill.dark,
        lightRigPos.fill.light,
        env.mix,
      );
      lights.pointLight1.position.lerpVectors(
        lightRigPos.point1.dark,
        lightRigPos.point1.light,
        env.mix,
      );
      lights.pointLight2.position.lerpVectors(
        lightRigPos.point2.dark,
        lightRigPos.point2.light,
        env.mix,
      );
    }
  };
  const introCamera = (t) => {
    desiredCameraPos.set(lerp(0, 0.2, t), lerp(0, 0.25, t), lerp(5.4, 4.7, t));
    desiredLookAt.set(0, 0, 0);
  };

  return {
    scene,
    camera,
    update({
      time: elapsedTime,
      pointer,
      scrollPercent,
      progress,
      light,
      renderer: targetRenderer,
      paused,
    }) {
      renderer = targetRenderer;
      activeScene = light ? "about" : "intro";
      if (paused) env.mix = light ? 1 : 0;
      updateEnvironment(Math.min(Math.max(elapsedTime - lastTime, 0), 0.1));
      lastTime = elapsedTime;
      const mouseX = pointer.x;
      const mouseY = pointer.y;
      // 1. Core Animation (Idle)
      if (objects.core) {
        objects.core.rotation.y = elapsedTime * 0.1;
        objects.core.rotation.x = Math.sin(elapsedTime * 0.5) * 0.1;

        // Mouse parallax
        objects.core.rotation.y += mouseX * 0.5;
        objects.core.rotation.x += mouseY * 0.5;
      }

      // 2. Particle Animation
      if (objects.particles) {
        objects.particles.rotation.y = -elapsedTime * 0.05;
        objects.particles.rotation.z = mouseX * 0.1;
      }

      introCamera(progress);
      objects.core.scale.setScalar(1 + scrollPercent * 0.4);
      objects.core.position.y = scrollPercent * 0.8;
      const camLerp = paused ? 1 : 0.08;
      camera.position.lerp(desiredCameraPos, camLerp);
      smoothLookAt.lerp(desiredLookAt, camLerp);
      camera.lookAt(smoothLookAt);
    },
  };
}
