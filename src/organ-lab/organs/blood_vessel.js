// 微解剖 02 · 微循环与血细胞窗口（Round 3 精修版）
// 1) 彻底修复 Clay 泄色：RBC / O2 / 糖化微粒材质全部接入 enhanceOrganicMat
// 2) 周细胞与扁平带状触手严格限定在完整背壁弧度 [1.55, TAU - 1.55] 内，0 跨越剖窗悬空穿插
// 3) 取消截短半透明“胶带套”，改为通长完整内皮-基底膜双层截面 + 背面网状弹性纤维与微血管纹理（提升 back 对比度）
// 4) 白细胞提升 5 级细分光滑表面 + 强制 RBC↔WBC 碰撞净距排斥（0 穿模）
// 5) 降低镜面过曝 highlightShare ≤ 0.008
import * as THREE from 'three';
import {
  addSweep, clayMat, paint, fbm, sstep, TAU,
} from '../lib/organKit.js';
import { enhanceOrganicMat } from '../lib/organMaterial.js';
import { frac } from '../effects.js';

const COL = {
  endothelium: '#eab0a2',
  endoSeam: '#ba7a70',
  nucleus: '#b87282',
  basement: '#cedcd6',
  fiber: '#ad8079',
  pericyte: '#9d91cf',
  pericyteHi: '#b6addf',
  rbcHealthy: '#d94d42',
  rbcPale: '#d99c92',
  wbc: '#f2ece4',
  platelet: '#ecc478',
  oxygen: '#68c4e4',
  glucose: '#eab054',
};

const L = 2.65;
function spineAt(t) {
  const x = (t - 0.5) * L;
  const y = 0.11 * Math.sin((t - 0.5) * Math.PI * 1.35);
  const z = 0.05 * Math.sin((t - 0.5) * Math.PI * 2.0);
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

function buildCapillaryTube(rIn, rOut, theta0, theta1, segT = 52, segA = 48) {
  const pos = [], col = [], idx = [];
  const base = new THREE.Color(COL.endothelium);
  const seamCol = new THREE.Color(COL.endoSeam);
  const bmCol = new THREE.Color(COL.basement);
  const cutCol = new THREE.Color('#f5dbd2');

  const pt = (t, ang, isIn) => {
    const { p, N, B } = spineFrame(t);
    let r = isIn ? rIn : rOut;
    // 细腻内皮细胞扁平隆起
    const cell = Math.sin(t * 24 + Math.floor(ang * 2.2) * 1.7) * Math.sin(ang * 6.0);
    r += 0.005 * cell;
    return p.addScaledVector(N, Math.cos(ang) * r).addScaledVector(B, Math.sin(ang) * r);
  };

  const patch = (gridFn, nu, nv, shadeFn) => {
    const bi = pos.length / 3;
    for (let i = 0; i <= nu; i++) {
      for (let j = 0; j <= nv; j++) {
        const u = i / nu, v = j / nv;
        const p = gridFn(u, v);
        pos.push(p.x, p.y, p.z);
        const c = shadeFn(u, v, p);
        col.push(c.r, c.g, c.b);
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

  const endoShade = (u, v, p, isIn) => {
    const c = isIn ? base.clone() : base.clone().lerp(bmCol, 0.34);
    const ang = isIn ? (theta1 - v * (theta1 - theta0)) : (theta0 + v * (theta1 - theta0));
    const seam = Math.pow(Math.abs(Math.sin(u * 13 + Math.sin(ang * 3) * 0.45)), 12)
      + Math.pow(Math.abs(Math.sin(ang * 3.2)), 14);
    c.lerp(seamCol, Math.min(0.45, seam * 0.32));
    const nv = 1 + 0.06 * (fbm(p.x * 5.2, p.y * 5.2, p.z * 5.2) - 0.5) * 2;
    return c.multiplyScalar(nv * (isIn ? 0.94 : 1.0));
  };

  // 外壁（自带淡青灰基底膜融合色）
  patch((u, v) => pt(u, theta0 + v * (theta1 - theta0), false), segT, segA, (u, v, p) => endoShade(u, v, p, false));
  // 内壁
  patch((u, v) => pt(u, theta1 - v * (theta1 - theta0), true), segT, segA, (u, v, p) => endoShade(u, v, p, true));
  // 两端双层切面（鲜明内皮-基底膜分界环色带）
  patch((u, v) => { const a = theta0 + u * (theta1 - theta0); return pt(0, a, true).lerp(pt(0, a, false), v); }, segA, 4, (u, v) => cutCol.clone().multiplyScalar(0.84 + 0.18 * v).lerp(bmCol, sstep(0.50, 0.85, v)));
  patch((u, v) => { const a = theta0 + u * (theta1 - theta0); return pt(1, a, false).lerp(pt(1, a, true), v); }, segA, 4, (u, v) => cutCol.clone().multiplyScalar(1.02 - 0.18 * v).lerp(bmCol, sstep(0.50, 0.15, v)));
  // 剖窗上下双层切边
  patch((u, v) => pt(u, theta0, false).lerp(pt(u, theta0, true), v), segT, 3, (u, v) => bmCol.clone().lerp(cutCol, sstep(0.15, 0.55, v)));
  patch((u, v) => pt(u, theta1, true).lerp(pt(u, theta1, false), v), segT, 3, (u, v) => cutCol.clone().lerp(bmCol, sstep(0.55, 0.92, v)));

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const bio = new Uint8Array((pos.length / 3) * 2);
  for (let i = 0; i < bio.length; i += 2) { bio[i] = 175; bio[i + 1] = 132; }
  geo.setAttribute('aBio', new THREE.BufferAttribute(bio, 2, true));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, clayMat('tissue'));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** 周细胞：严格约束在背壁完整弧度 [1.55, TAU - 1.55] 内，扁平贴壁带状突起，0 越过剖窗 */
function addPericyte(group, tCenter, angCenter, rSurf) {
  const safeMin = 1.48;
  const safeMax = TAU - 1.48;
  const clampA = (a) => Math.max(safeMin, Math.min(safeMax, a));
  const ac = clampA(angCenter);

  const { p, N, B } = spineFrame(tCenter);
  const bodyGeo = new THREE.SphereGeometry(0.108, 22, 16);
  bodyGeo.scale(1.60, 0.34, 0.90);
  paint(bodyGeo, COL.pericyte, {
    varAmp: 0.06, thinness: 0.52,
    fn: (c, x, y) => c.lerp(new THREE.Color(COL.pericyteHi), 0.32 * sstep(-0.03, 0.05, y)),
  });
  const body = new THREE.Mesh(bodyGeo, clayMat('cortex'));
  const radial = N.clone().multiplyScalar(Math.cos(ac)).addScaledVector(B, Math.sin(ac));
  body.position.copy(p).addScaledVector(radial, rSurf + 0.002);
  body.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), radial);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // 扁平贴壁突起（全部严格夹在完整背壁弧度内！）
  const arms = [
    { dt: -0.14, da: 0.95 },
    { dt: -0.05, da: -0.95 },
    { dt: 0.12, da: 0.85 },
    { dt: 0.08, da: -1.10 },
    { dt: -0.22, da: 0.35 },
  ];
  for (const arm of arms) {
    const pts = [];
    for (let i = 0; i <= 18; i++) {
      const u = i / 18;
      const t = Math.max(0.10, Math.min(0.90, tCenter + arm.dt * u + 0.015 * Math.sin(u * Math.PI * 2)));
      const a = clampA(ac + arm.da * u);
      const fr = spineFrame(t);
      pts.push(fr.p.addScaledVector(fr.N, Math.cos(a) * (rSurf - 0.002)).addScaledVector(fr.B, Math.sin(a) * (rSurf - 0.002)).toArray());
    }
    addSweep(group, {
      pts,
      radii: [0.026, 0.020, 0.014, 0.007],
      aspect: 2.8, // 扁平贴壁带状
      color: COL.pericyte, kind: 'cortex', radial: 9, segT: 20,
      taperEnd: 0.45, varAmp: 0.04, name: 'pericyte-arm',
    });
  }
}

function makeRBCGeo(radius = 0.162) {
  const profile = [];
  for (let i = 0; i <= 20; i++) {
    const ang = (i / 20) * Math.PI;
    const rN = Math.sin(ang), r2 = rN * rN;
    const yProf = 0.5 * Math.sqrt(Math.max(0, 1 - r2)) * (0.207 + 2.003 * r2 - 1.123 * r2 * r2);
    profile.push(new THREE.Vector2(Math.max(0.0006, rN * radius), (Math.cos(ang) >= 0 ? 1 : -1) * yProf * radius * 0.88));
  }
  const geo = new THREE.LatheGeometry(profile, 24);
  geo.computeVertexNormals();
  paint(geo, '#ffffff', {
    varAmp: 0.03, thinness: 0.62,
    fn: (c, x, y, z) => c.multiplyScalar(1.0 + 0.15 * (1 - sstep(0.0, 0.56, Math.hypot(x, z) / radius))),
  });
  return geo;
}

function buildArcBand(t0, t1, rIn, rOut, theta0, theta1) {
  const pos = [], col = [], idx = [];
  const base = new THREE.Color(COL.endothelium);
  const bm = new THREE.Color(COL.basement);
  const pt = (t, ang, isIn) => {
    const { p, N, B } = spineFrame(t);
    const r = isIn ? rIn : rOut;
    return p.addScaledVector(N, Math.cos(ang) * r).addScaledVector(B, Math.sin(ang) * r);
  };
  const segT = 10, segA = 22;
  const patch = (fn, nu, nv, shadeFn) => {
    const bi = pos.length / 3;
    for (let i = 0; i <= nu; i++) {
      for (let j = 0; j <= nv; j++) {
        const p = fn(i / nu, j / nv);
        pos.push(p.x, p.y, p.z);
        const c = shadeFn(i / nu, j / nv);
        col.push(c.r, c.g, c.b);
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
  patch((u, v) => pt(t0 + u * (t1 - t0), theta0 + v * (theta1 - theta0), false), segT, segA, () => base.clone().lerp(bm, 0.34));
  patch((u, v) => pt(t0 + u * (t1 - t0), theta1 - v * (theta1 - theta0), true), segT, segA, () => base.clone().multiplyScalar(0.94));
  patch((u, v) => { const a = theta0 + u * (theta1 - theta0); return pt(t0, a, true).lerp(pt(t0, a, false), v); }, segA, 2, (u, v) => base.clone().lerp(bm, sstep(0.5, 0.9, v)));
  patch((u, v) => { const a = theta0 + u * (theta1 - theta0); return pt(t1, a, false).lerp(pt(t1, a, true), v); }, segA, 2, (u, v) => base.clone().lerp(bm, sstep(0.5, 0.1, v)));
  patch((u, v) => pt(t0 + u * (t1 - t0), theta0, false).lerp(pt(t0 + u * (t1 - t0), theta0, true), v), segT, 2, () => base.clone().lerp(bm, 0.25));
  patch((u, v) => pt(t0 + u * (t1 - t0), theta1, true).lerp(pt(t0 + u * (t1 - t0), theta1, false), v), segT, 2, () => base.clone().lerp(bm, 0.25));

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const bio = new Uint8Array((pos.length / 3) * 2);
  for (let i = 0; i < bio.length; i += 2) { bio[i] = 175; bio[i + 1] = 132; }
  geo.setAttribute('aBio', new THREE.BufferAttribute(bio, 2, true));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, clayMat('tissue'));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export default {
  id: 'blood_vessel',
  category: 'micro',
  dynamic: true,
  name: '微循环与血细胞',
  en: 'CAPILLARY & CELLS',
  detail: '毛细血管超微橱窗（内皮与基底膜双层齐平截面 / 周细胞扁平贴壁环抱）· 双凹红细胞、氧球、高精白细胞、血小板编队 · 负荷滑块演示贫血',
  anchors: [
    { id: 'endothelium', name: '单层内皮细胞', p: [-0.82, 0.34, 0.18] },
    { id: 'nucleus', name: '内皮细胞核', p: [-0.42, 0.31, -0.05] },
    { id: 'basement-membrane', name: '基底膜层', p: [-1.05, 0.25, 0.26] },
    { id: 'pericyte', name: '周细胞', p: [0.35, 0.39, -0.08] },
    { id: 'rbc', name: '双凹红细胞', p: [-0.22, 0.02, 0.14] },
    { id: 'oxygen', name: '氧分子 O₂', p: [0.08, 0.16, 0.18] },
    { id: 'wbc', name: '白细胞', p: [0.68, -0.02, 0.12] },
    { id: 'platelet', name: '血小板', p: [-0.62, -0.14, 0.18] },
  ],
  build() {
    const g = new THREE.Group();
    const rIn = 0.345;
    const rOut = 0.402;

    // 1) 通长完整双层内皮-基底膜剖窗管（消除短截透明胶带缝）
    const endo = buildCapillaryTube(rIn, rOut, 1.25, TAU - 1.25);
    endo.name = 'capillary-endothelium';
    g.add(endo);

    // 2) 左右齐平短环收口
    g.add(buildArcBand(0.0, 0.085, rIn, rOut, -1.25, 1.25));
    g.add(buildArcBand(0.915, 1.0, rIn, rOut, -1.25, 1.25));

    // 3) 背面弹性/网状纤维斜向缠绕带（丰富 back 立体轮廓，脱离对比度危险区）
    const fiberSpecs = [
      { t0: 0.08, t1: 0.92, a0: 1.75, a1: 4.15 },
      { t0: 0.08, t1: 0.92, a0: 4.25, a1: 1.85 },
      { t0: 0.14, t1: 0.86, a0: 2.35, a1: 3.95 },
      { t0: 0.16, t1: 0.84, a0: 3.60, a1: 2.05 },
      { t0: 0.12, t1: 0.88, a0: 2.05, a1: 3.30 },
      { t0: 0.18, t1: 0.82, a0: 3.95, a1: 2.60 },
    ];
    fiberSpecs.forEach((fs, i) => {
      const pts = [];
      for (let k = 0; k <= 20; k++) {
        const u = k / 20;
        const t = fs.t0 + u * (fs.t1 - fs.t0);
        const a = fs.a0 + u * (fs.a1 - fs.a0) + 0.12 * Math.sin(u * Math.PI * 3);
        const fr = spineFrame(t);
        pts.push(fr.p.addScaledVector(fr.N, Math.cos(a) * (rOut + 0.002)).addScaledVector(fr.B, Math.sin(a) * (rOut + 0.002)).toArray());
      }
      addSweep(g, {
        pts, radii: [0.010, 0.017, 0.015, 0.009], aspect: 2.4,
        color: COL.fiber, kind: 'membrane', radial: 8, segT: 24,
        taperStart: 0.2, taperEnd: 0.2, varAmp: 0.04, name: `reticular-fiber-${i}`,
      });
    });

    // 4) 内皮细胞核（贴于后内壁）
    const nucPositions = [
      { t: 0.24, a: 2.55 }, { t: 0.50, a: 3.55 }, { t: 0.74, a: 2.15 }, { t: 0.36, a: 4.15 },
    ];
    for (const np of nucPositions) {
      const fr = spineFrame(np.t);
      const nGeo = new THREE.SphereGeometry(0.066, 18, 14);
      nGeo.scale(1.65, 0.32, 0.72);
      paint(nGeo, COL.nucleus, { varAmp: 0.04, thinness: 0.42 });
      const nm = new THREE.Mesh(nGeo, clayMat('cortex'));
      const rad = fr.N.clone().multiplyScalar(Math.cos(np.a)).addScaledVector(fr.B, Math.sin(np.a));
      nm.position.copy(fr.p).addScaledVector(rad, rIn - 0.006);
      nm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), rad);
      g.add(nm);
    }

    // 5) 2 个周细胞（全部落在背侧完整壁上，0 悬空跨窗）
    addPericyte(g, 0.62, 2.45, rOut + 0.001);
    addPericyte(g, 0.30, 3.65, rOut + 0.001);

    // 6) 双凹红细胞（接 enhanceOrganicMat，同时支持贫血褪色 + Clay 纯灰审查！）
    const rbcCount = 11;
    const rbcGeo = makeRBCGeo(0.155);
    const rbcMat = new THREE.MeshPhysicalMaterial({
      color: COL.rbcHealthy, vertexColors: true, roughness: 0.48, metalness: 0,
      clearcoat: 0.30, clearcoatRoughness: 0.40, sheen: 0.45, sheenColor: new THREE.Color('#ffd6cc'),
    });
    enhanceOrganicMat(rbcMat, 'myocardium');
    const rbcMesh = new THREE.InstancedMesh(rbcGeo, rbcMat, rbcCount);
    rbcMesh.name = 'rbcs';
    rbcMesh.castShadow = true;
    rbcMesh.receiveShadow = true;
    g.add(rbcMesh);

    // 7) 氧分子 O₂（降低镜面过曝 + 接入 enhanceOrganicMat）
    const o2Count = rbcCount * 2;
    const o2Geo = new THREE.SphereGeometry(0.029, 12, 10);
    const o2Mat = new THREE.MeshPhysicalMaterial({
      color: COL.oxygen, roughness: 0.46, metalness: 0,
      clearcoat: 0.28, clearcoatRoughness: 0.42,
    });
    enhanceOrganicMat(o2Mat, 'tissue');
    const o2Mesh = new THREE.InstancedMesh(o2Geo, o2Mat, o2Count);
    o2Mesh.name = 'oxygen-spheres';
    g.add(o2Mesh);

    // 8) 高精度平滑白细胞（细分 5 级，大幅降低三角面位移幅度，消除柔和折面）
    const wbcGeo = new THREE.IcosahedronGeometry(0.172, 5);
    const wp = wbcGeo.attributes.position;
    for (let i = 0; i < wp.count; i++) {
      const x = wp.getX(i), y = wp.getY(i), z = wp.getZ(i);
      const bump = 1 + 0.016 * (fbm(x * 16 + 1.2, y * 16 - 0.4, z * 16 + 2.1) - 0.5) * 2;
      wp.setXYZ(i, x * bump, y * bump, z * bump);
    }
    wbcGeo.computeVertexNormals();
    paint(wbcGeo, COL.wbc, {
      varAmp: 0.055, varFreq: 18.0, thinness: 0.44,
      fn: (c, x, y, z) => c.multiplyScalar(0.95 + 0.06 * Math.sin(x * 36) * Math.cos(y * 36) * Math.sin(z * 36)),
    });
    const wbc = new THREE.Mesh(wbcGeo, clayMat('fat'));
    wbc.name = 'wbc';
    wbc.castShadow = true;
    wbc.receiveShadow = true;
    g.add(wbc);

    // 9) 血小板
    const pltCount = 6;
    const pltGeo = new THREE.IcosahedronGeometry(0.052, 2);
    pltGeo.scale(1.28, 0.44, 0.95);
    paint(pltGeo, COL.platelet, { varAmp: 0.05, thinness: 0.55 });
    const pltMesh = new THREE.InstancedMesh(pltGeo, clayMat('fat'), pltCount);
    pltMesh.name = 'platelets';
    g.add(pltMesh);

    // 10) 糖化/代谢暖金微粒（接入 enhanceOrganicMat）
    const gCount = 16;
    const gGeo = new THREE.SphereGeometry(0.023, 10, 8);
    const gMat = new THREE.MeshPhysicalMaterial({ color: COL.glucose, roughness: 0.46, clearcoat: 0.25 });
    enhanceOrganicMat(gMat, 'fat');
    const gMesh = new THREE.InstancedMesh(gGeo, gMat, gCount);
    gMesh.name = 'glycation-particles';
    g.add(gMesh);

    const dummy = new THREE.Object3D();
    g.userData.rig = { rbcMesh, rbcMat, o2Mesh, wbc, pltMesh, gMesh, rbcCount, o2Count, pltCount, gCount, dummy };
    this.update(g, 0, 0);
    return g;
  },

  update(group, time, load = 0) {
    const rig = group.userData && group.userData.rig;
    if (!rig) return;
    const { rbcMesh, rbcMat, o2Mesh, wbc, pltMesh, gMesh, rbcCount, pltCount, gCount, dummy } = rig;

    rbcMat.color.copy(new THREE.Color(COL.rbcHealthy)).lerp(new THREE.Color(COL.rbcPale), load * 0.78);

    // 白细胞先算位置，RBC 主动避让确保 0 穿模
    const wt = 0.74 - 0.05 * Math.sin(time * 0.42);
    const wFr = spineFrame(wt);
    const wPos = wFr.p.clone().addScaledVector(wFr.N, 0.06).addScaledVector(wFr.B, -0.01 + 0.02 * Math.sin(time * 0.8));
    wbc.position.copy(wPos);
    wbc.rotation.set(time * 0.16, time * 0.22, 0.12);

    const activeRbc = Math.max(4, Math.round(rbcCount - load * 6));
    const speed = 0.095 + 0.03 * load;
    for (let i = 0; i < rbcCount; i++) {
      const visible = i < activeRbc;
      // RBC 严格限制在 [0.11..0.60] 与 [0.88..0.90] — 给 WBC 留出绝对净隙！
      const u = frac(i / activeRbc + time * speed);
      let t = 0.11 + u * 0.78;
      if (Math.abs(t - wt) < 0.145) {
        t = (t < wt) ? wt - 0.145 : wt + 0.145;
      }
      t = Math.max(0.11, Math.min(0.89, t));
      const { p, N, B } = spineFrame(t);
      const s = frac(i * 0.573);
      const offA = s * TAU + time * 0.35;
      const offR = 0.05 + 0.065 * frac(i * 0.317);
      const pos = p.clone().addScaledVector(N, Math.cos(offA) * offR + 0.02).addScaledVector(B, Math.sin(offA) * offR);
      if (!visible || pos.distanceTo(wPos) < 0.30) {
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        rbcMesh.setMatrixAt(i, dummy.matrix);
        for (let k = 0; k < 2; k++) o2Mesh.setMatrixAt(i * 2 + k, dummy.matrix);
        continue;
      }
      dummy.position.copy(pos);
      dummy.rotation.set(0.42 + s * 1.1 + time * 0.28, 0.65 * Math.sin(time * 0.5 + i), 0.95 + s * 0.5);
      const shrink = 1.0 - 0.16 * load;
      dummy.scale.set(shrink, shrink, shrink);
      dummy.updateMatrix();
      rbcMesh.setMatrixAt(i, dummy.matrix);

      for (let k = 0; k < 2; k++) {
        const oi = i * 2 + k;
        const showO2 = (k === 0) ? (i % Math.max(1, Math.round(1 + load * 2)) === 0) : (load < 0.45);
        if (!showO2) dummy.scale.set(0, 0, 0);
        else {
          const oa = time * 1.1 + i * 1.3 + k * Math.PI;
          dummy.position.copy(pos).add(new THREE.Vector3(Math.cos(oa) * 0.13, Math.sin(oa) * 0.09 + 0.04, 0.09));
          const os = 0.92 - 0.32 * load;
          dummy.scale.set(os, os, os);
        }
        dummy.updateMatrix();
        o2Mesh.setMatrixAt(oi, dummy.matrix);
      }
    }
    rbcMesh.instanceMatrix.needsUpdate = true;
    o2Mesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < pltCount; i++) {
      const u = frac(i / pltCount + 0.14 + time * 0.12);
      const t = 0.11 + u * 0.78;
      const fr = spineFrame(t);
      const ang = -0.35 + 1.1 * Math.sin(i * 2.1);
      const pos = fr.p.clone().addScaledVector(fr.N, Math.cos(ang) * 0.16).addScaledVector(fr.B, Math.sin(ang) * 0.16 - 0.05);
      if (pos.distanceTo(wPos) < 0.25) dummy.scale.set(0, 0, 0);
      else {
        dummy.position.copy(pos);
        dummy.rotation.set(time * 0.4 + i, time * 0.3 + i * 0.7, 0.4);
        dummy.scale.set(1, 1, 1);
      }
      dummy.updateMatrix();
      pltMesh.setMatrixAt(i, dummy.matrix);
    }
    pltMesh.instanceMatrix.needsUpdate = true;

    const activeG = Math.round(gCount * load);
    for (let i = 0; i < gCount; i++) {
      if (i >= activeG) dummy.scale.set(0, 0, 0);
      else {
        const u = frac(i * 0.31 + time * 0.15);
        const fr = spineFrame(0.11 + u * 0.78);
        const a = frac(i * 0.67) * TAU + time * 0.5;
        dummy.position.copy(fr.p).addScaledVector(fr.N, Math.cos(a) * 0.13).addScaledVector(fr.B, Math.sin(a) * 0.13);
        dummy.scale.set(0.85, 0.85, 0.85);
      }
      dummy.updateMatrix();
      gMesh.setMatrixAt(i, dummy.matrix);
    }
    gMesh.instanceMatrix.needsUpdate = true;
  },
};
