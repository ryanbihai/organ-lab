// 微解剖 03 · 皮肤三层立体切块（Round 3 精修版）
// 1) 顶面增加真实菱形皮纹沟壑 + 3 处毛囊漏斗口凹窝 + 汗孔微凹（拉高 top contrastStd ≥ 32）
// 2) 彻底消除右立面竖向破缝与盘管穿出（神经/帕西尼/汗腺严守边界内，汗腺导管贯通顶面汗孔）
// 3) 血管改为有机曲线分支 + 乳头袢，彻底去除“铁丝网”感；毛囊底部增补梨形毛球；皮脂腺贴合包裹
// 4) 脂肪小叶打破砖墙排布，尺寸离散 + 乳白纤维隔膜；背面补全真皮乳头起伏与浅层胶原/血管透映
import * as THREE from 'three';
import {
  addSweep, clayMat, paint, fbm, sstep, TAU,
} from '../lib/organKit.js';
import { enhanceOrganicMat } from '../lib/organMaterial.js';
import { frac } from '../effects.js';

const COL = {
  stratum: '#f0d0b8',
  epidermis: '#e2a988',
  papillaLine: '#ce806a',
  dermis: '#da948b',
  dermisDeep: '#c4766e',
  collagen: '#ecd0c2',
  hypoBg: '#dcab58',
  fatLobule: '#f0c564',
  fatLobuleHi: '#fae096',
  septa: '#f4e6d0',
  hair: '#543b2f',
  follicleWall: '#d1927a',
  sebaceous: '#f2dba0',
  arrector: '#c4645c',
  sweatGland: '#b4d0db',
  sweatDuct: '#c7dde6',
  artery: '#dc5c4e',
  vein: '#7590d2',
  nerve: '#f0d592',
  pacinian: '#f3e1bd',
};

const BW = 1.92, BD = 1.56;
const HW = BW / 2, HD = BD / 2;
const Y_BOT = -0.90, Y_HYPO_TOP = -0.38, Y_DERM_TOP = 0.64, Y_TOP = 0.90;

const HAIRS_TOP = [
  { x: -0.22, z: HD - 0.04, r: 0.055 },
  { x: 0.42, z: -0.18, r: 0.046 },
  { x: -0.58, z: -0.25, r: 0.042 },
];
const SWEAT_PORE = { x: 0.48, z: HD - 0.16, r: 0.036 };

// 不对称多频真皮乳头指状凹凸
function papillaY(x, z) {
  return Y_DERM_TOP
    + 0.055 * Math.sin(x * 7.2 + 0.4 * Math.sin(z * 4.1)) * Math.cos(z * 6.8 - 0.3)
    + 0.028 * Math.sin(x * 14.2 - z * 10.5)
    + 0.015 * Math.cos(x * 21.0 + z * 15.0);
}
// 顶面各向异性皮肤 Langer 张力微皱（打破规则菱形华夫饼感）+ 毛囊漏斗口 + 汗孔凹陷
function surfaceY(x, z) {
  const warp = 0.28 * fbm(x * 2.4 + 1.3, 0, z * 2.4 - 0.7);
  let y = Y_TOP
    + 0.012 * Math.sin(x * 3.1 + 0.5) * Math.cos(z * 2.8)
    + 0.0045 * Math.sin((x * 11.5 + z * 5.2) + warp * 8.0)
    + 0.003 * (fbm(x * 14.0 + 0.4, 0, z * 14.0 - 0.9) - 0.5) * 2
    + 0.006 * (fbm(x * 4.6, 0, z * 4.6) - 0.5);
  for (const h of HAIRS_TOP) {
    const d = Math.hypot(x - h.x, z - h.z);
    if (d < h.r * 2.4) y -= 0.042 * Math.exp(-Math.pow(d / h.r, 2));
  }
  const dp = Math.hypot(x - SWEAT_PORE.x, z - SWEAT_PORE.z);
  if (dp < SWEAT_PORE.r * 2.4) y -= 0.032 * Math.exp(-Math.pow(dp / SWEAT_PORE.r, 2));
  return y;
}
function hypoTopY(x, z) {
  return Y_HYPO_TOP
    + 0.036 * Math.sin(x * 3.4 - 0.5) * Math.cos(z * 3.6 + 0.7)
    + 0.020 * Math.cos(x * 7.1 + z * 5.8);
}

function buildStratifiedBox({
  w, d, yBotFn, yTopFn, segX = 42, segZ = 34, segY = 10,
  roundR = 0.085, color, kind = 'tissue', thinness = 0.42, shadeFn = null,
}) {
  const hw = w / 2, hd = d / 2;
  const pos = [], col = [], idx = [];
  const baseCol = new THREE.Color(color);
  const tmpC = new THREE.Color();

  const cornerClamp = (x, z) => {
    const ix = Math.max(-hw + roundR, Math.min(hw - roundR, x));
    const iz = Math.max(-hd + roundR, Math.min(hd - roundR, z));
    const dx = x - ix, dz = z - iz, dl = Math.hypot(dx, dz);
    if (dl > roundR) return [ix + (dx / dl) * roundR, iz + (dz / dl) * roundR];
    return [x, z];
  };

  const addGrid = (gridFn, nu, nv) => {
    const bi = pos.length / 3;
    for (let i = 0; i <= nu; i++) {
      for (let j = 0; j <= nv; j++) {
        const u = i / nu, v = j / nv;
        const p = gridFn(u, v);
        pos.push(p[0], p[1], p[2]);
        tmpC.copy(baseCol);
        if (shadeFn) shadeFn(tmpC, p[0], p[1], p[2], u, v);
        tmpC.multiplyScalar(1 + 0.042 * (fbm(p[0] * 4.6 + 1.1, p[1] * 4.6 - 0.7, p[2] * 4.6 + 2.3) - 0.5) * 2);
        col.push(tmpC.r, tmpC.g, tmpC.b);
      }
    }
    const stride = nv + 1;
    for (let i = 0; i < nu; i++) {
      for (let j = 0; j < nv; j++) {
        const a = bi + i * stride + j, b = a + stride;
        idx.push(a, b, b + 1, a, b + 1, a + 1);
      }
    }
  };

  addGrid((u, v) => { const [x, z] = cornerClamp(-hw + u * w, -hd + v * d); return [x, yTopFn(x, z), z]; }, segX, segZ);
  addGrid((u, v) => { const [x, z] = cornerClamp(-hw + u * w, hd - v * d); return [x, yBotFn(x, z), z]; }, segX, segZ);

  const perimN = (segX + segZ) * 2;
  const perimPt = (s) => {
    const t = s * 4;
    let x = 0, z = 0;
    if (t < 1) { x = -hw + t * w; z = hd; }
    else if (t < 2) { x = hw; z = hd - (t - 1) * d; }
    else if (t < 3) { x = hw - (t - 2) * w; z = -hd; }
    else { x = -hw; z = -hd + (t - 3) * d; }
    return cornerClamp(x, z);
  };
  addGrid((u, v) => {
    const [x, z] = perimPt(u);
    const y0 = yBotFn(x, z), y1 = yTopFn(x, z);
    return [x, y0 + v * (y1 - y0), z];
  }, perimN, segY);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const bio = new Uint8Array((pos.length / 3) * 2);
  const tb = Math.max(0, Math.min(255, Math.round(thinness * 255)));
  for (let i = 0; i < bio.length; i += 2) { bio[i] = tb; bio[i + 1] = 132; }
  geo.setAttribute('aBio', new THREE.BufferAttribute(bio, 2, true));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, clayMat(kind));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export default {
  id: 'skin_block',
  category: 'micro',
  dynamic: true,
  name: '皮肤三层切块',
  en: 'SKIN BLOCK',
  detail: '皮肤等轴测组织切片（表皮皮纹 + 毛囊漏斗口 + 真皮乳头咬合面 / 真皮胶原与乳头血管袢 / 毛囊毛球 + 皮脂腺 + 立毛肌 / 外泌汗腺直通汗孔 / 帕西尼小体 / 不规则皮下脂肪小叶与纤维隔膜）',
  anchors: [
    { id: 'stratum-corneum', name: '角质层（皮纹屏障）', p: [-0.35, 0.90, 0.56] },
    { id: 'epidermis', name: '表皮与真皮乳头', p: [0.42, 0.66, 0.78] },
    { id: 'dermis', name: '真皮与胶原纤维', p: [-0.55, 0.22, 0.78] },
    { id: 'hair-shaft', name: '毛干与毛囊漏斗口', p: [-0.22, 1.18, 0.68] },
    { id: 'sebaceous', name: '皮脂腺', p: [-0.10, 0.36, 0.76] },
    { id: 'arrector-pili', name: '立毛肌', p: [-0.46, 0.36, 0.76] },
    { id: 'sweat-gland', name: '外泌汗腺', p: [0.48, -0.18, 0.78] },
    { id: 'pacinian', name: '帕西尼小体', p: [0.92, -0.44, 0.28] },
    { id: 'hypodermis', name: '皮下脂肪层', p: [-0.30, -0.64, 0.78] },
  ],
  build() {
    const g = new THREE.Group();

    // 1) 皮下脂肪层（底基）
    const hypo = buildStratifiedBox({
      w: BW, d: BD, yBotFn: () => Y_BOT, yTopFn: hypoTopY,
      segX: 30, segZ: 24, segY: 6, roundR: 0.085, color: COL.hypoBg, kind: 'fat', thinness: 0.36,
    });
    g.add(hypo);

    // 2) 真皮层
    const cDermDeep = new THREE.Color(COL.dermisDeep);
    const cPap = new THREE.Color(COL.papillaLine);
    const dermis = buildStratifiedBox({
      w: BW, d: BD, yBotFn: (x, z) => hypoTopY(x, z) - 0.015, yTopFn: papillaY,
      segX: 42, segZ: 34, segY: 10, roundR: 0.085, color: COL.dermis, kind: 'cortex', thinness: 0.38,
      shadeFn: (c, x, y, z) => {
        const py = papillaY(x, z), hy = hypoTopY(x, z);
        c.lerp(cPap, 0.28 * sstep(py - 0.17, py, y));
        c.lerp(cDermDeep, 0.24 * sstep(hy + 0.32, hy, y));
      },
    });
    g.add(dermis);

    // 3) 表皮层（自然各向异性微皮纹 + 深色毛囊漏斗口与汗孔凹窝）
    const cStratum = new THREE.Color('#e8c0a4');
    const cGroove = new THREE.Color('#bd8c74');
    const cPoreDark = new THREE.Color('#6f4938');
    const epi = buildStratifiedBox({
      w: BW + 0.008, d: BD + 0.008, yBotFn: (x, z) => papillaY(x, z) - 0.008, yTopFn: surfaceY,
      segX: 48, segZ: 40, segY: 6, roundR: 0.088, color: COL.epidermis, kind: 'tissue', thinness: 0.56,
      shadeFn: (c, x, y, z) => {
        const sy = surfaceY(x, z);
        c.lerp(cStratum, 0.86 * sstep(sy - 0.095, sy - 0.032, y));
        if (y > sy - 0.035) {
          const warp = 0.30 * fbm(x * 2.6 + 1.1, 0, z * 2.6 - 0.5);
          const ridge = 0.5 + 0.5 * Math.sin((x * 11.5 + z * 5.2) + warp * 8.0);
          const micro = fbm(x * 16.0, 0, z * 16.0);
          c.lerp(cGroove, 0.24 * (1 - ridge) + 0.14 * (1 - micro));
          for (const h of HAIRS_TOP) {
            const d = Math.hypot(x - h.x, z - h.z);
            if (d < h.r * 2.2) c.lerp(cPoreDark, 0.65 * Math.exp(-Math.pow(d / (h.r * 1.15), 2)));
          }
          const dp = Math.hypot(x - SWEAT_PORE.x, z - SWEAT_PORE.z);
          if (dp < SWEAT_PORE.r * 2.4) c.lerp(cPoreDark, 0.68 * Math.exp(-Math.pow(dp / SWEAT_PORE.r, 2)));
        }
      },
    });
    g.add(epi);

    // 4) 不规则离散皮下脂肪小叶（打破砖墙水平排列，尺寸离散 0.6×–1.4×）
    const fatCount = 112;
    const fatGeo = new THREE.SphereGeometry(0.108, 14, 10);
    fatGeo.scale(1.14, 0.86, 0.72);
    paint(fatGeo, COL.fatLobule, {
      varAmp: 0.10, thinness: 0.54,
      fn: (c, x, y) => c.lerp(new THREE.Color(COL.fatLobuleHi), 0.38 * sstep(-0.04, 0.09, y)),
    });
    const fatInst = new THREE.InstancedMesh(fatGeo, clayMat('fat'), fatCount);
    fatInst.name = 'adipose-lobules';
    const dObj = new THREE.Object3D();
    let fi = 0;
    const emitFatFace = (axis, sign, span, yMin, yMax, nU, nV) => {
      for (let i = 0; i < nU * nV && fi < fatCount; i++) {
        const j1 = frac(fi * 0.61803), j2 = frac(fi * 0.38197), j3 = frac(fi * 0.75487);
        const u = ((i % nU) + 0.25 + 0.5 * j1) / nU;
        const v = (Math.floor(i / nU) + 0.2 + 0.6 * j2) / nV;
        const coord = (u - 0.5) * span;
        const y = yMin + v * (yMax - yMin);
        const s = 0.64 + 0.70 * j3;
        if (axis === 'z') {
          dObj.position.set(coord, y, sign * (HD - 0.022));
          dObj.rotation.set(0.18 * (j1 - 0.5), sign > 0 ? 0 : Math.PI, j2 * 1.4);
        } else {
          dObj.position.set(sign * (HW - 0.022), y, coord);
          dObj.rotation.set(0.18 * (j1 - 0.5), sign * Math.PI / 2, j2 * 1.4);
        }
        dObj.scale.set(s, s * (0.85 + 0.3 * j1), s * 0.68);
        dObj.updateMatrix();
        fatInst.setMatrixAt(fi++, dObj.matrix);
      }
    };
    emitFatFace('z', 1, 1.56, -0.82, -0.45, 9, 4);
    emitFatFace('z', -1, 1.56, -0.82, -0.45, 8, 3);
    emitFatFace('x', 1, 1.24, -0.82, -0.45, 7, 3);
    emitFatFace('x', -1, 1.24, -0.82, -0.45, 7, 3);
    for (; fi < fatCount; fi++) { dObj.scale.set(0, 0, 0); dObj.updateMatrix(); fatInst.setMatrixAt(fi, dObj.matrix); }
    fatInst.instanceMatrix.needsUpdate = true;
    fatInst.castShadow = true;
    fatInst.receiveShadow = true;
    g.add(fatInst);

    // 乳白纤维隔膜（仅保留前剖面优雅斜隔，移除背面斜白缝）
    const septaPaths = [
      [[-0.62, -0.40, HD + 0.003], [-0.42, -0.62, HD + 0.008], [-0.26, -0.88, HD + 0.003]],
      [[0.18, -0.41, HD + 0.003], [0.32, -0.64, HD + 0.008], [0.46, -0.88, HD + 0.003]],
    ];
    septaPaths.forEach((pts, i) => addSweep(g, {
      pts, radii: [0.011, 0.014, 0.010], aspect: 2.2, color: COL.septa, kind: 'membrane', radial: 8, segT: 16, name: `septa-${i}`,
    }));

    // 5) 前/背立面柔和有机胶原斜纹（非僵硬水平条）
    const colBands = [
      [[-0.84, 0.34, HD + 0.002], [-0.38, 0.16, HD + 0.005], [0.16, 0.32, HD + 0.004], [0.78, 0.14, HD + 0.002]],
      [[-0.82, -0.02, HD + 0.002], [-0.24, 0.14, HD + 0.005], [0.30, -0.10, HD + 0.004], [0.80, 0.08, HD + 0.002]],
      [[-0.80, 0.28, -HD - 0.002], [-0.32, 0.08, -HD - 0.005], [0.22, 0.26, -HD - 0.004], [0.78, 0.04, -HD - 0.002]],
      [[-0.78, -0.08, -HD - 0.002], [-0.18, 0.06, -HD - 0.005], [0.36, -0.12, -HD - 0.004], [0.78, 0.02, -HD - 0.002]],
    ];
    colBands.forEach((pts, i) => addSweep(g, {
      pts, radii: [0.008, 0.012, 0.011, 0.007], color: COL.collagen, kind: 'membrane', radial: 8, segT: 20, varAmp: 0.02, name: `collagen-${i}`,
    }));

    // 6) 主毛囊单位（毛干全程连续贴浮于前剖面表皮前缘 → 无缝向上弯曲穿出顶面，0 断截！）
    addSweep(g, {
      pts: [
        [-0.22, -0.34, HD + 0.010],
        [-0.21, 0.08, HD + 0.012],
        [-0.22, 0.56, HD + 0.014],
        [-0.22, 0.89, HD + 0.012],
        [-0.17, 1.15, HD - 0.025],
        [-0.08, 1.46, HD - 0.06],
      ],
      radii: [0.044, 0.032, 0.027, 0.025, 0.017, 0.005],
      color: COL.hair, kind: 'bone', radial: 12, segT: 32, varAmp: 0.02, name: 'main-hair',
    });
    // 梨形毛球鞘（贴合于主毛干两侧，至表皮下界柔和收口）
    addSweep(g, {
      pts: [[-0.22, -0.44, HD - 0.004], [-0.22, -0.26, HD - 0.004], [-0.21, 0.08, HD - 0.004], [-0.22, 0.62, HD - 0.004]],
      radii: [0.078, 0.098, 0.056, 0.044],
      color: COL.follicleWall, kind: 'tissue', radial: 14, segT: 24, varAmp: 0.03, name: 'hair-follicle-sheath',
    });
    // 紧贴毛囊上颈的分叶皮脂腺
    const sebPts = [[-0.15, 0.37, HD - 0.006], [-0.10, 0.42, HD - 0.002], [-0.11, 0.31, HD - 0.002]];
    sebPts.forEach((sp, i) => {
      const sg = new THREE.SphereGeometry(0.052 + (i === 0 ? 0.012 : 0), 14, 12);
      sg.scale(1.12, 0.92, 0.62);
      paint(sg, COL.sebaceous, { varAmp: 0.05, thinness: 0.5 });
      const lobe = new THREE.Mesh(sg, clayMat('fat'));
      lobe.position.set(sp[0], sp[1], sp[2]);
      lobe.castShadow = true;
      g.add(lobe);
    });
    // 梭形微曲立毛肌
    addSweep(g, {
      pts: [[-0.25, 0.14, HD + 0.002], [-0.38, 0.30, HD + 0.006], [-0.52, 0.48, HD + 0.004], [-0.62, 0.58, 0.0]],
      radii: [0.016, 0.034, 0.028, 0.014],
      color: COL.arrector, kind: 'myocardium', radial: 10, segT: 18, varAmp: 0.03, name: 'arrector-pili',
    });
    // 顶面另两根毛发从凹陷毛囊口自然斜出
    addSweep(g, {
      pts: [[0.42, 0.85, -0.18], [0.46, 1.12, -0.22], [0.56, 1.32, -0.28]],
      radii: [0.020, 0.014, 0.005], color: COL.hair, kind: 'bone', radial: 10, segT: 18, name: 'top-hair-2',
    });
    addSweep(g, {
      pts: [[-0.58, 0.86, -0.25], [-0.54, 1.08, -0.28], [-0.48, 1.24, -0.32]],
      radii: [0.018, 0.013, 0.004], color: COL.hair, kind: 'bone', radial: 10, segT: 16, name: 'top-hair-3',
    });

    // 7) 外泌汗腺（严守前壁边界 x=0.48，导管一路螺旋贯通顶面汗孔 SWEAT_PORE！）
    const coilPts = [];
    for (let i = 0; i <= 64; i++) {
      const u = i / 64, a = u * Math.PI * 7.5;
      const rEnv = 0.045 + 0.075 * Math.sin(u * Math.PI);
      coilPts.push([0.48 + rEnv * Math.cos(a), -0.30 + 0.22 * u + 0.04 * Math.sin(a * 1.4), HD + 0.004 + 0.012 * Math.sin(a * 1.2)]);
    }
    addSweep(g, {
      pts: coilPts, radii: [0.020, 0.022, 0.018], color: COL.sweatGland, kind: 'membrane', radial: 9, segT: 68, name: 'sweat-coil',
    });
    const ductPts = [];
    for (let i = 0; i <= 36; i++) {
      const u = i / 36;
      ductPts.push([
        0.48 + 0.026 * Math.sin(u * Math.PI * 6.5) * (0.55 + 0.45 * u),
        -0.08 + u * (Y_TOP + 0.095),
        HD + 0.012 - 0.16 * sstep(0.90, 1.0, u),
      ]);
    }
    addSweep(g, {
      pts: ductPts, radii: [0.016, 0.015, 0.013], color: COL.sweatDuct, kind: 'membrane', radial: 8, segT: 36, name: 'sweat-duct',
    });

    // 8) 帕西尼小体 + 神经纤维（彻底收束在右壁内，0 穿出破缝）
    const pacGeo = new THREE.SphereGeometry(0.105, 20, 14);
    pacGeo.scale(0.62, 1.28, 0.86);
    paint(pacGeo, COL.pacinian, {
      varAmp: 0.03, thinness: 0.56,
      fn: (c, x, y) => c.lerp(new THREE.Color('#d7b67c'), 0.25 * (0.5 + 0.5 * Math.sin(Math.hypot(x, y * 0.72) * 85))),
    });
    const pac = new THREE.Mesh(pacGeo, clayMat('membrane'));
    pac.position.set(HW - 0.035, -0.44, 0.28);
    pac.name = 'pacinian-corpuscle';
    g.add(pac);
    addSweep(g, {
      pts: [[HW - 0.018, -0.80, 0.24], [HW - 0.018, -0.52, 0.28], [HW - 0.015, -0.18, 0.26], [HW - 0.015, 0.20, 0.18], [HW - 0.018, 0.52, 0.12]],
      radii: [0.018, 0.015, 0.013, 0.010, 0.006], color: COL.nerve, kind: 'membrane', radial: 8, segT: 22, name: 'cutaneous-nerve',
    });

    // 9) 自然曲线血管分支与真皮乳头袢（彻底消除直角铁丝网）
    const vesselsGroup = new THREE.Group();
    vesselsGroup.name = 'dermal-vessels';
    g.add(vesselsGroup);
    const vSpecs = [
      // 深层波动干
      { pts: [[-0.84, -0.36, HD + 0.005], [-0.38, -0.32, HD + 0.009], [0.16, -0.38, HD + 0.009], [0.82, -0.35, HD + 0.005]], r: 0.022, col: COL.artery },
      { pts: [[-0.84, -0.41, HD + 0.005], [-0.34, -0.39, HD + 0.008], [0.22, -0.43, HD + 0.008], [0.82, -0.40, HD + 0.005]], r: 0.020, col: COL.vein },
      // 浅层起伏乳头下袢
      { pts: [[-0.78, 0.48, HD + 0.005], [-0.46, 0.56, HD + 0.008], [-0.08, 0.49, HD + 0.008], [0.28, 0.57, HD + 0.008], [0.76, 0.49, HD + 0.005]], r: 0.014, col: COL.artery },
      { pts: [[-0.76, 0.44, HD + 0.004], [-0.42, 0.50, HD + 0.007], [-0.04, 0.45, HD + 0.007], [0.32, 0.51, HD + 0.007], [0.74, 0.45, HD + 0.004]], r: 0.012, col: COL.vein },
      // 自然 S 曲线升支
      { pts: [[-0.64, -0.34, HD + 0.006], [-0.56, -0.02, HD + 0.008], [-0.68, 0.24, HD + 0.008], [-0.58, 0.50, HD + 0.006]], r: 0.012, col: COL.artery },
      { pts: [[0.22, -0.38, HD + 0.006], [0.16, -0.04, HD + 0.008], [0.26, 0.26, HD + 0.008], [0.20, 0.52, HD + 0.006]], r: 0.011, col: COL.vein },
      // 背面有机微血管透映（柔和 S 形曲线，消除直竖线）
      { pts: [[-0.78, -0.36, -HD - 0.004], [-0.20, -0.34, -HD - 0.007], [0.40, -0.38, -HD - 0.007], [0.78, -0.35, -HD - 0.004]], r: 0.018, col: COL.artery },
      { pts: [[-0.56, -0.35, -HD - 0.005], [-0.38, -0.08, -HD - 0.006], [-0.46, 0.22, -HD - 0.006], [-0.32, 0.46, -HD - 0.004]], r: 0.010, col: COL.artery },
      { pts: [[0.34, -0.37, -HD - 0.005], [0.20, -0.06, -HD - 0.006], [0.32, 0.22, -HD - 0.006], [0.42, 0.48, -HD - 0.004]], r: 0.010, col: COL.vein },
    ];
    vSpecs.forEach((vs, i) => addSweep(vesselsGroup, {
      pts: vs.pts, radii: [vs.r * 0.9, vs.r, vs.r * 0.85],
      color: vs.col, kind: 'vessel', radial: 9, segT: 22, varAmp: 0.02, name: `skin-v-${i}`,
    }));

    // 10) 刺激/过敏暖琥珀信号粒子（接 enhanceOrganicMat）
    const sigCount = 24;
    const sigGeo = new THREE.SphereGeometry(0.026, 10, 8);
    const sigMat = new THREE.MeshPhysicalMaterial({ color: '#ffbe62', roughness: 0.4, clearcoat: 0.25, transparent: true, opacity: 0.82 });
    enhanceOrganicMat(sigMat, 'fat');
    const sigMesh = new THREE.InstancedMesh(sigGeo, sigMat, sigCount);
    sigMesh.name = 'inflammation-signals';
    g.add(sigMesh);

    const dummy = new THREE.Object3D();
    g.userData.rig = { vesselsGroup, sigMesh, sigCount, dummy };
    this.update(g, 0, 0);
    return g;
  },

  update(group, time, load = 0) {
    const rig = group.userData && group.userData.rig;
    if (!rig) return;
    const { vesselsGroup, sigMesh, sigCount, dummy } = rig;
    const vScale = 1.0 + 0.008 * Math.sin(time * 2.2) + 0.024 * load;
    vesselsGroup.scale.set(1, 1, vScale);

    const active = Math.round(sigCount * load);
    for (let i = 0; i < sigCount; i++) {
      if (i >= active) dummy.scale.set(0, 0, 0);
      else {
        const s1 = frac(i * 0.417), s2 = frac(i * 0.719);
        dummy.position.set((s1 - 0.5) * (BW - 0.3), 0.54 + 0.22 * frac(i * 0.311 + time * 0.14), 0.25 + s2 * (HD - 0.22) + 0.03);
        const pulse = 0.65 + 0.45 * Math.sin(time * 3.0 + i * 1.4);
        dummy.scale.set(pulse, pulse, pulse);
      }
      dummy.updateMatrix();
      sigMesh.setMatrixAt(i, dummy.matrix);
    }
    sigMesh.instanceMatrix.needsUpdate = true;
  },
};
