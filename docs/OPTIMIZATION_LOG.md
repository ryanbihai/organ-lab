# Organ Lab AAA 视觉与模型优化总结日志（Wave 1 + Wave 2 全部完成）

> 仓库路径：`C:/Users/Bihai/orca/workspaces/workspace-abdcd763/organ-lab`
> 完成时间：2026-12-26

---

## 一、核心工程与渲染管线升级（全 26 器官直接受益）

1. **Triplanar 三平面 + 11 套器官组织微纹理 DNA + 真光感 SSS** (`src/organ-lab/lib/organMaterial.js`, `src/organ-lab/lib/organKit.js`)
   - 彻底淘汰平面 2D UV 贴图，改用物体空间 Triplanar 单张 RGBA 打包贴图（RG=法线斜率, B=小叶间隔线, A=粗糙度），全曲面零 UV 拉伸。
   - 建立 11 类器官专属组织 DNA：`tissue / myocardium / parenchyma / cortex / pleura / vessel / fat / membrane / bone / gloss / sclera`，并覆盖全部 26 个器官（心肌螺旋纤维、肝/肾实质小叶斑驳、肺多边形次级肺小叶、脂肪 Voronoi 小叶、骨质纵纹、牙釉质光泽等）。
   - 烘焙阶段由 SDF 直接向内步进计算局部厚度 `thinness`、由拉普拉斯近似计算局部平均曲率 `curvature`（`aBio`，2 字节/顶点），驱动主光/轮廓光背光透射 + 明暗交界暖色 Wrap + 凹沟湿润暖红偏移。
   - **双风格实时切换**：`?style=vinyl`（温润丝滑硅胶科普风）↔ `?style=clinical`（曲率湿润遮罩驱动的医学影棚写实风，告别均一烤瓷反光）+ 顶栏交互切换按钮；新增纯中性灰 **Clay 雕塑审查模式**（`?debug=clay`，自动切换中性灰灯光、中性 AO 与中性接触阴影）。
2. **16-bit 高精度法线 + 按器官分块按需加载预烘焙** (`scripts/prebake_organs.mjs`, `src/organ-lab/lib/prebaked.js`, `src/organ-lab/lib/geometryIO.js`)
   - 预烘焙法线由 `Int8` 升级为 `Int16` 归一化属性，彻底消除大曲率曲面高光断层。
   - 原 `50.5 MB` 单体 `organs.bin` 拆分为 25 个独立器官分块（`public/organ-lab/prebaked/organs/<id>.bin`，`version: 2`，向下兼容 `v1`），首屏加载量从 50 MB 降至 ~1.4–2.3 MB。
3. **曲面贴合扫掠引擎 + TAA 修复 + 冷暖四点影棚布光** (`src/organ-lab/heart/heartGeometry.js`, `src/post/taaPass.js`, `src/post/composer.js`, `src/organ-lab/lib/studioEnv.js`, `src/organ-lab/main.js`)
   - `sweepTube` 新增 `projectDense`（逐环 SDF 贴面投影）、`alignSdf`（按宿主法线防翻转贴面标架）、`aspect`（扁带/椭圆截面）与 `buryStart/buryEnd/taperStart/taperEnd`（首尾渐细平滑潜入）。
   - 修复 `TAARenderPass` 确定性导出末样本深度错位 Bug，接触阴影升级为 12 步软累积；新增均衡冷白背侧光 `backFill`，彻底解决所有器官背面过暗发焦红问题。

---

## 二、四大标杆器官「Builder + 独立 Critic Subagent」三轮对抗精修战绩

严格依据 [VISUAL_CRITIQUE_RUBRIC.md](VISUAL_CRITIQUE_RUBRIC.md)（独立 Critic 盲审，只看渲染图板与量化指标、禁看代码，通过线：6 维全 ≥ 2.5/3.0 且 0 一票否决）：

| 器官 | Round 1 | Round 2 | Round 3（终审） | 关键精修突破 | 终审面数 / 构建耗时 |
|---|---:|---:|---:|---|---|
| **Heart** | 1.95 (FAIL) | 2.50 (NEAR) | **2.62 (ALL PASS)** | 钝圆斜锥心尖、深雕房室/室间沟平齐嵌脂、动脉圆锥与主动脉弓/肺静脉根部喇叭口圆角融合、冠脉分支逐环贴壁渐细潜入、心肌螺旋纤维 | 127,084 tris / 1.81s |
| **Brain** | 1.57 (AF) | 2.35 (R3) | **2.63 (ALL PASS)** | 悬空基底/椎动脉 100% 严格贴壁嵌合、删除紫色水母裙边、1.33:1 卵圆非对称全脑网格、贯通额枕极光滑纵裂（0 锯齿）、细密清晰小脑叶纹、脑桥延髓沟 | 188,780 tris / 1.83s |
| **Liver** | 1.52 (AF) | 2.22 (R3) | **2.58 (ALL PASS)** | 超薄双层腹膜镰状韧带 + 顶面无缝 Y 形冠状韧带扇、锐润前下缘、背面真实脏面（H 沟/尾状叶/方叶/肾与结肠压迹/包覆 45% 的腔静脉沟）、28° 斜向肝门三联 | 89,908 tris / 1.28s |
| **Lungs** | 1.45 (FAIL) | 2.18 (R3) | **2.57 (ALL PASS)** | 取消前壁黑洞戳管归位内侧纵隔肺门、双肺重构为一体连续圆锥实质直接锐雕斜裂/水平裂（0 双壳台阶）、3D Voronoi 多边形次级肺小叶网纹、中空深邃气管腔与修薄软骨环 | **95,560 tris (-61%) / 1.26s (-69%)** |
| **全组均分** | **1.62** | **2.31** | **2.60 (+0.98)** | **全部 4/4 器官 6 维全过线，0 一票否决，0 Console Errors** | **总计 25 器官 49.8 MB 分块** |

---

## 三、视觉验证产物索引

- 前后对比图板（Baseline vs Wave 2 Round 3）：
  - `exports/review/wave2_r3/compare_heart.jpg` · `sheet_heart.jpg`
  - `exports/review/wave2_r3/compare_liver.jpg` · `sheet_liver.jpg`
  - `exports/review/wave2_r3/compare_brain.jpg` · `sheet_brain.jpg`
  - `exports/review/wave2_r3/compare_lungs.jpg` · `sheet_lungs.jpg`
- 全 26 器官（含运行时 Canvas 虹膜 `eye`）冒烟图鉴总览：
  - `exports/review/all26_smoke/sheet_all26.jpg`


---

## P0 Micro-Anatomy & Physiology Carriers（2026-12-27）

按照“权威图谱调研 → 详细建模提示词规范（[P0_MICRO_SPEC.md](P0_MICRO_SPEC.md)）→ 程序化实现 → 多轮独立 Critic 盲审”流程，新增 **`micro`（微解剖与机制）** 分区及 4 个高复用动态载体（图鉴总数 `26 → 30`）：

- **`artery_cutaway`（动脉剖面与管腔）**：`src/organ-lab/organs/artery_cutaway.js` — 阶梯洋葱剖面（外膜 + 2–3 级分支滋养血管网 / 厚实中膜平滑肌 / 纤薄波纹内外弹力膜 / 内膜内皮）+ 双凹红细胞流 + `load` 驱动血压搏动与温和琥珀脂质垫/代谢微粒
- **`blood_vessel`（微循环与血细胞）**：`src/organ-lab/organs/blood_vessel.js` — 通长双层内皮-基底膜剖窗管 + 背面网状纤维 + 严格贴附背壁的扁平周细胞 + 双凹红细胞/氧球/平滑白细胞（强制避让防穿模）/血小板 + `load` 驱动贫血稀疏苍白化
- **`skin_block`（皮肤三层切块）**：`src/organ-lab/organs/skin_block.js` — OpenStax Fig 5.2 比例立体切片（表皮各向异性皮纹 + 毛囊漏斗口 + 汗孔微凹 / 真皮乳头咬合与曲线血管袢 / 梨形毛球与连续主毛干 / 皮脂腺 / 立毛肌 / 汗腺贯通顶面 / 帕西尼小体 / 不规则皮下脂肪小叶与纤维隔膜）+ `load` 驱动屏障刺激信号粒子
- **`alveolus`（肺泡气体交换）**：`src/organ-lab/organs/alveolus.js` — 细支气管与淡灰蓝 C 型软骨半环 + 葡萄簇完整左肺泡囊（15 条蓝→紫→红曲面贴合毛细血管网篮）+ 薄壁蜂窝剖面右肺泡囊与Ⅱ型肺泡细胞 + 腔内 O₂/CO₂ 双向扩散 + `load` 驱动肺动脉高压收紧

### 核心管线改进
- `src/organ-lab/lib/organMaterial.js`：为 `clearcoatNormal` 增加 `#ifdef USE_CLEARCOAT` 守卫，支持无 clearcoat 的动态粒子材质安全接入 `enhanceOrganicMat`（彻底修复动态 `InstancedMesh` 在 `Clay` 审查模式下的杂色泄露）。
- `src/organ-lab/organs/index.js`、`src/organ-lab/main.js`、`src/organ-lab/lab.css`、`index.html`：新增 `category: 'micro'` 左侧栏分组与中英文切换、支持 `meta.dynamic` 与 `meta.update(group, time, load)` 确定性钩子、`countTris()` 支持 `InstancedMesh`、顶栏计数更新为 `XX / 30`。
- `scripts/prebake_organs.mjs`：将 4 个动态微解剖载体加入 `SKIP`（与 `eye` 一致，由主线程实时构建以保留动态实例）。

### 独立 Critic 盲审得分轨迹（`p0_r2 → p0_r4 → p0_r5`）
| 载体 | `p0_r2` | `p0_r4` | `p0_r5` | Tris / Build | `top_cs` | `back_cs` | `close_hi` | AF |
|---|---:|---:|---:|---|---:|---:|---:|---|
| `artery_cutaway` | 1.87 (AF) | 2.25 | **2.32** | 81,816 / 615 ms | 39.8 | 35.9 | 0.0000 | **0 AF** |
| `blood_vessel` | 1.50 (AF) | 2.33 | **2.47** | 41,136 / 78 ms | 39.7 | 29.3 | 0.0000 | **0 AF** |
| `skin_block` | 1.72 (AF) | 1.95 (AF) | **2.38** | 65,736 / 167 ms | 32.6 | 34.0 | 0.0000 | **0 AF** |
| `alveolus` | 1.47 (AF) | 1.95 (AF) | **2.27** | 90,436 / 1,127 ms | 29.7 | 30.7 | 0.0000 | **0 AF** |

- 平均分：`1.64 → 2.12 → 2.36 (+0.72)`；4/4 Clay 纯净无泄色；28/28 视图 `contrastStd ≥ 29.3`；**0 Console Error / 0 AF**。
- 生产构建：`npm run build` 成功（927ms）。
- 本地渲染图板（git-ignored）：`exports/review/p0_r5/sheet_*.jpg`、`exports/review/p0_states/sheet_p0_states.jpg`。

### 后续 P1 精修 Backlog
- `artery_cutaway`：缩短 IEL/EEL 轴向阶梯外露长度（避免视觉误判为壁厚偏宽）、柔化中膜斜向色带过渡。
- `blood_vessel`：合并管腔粒子/细胞实例化压低 draw call，微增两端切面分界环对比。
- `skin_block`：方块 12 条棱微倒角、柔化背面竖向微血管线。
- `alveolus`：进一步平滑背面肺泡上肩轻微折面、削薄右剖面切壁厚并优化构建耗时至 `≤ 500 ms`。


---

## P0 `p0_r6` 精修签收 + P1 生理叠加层（2026-12-27）

### 1. P0 四大载体 `p0_r6` 最终盲审结果（正式冻结基线）
| 载体 | `p0_r2` | `p0_r5` | `p0_r6` | `tris` / `top_cs` / `back_cs` | AF | 签收 |
|---|---:|---:|---:|---|---|---|
| `artery_cutaway` | 1.87 (AF) | 2.32 | **2.50** | 84,696 / 39.8 / 35.9 | 0 | ✅ 达标签收 |
| `blood_vessel` | 1.50 (AF) | 2.47 | **2.50** | 42,096 / 39.7 / 30.0 | 0 | ✅ 达标签收 |
| `skin_block` | 1.72 (AF) | 2.38 | **2.38** | 65,736 / 32.6 / 34.0 | 0 | ✅ 基线签收 |
| `alveolus` | 1.47 (AF) | 2.27 | **2.33** | 85,488 / 29.8 / 30.7 | 0 | ✅ 基线签收 |

- **全局硬门槛**：0 报错、0 AF、4/4 Clay 纯净无泄色、28/28 视图 `contrastStd ≥ 29.8`、`highlightShare ≤ 0.005`。

### 2. P1 生理/病理叠加层（复用现有 5 个预烘焙器官，零体积膨胀）
新增通用 `meta.initStateRig(group)` + `meta.updateState(group, time, load)` 钩子（`src/organ-lab/main.js`），静态几何保持 v2 分块 `.bin` 秒开，叠加层仅在 `load > 0.05` 时确定性显示并接入 `enhanceOrganicMat`（Clay 模式下 100% 纯灰）：
- **`bone`（骨质疏松）**：股骨颈/头椭圆皮质开窗 + 44 根应力轨迹海绵骨小梁（`load` 越高越稀疏、越细）。
- **`liver`（脂肪肝）**：膈面 52 颗互质随机散点琥珀金脂滴渐进浮现（修复早期对角珠串）。
- **`joint`（痛风/高尿酸）**：内外侧半月板前隙 30 枚半透明琥珀尿酸钠针状结晶簇。
- **`heart` & `lungs`（肺动脉高压）**：肺动脉干与双侧肺门前缘脉冲式温和琥珀压力波环。


---

## P1 生理叠加层 v2 精修签收（2026-12-27）

全面升级 4 大 P1 生理/病理叠加层（复用现有 5 个预烘焙分块器官，零体积膨胀，Clay 模式 100% 纯净，**0 Console / WebGL Errors**），并新增底部交互滑块 `#stateBar` 与右心 ↔ 双肺联动跳转按钮：

- **共享联动与光晕修复**：新增 `src/organ-lab/lib/phCoupling.js`（统一 `phBpm(load) = 62 + 52 * load` 与传导延迟 `PH_DELAY`）；升级 `src/organ-lab/effects.js`（带 `hasStateRig` 的器官大幅收柔前置外发光与补光，且 `lungs` 烟尘仅在显式 `trigger('smoke')` 时开启，彻底消除肺动脉高压画面中的烟尘炭斑）。
- **`bone`（骨质疏松 · Ward's 三角骨小梁开窗）**：基于 `femurSdf` 贴面建模凹陷碗状深暖骨髓腔（修复绕序至 `+Z`）+ 双倒角皮质骨切边 + 主压/主张双组弧形应力骨小梁与节点（`load=0.18` 致密健康、`load=0.88` 中心 Ward's 三角明显镂空变细断裂）。
- **`liver`（脂肪肝色调 · 弥漫大理石脂变）**：移除硬边圆形贴片，兼容预烘焙归一化 `Uint8Array` 与实时 `Float32Array` 顶点色；以健康肝均值比例保留原始立体 AO，叠加多尺度 3D FBM 暖金赭石大理石纹（`#cc8a4e → #e6b262 → #f6d784`），并用特征色精准保护翠绿胆囊与韧带血管（无矩形残边）。
- **`joint`（痛风 / 高尿酸 · 放射状尿酸钠单晶簇）**：5 处前侧半月板/软骨缘沉积锚点 + 六方锐利针晶星芒簇 + 径向羽化滑膜暖晕 `Sprite`（零硬边圆泡）。
- **`heart` & `lungs`（右心-肺动脉高压同频同相联动）**：
  - `heart`：沿真实 `VESSELS.pulmonaryTrunk` 中心线与半径渐变的扩张外晕袖（`[0.16..0.94]` 两端渐细）+ 4 道垂直前传压力波环 + LPA/RPA 分叉口袖环 + 单枚羽化 RV 负荷暖晕 `Sprite`。
  - `lungs`：无烟尘干净双肺 + `rightLungSdf/leftLungSdf` 精准吸附的肺内小动脉阻力树 + 滞后 `PH_DELAY.hilum`（0.15s）同相前传双侧肺门压力波环。
- **验证产物（git-ignored）**：`exports/review/p1_v3/sheet_p1_v2.jpg`、`exports/review/p1_v3/sheet_p1_v2_close.jpg`、`exports/review/p1_v3/sheet_liver_fix.jpg`、`exports/review/p1_v3/ui_heart_statebar.jpg`。
