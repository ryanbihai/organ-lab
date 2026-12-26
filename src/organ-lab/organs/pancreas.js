// 15 胰腺 · 蝌蚪 / 横卧逗号形腺体：胰头（含向下钩突）+ 胰颈 + 胰体（斜向右上）+ 胰尾（细尖）
// + 表面分叶颗粒 + 前表面主胰管（奶油色纵行导管，头端切口）+ 肝总管/胆总管（胆绿色断端）
import * as THREE from 'three';
import {
  smin, smax, sdEllipsoid, sdRoundCone, fbm, sdfMesh, addSweep, sstep, TAU,
} from '../lib/organKit.js';

const COL = {
  gland: '#f6b48f', glandLight: '#fbd0b0', glandDeep: '#e5906f', head: '#ec9b7c',
  duct: '#fbe6b6', ductLight: '#fff2cf', bile: '#8fd19c', rim: '#e4f0cf', lumen: '#3f7a52',
  ductRim: '#fdf3d8', ductLumen: '#c9a45f',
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

const _cLight = new THREE.Color(COL.glandLight);
const _cDeep = new THREE.Color(COL.glandDeep);
const _cHead = new THREE.Color(COL.head);

export default {
  id: 'pancreas',
  name: '胰腺',
  en: 'PANCREAS',
  detail: '横卧逗号形腺体：胰头（含钩突）· 胰颈 · 胰体 · 细尖胰尾 · 鹅卵石状分叶颗粒表面 · 前表面主胰管（奶油色纵行导管）· 胆总管断端（胆绿色）',
  anchors: [
    { id: 'head', name: '胰头', p: [-0.92, -0.12, 0.33] },
    { id: 'uncinate-process', name: '钩突', p: [-0.64, -0.52, 0.06] },
    { id: 'neck', name: '胰颈', p: [-0.58, 0.02, 0.30] },
    { id: 'body', name: '胰体', p: [0.02, 0.16, 0.25] },
    { id: 'tail', name: '胰尾', p: [0.86, 0.34, 0.15] },
    { id: 'main-duct', name: '主胰管', p: [0.30, 0.21, 0.28] },
    { id: 'bile-duct', name: '胆总管', p: [-1.00, 0.26, 0.13] },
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

    return g;
  },
};