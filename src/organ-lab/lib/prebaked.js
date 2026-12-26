// 预烘焙器官几何加载器（v2：支持按器官分块按需加载 + 16-bit 高精度法线 + aBio 厚度/曲率；向下兼容 v1 单体 organs.bin）
import * as THREE from 'three';
import { materialFromDescriptor } from './geometryIO.js';

function defaultBase() {
  try { return new URL('organ-lab/prebaked/', document.baseURI).href; } catch (_) { return '/organ-lab/prebaked/'; }
}

export class PrebakedStore {
  constructor(base = defaultBase()) {
    this.base = base;
    this.indexP = null;
    this.binP = null;
    this.organBins = new Map();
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

  _loadMonoBin(idx) {
    if (!this.binP) {
      this.binP = fetch(this.base + idx.bin)
        .then((r) => { if (!r.ok) throw new Error(`prebaked bin ${r.status}`); return r.arrayBuffer(); })
        .then((b) => { this.bin = b; return b; });
    }
    return this.binP;
  }

  _loadOrganBin(file) {
    if (!this.organBins.has(file)) {
      const p = fetch(this.base + file)
        .then((r) => { if (!r.ok) throw new Error(`prebaked chunk ${file} ${r.status}`); return r.arrayBuffer(); });
      this.organBins.set(file, p);
    }
    return this.organBins.get(file);
  }

  /** 模块加载后预取 index.json（v2 分块模式下按需拉取单个器官，不再一次性拉取 50MB） */
  prefetch() {
    this._loadIndex().then((idx) => {
      if (idx && idx.version === 1 && idx.bin) this._loadMonoBin(idx);
    }).catch(() => {});
    return this;
  }

  async get(id) {
    const idx = await this._loadIndex();
    const def = idx && idx.organs && idx.organs[id];
    if (!def) return null;
    const bin = def.file ? await this._loadOrganBin(def.file) : await this._loadMonoBin(idx);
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
    if (m.norType === 'i16') {
      geo.setAttribute('normal', new THREE.BufferAttribute(new Int16Array(bin, m.nor, m.vcount * 3), 3, true));
    } else {
      geo.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bin, m.nor, m.vcount * 3), 3, true));
    }
    geo.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(bin, m.col, m.vcount * 3), 3, true));
    if (m.bio !== undefined) {
      geo.setAttribute('aBio', new THREE.BufferAttribute(new Uint8Array(bin, m.bio, m.vcount * 2), 2, true));
    }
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
