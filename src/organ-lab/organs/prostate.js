// 16 前列腺 · 栗子形腺体（底宽圆、尖窄）+ 正中纵沟（前面观可见，背面另作浅沟）+ 双侧分叶状精囊（桑葚球簇 + 蓝紫背侧）
// + 双侧输精管末端（壶腹 + 顶口）+ 上 / 下尿道断端（厚壁环 + 暗腔）
import * as THREE from 'three';
import {
  smin, sdEllipsoid, fbm, sdfMesh, addSweep, solidMat, sstep,
} from '../lib/organKit.js';

const COL = {
  gland: '#cf9169', glandLight: '#e0a882', glandLow: '#c2835c', glandHi: '#e6ad86',
  vesPeach: '#dca37c', vesLight: '#e8b08a', vesLav: '#b3a0d8', vesBlue: '#8fb3d8',
  vas: '#f2cfa8', vasHi: '#f6d9b6', vasRim: '#fbe9cc', vasLumen: '#b98d5e',
  urethra: '#efcda0', urethraLow: '#f0c996', urethraRim: '#f8e2c0', urethraLumen: '#673919',
};

// ---------- 腺体母线 r(y)（Hermite 平滑插值；自标准图逐行实测换算） ----------
const PROF = [
  [-0.92, 0.0], [-0.90, 0.065], [-0.865, 0.102], [-0.82, 0.128], [-0.758, 0.170], [-0.696, 0.224],
  [-0.634, 0.277], [-0.572, 0.331], [-0.51, 0.381], [-0.45, 0.423], [-0.39, 0.456], [-0.33, 0.483],
  [-0.26, 0.502], [-0.20, 0.515], [-0.14, 0.515], [-0.08, 0.505], [-0.016, 0.485], [0.046, 0.452],
  [0.10, 0.42], [0.145, 0.385], [0.18, 0.345], [0.205, 0.285], [0.222, 0.20], [0.234, 0.10], [0.240, 0.0],
];
const MT = (() => {
  const n = PROF.length, m = new Array(n);
  for (let i = 0; i < n; i++) {
    if (i === 0) m[i] = (PROF[1][1] - PROF[0][1]) / (PROF[1][0] - PROF[0][0]);
    else if (i === n - 1) m[i] = (PROF[n - 1][1] - PROF[n - 2][1]) / (PROF[n - 1][0] - PROF[n - 2][0]);
    else m[i] = (PROF[i + 1][1] - PROF[i - 1][1]) / (PROF[i + 1][0] - PROF[i - 1][0]);
  }
  return m;
})();
function profR(y) {
  const n = PROF.length;
  if (y <= PROF[0][0]) return PROF[0][1];
  if (y >= PROF[n - 1][0]) return PROF[n - 1][1];
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (PROF[mid][0] <= y) lo = mid; else hi = mid; }
  const y0 = PROF[lo][0], y1 = PROF[hi][0], h = y1 - y0, t = (y - y0) / h;
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * PROF[lo][1] + (t3 - 2 * t2 + t) * h * MT[lo]
    + (-2 * t3 + 3 * t2) * PROF[hi][1] + (t3 - t2) * h * MT[hi];
}

// ---------- 腺体 SDF ----------
const KZ = 0.80;
function grooveW(y) {
  return (1 - sstep(0.10, 0.22, y)) * sstep(-0.90, -0.68, y);
}
function grooveFront(x, y, z) {
  if (z <= 0.02) return 0;
  const xc = 0.014 * Math.sin((y + 0.25) * 2.6);
  const dx = x - xc;
  return grooveW(y) * Math.exp(-(dx * dx) / (0.078 * 0.078)) * sstep(0.02, 0.24, z);
}
function grooveBack(x, y, z) {
  if (z >= -0.02) return 0;
  const xc = -0.010 * Math.sin((y + 0.25) * 2.4);
  const dx = x - xc;
  return grooveW(y) * Math.exp(-(dx * dx) / (0.086 * 0.086)) * sstep(0.02, 0.24, -z);
}
function glandSdf(x, y, z) {
  const r = profR(y);
  const rho = Math.sqrt(x * x + (z / KZ) * (z / KZ));
  let d = (rho - r) * KZ;
  // 正中沟（前面主沟深 0.052；背面浅沟深 0.028）——正值为向内挖
  if (z > 0.02) d += 0.054 * grooveFront(x, y, z);
  else if (z < -0.02) d += 0.030 * grooveBack(x, y, z);
  d += 0.010 * (fbm(x * 3.0 + 1.1, y * 3.0 - 0.6, z * 3.0 + 0.4) - 0.5)
    + 0.005 * (fbm(x * 7.5 + 4, y * 7.5 + 2, z * 7.5 - 3) - 0.5);
  return d;
}

// ---------- 精囊：沿弯曲轴线的球簇（圆润分叶 / 桑葚状） ----------
function catmull3(P, u) {
  const n = P.length - 1;
  const f = Math.max(0, Math.min(0.9999, u)) * n;
  const i = Math.floor(f), t = f - i;
  const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[Math.min(n, i + 1)], p3 = P[Math.min(n, i + 2)];
  const t2 = t * t, t3 = t2 * t;
  return [0, 1, 2].map((k) => 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2
    + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3));
}
const VES_AXIS = [[0.14, 0.12, -0.08], [0.30, 0.30, -0.11], [0.44, 0.52, -0.12], [0.57, 0.76, -0.12], [0.70, 1.02, -0.10]];
const VES_R = [[0, 0.105], [0.18, 0.15], [0.36, 0.175], [0.52, 0.185], [0.68, 0.17], [0.84, 0.14], [1, 0.105]];
function vesR(u) {
  for (let i = 0; i < VES_R.length - 1; i++) {
    if (u <= VES_R[i + 1][0]) {
      const t = (u - VES_R[i][0]) / (VES_R[i + 1][0] - VES_R[i][0]);
      return VES_R[i][1] + (VES_R[i + 1][1] - VES_R[i][1]) * t;
    }
  }
  return 0.10;
}
function makeVesicleSpheres(sx) {
  const P = VES_AXIS.map((p) => [p[0] * sx, p[1], p[2]]);
  const sph = [];
  const ST = 15;
  for (let i = 0; i < ST; i++) {
    const u = 0.03 + 0.94 * (i / (ST - 1));
    const c = catmull3(P, u);
    const ca = catmull3(P, Math.max(0, u - 0.02)), cb = catmull3(P, Math.min(1, u + 0.02));
    let tx = cb[0] - ca[0], ty = cb[1] - ca[1], tz = cb[2] - ca[2];
    const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    // 面内法向 n1 = (-ty, tx, 0)（单位），n2 = t × n1
    const n1x = -ty, n1y = tx, n1z = 0;
    const n2x = ty * n1z - tz * n1y, n2y = tz * n1x - tx * n1z, n2z = tx * n1y - ty * n1x;
    const R = vesR(u);
    sph.push([c[0], c[1], c[2], 0.76 * R]);            // 轴心球
    for (let k = 0; k < 3; k++) {
      const ang = k * 2.0944 + i * 1.9 + 0.4 + 0.35 * Math.sin(i * 1.3);
      const off = 0.64 * R;
      const al = 0.045 * (k - 1) * (i % 2 ? 1 : -1);
      sph.push([
        c[0] + (Math.cos(ang) * n1x + Math.sin(ang) * n2x) * off + tx * al,
        c[1] + (Math.cos(ang) * n1y + Math.sin(ang) * n2y) * off + ty * al,
        c[2] + (Math.cos(ang) * n1z + Math.sin(ang) * n2z) * off + tz * al,
        0.43 * R * (1 + 0.12 * Math.sin(i * 2.1 + k * 2.3)),
      ]);
    }
  }
  const tip = catmull3(P, 1.0);
  sph.push([tip[0], tip[1], tip[2], 0.085]);
  return sph;
}
function makeVesSdf(sx, sph) {
  return (x, y, z) => {
    let d = 1e9;
    for (let i = 0; i < sph.length; i++) {
      const s = sph[i];
      const dx = x - s[0], dy = y - s[1], dz = z - s[2];
      d = smin(d, Math.sqrt(dx * dx + dy * dy + dz * dz) - s[3], 0.024);
    }
    return d + 0.004 * (Math.sin(x * 8.3 + 1.0) * Math.sin(y * 7.7 - 0.5 + z * 3.1));
  };
}

// ---------- 切面厚壁圆环 + 内缩暗色管腔（局部 helper） ----------
const _zAxis = new THREE.Vector3(0, 0, 1);
function addRimCap(group, info, facing, rimHex, lumenHex, rimT) {
  const t = info.tangent.clone().multiplyScalar(facing).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(_zAxis, t);
  const R = info.radius;
  const rimMat = solidMat(rimHex, 'tissue', { cc: 0.3, rough: 0.62 });
  const lumenMat = solidMat(lumenHex, 'tissue', { rough: 0.86, cc: 0.14, side: 'double' });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(Math.max(0.004, R - rimT), rimT, 12, 32), rimMat);
  rim.position.copy(info.pos).addScaledVector(t, 0.004);
  rim.quaternion.copy(q);
  const lumen = new THREE.Mesh(new THREE.CircleGeometry(Math.max(0.004, R - rimT * 1.65), 32), lumenMat);
  lumen.position.copy(info.pos).addScaledVector(t, -0.010);
  lumen.quaternion.copy(q);
  rim.castShadow = true; rim.receiveShadow = true;
  group.add(rim, lumen);
}

// ---------- 着色常量 ----------
const C_GL_HI = new THREE.Color(COL.glandLight);
const C_GL_LO = new THREE.Color(COL.glandLow);
const C_GL_LB = new THREE.Color(COL.glandHi);
const C_V_PEACH = new THREE.Color(COL.vesPeach);
const C_V_HI = new THREE.Color(COL.vesLight);
const C_V_LAV = new THREE.Color(COL.vesLav);
const C_V_BLUE = new THREE.Color(COL.vesBlue);
const C_VAS_HI = new THREE.Color(COL.vasHi);
const C_UR_LO = new THREE.Color(COL.urethraLow);
const _c2 = new THREE.Color();

function glandFn(c, x, y, z) {
  const t = sstep(-0.9, 0.2, y);
  c.lerp(C_GL_HI, 0.55 * t);
  c.lerp(C_GL_LO, 0.35 * (1 - t));
  // 纵沟压暗
  const g = grooveFront(x, y, z) + 0.6 * grooveBack(x, y, z);
  c.multiplyScalar(1 - 0.19 * g);
  // 两叶饱满高光
  const ax = Math.abs(x);
  const h = Math.exp(-((ax - 0.25) * (ax - 0.25)) / (0.15 * 0.15)) * sstep(-0.58, -0.08, y) * (1 - sstep(0.0, 0.22, y)) * sstep(0.0, 0.22, z);
  c.lerp(C_GL_LB, 0.32 * h);
  // 细斑驳
  const m = fbm(x * 3.6 + 1.5, y * 3.6 - 0.8, z * 3.6 + 2.2);
  c.multiplyScalar(0.94 + 0.12 * m);
}

function makeVesFn(sx) {
  const B = [0.14 * sx, 0.12, -0.08];
  const dl = Math.hypot(0.56, 0.90, -0.02);
  const dx = 0.56 * sx / dl, dy = 0.90 / dl, dz = -0.02 / dl;
  const nx = 0.848 * sx, ny = -0.527;
  return (c, x, y, z) => {
    const vx = x - B[0], vy = y - B[1];
    const out = vx * nx + vy * ny;
    const u = Math.max(0, Math.min(1, (vx * dx + vy * dy + (z - B[2]) * dz) / 0.96));
    const depth = -(z + 0.105);
    const tHi = sstep(0.15, 0.9, u);
    c.lerp(C_V_HI, 0.42 * tHi);
    const mix = depth * 0.85 + out * 1.12 + (u - 0.40) * 0.15 - 0.01;
    c.lerp(C_V_LAV, sstep(0.0, 0.06, mix) * 0.95);
    c.lerp(C_V_BLUE, sstep(0.07, 0.16, mix) * 0.95);
    const m = fbm(x * 7.0 + 1.0, y * 7.0 + 2.0, z * 7.0 - 1.0);
    c.multiplyScalar(0.92 + 0.14 * m);
  };
}

export default {
  id: 'prostate',
  name: '前列腺',
  en: 'PROSTATE',
  detail: '栗子形前列腺（底宽圆、尖窄）· 正中纵沟分左右两叶 · 上 / 下尿道断端 · 双侧分叶状精囊（蜜桃色 + 淡紫蓝背侧）· 双侧输精管末端',
  anchors: [
    { id: 'gland', name: '前列腺腺体', p: [-0.3, -0.25, 0.3] },
    { id: 'median-groove', name: '正中纵沟', p: [0.0, -0.15, 0.42] },
    { id: 'apex', name: '前列腺尖', p: [0.0, -0.78, 0.2] },
    { id: 'base', name: '前列腺底', p: [0.18, 0.1, 0.34] },
    { id: 'seminal-vesicle', name: '精囊', p: [0.42, 0.62, 0.1] },
    { id: 'vas-deferens', name: '输精管末端', p: [0.215, 0.72, 0.09] },
    { id: 'urethra-top', name: '尿道（上段）', p: [0.0, 0.3, 0.17] },
    { id: 'urethra-bottom', name: '尿道（下段）', p: [0.0, -1.08, 0.13] },
  ],
  build() {
    const g = new THREE.Group();

    // ---- 腺体（栗子形 + 正中沟） ----
    sdfMesh(g, glandSdf, [-0.55, -0.94, -0.45], [0.55, 0.26, 0.45], 0.030, COL.gland, {
      varAmp: 0.06, varFreq: 3.0, occAmt: [0.34, 0.24], occDepth: [0.13, 0.36],
      fn: glandFn, name: 'prostate-gland',
    });

    // ---- 双侧精囊（球簇 SDF） ----
    for (const sx of [1, -1]) {
      const sph = makeVesicleSpheres(sx);
      const vsdf = makeVesSdf(sx, sph);
      const min = sx > 0 ? [0.06, 0.06, -0.33] : [-0.84, 0.06, -0.33];
      const max = sx > 0 ? [0.84, 1.15, 0.10] : [-0.06, 1.15, 0.10];
      sdfMesh(g, vsdf, min, max, 0.025, COL.vesPeach, {
        varAmp: 0.07, varFreq: 3.2, occAmt: [0.30, 0.22], occDepth: [0.10, 0.26],
        fn: makeVesFn(sx), name: 'seminal-vesicle',
      });
    }

    // ---- 双侧输精管末端（弧形上行 + 壶腹 + 顶口） ----
    for (const sx of [1, -1]) {
      const sw = addSweep(g, {
        pts: [
          [0.11 * sx, 0.08, 0.14], [0.125 * sx, 0.26, 0.145], [0.155 * sx, 0.48, 0.10],
          [0.215 * sx, 0.72, 0.055], [0.295 * sx, 0.94, 0.02], [0.365 * sx, 1.15, 0.0],
        ],
        radii: [0.054, 0.048, 0.044, 0.042, 0.040, 0.038], color: COL.vas, kind: 'tissue',
        radial: 14, segT: 34, bump: (t, a) => 1 + 0.035 * Math.sin(t * 16 + a * 2),
        cutEnd: true, capOpts: { rim: COL.vasRim, lumen: COL.vasLumen },
        varAmp: 0.05, name: 'vas-deferens',
        fn: (c, x, y) => { c.lerp(C_VAS_HI, 0.55 * sstep(0.55, 1.1, y)); },
      });
      addRimCap(g, sw.end, 1, COL.vasRim, COL.vasLumen, 0.016);
    }

    // ---- 尿道（上段：自腺体底穿出，厚壁切口） ----
    const ut = addSweep(g, {
      pts: [[0, 0.04, 0.055], [0, 0.19, 0.062], [0, 0.33, 0.078]], radii: [0.092, 0.088, 0.086],
      color: COL.urethra, kind: 'tissue', radial: 22, segT: 14, cutEnd: true,
      capOpts: { rim: COL.urethraRim, lumen: COL.urethraLumen }, varAmp: 0.05, name: 'urethra-top',
    });
    addRimCap(g, ut.end, 1, COL.urethraRim, COL.urethraLumen, 0.026);

    // ---- 尿道（下段：自腺体尖穿出，厚壁切口 + 暗腔） ----
    const ub = addSweep(g, {
      pts: [[0, -0.80, 0.01], [0, -0.95, 0.02], [0, -1.12, 0.035]], radii: [0.105, 0.098, 0.090],
      color: COL.urethraLow, kind: 'tissue', radial: 22, segT: 18, cutEnd: true,
      capOpts: { rim: COL.urethraRim, lumen: COL.urethraLumen }, varAmp: 0.05, name: 'urethra-bottom',
      fn: (c) => { c.lerp(C_UR_LO, 0.5); },
    });
    addRimCap(g, ub.end, 1, COL.urethraRim, COL.urethraLumen, 0.026);

    return g;
  },
};