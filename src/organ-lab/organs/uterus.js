// 13 子宫 · 倒梨形（圆拱宫底 + 折痕 / 倒三角宫体 + 前中线纵沟 / 峡部 / 宫颈两瓣圆唇）
// + 前壁剖开的阴道袖口（内壁纵行皱襞 + 底端厚壁圆环与暗腔）+ 双侧输卵管（拱形 → 壶腹 → 漏斗）与 9 指伞端
// + 卵巢（卵泡隆起）+ 卵巢固有韧带 + 子宫圆韧带
import * as THREE from 'three';
import {
  smin, smax, sdSphere, sdEllipsoid, sdRoundCone, fbm, sdfMesh, addSweep, addSphere, solidMat, sstep,
} from '../lib/organKit.js';

const COL = {
  body: '#f18a8a', fundus: '#f59d94', fundusLight: '#f9a69e', groove: '#d67772',
  cuff: '#f2a596', cuffCut: '#f8b8aa', cuffInner: '#e2877d', lumen: '#6e3a3d',
  tube: '#f4a297', tubeLight: '#f8b0a3', fimbria: '#f6b0a2', fimbriaTip: '#f9c0b2',
  ovary: '#f6d9a6', ovaryLight: '#fbe6c2', ovaryDeep: '#ebc995', lig: '#f6c9b4',
};
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// ---------- 子宫 + 宫颈 SDF ----------
function uterusSdf(x, y, z) {
  let d = sdEllipsoid(x, y, z, 0, 0.80, 0, 0.57, 0.30, 0.37); // U1 宫底圆拱
  let b = sdEllipsoid(x, y, z, 0, 0.48, 0, 0.66, 0.42, 0.36); // U2 宫体上段
  b = smin(b, sdEllipsoid(x, y, z, 0, 0.22, 0, 0.44, 0.40, 0.31), 0.18); // U3 宫体下段
  b = smin(b, sdEllipsoid(x, y, z, 0, -0.18, 0, 0.27, 0.26, 0.26), 0.14); // U4 峡部
  d = smin(d, b, 0.075); // 与宫体融合 → 柔和宫底折痕
  d = smin(d, sdEllipsoid(x, y, z, 0, -0.54, 0.02, 0.30, 0.27, 0.28), 0.13); // U5 宫颈阴道部（圆鼓）
  d = smax(d, -sdRoundCone(x, y, z, 0, -0.93, 0.16, 0, -0.62, 0.21, 0.060, 0.026), 0.055); // U6 宫颈下缘两唇间纵沟（切迹）
  d = smax(d, -sdRoundCone(x, y, z, 0, 0.56, 0.44, 0, -0.08, 0.40, 0.050, 0.048), 0.07); // U7 宫体前中线纵沟
  return d; // 表面光滑（细微色差交给 paint 的 fbm 顶点色，控制构建耗时）
}

// ---------- 前壁剖开的阴道上段袖口 SDF ----------
function cuffSdf(x, y, z) {
  const r = Math.hypot(x, z);
  const t = clamp01((y + 0.54) / 0.90); // 0 顶 → 1 底
  const rout = 0.30 + (0.245 - 0.30) * t;
  const phi = Math.atan2(x, z); // 0 朝前，±π 朝后
  const rin = 0.166 + 0.021 * (0.5 + 0.5 * Math.cos(phi * 10 + 0.4)) - 0.012 * t;
  let d = smax(r - rout, rin - r, 0.02); // 管壁（内壁带 4 条纵行圆脊）
  d = smax(d, y + 0.54, 0.03); // 顶 y = −0.54
  d = smax(d, -(y + 1.44), 0.02); // 底 y = −1.44 平切
  d = smax(d, z - 0.05, 0.025); // 前壁剖开（切面 z = +0.05）
  return d;
}

// ---------- 卵巢 SDF（+X 侧定义，左侧用 x 取反复用） ----------
function ovarySdfP(x, y, z) {
  const cx = 0.99, cy = 0.34, cz = 0.03;
  let d = sdEllipsoid(x, y, z, cx, cy, cz, 0.235, 0.205, 0.185);
  d = smin(d, sdSphere(x, y, z, cx + 0.09, cy + 0.08, cz + 0.12, 0.050), 0.045);
  d = smin(d, sdSphere(x, y, z, cx + 0.14, cy - 0.03, cz + 0.10, 0.050), 0.045);
  d = smin(d, sdSphere(x, y, z, cx + 0.03, cy - 0.10, cz + 0.13, 0.050), 0.045);
  d = smin(d, sdSphere(x, y, z, cx - 0.07, cy + 0.05, cz + 0.11, 0.050), 0.045);
  d = smin(d, sdSphere(x, y, z, cx + 0.06, cy, cz + 0.155, 0.048), 0.045);
  return d;
}

// 输卵管伞指尖（+X 侧）：角度（绕卵巢中心）、z、指尖半径
const OV = [0.99, 0.34, 0.03];
const FIMB = [
  { a: 78, z: 0.02, r: 0.044 }, { a: 58, z: 0.10, r: 0.044 }, { a: 38, z: -0.04, r: 0.045 },
  { a: 17, z: 0.10, r: 0.046 }, { a: -6, z: -0.05, r: 0.046 }, { a: -29, z: 0.09, r: 0.045 },
  { a: -54, z: -0.03, r: 0.044 }, { a: -79, z: 0.08, r: 0.040 }, { a: -102, z: 0.00, r: 0.038 },
];
const TUBE = [
  [0.52, 0.74, 0.02], [0.78, 0.86, 0.03], [1.00, 0.95, 0.02], [1.22, 0.90, 0.00],
  [1.40, 0.76, -0.02], [1.48, 0.60, -0.02], [1.44, 0.46, 0.00], [1.34, 0.39, 0.04],
];
const TUBE_R = [0.068, 0.064, 0.070, 0.084, 0.094, 0.100, 0.110, 0.126];

export default {
  id: 'uterus',
  name: '子宫',
  en: 'UTERUS',
  detail: '倒梨形子宫（圆拱宫底 + 折痕、宫体前中线纵沟、峡部、宫颈两瓣圆唇）· 前壁剖开的阴道袖口（内壁纵行皱襞 + 底端圆环切口与暗腔）· 双侧输卵管（峡部 → 壶腹 → 漏斗）与 9 指伞端 · 卵巢（卵泡隆起）· 卵巢固有韧带 · 子宫圆韧带',
  anchors: [
    { id: 'fundus', name: '宫底', p: [0.0, 1.0, 0.2] },
    { id: 'body', name: '宫体', p: [0.35, 0.3, 0.26] },
    { id: 'isthmus', name: '子宫峡部', p: [0.0, -0.16, 0.26] },
    { id: 'cervix', name: '宫颈', p: [0.12, -0.55, 0.26] },
    { id: 'vaginal-cuff', name: '阴道袖口', p: [0.22, -1.25, 0.05] },
    { id: 'fallopian-tube', name: '输卵管', p: [1.0, 0.95, 0.08] },
    { id: 'ampulla', name: '输卵管壶腹部', p: [1.36, 0.74, 0.06] },
    { id: 'fimbriae', name: '输卵管伞', p: [1.22, 0.55, 0.14] },
    { id: 'ovary', name: '卵巢', p: [0.99, 0.34, 0.2] },
    { id: 'round-ligament', name: '子宫圆韧带', p: [0.74, 0.38, 0.33] },
  ],
  build() {
    const g = new THREE.Group();

    // ---- 子宫 + 宫颈 ----
    sdfMesh(g, uterusSdf, [-0.70, -0.86, -0.42], [0.70, 1.13, 0.44], 0.028, COL.body, {
      varAmp: 0.06, varFreq: 3.4, occAmt: [0.46, 0.32], occDepth: [0.10, 0.28], name: 'uterus-cervix',
      fn: (c, x, y, z) => {
        // 宫底提亮
        c.lerp(new THREE.Color(COL.fundusLight), 0.38 * clamp01((y - 0.55) / 0.55));
        // 宫底-宫体弧形折痕带压暗
        const yCrease = 0.70 + 0.03 * (x / 0.60) * (x / 0.60);
        const w1 = 1 - sstep(0.02, 0.16, Math.abs(y - yCrease));
        c.multiplyScalar(1 - 0.07 * w1);
        // 前中线纵沟
        const w2 = (1 - sstep(0.03, 0.10, Math.abs(x))) * sstep(-0.18, -0.02, y) * (1 - sstep(0.55, 0.68, y)) * sstep(0.10, 0.24, z);
        c.lerp(new THREE.Color(COL.groove), 0.42 * w2);
        // 宫颈两唇间切迹
        const w3 = (1 - sstep(0.02, 0.10, Math.abs(x))) * (1 - sstep(-0.60, -0.78, y));
        c.lerp(new THREE.Color(COL.groove), 0.45 * w3);
        // 细斑驳
        c.multiplyScalar(0.95 + 0.10 * fbm(x * 3.0 + 0.6, y * 3.0 - 0.4, z * 3.0 + 1.7));
      },
    });

    // ---- 阴道袖口（前壁剖开） ----
    sdfMesh(g, cuffSdf, [-0.34, -1.48, -0.34], [0.34, -0.48, 0.14], 0.022, COL.cuff, {
      varAmp: 0.055, varFreq: 3.2, occAmt: [0.48, 0.32], occDepth: [0.10, 0.26], name: 'vaginal-cuff',
      fn: (c, x, y, z) => {
        const r = Math.hypot(x, z);
        // 内壁变深 + 纵行皱襞明暗
        const wIn = sstep(0.235, 0.185, r) * (1 - sstep(0.02, 0.06, z));
        const fold = 0.5 + 0.5 * Math.cos(Math.atan2(x, z) * 10 + 0.4);
        c.lerp(new THREE.Color(COL.cuffInner), 0.80 * wIn);
        if (wIn > 0) c.multiplyScalar(0.93 + 0.13 * fold * wIn);
        // 切边断面提亮
        const wCut = (1 - sstep(0.012, 0.032, Math.abs(z - 0.05))) * sstep(0.18, 0.20, r);
        c.lerp(new THREE.Color(COL.cuffCut), 0.72 * wCut);
        // 底部切口提亮
        c.lerp(new THREE.Color(COL.cuffCut), 0.35 * sstep(-1.40, -1.44, y));
      },
    });
    // 暗色管腔底片
    const lumenGeo = new THREE.CircleGeometry(0.20, 28);
    const lumenMesh = new THREE.Mesh(lumenGeo, solidMat(COL.lumen, 'tissue'));
    lumenMesh.rotation.x = -Math.PI / 2;
    lumenMesh.position.set(0, -1.418, 0);
    lumenMesh.receiveShadow = true;
    lumenMesh.name = 'vaginal-lumen';
    g.add(lumenMesh);

    // ---- 双侧附件 ----
    for (const sx of [1, -1]) {
      const mx = (p) => [p[0] * sx, p[1], p[2]];

      // 输卵管（峡部 → 壶腹 → 漏斗）
      addSweep(g, {
        pts: TUBE.map(mx), radii: TUBE_R, color: COL.tube, kind: 'tissue', radial: 18, segT: 56,
        bump: (t, a) => 1 + 0.018 * Math.sin(a * 3 + t * 40), varAmp: 0.055, name: 'fallopian-tube',
        fn: (c, x, y) => { c.lerp(new THREE.Color(COL.tubeLight), 0.28 * clamp01((y - 0.45) / 0.5)); },
      });

      // 伞端 9 指（从漏斗口散开托住卵巢）
      for (let i = 0; i < FIMB.length; i++) {
        const f = FIMB[i];
        const ang = (f.a * Math.PI) / 180;
        const dirx = Math.cos(ang), diry = Math.sin(ang);
        const tip = [OV[0] + 0.272 * dirx, OV[1] + 0.272 * diry, OV[2] + f.z];
        const k = (i - 4) / 4; // −1..1 沿伞口从左到右
        const start = [1.33 + 0.025 * Math.cos(ang) - 0.03 * diry, 0.405 + 0.045 * Math.sin(ang) + 0.02 * dirx, 0.035 + 0.02 * k];
        const mid = [
          0.5 * (start[0] + tip[0]) + dirx * 0.055,
          0.5 * (start[1] + tip[1]) + diry * 0.055,
          0.5 * (start[2] + tip[2]) + 0.02 * (i % 2 ? 1 : -1),
        ];
        const ri = f.r;
        addSweep(g, {
          pts: [start, mid, tip].map(mx), radii: [ri, ri * 0.80, ri * 0.62], color: COL.fimbria, kind: 'tissue',
          radial: 10, segT: 14, varAmp: 0.05, name: `fimbria-${sx > 0 ? 'L' : 'R'}-${i}`,
          fn: (c, x, y, z) => { c.lerp(new THREE.Color(COL.fimbriaTip), 0.35 * clamp01((tip[0] * sx - x * sx) / 0.2)); },
        });
        addSphere(g, ri * 0.60, mx(tip), COL.fimbriaTip, 'tissue', { seg: 10, segH: 8, varAmp: 0.04 });
      }

      // 卵巢（SDF：主椭球 + 卵泡隆起）
      const osx = sx;
      const ovFn = (x, y, z) => ovarySdfP(x * osx, y, z);
      const bb = sx > 0 ? [[0.72, 0.09, -0.19], [1.27, 0.59, 0.25]] : [[-1.27, 0.09, -0.19], [-0.72, 0.59, 0.25]];
      sdfMesh(g, ovFn, bb[0], bb[1], 0.022, COL.ovary, {
        varAmp: 0.06, varFreq: 3.8, occAmt: [0.36, 0.24], occDepth: [0.07, 0.20], name: `ovary-${sx > 0 ? 'L' : 'R'}`,
        fn: (c, x, y, z) => {
          c.lerp(new THREE.Color(COL.ovaryLight), 0.35 * clamp01((y - 0.30) / 0.22));
          c.multiplyScalar(1 - 0.10 * sstep(0.28, 0.12, y));
          c.multiplyScalar(0.94 + 0.12 * fbm(x * 6.5 + 2.1, y * 6.5 - 1.3, z * 6.5 + 0.5));
        },
      });

      // 卵巢固有韧带
      addSweep(g, {
        pts: [[0.78, 0.37, 0.03], [0.68, 0.44, 0.04], [0.58, 0.51, 0.05], [0.48, 0.57, 0.05]].map(mx),
        radii: [0.028, 0.036, 0.040, 0.044], color: COL.lig, kind: 'membrane', radial: 12, segT: 20,
        varAmp: 0.05, name: 'ovarian-ligament',
      });

      // 子宫圆韧带（末端圆钝）
      addSweep(g, {
        pts: [[0.44, 0.60, 0.22], [0.58, 0.51, 0.30], [0.72, 0.39, 0.33], [0.84, 0.26, 0.31], [0.93, 0.14, 0.27]].map(mx),
        radii: [0.046, 0.044, 0.041, 0.037, 0.034], color: COL.lig, kind: 'membrane', radial: 12, segT: 24,
        varAmp: 0.05, name: 'round-ligament',
      });
      addSphere(g, 0.034, mx([0.93, 0.14, 0.27]), COL.lig, 'tissue', { seg: 12, segH: 9, varAmp: 0.04 });
    }
    return g;
  },
};