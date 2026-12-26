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
