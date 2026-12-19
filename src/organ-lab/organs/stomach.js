// 08 胃 · J 形：食管断端（纵行皱襞 + 管腔）· 贲门 / 胃底 · 胃体 / 胃窦 · 幽门括约肌鼓环
//           · 十二指肠球部与降部断端（环形皱襞 + 管腔）· 大弯两排分叶脂肪条 · 表面血管 / 皱褶线
import * as THREE from 'three';
import {
  TAU, smin, sdEllipsoid, sdRoundCone, fbm, sdfMesh, addSweep, addSphere, sstep, projectPoint, sdfGrad,
} from '../lib/organKit.js';

// 把控制点投影到 sdf 表面并推出 push；首尾点再沿法线向体内埋入（避免脂肪条两端露出开口），
// 同时返回未埋入的首尾点用于加圆头球封口。
function surfacePath(sdf, pts, push, radii) {
  const S = pts.map((p) => projectPoint(sdf, p, push, 9));
  const P = S.map((p) => p.slice());
  const bury = (i, r) => {
    const g = sdfGrad(sdf, P[i][0], P[i][1], P[i][2], 0.01);
    const l = Math.hypot(g[0], g[1], g[2]) || 1;
    const b = r * 1.6;
    P[i] = [P[i][0] - g[0] / l * b, P[i][1] - g[1] / l * b, P[i][2] - g[2] / l * b];
  };
  bury(0, radii[0]);
  bury(P.length - 1, radii[radii.length - 1]);
  return { pts: P, ends: [P[0], P[P.length - 1]] };
}

const COL = {
  wall: '#f28e7a', fundus: '#f6a08c', antrum: '#ee8773',
  stub: '#f6b3a0', stubLight: '#fbc4b1',
  fatOut: '#f9e4a4', fatIn: '#f4da96', fatHi: '#fdf1c8',
  veinDark: '#e2786a', veinLight: '#f9b29f',
  rimEso: '#fbd9c4', rimDuo: '#f9c3ae', lumen: '#8a4a44',
};

// ---------- 胃体母体 SDF ----------
function stomachSdf(x, y, z) {
  let d = sdEllipsoid(x, y, z, 0.30, 0.72, -0.02, 0.50, 0.40, 0.42); // 胃底
  d = smin(d, sdRoundCone(x, y, z, 0.26, 0.58, 0.0, 0.30, -0.20, 0.03, 0.50, 0.49), 0.22); // 胃体
  d = smin(d, sdEllipsoid(x, y, z, 0.38, 0.20, 0.0, 0.44, 0.64, 0.42), 0.20); // 大弯侧膨隆
  d = smin(d, sdRoundCone(x, y, z, 0.30, -0.20, 0.03, 0.06, -0.60, 0.04, 0.49, 0.40), 0.20); // 胃窦
  d = smin(d, sdRoundCone(x, y, z, 0.06, -0.60, 0.04, -0.24, -0.66, 0.04, 0.40, 0.28), 0.16); // 幽门前窦
  d = smin(d, sdRoundCone(x, y, z, -0.24, -0.66, 0.04, -0.46, -0.60, 0.03, 0.28, 0.15), 0.12); // 幽门管
  d = smin(d, sdRoundCone(x, y, z, -0.40, -0.62, 0.03, -0.47, -0.60, 0.03, 0.165, 0.165), 0.05); // 幽门鼓环
  const cardia = sdRoundCone(x, y, z, -0.13, 0.98, -0.02, -0.03, 0.84, 0.0, 0.20, 0.27); // 贲门
  d = smin(d, smin(cardia, d, 0.12), 0.12);
  // 柔和肌层起伏 + 细褶（≤ 0.011 < 0.4×0.034）
  d += 0.019 * (fbm(x * 2.4 + 1.1, y * 2.4 + 0.4, z * 2.4 - 0.6) - 0.5) +
       0.006 * (fbm(x * 5.2 + 3.1, y * 5.2 - 1.7, z * 5.2 + 2.2) - 0.5);
  return d;
}

// ---------- 食管纵行皱襞 ----------
const esoBump = (t, a) =>
  1 + 0.075 * Math.cos(a * 10 + 0.4) + 0.016 * Math.sin(a * 4 + t * 14) +
  0.030 * sstep(0.72, 1.0, t) * (0.5 + 0.5 * Math.cos(a * 5 + 0.8));
// ---------- 十二指肠：球部后 5–7 圈环形皱襞 ----------
const duoBump = (t, a) =>
  1 + 0.120 * sstep(0.36, 0.58, t) * (0.5 + 0.5 * Math.cos(t * TAU * 6)) + 0.022 * sstep(0.25, 0.55, t) * Math.sin(a * 4 + t * 26);
// ---------- 脂肪条分叶 ----------
const rib = (v, p) => Math.pow(0.5 + 0.5 * Math.cos(v), p);
const fatBumpA = (t, a) =>
  1 + 0.22 * rib(t * TAU * 15 + 1.2 * Math.sin(a * 2), 0.72) + 0.16 * rib(a * 3 + 1.8 * Math.sin(t * 24), 0.8);
const fatBumpB = (t, a) =>
  1 + 0.20 * rib(t * TAU * 12 + 0.9 + 1.1 * Math.sin(a * 2 + 1.0), 0.75) + 0.14 * rib(a * 3 + 1.2 + 1.8 * Math.sin(t * 22 + 0.6), 0.8);

// ---------- 脂肪条控制点（大弯外缘，从胃底右上 → 大弯 → 胃窦下缘） ----------
const FAT_OUT = [
  [0.52, 0.97, 0.10], [0.76, 0.84, 0.12], [0.88, 0.64, 0.10], [0.92, 0.40, 0.06],
  [0.90, 0.12, 0.04], [0.84, -0.16, 0.05], [0.72, -0.42, 0.06], [0.55, -0.66, 0.06],
  [0.34, -0.85, 0.06], [0.12, -0.96, 0.05], [-0.08, -0.99, 0.04], [-0.22, -0.95, 0.04],
];
const FAT_OUT_R = [0.034, 0.086, 0.114, 0.128, 0.128, 0.122, 0.114, 0.108, 0.100, 0.088, 0.070, 0.042];
const FAT_IN = [
  [0.50, 0.96, 0.12], [0.70, 0.84, 0.14], [0.81, 0.64, 0.12], [0.84, 0.38, 0.10],
  [0.81, 0.12, 0.09], [0.75, -0.15, 0.09], [0.63, -0.40, 0.10], [0.47, -0.63, 0.10],
  [0.28, -0.80, 0.10], [0.08, -0.90, 0.09], [-0.10, -0.93, 0.08], [-0.22, -0.90, 0.06],
];
const FAT_IN_R = [0.040, 0.064, 0.082, 0.088, 0.088, 0.086, 0.082, 0.076, 0.070, 0.064, 0.052, 0.036];

// ---------- 表面血管 / 皱褶线 ----------
const VESSELS = [
  ['#e88474', [[0.44, 0.86, 0.30], [0.36, 0.70, 0.44], [0.40, 0.52, 0.47], [0.30, 0.36, 0.48], [0.32, 0.18, 0.47]], [0.010, 0.009, 0.007, 0.005]],
  ['#e88474', [[0.12, 0.84, 0.34], [0.06, 0.66, 0.45], [0.12, 0.46, 0.47], [0.04, 0.28, 0.47], [0.08, 0.10, 0.46]], [0.009, 0.008, 0.007, 0.005]],
  ['#e37f70', [[0.62, 0.62, 0.36], [0.58, 0.42, 0.44], [0.64, 0.22, 0.42], [0.58, 0.02, 0.42], [0.52, -0.16, 0.42]], [0.010, 0.009, 0.007, 0.005]],
  ['#f6ac9a', [[0.22, 0.58, 0.47], [0.18, 0.38, 0.48], [0.24, 0.20, 0.47], [0.16, 0.02, 0.46]], [0.009, 0.008, 0.006, 0.004]],
  ['#f5a592', [[0.34, -0.34, 0.44], [0.26, -0.50, 0.43], [0.16, -0.64, 0.40], [0.02, -0.74, 0.36]], [0.009, 0.008, 0.006, 0.005]],
  ['#e88474', [[0.02, -0.44, 0.43], [-0.08, -0.56, 0.41], [-0.20, -0.64, 0.37], [-0.30, -0.67, 0.34]], [0.009, 0.008, 0.006, 0.004]],
];

export default {
  id: 'stomach',
  name: '胃',
  en: 'STOMACH',
  detail: 'J 形胃：食管断端（纵行皱襞 + 管腔）· 贲门与胃底 · 胃体 / 胃窦 · 幽门括约肌 · 十二指肠球部与降部断端（环形皱襞 + 管腔）· 大弯分叶脂肪条 · 表面血管纹',
  anchors: [
    { id: 'esophagus-cut', name: '食管断端', p: [-0.22, 1.25, 0.1] },
    { id: 'cardia', name: '贲门', p: [-0.08, 0.9, 0.18] },
    { id: 'fundus', name: '胃底', p: [0.42, 1.05, 0.05] },
    { id: 'body', name: '胃体', p: [0.34, 0.3, 0.47] },
    { id: 'greater-curvature', name: '胃大弯', p: [0.9, 0.14, 0.2] },
    { id: 'lesser-curvature', name: '胃小弯', p: [-0.02, 0.38, 0.4] },
    { id: 'antrum', name: '胃窦', p: [0.2, -0.72, 0.38] },
    { id: 'pylorus', name: '幽门', p: [-0.42, -0.61, 0.22] },
    { id: 'duodenum', name: '十二指肠', p: [-0.82, -0.18, 0.24] },
  ],
  build() {
    const g = new THREE.Group();

    // ---- 胃体 ----
    sdfMesh(g, stomachSdf, [-0.76, -1.06, -0.60], [0.96, 1.28, 0.62], 0.032, COL.wall, {
      varAmp: 0.075, varFreq: 2.9, occAmt: [0.32, 0.22], occDepth: [0.14, 0.38], name: 'stomach',
      fn: (c, x, y, z) => {
        // 上下渐变：上浅（胃底 / 胃体上部）下深
        const t = THREE.MathUtils.clamp((y + 0.9) / 2.0, 0, 1);
        c.lerp(new THREE.Color(COL.fundus), 0.62 * t);
        // 胃窦略暖深
        const w = 1 - sstep(-0.62, 0.0, y);
        c.lerp(new THREE.Color(COL.antrum), 0.42 * w);
        // 斑驳色差
        const m = fbm(x * 2.4 + 1.7, y * 2.4 - 0.9, z * 2.4 + 0.6);
        c.multiplyScalar(0.94 + 0.12 * m);
        // 小弯侧略压暗
        if (x < 0.0 && y > -0.2) c.multiplyScalar(0.96);
      },
    });

    // ---- 食管断端（纵行皱襞 + 顶端环形切口 / 暗色管腔） ----
    addSweep(g, {
      pts: [[-0.245, 1.36, -0.03], [-0.215, 1.22, -0.02], [-0.175, 1.08, -0.01], [-0.115, 0.95, 0.0], [-0.05, 0.84, 0.0]],
      radii: [0.150, 0.145, 0.145, 0.158, 0.21],
      color: COL.stub, kind: 'tissue', radial: 30, segT: 48, bump: esoBump,
      cutStart: true, capOpts: { rim: COL.rimEso, lumen: COL.lumen },
      varAmp: 0.05, name: 'esophagus',
      fn: (c, x, y, z) => {
        // 纵行皱襞明暗：绕食管轴的方位角（轴在 xy 平面内由 (−0.245,1.36) 指向 (−0.05,0.84)）
        const dx = x - (-0.245), dy = y - 1.36;
        const s = dx * 0.351 + dy * (-0.936);           // 沿轴
        const px = dx * 0.936 + dy * 0.351;             // 垂直轴（xy 内）
        const ang = Math.atan2(z + 0.02, px);
        c.multiplyScalar(0.91 + 0.13 * (0.5 + 0.5 * Math.cos(ang * 10 + 0.4)));
        c.lerp(new THREE.Color(COL.stubLight), 0.35 * sstep(-0.05, 0.08, z)); // 前侧略亮
        // 靠近贲门与胃壁同色，消掉两网格交线的锯齿
        c.lerp(new THREE.Color(COL.wall), sstep(1.00, 0.90, y));
      },
    });

    // ---- 幽门 → 十二指肠球部 → 降部断端（环状皱襞 + 斜向上切口 / 暗色管腔） ----
    addSweep(g, {
      pts: [
        [-0.38, -0.63, 0.03], [-0.52, -0.585, 0.03], [-0.66, -0.50, 0.04], [-0.78, -0.38, 0.05],
        [-0.83, -0.24, 0.06], [-0.82, -0.12, 0.08], [-0.78, -0.04, 0.11],
      ],
      radii: [0.170, 0.165, 0.165, 0.155, 0.150, 0.145, 0.138],
      color: COL.stub, kind: 'tissue', radial: 24, segT: 72, bump: duoBump,
      cutEnd: true, capOpts: { rim: COL.rimDuo, lumen: COL.lumen },
      varAmp: 0.05, name: 'duodenum',
      fn: (c, x, y, z) => {
        c.lerp(new THREE.Color(COL.stubLight), 0.50 * sstep(-0.62, -0.30, y)); // 球部略亮
        // 环形皱襞明暗：靠断端 0.36 范围内按到断端距离起伏
        const dEnd = Math.hypot(x + 0.78, y + 0.04, z - 0.11);
        if (dEnd < 0.38) c.multiplyScalar(0.92 + 0.11 * (0.5 + 0.5 * Math.cos(dEnd * 58.0)));
        // 靠近幽门与胃壁同色，消掉交线锯齿
        c.lerp(new THREE.Color(COL.wall), sstep(-0.60, -0.48, x));
      },
    });

    // ---- 大弯脂肪条（两排分叶脂肪垫，投影贴附胃壁） ----
    const fatOut = surfacePath(stomachSdf, FAT_OUT, 0.050, FAT_OUT_R);
    const fatIn = surfacePath(stomachSdf, FAT_IN, 0.008, FAT_IN_R);
    addSweep(g, {
      pts: fatIn.pts, radii: FAT_IN_R, color: COL.fatIn, kind: 'fat', radial: 12, segT: 72, bump: fatBumpB,
      occ: stomachSdf, occAmt: [0.26, 0.18], occDepth: [0.10, 0.26], varAmp: 0.08, varFreq: 3.4, name: 'greater-curvature-fat-inner',
      fn: (c, x, y, z) => { c.lerp(new THREE.Color(COL.fatHi), 0.35 * sstep(-0.05, 0.06, z)); },
    });
    addSweep(g, {
      pts: fatOut.pts, radii: FAT_OUT_R, color: COL.fatOut, kind: 'fat', radial: 14, segT: 84, bump: fatBumpA,
      occ: stomachSdf, occAmt: [0.30, 0.20], occDepth: [0.10, 0.28], varAmp: 0.09, varFreq: 3.4, name: 'greater-curvature-fat-outer',
      fn: (c, x, y, z) => { c.lerp(new THREE.Color(COL.fatHi), 0.45 * sstep(-0.05, 0.07, z)); },
    });
    // 脂肪条首尾圆头封口（避免露出开口）
    for (const [arr, radii, col, k] of [[fatOut, FAT_OUT_R, COL.fatOut, 0], [fatIn, FAT_IN_R, COL.fatIn, 1]]) {
      for (const [idx, r] of [[0, radii[0]], [1, radii[radii.length - 1]]]) {
        const p = arr.ends[idx];
        addSphere(g, r * 1.15, p, col, 'fat', { seg: 12, segH: 8, scale: [1, 1, 1], varAmp: 0.08 });
      }
    }

    // ---- 表面血管 / 皱褶线（投影贴面细线） ----
    for (let i = 0; i < VESSELS.length; i++) {
      const [col, pts, radii] = VESSELS[i];
      addSweep(g, {
        sdf: stomachSdf, push: 0.001, pts, radii, color: col, kind: 'tissue',
        radial: 6, segT: 44, varAmp: 0.04, name: `surface-line-${i}`,
      });
    }

    return g;
  },
};