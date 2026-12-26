// AAA 渲染管线第一步：抖动子像素场景渲染 + 时间抗锯齿（TAA）+ 屏幕空间接触阴影（Contact Shadows）
//  - 实时：逐帧 Halton 亚像素抖动 → 深度重投影历史帧 → 3×3 方差裁剪防拖影 → 历史混合
//  - 确定性出图（seek / 视频逐帧）：累积 N 个抖动子像素样本（末样本固定 0 抖动以保证深度与接触阴影像素级精确对齐）
//  - 接触阴影：用未抖动帧深度沿主光方向做平滑屏幕空间步进，暖红次表面友好色调柔和叠加
import * as THREE from 'three';
import { Pass } from 'postprocessing';

const QUAD_VS = /* glsl */`
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const RESOLVE_FS = /* glsl */`
precision highp float;
uniform sampler2D tCurrent;
uniform sampler2D tHistory;
uniform sampler2D tDepth;
uniform mat4 uInvViewProj;
uniform mat4 uPrevViewProj;
uniform vec2 uResolution;
uniform float uBlend;
uniform float uReset;
varying vec2 vUv;
void main() {
  vec4 cur = texture2D(tCurrent, vUv);
  if (uReset > 0.5) { gl_FragColor = cur; return; }
  float d = texture2D(tDepth, vUv).x;
  vec4 wp = uInvViewProj * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  wp /= wp.w;
  vec4 pc = uPrevViewProj * wp;
  if (pc.w <= 0.0) { gl_FragColor = cur; return; }
  vec2 puv = pc.xy / pc.w * 0.5 + 0.5;
  if (puv.x < 0.0 || puv.x > 1.0 || puv.y < 0.0 || puv.y > 1.0) { gl_FragColor = cur; return; }
  vec3 hist = texture2D(tHistory, puv).rgb;
  vec2 px = 1.0 / uResolution;
  vec3 m1 = vec3(0.0), m2 = vec3(0.0);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec3 c = texture2D(tCurrent, vUv + vec2(float(i), float(j)) * px).rgb;
      m1 += c; m2 += c * c;
    }
  }
  vec3 mean = m1 / 9.0;
  vec3 var = max(m2 / 9.0 - mean * mean, 0.0);
  vec3 sig = sqrt(var);
  hist = clamp(hist, mean - sig * 1.15, mean + sig * 1.15);
  vec3 col = mix(cur.rgb, hist, uBlend);
  gl_FragColor = vec4(col, cur.a);
}`;

const ACCUM_FS = /* glsl */`
precision highp float;
uniform sampler2D tCurrent;
uniform sampler2D tHistory;
uniform float uWeight;
uniform float uReset;
varying vec2 vUv;
void main() {
  vec4 cur = texture2D(tCurrent, vUv);
  if (uReset > 0.5) { gl_FragColor = cur; return; }
  vec4 hist = texture2D(tHistory, vUv);
  gl_FragColor = vec4(mix(cur.rgb, hist.rgb, uWeight), cur.a);
}`;

const OUTPUT_FS = /* glsl */`
precision highp float;
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform mat4 uInvViewProj;
uniform mat4 uViewProj;
uniform mat4 uViewMatrix;
uniform vec3 uLightDir;
uniform vec2 uResolution;
uniform float uNear;
uniform float uFar;
uniform float uShadowStrength;
uniform float uShadowRadius;
uniform float uShadowBias;
uniform float uShadowThickness;
uniform vec3 uShadowTint;
varying vec2 vUv;
float linearDepth(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear));
}
void main() {
  vec4 col = texture2D(tColor, vUv);
  if (uShadowStrength > 0.001 && col.a > 0.002) {
    float d = texture2D(tDepth, vUv).x;
    if (d < 0.99999) {
      vec4 wp = uInvViewProj * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
      wp /= wp.w;
      float maxT = uShadowRadius;
      float occ = 0.0;
      float stepLen = maxT / 12.0;
      float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      // 软累积接触阴影（而非硬断 break），消除曲面褶皱阶梯伪影
      for (int i = 0; i < 12; i++) {
        float t = (float(i) + jitter) * stepLen + 0.014;
        vec3 p = wp.xyz + uLightDir * t;
        vec4 cp = uViewProj * vec4(p, 1.0);
        if (cp.w <= 0.0) continue;
        vec3 ndc = cp.xyz / cp.w;
        if (ndc.x < -1.0 || ndc.x > 1.0 || ndc.y < -1.0 || ndc.y > 1.0) continue;
        vec2 suv = ndc.xy * 0.5 + 0.5;
        float sd = texture2D(tDepth, suv).x;
        float sampleDist = linearDepth(sd);
        float rayDist = linearDepth(cp.z / cp.w * 0.5 + 0.5);
        float diff = rayDist - sampleDist;
        if (diff > uShadowBias && diff < uShadowThickness) {
          float fade = (1.0 - float(i) / 12.0) * (1.0 - t / (maxT * 1.15));
          float thickFade = smoothstep(uShadowThickness, uShadowBias, diff);
          occ = max(occ, clamp(fade * thickFade * 1.25, 0.0, 1.0));
        }
      }
      float sh = 1.0 - occ * uShadowStrength;
      col.rgb *= mix(uShadowTint, vec3(1.0), sh);
    }
  }
  gl_FragColor = col;
}`;

function halton(index, base) {
  let f = 1, r = 0, i = index;
  while (i > 0) {
    f /= base;
    r += f * (i % base);
    i = Math.floor(i / base);
  }
  return r;
}
const JITTER = Array.from({ length: 16 }, (_, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5]);

export class TAARenderPass extends Pass {
  constructor(scene, camera) {
    super('TAARenderPass', scene, camera);
    this.needsSwap = true;
    this.rtt = true;
    this.scene3 = scene;
    this.cam = camera;
    this.width = 1; this.height = 1;
    this.samples = 6;
    this.contactEnabled = true;
    this.shadowStrength = 0.62;
    this.shadowRadius = 0.95;
    this.shadowBias = 0.032;
    this.shadowThickness = 0.78;
    this.blend = 0.92;
    this.valid = false;
    this.frameIndex = 0;
    this.deterministic = false;
    this.prevViewProj = new THREE.Matrix4();
    this.lastCamPos = new THREE.Vector3();
    this.lightDir = new THREE.Vector3(-0.45, 0.62, 0.64).normalize();
    this._quadScene = new THREE.Scene();
    this._quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this._quad = new THREE.Mesh(Pass.fullscreenGeometry, null);
    this._quad.frustumCulled = false;
    this._quadScene.add(this._quad);

    this.resolveMat = new THREE.ShaderMaterial({
      vertexShader: QUAD_VS, fragmentShader: RESOLVE_FS, depthTest: false, depthWrite: false,
      uniforms: {
        tCurrent: { value: null }, tHistory: { value: null }, tDepth: { value: null },
        uInvViewProj: { value: new THREE.Matrix4() }, uPrevViewProj: { value: new THREE.Matrix4() },
        uResolution: { value: new THREE.Vector2(1, 1) }, uBlend: { value: 0.92 }, uReset: { value: 1 },
      },
    });
    this.accumMat = new THREE.ShaderMaterial({
      vertexShader: QUAD_VS, fragmentShader: ACCUM_FS, depthTest: false, depthWrite: false,
      uniforms: {
        tCurrent: { value: null }, tHistory: { value: null }, uWeight: { value: 0 }, uReset: { value: 1 },
      },
    });
    this.outputMat = new THREE.ShaderMaterial({
      vertexShader: QUAD_VS, fragmentShader: OUTPUT_FS, depthTest: false, depthWrite: false,
      uniforms: {
        tColor: { value: null }, tDepth: { value: null },
        uInvViewProj: { value: new THREE.Matrix4() }, uViewProj: { value: new THREE.Matrix4() },
        uViewMatrix: { value: new THREE.Matrix4() },
        uLightDir: { value: this.lightDir.clone() }, uResolution: { value: new THREE.Vector2(1, 1) },
        uNear: { value: 0.1 }, uFar: { value: 220 },
        uShadowStrength: { value: 0.56 }, uShadowRadius: { value: 0.95 }, uShadowBias: { value: 0.032 }, uShadowThickness: { value: 0.78 },
        uShadowTint: { value: new THREE.Vector3(0.68, 0.56, 0.52) },
      },
    });
    this._invVP = new THREE.Matrix4();
    this._vp = new THREE.Matrix4();
    this._baseP = new THREE.Matrix4();
    this._alloc(1, 1);
  }

  _alloc(w, h) {
    const disposeRT = (rt) => { if (rt) { if (rt.depthTexture) rt.depthTexture.dispose(); rt.dispose(); } };
    disposeRT(this.sceneRT); disposeRT(this.histA); disposeRT(this.histB);
    const opts = {
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false,
    };
    this.sceneRT = new THREE.WebGLRenderTarget(w, h, {
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: true, stencilBuffer: false,
    });
    this.sceneRT.texture.name = 'TAA.SceneColor';
    const dt = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    dt.minFilter = THREE.NearestFilter; dt.magFilter = THREE.NearestFilter;
    this.sceneRT.depthTexture = dt;
    this.histA = new THREE.WebGLRenderTarget(w, h, opts);
    this.histB = new THREE.WebGLRenderTarget(w, h, opts);
    this.histA.texture.name = 'TAA.HistoryA';
    this.histB.texture.name = 'TAA.HistoryB';
    this.histRead = this.histA;
    this.histWrite = this.histB;
    this.width = w; this.height = h;
    this.valid = false;
    this.resolveMat.uniforms.uResolution.value.set(w, h);
    this.outputMat.uniforms.uResolution.value.set(w, h);
  }

  setSize(w, h) {
    w = Math.max(1, Math.floor(w)); h = Math.max(1, Math.floor(h));
    if (w === this.width && h === this.height) return;
    this._alloc(w, h);
  }

  resetHistory() { this.valid = false; this.frameIndex = 0; }

  setQuality(tier) {
    if (tier === 'low') { this.samples = 2; this.contactEnabled = false; }
    else if (tier === 'balanced') { this.samples = 4; this.contactEnabled = true; }
    else { this.samples = 8; this.contactEnabled = true; }
  }

  setContactStrength(v) {
    this.shadowStrength = v;
    this.outputMat.uniforms.uShadowStrength.value = this.contactEnabled ? v : 0;
  }

  setShadowTint(r, g, b) {
    this.outputMat.uniforms.uShadowTint.value.set(r, g, b);
  }

  setKeyLight(light) {
    if (!light) return;
    this._keyLight = light;
  }

  _updateLightDir() {
    const L = this._keyLight;
    if (!L) return;
    const p = new THREE.Vector3(), t = new THREE.Vector3();
    L.getWorldPosition(p);
    if (L.target) L.target.getWorldPosition(t); else t.set(0, 0, 0);
    this.lightDir.copy(p).sub(t).normalize();
    this.outputMat.uniforms.uLightDir.value.copy(this.lightDir);
  }

  _applyJitter(camera, jx, jy) {
    camera.projectionMatrix.copy(this._baseP);
    const e = camera.projectionMatrix.elements;
    e[8] += (jx * 2.0) / this.width;
    e[9] += (jy * 2.0) / this.height;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  _restoreCamera(camera) {
    camera.projectionMatrix.copy(this._baseP);
    camera.projectionMatrixInverse.copy(this._baseP).invert();
    this._vp.copy(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
    this._invVP.copy(this._vp).invert();
  }

  _renderQuad(renderer, mat, target) {
    this._quad.material = mat;
    renderer.setRenderTarget(target);
    renderer.render(this._quadScene, this._quadCam);
  }

  _renderScene(renderer, camera) {
    camera.updateMatrixWorld(true);
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    this._vp.copy(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
    this._invVP.copy(this._vp).invert();
    renderer.setRenderTarget(this.sceneRT);
    renderer.clear(true, true, true);
    renderer.render(this.scene3, camera);
  }

  _output(renderer, camera, target) {
    const u = this.outputMat.uniforms;
    u.tColor.value = this.histRead.texture;
    u.tDepth.value = this.sceneRT.depthTexture;
    u.uViewProj.value.copy(this._vp);
    u.uInvViewProj.value.copy(this._invVP);
    u.uViewMatrix.value.copy(camera.matrixWorldInverse);
    u.uNear.value = camera.near; u.uFar.value = camera.far;
    u.uShadowStrength.value = this.contactEnabled ? this.shadowStrength : 0;
    u.uShadowRadius.value = this.shadowRadius;
    u.uShadowBias.value = this.shadowBias;
    u.uShadowThickness.value = this.shadowThickness;
    this._updateLightDir();
    this._renderQuad(renderer, this.outputMat, target);
  }

  render(renderer, inputBuffer, outputBuffer) {
    const camera = this.cam;
    if (!camera || !this.scene3) return;
    camera.updateProjectionMatrix();
    this._baseP.copy(camera.projectionMatrix);
    const target = outputBuffer;

    if (this.deterministic && this.samples > 1) {
      // 确定性累积：前 N-1 次 Halton 抖动，末样本 (s = n - 1) 使用 (0, 0) 零抖动，
      // 这样最终留存在 sceneRT.depthTexture 的深度与未抖动相机严格对齐，彻底消除接触阴影亚像素错位
      const n = this.samples;
      const swap = () => { const t = this.histRead; this.histRead = this.histWrite; this.histWrite = t; };
      for (let s = 0; s < n; s++) {
        const j = s === n - 1 ? [0, 0] : JITTER[s % JITTER.length];
        this._applyJitter(camera, j[0], j[1]);
        this._renderScene(renderer, camera);
        const au = this.accumMat.uniforms;
        au.tCurrent.value = this.sceneRT.texture;
        au.tHistory.value = this.histRead.texture;
        au.uWeight.value = s === 0 ? 0 : s / (s + 1);
        au.uReset.value = s === 0 ? 1 : 0;
        this._renderQuad(renderer, this.accumMat, this.histWrite);
        swap();
      }
      this._restoreCamera(camera);
      this.valid = false;
      this._output(renderer, camera, target);
      renderer.setRenderTarget(null);
      return;
    }

    // 实时 TAA
    const j = JITTER[this.frameIndex % JITTER.length];
    this.frameIndex++;
    this._applyJitter(camera, j[0], j[1]);
    this._renderScene(renderer, camera);
    const camPos = camera.getWorldPosition(this._tmpCamPos || (this._tmpCamPos = new THREE.Vector3()));
    const camMove = this.valid ? camPos.distanceTo(this.lastCamPos) : 0;
    this.lastCamPos.copy(camPos);
    const blend = camMove > 0.65 ? 0.58 : camMove > 0.2 ? Math.max(0.72, this.blend - camMove * 0.3) : this.blend;
    const ru = this.resolveMat.uniforms;
    ru.tCurrent.value = this.sceneRT.texture;
    ru.tHistory.value = this.histRead.texture;
    ru.tDepth.value = this.sceneRT.depthTexture;
    ru.uInvViewProj.value.copy(this._invVP);
    ru.uPrevViewProj.value.copy(this.prevViewProj);
    ru.uBlend.value = blend;
    ru.uReset.value = this.valid ? 0 : 1;
    this._renderQuad(renderer, this.resolveMat, this.histWrite);
    const swapped = this.histRead; this.histRead = this.histWrite; this.histWrite = swapped;
    this.prevViewProj.copy(this._vp);
    this.valid = true;
    // 实时模式下：输出接触阴影使用与 sceneRT.depthTexture 匹配的抖动矩阵，再恢复相机给后续 pass
    this._output(renderer, camera, target);
    this._restoreCamera(camera);
    renderer.setRenderTarget(null);
  }

  dispose() {
    const disposeRT = (rt) => { if (rt) { if (rt.depthTexture) rt.depthTexture.dispose(); rt.dispose(); } };
    disposeRT(this.sceneRT); disposeRT(this.histA); disposeRT(this.histB);
    this.resolveMat.dispose(); this.accumMat.dispose(); this.outputMat.dispose();
  }
}
