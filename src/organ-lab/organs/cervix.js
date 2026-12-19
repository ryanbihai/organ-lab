// 14 宫颈 · 宫颈阴道部圆顶（中央漏斗状外口 → 深色宫颈管）+ 阴道穹隆袖口（4 圈饱满环状皱襞 + 内壁环沟）
import * as THREE from 'three';
import { smin, smax, sdEllipsoid, sdRoundCone, fbm, sdfMesh, sstep } from '../lib/organKit.js';

const COL = {
  portio: '#f38a8b', portioLight: '#faa89e', osDeep: '#b4524f', osDark: '#6e3637',
  cuff: '#f4b0a2', cuffTop: '#fbd0c0', cuffInner: '#e2877d',
};

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// ---------- 宫颈阴道部（圆顶 + 漏斗状外口 + 宫颈管深孔） ----------
// 表面保持光滑（标准图为温润软胶圆顶）；细微色差交给 paint 的 fbm 顶点色，SDF 内不加噪声以控制构建耗时
function portioSdf(x, y, z) {
  let d = sdEllipsoid(x, y, z, 0, 0.0, 0, 0.68, 0.80, 0.68); // 饱满圆顶（顶 y = 0.80，最大半径 0.68）
  d = smax(d, -sdRoundCone(x, y, z, 0, 1.06, 0, 0, 0.46, 0, 0.33, 0.075), 0.075); // 外口漏斗（口缘 r ≈ 0.21，深 ≈ 0.34）
  d = smax(d, -sdRoundCone(x, y, z, 0, 0.52, 0, 0, 0.02, 0, 0.070, 0.045), 0.030); // 宫颈管深孔
  return d;
}

// ---------- 阴道袖口（4 圈饱满卷边 + 内衬筒 + 平整底缘） ----------
const torusY = (x, y, z, R, cy, rt) => Math.hypot(Math.hypot(x, z) - R, y - cy) - rt;

function cuffSdf(x, y, z) {
  const r = Math.hypot(x, z);
  // C0 内衬筒：r ∈ [0.715, 0.855]，y 上端埋入顶圈（避免顶视露出平面台阶）
  let lin = smax(r - 0.855, 0.715 - r, 0.02);
  lin = smax(lin, y - 0.06, 0.03);
  lin = smax(lin, -(y + 0.755), 0.02);
  let d = lin;
  // C1–C4 饱满卷边（相邻圆环近似相切，smin 0.05 留出圆润 V 沟）
  d = smin(d, torusY(x, y, z, 0.830, 0.050, 0.120), 0.050); // 顶圈（袖口缘）
  d = smin(d, torusY(x, y, z, 0.845, -0.185, 0.115), 0.050); // 第 2 圈
  d = smin(d, torusY(x, y, z, 0.850, -0.415, 0.112), 0.050); // 第 3 圈
  d = smin(d, torusY(x, y, z, 0.845, -0.640, 0.112), 0.050); // 第 4 圈
  // C5 底面切平
  d = smax(d, -(y + 0.755), 0.03);
  return d;
}

export default {
  id: 'cervix',
  name: '宫颈',
  en: 'CERVIX',
  detail: '宫颈阴道部圆顶（中央漏斗状外口 → 深色宫颈管）· 阴道穹隆袖口 4 圈饱满环状皱襞 · 圆顶与袖口间的内壁环沟 · 前倾展示外口',
  anchors: [
    { id: 'external-os', name: '宫颈外口', p: [0.0, 0.52, 0.02] },
    { id: 'portio', name: '宫颈阴道部', p: [0.42, 0.3, 0.42] },
    { id: 'fornix', name: '阴道穹隆', p: [0.45, 0.03, 0.74] },
    { id: 'cuff-fold', name: '阴道袖口皱襞', p: [0.0, -0.185, 0.96] },
    { id: 'cuff-inner', name: '内壁环沟', p: [0.7, 0.02, 0.52] },
  ],
  build() {
    const g = new THREE.Group();

    // ---- 宫颈圆顶 ----
    sdfMesh(g, portioSdf, [-0.71, -0.82, -0.71], [0.71, 0.82, 0.71], 0.034, COL.portio, {
      varAmp: 0.05, varFreq: 3.4, occAmt: [0.68, 0.48], occDepth: [0.08, 0.24], name: 'cervix-portio',
      fn: (c, x, y, z) => {
        const r = Math.hypot(x, z);
        // 拱顶提亮
        c.lerp(new THREE.Color(COL.portioLight), 0.36 * clamp01((y + 0.05) / 0.85));
        // 外口周围加深 + 漏斗深处压暗
        const w = 1 - sstep(0.03, 0.25, r);
        const dep = sstep(0.26, 0.74, y);
        c.lerp(new THREE.Color(COL.osDeep), 0.74 * w);
        c.multiplyScalar(1 - 0.72 * w * dep);
        // 宫颈管孔底更暗
        const w2 = w * sstep(0.16, 0.56, y);
        c.lerp(new THREE.Color(COL.osDark), 0.95 * w2);
        // 细微色斑
        c.multiplyScalar(0.95 + 0.10 * fbm(x * 3.1 + 0.7, y * 3.1 - 0.4, z * 3.1 + 1.9));
      },
    });

    // ---- 阴道袖口 ----
    sdfMesh(g, cuffSdf, [-0.98, -0.78, -0.98], [0.98, 0.20, 0.98], 0.038, COL.cuff, {
      varAmp: 0.055, varFreq: 3.2, occAmt: [0.38, 0.26], occDepth: [0.10, 0.26], name: 'vaginal-cuff',
      fn: (c, x, y, z) => {
        const r = Math.hypot(x, z);
        // 顶圈上缘偏亮
        c.lerp(new THREE.Color(COL.cuffTop), 0.42 * clamp01((y - 0.0) / 0.17));
        // 内壁变深（圆顶与袖口之间的环沟）
        const wIn = sstep(0.83, 0.735, r) * (1 - sstep(0.12, 0.19, y));
        c.lerp(new THREE.Color(COL.cuffInner), 0.80 * wIn);
        // 底部略深
        c.multiplyScalar(1 - 0.06 * sstep(-0.55, -0.755, y));
      },
    });

    // 略微前倾，使宫颈外口朝向正面镜头（前面观相机俯角 ≈ 23°，合计约 51°，与标准图俯视角度一致）
    g.rotation.x = 0.50;
    return g;
  },
};