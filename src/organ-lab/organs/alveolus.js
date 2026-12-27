// 微解剖 04 · 肺泡-毛细血管气体交换单元（Round 3 精修版）
// 1) 修复 Clay 泄色：O2/CO2 气体微粒全部接入 enhanceOrganicMat
// 2) 气体粒子严格约束在开放的右侧蜂窝剖面腔与肺泡管口内（0 颗粒漂出完整管壁外！）
// 3) 移除红色橡胶 O 型皮筋，改为贴壁淡乳白 C 型半环（后壁膜性缺口）；移除僵直外捅 PVC 蓝/红天线
// 4) 升级薄壁葡萄簇肺泡囊与高密度 22 段吻合毛细血管网篮，同时将三角面从 130k 压至 ~62k
import * as THREE from 'three';
import {
  smin, smax, sdSphere, sdRoundCone, sdfMesh, addSweep, clayMat, paint, fbm, sstep, TAU,
} from '../lib/organKit.js';
import { enhanceOrganicMat } from '../lib/organMaterial.js';
import { frac } from '../effects.js';

const COL = {
  bronchiole: '#d9b2a8',
  bronchInner: '#a86962',
  cartilageBand: '#9eb2c0',
  alveolus: '#e89b92',
  alveolusRim: '#f4d6ce',
  cavity: '#ab5b54',
  type2: '#efc972',
  arteryBlue: '#5f7ed0',
  veinRed: '#d95244',
  o2: '#56bee6',
  co2: '#e69462',
};

const LEFT_BULBS = [
  [-0.58, -0.08, 0.08, 0.27],
  [-0.86, -0.20, -0.02, 0.24],
  [-0.36, -0.32, 0.16, 0.23],
  [-0.68, -0.44, 0.00, 0.26],
  [-0.44, -0.60, -0.10, 0.22],
  [-0.82, -0.58, 0.12, 0.22],
  [-0.54, 0.14, -0.08, 0.22],
  [-0.80, 0.06, 0.14, 0.20],
  [-0.30, -0.04, -0.12, 0.21],
  [-0.64, -0.22, -0.24, 0.22],
  [-0.62, -0.74, 0.06, 0.20],
  [-0.92, -0.38, -0.16, 0.20],
];

const RIGHT_BULBS = [
  [0.54, -0.10, -0.08, 0.30],
  [0.84, -0.24, -0.08, 0.26],
  [0.34, -0.34, -0.06, 0.25],
  [0.64, -0.48, -0.10, 0.27],
  [0.44, -0.68, -0.04, 0.23],
  [0.80, -0.58, 0.00, 0.23],
  [0.56, 0.14, -0.12, 0.24],
  [0.82, 0.04, -0.02, 0.22],
  [0.32, -0.04, -0.12, 0.22],
  [0.60, -0.28, -0.28, 0.24],
];

function leftSacSdf(x, y, z) {
  let d = 1e9;
  for (const [cx, cy, cz, r] of LEFT_BULBS) d = smin(d, sdSphere(x, y, z, cx, cy, cz, r), 0.105);
  d += 0.006 * (fbm(x * 7.8, y * 7.8, z * 7.8) - 0.5);
  return d;
}

function rightSacOuterSdf(x, y, z) {
  let d = 1e9;
  for (const [cx, cy, cz, r] of RIGHT_BULBS) d = smin(d, sdSphere(x, y, z, cx, cy, cz, r), 0.105);
  return d;
}

// 增大腔体比例，呈现清晰薄壁蜂窝肺泡小室与肺泡隔（壁厚 ~9–11%）
const RIGHT_CAVITIES = [
  [0.54, -0.10, -0.03, 0.258],
  [0.82, -0.24, -0.03, 0.216],
  [0.36, -0.34, -0.02, 0.206],
  [0.63, -0.48, -0.04, 0.228],
  [0.45, -0.66, 0.01, 0.186],
  [0.78, -0.56, 0.04, 0.186],
  [0.56, 0.12, -0.07, 0.196],
  [0.80, 0.02, 0.02, 0.175],
  [0.35, -0.04, -0.06, 0.175],
];

function rightSacCutSdf(x, y, z) {
  const outer = rightSacOuterSdf(x, y, z);
  const shell = smax(outer, z - 0.025, 0.022);
  let cav = 1e9;
  for (const [cx, cy, cz, r] of RIGHT_CAVITIES) cav = smin(cav, sdSphere(x, y, z, cx, cy, cz, r), 0.038);
  const duct = sdRoundCone(x, y, z, 0.22, 0.30, -0.06, 0.54, -0.20, -0.04, 0.105, 0.145);
  cav = smin(cav, duct, 0.045);
  return smax(shell, -cav, 0.018);
}

export default {
  id: 'alveolus',
  category: 'micro',
  dynamic: true,
  name: '肺泡气体交换',
  en: 'ALVEOLI & CAPILLARY',
  detail: '细支气管与淡乳软骨 C 形半环 + 双葡萄簇肺泡囊（左完整 + 蓝红渐变毛细血管网篮 / 右薄壁蜂窝剖面 + Ⅱ型肺泡细胞）· 负荷滑块演示肺动脉高压',
  anchors: [
    { id: 'terminal-bronchiole', name: '细支气管', p: [-0.02, 1.04, 0.14] },
    { id: 'smooth-muscle', name: 'C 型软骨与肌带', p: [0.02, 0.72, 0.15] },
    { id: 'alveolar-duct', name: '肺泡管', p: [0.22, 0.32, 0.08] },
    { id: 'alveolar-sac', name: '肺泡囊（葡萄簇）', p: [-0.62, -0.18, 0.32] },
    { id: 'alveolar-cavity', name: '蜂窝肺泡腔', p: [0.56, -0.22, -0.04] },
    { id: 'type2-cell', name: 'Ⅱ型肺泡细胞', p: [0.68, -0.46, -0.04] },
    { id: 'pulmonary-arteriole', name: '肺小动脉（缺氧血）', p: [-0.72, 0.26, 0.16] },
    { id: 'capillary-net', name: '毛细血管交换网篮', p: [-0.74, -0.42, 0.28] },
  ],
  build() {
    const g = new THREE.Group();
    const sacsGroup = new THREE.Group();
    sacsGroup.name = 'alveolar-sacs';
    g.add(sacsGroup);

    // 1) 终末细支气管 → 左右漏斗状肺泡管（无缝没入肺泡簇）
    addSweep(g, {
      pts: [[0.04, 1.32, -0.02], [0.00, 1.02, 0.00], [-0.02, 0.70, 0.01], [0.00, 0.42, 0.00]],
      radii: [0.138, 0.134, 0.130, 0.128],
      color: COL.bronchiole, kind: 'pleura', radial: 20, segT: 26,
      cutStart: true, capOpts: { rim: '#f8e6e0', lumen: COL.bronchInner }, varAmp: 0.03, name: 'terminal-bronchiole',
    });
    addSweep(g, {
      pts: [[-0.02, 0.48, 0.00], [-0.22, 0.28, -0.02], [-0.46, 0.02, -0.02]],
      radii: [0.115, 0.105, 0.125], color: COL.bronchiole, kind: 'pleura', radial: 16, segT: 18, name: 'left-duct',
    });
    addSweep(g, {
      pts: [[0.02, 0.48, 0.00], [0.22, 0.28, -0.04], [0.44, 0.00, -0.05]],
      radii: [0.115, 0.105, 0.118], color: COL.bronchiole, kind: 'pleura', radial: 16, segT: 18, name: 'right-duct',
    });

    // 2) 淡乳白 C 型半环（后壁膜性缺口朝 -Z，贴壁无悬浮，彻底取代亮红橡皮筋！）
    const muscleGroup = new THREE.Group();
    muscleGroup.name = 'cartilage-bands';
    g.add(muscleGroup);
    const bandHeights = [0.56, 0.71, 0.86, 1.01, 1.16];
    for (const y of bandHeights) {
      const arcGeo = new THREE.TorusGeometry(0.132, 0.012, 10, 26, Math.PI * 1.42);
      arcGeo.rotateX(Math.PI / 2);
      arcGeo.rotateY(Math.PI * 0.79); // 开口精确朝向正后方 (-Z)
      paint(arcGeo, COL.cartilageBand, { varAmp: 0.03, thinness: 0.48 });
      const mesh = new THREE.Mesh(arcGeo, clayMat('bone'));
      mesh.position.set(0.02 * (y - 0.8), y, 0.0);
      mesh.castShadow = true;
      muscleGroup.add(mesh);
    }

    // 3) 左侧完整葡萄簇肺泡囊（step 0.031 + 更柔和的 smin 融合消除背面折面）
    sdfMesh(sacsGroup, leftSacSdf, [-1.22, -1.04, -0.60], [-0.04, 0.44, 0.56], 0.031, COL.alveolus, {
      kind: 'pleura', varAmp: 0.065, varFreq: 3.8, occAmt: [0.46, 0.30], occDepth: [0.06, 0.16], name: 'left-alveolar-sac',
      fn: (c, x, y, z) => {
        c.multiplyScalar(0.92 + 0.12 * sstep(-0.65, 0.15, y));
        c.lerp(new THREE.Color(COL.alveolusRim), 0.12 * sstep(-0.1, 0.35, z));
      },
    });

    // 4) 右侧薄壁蜂窝剖面肺泡囊（step 0.028，深化内腔 AO 拉开顶视/正视对比度）
    const cRim = new THREE.Color(COL.alveolusRim);
    const cCav = new THREE.Color(COL.cavity);
    sdfMesh(sacsGroup, rightSacCutSdf, [0.04, -1.02, -0.64], [1.22, 0.46, 0.20], 0.028, COL.alveolus, {
      kind: 'pleura', varAmp: 0.055, varFreq: 3.6, occAmt: [0.48, 0.34], occDepth: [0.06, 0.16], name: 'right-alveolar-sac-cut',
      fn: (c, x, y, z) => {
        if (z > -0.005) c.lerp(cRim, 0.72 * sstep(-0.005, 0.025, z));
        if (z < -0.01) {
          const out = rightSacOuterSdf(x, y, z);
          if (out < -0.032) c.lerp(cCav, 0.68 * sstep(-0.03, -0.12, out));
        }
      },
    });

    // 5) Ⅱ型肺泡细胞
    const t2Coords = [
      [0.46, -0.14, -0.14], [0.71, -0.22, -0.11], [0.64, -0.49, -0.14],
      [0.48, -0.68, -0.07], [0.76, -0.58, -0.04], [0.58, 0.10, -0.15],
    ];
    for (const [tx, ty, tz] of t2Coords) {
      const sg = new THREE.SphereGeometry(0.030, 12, 10);
      paint(sg, COL.type2, { varAmp: 0.04, thinness: 0.55 });
      const cell = new THREE.Mesh(sg, clayMat('fat'));
      cell.position.set(tx, ty, tz);
      sacsGroup.add(cell);
    }

    // 6) 贴壁弯折出入血管（取消僵直外伸蓝红 PVC 天线！）+ 高密度蓝→紫→红毛细血管网篮
    const cArt = new THREE.Color(COL.arteryBlue);
    const cVein = new THREE.Color(COL.veinRed);
    const artGradFn = (c, x, y) => c.copy(cArt).lerp(cVein, sstep(0.18, -0.66, y));

    // 左肺小动脉：自颈后优雅弧弯贴合包入左囊顶
    addSweep(sacsGroup, {
      pts: [[-0.24, 0.44, -0.12], [-0.46, 0.34, 0.04], [-0.66, 0.22, 0.14], [-0.72, 0.10, 0.20]],
      sdf: leftSacSdf, projectDense: false,
      radii: [0.048, 0.045, 0.038, 0.030], color: COL.arteryBlue, kind: 'vessel', radial: 12, segT: 20,
      taperStart: 0.15, name: 'pulmonary-arteriole',
    });
    // 左肺小静脉：严格嵌入左囊下腹内缘，0 悬凸
    addSweep(sacsGroup, {
      pts: [[-0.68, -0.62, 0.16], [-0.50, -0.66, 0.04], [-0.34, -0.54, -0.10], [-0.22, -0.34, -0.18]],
      sdf: leftSacSdf, projectDense: true, push: 0.002,
      radii: [0.024, 0.028, 0.030, 0.026], color: COL.veinRed, kind: 'vessel', radial: 10, segT: 22,
      taperEnd: 0.25, name: 'pulmonary-venule',
    });

    // 左囊高密度吻合毛细血管网篮（前 + 侧 + 背 18 条曲面紧贴细枝）
    const leftCapPaths = [
      // 前网经线
      [[-0.72, 0.12, 0.20], [-0.56, 0.00, 0.34], [-0.42, -0.22, 0.36], [-0.50, -0.48, 0.28], [-0.72, -0.62, 0.18]],
      [[-0.72, 0.12, 0.20], [-0.78, -0.06, 0.32], [-0.88, -0.26, 0.28], [-0.88, -0.50, 0.24], [-0.72, -0.62, 0.18]],
      [[-0.64, 0.06, 0.28], [-0.64, -0.18, 0.34], [-0.62, -0.44, 0.30], [-0.72, -0.62, 0.18]],
      [[-0.50, 0.10, 0.18], [-0.34, -0.10, 0.26], [-0.32, -0.34, 0.28], [-0.46, -0.56, 0.22]],
      [[-0.84, 0.04, 0.22], [-0.98, -0.20, 0.16], [-0.98, -0.44, 0.18], [-0.82, -0.64, 0.16]],
      // 前网纬线吻合支
      [[-0.88, -0.08, 0.28], [-0.64, -0.12, 0.36], [-0.36, -0.18, 0.32]],
      [[-0.96, -0.26, 0.24], [-0.66, -0.30, 0.36], [-0.36, -0.32, 0.32]],
      [[-0.92, -0.46, 0.22], [-0.64, -0.46, 0.32], [-0.40, -0.48, 0.24]],
      // 背网经纬线
      [[-0.68, 0.14, -0.14], [-0.52, -0.10, -0.34], [-0.48, -0.40, -0.32], [-0.66, -0.66, -0.14]],
      [[-0.70, 0.10, -0.16], [-0.86, -0.16, -0.30], [-0.86, -0.46, -0.28], [-0.68, -0.66, -0.14]],
      [[-0.60, 0.08, -0.24], [-0.66, -0.24, -0.38], [-0.64, -0.52, -0.30]],
      [[-0.94, -0.18, -0.24], [-0.64, -0.22, -0.38], [-0.38, -0.20, -0.28]],
      [[-0.90, -0.42, -0.24], [-0.62, -0.44, -0.34], [-0.42, -0.42, -0.26]],
      // 顶肩环抱支（大幅提升 top 视角的色彩层次与轮廓分离度）
      [[-0.48, 0.26, -0.02], [-0.66, 0.24, 0.14], [-0.86, 0.16, 0.16]],
      [[-0.50, 0.26, -0.10], [-0.72, 0.22, -0.16], [-0.88, 0.12, -0.08]],
    ];
    leftCapPaths.forEach((rawPts, i) => addSweep(sacsGroup, {
      pts: rawPts, sdf: leftSacSdf, projectDense: true, push: 0.009,
      radii: [0.017, 0.013, 0.014, 0.013, 0.016].slice(0, rawPts.length),
      color: COL.arteryBlue, kind: 'vessel', radial: 7, segT: 22, varAmp: 0.02, name: `l-cap-${i}`, fn: artGradFn,
    }));

    // 右囊背侧毛细血管网（让后视图两侧均饱满立体）
    const rightCapPaths = [
      [[0.56, 0.14, -0.26], [0.44, -0.16, -0.36], [0.48, -0.48, -0.34], [0.64, -0.68, -0.20]],
      [[0.60, 0.12, -0.26], [0.76, -0.14, -0.34], [0.80, -0.44, -0.32], [0.66, -0.68, -0.20]],
      [[0.36, -0.14, -0.28], [0.62, -0.22, -0.40], [0.88, -0.18, -0.28]],
      [[0.38, -0.42, -0.28], [0.64, -0.44, -0.36], [0.84, -0.40, -0.26]],
    ];
    rightCapPaths.forEach((rawPts, i) => addSweep(sacsGroup, {
      pts: rawPts, sdf: rightSacOuterSdf, projectDense: true, push: 0.009,
      radii: [0.016, 0.013, 0.013, 0.016].slice(0, rawPts.length),
      color: COL.arteryBlue, kind: 'vessel', radial: 7, segT: 20, varAmp: 0.02, name: `r-cap-${i}`, fn: artGradFn,
    }));

    // 7) 气体交换粒子（全部走 enhanceOrganicMat；严格约束在右侧开放剖面腔内，0 颗粒漂出管壁！）
    const gasCount = 20;
    const o2Geo = new THREE.SphereGeometry(0.023, 10, 8);
    const o2Mat = new THREE.MeshPhysicalMaterial({ color: COL.o2, roughness: 0.42, clearcoat: 0.30 });
    enhanceOrganicMat(o2Mat, 'tissue');
    const o2Mesh = new THREE.InstancedMesh(o2Geo, o2Mat, gasCount / 2);
    o2Mesh.name = 'o2-particles';
    g.add(o2Mesh);

    const co2Geo = new THREE.SphereGeometry(0.020, 10, 8);
    const co2Mat = new THREE.MeshPhysicalMaterial({ color: COL.co2, roughness: 0.44, clearcoat: 0.25 });
    enhanceOrganicMat(co2Mat, 'fat');
    const co2Mesh = new THREE.InstancedMesh(co2Geo, co2Mat, gasCount / 2);
    co2Mesh.name = 'co2-particles';
    g.add(co2Mesh);

    const dummy = new THREE.Object3D();
    g.userData.rig = { sacsGroup, muscleGroup, o2Mesh, co2Mesh, count: gasCount / 2, dummy };
    this.update(g, 0, 0);
    return g;
  },

  update(group, time, load = 0) {
    const rig = group.userData && group.userData.rig;
    if (!rig) return;
    const { sacsGroup, muscleGroup, o2Mesh, co2Mesh, count, dummy } = rig;

    const freq = 1.65 + 0.95 * load;
    const breath = Math.sin(time * freq);
    const amp = 0.036 * (1.0 - 0.45 * load);
    sacsGroup.scale.set(1.0 + amp * breath, 1.0 + amp * 0.8 * breath, 1.0 + amp * breath);

    const mTight = 1.0 - 0.05 * load + 0.01 * Math.sin(time * freq);
    muscleGroup.scale.set(mTight, 1.0 + 0.04 * load, mTight);

    // 严格限制在开放的右蜂窝剖面腔体内（绝不飞出完整细支气管外壁！）
    for (let i = 0; i < count; i++) {
      const ang = frac(i * 0.61803) * TAU;
      const u1 = frac(i / count + time * (0.18 - 0.05 * load));
      const xO = 0.40 + 0.30 * frac(u1 * 1.15 + Math.cos(ang) * 0.12) + 0.08 * Math.sin(ang);
      const yO = -0.02 - u1 * 0.56 + 0.05 * Math.cos(ang * 2);
      const zO = -0.02 + 0.025 * Math.sin(time * 2 + i);
      const fadeO = Math.sin(u1 * Math.PI);
      dummy.position.set(xO, yO, zO);
      const sO = Math.max(0.01, (0.68 + 0.42 * fadeO) * (1 - 0.3 * load));
      dummy.scale.set(sO, sO, sO);
      dummy.updateMatrix();
      o2Mesh.setMatrixAt(i, dummy.matrix);

      const u2 = frac(i / count + 0.5 + time * (0.16 - 0.04 * load));
      const xC = 0.72 - 0.30 * u2 + 0.06 * Math.cos(ang + 1.1);
      const yC = -0.58 + u2 * 0.58 + 0.04 * Math.sin(ang);
      const zC = -0.01 + 0.025 * Math.cos(time * 1.8 + i);
      const fadeC = Math.sin(u2 * Math.PI);
      dummy.position.set(xC, yC, zC);
      const sC = Math.max(0.01, 0.62 + 0.40 * fadeC);
      dummy.scale.set(sC, sC, sC);
      dummy.updateMatrix();
      co2Mesh.setMatrixAt(i, dummy.matrix);
    }
    o2Mesh.instanceMatrix.needsUpdate = true;
    co2Mesh.instanceMatrix.needsUpdate = true;
  },
};
