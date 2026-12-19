// 15 膀胱 · 倒梨形囊袋（膀胱尖 + 脐尿管索 / 膀胱体 / 膀胱颈 + 尿道断端）
// + 双侧输尿管断端与入壁袖口 + 前壁圆形展示窗（圆润肌肉壁切缘 / 黏膜皱襞 / 膀胱三角 + 双侧输尿管口 + 尿道内口）
import * as THREE from 'three';
import {
  smin, smax, sdEllipsoid, fbm, sdfMesh, addSweep, solidMat, sstep,
} from '../lib/organKit.js';

const COL = {
  body: '#f3ab88', bodyHi: '#f9bd9c',
  rim: '#f9e2cf',
  mucosa: '#f3ab8a', mucosaHi: '#fbc4a4', mucosaLo: '#cf8162',
  trigone: '#fdc6a2', trigoneHi: '#ffd8ba', dark: '#642a1e',
  ureter: '#f6dcae', ureterRim: '#fdecc6', ureterLumen: '#b68a58',
  urethra: '#f2ab88', urethraHi: '#f6bd9d', urethraRim: '#f6e4d2', urethraLumen: '#8a4a30',
  urachus: '#e8bcae', urachusHi: '#f0c9bd', urachusRim: '#f4d8cd', urachusLumen: '#cf9a8e',
};

// ---------- 外轮廓母线 r(y)（单位 unit；Hermite 平滑插值，自标准图逐行实测换算） ----------
const PROF = [
  [-1.06, 0.060], [-1.02, 0.112], [-0.97, 0.155], [-0.855, 0.28], [-0.74, 0.425], [-0.63, 0.545],
  [-0.51, 0.645], [-0.40, 0.72], [-0.28, 0.765], [-0.17, 0.79], [-0.05, 0.80], [0.06, 0.79],
  [0.17, 0.765], [0.29, 0.715], [0.40, 0.67], [0.52, 0.565], [0.63, 0.46], [0.75, 0.335],
  [0.86, 0.225], [0.98, 0.135], [1.06, 0.055], [1.125, 0.0],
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

// ---------- 展示窗 / 内腔浅碗 / 膀胱三角参数 ----------
const KZ = 0.84;                 // 前后略扁
const WIN = { cx: 0, cy: -0.235, r: 0.505, round: 0.04 };
const RIM_R = 0.522, RIM_T = 0.029;
const CAV_SKIN = 0.075;          // 内腔离外壁的最小壁厚（碗边沿外壁内收自然收口）
// 膀胱三角：输尿管口 (±0.41, −0.555) → 尿道内口 (0, −0.725)
const TRI = { ax: -0.41, bx: 0.41, ay: -0.36, cy: -0.72, midY: -0.325 };
const ORIF = { x: 0.41, y: -0.36, uy: -0.725 };

function segDistSq(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay;
  let t = ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = px - ax - vx * t, dy = py - ay - vy * t;
  return dx * dx + dy * dy;
}
// 三角有向距离（三边半平面 max；内部为负）
function triSd(x, y) {
  const pTop = y - TRI.ay;
  const pL = -0.6598 * (x - TRI.ax) - 0.7515 * (y - TRI.ay);
  const pR = 0.6598 * (x - TRI.bx) - 0.7515 * (y - TRI.ay);
  return Math.max(pTop, pL, pR);
}
function ridgeDistSq(x, y) {
  const dE2 = Math.min(
    segDistSq(x, y, TRI.ax, TRI.ay, 0, TRI.cy),
    segDistSq(x, y, TRI.bx, TRI.ay, 0, TRI.cy),
  );
  const dT2 = Math.min(
    segDistSq(x, y, TRI.ax, TRI.ay, 0, TRI.midY),
    segDistSq(x, y, TRI.bx, TRI.ay, 0, TRI.midY),
  );
  return [dE2, dT2];
}

// ---------- 外壁 SDF：旋转母线 + 双侧输尿管入壁袖口 + 轻微有机起伏 ----------
function outerSdf(x, y, z) {
  const r = profR(y);
  const rho = Math.sqrt(x * x + (z / KZ) * (z / KZ));
  let d = (rho - r) * KZ;
  if (y > 0.06 && y < 0.76) {                      // 输尿管入壁袖口（按 y 区间跳过，省算力）
    d = smin(d, sdEllipsoid(x, y, z, 0.55, 0.405, -0.28, 0.092, 0.108, 0.092), 0.09);
    d = smin(d, sdEllipsoid(x, y, z, -0.55, 0.405, -0.28, 0.092, 0.108, 0.092), 0.09);
  }
  // 轻微有机起伏（廉价三角噪声，替代 fbm）
  return d + 0.007 * (0.6 * Math.sin(x * 4.6 + 0.6) * Math.sin(y * 4.3 - 0.4) + 0.4 * Math.sin(y * 5.1 + z * 4.6 + 1.2));
}

// ---------- 内腔浅碗：抛物面底 zB(x,y) + 黏膜浮雕 disp(x,y)（正值 = 向腔内 / 向观察者隆起） ----------
function bowlZ(x, y) {
  const dy = y + 0.45;
  return 0.18 + 0.30 * x * x + 0.50 * dy * dy;
}
function foldPhase(x, y) {
  return 46 * y + 2.9 * Math.sin(3.6 * x + 0.5) + 1.6 * Math.sin(6.0 * x + 2.2 * y) + 1.0 * Math.sin(2.4 * x - 3.0 * y + 1.1);
}
function dispAt(x, y) {
  const tri = triSd(x, y);
  const mT = 1 - sstep(-0.07, 0.015, tri);
  const ridge = 0.5 + 0.5 * Math.sin(foldPhase(x, y));
  const dE2 = Math.min(segDistSq(x, y, TRI.ax, TRI.ay, 0, TRI.cy), segDistSq(x, y, TRI.bx, TRI.ay, 0, TRI.cy));
  const dT2 = Math.min(segDistSq(x, y, TRI.ax, TRI.ay, 0, TRI.midY), segDistSq(x, y, TRI.bx, TRI.ay, 0, TRI.midY));
  let d = 0.012 * mT;
  d += 0.020 * (Math.pow(ridge, 0.7) - 0.52) * (1 - mT);
  d += 0.022 * Math.exp(-dE2 / 0.002116) + 0.016 * Math.exp(-dT2 / 0.001764);
  // 三个开口凹窝（仅三角角部附近才计算）
  const exL = (x + ORIF.x) / 0.074, ey = (y - ORIF.y) / 0.050;
  const eL = Math.sqrt(exL * exL + ey * ey);
  const exR = (x - ORIF.x) / 0.074;
  const eR = Math.sqrt(exR * exR + ey * ey);
  const ux = x / 0.054, uy = (y - ORIF.uy) / 0.060;
  const eU = Math.sqrt(ux * ux + uy * uy);
  d -= 0.046 * (1 - sstep(0.70, 1.35, eL)) + 0.046 * (1 - sstep(0.70, 1.35, eR)) + 0.046 * (1 - sstep(0.70, 1.35, eU));
  return d;
}

// 壳体：外壁 ∩ 腔外，再减去圆窗塞子
function shellSdf(x, y, z) {
  const o = outerSdf(x, y, z);
  const hB = bowlZ(x, y) - dispAt(x, y) - z;         // <0 = 在碗面之前（腔 / 塞子）
  const cav = smax(hB, o + CAV_SKIN, 0.03);          // <0 = 内腔（离外壁 ≥ CAV_SKIN）
  let d = smax(o, -cav, 0.03);
  const rhoW = Math.hypot(x - WIN.cx, y - WIN.cy);
  const plug = smax(rhoW - WIN.r, hB, WIN.round);
  d = smax(d, -plug, WIN.round);
  return d;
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

// ---------- 着色常量（预分配） ----------
const C_BODY_HI = new THREE.Color(COL.bodyHi);
const C_RIM = new THREE.Color(COL.rim);
const C_MUC = new THREE.Color(COL.mucosa);
const C_MUC_HI = new THREE.Color(COL.mucosaHi);
const C_MUC_LO = new THREE.Color(COL.mucosaLo);
const C_TRI = new THREE.Color(COL.trigone);
const C_TRI_HI = new THREE.Color(COL.trigoneHi);
const C_DARK = new THREE.Color(COL.dark);
const C_UR_HI = new THREE.Color(COL.urethraHi);
const C_URA_HI = new THREE.Color(COL.urachusHi);
const _c2 = new THREE.Color();

function shellFn(c, x, y, z) {
  const dO = outerSdf(x, y, z);
  const hB = bowlZ(x, y) - dispAt(x, y) - z;
  const rhoW = Math.hypot(x - WIN.cx, y - WIN.cy);
  // 外壁基色
  const tTop = sstep(-0.35, 0.95, y);
  c.lerp(C_BODY_HI, 0.75 * tTop);
  c.multiplyScalar(1 - 0.05 * sstep(-0.25, -1.0, y) * (1 - tTop));
  const tOuter = 1 - sstep(0.010, 0.050, -dO);           // 1 = 外壁表面
  const tBowl = (1 - tOuter) * (1 - sstep(0.010, 0.055, hB)); // 1 = 碗（黏膜）面
  const nearWin = 1 - sstep(0.035, 0.085, Math.abs(rhoW - WIN.r));
  if (tOuter < 0.999) {
    // ---- 黏膜 / 膀胱三角颜色 ----
    const tri = triSd(x, y);
    const mT = 1 - sstep(-0.07, 0.015, tri);
    const ridge = 0.5 + 0.5 * Math.sin(foldPhase(x, y));
    const [dE2, dT2] = ridgeDistSq(x, y);
    const rb = Math.max(Math.exp(-dE2 / 0.002116), Math.exp(-dT2 / 0.001764));
    const ic = _c2.copy(C_MUC);
    if (mT < 0.999) {
      ic.lerp(C_MUC_HI, 0.68 * sstep(0.46, 0.94, ridge) * (1 - mT));
      ic.lerp(C_MUC_LO, 0.62 * sstep(0.46, 0.06, ridge) * (1 - mT));
    }
    // 三角形外侧紧邻的浅褶沟（让隆堤更立体）
    const dR = Math.sqrt(Math.min(dE2, dT2));
    ic.multiplyScalar(1 - 0.16 * Math.exp(-((dR - 0.085) * (dR - 0.085)) / (0.032 * 0.032)) * (1 - mT));
    ic.lerp(C_TRI, mT);
    ic.lerp(C_TRI_HI, 0.90 * rb * (0.35 + 0.65 * mT));
    // 三个开口内深色
    const oL = Math.hypot((x + ORIF.x) / 0.070, (y - ORIF.y) / 0.048);
    const oR = Math.hypot((x - ORIF.x) / 0.070, (y - ORIF.y) / 0.048);
    const oU = Math.hypot(x / 0.052, (y - ORIF.uy) / 0.060);
    const wDark = (1 - sstep(0.60, 1.25, Math.min(oL, oR))) + (1 - sstep(0.60, 1.25, oU));
    ic.lerp(C_DARK, Math.min(1, wDark) * 0.95);
    // 切缘（窗壁圆环）：淡奶油粉；碗面之外的腔壁用黏膜基色
    const wRim = (1 - tBowl) * nearWin * sstep(0.006, 0.030, -dO);
    const wSide = (1 - tBowl) * (1 - nearWin);
    c.lerp(ic, wSide);
    c.lerp(C_RIM, wRim * 0.94);
    c.lerp(ic, tBowl);
  }
}

export default {
  id: 'bladder',
  name: '膀胱',
  en: 'BLADDER',
  detail: '倒梨形囊袋：膀胱尖 + 脐尿管索 · 膀胱体 · 膀胱颈与尿道断端 · 双侧输尿管断端 · 前壁圆形展示窗（肌肉壁切缘）· 黏膜皱襞 · 膀胱三角与双侧输尿管口、尿道内口',
  anchors: [
    { id: 'apex', name: '膀胱尖', p: [0.0, 1.08, 0.06] },
    { id: 'dome', name: '膀胱体', p: [0.5, 0.25, 0.52] },
    { id: 'urachus', name: '脐尿管索', p: [0.0, 1.36, -0.04] },
    { id: 'ureter-left', name: '输尿管（左）', p: [0.88, 1.02, -0.27] },
    { id: 'trigone', name: '膀胱三角', p: [0.0, -0.48, 0.28] },
    { id: 'ureteric-orifice', name: '输尿管口', p: [0.41, -0.36, 0.26] },
    { id: 'internal-urethral-orifice', name: '尿道内口', p: [0.0, -0.725, 0.25] },
    { id: 'urethra', name: '尿道', p: [0.0, -1.18, 0.13] },
    { id: 'bladder-neck', name: '膀胱颈', p: [0.0, -0.86, 0.3] },
  ],
  build() {
    const g = new THREE.Group();

    // ---- 膀胱壳体（外壁 + 窗壁切缘 + 内腔黏膜 / 膀胱三角，单网格；法线朝观察者，无背面发黑） ----
    sdfMesh(g, shellSdf, [-0.86, -1.08, -0.78], [0.86, 1.14, 0.74], 0.027, COL.body, {
      varAmp: 0.05, varFreq: 2.8, occAmt: [0.26, 0.18], occDepth: [0.14, 0.38],
      fn: shellFn, name: 'bladder-shell',
    });

    // ---- 展示窗缘圆环（投影贴到外壁，闭合） ----
    const N = 48, OVL = 4;
    const rimPts = [];
    for (let i = 0; i <= N + OVL; i++) {
      const a = (i / N) * Math.PI * 2;
      const x = Math.cos(a) * RIM_R;
      const y = WIN.cy + Math.sin(a) * RIM_R;
      const r = profR(y);
      const z = KZ * Math.sqrt(Math.max(0.02, r * r - x * x));
      rimPts.push([x, y, z]);
    }
    addSweep(g, {
      pts: rimPts, radii: [RIM_T], color: COL.rim, kind: 'tissue', radial: 10, segT: 128,
      sdf: outerSdf, push: 0.010, iters: 12, varAmp: 0.03, name: 'window-rim',
      bump: (t, a) => 1 + 0.025 * Math.sin(a * 3 + t * 22),
    });

    // ---- 双侧输尿管（后外上方斜向下入壁；上端厚壁切口） ----
    for (const sx of [1, -1]) {
      const sw = addSweep(g, {
        pts: [
          [0.90 * sx, 1.21, -0.34], [0.895 * sx, 1.02, -0.34], [0.845 * sx, 0.80, -0.34],
          [0.755 * sx, 0.60, -0.33], [0.655 * sx, 0.47, -0.32], [0.53 * sx, 0.40, -0.29],
        ],
        radii: [0.064, 0.064, 0.064, 0.066, 0.070, 0.080], color: COL.ureter, kind: 'tissue',
        radial: 16, segT: 32, bump: (t, a) => 1 + 0.025 * Math.sin(a * 3 + t * 19),
        cutStart: true, capOpts: { rim: COL.ureterRim, lumen: COL.ureterLumen },
        varAmp: 0.05, name: 'ureter',
        fn: (c, x, y) => { c.multiplyScalar(0.95 + 0.06 * sstep(0.4, 1.2, y)); },
      });
      addRimCap(g, sw.start, -1, COL.ureterRim, COL.ureterLumen, 0.024);
    }

    // ---- 尿道（膀胱颈向下短管；下端厚壁切口 + 暗腔） ----
    const ur = addSweep(g, {
      pts: [[0, -0.86, 0.006], [0, -1.0, 0.012], [0, -1.16, 0.022], [0, -1.34, 0.035]],
      radii: [0.146, 0.124, 0.108, 0.095], color: COL.urethra, kind: 'tissue', radial: 22, segT: 26,
      bump: (t, a) => 1 + 0.02 * Math.sin(a * 3 + t * 15),
      cutEnd: true, capOpts: { rim: COL.urethraRim, lumen: COL.urethraLumen },
      varAmp: 0.05, name: 'urethra',
      fn: (c, x, y) => { c.lerp(C_UR_HI, 0.6 * sstep(-1.0, -1.3, y)); },
    });
    addRimCap(g, ur.end, 1, COL.urethraRim, COL.urethraLumen, 0.028);

    // ---- 脐尿管索（膀胱尖顶端细条状断端，略带纤维竖纹） ----
    addSweep(g, {
      pts: [[0, 1.02, -0.035], [0, 1.16, -0.048], [0, 1.30, -0.056], [0, 1.43, -0.045]],
      radii: [0.036, 0.028, 0.024, 0.021], color: COL.urachus, kind: 'tissue', radial: 10, segT: 28,
      bump: (t, a) => 1 + 0.09 * Math.sin(a * 5 + t * 9) + 0.05 * Math.sin(t * 30 + a * 2),
      cutEnd: true, capOpts: { rim: COL.urachusRim, lumen: COL.urachusLumen },
      varAmp: 0.06, name: 'urachus',
      fn: (c, x, y) => { c.lerp(C_URA_HI, sstep(1.05, 1.4, y) * 0.6); },
    });

    return g;
  },
};