// P1 生理/负荷叠加层（移植自 Organ Lab v2：liver 脂肪肝、heart/lungs 肺动脉高压联动）
// 所有动效均为时间 t 的纯函数（零随机数），与 organ-lab 的 updateState 逻辑一致。
import * as THREE from 'three';
import { enhanceOrganicMat } from './organMaterial.js';

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const frac = (x) => x - Math.floor(x);
const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

export function beatWave(t, bpm = 62) {
  const ph = frac((t * bpm) / 60);
  const g = (c, w) => Math.exp(-Math.pow((ph - c) / w, 2));
  return g(0.10, 0.055) + 0.42 * g(0.34, 0.062);
}
export const phBpm = (load = 0) => 62 + 52 * load;
export const PH_DELAY = { trunk: 0.04, bifurcation: 0.10, hilum: 0.15, distal: 0.24 };
export function phPulse(time, load = 0, delay = 0) { return beatWave(time - delay, phBpm(load)); }
export function phTravel(time, load = 0, offset = 0) { return frac(time * (phBpm(load) / 60) * 0.85 + offset); }
const _cMid = new THREE.Color(0xffc05e);
const _cHigh = new THREE.Color(0xff9352);
export function phTint(load = 0, target) {
  if (load < 0.5) target.setHex(0x7fb4ea).lerp(_cMid, load * 2);
  else target.copy(_cMid).lerp(_cHigh, (load - 0.5) * 2);
  return target;
}

// ---------- SDF 数学工具（供肺表面投影用；取自 organ-lab heartSdf / organKit） ----------
function smin(a, b, k) { const h = Math.max(0, Math.min(1, 0.5 + 0.5 * (b - a) / k)); return b + (a - b) * h - k * h * (1 - h); }
function smax(a, b, k) { const h = Math.max(0, Math.min(1, 0.5 + 0.5 * (a - b) / k)); return b + (a - b) * h + k * h * (1 - h); }
function sdEllipsoid(px, py, pz, cx, cy, cz, rx, ry, rz) {
  const x = (px - cx) / rx, y = (py - cy) / ry, z = (pz - cz) / rz;
  const k0 = Math.sqrt(x * x + y * y + z * z);
  const x2 = x / rx, y2 = y / ry, z2 = z / rz;
  const k1 = Math.sqrt(x2 * x2 + y2 * y2 + z2 * z2);
  return k1 < 1e-6 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
}
function sdRoundCone(px, py, pz, ax, ay, az, bx, by, bz, r1, r2) {
  const bax = bx - ax, bay = by - ay, baz = bz - az;
  const l2 = bax * bax + bay * bay + baz * baz;
  const rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2;
  const pax = px - ax, pay = py - ay, paz = pz - az;
  const y = pax * bax + pay * bay + paz * baz;
  const z = y - l2;
  const qx = pax * l2 - bax * y, qy = pay * l2 - bay * y, qz = paz * l2 - baz * y;
  const x2 = qx * qx + qy * qy + qz * qz;
  const y2 = y * y * l2, z2 = z * z * l2;
  const k = Math.sign(rr) * rr * rr * x2;
  if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
  if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
  return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}
function hash3(x, y, z) { const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453123; return n - Math.floor(n); }
function vnoise(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), uz = fz * fz * (3 - 2 * fz);
  const c000 = hash3(ix, iy, iz), c100 = hash3(ix + 1, iy, iz);
  const c010 = hash3(ix, iy + 1, iz), c110 = hash3(ix + 1, iy + 1, iz);
  const c001 = hash3(ix, iy, iz + 1), c101 = hash3(ix + 1, iy, iz + 1);
  const c011 = hash3(ix, iy + 1, iz + 1), c111 = hash3(ix + 1, iy + 1, iz + 1);
  const x00 = c000 + (c100 - c000) * ux, x10 = c010 + (c110 - c010) * ux;
  const x01 = c001 + (c101 - c001) * ux, x11 = c011 + (c111 - c011) * ux;
  const y0 = x00 + (x10 - x00) * uy, y1 = x01 + (x11 - x01) * uy;
  return y0 + (y1 - y0) * uz;
}
function fbm(x, y, z) {
  return (vnoise(x, y, z) * 0.57 + vnoise(x * 2.03 + 11.3, y * 2.03 - 7.1, z * 2.03 + 3.7) * 0.29 +
    vnoise(x * 4.01 - 4.2, y * 4.01 + 9.4, z * 4.01 - 1.3) * 0.14);
}
function radiusAt(radii, u) {
  const f = u * (radii.length - 1);
  const i = Math.min(radii.length - 2, Math.floor(f));
  return radii[i] + (radii[i + 1] - radii[i]) * (f - i);
}

const VESSELS = {
  pulmonaryTrunk: {
    pts: [[0.14, 0.34, 0.42], [0.18, 0.66, 0.43], [0.24, 0.98, 0.39], [0.34, 1.32, 0.24], [0.48, 1.58, 0.02]],
    radii: [0.42, 0.345, 0.295, 0.255, 0.23],
    cutStart: false, cutEnd: false,
  },
  lpa: {
    pts: [[0.5, 1.6, 0.0], [0.74, 1.67, -0.08], [1.02, 1.62, -0.2], [1.3, 1.52, -0.34]],
    radii: [0.2, 0.185, 0.17, 0.16],
    cutStart: false, cutEnd: true,
  },
  rpa: {
    pts: [[0.5, 1.6, 0.0], [0.18, 1.66, -0.04], [-0.3, 1.6, -0.12], [-0.78, 1.5, -0.2], [-1.1, 1.42, -0.26]],
    radii: [0.2, 0.185, 0.17, 0.16, 0.15],
    cutStart: false, cutEnd: true,
  },
};

// ================= 心脏：右心-肺动脉高压联动 =================
function initHeartRig(group) {
    const rig = new THREE.Group();
    rig.name = 'ph-pressure-rings';
    rig.visible = false;

    const ptDef = VESSELS.pulmonaryTrunk;
    const trunkCurve = new THREE.CatmullRomCurve3(
      ptDef.pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
      false, 'centripetal',
    );
    const lpaCurve = new THREE.CatmullRomCurve3(
      VESSELS.lpa.pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
      false, 'centripetal',
    );
    const rpaCurve = new THREE.CatmullRomCurve3(
      VESSELS.rpa.pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
      false, 'centripetal',
    );
    const zAxis = new THREE.Vector3(0, 0, 1);

    // 1) 肺动脉干高压扩张半透明外晕袖（沿肺动脉干 [0.16..0.94] 柔和渐变包裹，零底部锯齿切边）
    const sleevePts = [];
    for (let k = 0; k <= 12; k++) sleevePts.push(trunkCurve.getPointAt(0.16 + (k / 12) * 0.78));
    const sleeveCurve = new THREE.CatmullRomCurve3(sleevePts, false, 'centripetal');
    const sSegs = 24, sRad = 18;
    const sleeveGeo = new THREE.TubeGeometry(sleeveCurve, sSegs, 1.0, sRad, false);
    const sPos = sleeveGeo.attributes.position;
    const sCenters = [];
    for (let i = 0; i <= sSegs; i++) sCenters.push(sleeveCurve.getPointAt(i / sSegs));
    for (let i = 0; i <= sSegs; i++) {
      const f = i / sSegs;
      const u = 0.16 + f * 0.78;
      // 两端略微收紧贴入管壁避免硬切阶梯
      const taper = Math.sin(Math.PI * f);
      const r = radiusAt(ptDef.radii, u) + 0.012 + 0.026 * taper;
      const c = sCenters[i];
      for (let j = 0; j <= sRad; j++) {
        const idx = i * (sRad + 1) + j;
        sPos.setXYZ(
          idx,
          c.x + (sPos.getX(idx) - c.x) * r,
          c.y + (sPos.getY(idx) - c.y) * r,
          c.z + (sPos.getZ(idx) - c.z) * r,
        );
      }
    }
    sleeveGeo.computeVertexNormals();
    const sleeveMat = new THREE.MeshPhysicalMaterial({
      color: '#ffc05e', emissive: '#ff9d3b', emissiveIntensity: 0.25,
      roughness: 0.35, clearcoat: 0.40, transparent: true, opacity: 0.22, depthWrite: false,
    });
    enhanceOrganicMat(sleeveMat, 'vessel');
    const sleeve = new THREE.Mesh(sleeveGeo, sleeveMat);
    sleeve.name = 'pulmonary-trunk-distension';
    rig.add(sleeve);

    // 2) 4 道严格垂直于肺动脉干切线的前传压力波环（自右室流出道动脉圆锥一路向上推进至分叉口）
    const ringCount = 4;
    const trunkRings = [];
    for (let i = 0; i < ringCount; i++) {
      const rMat = new THREE.MeshPhysicalMaterial({
        color: '#ffd27a', emissive: '#ff9b3d', emissiveIntensity: 0.42,
        roughness: 0.24, clearcoat: 0.55, transparent: true, opacity: 0.85, depthWrite: false,
      });
      enhanceOrganicMat(rMat, 'gloss');
      const mesh = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.095, 12, 36), rMat);
      mesh.name = `ph-trunk-ring-${i}`;
      rig.add(mesh);
      trunkRings.push({ mesh, mat: rMat, offset: i / ringCount });
    }

    // 3) 左/右肺动脉分叉口压力袖环（相位滞后于主干，直接衔接 lungs.js 的双侧肺门波环）
    const makeBranchRing = (curve, radii, u, name) => {
      const pos = curve.getPointAt(u);
      const tan = curve.getTangentAt(u).normalize();
      const baseR = radiusAt(radii, u) + 0.045;
      const mat = new THREE.MeshPhysicalMaterial({
        color: '#ffbe5e', emissive: '#ff943a', emissiveIntensity: 0.35,
        roughness: 0.26, clearcoat: 0.48, transparent: true, opacity: 0.80, depthWrite: false,
      });
      enhanceOrganicMat(mat, 'gloss');
      const mesh = new THREE.Mesh(new THREE.TorusGeometry(baseR, 0.028, 10, 28), mat);
      mesh.name = name;
      mesh.position.copy(pos);
      mesh.quaternion.setFromUnitVectors(zAxis, tan);
      rig.add(mesh);
      return { mesh, mat };
    };
    const lpaRing = makeBranchRing(lpaCurve, VESSELS.lpa.radii, 0.42, 'ph-lpa-ring');
    const rpaRing = makeBranchRing(rpaCurve, VESSELS.rpa.radii, 0.38, 'ph-rpa-ring');

    // 4) 右心室/动脉圆锥前壁羽化暖晕（单枚径向柔光 Sprite，彻底消除 3 枚硬边橙色圆盘遮挡冠脉！）
    const rvCanvas = document.createElement('canvas');
    rvCanvas.width = rvCanvas.height = 128;
    const rg = rvCanvas.getContext('2d');
    const rGrad = rg.createRadialGradient(64, 64, 0, 64, 64, 64);
    rGrad.addColorStop(0.0, 'rgba(255, 200, 108, 0.56)');
    rGrad.addColorStop(0.45, 'rgba(255, 168, 78, 0.22)');
    rGrad.addColorStop(1.0, 'rgba(255, 152, 68, 0.0)');
    rg.fillStyle = rGrad;
    rg.fillRect(0, 0, 128, 128);
    const rvTex = new THREE.CanvasTexture(rvCanvas);
    rvTex.colorSpace = THREE.SRGBColorSpace;
    const rvMat = new THREE.SpriteMaterial({
      map: rvTex, color: '#ffbe62', transparent: true, opacity: 0.0,
      blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false,
    });
    const rvGlow = new THREE.Sprite(rvMat);
    rvGlow.position.set(-0.18, 0.16, 0.72);
    rvGlow.scale.set(1.05, 1.05, 1);
    rvGlow.renderOrder = 14;
    rig.add(rvGlow);

    group.add(rig);
    group.userData.stateRig = {
      rig, trunkCurve, ptRadii: ptDef.radii, zAxis,
      sleeve, sleeveMat, trunkRings, lpaRing, rpaRing, rvGlow, rvMat,
      tmpCol: new THREE.Color(),
    };
  }

function updateHeartRig(group, time, load = 0) {
    const sr = group.userData && group.userData.stateRig;
    if (!sr) return;
    const { rig, trunkCurve, ptRadii, zAxis, sleeve, sleeveMat, trunkRings, lpaRing, rpaRing, rvGlow, rvMat, tmpCol } = sr;
    if (load < 0.05) { rig.visible = false; return; }
    rig.visible = true;
    const isClay = false;
    const wRV = phPulse(time, load, 0);
    const wTrunk = phPulse(time, load, PH_DELAY.trunk);
    const wBif = phPulse(time, load, PH_DELAY.bifurcation);
    phTint(load, tmpCol);

    // 主干扩张外晕袖
    sleeveMat.color.copy(tmpCol);
    sleeveMat.emissive.copy(tmpCol);
    sleeveMat.opacity = isClay ? 0.0 : (0.12 + 0.18 * load + 0.08 * load * wTrunk);
    sleeveMat.emissiveIntensity = isClay ? 0.0 : (0.15 + 0.25 * load * wTrunk);
    sleeve.visible = !isClay;

    // 4 道沿肺动脉干严格垂直推进的压力波环（严格限制在肺动脉干暴露段 [0.22..0.95]）
    for (let i = 0; i < trunkRings.length; i++) {
      const tr = trunkRings[i];
      const uRaw = phTravel(time, load, tr.offset);
      const u = 0.22 + uRaw * 0.73;
      const pos = trunkCurve.getPointAt(u);
      const tan = trunkCurve.getTangentAt(u).normalize();
      const baseR = radiusAt(ptRadii, u) + 0.048;
      const env = Math.sin(Math.PI * uRaw);
      const expand = baseR + (0.042 + 0.085 * load) * (0.35 + 0.65 * wTrunk) * env;
      tr.mesh.position.copy(pos);
      tr.mesh.quaternion.setFromUnitVectors(zAxis, tan);
      tr.mesh.scale.set(expand, expand, 0.30 + 0.12 * load);
      tr.mat.color.copy(tmpCol);
      tr.mat.emissive.copy(tmpCol);
      tr.mat.opacity = isClay ? (0.45 * env) : (0.28 + 0.66 * load) * env;
      tr.mat.emissiveIntensity = isClay ? 0.0 : (0.25 + 0.45 * load) * env;
    }

    // 左/右肺动脉分叉口压力袖环（接力至双肺肺门）
    for (const br of [lpaRing, rpaRing]) {
      const s = 0.96 + (0.24 * load) * wBif;
      br.mesh.scale.set(s, s, 1.0);
      br.mat.color.copy(tmpCol);
      br.mat.emissive.copy(tmpCol);
      br.mat.opacity = isClay ? 0.5 : (0.26 + 0.62 * load) * (0.65 + 0.35 * wBif);
      br.mat.emissiveIntensity = isClay ? 0.0 : (0.22 + 0.42 * load) * wBif;
    }

    // 右室前壁/动脉圆锥羽化负荷光晕
    rvGlow.visible = !isClay;
    if (rvGlow.visible) {
      rvMat.color.copy(tmpCol);
      rvMat.opacity = (0.14 + 0.24 * load) * (0.55 + 0.45 * wRV);
      const ps = 0.92 + 0.20 * load * wRV;
      rvGlow.scale.set(1.08 * ps, 1.08 * ps, 1);
    }
  }

// ================= 肝：脂肪肝色调 =================
function initLiverRig(group) {
    // 1) 定位肝实质网格（兼容 prebaked mergeByMaterial：用 R>G*1.12 且排除胆囊盒精准识别肝实质，保护翠绿胆囊）
    let targetMeshes = [];
    group.traverse((o) => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes.color) return;
      if (o.name === 'liver' || (o.material && String(o.material.name || '').includes('parenchyma'))) {
        targetMeshes.push(o);
      }
    });
    if (!targetMeshes.length) {
      let best = null, bestN = 0;
      group.traverse((o) => {
        if (o.isMesh && o.geometry && o.geometry.attributes.color && o.geometry.attributes.position.count > bestN) {
          best = o; bestN = o.geometry.attributes.position.count;
        }
      });
      if (best) targetMeshes = [best];
    }

    const targets = targetMeshes.map((mesh) => {
      const colAttr = mesh.geometry.attributes.color;
      const posAttr = mesh.geometry.attributes.position;
      const isU8 = colAttr.array instanceof Uint8Array;
      const invS = isU8 ? 1 / 255 : 1;
      const baseColors = isU8 ? new Uint8Array(colAttr.array) : new Float32Array(colAttr.array);
      const n = posAttr.count;
      const mask = new Uint8Array(n);
      const marble = new Float32Array(n);
      let lumaSum = 0, lumaCnt = 0;
      for (let i = 0; i < n; i++) {
        const r = baseColors[i * 3] * invS, g = baseColors[i * 3 + 1] * invS;
        const b = baseColors[i * 3 + 2] * invS;
        const x = posAttr.getX(i), y = posAttr.getY(i), z = posAttr.getZ(i);
        // 仅凭健康肝实质红棕特征色（r > g*1.15 && r > b*1.25）精准排除翠绿胆囊、乳白镰状韧带与紫蓝血管，消除胆囊窝矩形残红
        if (r > g * 1.15 && r > b * 1.25) {
          mask[i] = 1;
          lumaSum += 0.2126 * r + 0.7152 * g + 0.0722 * b;
          lumaCnt++;
          const m1 = fbm(x * 2.9 + 1.4, y * 2.9 - 0.8, z * 2.9 + 0.6);
          const m2 = fbm(x * 7.6 - 2.1, y * 7.6 + 1.3, z * 7.6 - 0.9);
          const dome = sstep(-0.68, 0.45, y) * 0.55 + sstep(-0.35, 0.40, z) * 0.45;
          marble[i] = Math.min(1, Math.max(0, 0.22 + 0.58 * m1 + 0.28 * (m2 - 0.5) + 0.22 * dome));
        }
      }
      const meanLuma = lumaCnt > 0 ? lumaSum / lumaCnt : 0.18;
      const baseRough = mesh.material && typeof mesh.material.roughness === 'number' ? mesh.material.roughness : 0.62;
      return { mesh, baseColors, isU8, invS, mask, marble, meanLuma, lumaCount: lumaCnt, baseRough };
    });

    // 目标脂肪肝色板（基于真实教学脂肪肝暖金赭石色，绝不发黑发巧克力的深棕！）
    group.userData.stateRig = {
      targets, lastLoad: -1,
      cSteatDeep: new THREE.Color('#cc8a4e'),
      cSteatMid: new THREE.Color('#e6b262'),
      cSteatHi: new THREE.Color('#f6d784'),
      cTmp: new THREE.Color(),
    };
  }

function updateLiverRig(group, time, load = 0) {
    const sr = group.userData && group.userData.stateRig;
    if (!sr) return;
    const { targets, cSteatMid, cSteatHi, cSteatDeep, cTmp } = sr;
    if (Math.abs(load - sr.lastLoad) <= 0.01 && !(load === 0 && sr.lastLoad !== 0)) return;
    sr.lastLoad = load;
    const blend = Math.min(1, load * 0.96);
    for (const tg of targets) {
      const colAttr = tg.mesh.geometry.attributes.color;
      const arr = colAttr.array;
      const base = tg.baseColors;
      const { isU8, invS, mask, marble } = tg;
      const outS = isU8 ? 255 : 1;
      const invMean = 1 / Math.max(0.05, tg.meanLuma);
      for (let i = 0; i < mask.length; i++) {
        const o = i * 3;
        if (!mask[i] || blend < 0.005) {
          arr[o] = base[o]; arr[o + 1] = base[o + 1]; arr[o + 2] = base[o + 2];
        } else {
          const br = base[o] * invS, bg = base[o + 1] * invS, bb = base[o + 2] * invS;
          const luma = 0.2126 * br + 0.7152 * bg + 0.0722 * bb;
          const aoRatio = Math.min(1.24, Math.max(0.62, luma * invMean));
          const mv = marble[i];
          cTmp.copy(cSteatDeep).lerp(cSteatMid, sstep(0.10, 0.56, mv)).lerp(cSteatHi, sstep(0.56, 0.96, mv));
          cTmp.multiplyScalar(aoRatio);
          const localW = blend * (0.68 + 0.32 * sstep(0.20, 0.85, mv));
          const nr = Math.min(1, Math.max(0, br + (cTmp.r - br) * localW));
          const ng = Math.min(1, Math.max(0, bg + (cTmp.g - bg) * localW));
          const nb = Math.min(1, Math.max(0, bb + (cTmp.b - bb) * localW));
          arr[o] = isU8 ? Math.round(nr * outS) : nr;
          arr[o + 1] = isU8 ? Math.round(ng * outS) : ng;
          arr[o + 2] = isU8 ? Math.round(nb * outS) : nb;
        }
      }
      colAttr.needsUpdate = true;
      if (tg.mesh.material && typeof tg.mesh.material.roughness === 'number' && tg.lumaCount > 100) {
        tg.mesh.material.roughness = tg.baseRough + 0.08 * blend;
      }
    }
  }

// ================= 肺：肺动脉高压（肺门波环 + 肺内小动脉网） =================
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


function initLungsRig(group) {
    const rig = new THREE.Group();
    rig.name = 'hilum-ph-rings';
    rig.visible = false;

    const zAxis = new THREE.Vector3(0, 0, 1);
    // 二分法将肺内动脉控制点精准吸附到肺前表面外 offset，零穿模零悬浮
    const projectLungFront = (sdfFn, x, y, offset = 0.018) => {
      let lo = -0.1, hi = 0.85;
      if (sdfFn(x, y, hi) < 0) return [x, y, hi + offset];
      if (sdfFn(x, y, lo) > 0) return [x, y, 0.25 + offset];
      for (let k = 0; k < 14; k++) {
        const m = (lo + hi) * 0.5;
        if (sdfFn(x, y, m) > 0) hi = m; else lo = m;
      }
      return [x, y, (lo + hi) * 0.5 + offset];
    };

    // 1) 双侧肺内高压动脉树剪影（由肺门向上/中/下叶自然发散，直观体现远端小动脉张力增高与重塑）
    const treeMat = new THREE.MeshPhysicalMaterial({
      color: '#ffbe5e', emissive: '#ff963a', emissiveIntensity: 0.28,
      roughness: 0.32, clearcoat: 0.42, transparent: true, opacity: 0.72, depthWrite: false,
    });
    enhanceOrganicMat(treeMat, 'vessel');

    const makeBranchTube = (pts, r0, r1, name) => {
      const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, 'centripetal');
      const segs = 20, radSeg = 8;
      const geo = new THREE.TubeGeometry(curve, segs, 1.0, radSeg, false);
      const pos = geo.attributes.position;
      const centers = [];
      for (let i = 0; i <= segs; i++) centers.push(curve.getPointAt(i / segs));
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const r = r0 + (r1 - r0) * u;
        const c = centers[i];
        for (let j = 0; j <= radSeg; j++) {
          const idx = i * (radSeg + 1) + j;
          const dx = pos.getX(idx) - c.x, dy = pos.getY(idx) - c.y, dz = pos.getZ(idx) - c.z;
          pos.setXYZ(idx, c.x + dx * r, c.y + dy * r, c.z + dz * r);
        }
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, treeMat);
      mesh.name = name;
      rig.add(mesh);
      return mesh;
    };

    const rB = (pts) => pts.map(([x, y]) => projectLungFront(rightLungSdf, x, y, 0.014));
    const lB = (pts) => pts.map(([x, y]) => projectLungFront(leftLungSdf, x, y, 0.014));
    const treeMeshes = [
      // 右肺动脉三叶分支（自右肺门自然扇开）
      makeBranchTube([ [-0.26, 0.27, 0.14], ...rB([[-0.44, 0.36], [-0.56, 0.56], [-0.62, 0.80]]) ], 0.044, 0.016, 'ph-r-upper'),
      makeBranchTube([ [-0.26, 0.27, 0.14], ...rB([[-0.48, 0.22], [-0.68, 0.14], [-0.88, 0.02]]) ], 0.042, 0.016, 'ph-r-middle'),
      makeBranchTube([ [-0.26, 0.27, 0.14], ...rB([[-0.46, 0.06], [-0.64, -0.22], [-0.80, -0.54]]) ], 0.044, 0.016, 'ph-r-lower'),
      makeBranchTube(rB([[-0.56, 0.56], [-0.74, 0.52]]), 0.024, 0.012, 'ph-r-upper-twig'),
      makeBranchTube(rB([[-0.64, -0.22], [-0.88, -0.32]]), 0.024, 0.012, 'ph-r-lower-twig'),
      // 左肺动脉上/舌/下叶分支
      makeBranchTube([ [0.26, 0.31, 0.14], ...lB([[0.44, 0.40], [0.56, 0.60], [0.62, 0.84]]) ], 0.042, 0.016, 'ph-l-upper'),
      makeBranchTube([ [0.26, 0.31, 0.14], ...lB([[0.48, 0.24], [0.70, 0.14], [0.88, 0.00]]) ], 0.040, 0.015, 'ph-l-lingula'),
      makeBranchTube([ [0.26, 0.31, 0.14], ...lB([[0.48, 0.04], [0.66, -0.24], [0.82, -0.54]]) ], 0.042, 0.016, 'ph-l-lower'),
      makeBranchTube(lB([[0.56, 0.60], [0.74, 0.54]]), 0.022, 0.011, 'ph-l-upper-twig'),
      makeBranchTube(lB([[0.66, -0.24], [0.90, -0.34]]), 0.022, 0.011, 'ph-l-lower-twig'),
    ];

    // 2) 左右肺门同频前传压力波环（相位滞后于心脏肺动脉分叉口，每侧 3 道向外推送）
    const makeSideRings = (start, end, baseR, side) => {
      const curve = new THREE.LineCurve3(new THREE.Vector3(...start), new THREE.Vector3(...end));
      const tan = curve.getTangentAt(0.5).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(zAxis, tan);
      const list = [];
      for (let i = 0; i < 3; i++) {
        const mat = new THREE.MeshPhysicalMaterial({
          color: '#ffd075', emissive: '#ff9538', emissiveIntensity: 0.40,
          roughness: 0.24, clearcoat: 0.52, transparent: true, opacity: 0.80, depthWrite: false,
        });
        enhanceOrganicMat(mat, 'gloss');
        const mesh = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.11, 10, 28), mat);
        mesh.name = `ph-hilum-${side}-${i}`;
        mesh.quaternion.copy(q);
        rig.add(mesh);
        list.push({ mesh, mat, curve, baseR, offset: i / 3 });
      }
      return list;
    };
    const rRings = makeSideRings([-0.18, 0.22, 0.10], [-0.46, 0.30, 0.08], 0.085, 'r');
    const lRings = makeSideRings([0.18, 0.26, 0.10], [0.48, 0.34, 0.08], 0.082, 'l');

    group.add(rig);
    group.userData.stateRig = {
      rig, treeMat, treeMeshes, rings: [...rRings, ...lRings], tmpCol: new THREE.Color(),
    };
  }

function updateLungsRig(group, time, load = 0) {
    const sr = group.userData && group.userData.stateRig;
    if (!sr) return;
    const { rig, treeMat, treeMeshes, rings, tmpCol } = sr;
    if (load < 0.05) { rig.visible = false; return; }
    rig.visible = true;
    const isClay = false;
    const wHilum = phPulse(time, load, PH_DELAY.hilum);
    const wDistal = phPulse(time, load, PH_DELAY.distal);
    phTint(load, tmpCol);

    // 贴面肺内小动脉阻力网随脉压柔和明亮搏动
    treeMat.color.copy(tmpCol);
    treeMat.emissive.copy(tmpCol);
    treeMat.opacity = isClay ? 0.55 : (0.18 + 0.56 * load) * (0.72 + 0.28 * wDistal);
    treeMat.emissiveIntensity = isClay ? 0.0 : (0.16 + 0.34 * load) * wDistal;
    for (let i = 0; i < treeMeshes.length; i++) treeMeshes[i].visible = true;

    // 双侧肺门前传波环（严格接力自 heart.js 分叉口波环）
    for (let i = 0; i < rings.length; i++) {
      const rr = rings[i];
      const u = phTravel(time - PH_DELAY.hilum, load, rr.offset);
      const pos = rr.curve.getPointAt(u);
      const env = Math.sin(Math.PI * u);
      const rad = rr.baseR * (0.95 + 0.55 * u) * (1.0 + 0.20 * load * wHilum);
      rr.mesh.position.copy(pos);
      rr.mesh.scale.set(rad, rad, 0.28 + 0.10 * load);
      rr.mat.color.copy(tmpCol);
      rr.mat.emissive.copy(tmpCol);
      rr.mat.opacity = isClay ? (0.45 * env) : (0.28 + 0.64 * load) * env;
      rr.mat.emissiveIntensity = isClay ? 0.0 : (0.24 + 0.44 * load) * env;
    }
  }

// ================= 分发 =================
export function initLoadRig(id, group) {
  try {
    if (id === 'liver') initLiverRig(group);
    else if (id === 'heart') initHeartRig(group);
    else if (id === 'lungs') initLungsRig(group);
  } catch (err) {
    console.warn('[hybrid] init load rig failed:', id, err && err.message);
  }
}
export function updateLoadRig(id, group, time, load) {
  if (id === 'liver') updateLiverRig(group, time, load);
  else if (id === 'heart') updateHeartRig(group, time, load);
  else if (id === 'lungs') updateLungsRig(group, time, load);
}
