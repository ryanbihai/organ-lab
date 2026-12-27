// 器官 PBR 材质引擎（v2 · Triplanar 三平面 + 器官专属微纹理 DNA + 光感次表面散射 + 双风格 / Clay 审查模式）
//   1) Triplanar 物体空间微法线 + 粗糙度映射（单张 RGBA 打包 DataTexture，彻底消除平面 UV 侧壁拉伸）
//   2) 11 套器官组织微纹理 DNA（myocardium / parenchyma / cortex / pleura / fat / membrane / vessel / bone / gloss / sclera / tissue）
//   3) 基于 SDF 顶点属性 aBio(thinness, curvature) 的真实光感次表面散射：
//      - Wrap Diffuse + 暗部暖红饱和偏移（消除橡胶/粉笔发灰感）
//      - 主光 & 轮廓光驱动的背光透射（薄边如肝左叶尖、心耳、肺缘自然透暖光）
//      - 曲率驱动：凹沟更暖更湿润，凸脊略提亮抓轮廓
//   4) 支持双风格实时切换：vinyl（升级软胶硅胶科普风）↔ clinical（医学影棚湿润 PBR）
//      以及 Clay 素模审查模式（?debug=clay，剥离色彩专检轮廓/穿模/法线）
// 全部为顶点位置/法线/灯光的纯函数：不含时间、不含随机数，seek(t) 逐帧确定。
import * as THREE from 'three';
import LIGHTS_PHYSICAL_CHUNK from 'three/src/renderers/shaders/ShaderChunk/lights_physical_fragment.glsl.js';
import LIGHTS_FRAGMENT_MAPS_CHUNK from 'three/src/renderers/shaders/ShaderChunk/lights_fragment_maps.glsl.js';

// 全局共享 Uniforms（灯光方向、双风格权重、Clay 审查模式；更新即对所有器官材质瞬时生效）
export const ORGANIC_GLOBALS = {
  uStyleClinical: { value: 0.0 },
  uDebugClay: { value: 0.0 },
  uKeyDirWorld: { value: new THREE.Vector3(-0.36, 0.59, 0.72).normalize() },
  uRimDirWorld: { value: new THREE.Vector3(0.62, 0.40, -0.67).normalize() },
};

export function setOrganicStyle(style) {
  ORGANIC_GLOBALS.uStyleClinical.value = style === 'clinical' ? 1.0 : 0.0;
}
export function getOrganicStyle() {
  return ORGANIC_GLOBALS.uStyleClinical.value > 0.5 ? 'clinical' : 'vinyl';
}
export function setOrganicDebugMode(mode) {
  ORGANIC_GLOBALS.uDebugClay.value = mode === 'clay' ? 1.0 : 0.0;
}
export function getOrganicDebugMode() {
  return ORGANIC_GLOBALS.uDebugClay.value > 0.5 ? 'clay' : 'off';
}
export function setOrganicLightDirs(keyDir, rimDir) {
  if (keyDir) ORGANIC_GLOBALS.uKeyDirWorld.value.copy(keyDir).normalize();
  if (rimDir) ORGANIC_GLOBALS.uRimDirWorld.value.copy(rimDir).normalize();
}

// 11 套器官组织微材质参数（Vinyl 温润硅胶 + 器官专属微纹理 DNA · Clinical 曲率湿润分层写实）
const ORGANIC = {
  tissue:     { triScale: 1.60, wetScale: 2.3, roughVar: 0.24, sss: 0.24, mottle: 0.085, ccVar: 0.42, normalScale: 0.36, ior: 1.42, envMapIntensity: 0.62, clinicalDeepen: 0.78, sssTint: [1.0, 0.64, 0.48], septumTint: 0.0 },
  myocardium: { triScale: 2.05, wetScale: 2.6, roughVar: 0.26, sss: 0.25, mottle: 0.095, ccVar: 0.46, normalScale: 0.48, ior: 1.43, envMapIntensity: 0.66, clinicalDeepen: 0.85, sssTint: [1.0, 0.56, 0.42], septumTint: 0.0 },
  parenchyma: { triScale: 1.95, wetScale: 2.3, roughVar: 0.28, sss: 0.22, mottle: 0.145, ccVar: 0.44, normalScale: 0.42, ior: 1.43, envMapIntensity: 0.56, clinicalDeepen: 0.76, sssTint: [1.0, 0.58, 0.44], septumTint: 0.18 },
  cortex:     { triScale: 1.85, wetScale: 2.4, roughVar: 0.24, sss: 0.25, mottle: 0.085, ccVar: 0.42, normalScale: 0.30, ior: 1.42, envMapIntensity: 0.54, clinicalDeepen: 0.64, sssTint: [1.0, 0.66, 0.52], septumTint: 0.0 },
  pleura:     { triScale: 2.35, wetScale: 2.3, roughVar: 0.26, sss: 0.24, mottle: 0.125, ccVar: 0.40, normalScale: 0.44, ior: 1.41, envMapIntensity: 0.54, clinicalDeepen: 0.64, sssTint: [1.0, 0.66, 0.52], septumTint: 0.36 },
  vessel:     { triScale: 2.30, wetScale: 3.1, roughVar: 0.22, sss: 0.20, mottle: 0.060, ccVar: 0.40, normalScale: 0.34, ior: 1.43, envMapIntensity: 0.76, clinicalDeepen: 0.75, sssTint: [1.0, 0.58, 0.46], septumTint: 0.0 },
  fat:        { triScale: 2.00, wetScale: 2.0, roughVar: 0.24, sss: 0.32, mottle: 0.115, ccVar: 0.38, normalScale: 0.48, ior: 1.41, envMapIntensity: 0.54, clinicalDeepen: 0.38, sssTint: [1.0, 0.82, 0.52], septumTint: 0.10 },
  membrane:   { triScale: 1.85, wetScale: 2.8, roughVar: 0.20, sss: 0.38, mottle: 0.060, ccVar: 0.34, normalScale: 0.28, ior: 1.41, envMapIntensity: 0.62, clinicalDeepen: 0.28, sssTint: [1.0, 0.86, 0.70], septumTint: 0.0 },
  bone:       { triScale: 2.30, wetScale: 3.0, roughVar: 0.16, sss: 0.08, mottle: 0.060, ccVar: 0.26, normalScale: 0.36, ior: 1.49, envMapIntensity: 0.58, clinicalDeepen: 0.18, sssTint: [1.0, 0.88, 0.74], septumTint: 0.0 },
  gloss:      { triScale: 1.40, wetScale: 3.0, roughVar: 0.08, sss: 0.08, mottle: 0.025, ccVar: 0.14, normalScale: 0.10, ior: 1.46, envMapIntensity: 1.12, clinicalDeepen: 0.08, sssTint: [1.0, 0.90, 0.82], septumTint: 0.0 },
  sclera:     { triScale: 1.30, wetScale: 1.5, roughVar: 0.05, sss: 0.12, mottle: 0.015, ccVar: 0.14, normalScale: 0.14, ior: 1.44, envMapIntensity: 0.82, clinicalDeepen: 0.08, sssTint: [1.0, 0.84, 0.76], septumTint: 0.0 },
};

export function organicParams(kind) {
  return ORGANIC[kind] || ORGANIC.tissue;
}

// ---------- 可平铺程序化噪声（含纤维条纹 + Voronoi 细胞/脂肪小叶） ----------
function makeTileNoise(period, seed) {
  const g = new Float32Array(period * period);
  let s = (seed * 2654435761) >>> 0;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < g.length; i++) g[i] = rnd();
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const wrap = (i) => ((i % period) + period) % period;
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const fx = fade(x - xi), fy = fade(y - yi);
    const x0 = wrap(xi), x1 = wrap(xi + 1), y0 = wrap(yi), y1 = wrap(yi + 1);
    const a = g[y0 * period + x0] + (g[y0 * period + x1] - g[y0 * period + x0]) * fx;
    const b = g[y1 * period + x0] + (g[y1 * period + x1] - g[y1 * period + x0]) * fx;
    return a + (b - a) * fy;
  };
}

function makeTileVoronoi(cells, seed) {
  const px = new Float32Array(cells * cells);
  const py = new Float32Array(cells * cells);
  let s = (seed * 2246822519) >>> 0;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < cells * cells; i++) {
    px[i] = 0.14 + 0.72 * rnd();
    py[i] = 0.14 + 0.72 * rnd();
  }
  const wrap = (i) => ((i % cells) + cells) % cells;
  return (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    let d1 = 9, d2 = 9;
    for (let oy = -1; oy <= 1; oy++) {
      const cy = wrap(iy + oy);
      for (let ox = -1; ox <= 1; ox++) {
        const cx = wrap(ix + ox);
        const idx = cy * cells + cx;
        const dx = ox + px[idx] - fx;
        const dy = oy + py[idx] - fy;
        const d = Math.hypot(dx, dy);
        if (d < d1) { d2 = d1; d1 = d; }
        else if (d < d2) { d2 = d; }
      }
    }
    return { f1: d1, edge: d2 - d1 };
  };
}

const TEX_SIZE = 256;
const PBR_CFG = {
  tissue:     { seed: 11, octaves: [[8, 0.46], [16, 0.27], [32, 0.17], [64, 0.10]], ridges: 0.45, pits: 0.30, aniso: 1.0, cells: 0, cellAmt: 0.0, normalStrength: 2.8, roughLo: 0.66, roughHi: 0.96, roughPatch: 4, roughGrain: 26 },
  myocardium: { seed: 19, octaves: [[6, 0.38], [14, 0.30], [28, 0.22], [56, 0.10]], ridges: 0.85, pits: 0.16, aniso: 3.5, cells: 0, cellAmt: 0.0, normalStrength: 3.6, roughLo: 0.60, roughHi: 0.94, roughPatch: 4, roughGrain: 28 },
  parenchyma: { seed: 29, octaves: [[8, 0.46], [16, 0.28], [32, 0.16], [64, 0.10]], ridges: 0.24, pits: 0.24, aniso: 1.0, cells: 11, cellAmt: 0.26, normalStrength: 2.7, roughLo: 0.56, roughHi: 0.88, roughPatch: 4, roughGrain: 26 },
  cortex:     { seed: 31, octaves: [[8, 0.50], [16, 0.28], [32, 0.14], [64, 0.08]], ridges: 0.22, pits: 0.16, aniso: 1.0, cells: 0, cellAmt: 0.0, normalStrength: 2.3, roughLo: 0.58, roughHi: 0.90, roughPatch: 4, roughGrain: 22 },
  pleura:     { seed: 47, octaves: [[8, 0.38], [16, 0.28], [32, 0.22], [64, 0.12]], ridges: 0.32, pits: 0.26, aniso: 1.0, cells: 11, cellAmt: 0.42, normalStrength: 3.1, roughLo: 0.62, roughHi: 0.94, roughPatch: 4, roughGrain: 28 },
  vessel:     { seed: 23, octaves: [[10, 0.42], [20, 0.28], [40, 0.19], [80, 0.11]], ridges: 0.48, pits: 0.18, aniso: 2.2, cells: 0, cellAmt: 0.0, normalStrength: 2.4, roughLo: 0.54, roughHi: 0.88, roughPatch: 5, roughGrain: 28 },
  fat:        { seed: 37, octaves: [[6, 0.40], [12, 0.25], [24, 0.20], [48, 0.15]], ridges: 0.15, pits: 0.22, aniso: 1.0, cells: 9, cellAmt: 0.48, normalStrength: 3.4, roughLo: 0.68, roughHi: 0.96, roughPatch: 3, roughGrain: 20 },
  membrane:   { seed: 59, octaves: [[8, 0.48], [16, 0.28], [32, 0.16], [64, 0.08]], ridges: 0.62, pits: 0.10, aniso: 3.2, cells: 0, cellAmt: 0.0, normalStrength: 2.3, roughLo: 0.60, roughHi: 0.92, roughPatch: 4, roughGrain: 24 },
  bone:       { seed: 41, octaves: [[12, 0.38], [24, 0.28], [48, 0.22], [96, 0.12]], ridges: 0.68, pits: 0.46, aniso: 3.0, cells: 0, cellAmt: 0.0, normalStrength: 2.9, roughLo: 0.64, roughHi: 0.92, roughPatch: 6, roughGrain: 38 },
  gloss:      { seed: 53, octaves: [[8, 0.55], [16, 0.30], [32, 0.15]], ridges: 0.12, pits: 0.08, aniso: 1.0, cells: 0, cellAmt: 0.0, normalStrength: 1.1, roughLo: 0.80, roughHi: 1.00, roughPatch: 4, roughGrain: 18 },
  sclera:     { seed: 67, octaves: [[8, 0.55], [16, 0.30], [32, 0.15]], ridges: 0.16, pits: 0.10, aniso: 1.0, cells: 0, cellAmt: 0.0, normalStrength: 1.2, roughLo: 0.78, roughHi: 1.00, roughPatch: 4, roughGrain: 16 },
};

const _pbrMaps = new Map();

/** 生成（并缓存）每类组织的打包 RGBA 贴图：RG=切线斜率(-1..1)，B=高度，A=粗糙度。用于 Triplanar 映射。 */
export function getOrganicMaps(kind = 'tissue') {
  const key = PBR_CFG[kind] ? kind : 'tissue';
  if (_pbrMaps.has(key)) return _pbrMaps.get(key);
  const cfg = PBR_CFG[key];
  const S = TEX_SIZE;
  const anisoInt = Math.max(1, Math.round(cfg.aniso || 1));
  const noises = cfg.octaves.map(([period, w], i) => ({
    fn: makeTileNoise(period, cfg.seed + i * 17),
    period,
    w,
  }));
  const ridgePeriod = Math.max(16, cfg.octaves[Math.min(2, cfg.octaves.length - 1)][0]);
  const ridgeNoise = makeTileNoise(ridgePeriod, cfg.seed + 101);
  const pitNoise = makeTileNoise(64, cfg.seed + 211);
  const patchNoise = makeTileNoise(cfg.roughPatch, cfg.seed + 307);
  const microNoise = makeTileNoise(cfg.roughGrain, cfg.seed + 401);
  const vor = cfg.cells > 0 ? makeTileVoronoi(cfg.cells, cfg.seed + 509) : null;

  const H = new Float32Array(S * S);
  const R = new Float32Array(S * S);
  const C = new Float32Array(S * S); // 细胞/肺小叶间隔线强度（打包进 B 通道）
  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      let h = 0;
      for (let k = 0; k < noises.length; k++) {
        const n = noises[k];
        const pu = n.period;
        const pv = k >= 1 ? n.period : Math.max(4, Math.round(n.period / anisoInt));
        h += n.w * n.fn(u * pu, v * pv);
      }
      const rg = 1 - Math.abs(2 * ridgeNoise(u * ridgePeriod, v * Math.max(4, Math.round(ridgePeriod / anisoInt))) - 1);
      h += cfg.ridges * 0.16 * rg;
      const pn = pitNoise(u * 64, v * 64);
      h -= cfg.pits * 0.09 * Math.pow(Math.max(0, 0.55 - pn) / 0.55, 1.6);

      let cellCrease = 0;
      if (vor) {
        const c = vor(u * cfg.cells, v * cfg.cells);
        const dome = Math.max(0, 1 - c.f1 * 1.15);
        const crease = Math.max(0, 1 - c.edge * 4.8);
        cellCrease = crease;
        if (key === 'fat') h += cfg.cellAmt * (dome * 0.44 - crease * 0.24);
        else h -= cfg.cellAmt * crease * 0.28;
      }
      H[y * S + x] = h;
      C[y * S + x] = cellCrease;

      const patch = patchNoise(u * cfg.roughPatch, v * cfg.roughPatch);
      const micro = microNoise(u * cfg.roughGrain, v * cfg.roughGrain);
      let r = 0.84 + (patch - 0.5) * 0.44 + (micro - 0.5) * 0.16 + (rg - 0.5) * 0.08 - cellCrease * 0.14;
      r = Math.max(cfg.roughLo, Math.min(cfg.roughHi, r));
      R[y * S + x] = r;
    }
  }

  const packData = new Uint8Array(S * S * 4);
  const wrap = (i) => ((i % S) + S) % S;
  let rSum = 0;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = y * S + x;
      const dx = (H[y * S + wrap(x + 1)] - H[y * S + wrap(x - 1)]) * cfg.normalStrength * 1.5;
      const dy = (H[wrap(y + 1) * S + x] - H[wrap(y - 1) * S + x]) * cfg.normalStrength * 1.5;
      const sx = Math.max(-1, Math.min(1, -dx));
      const sy = Math.max(-1, Math.min(1, -dy));
      const o = i * 4;
      packData[o]     = Math.round((sx * 0.5 + 0.5) * 255);
      packData[o + 1] = Math.round((sy * 0.5 + 0.5) * 255);
      packData[o + 2] = Math.round(Math.max(0, Math.min(1, C[i])) * 255);
      packData[o + 3] = Math.round(R[i] * 255);
      rSum += R[i];
    }
  }
  const meanRough = rSum / (S * S);
  const packTex = new THREE.DataTexture(packData, S, S, THREE.RGBAFormat);
  packTex.wrapS = packTex.wrapT = THREE.RepeatWrapping;
  packTex.magFilter = THREE.LinearFilter;
  packTex.minFilter = THREE.LinearMipmapLinearFilter;
  packTex.generateMipmaps = true;
  packTex.anisotropy = 4;
  packTex.colorSpace = THREE.NoColorSpace;
  packTex.needsUpdate = true;

  const maps = { packTex, meanRoughness: meanRough };
  _pbrMaps.set(key, maps);
  return maps;
}

/** 补齐几何默认 UV 与 aBio(thinness, curvature) 属性，避免未烘焙网格缺属性。 */
export function ensureOrganicUV(geo) {
  if (!geo || !geo.attributes || !geo.attributes.position) return false;
  let changed = false;
  const n = geo.attributes.position.count;
  if (!geo.attributes.uv) {
    const uv = new Float32Array(n * 2);
    const arr = geo.attributes.position.array, pe = geo.attributes.position.itemSize || 3;
    for (let i = 0; i < n; i++) {
      uv[i * 2] = arr[i * pe] * 0.85 + arr[i * pe + 2] * 0.18;
      uv[i * 2 + 1] = arr[i * pe + 1] * 0.85 + arr[i * pe + 2] * 0.22;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    changed = true;
  }
  if (!geo.attributes.aBio) {
    // 默认中等厚度 (0.42) + 中性曲率 (0.5 → 解码为 0.0)
    const bio = new Uint8Array(n * 2);
    for (let i = 0; i < n; i++) { bio[i * 2] = 107; bio[i * 2 + 1] = 128; }
    geo.setAttribute('aBio', new THREE.BufferAttribute(bio, 2, true));
    changed = true;
  }
  return changed;
}

export function ensureGroupUVs(root) {
  if (!root) return 0;
  let fixed = 0;
  root.traverse((o) => {
    if (o.isMesh && o.geometry && ensureOrganicUV(o.geometry)) fixed++;
  });
  return fixed;
}

const FRAG_HEADER = /* glsl */`
varying vec3 vOrgPos;
varying vec3 vOrgNorm;
varying vec2 vBio;
varying vec3 vOrgX;
varying vec3 vOrgY;
varying vec3 vOrgZ;
uniform sampler2D uOrgPack;
uniform float uTriScale;
uniform float uNormalScale;
uniform float uWetScale;
uniform float uRoughVar;
uniform float uSssAmt;
uniform float uMottle;
uniform float uCcVar;
uniform float uClinicalDeepen;
uniform float uSeptumTint;
uniform vec3  uSssTint;
uniform float uStyleClinical;
uniform float uDebugClay;
uniform vec3  uKeyDirWorld;
uniform vec3  uRimDirWorld;
float ogWet;
float ogTriRough;
float ogTriSeptum;
vec3  ogTriDelta;

float ogHash(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}
float ogNoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  float n000 = ogHash(i);
  float n100 = ogHash(i + vec3(1.0, 0.0, 0.0));
  float n010 = ogHash(i + vec3(0.0, 1.0, 0.0));
  float n110 = ogHash(i + vec3(1.0, 1.0, 0.0));
  float n001 = ogHash(i + vec3(0.0, 0.0, 1.0));
  float n101 = ogHash(i + vec3(1.0, 0.0, 1.0));
  float n011 = ogHash(i + vec3(0.0, 1.0, 1.0));
  float n111 = ogHash(i + vec3(1.0, 1.0, 1.0));
  return mix(mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
             mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y), f.z);
}
`;

// 打补丁：Clinical 模式改为曲率与湿润遮罩驱动（凹沟更湿润、凸面柔润微光，彻底告别均一烤瓷/糖葫芦清漆）；Clay 模式强制归零清漆与绒感
function patchedLightsPhysicalChunk() {
  const src = LIGHTS_PHYSICAL_CHUNK;
  const needle = 'material.clearcoatRoughness = clearcoatRoughness;';
  if (!src.includes(needle)) return src;
  return src.replace(
    needle,
    /* glsl */`
    float ogCavCC = clamp(-(vBio.y * 2.0 - 1.0), 0.0, 1.0);
    float ogWetMask = clamp(ogCavCC * 0.78 + ogWet * 0.44, 0.0, 1.0);
    float ogCcClin = mix(0.28, 0.82, ogWetMask);
    float ogCcBase = mix(clearcoat, ogCcClin, uStyleClinical);
    material.clearcoat = mix(clamp(ogCcBase + ogCavCC * 0.12, 0.0, 1.0), 0.0, uDebugClay);
    float ogCcR = mix(
      clearcoatRoughness * mix(1.0 + uCcVar * 0.80, 1.0 - uCcVar * 0.45, ogWet) * (1.0 - 0.16 * ogCavCC),
      mix(0.32, 0.09, ogWetMask),
      uStyleClinical
    );
    material.clearcoatRoughness = clamp(ogCcR, 0.05, 1.0);
    #ifdef USE_SHEEN
      material.sheenColor *= (1.0 - uDebugClay);
    #endif`
  );
}

// 间接光：环境贴图主要贡献镜面反射；临床风格/软胶风保留极微弱漫反射以丰富阴影层次
function patchedLightsMapsChunk() {
  const src = LIGHTS_FRAGMENT_MAPS_CHUNK;
  return src.replace(
    'iblIrradiance += getIBLIrradiance( geometryNormal );',
    'iblIrradiance += getIBLIrradiance( geometryNormal ) * mix(0.08, 0.16, uStyleClinical);'
  );
}

/** 给 MeshPhysicalMaterial 挂上 v2 有机 PBR 材质。 */
export function enhanceOrganicMat(mat, kind = 'tissue', opts = {}) {
  if (mat.userData.__organic) return mat;
  const p = { ...organicParams(kind), ...opts };
  const maps = getOrganicMaps(kind);
  // 不再把 2D 平面 UV 的 normalMap/roughnessMap 直接挂到材质，改用片元内 Triplanar 映射
  mat.normalMap = null;
  mat.roughnessMap = null;
  if (mat.ior === undefined || mat.ior === 1.5) mat.ior = p.ior;
  mat.specularIntensity = mat.specularIntensity === undefined || mat.specularIntensity === 1 ? 0.96 : mat.specularIntensity;
  mat.envMapIntensity = p.envMapIntensity;

  mat.userData.__organic = {
    uOrgPack: { value: maps.packTex },
    uTriScale: { value: p.triScale },
    uNormalScale: { value: p.normalScale },
    uWetScale: { value: p.wetScale },
    uRoughVar: { value: p.roughVar },
    uSssAmt: { value: p.sss },
    uMottle: { value: p.mottle },
    uCcVar: { value: p.ccVar },
    uClinicalDeepen: { value: p.clinicalDeepen },
    uSeptumTint: { value: p.septumTint ?? 0.0 },
    uSssTint: { value: new THREE.Vector3(...p.sssTint) },
    // 引用全局共享 uniform 对象，运行时修改立即生效
    uStyleClinical: ORGANIC_GLOBALS.uStyleClinical,
    uDebugClay: ORGANIC_GLOBALS.uDebugClay,
    uKeyDirWorld: ORGANIC_GLOBALS.uKeyDirWorld,
    uRimDirWorld: ORGANIC_GLOBALS.uRimDirWorld,
  };

  mat.onBeforeCompile = function (shader) {
    Object.assign(shader.uniforms, this.userData.__organic);

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', /* glsl */`#include <common>
attribute vec2 aBio;
varying vec3 vOrgPos;
varying vec3 vOrgNorm;
varying vec2 vBio;
varying vec3 vOrgX;
varying vec3 vOrgY;
varying vec3 vOrgZ;`)
      .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
  vOrgPos = position;
  vOrgNorm = normalize(normal);
  vBio = aBio;
  vOrgX = normalize(normalMatrix * vec3(1.0, 0.0, 0.0));
  vOrgY = normalize(normalMatrix * vec3(0.0, 1.0, 0.0));
  vOrgZ = normalize(normalMatrix * vec3(0.0, 0.0, 1.0));`);

    let f = shader.fragmentShader;
    f = f.replace('#include <common>', '#include <common>\n' + FRAG_HEADER);

    // 1) 色彩 + 三平面采样 + 曲率暖色凹陷 + 双风格色板 + Clay 审查模式
    f = f.replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
{
  vec3 on = normalize(vOrgNorm);
  vec3 aw = pow(abs(on), vec3(4.0));
  aw /= max(aw.x + aw.y + aw.z, 1e-5);
  vec4 tx = texture2D(uOrgPack, vOrgPos.zy * uTriScale);
  vec4 ty = texture2D(uOrgPack, vOrgPos.xz * uTriScale);
  vec4 tz = texture2D(uOrgPack, vOrgPos.xy * uTriScale);
  ogTriRough = tx.a * aw.x + ty.a * aw.y + tz.a * aw.z;
  ogTriSeptum = tx.b * aw.x + ty.b * aw.y + tz.b * aw.z;
  vec2 sx = (tx.rg * 2.0 - 1.0) * uNormalScale;
  vec2 sy = (ty.rg * 2.0 - 1.0) * uNormalScale;
  vec2 sz = (tz.rg * 2.0 - 1.0) * uNormalScale;
  vec3 dObj = vec3(0.0, sx.y, sx.x) * aw.x + vec3(sy.x, 0.0, sy.y) * aw.y + vec3(sz.x, sz.y, 0.0) * aw.z;
  ogTriDelta = dObj - on * dot(dObj, on);

  ogWet = ogNoise(vOrgPos * uWetScale + vec3(3.7, 1.9, 8.2));
  float ogMottle = ogNoise(vOrgPos * uWetScale * 2.3 + vec3(21.1, 4.3, 9.7));
  float ogCurv = vBio.y * 2.0 - 1.0;
  float ogCav = clamp(-ogCurv, 0.0, 1.0);
  float ogRidge = clamp(ogCurv, 0.0, 1.0);

  // 组织斑驳 + 肺小叶/肝小叶微隔网纹 + 凹沟暖红饱和压深 + 凸脊微提亮
  diffuseColor.rgb *= 1.0 + (ogMottle - 0.5) * uMottle;
  if (uSeptumTint > 0.001) {
    vec3 sepCol = mix(vec3(0.66, 0.56, 0.64), vec3(0.46, 0.34, 0.42), uStyleClinical);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * sepCol, ogTriSeptum * uSeptumTint);
  }
  vec3 cavTint = mix(vec3(1.0), vec3(0.88, 0.68, 0.62), ogCav * 0.42);
  diffuseColor.rgb *= cavTint;
  diffuseColor.rgb *= 1.0 + ogRidge * 0.05;

  // Clinical 风格：压深至医学氧合组织色板（克制过饱和，避免暗部糊红）
  if (uStyleClinical > 0.001) {
    float luma = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    vec3 clinCol = mix(vec3(luma), diffuseColor.rgb, 1.15);
    clinCol *= mix(vec3(1.0), vec3(0.74, 0.50, 0.48), uClinicalDeepen);
    diffuseColor.rgb = mix(diffuseColor.rgb, clamp(clinCol, 0.01, 1.0), uStyleClinical);
  }

  // Clay 素模审查模式：严格纯中性暖灰雕塑泥（零彩色/暖红污染），专检轮廓、接缝与法线
  if (uDebugClay > 0.001) {
    vec3 clayCol = vec3(0.80, 0.785, 0.765) * (1.0 - ogCav * 0.14 + ogRidge * 0.05);
    diffuseColor.rgb = mix(diffuseColor.rgb, clayCol, uDebugClay);
  }
}`);

    // 2) 粗糙度：Triplanar 干湿微纹理 + 凹沟微湿；Clinical 模式凸面保持 0.28..0.42 生物光泽、凹沟 0.14..0.22 湿润
    f = f.replace('#include <roughnessmap_fragment>', /* glsl */`#include <roughnessmap_fragment>
{
  float ogCavR = clamp(-(vBio.y * 2.0 - 1.0), 0.0, 1.0);
  float rVinyl = clamp(roughnessFactor * (0.80 + 0.30 * ogTriRough) + (0.5 - ogWet) * uRoughVar - ogCavR * 0.10, 0.24, 0.94);
  float rClin  = clamp(mix(0.36, 0.16, clamp(ogCavR * 0.75 + ogWet * 0.45, 0.0, 1.0)) * (0.78 + 0.36 * ogTriRough), 0.13, 0.56);
  roughnessFactor = mix(mix(rVinyl, rClin, uStyleClinical), 0.80, uDebugClay);
}`);

    // 3) Triplanar 法线扰动（Clinical 模式略增高频微起伏打散块状高光，Clay 模式保持适度微雕清晰度）
    f = f.replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
{
  float nStrength = mix(mix(1.0, 1.28, uStyleClinical), 0.32, uDebugClay);
  vec3 dView = (vOrgX * ogTriDelta.x + vOrgY * ogTriDelta.y + vOrgZ * ogTriDelta.z) * faceDirection;
  normal = normalize(normal + dView * nStrength);
}`);

    // 4) 清漆法线随湿润度柔和贴合（湿膜更平、干膜略随颗粒）；守卫 USE_CLEARCOAT 防止无 clearcoat 材质报未声明变量
    f = f.replace('#include <clearcoat_normal_fragment_begin>', /* glsl */`#include <clearcoat_normal_fragment_begin>
  #ifdef USE_CLEARCOAT
    clearcoatNormal = normalize(mix(clearcoatNormal, normal, mix(0.45 - 0.25 * ogWet, 0.16, uStyleClinical)));
  #endif`);

    f = f.replace('#include <lights_physical_fragment>', patchedLightsPhysicalChunk());
    f = f.replace('#include <lights_fragment_maps>', patchedLightsMapsChunk());

    // 5) 真实光感次表面散射（Wrap 明暗交界暖光 + 主光/轮廓光背光透射 + 厚度调制 + 温和掠射透润）
    f = f.replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
{
  if (uDebugClay < 0.999) {
    vec3 ogV = normalize(vViewPosition);
    vec3 ogKeyV = normalize((viewMatrix * vec4(uKeyDirWorld, 0.0)).xyz);
    vec3 ogRimV = normalize((viewMatrix * vec4(uRimDirWorld, 0.0)).xyz);
    float thin = mix(0.32, 1.0, vBio.x);

    // 背光透射（Barré-Brisebois 近似）：薄缘在轮廓光/主光下自然透暖
    vec3 hRim = normalize(ogRimV + normal * 0.42);
    float backRim = pow(saturate(dot(ogV, -hRim)), 2.6);
    vec3 hKey = normalize(ogKeyV + normal * 0.48);
    float backKey = pow(saturate(dot(ogV, -hKey)), 3.2);

    // 明暗交界暖色包裹（消除暗部发灰发粉，赋予硅胶/生物组织温润过渡）
    float ndl = dot(normal, ogKeyV);
    float wrapTerm = saturate((ndl + 0.46) / 1.46) * (1.0 - saturate(ndl * 1.15));

    // 温和掠射透润
    float ndv = saturate(dot(normal, ogV));
    float fres = pow(1.0 - ndv, 3.0);

    vec3 tint = mix(uSssTint, vec3(1.0, 0.36, 0.26), uStyleClinical * 0.55);
    float sssPower = ((backRim * 0.58 + backKey * 0.38) * thin + wrapTerm * 0.34 + fres * 0.20) * uSssAmt * mix(1.0, 1.22, uStyleClinical);
    totalEmissiveRadiance += diffuseColor.rgb * tint * sssPower * (1.0 - uDebugClay);
  }
}`);

    shader.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => `organic3|${kind}`;
  mat.needsUpdate = true;
  return mat;
}
