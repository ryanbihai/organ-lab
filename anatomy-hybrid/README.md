# anatomy-hybrid

混合人体模型：Anatomy Studio 玻璃皮 + 淡骨骼 + Organ Lab 精致器官，支持 **男性（18 器官）与女性（20 器官）**、多器官状态高亮、P1 负荷动画（`liver` / `heart` / `lungs`）及确定性推镜转场。

- AI Agent 指南：[`AGENTS.md`](AGENTS.md)
- 主工程（纯程序化单器官与微解剖）：[`../README.md`](../README.md) · [`../README.zh-CN.md`](../README.zh-CN.md)

## 结构

- **人体层**：`public/body/body.bin`（男性：BodyParts3D 皮肤 + 296 件 `FJ*` 骨骼）与 `public/body/body-female.bin`（女性：HuBMAP HRA 皮肤 + 65 件 `HRAF*` 原生骨 + 108 件 `BH:*` BoneHub CT 骨骼与肋软骨弓，共 173 件）
- **器官层**：`public/prebaked/organs/`（从 `../organ-lab/public/organ-lab/prebaked` 复制 **21** 个预烘焙 `.bin` 文件：男性 18 / 女性 20）
- **摆位与别名**：`src/placements.js`（`ORGANS` / `ORGANS_FEMALE` + 单复数/中文别名解析 `resolveOrganId`）
- **负荷叠加**：`src/lib/loadRig.js`（移植自 Organ Lab v2：`liver` 脂肪肝、`heart` / `lungs` 肺动脉高压联动）

## 运行

```bash
npm install
npm run dev        # http://127.0.0.1:5199/
npm run build      # 产物在 dist/
```

URL 参数：`?sex=male|female`、`?bg=dark|light|check|transparent`、`?body=both|skeleton|glass|none`、`?organ=heart`（聚焦并只显示该器官）、`?solo=heart`（全身机位只显示该器官）、`?states=liver:warn,lungs:warn,heart:ok&dimOthers=0.12`、`?load=0.78`、`?fly=heart&t=0.5`、`?time=0.6`、`?frontRibs=0`、`?ui=0`、`?rot=1`、`?notice=1`。

> `organ` / `solo` / `fly` / `states` 均支持**单复数与中文别名容错**（如 `kidney`=`kidneys`=`双肾`、`lung`=`lungs`=`肺`、`carotid`=`carotids`=`颈动脉`）。

## 导出透明底素材（Playwright）

先让 `npm run dev` 在跑（默认 `http://127.0.0.1:5199/`），再：

```bash
python scripts/export_plates.py --describe                                           # JSON 能力清单（免开浏览器）
python scripts/export_plates.py --sex male --view full --out exports/plates          # 男性全景 19 张
python scripts/export_plates.py --sex female --view full --out exports/plates_female # 女性全景 21 张
python scripts/export_plates.py --organs heart,lungs --bg dark --body glass
python scripts/export_plates.py --organs "" --states "liver:warn,lungs:warn,heart:ok" --dimOthers 0.12 --out exports/states
python scripts/export_plates.py --organs liver --load 0.78 --time 0.6 --out exports/load
python scripts/export_plates.py --shot fly --organ heart --seq --dur 1.5 --fps 30 --out exports/fly
```

已导出样张：`exports/plates/`（男性全景 ×19）、`exports/plates_focus/`（男性聚焦 ×18）、`exports/plates_female/`（女性全景 ×21）、`exports/plates_female_focus/`（女性聚焦 ×20）。

## Credits & Licenses（署名与许可）

> **注意**：本混合版包含第三方开源人体几何资产，对外推广时**请勿**再写 `0 assets, 100% code`（该表述仅适用于纯程序化器官工程 Organ Lab）。

本 Demo 将 [**Haola Organ Lab**](https://github.com/ryanbihai/organ-lab)（北京好啦科技有限公司，https://www.ihaola.com.cn/）的程序化精致器官置入提取自志愿者开源项目 [**Anatomy Studio**](https://github.com/anaba5is/anatomy-studio)（MIT，`Copyright (c) 2026 ashemag`，基于 [**slorksmo/Human-Atlas**](https://github.com/slorksmo/Human-Atlas)）的全身皮肤与骨骼玻璃外壳中：

- **男性人体外壳（`body.bin`）**：**BodyParts3D 4.0** © The Database Center for Life Science (DBCLS)，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) — Mitsuhashi N. et al., *Nucleic Acids Res.* 2009;37:D782–D785（[doi:10.1093/nar/gkn613](https://doi.org/10.1093/nar/gkn613)）。
- **女性人体外壳（`body-female.bin`）**：
  - 皮肤与 65 件原生骨：`HuBMAP Human Reference Atlas — 3D Reference Organ Set for Female v1.10`（Browne & Schlehlein, 2023–2026，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，基于 U.S. NLM Visible Human Female）。
  - 106 件 CT 骨骼 + 2 件肋软骨弓（共 108 件 `BH:*`）：[BoneHub Educational Atlas](https://bonehub.github.io/Educational-Atlas/)（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）— Alavi & Asseln (2026)（[doi:10.57967/hf/10464](https://doi.org/10.57967/hf/10464)）；Andreassen et al. (2023), *Scientific Data* 10, 34（[doi:10.1038/s41597-022-01905-2](https://doi.org/10.1038/s41597-022-01905-2)）。
- **改动说明（CC BY 4.0）**：仅抽取 CC BY 4.0 许可的皮肤与骨骼网格（**已排除** Z-Anatomy / BP4.3 / GPL 数据块），重新打包为 `body.bin` / `body-female.bin`，应用半透明玻璃材质并摆入 Organ Lab 器官。
- **器官与生理动效**：[Haola Organ Lab](https://github.com/ryanbihai/organ-lab)（北京好啦科技有限公司，代码 MIT，模型与文档 CC BY 4.0）。
- **不背书与免责声明**：*Courtesy of the U.S. National Library of Medicine. NLM does not endorse this work.* 各上游项目均未对本作背书；仅供科普教育示意，不构成医疗建议。
- **剥离原则**：全身定位保留玻璃皮与骨骼（含肋骨真实遮挡）；无遮挡单器官特写请直接剥离人体改用仓库根目录的纯程序化工程（[`../README.md`](../README.md)）。
- 完整引用与对外发布模板见 [`NOTICE.md`](NOTICE.md)。
