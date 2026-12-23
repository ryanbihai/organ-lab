// 02 眼 · 眼球（巩膜 + 角膜 + 放射纹理虹膜与瞳孔）+ 视神经断端与视网膜中央动静脉 + 6 条扇形带状眼外肌
import * as THREE from 'three';
import {
  TAU, paint, addSweep, addTorus, addSphere, clayMat, solidMat, fbm, sstep,
} from '../lib/organKit.js';
import { enhanceOrganicMat } from '../lib/organMaterial.js';

const COL = {
  sclera: '#fbf2e1', scleraBack: '#f3e3cf', scleraHaze: '#f5cfc1', thinVein: '#ecc3b6',
  muscle: '#ec7461', tendon: '#f8e8cc', tendonCut: '#f2ddb8',
  nerve: '#f3d6a4', artery: '#ee6a56', vein: '#5f96e0',
  retina: '#f2a184', retinaLight: '#f9c2a6', retinaDeep: '#df8170',
  opticDisc: '#f8e2c6', macula: '#d9746e', fovea: '#b65f5e',
  retinaArtery: '#ee6a56', retinaVein: '#5f96e0', fundusRim: '#f6e6d2',
};
const WINDOW_ANG = 0.42; // 后极眼底开窗角半径（弧度）
const WINDOW_DIR = [0.17, 0.015, -0.985]; // 窗口中心方向：略偏颞侧（+X），避开视神经乳头并正对黄斑区
const R_EYE = 0.80;

// ---------- 虹膜贴图（1024² canvas；UV 圆盘半径 ↔ 虹膜半径，ρ = dist / 512） ----------
function irisTexture() {
  const S = 1024, C = S / 2;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(C, C, 0, C, C, C);
  grad.addColorStop(0.000, '#000000');
  grad.addColorStop(0.435, '#000000');
  grad.addColorStop(0.448, '#70c0ee');
  grad.addColorStop(0.470, '#4fa5de');
  grad.addColorStop(0.600, '#3b8fd0');
  grad.addColorStop(0.800, '#2c77b5');
  grad.addColorStop(0.900, '#225c90');
  grad.addColorStop(0.955, '#1a446c');
  grad.addColorStop(1.000, '#15385a');
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);

  let seed = 1234567;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  // 放射纤维（亮 / 暗交替，带轻微弯曲）
  for (let i = 0; i < 440; i++) {
    const a = rnd() * TAU;
    const r0 = C * (0.44 + rnd() * 0.03);
    const r1 = C * (0.66 + rnd() * 0.29);
    const light = rnd() > 0.48;
    g.strokeStyle = light ? `rgba(200,238,255,${0.18 + rnd() * 0.20})` : `rgba(14,52,100,${0.20 + rnd() * 0.22})`;
    g.lineWidth = 1 + rnd() * 1.8;
    const curve = (rnd() - 0.5) * 0.07;
    const rm = (r0 + r1) * 0.5;
    g.beginPath();
    g.moveTo(C + Math.cos(a) * r0, C + Math.sin(a) * r0);
    g.quadraticCurveTo(C + Math.cos(a + curve) * rm, C + Math.sin(a + curve) * rm, C + Math.cos(a) * r1, C + Math.sin(a) * r1);
    g.stroke();
  }
  // 隐窝（短暗斑）
  for (let i = 0; i < 46; i++) {
    const a = rnd() * TAU, rr = C * (0.60 + rnd() * 0.20);
    g.save();
    g.translate(C + Math.cos(a) * rr, C + Math.sin(a) * rr);
    g.rotate(a);
    g.fillStyle = `rgba(16,54,98,${0.22 + rnd() * 0.14})`;
    g.beginPath();
    g.ellipse(0, 0, C * 0.014, C * 0.004 + rnd() * C * 0.004, 0, 0, TAU);
    g.fill();
    g.restore();
  }
  // 卷缩轮（ρ ≈ 0.585 的波浪亮线）
  g.strokeStyle = 'rgba(175,228,252,0.50)';
  g.lineWidth = 7;
  g.beginPath();
  for (let i = 0; i <= 180; i++) {
    const a = (i / 180) * TAU;
    const rr = C * (0.585 + 0.016 * Math.sin(a * 9 + 0.7) + 0.008 * Math.sin(a * 23));
    const x = C + Math.cos(a) * rr, y = C + Math.sin(a) * rr;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.closePath();
  g.stroke();
  // 瞳孔领亮环
  g.strokeStyle = 'rgba(150,220,250,0.42)';
  g.lineWidth = 10;
  g.beginPath();
  g.arc(C, C, C * 0.475, 0, TAU);
  g.stroke();
  // 角膜缘暗环 + 外缘收边
  g.strokeStyle = 'rgba(20,48,80,0.92)';
  g.lineWidth = C * 0.055;
  g.beginPath();
  g.arc(C, C, C * 0.955, 0, TAU);
  g.stroke();
  g.strokeStyle = 'rgba(28,70,108,0.85)';
  g.lineWidth = 5;
  g.beginPath();
  g.arc(C, C, C * 0.995, 0, TAU);
  g.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// 球冠（UV 平面投影：盘心 = 极点；圆心轴上偏移 zc，便于角膜与巩膜球面精确相交）
function capGeometry(Rs, zc, capAngle, segR = 16, segA = 64) {
  const pos = [], nor = [], uv = [], idx = [];
  for (let i = 0; i <= segR; i++) {
    const r = i / segR, th = r * capAngle;
    for (let j = 0; j <= segA; j++) {
      const a = (j / segA) * TAU;
      const sx = Math.sin(th) * Math.cos(a), sy = Math.sin(th) * Math.sin(a), sz = Math.cos(th);
      pos.push(sx * Rs, sy * Rs, zc + sz * Rs);
      nor.push(sx, sy, sz);
      uv.push(0.5 + 0.5 * r * Math.cos(a), 0.5 + 0.5 * r * Math.sin(a));
    }
  }
  for (let i = 0; i < segR; i++) {
    for (let j = 0; j < segA; j++) {
      const a = i * (segA + 1) + j, b = a + 1, c = a + segA + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
}

// 眼球巩膜球面：删除后极（−Z）角半径 windowAng 内的三角形，开圆形眼底窗
function eyeballGeometry(R, dir, windowAng, segW = 72, segH = 54) {
  const geo = new THREE.SphereGeometry(R, segW, segH);
  const pos = geo.attributes.position, idx = geo.index.array;
  const cosA = Math.cos(windowAng);
  const keep = [];
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    const cx = (pos.array[a] + pos.array[b] + pos.array[c]) / 3;
    const cy = (pos.array[a + 1] + pos.array[b + 1] + pos.array[c + 1]) / 3;
    const cz = (pos.array[a + 2] + pos.array[b + 2] + pos.array[c + 2]) / 3;
    const l = Math.hypot(cx, cy, cz) || 1;
    if ((cx * dir[0] + cy * dir[1] + cz * dir[2]) / l > cosA) continue;
    keep.push(idx[i], idx[i + 1], idx[i + 2]);
  }
  geo.setIndex(keep);
  return geo;
}

// 眼底（视网膜）内凹球冠：围绕 −Z 轴，法线朝球心
function fundusCapGeometry(R, ang, segR = 18, segA = 44) {
  const pos = [], nor = [], idx = [];
  for (let i = 0; i <= segR; i++) {
    const th = (i / segR) * ang;
    for (let j = 0; j <= segA; j++) {
      const a = (j / segA) * TAU;
      const sx = Math.sin(th) * Math.cos(a), sy = Math.sin(th) * Math.sin(a), sz = -Math.cos(th);
      pos.push(sx * R, sy * R, sz * R);
      nor.push(-sx, -sy, -sz);
    }
  }
  for (let i = 0; i < segR; i++) {
    for (let j = 0; j < segA; j++) {
      const a = i * (segA + 1) + j, b = a + 1, c = a + segA + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setIndex(idx);
  return geo;
}
// 视网膜表面上的点（x, y → 取 −Z 半球面 z；lift 略小于视网膜半径，使血管贴面可见）
const RETINA_R = 0.712;
const retinaPt = (x, y, lift = 0.718) => [x, y, -Math.sqrt(Math.max(0.01, lift * lift - x * x - y * y))];

// ---------- 带状眼外肌（球面扫掠 + 椭圆截面 + 纤维沟 + 肌腱分色 + 后端切面） ----------
const _cM = new THREE.Color(COL.muscle), _cT = new THREE.Color(COL.tendon), _cTC = new THREE.Color(COL.tendonCut);
const _cm = new THREE.Color();

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}
function sampleCtrl(ctrl, t) {
  const n = ctrl.length - 1;
  const u = Math.max(0, Math.min(0.999999, t)) * n;
  const i = Math.floor(u), f = u - i;
  const p0 = ctrl[Math.max(0, i - 1)], p1 = ctrl[i], p2 = ctrl[Math.min(n, i + 1)], p3 = ctrl[Math.min(n, i + 2)];
  return {
    th: catmull(p0[0], p1[0], p2[0], p3[0], f),
    ph: catmull(p0[1], p1[1], p2[1], p3[1], f),
    w: Math.max(0.02, catmull(p0[2], p1[2], p2[2], p3[2], f)),
    thk: Math.max(0.008, catmull(p0[3], p1[3], p2[3], p3[3], f)),
  };
}
function dirOf(th, ph) {
  const st = Math.sin(th);
  return [st * Math.cos(ph), st * Math.sin(ph), Math.cos(th)];
}

function addMuscle(group, ctrl, name) {
  const nT = 26, nU = 13;
  const rows = nT + 1, cols = nU;
  const bodyN = rows * cols;
  const totalN = bodyN + 1 + cols; // 身体 + 切面中心 + 切面环
  const pos = new Float32Array(totalN * 3), nor = new Float32Array(totalN * 3), col = new Float32Array(totalN * 3);
  const idx = [];
  const capCenterIdx = bodyN, capRing0 = bodyN + 1;

  let t0Dir = null, t0Tan = null;
  for (let i = 0; i < rows; i++) {
    const t = i / nT;
    const c = sampleCtrl(ctrl, t);
    const dir = dirOf(c.th, c.ph);
    // 路径切向（球面上相邻采样方向差）
    const ca = sampleCtrl(ctrl, Math.max(0, t - 0.012)), cb = sampleCtrl(ctrl, Math.min(1, t + 0.012));
    const da = dirOf(ca.th, ca.ph), db = dirOf(cb.th, cb.ph);
    let tx = db[0] - da[0], ty = db[1] - da[1], tz = db[2] - da[2];
    const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    // side = dir × tangent
    let sx = dir[1] * tz - dir[2] * ty, sy = dir[2] * tx - dir[0] * tz, sz = dir[0] * ty - dir[1] * tx;
    const sl = Math.hypot(sx, sy, sz) || 1; sx /= sl; sy /= sl; sz /= sl;
    if (i === 0) { t0Dir = dir; t0Tan = [tx, ty, tz]; }

    const mid = sstep(0.15, 0.35, t) * (1 - sstep(0.78, 0.95, t));
    const wM = sstep(0.02, 0.14, t) * (1 - sstep(0.78, 0.96, t));
    const thkEff = c.thk * (1 - 0.86 * sstep(0.86, 1.0, t)); // 止端最后 14% 摊薄沉入巩膜
    for (let j = 0; j < cols; j++) {
      const u = -1 + (2 * j) / (cols - 1);
      const beta = u * (c.w * 0.5) / R_EYE;
      const cb2 = Math.cos(beta), sb2 = Math.sin(beta);
      const dx = dir[0] * cb2 + sx * sb2, dy = dir[1] * cb2 + sy * sb2, dz = dir[2] * cb2 + sz * sb2;
      const e = Math.sqrt(Math.max(0, 1 - u * u));
      const stri = 0.0045 * Math.cos(u * Math.PI * 3) * mid;
      const rad = R_EYE - 0.014 + 0.95 * thkEff * e + stri;
      const px = dx * rad, py = dy * rad, pz = dz * rad;
      const vi = (i * cols + j) * 3;
      pos[vi] = px; pos[vi + 1] = py; pos[vi + 2] = pz;
      nor[vi] = dx; nor[vi + 1] = dy; nor[vi + 2] = dz;
      _cm.copy(_cT).lerp(_cM, wM);
      let k = 1 + 0.055 * Math.cos(u * Math.PI * 3) * mid;
      k *= 1 + 0.08 * (fbm(px * 5.5 + 1.0, py * 5.5 - 0.3, pz * 5.5 + 0.7) - 0.5);
      col[vi] = Math.min(1, _cm.r * k); col[vi + 1] = Math.min(1, _cm.g * k); col[vi + 2] = Math.min(1, _cm.b * k);
    }
  }
  for (let i = 0; i < nT; i++) {
    for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j, b = a + 1, c = a + cols, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  // 后端切面（t=0 椭圆封口，法线 = −tangent₀）
  {
    const cx = t0Dir[0] * (R_EYE - 0.014), cy = t0Dir[1] * (R_EYE - 0.014), cz = t0Dir[2] * (R_EYE - 0.014);
    const ci = capCenterIdx * 3;
    pos[ci] = cx; pos[ci + 1] = cy; pos[ci + 2] = cz;
    nor[ci] = -t0Tan[0]; nor[ci + 1] = -t0Tan[1]; nor[ci + 2] = -t0Tan[2];
    col[ci] = _cTC.r * 0.97; col[ci + 1] = _cTC.g * 0.97; col[ci + 2] = _cTC.b * 0.97;
    for (let j = 0; j < cols; j++) {
      const src = j * 3, dst = (capRing0 + j) * 3;
      pos[dst] = pos[src]; pos[dst + 1] = pos[src + 1]; pos[dst + 2] = pos[src + 2];
      nor[dst] = -t0Tan[0]; nor[dst + 1] = -t0Tan[1]; nor[dst + 2] = -t0Tan[2];
      const rim = 1.03;
      col[dst] = Math.min(1, _cTC.r * rim); col[dst + 1] = Math.min(1, _cTC.g * rim); col[dst + 2] = Math.min(1, _cTC.b * rim);
    }
    for (let j = 0; j < cols - 1; j++) idx.push(capCenterIdx, capRing0 + j, capRing0 + j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, clayMat('sclera'));
  mesh.name = name;
  mesh.castShadow = true; mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

// 六条眼外肌控制点 [th, ph, width, thickness]（t=0 后端切面 → t=1 巩膜止端）
const MUSCLES = [
  { name: 'rectus-superior', ctrl: [[2.55, 1.85, 0.17, 0.100], [2.05, 1.68, 0.18, 0.088], [1.52, 1.57, 0.25, 0.054], [1.06, 1.57, 0.34, 0.036]] },
  { name: 'rectus-inferior', ctrl: [[2.55, -1.75, 0.17, 0.100], [2.05, -1.66, 0.18, 0.088], [1.52, -1.57, 0.25, 0.054], [1.06, -1.57, 0.34, 0.036]] },
  { name: 'rectus-lateral', ctrl: [[2.55, 3.05, 0.17, 0.100], [2.05, 3.12, 0.18, 0.088], [1.52, 3.14, 0.25, 0.054], [1.06, 3.14, 0.34, 0.036]] },
  { name: 'rectus-medial', ctrl: [[2.55, 0.15, 0.17, 0.100], [2.05, 0.06, 0.18, 0.088], [1.52, 0.00, 0.25, 0.054], [1.06, 0.00, 0.34, 0.036]] },
  { name: 'oblique-superior', ctrl: [[2.42, 1.10, 0.15, 0.095], [2.02, 0.95, 0.15, 0.082], [1.62, 0.95, 0.21, 0.054], [1.28, 1.15, 0.29, 0.036]] },
  { name: 'oblique-inferior', ctrl: [[0.95, -2.35, 0.17, 0.085], [1.20, -1.95, 0.18, 0.080], [1.55, -1.35, 0.23, 0.056], [1.95, -2.05, 0.31, 0.036]] },
];

// 巩膜表面 8 条细血管的角度（避开正前虹膜）
const VEIN_ANGLES = [0.42, 1.05, 1.72, 2.32, 2.95, 3.70, 4.55, 5.35];

const _cBack = new THREE.Color(COL.scleraBack), _cHaze = new THREE.Color(COL.scleraHaze);

export default {
  id: 'eye',
  name: '眼',
  en: 'EYE',
  detail: '眼球（暖象牙白巩膜 + 细血管晕 · 透明隆起角膜 · 放射纹理湖蓝虹膜与黑瞳孔）+ 淡奶油色视神经断端与视网膜中央红蓝动静脉 + 6 条扇形带状眼外肌（四直肌 + 上下斜肌）+ 后极眼底开窗（暖橙视网膜、视神经盘、黄斑与放射状视网膜血管）',
  anchors: [
    { id: 'cornea', name: '角膜', p: [0.0, 0.0, 0.88] },
    { id: 'iris', name: '虹膜', p: [0.2, 0.16, 0.73] },
    { id: 'pupil', name: '瞳孔', p: [0.05, 0.04, 0.8] },
    { id: 'sclera', name: '巩膜', p: [0.52, 0.42, 0.38] },
    { id: 'optic-nerve', name: '视神经', p: [-0.2, -0.1, -1.22] , n: [0, 0, -1] },
    { id: 'rectus-superior', name: '上直肌', p: [0.0, 0.7, 0.4] },
    { id: 'rectus-lateral', name: '外直肌', p: [-0.68, 0.0, 0.42] },
    { id: 'rectus-inferior', name: '下直肌', p: [0.0, -0.72, 0.36] },
    { id: 'retina', name: '视网膜', p: [0.22, 0.16, -0.68], n: [0, 0, -1] },
    { id: 'macula', name: '黄斑', p: [0.165, -0.005, -0.72], n: [0, 0, -1] },
    { id: 'optic-disc', name: '视神经盘', p: [-0.05, 0.135, -0.715], n: [0, 0, -1] },
  ],
  build() {
    const g = new THREE.Group();

    // ---- 巩膜 ----
    const scleraGeo = eyeballGeometry(R_EYE, WINDOW_DIR, WINDOW_ANG, 72, 54);
    paint(scleraGeo, COL.sclera, {
      varAmp: 0.025, varFreq: 3.0,
      fn: (c, x, y, z) => {
        // 后部略偏米黄
        c.lerp(_cBack, 0.45 * sstep(0.1, -0.8, z));
        // 赤道附近的极淡粉红血管晕
        const rr = Math.hypot(x, y);
        const hz = sstep(0.45, 0.78, rr) * (0.45 + 0.55 * fbm(x * 3.2 + 1.0, y * 3.2 - 0.4, z * 3.2 + 2.0));
        c.lerp(_cHaze, 0.12 * hz);
      },
    });
    const sclera = new THREE.Mesh(scleraGeo, clayMat('sclera'));
    sclera.castShadow = true; sclera.receiveShadow = true; sclera.name = 'sclera';
    g.add(sclera);

    // ---- 后极眼底开窗：窗缘环 + 内凹视网膜碗 + 视神经盘 + 黄斑（中心凹）+ 放射状视网膜血管 ----
    const winDir = new THREE.Vector3(...WINDOW_DIR).normalize();
    const rimR = R_EYE * Math.sin(WINDOW_ANG);
    const rimPos = winDir.clone().multiplyScalar(R_EYE * Math.cos(WINDOW_ANG));
    const rim = addTorus(g, rimR, 0.042, [rimPos.x, rimPos.y, rimPos.z], COL.fundusRim, 'sclera', { segR: 16, segT: 64, varAmp: 0.03 });
    rim.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), winDir);
    rim.name = 'fundus-rim';

    const retinaGeo = fundusCapGeometry(RETINA_R, WINDOW_ANG + 0.12, 18, 44);
    const _cRetHi = new THREE.Color(COL.retinaLight), _cRetDeep = new THREE.Color(COL.retinaDeep);
    paint(retinaGeo, COL.retina, {
      varAmp: 0.035, varFreq: 3.0,
      fn: (c, x, y) => {
        const rr = Math.hypot(x, y);
        c.lerp(_cRetHi, 0.42 * (1 - sstep(0.06, 0.22, rr)));
        c.lerp(_cRetDeep, 0.50 * sstep(0.20, 0.34, rr));
        c.multiplyScalar(0.94 + 0.10 * fbm(x * 6.0 + 0.8, y * 6.0 - 0.4, 1.7));
      },
    });
    const retinaMesh = new THREE.Mesh(retinaGeo, clayMat('tissue'));
    retinaMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), winDir);
    retinaMesh.name = 'retina';
    retinaMesh.receiveShadow = true;
    g.add(retinaMesh);

    // 视神经盘（偏鼻侧，淡象牙粉圆盘）
    addSphere(g, 0.085, [-0.050, -0.020, -0.707], COL.opticDisc, 'tissue', {
      seg: 26, segH: 16, scale: [1.0, 1.08, 0.16], varAmp: 0.03,
    }).name = 'optic-disc';
    // 视神经盘边缘环（环绕视神经入球处的淡色巩膜/神经盘缘，背面可见）
    addTorus(g, 0.158, 0.034, [-0.050, -0.020, -0.700], COL.opticDisc, 'tissue', { segR: 12, segT: 40, varAmp: 0.03 }).name = 'optic-disc-ring';
    // 黄斑（颞侧，深玫瑰椭圆）+ 中心凹
    addSphere(g, 0.075, [0.165, -0.005, -0.692], COL.macula, 'tissue', {
      seg: 24, segH: 16, scale: [1.0, 1.05, 0.14], varAmp: 0.035,
    }).name = 'macula';
    addSphere(g, 0.022, [0.165, -0.005, -0.700], COL.fovea, 'tissue', {
      seg: 16, segH: 12, scale: [1.0, 1.0, 0.5], varAmp: 0.03,
    }).name = 'fovea';
    // 放射状视网膜血管（动脉偏鲜红、静脉偏蓝紫，自视神经盘向颞上 / 颞下 / 鼻上 / 鼻下分支）
    const RETINAL_VESSELS = [
      // 颞上分支（围绕黄斑上方呈弓形）
      { color: COL.retinaArtery, pts: [[-0.03, 0.00], [0.06, 0.10], [0.16, 0.18], [0.27, 0.22]], r: [0.019, 0.015, 0.011, 0.007] },
      { color: COL.retinaVein,   pts: [[-0.04, -0.02], [0.05, 0.06], [0.16, 0.13], [0.28, 0.16]], r: [0.019, 0.015, 0.011, 0.007] },
      // 颞下分支（围绕黄斑下方呈弓形）
      { color: COL.retinaArtery, pts: [[-0.02, -0.04], [0.05, -0.13], [0.15, -0.20], [0.26, -0.24]], r: [0.018, 0.014, 0.010, 0.007] },
      { color: COL.retinaVein,   pts: [[-0.04, -0.05], [0.04, -0.16], [0.13, -0.23], [0.24, -0.28]], r: [0.018, 0.014, 0.010, 0.007] },
      // 鼻上 / 鼻下短支
      { color: COL.retinaArtery, pts: [[-0.05, 0.03], [-0.12, 0.10], [-0.19, 0.16]], r: [0.016, 0.013, 0.008] },
      { color: COL.retinaVein,   pts: [[-0.04, -0.05], [-0.10, -0.12], [-0.16, -0.19]], r: [0.016, 0.013, 0.008] },
    ];
    RETINAL_VESSELS.forEach((v, i) => {
      addSweep(g, {
        pts: v.pts.map(([x, y]) => retinaPt(x, y)), radii: v.r, color: v.color, kind: 'vessel',
        radial: 8, segT: 22, varAmp: 0.03, name: `retinal-vessel-${i}`,
      });
    });

    // 巩膜贴面细血管 ×8
    const sphereSdf = (x, y, z) => Math.hypot(x, y, z) - R_EYE;
    VEIN_ANGLES.forEach((a0, i) => {
      const pts = [];
      const radii = [0.0052, 0.0046, 0.0038, 0.0030, 0.0020];
      [0.46, 0.53, 0.60, 0.67, 0.735].forEach((rr, k) => {
        const a = a0 + 0.10 * Math.sin(k * 1.7 + i * 2.1) + (k - 2) * 0.07 * (i % 2 ? 1 : -1);
        const r2 = Math.min(0.745, rr);
        const zz = Math.sqrt(Math.max(0.05, R_EYE * R_EYE - r2 * r2));
        pts.push([Math.cos(a) * r2, Math.sin(a) * r2, zz]);
      });
      addSweep(g, {
        pts, radii, color: COL.thinVein, kind: 'sclera', sdf: sphereSdf, push: 0.0022,
        radial: 6, segT: 18, varAmp: 0.03, name: `sclera-vein-${i}`,
      });
    });

    // ---- 虹膜（球冠 + 贴图） ----
    const irisMat = enhanceOrganicMat(new THREE.MeshPhysicalMaterial({
      map: irisTexture(), roughness: 0.55, metalness: 0, clearcoat: 0.05, clearcoatRoughness: 0.4, specularIntensity: 0.45, side: THREE.DoubleSide,
    }), 'sclera');
    const iris = new THREE.Mesh(capGeometry(0.802, 0, 0.44, 16, 64), irisMat);
    iris.name = 'iris';
    g.add(iris);

    // ---- 角膜（与巩膜球面在 r=0.37 处精确相交的透明球冠：球心 z=0.18、R=0.65、张角 0.605） ----
    const cornea = new THREE.Mesh(
      capGeometry(0.65, 0.18, 0.605, 16, 64),
      solidMat('#eaf6fc', 'gloss', { opacity: 0.10, rough: 0.04, cc: 1.0 }),
    );
    cornea.name = 'cornea';
    cornea.renderOrder = 2;
    g.add(cornea);

    // ---- 视神经 + 视网膜中央动静脉 ----
    addSweep(g, {
      pts: [[-0.05, -0.02, -0.70], [-0.11, -0.05, -0.94], [-0.19, -0.09, -1.16], [-0.24, -0.12, -1.30]],
      radii: [0.158, 0.150, 0.142, 0.138], color: COL.nerve, kind: 'tissue', radial: 22, segT: 24,
      bump: (t, a) => 1 + 0.018 * Math.sin(a * 2 + t * 9) + 0.012 * Math.sin(a * 3 - t * 14),
      cutEnd: true, capOpts: { rim: '#f8e6c0', lumen: '#e2c08a' }, varAmp: 0.05,
      fn: (c, x, y, z) => c.multiplyScalar(0.97 + 0.05 * sstep(-0.7, -1.3, z)),
      name: 'optic-nerve',
    });
    // 红：视网膜中央动脉（沿神经表面螺旋，末端落在断面偏左上）
    addSweep(g, {
      pts: [[-0.060, 0.020, -0.78], [-0.100, -0.010, -0.92], [-0.130, -0.050, -1.06], [-0.140, -0.080, -1.16], [-0.155, -0.115, -1.24], [-0.196, -0.147, -1.297]],
      radii: [0.024, 0.023, 0.023, 0.023, 0.023, 0.024], color: COL.artery, kind: 'vessel', radial: 8, segT: 30,
      cutEnd: true, capOpts: { rim: '#ffd9cf', lumen: '#9c3830' }, varAmp: 0.04, name: 'central-artery',
    });
    // 蓝：视网膜中央静脉（末端落在断面偏右下）
    addSweep(g, {
      pts: [[-0.070, 0.005, -0.78], [-0.105, 0.015, -0.92], [-0.125, 0.000, -1.06], [-0.165, -0.030, -1.16], [-0.220, -0.070, -1.24], [-0.272, -0.089, -1.283]],
      radii: [0.028, 0.028, 0.027, 0.027, 0.027, 0.028], color: COL.vein, kind: 'vessel', radial: 8, segT: 30,
      cutEnd: true, capOpts: { rim: '#d6e4ff', lumen: '#3b5f9c' }, varAmp: 0.04, name: 'central-vein',
    });

    // ---- 六条眼外肌 ----
    for (const m of MUSCLES) addMuscle(g, m.ctrl, m.name);

    return g;
  },
};