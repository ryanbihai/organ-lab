# Haola · Organ Lab · 拟真人体器官图鉴（中文说明）

*又名 **Haola Organ Lab**，由 [北京好啦科技有限公司（Haola）](https://www.ihaola.com.cn/) 开发与维护。*

[English README](README.md) · 在线体验：<https://ryanbihai.github.io/organ-lab/>

**30 个程序化 3D 人体模型（26 个宏观器官 + 4 个微解剖与生理机制动态载体），100% 代码生成，浏览器实时渲染。** 不下载任何模型、贴图或第三方素材——由 SDF（有向距离场）+ Marching Tetrahedra 网格化、Catmull-Rom 扫掠管与顶点着色生成，配备 **Triplanar 11 类组织微纹理 + 光感次表面散射**，支持 **Vinyl 软胶科普风 ↔ Clinical 医学影棚湿润 PBR** 双风格实时切换及纯灰 **Clay** 素模审查模式。

![banner](docs/assets/banner.jpg)

<p align="center">
  <img src="docs/assets/showcase-4x3.gif" width="560" alt="Organ Lab v2 30 模型程序化 3D 展示" />
</p>
<p align="center">
  <strong>v1.1.0 历史高清宣传成片（带配乐）：</strong>
  <a href="https://github.com/ryanbihai/organ-lab/releases/download/v1.1.0/organ-lab-showcase-4x3-1440x1080.mp4">4:3 横屏 (1440×1080)</a> ·
  <a href="https://github.com/ryanbihai/organ-lab/releases/download/v1.1.0/organ-lab-showcase-3x4-1080x1440.mp4">3:4 竖屏 (1080×1440)</a> ·
  <a href="https://github.com/ryanbihai/organ-lab/releases/download/v1.1.0/organ-lab-showcase-1080x1920.mp4">9:16 竖屏 (1080×1920)</a>
</p>
<p align="center"><img src="docs/assets/demo-orbit.gif" width="340" alt="新版心脏环绕搏动循环展示" /></p>

## 功能

- **30 个程序化模型（共 ~3.1M 三角面）**：26 个宏观器官 + **4 个 P0 微解剖与机制动态载体**（`artery_cutaway` 动脉剖面、`blood_vessel` 微循环血细胞、`skin_block` 皮肤三层切块、`alveolus` 肺泡气体交换）。
- **P1 生理/病理叠加层（零分块体积膨胀）**：点击底部 `#stateBar` 滑块（`0%–100%`）或 URL `?load=0.85` 即可把抽象体检指标具象化——**骨质疏松**（股骨 Ward's 三角骨小梁稀疏开窗）、**脂肪肝**（暖金赭石 3D FBM 大理石纹脂变）、**痛风**（膝关节放射状六方尿酸钠针晶星芒簇）、**右心 ↔ 双肺肺动脉高压**（同频同相脉动联动）。
- **双风格 + Clay 素模审查模式**：顶栏一键或 `?style=vinyl|clinical` 实时切换温润软胶风 ↔ 医学影棚湿润 PBR，`?debug=clay` 剥离色彩专检轮廓与法线。
- **按器官拆分 Int16 预烘焙分块**：`npm run prebake` 输出 25 个独立器官分块（首屏降至 ~1.4–2.3 MB，告别 50.5 MB 单体文件）。
- **两种用法**：
  - *图鉴*：单器官查看 + 6 个经典视角（前面观 / 后面观 / 左前 45° / 右前 45° / 顶部观 / 特写）。
  - *竖屏视频机位* `hero` / `close`：按 1080×1920（9:16）求解——主体投影占画面 60–64%、中心落在纵向 41.5%，下方留给字幕（安全区 y ≥ 1490 px 无遮挡）。
- **212 个中文解剖锚点**：`getAnchors()` 返回像素 / 归一化坐标、3D 世界坐标和可见性（射线遮挡检测）；`showAnchors(true)` 显示圆点，`showLabels(true | [ids])` 显示奶油底圆角标签 + SVG 引线（左右两列自动避让）。各器官锚点 id 与中文名见 [`public/organ-lab/hra-map.json`](public/organ-lab/hra-map.json) 的 `organs` 字段。
- **负荷表达层（科普用，非病灶、非诊断）**：`setLoad(0..1)` 呈现暖黄外发光、暖色补光与呼吸/心跳加速；`trigger(name)` 触发机制动效——`flow`（颈动脉血流脉冲）、`beat`（心跳节律 62→114 bpm）、`supply`（大脑皮层供血脉冲）、`smoke`（沿气管→支气管的吸入烟尘）、`scanSweep`（通用金色扫描环，对应「做哪项检查」）。**刻意不表现结节、斑块、肿瘤等病灶形态，也不用异常红。**
- **确定性时间轴**：`seek(t)` 把所有动效（呼吸、心跳、粒子、扫描环、运镜）写成 t 的纯函数，零随机数；同一 t 的两次截图逐字节一致。`onFrame(cb)`、`play()`、`pause()`。
- **运镜预设**：`setShot({type: 'pushIn' | 'orbit' | 'tiltUp', dur, loop, amplitude, amount, t0})`。
- **视频底图能力**：`?ui=0&portrait=1&organ=…&view=hero` 直达干净机位；`?bg=fef7e4`（四角像素精确 #fef7e4）或 `?bg=transparent`（RGBA 透明）；`scripts/export_plates.py` 批量导出 1080×1920 / 2160×3840 / 透明底 / 逐帧序列。
- **快速加载**：`npm run prebake` 把所有器官烘焙成紧凑二进制（`organs.bin`，50.5 MB，索引化 + 法线/颜色量化）；缺失时自动回退到 Worker 线程构建，再回退主线程同步构建。
- **HRA 映射表**：`public/organ-lab/hra-map.json`——23 个健康科普主题（脑卒中、冠心病、肺癌、胃癌、食管癌、肝癌、肠癌、甲状腺癌、乳腺癌、宫颈癌、前列腺癌、膀胱癌、肾癌、骨相关，以及听力与耳部健康、鼻咽与咽喉健康、口腔健康、胰腺与血糖代谢、脾脏健康、淋巴结与免疫、脊柱与骨骼健康、膝关节与骨关节健康、卵巢与附件健康）→ 器官 → 默认机位 → 锚点 → 默认负荷动效 → 示例 URL。
- **PBR 材质（全部对象一致）**：`lib/organMaterial.js` 为 6 类组织（tissue / vessel / fat / bone / gloss / sclera）程序化生成可平铺的**法线贴图**与**粗糙度贴图**（256×256 DataTexture，零外部资源），统一挂到 `MeshPhysicalMaterial.normalMap / roughnessMap`；心脏、眼虹膜与预烘焙 / Worker 重建的每个网格都会补齐 UV 并应用同一套增强。叠加物体空间湿润度 / 色彩斑驳 / 边缘透光（伪 SSS）与 `ior / specularIntensity / envMapIntensity`；`lib/studioEnv.js` 生成半浮点 **HDR 暖色摄影棚环境贴图**（多块 HDR 柔光箱 → PMREM 逐级粗糙度预滤波），提供物理精确的镜面反射，只参与镜面 IBL（保持糖果色板不被环境冲淡）。全部是顶点位置 / 贴图坐标的纯函数，`seek(t)` 逐帧确定。
- **AAA 渲染管线**：`src/post/taaPass.js` + `composer.js` —— ① 抖动子像素场景渲染 → **TAA 时间抗锯齿**（深度重投影 + 3×3 方差裁剪 + 相机快速移动自动收紧混合；`seek(t)` / 逐帧导出用 8/4 样本抖动累积，同一 t 逐字节一致）；② **屏幕空间接触阴影**（沿主光方向 10 步深度射线，软衰减 + 暖色阴影染色）；③ N8AO 环境光遮蔽（半分辨率 + 深度感知上采样）；④ 6 级 mipmap **柔和 Bloom**；⑤ **ACES Filmic 电影级色调映射** + 轻微提饱和 / 对比 + 暗角 + 细腻胶片颗粒（确定性出图自动关闭颗粒）；⑥ 透明 WebGL 画布 + CSS 背景层：奶油渐变 / `#fef7e4` / 透明底精确呈现，且 Bloom 不再被亮背景冲淡。每帧只更新一次阴影贴图（2048/1024/512），降低分辨率与采样开销。
- **画质分档**：`?quality=high|balanced|low`（默认按 GPU 自动判定：软件渲染→`low`；集显→`balanced`：半分辨率 8 采样 AO + 4 样本确定性 TAA + 接触阴影 + 1024 阴影、像素比≤1.5 且持续掉帧时按 0.85 步进自适应降到 0.5×；独显 / Apple Silicon→`high`：全分辨率 16 采样 AO + 8 样本确定性 TAA + 接触阴影 + 2048 阴影）。`?dpr=` 固定像素比上限并关闭自适应；`?exposure=` / `?envi=` 可调曝光与环境反射强度。
- **其他**：`?dpr=` 像素比上限、`setGender()` / `?gender=` 在图鉴左栏隐藏异性专属器官（乳腺/子宫/宫颈 ↔ 前列腺，默认全部显示）。

<p align="center"><img src="docs/assets/features_row.jpg" width="760" alt="Clay/Vinyl/Clinical 三连材质对比、P1 生理叠加层（骨质疏松/脂肪肝/痛风）与引线标注" /></p>
<p align="center"><img src="docs/assets/fx_row.jpg" width="760" alt="4 个 P0 微解剖与机制载体：动脉剖面、微循环血细胞、皮肤三层切块、肺泡气体交换" /></p>

## 快速开始

```bash
npm install
npm run prebake     # 推荐：生成 public/organ-lab/prebaked/organs.bin（约 20 s）；不跑也能用（回退 Worker/主线程构建，只是首次慢）
npm run dev         # http://127.0.0.1:5173/
npm run build       # 生产构建到 dist/（相对路径 base，可部署到任意子路径）
```

需要 Node 20+ 与支持 WebGL2 的浏览器。

示例 URL：

| 目的 | URL |
|---|---|
| 普通图鉴 | `/` |
| 竖屏 hero 干净底图 | `/?ui=0&portrait=1&organ=carotid&view=hero` |
| 子宫附件区竖屏特写 | `/?ui=0&portrait=1&organ=uterus&view=adnexa` |
| 中文标注 + 负荷层，定格在 0.8 s | `/?ui=0&portrait=1&labels=1&organ=carotid&view=hero&load=0.7&t=0.8` |
| 透明底特写 | `/?ui=0&portrait=1&organ=heart&view=close&bg=transparent` |
| orbit 运镜 | `/?ui=0&portrait=1&organ=brain&view=hero&shot=orbit&dur=4` |
| #fef7e4 纯色底 | `/?ui=0&portrait=1&organ=lungs&view=hero&bg=fef7e4` |

### URL 参数

| 参数 | 取值 | 说明 |
|---|---|---|
| `style` | `vinyl` `clinical` | 切换软胶科普风 ↔ 医学影棚湿润 PBR |
| `debug` | `clay` | 纯中性灰雕塑泥审查模式（专检轮廓、接缝与法线） |
| `organ` | 器官 id（默认 `heart`） | 显示哪个器官 |
| `view` | `front` `back` `left34` `right34` `top` `close` `hero` `adnexa` | 经典视角；`hero` 恒为竖屏机位；`close` / `adnexa`（子宫附件区局部特写）仅在 `portrait=1` 下表示竖屏预设，普通横屏下 `close` 仍是经典「特写」 |
| `portrait` | `1` | 把页面变成居中的 9:16 舞台（任意窗口尺寸可预览） |
| `ui` | `0` | 隐藏全部界面 |
| `bg` | `fef7e4` · `transparent` · `RRGGBB` | 纯色底 / RGBA 透明 / 默认奶油渐变 |
| `labels` | `1` 或 `id,id` | 中文引线标签（全部或指定锚点） |
| `anchors` | `1` | 显示锚点圆点 |
| `load` | `0..1` | 负荷层（暖黄外发光 + 机制动效） |
| `shot` | `pushIn` `orbit` `tiltUp` | 运镜，可配 `dur` `amp` `amount` `loop` `t0` |
| `t` | 秒 | 定格确定性时间轴（进入暂停态） |
| `quality` / `dpr` | `low` `balanced` `high` / 数字 | 画质档（默认按 GPU 自动判定）/ 像素比上限（固定后关闭自适应） |
| `gender` | `female` `male` | 图鉴左栏隐藏异性专属器官 |

### JavaScript API（`window.__organLab`）

| API | 说明 |
|---|---|
| `setOrgan(id, view?)` / `setOrganAsync(id, view?)` | 切换器官（异步版在几何就绪后 resolve） |
| `setView(v)`、`setPortrait(on)`、`setPortraitPreset(organId, 'hero'\|'close')` | 机位 |
| `getAnchors()` | `[{ id, name, x, y, nx, ny, world:[x,y,z], visible, inFrame, occluded }]` |
| `showAnchors(bool)`、`showLabels(true \| [ids])` | 圆点 / 中文标签 |
| `setLoad(0..1)`、`trigger(name, opts)`、`reset()` | 负荷层（`flow` `beat` `supply` `smoke` `scanSweep`） |
| `seek(t)`、`setTime(t)`、`play()`、`pause()`、`onFrame(cb)` | 确定性时间轴 |
| `setShot({type, dur, loop, amplitude, amount, t0})` | 运镜 |
| `setCameraPose({pos, target, fov})`、`getCameraPose()`、`camera`、`scene`、`renderer` | 相机 / 场景直接控制 |
| `setBackground('default' \| '#rrggbb')`、`setQuality('low' \| 'high')`、`setGender(...)` | 显示选项 |
| `state()`、`stats()`、`details()`、`stage()`、`hideUI()`、`showUI()`、`setAutoRotate(bool)` | 状态查询与辅助 |

## 新增：4 个 P0 微解剖与机制载体

浏览器端实时构建的动态确定性模型，专用于具象化抽象体检指标：

| # | id | 名称 | 覆盖科普概念 | 锚点 |
|---|---|---|---|---:|
| 27 | `artery_cutaway` | 动脉剖面 | 血压 / 血管壁三层结构 / 血脂与血糖 | 8 |
| 28 | `blood_vessel` | 微循环与血细胞 | 贫血 / 血氧运输 / 白细胞与血小板 | 8 |
| 29 | `skin_block` | 皮肤三层切块 | 皮肤屏障 / 皮纹 / 毛囊皮脂与汗腺 | 9 |
| 30 | `alveolus` | 肺泡气体交换 | 血氧交换 / 毛细血管网篮 / 肺动脉高压 | 8 |

## 26 个宏观器官

| # | id | 名称 | 关键结构 | 三角面 | 锚点 |
|---|---|---|---|---:|---:|
| 01 | `brain` | 大脑 | 连续卵圆整体（中线无缝）+ 顶部大脑纵裂 + 脑回沟回场 + 外侧沟 + 颞叶分区 + 小脑叶片 + 脑干 + 脑底 Willis 环（椎-基底动脉、颈内动脉、大脑前/中/后动脉与交通支）+ 垂体与垂体柄 | 205,362 | 10 |
| 02 | `eye` | 眼 | 巩膜 + 贴面细血管 + 放射纹理虹膜/瞳孔贴图 + 透明角膜 + 视神经断端 + 6 条眼外肌 + 后极眼底开窗（视网膜、视神经盘、黄斑 / 中心凹、上下颞侧血管弓） | 28,642 | 11 |
| 03 | `ear` | 耳 | 耳廓（耳轮 / 对耳轮 / 耳甲腔 / 耳屏 / 耳垂）+ 外耳道 + 斜置鼓膜 + 听小骨链（锤骨 / 砧骨 / 镫骨）+ 前庭与三个半规管 + 耳蜗螺旋 + 听神经 / 咽鼓管断端 | 27,540 | 8 |
| 04 | `nasopharynx` | 鼻咽与咽喉 | 矢状剖面块：鼻腔（上 / 中 / 下鼻甲）+ 鼻咽（咽鼓管咽口）+ 软腭与悬雍垂 + 口腔 + 口咽（腭扁桃体）+ 会厌 + 喉腔（室带 / 声带）+ 气管上段软骨环 | 134,268 | 8 |
| 05 | `oral` | 口腔与牙齿 | 磨牙冠状剖面：牙冠双牙尖（牙釉质）+ 阶梯切面露出牙本质层与牙髓腔 / 根管 + 双牙根 + 牙龈袖口 + 牙槽骨 | 225,668 | 8 |
| 06 | `thyroid` | 甲状腺 | 离体蝴蝶形腺体（左右侧叶 + 峡部 + 锥状叶）+ 分叶颗粒 + 4 枚甲状旁腺 | 120,416 | 6 |
| 07 | `carotid` | 颈动脉 | 颈总 → 颈动脉窦 → 颈内；颈外动脉及 4 组分支；颈内静脉 + 侧支；迷走神经；断端管壁环 + 管腔 | 54,278 | 7 |
| 08 | `heart` | 心脏 | 左右心室/心房与心耳、主动脉弓及三支、肺动脉干与分支、上下腔静脉、四支肺静脉、心外膜脂肪与冠状血管 | 131,136 | 9 |
| 09 | `lungs` | 肺 | 右肺三叶 / 左肺两叶（斜裂+水平裂、心切迹、小舌）+ 11 节 C 形气管软骨环 + 隆突/支气管断端 + 肺门血管/淋巴结/肺韧带 | 247,236 | 10 |
| 10 | `breast` | 乳腺 | 半球剖面：皮肤环与切缘 + 乳晕软丘/蒙氏结节/乳头 + 11 个浆果簇腺叶（逐颗独立圆球）+ 包膜 + 11 条输乳管 + 脂肪床 | 203,428 | 7 |
| 11 | `esophagus` | 食管 | 离体管状：咽食管交界漏斗 → 贲门斜切口；三处生理性狭窄；纵行肌条纹；上下断端管腔 | 20,920 | 6 |
| 12 | `stomach` | 胃 | J 形胃底/体/窦/幽门鼓环 + 食管断端纵行皱襞 + 十二指肠球部/降部断端 + 大弯分叶脂肪条 + 贴面血管线 | 87,050 | 9 |
| 13 | `liver` | 肝 | 右叶穹隆 + 左叶薄楔 + 镰状韧带/肝圆韧带 + 肝门四管断端 + 下腔静脉切口 + 胆囊底 | 81,760 | 8 |
| 14 | `gallbladder` | 胆囊 | 梨形胆囊 + 海斯特螺旋襞胆囊管 + 肝总管/胆总管主干 + 肝管侧支短桩 | 68,540 | 7 |
| 15 | `pancreas` | 胰腺 | 胰头（含钩突）+ 胰颈 + 胰体 + 细尖胰尾 + 分叶颗粒表面 + 前表面主胰管 + 胆总管断端 | 71,884 | 7 |
| 16 | `spleen` | 脾脏 | 蚕豆形脾脏：隆起的膈面 + 上缘 2 个脾切迹 + 内侧脾门凹湾 + 脾动脉 3 支 / 脾静脉 2 支 | 82,908 | 8 |
| 17 | `lymph` | 淋巴结 | 豆形剖面：被膜 → 皮质 → 髓质阶梯切面 + 6 枚淋巴滤泡 + 放射状小梁 + 淋巴门输出淋巴管 + 凸侧 4 条输入淋巴管 | 157,074 | 7 |
| 18 | `intestine` | 肠道 | 大肠门框 + 28 节结肠袋 + 结肠带 + 盲肠/阑尾 + 6 层波浪小肠 + 回盲瓣 | 54,264 | 11 |
| 19 | `kidney` | 肾 | 蚕豆形肾 + 肾上腺 + 肾静脉/肾动脉分支 + 肾盂输尿管 + 肾窦脂肪 | 109,434 | 8 |
| 20 | `uterus` | 子宫 | 倒梨形宫体/宫底 + 宫颈两唇 + 阴道袖口剖面 + 双侧输卵管/伞端 + 卵巢 + 韧带 + 附件区竖屏特写机位（`view=adnexa`） | 125,452 | 10 |
| 21 | `cervix` | 宫颈 | 宫颈阴道部圆顶 + 漏斗状外口/宫颈管 + 阴道穹隆袖口 4 圈皱襞 | 124,444 | 5 |
| 22 | `bladder` | 膀胱 | 倒梨形膀胱 + 脐尿管索 + 前壁圆形展示窗（黏膜皱襞/膀胱三角/输尿管口/尿道内口）+ 输尿管/尿道断端 | 112,082 | 9 |
| 23 | `prostate` | 前列腺 | 栗子形腺体 + 正中纵沟 + 双侧精囊球簇 + 输精管末端 + 尿道上下断端 | 68,760 | 8 |
| 24 | `spine` | 脊柱 | 4 节椎骨节段（椎体 + 椎弓根/椎板 + 棘突 + 横突 + 关节突）+ 3 枚椎间盘（中间一枚前壁开窗露出髓核）+ 脊髓 + 3 对神经根 | 204,844 | 8 |
| 25 | `joint` | 膝关节 | 前面观：股骨远端双髁 + 胫骨平台/粗隆 + 腓骨头与骨干 + 珠光关节软骨 + 内外侧 C 形半月板 + 前后交叉韧带 + 髌骨与股四头肌腱断端 | 157,190 | 8 |
| 26 | `bone` | 股骨 | 股骨头/颈 + 大小转子 + 骨干（粗线、前纵嵴）+ 内外侧髁 + 髌面 + 髁间窝 | 85,308 | 9 |
| | | **合计** | | **2,991,874** | **212** |

## 脚本

```bash
npm run prebake                                              # 重新生成 public/organ-lab/prebaked/organs.bin
python scripts/shot_organ.py --views front left34            # 图鉴截图 → exports/shots/
python scripts/shot_organ.py --organs heart --ui             # 带界面截图
python scripts/export_plates.py                              # HRA 主题器官 hero 底图 1080×1920（#fef7e4）
python scripts/export_plates.py --size 2160x3840             # 2× 高清
python scripts/export_plates.py --bg transparent             # 透明底 RGBA
python scripts/export_plates.py --organs brain --seq --shot orbit --dur 4 --fps 30   # 逐帧序列
```

Python 脚本依赖 `playwright`（总览图需要 `pillow`）：`pip install playwright pillow && playwright install chromium`。

## 目录结构

```
index.html                     唯一入口页（图鉴 + 视频机位）
src/organ-lab/
  main.js                      相机、时间轴、锚点、负荷层、背景、质量、对外 API
  organs/<id>.js               26 个器官的程序化定义（含 anchors 与元数据）
  heart/                       心脏 SDF / 血管扫掠 / 几何工具
  lib/organKit.js              SDF ↔ 网格工具箱：sdfMesh、addSweep、addCap、addTorus、paint、clayMat/solidMat 等
  lib/organMaterial.js         软胶材质 shader 增强：湿/干粗糙度斑块、微颗粒凹凸、掠射角暖色透光
  lib/studioEnv.js             半浮点 HDR 暖色摄影棚 → PMREM（物理精确镜面反射）
  lib/prebaked.js              预烘焙二进制加载（TypedArray 视图零拷贝）
  lib/geometryIO.js            Worker 传输格式 + 材质描述
  lib/organWorkerPool.js       Worker 构建池（预烘焙缺失时回退）
  worker/organWorker.js
  portrait.js                  竖屏 hero/close 机位
  effects.js                   负荷层 + 粒子（t 的纯函数）
  overlay.js                   锚点圆点 + 引线标签
  lab.css
src/post/taaPass.js           TAA 时间抗锯齿（深度重投影 + 方差裁剪）+ 屏幕空间接触阴影
src/post/composer.js          TAA → N8AO → 柔和 Bloom → ACES Filmic 色调映射 → 调色/暗角/颗粒
src/config/palette.js
public/organ-lab/hra-map.json  科普主题 → 器官 → 机位 → 锚点 → 动效 映射
scripts/prebake_organs.mjs     全部器官烘焙为紧凑二进制
scripts/shot_organ.py          图鉴截图
scripts/export_plates.py       底图 / 高清 / 透明 / 序列帧导出
docs/                          架构说明、新增器官指南、建模提示词模板
```

更多：[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)（渲染、锚点、时间轴与预烘焙格式）；[docs/ADDING_AN_ORGAN.md](docs/ADDING_AN_ORGAN.md)（新增器官步骤）。

## 全身混合人体 Demo（`anatomy-hybrid/`）

> **重要区分**：仓库根目录的 **`organ-lab` 主工程**为 **100% 纯程序化生成**（0 外部模型、0 图片贴图）。而子目录 [`anatomy-hybrid/`](anatomy-hybrid/) 是独立的**全身混合人体 Demo**，**包含第三方 CC BY 4.0 人体皮肤与骨骼外壳**（男性：BodyParts3D 4.0 © DBCLS；女性：HuBMAP HRA Female v1.10 + BoneHub Educational Atlas / Visible Human Female），提取并配准自志愿者开源项目 [Anatomy Studio](https://github.com/anaba5is/anatomy-studio)（MIT，`Copyright (c) 2026 ashemag`，基于 [Human-Atlas](https://github.com/slorksmo/Human-Atlas)），**对外宣传时请勿将该混合版标注为 `0 assets`**。

- 支持**男性（18 器官）/ 女性（20 器官）**全身定位、多器官状态高亮、`liver` / `heart` / `lungs` 负荷联动及确定性推镜转场。
- 本地运行：`cd anatomy-hybrid && npm install && npm run dev`
- 完整引用、排除项（不含 Z-Anatomy / BP4.3 / GPL 数据）、改动说明与 NLM 不背书声明：[`anatomy-hybrid/NOTICE.md`](anatomy-hybrid/NOTICE.md)。

## 参与贡献

欢迎任何形式的贡献：新增器官、改进解剖形态、补充锚点、机制动效、文档、翻译、性能与工具。先读 [CONTRIBUTING.md](CONTRIBUTING.md)，任务里带 **`good first issue`** / **`help wanted`** 标签的适合起步：

- 补齐缺失器官：血管树、喉、垂体、皮肤切面、甲状腺 / 甲旁腺细节……
- 解剖准确性校对（医学生 / 临床医生的形态意见非常有价值：开 issue 附参考图与修正草图）。
- 更多机制动效（胃蠕动波纹、肝负荷暖光、肾滤过脉冲……）。
- 英文标注 / 多语言、锚点打磨、预烘焙按器官拆包（加快首屏）。
- 视觉回归测试与 CI 冒烟测试。

## 引用与署名（How to Cite）

在产品、视频、文章或研究中引用本项目时，请保留品牌名称与链接（完整条款见 [LICENSE-ASSETS.md](LICENSE-ASSETS.md)）：

- **通用短署名（页面 / 视频片尾 / 社媒）：**
  > `3D 器官模型：Haola Organ Lab（北京好啦科技有限公司，https://www.ihaola.com.cn/）— https://github.com/ryanbihai/organ-lab（代码 MIT / 资产 CC BY 4.0）`
- **Markdown：**
  > `3D 器官模型：[Haola Organ Lab](https://github.com/ryanbihai/organ-lab)（[北京好啦科技有限公司](https://www.ihaola.com.cn/)，代码 MIT / 资产 CC BY 4.0）`

## 许可与致谢

- **版权归属**：北京好啦科技有限公司（Haola）— <https://www.ihaola.com.cn/>。
- **代码**：[MIT](LICENSE)。
- **3D 模型定义、预烘焙几何、锚点、文档与渲染图**：CC BY 4.0（见 [LICENSE-ASSETS.md](LICENSE-ASSETS.md)）。
- **商标与不背书**：**好啦**、**Haola**、**Haola Organ Lab** 未经书面许可不得用于暗示背书或商业宣传。
- **第三方**：[three.js](https://threejs.org/)（MIT）、[postprocessing](https://github.com/pmndrs/postprocessing)（MIT）、[n8ao](https://github.com/n8python/n8ao)（MIT）、[Vite](https://vite.dev/)（MIT）。
- 解剖参考：公版 *Gray's Anatomy*（1918）图版与标准解剖学资料。

## 免责声明

仅用于科普与创意可视化——风格化近似模型，**不是**医疗器械，**不构成**诊断或医疗建议。详见 [DISCLAIMER.md](DISCLAIMER.md)。