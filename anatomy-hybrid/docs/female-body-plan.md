# 女性身体层规划与落地记录（anatomy-hybrid）

> **状态：2026-12-28 已按方案 A 落地** —— `export-body.mjs --sex female` 导出 `public/body/body-female.bin`（HRAF0003 皮肤 + 173 件骨骼，已含 BoneHub CT 补齐骨；skeletal 无 female-fit 变换需求）；恢复 `breast/uterus/cervix/spine/joint` 预烘焙 bin；`src/placements.js` 新增 `ORGANS_FEMALE`（19 个，含乳腺左右镜像、子宫/宫颈、腰段脊柱、右膝关节）；viewer 新增 `?sex=female` 与顶部「男/女」切换；`export_plates.py --sex female` 已导出 `exports/plates_female/`（20 张）与 `exports/plates_female_focus/`（19 张）。原始规划见下。
>
> **2026-12-28 摆位修正**：女性参考坐标原点与男性不同（身体中心 z ≈ -0.06、身高 1.66m、头高更低），初版复用男性 `ORGANS` 摆位导致脑在颅外、器官偏前。已按女性 atlas 各器官包围盒逐一重算 `ORGANS_FEMALE` 全部 19 项（脑 y 1.584 / z -0.067，心脏 z -0.070 等），并重新导出 `exports/plates_female*/`。
>
> **2026-12-28 相对尺寸校正**：脑放大到填满颅腔（s 0.0607→0.073，颅骨 bbox 0.137×0.159×0.191）；乳腺缩小（s 0.07→0.052，直径 ~10.7cm）；甲状腺/肺/心/胆囊/胃/脾/胰/右肾/膀胱/膝按女性 atlas 目标尺寸微调；重导 female 素材。

> 2026-12-28 · 目标：补齐体检高频女性客群（乳腺、子宫/宫颈、甲状腺、肺、肝、骨密度/关节、颈动脉）

## 一、已有可用素材（无需新建模）

| 层 | 来源 | 现状 |
|---|---|---|
| 女性皮肤/体表 | Anatomy Studio `atlas-female.json` → `HRAF0003:Skin`（58,672 三角面，integumentary 20 件之一） | 已有，可用 |
| 女性骨架 | ① HRA 女性 atlas 内 `skeletal` 173 件（胸骨、椎骨、骶骨、骨盆、股骨等，**缺颅骨/肋骨/四肢骨**）；② Anatomy Studio `bonehub.json` + `bonehub-*.bin.gz` —— **BoneHub CT 骨架**（补全全身骨骼，需配合 `app/female-fit.ts`/`female-bonehub-registered.bin.gz` 的配准变换） | 已有，需验证配准 |
| 女性专属器官 | Organ Lab v2：`breast`（乳腺）、`uterus`（子宫）、`cervix`（宫颈）；通用：`spine`、`joint`（膝）、`bone`（股骨） | 源 bin 仍在 `02_研发/organ-lab/public/organ-lab/prebaked/organs/`，hybrid 裁剪时移除了，可直接恢复 |
| 通用胸腹器官 | Organ Lab v2：脑、甲状腺、颈动脉、肺、心脏、食管、肝、胆囊、胃、脾、胰、肾、肠、膀胱（男性版已有） | 可直接复用 |
| 人体坐标规范 | 米制，Y 上，+X 解剖左，+Z 前（male/female 同规范） | 沿用 |

## 二、三种落地方案

### 方案 A（推荐）：双侧身体层 `?sex=female|male`
- `scripts/export-body.mjs --sex female` 导出 `public/body/body-female.bin`：`skin`=HRAF0003，`skeleton`=HRA 173 件 + BoneHub 全身骨（去掉与 HRA 重复的骨），`ribsFront`=胸骨/肋软骨（HRA 无肋骨则从 BoneHub 取）
- 恢复 `breast / uterus / cervix` 预烘焙 bin；在 `src/placements-female.js` 按 Anatomy Studio 女性 atlas 的器官包围盒自动对位（流程同男性：bmesh 包围盒中心/尺寸 → 位置/缩放/旋转 + 人工微调）
- Viewer 增加 `?sex=female`：切 body-female + 女性器官集（乳腺/子宫/宫颈 + 通用 15 器官）
- 导出脚本加 `--sex female`
- 工作量：1.5–2 天（主要耗在 BoneHub 骨架配准与器官对齐微调）

### 方案 B（最轻）：中性上半身玻璃壳裁切预设
- 不做女性人体网格：复用现有男性玻璃人，按高度裁切 `y > 1.05`（胸腹+头颈）并提高不透明度/淡化肩宽轮廓，作为「中性上半身玻璃壳」
- 直接叠加女性专属器官：乳腺（左右）、子宫/宫颈（盆腔）、其余沿用男性版 15 器官
- 优点：0 新数据、1 天内可用；缺点：骨盆/骨架轮廓仍为男性，不适合强调女性骨盆腔的镜头

### 方案 C：折中
- 女性皮肤 HRA0003 + 用现有男性骨架（仅胸廓/骨盆区域或淡化显示）作淡骨骼衬底；规避 BoneHub 配准
- 适合以「玻璃人 + 器官」为主、骨骼只做氛围的镜头

## 三、推荐执行顺序（方案 A 为主，B 作兜底）
1. 验证 HRA 女性皮肤（HRAF0003）在 `atlas-female.json` 米制坐标下的完整度与可渲染性（渲染一张 `body-female` 预览）
2. 用 `export-body.mjs` 扩展 `--sex female`：先导出 `skin` + HRA `skeletal`；BoneHub 骨架配准验证通过后再替换/叠加 `skeleton`
3. 恢复 `breast / uterus / cervix` 预烘焙 bin，计算 AS 女性对应器官包围盒 → 初始 `placements-female.js` → 截图微调
4. Viewer：`?sex=female` 切换；`placements.js` 拆成 `placements.male.js` / `placements.female.js`（或单文件带 sex 字段）
5. 导出：`export_plates.py --sex female`；补 `exports/plates_female/`
6. 署名更新：HRA/Visible Human Female（CC BY 4.0，Anatomy Studio ATTRIBUTION 原样带入）；Z-Anatomy 部分注意 CC BY-SA

## 四、风险与核对点
- **HRA 女性皮肤覆盖范围**：HRA `Skin` 是否含完整四肢/全身表面（Visible Human Female 全身）需实测；若仅躯干，则方案 B 或补男性/中性肢体
- **BoneHub 与 HRA 配准**：Anatomy Studio 已有 `female-*.bin.gz`、`female-bonehub-registered.bin.gz` 与 `female-fit.ts` 的适配变换，导出时须按其 `fitFemaleChunk` 逻辑处理，避免骨架与皮肤错位
- **尺寸匹配**：Organ Lab 器官（尤其乳腺/子宫/宫颈）与 HRA 女性躯干尺寸比例需逐件核验（参考 AS 女性 atlas 对应器官包围盒）
- **许可**：HRA CC BY 4.0（署名）；BoneHub / Visible Human Female（见 Anatomy Studio `public/ATTRIBUTION.md`）；Z-Anatomy 部分（如膝关节）CC BY-SA 4.0
