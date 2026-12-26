// 16 脾脏 · 蚕豆 / 楔形实质器官：隆起的膈面（朝前外）+ 上缘 2 个脾切迹 + 内侧脾门凹陷（脾动静脉多支进出）
// 半写实玩具解剖风 · 哑光软胶：柔和梅子粉紫色板
import * as THREE from 'three';
import {
  smin, smax, sdEllipsoid, sdRoundCone, fbm, sdfMesh, addSweep, sstep,
} from '../lib/organKit.js';

const COL = {
  body: '#d98fa8', light: '#f2bccb', deep: '#b56d8b', hilum: '#a8607f',
  artery: '#ee6a56', vein: '#909fe6', veinHi: '#a6b0ef',
};
const CAP_A = { rim: '#fbe4d6', lumen: '#8c3a32' };
const CAP_V = { rim: '#e2e6fb', lumen: '#494b78' };

// 脾门凹：内侧缘（−X）中部的纵向凹湾
const hilumSd = (x, y, z) => sdEllipsoid(x, y, z, -0.54, -0.03, 0.02, 0.24, 0.30, 0.22);
// 上缘脾切迹：沿上缘的 2 个浅凹
const notchA = (x, y, z) => sdEllipsoid(x, y, z, -0.34, 0.52, 0.06, 0.085, 0.10, 0.22);
const notchB = (x, y, z) => sdEllipsoid(x, y, z, -0.06, 0.50, 0.08, 0.070, 0.085, 0.20);

// ---------- 脾脏本体 SDF：斜向蚕豆形（上极偏左、下极偏右），膈面向前隆起 ----------
function spleenSdf(x, y, z) {
  let d = sdEllipsoid(x, y, z, -0.16, 0.18, 0.00, 0.54, 0.36, 0.35); // 上极（宽厚）
  d = smin(d, sdEllipsoid(x, y, z, 0.20, -0.16, 0.03, 0.44, 0.31, 0.31), 0.20); // 下极
  d = smin(d, sdRoundCone(x, y, z, -0.18, 0.14, 0.0, 0.22, -0.16, 0.03, 0.31, 0.25), 0.18); // 体部连接
  // 膈面（前面）饱满隆起
  d = smin(d, sdEllipsoid(x, y, z, 0.0, 0.02, 0.18, 0.44, 0.30, 0.22), 0.16);
  // 脾门凹湾（内侧 −X）
  d = smax(d, -hilumSd(x, y, z), 0.10);
  // 上缘脾切迹
  d = smax(d, -notchA(x, y, z), 0.055);
  d = smax(d, -notchB(x, y, z), 0.050);
  // 表面细颗粒
  d += 0.018 * (fbm(x * 3.0 + 1.2, y * 3.0 - 0.6, z * 3.0 + 2.0) - 0.5)
     + 0.010 * (fbm(x * 6.4 + 3.1, y * 6.4 + 1.4, z * 6.4 - 0.8) - 0.5);
  return d;
}

const wallBump = (t, a) => 1 + 0.024 * Math.sin(2 * a + 6 * t + 0.5) + 0.016 * Math.sin(3 * a - 9 * t) + 0.010 * Math.sin(19 * t + 0.8);
const brBump = (t, a) => 1 + 0.020 * Math.sin(2 * a + 5 * t + 0.3) + 0.012 * Math.sin(3 * a - 8 * t);

const _cLight = new THREE.Color(COL.light);
const _cDeep = new THREE.Color(COL.deep);
const _cHilum = new THREE.Color(COL.hilum);

export default {
  id: 'spleen',
  name: '脾脏',
  en: 'SPLEEN',
  detail: '蚕豆形脾脏：隆起的膈面（朝前外）· 上缘 2 个脾切迹 · 内侧脾门凹湾 · 脾动脉 3 支 / 脾静脉 2 支进出脾门（断端带管壁环与管腔）',
  anchors: [
    { id: 'diaphragmatic-surface', name: '膈面', p: [0.02, 0.08, 0.40] },
    { id: 'visceral-surface', name: '脏面', p: [0.30, -0.06, -0.34], n: [0, 0, -1] },
    { id: 'hilum', name: '脾门', p: [-0.55, 0.08, 0.14] },
    { id: 'splenic-artery', name: '脾动脉', p: [-0.94, 0.16, 0.06] },
    { id: 'splenic-vein', name: '脾静脉', p: [-0.94, -0.12, 0.09] },
    { id: 'splenic-notch', name: '脾切迹', p: [-0.28, 0.50, 0.10], n: [0, 1, 0] },
    { id: 'superior-pole', name: '上极', p: [-0.52, 0.34, 0.12] },
    { id: 'inferior-pole', name: '下极', p: [0.38, -0.34, 0.24] },
  ],
  build() {
    const g = new THREE.Group();

    // ---- 脾脏本体 ----
    sdfMesh(g, spleenSdf, [-0.86, -0.66, -0.44], [0.72, 0.62, 0.46], 0.020, COL.body, {
      kind: 'parenchyma', varAmp: 0.06, varFreq: 3.0, occAmt: [0.32, 0.20], occDepth: [0.08, 0.20], name: 'spleen',
      fn: (c, x, y, z) => {
        const g1 = fbm(x * 3.0 + 1.2, y * 3.0 - 0.6, z * 3.0 + 2.0);
        // 膈面（+Z 前方）受光提亮
        const wFront = sstep(-0.10, 0.34, z) * (1 - 0.35 * sstep(0.20, 0.55, x));
        c.lerp(_cLight, 0.52 * wFront);
        // 上极略浅
        c.lerp(_cLight, 0.22 * sstep(0.10, 0.42, y));
        // 下极 / 后缘压深
        c.lerp(_cDeep, 0.42 * sstep(0.02, -0.42, y) + 0.28 * sstep(0.0, -0.34, z));
        // 脾门凹湾与切迹压暗
        c.lerp(_cHilum, 0.55 * (1 - sstep(0.02, 0.12, hilumSd(x, y, z))));
        c.multiplyScalar(1 - 0.16 * (1 - sstep(0.0, 0.06, Math.min(notchA(x, y, z), notchB(x, y, z)))));
        c.multiplyScalar(0.94 + 0.10 * g1);
      },
    });

    // ---- 脾动脉（自左侧进入脾门，分 3 支在脾门处分叉） ----
    addSweep(g, {
      pts: [[-1.12, 0.20, 0.02], [-0.94, 0.16, 0.04], [-0.76, 0.10, 0.04], [-0.60, 0.03, 0.03], [-0.46, -0.02, 0.02]],
      radii: [0.078, 0.076, 0.072, 0.068, 0.064], color: COL.artery, kind: 'vessel', radial: 18, segT: 36, bump: wallBump,
      cutStart: true, capOpts: CAP_A, varAmp: 0.045, name: 'splenic-artery',
    });
    const arteryBranches = [
      { pts: [[-0.50, -0.01, 0.02], [-0.42, 0.08, 0.04], [-0.34, 0.16, 0.05]], radii: [0.052, 0.044, 0.036] },
      { pts: [[-0.50, -0.02, 0.02], [-0.40, -0.01, 0.05], [-0.30, 0.00, 0.06]], radii: [0.050, 0.042, 0.034] },
      { pts: [[-0.49, -0.03, 0.02], [-0.42, -0.12, 0.04], [-0.34, -0.20, 0.05]], radii: [0.048, 0.040, 0.033] },
    ];
    for (const b of arteryBranches) {
      addSweep(g, { pts: b.pts, radii: b.radii, color: COL.artery, kind: 'vessel', radial: 12, segT: 18, bump: brBump, varAmp: 0.045 });
    }

    // ---- 脾静脉（伴行于动脉下方，分 2 支汇入脾门） ----
    addSweep(g, {
      pts: [[-1.12, -0.13, 0.07], [-0.94, -0.12, 0.08], [-0.76, -0.09, 0.08], [-0.60, -0.06, 0.07], [-0.46, -0.05, 0.05]],
      radii: [0.088, 0.086, 0.082, 0.076, 0.070], color: COL.vein, kind: 'vessel', radial: 20, segT: 38, bump: wallBump,
      cutStart: true, capOpts: CAP_V, varAmp: 0.045, name: 'splenic-vein',
      fn: (c) => { c.lerp(new THREE.Color(COL.veinHi), 0.25); },
    });
    const veinBranches = [
      { pts: [[-0.49, -0.05, 0.05], [-0.42, 0.02, 0.04], [-0.35, 0.09, 0.02]], radii: [0.056, 0.046, 0.036] },
      { pts: [[-0.49, -0.05, 0.05], [-0.42, -0.10, 0.02], [-0.35, -0.16, -0.01]], radii: [0.056, 0.046, 0.036] },
    ];
    for (const b of veinBranches) {
      addSweep(g, { pts: b.pts, radii: b.radii, color: COL.vein, kind: 'vessel', radial: 12, segT: 18, bump: brBump, varAmp: 0.045 });
    }

    return g;
  },
};