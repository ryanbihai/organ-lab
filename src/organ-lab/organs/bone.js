// 17 骨骼 · 股骨（人体最长骨）：股骨头（球形 + 头颈环沟）+ 股骨颈 + 大转子（顶 / 转子窝）+ 小转子
// + 长管状骨干（略前弓、中段细、上下渐宽、粗线 / 臀肌粗隆 / 前纵嵴、纵行打磨纹）
// + 内侧髁 / 外侧髁（并排圆枕、暖象牙色 + 髁顶分界沟）+ 髌面沟 + 髁间窝 + 腘面 + 收肌结节 + 内 / 外上髁
import * as THREE from 'three';
import {
  smin, smax, sdSphere, sdEllipsoid, sdRoundCone, fbm, sstep, marchTetrahedra, paint, clayMat,
} from '../lib/organKit.js';
import { enhanceOrganicMat, getOrganicDebugMode } from '../lib/organMaterial.js';

const COL = {
  bone: '#f2e8d3', boneHi: '#f8f1e2', boneMeta: '#efdcc0', epi: '#eccfa2',
};

// ---------- 骨干母线 [y, r, xc, zc]（Hermite 平滑：中段细、上下渐宽、轴线缓 S、略前弓） ----------
const SH = [
  [-1.16, 0.0, -0.030, -0.040],
  [-1.10, 0.130, -0.032, -0.032],
  [-1.03, 0.215, -0.034, -0.026],
  [-0.99, 0.245, -0.035, -0.020],
  [-0.90, 0.215, -0.042, 0.002],
  [-0.78, 0.188, -0.046, 0.012],
  [-0.66, 0.168, -0.036, 0.024],
  [-0.50, 0.147, -0.026, 0.036],
  [-0.25, 0.126, -0.011, 0.044],
  [0.00, 0.119, 0.006, 0.046],
  [0.20, 0.126, 0.019, 0.036],
  [0.42, 0.138, 0.030, 0.022],
  [0.60, 0.152, 0.036, 0.004],
  [0.76, 0.166, 0.038, -0.014],
  [0.80, 0.132, 0.034, -0.020],
  [0.83, 0.062, 0.030, -0.025],
  [0.845, 0.0, 0.028, -0.030],
];
const SHMT = (() => {
  const n = SH.length, m = [];
  for (let c = 1; c <= 3; c++) {
    const a = new Array(n);
    for (let i = 0; i < n; i++) {
      if (i === 0) a[i] = (SH[1][c] - SH[0][c]) / (SH[1][0] - SH[0][0]);
      else if (i === n - 1) a[i] = (SH[n - 1][c] - SH[n - 2][c]) / (SH[n - 1][0] - SH[n - 2][0]);
      else a[i] = (SH[i + 1][c] - SH[i - 1][c]) / (SH[i + 1][0] - SH[i - 1][0]);
    }
    m.push(a);
  }
  return m;
})();
const _sh = [0, 0, 0];
function shaftAt(y) {
  const n = SH.length;
  if (y <= SH[0][0]) { _sh[0] = SH[0][1]; _sh[1] = SH[0][2]; _sh[2] = SH[0][3]; return _sh; }
  if (y >= SH[n - 1][0]) { _sh[0] = SH[n - 1][1]; _sh[1] = SH[n - 1][2]; _sh[2] = SH[n - 1][3]; return _sh; }
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (SH[mid][0] <= y) lo = mid; else hi = mid; }
  const y0 = SH[lo][0], y1 = SH[hi][0], h = y1 - y0, t = (y - y0) / h;
  const t2 = t * t, t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1, h10 = (t3 - 2 * t2 + t) * h, h01 = -2 * t3 + 3 * t2, h11 = (t3 - t2) * h;
  for (let c = 0; c < 3; c++) _sh[c] = h00 * SH[lo][c + 1] + h10 * SHMT[c][lo] + h01 * SH[hi][c + 1] + h11 * SHMT[c][hi];
  return _sh;
}

// ---------- 骨髁 / 股骨头单块（着色与 SDF 共用） ----------
const condL = (x, y, z) => sdEllipsoid(x, y, z, -0.202, -1.140, -0.010, 0.168, 0.188, 0.235);
const condR = (x, y, z) => sdEllipsoid(x, y, z, 0.134, -1.140, -0.010, 0.184, 0.188, 0.245);
const headSd = (x, y, z) => sdSphere(x, y, z, -0.275, 0.965, 0.015, 0.195);

// 头颈环沟（颈轴：头心 → 颈端）
const JN = { x: -0.173, y: 0.881, z: 0.008, ax: 0.770, ay: -0.636, az: -0.050 };
function headNeckGroove(x, y, z) {
  const jx = x - JN.x, jy = y - JN.y, jz = z - JN.z;
  const t = jx * JN.ax + jy * JN.ay + jz * JN.az;
  const rx = jx - t * JN.ax, ry = jy - t * JN.ay, rz = jz - t * JN.az;
  const rho = Math.sqrt(rx * rx + ry * ry + rz * rz);
  return Math.exp(-(t * t) / (0.026 * 0.026)) * sstep(0.105, 0.150, rho);
}
function condSeam(x, y, z) {
  const eC = Math.min(condL(x, y, z), condR(x, y, z));
  const e = eC - 0.008;
  return Math.exp(-(e * e) / (0.028 * 0.028)) * sstep(-1.10, -0.99, y) * sstep(-0.10, 0.04, z);
}

// ---- 近端：头 + 颈 + 大转子（带外侧面）+ 小转子（仅 y>0.42 调用） ----
function proxSdf(x, y, z) {
  const hd = headSd(x, y, z);
  const nk = sdRoundCone(x, y, z, -0.240, 0.975, 0.015, -0.030, 0.790, 0.0, 0.130, 0.165);
  let prox = smin(hd, nk, 0.034);
  let tr = sdEllipsoid(x, y, z, 0.198, 0.790, -0.035, 0.144, 0.195, 0.148);
  tr = smin(tr, sdEllipsoid(x, y, z, 0.145, 0.902, -0.045, 0.132, 0.112, 0.132), 0.07);
  tr = smax(tr, x - 0.335, 0.05);                 // 大转子外侧面略平（有面感）
  prox = smin(prox, tr, 0.024);
  prox = smax(prox, -sdEllipsoid(x, y, z, 0.022, 1.105, -0.02, 0.070, 0.215, 0.20), 0.05); // 颈-转子间鞍状切迹
  prox = smin(prox, sdRoundCone(x, y, z, -0.085, 0.665, -0.05, -0.165, 0.612, -0.09, 0.085, 0.055), 0.055); // 小转子
  if (y > 0.70) prox += 0.022 * headNeckGroove(x, y, z);   // 头颈环沟
  return prox;
}
// ---- 骨嵴：粗线（后）+ 臀肌粗隆 + 前纵嵴（骨干中段 y∈(−0.64, 0.76)） ----
function ridgeSdf(x, y, z) {
  let rg = sdRoundCone(x, y, z, 0.030, 0.32, -0.085, 0.014, 0.0, -0.058, 0.046, 0.046);
  rg = smin(rg, sdRoundCone(x, y, z, 0.014, 0.0, -0.058, -0.022, -0.50, -0.092, 0.046, 0.046), 0.05);
  rg = smin(rg, sdRoundCone(x, y, z, 0.150, 0.62, -0.10, 0.045, 0.32, -0.085, 0.058, 0.044), 0.06);
  rg = smin(rg, sdRoundCone(x, y, z, 0.032, 0.36, 0.128, -0.020, -0.46, 0.150, 0.036, 0.042), 0.06);
  return rg;
}
// ---- 远端：裙边 + 两髁 + 收肌结节 + 内 / 外上髁 + 髌面浅鞍 + 髁间窝（仅 y<−0.70 调用） ----
function distalSdf(x, y, z) {
  let d = sdEllipsoid(x, y, z, -0.028, -0.955, -0.060, 0.325, 0.180, 0.190);  // 干骺端裙边
  let cn = smin(condL(x, y, z), condR(x, y, z), 0.050);
  d = smin(d, cn, 0.060);
  let epi = sdSphere(x, y, z, -0.345, -0.975, -0.055, 0.046);       // 收肌结节
  epi = smin(epi, sdSphere(x, y, z, -0.348, -1.075, -0.03, 0.038), 0.06); // 内上髁
  epi = smin(epi, sdSphere(x, y, z, 0.300, -1.075, -0.03, 0.038), 0.06);  // 外上髁
  d = smin(d, epi, 0.055);
  d = smax(d, -sdEllipsoid(x, y, z, -0.035, -0.965, 0.060, 0.115, 0.080, 0.032), 0.16);  // 髌面上部极浅鞍状凹
  d = smax(d, -sdRoundCone(x, y, z, -0.034, -1.42, -0.15, -0.034, -1.02, -0.245, 0.088, 0.118), 0.07); // 髁间窝
  return d;
}

// ---- 总 SDF：小型调度器（各分区独立小函数便于 V8 优化 + 按 y 跳过远端体块） ----
function femurSdf(x, y, z) {
  let d = 1e9;
  if (y > 0.42) d = smin(d, proxSdf(x, y, z), 0.085);
  if (y > -1.24 && y < 0.90) {
    const s = shaftAt(y);
    d = smin(d, Math.hypot(x - s[1], z - s[2]) - s[0], 0.085);
  }
  if (y > -0.64 && y < 0.76) d = smin(d, ridgeSdf(x, y, z), 0.07);
  if (y < -0.70) d = smin(d, distalSdf(x, y, z), 0.08);
  if (y < -0.48) d = smax(d, -sdEllipsoid(x, y, z, 0.0, -0.80, -0.315, 0.20, 0.28, 0.145), 0.10); // 腘面浅凹
  if (y > 0.40 && y < 0.98) d = smax(d, -sdEllipsoid(x, y, z, 0.120, 0.815, -0.199, 0.058, 0.080, 0.062), 0.045); // 转子窝
  // 表面纹理：低频有机起伏 + 纵向拉长的细腻打磨纹（廉价三角噪声）
  d += 0.005 * (Math.sin(x * 5.3 + 0.8 + 1.2 * Math.sin(y * 2.1)) * Math.sin(y * 2.3 - 0.5 + z * 4.1))
    + 0.004 * (Math.sin(x * 11.0 + 2.0 + y * 1.1) * Math.sin(z * 11.4 - y * 1.4 + 0.8))
    + 0.0025 * (Math.sin(x * 17.0 + z * 15.0 + y * 2.7 + 0.3));
  return d;
}

// ---------- 顶点着色常量 ----------
const C_EPI = new THREE.Color(COL.epi);
const C_META = new THREE.Color(COL.boneMeta);
const C_HI = new THREE.Color(COL.boneHi);

function femurFn(c, x, y, z) {
  const hd = headSd(x, y, z);
  const eC = Math.min(condL(x, y, z), condR(x, y, z));
  // 骨骺（股骨头 / 两髁）暖象牙色
  const wHead = 1 - sstep(-0.010, 0.040, hd);
  const wCond = 1 - sstep(0.004, 0.036, eC);
  const wEpi = Math.max(wHead, wCond);
  c.lerp(C_EPI, wEpi * 0.95);
  // 干骺端（髁上）略暖
  const wMeta = sstep(-1.00, -0.82, y) * (1 - sstep(-0.80, -0.64, y));
  c.lerp(C_META, 0.34 * wMeta * (1 - wEpi));
  // 骨干前面略亮
  c.lerp(C_HI, 0.32 * sstep(-0.10, 0.35, z) * (1 - wEpi));
  // 头颈环沟 / 髁顶分界沟压暗
  c.multiplyScalar(1 - 0.16 * headNeckGroove(x, y, z));
  c.multiplyScalar(1 - 0.06 * condSeam(x, y, z));
  // 纵向斑驳（细腻象牙色差，廉价三角噪声）
  const m = 0.5 + 0.25 * Math.sin(x * 4.6 + 1.2 + Math.sin(y * 2.4)) + 0.18 * Math.sin(z * 5.1 + y * 1.7 + 0.6) + 0.07 * Math.sin(y * 6.3 + x * 2.2);
  c.multiplyScalar(0.955 + 0.09 * m);
}

export default {
  id: 'bone',
  name: '骨骼',
  en: 'FEMUR',
  detail: '股骨（人体最长骨）：股骨头 + 股骨颈 + 大 / 小转子（转子窝）· 骨干（前弓、粗线、纵行骨嵴）· 内侧髁 / 外侧髁（暖象牙色）· 髌面沟 · 髁间窝 · 收肌结节',
  anchors: [
    { id: 'femoral-head', name: '股骨头', p: [-0.275, 0.965, 0.2] },
    { id: 'femoral-neck', name: '股骨颈', p: [-0.14, 0.88, 0.15] },
    { id: 'greater-trochanter', name: '大转子', p: [0.2, 0.82, 0.11] },
    { id: 'lesser-trochanter', name: '小转子', p: [-0.17, 0.61, -0.02] , n: [-0.6, 0, -0.4] },
    { id: 'shaft', name: '股骨体', p: [0.0, -0.1, 0.17] },
    { id: 'linea-aspera', name: '粗线', p: [0.014, 0.0, -0.11] , n: [0, 0, -1] },
    { id: 'medial-condyle', name: '内侧髁', p: [-0.202, -1.1, 0.22] },
    { id: 'lateral-condyle', name: '外侧髁', p: [0.134, -1.1, 0.23] },
    { id: 'patellar-surface', name: '髌面', p: [-0.035, -0.98, 0.12]  },
  ],
  build() {
    const g = new THREE.Group();
    const geo = marchTetrahedra(femurSdf, [-0.50, -1.35, -0.32], [0.38, 1.19, 0.30], 0.019);
    // 远端髁顶折痕较窄：限制该区遮蔽采样深度，避免 AO 过黑 / 锯齿
    const occF = (x, y, z) => {
      const d = femurSdf(x, y, z);
      return y < -0.90 ? Math.max(d, -0.055) : d;
    };
    paint(geo, COL.bone, {
      occ: occF, occAmt: [0.32, 0.22], occDepth: [0.12, 0.32],
      varAmp: 0.035, varFreq: 2.6, fn: femurFn,
    });
    const mesh = new THREE.Mesh(geo, clayMat('bone'));
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'femur';
    g.add(mesh);
    return g;
  },
  // P1 生理叠加层：骨质疏松（Ward's 三角股骨颈/头贴面凹槽开窗 + 压力/张力双组弧形海绵骨小梁 + 节点）
  initStateRig(group) {
    const rig = new THREE.Group();
    rig.name = 'osteoporosis-window';
    rig.visible = false;

    // 窗中心沿股骨颈轴线（头→颈），用二分法精准求解股骨前表面 Z 坐标
    const winCx = -0.140, winCy = 0.875, winRotZ = -0.58;
    const rx = 0.168, ry = 0.114;
    const cosR = Math.cos(winRotZ), sinR = Math.sin(winRotZ);
    const localToWorldXY = (u, v) => [winCx + u * cosR - v * sinR, winCy + u * sinR + v * cosR];
    const frontZ = (wx, wy) => {
      let lo = -0.02, hi = 0.34;
      if (femurSdf(wx, wy, hi) < 0) return hi;
      if (femurSdf(wx, wy, lo) > 0) return 0.148;
      for (let k = 0; k < 14; k++) {
        const mid = (lo + hi) * 0.5;
        if (femurSdf(wx, wy, mid) > 0) hi = mid; else lo = mid;
      }
      return (lo + hi) * 0.5;
    };

    // 1) 贴合骨面的深暖骨髓腔凹底（径向顶点色渐变：中心深棕暗影 → 边缘暖红骨髓 → 近皮质米棕，显出真实凹陷深度）
    const rSeg = 14, aSeg = 36;
    const backPos = [], backCol = [], backIdx = [];
    const cDeep = new THREE.Color('#3b2019');
    const cMid = new THREE.Color('#7f4939');
    const cEdge = new THREE.Color('#d2b086');
    const cTmp = new THREE.Color();
    for (let ri = 0; ri <= rSeg; ri++) {
      const rf = ri / rSeg;
      for (let ai = 0; ai <= aSeg; ai++) {
        const ang = (ai / aSeg) * Math.PI * 2;
        const u = Math.cos(ang) * rx * rf;
        const v = Math.sin(ang) * ry * rf;
        const [wx, wy] = localToWorldXY(u, v);
        // 严格贴于骨面前表面外 0.008..0.015（中心略凹形成视觉碗状景深，且绝不穿透/z-fight）
        const zBase = frontZ(wx, wy);
        const bowl = 0.009 + 0.010 * (rf * rf);
        backPos.push(wx, wy, zBase + bowl);
        cTmp.copy(cDeep).lerp(cMid, sstep(0.0, 0.72, rf)).lerp(cEdge, sstep(0.76, 1.0, rf));
        backCol.push(cTmp.r, cTmp.g, cTmp.b);
      }
    }
    const stride = aSeg + 1;
    for (let ri = 0; ri < rSeg; ri++) {
      for (let ai = 0; ai < aSeg; ai++) {
        const a = ri * stride + ai, b = a + 1, c = a + stride, d = c + 1;
        // 反向绕序确保法线严格朝向 +Z（观察者），避免被背面剔除
        backIdx.push(a, d, b, a, c, d);
      }
    }
    const backGeo = new THREE.BufferGeometry();
    backGeo.setAttribute('position', new THREE.Float32BufferAttribute(backPos, 3));
    backGeo.setAttribute('color', new THREE.Float32BufferAttribute(backCol, 3));
    backGeo.setIndex(backIdx);
    backGeo.computeVertexNormals();
    const backMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff, vertexColors: true, roughness: 0.80, clearcoat: 0.06, side: THREE.DoubleSide,
    });
    enhanceOrganicMat(backMat, 'tissue');
    const backMesh = new THREE.Mesh(backGeo, backMat);
    backMesh.name = 'marrow-cavity-backing';
    backMesh.receiveShadow = true;
    rig.add(backMesh);

    // 2) 贴合股骨颈曲面的双倒角皮质骨切边（沿椭圆逐点投影到 femurSdf）
    const rimPts = [];
    for (let i = 0; i < 40; i++) {
      const ang = (i / 40) * Math.PI * 2;
      const u = Math.cos(ang) * rx;
      const v = Math.sin(ang) * ry;
      const [wx, wy] = localToWorldXY(u, v);
      rimPts.push(new THREE.Vector3(wx, wy, frontZ(wx, wy) + 0.017));
    }
    const rimCurve = new THREE.CatmullRomCurve3(rimPts, true, 'centripetal');
    const rimGeo = new THREE.TubeGeometry(rimCurve, 72, 0.013, 10, true);
    const rimMat = new THREE.MeshPhysicalMaterial({
      color: '#eed8b5', roughness: 0.56, clearcoat: 0.24,
    });
    enhanceOrganicMat(rimMat, 'bone');
    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    rimMesh.name = 'cortical-bezel';
    rimMesh.castShadow = true;
    rimMesh.receiveShadow = true;
    rig.add(rimMesh);

    // 3) 真实解剖应力轨迹双层弧形海绵骨小梁：
    //    - 主压应力束（上股骨头 → 下内侧股骨距）
    //    - 主张应力束（内侧股骨头 → 外侧大转子）
    //    - Ward's 三角次级横桥（骨质疏松时最先变细、断裂与消失）
    const trabMat = new THREE.MeshPhysicalMaterial({
      color: '#f7ecd3', roughness: 0.50, clearcoat: 0.22,
    });
    enhanceOrganicMat(trabMat, 'bone');
    const deepTrabMat = new THREE.MeshPhysicalMaterial({
      color: '#c9a684', roughness: 0.64, clearcoat: 0.14,
    });
    enhanceOrganicMat(deepTrabMat, 'bone');

    const segGeo = new THREE.CylinderGeometry(0.0085, 0.0085, 1.0, 7);
    const nodeGeo = new THREE.SphereGeometry(0.0115, 8, 6);
    const segSpecs = [];
    const nodeSpecs = [];
    const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
    const placeArc = (fnUV, steps, baseR, depthOff, groupKeep, wardBias) => {
      for (let i = 0; i < steps; i++) {
        const t0 = i / steps, t1 = (i + 1) / steps;
        const [u0, v0] = fnUV(t0);
        const [u1, v1] = fnUV(t1);
        const um = (u0 + u1) * 0.5, vm = (v0 + v1) * 0.5;
        if ((um / (rx * 0.94)) ** 2 + (vm / (ry * 0.94)) ** 2 > 0.94) continue;
        const [x0, y0] = localToWorldXY(u0, v0);
        const [x1, y1] = localToWorldXY(u1, v1);
        const z0 = frontZ(x0, y0) + depthOff;
        const z1 = frontZ(x1, y1) + depthOff;
        const a = new THREE.Vector3(x0, y0, z0);
        const b = new THREE.Vector3(x1, y1, z1);
        const mid = a.clone().add(b).multiplyScalar(0.5);
        const dir = b.clone().sub(a);
        const len = dir.length();
        const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        // 越靠近中心 Ward's 三角区域，keepScore 越高 → 随 load 升高最先断裂消失
        const wardDist = Math.hypot((um - 0.01) / (rx * 0.55), (vm - 0.005) / (ry * 0.55));
        const inWard = Math.max(0, 1 - wardDist);
        const keepThreshold = Math.min(0.98, Math.max(0.05, groupKeep + inWard * wardBias + (hash(segSpecs.length * 3.1 + 1.7) - 0.5) * 0.16));
        segSpecs.push({ mid, quat, len: len * 1.12, baseR, keepThreshold, isDeep: depthOff < 0.017 });
        if (i % 2 === 1) nodeSpecs.push({ p: a.clone(), baseR: baseR * 1.12, keepThreshold: keepThreshold * 0.96, isDeep: depthOff < 0.017 });
      }
    };

    // 主压应力束（5 道弧线，高保留度 — 骨质疏松时仅变细与微断）
    for (let k = -2; k <= 2; k++) {
      const sOff = k * 0.044;
      placeArc((t) => {
        const u = sOff * 0.9 + (t - 0.5) * 0.18 + Math.sin(t * Math.PI) * 0.035;
        const v = -ry * 0.90 + t * ry * 1.80;
        return [u, v];
      }, 6, 1.05 - Math.abs(k) * 0.06, 0.021, 0.62 - Math.abs(k) * 0.08, 0.24);
    }
    // 主张应力束（5 道弧线，较早出现稀疏断裂）
    for (let k = -2; k <= 2; k++) {
      const vOff = k * 0.036;
      placeArc((t) => {
        const u = -rx * 0.92 + t * rx * 1.84;
        const v = vOff + Math.sin(t * Math.PI) * 0.042 - (t - 0.5) * 0.028;
        return [u, v];
      }, 7, 0.92 - Math.abs(k) * 0.05, 0.020, 0.44 - Math.abs(k) * 0.06, 0.34);
    }
    // 深层背景海绵骨网（提供 3D 纵深层次）
    for (let k = -2; k <= 2; k++) {
      const off = k * 0.048;
      placeArc((t) => [off + (t - 0.5) * 0.14, -ry * 0.85 + t * ry * 1.70], 5, 0.88, 0.015, 0.36, 0.36);
      placeArc((t) => [-rx * 0.85 + t * rx * 1.70, off * 0.72 - Math.sin(t * Math.PI) * 0.03], 5, 0.82, 0.014, 0.30, 0.40);
    }
    // Ward's 三角斜向次级横桥（高 load 时几乎完全消失，形成标志性大孔隙脆骨区）
    for (let i = 0; i < 16; i++) {
      const u = (hash(i + 1.1) - 0.5) * rx * 1.45;
      const v = (hash(i * 2.3 + 5.7) - 0.5) * ry * 1.35;
      if ((u / (rx * 0.85)) ** 2 + (v / (ry * 0.85)) ** 2 > 0.85) continue;
      const ang = (hash(i * 5.1 + 9.2) - 0.5) * Math.PI;
      const hl = 0.038 + hash(i + 19.3) * 0.028;
      placeArc((t) => [u + (t - 0.5) * 2 * hl * Math.cos(ang), v + (t - 0.5) * 2 * hl * Math.sin(ang)], 1, 0.68, 0.0185, 0.18, 0.42);
    }

    const fgSegs = segSpecs.filter((s) => !s.isDeep);
    const bgSegs = segSpecs.filter((s) => s.isDeep);
    const fgNodes = nodeSpecs.filter((s) => !s.isDeep);
    const bgNodes = nodeSpecs.filter((s) => s.isDeep);

    const fgSegMesh = new THREE.InstancedMesh(segGeo, trabMat, fgSegs.length);
    const bgSegMesh = new THREE.InstancedMesh(segGeo, deepTrabMat, bgSegs.length);
    const fgNodeMesh = new THREE.InstancedMesh(nodeGeo, trabMat, fgNodes.length);
    const bgNodeMesh = new THREE.InstancedMesh(nodeGeo, deepTrabMat, bgNodes.length);
    fgSegMesh.castShadow = true;
    rig.add(bgSegMesh, bgNodeMesh, fgSegMesh, fgNodeMesh);

    group.add(rig);
    const dummy = new THREE.Object3D();
    group.userData.stateRig = {
      rig, fgSegMesh, bgSegMesh, fgNodeMesh, bgNodeMesh,
      fgSegs, bgSegs, fgNodes, bgNodes, dummy,
    };
  },
  updateState(group, time, load = 0) {
    const sr = group.userData && group.userData.stateRig;
    if (!sr) return;
    const { rig, fgSegMesh, bgSegMesh, fgNodeMesh, bgNodeMesh, fgSegs, bgSegs, fgNodes, bgNodes, dummy } = sr;
    if (load < 0.05) { rig.visible = false; return; }
    rig.visible = true;
    // 仅保留适度的疏松感：load=0.88 时外圈主压/主张骨小梁依然连续可见但明显变细，中心 Ward's 三角大片镂空断裂
    const thickScale = Math.max(0.46, 1.16 - 0.66 * load);
    const cutoff = Math.max(0, (load - 0.14) * 0.52);

    const fillSegs = (mesh, arr, tMul) => {
      for (let i = 0; i < arr.length; i++) {
        const sp = arr[i];
        const keep = sp.keepThreshold >= cutoff;
        if (!keep) {
          dummy.scale.set(0, 0, 0);
        } else {
          const margin = Math.min(1, (sp.keepThreshold - cutoff) * 3.0 + 0.38);
          const r = sp.baseR * thickScale * tMul * Math.max(0.50, margin);
          dummy.position.copy(sp.mid);
          dummy.quaternion.copy(sp.quat);
          dummy.scale.set(r, sp.len * (0.94 + 0.06 * margin), r);
        }
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };
    const fillNodes = (mesh, arr, tMul) => {
      for (let i = 0; i < arr.length; i++) {
        const np = arr[i];
        const keep = np.keepThreshold >= cutoff;
        if (!keep) dummy.scale.set(0, 0, 0);
        else {
          const r = np.baseR * thickScale * tMul;
          dummy.position.copy(np.p);
          dummy.quaternion.identity();
          dummy.scale.set(r, r * 0.9, r * 0.75);
        }
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };

    fillSegs(fgSegMesh, fgSegs, 1.0);
    fillSegs(bgSegMesh, bgSegs, 0.92);
    fillNodes(fgNodeMesh, fgNodes, 1.0);
    fillNodes(bgNodeMesh, bgNodes, 0.90);
  },
};