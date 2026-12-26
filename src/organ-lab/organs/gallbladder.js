// 10 胆囊 · 梨形胆囊（底 / 体 / 颈，右缘削平）+ 海斯特螺旋襞胆囊管 + 肝总管/胆总管（上下环形切口 + 暗绿管腔）+ 肝管侧支短桩
import * as THREE from 'three';
import { TAU, smin, smax, sdEllipsoid, sdRoundCone, fbm, sdfMesh, addSweep, addSphere, sstep } from '../lib/organKit.js';

const COL = {
  sac: '#6fbf86', sacLight: '#80cf95', sacNeck: '#67b67e',
  cystic: '#8fd19c', hepatic: '#8fd19c', cbd: '#86c998', stub: '#8fd19c', stubTip: '#9bd9a8',
  rim: '#e4f0cf', lumen: '#3f7a52',
};

// ---------- 胆囊囊袋 SDF：底（大梨肚）+ 体（收窄）+ 颈；右侧用软平面削直 ----------
function sacSdf(x, y, z) {
  let d = sdEllipsoid(x, y, z, -0.24, -0.61, 0.0, 0.365, 0.345, 0.31); // 胆囊底
  d = smin(d, sdRoundCone(x, y, z, -0.23, -0.54, 0.0, -0.045, 0.07, 0.0, 0.345, 0.205), 0.20); // 胆囊体
  d = smin(d, sdRoundCone(x, y, z, -0.045, 0.07, 0.0, 0.045, 0.30, 0.0, 0.205, 0.105), 0.10); // 胆囊颈
  d = smax(d, x - 0.095, 0.11); // 右缘竖直削平（软倒角）
  d += 0.010 * (fbm(x * 3.6 + 1.2, y * 3.6 - 0.7, z * 3.6 + 2.1) - 0.5) +
       0.006 * (fbm(x * 6.8 + 4.1, y * 6.8 + 2.3, z * 6.8 - 1.7) - 0.5); // 细颗粒，总幅 ≤ 0.008 < 0.4×0.02
  return d;
}

// ---------- 表面起伏 ----------
// 胆囊管：19 圈密集螺旋襞（海斯特瓣），略斜的扭绳感
const rib = (v, p) => Math.pow(0.5 + 0.5 * Math.cos(v), p);
const spiralBump = (t, a) =>
  1 + 0.40 * rib(t * TAU * 21 + 0.5 * a + 0.18 * Math.sin(a * 2 + t * 7), 0.55) +
  0.018 * Math.sin(a * 2 + t * 12);
// 主干：上段细褶，中下段环状起伏加强（约 16 圈）
const trunkBump = (t, a) =>
  1 + (0.035 + 0.095 * sstep(0.08, 0.40, t)) * rib(t * TAU * 22 + 0.25 * a + 0.25 * Math.sin(a * 2 + t * 4), 0.80) +
  0.014 * Math.sin(a * 5 + t * 26);
const stubBump = (t, a) => 1 + 0.03 * Math.sin(t * 32 + 0.5 * a);

export default {
  id: 'gallbladder',
  name: '胆囊',
  en: 'GALLBLADDER',
  detail: '梨形胆囊（胆囊底 / 体 / 颈）· 海斯特螺旋襞胆囊管 · 肝总管与胆总管（上下环形切口 + 暗绿管腔）· 肝管侧支短桩',
  anchors: [
    { id: 'fundus', name: '胆囊底', p: [-0.3, -0.66, 0.34] },
    { id: 'body', name: '胆囊体', p: [-0.15, -0.22, 0.3] },
    { id: 'neck', name: '胆囊颈', p: [0.03, 0.22, 0.12] },
    { id: 'cystic-duct', name: '胆囊管（螺旋襞）', p: [0.18, 0.52, 0.06] },
    { id: 'hepatic-duct', name: '肝总管', p: [0.47, 0.82, 0.08] },
    { id: 'common-bile-duct', name: '胆总管', p: [0.55, -0.3, 0.07] },
    { id: 'hepatic-duct-stub', name: '肝管', p: [0.62, 0.68, 0.06] },
  ],
  build() {
    const g = new THREE.Group();

    // ---- 胆囊囊袋 ----
    sdfMesh(g, sacSdf, [-0.68, -1.00, -0.44], [0.16, 0.44, 0.44], 0.021, COL.sac, {
      kind: 'parenchyma', varAmp: 0.07, varFreq: 3.4, occAmt: [0.30, 0.20], occDepth: [0.12, 0.32], name: 'gallbladder-sac',
      fn: (c, x, y, z) => {
        // 底部 / 左侧提亮（胆囊底受光区）
        const tb = THREE.MathUtils.clamp((-0.35 - y) / 0.6, 0, 1);
        const sb = THREE.MathUtils.clamp((-0.15 - x) / 0.45, 0, 1);
        c.lerp(new THREE.Color(COL.sacLight), 0.62 * THREE.MathUtils.clamp(0.6 * tb + 0.4 * sb, 0, 1));
        // 颈部略压深
        c.multiplyScalar(1 - 0.07 * sstep(0.05, 0.32, y));
        // 细斑
        const m = fbm(x * 3.1 + 0.7, y * 3.1 - 1.2, z * 3.1 + 2.0);
        c.multiplyScalar(0.95 + 0.10 * m);
      },
    });

    // ---- 胆囊颈 → 胆囊管（海斯特螺旋襞，拱形汇入主干） ----
    addSweep(g, {
      pts: [
        [0.02, 0.24, 0.0], [0.045, 0.345, 0.01], [0.10, 0.43, 0.02], [0.19, 0.495, 0.02],
        [0.295, 0.48, 0.015], [0.368, 0.40, 0.01], [0.425, 0.30, 0.0], [0.47, 0.20, 0.0], [0.505, 0.15, 0.0],
      ],
      radii: [0.085, 0.054, 0.045, 0.043, 0.043, 0.043, 0.045, 0.047, 0.052],
      color: COL.cystic, kind: 'tissue', radial: 22, segT: 200, bump: spiralBump, varAmp: 0.05, name: 'cystic-duct',
      fn: (c, x, y) => {
        // 拱顶略亮
        c.lerp(new THREE.Color('#9bd9a8'), 0.35 * THREE.MathUtils.clamp((y - 0.34) / 0.16, 0, 1));
      },
    });

    // ---- 肝总管 + 胆总管主干（上下环形切口 + 暗绿管腔） ----
    addSweep(g, {
      pts: [
        [0.458, 0.965, 0.0], [0.475, 0.86, 0.0], [0.49, 0.74, 0.005], [0.535, 0.58, 0.01],
        [0.522, 0.40, 0.015], [0.512, 0.225, 0.012], [0.516, 0.045, 0.005], [0.548, -0.13, -0.005],
        [0.585, -0.31, -0.005], [0.587, -0.49, 0.005], [0.552, -0.66, 0.02], [0.478, -0.83, 0.06],
        [0.445, -0.90, 0.11], [0.432, -0.935, 0.16],
      ],
      radii: [0.076, 0.066, 0.060, 0.057, 0.055, 0.055, 0.056, 0.056, 0.058, 0.058, 0.058, 0.060, 0.066, 0.070],
      color: COL.cbd, kind: 'tissue', radial: 22, segT: 170, bump: trunkBump,
      cutStart: true, cutEnd: true, capOpts: { rim: COL.rim, lumen: COL.lumen },
      varAmp: 0.05, name: 'common-bile-duct',
      fn: (c, x, y) => {
        // 上段（肝总管）略浅，下段略深
        c.lerp(new THREE.Color(COL.hepatic), 0.6 * sstep(0.25, 0.7, y));
        if (y < -0.35) c.multiplyScalar(1 - 0.05 * sstep(-0.35, -0.8, y));
      },
    });

    // ---- 肝管侧支短桩（右上斜伸，圆钝盲端） ----
    addSweep(g, {
      pts: [[0.50, 0.50, -0.01], [0.555, 0.585, -0.005], [0.625, 0.675, 0.0], [0.678, 0.732, 0.0]],
      radii: [0.066, 0.054, 0.048, 0.044],
      color: COL.stub, kind: 'tissue', radial: 14, segT: 26, bump: stubBump, varAmp: 0.05, name: 'hepatic-duct-stub',
    });
    addSphere(g, 0.046, [0.683, 0.737, 0.0], COL.stubTip, 'tissue', {
      seg: 18, segH: 12, scale: [1.08, 1.0, 1.0], varAmp: 0.05,
    });

    return g;
  },
};