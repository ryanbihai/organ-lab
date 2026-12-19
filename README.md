# Organ Lab · 拟真人体器官图鉴

[![Live Demo](https://img.shields.io/badge/demo-live%20on%20GitHub%20Pages-2ea44f?logo=githubpages&logoColor=white)](https://ryanbihai.github.io/organ-lab/)
[![License: MIT](https://img.shields.io/badge/code-MIT-blue.svg)](LICENSE)
[![Assets: CC BY 4.0](https://img.shields.io/badge/models%20%26%20docs-CC%20BY%204.0-lightgrey.svg)](LICENSE-ASSETS.md)
[![three.js](https://img.shields.io/badge/three.js-r187-black?logo=threedotjs&logoColor=white)](https://threejs.org/)

**18 human organs, 100 % procedural, rendered in the browser.** No downloaded meshes, no
textures, no third-party 3D assets — every organ is generated from code: signed distance
fields meshed with marching tetrahedra, Catmull-Rom swept tubes, and vertex painting, in a
consistent matte "soft-vinyl toy anatomy" style.

> 中文说明：[README.zh-CN.md](README.zh-CN.md) · 在线体验：<https://ryanbihai.github.io/organ-lab/>

![Organ Lab banner](docs/assets/banner.jpg)

<p align="center"><img src="docs/assets/demo-orbit.gif" width="360" alt="Heart in orbit shot with warm load glow" /></p>

## ✨ Features

- **18 organs** — brain, eye, thyroid, carotid artery, heart, lungs, breast, esophagus, stomach,
  liver, gallbladder, intestines, kidney, uterus, cervix, bladder, prostate, femur (bone).
  ~1.9 M unique triangles in total, 20 k – 247 k per organ.
- **Two-stage visual language**
  - *Gallery*: single-organ viewer with 6 classic camera views (front / back / ¾ left / ¾ right / top / close).
  - *Portrait video presets* (`hero`, `close`): 9:16 framing solved by iterative projection, with the
    subject centered at 41.5 % height so the lower 22 % stays clear for subtitles.
- **145 anatomy anchors** with Chinese names — `getAnchors()` returns pixel / normalized screen
  coordinates, 3D world position and visibility (ray-cast occlusion). Built-in dot markers and
  auto-laid-out leader-line labels (`showAnchors`, `showLabels`, `?labels=1`).
- **Load / risk expression layer (educational, non-diagnostic)** — `setLoad(0..1)` drives a warm
  amber aura, warm fill light and faster breathing / heartbeat. Mechanism effects via
  `trigger(name)`: `flow` (carotid bloodstream pulses), `beat` (heart rhythm, 62 → 114 bpm),
  `supply` (cortical blood-supply pulses on the brain surface), `smoke` (inhaled particles along
  the bronchial tree), `scanSweep` (a golden scanner ring for the "what test can see it" beat).
  By design it **never** shows lesions, plaques, tumours or alarm red.
- **Deterministic timeline** — `seek(t)` freezes every animation (idle breathing, heartbeat, particles,
  scan ring, camera move) as a pure function of `t` with zero randomness; identical `t` gives
  byte-identical screenshots. `onFrame(cb)`, `play()`, `pause()`.
- **Camera moves** — `setShot({type: 'pushIn' | 'orbit' | 'tiltUp', dur, loop, amplitude, amount, t0})`.
- **Clean plates for video** — `?bg=fef7e4` (exact `#fef7e4`), `?bg=transparent` (RGBA),
  `?ui=0&portrait=1&organ=…&view=hero`, plus `scripts/export_plates.py` for batch plates,
  2160×3840 renders and frame sequences.
- **Fast loading** — geometry is pre-baked to a compact binary (`organs.bin`, 30.9 MB, indexed +
  quantized normals/colors) by `npm run prebake`; if it is missing the app falls back to a Web Worker
  build and then to synchronous on-thread generation.
- **HRA map** — `public/organ-lab/hra-map.json`: 14 health-education topics → organ(s) → default
  view → anchors → default effect → example URL.
- **Quality / background options** — `?quality=low` (pixel-ratio 1, 1024 shadows, AO off),
  `?dpr=`, `setGender()` hides gender-specific organs in the gallery rail (`breast / uterus /
  cervix` ↔ `prostate`).

<p align="center"><img src="docs/assets/features_row.jpg" width="720" alt="Labels, scan ring and subset labels" /></p>

## 🚀 Quick start

```bash
npm install
npm run prebake     # optional but recommended: build public/organ-lab/prebaked/organs.bin (~20 s)
npm run dev         # http://127.0.0.1:5173/
npm run build       # production build into dist/ (relative base, works on any sub-path)
```

Requirements: Node 20+ (tested with Node 22) and a WebGL2-capable browser. Without `npm run prebake`
the first organ is generated on a Web Worker / main thread instead (slower first paint).

Useful URL examples:

| Goal | URL |
|---|---|
| Plain gallery | `/` |
| Portrait hero plate (clean) | `/?ui=0&portrait=1&organ=carotid&view=hero` |
| Labels + load layer, frozen at t = 0.8 s | `/?ui=0&portrait=1&labels=1&organ=carotid&view=hero&load=0.7&t=0.8` |
| Transparent close-up | `/?ui=0&portrait=1&organ=heart&view=close&bg=transparent` |
| Orbit camera move | `/?ui=0&portrait=1&organ=brain&view=hero&shot=orbit&dur=4` |
| Flat `#fef7e4` background | `/?ui=0&portrait=1&organ=lungs&view=hero&bg=fef7e4` |

### URL parameters

| Param | Values | Meaning |
|---|---|---|
| `organ` | organ id (default `heart`) | which organ to show |
| `view` | `front` `back` `left34` `right34` `top` `close` `hero` | classic views; `hero` = portrait hero preset; `close` = portrait close-up preset only when `portrait=1` |
| `portrait` | `1` | letterbox the app into a centered 9:16 stage |
| `ui` | `0` | hide all chrome |
| `bg` | `fef7e4` · `transparent` · `RRGGBB` | solid color, RGBA transparent canvas, or default cream gradient |
| `labels` | `1` or `id,id` | show Chinese leader-line labels for all visible anchors or a subset |
| `anchors` | `1` | show anchor dots |
| `load` | `0..1` | warm load glow + mechanism effects |
| `shot` | `pushIn` `orbit` `tiltUp` | camera move; with `dur`, `amp`, `amount`, `loop`, `t0` |
| `t` | seconds | freeze deterministic timeline at `t` (implies paused) |
| `quality` / `dpr` | `low` `high` / number | low-spec mode / pixel-ratio cap |
| `gender` | `female` `male` | hide opposite-gender organs in the gallery rail |

## 🧩 JavaScript API (`window.__organLab`)

| API | Description |
|---|---|
| `setOrgan(id, view?)` / `setOrganAsync(id, view?)` | show an organ (async resolves after geometry is ready) |
| `setView(v)`, `setPortrait(on)`, `setPortraitPreset(organId, 'hero'\|'close')` | camera framing |
| `getAnchors()` | `[{ id, name, x, y, nx, ny, world:[x,y,z], visible, inFrame, occluded }]` |
| `showAnchors(bool)`, `showLabels(true \| [ids])` | dots / Chinese labels |
| `setLoad(0..1)`, `trigger(name, opts)`, `reset()` | load layer (`flow` `beat` `supply` `smoke` `scanSweep`) |
| `seek(t)`, `setTime(t)`, `play()`, `pause()`, `onFrame(cb)` | deterministic timeline |
| `setShot({type, dur, loop, amplitude, amount, t0})` | camera moves |
| `setCameraPose({pos, target, fov})`, `getCameraPose()`, `camera`, `scene`, `renderer` | direct camera control |
| `setBackground('default' \| '#rrggbb')`, `setQuality('low' \| 'high')`, `setGender('female' \| 'male')` | display options |
| `state()`, `stats()`, `details()`, `stage()`, `hideUI()`, `showUI()`, `setAutoRotate(bool)` | introspection / helpers |

## 🫀 The 18 organs

| # | id | Organ | 名称 | Triangles | Anchors |
|---|---|---|---|---:|---:|
| 01 | `brain` | Brain | 大脑 | 193,198 | 8 |
| 02 | `eye` | Eye | 眼 | 20,548 | 8 |
| 03 | `thyroid` | Thyroid | 甲状腺 | 120,416 | 6 |
| 04 | `carotid` | Carotid artery | 颈动脉 | 54,278 | 7 |
| 05 | `heart` | Heart | 心脏 | 131,136 | 9 |
| 06 | `lungs` | Lungs | 肺 | 247,236 | 10 |
| 07 | `breast` | Breast (sagittal section) | 乳腺 | 203,428 | 7 |
| 08 | `esophagus` | Esophagus | 食管 | 20,920 | 6 |
| 09 | `stomach` | Stomach | 胃 | 87,050 | 9 |
| 10 | `liver` | Liver | 肝 | 81,760 | 8 |
| 11 | `gallbladder` | Gallbladder | 胆囊 | 68,540 | 7 |
| 12 | `intestine` | Intestines | 肠道 | 54,264 | 11 |
| 13 | `kidney` | Kidney | 肾 | 109,434 | 8 |
| 14 | `uterus` | Uterus | 子宫 | 125,452 | 10 |
| 15 | `cervix` | Cervix | 124,444 | 5 |
| 16 | `bladder` | Bladder | 膀胱 | 112,082 | 9 |
| 17 | `prostate` | Prostate | 前列腺 | 68,760 | 8 |
| 18 | `bone` | Femur | 股骨 | 85,308 | 9 |
| | | **Total** | | **1,908,254** | **145** |

## 🛠 Scripts

```bash
npm run prebake                                             # rebuild public/organ-lab/prebaked/organs.bin
python scripts/shot_organ.py --views front left34            # gallery screenshots -> exports/shots/
python scripts/shot_organ.py --organs heart --ui             # UI screenshots
python scripts/export_plates.py                              # 1080x1920 hero plates for HRA organs (#fef7e4)
python scripts/export_plates.py --size 2160x3840             # 2x high-res
python scripts/export_plates.py --bg transparent             # transparent RGBA PNG
python scripts/export_plates.py --organs brain --seq --shot orbit --dur 4 --fps 30
```

Python scripts need `playwright` (+ `pillow` for contact sheets): `pip install playwright pillow && playwright install chromium`.

## 📁 Project structure

```
index.html                     single entry page (gallery + video presets)
src/organ-lab/
  main.js                      app: camera, timeline, anchors, FX, background, quality, API
  organs/<id>.js               18 procedural organ definitions (+ anchors + metadata)
  heart/                       heart SDF / swept vessels / geometry helpers
  lib/organKit.js              SDF ↔ mesh toolbox: sdfMesh, addSweep, addCap, addTorus, paint, …
  lib/prebaked.js              binary geometry loader (typed-array views, zero copy)
  lib/geometryIO.js            worker transfer format + material descriptors
  lib/organWorkerPool.js       Web Worker build pool (fallback when prebake is missing)
  worker/organWorker.js
  portrait.js                  portrait hero/close camera presets
  effects.js                   load layer + particles (pure functions of t)
  overlay.js                   anchor dots + leader-line labels
  lab.css
src/post/composer.js           AO + bloom + SMAA + linear tone mapping
src/config/palette.js
public/organ-lab/hra-map.json  topic → organ → view → anchors → effect mapping
scripts/prebake_organs.mjs     bake all organs into a compact binary
scripts/shot_organ.py          gallery capture
scripts/export_plates.py       clean plates / hi-res / transparent / frame sequences
docs/                          architecture, how to add an organ, modeling brief template
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for how rendering, anchors, the timeline and the
prebaked format work, and [docs/ADDING_AN_ORGAN.md](docs/ADDING_AN_ORGAN.md) to contribute a new organ.

## 🤝 Contributing

All contributions are welcome — new organs, better anatomy, anchors, effects, documentation,
translations, performance or tooling. Start with [CONTRIBUTING.md](CONTRIBUTING.md) and look for
issues labelled **`good first issue`** / **`help wanted`**.

Ideas where help is especially valuable:

- Add missing organs: pancreas, spleen, vascular tree, larynx, pituitary, skin section …
- Improve anatomical accuracy (shape review by med students / clinicians is super valuable — open an
  issue with references and correction sketches).
- More mechanism effects (stomach peristalsis, liver warm load glow, kidney filtration pulse, …).
- English labels / i18n, anchor polish, per-organ prebaked chunks for faster first load.
- Visual regression tests and CI smoke tests.

## 📄 License & attribution

- **Code**: [MIT](LICENSE).
- **3D model sources, anchors, docs and rendered images**: CC BY 4.0 (see [LICENSE-ASSETS.md](LICENSE-ASSETS.md)).
- **Third-party**: [three.js](https://threejs.org/) (MIT), [postprocessing](https://github.com/pmndrs/postprocessing) (MIT),
  [n8ao](https://github.com/n8python/n8ao) (MIT), [Vite](https://vite.dev/) (MIT).
- Anatomy was informed by public-domain *Gray's Anatomy* (1918) plates and standard anatomical references.

## ⚠️ Disclaimer

Educational/creative visualization only — stylized approximations, **not** a medical device and **not**
medical advice. See [DISCLAIMER.md](DISCLAIMER.md).

## 中文简介

18 个器官全部由代码程序化生成（SDF + Marching Tetrahedra + 扫掠管 + 顶点着色），浏览器实时渲染：
单器官图鉴、竖屏 `hero/close` 视频机位、145 个中文解剖锚点与引线标注、负荷预警视觉层（暖黄发光 +
血流/心跳/脑供血/烟尘/扫描环动效，不表现病灶）、确定性 `seek(t)` 时间轴、运镜预设、透明底与
1080×1920 / 2160×3840 底图与序列帧导出、HRA 病种 → 器官映射表。完整中文文档见
[README.zh-CN.md](README.zh-CN.md)，参与贡献见 [CONTRIBUTING.md](CONTRIBUTING.md)。本项目仅用于科普与创意可视化，不构成医疗建议。