// 05 心脏 · 复用心脏试点模型（风格 A）+ P1 肺动脉干高压脉动环叠加
import * as THREE from 'three';
import { buildHeart } from '../heart/heartModel.js';
import { enhanceOrganicMat } from '../lib/organMaterial.js';
import { beatWave } from '../effects.js';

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
  // P1 生理叠加层：肺动脉高压（肺动脉干外周温和琥珀压力波环，随心率脉动）
  initStateRig(group) {
    const rig = new THREE.Group();
    rig.name = 'ph-pressure-rings';
    rig.visible = false;
    const mat = new THREE.MeshPhysicalMaterial({
      color: '#ffbe62', roughness: 0.40, clearcoat: 0.30, transparent: true, opacity: 0.72,
    });
    enhanceOrganicMat(mat, 'fat');
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.026, 10, 32), mat);
    r1.position.set(0.24, 0.98, 0.46);
    r1.rotation.set(1.20, 0.28, 0.18);
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.018, 10, 32), mat);
    r2.position.set(0.24, 1.16, 0.42);
    r2.rotation.set(1.20, 0.28, 0.18);
    rig.add(r1, r2);
    group.add(rig);
    group.userData.stateRig = { rig, r1, r2 };
  },
  updateState(group, time, load = 0) {
    const sr = group.userData && group.userData.stateRig;
    if (!sr) return;
    const { rig, r1, r2 } = sr;
    if (load < 0.05) { rig.visible = false; return; }
    rig.visible = true;
    const w = beatWave(time, 66 + 46 * load);
    const s1 = 0.95 + (0.28 * load) * w;
    const s2 = 0.98 + (0.36 * load) * beatWave(time - 0.14, 66 + 46 * load);
    r1.scale.set(s1, s1, 1);
    r2.scale.set(s2, s2, 1);
  },
};