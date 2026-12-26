// 04 颈动脉 · 颈总动脉 → SDF 平滑分叉（颈动脉窦 + 颈内动脉）+ 斜跨前方的颈外动脉及 4 组分支（含小分叉）+ 伴行颈内静脉（侧支短桩）+ 动静脉间迷走神经
import * as THREE from 'three';
import {
  smin, sdRoundCone, sdfMesh, addSweep, sstep,
} from '../lib/organKit.js';

const COL = {
  artery: '#ee6a56', vein: '#909fe6', veinHi: '#a6b0ef', nerve: '#f5dfa6',
};
const CAP_A = { rim: '#fbe4d6', lumen: '#8c3a32' };
const CAP_V = { rim: '#e2e6fb', lumen: '#494b78' };
const CAP_N = { rim: '#fbf1d2', lumen: '#c9a86a' };

// ---------- 分叉融合 SDF：CCA 上段（近分叉轻度膨大）+ 颈动脉窦（纺锤形）+ ICA 起始 ----------
function bifurcationSdf(x, y, z) {
  let d = sdRoundCone(x, y, z, 0.00, -0.42, 0.02, 0.00, 0.06, 0.03, 0.116, 0.128); // CCA 上段
  d = smin(d, sdRoundCone(x, y, z, 0.00, 0.06, 0.03, 0.00, 0.30, 0.02, 0.126, 0.164), 0.065); // 颈动脉窦
  d = smin(d, sdRoundCone(x, y, z, 0.00, 0.30, 0.02, 0.025, 0.56, 0.00, 0.154, 0.098), 0.10); // 窦 → ICA 收窄
  d = smin(d, sdRoundCone(x, y, z, 0.025, 0.56, 0.00, 0.02, 0.80, -0.01, 0.096, 0.082), 0.10); // ICA 接续段
  return d;
}

// 血管壁轻微手捏起伏
const wallBump = (t, a) => 1 + 0.022 * Math.sin(2 * a + 7 * t + 0.4) + 0.016 * Math.sin(3 * a - 11 * t) + 0.012 * Math.sin(23 * t + 1.2);
const branchBump = (t, a) => 1 + 0.018 * Math.sin(2 * a + 5 * t + 0.3) + 0.012 * Math.sin(3 * a - 8 * t);

const _cVeinHi = new THREE.Color(COL.veinHi);
const arteryFn = (c, x, y) => c.multiplyScalar(0.96 + 0.07 * sstep(-1.0, 1.2, y));
const veinFn = (c, x, y) => { c.lerp(_cVeinHi, 0.40 * sstep(-0.5, 1.2, y)); c.multiplyScalar(0.97 + 0.05 * sstep(-1.0, 1.2, y)); };
const nerveFn = (c, x, y) => c.multiplyScalar(0.96 + 0.06 * sstep(-1.0, 1.2, y));

// 颈外动脉分支（左 / 前侧的 Y 形分叉 + 右 / 后侧探出的两条短桩）
const BRANCHES = [
  { // 上组 Y 分叉主线（面向左上 → 上）
    name: 'upper-left', cutStart: false,
    pts: [[-0.02, 0.62, 0.21], [-0.13, 0.58, 0.27], [-0.22, 0.60, 0.31], [-0.24, 0.72, 0.33], [-0.245, 0.80, 0.34]],
    radii: [0.050, 0.042, 0.036, 0.030, 0.026], radial: 12, segT: 22,
  },
  { // 上组 Y 分叉外侧叉
    name: 'upper-left-fork', cutStart: false,
    pts: [[-0.18, 0.59, 0.29], [-0.29, 0.62, 0.34], [-0.40, 0.66, 0.38]],
    radii: [0.032, 0.028, 0.024], radial: 10, segT: 14,
  },
  { // 下组 Y 分叉主线（面向左）
    name: 'lower-left', cutStart: false,
    pts: [[0.17, 0.24, 0.165], [-0.02, 0.25, 0.26], [-0.14, 0.27, 0.32], [-0.30, 0.34, 0.38]],
    radii: [0.048, 0.040, 0.034, 0.026], radial: 12, segT: 22,
  },
  { // 下组 Y 分叉下叉
    name: 'lower-left-fork', cutStart: false,
    pts: [[-0.12, 0.27, 0.31], [-0.20, 0.18, 0.35], [-0.28, 0.10, 0.38]],
    radii: [0.032, 0.028, 0.024], radial: 10, segT: 14,
  },
  { // 中左单支
    name: 'mid-left', cutStart: false,
    pts: [[0.07, 0.44, 0.215], [-0.08, 0.45, 0.30], [-0.24, 0.46, 0.36]],
    radii: [0.040, 0.034, 0.028], radial: 10, segT: 16,
  },
  { // 右上短桩（绕静脉后方探出）
    name: 'right-upper', cutStart: false,
    pts: [[0.07, 0.52, 0.17], [0.18, 0.56, -0.10], [0.27, 0.62, -0.20], [0.38, 0.68, -0.12], [0.46, 0.74, -0.06]],
    radii: [0.044, 0.038, 0.034, 0.030, 0.027], radial: 11, segT: 24,
  },
  { // 右下短桩（绕静脉后方探出）
    name: 'right-lower', cutStart: false,
    pts: [[0.20, 0.30, 0.12], [0.30, 0.34, -0.20], [0.40, 0.42, -0.18], [0.49, 0.48, -0.08]],
    radii: [0.042, 0.036, 0.032, 0.028], radial: 11, segT: 22,
  },
];

export default {
  id: 'carotid',
  name: '颈动脉',
  en: 'CAROTID',
  detail: '颈总动脉 → 分叉：颈内动脉（起始纺锤形颈动脉窦、无分支上行）/ 颈外动脉斜跨前方并发出 4 组分支（甲状腺上、舌、面、枕，含小分叉，均为平整断端）· 伴行颈内静脉（带侧支短桩）· 动静脉间迷走神经 · 全部断端带管壁环与暗色管腔',
  anchors: [
    { id: 'cca', name: '颈总动脉', p: [0.0, -0.55, 0.14] },
    { id: 'bifurcation', name: '颈动脉分叉处', p: [0.02, 0.12, 0.2] },
    { id: 'carotid-sinus', name: '颈动脉窦', p: [0.08, 0.24, 0.19] },
    { id: 'ica', name: '颈内动脉', p: [0.02, 1.02, 0.09] },
    { id: 'eca', name: '颈外动脉', p: [-0.1, 0.73, 0.26] },
    { id: 'ijv', name: '颈内静脉', p: [0.27, 0.3, 0.075] },
    { id: 'vagus', name: '迷走神经', p: [0.11, 0.15, 0.15] },
  ],
  build() {
    const g = new THREE.Group();

    // ---- 分叉融合体（CCA 上段 + 颈动脉窦 + ICA 起始） ----
    sdfMesh(g, bifurcationSdf, [-0.24, -0.46, -0.20], [0.24, 0.86, 0.28], 0.016, COL.artery, {
      kind: 'vessel', varAmp: 0.04, varFreq: 3.0, occAmt: [0.26, 0.16], occDepth: [0.05, 0.14], name: 'carotid-bifurcation', fn: arteryFn,
    });

    // ---- 颈总动脉（下端切口） ----
    addSweep(g, {
      pts: [[0, -1.25, 0.01], [0, -0.95, 0.01], [0, -0.66, 0.02], [0, -0.40, 0.02]],
      radii: [0.106, 0.110, 0.113, 0.116], color: COL.artery, kind: 'vessel', radial: 22, segT: 34, bump: wallBump,
      cutStart: true, capOpts: CAP_A, varAmp: 0.045, fn: arteryFn, name: 'cca',
    });
    // ---- 颈内动脉（上段，顶端切口；无分支） ----
    addSweep(g, {
      pts: [[0.020, 0.76, -0.01], [0.020, 0.98, 0.00], [0.018, 1.18, 0.00], [0.015, 1.34, 0.00]],
      radii: [0.086, 0.082, 0.078, 0.074], color: COL.artery, kind: 'vessel', radial: 20, segT: 28, bump: wallBump,
      cutEnd: true, capOpts: CAP_A, varAmp: 0.045, fn: arteryFn, name: 'ica',
    });
    // ---- 颈外动脉：自窦前内侧发出，先向右前绕出，再斜跨 ICA 前方至左上（顶端切口） ----
    addSweep(g, {
      pts: [[0.025, 0.08, 0.05], [0.15, 0.10, 0.12], [0.215, 0.24, 0.16], [0.14, 0.42, 0.20], [0.02, 0.58, 0.22], [-0.10, 0.73, 0.19], [-0.18, 0.86, 0.15]],
      radii: [0.085, 0.090, 0.088, 0.082, 0.076, 0.070, 0.064], color: COL.artery, kind: 'vessel', radial: 20, segT: 46, bump: wallBump,
      cutEnd: true, capOpts: CAP_A, varAmp: 0.045, fn: arteryFn, name: 'eca',
    });
    // ---- 颈外动脉分支（含小分叉，全部平整断端） ----
    for (const b of BRANCHES) {
      addSweep(g, {
        pts: b.pts, radii: b.radii, color: COL.artery, kind: 'vessel', radial: b.radial, segT: b.segT, bump: branchBump,
        cutEnd: true, capOpts: CAP_A, varAmp: 0.045, fn: arteryFn, name: `eca-${b.name}`,
      });
    }

    // ---- 颈内静脉（上下切口 + 高位侧支短桩） ----
    addSweep(g, {
      pts: [[0.268, -1.25, -0.04], [0.270, -0.75, -0.04], [0.268, -0.15, -0.04], [0.270, 0.45, -0.04], [0.278, 0.95, -0.03], [0.284, 1.38, -0.02]],
      radii: [0.104, 0.106, 0.108, 0.110, 0.112, 0.114], color: COL.vein, kind: 'vessel', radial: 22, segT: 44, bump: wallBump,
      cutStart: true, cutEnd: true, capOpts: CAP_V, varAmp: 0.045, fn: veinFn, name: 'ijv',
    });
    addSweep(g, {
      pts: [[0.278, 0.98, -0.02], [0.33, 1.05, 0.06], [0.385, 1.10, 0.12]],
      radii: [0.060, 0.052, 0.046], color: COL.vein, kind: 'vessel', radial: 16, segT: 18, bump: branchBump,
      cutEnd: true, capOpts: CAP_V, varAmp: 0.045, fn: veinFn, name: 'ijv-side-branch',
    });

    // ---- 迷走神经（夹在动静脉之间、略靠前，S 形，上下切口） ----
    addSweep(g, {
      pts: [[0.105, -1.20, 0.070], [0.118, -0.80, 0.085], [0.112, -0.30, 0.095], [0.100, 0.15, 0.115], [0.105, 0.55, 0.125], [0.120, 0.95, 0.110], [0.130, 1.26, 0.090]],
      radii: [0.028, 0.029, 0.030, 0.030, 0.029, 0.028, 0.026], color: COL.nerve, kind: 'tissue', radial: 12, segT: 40, bump: branchBump,
      cutStart: true, cutEnd: true, capOpts: CAP_N, varAmp: 0.04, fn: nerveFn, name: 'vagus',
    });

    return g;
  },
};