import * as THREE from "three";
import { onWindowResize } from "./scene.js";

export function animate(
  { renderer, worlds, environment },
  { isPaused, onFailure },
) {
  const canvas = renderer.domElement;
  const intro = document.querySelector(".intro-sequence");
  const about = document.querySelector("#about");
  const hero = document.querySelector("#hero");
  const entries = [
    { element: intro, world: worlds.intro, isSpace: true, isIntro: true },
    ...Array.from(document.querySelectorAll(".space-section"), (element) => ({
      element,
      world: worlds.universe,
      isSpace: true,
    })),
    ...Array.from(document.querySelectorAll("[data-model]"), (element) => ({
      element,
      world: worlds[element.dataset.model],
      isSpace: false,
    })),
  ];
  const pointer = { x: 0, y: 0 },
    smoothPointer = { x: 0, y: 0 };
  const finePointer = window.matchMedia("(pointer: fine)");
  let time = 0,
    last = performance.now(),
    frame = 0,
    dirty = true,
    disposed = false;
  let w = window.innerWidth,
    h = window.innerHeight;
  const clockStep = 1000 / 45;
  const measure = () => {
    for (const entry of entries)
      entry.rect = entry.element.getBoundingClientRect();
    dirty = true;
  };
  const scroll = () => {
    dirty = true;
  };
  const resize = () => {
    w = window.innerWidth;
    h = window.innerHeight;
    onWindowResize(renderer);
    measure();
  };
  const move = (event) => {
    if (finePointer.matches && !isPaused()) {
      pointer.x = event.clientX / w - 0.5;
      pointer.y = event.clientY / h - 0.5;
      dirty = true;
    }
  };
  const restore = () => window.location.reload();
  const lost = (event) => {
    event.preventDefault();
    cancelAnimationFrame(frame);
    onFailure();
  };
  const visibility = () => {
    last = performance.now();
    if (document.hidden) cancelAnimationFrame(frame);
    else {
      dirty = true;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(tick);
    }
  };
  const observer = new ResizeObserver(measure);
  entries.forEach((e) => observer.observe(e.element));
  window.addEventListener("resize", resize);
  window.addEventListener("scroll", scroll, { passive: true });
  window.addEventListener("pointermove", move, { passive: true });
  window.addEventListener("iruri-motion-change", scroll);
  document.addEventListener("visibilitychange", visibility);
  canvas.addEventListener("webglcontextlost", lost);
  canvas.addEventListener("webglcontextrestored", restore);
  measure();

  function tick(now) {
    if (disposed || document.hidden) return;
    frame = requestAnimationFrame(tick);
    const introVisible = intro.getBoundingClientRect().bottom > 0;
    if (!introVisible && now - last < clockStep) return;
    const delta = Math.min((now - last) / 1000, 0.06);
    last = now;
    const paused = isPaused();
    if (paused && !dirty) return;
    if (!paused) time += delta;
    if (dirty) measure();
    const visible = entries.filter(
      (e) =>
        e.rect.bottom > 0 &&
        e.rect.top < h &&
        e.rect.width > 0 &&
        e.rect.height > 0,
    );
    if (!visible.length && !dirty) return;
    renderer.setScissorTest(false);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, true, true);
    const pointerResponse = 1 - Math.exp(-12 * delta);
    smoothPointer.x = THREE.MathUtils.lerp(
      smoothPointer.x,
      paused ? 0 : pointer.x,
      pointerResponse,
    );
    smoothPointer.y = THREE.MathUtils.lerp(
      smoothPointer.y,
      paused ? 0 : pointer.y,
      pointerResponse,
    );

    const introLight =
      window.scrollY >
      (hero.offsetTop +
        hero.offsetHeight / 2 +
        about.offsetTop +
        about.offsetHeight / 2) /
        2;
    for (const entry of visible) {
      const { rect, world, isSpace, isIntro } = entry;
      const section = isIntro
        ? introLight
          ? about
          : hero
        : entry.element.closest("section");
      const sectionRect = section.getBoundingClientRect();
      const progress = THREE.MathUtils.clamp(
        (h * 0.85 - rect.top) / (h * 0.8),
        0,
        1,
      );
      const spaceProgress =
        window.scrollY / Math.max(1, document.documentElement.scrollHeight - h);
      const rectWidth = isSpace ? w : rect.width,
        rectHeight = isSpace ? h : rect.height;
      const left = isSpace ? 0 : rect.left,
        bottom = isSpace ? 0 : h - rect.bottom;
      const clipTop = Math.max(0, rect.top),
        clipBottom = Math.min(h, rect.bottom);
      renderer.setViewport(left, bottom, rectWidth, rectHeight);
      renderer.setScissor(
        Math.max(0, rect.left),
        h - clipBottom,
        Math.min(rect.width, w - Math.max(0, rect.left)),
        clipBottom - clipTop,
      );
      renderer.setScissorTest(true);
      renderer.clearDepth();
      world.camera.aspect = rectWidth / rectHeight;
      if (isIntro) {
        const light = introLight;
        world.camera.updateProjectionMatrix();
        world.update({
          time,
          pointer: paused ? { x: 0, y: 0 } : pointer,
          scrollPercent: spaceProgress,
          progress: THREE.MathUtils.clamp(
            -sectionRect.top / sectionRect.height,
            0,
            1,
          ),
          light,
          renderer,
          paused,
        });
        renderer.clear(true, true, true);
        renderer.render(world.scene, world.camera);
        renderer.toneMappingExposure = 1.1;
        continue;
      }
      // Narrow viewports need extra distance so no detail is cropped.
      if (!isSpace) {
        const fit = Math.max(1, 0.87 / world.camera.aspect);
        if (entry.element.dataset.model === "pipeline")
          world.camera.position.set(6.8, 4.85, 8.5).multiplyScalar(fit);
        else
          world.camera.position.set(
            0,
            0,
            (entry.element.dataset.model === "graph" ? 8.7 : 8.1) * fit,
          );
      } else {
        const travel = THREE.MathUtils.clamp(
          -sectionRect.top / sectionRect.height,
          0,
          1,
        );
        world.camera.position.set(
          0.2 * travel,
          0.25 * travel,
          5.4 - 0.7 * travel,
        );
        renderer.toneMappingExposure = 1.55;
      }
      world.camera.updateProjectionMatrix();
      world.camera.lookAt(0, 0, 0);
      world.model.update(
        time,
        isSpace ? spaceProgress : paused ? 0.58 : progress,
        smoothPointer,
      );
      renderer.render(world.scene, world.camera);
      renderer.toneMappingExposure = 1.1;
    }
    renderer.setScissorTest(false);
    dirty = false;
  }
  frame = requestAnimationFrame(tick);
  return () => {
    disposed = true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    window.removeEventListener("resize", resize);
    window.removeEventListener("scroll", scroll);
    window.removeEventListener("pointermove", move);
    window.removeEventListener("iruri-motion-change", scroll);
    document.removeEventListener("visibilitychange", visibility);
    canvas.removeEventListener("webglcontextlost", lost);
    canvas.removeEventListener("webglcontextrestored", restore);
    const geometries = new Set(),
      materials = new Set(),
      textures = new Set();
    Object.values(worlds).forEach(({ scene }) =>
      scene.traverse((o) => {
        if (o.geometry) geometries.add(o.geometry);
        if (o.material)
          (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) =>
            materials.add(m),
          );
      }),
    );
    materials.forEach((m) => {
      Object.values(m).forEach((v) => {
        if (v?.isTexture) textures.add(v);
      });
      m.dispose();
    });
    geometries.forEach((g) => g.dispose());
    textures.forEach((t) => t.dispose());
    environment.dispose();
    renderer.dispose();
  };
}
