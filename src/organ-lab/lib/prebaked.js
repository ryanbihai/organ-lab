// 预烘焙器官几何加载器：从 public/organ-lab/prebaked/ 读取 organs.bin（一份 30 MB 左右的二进制）
// 并零拷贝地创建 BufferGeometry（位置 Float32 / 法线 Int8 归一化 / 顶点色 Uint8 归一化 / 索引 Uint16|Uint32）。
import * as THREE from 'three';
import { materialFromDescriptor } from './geometryIO.js';

// 预烘焙资源默认相对站点根（document.baseURI）解析，兼容本地 dev 与 GitHub Pages 子路径部署
function defaultBase() {
  try { return new URL('organ-lab/prebaked/', document.baseURI).href; } catch (_) { return '/organ-lab/prebaked/'; }
}

export class PrebakedStore {
  constructor(base = defaultBase()) {
    this.base = base;
    this.indexP = null;
    this.binP = null;
    this.index = null;
    this.bin = null;
  }

  _loadIndex() {
    if (!this.indexP) {
      this.indexP = fetch(this.base + 'index.json')
        .then((r) => { if (!r.ok) throw new Error(`prebaked index ${r.status}`); return r.json(); })
        .then((j) => { this.index = j; return j; });
    }
    return this.indexP;
  }

  _loadBin(idx) {
    if (!this.binP) {
      this.binP = fetch(this.base + idx.bin)
        .then((r) => { if (!r.ok) throw new Error(`prebaked bin ${r.status}`); return r.arrayBuffer(); })
        .then((b) => { this.bin = b; return b; });
    }
    return this.binP;
  }

  /** 模块加载后立即预取 index.json + organs.bin（与其余模块求值并行，缩短首屏就绪时间） */
  prefetch() {
    this._loadIndex().then((idx) => this._loadBin(idx)).catch(() => {});
    return this;
  }

  /** 返回 { group, buildMs, tris }；未收录（如 eye）返回 null */
  async get(id) {
    const idx = await this._loadIndex();
    const def = idx && idx.organs && idx.organs[id];
    if (!def) return null;
    const bin = await this._loadBin(idx);
    return buildGroupFromPrebaked(bin, def);
  }
}

function buildGroupFromPrebaked(bin, def) {
  const g = new THREE.Group();
  if (def.root) {
    g.position.fromArray(def.root.pos);
    g.quaternion.fromArray(def.root.quat);
    g.scale.fromArray(def.root.scale);
  }
  if (def.name) g.name = def.name;
  for (const m of def.meshes) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bin, m.pos, m.vcount * 3), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bin, m.nor, m.vcount * 3), 3, true));
    geo.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(bin, m.col, m.vcount * 3), 3, true));
    if (m.indexType === 'u16') geo.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, m.idx, m.icount), 1));
    else geo.setIndex(new THREE.BufferAttribute(new Uint32Array(bin, m.idx, m.icount), 1));
    geo.boundingBox = new THREE.Box3(new THREE.Vector3(m.bbox[0], m.bbox[1], m.bbox[2]), new THREE.Vector3(m.bbox[3], m.bbox[4], m.bbox[5]));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(m.sphere[0], m.sphere[1], m.sphere[2]), m.sphere[3]);
    const mesh = new THREE.Mesh(geo, materialFromDescriptor(m.mat));
    mesh.name = m.name || '';
    mesh.castShadow = !!m.cast;
    mesh.receiveShadow = !!m.receive;
    g.add(mesh);
  }
  return { group: g, buildMs: def.buildMs, tris: def.tris };
}