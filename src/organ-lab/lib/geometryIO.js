// 器官几何的 Worker 传输格式：把 build()+mergeByMaterial() 之后的 Group 序列化为可转移的 TypedArray，
// 主线程按原材质重建（clay 材质走同一缓存单例，其余按参数描述重建一次并缓存）。
import * as THREE from 'three';
import { clayMat } from './organKit.js';
import { enhanceOrganicMat } from './organMaterial.js';

function f32(arr, itemSize, count) {
  if (arr instanceof Float32Array && itemSize === 3 && arr.length === count * 3) return new Float32Array(arr);
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    out[i * 3] = arr[i * itemSize];
    out[i * 3 + 1] = arr[i * itemSize + 1];
    out[i * 3 + 2] = arr[i * itemSize + 2];
  }
  return out;
}

export function materialDescriptor(mat) {
  if (mat.name && mat.name.startsWith('clay:')) return { clay: mat.name.slice(5) };
  return {
    color: mat.color ? mat.color.getHex() : 0xffffff,
    vertexColors: !!mat.vertexColors,
    roughness: mat.roughness ?? 0.8,
    metalness: mat.metalness ?? 0,
    clearcoat: mat.clearcoat ?? 0,
    clearcoatRoughness: mat.clearcoatRoughness ?? 0,
    sheen: mat.sheen ?? 0,
    sheenRoughness: mat.sheenRoughness ?? 0.5,
    sheenColor: mat.sheenColor ? mat.sheenColor.getHex() : 0xffffff,
    side: mat.side ?? THREE.FrontSide,
    transparent: !!mat.transparent,
    opacity: mat.opacity ?? 1,
    depthWrite: mat.depthWrite !== false,
    emissive: mat.emissive ? mat.emissive.getHex() : 0,
    emissiveIntensity: mat.emissiveIntensity ?? 1,
  };
}

/** 序列化 Group 内全部非实例化 Mesh（几何烘焙到 root 局部坐标），返回 { meshes, transfer } */
export function serializeGroup(root) {
  root.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const meshes = [];
  const transfer = [];
  const m4 = new THREE.Matrix4();
  const rootXf = {
    pos: root.position.toArray(), quat: root.quaternion.toArray(), scale: root.scale.toArray(),
  };
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || Array.isArray(o.material)) return;
    const geo = o.geometry;
    const posA = geo.attributes.position;
    if (!posA || !geo.attributes.normal) return;
    const count = posA.count;
    const local = new THREE.Matrix4().multiplyMatrices(invRoot, o.matrixWorld);
    let pos = f32(posA.array, posA.itemSize, count);
    let nor = f32(geo.attributes.normal.array, geo.attributes.normal.itemSize, count);
    const colA = geo.attributes.color;
    let col;
    if (colA && colA.itemSize === 3) col = f32(colA.array, colA.itemSize, count);
    else { col = new Float32Array(count * 3); col.fill(1); }
    const identity = local.equals(m4.identity());
    if (!identity) {
      const p = new THREE.Vector3(), n = new THREE.Vector3();
      const nm = new THREE.Matrix3().getNormalMatrix(local);
      for (let i = 0; i < count; i++) {
        p.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).applyMatrix4(local);
        pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
        n.set(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]).applyMatrix3(nm).normalize();
        nor[i * 3] = n.x; nor[i * 3 + 1] = n.y; nor[i * 3 + 2] = n.z;
      }
    }
    let idx = null;
    if (geo.index) idx = new Uint32Array(geo.index.array);
    meshes.push({
      name: o.name || '', cast: !!o.castShadow, receive: !!o.receiveShadow,
      mat: materialDescriptor(o.material),
      pos, nor, col, idx,
      count, indexCount: idx ? idx.length : 0, identity,
    });
    transfer.push(pos.buffer, nor.buffer, col.buffer);
    if (idx) transfer.push(idx.buffer);
  });
  return { root: rootXf, name: root.name || '', meshes, transfer };
}

// ---------- 主线程重建 ----------
const _matCache = new Map();
export function materialFromDescriptor(desc) {
  if (desc.clay) return clayMat(desc.clay);
  const key = JSON.stringify(desc);
  if (_matCache.has(key)) return _matCache.get(key);
  const m = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(desc.color), vertexColors: desc.vertexColors,
    roughness: desc.roughness, metalness: desc.metalness,
    clearcoat: desc.clearcoat, clearcoatRoughness: desc.clearcoatRoughness,
    sheen: desc.sheen, sheenRoughness: desc.sheenRoughness, sheenColor: new THREE.Color(desc.sheenColor),
    side: desc.side, transparent: desc.transparent, opacity: desc.opacity, depthWrite: desc.depthWrite,
    emissive: new THREE.Color(desc.emissive), emissiveIntensity: desc.emissiveIntensity,
  });
  m.name = `rebuilt:${key.length}:${desc.color.toString(16)}`;
  enhanceOrganicMat(m, 'tissue');
  _matCache.set(key, m);
  return m;
}

export function groupFromPayload(payload) {
  const g = new THREE.Group();
  if (payload.root) {
    g.position.fromArray(payload.root.pos);
    g.quaternion.fromArray(payload.root.quat);
    g.scale.fromArray(payload.root.scale);
  }
  if (payload.name) g.name = payload.name;
  for (const m of payload.meshes) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(m.nor, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(m.col, 3));
    if (m.idx) geo.setIndex(new THREE.BufferAttribute(m.idx, 1));
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, materialFromDescriptor(m.mat));
    mesh.name = m.name || '';
    mesh.castShadow = m.cast; mesh.receiveShadow = m.receive;
    g.add(mesh);
  }
  return g;
}