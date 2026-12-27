// 18 食管 · 离体管状肌性器官：咽食管交界（上端漏斗状切口）→ 颈段 → 胸段 → 腹段 → 贲门（下端斜切口）
// 三处生理性狭窄（环咽肌 / 支气管主动脉 / 膈食管裂孔）+ 三处连续外压迹（主动脉弓 / 左主支气管 / 左心房）+ 食管下括约肌（LES）缩窄
// 齿状线（Z 线，GE junction 标志）· 纵行肌条纹与轻微 S 形弯曲 · 上下断端带管壁环与暗色管腔
import * as THREE from 'three';
import { addSweep, sstep, fbm } from '../lib/organKit.js';

const COL = {
  wall: '#f39a82', wallLight: '#f8b09a', wallDeep: '#ea8570',
  rim: '#fbd8c6', lumen: '#8a4a44',
  squamous: '#fbd0c3', columnar: '#df6d5a', zLine: '#fff3ea',
};

// ---------- 中心线：自上而下略呈 S 形，末端向左（+X）弯向贲门 ----------
const PATH = [
  [0.020, 1.38, -0.020],
  [0.020, 1.15, -0.010],
  [0.014, 0.80, 0.000],
  [0.008, 0.45, 0.020],
  [0.016, 0.05, 0.040],
  [0.050, -0.35, 0.060],
  [0.130, -0.72, 0.080],
  [0.270, -1.02, 0.100],
  [0.400, -1.22, 0.110],
  [0.500, -1.36, 0.120],
];
// 基准半径：咽食管交界漏斗 → 颈/胸段（含支气管主动脉压迹）→ 膈裂孔狭部 → 腹段 → LES 缩窄 → 贲门喇叭口
const RADII = [0.238, 0.166, 0.160, 0.144, 0.156, 0.162, 0.138, 0.152, 0.104, 0.192];

// 弧长参数（sweepTube 按弧长取 t，实测映射）：y=0.55 → t≈0.291；y=0.35 → t≈0.361；左心房 y=0.02 → t≈0.476；LES y=-1.22 → t≈0.931
const T_AORTIC = 0.291;
const T_BRONCHUS = 0.361;
const T_ATRIUM = 0.476;
const T_LES = 0.931;

const TAU = Math.PI * 2;
// 角度差（周期归一化到 [-π, π]）
const angDiff = (a, b) => {
  let d = (a - b + Math.PI) % TAU;
  if (d < 0) d += TAU;
  return d - Math.PI;
};

// 纵行肌条纹：绕轴 10 条圆脊（轻微扭转）+ 柔和中频起伏 + 细小肌纤维纹；两端收平，保证切口干净
// 叠加：主动脉弓压迹（左前壁）、左主支气管压迹（前壁）、LES 环状缩窄
function wallBump(t, a) {
  const fade = sstep(0.012, 0.07, t) * (1 - sstep(0.935, 0.99, t));
  const ridge = Math.pow(0.5 + 0.5 * Math.cos(a * 10 + 0.35 * Math.sin(t * 16 + 0.6)), 0.78);
  const band = 0.5 + 0.5 * Math.cos(a * 3 + 0.7 + t * 11);
  const fine = 0.5 + 0.5 * Math.cos(t * 122 + a * 2 + 1.3 * Math.sin(a * 3));
  let m = 1 + fade * (0.036 * ridge + 0.014 * band + 0.008 * fine) + 0.012 * Math.sin(a * 2 + t * 10);

  // 主动脉弓外压迹：左（+X）略偏前 — 当前扫掠标架 N≈-X、B≈-Z，a≈π+0.42 指向 +X/+Z
  const dtA = (t - T_AORTIC) / 0.024;
  const daA = angDiff(a, Math.PI + 0.42) / 0.52;
  m -= 0.265 * Math.exp(-(dtA * dtA + daA * daA));

  // 左主支气管外压迹：正前（+Z）略偏左 — a≈-1.78
  const dtB = (t - T_BRONCHUS) / 0.021;
  const daB = angDiff(a, -1.78) / 0.48;
  m -= 0.240 * Math.exp(-(dtB * dtB + daB * daB));

  // 左心房外压迹：位于左主支气管下方、前壁更宽缓的弧形压迹（三处压迹依次排开）
  const dtLA = (t - T_ATRIUM) / 0.044;
  const daLA = angDiff(a, -1.52) / 0.64;
  m -= 0.195 * Math.exp(-(dtLA * dtLA + daLA * daLA));

  // 食管下括约肌（LES）环状缩窄：GE junction 前的环形"捏紧"
  const dtL = (t - T_LES) / 0.019;
  m -= 0.220 * Math.exp(-dtL * dtL);

  return m;
}

const _cLight = new THREE.Color(COL.wallLight);
const _cDeep = new THREE.Color(COL.wallDeep);
const _cSquamous = new THREE.Color(COL.squamous);
const _cColumnar = new THREE.Color(COL.columnar);
const _cZLine = new THREE.Color(COL.zLine);

// 食管下段局部轴线中心（近似），用于计算环周方位角 → 齿状线波浪形边界
function lowerAxis(y) {
  const k = y + 1.22;
  return [0.400 - k * 0.676, 0.110 - k * 0.0714];
}

export default {
  id: 'esophagus',
  name: '食管',
  en: 'ESOPHAGUS',
  detail: '离体食管：咽食管交界（上端漏斗状切口）→ 颈段 → 胸段 → 腹段 → 贲门（下端切口）· 三处生理性狭窄（环咽肌 / 支气管主动脉 / 膈食管裂孔）· 三处连续外压迹（主动脉弓 / 左主支气管 / 左心房）· 食管下括约肌（LES）缩窄 · 齿状线（Z 线，食管-胃交界标志）· 纵行肌条纹与轻微 S 形弯曲',
  anchors: [
    { id: 'upper-end', name: '咽食管交界', p: [0.02, 1.26, -0.02], side: 'right' },
    { id: 'cervical', name: '颈段', p: [0.015, 0.78, 0.0], side: 'left' },
    { id: 'aortic-impression', name: '主动脉弓压迹', p: [0.18, 0.55, 0.03], side: 'left' },
    { id: 'bronchial-impression', name: '左主支气管压迹', p: [0.02, 0.35, 0.19], side: 'left' },
    { id: 'left-atrium-impression', name: '左心房压迹', p: [0.02, 0.02, 0.19], side: 'left' },
    { id: 'aortic-constriction', name: '支气管主动脉狭窄', p: [0.008, 0.45, 0.02], side: 'right' },
    { id: 'thoracic', name: '胸段', p: [0.02, 0.05, 0.04], side: 'left' },
    { id: 'hiatus', name: '膈食管裂孔', p: [0.13, -0.72, 0.08], side: 'right' },
    { id: 'les', name: '食管下括约肌（LES）', p: [0.39, -1.22, 0.22], side: 'left' },
    { id: 'z-line', name: '齿状线（Z 线）', p: [0.42, -1.20, 0.23], side: 'right' },
    { id: 'cardia', name: '贲门（下端）', p: [0.5, -1.28, 0.12], side: 'left' },
  ],
  build() {
    const g = new THREE.Group();

    addSweep(g, {
      pts: PATH, radii: RADII, color: COL.wall, kind: 'tissue',
      radial: 48, segT: 240, bump: wallBump,
      cutStart: true, cutEnd: true, capOpts: { rim: COL.rim, lumen: COL.lumen },
      varAmp: 0.055, varFreq: 3.0, name: 'esophagus',
      fn: (c, x, y, z) => {
        // 上段偏浅粉、下段（腹段/贲门）偏深
        c.lerp(_cLight, 0.42 * sstep(-0.2, 1.1, y));
        c.lerp(_cDeep, 0.34 * sstep(-0.55, -1.2, y));
        // 压迹与狭窄带略压深，强调节律性收窄
        const wN = Math.exp(-((y - 0.55) ** 2) / 0.012) + Math.exp(-((y - 0.35) ** 2) / 0.010) +
                   Math.exp(-((y - 0.45) ** 2) / 0.02) + Math.exp(-((y + 0.72) ** 2) / 0.02);
        c.multiplyScalar(1 - 0.060 * Math.min(1, wN));
        // 外压迹沟底压暗（增强主动脉弓 / 左主支气管 / 左心房三处压迹的可读性）
        if (y > -0.22 && y < 0.80) {
          const czI = 0.014 + (0.55 - y) * 0.055;
          const angI = Math.atan2(-(z - czI), -(x - 0.012));
          const wImp =
            Math.exp(-(((y - 0.55) / 0.072) ** 2)) * Math.exp(-((angDiff(angI, Math.PI + 0.42) / 0.64) ** 2)) +
            Math.exp(-(((y - 0.35) / 0.060) ** 2)) * Math.exp(-((angDiff(angI, -1.78) / 0.56) ** 2)) +
            0.85 * Math.exp(-(((y - 0.02) / 0.115) ** 2)) * Math.exp(-((angDiff(angI, -1.52) / 0.72) ** 2));
          c.multiplyScalar(1 - 0.24 * Math.min(1, wImp));
        }
        c.multiplyScalar(0.94 + 0.12 * fbm(x * 3.2 + 1.1, y * 3.2 - 0.6, z * 3.2 + 2.3));

        // 齿状线（Z 线）：食管下段鳞状上皮（浅粉）→ 柱状上皮（暖红）的锯齿状交界
        if (y < -1.08) {
          const [xc, zc] = lowerAxis(y);
          const px = (x - xc) * 0.83;
          const pz = z - zc;
          const ang = Math.atan2(pz, px);
          const yLine = -1.205 + 0.010 * Math.sin(ang * 9 + 0.5) + 0.0035 * Math.sin(ang * 23 + 0.2);
          const wCol = sstep(yLine + 0.007, yLine - 0.007, y); // 1 = 柱状上皮侧（远端）
          const zEnv = sstep(-1.36, -1.20, y);              // 只在 GE junction 附近生效
          c.lerp(_cSquamous, 0.46 * (1 - wCol) * zEnv);
          c.lerp(_cColumnar, 0.52 * wCol);
          const zHi = Math.exp(-(((y - yLine) / 0.0048) ** 2));
          c.lerp(_cZLine, 0.46 * zHi);
        }
      },
    });

    return g;
  },
};
