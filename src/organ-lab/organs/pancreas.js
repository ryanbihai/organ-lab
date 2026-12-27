// 15 胰腺 · 蝌蚪 / 横卧逗号形腺体：胰头（含向下钩突）+ 胰颈 + 胰体（斜向右上）+ 胰尾（细尖）
// + 表面分叶颗粒 + 前表面主胰管（奶油色纵行导管，头端切口）+ 肝总管/胆总管（胆绿色断端）
// 毗邻关系：十二指肠 C 形环抱胰头 · 门静脉/脾静脉/肠系膜上静脉在胰颈后方汇合（门脾汇合）· 胰尾抵达脾门
import * as THREE from 'three';
import {
  smin, smax, sdEllipsoid, sdRoundCone, fbm, sdfMesh, addSweep, sstep, TAU,
} from '../lib/organKit.js';

const COL = {
  gland: '#f6b48f', glandLight: '#fbd0b0', glandDeep: '#e5906f', head: '#ec9b7c',
  duct: '#fbe6b6', ductLight: '#fff2cf', bile: '#8fd19c', rim: '#e4f0cf', lumen: '#3f7a52',
  ductRim: '#fdf3d8', ductLumen: '#c9a45f',
  duo: '#f2a58c', duoLight: '#f9c2ad', duoDeep: '#e48b74', duoRim: '#fbd9c9', duoLumen: '#8a4a44',
  vein: '#7f8bd8', veinLight: '#a9b2f0', veinHi: '#919fe6', veinRim: '#e2e8fb', veinLumen: '#42457a',
  splV: '#909fe6',
  spleen: '#d98fa8', spleenLight: '#f2bccb', spleenDeep: '#b56d8b', spleenHilum: '#a8607f',
};

// ---------- 胰腺腺体 SDF：头（左）- 钩突 - 颈 - 体 - 尾（右，渐细上翘）+ 分叶颗粒 ----------
function pancreasSdf(x, y, z) {
  let d = sdEllipsoid(x, y, z, -0.92, -0.16, 0.02, 0.36, 0.46, 0.30); // 胰头（饱满，竖向较长）
  // 钩突：自胰头下方向右后下方钩出
  const unc = sdRoundCone(x, y, z, -0.84, -0.30, -0.02, -0.56, -0.50, -0.05, 0.205, 0.115);
  d = smin(d, unc, 0.16);
  // 胰颈：头与体之间的窄带
  d = smin(d, sdRoundCone(x, y, z, -0.72, -0.03, 0.04, -0.46, 0.02, 0.06, 0.245, 0.205), 0.17);
  // 胰体：自颈部斜向右上延伸，略扁
  d = smin(d, sdRoundCone(x, y, z, -0.46, 0.02, 0.06, 0.10, 0.16, 0.07, 0.205, 0.172), 0.15);
  // 胰体 → 尾过渡
  d = smin(d, sdRoundCone(x, y, z, 0.10, 0.16, 0.07, 0.52, 0.26, 0.06, 0.172, 0.118), 0.14);
  // 胰尾：细长、略上翘、尖端圆钝
  d = smin(d, sdRoundCone(x, y, z, 0.52, 0.26, 0.06, 0.99, 0.37, 0.05, 0.118, 0.050), 0.10);
  // 十二指肠压迹：胰头左缘浅凹
  d = smax(d, -sdEllipsoid(x, y, z, -1.20, -0.06, 0.06, 0.20, 0.40, 0.26), 0.10);
  // 分叶颗粒：中频分叶 + 高频细粒（鹅卵石样腺泡质感）
  d += 0.030 * (fbm(x * 3.1 + 0.4, y * 3.1 - 1.1, z * 3.1 + 2.2) - 0.5);
  d += 0.020 * (fbm(x * 6.6 + 1.8, y * 6.6 + 0.3, z * 6.6 - 1.4) - 0.5);
  return d;
}

// 主胰管表面轻微起伏
const ductBump = (t, a) => 1 + 0.10 * Math.sin(t * TAU * 14 + a * 2) + 0.03 * Math.sin(a * 3 + t * 20);
const bileBump = (t, a) => 1 + 0.03 * Math.sin(t * 30 + a * 2) + 0.02 * Math.sin(a * 3 + t * 12);

// ---------- 十二指肠 C 形环（环抱胰头） ----------
const DUO_PTS = [
  [-0.72, 0.34, 0.02], [-0.94, 0.42, 0.00], [-1.16, 0.39, -0.02], [-1.34, 0.27, -0.03],
  [-1.42, 0.08, -0.04], [-1.43, -0.13, -0.04], [-1.37, -0.35, -0.03], [-1.23, -0.56, -0.02],
  [-1.03, -0.70, -0.02], [-0.82, -0.74, -0.02], [-0.64, -0.67, -0.05], [-0.53, -0.56, -0.09],
  [-0.47, -0.43, -0.12], [-0.45, -0.31, -0.13],
];
const DUO_R = [0.150, 0.150, 0.148, 0.146, 0.146, 0.146, 0.145, 0.142, 0.138, 0.134, 0.130, 0.126, 0.120, 0.114];
const duoBump = (t, a) => {
  const env = sstep(0.08, 0.22, t) * (1 - sstep(0.86, 0.97, t));
  return 1 + 0.045 * env * (0.5 + 0.5 * Math.cos(t * TAU * 22 + 0.4)) + 0.012 * env * Math.sin(a * 4 + t * 30);
};

// ---------- 门静脉系统：脾静脉（沿胰体尾后方）+ 肠系膜上静脉 → 胰颈后方汇合成门静脉 ----------
const PORTAL_PTS = [
  [-0.64, -0.28, -0.20], [-0.63, -0.10, -0.20], [-0.64, 0.12, -0.20], [-0.68, 0.34, -0.19], [-0.75, 0.56, -0.18],
];
const PORTAL_R = [0.082, 0.082, 0.080, 0.078, 0.076];
const SPLENIC_V_PTS = [
  [0.86, 0.31, -0.14], [0.60, 0.26, -0.17], [0.32, 0.20, -0.19], [0.04, 0.14, -0.20],
  [-0.24, 0.08, -0.21], [-0.48, 0.00, -0.21], [-0.64, -0.22, -0.20],
];
const SPLENIC_V_R = [0.032, 0.040, 0.046, 0.050, 0.056, 0.062, 0.075];
const SMV_PTS = [
  [-0.72, -0.84, -0.17], [-0.68, -0.58, -0.19], [-0.65, -0.40, -0.20], [-0.64, -0.28, -0.20],
];
const SMV_R = [0.070, 0.076, 0.080, 0.082];
const veinBump = (t, a) => 1 + 0.015 * Math.sin(a * 2 + t * 13) + 0.010 * Math.sin(t * 40 + 0.6);

// ---------- 脾门局部（胰尾抵达处） ----------
function spleenSdf(x, y, z) {
  let d = sdEllipsoid(x, y, z, 1.17, 0.40, -0.01, 0.15, 0.25, 0.21);
  // 脾门凹湾（朝 -X，接纳胰尾）
  d = smax(d, -sdEllipsoid(x, y, z, 0.99, 0.38, 0.01, 0.09, 0.13, 0.12), 0.06);
  d += 0.012 * (fbm(x * 3.0 + 1.2, y * 3.0 - 0.6, z * 3.0 + 2.0) - 0.5);
  return d;
}

const _cLight = new THREE.Color(COL.glandLight);
const _cDeep = new THREE.Color(COL.glandDeep);
const _cHead = new THREE.Color(COL.head);

export default {
  id: 'pancreas',
  name: '胰腺',
  en: 'PANCREAS',
  detail: '横卧逗号形腺体：胰头（含钩突）· 胰颈 · 胰体 · 细尖胰尾 · 鹅卵石状分叶颗粒表面 · 前表面主胰管（奶油色纵行导管）· 胆总管断端（胆绿色）· 毗邻：十二指肠 C 形环抱胰头 · 门静脉 / 脾静脉 / 肠系膜上静脉于胰颈后方汇合 · 胰尾抵达脾门',
  anchors: [
    { id: 'head', name: '胰头', p: [-0.92, -0.12, 0.33] },
    { id: 'uncinate-process', name: '钩突', p: [-0.64, -0.52, 0.06] },
    { id: 'neck', name: '胰颈', p: [-0.58, 0.02, 0.30] },
    { id: 'body', name: '胰体', p: [0.02, 0.16, 0.25] },
    { id: 'tail', name: '胰尾', p: [0.86, 0.34, 0.15] },
    { id: 'main-duct', name: '主胰管', p: [0.30, 0.21, 0.28] },
    { id: 'bile-duct', name: '胆总管', p: [-1.00, 0.26, 0.13] },
    { id: 'duodenal-c-loop', name: '十二指肠 C 形环', p: [-1.44, -0.13, 0.10] },
    { id: 'portal-vein', name: '门静脉', p: [-0.68, 0.34, -0.28], n: [0, 0, -1] },
    { id: 'splenic-vein', name: '脾静脉', p: [0.32, 0.20, -0.24], n: [0, 0, -1] },
    { id: 'portal-confluence', name: '门脾汇合', p: [-0.64, -0.26, -0.29], n: [0, 0, -1] },
    { id: 'spleen-hilum', name: '脾门（胰尾抵达）', p: [1.06, 0.40, 0.14] },
  ],
  build() {
    const g = new THREE.Group();

    // ---- 胰腺腺体 ----
    sdfMesh(g, pancreasSdf, [-1.36, -0.76, -0.40], [1.12, 0.56, 0.40], 0.021, COL.gland, {
      kind: 'fat', varAmp: 0.06, varFreq: 3.0, occAmt: [0.40, 0.25], occDepth: [0.07, 0.18], name: 'pancreas',
      fn: (c, x, y, z) => {
        const g1 = fbm(x * 3.1 + 0.4, y * 3.1 - 1.1, z * 3.1 + 2.2);
        const g2 = fbm(x * 6.6 + 1.8, y * 6.6 + 0.3, z * 6.6 - 1.4);
        // 胰头略偏暖深，体尾偏浅
        c.lerp(_cHead, 0.45 * sstep(-0.62, -1.05, x));
        // 前上表面受光提亮
        c.lerp(_cLight, 0.38 * sstep(-0.05, 0.30, z) * sstep(0.30, 0.45, y));
        // 分叶沟（噪声低点）偏深
        c.lerp(_cDeep, 0.38 * sstep(0.60, 0.34, g1));
        c.multiplyScalar(0.80 + 0.24 * g1 + 0.22 * g2);
      },
    });

    // ---- 主胰管：沿胰尾 → 胰体 → 胰颈 → 胰头，贴附前表面走行，头端切口 ----
    addSweep(g, {
      pts: [
        [0.90, 0.33, 0.26], [0.68, 0.29, 0.24], [0.44, 0.24, 0.24], [0.18, 0.18, 0.24],
        [-0.08, 0.11, 0.25], [-0.34, 0.05, 0.26], [-0.56, 0.01, 0.27], [-0.76, -0.05, 0.28],
        [-0.90, -0.14, 0.28],
      ],
      radii: [0.020, 0.024, 0.028, 0.031, 0.033, 0.034, 0.035, 0.036, 0.036],
      color: COL.duct, kind: 'tissue', radial: 16, segT: 96, bump: ductBump,
      sdf: pancreasSdf, push: 0.004, varAmp: 0.04, name: 'main-duct',
      cutEnd: true, capOpts: { rim: COL.ductRim, lumen: COL.ductLumen },
      fn: (c, x, y) => {
        c.lerp(new THREE.Color(COL.ductLight), 0.35 * sstep(-0.1, 0.4, y));
      },
    });

    // ---- 胆总管断端：自上而下进入胰头后上方，胆绿色，上端切口 ----
    addSweep(g, {
      pts: [
        [-1.045, 0.335, 0.02], [-1.035, 0.20, 0.05], [-1.015, 0.07, 0.07], [-0.975, -0.05, 0.07],
        [-0.925, -0.17, 0.06],
      ],
      radii: [0.062, 0.064, 0.064, 0.062, 0.058],
      color: COL.bile, kind: 'tissue', radial: 18, segT: 40, bump: bileBump,
      cutStart: true, capOpts: { rim: COL.rim, lumen: COL.lumen },
      varAmp: 0.05, name: 'bile-duct',
      fn: (c, x, y) => {
        c.lerp(new THREE.Color('#9bd9a8'), 0.35 * sstep(0.05, 0.30, y));
        c.multiplyScalar(1 - 0.08 * sstep(-0.02, -0.17, y));
      },
    });

    // ---- 十二指肠 C 形环（环抱胰头，降部/水平部带环形皱襞） ----
    addSweep(g, {
      pts: DUO_PTS, radii: DUO_R, color: COL.duo, kind: 'tissue', radial: 22, segT: 150, bump: duoBump,
      cutStart: true, cutEnd: true, capOpts: { rim: COL.duoRim, lumen: COL.duoLumen },
      varAmp: 0.05, varFreq: 3.0, name: 'duodenal-c-loop',
      fn: (c, x, y, z) => {
        c.lerp(new THREE.Color(COL.duoLight), 0.40 * sstep(0.20, 0.42, y)); // 球部略亮
        c.lerp(new THREE.Color(COL.duoDeep), 0.28 * sstep(-0.20, -0.74, y)); // 水平部略深
      },
    });

    // ---- 门静脉系统（胰颈后方汇合；从背侧可见 "胰颈跨于门静脉之上"） ----
    // 脾静脉：自胰尾后方沿胰体背侧向右行，汇入胰颈后方的门脾汇合
    addSweep(g, {
      pts: SPLENIC_V_PTS, radii: SPLENIC_V_R, color: COL.splV, kind: 'vessel', radial: 16, segT: 90, bump: veinBump,
      varAmp: 0.04, name: 'splenic-vein',
      fn: (c) => { c.lerp(new THREE.Color(COL.veinLight), 0.22); },
    });
    // 肠系膜上静脉：自下而上汇入门脾汇合
    addSweep(g, {
      pts: SMV_PTS, radii: SMV_R, color: COL.vein, kind: 'vessel', radial: 18, segT: 44, bump: veinBump,
      cutStart: true, capOpts: { rim: COL.veinRim, lumen: COL.veinLumen }, varAmp: 0.04, name: 'smv',
    });
    // 门静脉：自汇合处上行于胰颈后方（上端切口）
    addSweep(g, {
      pts: PORTAL_PTS, radii: PORTAL_R, color: COL.vein, kind: 'vessel', radial: 20, segT: 56, bump: veinBump,
      cutEnd: true, capOpts: { rim: COL.veinRim, lumen: COL.veinLumen }, varAmp: 0.04, name: 'portal-vein',
      fn: (c) => { c.lerp(new THREE.Color(COL.veinLight), 0.24); },
    });

    // ---- 脾门局部（胰尾抵达脾门） ----
    sdfMesh(g, spleenSdf, [0.92, 0.08, -0.27], [1.37, 0.72, 0.25], 0.020, COL.spleen, {
      kind: 'parenchyma', varAmp: 0.055, varFreq: 3.0, occAmt: [0.30, 0.20], occDepth: [0.07, 0.18], name: 'spleen-hilum-contact',
      fn: (c, x, y, z) => {
        c.lerp(new THREE.Color(COL.spleenLight), 0.42 * sstep(-0.05, 0.22, z));
        c.lerp(new THREE.Color(COL.spleenDeep), 0.34 * sstep(0.30, 0.12, y));
        c.lerp(new THREE.Color(COL.spleenHilum), 0.40 * (1 - sstep(0.0, 0.09, sdEllipsoid(x, y, z, 0.99, 0.38, 0.01, 0.09, 0.13, 0.12))));
      },
    });

    return g;
  },
};