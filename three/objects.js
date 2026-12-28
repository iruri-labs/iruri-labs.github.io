import * as THREE from "three";

// Deterministic geometry keeps the composition consistent across visits.
function randomSource(seed = 21) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
const palette = {
  paper: 0xf0f3fa,
  cyan: 0x45b8e7,
  ice: 0xb9eaff,
  graphite: 0x182235,
  blue: 0x3799d4,
  steel: 0x8493ad,
};
const standard = (color, roughness = 0.4, metalness = 0.1) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });
function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}
function roundedBox(w, h, d, r = 0.04) {
  r = Math.min(r, w / 3, h / 3, d / 3);
  const shape = new THREE.Shape();
  const x = -w / 2 + r,
    y = -h / 2 + r,
    W = w - 2 * r,
    H = h - 2 * r;
  shape.moveTo(x, y - r);
  shape.lineTo(x + W, y - r);
  shape.quadraticCurveTo(x + W + r, y - r, x + W + r, y);
  shape.lineTo(x + W + r, y + H);
  shape.quadraticCurveTo(x + W + r, y + H + r, x + W, y + H + r);
  shape.lineTo(x, y + H + r);
  shape.quadraticCurveTo(x - r, y + H + r, x - r, y + H);
  shape.lineTo(x - r, y);
  shape.quadraticCurveTo(x - r, y - r, x, y - r);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: d - 2 * r,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: r,
    bevelThickness: r,
    curveSegments: 5,
  });
  geometry.translate(0, 0, -(d - 2 * r) / 2);
  return geometry;
}
function texture(w, h, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d"), w, h);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
function line(parent, points, color = palette.cyan, opacity = 1) {
  const geometry = new THREE.BufferGeometry().setFromPoints(
    points.map((p) => new THREE.Vector3(...p)),
  );
  const material = new THREE.LineBasicMaterial({
    color,
    transparent: opacity < 1,
    opacity,
  });
  const object = new THREE.Line(geometry, material);
  parent.add(object);
  return object;
}
function shadow(parent, width, height, z) {
  const map = texture(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    g.addColorStop(0, "rgba(19,37,65,.25)");
    g.addColorStop(0.4, "rgba(19,37,65,.13)");
    g.addColorStop(1, "rgba(19,37,65,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  return mesh(
    parent,
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
    0,
    -0.25,
    z,
  );
}
function pageTexture() {
  return texture(768, 1024, (c, w, h) => {
    c.fillStyle = "#f5f7fc";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#16273e";
    c.font = "500 20px monospace";
    c.fillText("IRURI LABS   /   RESEARCH NOTES", 65, 70);
    c.fillStyle = "#192b47";
    c.font = "600 47px sans-serif";
    c.fillText("Document intelligence", 65, 160);
    c.strokeStyle = "#b9c8dc";
    c.beginPath();
    c.moveTo(65, 198);
    c.lineTo(703, 198);
    c.stroke();
    c.font = "17px monospace";
    c.fillStyle = "#77889e";
    c.fillText("DOCUMENT 001      SEMANTIC STRUCTURE", 65, 235);
    c.fillStyle = "#a7b7ca";
    for (let i = 0; i < 8; i++) {
      c.fillRect(65, 278 + i * 23, i === 7 ? 370 : 638 - (i % 3) * 43, 6);
    }
    c.fillStyle = "#e0eaf5";
    c.fillRect(65, 511, 280, 230);
    c.strokeStyle = "#799cc5";
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(95, 700);
    c.lineTo(317, 700);
    c.moveTo(95, 700);
    c.lineTo(95, 550);
    c.stroke();
    c.fillStyle = "#528bc5";
    [61, 92, 76, 129, 145].forEach((v, i) =>
      c.fillRect(114 + i * 38, 699 - v, 21, v),
    );
    c.font = "16px monospace";
    c.fillStyle = "#617da4";
    c.fillText("FIG. 01 / CONTEXT", 79, 766);
    c.fillStyle = "#a7b8cf";
    for (let i = 0; i < 10; i++)
      c.fillRect(382, 516 + i * 22, 320 - (i % 3) * 23, 5);
    c.strokeStyle = "#bdcbdc";
    for (let i = 0; i < 5; i++) {
      c.beginPath();
      c.moveTo(65, 821 + i * 27);
      c.lineTo(703, 821 + i * 27);
      c.stroke();
    }
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.moveTo(65 + i * 212, 821);
      c.lineTo(65 + i * 212, 929);
      c.stroke();
    }
    c.fillStyle = "#5b7798";
    c.font = "14px monospace";
    c.fillText("01   /   INTELLIGENCE BEYOND THE SURFACE", 65, 983);
  });
}
function fragmentTexture(kind, color) {
  return texture(512, 256, (c, w, h) => {
    c.fillStyle = color;
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#203859";
    c.font = "17px monospace";
    c.fillText(kind.toUpperCase() + "  /  REGION", 26, 37);
    if (kind === "Paragraph") {
      c.fillStyle = "#7391b5";
      for (let i = 0; i < 6; i++)
        c.fillRect(26, 70 + i * 26, 460 - (i % 3) * 45, 5);
    } else if (kind === "Figure") {
      c.strokeStyle = "#597ca8";
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(30, 210);
      c.lineTo(482, 210);
      c.stroke();
      [65, 92, 76, 121, 148, 113, 155].forEach((v, i) => {
        c.fillStyle = i % 2 ? "#4c8ac9" : "#83bde5";
        c.fillRect(42 + i * 63, 210 - v, 34, v);
      });
    } else if (kind === "Table") {
      c.strokeStyle = "#99b3d1";
      c.lineWidth = 2;
      for (let j = 0; j < 5; j++) {
        c.beginPath();
        c.moveTo(26, 65 + j * 38);
        c.lineTo(487, 65 + j * 38);
        c.stroke();
      }
      for (let i = 0; i < 5; i++) {
        c.beginPath();
        c.moveTo(26 + i * 115, 65);
        c.lineTo(26 + i * 115, 217);
        c.stroke();
      }
      c.fillStyle = "#4c709b";
      c.font = "16px monospace";
      ["A / 01", "B / 02", "C / 03", "D / 04"].forEach((s, i) =>
        c.fillText(s, 38 + i * 115, 90),
      );
    } else {
      c.strokeStyle = "#9cb6d5";
      c.lineWidth = 2;
      c.strokeRect(28, 72, 454, 61);
      c.strokeRect(28, 157, 210, 61);
      c.strokeRect(260, 157, 222, 61);
      c.fillStyle = "#718db6";
      c.font = "26px sans-serif";
      c.fillText("Structured fields", 45, 113);
    }
  });
}

/** The original opening/closing star field and wireframe core, preserved. */
export function createUniverse() {
  const group = new THREE.Group();
  const random = randomSource(73);
  const count = window.matchMedia("(max-width: 768px)").matches ? 1000 : 3500;
  const position = new Float32Array(count * 3);
  for (let i = 0; i < position.length; i++) position[i] = (random() - 0.5) * 20;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  const particles = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      size: 0.02,
      color: 0x00f3ff,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
    }),
  );
  group.add(particles);
  const coreGeometry = new THREE.IcosahedronGeometry(1, 1);
  const core = mesh(
    group,
    coreGeometry,
    new THREE.MeshPhongMaterial({
      color: 0x111111,
      emissive: 0,
      specular: 0xffffff,
      shininess: 100,
      flatShading: true,
      wireframe: true,
    }),
  );
  mesh(
    core,
    coreGeometry,
    new THREE.MeshBasicMaterial({
      color: 0x00f3ff,
      wireframe: true,
      transparent: true,
      opacity: 0.1,
    }),
  );
  return {
    group,
    update(time, progress, pointer) {
      particles.rotation.y = -time * 0.05;
      particles.rotation.z = pointer.x * 0.3;
      core.rotation.set(
        Math.sin(time * 0.5) * 0.1 + pointer.y * 0.7,
        time * 0.1 + pointer.x * 0.9,
        0,
      );
      core.scale.setScalar(1 + progress * 0.4);
      core.position.y = progress * 0.8;
    },
  };
}

export function createDocument() {
  const group = new THREE.Group();
  const assembly = new THREE.Group();
  group.add(assembly);
  const paper = standard(palette.paper, 0.86, 0),
    edge = standard(0xcfd9e7, 0.8, 0);
  shadow(group, 5.5, 6, -0.55);
  const pageGeometry = roundedBox(2.55, 3.42, 0.025, 0.006);
  for (let i = 0; i < 7; i++)
    mesh(
      assembly,
      pageGeometry,
      i === 6 ? paper : edge,
      (i - 6) * 0.016,
      (i - 6) * 0.014,
      -0.24 + i * 0.03,
    );
  mesh(
    assembly,
    new THREE.PlaneGeometry(2.53, 3.4),
    new THREE.MeshBasicMaterial({ map: pageTexture(), toneMapped: false }),
    0,
    0,
    -0.03,
  );
  // Four true mesh layers retain their printed semantic structure.
  const specs = [
    {
      kind: "Paragraph",
      home: [0, 0.49, 0.015],
      to: [-0.34, 0.86, 0.86],
      w: 2.12,
      h: 0.72,
      color: "#d6ebfa",
    },
    {
      kind: "Figure",
      home: [-0.57, -0.42, 0.017],
      to: [-0.96, -0.27, 1.24],
      w: 0.98,
      h: 0.97,
      color: "#d2def7",
    },
    {
      kind: "Table",
      home: [0, -1.19, 0.019],
      to: [0.33, -1.36, 0.8],
      w: 2.12,
      h: 0.46,
      color: "#dce5f7",
    },
    {
      kind: "Fields",
      home: [0.63, -0.46, 0.018],
      to: [0.97, -0.51, 1.48],
      w: 0.92,
      h: 0.89,
      color: "#e4edf9",
    },
  ];
  const layers = specs.map((s) => {
    const layer = new THREE.Group();
    assembly.add(layer);
    layer.position.fromArray(s.home);
    mesh(layer, roundedBox(s.w, s.h, 0.035, 0.008), paper);
    mesh(
      layer,
      new THREE.PlaneGeometry(s.w - 0.018, s.h - 0.018),
      new THREE.MeshBasicMaterial({
        map: fragmentTexture(s.kind, s.color),
        toneMapped: false,
      }),
      0,
      0,
      0.024,
    );
    const border = new THREE.EdgesGeometry(
      new THREE.BoxGeometry(s.w + 0.016, s.h + 0.016, 0.048),
    );
    layer.add(
      new THREE.LineSegments(
        border,
        new THREE.LineBasicMaterial({
          color: s.kind === "Figure" ? 0x477bd6 : 0x378ac9,
          transparent: true,
          opacity: 0.55,
        }),
      ),
    );
    const connector = line(assembly, [s.home, s.to], 0x5c81aa, 0.4);
    return { layer, s, connector };
  });
  // Registration marks and a slim scanning bar reinforce a precision-instrument feel.
  const markers = new THREE.Group();
  assembly.add(markers);
  [
    [-1.4, -1.86],
    [1.4, -1.86],
    [-1.4, 1.86],
    [1.4, 1.86],
  ].forEach(([x, y]) => {
    line(
      markers,
      [
        [x - 0.09, y, 0],
        [x + 0.09, y, 0],
      ],
      0x5478a2,
    );
    line(
      markers,
      [
        [x, y - 0.09, 0],
        [x, y + 0.09, 0],
      ],
      0x5478a2,
    );
  });
  const scan = mesh(
    assembly,
    new THREE.PlaneGeometry(2.62, 0.008),
    new THREE.MeshBasicMaterial({
      color: 0x23c8f2,
      transparent: true,
      opacity: 0.6,
    }),
    0,
    0,
    0.04,
  );
  return {
    group,
    update(time, progress, pointer) {
      const split = THREE.MathUtils.smoothstep(progress, 0.04, 0.88);
      assembly.rotation.set(
        0.12 + pointer.y * 0.65,
        -0.37 + pointer.x * 0.85,
        -0.09,
      );
      assembly.position.y = Math.sin(time * 0.7) * 0.025;
      layers.forEach(({ layer, s, connector }, i) => {
        layer.position.set(...s.home).lerp(new THREE.Vector3(...s.to), split);
        layer.rotation.z = (i % 2 ? -0.018 : 0.025) * split;
        const a = connector.geometry.attributes.position;
        a.setXYZ(1, layer.position.x, layer.position.y, layer.position.z);
        a.needsUpdate = true;
        connector.visible = split > 0.05;
      });
      scan.position.y = 1.58 - 3.16 * progress;
      scan.material.opacity = 0.32 * (1 - split);
    },
  };
}

export function createGraph() {
  const group = new THREE.Group(),
    network = new THREE.Group();
  group.add(network);
  const random = randomSource(125);
  const hubs = [
    new THREE.Vector3(-1.35, 0.75, 0.35),
    new THREE.Vector3(0.85, 1.25, 0.05),
    new THREE.Vector3(1.45, -0.25, 0.35),
    new THREE.Vector3(0.42, -1.24, 0.65),
    new THREE.Vector3(-1.13, -1.02, -0.2),
    new THREE.Vector3(-0.38, 0.1, -1.17),
  ];
  const nodes = [],
    edges = [];
  const sphere = new THREE.SphereGeometry(1, 18, 12),
    hubMeshes = [];
  hubs.forEach((v, i) => {
    const material = new THREE.MeshPhysicalMaterial({
      color: i % 2 ? 0x72d8ff : 0x2768ca,
      roughness: 0.22,
      metalness: 0.38,
      clearcoat: 0.8,
    });
    const hub = mesh(network, sphere, material, v.x, v.y, v.z);
    hub.scale.setScalar(0.15 + (i % 2) * 0.035);
    hubMeshes.push(hub);
    for (let j = 0; j < 11; j++) {
      const theta = j * 2.39996,
        phi = Math.acos(1 - (2 * (j + 0.5)) / 11),
        r = 0.43 + random() * 0.24;
      const node = new THREE.Vector3(
        v.x + Math.cos(theta) * Math.sin(phi) * r,
        v.y + Math.cos(phi) * r,
        v.z + Math.sin(theta) * Math.sin(phi) * r,
      );
      nodes.push(node);
      edges.push(v, node);
      if (j > 0) edges.push(nodes[nodes.length - 2], node);
    }
  });
  for (let i = 0; i < hubs.length; i++) {
    edges.push(hubs[i], hubs[(i + 1) % hubs.length]);
    edges.push(hubs[i], new THREE.Vector3(0, 0, 0));
  }
  const dots = new THREE.InstancedMesh(
    sphere,
    standard(0x91a3bd, 0.27, 0.4),
    nodes.length,
  );
  network.add(dots);
  const dummy = new THREE.Object3D();
  nodes.forEach((v, i) => {
    dummy.position.copy(v);
    dummy.scale.setScalar(0.027 + random() * 0.029);
    dummy.updateMatrix();
    dots.setMatrixAt(i, dummy.matrix);
  });
  const edgeGeometry = new THREE.BufferGeometry().setFromPoints(edges);
  network.add(
    new THREE.LineSegments(
      edgeGeometry,
      new THREE.LineBasicMaterial({
        color: 0x567daa,
        transparent: true,
        opacity: 0.3,
      }),
    ),
  );
  const core = mesh(
    network,
    new THREE.IcosahedronGeometry(0.23, 2),
    new THREE.MeshPhysicalMaterial({
      color: 0x298aff,
      roughness: 0.17,
      metalness: 0.55,
      clearcoat: 1,
    }),
  );
  const paths = [];
  hubs.forEach((v, i) => {
    const control = v
      .clone()
      .multiplyScalar(0.5)
      .add(new THREE.Vector3(0.12, 0.2, 0.25));
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(),
      control,
      v,
    );
    const tube = mesh(
      network,
      new THREE.TubeGeometry(curve, 32, 0.009, 5, false),
      new THREE.MeshBasicMaterial({
        color: 0x57d8ff,
        transparent: true,
        opacity: 0.8,
      }),
    );
    paths.push({ curve, tube });
  });
  const travelers = new THREE.InstancedMesh(
    sphere,
    new THREE.MeshBasicMaterial({ color: 0xddf6ff }),
    18,
  );
  network.add(travelers);
  const orbits = [];
  for (let j = 0; j < 3; j++) {
    const points = [];
    for (let i = 0; i <= 160; i++) {
      const a = (i / 160) * Math.PI * 2;
      points.push([Math.cos(a) * 2.15, Math.sin(a) * 2.15, 0]);
    }
    const orbit = line(group, points, 0x557bae, 0.28);
    orbit.rotation.set(0.5 + j * 0.66, 0.5 + j * 0.61, j * 0.15);
    orbits.push(orbit);
  }
  // Tiny endpoint facets make this an authored graph, rather than a random particle cloud.
  const facetMaterial = standard(0x497fba, 0.3, 0.45);
  hubs.forEach((v, i) => {
    const obj = mesh(
      network,
      new THREE.OctahedronGeometry(0.07),
      facetMaterial,
      v.x * 1.46,
      v.y * 1.46,
      v.z * 1.46,
    );
    obj.rotation.z = i * 0.7;
  });
  return {
    group,
    update(time, progress, pointer) {
      network.rotation.set(
        0.13 + pointer.y * 0.7,
        time * 0.065 + pointer.x * 1.0,
        Math.sin(time * 0.13) * 0.05,
      );
      core.rotation.set(time * 0.23, time * 0.31, 0);
      const pulse = 1 + Math.sin(time * 1.6) * 0.07;
      core.scale.setScalar(pulse);
      hubMeshes.forEach((h, i) => h.material.emissive.setHex(0x0c1b38));
      orbits.forEach(
        (o, i) => (o.rotation.z = time * (i % 2 ? -0.014 : 0.014) + i * 0.3),
      );
      for (let i = 0; i < 18; i++) {
        const path = paths[i % 6];
        dummy.position.copy(
          path.curve.getPoint((time * 0.13 + i / 18 + progress * 0.3) % 1),
        );
        dummy.scale.setScalar(0.022);
        dummy.updateMatrix();
        travelers.setMatrixAt(i, dummy.matrix);
      }
      travelers.instanceMatrix.needsUpdate = true;
    },
  };
}

export function createPipeline() {
  const group = new THREE.Group(),
    engine = new THREE.Group();
  group.add(engine);
  const frame = standard(palette.graphite, 0.25, 0.7),
    trim = standard(0x8192ae, 0.28, 0.7),
    paper = standard(palette.paper, 0.85, 0);
  const porcelain = standard(0xc4cddd, 0.36, 0.22),
    dark = standard(0x0c1423, 0.43, 0.35),
    conduit = standard(palette.blue, 0.28, 0.65);
  const stageXs = [-2.1, -0.7, 0.7, 2.1];
  mesh(engine, roundedBox(6.4, 0.26, 2.2, 0.06), frame, 0, -0.66, 0);
  mesh(engine, roundedBox(6.1, 0.07, 1.92, 0.02), trim, 0, -0.48, 0);
  mesh(engine, roundedBox(5.95, 0.09, 1.25, 0.025), dark, 0, -0.4, 0);
  // Parallel metal guide rails and four rubber-isolated feet.
  [-0.77, 0.77].forEach((z) =>
    mesh(engine, roundedBox(6.25, 0.065, 0.09, 0.015), trim, 0, -0.25, z),
  );
  [-2.55, 2.55].forEach((x) =>
    [-0.77, 0.77].forEach((z) => {
      mesh(
        engine,
        new THREE.CylinderGeometry(0.15, 0.19, 0.25, 20),
        dark,
        x,
        -0.9,
        z,
      );
      mesh(
        engine,
        new THREE.CylinderGeometry(0.13, 0.13, 0.06, 20),
        conduit,
        x,
        -1.035,
        z,
      );
    }),
  );
  const rollerGeometry = new THREE.CylinderGeometry(0.11, 0.11, 1.2, 16),
    rollers = [];
  for (let i = 0; i < 22; i++) {
    const r = mesh(engine, rollerGeometry, trim, -2.84 + i * 0.27, -0.29, 0);
    r.rotation.x = Math.PI / 2;
    rollers.push(r);
  }
  const modules = [],
    lights = [];
  stageXs.forEach((x, i) => {
    const module = new THREE.Group();
    module.position.x = x;
    engine.add(module);
    // Open architectural gates with separate ribs, inserts, and fasteners.
    [-0.85, 0.85].forEach((z) => {
      mesh(module, roundedBox(0.55, 1.54, 0.23, 0.06), porcelain, 0, 0.35, z);
      mesh(
        module,
        roundedBox(0.3, 1.3, 0.02, 0.005),
        frame,
        0,
        0.38,
        z + (z > 0 ? 0.13 : -0.13),
      );
      for (let j = 0; j < 5; j++)
        mesh(
          module,
          new THREE.BoxGeometry(0.16, 0.025, 0.016),
          trim,
          0,
          0.12 + j * 0.18,
          z + (z > 0 ? 0.15 : -0.15),
        );
    });
    mesh(module, roundedBox(0.61, 0.3, 1.94, 0.06), porcelain, 0, 1.15, 0);
    mesh(module, roundedBox(0.34, 0.025, 1.4, 0.007), frame, 0, 1.32, 0);
    const lightMaterial = new THREE.MeshBasicMaterial({
      color: i === 2 ? 0x528eff : 0x60dbff,
    });
    const light = mesh(
      module,
      new THREE.BoxGeometry(0.18, 0.023, 1.17),
      lightMaterial,
      0,
      1.34,
      0,
    );
    lights.push(light);
    mesh(module, roundedBox(0.59, 0.12, 1.93, 0.025), trim, 0, -0.47, 0);
    [-0.64, 0.64].forEach((z) => {
      const screw = mesh(
        module,
        new THREE.CylinderGeometry(0.045, 0.045, 0.019, 12),
        dark,
        0,
        1.32,
        z,
      );
      line(
        module,
        [
          [-0.021, 1.332, z],
          [0.021, 1.332, z],
        ],
        0x9badc8,
      );
    });
    const sensor = mesh(
      module,
      new THREE.SphereGeometry(0.055, 14, 10),
      new THREE.MeshBasicMaterial({ color: 0xc3f3ff }),
      0.3,
      0.88,
      0.74,
    );
    const labelMap = texture(128, 64, (c, w, h) => {
      c.fillStyle = "#182235";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#c6e8ff";
      c.font = "25px monospace";
      c.textAlign = "center";
      c.fillText("0" + (i + 1), w / 2, 41);
    });
    mesh(
      module,
      new THREE.PlaneGeometry(0.24, 0.12),
      new THREE.MeshBasicMaterial({ map: labelMap }),
      0,
      0.73,
      0.994,
    );
    modules.push(module);
  });
  // Metal conduits make the data path legible even without animation.
  [-1.035, 1.035].forEach((z) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.85, -0.6, z),
      new THREE.Vector3(-2.85, -0.33, z),
      new THREE.Vector3(2.85, -0.33, z),
      new THREE.Vector3(2.85, -0.6, z),
    ]);
    mesh(engine, new THREE.TubeGeometry(curve, 40, 0.028, 8, false), conduit);
  });
  const document = new THREE.Group();
  engine.add(document);
  const plate = mesh(document, roundedBox(0.76, 0.018, 1.02, 0.004), paper);
  const printed = mesh(
    document,
    new THREE.PlaneGeometry(0.74, 1),
    new THREE.MeshStandardMaterial({ map: pageTexture(), roughness: 0.9 }),
    0,
    0.014,
    0,
  );
  printed.rotation.x = -Math.PI / 2;
  const scanMaterial = new THREE.MeshBasicMaterial({
    color: 0x39cfff,
    transparent: true,
    opacity: 0.13,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const scans = stageXs.map((x) => {
    const scanner = mesh(
      engine,
      new THREE.PlaneGeometry(1.5, 1.35),
      scanMaterial.clone(),
      x,
      0.37,
      0,
    );
    scanner.rotation.y = Math.PI / 2;
    return scanner;
  });
  const dashPositions = [];
  for (let i = 0; i < 28; i++) {
    const x = -2.93 + i * 0.216;
    dashPositions.push(
      new THREE.Vector3(x, -0.505, 1.12),
      new THREE.Vector3(x + 0.08, -0.505, 1.12),
    );
  }
  engine.add(
    new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(dashPositions),
      new THREE.LineBasicMaterial({ color: 0x80b6da }),
    ),
  );
  return {
    group,
    update(time, progress, pointer) {
      engine.rotation.y = -0.12 + pointer.x * 0.8;
      engine.rotation.x = pointer.y * 0.55;
      const x = THREE.MathUtils.lerp(-2.92, 2.92, progress);
      document.position.set(x, -0.13, 0);
      document.rotation.y = Math.sin(time * 0.4) * 0.025;
      rollers.forEach((r) => (r.rotation.y = time * 0.5));
      stageXs.forEach((sx, i) => {
        const active = Math.max(0, 1 - Math.abs(x - sx) / 0.9);
        scans[i].material.opacity = 0.025 + active * 0.17;
        lights[i].material.color.setHex(active > 0.3 ? 0xa3edff : 0x235b94);
      });
    },
  };
}
