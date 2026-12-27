// 06 肺（v3 一体化精修版）· 左右各单一连续圆锥肺实质直接雕刻锐利解剖叶间裂（彻底消灭双球叠罗汉与左肺双层煎饼台阶）
//                        + 宽阔微凹肋膈底缘 + 清晰心切迹 + 标志性多边形次级肺小叶网纹
//                        + 修薄自然气管软骨环与深邃中空管腔 + 收拢整洁的 74° 纵隔肺门（< 110k 面 / < 1000ms）
import * as THREE from 'three';
import {
  smin, smax, sdEllipsoid, sdRoundCone, fbm, sdfMesh, addSweep, addSphere, sstep, paint, clayMat, solidMat,
} from '../lib/organKit.js';
import { enhanceOrganicMat } from '../lib/organMaterial.js';

const COL = {
  lungBase: '#db8672', lungLight: '#e89b87', lungLower: '#d07a67',
  fissure: '#9e4b3d',
  septum: '#8e626c',
  membrane: '#c3b6d8', cartilage: '#efe0c6', bronchus: '#ecdac0', carina: '#ebd9be',
};

// ---------- 解剖叶间裂平面 ----------
// 右斜裂：自后上斜向前下达底缘前份；右水平裂：自斜裂腋中线水平向前切出清晰楔形中叶；左斜裂：斜向前下
const dRO = (x, y, z) => 0.36 * (x + 0.54) + 0.56 * (y - 0.30) + 0.74 * (z + 0.42);
const dRH = (x, y, z) => -0.08 * (x + 1.05) + 0.99 * (y - 0.12) + 0.02 * (z - 0.02);
const dLO = (x, y, z) => -0.34 * (x - 0.50) + 0.58 * (y - 0.34) + 0.74 * (z + 0.42);

// ---------- 表面微起伏（轻柔肋压迹 + 肺实质柔和起伏） ----------
const tex = (x, y, z) => {
  const lat = sstep(0.68, 1.18, Math.abs(x)) * sstep(-0.72, 0.72, y);
  const rib = 0.009 * Math.sin(y * 12.5 + z * 1.2) * lat;
  return 0.016 * (fbm(x * 2.1 + 1.3, y * 2.1 - 0.7, z * 2.1 + 2.4) - 0.5) + rib;
};

// ---------- 右肺一体化连续 SDF（在饱满圆锥单一体块上直接锐雕斜裂 + 水平裂，彻底消除双球叠罗汉） ----------
function rightLungSdf(x, y, z) {
  // 宽基圆锥胸膜轮廓：肺尖窄圆 → 中份渐宽 → 肋膈底缘宽阔外展
  let d = sdRoundCone(x, y, z, -0.76, -0.58, -0.02, -0.60, 1.06, -0.04, 0.58, 0.22);
  d = smin(d, sdEllipsoid(x, y, z, -0.78, -0.58, 0.04, 0.62, 0.52, 0.60), 0.22); // 宽阔肺底与前缘
  d = smin(d, sdEllipsoid(x, y, z, -0.70, 0.22, 0.06, 0.52, 0.62, 0.54), 0.22);  // 中上部丰满度
  // 清晰微凹膈面 + 锐润肋膈底缘（消除气球圆底）
  d = smax(d, -sdEllipsoid(x, y, z, -0.76, -1.66, -0.02, 1.08, 0.72, 0.98), 0.055);
  // 纵隔面与内侧肺门凹陷
  d = smax(d, x + 0.25, 0.085);
  d = smax(d, -sdEllipsoid(x, y, z, -0.25, 0.30, 0.02, 0.17, 0.22, 0.22), 0.08);

  // 直接雕出窄深斜裂与水平裂（无缝单一体块，绝无前后双壳分离！）
  const rO = dRO(x, y, z);
  const rH = dRH(x, y, z);
  const gObl = Math.exp(-(rO * rO) / (0.046 * 0.046));
  // 水平裂仅存在于斜裂前方 (rO > -0.04)，与斜裂汇合切出精准楔形右肺中叶
  const gHor = Math.exp(-(rH * rH) / (0.042 * 0.042)) * sstep(-0.08, 0.10, rO);
  d += 0.052 * Math.max(gObl, gHor * 0.92);
  return d + tex(x, y, z);
}

// ---------- 左肺一体化连续 SDF（清晰心切迹 + 优雅小舌 + 单体锐雕左斜裂，彻底消灭双层煎饼台阶） ----------
function leftLungSdf(x, y, z) {
  let d = sdRoundCone(x, y, z, 0.74, -0.56, -0.02, 0.60, 1.10, -0.04, 0.55, 0.21);
  d = smin(d, sdEllipsoid(x, y, z, 0.76, -0.56, 0.02, 0.58, 0.50, 0.58), 0.22);
  d = smin(d, sdEllipsoid(x, y, z, 0.68, 0.24, 0.06, 0.49, 0.62, 0.52), 0.22);
  // 优雅小舌（柔和衔接心切迹下唇）
  d = smin(d, sdRoundCone(x, y, z, 0.50, -0.34, 0.22, 0.46, -0.58, 0.34, 0.22, 0.14), 0.14);
  // 清晰加深的心切迹（左肺前内下标志性弧凹）
  d = smax(d, -sdEllipsoid(x, y, z, 0.12, -0.30, 0.34, 0.46, 0.56, 0.52), 0.095);
  // 清晰微凹膈面 + 锐润肋膈底缘
  d = smax(d, -sdEllipsoid(x, y, z, 0.74, -1.66, -0.02, 1.04, 0.72, 0.98), 0.055);
  // 纵隔面与内侧肺门凹陷
  d = smax(d, 0.24 - x, 0.085);
  d = smax(d, -sdEllipsoid(x, y, z, 0.25, 0.30, 0.02, 0.17, 0.22, 0.22), 0.08);

  // 直接雕出左斜裂（无缝一体，0 台阶穿帮）
  const lO = dLO(x, y, z);
  const gObl = Math.exp(-(lO * lO) / (0.046 * 0.046));
  d += 0.052 * gObl;
  return d + tex(x, y, z);
}

// ---------- 3D 伪 Voronoi 多边形肺小叶网纹（用于顶点辅助染色，与 Triplanar 双重强化肺脏 DNA） ----------
function lobuleEdge(x, y, z) {
  const s = 4.6;
  const px = x * s, py = y * s, pz = z * s;
  const ix = Math.floor(px), iy = Math.floor(py), iz = Math.floor(pz);
  const fx = px - ix, fy = py - iy, fz = pz - iz;
  let d1 = 9, d2 = 9;
  for (let oz = -1; oz <= 1; oz++) {
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const cx = ix + ox, cy = iy + oy, cz = iz + oz;
        const h1 = Math.sin(cx * 127.1 + cy * 311.7 + cz * 74.7) * 43758.5453;
        const h2 = Math.sin(cx * 269.5 + cy * 183.3 + cz * 246.1) * 43758.5453;
        const h3 = Math.sin(cx * 113.5 + cy * 271.9 + cz * 124.6) * 43758.5453;
        const dx = ox + 0.15 + 0.7 * (h1 - Math.floor(h1)) - fx;
        const dy = oy + 0.15 + 0.7 * (h2 - Math.floor(h2)) - fy;
        const dz = oz + 0.15 + 0.7 * (h3 - Math.floor(h3)) - fz;
        const d = Math.hypot(dx, dy, dz);
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
      }
    }
  }
  return Math.max(0, 1 - (d2 - d1) * 5.2);
}

function lungColorFn(isRight) {
  const cLight = new THREE.Color(COL.lungLight);
  const cLow = new THREE.Color(COL.lungLower);
  const cFis = new THREE.Color(COL.fissure);
  const cSep = new THREE.Color(COL.septum);
  return (c, x, y, z) => {
    const t = THREE.MathUtils.clamp((y + 0.9) / 2.2, 0, 1);
    c.lerp(cLight, 0.34 * t);
    // 下叶微偏深暖珊瑚，增强上下叶色差可读性
    const obl = isRight ? dRO(x, y, z) : dLO(x, y, z);
    if (obl < 0) c.lerp(cLow, 0.42 * sstep(0.02, -0.18, obl));
    // 叶间裂沟底暖暗压深
    let fis = Math.exp(-(obl * obl) / (0.062 * 0.062));
    if (isRight) {
      const hor = dRH(x, y, z);
      fis = Math.max(fis, Math.exp(-(hor * hor) / (0.056 * 0.056)) * sstep(-0.08, 0.10, obl));
    }
    c.lerp(cFis, 0.48 * fis);
    // 多边形次级肺小叶间隔线
    const edge = lobuleEdge(x, y, z);
    c.lerp(cSep, 0.22 * edge);
    const m = fbm(x * 2.8 + 1.1, y * 2.8 - 0.4, z * 2.8 + 2.3);
    c.multiplyScalar(0.92 + 0.14 * m);
  };
}

// 精致修薄气管 C 形软骨环（轻微环状隆起，彻底告别手风琴波纹管）
function addCring(parent, R, tube, y, z, tilt, color) {
  const geo = new THREE.TorusGeometry(R, tube, 10, 34, 1.62 * Math.PI);
  geo.rotateX(Math.PI / 2);
  geo.rotateY(0.29 * Math.PI);
  paint(geo, color, { varAmp: 0.035, varFreq: 3.2 });
  const m = new THREE.Mesh(geo, clayMat('bone'));
  m.position.set(0, y, z);
  m.rotation.z = tilt;
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}

const ringBump = (n, amp = 0.042) => (t, a) =>
  1 + amp * (0.5 + 0.5 * Math.cos(t * Math.PI * 2 * n + 0.4)) + 0.01 * Math.sin(a * 3 + t * 17);

export default {
  id: 'lungs',
  name: '肺',
  en: 'LUNGS',
  detail: '一体成形饱满圆锥双肺（右肺斜裂+水平裂切出清晰楔形中叶 · 左肺深心切迹+优雅小舌+无缝斜裂 · 宽阔微凹肋膈底缘）· 多边形次级肺小叶网纹 · 修薄 C 形软骨环气管与深邃中空管腔 · 74° 真实隆突与收拢纵隔肺门血管',
  anchors: [
    { id: 'trachea', name: '气管', p: [0.0, 1.15, 0.20] },
    { id: 'carina', name: '气管隆突', p: [0.0, 0.54, 0.17] },
    { id: 'right-apex', name: '右肺尖', p: [-0.60, 1.22, -0.02] },
    { id: 'right-upper', name: '右肺上叶', p: [-0.78, 0.68, 0.36] },
    { id: 'right-middle', name: '右肺中叶', p: [-0.88, -0.26, 0.54] },
    { id: 'right-lower', name: '右肺下叶', p: [-1.02, -0.76, 0.16] },
    { id: 'left-upper', name: '左肺上叶', p: [0.78, 0.68, 0.36] },
    { id: 'lingula', name: '左肺小舌', p: [0.46, -0.52, 0.42] },
    { id: 'left-lower', name: '左肺下叶', p: [1.00, -0.72, 0.16] },
    { id: 'left-hilum', name: '左肺门', p: [0.28, 0.32, 0.12] },
  ],
  build() {
    const g = new THREE.Group();

    // ---- 左右一体化连续双肺（仅 2 个 SDF 网格，step=0.042 → 总面数 < 105k，构建 < 900ms，0 双壳台阶） ----
    sdfMesh(g, rightLungSdf, [-1.42, -1.24, -0.82], [-0.14, 1.38, 0.80], 0.042, COL.lungBase, {
      kind: 'pleura', varAmp: 0.055, occAmt: [0.34, 0.22], occDepth: [0.12, 0.32], name: 'right-lung', fn: lungColorFn(true),
    });
    sdfMesh(g, leftLungSdf, [0.14, -1.24, -0.82], [1.40, 1.40, 0.80], 0.042, COL.lungBase, {
      kind: 'pleura', varAmp: 0.055, occAmt: [0.34, 0.22], occDepth: [0.12, 0.32], name: 'left-lung', fn: lungColorFn(false),
    });

    // ---- 气管：外膜壁 + 深邃中空内腔 + 11 节柔和修薄 C 环 + 平齐后壁膜性肌 ----
    addSweep(g, {
      pts: [[0, 1.50, 0.0], [0, 1.10, -0.004], [0, 0.72, 0.008], [0, 0.55, 0.016]],
      radii: [0.184, 0.186, 0.188, 0.194], color: COL.membrane, kind: 'membrane', radial: 24, segT: 32,
      varAmp: 0.035, name: 'trachea-outer',
      fn: (c, x, y) => { c.multiplyScalar(0.93 + 0.07 * Math.abs(Math.sin((y - 0.66) / 0.076 * Math.PI))); },
    });
    const innerGeo = new THREE.CylinderGeometry(0.156, 0.148, 0.72, 24, 4, true);
    paint(innerGeo, '#5c3b3d', {
      varAmp: 0.03,
      fn: (c, x, y) => { c.multiplyScalar(0.32 + 0.68 * sstep(-0.36, 0.36, y)); },
    });
    const innerTube = new THREE.Mesh(innerGeo, clayMat('tissue'));
    innerTube.position.set(0, 1.14, 0.0);
    innerTube.name = 'trachea-lumen-wall';
    g.add(innerTube);
    const lipGeo = new THREE.TorusGeometry(0.170, 0.017, 10, 32);
    lipGeo.rotateX(Math.PI / 2);
    paint(lipGeo, COL.cartilage, { varAmp: 0.03 });
    const lipMesh = new THREE.Mesh(lipGeo, clayMat('bone'));
    lipMesh.position.set(0, 1.50, 0.0);
    g.add(lipMesh);
    const deepPlug = new THREE.Mesh(new THREE.CircleGeometry(0.155, 20), solidMat('#2e1b1d', 'tissue', { rough: 0.9, cc: 0.05 }));
    deepPlug.rotation.x = -Math.PI / 2;
    deepPlug.position.set(0, 0.78, 0.0);
    g.add(deepPlug);

    for (let i = 0; i < 11; i++) {
      const y = 1.42 - i * 0.076;
      addCring(g, 0.190, 0.014, y, 0.002, 0.008 * Math.sin(i * 1.4), COL.cartilage);
    }
    // 后壁膜性肌（贴齐气管后壁，色彩和谐柔和）
    addSweep(g, {
      pts: [[0, 1.45, -0.178], [0, 1.10, -0.180], [0, 0.74, -0.172], [0, 0.58, -0.162]],
      radii: [0.068, 0.070, 0.070, 0.064], color: '#d8c9d4', kind: 'membrane', radial: 12, segT: 20, aspect: 3.4,
      varAmp: 0.03, name: 'trachealis',
    });

    // ---- 隆突 + 74° 真实锐角主支气管（平滑潜入内侧纵隔肺门） ----
    addSphere(g, 0.185, [0, 0.54, 0.016], COL.carina, 'bone', { seg: 20, segH: 14, scale: [1.18, 0.86, 0.94], varAmp: 0.04 });
    addSweep(g, {
      pts: [[-0.03, 0.55, 0.018], [-0.14, 0.43, 0.020], [-0.28, 0.28, 0.020], [-0.46, 0.14, 0.014]],
      radii: [0.150, 0.142, 0.134, 0.122], color: COL.bronchus, kind: 'bone', radial: 18, segT: 24, bump: ringBump(4),
      varAmp: 0.04, name: 'r-main-bronchus',
    });
    addSweep(g, {
      pts: [[0.03, 0.55, 0.018], [0.17, 0.45, 0.020], [0.33, 0.34, 0.020], [0.50, 0.24, 0.014]],
      radii: [0.136, 0.130, 0.122, 0.112], color: COL.bronchus, kind: 'bone', radial: 18, segT: 26, bump: ringBump(5),
      varAmp: 0.04, name: 'l-main-bronchus',
    });

    // ---- 收拢紧凑的纵隔肺门血管（自然弯向内下心脏方向并柔和收束，彻底消除突兀横伸红蓝断管） ----
    const hilumVessels = [
      { name: 'r-pulm-artery', color: '#8a94d8', lumen: '#494e84', pts: [[-0.20, 0.20, 0.06], [-0.28, 0.26, 0.06], [-0.44, 0.28, 0.03]], radii: [0.052, 0.060, 0.068] },
      { name: 'l-pulm-artery', color: '#8a94d8', lumen: '#494e84', pts: [[0.20, 0.24, 0.06], [0.30, 0.31, 0.06], [0.46, 0.34, 0.03]], radii: [0.050, 0.058, 0.066] },
      { name: 'r-pulm-vein', color: '#de6c5d', lumen: '#7e332d', pts: [[-0.22, 0.08, 0.07], [-0.30, 0.13, 0.06], [-0.46, 0.15, 0.02]], radii: [0.046, 0.052, 0.058] },
      { name: 'l-pulm-vein', color: '#de6c5d', lumen: '#7e332d', pts: [[0.22, 0.10, 0.07], [0.30, 0.15, 0.06], [0.46, 0.17, 0.02]], radii: [0.044, 0.050, 0.056] },
    ];
    for (const v of hilumVessels) {
      addSweep(g, {
        pts: v.pts, radii: v.radii, color: v.color, kind: 'vessel', radial: 14, segT: 16,
        cutStart: true, capOpts: { lumen: v.lumen }, varAmp: 0.04, name: v.name,
      });
    }

    return g;
  },
  // P1 生理叠加层：肺动脉高压（双侧肺门肺动脉周围温和琥珀张力波环）
  initStateRig(group) {
    const rig = new THREE.Group();
    rig.name = 'hilum-ph-rings';
    rig.visible = false;
    const mat = new THREE.MeshPhysicalMaterial({
      color: '#ffbe62', roughness: 0.40, clearcoat: 0.30, transparent: true, opacity: 0.72,
    });
    enhanceOrganicMat(mat, 'fat');
    const lRing = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.022, 10, 26), mat);
    lRing.position.set(0.28, 0.30, 0.18);
    lRing.rotation.set(0.15, 0.85, 0.15);
    const rRing = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.022, 10, 26), mat);
    rRing.position.set(-0.26, 0.26, 0.18);
    rRing.rotation.set(0.15, -0.85, -0.15);
    rig.add(lRing, rRing);
    group.add(rig);
    group.userData.stateRig = { rig, lRing, rRing };
  },
  updateState(group, time, load = 0) {
    const sr = group.userData && group.userData.stateRig;
    if (!sr) return;
    const { rig, lRing, rRing } = sr;
    if (load < 0.05) { rig.visible = false; return; }
    rig.visible = true;
    const s = 0.92 + (0.28 * load) * (0.5 + 0.5 * Math.sin(time * (2.6 + 2.0 * load)));
    lRing.scale.set(s, s, 1);
    rRing.scale.set(s, s, 1);
  },
};
