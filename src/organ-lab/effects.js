// 风险 / 负荷表达层（HRA 版）：只表达「负荷偏高 / 该巡检」——暖黄琥珀外发光 + 机制动效（血流脉冲 / 心跳 / 脑供血 / 吸入烟尘 / 扫描环）
// 红线：不出现结节、斑块、出血、肿瘤等病灶形态，也不用「异常红」。
// 所有动效都是时间 t 的纯函数（无随机数），seek(t) 可逐帧复现。
import * as THREE from 'three';
import { getOrganicDebugMode } from './lib/organMaterial.js';

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const frac = (x) => x - Math.floor(x);
const smooth = (a, b, x) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };

/** 确定性心跳波形：t 秒、bpm 心率 → 0..1（S1 主峰 + S2 回弹小峰）；load 越高频率/幅度越大。 */
export function beatWave(t, bpm = 62) {
  const ph = frac((t * bpm) / 60);
  const g = (c, w) => Math.exp(-Math.pow((ph - c) / w, 2));
  return g(0.10, 0.055) + 0.42 * g(0.34, 0.062);
}

const AURA_COLORS = {
  brain: 0xffb85a, heart: 0xff9a5a, carotid: 0xffb04a, lungs: 0xf2a650,
  stomach: 0xffb04a, liver: 0xffb04a, intestine: 0xffb04a, default: 0xffb347,
};

let _glowTex = null;
function glowTexture() {
  if (_glowTex) return _glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0.0, 'rgba(255,236,190,0.85)');
  grad.addColorStop(0.28, 'rgba(255,205,120,0.52)');
  grad.addColorStop(0.58, 'rgba(255,178,80,0.20)');
  grad.addColorStop(1.0, 'rgba(255,170,70,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  _glowTex = new THREE.CanvasTexture(c);
  _glowTex.colorSpace = THREE.SRGBColorSpace;
  return _glowTex;
}

// ---------- 路径工具 ----------
function curveOf(pts, closed = false) {
  return new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])), closed, 'centripetal');
}

// 收集 group 内网格顶点（group 局部坐标）用于脑表面供血路径吸附
function collectSurface(group) {
  const pts = [], nors = [];
  group.updateMatrixWorld(true);
  group.traverse((o) => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
    const pos = o.geometry.attributes.position, nor = o.geometry.attributes.normal;
    if (!nor) return;
    const step = Math.max(1, Math.floor(pos.count / 26000));
    for (let i = 0; i < pos.count; i += step) pts.push(pos.getX(i), pos.getY(i), pos.getZ(i));
    for (let i = 0; i < pos.count; i += step) nors.push(nor.getX(i), nor.getY(i), nor.getZ(i));
  });
  return { pts: Float32Array.from(pts), nors: Float32Array.from(nors) };
}

function snapToSurface(surf, p, minDot = 0.25) {
  const { pts, nors } = surf;
  const len = Math.hypot(p[0], p[1] + 0.1, p[2]) || 1;
  const dx = p[0] / len, dy = (p[1] + 0.1) / len, dz = p[2] / len;
  let best = Infinity, bi = -1;
  for (let i = 0, k = 0; i < pts.length; i += 3, k += 3) {
    const dot = nors[k] * dx + nors[k + 1] * dy + nors[k + 2] * dz;
    if (dot < minDot) continue;
    const ex = pts[i] - p[0], ey = pts[i + 1] - p[1], ez = pts[i + 2] - p[2];
    const d = ex * ex + ey * ey + ez * ez;
    if (d < best) { best = d; bi = i; }
  }
  if (bi < 0) return p.slice();
  return [pts[bi], pts[bi + 1], pts[bi + 2]];
}

// 软圆点粒子组：Points + ShaderMaterial（按世界尺寸透视缩放为像素，片元内做柔和圆形衰减）
class ParticleSet {
  constructor({ count, blending = 'add', opacity = 0.9, soft = 1.5, renderOrder = 17, depthTest = false }) {
    const geo = new THREE.BufferGeometry();
    this.count = count;
    this.pos = new Float32Array(count * 3);
    this.size = new Float32Array(count);
    this.alpha = new Float32Array(count);
    this.tint = new Float32Array(count * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('tint', new THREE.BufferAttribute(this.tint, 3));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 3000 }, uOpacity: { value: opacity }, uSoft: { value: soft } },
      vertexShader: `attribute float size; attribute float alpha; attribute vec3 tint; uniform float uScale;
        varying float vAlpha; varying vec3 vTint;
        void main() {
          vAlpha = alpha; vTint = tint;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = size * uScale / max(0.05, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform float uOpacity; uniform float uSoft; varying float vAlpha; varying vec3 vTint;
        void main() {
          float r = length(gl_PointCoord - vec2(0.5)) * 2.0;
          float a = pow(smoothstep(1.0, 0.0, r), uSoft);
          gl_FragColor = vec4(vTint, a * vAlpha * uOpacity);
        }`,
      transparent: true, depthWrite: false, depthTest,
      blending: blending === 'add' ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = renderOrder;
    this.points.visible = false;
    this.geo = geo;
  }
  setColor(i, r, g, b) { this.tint[i * 3] = r; this.tint[i * 3 + 1] = g; this.tint[i * 3 + 2] = b; }
  setViewScale(s) { this.mat.uniforms.uScale.value = s; }
  commit() {
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.size.needsUpdate = true;
    this.geo.attributes.alpha.needsUpdate = true;
  }
}

const _dummy = new THREE.Object3D();
const _col = new THREE.Color();

export class LoadFX {
  constructor({ organId, group, box, getViewScale, hasStateRig = false }) {
    this.organId = organId;
    this.hasStateRig = !!hasStateRig;
    this.getViewScale = getViewScale || (() => 3000);
    this.load = 0;
    this.t = 0;
    this.active = new Map();
    this.phase = (organId.length * 0.73) % 6.28;
    this.root = new THREE.Group();
    this.root.name = 'fx-root';
    group.add(this.root);

    this.center = box.getCenter(new THREE.Vector3());
    this.size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(this.size.x, this.size.y, this.size.z);
    this.maxDim = maxDim;
    this.minDim = Math.min(this.size.x, this.size.y, this.size.z);

    // ---- 暖黄外发光（SDF 软光晕 Sprite，叠加混合；不遮挡模型细节） ----
    const auraMat = new THREE.SpriteMaterial({
      map: glowTexture(), color: AURA_COLORS[organId] ?? AURA_COLORS.default, transparent: true,
      opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false,
    });
    this.aura = new THREE.Sprite(auraMat);
    this.aura.position.copy(this.center);
    this.aura.scale.set(maxDim * 2.0, maxDim * 2.0, 1);
    this.aura.renderOrder = 18;
    this.aura.visible = false;
    this.root.add(this.aura);

    // ---- 暖色补光（色温微偏暖） ----
    this.light = new THREE.PointLight(0xffb055, 0, maxDim * 7, 1.4);
    this.light.position.set(this.center.x + this.size.x * 0.22, this.center.y + this.size.y * 0.28, this.center.z + maxDim * 0.95);
    this.light.visible = false;
    this.root.add(this.light);

    // ---- 机制动效 ----
    this.mech = {};
    if (organId === 'carotid') this.mech.flow = this._buildFlow();
    if (organId === 'brain') this.mech.supply = this._buildSupply(group);
    if (organId === 'lungs') this.mech.smoke = this._buildSmoke();
    if (organId === 'heart') this.mech.beat = { strength: 1 };

    // ---- 扫描环（通用） ----
    this._buildSweep();
  }

  // ---------- 构建：血流脉冲（颈动脉） ----------
  _buildFlow() {
    // 路径取自颈动脉模型中心线：颈总动脉 → 颈动脉窦 → 颈内动脉；颈外动脉主干
    const pMain = curveOf([
      [0, -1.22, 0.02], [0, -0.95, 0.02], [0, -0.66, 0.02], [0, -0.40, 0.02], [0, -0.10, 0.03],
      [0, 0.06, 0.03], [0, 0.30, 0.02], [0.025, 0.56, 0.0], [0.02, 0.86, 0.0], [0.015, 1.30, 0.0],
    ]);
    const pEca = curveOf([
      [0.02, 0.08, 0.05], [0.15, 0.10, 0.12], [0.215, 0.24, 0.16], [0.14, 0.42, 0.20], [0.02, 0.58, 0.22],
      [-0.10, 0.73, 0.19], [-0.18, 0.86, 0.15],
    ]);
    const paths = [
      { curve: pMain, packets: 5, per: 3, speed: 0.24 },
      { curve: pEca, packets: 3, per: 3, speed: 0.22 },
    ];
    let total = 0;
    for (const p of paths) { p.start = total; total += p.packets * p.per; }
    const pts = new ParticleSet({ count: total, blending: 'add', opacity: 0.95, soft: 1.7, renderOrder: 16 });
    for (let i = 0; i < total; i++) pts.setColor(i, 1.0, 0.62, 0.16); // 暖金线性色
    this.root.add(pts.points);
    this._flow = { pts, paths, total };
    return this._flow;
  }

  _updateFlow(t, L) {
    const f = this._flow;
    const on = this.active.has('flow') || L > 0.001;
    f.pts.points.visible = on;
    if (!on) return;
    f.pts.setViewScale(this.getViewScale());
    const baseD = 0.088 * (0.72 + 0.55 * L); // 粒子直径（世界单位）
    for (const p of f.paths) {
      const activePackets = Math.max(1, Math.round(p.packets * (0.34 + 0.66 * L)));
      const speed = p.speed * (0.62 + 0.70 * L);
      for (let k = 0; k < p.packets; k++) {
        for (let j = 0; j < p.per; j++) {
          const idx = p.start + k * p.per + j;
          if (k >= activePackets) { f.pts.size[idx] = 0; f.pts.alpha[idx] = 0; continue; }
          const u = frac(t * speed + k / p.packets + j * 0.024);
          const pt = p.curve.getPointAt(u);
          f.pts.pos[idx * 3] = pt.x; f.pts.pos[idx * 3 + 1] = pt.y; f.pts.pos[idx * 3 + 2] = pt.z;
          const env = Math.sin(Math.PI * Math.min(1, u * 1.04));
          f.pts.size[idx] = baseD * (j === 0 ? 1.0 : 0.56 - j * 0.1) * (0.55 + 0.45 * env);
          f.pts.alpha[idx] = Math.min(1, 0.35 + env * 1.6) * (j === 0 ? 1.0 : 0.72);
        }
      }
    }
    f.pts.commit();
  }

  // ---------- 构建：脑供血脉冲（沿皮层表面的供血路径） ----------
  _buildSupply(group) {
    const surf = collectSurface(group);
    // 6 条供血路径（右半球 3 条：外侧裂 → 额顶 / 颞顶 / 顶枕；左半球镜像）
    const half = [
      [[0.60, -0.08, 0.34], [0.74, 0.14, 0.46], [0.70, 0.42, 0.58], [0.46, 0.66, 0.66], [0.22, 0.84, 0.50]],
      [[0.66, -0.10, 0.22], [0.84, 0.10, 0.28], [0.88, 0.36, 0.24], [0.76, 0.62, 0.16], [0.48, 0.86, 0.08]],
      [[0.72, -0.22, 0.16], [0.88, -0.08, 0.06], [0.88, 0.18, -0.12], [0.70, 0.44, -0.32], [0.42, 0.68, -0.46]],
    ];
    const curves = [];
    for (const mirror of [1, -1]) {
      for (const c of half) {
        const ctrl = c.map((p) => snapToSurface(surf, [p[0] * mirror, p[1], p[2]], 0.15));
        curves.push(curveOf(ctrl));
      }
    }
    const per = 4, total = curves.length * per;
    const pts = new ParticleSet({ count: total, blending: 'add', opacity: 0.85, soft: 1.6, renderOrder: 16 });
    for (let i = 0; i < total; i++) pts.setColor(i, 1.0, 0.72, 0.30);
    this.root.add(pts.points);
    this._supply = { pts, curves, per, total };
    return this._supply;
  }

  _updateSupply(t, L) {
    const s = this._supply;
    const on = this.active.has('supply') || L > 0.001;
    s.pts.points.visible = on;
    if (!on) return;
    s.pts.setViewScale(this.getViewScale());
    const baseD = 0.072 * (0.7 + 0.5 * L);
    for (let c = 0; c < s.curves.length; c++) {
      const curve = s.curves[c];
      for (let j = 0; j < s.per; j++) {
        const idx = c * s.per + j;
        const u = frac((t + c * 0.31) * (0.16 + 0.20 * L) + j / s.per);
        const pt = curve.getPointAt(u);
        const env = Math.sin(Math.PI * u);
        s.pts.pos[idx * 3] = pt.x; s.pts.pos[idx * 3 + 1] = pt.y; s.pts.pos[idx * 3 + 2] = pt.z;
        s.pts.size[idx] = baseD * (0.5 + 0.5 * env) * (0.6 + 0.4 * L);
        s.pts.alpha[idx] = env;
      }
    }
    s.pts.commit();
  }

  // ---------- 构建：吸入烟尘（肺） ----------
  _buildSmoke() {
    // 沿气管 → 隆突 → 左/右主支气管 → 各叶支气管分支（局部坐标）
    const branches = [
      [[0, 1.78, 0.0], [0, 1.50, 0.0], [0, 1.10, -0.005], [0, 0.72, 0.01], [0, 0.58, 0.02], [-0.16, 0.53, 0.08], [-0.30, 0.48, 0.11], [-0.42, 0.47, 0.12], [-0.50, 0.66, 0.34], [-0.68, 0.86, 0.30], [-0.82, 1.02, 0.18]],
      [[0, 1.78, 0.0], [0, 1.50, 0.0], [0, 1.10, -0.005], [0, 0.72, 0.01], [0, 0.58, 0.02], [-0.16, 0.53, 0.08], [-0.42, 0.45, 0.12], [-0.56, 0.30, 0.30], [-0.66, 0.02, 0.36], [-0.80, -0.35, 0.32], [-0.90, -0.68, 0.20]],
      [[0, 1.78, 0.0], [0, 1.50, 0.0], [0, 1.10, -0.005], [0, 0.72, 0.01], [0, 0.58, 0.02], [0.16, 0.53, 0.08], [0.30, 0.48, 0.11], [0.43, 0.47, 0.12], [0.50, 0.66, 0.34], [0.68, 0.88, 0.30], [0.82, 1.05, 0.18]],
      [[0, 1.78, 0.0], [0, 1.50, 0.0], [0, 1.10, -0.005], [0, 0.72, 0.01], [0, 0.58, 0.02], [0.16, 0.53, 0.08], [0.43, 0.45, 0.12], [0.56, 0.30, 0.30], [0.66, 0.0, 0.32], [0.80, -0.38, 0.28], [0.90, -0.70, 0.18]],
    ];
    const per = 11;
    const total = branches.length * per;
    const pts = new ParticleSet({ count: total, blending: 'normal', opacity: 0.66, soft: 0.95, renderOrder: 17 });
    // 烟尘色调（线性）：炭灰褐 / 灰棕 / 琥珀烟 / 深灰
    const tones = [[0.13, 0.10, 0.085], [0.24, 0.17, 0.12], [0.36, 0.23, 0.10], [0.09, 0.075, 0.065]];
    for (let i = 0; i < total; i++) {
      const t = tones[(i * 7 + 3) % tones.length];
      pts.setColor(i, t[0], t[1], t[2]);
    }
    this.root.add(pts.points);
    this._smoke = { pts, curves: branches.map((b) => curveOf(b)), per, total };
    return this._smoke;
  }

  _updateSmoke(t, L) {
    const s = this._smoke;
    // 带自定义生理叠加层（如 P1 肺动脉高压）的肺模型：仅在显式 trigger('smoke') 时显示烟尘粒子，
    // 避免常规 load 滑块把烟尘炭斑误叠加到肺动脉高压画面上
    const on = this.active.has('smoke') || (!this.hasStateRig && L > 0.001);
    s.pts.points.visible = on;
    if (!on) return;
    s.pts.setViewScale(this.getViewScale());
    const density = 0.26 + 0.74 * L; // 随 load 增密
    const baseD = 0.105 * (0.8 + 0.35 * L);
    const cycles = 0.13 + 0.13 * L; // 每秒完成路径圈数（吸气→弥散）
    for (let b = 0; b < s.curves.length; b++) {
      const curve = s.curves[b];
      const activeN = Math.max(1, Math.round(s.per * density));
      for (let j = 0; j < s.per; j++) {
        const idx = b * s.per + j;
        if (j >= activeN) { s.pts.size[idx] = 0; s.pts.alpha[idx] = 0; continue; }
        const u = frac((t + b * 0.63) * cycles + j / activeN + b * 0.17);
        const pt = curve.getPointAt(u);
        const env = Math.pow(Math.sin(Math.PI * u), 0.55);
        s.pts.pos[idx * 3] = pt.x; s.pts.pos[idx * 3 + 1] = pt.y; s.pts.pos[idx * 3 + 2] = pt.z;
        s.pts.size[idx] = baseD * (0.5 + 0.85 * env);
        s.pts.alpha[idx] = Math.min(1, env * 1.25);
      }
    }
    s.pts.commit();
  }

  // ---------- 构建：扫描环（通用） ----------
  _buildSweep() {
    this.sweepR = 0.5 * Math.hypot(this.size.x, this.size.z) * 1.02 + 0.03;
    const grp = new THREE.Group();
    grp.visible = false;
    grp.renderOrder = 19;
    const mk = (tube, opacity) => {
      const g = new THREE.TorusGeometry(1, tube, 10, 96);
      g.rotateX(Math.PI / 2);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffe3a3, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
      m.frustumCulled = false;
      return m;
    };
    const core = mk(0.013, 0.95);
    const glow = mk(0.05, 0.22);
    grp.add(core, glow);
    this.root.add(grp);
    this._sweep = { grp, core, glow };
  }

  _updateSweep(t) {
    const s = this._sweep;
    const a = this.active.get('scanSweep');
    if (!a) { s.grp.visible = false; return; }
    const dur = Math.max(0.05, a.dur ?? 2.4);
    let p = (t - (a.t0 ?? 0)) / dur;
    if (a.loop) p = frac(p); else p = clamp01(p);
    const y0 = this.center.y - this.size.y * 0.5 - 0.10 * this.maxDim;
    const y1 = this.center.y + this.size.y * 0.5 + 0.10 * this.maxDim;
    const y = y0 + (y1 - y0) * smooth(0, 1, p);
    s.grp.position.set(this.center.x, y, this.center.z);
    const R = this.sweepR;
    s.core.scale.set(R, 1, R);
    s.glow.scale.set(R, 1, R);
    const fade = Math.pow(Math.sin(Math.PI * p), 0.5);
    s.core.material.opacity = 0.92 * fade;
    s.glow.material.opacity = 0.24 * fade;
    if (a.color) { s.core.material.color.set(a.color); s.glow.material.color.set(a.color); }
    s.grp.visible = fade > 0.01;
  }

  // ---------- 对外接口 ----------
  setLoad(v) { this.load = clamp01(+v || 0); return this.load; }

  trigger(name, opts = {}) {
    if (name === 'flow' || name === 'supply' || name === 'smoke' || name === 'beat') {
      if (!this.mech[name]) return false;
      if (name === 'beat') this.mech.beat.strength = opts.strength ?? 1;
      this.active.set(name, { loop: opts.loop !== false, t0: opts.t0 ?? null, ...opts });
      return true;
    }
    if (name === 'scanSweep') {
      this.active.set('scanSweep', { dur: opts.dur ?? 2.4, loop: !!opts.loop, t0: opts.t0 ?? this.t, color: opts.color ?? null });
      return true;
    }
    return false;
  }

  activeNames() {
    const s = new Set(this.active.keys());
    if (this.load > 0.001) for (const k of Object.keys(this.mech)) s.add(k);
    return [...s];
  }

  reset() {
    this.load = 0;
    this.active.clear();
    if (this.mech.beat) this.mech.beat.strength = 1;
    this.update(this.t);
  }

  update(t) {
    this.t = t;
    const L = this.load;
    const clay = getOrganicDebugMode() === 'clay';
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.2 + this.phase);
    // 拥有自定义 P1 生理叠加层的器官大幅收柔前置外发光与补光，防止冲白骨小梁/痛风针晶/脂肪肝纹理
    const auraScale = this.hasStateRig ? 0.065 : 0.30;
    const lightScale = this.hasStateRig ? 1.15 : 6.5;
    const auraOp = clay ? 0 : auraScale * L * (0.82 + 0.18 * pulse);
    this.aura.visible = auraOp > 0.003;
    if (this.aura.visible) this.aura.material.opacity = auraOp;
    const li = clay ? 0 : L * lightScale * (0.9 + 0.1 * pulse);
    this.light.visible = li > 0.02;
    if (this.light.visible) this.light.intensity = li;
    if (this._flow) this._updateFlow(t, L);
    if (this._supply) this._updateSupply(t, L);
    if (this._smoke) this._updateSmoke(t, L);
    this._updateSweep(t);
  }

  dispose() {
    this.root.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
    if (this.root.parent) this.root.parent.remove(this.root);
  }
}