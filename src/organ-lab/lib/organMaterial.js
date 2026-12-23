// 器官 PBR 材质（风格 A 延续，AAA 渲染管线）：
//   1) 每类组织程序化生成可平铺的法线贴图 + 粗糙度贴图（DataTexture，无外部资源）：
//      法线贴图承载组织颗粒 / 孔隙微起伏；粗糙度贴图承载干湿分区与微颗粒差异；
//      统一挂到 MeshPhysicalMaterial.normalMap / roughnessMap，所有器官、血管、骨骼、脂肪、巩膜与透明体一致生效。
//   2) 物体空间低频「湿润度」/ 斑驳噪声 → 粗糙度与清漆粗糙度宏观分区（湿区更亮更聚光，干区更粉更哑）
//   3) 掠射角暖色透光（fresnel 伪次表面）→ 边缘像半透软组织，而不是粉笔/塑料
//   4) 物理基础：ior / specularIntensity / envMapIntensity 与程序化 HDR 摄影棚 IBL 配合，给出随视角滑动的真实高光。
// 全部是顶点位置 / 贴图坐标的纯函数：不含时间、不含随机数，seek(t) 逐帧确定。
import * as THREE from 'three';
// 只深引需要改写的两个 shader chunk 字符串（避免把整个 ShaderChunk 注册表打进 Worker 回退包）
import LIGHTS_PHYSICAL_CHUNK from 'three/src/renderers/shaders/ShaderChunk/lights_physical_fragment.glsl.js';
import LIGHTS_FRAGMENT_MAPS_CHUNK from 'three/src/renderers/shaders/ShaderChunk/lights_fragment_maps.glsl.js';

const ORGANIC = {
  // grainFreq/grainAmp 仅作保留参数（微起伏已由法线贴图承担）；wetScale 湿润斑块尺度 · roughVar 粗糙度摆幅
  // sss 边缘透光强度 · mottle 颜色微斑驳 · ccVar 清漆粗糙度摆幅 · normalScale 法线贴图强度
  tissue: { grainFreq: 15, grainAmp: 0.0055, wetScale: 2.3, roughVar: 0.34, sss: 0.17, mottle: 0.07, ccVar: 0.55, normalScale: 0.62, ior: 1.42, envMapIntensity: 0.46 },
  vessel: { grainFreq: 22, grainAmp: 0.0035, wetScale: 3.2, roughVar: 0.32, sss: 0.11, mottle: 0.05, ccVar: 0.45, normalScale: 0.52, ior: 1.42, envMapIntensity: 0.50 },
  fat: { grainFreq: 13, grainAmp: 0.005, wetScale: 2.0, roughVar: 0.30, sss: 0.22, mottle: 0.08, ccVar: 0.50, normalScale: 0.66, ior: 1.40, envMapIntensity: 0.42 },
  bone: { grainFreq: 30, grainAmp: 0.0024, wetScale: 3.0, roughVar: 0.22, sss: 0.05, mottle: 0.05, ccVar: 0.35, normalScale: 0.56, ior: 1.48, envMapIntensity: 0.44 },
  gloss: { grainFreq: 18, grainAmp: 0.0015, wetScale: 3.0, roughVar: 0.10, sss: 0.05, mottle: 0.03, ccVar: 0.18, normalScale: 0.26, ior: 1.46, envMapIntensity: 0.95 },
  sclera: { grainFreq: 10, grainAmp: 0.0012, wetScale: 1.5, roughVar: 0.05, sss: 0.06, mottle: 0.015, ccVar: 0.15, normalScale: 0.30, ior: 1.44, envMapIntensity: 0.66 },
};

export function organicParams(kind) {
  return ORGANIC[kind] || ORGANIC.tissue;
}

// ---------- 可平铺程序化噪声 ----------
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

const TEX_SIZE = 256;
const PBR_CFG = {
  tissue: { seed: 11, octaves: [[8, 0.46], [16, 0.27], [32, 0.17], [64, 0.10]], ridges: 0.55, pits: 0.35, normalStrength: 3.2, roughLo: 0.70, roughHi: 0.97, roughPatch: 4, roughGrain: 26 },
  vessel: { seed: 23, octaves: [[10, 0.42], [20, 0.28], [40, 0.19], [80, 0.11]], ridges: 0.35, pits: 0.25, normalStrength: 2.7, roughLo: 0.60, roughHi: 0.90, roughPatch: 5, roughGrain: 30 },
  fat: { seed: 37, octaves: [[6, 0.50], [12, 0.27], [24, 0.15], [48, 0.08]], ridges: 0.25, pits: 0.42, normalStrength: 2.9, roughLo: 0.74, roughHi: 0.98, roughPatch: 3, roughGrain: 22 },
  bone: { seed: 41, octaves: [[12, 0.40], [24, 0.28], [48, 0.20], [96, 0.12]], ridges: 0.65, pits: 0.55, normalStrength: 3.0, roughLo: 0.66, roughHi: 0.92, roughPatch: 6, roughGrain: 40 },
  gloss: { seed: 53, octaves: [[8, 0.55], [16, 0.30], [32, 0.15]], ridges: 0.15, pits: 0.10, normalStrength: 1.2, roughLo: 0.82, roughHi: 1.0, roughPatch: 4, roughGrain: 18 },
  sclera: { seed: 67, octaves: [[8, 0.55], [16, 0.30], [32, 0.15]], ridges: 0.20, pits: 0.12, normalStrength: 1.3, roughLo: 0.80, roughHi: 1.0, roughPatch: 4, roughGrain: 16 },
};

const _pbrMaps = new Map();

/** 生成（并缓存）某类组织的法线贴图 + 粗糙度贴图。两张贴图共享同一套 UV 与 repeat，保证凹凸与粗糙度对齐。 */
export function getOrganicMaps(kind = 'tissue') {
  const key = ORGANIC[kind] ? kind : 'tissue';
  if (_pbrMaps.has(key)) return _pbrMaps.get(key);
  const cfg = PBR_CFG[key];
  const S = TEX_SIZE;
  const noises = cfg.octaves.map(([period, w], i) => ({ fn: makeTileNoise(period, cfg.seed + i * 17), period, w }));
  const ridgePeriod = Math.max(16, cfg.octaves[2][0]);
  const ridgeNoise = makeTileNoise(ridgePeriod, cfg.seed + 101);
  const pitNoise = makeTileNoise(96, cfg.seed + 211);
  const patchNoise = makeTileNoise(cfg.roughPatch, cfg.seed + 307);
  const microNoise = makeTileNoise(cfg.roughGrain, cfg.seed + 401);

  const H = new Float32Array(S * S);
  const R = new Float32Array(S * S);
  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      let h = 0;
      for (let k = 0; k < noises.length; k++) {
        const n = noises[k];
        h += n.w * n.fn(u * n.period, v * n.period);
      }
      // 纤维 / 脊线（ridged noise）与毛孔（尖锐低谷）
      const rg = 1 - Math.abs(2 * ridgeNoise(u * ridgePeriod, v * ridgePeriod) - 1);
      h += cfg.ridges * 0.16 * rg;
      const pn = pitNoise(u * 96, v * 96);
      h -= cfg.pits * 0.10 * Math.pow(Math.max(0, 0.55 - pn) / 0.55, 1.6);
      H[y * S + x] = h;

      // 粗糙度：低频干湿斑块 + 微颗粒 + 毛孔，均值锚定在 0.86（与材质基准粗糙度相乘后观感接近原值）
      const patch = patchNoise(u * cfg.roughPatch, v * cfg.roughPatch);
      const micro = microNoise(u * cfg.roughGrain, v * cfg.roughGrain);
      let r = 0.86 + (patch - 0.5) * 0.50 + (micro - 0.5) * 0.18 + (rg - 0.5) * 0.10 - (pn < 0.4 ? (0.4 - pn) * 0.30 : 0);
      r = Math.max(cfg.roughLo, Math.min(cfg.roughHi, r));
      R[y * S + x] = r;
    }
  }

  // 法线贴图（切线空间，平铺 wrap）与粗糙度贴图
  const nData = new Uint8Array(S * S * 4);
  const rData = new Uint8Array(S * S * 4);
  const wrap = (i) => ((i % S) + S) % S;
  let rSum = 0;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = y * S + x;
      const dx = (H[y * S + wrap(x + 1)] - H[y * S + wrap(x - 1)]) * cfg.normalStrength * 1.35;
      const dy = (H[wrap(y + 1) * S + x] - H[wrap(y - 1) * S + x]) * cfg.normalStrength * 1.35;
      let nx = -dx, ny = -dy, nz = 1;
      const l = Math.hypot(nx, ny, nz);
      nx /= l; ny /= l; nz /= l;
      const o = i * 4;
      nData[o] = Math.round((nx * 0.5 + 0.5) * 255);
      nData[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nData[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      nData[o + 3] = 255;
      const rv = Math.round(R[i] * 255);
      rData[o] = rv; rData[o + 1] = rv; rData[o + 2] = rv; rData[o + 3] = 255;
      rSum += R[i];
    }
  }
  const meanRough = rSum / (S * S);
  const mk = (data) => {
    const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.colorSpace = THREE.NoColorSpace;
    t.needsUpdate = true;
    return t;
  };
  const maps = { normalMap: mk(nData), roughnessMap: mk(rData), meanRoughness: meanRough };
  _pbrMaps.set(key, maps);
  return maps;
}

/** 保证几何带 UV（预烘焙 / Worker 传输会丢 uv；统一用物体空间平面投影补齐，连续无缝、贴合有机形态）。 */
export function ensureOrganicUV(geo) {
  if (!geo || !geo.attributes || !geo.attributes.position || geo.attributes.uv) return false;
  const pos = geo.attributes.position;
  const n = pos.count;
  const uv = new Float32Array(n * 2);
  const arr = pos.array, pe = pos.itemSize || 3;
  for (let i = 0; i < n; i++) {
    const x = arr[i * pe], y = arr[i * pe + 1], z = arr[i * pe + 2];
    uv[i * 2] = x * 0.85 + z * 0.18;
    uv[i * 2 + 1] = y * 0.85 + z * 0.22;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return true;
}

/** 给整个器官 Group 的所有网格补齐 UV（材质贴图一致生效）。 */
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
uniform float uGrainFreq;
uniform float uGrainAmp;
uniform float uWetScale;
uniform float uRoughVar;
uniform float uSssAmt;
uniform float uMottle;
uniform float uCcVar;
uniform vec3  uSssTint;
float ogGrain;
float ogWet;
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
float ogFbm(vec3 p) {
  return 0.66 * ogNoise(p) + 0.34 * ogNoise(p * 2.63 + vec3(17.3, 5.1, 11.9));
}
`;

// 取 three 自带的 lights_physical_fragment，仅把 clearcoatRoughness 一行改为随湿润度起伏，再内联进片元
function patchedLightsPhysicalChunk() {
  const src = LIGHTS_PHYSICAL_CHUNK;
  const needle = 'material.clearcoatRoughness = clearcoatRoughness;';
  if (!src.includes(needle)) return src;
  return src.replace(
    needle,
    'material.clearcoatRoughness = clamp( clearcoatRoughness * mix( 1.0 + uCcVar, 1.0 - uCcVar * 0.75, ogWet ), 0.045, 1.0 );'
  );
}

// 环境贴图只取「镜面反射」，不叠加漫反射辐照（漫反射仍由主光/半球/补光决定，保持糖果色板不被环境冲淡）
function patchedLightsMapsChunk() {
  const src = LIGHTS_FRAGMENT_MAPS_CHUNK;
  return src.replace(
    'iblIrradiance += getIBLIrradiance( geometryNormal );',
    '/* organ-lab: env diffuse irradiance intentionally skipped — specular IBL only */'
  );
}

/** 给 MeshPhysicalMaterial 挂上有机 PBR 材质：法线贴图 + 粗糙度贴图 + 宏观湿润度 / 色彩斑驳 / 边缘透光。 */
export function enhanceOrganicMat(mat, kind = 'tissue', opts = {}) {
  if (mat.userData.__organic) return mat;
  const p = { ...organicParams(kind), ...opts };
  const maps = getOrganicMaps(kind);
  // 物理材质贴图（所有对象一致）：切线空间法线贴图 + 线性粗糙度贴图
  mat.normalMap = maps.normalMap;
  mat.normalMapType = THREE.TangentSpaceNormalMap;
  mat.normalScale = new THREE.Vector2(p.normalScale, p.normalScale);
  mat.roughnessMap = maps.roughnessMap;
  // roughnessMap 的均值约 0.86，预先补偿基准粗糙度，让最终观感与设定的 nominal roughness 一致
  if (typeof mat.roughness === 'number' && maps.meanRoughness > 0.05) {
    mat.roughness = Math.min(1.0, mat.roughness / maps.meanRoughness);
  }
  if (mat.ior === undefined || mat.ior === 1.5) mat.ior = p.ior;
  mat.specularIntensity = mat.specularIntensity === undefined || mat.specularIntensity === 1 ? 0.92 : mat.specularIntensity;
  mat.envMapIntensity = p.envMapIntensity;
  mat.userData.__organic = {
    uGrainFreq: { value: p.grainFreq },
    uGrainAmp: { value: p.grainAmp },
    uWetScale: { value: p.wetScale },
    uRoughVar: { value: p.roughVar },
    uSssAmt: { value: p.sss },
    uMottle: { value: p.mottle },
    uCcVar: { value: p.ccVar },
    uSssTint: { value: new THREE.Vector3(1.0, 0.70, 0.52) },
  };
  mat.onBeforeCompile = function (shader, renderer) {
    Object.assign(shader.uniforms, this.userData.__organic);

    // 顶点：把物体空间位置传进片元（噪声锚在器官上，旋转/相机移动不游动）
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vOrgPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvOrgPos = position;');

    let f = shader.fragmentShader;
    f = f.replace('#include <common>', '#include <common>\n' + FRAG_HEADER);

    // 颜色之后：算好湿润度 / 斑驳两个噪声标量；给底色加一点斑驳，避免大面积死板
    f = f.replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
{
  ogWet = ogNoise(vOrgPos * uWetScale + vec3(3.7, 1.9, 8.2));
  float ogMottle = ogNoise(vOrgPos * uWetScale * 2.3 + vec3(21.1, 4.3, 9.7));
  diffuseColor.rgb *= 1.0 + (ogMottle - 0.5) * uMottle;
}`);

    // 粗糙度：roughnessMap 先给出贴图级干湿/微颗粒（three 原生 roughnessmap_fragment），再叠物体空间大尺度湿润分区
    f = f.replace('#include <roughnessmap_fragment>', /* glsl */`#include <roughnessmap_fragment>
  roughnessFactor = clamp(roughnessFactor + (0.5 - ogWet) * uRoughVar, 0.16, 1.0);`);

    // 法线：three 原生 normalMap 切线空间法线贴图（normal_fragment_maps）生效；这里不再做屏幕导数凹凸，避免与法线贴图重复。

    // 清漆法线跟一部分颗粒（湿膜更平、干膜更显颗粒）
    f = f.replace('#include <clearcoat_normal_fragment_begin>', /* glsl */`#include <clearcoat_normal_fragment_begin>
  clearcoatNormal = normalize(mix(clearcoatNormal, normal, 0.5 - 0.25 * ogWet));`);

    // 清漆粗糙度随湿润度起伏（内联打过补丁的 chunk）
    f = f.replace('#include <lights_physical_fragment>', patchedLightsPhysicalChunk());

    // 间接光：环境贴图只贡献镜面反射（湿润高光），不贡献漫反射
    f = f.replace('#include <lights_fragment_maps>', patchedLightsMapsChunk());

    // 边缘透光：掠射角暖色 fresnel 叠加（伪次表面）
    f = f.replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
{
  vec3 ogView = normalize(vViewPosition);
  float ogNdV = saturate(dot(normal, ogView));
  float ogRim = 1.0 - ogNdV;
  ogRim = ogRim * ogRim * ogRim;
  totalEmissiveRadiance += diffuseColor.rgb * uSssTint * (ogRim * uSssAmt);
}`);
    shader.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => `organic2|${kind}`;
  mat.needsUpdate = true;
  return mat;
}
