// 精简自 Organ Lab src/organ-lab/lib/organKit.js（MIT）：
// 混合模型只加载预烘焙器官，只需要 clayMat 软胶材质；SDF 建模工具箱未纳入。
import * as THREE from 'three';
import { enhanceOrganicMat } from './organMaterial.js';

const KINDS = {
  tissue:     { rough: 0.68, cc: 0.22, ccR: 0.50, sheen: 0.68, sheenColor: '#ffe7d2' },
  myocardium: { rough: 0.62, cc: 0.26, ccR: 0.46, sheen: 0.60, sheenColor: '#ffdcc8' },
  parenchyma: { rough: 0.60, cc: 0.28, ccR: 0.46, sheen: 0.54, sheenColor: '#ffe0cc' },
  cortex:     { rough: 0.60, cc: 0.26, ccR: 0.48, sheen: 0.58, sheenColor: '#ffe4d6' },
  pleura:     { rough: 0.64, cc: 0.24, ccR: 0.48, sheen: 0.64, sheenColor: '#ffe6d8' },
  vessel:     { rough: 0.54, cc: 0.38, ccR: 0.36, sheen: 0.52, sheenColor: '#ffe6d6' },
  fat:        { rough: 0.72, cc: 0.18, ccR: 0.54, sheen: 0.72, sheenColor: '#fff0cc' },
  membrane:   { rough: 0.60, cc: 0.26, ccR: 0.44, sheen: 0.64, sheenColor: '#fff2e2' },
  bone:       { rough: 0.64, cc: 0.26, ccR: 0.46, sheen: 0.48, sheenColor: '#fff5e8' },
  gloss:      { rough: 0.20, cc: 0.94, ccR: 0.12, sheen: 0.25, sheenColor: '#ffffff' },
  sclera:     { rough: 0.52, cc: 0.44, ccR: 0.34, sheen: 0.44, sheenColor: '#fff4ea' },
};
const _mats = new Map();
export function clayMat(kind = 'tissue') {
  const kName = KINDS[kind] ? kind : 'tissue';
  if (_mats.has(kName)) return _mats.get(kName);
  const k = KINDS[kName];
  const m = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, vertexColors: true, roughness: k.rough, metalness: 0,
    clearcoat: k.cc, clearcoatRoughness: k.ccR,
    sheen: k.sheen, sheenRoughness: 0.66, sheenColor: new THREE.Color(k.sheenColor),
    side: THREE.DoubleSide,
  });
  m.name = `clay:${kName}`;
  enhanceOrganicMat(m, kName);
  _mats.set(kName, m);
  return m;
}
