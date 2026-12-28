# Asset License & Attribution

**Haola Organ Lab** (also referred to as **Organ Lab by Haola**) is created and maintained by
**北京好啦科技有限公司 (Haola)** — <https://www.ihaola.com.cn/>.

## License Split

1. **Software source code** is licensed under the **MIT License** in [`LICENSE`](LICENSE)
   (`Copyright (c) 2026 北京好啦科技有限公司 (Haola, https://www.ihaola.com.cn/)`).
2. **Creative assets and anatomical content** are licensed under **Creative Commons Attribution 4.0
   International (CC BY 4.0)** — <https://creativecommons.org/licenses/by/4.0/>:
   - the 3D model definitions, parametric shapes, and anatomy anchors under `src/organ-lab/organs/`
     and `src/organ-lab/heart/` (including their generated meshes and prebaked `.bin` outputs)
   - `public/organ-lab/hra-map.json`
   - documentation under `docs/` and the README files
   - rendered images, plates, and animations under `docs/assets/`

> **Note on overlapping files:** Files under `src/organ-lab/organs/` and `src/organ-lab/heart/`
> contain both executable software code (covered by MIT) and creative 3D model definitions,
> proportions, vertex palettes, and anchors (covered by CC BY 4.0). If you reuse those models or
> derived geometry/renders, please satisfy **both** the MIT copyright notice and the CC BY 4.0
> attribution requirements below.

## Required Attribution (CC BY 4.0)

You are free to share and adapt these assets for any purpose (including commercial) as long as you
give **appropriate credit** in a reasonable manner — including:

1. **Title / Brand:** `Haola Organ Lab` (or `Organ Lab by Haola`)
2. **Creator / Copyright holder:** `北京好啦科技有限公司 (Haola)` — <https://www.ihaola.com.cn/>
3. **Source link:** <https://github.com/ryanbihai/organ-lab>
4. **License & changes:** Link to [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and
   indicate if changes were made (and do not imply endorsement).

Suggested short credit line:

> `3D organs: Haola Organ Lab by 北京好啦科技有限公司 (https://www.ihaola.com.cn/) — https://github.com/ryanbihai/organ-lab (MIT code / CC BY 4.0 assets).`

## Trademarks & No Endorsement

The licenses above do **not** grant permission to use the names, logos, or trademarks **好啦**,
**Haola**, **Haola Organ Lab**, or **北京好啦科技有限公司** to endorse, sponsor, or promote your
own products or services without prior written permission.

## Third-Party Assets & Libraries

- **Third-party whole-body shells (`anatomy-hybrid/public/body/`)**: The optional
  [`anatomy-hybrid/`](anatomy-hybrid/) demo bundles **third-party CC BY 4.0** skin and skeletal
  meshes (BodyParts3D 4.0 for male; HuBMAP HRA Female v1.10 and BoneHub Educational Atlas /
  Visible Human Female for female), extracted and repacked from
  [Anatomy Studio](https://github.com/anaba5is/anatomy-studio) (MIT, `Copyright (c) 2026 ashemag`,
  based on [Human-Atlas](https://github.com/slorksmo/Human-Atlas)). Those third-party body shells
  remain owned by their respective upstream authors and are **not** covered by our copyright
  claim. See [`anatomy-hybrid/NOTICE.md`](anatomy-hybrid/NOTICE.md) for full citations, changes
  made, and the NLM non-endorsement notice.
- **Third-party libraries**: three.js (MIT), postprocessing (MIT), n8ao (MIT), Vite (MIT).
