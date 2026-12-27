// 11 肠道 · 大肠门框（盲肠 + 弯曲阑尾 → 升结肠 → 肝曲 → 横结肠 → 脾曲 → 降结肠 → 乙状结肠 → 直肠切口）
// 饱满结肠袋（28 节，中心线周期收缩）+ 三条纵行结肠带（liberia / mesocolica / omentalis）+ 肠脂垂（appendices epiploicae）
// + 框内 6 层波浪盘绕、前后错层、管壁更紧更光滑的小肠（十二指肠断端 → 回肠 → 回盲部）
// 动态：横结肠借横结肠系膜悬吊，做小幅前后/上下摆动（deterministic seek(t)）
import * as THREE from 'three';
import { TAU, addSweep, addSphere, addTorus, sstep, sampleRadii, periodicConstriction } from '../lib/organKit.js';

const COL = {
  colon: '#ef8a70', colonLight: '#f59a7e', colonDeep: '#e57c64', rectum: '#ed856b',
  taenia: '#f3977a', taeniaLight: '#f8a68b', cecum: '#ef8a70', appendix: '#f2997f', appendixTip: '#f5a78f',
  small: '#f8ae9a', smallLight: '#fbc4b3', smallBack: '#e99783',
  epiploic: '#f6dfa0', epiploicLight: '#fdf1c8', epiploicDeep: '#eccf86',
};
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// ---------- 大肠中心线（盲肠 → 直肠）与基准半径 ----------
const COLON = [
  [-0.78, -0.89, 0.06], [-0.79, -0.79, 0.08], [-0.80, -0.66, 0.10], [-0.82, -0.54, 0.09], [-0.86, -0.42, 0.06], // 盲肠
  [-0.90, -0.28, 0.04], [-0.91, -0.05, 0.02], [-0.90, 0.25, 0.02], [-0.89, 0.52, 0.03], // 升结肠
  [-0.88, 0.72, 0.05], [-0.80, 0.86, 0.08], [-0.62, 0.92, 0.11], [-0.42, 0.87, 0.14], // 肝曲（宽弯，避免内侧自交）
  [-0.20, 0.77, 0.17], [0.04, 0.70, 0.18], [0.30, 0.72, 0.17], [0.52, 0.83, 0.15], // 横结肠
  [0.68, 1.00, 0.11], [0.85, 1.04, 0.05], [0.93, 0.86, 0.01], [0.91, 0.64, -0.02], // 脾曲（宽弯）
  [0.90, 0.42, -0.03], [0.89, 0.14, -0.03], [0.88, -0.16, -0.01], [0.86, -0.42, 0.04], // 降结肠
  [0.84, -0.64, 0.13], [0.70, -0.80, 0.20], [0.48, -0.88, 0.23], [0.28, -0.86, 0.20], [0.12, -0.92, 0.13], // 乙状结肠
  [0.03, -1.08, 0.06], [0.01, -1.32, 0.05], [0.00, -1.52, 0.05], [0.00, -1.64, 0.06], // 直肠
];
const COLON_R = [
  0.040, 0.160, 0.265, 0.268, 0.225, 0.200, 0.200, 0.200, 0.200,
  0.200, 0.205, 0.210, 0.212, 0.214, 0.214, 0.212, 0.208,
  0.205, 0.200, 0.200, 0.202, 0.202, 0.200, 0.198, 0.195, 0.190,
  0.185, 0.180, 0.180, 0.180, 0.178, 0.176, 0.180, 0.192,
];
const SEG_COLON = 480;
const RAD_COLON = 26;
const N_SAC = 28;
const sacAmp = (t) => sstep(0.055, 0.15, t) * (1 - sstep(0.885, 0.95, t)); // 盲肠与直肠段光滑
// 变半径扫掠 + 沿中心线周期收缩 = 最省事的结肠袋（无需重新网格化）
const haustraCore = periodicConstriction({
  count: N_SAC, depth: 0.245, bulge: 0.12, power: 0.55, phase: 0.35, envelope: sacAmp,
});
const sacProf = (t) => haustraCore.profile(t);
const haustra = (t, a) => {
  const h = sacAmp(t);
  if (h <= 0) return 1;
  return haustraCore(t, a) * (1 + h * (0.020 * Math.sin(a * 2 + t * 82) + 0.010 * Math.sin(a * 5 - t * 130)));
};

// ---------- 结肠带（3 条：游离带 / 系膜带 / 网膜带，互隔 120°）贴合表面的纵行隆起软带 ----------
let _colonFrameCache = null;
function colonFrameData() {
  if (!_colonFrameCache) {
    const curve = new THREE.CatmullRomCurve3(COLON.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, 'centripetal');
    const frames = curve.computeFrenetFrames(SEG_COLON, false);
    _colonFrameCache = { curve, frames };
  }
  return _colonFrameCache;
}
function buildTaeniaPts(angleOff = 0, baseR = 0.040) {
  const { curve, frames } = colonFrameData();
  const N = 170;
  const t0 = 0.125, t1 = 0.80;
  const cs = [], ts = [], Os = [], ds = [], rRaw = [], fades = [];
  for (let i = 0; i < N; i++) {
    const tt = t0 + (t1 - t0) * (i / (N - 1));
    ts.push(tt);
    cs.push(curve.getPointAt(tt));
  }
  // 弯曲外侧方向（宽窗口二阶差分 → 9 点滑动平均，避免弯道处乱摆）
  for (let i = 0; i < N; i++) {
    let ox = 0, oy = 0;
    if (i >= 4 && i < N - 4) {
      ox = -(cs[i - 4].x - 2 * cs[i].x + cs[i + 4].x);
      oy = -(cs[i - 4].y - 2 * cs[i].y + cs[i + 4].y);
    }
    const l = Math.hypot(ox, oy);
    if (l > 0.004) Os.push([ox / l, oy / l]); else Os.push([0, 0]);
  }
  for (let i = 0; i < N; i++) {
    let sx = 0, sy = 0, c = 0;
    for (let k = Math.max(0, i - 4); k <= Math.min(N - 1, i + 4); k++) { sx += Os[k][0]; sy += Os[k][1]; c++; }
    let ox = sx / c, oy = sy / c;
    const l = Math.hypot(ox, oy);
    if (l > 1e-6) { ox /= l; oy /= l; } else { ox = 0; oy = 0; }
    Os[i] = [ox, oy];
  }
  const Z = new THREE.Vector3(0, 0, 1);
  const F = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    const tt = ts[i];
    const idx = Math.min(SEG_COLON, Math.max(0, Math.round(tt * SEG_COLON)));
    const Nv = frames.normals[idx], Bv = frames.binormals[idx];
    F.set(Os[i][0] * 0.07, Os[i][1] * 0.07, 1).normalize();
    const nb = Nv.dot(F), bb = Bv.dot(F);
    const a = Math.atan2(bb, nb) + angleOff;
    ds.push([Nv.x * Math.cos(a) + Bv.x * Math.sin(a), Nv.y * Math.cos(a) + Bv.y * Math.sin(a), Nv.z * Math.cos(a) + Bv.z * Math.sin(a)]);
    rRaw.push(sampleRadii(COLON_R, tt) * haustra(tt, a));
    fades.push(sstep(t0, t0 + 0.025, tt) * (1 - sstep(t1 - 0.03, t1, tt)));
  }
  // 仅沿径向对结肠袋起伏做滑动平均（中心线保持精确，避免弯道切角外露）
  const pts = [], radii = [];
  for (let i = 0; i < N; i++) {
    let sr = 0, c = 0;
    for (let k = Math.max(0, i - 3); k <= Math.min(N - 1, i + 3); k++) { sr += rRaw[k]; c++; }
    const fade = fades[i];
    const rad = baseR * (0.32 + 0.68 * fade);
    const off = sr / c - baseR * 0.4 - baseR * 0.85 * (1 - fade);
    const d = ds[i], p = cs[i];
    pts.push([p.x + d[0] * off, p.y + d[1] * off, p.z + d[2] * off]);
    radii.push(rad);
  }
  return { pts, radii };
}

// ---------- 肠脂垂（appendices epiploicae）：沿游离结肠带两侧垂挂的分叶脂肪小囊 ----------
function buildAppendices(g) {
  const { curve, frames } = colonFrameData();
  const hash = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  const Z = new THREE.Vector3(0, 0, 1);
  const F = new THREE.Vector3();
  const CLUSTERS = 17;
  for (let i = 0; i < CLUSTERS; i++) {
    const tt = 0.145 + 0.665 * ((i + 0.25 + 0.5 * hash(i * 3.7 + 1.3)) / CLUSTERS);
    const p = curve.getPointAt(tt);
    const idx = Math.min(SEG_COLON, Math.max(0, Math.round(tt * SEG_COLON)));
    const Nv = frames.normals[idx], Bv = frames.binormals[idx];
    // 与结肠带一致的前向参考（弯曲处略偏外侧）
    const ox = -(curve.getPointAt(Math.min(1, tt + 0.02)).x - 2 * p.x + curve.getPointAt(Math.max(0, tt - 0.02)).x);
    const oy = -(curve.getPointAt(Math.min(1, tt + 0.02)).y - 2 * p.y + curve.getPointAt(Math.max(0, tt - 0.02)).y);
    const ol = Math.hypot(ox, oy) || 1;
    F.set((ox / ol) * 0.07, (oy / ol) * 0.07, 1).normalize();
    const nb = Nv.dot(F), bb = Bv.dot(F);
    const aFront = Math.atan2(bb, nb);
    const lobes = hash(i * 5.3 + 2.1) > 0.35 ? 2 : 3;
    for (let j = 0; j < lobes; j++) {
      const t2 = Math.max(0.14, Math.min(0.815, tt + (j - (lobes - 1) / 2) * 0.0075));
      const p2 = curve.getPointAt(t2);
      const idx2 = Math.min(SEG_COLON, Math.max(0, Math.round(t2 * SEG_COLON)));
      const N2 = frames.normals[idx2], B2 = frames.binormals[idx2];
      const a = aFront + (j - (lobes - 1) / 2) * 0.34 + (hash(i * 7.9 + j * 2.3) - 0.5) * 0.22;
      const dx = N2.x * Math.cos(a) + B2.x * Math.sin(a);
      const dy = N2.y * Math.cos(a) + B2.y * Math.sin(a);
      const dz = N2.z * Math.cos(a) + B2.z * Math.sin(a);
      const surf = sampleRadii(COLON_R, t2) * haustra(t2, a);
      const r = 0.042 + 0.032 * hash(i * 4.1 + j * 9.7 + 3.3);
      const push = surf * 0.90 + r * 0.10; // 贴壁半埋，呈垂挂分叶脂囊而非悬浮圆珠
      const col = j === 0 ? COL.epiploic : (j % 2 ? COL.epiploicLight : COL.epiploicDeep);
      addSphere(g, r, [p2.x + dx * push, p2.y + dy * push, p2.z + dz * push], col, 'fat', {
        seg: 10, segH: 7, scale: [1.18, 0.80, 0.54],
        rot: [hash(i + j * 3.1) * 0.5 - 0.25, hash(i * 2.7 + j) * 0.7 - 0.35, hash(i * 6.1 + j * 1.7) * 0.6 - 0.3],
        varAmp: 0.06,
      });
    }
  }
}

// ---------- 小肠：6 层波浪盘绕 + 5 个侧向 C 形回转 + 前后错层 ----------
const ROWS = [
  { y: 0.34, x0: -0.40, x1: 0.40, A1: 0.034, l1: 0.58, p1: 0.3, A2: 0.014, l2: 0.29, p2: 1.1, zb: 0.08, za: 0.028, lz: 0.56, pz: 0.2 },
  { y: 0.13, x0: 0.40, x1: -0.40, A1: 0.038, l1: 0.52, p1: 2.4, A2: 0.014, l2: 0.26, p2: 0.4, zb: 0.29, za: 0.028, lz: 0.52, pz: 1.3 },
  { y: -0.08, x0: -0.40, x1: 0.40, A1: 0.036, l1: 0.62, p1: 4.1, A2: 0.016, l2: 0.30, p2: 2.2, zb: 0.04, za: 0.030, lz: 0.60, pz: 2.5 },
  { y: -0.29, x0: 0.40, x1: -0.40, A1: 0.040, l1: 0.49, p1: 1.2, A2: 0.014, l2: 0.25, p2: 3.0, zb: 0.27, za: 0.028, lz: 0.54, pz: 0.7 },
  { y: -0.50, x0: -0.40, x1: 0.40, A1: 0.038, l1: 0.60, p1: 3.1, A2: 0.016, l2: 0.28, p2: 0.9, zb: 0.05, za: 0.030, lz: 0.58, pz: 1.8 },
  { y: -0.71, x0: 0.40, x1: -0.40, A1: 0.036, l1: 0.53, p1: 5.0, A2: 0.014, l2: 0.27, p2: 2.0, zb: 0.09, za: 0.026, lz: 0.54, pz: 3.1 },
  { y: -0.89, x0: -0.36, x1: 0.20, n: 5, A1: 0.026, l1: 0.50, p1: 2.2, A2: 0.010, l2: 0.26, p2: 1.5, zb: 0.04, za: 0.022, lz: 0.55, pz: 0.5 },
];
function buildSmallPts() {
  const pts = [[-0.58, 0.46, 0.10], [-0.51, 0.40, 0.11]]; // 十二指肠断端 → 行 0
  let prevEnd = null;
  for (let r = 0; r < ROWS.length; r++) {
    const R = ROWS[r];
    const n = R.n ?? 7;
    const row = [];
    for (let k = 0; k < n; k++) {
      const x = R.x0 + (R.x1 - R.x0) * (k / (n - 1));
      const dx = x - R.x0;
      const y = R.y + R.A1 * Math.sin(TAU * dx / R.l1 + R.p1) + R.A2 * Math.sin(TAU * dx / R.l2 + R.p2);
      const z = R.zb + R.za * Math.sin(TAU * dx / R.lz + R.pz);
      row.push([x, y, z]);
    }
    if (prevEnd) {
      // C 形回转：在行端外侧鼓出（控制在结肠内缘以内，大小交替）
      const s = Math.sign(prevEnd[0]);
      const yEnd = prevEnd[1], yStart = row[0][1];
      const zm = 0.5 * (prevEnd[2] + row[0][2]);
      const xm = Math.max(Math.abs(prevEnd[0]), Math.abs(row[0][0]));
      const bulge = (r % 2 === 1) ? 0.112 : 0.095;
      const half = Math.max(0.035, Math.abs(yEnd - yStart) * 0.24);
      pts.push([(xm + 0.060) * s, yEnd - half, zm + 0.03]);
      pts.push([(xm + bulge) * s, 0.5 * (yEnd + yStart), zm + 0.015]);
      pts.push([(xm + 0.060) * s, yStart + half, zm + 0.0]);
    }
    for (let k = 0; k < row.length; k++) pts.push(row[k]);
    prevEnd = row[row.length - 1];
  }
  // 末端（回肠）自最后一行右端向后下方绕过，再向前上方汇入盲肠内侧壁（回盲部：可见连续汇入）
  pts.push([0.16, -0.98, -0.03], [-0.02, -1.04, -0.05], [-0.22, -1.01, -0.02], [-0.36, -0.92, 0.06],
    [-0.46, -0.83, 0.13], [-0.54, -0.76, 0.19], [-0.60, -0.72, 0.235], [-0.655, -0.695, 0.225]);
  return pts;
}

export default {
  id: 'intestine',
  name: '肠道',
  en: 'INTESTINES',
  detail: '大肠门框（升结肠 → 肝曲 → 横结肠 → 脾曲 → 降结肠 → 乙状结肠 → 直肠）：盲肠 + 弯曲阑尾，饱满结肠袋 + 三条纵行结肠带（游离带 / 系膜带 / 网膜带）+ 肠脂垂；横结肠借系膜悬吊可小幅摆动（动态）；内侧 6 层波浪盘曲、管壁更紧更光滑的小肠（十二指肠断端 → 空肠 → 回肠），末端回肠自内侧连续汇入盲肠（回盲部双环隆起）',
  anchors: [
    { id: 'cecum', name: '盲肠', p: [-0.8, -0.62, 0.3] },
    { id: 'appendix', name: '阑尾', p: [-0.42, -1.06, 0.16] },
    { id: 'ascending-colon', name: '升结肠', p: [-0.91, 0.1, 0.23] },
    { id: 'hepatic-flexure', name: '结肠肝曲', p: [-0.62, 0.94, 0.3] },
    { id: 'transverse-colon', name: '横结肠', p: [-0.05, 0.72, 0.38] },
    { id: 'splenic-flexure', name: '结肠脾曲', p: [0.82, 1.04, 0.26] },
    { id: 'descending-colon', name: '降结肠', p: [0.89, 0.1, 0.22] },
    { id: 'sigmoid-colon', name: '乙状结肠', p: [0.5, -0.88, 0.42] },
    { id: 'rectum', name: '直肠', p: [0.0, -1.42, 0.25] },
    { id: 'small-intestine', name: '空回肠', p: [0.05, 0.2, 0.34] },
    { id: 'ileocecal-valve', name: '回盲瓣', p: [-0.73, -0.66, 0.39] },
    { id: 'appendiceal-orifice', name: '阑尾开口', p: [-0.80, -0.77, 0.37] },
    { id: 'taenia-coli', name: '结肠带', p: [-0.78, 0.72, 0.28] },
    { id: 'appendices-epiploicae', name: '肠脂垂', p: [-0.9, 0.02, 0.3] },
  ],
  build() {
    const g = new THREE.Group();

    // ---- 大肠（盲肠 → 直肠，含结肠袋与结肠带） ----
    addSweep(g, {
      pts: COLON, radii: COLON_R, color: COL.colon, kind: 'tissue', radial: RAD_COLON, bump: haustra, segT: SEG_COLON,
      cutStart: false, cutEnd: true, capOpts: { rim: '#f8d2c2', lumen: '#8a4a44' }, varAmp: 0.07, varFreq: 3.0, name: 'colon',
      fn: (c, x, y, z, i) => {
        const t = Math.floor(i / RAD_COLON) / SEG_COLON;
        const h = sacAmp(t), p = sacProf(t);
        // 袋顶略亮、袋间沟略深
        c.multiplyScalar(1 + h * (0.10 * p - 0.045));
        // 上部略亮
        c.lerp(new THREE.Color(COL.colonLight), 0.20 * clamp01((y + 0.4) / 1.2));
        // 直肠略深
        if (t > 0.93) c.lerp(new THREE.Color(COL.colonDeep), 0.35);
      },
    });

    // ---- 结肠带（3 条：游离带 / 系膜带 / 网膜带，互隔 120°） ----
    const TAENIAE = [
      { off: 0, r: 0.040, name: 'taenia-coli', lite: 0.35 },
      { off: TAU / 3, r: 0.035, name: 'taenia-mesocolica', lite: 0.32 },
      { off: -TAU / 3, r: 0.035, name: 'taenia-omentalis', lite: 0.32 },
    ];
    for (const td of TAENIAE) {
      const taenia = buildTaeniaPts(td.off, td.r);
      addSweep(g, {
        pts: taenia.pts, radii: taenia.radii, color: COL.taenia, kind: 'tissue', radial: 10, segT: 200,
        varAmp: 0.05, varFreq: 2.8, name: td.name,
        fn: (c, x, y) => { c.lerp(new THREE.Color(COL.taeniaLight), td.lite * clamp01((y + 0.5) / 1.5)); },
      });
    }

    // ---- 肠脂垂（沿结肠带两侧的分叶脂肪小囊） ----
    buildAppendices(g);

    // ---- 阑尾（盲肠下内侧 → 弯曲下行 → 圆钝末梢） ----
    addSweep(g, {
      pts: [
        [-0.72, -0.80, 0.08], [-0.64, -0.90, 0.09], [-0.54, -0.97, 0.10], [-0.44, -1.03, 0.10],
        [-0.37, -1.12, 0.09], [-0.35, -1.20, 0.08], [-0.37, -1.26, 0.07],
      ],
      radii: [0.074, 0.066, 0.059, 0.055, 0.052, 0.050, 0.048], color: COL.appendix, kind: 'tissue',
      radial: 14, segT: 44, varAmp: 0.06, name: 'appendix',
      fn: (c, x, y) => { c.lerp(new THREE.Color(COL.appendixTip), 0.35 * clamp01((-0.9 - y) / 0.35)); },
    });
    addSphere(g, 0.048, [-0.37, -1.26, 0.07], COL.appendixTip, 'tissue', { seg: 12, segH: 9, varAmp: 0.05 });

    // ---- 小肠（6 层波浪盘绕 + C 形回转 + 前后错层） ----
    addSweep(g, {
      pts: buildSmallPts(), radii: [0.120, 0.106, 0.090], color: COL.small, kind: 'tissue', radial: 16, segT: 680,
      bump: (t, a) => 1 + 0.004 * Math.sin(a * 3 + t * 54), cutStart: true, cutEnd: false,
      capOpts: { rim: '#fbc7b5', lumen: '#8a4a44' }, varAmp: 0.050, varFreq: 2.8, name: 'small-intestine',
      fn: (c, x, y, z) => {
        // 上层略亮
        c.lerp(new THREE.Color(COL.smallLight), 0.30 * clamp01((y + 0.9) / 1.5));
        // 后排肠袢压暗，增强前后层次
        c.multiplyScalar(0.90 + 0.14 * clamp01((z + 0.05) / 0.38));
        c.lerp(new THREE.Color(COL.smallBack), 0.16 * clamp01((0.16 - z) / 0.30));
      },
    });

    // ---- 回盲瓣 / 回盲括约肌双环（末端回肠汇入盲肠内侧壁处） ----
    const jDir = new THREE.Vector3(-0.84, 0.42, 0.34).normalize();
    const jq = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), jDir);
    const je = new THREE.Euler().setFromQuaternion(jq);
    addTorus(g, 0.100, 0.024, [-0.552, -0.760, 0.195], '#f6b49c', 'tissue', {
      segR: 12, segT: 30, rot: [je.x, je.y, je.z], varAmp: 0.05,
    });
    addTorus(g, 0.106, 0.026, [-0.588, -0.742, 0.215], '#f4ad96', 'tissue', {
      segR: 12, segT: 30, rot: [je.x, je.y, je.z], varAmp: 0.05,
    });

    // ---- 盲肠前壁内镜地标小窗：回盲瓣唇状皱襞 + 阑尾开口（让新手一眼认出"盲肠底部"） ----
    // cwCz=0.364 略外移避开盲肠凸面前壁穿出，保持腔底深暖黏膜衬色完整干净
    const cwCx = -0.805, cwCy = -0.675, cwCz = 0.364;
    // 1) 窗框切缘（柔和奶油浆膜环）
    addTorus(g, 0.128, 0.017, [cwCx, cwCy, cwCz], '#f9d4c2', 'tissue', {
      segR: 12, segT: 32, scale: [0.98, 1.06, 0.42], rot: [0.06, -0.10, 0], varAmp: 0.03,
    });
    // 2) 深暖黏膜腔衬底（与淡粉外壁形成清晰景深反差）
    addSphere(g, 0.122, [cwCx, cwCy, cwCz - 0.012], '#9b4a42', 'tissue', {
      seg: 20, segH: 14, scale: [0.96, 1.04, 0.20], rot: [0.06, -0.10, 0], varAmp: 0.04,
    });
    // 3) 回盲瓣（ileocecal valve）：内侧壁上下两片饱满唇状皱襞 + 暗色裂隙
    addSphere(g, 0.044, [cwCx + 0.048, cwCy + 0.046, cwCz + 0.004], '#f7bca7', 'tissue', {
      seg: 14, segH: 10, scale: [1.35, 0.56, 0.42], rot: [0, 0, -0.14], varAmp: 0.03,
    });
    addSphere(g, 0.042, [cwCx + 0.048, cwCy + 0.006, cwCz + 0.004], '#f4b09a', 'tissue', {
      seg: 14, segH: 10, scale: [1.32, 0.52, 0.40], rot: [0, 0, -0.14], varAmp: 0.03,
    });
    addSphere(g, 0.026, [cwCx + 0.048, cwCy + 0.025, cwCz + 0.012], '#52201d', 'tissue', {
      seg: 10, segH: 8, scale: [1.65, 0.30, 0.22], rot: [0, 0, -0.14], varAmp: 0.0,
    });
    // 4) 阑尾开口（appendiceal orifice）：下方微凹暗口 + 环周浅粉黏膜褶
    addTorus(g, 0.032, 0.010, [cwCx - 0.018, cwCy - 0.068, cwCz + 0.004], '#f3b29d', 'tissue', {
      segR: 10, segT: 20, scale: [1.08, 0.90, 0.48], rot: [0.06, -0.10, 0], varAmp: 0.02,
    });
    addSphere(g, 0.026, [cwCx - 0.018, cwCy - 0.068, cwCz - 0.002], '#4b1e1b', 'tissue', {
      seg: 12, segH: 8, scale: [1.02, 0.85, 0.32], rot: [0.06, -0.10, 0], varAmp: 0.0,
    });

    return g;
  },
  // P2 生理动效：横结肠借横结肠系膜悬吊，小幅前后/上下摆动（纯时间函数，seek(t) 可复现）
  initStateRig(group) {
    const parts = [];
    group.traverse((o) => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
      const pos = o.geometry.attributes.position;
      // 横结肠区：x -0.5..0.6，y 0.60..0.97（小肠最高约 y≈0.42，不会误选）
      const cand = [];
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i);
        if (x > -0.52 && x < 0.58 && y > 0.58 && y < 0.98) cand.push(i);
      }
      if (cand.length < 8) return;
      const base = new Float32Array(pos.array.length);
      base.set(pos.array);
      const idxs = [], weights = [], phaseX = [];
      for (const i of cand) {
        const x = base[i * 3], y = base[i * 3 + 1];
        let w = sstep(-0.48, -0.28, x) * (1 - sstep(0.36, 0.56, x));
        w *= sstep(0.60, 0.69, y) * (1 - sstep(0.89, 0.98, y));
        if (w > 0.002) { idxs.push(i); weights.push(w); phaseX.push(x * 1.15); }
      }
      if (idxs.length) {
        if (o.geometry.boundingSphere) o.geometry.boundingSphere.radius += 0.08;
        parts.push({ pos, base, idxs, weights, phaseX });
      }
    });
    if (parts.length) group.userData.stateRig = { parts };
  },
  updateState(group, time) {
    const sr = group.userData && group.userData.stateRig;
    if (!sr || !sr.parts) return;
    const w = 0.85; // rad/s 缓慢摆动
    for (const part of sr.parts) {
      const { pos, base, idxs, weights, phaseX } = part;
      const arr = pos.array;
      for (let k = 0; k < idxs.length; k++) {
        const j = idxs[k] * 3;
        const ww = weights[k];
        const ph = time * w + phaseX[k];
        arr[j] = base[j] + 0.008 * ww * Math.sin(ph * 0.7 + 0.5);
        arr[j + 1] = base[j + 1] + 0.013 * ww * Math.sin(ph);
        arr[j + 2] = base[j + 2] + 0.030 * ww * Math.sin(ph + 0.55);
      }
      pos.needsUpdate = true;
    }
  },
};