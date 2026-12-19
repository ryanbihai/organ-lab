// 09 肝 · 右叶宽厚穹隆 + 左叶三角薄楔 + 下缘弧线与切迹 + 隆起镰状韧带（顶扇 / 下端外翻 / 肝圆韧带）
//        + 肝门三门管断端（门静脉主干 + 门静脉右支 + 肝动脉 + 胆管，均为圆管 + 管壁环 + 管腔）
//        + 肝后下腔静脉与伴行小静脉切口 + 下缘露出的胆囊底
import * as THREE from 'three';
import {
  TAU, smin, smax, sdEllipsoid, sdRoundCone, sdSphere, fbm, sdfMesh, addSweep, sstep,
  projectPoint, sdfGrad,
} from '../lib/organKit.js';

const COL = {
  liver: '#cc6b53', liverLight: '#dd8268', liverLeft: '#d67a60',
  ligament: '#f8ecd2', ligamentTop: '#f9efd9', roundLig: '#f5e6c8',
  gb: '#79c98f', gbLight: '#8fd6a2',
  portal: '#8583cf', portal2: '#8b8fd6', ivc: '#8b8fd6', ivc2: '#8f93d9',
  artery: '#ee6a56', bile: '#6fbf86',
  rimPurple: '#bfbbec', rimPortal: '#b7b3e8', lumenPurple: '#4b4680',
  rimRed: '#f9a999', lumenRed: '#7a3530',
  rimGreen: '#bfe8c8', lumenGreen: '#3f7a52',
};

// ---------- 下缘（前缘）曲线：右叶二次曲线 + 左叶斜线 ----------
function borderY(x) {
  if (x < 0) return -0.42 + 0.052 * x - 0.456 * x * x;
  if (x < 0.26) return -0.42 + 0.31 * x;
  return 0.69 * x - 0.5194;
}

// ---------- 肝实质 SDF ----------
function liverSdf(x, y, z) {
  let d = sdEllipsoid(x, y, z, -0.48, 0.22, -0.02, 0.90, 0.82, 0.70); // 右叶穹隆
  d = smin(d, sdEllipsoid(x, y, z, -0.60, -0.20, -0.02, 0.72, 0.78, 0.62), 0.18); // 右叶下部
  d = smin(d, sdEllipsoid(x, y, z, -0.10, 0.05, -0.02, 0.46, 0.62, 0.56), 0.20); // 中桥
  let L = sdRoundCone(x, y, z, 0.20, 0.24, -0.03, 0.66, 0.34, -0.05, 0.46, 0.36); // 左叶根
  L = smin(L, sdRoundCone(x, y, z, 0.66, 0.34, -0.05, 1.06, 0.40, -0.05, 0.36, 0.22), 0.14); // 左叶中段
  L = smin(L, sdRoundCone(x, y, z, 1.06, 0.40, -0.05, 1.30, 0.42, -0.04, 0.21, 0.085), 0.10); // 左叶尖段
  L = smin(L, sdSphere(x, y, z, 1.325, 0.42, -0.04, 0.062), 0.06); // 圆钝尖
  d = smin(d, L, 0.18);
  // 下缘切平（右叶脏面略向后上倾）
  const wR = 1 - sstep(-0.40, 0.30, x);
  const yEdge = borderY(x) + 0.14 * (0.45 - z) * wR;
  d = smax(d, (yEdge - y) * 0.95, 0.07);
  // 大尺度柔和起伏（≤ 0.011 < 0.4×0.038）
  d += 0.022 * (fbm(x * 2.1 + 1.0, y * 2.1 + 2.0, z * 2.1 - 1.0) - 0.5);
  return d;
}

// ---------- 胆囊底 SDF（自肝下缘露出） ----------
function gbSdf(x, y, z) {
  let d = sdEllipsoid(x, y, z, -0.52, -0.72, 0.42, 0.105, 0.115, 0.095);
  d = smin(d, sdRoundCone(x, y, z, -0.50, -0.68, 0.42, -0.36, -0.57, 0.43, 0.095, 0.050), 0.06);
  d += 0.008 * (fbm(x * 6.0 + 1.0, y * 6.0 - 2.0, z * 6.0) - 0.5);
  return d;
}

// 投影贴面 + 首尾埋入（防韧带两端露出开口）
function surfacePath(sdf, pts, push, radii, bury0 = 1.6, bury1 = 1.6) {
  const P = pts.map((p) => projectPoint(sdf, p, push, 9));
  const bury = (i, r, m) => {
    const g = sdfGrad(sdf, P[i][0], P[i][1], P[i][2], 0.01);
    const l = Math.hypot(g[0], g[1], g[2]) || 1;
    const b = r * m;
    P[i] = [P[i][0] - g[0] / l * b, P[i][1] - g[1] / l * b, P[i][2] - g[2] / l * b];
  };
  bury(0, radii[0], bury0);
  bury(P.length - 1, radii[radii.length - 1], bury1);
  return P;
}

export default {
  id: 'liver',
  name: '肝',
  en: 'LIVER',
  detail: '右叶穹隆 + 左叶薄楔 · 镰状韧带（延续肝圆韧带）· 下缘切迹 · 肝门三门管断端（门静脉 / 肝动脉 / 胆管）· 肝后下腔静脉与伴行静脉 · 下缘胆囊底',
  anchors: [
    { id: 'right-lobe', name: '肝右叶', p: [-0.7, 0.35, 0.68] },
    { id: 'left-lobe', name: '肝左叶', p: [0.85, 0.4, 0.28] },
    { id: 'falciform-ligament', name: '镰状韧带', p: [-0.05, 0.3, 0.68] },
    { id: 'porta-hepatis', name: '肝门（门静脉）', p: [-0.1, -0.72, 0.3] },
    { id: 'gallbladder-fundus', name: '胆囊底', p: [-0.52, -0.72, 0.52] },
    { id: 'ivc', name: '下腔静脉', p: [0.11, 1.1, -0.1] },
    { id: 'hepatic-artery', name: '肝动脉', p: [0.05, -0.6, 0.39] },
    { id: 'bile-duct', name: '胆总管', p: [-0.19, -0.8, 0.41] },
  ],
  build() {
    const g = new THREE.Group();

    // ---- 肝实质 ----
    sdfMesh(g, liverSdf, [-1.42, -1.06, -0.74], [1.40, 1.08, 0.76], 0.038, COL.liver, {
      varAmp: 0.08, varFreq: 2.4, occAmt: [0.34, 0.24], occDepth: [0.16, 0.42], name: 'liver',
      fn: (c, x, y, z) => {
        // 上下渐变（上浅下深）
        const t = THREE.MathUtils.clamp((y + 0.85) / 1.9, 0, 1);
        c.lerp(new THREE.Color(COL.liverLight), 0.62 * t);
        // 左叶偏亮偏粉
        const wL = sstep(0.15, 0.55, x);
        c.lerp(new THREE.Color(COL.liverLeft), 0.45 * wL);
        // 下缘压暗
        const dEdge = y - borderY(x);
        c.multiplyScalar(1 - 0.07 * (1 - sstep(0.0, 0.22, dEdge)));
        // 细腻云斑
        const m = fbm(x * 2.2 + 1.7, y * 2.2 - 0.9, z * 2.2 + 0.6);
        c.multiplyScalar(0.93 + 0.14 * m);
      },
    });

    // ---- 镰状韧带主体（隆起带，贴肝前表面，下端外翻成扇） ----
    const ligPts = [[0.14, 0.98, -0.12], [0.08, 0.94, 0.06], [0.01, 0.82, 0.30], [-0.02, 0.56, 0.54],
      [-0.05, 0.28, 0.67], [-0.07, 0.0, 0.71], [-0.09, -0.24, 0.64], [-0.115, -0.40, 0.56], [-0.14, -0.52, 0.50]];
    const ligR = [0.046, 0.054, 0.060, 0.064, 0.062, 0.060, 0.056, 0.054, 0.072];
    addSweep(g, {
      pts: surfacePath(liverSdf, ligPts, 0.010, ligR), radii: ligR, color: COL.ligament, kind: 'tissue',
      radial: 14, segT: 60, varAmp: 0.05, name: 'falciform-ligament',
      occ: liverSdf, occAmt: [0.28, 0.18], occDepth: [0.08, 0.22],
      fn: (c, x, y, z) => {
        c.lerp(new THREE.Color('#fbf2df'), 0.5 * sstep(0.45, 0.95, y)); // 顶部略亮
        if (y < -0.40) c.multiplyScalar(0.96); // 下端略深
        // 细纤维纹
        c.multiplyScalar(0.95 + 0.08 * fbm(x * 2.0 + 0.4, y * 14.0, z * 2.0 + 1.2));
      },
    });
    // 顶端扇（翻向穹隆顶、朝下腔静脉方向展开）
    const fanPts = [[0.06, 0.95, 0.0], [0.17, 0.93, -0.06], [0.27, 0.87, -0.12]];
    const fanR = [0.052, 0.042, 0.026];
    addSweep(g, {
      pts: surfacePath(liverSdf, fanPts, 0.016, fanR), radii: fanR, color: COL.ligamentTop, kind: 'tissue',
      radial: 12, segT: 20, varAmp: 0.05, name: 'falciform-fan',
      occ: liverSdf, occAmt: [0.24, 0.16], occDepth: [0.07, 0.18],
    });
    // 肝圆韧带小突起（自下缘切迹向外下）
    const rlPts = [[-0.14, -0.50, 0.46], [-0.17, -0.60, 0.38], [-0.19, -0.68, 0.32]];
    const rlR = [0.050, 0.040, 0.030];
    addSweep(g, {
      pts: surfacePath(liverSdf, rlPts, 0.020, rlR), radii: rlR, color: COL.roundLig, kind: 'tissue',
      radial: 12, segT: 14, varAmp: 0.05, name: 'round-ligament',
    });

    // ---- 下腔静脉（肝后上方，顶部切口）+ 伴行小静脉 ----
    addSweep(g, {
      pts: [[0.11, 1.12, -0.18], [0.11, 0.96, -0.19], [0.10, 0.78, -0.20], [0.07, 0.55, -0.24], [0.04, 0.30, -0.28]],
      radii: [0.125, 0.125, 0.124, 0.122, 0.120], color: COL.ivc, kind: 'vessel', radial: 20, segT: 30,
      cutStart: true, capOpts: { rim: COL.rimPurple, lumen: COL.lumenPurple }, varAmp: 0.05, name: 'ivc',
      fn: (c, x, y) => { c.lerp(new THREE.Color('#9a9ee0'), 0.45 * sstep(0.70, 1.05, y)); },
    });
    addSweep(g, {
      pts: [[0.235, 1.04, -0.20], [0.23, 0.92, -0.21], [0.22, 0.78, -0.22]],
      radii: [0.075, 0.075, 0.076], color: COL.ivc2, kind: 'vessel', radial: 16, segT: 16,
      cutStart: true, capOpts: { rim: COL.rimPurple, lumen: COL.lumenPurple }, varAmp: 0.05, name: 'ivc-companion',
    });

    // ---- 肝门管道（起点埋入肝体，末端平整切口朝下） ----
    addSweep(g, { // 门静脉主干
      pts: [[-0.04, -0.30, 0.12], [-0.07, -0.50, 0.16], [-0.10, -0.72, 0.19], [-0.12, -0.92, 0.21]],
      radii: [0.120, 0.110, 0.100, 0.105], color: COL.portal, kind: 'vessel', radial: 20, segT: 28,
      cutEnd: true, capOpts: { rim: COL.rimPortal, lumen: COL.lumenPurple }, varAmp: 0.05, name: 'portal-vein',
      fn: (c, x, y) => { c.lerp(new THREE.Color('#9694da'), 0.45 * sstep(-0.30, -0.60, y)); },
    });
    addSweep(g, { // 门静脉右支（第二紫干）
      pts: [[0.20, -0.18, 0.02], [0.24, -0.38, 0.06], [0.25, -0.58, 0.10], [0.24, -0.72, 0.12]],
      radii: [0.110, 0.100, 0.095, 0.100], color: COL.portal2, kind: 'vessel', radial: 18, segT: 24,
      cutEnd: true, capOpts: { rim: COL.rimPortal, lumen: COL.lumenPurple }, varAmp: 0.05, name: 'portal-vein-right',
    });
    addSweep(g, { // 肝动脉
      pts: [[0.02, -0.18, 0.22], [0.05, -0.42, 0.30], [0.055, -0.60, 0.32], [0.05, -0.78, 0.33]],
      radii: [0.075, 0.068, 0.064, 0.068], color: COL.artery, kind: 'vessel', radial: 16, segT: 22,
      cutEnd: true, capOpts: { rim: COL.rimRed, lumen: COL.lumenRed }, varAmp: 0.05, name: 'hepatic-artery',
      fn: (c) => { c.lerp(new THREE.Color('#f2795f'), 0.25); },
    });
    addSweep(g, { // 胆管（胆囊颈 → 肝总管 / 胆总管断端）
      pts: [[-0.46, -0.64, 0.43], [-0.385, -0.59, 0.42], [-0.30, -0.555, 0.40], [-0.225, -0.565, 0.375], [-0.19, -0.68, 0.36], [-0.19, -0.80, 0.36]],
      radii: [0.046, 0.040, 0.040, 0.042, 0.044, 0.046], color: COL.bile, kind: 'vessel', radial: 14, segT: 28,
      cutEnd: true, capOpts: { rim: COL.rimGreen, lumen: COL.lumenGreen }, varAmp: 0.05, name: 'bile-duct',
      fn: (c, x) => { c.lerp(new THREE.Color('#7fcd95'), 0.5 * sstep(-0.30, -0.44, x)); },
    });

    // ---- 胆囊底（自肝下缘露出，连到胆管） ----
    sdfMesh(g, gbSdf, [-0.66, -0.86, 0.30], [-0.26, -0.44, 0.54], 0.016, COL.gb, {
      varAmp: 0.07, varFreq: 3.4, occAmt: [0.28, 0.18], occDepth: [0.06, 0.16], name: 'gallbladder-fundus',
      fn: (c, x, y) => {
        // 胆囊底心受光提亮
        const w = 1 - sstep(0.02, 0.18, Math.hypot(x + 0.52, y + 0.72));
        c.lerp(new THREE.Color(COL.gbLight), 0.60 * w);
      },
    });

    return g;
  },
};