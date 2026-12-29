# Iruri Labs

A static company website for GitHub Pages: the home page and the CES 2027 page. No build step or package installation is required.

## Preview

Run from the repository root:

```sh
python3 -m http.server 4173 --bind 127.0.0.1
```

Open http://127.0.0.1:4173. Use an HTTP server; ES modules cannot run directly from a `file://` URL.

## Structure

- `index.html`: home. Introduction → about → parsing → retrieval → pipeline → services → team → closing band → footer.
- `ces/index.html`: the CES 2027 page with the products on show and the meeting booking.
- `shared.css`: colour and type tokens, buttons, header, and footer used by both pages.
- `styles.css`: home page layout. `ces.css`: the CES corner card, its small closed form, and the CES page.
- `main.js`: header hiding, the dark-to-light switch at About, the screenshot viewer, the office map, and WebGL loading.
- `ces-config.js`, `ces.js`: CES dates, booth, booking settings, and the code that applies them.
- `three/intro.js`: the Hero / About star field and wireframe core, with the dark-to-light transition.
- `three/objects.js`: the three exhibits (document layers, knowledge graph, conveyor pipeline).
- `three/scene.js`, `three/lights.js`, `three/animations.js`: shared renderer, lights, and viewport-clipped rendering driven by scroll.
- `assets/images/`: brand, team, and real product captures.
- `assets/ces/`: photographs for the CES page and card.
- `assets/illustrations/`: static fallback illustrations for the three exhibits.
- `assets/vendor/`: Three.js r160 and MapLibre GL JS 4.7.1, vendored with their licenses.
- `_backend/`: the meeting booking service for the CES page (AWS Lambda). GitHub Pages does not publish folders that start with an underscore. See `_backend/README.md`.

## Design

Dark neutral surfaces (`#080808`) with one light section (`#fafafa`), EB Garamond for headings and Inter for text, both from Google Fonts. There is no accent colour in the interface; colour comes from the photographs, the product captures, and the 3D exhibits. All tokens live at the top of `shared.css`.

Each technology section pairs a 3D exhibit with a small real product capture that floats on it and opens larger when clicked. The footer carries the registered company details.

## 3D

Three exhibits share a single WebGL canvas. Only visible exhibits render; the canvas pixel count is budgeted on large or high-density windows, repeated parts are instanced, and background tabs stop rendering. The system reduced-motion preference freezes ambient motion. Without WebGL or JavaScript, the page keeps its content, navigation, and static illustrations.

## CES booking

The home page shows a CES card in the bottom-right corner on every visit. Closing it leaves a small card with a thumbnail in the same corner, which can be closed too. Both disappear after `promo.hideFrom` in `ces-config.js`.

The booking form on `/ces/` works in one of three ways, chosen in `ces-config.js` under `booking`:

1. `embedUrl`: an outside scheduling page (Calendly, Cal.com, a Google Calendar appointment schedule) shown in the card.
2. `api`: the service in `_backend/`. The page shows only the times still open, the service books the time, and both sides get an email with a calendar invitation and a cancel link.
3. Neither: the visitor's mail app opens with the request filled in. Nothing reserves the time.

With `api`, the meeting days, hours, and host in `ces-config.js` are also deployed to the service. After changing them, run `_backend/deploy.sh`.

## Office map

The map in "Meet the team" is drawn with MapLibre GL JS from [OpenFreeMap](https://openfreemap.org/) vector tiles (`liberty` style). The library and tiles load only when the map approaches the viewport; until then, and if they fail to load, `assets/images/office-map.webp` is shown instead.

The pin position is set by `data-lat` / `data-lng` on `#office-map` in `index.html`. It marks 117 Sillim-ro and was placed by interpolating between neighbouring house numbers in OpenStreetMap, so it can be off by a building. Adjust the two attributes to move it, then re-capture the still image.

Data: [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the [ODbL](https://opendatacommons.org/licenses/odbl/1-0/), via [OpenMapTiles](https://openmaptiles.org/) and OpenFreeMap. Attribution is displayed under the map.

## Images

Content images are WebP at quality 90, sized to roughly twice their largest displayed width. Favicons and app icons stay PNG/ICO because browsers require those formats.

The product captures in `assets/images/` are real. The photographs in `assets/ces/` are AI-generated illustrations of classrooms and paperwork, not pictures of customers or of the booth. The two Pulseguard pictures there (`ces-pulseguard*.webp`) are 3D concept renders from the product proposal deck, and the page says so under them.

## Deployment

Publish the repository root with the existing GitHub Pages configuration. Merging to `main` is the deployment. `CNAME` remains unchanged. All paths are relative, so the pages also work under a project subpath.

## Content

Retrieval metrics and the auto-grading accuracy figure are carried over from the previous site; the redesign does not revalidate those measurements.
