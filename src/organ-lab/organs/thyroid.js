// 03 甲状腺（已剥离气管与喉）· 蝴蝶形腺体：左右梨形侧叶（上极细长、下极饱满、内侧面气管压迹）
// + 峡部（上缘宽 U 形凹）+ 细长锥状叶（偏 −X）+ 分叶颗粒表面 + 两侧后缘 4 枚金黄甲状旁腺
import * as THREE from 'three';
import {
  smin, smax, sdEllipsoid, sdRoundCone, fbm, sdfMesh, addSphere, sstep,
} from '../lib/organKit.js';

const COL = {
  gland: '#f29a80', glandLight: '#f9b298', glandDeep: '#e5856d',
  para: '#f6c458', paraLight: '#fbdc86',
};

// ---------- 甲状腺腺体（ax 对称侧叶 + 峡部 + 偏 −X 锥状叶 + 分叶颗粒） ----------
function thyroidSdf(x, y, z) {
  const ax = Math.abs(x);
  // 侧叶：上极细长圆头锥 → 体部 → 饱满下极 → 后包（更圆润厚实）
  let lobe = sdRoundCone(ax, y, z, 0.50, 0.36, 0.02, 0.45, 0.80, 0.00, 0.225, 0.090); // 上极（细长、尖圆）
  lobe = smin(lobe, sdEllipsoid(ax, y, z, 0.50, 0.08, 0.03, 0.245, 0.44, 0.285), 0.17); // 体部
  lobe = smin(lobe, sdEllipsoid(ax, y, z, 0.46, -0.42, 0.02, 0.252, 0.32, 0.295), 0.17); // 下极（饱满）
  lobe = smin(lobe, sdEllipsoid(ax, y, z, 0.42, -0.08, -0.11, 0.20, 0.48, 0.20), 0.15); // 后包
  // 内侧面气管压迹（半圆柱凹：腺体离体后内侧面保留弧形凹面）
  lobe = smax(lobe, -sdRoundCone(ax, y, z, 0.02, 0.55, 0.0, 0.02, -0.65, 0.0, 0.295, 0.295), 0.085);
  // 峡部横带（较薄、略向前凸）
  let d = smin(lobe, sdEllipsoid(x, y, z, 0.00, -0.20, 0.08, 0.42, 0.135, 0.155), 0.16);
  // 峡部上缘宽 U 形凹（两叶上极之间的开口；只削上内侧，不切出平台）
  d = smax(d, -sdEllipsoid(x, y, z, 0.00, 0.66, 0.05, 0.30, 0.62, 0.46), 0.11);
  // 锥状叶：自峡部上缘偏 −X 向上细长伸出，略弯、顶端圆钝
  let py = sdRoundCone(x, y, z, -0.055, -0.02, 0.14, -0.10, 0.46, 0.115, 0.095, 0.074);
  py = smin(py, sdRoundCone(x, y, z, -0.10, 0.46, 0.115, -0.085, 0.88, 0.065, 0.074, 0.034), 0.05);
  d = smin(d, py, 0.085);
  // 分叶颗粒：中频分叶 + 高频鹅卵石细粒
  d += 0.050 * (fbm(x * 3.3 + 1.1, y * 3.3 - 0.6, z * 3.3 + 2.3) - 0.5);
  d += 0.034 * (fbm(x * 7.8 + 4.0, y * 7.8 + 1.0, z * 7.8 - 2.0) - 0.5);
  return d;
}

const _cLight = new THREE.Color(COL.glandLight);
const _cDeep = new THREE.Color(COL.glandDeep);
const _cParaLight = new THREE.Color(COL.paraLight);

export default {
  id: 'thyroid',
  name: '甲状腺',
  en: 'THYROID',
  detail: '离体甲状腺（已剥离气管与喉）：蝴蝶形腺体——左右梨形侧叶（上极细长、下极饱满、内侧面弧形气管压迹）· 峡部横带（上缘宽 U 形凹）· 偏左细长锥状叶 · 鹅卵石状分叶颗粒表面 · 两侧后缘 4 枚金黄甲状旁腺',
  anchors: [
    { id: 'left-lobe', name: '左叶', p: [0.5, 0.06, 0.31] },
    { id: 'right-lobe', name: '右叶', p: [-0.5, 0.06, 0.31] },
    { id: 'isthmus', name: '峡部', p: [0.0, -0.2, 0.24] },
    { id: 'upper-pole', name: '上极', p: [0.47, 0.84, 0.03] },
    { id: 'pyramidal-lobe', name: '锥状叶', p: [-0.09, 0.62, 0.15] },
    { id: 'parathyroid', name: '甲状旁腺', p: [0.745, 0.36, 0.08] },
  ],
  build() {
    const g = new THREE.Group();

    // ---- 甲状腺腺体 ----
    sdfMesh(g, thyroidSdf, [-0.94, -0.88, -0.48], [0.94, 0.98, 0.50], 0.021, COL.gland, {
      kind: 'parenchyma', varAmp: 0.06, varFreq: 3.0, occAmt: [0.42, 0.26], occDepth: [0.06, 0.17], name: 'thyroid',
      fn: (c, x, y, z) => {
        const g1 = fbm(x * 3.3 + 1.1, y * 3.3 - 0.6, z * 3.3 + 2.3);
        const g2 = fbm(x * 7.8 + 4.0, y * 7.8 + 1.0, z * 7.8 - 2.0);
        // 上极略浅、下极略深；凹处（分叶颗粒低点）偏深
        c.lerp(_cLight, 0.34 * sstep(-0.55, 0.85, y));
        c.lerp(_cDeep, 0.36 * sstep(0.60, 0.36, g1));
        c.multiplyScalar(0.80 + 0.26 * g1 + 0.24 * g2);
      },
    });

    // ---- 甲状旁腺 ×4（两侧叶外后缘，前面观在轮廓边缘可见） ----
    const paras = [
      [0.745, 0.36, 0.08], [-0.745, 0.36, 0.08],
      [0.74, -0.34, 0.07], [-0.74, -0.34, 0.07],
    ];
    for (const p of paras) {
      const m = addSphere(g, 0.068, p, COL.para, 'tissue', {
        seg: 20, segH: 14, scale: [0.82, 1.38, 0.78], varAmp: 0.06,
        rot: [0, 0, p[0] > 0 ? -0.18 : 0.18],
      });
      // need re-paint? addSphere paints with simple varAmp only; fine for small ovals
    }
    return g;
  },
};