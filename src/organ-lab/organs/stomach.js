// 08 胃 · J 形：食管断端（纵行皱襞 + 管腔）· 贲门 / 胃底 · 胃体 / 胃窦 · 幽门括约肌鼓环
//           · 十二指肠球部与降部断端（环形皱襞 + 管腔）· 大弯两排分叶脂肪条 · 表面血管 / 皱褶线
import * as THREE from 'three';
import {
  TAU, smin, smax, sdEllipsoid, sdRoundCone, fbm, sdfMesh, addSweep, addSphere, sstep, projectPoint, sdfGrad,
} from '../lib/organKit.js';
import { getOrganicDebugMode } from '../lib/organMaterial.js';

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
  d = smin(d, sdRoundCone(x, y, z, -0.390, -0.628, 0.03, -0.430, -0.610, 0.03, 0.226, 0.226), 0.014); // 幽门括约肌环（局灶清晰鼓环）
  d = smin(d, sdRoundCone(x, y, z, -0.430, -0.610, 0.03, -0.470, -0.600, 0.03, 0.156, 0.156), 0.026); // 幽门管出口
  const cardia = sdRoundCone(x, y, z, -0.13, 0.98, -0.02, -0.03, 0.84, 0.0, 0.20, 0.27); // 贲门
  d = smin(d, smin(cardia, d, 0.12), 0.12);
  // 角切迹（incisura angularis）：胃小弯胃体-胃窦交界的鲜明折角凹陷（正面与 3/4 视角均一眼可读）
  d = smax(d, -sdEllipsoid(x, y, z, -0.34, -0.29, 0.05, 0.215, 0.105, 0.42), 0.020);
  // 胃体/胃底纵行皱襞（黏膜皱襞示意性外显；胃窦方向渐平）
  const rugEnv = sstep(-0.42, -0.08, y) * (1 - 0.35 * sstep(0.86, 1.08, y));
  const rugAng = Math.atan2(z, x - 0.30);
  const rug = Math.sin(rugAng * 10 + 0.9 * Math.sin(y * 4.6 + 0.5)) * (0.55 + 0.45 * Math.sin(y * 8.2 + 1.1));
  d += 0.0150 * rugEnv * rug;
  // 柔和肌层起伏 + 细褶（≤ 0.011 < 0.4×0.034）
  d += 0.019 * (fbm(x * 2.4 + 1.1, y * 2.4 + 0.4, z * 2.4 - 0.6) - 0.5) +
       0.006 * (fbm(x * 5.2 + 3.1, y * 5.2 - 1.7, z * 5.2 + 2.2) - 0.5);
  return d;
}

// 皱襞着色辅助（与 SDF 中的 rug 保持同相位）
function rugAt(x, y, z) {
  const env = sstep(-0.42, -0.08, y) * (1 - 0.35 * sstep(0.86, 1.08, y));
  const ang = Math.atan2(z, x - 0.30);
  const v = Math.sin(ang * 10 + 0.9 * Math.sin(y * 4.6 + 0.5)) * (0.55 + 0.45 * Math.sin(y * 8.2 + 1.1));
  return env * v;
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
  detail: 'J 形胃：食管断端（纵行皱襞 + 管腔）· 贲门与胃底 · 胃体 / 胃窦 · 角切迹（incisura angularis）· 幽门括约肌环 · 胃体纵行皱襞与胃体→胃窦蠕动波（动态）· 十二指肠球部与降部断端（环形皱襞 + 管腔）· 大弯分叶脂肪条 · 表面血管纹',
  anchors: [
    { id: 'esophagus-cut', name: '食管断端', p: [-0.22, 1.25, 0.1] },
    { id: 'cardia', name: '贲门', p: [-0.08, 0.9, 0.18] },
    { id: 'fundus', name: '胃底', p: [0.42, 1.05, 0.05] },
    { id: 'body', name: '胃体', p: [0.34, 0.3, 0.47] },
    { id: 'rugae', name: '胃皱襞', p: [0.38, 0.28, 0.50] },
    { id: 'greater-curvature', name: '胃大弯', p: [0.9, 0.14, 0.2] },
    { id: 'lesser-curvature', name: '胃小弯', p: [-0.02, 0.38, 0.4] },
    { id: 'incisura-angularis', name: '角切迹', p: [-0.22, -0.29, 0.24] },
    { id: 'antrum', name: '胃窦', p: [0.2, -0.72, 0.38] },
    { id: 'pylorus', name: '幽门括约肌环', p: [-0.42, -0.61, 0.22] },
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
        // 角切迹压深（沿胃小弯全厚度凹陷沟）
        const inc = Math.exp(-(((x + 0.26) / 0.14) ** 2 + ((y + 0.29) / 0.09) ** 2 + ((z - 0.06) / 0.34) ** 2));
        c.multiplyScalar(1 - 0.20 * inc);
        // 纵行皱襞：脊略亮、沟略深
        const rg = rugAt(x, y, z);
        if (rg > 0) c.multiplyScalar(1 - 0.105 * rg);
        else c.lerp(new THREE.Color(COL.fundus), 0.11 * (-rg));
        // 幽门括约肌环：环状鼓环提亮
        const ring = Math.exp(-(((x + 0.408) / 0.058) ** 2 + ((y + 0.612) / 0.238) ** 2 + ((z - 0.03) / 0.238) ** 2));
        c.lerp(new THREE.Color('#fbd2c2'), 0.50 * ring);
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
        [-0.455, -0.612, 0.03], [-0.56, -0.575, 0.03], [-0.67, -0.49, 0.04], [-0.78, -0.38, 0.05],
        [-0.83, -0.24, 0.06], [-0.82, -0.12, 0.08], [-0.78, -0.04, 0.11],
      ],
      radii: [0.158, 0.170, 0.165, 0.155, 0.150, 0.145, 0.138],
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
  // P2 生理动效：胃体 → 胃窦 蠕动波（沿胃轴截面的半透明收缩波带，纯时间函数、seek(t) 可复现）
  initStateRig(group) {
    // 胃体上部 → 胃体 → 胃窦 → 幽门前 轴线（世界局部坐标）
    const axis = new THREE.CatmullRomCurve3([
      [0.30, 0.34, 0.02], [0.30, 0.08, 0.02], [0.31, -0.18, 0.03], [0.25, -0.42, 0.04],
      [0.11, -0.60, 0.04], [-0.08, -0.655, 0.04], [-0.26, -0.635, 0.03],
    ].map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, 'centripetal');
    const ST = 48, COLS = 36;
    const ROW_OFF = [-0.060, -0.045, -0.030, -0.015, 0, 0.015, 0.030, 0.045, 0.060];
    const ROW_W = [0, 0.22, 0.56, 0.84, 1.0, 0.84, 0.56, 0.22, 0];
    const ROWS = ROW_OFF.length;
    const loops = new Float32Array((ST + 1) * COLS * 3);
    const Z = new THREE.Vector3(0, 0, 1);
    for (let s = 0; s <= ST; s++) {
      const u = s / ST;
      const c = axis.getPointAt(u);
      const T = axis.getTangentAt(u).normalize();
      const N = new THREE.Vector3().crossVectors(T, Z);
      if (N.lengthSq() < 1e-6) N.set(1, 0, 0);
      N.normalize();
      const B = new THREE.Vector3().crossVectors(T, N).normalize();
      for (let k = 0; k < COLS; k++) {
        const a = (k / COLS) * TAU;
        const ca = Math.cos(a), sa = Math.sin(a);
        const dx = N.x * ca + B.x * sa;
        const dy = N.y * ca + B.y * sa;
        const dz = N.z * ca + B.z * sa;
        // 由轴心向外步进求与胃壁 SDF 的交点，再二分细化
        let prevR = 0.02;
        let prevD = stomachSdf(c.x + dx * prevR, c.y + dy * prevR, c.z + dz * prevR);
        let rHit = -1;
        for (let step = 1; step <= 64; step++) {
          const r = 0.02 + 1.05 * (step / 64);
          const d = stomachSdf(c.x + dx * r, c.y + dy * r, c.z + dz * r);
          if (prevD < 0 && d >= 0) {
            let lo = prevR, hi = r;
            for (let it = 0; it < 12; it++) {
              const mid = 0.5 * (lo + hi);
              const dm = stomachSdf(c.x + dx * mid, c.y + dy * mid, c.z + dz * mid);
              if (dm < 0) lo = mid; else hi = mid;
            }
            rHit = 0.5 * (lo + hi);
            break;
          }
          prevR = r; prevD = d;
        }
        if (rHit < 0) rHit = 0.30;
        const rr = rHit + 0.016; // 贴壁略外浮，避免与胃壁穿插
        const o = (s * COLS + k) * 3;
        loops[o] = c.x + dx * rr; loops[o + 1] = c.y + dy * rr; loops[o + 2] = c.z + dz * rr;
      }
    }
    const pos = new Float32Array(ROWS * COLS * 3);
    const wt = new Float32Array(ROWS * COLS);
    const idx = [];
    for (let r = 0; r < ROWS; r++) {
      for (let k = 0; k < COLS; k++) wt[r * COLS + k] = ROW_W[r];
      if (r < ROWS - 1) {
        for (let k = 0; k < COLS; k++) {
          const k1 = (k + 1) % COLS;
          const a = r * COLS + k, b = r * COLS + k1, d = (r + 1) * COLS + k, e = (r + 1) * COLS + k1;
          idx.push(a, b, e, a, e, d);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aWeight', new THREE.BufferAttribute(wt, 1));
    geo.setIndex(idx);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0.10, -0.15, 0.03), 1.35);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color('#ffd9a6') }, uOpacity: { value: 0 } },
      vertexShader: `attribute float aWeight; varying float vW;
        void main() { vW = aWeight; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying float vW;
        void main() {
          float al = vW * uOpacity;
          if (al < 0.002) discard;
          gl_FragColor = vec4(uColor, al);
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    const band = new THREE.Mesh(geo, mat);
    band.name = 'peristaltic-wave';
    band.frustumCulled = false;
    band.renderOrder = 14;
    group.add(band);
    group.userData.stateRig = {
      band, loops, mat, ST, COLS, ROWS, ROW_OFF, axis,
    };
  },
  updateState(group, time, load = 0) {
    const sr = group.userData && group.userData.stateRig;
    if (!sr || !sr.loops) return;
    const { band, loops, mat, ST, COLS, ROWS, ROW_OFF, axis } = sr;
    const cycle = 7.0; // 7 秒一次完整蠕动（胃体 → 胃窦）
    const uRaw = ((time / cycle) % 1 + 1) % 1;
    const env = sstep(0.02, 0.16, uRaw) * (1 - sstep(0.84, 0.98, uRaw));
    const pathLen = axis.getLength();
    const pu = 0.07 + 0.80 * uRaw;
    const posAttr = band.geometry.attributes.position;
    const pos = posAttr.array;
    for (let r = 0; r < ROWS; r++) {
      // 带宽按世界尺寸约 ±0.05，换算成弧长参数 u
      const ru = Math.max(0, Math.min(0.999, pu + (ROW_OFF[r] / pathLen)));
      const f = ru * ST;
      const i0 = Math.min(ST - 1, Math.floor(f));
      const frac = f - i0;
      const o0 = i0 * COLS * 3, o1 = (i0 + 1) * COLS * 3;
      for (let k = 0; k < COLS; k++) {
        const a = o0 + k * 3, b = o1 + k * 3;
        const dst = (r * COLS + k) * 3;
        pos[dst] = loops[a] + (loops[b] - loops[a]) * frac;
        pos[dst + 1] = loops[a + 1] + (loops[b + 1] - loops[a + 1]) * frac;
        pos[dst + 2] = loops[a + 2] + (loops[b + 2] - loops[a + 2]) * frac;
      }
    }
    posAttr.needsUpdate = true;
    const isClay = getOrganicDebugMode() === 'clay';
    band.visible = !isClay && env > 0.01;
    mat.uniforms.uOpacity.value = isClay ? 0 : env * (0.42 + 0.18 * load);
  },
};