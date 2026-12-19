// 06 肺 · 右肺三叶（斜裂 + 水平裂）· 左肺两叶（斜裂 + 心切迹 + 肺小舌）· 气管软骨环与膜壁 · 隆突分叉 · 主支气管与叶支气管断端 · 内凹膈面
import * as THREE from 'three';
import {
  smin, smax, sdEllipsoid, sdRoundCone, fbm, sdfMesh, addSweep, addTorus, addSphere, sstep, paint, clayMat,
} from '../lib/organKit.js';

const COL = {
  rUpper: '#f6a892', rUpperLight: '#f9b7a2',
  rMiddle: '#f7ae97', rMiddleLight: '#f9bba6',
  rLower: '#f09a84', rLowerLight: '#f4a58f',
  lUpper: '#f4a48d', lUpperLight: '#f8b59f',
  lLower: '#ee9580', lLowerLight: '#f2a08a',
  fissure: '#bd6650',
  membrane: '#c3b7df', cartilage: '#f6e6cc', bronchus: '#f4e3c7', stub: '#f5e5ca', carina: '#f4e3c7',
};

// ---------- 表面纹理：大起伏 + 肺小叶颗粒（高频项周期 ≥ 5 体素） ----------
const tex = (x, y, z) =>
  0.026 * (fbm(x * 2.1 + 1.3, y * 2.1 - 0.7, z * 2.1 + 2.4) - 0.5) +
  0.040 * (fbm(x * 5.6 + 5.1, y * 5.6 + 2.6, z * 5.6 - 1.7) - 0.5);

// ---------- 双肺母体 SDF ----------
function rBase(x, y, z) {
  let d = sdEllipsoid(x, y, z, -0.72, 0.44, -0.02, 0.54, 0.62, 0.56); // 上叶主体
  d = smin(d, sdRoundCone(x, y, z, -0.66, 0.66, -0.02, -0.63, 1.10, -0.05, 0.46, 0.24), 0.16); // 肺尖
  d = smin(d, sdEllipsoid(x, y, z, -0.72, -0.38, -0.06, 0.56, 0.64, 0.60), 0.22); // 下叶 + 中叶基底
  d = smin(d, sdEllipsoid(x, y, z, -0.80, -0.30, 0.30, 0.44, 0.40, 0.38), 0.18); // 中叶前凸
  d = smax(d, -sdEllipsoid(x, y, z, -0.74, -1.72, -0.05, 1.05, 0.72, 0.95), 0.10); // 膈面内凹
  d = smax(d, x + 0.24, 0.08); // 纵隔面切平（留出气管通道）
  d = smax(d, -sdEllipsoid(x, y, z, -0.44, 0.44, 0.42, 0.30, 0.36, 0.34), 0.10); // 肺门凹陷
  return d;
}
const LING_TIP = [0.50, -0.78, 0.34];
const lingula = (x, y, z) => sdRoundCone(x, y, z, 0.42, -0.42, 0.18, LING_TIP[0], LING_TIP[1], LING_TIP[2], 0.30, 0.22);
function lBase(x, y, z) {
  let d = sdEllipsoid(x, y, z, 0.68, 0.44, -0.02, 0.50, 0.66, 0.54); // 上叶主体
  d = smin(d, sdRoundCone(x, y, z, 0.66, 0.64, -0.02, 0.63, 1.14, -0.05, 0.44, 0.23), 0.16); // 肺尖（略高）
  d = smin(d, sdEllipsoid(x, y, z, 0.70, -0.38, -0.06, 0.52, 0.60, 0.58), 0.22); // 下叶
  d = smin(d, lingula(x, y, z), 0.12); // 左肺小舌
  d = smax(d, -sdEllipsoid(x, y, z, 0.10, -0.30, 0.34, 0.36, 0.60, 0.52), 0.10); // 心切迹（前内下大弧缺口）
  d = smax(d, -sdEllipsoid(x, y, z, 0.72, -1.72, -0.05, 1.00, 0.72, 0.95), 0.10); // 膈面内凹
  d = smax(d, 0.22 - x, 0.08); // 纵隔面切平
  d = smax(d, -sdEllipsoid(x, y, z, 0.44, 0.44, 0.42, 0.30, 0.36, 0.34), 0.10); // 肺门凹陷
  return d;
}

// ---------- 叶间裂平面（>0 = 上方叶一侧）----------
// 按人体解剖标志重新定位（Gray 970–973、体表投影）：
//   · 斜裂：自后上（约 T4 水平、近中线后方）绕外侧壁中份（约第 5 肋 / 腋中线）斜向前下，止于下缘前份（约第 6 肋软骨处）
//   · 水平裂：自斜裂在腋中线处（约第 5 肋）近水平向前，止于前缘（第 4 肋软骨水平）
//   因此前面观：右肺下半前面大部分为楔形中叶（直达底面），下叶只见于外下方楔形；左肺前面大部分为上叶（含小舌）
const GAP = 0.018;
const dRO = (x, y, z) => 0.404 * (x + 0.55) + 0.521 * (y - 0.45) + 0.751 * (z + 0.55);   // 右斜裂（<0 = 下叶）
const dRH = (x, y, z) => -0.107 * (x + 1.15) + 0.993 * (y - 0.12) + 0.022 * (z - 0.02); // 右水平裂（>0 = 上叶，<0 = 中叶）
const dLO = (x, y, z) => -0.377 * (x - 0.50) + 0.541 * (y - 0.50) + 0.751 * (z + 0.55);   // 左斜裂（<0 = 下叶）
const K_EDGE = 0.072;

// 右肺：上叶 / 中叶 / 下叶
function rUpper(x, y, z) {
  let d = rBase(x, y, z);
  d = smax(d, GAP - dRH(x, y, z), K_EDGE);
  d = smax(d, GAP - dRO(x, y, z), K_EDGE);
  return d + tex(x, y, z);
}
function rMiddle(x, y, z) {
  let d = rBase(x, y, z);
  d = smax(d, dRH(x, y, z) + GAP, K_EDGE);
  d = smax(d, GAP - dRO(x, y, z), K_EDGE);
  return d + tex(x, y, z);
}
function rLower(x, y, z) {
  let d = rBase(x, y, z);
  d = smax(d, dRO(x, y, z) + GAP, K_EDGE);
  return d + tex(x, y, z);
}
// 左肺：上叶（含小舌）/ 下叶（小舌区域挖空）
function lUpper(x, y, z) {
  let d = lBase(x, y, z);
  const enclose = Math.min(GAP - dLO(x, y, z), lingula(x, y, z) - 0.01); // 斜裂上方 ∪ 小舌
  d = smax(d, enclose, K_EDGE);
  return d + tex(x, y, z);
}
function lLower(x, y, z) {
  let d = lBase(x, y, z);
  d = smax(d, dLO(x, y, z) + GAP, K_EDGE);
  d = smax(d, 0.03 - lingula(x, y, z), 0.06); // 让位给小舌
  return d + tex(x, y, z);
}

// 叶间裂沟底填充（防透穿 + 加深裂沟）
const rOblCore = (x, y, z) => smax(rBase(x, y, z) + 0.045, Math.abs(dRO(x, y, z)) - 0.05, 0.02);
const rHorCore = (x, y, z) => smax(rBase(x, y, z) + 0.045, Math.abs(dRH(x, y, z)) - 0.05, 0.02);
const lOblCore = (x, y, z) => smax(lBase(x, y, z) + 0.045, Math.abs(dLO(x, y, z)) - 0.05, 0.02);

// 着色回调：上下渐变 + 沿裂缘压暗 + 小叶斑驳
function lobeFn(baseHex, lightHex, fissures) {
  const light = new THREE.Color(lightHex);
  return (c, x, y, z) => {
    const t = THREE.MathUtils.clamp((y + 0.9) / 2.25, 0, 1);
    c.lerp(light, 0.42 * t);
    let dd = 9;
    for (const f of fissures) dd = Math.min(dd, Math.abs(f(x, y, z)));
    if (fissures.length) c.multiplyScalar(1 - 0.15 * (1 - sstep(0.02, 0.15, dd)));
    const m = fbm(x * 2.6 + 1.1, y * 2.6 - 0.4, z * 2.6 + 2.3);
    const m2 = fbm(x * 6.4 - 0.7, y * 6.4 + 1.9, z * 6.4 + 0.6);
    c.multiplyScalar(0.91 + 0.15 * m + 0.10 * (m2 - 0.5));
  };
}

// 气管 C 形软骨环（前 / 外侧闭合，后壁留缺口露出膜性部）
function addCring(parent, R, tube, y, z, tilt, color) {
  const geo = new THREE.TorusGeometry(R, tube, 12, 44, 1.60 * Math.PI);
  geo.rotateX(Math.PI / 2);      // 环面水平（轴 = Y）
  geo.rotateY(0.30 * Math.PI);   // 缺口朝向 −Z（后壁膜性部）
  paint(geo, color, { varAmp: 0.05, varFreq: 3.2 });
  const m = new THREE.Mesh(geo, clayMat('tissue'));
  m.position.set(0, y, z);
  m.rotation.z = tilt;
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}

// 支气管环状起伏
const ringBump = (n, amp = 0.10) => (t, a) =>
  1 + amp * (0.5 + 0.5 * Math.cos(t * Math.PI * 2 * n + 0.4)) + 0.02 * Math.sin(a * 3 + t * 17) + 0.012 * Math.sin(a * 5 - t * 29);

export default {
  id: 'lungs',
  name: '肺',
  en: 'LUNGS',
  detail: '右肺三叶：上叶、中叶（前面下半大部，直达底面）、下叶（后外下；斜裂自后上绕外侧壁中份斜向前下止于下缘，水平裂自斜裂近水平向前至前缘）· 左肺两叶：上叶（含心切迹与左肺小舌）、下叶（后外下）· 气管 11 节 C 形软骨环 + 淡紫膜壁与后壁膜性条 · 隆突分叉 · 主支气管 + 4 个叶支气管与 4 个段支气管断端 · 肺门：肺静脉 / 肺动脉断点、淋巴结与肺韧带 · 细密肺小叶颗粒 · 内凹膈面',
  anchors: [
    { id: 'trachea', name: '气管', p: [0.0, 1.15, 0.26] },
    { id: 'carina', name: '气管隆突', p: [0.0, 0.57, 0.24] },
    { id: 'right-apex', name: '右肺尖', p: [-0.64, 1.3, -0.03] },
    { id: 'right-upper', name: '右肺上叶', p: [-0.8, 0.86, 0.35] },
    { id: 'right-middle', name: '右肺中叶', p: [-0.88, -0.3, 0.62] },
    { id: 'right-lower', name: '右肺下叶', p: [-1.02, -0.78, 0.26] },
    { id: 'left-upper', name: '左肺上叶', p: [0.8, 0.86, 0.35] },
    { id: 'lingula', name: '左肺小舌', p: [0.58, -0.62, 0.52] },
    { id: 'left-lower', name: '左肺下叶', p: [1.0, -0.72, 0.22] },
    { id: 'left-hilum', name: '左肺门', p: [0.48, 0.46, 0.44]  },
  ],
  build() {
    const g = new THREE.Group();

    // ---- 右肺三叶（上叶 / 楔形中叶占前面下半 / 下叶在后外下） ----
    sdfMesh(g, rUpper, [-1.36, -0.08, -0.74], [-0.06, 1.42, 0.76], 0.033, COL.rUpper, {
      varAmp: 0.07, occAmt: [0.32, 0.22], name: 'rul', fn: lobeFn(COL.rUpper, COL.rUpperLight, [dRH, dRO]),
    });
    sdfMesh(g, rMiddle, [-1.36, -1.20, -0.54], [-0.06, 0.44, 0.84], 0.030, COL.rMiddle, {
      varAmp: 0.07, occAmt: [0.34, 0.24], name: 'rml', fn: lobeFn(COL.rMiddle, COL.rMiddleLight, [dRH, dRO]),
    });
    sdfMesh(g, rLower, [-1.36, -1.24, -0.88], [-0.06, 0.64, 0.72], 0.032, COL.rLower, {
      varAmp: 0.07, occAmt: [0.34, 0.24], name: 'rll', fn: lobeFn(COL.rLower, COL.rLowerLight, [dRO]),
    });

    // ---- 左肺两叶（上叶含小舌占前面大部 / 下叶在后外下） ----
    sdfMesh(g, lUpper, [0.04, -1.10, -0.74], [1.36, 1.44, 0.84], 0.035, COL.lUpper, {
      varAmp: 0.07, occAmt: [0.32, 0.22], name: 'lul', fn: lobeFn(COL.lUpper, COL.lUpperLight, [dLO]),
    });
    sdfMesh(g, lLower, [0.04, -1.24, -0.88], [1.36, 0.88, 0.80], 0.033, COL.lLower, {
      varAmp: 0.07, occAmt: [0.34, 0.24], name: 'lll', fn: lobeFn(COL.lLower, COL.lLowerLight, [dLO]),
    });

    // ---- 叶间裂沟底 ----
    sdfMesh(g, rOblCore, [-1.36, -1.24, -0.88], [-0.06, 1.42, 0.76], 0.050, COL.fissure, {
      noOcc: true, varAmp: 0.03, name: 'r-oblique-core',
    });
    sdfMesh(g, rHorCore, [-1.36, -0.30, -0.54], [-0.08, 0.56, 0.84], 0.046, COL.fissure, {
      noOcc: true, varAmp: 0.03, name: 'r-horizontal-core',
    });
    sdfMesh(g, lOblCore, [0.04, -1.24, -0.88], [1.36, 1.44, 0.84], 0.050, COL.fissure, {
      noOcc: true, varAmp: 0.03, name: 'l-oblique-core',
    });

    // ---- 气管：内管（淡紫膜壁）+ 11 节奶油色软骨环 + 顶端切口 ----
    addSweep(g, {
      pts: [[0, 1.50, 0.0], [0, 1.10, -0.005], [0, 0.72, 0.01], [0, 0.58, 0.02]],
      radii: [0.188, 0.19, 0.192, 0.198], color: COL.membrane, kind: 'tissue', radial: 24, segT: 40,
      cutStart: true, capOpts: { rim: '#efe2c8', lumen: '#6f5560' }, varAmp: 0.04, name: 'trachea-membrane',
      fn: (c, x, y) => { c.multiplyScalar(0.9 + 0.1 * Math.abs(Math.sin((y - 0.66) / 0.074 * Math.PI))); },
    });
    const jitter = [0.0, 0.010, -0.008, 0.006, -0.010, 0.008, -0.004, 0.010, -0.008, 0.005, -0.006];
    const tilts = [0.02, -0.03, 0.04, -0.02, 0.03, -0.04, 0.02, -0.03, 0.035, -0.025, 0.03];
    for (let i = 0; i < 11; i++) {
      const y = 1.41 - i * 0.074 + jitter[i];
      addCring(g, 0.214, 0.034, y, 0.004 + 0.003 * Math.sin(i * 1.7), tilts[i] * 0.5, COL.cartilage);
    }
    // 气管后壁膜性部（纵行软条，衔接 C 环缺口两端）
    addSweep(g, {
      pts: [[0, 1.42, -0.150], [0, 1.10, -0.155], [0, 0.74, -0.148], [0, 0.60, -0.142]],
      radii: [0.050, 0.052, 0.052, 0.050], color: '#d7c3dc', kind: 'tissue', radial: 12, segT: 20,
      bump: (t, a) => 1 + 0.05 * Math.sin(a * 2 + t * 10), varAmp: 0.04, name: 'trachealis',
    });
    // 顶端切口环形缘
    addCring(g, 0.208, 0.042, 1.50, 0.0, 0, COL.cartilage);
    // 隆突
    addSphere(g, 0.19, [0, 0.57, 0.02], COL.carina, 'tissue', { seg: 22, segH: 14, scale: [1.25, 0.82, 0.95], varAmp: 0.05 });

    // ---- 主支气管（带环纹，自隆突斜向肺门并隐入肺门凹陷） ----
    addSweep(g, {
      pts: [[-0.02, 0.58, 0.05], [-0.16, 0.53, 0.08], [-0.30, 0.48, 0.11], [-0.42, 0.45, 0.12]],
      radii: [0.155, 0.148, 0.142, 0.138], color: COL.bronchus, kind: 'tissue', radial: 18, segT: 24, bump: ringBump(4),
      varAmp: 0.05, name: 'r-main-bronchus',
    });
    addSweep(g, {
      pts: [[0.02, 0.58, 0.05], [0.16, 0.53, 0.08], [0.30, 0.48, 0.11], [0.42, 0.45, 0.12]],
      radii: [0.15, 0.145, 0.14, 0.136], color: COL.bronchus, kind: 'tissue', radial: 18, segT: 24, bump: ringBump(4),
      varAmp: 0.05, name: 'l-main-bronchus',
    });

    // ---- 叶支气管断端（肺门前方开放的圆环 + 暗色管腔） ----
    const capOpts = { rim: '#fbf1e0', lumen: '#8a5548' };
    const stubs = [
      { name: 'rul-bronchus-stub', pts: [[-0.43, 0.47, 0.10], [-0.46, 0.55, 0.26], [-0.48, 0.63, 0.36], [-0.49, 0.69, 0.42]], radii: [0.10, 0.096, 0.09, 0.084], n: 3, radial: 16 },
      { name: 'rll-bronchus-stub', pts: [[-0.49, 0.41, 0.10], [-0.54, 0.35, 0.26], [-0.58, 0.31, 0.36], [-0.60, 0.28, 0.42]], radii: [0.105, 0.10, 0.093, 0.086], n: 3, radial: 16 },
      { name: 'lul-bronchus-stub', pts: [[0.43, 0.47, 0.10], [0.47, 0.56, 0.26], [0.50, 0.64, 0.36], [0.51, 0.70, 0.42]], radii: [0.088, 0.084, 0.078, 0.072], n: 2, radial: 14 },
      { name: 'lll-bronchus-stub', pts: [[0.49, 0.41, 0.10], [0.55, 0.35, 0.26], [0.59, 0.31, 0.36], [0.61, 0.28, 0.42]], radii: [0.088, 0.084, 0.078, 0.074], n: 2, radial: 14 },
    ];
    for (const s of stubs) {
      addSweep(g, {
        pts: s.pts, radii: s.radii, color: COL.stub, kind: 'tissue', radial: s.radial, segT: 16, bump: ringBump(s.n, 0.085),
        cutEnd: true, capOpts, varAmp: 0.045, name: s.name,
      });
    }
    // ---- 肺门二级（段）支气管小断端：在 4 个叶支气管旁各分出一支更细的短叉 ----
    const forks = [
      { name: 'rul-seg', pts: [[-0.46, 0.57, 0.24], [-0.39, 0.66, 0.35], [-0.35, 0.72, 0.42]], radii: [0.060, 0.055, 0.048], n: 2, radial: 12 },
      { name: 'rll-seg', pts: [[-0.55, 0.34, 0.24], [-0.66, 0.32, 0.34], [-0.72, 0.31, 0.40]], radii: [0.064, 0.058, 0.052], n: 2, radial: 12 },
      { name: 'lul-seg', pts: [[0.47, 0.57, 0.24], [0.40, 0.66, 0.35], [0.36, 0.71, 0.42]], radii: [0.054, 0.050, 0.045], n: 2, radial: 12 },
      { name: 'lll-seg', pts: [[0.56, 0.35, 0.24], [0.66, 0.33, 0.34], [0.72, 0.32, 0.40]], radii: [0.057, 0.053, 0.047], n: 2, radial: 12 },
    ];
    for (const s of forks) {
      addSweep(g, {
        pts: s.pts, radii: s.radii, color: COL.stub, kind: 'tissue', radial: s.radial, segT: 12, bump: ringBump(s.n, 0.07),
        cutEnd: true, capOpts, varAmp: 0.045, name: s.name,
      });
    }

    // ---- 肺门血管断端（淡紫蓝肺静脉 / 珊瑚红肺动脉，均带管壁环 + 暗腔） ----
    const vessels = [
      { name: 'r-hilum-vein', color: '#9fa0e6', lumen: '#4f4a86', pts: [[-0.30, 0.55, 0.08], [-0.30, 0.56, 0.24], [-0.31, 0.57, 0.35]], radii: [0.052, 0.050, 0.048] },
      { name: 'r-hilum-vein2', color: '#9fa0e6', lumen: '#4f4a86', pts: [[-0.60, 0.56, 0.08], [-0.62, 0.54, 0.24], [-0.63, 0.53, 0.34]], radii: [0.050, 0.048, 0.046] },
      { name: 'r-hilum-artery', color: '#ef7a68', lumen: '#8a3a34', pts: [[-0.36, 0.31, 0.08], [-0.36, 0.30, 0.24], [-0.36, 0.30, 0.34]], radii: [0.048, 0.046, 0.044] },
      { name: 'l-hilum-vein', color: '#9fa0e6', lumen: '#4f4a86', pts: [[0.58, 0.53, 0.08], [0.59, 0.52, 0.24], [0.60, 0.52, 0.34]], radii: [0.048, 0.046, 0.044] },
      { name: 'l-hilum-artery', color: '#ef7a68', lumen: '#8a3a34', pts: [[0.38, 0.32, 0.08], [0.38, 0.31, 0.24], [0.38, 0.31, 0.34]], radii: [0.044, 0.042, 0.040] },
    ];
    for (const v of vessels) {
      addSweep(g, {
        pts: v.pts, radii: v.radii, color: v.color, kind: 'vessel', radial: 14, segT: 12,
        cutEnd: true, capOpts: { lumen: v.lumen }, varAmp: 0.05, name: v.name,
      });
    }

    // ---- 肺门淋巴结 / 脂肪小团（淡黄小球，嵌在肺门凹陷里） ----
    const nodes = [
      [-0.56, 0.62, 0.26, 0.050], [-0.64, 0.44, 0.28, 0.052], [-0.48, 0.27, 0.30, 0.048], [-0.58, 0.24, 0.25, 0.042],
      [-0.30, 0.42, 0.30, 0.044], [-0.66, 0.34, 0.22, 0.040],
      [0.56, 0.64, 0.24, 0.046], [0.63, 0.46, 0.26, 0.046], [0.48, 0.26, 0.28, 0.044], [0.34, 0.44, 0.28, 0.040],
      [0.62, 0.34, 0.22, 0.038],
    ];
    for (const n of nodes) {
      addSphere(g, n[3], [n[0], n[1], n[2]], '#f3d184', 'fat', { seg: 14, segH: 10, scale: [1, 0.92, 0.85], varAmp: 0.08 });
    }

    // ---- 肺韧带（肺门下方贴纵隔面后份下行的薄片，藏在肺门后方不悬空） ----
    addSweep(g, {
      pts: [[-0.262, 0.20, 0.02], [-0.258, 0.06, -0.06], [-0.254, -0.10, -0.14], [-0.250, -0.24, -0.20]],
      radii: [0.036, 0.032, 0.026, 0.016], color: '#e7b6c3', kind: 'tissue', radial: 10, segT: 16, varAmp: 0.04, name: 'pulmonary-ligament-r',
    });
    addSweep(g, {
      pts: [[0.262, 0.20, 0.02], [0.258, 0.06, -0.06], [0.254, -0.10, -0.14], [0.250, -0.24, -0.20]],
      radii: [0.036, 0.032, 0.026, 0.016], color: '#e7b6c3', kind: 'tissue', radial: 10, segT: 16, varAmp: 0.04, name: 'pulmonary-ligament-l',
    });
    return g;
  },
};