# Adding an organ · 新增器官指南

A new organ is a single ES module in `src/organ-lab/organs/` plus one line in `organs/index.js`.
Follow the steps below to keep the visual style, anatomy anchors, loading and documentation
consistent with the existing 18 organs.

## 0. Pick scope & references

- Choose an organ not yet present (pancreas, spleen, vascular tree, larynx, pituitary …) or improve
  an existing one.
- Collect public-domain references: *Gray's Anatomy* (1918) plates on Wikimedia Commons, standard
  anatomy atlases, sketches. Save links in the issue / PR description.
- Budget: ≤ ~250 k unique triangles, build time ≤ ~2 s in Node (SDF voxel size 0.02–0.04 is typical).

## 1. Write a modeling brief

Copy [`MODELING_BRIEF_TEMPLATE.md`](MODELING_BRIEF_TEMPLATE.md) into your PR description or issue and
fill in: shape breakdown (SDF primitives with coordinates & radii), swept tubes (control points,
radii, cut ends), colour palette (hex), surface details, anchors, acceptance checklist. A concrete
numeric brief is what keeps procedural models consistent and reviewable.

## 2. Implement `src/organ-lab/organs/<id>.js`

```js
import * as THREE from 'three';
import { smin, smax, sdEllipsoid, sdRoundCone, sdfMesh, addSweep, addCap, addTorus, addSphere, sstep, fbm } from '../lib/organKit.js';

const COL = { wall: '#f28e7a', … };

export default {
  id: 'pancreas',
  name: '胰腺',
  en: 'PANCREAS',
  detail: '一句话结构描述（显示在标题下）',
  anchors: [
    { id: 'head', name: '胰头', p: [-0.9, -0.2, 0.1] },
    { id: 'body', name: '胰体', p: [0.0, 0.1, 0.15] },
    { id: 'tail', name: '胰尾', p: [1.0, 0.25, 0.1] },
  ],
  build() {
    const g = new THREE.Group();
    // 1) SDF masses
    sdfMesh(g, pancreasSdf, [-1.3, -0.8, -0.4], [1.3, 0.6, 0.5], 0.030, COL.wall, { name: 'pancreas', occAmt: [0.3, 0.2], fn: colorFn });
    // 2) swept ducts / vessels with cut ends
    addSweep(g, { pts: […], radii: […], color: COL.duct, radial: 18, segT: 64, cutEnd: true, capOpts: { rim: '#fbd9c4', lumen: '#8a4a44' }, name: 'main-duct' });
    return g;
  },
};
```

Tips (distilled from building the 18 existing organs):

- **Registration**: add the import + entry in `src/organ-lab/organs/index.js` (keep head-to-toe order;
  gender-specific organs go into `FEMALE_ONLY` / `MALE_ONLY`).
- **Closed, rounded forms**: combine ellipsoids / round cones with `smin` (k ≈ 0.1–0.25); carve
  grooves with `smax(d, -carvedSdf, k)`; avoid sharp creases.
- **Fissures / lobes**: a mother SDF intersected with half-spaces (`smax(d, gap - plane, k)`) and an
  optional dark "core" mesh inside the fissure prevents see-through gaps.
- **Tubes**: `addSweep` with Catmull-Rom control points; use `bump(t, a)` for ribs/haustra/spiral
  folds, `sdf` + `push` to project a vessel onto a surface, `cutStart/cutEnd` for open ends.
- **Vertex colors** via `paint` / `fn(c, x, y, z)` with `fbm` gives gradient + mottling + cavity
  darkening for free; `occ: sdf` adds SDF ambient occlusion.
- **Determinism**: no `Math.random()`; if you need jitter use a tiny seeded LCG like other organs do.
- **Do not** add textures (prebake only supports vertex colors); the eye is the only exception and is
  built at runtime.
- **Anchors**: put `p` at (or just inside) the intended surface point; add `n: [0,0,-1]` for
  back-facing anchors or `[0,1,0]` for top-facing ones. Verify:
  `/?anchors=1&labels=1&organ=<id>&view=front` and `window.__organLab.getAnchors()`.
- **Optional extras**: a mechanism in `src/organ-lab/effects.js` (`_buildXxx` + `trigger` name) and
  `PORTRAIT_ORGAN[id] = { hero: { dir, fill } }` in `portrait.js` if a custom hero angle suits it.

## 3. Bake & preview

```bash
npm run prebake      # rebuilds public/organ-lab/prebaked/organs.bin — REQUIRED after organ edits
npm run dev          # http://127.0.0.1:5173/?organ=<id>&view=front
# check: front / back / left34 / right34 / top / close, plus ?ui=0&portrait=1&view=hero
```

The prebaked file is git-ignored (CI bakes it when deploying). If the page still shows old geometry,
hard-reload (the app fetches with default caching).

## 4. Screenshots, docs & PR

```bash
python scripts/shot_organ.py --organs <id> --views front left34 back top --no-sheets
python scripts/export_plates.py --organs <id> --views hero close
```

- Add a row to the organ tables in `README.md` and `README.zh-CN.md` (triangles, anchors).
- Add the organ to `scripts/shot_organ.py` `ORGANS` and, if it belongs to an HRA topic, to
  `public/organ-lab/hra-map.json`.
- PR checklist: `npm run prebake` + `npm run build` pass, 0 console errors, screenshots attached, no
  `public/organ-lab/prebaked/` or `exports/` committed.

## Improving an existing organ

1. Open the organ's module and its anchors; change SDF parameters / sweeps incrementally.
2. Keep `id`, anchor `id`s and colour family stable (other files, hra-map and docs reference ids).
3. Re-run `npm run prebake`, compare front / back / ¾ / hero screenshots, then open a PR with
   before/after images and a short note of what anatomical reference guided the change.