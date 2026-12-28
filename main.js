const header = document.querySelector(".original-nav");
const intro = document.querySelector(".intro-sequence");
const hero = document.querySelector("#hero");
const about = document.querySelector("#about");
const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
let paused = motionPreference.matches;

function updateMotion() {
  document.body.classList.toggle("motion-paused", paused);
  window.dispatchEvent(new Event("iruri-motion-change"));
}
motionPreference.addEventListener("change", (event) => {
  paused = event.matches;
  updateMotion();
});
updateMotion();

let scrollFrame = 0;
function updateNavigation() {
  // Original header visibility and nearest-section transition threshold.
  header.classList.toggle("hidden", window.scrollY > 50);
  intro.classList.toggle(
    "light-mode",
    window.scrollY >
      (hero.offsetTop +
        hero.offsetHeight / 2 +
        about.offsetTop +
        about.offsetHeight / 2) /
        2,
  );
  scrollFrame = 0;
}
window.addEventListener(
  "scroll",
  () => {
    if (!scrollFrame) scrollFrame = requestAnimationFrame(updateNavigation);
  },
  { passive: true },
);
window.addEventListener("resize", updateNavigation);
updateNavigation();
document.querySelector("#copyright-year").textContent =
  new Date().getFullYear();

function fallback(error) {
  document.body.classList.remove("webgl-ready");
  document.body.classList.add("webgl-unavailable");
  document.querySelector("#webgl").hidden = true;
  if (error)
    console.warn(
      "3D exhibition unavailable; using the illustrated version.",
      error,
    );
}

// Navigation and content remain usable even if the WebGL module fails to load.
Promise.all([import("./three/scene.js"), import("./three/animations.js")])
  .then(([{ initScene }, { animate }]) => {
    const scene = initScene();
    const dispose = animate(scene, {
      isPaused: () => paused,
      onFailure: () => fallback(),
    });
    document.body.classList.add("webgl-ready");
    window.addEventListener(
      "pagehide",
      (event) => {
        if (!event.persisted) dispose();
      },
      { once: true },
    );
  })
  .catch(fallback);
