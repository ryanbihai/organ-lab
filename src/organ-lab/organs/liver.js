// 09 肝（v2 精修版）· 右叶宽厚穹隆 + 左叶流畅薄楔 + 锐润解剖下缘（胆囊切迹 + 圆韧带切迹）
//                   + 超薄双层腹膜镰状韧带与顶面双侧冠状韧带扇（彻底告别粗圆管橡胶绳）
//                   + 真实脏面/背面解剖（H 形脏面沟、肝门凹陷、尾状叶、方叶、连续腔静脉沟贯穿下腔静脉）
//                   + 胆囊窝深嵌胆囊与贴合胆囊管 + 斜向自然汇入的肝门三联管
import * as THREE from 'three';
import {
  smin, smax, sdEllipsoid, sdRoundCone, sdSphere, fbm, sdfMesh, addSweep, sstep,
} from '../lib/organKit.js';
import { enhanceOrganicMat } from '../lib/organMaterial.js';

const COL = {
  liver: '#b85442', liverLight: '#cf6d58', liverLeft: '#c6614e', liverDeep: '#9e4336',
  ligament: '#f5e8ce', ligamentTop: '#f8eed9', roundLig: '#efdfc0',
  gb: '#70be86', gbLight: '#89d09c',
  portal: '#7f7ec8', ivc: '#868ad2',
  artery: '#e86452', bile: '#67b57d',
  rimPurple: '#bab6e8', rimPortal: '#b2aee4', lumenPurple: '#454078',
  rimRed: '#f5a292', lumenRed: '#70302b',
  rimGreen: '#b8e2c2', lumenGreen: '#3b704c',
};

// ---------- 下缘（前缘）曲线：流畅弧线 + 胆囊切迹与圆韧带微切迹 ----------
function borderY(x) {
  let y;
  if (x < 0) y = -0.44 + 0.05 * x - 0.42 * x * x;
  else if (x < 0.24) y = -0.44 + 0.34 * x;
  else y = 0.66 * x - 0.516;
  // 胆囊切迹（x ≈ -0.48）与圆韧带切迹（x ≈ -0.14）
  y += 0.045 * Math.exp(-((x + 0.48) * (x + 0.48)) / (0.09 * 0.09));
  y += 0.032 * Math.exp(-((x + 0.14) * (x + 0.14)) / (0.055 * 0.055));
  return y;
}

// ---------- 肝实质 SDF（含膈面穹隆、锐润下缘、镰状浅裂 + 真实背面 H 沟/尾状叶/方叶/腔静脉沟） ----------
function liverSdf(x, y, z) {
  // 右叶饱满膈面穹隆
  let d = sdEllipsoid(x, y, z, -0.46, 0.20, -0.02, 0.90, 0.80, 0.68);
  d = smin(d, sdEllipsoid(x, y, z, -0.58, -0.22, -0.02, 0.72, 0.74, 0.58), 0.20);
  d = smin(d, sdEllipsoid(x, y, z, -0.08, 0.06, -0.02, 0.48, 0.60, 0.54), 0.22);
  // 左叶平滑流线薄楔（末端自然圆润收束，消除卡通尖嘴感）
  let L = sdRoundCone(x, y, z, 0.16, 0.22, -0.03, 0.74, 0.34, -0.05, 0.45, 0.28);
  L = smin(L, sdRoundCone(x, y, z, 0.70, 0.33, -0.05, 1.18, 0.40, -0.04, 0.28, 0.115), 0.22);
  d = smin(d, L, 0.22);

  // 背面清晰可见的解剖脏面叶块：尾状叶（后上腔静脉左侧）、方叶（前下胆囊与圆韧带之间）
  d = smin(d, sdEllipsoid(x, y, z, -0.04, 0.26, -0.44, 0.18, 0.28, 0.18), 0.09); // 饱满尾状叶
  d = smin(d, sdEllipsoid(x, y, z, -0.26, -0.34, -0.32, 0.19, 0.20, 0.18), 0.09); // 饱满方叶

  // 更锐润的前下缘与斜向脏面（消除充气圆枕感）
  const wR = 1 - sstep(-0.35, 0.35, x);
  const yEdge = borderY(x) + 0.25 * (0.48 - z) * wR;
  d = smax(d, (yEdge - y) * 0.97, 0.036);

  // 镰状韧带浅裂
  const ligX = -0.075 + 0.095 * (y + 0.15);
  const dxLig = x - ligX;
  const ligGroove = Math.exp(-(dxLig * dxLig) / (0.048 * 0.048)) * sstep(-0.08, 0.28, z) * sstep(-0.62, -0.34, y);
  d += 0.024 * ligGroove;

  // 背面 H 形脏面解剖沟与压迹：
  //  1) 横行肝门深凹槽（Porta hepatis，让门管三联自然斜入）
  d = smax(d, -sdEllipsoid(x, y, z, -0.10, -0.16, -0.44, 0.36, 0.17, 0.26), 0.055);
  //  2) 深度包覆下腔静脉 45% 的腔静脉沟（Vena caval sulcus）
  d = smax(d, -sdRoundCone(x, y, z, 0.14, 0.90, -0.34, 0.10, -0.40, -0.42, 0.160, 0.150), 0.045);
  //  3) 静脉韧带裂（分隔尾状叶与左叶背面的清晰纵沟）
  const dxVen = x + 0.24;
  const venSulcus = Math.exp(-(dxVen * dxVen) / (0.048 * 0.048)) * sstep(-0.05, -0.32, z) * sstep(-0.35, 0.02, y) * sstep(0.72, 0.32, y);
  d += 0.044 * venSulcus;
  //  4) 右叶脏面肾压迹与结肠压迹（打破背面大片平滑平面）
  d = smax(d, -sdEllipsoid(x, y, z, -0.68, -0.08, -0.62, 0.34, 0.36, 0.22), 0.09);
  d = smax(d, -sdEllipsoid(x, y, z, -0.78, -0.46, -0.46, 0.26, 0.22, 0.20), 0.09);
  //  5) 胆囊窝
  d = smax(d, -sdEllipsoid(x, y, z, -0.46, -0.58, 0.26, 0.135, 0.145, 0.22), 0.045);

  d += 0.011 * (fbm(x * 2.1 + 1.0, y * 2.1 + 2.0, z * 2.1 - 1.0) - 0.5);
  return d;
}

// ---------- 胆囊 SDF（深嵌于胆囊窝内，底部自肝下缘自然微露） ----------
function gbSdf(x, y, z) {
  let d = sdEllipsoid(x, y, z, -0.47, -0.63, 0.34, 0.105, 0.112, 0.105);
  d = smin(d, sdRoundCone(x, y, z, -0.45, -0.59, 0.30, -0.30, -0.42, 0.10, 0.095, 0.046), 0.065);
  d += 0.006 * (fbm(x * 6.0 + 1.0, y * 6.0 - 2.0, z * 6.0) - 0.5);
  return d;
}

export default {
  id: 'liver',
  name: '肝',
  en: 'LIVER',
  detail: '右叶宽厚穹隆 + 左叶薄楔与锐润下缘 · 超薄双层腹膜镰状韧带与顶面双侧冠状韧带扇 · 背面 H 形脏面沟（肝门 / 尾状叶 / 方叶 / 连续腔静脉沟）· 深嵌胆囊窝的胆囊与斜向肝门三联管',
  anchors: [
    { id: 'right-lobe', name: '肝右叶', p: [-0.7, 0.35, 0.66] },
    { id: 'left-lobe', name: '肝左叶', p: [0.82, 0.40, 0.26] },
    { id: 'falciform-ligament', name: '镰状韧带', p: [-0.05, 0.28, 0.68] },
    { id: 'porta-hepatis', name: '肝门（门静脉）', p: [-0.08, -0.58, 0.02] },
    { id: 'gallbladder-fundus', name: '胆囊底', p: [-0.47, -0.65, 0.44] },
    { id: 'ivc', name: '下腔静脉', p: [0.14, 0.98, -0.34] },
    { id: 'hepatic-artery', name: '肝动脉', p: [0.04, -0.52, 0.12] },
    { id: 'bile-duct', name: '胆总管', p: [-0.18, -0.58, 0.14] },
  ],
  build() {
    const g = new THREE.Group();

    // ---- 肝实质 ----
    sdfMesh(g, liverSdf, [-1.42, -1.04, -0.74], [1.38, 1.06, 0.74], 0.036, COL.liver, {
      kind: 'parenchyma', varAmp: 0.085, varFreq: 2.6, occAmt: [0.34, 0.24], occDepth: [0.15, 0.38], name: 'liver',
      fn: (c, x, y, z) => {
        const t = THREE.MathUtils.clamp((y + 0.85) / 1.9, 0, 1);
        c.lerp(new THREE.Color(COL.liverLight), 0.52 * t);
        const wL = sstep(0.15, 0.55, x);
        c.lerp(new THREE.Color(COL.liverLeft), 0.38 * wL);
        // 背面肝门与腔静脉沟柔和深红层次
        const wBack = sstep(0.05, -0.35, z);
        c.lerp(new THREE.Color(COL.liverDeep), 0.24 * wBack);
        const dEdge = y - borderY(x);
        c.multiplyScalar(1 - 0.06 * (1 - sstep(0.0, 0.20, dEdge)));
        // 肝小叶微斑驳（增强视觉肌理）
        const m = fbm(x * 2.6 + 1.7, y * 2.6 - 0.9, z * 2.6 + 0.6);
        const m2 = fbm(x * 6.5 - 1.1, y * 6.5 + 2.3, z * 6.5 - 0.8);
        c.multiplyScalar(0.92 + 0.14 * m + 0.06 * (m2 - 0.5));
      },
    });

    // ---- 超薄双层腹膜镰状韧带 + 顶点连续 Y 形冠状韧带扇（零断裂空隙） ----
    const APEX = [0.05, 0.93, 0.04];
    const ligPts = [APEX, [0.01, 0.80, 0.30], [-0.03, 0.54, 0.52],
      [-0.055, 0.26, 0.64], [-0.075, -0.02, 0.68], [-0.095, -0.26, 0.61], [-0.12, -0.44, 0.52], [-0.14, -0.54, 0.44]];
    const ligR = [0.028, 0.029, 0.029, 0.028, 0.028, 0.027, 0.029, 0.031];
    const memBump = (t, a) => 1 + 0.05 * Math.sin(t * 24 + a * 2);
    addSweep(g, {
      pts: ligPts, radii: ligR, color: COL.ligament, kind: 'membrane',
      radial: 16, segT: 64, aspect: 4.6, bump: memBump,
      sdf: liverSdf, projectDense: true, alignSdf: true,
      push: 0.000, buryStart: 0.0, buryEnd: 0.022, taperStart: 0.0, taperEnd: 0.14,
      varAmp: 0.04, thinness: 0.92, name: 'falciform-ligament',
      occ: liverSdf, occAmt: [0.22, 0.14], occDepth: [0.06, 0.16],
      fn: (c, x, y, z) => {
        c.lerp(new THREE.Color('#fbf4e6'), 0.45 * sstep(0.40, 0.95, y));
        c.multiplyScalar(0.96 + 0.06 * fbm(x * 2.0 + 0.4, y * 14.0, z * 2.0 + 1.2));
      },
    });
    // 顶面双侧冠状韧带前层（从精确同一 APEX 顶点连续分叉，0 断裂）
    addSweep(g, {
      pts: [APEX, [-0.12, 0.95, -0.08], [-0.34, 0.93, -0.18], [-0.56, 0.85, -0.26]],
      radii: [0.028, 0.025, 0.018, 0.008], color: COL.ligamentTop, kind: 'membrane',
      radial: 14, segT: 28, aspect: 4.8,
      sdf: liverSdf, projectDense: true, alignSdf: true,
      push: 0.000, buryStart: 0.0, buryEnd: 0.028, taperStart: 0.0, taperEnd: 0.48,
      varAmp: 0.04, thinness: 0.92, name: 'coronary-ligament-r',
      occ: liverSdf, occAmt: [0.20, 0.12], occDepth: [0.06, 0.15],
    });
    addSweep(g, {
      pts: [APEX, [0.18, 0.89, -0.06], [0.34, 0.82, -0.14], [0.48, 0.74, -0.19]],
      radii: [0.026, 0.022, 0.016, 0.008], color: COL.ligamentTop, kind: 'membrane',
      radial: 14, segT: 24, aspect: 4.8,
      sdf: liverSdf, projectDense: true, alignSdf: true,
      push: 0.000, buryStart: 0.0, buryEnd: 0.028, taperStart: 0.0, taperEnd: 0.48,
      varAmp: 0.04, thinness: 0.92, name: 'coronary-ligament-l',
      occ: liverSdf, occAmt: [0.20, 0.12], occDepth: [0.06, 0.15],
    });
    // 肝圆韧带（在圆韧带切迹处渐细向后下切入肝裂）
    addSweep(g, {
      pts: [[-0.14, -0.52, 0.44], [-0.15, -0.55, 0.28], [-0.14, -0.44, 0.08]],
      radii: [0.022, 0.019, 0.014], color: COL.roundLig, kind: 'membrane',
      radial: 12, segT: 18, aspect: 1.8,
      sdf: liverSdf, projectDense: true, alignSdf: true,
      push: 0.002, buryStart: 0.015, buryEnd: 0.028, taperEnd: 0.35,
      varAmp: 0.04, thinness: 0.85, name: 'round-ligament',
    });

    // ---- 连续深嵌于背面腔静脉沟的下腔静脉（被肝实质包覆 ~45%，上下微斜自然过渡） ----
    addSweep(g, {
      pts: [
        [0.14, 1.00, -0.31], [0.14, 0.76, -0.35], [0.13, 0.38, -0.39],
        [0.11, 0.00, -0.41], [0.10, -0.36, -0.39], [0.14, -0.68, -0.34],
      ],
      radii: [0.114, 0.120, 0.124, 0.122, 0.118, 0.110], color: COL.ivc, kind: 'vessel', radial: 20, segT: 42,
      cutStart: true, cutEnd: true, capOpts: { rim: COL.rimPurple, lumen: COL.lumenPurple }, varAmp: 0.05, name: 'ivc',
      fn: (c, x, y) => { c.lerp(new THREE.Color('#979be0'), 0.42 * sstep(0.55, 1.00, y)); },
    });

    // ---- 肝门三联管（以真实解剖 ~28° 斜角向内下方十二指肠方向自然收束汇出，告别垂直四管排气管） ----
    addSweep(g, { // 门静脉主干
      pts: [[-0.10, -0.14, -0.26], [-0.04, -0.32, -0.20], [0.06, -0.54, -0.12], [0.18, -0.74, -0.02]],
      radii: [0.135, 0.108, 0.096, 0.092], color: COL.portal, kind: 'vessel', radial: 20, segT: 28,
      cutEnd: true, capOpts: { rim: COL.rimPortal, lumen: COL.lumenPurple }, varAmp: 0.05, name: 'portal-vein',
      fn: (c, x, y) => { c.lerp(new THREE.Color('#9290d8'), 0.42 * sstep(-0.22, -0.58, y)); },
    });
    addSweep(g, { // 肝固有动脉（斜行伴行于门静脉前内侧）
      pts: [[-0.04, -0.16, -0.14], [0.06, -0.34, -0.06], [0.16, -0.52, 0.03], [0.27, -0.70, 0.12]],
      radii: [0.074, 0.060, 0.055, 0.054], color: COL.artery, kind: 'vessel', radial: 16, segT: 24,
      cutEnd: true, capOpts: { rim: COL.rimRed, lumen: COL.lumenRed }, varAmp: 0.05, name: 'hepatic-artery',
      fn: (c) => { c.lerp(new THREE.Color('#f0785e'), 0.25); },
    });
    addSweep(g, { // 胆囊管 → 胆总管（沿门静脉前外侧斜向下行）
      pts: [[-0.38, -0.50, 0.20], [-0.28, -0.41, 0.06], [-0.16, -0.38, -0.04], [-0.08, -0.52, 0.02], [0.02, -0.72, 0.10]],
      radii: [0.048, 0.038, 0.038, 0.041, 0.042], color: COL.bile, kind: 'vessel', radial: 14, segT: 30,
      cutEnd: true, capOpts: { rim: COL.rimGreen, lumen: COL.lumenGreen }, varAmp: 0.05, name: 'bile-duct',
      fn: (c, x) => { c.lerp(new THREE.Color('#7cc892'), 0.48 * sstep(-0.24, -0.40, x)); },
    });

    // ---- 胆囊（40% 深嵌于胆囊窝内） ----
    sdfMesh(g, gbSdf, [-0.62, -0.80, 0.00], [-0.22, -0.32, 0.48], 0.018, COL.gb, {
      kind: 'parenchyma', varAmp: 0.07, varFreq: 3.4, occAmt: [0.28, 0.18], occDepth: [0.06, 0.16], name: 'gallbladder-fundus',
      fn: (c, x, y) => {
        const w = 1 - sstep(0.02, 0.18, Math.hypot(x + 0.47, y + 0.63));
        c.lerp(new THREE.Color(COL.gbLight), 0.55 * w);
      },
    });

    return g;
  },
  // P1 生理叠加层：脂肪肝（温和琥珀金脂滴在包膜表层渐进浮现 + 肝实质微肿大）
  initStateRig(group) {
    const rig = new THREE.Group();
    rig.name = 'steatosis-overlay';
    rig.visible = false;
    const count = 52;
    const geo = new THREE.SphereGeometry(0.055, 12, 10);
    const mat = new THREE.MeshPhysicalMaterial({
      color: '#f2c35e', roughness: 0.48, clearcoat: 0.30, transparent: true, opacity: 0.86,
    });
    enhanceOrganicMat(mat, 'fat');
    const droplets = new THREE.InstancedMesh(geo, mat, count);
    droplets.name = 'hepatic-lipid-droplets';
    const specs = [];
    // 贴合肝右叶与左叶膈面/前面（互质伪随机散点，避免对角珠串排布）
    const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
    for (let i = 0; i < count; i++) {
      const f1 = hash(i + 1.3);
      const f2 = hash(i * 3.7 + 17.9);
      const f3 = hash(i * 7.1 + 43.2);
      const onRight = i < 36;
      const cx = onRight ? (-1.04 + f1 * 0.90) : (0.14 + f1 * 0.72);
      const cy = onRight ? (-0.28 + f2 * 0.92) : (-0.08 + f2 * 0.56);
      const cz = 0.0;
      let z = null;
      for (let k = 0; k < 32; k++) {
        const tz = 0.80 - k * 0.025;
        if (liverSdf(cx, cy, tz) < 0.008) { z = tz + 0.010; break; }
      }
      if (z === null) continue; // 严格跳过未落在肝实质表面的坐标，消除左叶下缘悬浮脂滴
      specs.push({ x: cx, y: cy, z, r: 0.48 + 0.82 * f3, phase: hash(i + 91.7) });
    }
    rig.add(droplets);
    group.add(rig);
    const dummy = new THREE.Object3D();
    group.userData.stateRig = { rig, droplets, specs, dummy };
  },
  updateState(group, time, load = 0) {
    const sr = group.userData && group.userData.stateRig;
    if (!sr) return;
    const { rig, droplets, specs, dummy } = sr;
    if (load < 0.05) { rig.visible = false; return; }
    rig.visible = true;
    const active = Math.round(specs.length * load);
    for (let i = 0; i < specs.length; i++) {
      const sp = specs[i];
      if (i >= active) dummy.scale.set(0, 0, 0);
      else {
        const gScale = sp.r * (0.45 + 0.72 * load) * (0.94 + 0.06 * Math.sin(time * 2.0 + sp.phase * 6.28));
        dummy.position.set(sp.x, sp.y, sp.z);
        dummy.scale.set(gScale, gScale * 0.88, gScale * 0.42);
      }
      dummy.updateMatrix();
      droplets.setMatrixAt(i, dummy.matrix);
    }
    droplets.instanceMatrix.needsUpdate = true;
  },
};
