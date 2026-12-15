# Three.js effects on the existing MapLibre field map

The dashboard has one existing `FieldHouseMap` renderer. The two separate standalone/experimental viewer tabs have been removed. Its **Hiệu ứng Three.js** effects are on by default when the map opens and attach an effect layer to the same map, camera and WebGL canvas; the button turns them off and on again, and a load or render failure restores the native blocks. They do not replace map navigation or business functionality.

The roster map (`app/roster/RosterMapPane.tsx`) reuses `attachFieldEffects` and the shared design in `app/gis/utils/threeAppearance.ts` (natural 1–5 floor heights, tiled or flat roofs, wall colours), so households appear as the same windowed, roofed blocks; the footprint outline colour shows how reliable each household position is.

## Retained modules

| Module                  | Purpose                                                                                                            |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `field-effects.js`      | Attach/remove effects on an existing MapLibre map; bounded worker admission and lifecycle                          |
| `maplibre-transform.js` | Convert local east/up/south coordinates to MapLibre normalized Mercator                                            |
| `geo.js`                | Explicit EPSG:4326/3857 conversion and anchored coordinate helpers                                                 |
| `geometry.worker.js`    | Worker parsing, sector grouping, acknowledged transferable geometry packets                                        |
| `geometry.js`           | Earcut roofs/courtyards, direct wall streams, exact rectangular templates and gable roofs                          |
| `appearance.js`         | Appearance parsing and deterministic fallbacks for features without material fields                                |
| `buildings.js`          | Batched/instanced geometry, procedural windows, colors, base darkening, haze and GPU display-state synchronization |

MapLibre continues to load the original offline raster sources. There is no separate Three.js tile loader, canvas, OrbitControls or standalone viewer. `maplibre-gl-three` is not installed: MapLibre 5's native custom layer avoids a major-version upgrade.

## Data

`src/main/webapp/content/data/badiem-houses.geojson` is the single shared dataset for MapLibre and Three.js: 79,109 features with unchanged IDs/footprints. Explicit `height`, `levels`, `floorHeight`, `wallColor`, `roofColor`, `roofShape` and `appearanceSeed` were merged from the former visual copy **by buildingId**, including 238 gabled features. No feature lists were concatenated. The visual copy, its generator and the secondary HTTP fetch were removed. Both render paths read the same materialized heights; toggling effects no longer changes their source.

The unified file retains `synthetic:true`, the pre-merge source SHA-256, derivation version and `unified:true` in `visualizationProvenance`; feature-level `visualizationSource`, `heightSource` and `estimated` retain provenance. These are explicit visualization inputs, not surveyed facts or verified satellite classifications. No demographics or security statuses are fabricated. The one-time migration verified every ID and footprint, and backed up the previous source under ignored `target/building-data-migration/badiem-houses.before-merge.geojson` (not an application asset). The unified file is about 45.7 MiB. Full JSON parsing and worker structured cloning can still cause load-time pauses, but no second coordinate collection is downloaded or retained for effects.

**Measured heights.** Building heights now come from Google Open Buildings 2.5D Temporal 2023 (CC BY 4.0), written into `badiem-houses.geojson` by `node scripts/enrich-badiem-houses.mjs --plan|--write` (download cache `target/open-buildings/`). Properties: `heightSource` (`'google-2.5d-2023'` | `'synthetic-visual-v1'` | `'manual'`), `heightConfidence` 0–1, `floorHeight` 3.5, `levels = round(height/3.5)` clamped to 1–20. Per-cell report: `docs/ban-do-3d-du-lieu-chieu-cao.md`.

- Merge rule (`mergeSavedHouse`): DB records that are still estimated and not manual take `height`/`levels`/`floorHeight`/`heightSource`/`heightConfidence` from the base file (only when the base height is finite). Records set by a person (`estimated: false`, `heightSource` or `appearanceSource` `'manual'`) keep their saved values, and take `heightSource`/`heightConfidence`/`levels` only from the saved record (missing ones are dropped; `levels` falls back to `floors`).
- `enrichForThree` keeps measured heights (google/manual) and only synthesises heights for synthetic records.
- "Xác nhận số tầng" saves `heightSource: 'manual'`, `estimated: false`, `levels = floors = N`, `height = N × 3.5`, `floorHeight = 3.5`.
- Roof colour from satellite imagery is intentionally off (licence unknown).

## Preservation of existing functions

- `houses` state comes from the shared GeoJSON merged with saved API records. Saved geometry, heights, household links and permissions take precedence; base material fields absent from API DTOs are retained during initial loading and save/auto-link responses.
- Moving, drawing, linking and permission checks retain their existing behavior, with the 20-floor cap on new saves. Height/estimated fields use the shared record. Inherited visual-only fields are stripped from save/auto-link DTOs; explicitly edited manual materials are retained. No database migration is required. Merely enabling effects does not invoke persistence endpoints.
- Native `houses-3d` stays installed and queryable. Its opacity becomes zero only after effects are ready; disabling effects or a load/render failure restores native opacity 0.88.
- GPU display state mirrors occupancy/status filters, household colors and gold selection highlights. Geometry is not rebuilt for selection/filter changes.
- The effect layer is placed before household/point layers. Point representation and the buildings checkbox disable effects appropriately. Existing screenshot capture keeps using the same canvas.

## Editing selected buildings

Users with coordinate-edit permission and territory access can open **Sửa thuộc tính khối nhà** in the selected-building panel. They can change name, floors, height, wall/roof colors, flat/gable roof and the estimated-height checkbox. Geometry, ID and household links are retained. Input is limited to integral 1–20 floors and height 0.5–70 m; changing floors suggests 3.5 m per floor, while height can be adjusted independently within the cap. The same cap applies when drawing a new building and is enforced by the API (including alternate `levels` input).

Edits use the existing permission/territory-checked PUT endpoint and `gis_field_building.feature_json` storage; no schema migration is needed. Manual appearance is marked `appearanceSource:'manual'` so material fields survive persistence, linking and movement. Inherited synthetic material metadata is still not implicitly persisted. Native MapLibre uses wall color for its single extrusion color; Three.js keeps separate wall/roof colors except when selection or household status overrides the display. Gable geometry remains restricted to rectangular footprints; unsupported footprints retain flat roofs. Estimated height is never silently relabeled as surveyed.

## Coordinates, rendering and disposal

Projection subtracts the anchor in double precision and uploads sector-local Float32 vertices. East is +X, north is −Z and Y is up. Horizontal normalization uses EPSG:3857's circumference and anchor cosine; elevation uses MapLibre's altitude scale separately to avoid radius-dependent alignment drift.

Workers batch irregular footprints by sector and instance only exact rectangles. Courtyards are preserved. Gables are restricted to exact rectangular footprints; irregular/unsupported roofs stay flat. Procedural windows are derivative-filtered and fade at distance. Base darkening and haze are decorative approximations, not real AO or cast shadows. Shader haze uses an approximate local eye because the shared camera transform is folded into the projection.

The shared renderer uses `autoClear:false` and resets GL state before/after rendering. Disposal terminates the worker, clears queued packets and GPU lookups, disposes geometries/materials/metadata/appearance/display textures and removes only the custom layer. It **never** loses the host MapLibre context or removes the host map. Host-map removal and repeated disposal are safe.

## Validation

```sh
npx vitest run src/main/webapp/app/gis/components/FieldHouseMap.spec.tsx src/main/webapp/app/gis/three
npx tsc --noEmit
```

Tests cover coordinates/elevation alignment, polygon winding/courtyards, deterministic appearance, GPU display state and disposal, existing field-map controls, native fallback, selection synchronization and synthetic-free household-link payloads. The isolated browser fixture under ignored `target/` exercises the actual field-map component with real GeoJSON/offline tiles and fixture-only API responses: one shared canvas, native picking at opacity zero, selected-building panel, drawing controls, effect removal and native restoration.

**60 FPS is not established.** Profile the complete scene on target hardware. Worker packets reduce interaction-thread work but cannot preempt individual uploads, shader compilation or garbage collection. No terrain, online DEM, globe, external GLTF or remote 3D Tiles is added.

## Selection, hover and status colours

- The display texture holds one RGBA texel per building: packed colour (`-1` keeps the appearance), visible, status tint, highlight level.
- `setDisplayState(states)` rewrites every texel and is only for filter, status and data changes. `setHighlights([{ id, level }])` touches just the texels involved (level `1` selected, `0.5` hover), so selecting or hovering a building never rebuilds the 79k-entry list.
- With `tint: true` the status colour fills the roof and only tints the walls, so an occupied building still reads as a house.
- `uCamera` is derived each frame from the inverse projection (the shared camera has no world matrix); haze uses it instead of `cameraPosition`.
- Shader check without the backend: `target/shader-smoke/entry.js` (git-ignored, synthetic data) bundles with `npx rolldown entry.js --file bundle.js --format iife` and runs in headless Chrome; it reports shader errors and draws five fake buildings.
- Ground shadows are a planar pass, not a shadow map: `shadowMaterial` reuses the building geometry, collapses walls, shears roofs onto the ground along the facade sun direction (length capped at 12 m of height) and multiplies the ground colour. It draws before the buildings (`renderOrder -1`) and follows the same visibility texel. Set `shadowRoot.visible = false` to switch it off.

## Outlines and dimmed buildings

- Wall corners and the roof line get a drawn outline in the fragment shader. Extruded meshes carry `aEdge` (two floats per
  vertex, written by `appendExtrusion`); instanced boxes derive the same values from the instance scale, so they cost no
  extra memory. A packet without `edges` is filled with "no outline" in `BuildingLayer.add`.
- `setDisplayState` accepts `dim: true`: the building stays visible as a low grey block (display texel `y = 0.5`). Use it for
  filters that should keep the street layout readable; `visible: false` still removes the building.
- `setDisplayState` also accepts `stack: [alert, warning, business, normal, unverified]` (household counts). The walls of
  that building become a stacked bar of those shares, most severe on top. It is a proportion, never a floor position.
- The selected building (highlight level 1) is drawn a second time through `ghostMaterial` with `GreaterDepth`, so it stays
  visible behind taller neighbours. `featureMeshes` limits that pass to the one or two meshes that hold the building.

**Per-hamlet files (Việc 2).** The field map no longer downloads `badiem-houses.geojson`; it stays the script source. `node scripts/split-badiem-houses.mjs --boundaries target/hamlet-boundaries.json --write` splits it into `content/data/houses/{hamletCode}.json` plus `index.json` (bbox, count, sha256). `utils/hamletHouseLoader.ts` loads own hamlets first and the rest by viewport (zoom ≥ 15); the Three.js layer rebuilds after a 600 ms debounce when hamlets arrive. Rerun the split whenever the source file or the DB hamlet boundaries change.

## Road-facing facades (Việc 3)

- `attachFieldEffects(map, { ..., roads })` takes the road lines from `loadRoads()` (GeoJSON, lng/lat). `facade.js` flattens them to segments; the worker projects them with the footprint anchor and builds a 20 m grid (`buildRoadIndex`; numeric cell keys and a reusable visited-stamp array, no per-query allocation). Without roads (roster map, or roads not loaded yet) nothing changes. The field map waits up to 1500 ms (or until `loadRoads` settles) before its first build; roads arriving later trigger one rebuild (same 600 ms debounced path).
- `facadeEdgeIndex(ring, roadIndex, { minEdge = 2, maxDistance = 15 })`: outer-ring edge ≥ 2 m whose midpoint is ≤ 15 m from a road lying in front of it — the nearest road point must be within 60° of the wall's outward normal, so roads behind or alongside the building never pick a wall; nearest wins, ties go to the longer edge; `-1` otherwise. One facade wall per footprint part (each MultiPolygon part is judged separately). Courtyards are never facades; malformed rings return `-1`.
- **Encoding, no new attribute.** Extruded walls: `aEdge.y = distance below the wall top + level × FACADE_FLAG` (`FACADE_FLAG = 4096`, heights are < 1000 m): level 2 = the facade wall (exactly one wall), level 1 = the other walls of that building, 0 = no facade. Roofs keep `-1`. The vertex shader decodes `vFacade = floor(aEdge.y / FACADE_FLAG)` and subtracts it before outlines/stack bands use `vEdge`. Instanced rectangles: the worker turns the box so the facade is its local +Z face (width = facade length) and stores `feature + 0.25` in the feature float; `int(aFeature + 0.5)` still yields the feature, the shader reads `fract(aFeature) > 0.125`, and JS lookups use `Math.round`. Vertex-buffer bytes are identical with or without facades.
- Shader: facade wall = roller-shutter ground floor (0.12 m slats in a framed bay) and wider windows with a 1 m balcony railing above; other walls of a facade building = sparse narrow windows; buildings without a facade are drawn as before. Slats/bars fade with pixel footprint like the windows.
- `effects.getFacadeEdges()` → `{ buildingId, a: [lng, lat], b: [lng, lat], height }[]`: one facade wall per footprint part, but `getFacadeEdges` returns one per building (the part nearest a road). `height` is the wall height: the eave height (height − gable rise) for a gabled part, so overlays never rise into the roof. `buildingId` is the layer id the worker assigns, `feature.id ?? properties.buildingId ?? index` (same id used by `setDisplayState`/`setHighlights`). Returns `[]` before the build is done, without roads, and after `dispose()`. `a → b` is ordered so the outward side (the road) is on the **right** on a north-up map. Sent once in the worker's `done` message as a transferable `Float64Array`.

## Facade photos (Việc 3, Task 5)

- `facadePhotos.js`: `createFacadePhotoLayer(scene, { maxActive = 30, loadTexture, offsetMeters = 0.05 })` → `{ group, setPhotos, update(cameraLocal), dispose }`. Each photo is a `Mesh(PlaneGeometry)` with a small GLSL3 `ShaderMaterial` sampling the photo, standing on the facade edge, 5 cm out along the outward normal (`(-dz, dx)` for a local edge a → b), from the ground to the wall height, with a negative polygon offset against the wall. Only the 30 photos nearest the camera hold a texture (never more); a photo that leaves the top 30 disposes texture, geometry and material and aborts its pending load (`loadTexture(url, signal)`). The decoded images of the last 10 released photos stay in an LRU cache (closed on eviction or dispose), so panning back does not refetch. Without a list change, `update` re-ranks only after the eye moved ≥ 2 m and ≥ 150 ms passed. Failed loads are retried only for `setPhotos(list, { retryFailed: true })`, which the field map sends for a new list from the server (not for filter or house changes).
- `loadPhotoTexture(url)`: same-origin `fetch` with the session cookie → `createImageBitmap(flipY)` → `THREE.Texture`; the bitmap is closed when the texture is disposed.
- `effects.setFacadePhotos([{ buildingId (layer id), url, variant?, footprint?, height? }])`: one photo per building (`rectified` before `thumb`). The edge is the worker facade edge (`getFacadeEdges`); without one, the long bounding-box side nearest a road within 30 m (`fallbackFacadeEdge`, needs `footprint` and roads), else the photo is skipped; a fallback on a `roofShape: 'gable'` building stops at the eaves. Hidden or dimmed buildings show no photo.
- `FieldHouseMap` loads `buildingPhotoService.facadePhotos()` when the map is ready, maps the API `buildingId` (= `properties.buildingId`) to the layer id `house.id ?? properties.buildingId` using the Three.js copy of the house (enriched height/roof), keeps only buildings in the Three.js scope, and refreshes on the strip's `onPhotosChanged` (newest request wins; the changed building's urls get `&v=<time>` so a re-rectified photo reloads).
- Cost (headless Chrome/SwiftShader harness, 40 synthetic buildings): 0 photos = 1 geometry / 3 textures / 2 draw calls; 30 photos = 31 / 33 / 32; back to 1 / 3 / 2 after `setPhotos([])`.
