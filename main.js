const header = document.querySelector(".original-nav");
const intro = document.querySelector(".intro-sequence");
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
  header.classList.toggle("hidden", window.scrollY > 50);
  // The opening turns to paper as soon as About reaches the middle of the window,
  // so the page is already light when its text arrives. three/animations.js reads
  // this class to switch the 3D scene at the same moment.
  intro.classList.toggle(
    "light-mode",
    window.scrollY > about.offsetTop - window.innerHeight / 2,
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

// Product captures pinned to the exhibits open at full size.
const viewer = document.querySelector("#shot-view");
if (viewer?.showModal) {
  const image = viewer.querySelector("img");
  document.querySelectorAll(".exhibit-shot").forEach((shot) =>
    shot.addEventListener("click", () => {
      image.src = shot.dataset.full;
      image.alt = shot.querySelector("img").alt;
      viewer.showModal();
    }),
  );
  // The picture fills the dialog, so any click on the dialog itself is the backdrop.
  viewer.addEventListener("click", (event) => {
    if (event.target !== image) viewer.close();
  });
}

// The office map starts as a still picture and becomes a live street map
// (MapLibre + OpenFreeMap) once it is about to scroll into view.
const mapElement = document.querySelector("#office-map");
function loadMap() {
  const center = [Number(mapElement.dataset.lng), Number(mapElement.dataset.lat)];
  const style = document.createElement("link");
  style.rel = "stylesheet";
  style.href = "assets/vendor/maplibre-gl.css";
  document.head.append(style);
  const script = document.createElement("script");
  script.src = "assets/vendor/maplibre-gl.js";
  script.onload = () => {
    const container = document.createElement("div");
    mapElement.prepend(container);
    const map = new window.maplibregl.Map({
      container,
      style: "https://tiles.openfreemap.org/styles/liberty",
      center,
      zoom: Number(mapElement.dataset.zoom),
      attributionControl: false, // credited in the line under the map
      cooperativeGestures: true, // the page keeps scrolling over the map
    });
    map.addControl(
      new window.maplibregl.NavigationControl({ showCompass: false }),
      "top-right",
    );
    const pin = document.createElement("div");
    pin.innerHTML =
      '<svg class="office-pin" viewBox="0 0 28 36" aria-hidden="true"><path fill="currentColor" d="M14 0C6.3 0 0 6.2 0 13.9 0 24.3 14 36 14 36s14-11.7 14-22.1C28 6.2 21.7 0 14 0z"/><circle cx="14" cy="14" r="5" fill="#fff"/></svg>';
    new window.maplibregl.Marker({ element: pin, anchor: "bottom" })
      .setLngLat(center)
      .addTo(map);
    map.once("idle", () => mapElement.classList.add("is-live"));
    // Without tiles (offline, blocked) the still picture simply stays.
    map.on("error", () => {
      if (!map.loaded()) mapElement.classList.remove("is-live");
    });
  };
  document.head.append(script);
}
if (mapElement && "IntersectionObserver" in window) {
  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      loadMap();
    },
    { rootMargin: "600px 0px" },
  );
  observer.observe(mapElement);
}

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
