# Architecture · 架构说明

Organ Lab is a single-page Vite + three.js app. Everything is generated at build time (Node) or
runtime (browser) from code in `src/organ-lab/`.

```
index.html
  └─ main.js ───────────────────────────────────────────────────────────────┐
       ├─ organs/index.js ─→ organs/<id>.js × 18   (SDF / swept-tube definitions)
       │      └─ lib/organKit.js ─→ heart/heartSdf.js, heart/heartGeometry.js
       ├─ lib/prebaked.js ─→ public/organ-lab/prebaked/{index.json,organs.bin}
       │      └─ fallback: lib/organWorkerPool.js ─→ worker/organWorker.js
       │      └─ fallback: meta.build() on the main thread
       ├─ portrait.js     camera presets (hero / close) + fitPortraitPose()
       ├─ effects.js      LoadFX — warm aura, flow / beat / supply / smoke / scanSweep
       ├─ overlay.js      AnchorLayer — anchor dots + Chinese leader-line labels
       ├─ lib/organMaterial.js  shader patch: wet/dry roughness, micro-grain bump, grazing-angle scatter
       ├─ lib/studioEnv.js      procedural studio PMREM (specular reflection only)
       ├─ post/taaPass.js    TAA (jitter + reprojection + variance clip) + screen-space contact shadows
       ├─ post/composer.js   TAA → N8AO → Bloom → ACES Filmic tone mapping → grade / vignette / grain
       └─ config/palette.js
```

## 1. Modeling pipeline (`organKit.js` + `heart/`)

| Primitive | Purpose |
|---|---|
| `sdfMesh(group, sdf, min, max, step, color, opts)` | Evaluates an SDF on a grid, meshes it with **marching tetrahedra** (`marchTetrahedra`), computes gradient normals and vertex-colors it (`paint`, optional SDF ambient-occlusion term). |
| `addSweep(group, {pts, radii, radial, segT, bump, sdf, cutStart/cutEnd, …})` | Variable-radius tube along a Catmull-Rom curve (`sweepTube`); optional projection onto an SDF surface (`projectPoint`) and flat cut ends with wall ring + dark lumen (`addCap`). |
| `addSphere / addTorus / addCyl` | Simple painted primitives (nodules, valves, ribs, lens…). |
| `smin / smax / sdEllipsoid / sdRoundCone / sdSphere / fbm` | SDF algebra (smooth union/intersection, primitives, value-noise fBm). |
| `mergeByMaterial(root)` | Merges leaf meshes by material into a few draw calls (called for on-the-fly builds only). |

A surface triangle count is approximately `6 × area / step²` — step size is the main quality /
performance lever. Each organ module exports `{ id, name, en, detail, anchors, build() }`.

**Style A** ("matte soft-vinyl toy anatomy"): `clayMat(kind)` with kinds `tissue / vessel / fat /
bone / gloss / sclera` (all `MeshPhysicalMaterial`, `vertexColors: true`), `solidMat(hex, kind, opts)` for
untextured pieces, `paint(geo, color, {occ, fn})` for gradient + noise + cavity darkening.
`enhanceOrganicMat()` (`lib/organMaterial.js`) patches the material shader (no textures, no UVs):
object-space noise drives wet/dry roughness (and clearcoat roughness) patches, an fBm height field
perturbs the normal through screen-space derivatives, and a warm fresnel term adds grazing-angle
translucency. `lib/studioEnv.js` renders a warm studio PMREM that feeds specular IBL only (the
diffuse IBL term is skipped so the flat-light palette stays unchanged). Everything is a pure
function of vertex position — deterministic under `seek(t)`.
The only texture in the project is the eye's procedural iris (`CanvasTexture`), which is why the
eye is built at runtime instead of pre-baked.

## 2. Geometry loading & prebake

`scripts/prebake_organs.mjs` builds the 17 texture-free organs in Node, merges them **while
keeping indices** and writes one binary:

```
public/organ-lab/prebaked/
  index.json    manifest: per organ → buildMs, tris, root transform, meshes[
                  name, cast, receive, material descriptor (clay kind or full PBR params),
                  vcount, icount, indexType (u16|u32),
                  byte offsets for pos / nor / col / idx, bbox, sphere ]
  organs.bin    concatenated buffers (~30.9 MB):
                  positions  Float32 ×3
                  normals    Int8 ×3  (normalized attribute)
                  colors     Uint8 ×3 (normalized attribute)
                  indices    Uint16 or Uint32
```

`lib/prebaked.js` fetches the manifest + binary once (URL resolved against `document.baseURI`, so it
works in dev at `/` and on GitHub Pages at `/<repo>/`) and creates `BufferGeometry` objects as
zero-copy typed-array views over the `ArrayBuffer`. Bounding boxes / spheres come from the manifest.

Fallback chain in `main.js → ensureOrganAsync(id)`:

1. `prebaked.get(id)` (fast path)
2. `pool.build(id)` — a Web Worker (`worker/organWorker.js`) runs `meta.build()` +
   `mergeByMaterial()` off the main thread and transfers typed arrays back (`lib/geometryIO.js`)
3. synchronous `meta.build()` on the main thread

The manifest is git-ignored; **run `npm run prebake` after editing any organ** (CI does this before
building the Pages site).

## 3. Camera & views (`main.js`, `portrait.js`)

- Classic landscape views (`VIEW_DEFS`): `fitView(box, dir, margin)` fits the projected bounding
  box into the frame for the current aspect ratio.
- Portrait presets (`PORTRAIT_PRESET` + per-organ `PORTRAIT_ORGAN` overrides):
  `hero` = fill 0.60–0.64, center `cy = 0.415`, bottom ≤ 0.775 (subtitle safe zone y ≥ 1490 px at
  1920), `close` = fill 0.80, `cy = 0.44`. `fitPortraitPose()` runs 7 projection iterations that
  simultaneously solve camera distance and lateral/vertical pan so the projected bounding box hits
  the target fill and centre. When `portrait=1` the page is letterboxed into a 9:16 stage.
- Camera moves: `setShot({type, dur, loop, amplitude, amount, t0})` — `pushIn` zooms 5.5 %,
  `orbit` swings azimuth ± `amplitude`° (default 14°), `tiltUp` swings elevation ± 9°. Each frame
  the pose is re-solved for the current direction (so pan stays correct in portrait).

## 4. Load / risk expression layer (`effects.js`)

`LoadFX` is attached to the current organ's group:

- **Aura**: additive `Sprite` with a radial glow texture + warm `PointLight`; opacity/intensity
  scale with `load` and a slow sine pulse.
- **Mechanism effects** (`trigger(name, opts)`):
  - `flow` (carotid): golden pulses travelling along two Catmull-Rom curves (CCA→sinus→ICA and ECA).
  - `beat` (heart): drives `beatWave(t, bpm)` — bpm `62 → 114` and larger scale amplitude as load rises
    (handled in `animateModels`, `fx.mech.beat.strength`).
  - `supply` (brain): 6 curves snapped onto cortical surface vertices, pulses travel along them.
  - `smoke` (lungs): 4 bronchial-tree paths from trachea to each lobe; smoke puffs get denser with load.
  - `scanSweep` (any organ): two additive torus rings sweeping vertically across the organ.
- Particles are `Points` + a small `ShaderMaterial` (soft circular falloff in the fragment shader,
  world-size perspective scaling via a `uScale` uniform).
- Everything is a **pure function of `t` and `load`** — no random numbers, index-based phases.

`setLoad(v)` sets the load (0..1) and activates the organ's mechanism automatically when `v > 0`.

## 5. Anchors & labels (`main.js`, `overlay.js`)

Each organ defines `anchors: [{ id, name, p:[x,y,z], n?:[x,y,z], side? }]` in **organ-local**
coordinates. On first display `snapAnchors()` finds the nearest mesh vertex to `p` among vertices
whose normal satisfies `n·nd > 0.35` (default `nd = +Z`, front-facing; use `n:[0,0,-1]` for back
anchors or `[0,1,0]` for top-facing ones; falls back to unfiltered nearest vertex). The snapped
vertex is the anchor's local position.

Every frame `projectAnchors()` transforms anchors by the organ group's current `matrixWorld`
(including idle breathing) and projects to stage pixels; `computeAnchorVisibility()` ray-casts from
the camera to the anchor and marks it occluded if any organ mesh is hit more than 0.045 units in
front (recomputed when the camera moves, throttled to 120 ms; `getAnchors()` forces a refresh).

`AnchorLayer` renders optional dots and cream rounded chips + SVG polylines, laid out in two
columns (left/right of the anchor's projected x, or `side`), de-overlapped vertically and clamped
to the subtitle-safe area.

## 6. Deterministic timeline

- Live mode: `t += dt` each frame; idle breathing/heartbeat, FX, optional shot and auto-rotate run
  from `t`.
- `seek(t)`: sets `t`, disables `OrbitControls`, applies transforms + FX + camera pose, renders one
  frame and notifies `onFrame` subscribers. The RAF loop keeps rendering the same frozen `t`, so
  Playwright screenshots are byte-identical between runs. `play()` resumes the clock; `pause()`
  freezes at the current `t`.
- `onFrame(cb)` → `cb(t, state)` after every render; returns an unsubscribe function.

## 7. Background, quality

- The WebGL canvas is always transparent (`alpha: true`, `premultipliedAlpha: true`, `scene.background = null`);
  the backdrop lives on the CSS layer behind the canvas. Tone mapping / bloom therefore never tint or
  wash out the backdrop, and alpha is preserved through the whole post stack.
- `?bg=fef7e4` → flat `#fef7e4` (output pixels are exactly 254,247,228).
- `?bg=transparent` → page background transparent, RGBA PNG.
- default → CSS radial cream backdrop (`#fffdf8 → #fbf2e2 → #f1dfc6`) + soft ground blob + shadow plane.
- Rendering pipeline: jittered scene render (HDR HalfFloat + depth) → TAA resolve
  (`taaPass.js`: depth reprojection, 3×3 variance clipping, wider blend under fast camera motion;
  `seek(t)` / deterministic export accumulates 8 (high) / 4 (balanced) / 2 (low) fixed Halton
  sub-pixel samples and reproduces byte-identical frames) → contact-shadow pass (10-step depth ray
  march along the key light with warm tint) → N8AO → 6-level mipmap bloom → ACES Filmic tone mapping
  → subtle hue/saturation + contrast grade → vignette → soft-light film grain (disabled during
  deterministic exports) → sRGB output. The shadow map is refreshed once per frame
  (`renderer.shadowMap.autoUpdate = false`).
- Materials: `lib/organMaterial.js` generates a tileable 256² tangent-space normal map and a 256²
  roughness map per tissue kind (`DataTexture`, zero external assets), bound to `normalMap` /
  `roughnessMap` on every `MeshPhysicalMaterial` (heart materials, eye iris and prebaked / worker
  rebuilt meshes included). `ensureGroupUVs()` fills planar object-space UVs wherever prebaked /
  worker payloads omit them. `lib/studioEnv.js` builds a HalfFloat HDR studio equirect (HDR softboxes
  → PMREM); only its specular IBL is used, with `ior`, `specularIntensity` and `envMapIntensity`
  tuned per tissue kind. `?exposure=` and `?envi=` remain available for tuning.
- Quality tiers: `?quality=high|balanced|low` (or `setQuality(...)`). Default is auto-detected from
  `WEBGL_debug_renderer_info`: software rasterizer → `low`; Intel / mobile integrated GPU →
  `balanced`; discrete GPU / Apple Silicon → `high`.
  - `high`: full-res N8AO (16 AO samples, 8 denoise samples, 2 iterations), contact shadows,
    8-sample deterministic TAA, 2048² shadow map, pixel ratio ≤ 2.
  - `balanced`: half-res N8AO (8 AO samples, 4 denoise samples, 1 iteration), contact shadows,
    4-sample deterministic TAA, 1024² shadow map, pixel ratio ≤ 1.5; if interactive playback stays above ~20 ms/frame for two consecutive 36-frame
    windows, `renderScale` steps down by 0.85 (floor 0.5×) and `post.setSize` reallocates. NB: `post.setSize(w, h)` must
    only delegate to `composer.setSize` — `EffectComposer` already calls `pass.setSize` with the
    drawing-buffer size (CSS × pixel ratio). Calling `ao.setSize(cssW, cssH)` afterwards overrides
    N8AO's internal targets with CSS pixels and produces shifted/blurred grey ghosting whenever pixel
    ratio ≠ 1.
  - `low`: N8AO and contact shadows disabled, 2-sample TAA, 512² shadow map, grain off, pixel ratio 1.
  `?dpr=` pins the pixel-ratio cap and disables adaptive scaling.

## 8. HRA map & export tooling

`public/organ-lab/hra-map.json` maps 14 health-education topics to organ(s), default views,
anchor lists, default effects and example URLs. `scripts/export_plates.py` drives Playwright
through `?ui=0&portrait=1` URLs, calls `seek(t)` and captures 1080×1920 (or 2160×3840 via
`deviceScaleFactor`) plates, transparent PNGs or `--seq` frame sequences.