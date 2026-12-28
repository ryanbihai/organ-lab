# Haola · Organ Lab — Procedural 3D Human Anatomy

*Also known as **Haola Organ Lab** (**Organ Lab by Haola**), maintained by [北京好啦科技有限公司 (Haola)](https://www.ihaola.com.cn/).*

[![Live Demo](https://img.shields.io/badge/demo-live%20on%20GitHub%20Pages-2ea44f?logo=githubpages&logoColor=white)](https://ryanbihai.github.io/organ-lab/)
[![Showcase Video](https://img.shields.io/badge/video-1080p%20MP4%20(4:3%20%7C%203:4%20%7C%209:16)-e95b4c?logo=youtube&logoColor=white)](https://github.com/ryanbihai/organ-lab/releases/tag/v1.1.0)
[![License: MIT](https://img.shields.io/badge/code-MIT-blue.svg)](LICENSE)
[![Assets: CC BY 4.0](https://img.shields.io/badge/models%20%26%20docs-CC%20BY%204.0-lightgrey.svg)](LICENSE-ASSETS.md)
[![three.js](https://img.shields.io/badge/three.js-r187-black?logo=threedotjs&logoColor=white)](https://threejs.org/)

**30 procedural 3D models (26 macro organs + 4 micro-anatomy carriers). Zero `.glb` files. Zero image textures. 100% math in the browser.**

Every model in Organ Lab is generated purely from code—signed distance fields (SDF) meshed with marching tetrahedra, Catmull-Rom swept tubes, and vertex painting—rendered with **Triplanar 11-tissue PBR textures**, **light-aware subsurface scattering**, and live switching between **"Vinyl"** (friendly soft-vinyl anatomy) and **"Clinical"** (wet studio PBR) plus a pure neutral **"Clay"** debug mode.

> **Live Demo (`EN` / `中文`):** <https://ryanbihai.github.io/organ-lab/?lang=en> · **中文文档:** [README.zh-CN.md](README.zh-CN.md)

![Organ Lab banner](docs/assets/banner.jpg)

---

## ✨ Why Organ Lab?

Medical 3D assets are usually either hyper-realistic (intimidating for general education), heavy to bundle, or locked behind restrictive licenses. Organ Lab solves this with code:

- **100% Procedural (~3.1M triangles)** — 26 macro organs + 4 dynamic micro-anatomy carriers (`artery_cutaway`, `blood_vessel`, `skin_block`, `alveolus`), pre-baked into **25 split Int16 binary chunks** (`public/organ-lab/prebaked/organs/<id>.bin`, ~1.4–2.3 MB per organ) with automatic Web Worker fallback.
- **Friendly, Non-Alarmist Physiology States (P1 Overlays)** — Drag the interactive `#stateBar` slider (`0%–100%`) to visualize abstract clinical concepts without graphic lesions: **Osteoporosis** (Ward's triangle trabecular window on `bone`), **Fatty Liver** (diffuse marbled steatosis tone on `liver`), **Gout** (radiating MSU urate crystal rosettes on `joint`), and **Right Heart ⇄ Pulmonary Hypertension** (phase-locked pulsatile coupling between `heart` and `lungs`).
- **Dual Styles + Clay Debug Mode** — Live switch between `Vinyl` (`?style=vinyl`) and `Clinical` (`?style=clinical`) using **Triplanar 11-tissue micro-texture DNAs** + SDF-baked thickness/curvature `aBio` SSS, plus neutral `?debug=clay` sculpting inspection.
- **245 Queryable Anatomy Anchors** — `getAnchors()` returns exact 2D screen coordinates, 3D world positions, and ray-cast occlusion status, plus auto-laid-out leader-line labels (`?labels=1`).
- **Deterministic Timeline (`seek(t)`)** — Zero randomness. Every heartbeat, particle, scan ring, state transition, and camera move is a pure function of `t`, making frame-accurate video rendering and byte-identical snapshots effortless.
- **AAA PBR Pipeline** — Object-space Triplanar RGBA micro-normal/roughness/septum maps (zero UV stretching), HDR studio IBL (PMREM), **TAA** (depth reprojection + variance clipping; deterministic multi-jitter accumulation for exports), **12-step screen-space contact shadows**, N8AO, soft mipmapped bloom, **ACES Filmic tone mapping**, balanced 4-point warm/cool studio lighting, and a transparent-canvas CSS backdrop so cream / `#fef7e4` / RGBA transparency stay exact.

<p align="center">
  <img src="docs/assets/showcase-4x3.gif" width="560" alt="Organ Lab v2 30-model procedural 3D showcase" />
</p>
<p align="center">
  <strong>Previous v1.1.0 1080p Showcase Videos (with music):</strong>
  <a href="https://github.com/ryanbihai/organ-lab/releases/download/v1.1.0/organ-lab-showcase-4x3-1440x1080.mp4">4:3 Landscape (1440×1080)</a> ·
  <a href="https://github.com/ryanbihai/organ-lab/releases/download/v1.1.0/organ-lab-showcase-3x4-1080x1440.mp4">3:4 Portrait (1080×1440)</a> ·
  <a href="https://github.com/ryanbihai/organ-lab/releases/download/v1.1.0/organ-lab-showcase-1080x1920.mp4">9:16 Vertical (1080×1920)</a>
</p>
<p align="center">
  <img src="docs/assets/demo-orbit.gif" width="340" alt="Heart smooth orbit loop in Organ Lab v2" />
</p>

---

## 🎯 Built for Three Workflows

1. **Interactive Web Anatomy Viewer** — Browse 26 organs across 6 classic camera views (`front`, `back`, `left34`, `right34`, `top`, `close`), switch UI language (`EN / 中文`), filter by biological sex (`?gender=female|male`), and inspect anatomical parts.
2. **Clean Plates for Video & Motion Graphics** — Switch to 9:16 portrait framing (`?ui=0&portrait=1&view=hero`), solid `#fef7e4` or RGBA transparent backgrounds (`?bg=transparent`), deterministic camera moves (`orbit`, `pushIn`, `tiltUp`), and batch 4K/sequence exports.
3. **Procedural SDF Reference Kit** — Learn or reuse `src/organ-lab/lib/organKit.js` (`sdfMesh`, `addSweep`, `addCap`, `addTorus`, `paint`) to build organic Three.js geometry without external modeling pipelines.

<p align="center">
  <img src="docs/assets/features_row.jpg" width="760" alt="Clay/Vinyl/Clinical wipe, P1 physiology overlays (osteoporosis, steatosis, gout), and ray-cast anchor labels" />
</p>
<p align="center">
  <img src="docs/assets/fx_row.jpg" width="760" alt="Four P0 micro-anatomy & physiology carriers: artery cutaway, capillary, skin block, and alveolus" />
</p>

---

## 🚀 Quick Start

**Requirements:** Node 20+ (tested on Node 22) and a WebGL2-capable browser.

```bash
npm install
npm run prebake     # recommended: pre-bake public/organ-lab/prebaked/organs.bin (~20 s)
npm run dev         # start dev server at http://127.0.0.1:5173/
npm run build       # production build into dist/ (relative base, works on any sub-path)
```

> Without `npm run prebake`, organs still render via Web Worker / main-thread generation (just slower on first paint).

### Try These URL Presets

| Goal | URL |
|---|---|
| Interactive gallery (English UI) | `/?lang=en` |
| Clean 9:16 hero plate | `/?ui=0&portrait=1&organ=carotid&view=hero` |
| Labels + load glow frozen at `t = 0.8s` | `/?ui=0&portrait=1&labels=1&organ=carotid&view=hero&load=0.7&t=0.8` |
| Transparent RGBA close-up | `/?ui=0&portrait=1&organ=heart&view=close&bg=transparent` |
| Deterministic orbit move | `/?ui=0&portrait=1&organ=brain&view=hero&shot=orbit&dur=4` |
| Flat `#fef7e4` backdrop | `/?ui=0&portrait=1&organ=lungs&view=hero&bg=fef7e4` |

---

## 🧬 New: 4 P0 Micro-Anatomy & Mechanism Carriers

Built as dynamic, deterministic procedural rigs (rendered live in the browser) to visualize abstract clinical indicators:

| # | id | Name | 名称 | Explains | Anchors |
|---|---|---|---|---|---:|
| 27 | `artery_cutaway` | Artery Cutaway | 动脉剖面 | Blood pressure, arterial wall layers, lipids & glucose | 8 |
| 28 | `blood_vessel` | Capillary & Blood Cells | 微循环与血细胞 | Anemia, RBC oxygen transport, leukocytes & platelets | 8 |
| 29 | `skin_block` | Skin 3-Layer Block | 皮肤三层切块 | Barrier integrity, Langer lines, follicle, sweat/sebaceous glands | 9 |
| 30 | `alveolus` | Alveolus Gas Exchange | 肺泡气体交换 | O₂/CO₂ exchange, capillary basket, pulmonary hypertension | 8 |

**Plus 4 P1 Physiology State Overlays** (zero prebaked chunk bloat — toggle via `#stateBar` or `?load=0.85`):
- `bone` → **Osteoporosis**: recessed Ward's triangle cancellous trabeculae window
- `liver` → **Fatty Liver**: diffuse 3D FBM golden-ochre steatosis marbling (gallbladder & vessels color-masked)
- `joint` → **Gout**: radiating hexagonal MSU urate crystal rosettes with feathered synovial halos
- `heart` ⇄ `lungs` → **Right Heart – Pulmonary HTN Coupling**: phase-locked pressure waves via `phCoupling.js`

---

## 🫀 The 26 Macro Organs

| # | id | Organ | 名称 | Triangles | Anchors |
|---|---|---|---:|---:|---:|
| 01 | `brain` | Brain | 大脑 | 205,362 | 10 |
| 02 | `eye` | Eye | 眼 | 28,642 | 11 |
| 03 | `ear` | Ear | 耳 | 27,540 | 8 |
| 04 | `nasopharynx` | Nasopharynx & throat | 鼻咽与咽喉 | 134,268 | 8 |
| 05 | `oral` | Tooth (molar section) | 口腔与牙齿 | 225,668 | 8 |
| 06 | `thyroid` | Thyroid | 甲状腺 | 120,416 | 6 |
| 07 | `carotid` | Carotid artery | 颈动脉 | 54,278 | 7 |
| 08 | `heart` | Heart | 心脏 | 131,136 | 9 |
| 09 | `lungs` | Lungs | 肺 | 247,236 | 10 |
| 10 | `breast` | Breast (sagittal section) | 乳腺 | 203,428 | 7 |
| 11 | `esophagus` | Esophagus | 食管 | 20,920 | 6 |
| 12 | `stomach` | Stomach | 胃 | 87,050 | 9 |
| 13 | `liver` | Liver | 肝 | 81,760 | 8 |
| 14 | `gallbladder` | Gallbladder | 胆囊 | 68,540 | 7 |
| 15 | `pancreas` | Pancreas | 胰腺 | 71,884 | 7 |
| 16 | `spleen` | Spleen | 脾脏 | 82,908 | 8 |
| 17 | `lymph` | Lymph node | 淋巴结 | 157,074 | 7 |
| 18 | `intestine` | Intestines | 肠道 | 54,264 | 11 |
| 19 | `kidney` | Kidney | 肾 | 109,434 | 8 |
| 20 | `uterus` | Uterus | 子宫（含 `view=adnexa` 附件特写机位） | 125,452 | 10 |
| 21 | `cervix` | Cervix | 宫颈 | 124,444 | 5 |
| 22 | `bladder` | Bladder | 膀胱 | 112,082 | 9 |
| 23 | `prostate` | Prostate | 前列腺 | 68,760 | 8 |
| 24 | `spine` | Spine | 脊柱 | 204,844 | 8 |
| 25 | `joint` | Knee joint | 膝关节 | 157,190 | 8 |
| 26 | `bone` | Femur | 股骨 | 85,308 | 9 |
| | | **Total** | | **2,991,874** | **212** |

---

## 📖 Documentation & Reference

<details>
<summary><strong>URL Parameters (click to expand)</strong></summary>

| Param | Values | Meaning |
|---|---|---|
| `style` | `vinyl` `clinical` | Switch between soft-vinyl educational look and wet clinical studio PBR |
| `debug` | `clay` | Pure neutral clay sculpting inspection mode (strips color/sheen/clearcoat) |
| `lang` | `en` `zh` | Force UI language (`en` / `zh`); defaults to browser language |
| `organ` | organ id (default `heart`) | Which organ to display |
| `view` | `front` `back` `left34` `right34` `top` `close` `hero` `adnexa` | Classic camera views; `hero` = portrait hero preset; `close` = portrait close-up only when `portrait=1` |
| `portrait` | `1` | Letterbox the stage into a centered 9:16 frame (subject centered at 41.5% height; lower 22% kept clear for captions) |
| `ui` | `0` | Hide all UI chrome |
| `bg` | `fef7e4` · `transparent` · `RRGGBB` | Solid color, RGBA transparent canvas, or default cream radial gradient |
| `labels` | `1` or `id,id` | Show leader-line labels for all visible anchors or a subset (currently Chinese names) |
| `anchors` | `1` | Show anchor dots |
| `load` | `0..1` | Warm load glow + faster physiological rhythm |
| `shot` | `pushIn` `orbit` `tiltUp` | Camera move; paired with `dur`, `amp`, `amount`, `loop`, `t0` |
| `t` | seconds | Freeze deterministic timeline at `t` (implies paused) |
| `quality` / `dpr` | `low` `balanced` `high` / number | Quality tier. Default auto-detects the GPU: software → `low` (pixel ratio 1, 1024² shadows, AO off); integrated GPU → `balanced` (half-res 8-sample AO, 2048² shadows, pixel ratio ≤ 1.5 with adaptive scaling down to 0.5× under sustained low FPS); discrete GPU / Apple Silicon → `high` (full-res 16-sample AO, 4096² shadows). `?dpr=` pins the pixel-ratio cap and disables adaptive scaling |
| `gender` | `female` `male` | Hide opposite-gender organs in the gallery rail (`breast / uterus / cervix` ↔ `prostate`) |

</details>

<details>
<summary><strong>JavaScript API — <code>window.__organLab</code> (click to expand)</strong></summary>

| API | Description |
|---|---|
| `setOrgan(id, view?)` / `setOrganAsync(id, view?)` | Show an organ (`async` resolves once geometry is ready) |
| `setView(v)`, `setPortrait(on)`, `setPortraitPreset(organId, 'hero'\|'close')` | Camera framing presets |
| `getAnchors()` | Returns `[{ id, name, x, y, nx, ny, world:[x,y,z], visible, inFrame, occluded }]` |
| `showAnchors(bool)`, `showLabels(true \| [ids])` | Toggle anchor dots and leader-line labels |
| `setLoad(0..1)`, `trigger(name, opts)`, `reset()` | Load layer & effects (`flow`, `beat`, `supply`, `smoke`, `scanSweep`) |
| `seek(t)`, `setTime(t)`, `play()`, `pause()`, `onFrame(cb)` | Deterministic timeline control |
| `setShot({type, dur, loop, amplitude, amount, t0})` | Camera move presets |
| `setCameraPose({pos, target, fov})`, `getCameraPose()`, `camera`, `scene`, `renderer` | Direct Three.js camera and scene access |
| `setBackground('default' \| '#rrggbb')`, `setQuality('low' \| 'high')`, `setGender('female' \| 'male')`, `setLang('en' \| 'zh')` | Display, filtering & UI language options |
| `state()`, `stats()`, `details()`, `stage()`, `hideUI()`, `showUI()`, `setAutoRotate(bool)` | Introspection & helpers |

</details>

<details>
<summary><strong>Batch Export & Screenshot Scripts (click to expand)</strong></summary>

Python scripts require Playwright (and Pillow for contact sheets):

```bash
pip install playwright pillow && playwright install chromium
```

```bash
npm run prebake                                             # rebuild public/organ-lab/prebaked/organs.bin
python scripts/shot_organ.py --views front left34            # gallery screenshots -> exports/shots/
python scripts/shot_organ.py --organs heart --ui             # UI screenshots
python scripts/export_plates.py                              # 1080x1920 hero plates for HRA topics (#fef7e4)
python scripts/export_plates.py --size 2160x3840             # 2x high-res plates
python scripts/export_plates.py --bg transparent             # transparent RGBA PNGs
python scripts/export_plates.py --organs brain --seq --shot orbit --dur 4 --fps 30
```

Also see `public/organ-lab/hra-map.json` for the built-in mapping of 23 health-education topics → organs → default views → anchors → effects.

</details>

<details>
<summary><strong>Project Structure (click to expand)</strong></summary>

```text
index.html                     single entry page (gallery + video presets)
src/organ-lab/
  main.js                      app: camera, timeline, anchors, FX, background, quality, API
  organs/<id>.js               26 procedural organ definitions (+ anchors + metadata)
  heart/                       heart SDF / swept vessels / geometry helpers
  lib/organKit.js              SDF <-> mesh toolbox: sdfMesh, addSweep, addCap, addTorus, paint, clayMat/solidMat ...
  lib/organMaterial.js         shader patch on the clay material: wet/dry roughness patches, micro-grain bump, warm grazing-angle scatter
  lib/studioEnv.js             procedural warm studio PMREM used for specular reflections only
  lib/prebaked.js              binary geometry loader (typed-array views, zero copy)
  lib/geometryIO.js            worker transfer format + material descriptors
  lib/organWorkerPool.js       Web Worker build pool (fallback when prebake is missing)
  worker/organWorker.js
  portrait.js                  portrait hero/close camera presets
  effects.js                   load layer + particles (pure functions of t)
  overlay.js                   anchor dots + leader-line labels
  lab.css
src/post/taaPass.js           TAA (depth reprojection + variance clipping) + screen-space contact shadows
src/post/composer.js           TAA → N8AO → soft bloom → ACES Filmic tone mapping → grade / vignette / grain
src/config/palette.js
public/organ-lab/hra-map.json  topic -> organ -> view -> anchors -> effect mapping
scripts/prebake_organs.mjs     bake all organs into a compact binary
scripts/shot_organ.py          gallery capture
scripts/export_plates.py       clean plates / hi-res / transparent / frame sequences
docs/                          architecture, how to add an organ, modeling brief template
```

Deep dives: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · [docs/ADDING_AN_ORGAN.md](docs/ADDING_AN_ORGAN.md)

</details>

---

## 🧍 Whole-Body Hybrid Demo (`anatomy-hybrid/`)

> **Important distinction:** The **root `organ-lab` app** above is **100% procedural** (zero `.glb` files, zero image textures). The separate [`anatomy-hybrid/`](anatomy-hybrid/) demo is **not** "0 assets" — it places Haola Organ Lab's procedural organs inside **third-party CC BY 4.0 whole-body glass skin & skeleton shells** (male: BodyParts3D 4.0 © DBCLS; female: HuBMAP HRA Female v1.10 + BoneHub Educational Atlas / Visible Human Female), adapted from the volunteer-run [Anatomy Studio](https://github.com/anaba5is/anatomy-studio) (MIT, `Copyright (c) 2026 ashemag`, based on [Human-Atlas](https://github.com/slorksmo/Human-Atlas)).

- Supports **male (18 organs)** and **female (20 organs)** shells, multi-organ status highlights, `liver` / `heart` / `lungs` load coupling, and deterministic fly-in transitions.
- Run locally: `cd anatomy-hybrid && npm install && npm run dev`
- Full attribution, citations, changes made, and NLM non-endorsement notice: [`anatomy-hybrid/NOTICE.md`](anatomy-hybrid/NOTICE.md).

---

## 🤝 Contributing

Contributions of all kinds are welcome—new organs, anatomical refinements, English anchor translations, mechanism effects, performance improvements, or tests. Check [CONTRIBUTING.md](CONTRIBUTING.md) and look for issues tagged **`good first issue`** / **`help wanted`**.

High-impact areas looking for contributors:
- **English anchor labels**: English translations for the 212 anatomy anchor names in `src/organ-lab/organs/*.js`.
- **Missing organs**: vascular tree, larynx (isolated), pituitary, skin cross-section, etc.
- **Anatomical accuracy**: reviews and proportion sketches from clinicians or med students.
- **Mechanism effects**: stomach peristalsis, liver warm load glow, kidney filtration pulses, etc.
- **Performance & QA**: per-organ prebaked chunks for faster first paint, visual regression tests, and CI smoke checks.

---

## 📌 How to Cite & Attribute

If you use **Haola Organ Lab** in apps, videos, articles, or research, please include our name and link (see [LICENSE-ASSETS.md](LICENSE-ASSETS.md) for full terms):

- **Short credit (UI / video / social):**
  > `3D organs: Haola Organ Lab (北京好啦科技有限公司, https://www.ihaola.com.cn/) — https://github.com/ryanbihai/organ-lab (MIT / CC BY 4.0)`
- **Markdown:**
  > `3D organs: [Haola Organ Lab](https://github.com/ryanbihai/organ-lab) by [北京好啦科技有限公司 (Haola)](https://www.ihaola.com.cn/) (MIT code / CC BY 4.0 assets).`
- **Plain-text citation:**
  > `北京好啦科技有限公司 (Haola). (2026). Haola Organ Lab: Procedural 3D Human Anatomy in Three.js. https://github.com/ryanbihai/organ-lab`

## 📄 License & Attribution

- **Copyright holder:** 北京好啦科技有限公司 (Haola) — <https://www.ihaola.com.cn/>
- **Code:** [MIT](LICENSE)
- **3D model definitions, prebaked outputs, anchors, docs, and rendered images:** CC BY 4.0 ([LICENSE-ASSETS.md](LICENSE-ASSETS.md))
- **Trademarks:** **好啦**, **Haola**, and **Haola Organ Lab** may not be used to imply endorsement without prior written permission.
- **Third-party libraries:** [three.js](https://threejs.org/) (MIT), [postprocessing](https://github.com/pmndrs/postprocessing) (MIT), [n8ao](https://github.com/n8python/n8ao) (MIT), [Vite](https://vite.dev/) (MIT)
- Anatomy informed by public-domain *Gray's Anatomy* (1918) plates and standard anatomical references.

## ⚠️ Disclaimer

Educational and creative visualization only—stylized approximations, **not** a medical device and **not** medical advice. See [DISCLAIMER.md](DISCLAIMER.md).

---

## 中文简介

30 个程序化 3D 模型（26 个宏观器官 + 4 个微解剖与机制动态载体，共 245 个可查询解剖锚点）全部由代码生成（SDF + Marching Tetrahedra + 扫掠管 + 顶点着色），浏览器实时渲染：Triplanar 11 类组织微纹理与真光感 SSS、支持 **Vinyl 软胶风 ↔ Clinical 临床影棚 PBR** 双风格及纯灰 **Clay** 素模审查模式、按器官拆分的 Int16 预烘焙分块（首屏 ~1.4–2.3 MB）、P1 生理状态滑块（骨质疏松骨小梁开窗 / 脂肪肝暖金赭石大理石纹 / 膝关节痛风星芒针晶 / 右心↔双肺肺动脉高压同相联动）、确定性 `seek(t)` 时间轴、透明底与 4K 导出。完整中文文档见 [README.zh-CN.md](README.zh-CN.md)，参与贡献见 [CONTRIBUTING.md](CONTRIBUTING.md)。本项目仅用于科普与创意可视化，不构成医疗建议。
