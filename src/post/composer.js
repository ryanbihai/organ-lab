import * as THREE from 'three';
import {
  EffectComposer, RenderPass, EffectPass, BloomEffect, SMAAEffect, SMAAPreset,
  ToneMappingEffect, ToneMappingMode, BlendFunction,
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { P } from '../config/palette.js';

export function createPost(renderer, scene, camera, w, h) {
  const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
  composer.addPass(new RenderPass(scene, camera));

  const ao = new N8AOPostPass(scene, camera, w, h);
  ao.configuration.aoRadius = 0.55;
  ao.configuration.distanceFalloff = 1.0;
  ao.configuration.intensity = 1.75;
  ao.configuration.color = new THREE.Color(P.aoWarm);
  ao.configuration.gammaCorrection = false;
  // 默认「均衡」档：半分辨率 AO + 深度感知上采样，采样数减半（16→8 / 8→4 / 迭代 2→1）
  // 全屏 AO 是全片最大的单帧开销；high 档由 setAOQuality('high') 还原为全分辨率高采样。
  ao.configuration.halfRes = true;
  ao.configuration.aoSamples = 8;
  ao.configuration.denoiseSamples = 4;
  ao.configuration.denoiseIterations = 1;
  composer.addPass(ao);

  const bloom = new BloomEffect({
    blendFunction: BlendFunction.ADD,
    luminanceThreshold: 1.02,
    luminanceSmoothing: 0.25,
    intensity: 0.35,
    mipmapBlur: true,
    radius: 0.5,
  });

  const effectPass = new EffectPass(
    camera,
    bloom,
    new SMAAEffect({ preset: SMAAPreset.ULTRA }),
    // 说明：实测 NeutralToneMapping 会把奶油底 #fef7e4 压成米黄 (237,218,179)；
    // 改用 LINEAR（曝光 1.0）+ 控制灯光不过曝，可精确还原 #fef7e4 与糖果色板。
    new ToneMappingEffect({ mode: ToneMappingMode.LINEAR }),
  );
  composer.addPass(effectPass);

  return {
    composer, ao, bloom, effectPass,
    /** 画质档：high = 全分辨率 AO 高采样；balanced = 半分辨率 AO 低采样（默认） */
    setAOQuality(tier) {
      const hi = tier === 'high';
      ao.configuration.halfRes = !hi;
      ao.configuration.aoSamples = hi ? 16 : 8;
      ao.configuration.denoiseSamples = hi ? 8 : 4;
      ao.configuration.denoiseIterations = hi ? 2 : 1;
    },
    setSize(w, h) {
      // 只交给 composer：它会按 renderer.getDrawingBufferSize()（CSS 尺寸 × 像素比）给每个 pass 设尺寸。
      // 之前这里又用 CSS 像素调用 ao.setSize(w, h)，像素比 ≠ 1（125%/150% 缩放、Retina、自适应分辨率）时
      // 会把 N8AO 的内部缓冲尺寸覆盖错（比深度缓冲小一圈），半分辨率路径下表现为灰色重影/错位模糊。
      composer.setSize(w, h);
    },
    setBloom(v) { bloom.intensity = v; },
  };
}