// 18 食管 · 离体管状肌性器官：咽食管交界（上端漏斗状切口）→ 颈段 → 胸段 → 腹段 → 贲门（下端斜切口）
// 三处生理性狭窄（环咽肌 / 支气管主动脉 / 膈食管裂孔）· 纵行肌条纹与轻微 S 形弯曲 · 上下断端带管壁环与暗色管腔
import * as THREE from 'three';
import { addSweep, sstep, fbm } from '../lib/organKit.js';

const COL = {
  wall: '#f39a82', wallLight: '#f8b09a', wallDeep: '#ea8570',
  rim: '#fbd8c6', lumen: '#8a4a44',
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
// 基准半径：上端咽食管交界漏斗 → 颈段/胸段（含支气管主动脉压迹）→ 膈裂孔狭部 → 腹段 → 贲门喇叭口
const RADII = [0.238, 0.166, 0.160, 0.143, 0.156, 0.162, 0.138, 0.156, 0.184, 0.226];

// 纵行肌条纹：绕轴 10 条圆脊（轻微扭转）+ 柔和中频起伏 + 细小肌纤维纹；两端收平，保证切口干净
function wallBump(t, a) {
  const fade = sstep(0.012, 0.07, t) * (1 - sstep(0.935, 0.99, t));
  const ridge = Math.pow(0.5 + 0.5 * Math.cos(a * 10 + 0.35 * Math.sin(t * 16 + 0.6)), 0.78);
  const band = 0.5 + 0.5 * Math.cos(a * 3 + 0.7 + t * 11);
  const fine = 0.5 + 0.5 * Math.cos(t * 122 + a * 2 + 1.3 * Math.sin(a * 3));
  return 1 + fade * (0.036 * ridge + 0.014 * band + 0.008 * fine) + 0.012 * Math.sin(a * 2 + t * 10);
}

const _cLight = new THREE.Color(COL.wallLight);
const _cDeep = new THREE.Color(COL.wallDeep);

export default {
  id: 'esophagus',
  name: '食管',
  en: 'ESOPHAGUS',
  detail: '离体食管：咽食管交界（上端漏斗状切口）→ 颈段 → 胸段 → 腹段 → 贲门（下端切口）· 三处生理性狭窄（环咽肌 / 支气管主动脉 / 膈食管裂孔）· 纵行肌条纹与轻微 S 形弯曲 · 上下断端管壁环与暗色管腔',
  anchors: [
    { id: 'upper-end', name: '咽食管交界', p: [0.02, 1.26, -0.02], side: 'right' },
    { id: 'cervical', name: '颈段', p: [0.015, 0.78, 0.0], side: 'left' },
    { id: 'aortic-constriction', name: '支气管主动脉狭窄', p: [0.008, 0.45, 0.02], side: 'right' },
    { id: 'thoracic', name: '胸段', p: [0.02, 0.05, 0.04], side: 'left' },
    { id: 'hiatus', name: '膈食管裂孔', p: [0.13, -0.72, 0.08], side: 'right' },
    { id: 'cardia', name: '贲门（下端）', p: [0.5, -1.28, 0.12], side: 'left' },
  ],
  build() {
    const g = new THREE.Group();

    addSweep(g, {
      pts: PATH, radii: RADII, color: COL.wall, kind: 'tissue',
      radial: 46, segT: 220, bump: wallBump,
      cutStart: true, cutEnd: true, capOpts: { rim: COL.rim, lumen: COL.lumen },
      varAmp: 0.055, varFreq: 3.0, name: 'esophagus',
      fn: (c, x, y, z) => {
        // 上段偏浅粉、下段（腹段/贲门）偏深
        c.lerp(_cLight, 0.42 * sstep(-0.2, 1.1, y));
        c.lerp(_cDeep, 0.34 * sstep(-0.55, -1.2, y));
        // 三处狭窄带略压深，强调节律性收窄
        const wN = Math.exp(-((y - 0.45) * (y - 0.45)) / 0.02) + Math.exp(-((y + 0.72) * (y + 0.72)) / 0.02);
        c.multiplyScalar(1 - 0.055 * Math.min(1, wN));
        c.multiplyScalar(0.94 + 0.12 * fbm(x * 3.2 + 1.1, y * 3.2 - 0.6, z * 3.2 + 2.3));
      },
    });

    return g;
  },
};