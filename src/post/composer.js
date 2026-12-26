import * as THREE from 'three';
import {
  EffectComposer, EffectPass, BloomEffect,
  ToneMappingEffect, ToneMappingMode, BlendFunction, VignetteEffect, NoiseEffect, HueSaturationEffect, BrightnessContrastEffect,
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { TAARenderPass } from './taaPass.js';
import { P } from '../config/palette.js';

export function createPost(renderer, scene, camera, w, h) {
  const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });

  // ---- 1) TAA 场景渲染（HDR HalfFloat + 深度）+ 时间抗锯齿 + 屏幕空间接触阴影 ----
  //     替代原 RenderPass：场景只渲染一次，所有后续后处理都在解析后的线性 HDR 画面上进行。
  const taa = new TAARenderPass(scene, camera);
  composer.addPass(taa);

  // ---- 2) 环境光遮蔽（N8AO）：半分辨率 + 深度感知上采样；high 档全分辨率 ----
  const ao = new N8AOPostPass(scene, camera, w, h);
  ao.configuration.aoRadius = 0.55;
  ao.configuration.distanceFalloff = 1.0;
  ao.configuration.intensity = 1.75;
  ao.configuration.color = new THREE.Color(P.aoWarm);
  ao.configuration.gammaCorrection = false;
  ao.configuration.halfRes = true;
  ao.configuration.aoSamples = 8;
  ao.configuration.denoiseSamples = 4;
  ao.configuration.denoiseIterations = 1;
  composer.addPass(ao);

  // ---- 3) 镜头后处理链：柔和光晕 → ACES 电影级色调映射 → 暗角 → 细腻胶片颗粒 ----
  const bloom = new BloomEffect({
    blendFunction: BlendFunction.ADD,
    luminanceThreshold: 1.42,
    luminanceSmoothing: 0.24,
    intensity: 0.5,
    mipmapBlur: true,
    levels: 6,          // 6 级 mip（原默认 8 级）：柔和光晕 + 更省开销
    radius: 0.62,
  });
  const tone = new ToneMappingEffect({
    mode: ToneMappingMode.ACES_FILMIC,
    whitePoint: 6.5,
  });
  const vignette = new VignetteEffect({
    blendFunction: BlendFunction.NORMAL,
    offset: 0.72,
    darkness: 0.16,
  });
  const grain = new NoiseEffect({
    blendFunction: BlendFunction.SOFT_LIGHT,
    premultiply: true,
  });
  grain.blendMode.opacity.value = 0.03;

  // 电影级调色：ACES 色调映射之后适度提饱和（0.07 防背面过饱和）
  const grade = new HueSaturationEffect({ saturation: 0.07 });
  const contrast = new BrightnessContrastEffect({ brightness: 0.0, contrast: 0.04 });
  const effectPass = new EffectPass(camera, bloom, tone, grade, contrast, vignette, grain);
  composer.addPass(effectPass);

  return {
    composer, taa, ao, bloom, tone, grade, contrast, vignette, grain, effectPass,
    render(dt, deterministic = false) {
      taa.deterministic = !!deterministic;
      // 确定性出图（seek / 逐帧导出）：关闭随时间推进的胶片颗粒，保证同一 t 多次导出逐字节一致
      const gOp = grain.blendMode.opacity.value;
      if (deterministic) grain.blendMode.opacity.value = 0;
      composer.render(dt);
      if (deterministic) grain.blendMode.opacity.value = gOp;
    },
    resetTAA() { taa.resetHistory(); },
    setKeyLight(light) { taa.setKeyLight(light); },
    setContactShadow(opts = {}) {
      if (opts.strength !== undefined) taa.shadowStrength = opts.strength;
      if (opts.radius !== undefined) taa.shadowRadius = opts.radius;
      if (opts.bias !== undefined) taa.shadowBias = opts.bias;
      if (opts.thickness !== undefined) taa.shadowThickness = opts.thickness;
    },
    setExposure(v) {
      renderer.toneMappingExposure = v;
    },
    /** Clay 素模审查模式：切换纯中性灰 AO、中性接触阴影、零饱和增强，杜绝暖红染色污染 */
    setClayMode(on) {
      if (on) {
        ao.configuration.color = new THREE.Color('#4c4c4c');
        taa.setShadowTint(0.56, 0.56, 0.56);
        grade.saturation = 0.0;
      } else {
        ao.configuration.color = new THREE.Color(P.aoWarm);
        taa.setShadowTint(0.68, 0.56, 0.52);
        grade.saturation = 0.07;
      }
      taa.resetHistory();
    },
    /** 画质档：high = 全分辨率 AO 高采样 + 8 样本确定性 TAA + 接触阴影；balanced = 半分辨率 AO + 4 样本；low = 关闭 AO/接触阴影 */
    setAOQuality(tier) {
      const hi = tier === 'high';
      const low = tier === 'low';
      ao.enabled = !low;
      ao.configuration.halfRes = !hi;
      ao.configuration.aoSamples = hi ? 16 : 8;
      ao.configuration.denoiseSamples = hi ? 8 : 4;
      ao.configuration.denoiseIterations = hi ? 2 : 1;
      taa.setQuality(tier);
      taa.setContactStrength(low ? 0 : hi ? 0.76 : 0.68);
      bloom.intensity = low ? 0.3 : hi ? 0.52 : 0.4;
      if (low) {
        bloom.levels = 4;
        grain.blendMode.opacity.value = 0;
      } else {
        bloom.levels = 6;
        grain.blendMode.opacity.value = 0.03;
      }
    },
    setSize(w, h) {
      // 只交给 composer：它会按 renderer.getDrawingBufferSize()（CSS 尺寸 × 像素比）给每个 pass 设尺寸
      composer.setSize(w, h);
      taa.resetHistory();
    },
    setBloom(v) { bloom.intensity = v; },
  };
}