// 04 鼻咽与咽喉 · 上气道正中矢状剖面块：鼻腔（上 / 中 / 下鼻甲）+ 鼻咽（咽鼓管咽口）+ 软腭 / 悬雍垂
// + 口腔（舌与腭之间）+ 口咽（腭扁桃体）+ 会厌 + 喉腔（室带 / 声带）+ 气管上段（软骨环）+ 气道凹腔
import * as THREE from 'three';
import {
  smin, smax, sdEllipsoid, fbm, sdfMesh, addSweep, addSphere, addTorus, sstep,
} from '../lib/organKit.js';

const COL = {
  tissue: '#f09384', tissueLight: '#f7b6a5', tissueDeep: '#d46f6a',
  turbinate: '#f5a693', turbinateHi: '#fbc0b0', palate: '#f39a89',
  tonsil: '#f6c2b8', tonsilHi: '#fbdcd4', epiglottis: '#f2a07c', epiglottisHi: '#f9bd9c',
  fold: '#f7b9a8', ring: '#f6b3a2', cartilage: '#f6e4c4', cartilageHi: '#fbf0da',
};

// ---------- 气道凹腔（负值 = 气道内腔；只雕前侧，后壁保留在 z≈-0.03） ----------
function cavitySdf(x, y, z) {
  let c = sdEllipsoid(x, y, z, -0.40, 0.34, 0, 0.52, 0.165, 0.60);       // 鼻腔
  c = smin(c, sdEllipsoid(x, y, z, 0.26, 0.34, 0, 0.20, 0.19, 0.60), 0.08);   // 鼻咽
  c = smin(c, sdEllipsoid(x, y, z, 0.20, -0.16, 0, 0.13, 0.26, 0.60), 0.10);  // 口咽
  c = smin(c, sdEllipsoid(x, y, z, -0.30, -0.03, 0, 0.44, 0.08, 0.60), 0.06); // 口腔
  c = smin(c, sdEllipsoid(x, y, z, -0.87, -0.04, 0, 0.16, 0.028, 0.60), 0.03); // 口裂
  c = smin(c, sdEllipsoid(x, y, z, 0.17, -0.58, 0, 0.085, 0.20, 0.60), 0.06); // 喉腔
  c = smin(c, sdEllipsoid(x, y, z, 0.14, -0.88, 0, 0.080, 0.20, 0.60), 0.06); // 气管上段
  return c;
}

// ---------- 剖面软组织块 ----------
function tissueSdf(x, y, z) {
  let d = sdEllipsoid(x, y, z, -0.32, 0.16, 0.0, 0.66, 0.58, 0.30);        // 面部 / 鼻腔块
  d = smin(d, sdEllipsoid(x, y, z, -0.80, 0.32, 0.0, 0.22, 0.17, 0.22), 0.12); // 鼻尖
  d = smin(d, sdEllipsoid(x, y, z, 0.30, -0.12, 0.0, 0.24, 0.70, 0.28), 0.14); // 咽后柱
  d = smin(d, sdEllipsoid(x, y, z, -0.28, -0.30, 0.0, 0.50, 0.24, 0.26), 0.12); // 舌与口底
  d = smin(d, sdEllipsoid(x, y, z, 0.16, -0.73, 0.0, 0.30, 0.24, 0.26), 0.10); // 颈下段 / 气管块
  // 矢状板压扁（前后表面平直、四角圆润）
  d = smax(d, Math.abs(z) - 0.145, 0.055);
  // 仅雕前侧气道（z > -0.03）
  const cav = cavitySdf(x, y, z);
  d = smax(d, -Math.max(cav, -(z + 0.03)), 0.025);
  // 软组织细微起伏
  d += 0.006 * (fbm(x * 4.2 + 0.5, y * 4.2 - 0.8, z * 4.2 + 1.3) - 0.5);
  return d;
}

const softBump = (t, a) => 1 + 0.05 * Math.sin(t * 18 + a * 2) + 0.02 * Math.sin(a * 3 + t * 22);
const foldBump = (t, a) => 1 + 0.04 * Math.sin(t * 24 + a * 2);

const _cLight = new THREE.Color(COL.tissueLight);
const _cDeep = new THREE.Color(COL.tissueDeep);

export default {
  id: 'nasopharynx',
  name: '鼻咽与咽喉',
  en: 'NASOPHARYNX',
  detail: '上气道矢状剖面：鼻腔（上 / 中 / 下鼻甲）· 鼻咽（咽鼓管咽口）· 软腭与悬雍垂 · 口腔 · 口咽（腭扁桃体）· 会厌 · 喉腔（室带 / 声带）· 气管上段（软骨环）',
  anchors: [
    { id: 'nasal-cavity', name: '鼻腔', p: [-0.45, 0.34, 0.15] },
    { id: 'turbinate', name: '鼻甲', p: [-0.45, 0.255, 0.15] },
    { id: 'nasopharynx', name: '鼻咽', p: [0.26, 0.36, 0.14] },
    { id: 'eustachian-opening', name: '咽鼓管咽口', p: [0.29, 0.33, 0.13] },
    { id: 'tonsil', name: '扁桃体', p: [0.10, -0.12, 0.14] },
    { id: 'epiglottis', name: '会厌', p: [0.12, -0.20, 0.14] },
    { id: 'larynx', name: '喉（声带）', p: [0.17, -0.51, 0.12] },
    { id: 'trachea', name: '气管', p: [0.14, -0.80, 0.15] },
  ],
  build() {
    const g = new THREE.Group();

    // ---- 剖面软组织块（含雕刻气道） ----
    sdfMesh(g, tissueSdf, [-1.08, -1.00, -0.20], [0.58, 0.80, 0.20], 0.020, COL.tissue, {
      varAmp: 0.045, varFreq: 3.0, occAmt: [0.36, 0.22], occDepth: [0.06, 0.16], name: 'upper-airway-section',
      fn: (c, x, y, z) => {
        // 前切面受光提亮
        c.lerp(_cLight, 0.50 * sstep(0.09, 0.145, z));
        // 凹腔内部向深玫瑰压暗（z 越小越深）
        c.lerp(_cDeep, 0.62 * sstep(0.075, -0.02, z));
        // 后壁 / 后侧略深
        c.lerp(_cDeep, 0.18 * sstep(0.10, -0.14, z) * sstep(-0.1, 0.4, y));
        c.multiplyScalar(0.95 + 0.10 * fbm(x * 3.6 + 0.3, y * 3.6 - 0.7, z * 3.6 + 1.1));
      },
    });

    // ---- 三个鼻甲（上 / 中 / 下，自后壁向前突出的水平卷曲黏膜条） ----
    const conchae = [
      { name: 'concha-superior', pts: [[-0.60, 0.46, 0.06], [-0.45, 0.45, 0.085], [-0.30, 0.46, 0.075], [-0.18, 0.47, 0.05]], radii: [0.034, 0.044, 0.044, 0.034] },
      { name: 'concha-middle', pts: [[-0.68, 0.36, 0.06], [-0.50, 0.355, 0.09], [-0.30, 0.365, 0.085], [-0.12, 0.375, 0.055]], radii: [0.040, 0.052, 0.052, 0.040] },
      { name: 'concha-inferior', pts: [[-0.74, 0.25, 0.06], [-0.54, 0.245, 0.095], [-0.32, 0.255, 0.09], [-0.10, 0.265, 0.055]], radii: [0.045, 0.060, 0.060, 0.045] },
    ];
    for (const cn of conchae) {
      addSweep(g, {
        pts: cn.pts, radii: cn.radii, color: COL.turbinate, kind: 'tissue', radial: 16, segT: 44, bump: softBump,
        varAmp: 0.045, name: cn.name,
        fn: (c, x, y, z) => {
          c.lerp(new THREE.Color(COL.turbinateHi), 0.38 * sstep(0.05, 0.14, z));
          c.multiplyScalar(0.95 + 0.08 * Math.sin(x * 26 + y * 12));
        },
      });
    }

    // ---- 软腭 + 悬雍垂 ----
    addSweep(g, {
      pts: [[-0.05, 0.12, 0.07], [0.06, 0.08, 0.075], [0.14, -0.02, 0.075], [0.17, -0.13, 0.07]],
      radii: [0.075, 0.070, 0.060, 0.045], color: COL.palate, kind: 'tissue', radial: 16, segT: 36, bump: softBump,
      varAmp: 0.045, name: 'soft-palate',
      fn: (c, x, y, z) => { c.lerp(new THREE.Color('#f9b2a2'), 0.35 * sstep(0.04, 0.10, z) * sstep(0.05, -0.10, y)); },
    });

    // ---- 腭扁桃体（口咽侧壁卵圆形淋巴组织） ----
    addSphere(g, 0.060, [0.10, -0.12, 0.075], COL.tonsil, 'tissue', {
      seg: 20, segH: 14, scale: [0.82, 1.18, 0.55], varAmp: 0.04,
    }).name = 'palatine-tonsil';

    // ---- 会厌（舌根后方的叶状软骨瓣） ----
    addSweep(g, {
      pts: [[0.05, -0.30, 0.06], [0.10, -0.24, 0.06], [0.15, -0.14, 0.05]],
      radii: [0.050, 0.085, 0.096], color: COL.epiglottis, kind: 'tissue', radial: 14, segT: 24, bump: softBump,
      varAmp: 0.04, name: 'epiglottis',
      fn: (c, x, y, z) => { c.lerp(new THREE.Color(COL.epiglottisHi), 0.35 * sstep(-0.28, -0.16, y)); },
    });

    // ---- 喉腔内的室带与声带（两条横向黏膜皱襞） ----
    addSweep(g, {
      pts: [[0.08, -0.45, 0.04], [0.17, -0.44, 0.07], [0.26, -0.45, 0.04]],
      radii: [0.018, 0.026, 0.018], color: COL.fold, kind: 'tissue', radial: 10, segT: 22, bump: foldBump,
      varAmp: 0.04, name: 'ventricular-fold',
    });
    addSweep(g, {
      pts: [[0.08, -0.52, 0.04], [0.17, -0.51, 0.07], [0.26, -0.52, 0.04]],
      radii: [0.022, 0.032, 0.022], color: COL.fold, kind: 'tissue', radial: 10, segT: 22, bump: foldBump,
      varAmp: 0.04, name: 'vocal-fold',
      fn: (c, x, y, z) => { c.lerp(new THREE.Color('#fbd3c6'), 0.35 * sstep(0.04, 0.10, z)); },
    });

    // ---- 咽鼓管咽口（鼻咽侧壁的小圆环 + 深色开口） ----
    addTorus(g, 0.050, 0.020, [0.29, 0.33, 0.105], COL.ring, 'tissue', { segR: 12, segT: 26, varAmp: 0.03 }).name = 'eustachian-opening';
    addSphere(g, 0.040, [0.29, 0.33, 0.075], COL.tissueDeep, 'tissue', {
      seg: 16, segH: 12, scale: [1.0, 1.0, 0.35], varAmp: 0.02,
    }).name = 'eustachian-orifice';

    // ---- 气管软骨环（气管上段的 3 条横向软骨带） ----
    for (const y of [-0.72, -0.80, -0.88]) {
      addSphere(g, 0.085, [0.14, y, 0.135], COL.cartilage, 'bone', {
        seg: 22, segH: 12, scale: [1.16, 0.10, 0.15], varAmp: 0.035,
      }).name = `tracheal-ring-${y}`;
    }

    return g;
  },
};