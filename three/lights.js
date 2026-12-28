import * as THREE from "three";

export function setupLights(scene, universe = false) {
  if (universe) {
    scene.add(new THREE.AmbientLight(0xffffff, 1.1));
    scene.add(new THREE.HemisphereLight(0x58a6ff, 0x050505, 0.75));
    const cyan = new THREE.DirectionalLight(0x00f3ff, 3.2);
    cyan.position.set(6, 7, 6);
    scene.add(cyan);
    const violet = new THREE.DirectionalLight(0x7000ff, 1.3);
    violet.position.set(-6, 3, -4);
    scene.add(violet);
    const left = new THREE.PointLight(0x7000ff, 9.8, 60);
    left.position.set(-4.5, 0.8, 3);
    scene.add(left);
    const right = new THREE.PointLight(0x00f3ff, 8.4, 60);
    right.position.set(4.5, -0.8, 3);
    scene.add(right);
    return;
  }
  scene.add(new THREE.HemisphereLight(0xdae8ff, 0x111a30, 1.2));
  const key = new THREE.DirectionalLight(0xf0f5ff, 2.6);
  key.position.set(-3, 6, 7);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xa3d7ff, 1.2);
  fill.position.set(4, 1, 3);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffffff, 2.5);
  rim.position.set(2, 4, -4);
  scene.add(rim);
}

/** A compact, locally generated studio environment for the metal reflections. */
export function createStudioEnvironment(renderer) {
  const room = new THREE.Scene();
  room.background = new THREE.Color(0x8c9db5);
  const shell = new THREE.Mesh(
    new THREE.BoxGeometry(20, 20, 20),
    new THREE.MeshBasicMaterial({ color: 0x2b3547, side: THREE.BackSide }),
  );
  room.add(shell);
  const panels = [
    {
      size: [7, 9],
      position: [-5, 3, 2],
      rotation: [0, Math.PI / 2, 0],
      color: 0xf5f8ff,
    },
    {
      size: [5, 9],
      position: [5, 1, -1],
      rotation: [0, -Math.PI / 2, 0],
      color: 0xcedfff,
    },
    {
      size: [8, 6],
      position: [0, 8, 0],
      rotation: [Math.PI / 2, 0, 0],
      color: 0xffffff,
    },
    {
      size: [3, 7],
      position: [0, 1, -7],
      rotation: [0, 0, 0],
      color: 0x64a6e3,
    },
  ];
  panels.forEach((p) => {
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(...p.size),
      new THREE.MeshBasicMaterial({ color: p.color, side: THREE.DoubleSide }),
    );
    panel.position.set(...p.position);
    panel.rotation.set(...p.rotation);
    room.add(panel);
  });
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(room, 0.04);
  pmrem.dispose();
  room.traverse((o) => {
    o.geometry?.dispose();
    o.material?.dispose();
  });
  return target;
}
