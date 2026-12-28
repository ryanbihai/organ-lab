# 素材来源与许可（NOTICE）

`anatomy-hybrid` 是混合人体模型 Demo：**Anatomy Studio** 的人体皮肤与骨骼外壳（CC BY 4.0，经 MIT 代码处理配准） + **Haola Organ Lab** 的程序化精致器官（代码 MIT，资产 CC BY 4.0）。

> **重要说明**：混合版**包含第三方开源人体几何资产**，对外宣传时**请勿**再标注为 `0 assets, 100% code`（该表述仅适用于独立单器官工程 Organ Lab）。

---

## 1. 上游处理工程（Anatomy Studio）

- 来源：[Anatomy Studio](https://github.com/anaba5is/anatomy-studio)（commit `0922d38`），纯志愿者维护的开源项目，代码许可 **MIT**（`Copyright (c) 2026 ashemag`）。
- 致谢其上游项目：[slorksmo/Human-Atlas](https://github.com/slorksmo/Human-Atlas)（MIT）。
- **改动说明（CC BY 4.0 要求）**：本工程仅从 Anatomy Studio 中提取 **CC BY 4.0** 许可的皮肤与骨骼网格（**已排除** Z-Anatomy `ZA:*` CC BY-SA 4.0、BodyParts3D 4.3 `BP43:*` CC BY-SA 2.1 JP 以及 SAN `GPL v3` 数据块），重新打包为 `public/body/body.bin` 与 `public/body/body-female.bin`，应用半透明玻璃人渲染并置入 Organ Lab 程序化器官。

---

## 2. 人体层（皮肤、全身骨骼）

### 2a. 男性人体层（`public/body/body.bin`）

- 数据来源：**BodyParts3D 4.0**，© The Database Center for Life Science (DBCLS)，[**CC BY 4.0**](https://creativecommons.org/licenses/by/4.0/)
  - 许可页面：https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html
  - 数据下载：https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html
  - 引文：Mitsuhashi N, et al. *BodyParts3D: 3D structure database for anatomical concepts.* Nucleic Acids Res. 2009;37:D782–D785. https://doi.org/10.1093/nar/gkn613
- 抽取范围：皮肤 `FJ2810` + 骨骼系统 **296** 件（**100% 为 `FJ*` ID**）。
- **纯净度声明**：男性人体层全部为 BodyParts3D 4.0（CC BY 4.0）来源，**不含** Z-Anatomy、BP4.3、HuBMAP HRA、CT 或 GPL 数据。
- 说明：BodyParts3D 为基于 TARO MRI 与解剖图谱修正的成人男性参考解剖，并非临床工具或个人扫描数据。

### 2b. 女性人体层（`public/body/body-female.bin`）

- **皮肤与原生骨架（`HRAF*`）**：Kristen Browne & Heidi Schlehlein，*HuBMAP Human Reference Atlas — 3D Reference Organ Set for Female* v1.10（2023–2026），[**CC BY 4.0**](https://creativecommons.org/licenses/by/4.0/)，https://humanatlas.io/3d-reference-library
  - 基于美国国家医学图书馆（U.S. NLM）**Visible Human Female** 数据集（Spitzer & Whitlock, *Anat. Rec.* 2002;253(2):49–57）。
  - 抽取范围：皮肤 `HRAF0003` + 原生骨骼 **65** 件（椎骨、胸骨、骨盆、膝/腿骨）。
- **骨架补全（`BH:*`，108 件 = 106 件 CT 骨骼 + 2 件肋软骨弓）**：[**BoneHub Educational Atlas**](https://bonehub.github.io/Educational-Atlas/)，[**CC BY 4.0**](https://creativecommons.org/licenses/by/4.0/)，由 Anatomy Studio 配准补齐颅骨、肋骨、肩带、四肢及双侧肋软骨弓（`BH:COSTAL_CARTILAGES_LEFT` / `BH:COSTAL_CARTILAGES_RIGHT`）。
  - 引文 1：Alavi, S. H., and Asseln, M. (2026). *Visible Human Full-Skeleton 3D Bone Models.* https://doi.org/10.57967/hf/10464
  - 引文 2：Andreassen, T. E., et al. (2023). *Three Dimensional Lower Extremity Musculoskeletal Geometry of the Visible Human Female and Male.* Scientific Data 10, 34. https://doi.org/10.1038/s41597-022-01905-2
- 合计女性骨骼：**173** 件（`65` 件 `HRAF*` + `108` 件 `BH:*`）。
- **纯净度声明**：女性人体层全部为 CC BY 4.0 来源，**不含** Z-Anatomy、BP4.3 或 GPL 数据。
- 说明：女性模型为多来源组合参考解剖（HRA + BoneHub + 配准适配），部分肋骨/软骨/软组织表面存在相交，仅供教育科普示意。

---

## 3. 器官层（男性 18 个 / 女性 20 个；Haola Organ Lab 自有模型）

- 来源：**Haola Organ Lab**（`Organ Lab by Haola`，https://github.com/ryanbihai/organ-lab）
  - 版权归属：**北京好啦科技有限公司（Haola）** — https://www.ihaola.com.cn/
  - 代码许可 **MIT**；模型、预烘焙资产与文档许可 **CC BY 4.0**（见其 `LICENSE`、`LICENSE-ASSETS.md`）。
- 本工程使用其预烘焙器官（`public/prebaked/organs/`，共 **21** 个 `.bin` 文件：17 个男女共用 + 男性专属 `prostate` + 女性专属 `breast` / `uterus` / `cervix`），以及 `src/lib/` 中的库代码（`prebaked.js`、`geometryIO.js`、`organKit.js` 精简版、`organMaterial.js`、`studioEnv.js`、`loadRig.js` 移植自 v2）。
- 版权归 北京好啦科技有限公司（Haola）所有。

---

## 4. 其他依赖

- three.js（MIT，https://threejs.org/）
- Vite（MIT，https://vite.dev/）

---

## 5. 不背书与免责声明

- *Courtesy of the U.S. National Library of Medicine. NLM does not endorse this work.*（鸣谢美国国家医学图书馆 NLM；NLM 不对本作背书。）
- 各上游项目（Anatomy Studio、Human-Atlas、DBCLS/BodyParts3D、HuBMAP HRA、BoneHub）均未对本混合展示作品背书。
- 本项目仅供科普与教育示意，**不是临床工具，不构成医疗建议**。

---

## 6. 对外发布署名模板

### 中文（通用）
> 人体皮肤与骨骼：男性为 BodyParts3D © DBCLS（CC BY 4.0），女性为 HuBMAP Human Reference Atlas（CC BY 4.0）与 BoneHub Educational Atlas / Visible Human Female（CC BY 4.0），经志愿者开源项目 Anatomy Studio（MIT，基于 Human-Atlas）处理与配准（不含 Z-Anatomy / BP4.3 / GPL 数据）。内部器官与生理动效：Haola Organ Lab（北京好啦科技有限公司，https://www.ihaola.com.cn/，代码 MIT / 模型 CC BY 4.0）。仅供科普示意，不构成医疗建议；美国 NLM 与各上游项目不对本作背书。

### English (README / Video / Social)
> **Body shell**: BodyParts3D 4.0 © DBCLS (male, CC BY 4.0) & HuBMAP HRA Female v1.10 + BoneHub Educational Atlas / Visible Human Female (female, CC BY 4.0), extracted & repacked from the volunteer-run [Anatomy Studio](https://github.com/anaba5is/anatomy-studio) (MIT, `Copyright (c) 2026 ashemag`, based on [Human-Atlas](https://github.com/slorksmo/Human-Atlas)). Only CC BY 4.0 skin & skeletal meshes are included (no Z-Anatomy / BP4.3 / GPL buffers).
> **Organs & physiology rigs**: [Haola Organ Lab](https://github.com/ryanbihai/organ-lab) by 北京好啦科技有限公司 (Haola, https://www.ihaola.com.cn/) (procedural Three.js, MIT code / CC BY 4.0 assets).
> *Changes made*: Extracted skin & skeleton chunks, applied translucent glass shading, and placed Organ Lab procedural organs inside. Courtesy of the U.S. National Library of Medicine; NLM does not endorse this work. No upstream endorsement implied. Educational use only.
