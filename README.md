# Iruri Labs

A static, scroll-driven company website for GitHub Pages. No build step or package installation is required.

## Preview

Run from the repository root:

```sh
python3 -m http.server 4173 --bind 127.0.0.1
```

Open http://127.0.0.1:4173. Use an HTTP server; ES modules cannot run directly from a `file://` URL.

## Structure

- `index.html`: the original introduction → about → parsing → retrieval → pipeline → services → team → contact sequence.
- `styles.css`: consistent Inter typography, responsive layouts, and dark neutral surfaces with cyan/blue accents.
- `main.js`: original header hiding and intro theme threshold, reduced-motion preference, and graceful WebGL loading.
- `three/intro.js`: the original Hero / About geometry, light rig, fog, camera movement, and dark-to-white transition extracted from `96e2b91`. Hero and About HTML and scoped CSS also come from that revision.
- `three/objects.js`: procedural document layers, clustered knowledge graph, and precision conveyor assembly. The original cyan star field and wireframe core are retained for the opening and closing.
- `three/scene.js`, `three/lights.js`: shared renderer, cameras, and a generated reflection environment.
- `three/animations.js`: viewport-clipped rendering, native-scroll choreography, visibility pause, and cleanup.
- `assets/illustrations/`: original SVG fallback illustrations for the exhibits, the Seoul map, and the star field.
- `assets/images/`: brand, team, and real product imagery. The service cards and the "In practice" row under each technology exhibit use the original product captures as they are.
- `assets/vendor/`: Three.js r160, vendored with its MIT license for reliable static hosting.

Three technical exhibits share a single WebGL canvas. Only visible exhibits render; pixel density is capped, technical exhibit rendering is limited to 45 fps (the original intro follows the display refresh rate), and background tabs stop rendering. The system reduced-motion preference freezes ambient motion. Pointer movement controls pronounced model rotation with frame-rate-independent damping. Without WebGL or JavaScript, the page retains its content, navigation links, and static illustrations.

Inter loads from Google Fonts, with a system sans-serif fallback. Hero and About retain the original copy, typography, section heights, badges, and layout. The star field stays fixed behind both sections as it transitions to white. Existing brand and team imagery is reused without recompression or color filters; the 640×427 team photograph is displayed at no more than 320 CSS pixels, and the original 1000×667 collaboration photograph is restored. All paths are relative so the page also works under a GitHub Pages project subpath.

## Deployment

Publish the repository root with the existing GitHub Pages configuration. `CNAME` remains unchanged. There is no separate build artifact.

## Content

Retrieval metrics and the auto-grading accuracy figure are carried over from the previous site; this visual redesign does not revalidate those measurements.

## Seoul map

`assets/illustrations/seoul.svg` is a local vector illustration of central Seoul using real river, bridge, road, and building geometry. It does not request map tiles at runtime. The Seoul marker denotes the city center, not an office address.

Data: [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the [ODbL](https://opendatacommons.org/licenses/odbl/1-0/), via [OpenMapTiles](https://openmaptiles.org/) and [OpenFreeMap](https://openfreemap.org/). Attribution is displayed under the map. Initial tile snapshot: `20260913_164504_pt`.

To regenerate the illustration (optional authoring tools, not site dependencies):

```sh
uv run --with mapbox-vector-tile scripts/build-seoul-map.py
npx --yes svgo@4.0.0 --multipass -i assets/illustrations/seoul.svg -o assets/illustrations/seoul.svg
```
