// 12 肾 · 蚕豆形肾（外侧缘圆隆、内侧肾门深凹）+ 肾上腺（淡金三角帽，细颗粒）+ 肾静脉（前，分 2 支）
// + 肾动脉（后上，分 3 支）+ 肾盂漏斗 → 输尿管（下端切口）+ 肾窦脂肪
import * as THREE from 'three';
import { smin, smax, sdEllipsoid, sdRoundCone, fbm, sdfMesh, addSweep, addSphere, sstep } from '../lib/organKit.js';

const COL = {
  kidney: '#e07a5f', kidneyLight: '#ee9a82', kidneyDeep: '#c96b55',
  adrenal: '#f5c85f', adrenalLight: '#fbdc86', adrenalDeep: '#e7ae48',
  ureter: '#f6d6a8', ureterLight: '#f9e2c0', artery: '#ee6a56', vein: '#8b90d8', fat: '#f6d98f',
};
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// ---------- 肾体（蚕豆形 + 肾门深凹） ----------
function kidneySdf(x, y, z) {
  let d = sdEllipsoid(x, y, z, 0.02, 0.04, 0, 0.50, 0.86, 0.44); // K1 主体
  d = smin(d, sdEllipsoid(x, y, z, -0.03, 0.56, 0, 0.47, 0.40, 0.40), 0.22); // K2 上极
  d = smin(d, sdEllipsoid(x, y, z, 0.00, -0.56, 0, 0.44, 0.34, 0.40), 0.22); // K3 下极
  d = smin(d, sdEllipsoid(x, y, z, 0.10, 0.08, 0, 0.42, 0.60, 0.42), 0.25); // K4 外侧隆起
  // K5 肾门深凹：下部主凹 + 上部延伸凹（合成 C 形缺口，y −0.28..0.56，向前敞开）
  let hil = sdEllipsoid(x, y, z, -0.64, 0.02, 0.22, 0.70, 0.30, 0.48);
  hil = smin(hil, sdEllipsoid(x, y, z, -0.66, 0.34, 0.26, 0.66, 0.24, 0.50), 0.10);
  d = smax(d, -hil, 0.10);
  return d + 0.012 * (fbm(x * 2.6 + 1.0, y * 2.6 + 2.0, z * 2.6 - 1.0) - 0.5);
}

// ---------- 肾上腺（三角帽 + 左右两脚 + 细颗粒） ----------
function adrenalSdf(x, y, z) {
  let d = sdEllipsoid(x, y, z, -0.09, 1.00, 0.02, 0.33, 0.14, 0.26); // A1 帽底
  d = smin(d, sdRoundCone(x, y, z, -0.09, 1.06, 0.0, -0.07, 1.235, 0.0, 0.16, 0.075), 0.08); // A2 帽尖（顶 1.31）
  d = smin(d, sdRoundCone(x, y, z, -0.20, 1.01, 0.02, -0.40, 0.90, 0.05, 0.12, 0.085), 0.08); // A3 左脚
  d = smin(d, sdRoundCone(x, y, z, 0.03, 1.01, 0.02, 0.22, 0.89, 0.02, 0.12, 0.08), 0.08); // A4 右脚
  return d + 0.014 * (fbm(x * 5.2 + 3.0, y * 5.2 - 1.0, z * 5.2 + 2.0) - 0.5)
           + 0.006 * (fbm(x * 9.0 + 0.7, y * 9.0 + 4.1, z * 9.0 - 2.2) - 0.5);
}

export default {
  id: 'kidney',
  name: '肾',
  en: 'KIDNEY',
  detail: '蚕豆形肾（外侧缘圆隆、内侧肾门深凹）· 上极金黄色颗粒感肾上腺 · 肾门前方蓝紫肾静脉（分 2 支）· 后方红色肾动脉（分 3 支）· 奶油黄肾盂漏斗 → 输尿管（下端切口）· 肾窦脂肪',
  anchors: [
    { id: 'kidney-body', name: '肾体', p: [0.2, 0.05, 0.42] },
    { id: 'upper-pole', name: '肾上极', p: [-0.02, 0.8, 0.3] },
    { id: 'lower-pole', name: '肾下极', p: [0.0, -0.8, 0.3] },
    { id: 'hilum', name: '肾门', p: [-0.1, 0.1, 0.36] },
    { id: 'adrenal', name: '肾上腺', p: [-0.1, 1.12, 0.15] },
    { id: 'renal-vein', name: '肾静脉', p: [-0.55, 0.1, 0.39] },
    { id: 'renal-artery', name: '肾动脉', p: [-0.6, 0.33, 0.24] },
    { id: 'ureter', name: '输尿管', p: [-0.45, -0.8, 0.06] },
  ],
  build() {
    const g = new THREE.Group();

    // ---- 肾体 ----
    sdfMesh(g, kidneySdf, [-0.56, -0.94, -0.50], [0.56, 0.96, 0.50], 0.026, COL.kidney, {
      kind: 'parenchyma', varAmp: 0.07, varFreq: 3.6, occAmt: [0.52, 0.36], occDepth: [0.12, 0.32], name: 'kidney',
      fn: (c, x, y, z) => {
        // 外侧 / 前方隆起提亮
        const t = clamp01((x + 0.15) / 0.65);
        c.lerp(new THREE.Color(COL.kidneyLight), 0.42 * t);
        // 上极略亮、下极略深
        const ty = clamp01((y + 0.9) / 1.85);
        c.multiplyScalar(0.94 + 0.10 * ty);
        // 肾门凹内压暗偏深
        const wH = sstep(0.16, -0.20, x) * (1 - sstep(0.26, 0.50, Math.abs(y - 0.14)));
        c.multiplyScalar(1 - 0.20 * wH);
        c.lerp(new THREE.Color(COL.kidneyDeep), 0.35 * wH);
        // 细斑驳
        c.multiplyScalar(0.95 + 0.10 * fbm(x * 3.2 + 1.1, y * 3.2 - 0.6, z * 3.2 + 0.8));
      },
    });

    // ---- 肾上腺 ----
    sdfMesh(g, adrenalSdf, [-0.50, 0.80, -0.26], [0.32, 1.34, 0.30], 0.020, COL.adrenal, {
      kind: 'fat', varAmp: 0.12, varFreq: 6.5, occAmt: [0.42, 0.30], occDepth: [0.08, 0.22], name: 'adrenal',
      fn: (c, x, y, z) => {
        // 顶面提亮
        c.lerp(new THREE.Color(COL.adrenalLight), 0.50 * clamp01((y - 0.95) / 0.36));
        // 两脚加深
        const leg = clamp01((1.02 - y) / 0.20) * clamp01(Math.abs(x + 0.09) / 0.30);
        c.lerp(new THREE.Color(COL.adrenalDeep), 0.50 * leg);
        // 细颗粒色差
        c.multiplyScalar(0.93 + 0.14 * fbm(x * 7.5 + 2.2, y * 7.5 - 0.9, z * 7.5 + 1.4));
      },
    });

    // ---- 肾窦脂肪（窝在肾门凹里，静脉与肾盂之间） ----
    const fats = [
      { p: [-0.12, 0.09, 0.21], r: 0.066, s: [1.1, 0.9, 0.8] },
      { p: [-0.08, -0.01, 0.18], r: 0.070, s: [1.0, 1.05, 0.8] },
      { p: [-0.16, 0.25, 0.14], r: 0.055, s: [1.0, 0.9, 0.8] },
      { p: [-0.05, 0.16, 0.06], r: 0.060, s: [1.0, 0.9, 0.85] },
    ];
    for (const f of fats) {
      addSphere(g, f.r, f.p, COL.fat, 'fat', { seg: 18, segH: 12, scale: f.s, varAmp: 0.10 });
    }

    // ---- 肾盂漏斗 → 输尿管（下端平整切口 + 暗色管腔） ----
    addSweep(g, {
      pts: [
        [0.05, -0.05, 0.10], [-0.03, -0.12, 0.20], [-0.14, -0.19, 0.27], [-0.27, -0.28, 0.25],
        [-0.38, -0.40, 0.15], [-0.44, -0.55, 0.05], [-0.45, -0.75, 0.00], [-0.45, -0.95, 0.00],
        [-0.45, -1.13, 0.02], [-0.44, -1.27, 0.04],
      ],
      radii: [0.140, 0.150, 0.137, 0.115, 0.088, 0.066, 0.056, 0.052, 0.052, 0.056],
      color: COL.ureter, kind: 'tissue', radial: 20, segT: 64, cutEnd: true,
      capOpts: { rim: '#fbeed6', lumen: '#c9a26f' }, varAmp: 0.055, name: 'pelvis-ureter',
      fn: (c, x, y) => {
        // 漏斗口提亮、输尿管下段略深
        c.lerp(new THREE.Color(COL.ureterLight), 0.38 * clamp01((y + 0.40) / 0.45));
        c.multiplyScalar(1 - 0.06 * sstep(-0.5, -1.27, y));
      },
    });

    // ---- 肾静脉（最前，最粗，分 2 支弯入肾窦；切口略朝前斜切，前面观可见管腔） ----
    addSweep(g, {
      pts: [[-0.85, 0.08, 0.29], [-0.72, 0.085, 0.26], [-0.52, 0.10, 0.27], [-0.28, 0.12, 0.24]],
      radii: [0.100, 0.110, 0.115, 0.110], color: COL.vein, kind: 'vessel', radial: 22, segT: 34,
      cutStart: true, capOpts: { lumen: '#4f4a86' }, varAmp: 0.055, name: 'renal-vein',
      fn: (c, x) => { c.multiplyScalar(1 - 0.06 * clamp01((x + 0.85) / 0.57)); },
    });
    addSweep(g, {
      pts: [[-0.36, 0.115, 0.245], [-0.24, 0.175, 0.215], [-0.11, 0.235, 0.15], [0.00, 0.25, 0.07], [0.04, 0.24, 0.00]],
      radii: [0.100, 0.092, 0.078, 0.060, 0.046], color: COL.vein, kind: 'vessel', radial: 16, segT: 22,
      varAmp: 0.055, name: 'renal-vein-upper',
    });
    addSweep(g, {
      pts: [[-0.36, 0.105, 0.245], [-0.24, 0.04, 0.205], [-0.11, -0.035, 0.13], [0.00, -0.085, 0.05], [0.02, -0.10, -0.02]],
      radii: [0.096, 0.088, 0.074, 0.056, 0.044], color: COL.vein, kind: 'vessel', radial: 16, segT: 22,
      varAmp: 0.055, name: 'renal-vein-lower',
    });

    // ---- 肾动脉（在静脉后上方、肾门前部，分 3 支入肾窦） ----
    addSweep(g, {
      pts: [[-0.77, 0.33, 0.14], [-0.64, 0.33, 0.11], [-0.48, 0.32, 0.12], [-0.34, 0.31, 0.13]],
      radii: [0.068, 0.072, 0.072, 0.070], color: COL.artery, kind: 'vessel', radial: 18, segT: 24,
      cutStart: true, capOpts: { lumen: '#8a3a34' }, varAmp: 0.055, name: 'renal-artery',
    });
    addSweep(g, {
      pts: [[-0.34, 0.31, 0.13], [-0.25, 0.36, 0.15], [-0.14, 0.39, 0.18], [-0.04, 0.38, 0.16]],
      radii: [0.062, 0.056, 0.048, 0.036], color: COL.artery, kind: 'vessel', radial: 14, segT: 18,
      varAmp: 0.055, name: 'renal-artery-upper',
    });
    addSweep(g, {
      pts: [[-0.23, 0.35, 0.15], [-0.14, 0.30, 0.16], [-0.05, 0.27, 0.12]],
      radii: [0.046, 0.040, 0.028], color: COL.artery, kind: 'vessel', radial: 12, segT: 14,
      varAmp: 0.055, name: 'renal-artery-mid',
    });
    addSweep(g, {
      pts: [[-0.34, 0.30, 0.13], [-0.25, 0.23, 0.14], [-0.15, 0.17, 0.12], [-0.05, 0.11, 0.08]],
      radii: [0.058, 0.050, 0.040, 0.030], color: COL.artery, kind: 'vessel', radial: 14, segT: 18,
      varAmp: 0.055, name: 'renal-artery-lower',
    });

    return g;
  },
};