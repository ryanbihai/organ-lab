// 微解剖 01 · 动脉剖面与管腔（Round 3 精修版）
// 1) 修复 Clay 泄漏：管腔微粒/RBC/脂质垫全部走 enhanceOrganicMat / clayMat
// 2) 修正解剖层级厚度比例（OpenStax）：外膜 ~29% / 中膜 ~55% / 内外弹力膜各 ~3.5% 薄波纹环 / 内膜 ~9%
// 3) 消除管口越界悬浮红细胞、消除中膜斜向色带断层与上方卷边波浪切口、升级背面 2–3 级分支滋养血管网
import * as THREE from 'three';
import {
  addSweep, clayMat, paint, fbm, sstep, TAU,
} from '../lib/organKit.js';
import { enhanceOrganicMat } from '../lib/organMaterial.js';
import { beatWave, frac } from '../effects.js';

const COL = {
  adventitia: '#dfa98c',
  advCut: '#efd0ba',
  media: '#c95c4c',
  mediaDark: '#a64336',
  mediaCut: '#e28f7f',
  eel: '#f8edd4',
  iel: '#fcf4e2',
  intima: '#eb8f80',
  lumenTint: '#8e3830',
  vasaA: '#dc5849',
  vasaV: '#768fd2',
  rbc: '#e24e42',
  lipid: '#f0b857',
  lipidCore: '#f6d186',
  glucose: '#78cee8',
};

const L = 2.65;

function spineAt(t) {
  const x = (t - 0.5) * L;
  const y = 0.065 * Math.sin((t - 0.5) * Math.PI * 1.15);
  const z = 0.045 * Math.cos((t - 0.5) * Math.PI * 1.25) - 0.01;
  return new THREE.Vector3(x, y, z);
}

function spineFrame(t) {
  const eps = 0.002;
  const p = spineAt(t);
  const T = spineAt(Math.min(1, t + eps)).sub(spineAt(Math.max(0, t - eps))).normalize();
  const N = new THREE.Vector3().crossVectors(T, new THREE.Vector3(0, 1, 0)).normalize(); // +Z 正前
  const B = new THREE.Vector3().crossVectors(N, T).normalize();  // +Y 正上
  return { p, T, N, B };
}

function buildArcShell({
  t0, t1, rIn, rOut, theta0, theta1,
  segT = 52, segA = 48,
  waveIn = 0, waveFreq = 32,
  mediaRidges = 0,
  bumpAmp = 0,
  color, cutColor, kind = 'tissue',
  thinness = 0.42,
  fn = null,
  cutFn = null,
}) {
  const positions = [];
  const colors = [];
  const indices = [];
  const baseCol = new THREE.Color(color);
  const edgeCol = new THREE.Color(cutColor || color);
  const tmpC = new THREE.Color();
  const fullCircle = (theta1 - theta0) >= TAU - 1e-4;

  const ringPts = (t, ang, isInner) => {
    const { p, N, B } = spineFrame(t);
    let r = isInner ? rIn : rOut;
    if (isInner && waveIn > 0) r += waveIn * Math.sin(ang * waveFreq);
    if (!isInner && mediaRidges > 0) r += mediaRidges * Math.sin(t * 92); // 纯环向平滑肌束，无斜向断层
    if (bumpAmp > 0) {
      const nv = fbm(t * 5.2 + Math.cos(ang) * 2.0, Math.sin(ang) * 2.0 + 1.9, t * 2.4);
      r += bumpAmp * (nv - 0.5) * 2;
    }
    return p.clone().addScaledVector(N, Math.cos(ang) * r).addScaledVector(B, Math.sin(ang) * r);
  };

  const addQuadPatch = (gridFn, nu, nv, shadeFn) => {
    const baseIdx = positions.length / 3;
    for (let i = 0; i <= nu; i++) {
      const u = i / nu;
      for (let j = 0; j <= nv; j++) {
        const v = j / nv;
        const pt = gridFn(u, v);
        positions.push(pt.x, pt.y, pt.z);
        tmpC.copy(shadeFn ? shadeFn(u, v, pt) : baseCol);
        colors.push(tmpC.r, tmpC.g, tmpC.b);
      }
    }
    const stride = nv + 1;
    for (let i = 0; i < nu; i++) {
      for (let j = 0; j < nv; j++) {
        const a = baseIdx + i * stride + j;
        const b = a + stride;
        indices.push(a, b, b + 1, a, b + 1, a + 1);
      }
    }
  };

  // 外壁
  addQuadPatch(
    (u, v) => ringPts(t0 + u * (t1 - t0), theta0 + v * (theta1 - theta0), false),
    segT, segA,
    (u, v, pt) => {
      const c = baseCol.clone();
      const t = t0 + u * (t1 - t0), ang = theta0 + v * (theta1 - theta0);
      if (fn) fn(c, t, ang, pt, false);
      return c.multiplyScalar(1 + 0.04 * (fbm(pt.x * 4.5 + 1.1, pt.y * 4.5 - 0.5, pt.z * 4.5 + 2.2) - 0.5) * 2);
    },
  );
  // 内壁
  addQuadPatch(
    (u, v) => ringPts(t0 + u * (t1 - t0), theta1 - v * (theta1 - theta0), true),
    segT, segA,
    (u, v, pt) => {
      const c = baseCol.clone();
      const t = t0 + u * (t1 - t0), ang = theta1 - v * (theta1 - theta0);
      if (fn) fn(c, t, ang, pt, true);
      return c.multiplyScalar((1 + 0.035 * (fbm(pt.x * 4.8 - 0.7, pt.y * 4.8 + 1.3, pt.z * 4.8) - 0.5) * 2) * 0.94);
    },
  );
  // 左端环切面（轻微倒角鼓腹）
  addQuadPatch(
    (u, v) => {
      const ang = theta0 + u * (theta1 - theta0);
      const p = ringPts(t0, ang, true).lerp(ringPts(t0, ang, false), v);
      const { T } = spineFrame(t0);
      return p.addScaledVector(T, -0.008 * Math.sin(v * Math.PI));
    },
    segA, 4,
    (u, v, pt) => {
      const c = edgeCol.clone();
      if (cutFn) cutFn(c, u, v, pt, 'start');
      return c.multiplyScalar(0.95 + 0.08 * v);
    },
  );
  // 右端环切面
  addQuadPatch(
    (u, v) => {
      const ang = theta0 + u * (theta1 - theta0);
      const p = ringPts(t1, ang, false).lerp(ringPts(t1, ang, true), v);
      const { T } = spineFrame(t1);
      return p.addScaledVector(T, 0.008 * Math.sin(v * Math.PI));
    },
    segA, 4,
    (u, v, pt) => {
      const c = edgeCol.clone();
      if (cutFn) cutFn(c, u, v, pt, 'end');
      return c.multiplyScalar(1.03 - 0.08 * v);
    },
  );
  // 纵向双剖面壁（干净平滑微倒角，彻底消除卷边波形）
  if (!fullCircle) {
    addQuadPatch(
      (u, v) => {
        const t = t0 + u * (t1 - t0);
        return ringPts(t, theta0, false).lerp(ringPts(t, theta0, true), v);
      },
      segT, 4,
      (u, v, pt) => {
        const c = edgeCol.clone();
        if (cutFn) cutFn(c, u, v, pt, 'cut0');
        return c.multiplyScalar(0.95 + 0.09 * Math.sin(v * Math.PI));
      },
    );
    addQuadPatch(
      (u, v) => {
        const t = t0 + u * (t1 - t0);
        return ringPts(t, theta1, true).lerp(ringPts(t, theta1, false), v);
      },
      segT, 4,
      (u, v, pt) => {
        const c = edgeCol.clone();
        if (cutFn) cutFn(c, u, v, pt, 'cut1');
        return c.multiplyScalar(0.96 + 0.08 * Math.sin(v * Math.PI));
      },
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const bio = new Uint8Array((positions.length / 3) * 2);
  const tb = Math.max(0, Math.min(255, Math.round(thinness * 255)));
  for (let i = 0; i < bio.length; i += 2) { bio[i] = tb; bio[i + 1] = 132; }
  geo.setAttribute('aBio', new THREE.BufferAttribute(bio, 2, true));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, clayMat(kind));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function makeRBCGeometry(radius = 0.112, radialSeg = 22, ringSeg = 16) {
  const profile = [];
  for (let i = 0; i <= ringSeg; i++) {
    const ang = (i / ringSeg) * Math.PI;
    const rNorm = Math.sin(ang), r2 = rNorm * rNorm;
    const yProf = 0.5 * Math.sqrt(Math.max(0, 1 - r2)) * (0.207 + 2.003 * r2 - 1.123 * r2 * r2);
    profile.push(new THREE.Vector2(Math.max(0.0005, rNorm * radius), (Math.cos(ang) >= 0 ? 1 : -1) * yProf * radius * 0.86));
  }
  const geo = new THREE.LatheGeometry(profile, radialSeg);
  geo.computeVertexNormals();
  paint(geo, COL.rbc, {
    varAmp: 0.04, thinness: 0.60, curvature: 0.12,
    fn: (c, x, y, z) => c.multiplyScalar(1.0 + 0.14 * (1 - sstep(0.0, 0.58, Math.hypot(x, z) / radius))),
  });
  return geo;
}

function vasaCurvePts(tStart, tEnd, angStart, angEnd, rSurf, wave = 0.14, samples = 20) {
  const pts = [];
  for (let i = 0; i <= samples; i++) {
    const u = i / samples;
    const t = tStart + u * (tEnd - tStart);
    const ang = angStart + u * (angEnd - angStart) + wave * Math.sin(u * Math.PI * 2.5);
    const { p, N, B } = spineFrame(t);
    pts.push(p.addScaledVector(N, Math.cos(ang) * rSurf).addScaledVector(B, Math.sin(ang) * rSurf).toArray());
  }
  return pts;
}

export default {
  id: 'artery_cutaway',
  category: 'micro',
  dynamic: true,
  name: '动脉剖面',
  en: 'ARTERY WALL',
  detail: '肌性动脉三层阶梯剖面（外膜 + 分支滋养血管网 / 厚实中膜平滑肌环 / 薄波纹内外弹力膜 / 内膜内皮）· 内腔双凹红细胞流 · 负荷滑块演示血压搏动与温和脂质蓄积',
  anchors: [
    { id: 'adventitia', name: '外膜', p: [-0.95, 0.44, 0.34] },
    { id: 'vasa-vasorum', name: '滋养血管网', p: [-0.72, -0.34, 0.36] },
    { id: 'media', name: '中膜平滑肌', p: [-0.15, 0.42, 0.32] },
    { id: 'eel', name: '外弹力膜', p: [-0.36, -0.26, 0.39] },
    { id: 'iel', name: '内弹力膜', p: [0.32, 0.25, 0.29] },
    { id: 'intima', name: '内膜内皮', p: [0.68, -0.18, 0.26] },
    { id: 'lumen', name: '管腔与红细胞', p: [0.78, 0.04, 0.16] },
    { id: 'lipid-cushion', name: '脂质蓄积示意区', p: [0.18, -0.20, 0.12] },
  ],
  build() {
    const g = new THREE.Group();
    const layersGroup = new THREE.Group();
    layersGroup.name = 'artery-layers';
    g.add(layersGroup);

    // 真实比例壁厚：lumen 0.300 | intima 0.040 | IEL 0.018 (thin rippled!) | media 0.215 (56% thick!) | EEL 0.018 (thin!) | adv 0.118 (30%)
    const rLumen = 0.300;
    const rIntima = 0.340;
    const rIEL = 0.360;
    const rMedia = 0.575;
    const rEEL = 0.595;
    const rAdv = 0.713;

    // 1) 内膜 + 内皮
    const intima = buildArcShell({
      t0: 0.02, t1: 0.98, rIn: rLumen, rOut: rIntima,
      theta0: 1.05, theta1: TAU - 0.14,
      segT: 48, segA: 48,
      color: COL.intima, cutColor: '#f8d2c6', kind: 'vessel', thinness: 0.62,
      fn: (c, t, ang, pt, isIn) => {
        if (isIn) {
          c.multiplyScalar(0.96 + 0.05 * Math.sin(t * 92 + ang * 2) * Math.sin(ang * 16));
          c.lerp(new THREE.Color(COL.lumenTint), 0.10 * sstep(0.4, 0.0, Math.abs(Math.sin(ang - 0.2))));
        }
      },
    });
    intima.name = 'intima';
    layersGroup.add(intima);

    // 2) 内弹力膜（薄而清晰的教科书级高频微褶皱环，缩短阶梯外露避免视觉误判为厚环）
    const iel = buildArcShell({
      t0: 0.02, t1: 0.775, rIn: rIntima - 0.003, rOut: rIEL,
      theta0: 1.12, theta1: TAU - 0.06,
      segT: 40, segA: 76, waveIn: 0.005, waveFreq: 34,
      color: COL.iel, cutColor: '#fbf2df', kind: 'membrane', thinness: 0.78,
    });
    iel.name = 'iel';
    layersGroup.add(iel);

    // 3) 中膜平滑肌（厚实环向肌束，柔和无斜向断层）
    const media = buildArcShell({
      t0: 0.02, t1: 0.73, rIn: rIEL - 0.003, rOut: rMedia,
      theta0: 1.22, theta1: TAU + 0.06,
      segT: 64, segA: 56, mediaRidges: 0.0035,
      color: COL.media, cutColor: COL.mediaCut, kind: 'pleura', thinness: 0.34,
      fn: (c, t) => {
        const band = 0.5 + 0.5 * Math.sin(t * 96);
        c.lerp(new THREE.Color(COL.mediaDark), 0.14 * (1 - band));
      },
      cutFn: (c, u, v) => {
        const ring = 0.5 + 0.5 * Math.sin(v * 24);
        c.lerp(new THREE.Color('#c8685c'), 0.18 * ring);
      },
    });
    media.name = 'media';
    layersGroup.add(media);

    // 4) 外弹力膜（纤薄锐利白边，短阶梯外露精准体现薄层比例）
    const eel = buildArcShell({
      t0: 0.02, t1: 0.525, rIn: rMedia - 0.003, rOut: rEEL,
      theta0: 1.28, theta1: TAU + 0.14,
      segT: 36, segA: 52,
      color: COL.eel, cutColor: '#f8efdc', kind: 'membrane', thinness: 0.76,
    });
    eel.name = 'eel';
    layersGroup.add(eel);

    // 5) 外膜（含胶原纤维微纹理）
    const adv = buildArcShell({
      t0: 0.02, t1: 0.48, rIn: rEEL - 0.003, rOut: rAdv,
      theta0: 1.32, theta1: TAU + 0.28,
      segT: 40, segA: 52, bumpAmp: 0.011,
      color: COL.adventitia, cutColor: COL.advCut, kind: 'cortex', thinness: 0.42,
      fn: (c, t, ang) => {
        c.multiplyScalar(1 + 0.045 * Math.sin(t * 48 + Math.cos(ang * 4) * 0.8));
      },
    });
    adv.name = 'adventitia';
    layersGroup.add(adv);

    // 6) 右侧出口收口环
    const exitRing = buildArcShell({
      t0: 0.88, t1: 0.98, rIn: rLumen, rOut: rIntima,
      theta0: -0.14, theta1: 1.05,
      segT: 8, segA: 18,
      color: COL.intima, cutColor: '#f8d4ca', kind: 'vessel', thinness: 0.62,
    });
    exitRing.name = 'exit-lumen-ring';
    layersGroup.add(exitRing);

    // 7) 2–3 级分支滋养血管网（覆盖背面与侧腹 >60% 面积，端头自然渐细没入外膜）
    const vasaSpecs = [
      // 前下主干 + 2 级分支（略微内收避免贴边裁切）
      { pts: vasaCurvePts(0.05, 0.44, -1.02, -0.45, rAdv - 0.001, 0.12), r: 0.015, col: COL.vasaA },
      { pts: vasaCurvePts(0.14, 0.42, -0.72, -0.18, rAdv - 0.001, 0.10), r: 0.011, col: COL.vasaA },
      { pts: vasaCurvePts(0.20, 0.43, -0.86, -1.25, rAdv - 0.001, 0.09), r: 0.010, col: COL.vasaA },
      { pts: vasaCurvePts(0.07, 0.43, -1.22, -0.74, rAdv - 0.001, 0.13), r: 0.014, col: COL.vasaV },
      { pts: vasaCurvePts(0.16, 0.40, -1.05, -0.58, rAdv - 0.001, 0.08), r: 0.010, col: COL.vasaV },
      // 背面主干 + 多级吻合网（彻底消除背面两条孤单正弦蚯蚓）
      { pts: vasaCurvePts(0.04, 0.46, 1.85, 2.55, rAdv + 0.002, 0.13), r: 0.017, col: COL.vasaA },
      { pts: vasaCurvePts(0.12, 0.43, 2.15, 3.05, rAdv + 0.001, 0.10), r: 0.012, col: COL.vasaA },
      { pts: vasaCurvePts(0.18, 0.42, 2.40, 1.72, rAdv + 0.001, 0.08), r: 0.010, col: COL.vasaA },
      { pts: vasaCurvePts(0.04, 0.46, 3.05, 3.85, rAdv + 0.002, 0.15), r: 0.016, col: COL.vasaV },
      { pts: vasaCurvePts(0.14, 0.44, 3.35, 2.55, rAdv + 0.001, 0.11), r: 0.011, col: COL.vasaV },
      { pts: vasaCurvePts(0.08, 0.43, 3.85, 4.55, rAdv + 0.002, 0.12), r: 0.014, col: COL.vasaA },
      { pts: vasaCurvePts(0.18, 0.42, 4.10, 3.45, rAdv + 0.001, 0.09), r: 0.009, col: COL.vasaV },
    ];
    vasaSpecs.forEach((v, i) => {
      addSweep(layersGroup, {
        pts: v.pts,
        radii: [v.r * 0.65, v.r, v.r * 0.78, v.r * 0.35],
        color: v.col, kind: 'vessel', radial: 9, segT: 22,
        taperStart: 0.25, taperEnd: 0.42, varAmp: 0.03, name: `vasa-${i}`,
      });
    });

    // 8) 内膜下温和脂质蓄积垫
    const lipidGeo = new THREE.SphereGeometry(0.28, 28, 20);
    lipidGeo.scale(1.85, 0.42, 0.72);
    paint(lipidGeo, COL.lipid, {
      varAmp: 0.09, varFreq: 4.5, thinness: 0.58,
      fn: (c, x, y) => c.lerp(new THREE.Color(COL.lipidCore), 0.38 * sstep(-0.08, 0.12, y)),
    });
    const lipidPad = new THREE.Mesh(lipidGeo, clayMat('fat'));
    lipidPad.name = 'lipid-cushion';
    const lp = spineFrame(0.54);
    lipidPad.position.copy(lp.p).addScaledVector(lp.B, -0.255).addScaledVector(lp.N, 0.02);
    lipidPad.scale.set(0.01, 0.01, 0.01);
    lipidPad.visible = false;
    lipidPad.castShadow = true;
    lipidPad.receiveShadow = true;
    g.add(lipidPad);

    // 9) 动态管腔红细胞群（严格走 clayMat，确保 Clay 模式 0 漏色）
    const rbcCount = 16;
    const rbcGeo = makeRBCGeometry(0.112, 22, 16);
    const rbcMesh = new THREE.InstancedMesh(rbcGeo, clayMat('myocardium'), rbcCount);
    rbcMesh.name = 'rbc-stream';
    rbcMesh.castShadow = true;
    rbcMesh.receiveShadow = true;
    g.add(rbcMesh);

    // 10) 动态暖金脂质/葡萄糖微粒（走 enhanceOrganicMat，彻底修复 Clay 泄色！）
    const particleCount = 32;
    const pGeo = new THREE.SphereGeometry(0.024, 12, 10);
    const pMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff, roughness: 0.44, metalness: 0,
      clearcoat: 0.30, clearcoatRoughness: 0.38,
    });
    enhanceOrganicMat(pMat, 'fat');
    const pMesh = new THREE.InstancedMesh(pGeo, pMat, particleCount);
    pMesh.name = 'metabolic-particles';
    const cLipid = new THREE.Color('#f0ba58');
    const cGluc = new THREE.Color(COL.glucose);
    for (let i = 0; i < particleCount; i++) {
      pMesh.setColorAt(i, i % 3 === 0 ? cGluc : cLipid);
    }
    if (pMesh.instanceColor) pMesh.instanceColor.needsUpdate = true;
    g.add(pMesh);

    const dummy = new THREE.Object3D();
    g.userData.rig = { layersGroup, lipidPad, rbcMesh, pMesh, rbcCount, particleCount, dummy };
    this.update(g, 0, 0);
    return g;
  },

  update(group, time, load = 0) {
    const rig = group.userData && group.userData.rig;
    if (!rig) return;
    const { layersGroup, lipidPad, rbcMesh, pMesh, rbcCount, particleCount, dummy } = rig;

    const bpm = 64 + 44 * load;
    const pulse = beatWave(time, bpm);
    const radScale = 1.0 + (0.012 + 0.026 * load) * pulse;
    layersGroup.scale.set(1.0, radScale, radScale);

    const cushionAmt = Math.max(0.0, load);
    if (cushionAmt > 0.04) {
      lipidPad.visible = true;
      lipidPad.scale.set(0.65 + 0.60 * cushionAmt, 0.18 + 1.05 * cushionAmt, 0.62 + 0.58 * cushionAmt);
    } else {
      lipidPad.visible = false;
    }

    // 红细胞严格限制在管腔内段 t ∈ [0.12..0.88]，杜绝穿出左/右管口悬空
    const speed = 0.12 + 0.08 * load;
    for (let i = 0; i < rbcCount; i++) {
      const seed = (i * 0.6180339) % 1;
      const u = frac(i / rbcCount + time * speed);
      const t = 0.12 + u * 0.76;
      const { p, T, N, B } = spineFrame(t);
      const ringA = seed * TAU + time * 0.42;
      const ringR = 0.055 + 0.082 * frac(i * 0.371);
      const bumpZone = Math.exp(-Math.pow((t - 0.54) / 0.17, 2)) * cushionAmt;
      const pos = p.clone()
        .addScaledVector(N, Math.cos(ringA) * ringR * (1 - 0.32 * bumpZone))
        .addScaledVector(B, Math.sin(ringA) * ringR * (1 - 0.32 * bumpZone) + bumpZone * 0.12);
      dummy.position.copy(pos);
      dummy.rotation.set(0.55 + seed * 1.4 + time * 0.35 + bumpZone * 0.7, Math.atan2(T.x, T.z) + seed * 2.1, 0.35 * Math.sin(time * 0.9 + i));
      const edgeFade = Math.min(1, u / 0.06, (1 - u) / 0.06);
      const sc = (0.85 + 0.18 * frac(i * 0.731)) * Math.max(0.01, edgeFade);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      rbcMesh.setMatrixAt(i, dummy.matrix);
    }
    rbcMesh.instanceMatrix.needsUpdate = true;

    const activeCount = Math.round(8 + (particleCount - 8) * load);
    for (let i = 0; i < particleCount; i++) {
      if (i >= activeCount) {
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        pMesh.setMatrixAt(i, dummy.matrix);
        continue;
      }
      const s1 = frac(i * 0.417), s2 = frac(i * 0.789);
      const u = frac(s1 + time * (0.14 + 0.07 * s2 + 0.08 * load));
      const t = 0.12 + u * 0.76;
      const { p, N, B } = spineFrame(t);
      const a = s2 * TAU + time * (0.38 + 0.25 * s1);
      const r = 0.08 + 0.12 * frac(i * 0.233);
      const bumpZone = Math.exp(-Math.pow((t - 0.54) / 0.17, 2)) * cushionAmt;
      dummy.position.copy(p)
        .addScaledVector(N, Math.cos(a) * r)
        .addScaledVector(B, Math.sin(a) * r + bumpZone * 0.11);
      const edgeFade = Math.min(1, u / 0.06, (1 - u) / 0.06);
      const sc = (0.68 + 0.48 * s1) * Math.max(0.01, edgeFade);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      pMesh.setMatrixAt(i, dummy.matrix);
    }
    pMesh.instanceMatrix.needsUpdate = true;
  },
};
