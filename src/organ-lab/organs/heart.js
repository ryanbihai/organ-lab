// 05 心脏 · 复用心脏试点模型（风格 A）+ P1 右心-肺动脉高压联动层（RV 负荷张力晕 + 肺动脉干前传波环 + 左右分叉压力袖）
import * as THREE from 'three';
import { buildHeart } from '../heart/heartModel.js';
import { VESSELS } from '../heart/heartSdf.js';
import { enhanceOrganicMat, getOrganicDebugMode } from '../lib/organMaterial.js';
import { phPulse, phTravel, phTint, PH_DELAY } from '../lib/phCoupling.js';

function radiusAt(radii, u) {
  const f = u * (radii.length - 1);
  const i = Math.min(radii.length - 2, Math.floor(f));
  return radii[i] + (radii[i + 1] - radii[i]) * (f - i);
}

export default {
  id: 'heart',
  name: '心脏',
  en: 'HEART',
  detail: '左/右心室 · 左/右心房与心耳 · 主动脉弓及三支 · 肺动脉干与左/右分支 · 上/下腔静脉 · 四支肺静脉 · 心外膜脂肪与冠状血管',
  anchors: [
    { id: 'lv', name: '左心室', p: [0.72, -0.72, 0.62] },
    { id: 'rv', name: '右心室', p: [-0.44, -0.28, 0.76] },
    { id: 'apex', name: '心尖', p: [0.5, -1.62, 0.55] },
    { id: 'aorta', name: '主动脉弓', p: [0.22, 1.66, 0.26] },
    { id: 'lad', name: '冠状动脉前降支', p: [0.42, -0.45, 0.9] },
    { id: 'rca', name: '右冠状动脉', p: [-0.66, 0.42, 0.74] },
    { id: 'svc', name: '上腔静脉', p: [-1.0, 1.55, 0.1] },
    { id: 'pulmonary-trunk', name: '肺动脉干', p: [0.26, 1.05, 0.62] },
    { id: 'laa', name: '左心耳', p: [1.1, 0.72, 0.42] },
  ],
  build() {
    const { group } = buildHeart('A');
    return group;
  },
  // P1 生理叠加层：右心-肺动脉高压联动（与双肺 phCoupling 同频同相）
  initStateRig(group) {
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
  },
  updateState(group, time, load = 0) {
    const sr = group.userData && group.userData.stateRig;
    if (!sr) return;
    const { rig, trunkCurve, ptRadii, zAxis, sleeve, sleeveMat, trunkRings, lpaRing, rpaRing, rvGlow, rvMat, tmpCol } = sr;
    if (load < 0.05) { rig.visible = false; return; }
    rig.visible = true;
    const isClay = getOrganicDebugMode() === 'clay';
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
  },
};