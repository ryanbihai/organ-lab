// 器官材质增强（风格 A 延续）：在 MeshPhysicalMaterial 上注入
//   1) 物体空间低频「湿润度」噪声 → 粗糙度 / 清漆粗糙度分区（湿区更亮更聚光，干区更粉更哑）
//   2) 高频微颗粒 fbm 高度场 → 屏幕空间导数凹凸（无贴图、无 UV 依赖，近看有组织颗粒感）
//   3) 掠射角暖色透光（fresnel 伪次表面）→ 边缘像半透软组织，而不是粉笔/塑料
// 全部是顶点位置/法线的纯函数：不含时间、不含随机数，seek(t) 逐帧确定。
import * as THREE from 'three';
// 只深引需要改写的两个 shader chunk 字符串（避免把整个 ShaderChunk 注册表打进 Worker 回退包）
import LIGHTS_PHYSICAL_CHUNK from 'three/src/renderers/shaders/ShaderChunk/lights_physical_fragment.glsl.js';
import LIGHTS_FRAGMENT_MAPS_CHUNK from 'three/src/renderers/shaders/ShaderChunk/lights_fragment_maps.glsl.js';

const ORGANIC = {
  // grainFreq 颗粒频率(单位^-1) · grainAmp 凹凸强度 · wetScale 湿润斑块尺度 · roughVar 粗糙度摆幅
  // sss 边缘透光强度 · mottle 颜色微斑驳 · ccVar 清漆粗糙度摆幅
  tissue: { grainFreq: 15, grainAmp: 0.0055, wetScale: 2.3, roughVar: 0.44, sss: 0.17, mottle: 0.07, ccVar: 0.55 },
  vessel: { grainFreq: 22, grainAmp: 0.0035, wetScale: 3.2, roughVar: 0.40, sss: 0.11, mottle: 0.05, ccVar: 0.45 },
  fat: { grainFreq: 13, grainAmp: 0.005, wetScale: 2.0, roughVar: 0.36, sss: 0.22, mottle: 0.08, ccVar: 0.50 },
  bone: { grainFreq: 30, grainAmp: 0.0024, wetScale: 3.0, roughVar: 0.24, sss: 0.05, mottle: 0.05, ccVar: 0.35 },
  gloss: { grainFreq: 18, grainAmp: 0.0015, wetScale: 3.0, roughVar: 0.12, sss: 0.05, mottle: 0.03, ccVar: 0.18 },
  sclera: { grainFreq: 10, grainAmp: 0.0012, wetScale: 1.5, roughVar: 0.06, sss: 0.06, mottle: 0.015, ccVar: 0.15 },
};

export function organicParams(kind) {
  return ORGANIC[kind] || ORGANIC.tissue;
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

const NOOP = function () {};

/** 给 MeshPhysicalMaterial 挂上有机材质 shader 补丁（幂等）。opts 可覆盖默认参数。 */
export function enhanceOrganicMat(mat, kind = 'tissue', opts = {}) {
  if (mat.userData.__organic) return mat;
  const p = { ...organicParams(kind), ...opts };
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

    // 颜色之后：算好颗粒/湿润两个噪声标量；给底色加一点斑驳，避免大面积死板
    f = f.replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
{
  ogGrain = ogFbm(vOrgPos * uGrainFreq);
  ogWet = ogNoise(vOrgPos * uWetScale + vec3(3.7, 1.9, 8.2));
  float ogMottle = ogNoise(vOrgPos * uWetScale * 2.3 + vec3(21.1, 4.3, 9.7));
  diffuseColor.rgb *= 1.0 + (ogMottle - 0.5) * uMottle;
}`);

    // 粗糙度：湿区更光滑、干区更粉；再叠一档颗粒微起伏
    f = f.replace('#include <roughnessmap_fragment>', /* glsl */`#include <roughnessmap_fragment>
  roughnessFactor = clamp(roughnessFactor + (0.5 - ogWet) * uRoughVar + (0.5 - ogGrain) * uRoughVar * 0.30, 0.18, 1.0);`);

    // 法线：物体空间高度场 → 屏幕导数凹凸（Mikkelsen 表面梯度，不依赖 UV）
    f = f.replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
{
  vec3 ogSigX = dFdx(-vViewPosition);
  vec3 ogSigY = dFdy(-vViewPosition);
  vec2 ogDh = vec2(dFdx(ogGrain), dFdy(ogGrain)) * uGrainAmp;
  vec3 ogR1 = cross(ogSigY, normal);
  vec3 ogR2 = cross(normal, ogSigX);
  float ogDet = dot(ogSigX, ogR1) * faceDirection;
  vec3 ogGrad = sign(ogDet) * (ogDh.x * ogR1 + ogDh.y * ogR2);
  normal = normalize(abs(ogDet) * normal - ogGrad);
}`);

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
  mat.customProgramCacheKey = () => `organic1|${kind}`;
  mat.needsUpdate = true;
  return mat;
}