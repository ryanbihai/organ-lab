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
  ao.configuration.halfRes = false;
  ao.configuration.gammaCorrection = false;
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
    setSize(w, h) {
      composer.setSize(w, h);
      ao.setSize(w, h);
    },
    setBloom(v) { bloom.intensity = v; },
  };
}