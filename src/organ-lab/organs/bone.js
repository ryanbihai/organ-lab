// 17 骨骼 · 股骨（人体最长骨）：股骨头（球形 + 头颈环沟）+ 股骨颈 + 大转子（顶 / 转子窝）+ 小转子
// + 长管状骨干（略前弓、中段细、上下渐宽、粗线 / 臀肌粗隆 / 前纵嵴、纵行打磨纹）
// + 内侧髁 / 外侧髁（并排圆枕、暖象牙色 + 髁顶分界沟）+ 髌面沟 + 髁间窝 + 腘面 + 收肌结节 + 内 / 外上髁
import * as THREE from 'three';
import {
  smin, smax, sdSphere, sdEllipsoid, sdRoundCone, fbm, sstep, marchTetrahedra, paint, clayMat,
} from '../lib/organKit.js';
import { enhanceOrganicMat } from '../lib/organMaterial.js';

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
  // P1 生理叠加层：骨质疏松（股骨头/颈前开窗，展示 3D 海绵骨小梁孔隙度随 load 稀疏变细）
  initStateRig(group) {
    const rig = new THREE.Group();
    rig.name = 'osteoporosis-window';
    rig.visible = false;
    // 嵌于股骨颈/头交界前侧的椭圆观察窗（深暖骨髓腔背景 + 骨皮质圆润包边）
    const rimGeo = new THREE.TorusGeometry(0.145, 0.018, 12, 32);
    rimGeo.scale(1.22, 0.86, 0.55);
    const rimMat = new THREE.MeshPhysicalMaterial({ color: '#ead5b4', roughness: 0.58, clearcoat: 0.22 });
    enhanceOrganicMat(rimMat, 'bone');
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.set(-0.18, 0.90, 0.148);
    rim.rotation.set(-0.08, -0.18, -0.56);
    rig.add(rim);

    const backingGeo = new THREE.CircleGeometry(0.142, 28);
    backingGeo.scale(1.20, 0.84, 1.0);
    const backMat = new THREE.MeshPhysicalMaterial({ color: '#9f6a52', roughness: 0.72, clearcoat: 0.12 });
    enhanceOrganicMat(backMat, 'tissue');
    const back = new THREE.Mesh(backingGeo, backMat);
    back.position.set(-0.18, 0.90, 0.132);
    back.rotation.set(-0.08, -0.18, -0.56);
    rig.add(back);

    // 44 根应力轨迹海绵骨小梁（InstancedMesh）
    const count = 44;
    const strutGeo = new THREE.CylinderGeometry(0.010, 0.010, 0.14, 8);
    const strutMat = new THREE.MeshPhysicalMaterial({ color: '#f6ebd2', roughness: 0.52, clearcoat: 0.24 });
    enhanceOrganicMat(strutMat, 'bone');
    const struts = new THREE.InstancedMesh(strutGeo, strutMat, count);
    struts.name = 'trabeculae-lattice';
    const specs = [];
    for (let i = 0; i < count; i++) {
      const a = ((i * 0.6180339) % 1) * Math.PI * 2;
      const r = Math.sqrt(((i * 0.381966) % 1)) * 0.115;
      specs.push({
        x: Math.cos(a) * r * 1.15,
        y: Math.sin(a) * r * 0.78,
        z: 0.008 + ((i % 3) - 1) * 0.006,
        rotZ: (i % 2 === 0 ? 0.55 : -0.68) + ((i * 0.73) % 1 - 0.5) * 0.45,
        len: 0.65 + ((i * 0.41) % 1) * 0.70,
        keepOrder: (i * 0.61803) % 1,
      });
    }
    const holder = new THREE.Group();
    holder.position.set(-0.18, 0.90, 0.142);
    holder.rotation.set(-0.08, -0.18, -0.56);
    holder.add(struts);
    rig.add(holder);

    group.add(rig);
    const dummy = new THREE.Object3D();
    group.userData.stateRig = { rig, struts, specs, dummy };
  },
  updateState(group, time, load = 0) {
    const sr = group.userData && group.userData.stateRig;
    if (!sr) return;
    const { rig, struts, specs, dummy } = sr;
    if (load < 0.05) { rig.visible = false; return; }
    rig.visible = true;
    // load 越高：骨小梁保留比例越低（稀疏化），且单根直径越细（脆化）
    const density = Math.max(0.28, 1.0 - 0.68 * load);
    const thick = Math.max(0.42, 1.15 - 0.72 * load);
    for (let i = 0; i < specs.length; i++) {
      const sp = specs[i];
      if (sp.keepOrder > density) {
        dummy.scale.set(0, 0, 0);
      } else {
        dummy.position.set(sp.x, sp.y, sp.z);
        dummy.rotation.set(0, 0, sp.rotZ);
        dummy.scale.set(thick, sp.len, thick);
      }
      dummy.updateMatrix();
      struts.setMatrixAt(i, dummy.matrix);
    }
    struts.instanceMatrix.needsUpdate = true;
  },
};