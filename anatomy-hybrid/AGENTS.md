# AGENTS.md · anatomy-hybrid

> 混合人体模型（Anatomy Studio 玻璃皮 + 骨骼 + Haola Organ Lab 摆位器官）。纯程序化单器官工程位于上一级仓库根目录 [`../README.md`](../README.md)。

## 关键事实

- **男性 (`?sex=male`, 默认)**：**18** 个器官（含 `prostate`、`spine`、`joint`、`bone`）；署名见 [`NOTICE.md`](NOTICE.md)（BodyParts3D 4.0 CC BY 4.0 + Haola Organ Lab）。
- **女性 (`?sex=female`)**：**20** 个器官（含 `breasts`、`uterus`、`cervix`、`spine`、`joint`、`bone`）；署名见 [`NOTICE.md`](NOTICE.md)（HuBMAP HRA + BoneHub/VHF CC BY 4.0 + Haola Organ Lab）。
- **负荷动态 (`--load 0..1`)**：本工程已移植 `liver`（脂肪肝）、`heart` / `lungs`（肺动脉高压联动）。`bone` / `joint` 负荷态与 4 个 P0 微观载体见仓库根目录 [`../README.md`](../README.md)。
- **单复数/中文别名容错**：URL 参数（`organ`/`solo`/`fly`/`states`）和 `scripts/export_plates.py` 均兼容单数、复数及中文名（如 `kidney` = `kidneys` = `双肾`，`lung` = `lungs` = `肺`）。

## 最常用命令

```bash
# 查全部可用 ID / 参数 / 署名（无需启动浏览器）
python scripts/export_plates.py --describe

# 启动服务
npm run dev   # http://127.0.0.1:5199/

# 常用导出
python scripts/export_plates.py --sex male --view full --body glass --bg dark --organs "" --states "liver:warn,lungs:warn,heart:ok" --dimOthers 0.12 --out exports/states
python scripts/export_plates.py --sex female --view full --body both --bg transparent --organs all --out exports/plates_female
python scripts/export_plates.py --sex male --shot fly --organ heart --seq --dur 1.5 --fps 30 --out exports/fly
```

## 视觉纪律

- **全身定位**保留骨骼（`--body both`）；**单器官无遮挡特写**优先直接用仓库根目录 [`../README.md`](../README.md) 的纯净程序化器官，不必强行依赖隐藏肋骨。
- 深色背景（如蓝黑科学风）建议导出 `--bg dark --body glass`；浅暖背景（如绘本风）建议 `--bg light --body both`。
