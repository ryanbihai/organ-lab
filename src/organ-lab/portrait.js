// 竖屏视频机位（1080×1920 · 9:16）：hero（主体占 55–65%，中心落在纵向 38–45%，下方 ≥30% 留给字幕）
// close（特写 75–85%）。按器官可配 dir / fill / centerY / margin；保留原 6 个横屏视角不变。
import * as THREE from 'three';

export const PORTRAIT_VIEWS = ['hero', 'close', 'adnexa'];

// 预设默认参数（fill = 主体较长的投影边相对画面宽/高的占比上限；centerY = 主体投影中心的纵向位置 0–1）
export const PORTRAIT_PRESET = {
  hero: { dir: [0.0, 0.18, 1.0], fill: 0.60, centerY: 0.415, bottomLimit: 0.775, topLimit: 0.075, landscapeMargin: 1.08 },
  close: { dir: [0.0, 0.16, 1.0], fill: 0.80, centerY: 0.44, bottomLimit: 0.93, topLimit: 0.035, landscapeMargin: 0.80 },
  // 局部特写：按器官覆盖中的 focus [cx,cy,cz, sx,sy,sz] 取景（如子宫附件区）
  adnexa: { dir: [0.34, 0.10, 0.94], fill: 0.86, centerY: 0.42, bottomLimit: 0.90, topLimit: 0.05, landscapeMargin: 0.80 },
};

// 逐器官覆盖：dir 为相机方向（由主体指向相机），fill / centerY / margin 可按器官微调
export const PORTRAIT_ORGAN = {
  brain: { hero: { dir: [0.42, 0.28, 0.86], fill: 0.62 }, close: { dir: [0.32, 0.22, 0.92] } },
  eye: { hero: { dir: [0.34, 0.14, 0.93], fill: 0.62 }, close: { dir: [0.22, 0.10, 0.97] } },
  ear: { hero: { dir: [0.04, 0.10, 1.0], fill: 0.62 }, close: { dir: [0.10, 0.10, 0.99] } },
  nasopharynx: { hero: { dir: [0.26, 0.10, 0.96], fill: 0.64 } },
  oral: { hero: { dir: [0.12, 0.10, 0.99], fill: 0.62 } },
  thyroid: { hero: { dir: [0.0, 0.12, 1.0], fill: 0.64 } },
  carotid: { hero: { dir: [0.62, 0.30, 0.72], fill: 0.64 } },
  heart: { hero: { dir: [0.60, 0.28, 0.75], fill: 0.62 } },
  lungs: { hero: { dir: [0.0, 0.20, 1.0], fill: 0.62 } },
  breast: { hero: { dir: [0.06, 0.08, 1.0], fill: 0.62 } },
  esophagus: { hero: { dir: [0.0, 0.10, 1.0], fill: 0.62 } },
  stomach: { hero: { dir: [0.16, 0.16, 1.0], fill: 0.62 } },
  liver: { hero: { dir: [0.04, 0.22, 1.0], fill: 0.62 } },
  gallbladder: { hero: { dir: [0.0, 0.12, 1.0], fill: 0.62 } },
  pancreas: { hero: { dir: [0.0, 0.16, 1.0], fill: 0.64 } },
  spleen: { hero: { dir: [0.26, 0.14, 0.95], fill: 0.62 } },
  lymph: { hero: { dir: [0.08, 0.10, 1.0], fill: 0.62 } },
  intestine: { hero: { dir: [0.0, 0.18, 1.0], fill: 0.62 } },
  kidney: { hero: { dir: [0.30, 0.14, 0.94], fill: 0.62 } },
  uterus: {
    hero: { dir: [0.0, 0.12, 1.0], fill: 0.62 },
    close: { dir: [0.0, 0.14, 1.0], fill: 0.82 },
    // 卵巢 / 输卵管附件区特写（+X 侧附件）：focus = [中心 xyz, 取景盒尺寸 xyz]
    adnexa: { dir: [0.34, 0.10, 0.94], fill: 0.86, focus: [1.04, 0.55, 0.05, 1.14, 1.22, 0.62] },
  },
  cervix: { hero: { dir: [0.0, 0.20, 1.0], fill: 0.62 } },
  bladder: { hero: { dir: [0.0, 0.10, 1.0], fill: 0.62 } },
  prostate: { hero: { dir: [0.0, 0.14, 1.0], fill: 0.62 } },
  spine: { hero: { dir: [0.30, 0.14, 0.95], fill: 0.64 } },
  joint: { hero: { dir: [0.06, 0.10, 1.0], fill: 0.64 } },
  bone: { hero: { dir: [0.10, 0.06, 1.0], fill: 0.64 } },
};

export function resolvePortraitDef(organId, preset) {
  const base = PORTRAIT_PRESET[preset] || PORTRAIT_PRESET.hero;
  const ov = (PORTRAIT_ORGAN[organId] && PORTRAIT_ORGAN[organId][preset]) || {};
  return { name: preset, ...base, ...ov };
}

const _c = new THREE.Vector3();
const _v = new THREE.Vector3();
const _corner = new THREE.Vector3();
const _pos = new THREE.Vector3();
const _tgt = new THREE.Vector3();

/**
 * 竖屏/任意画幅机位求解：让包围盒 8 角的投影恰好占目标比例、中心落在 (0.5, centerY)，
 * 同时满足 top/bottom 安全边界；通过 3 次投影迭代同时解出相机距离与平移（pan）。
 * @param camera 透视相机（aspect 必须已是当前画幅）；调用后相机处于最终机位。
 */
export function fitPortraitPose(camera, box, opt) {
  const dir = new THREE.Vector3(opt.dir[0], opt.dir[1], opt.dir[2]).normalize();
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const aspect = camera.aspect;
  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const bottomLimit = opt.bottomLimit ?? 0.775;
  const topLimit = opt.topLimit ?? 0.075;
  const zoom = opt.zoom ?? 1;
  const fillW = Math.min((opt.fill ?? 0.60) * (opt.fillX ?? 1) * zoom, opt.maxW ?? 0.94);
  const fillH = Math.min((opt.fill ?? 0.60) * (opt.fillY ?? 1) * zoom, bottomLimit - topLimit);
  const centerY = opt.centerY ?? 0.415;
  const margin = opt.margin ?? 1.0;
  // 机位基向量
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir);
  if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
  right.normalize();
  const up = new THREE.Vector3().crossVectors(dir, right).normalize();
  // 8 个角点
  const mn = box.min, mx = box.max;
  const corners = [];
  for (let i = 0; i < 8; i++) {
    corners.push(new THREE.Vector3(i & 1 ? mx.x : mn.x, i & 2 ? mx.y : mn.y, i & 4 ? mx.z : mn.z));
  }
  // 初始距离：以主轴尺寸估算
  const halfExt = Math.max(size.y, size.x / aspect, size.z) * 0.5;
  let D = (halfExt / (tanV * Math.max(fillW, fillH))) * margin + size.length() * 0.25;
  let ox = 0, oy = 0;
  for (let it = 0; it < 7; it++) {
    _pos.copy(center).addScaledVector(dir, D).addScaledVector(right, ox).addScaledVector(up, oy);
    _tgt.copy(center).addScaledVector(right, ox).addScaledVector(up, oy);
    camera.position.copy(_pos);
    camera.up.set(0, 1, 0);
    camera.lookAt(_tgt);
    camera.updateMatrixWorld(true);
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (const c of corners) {
      _v.copy(c).project(camera);
      const xf = (_v.x + 1) / 2, yf = (1 - _v.y) / 2;
      if (xf < minX) minX = xf; if (xf > maxX) maxX = xf;
      if (yf < minY) minY = yf; if (yf > maxY) maxY = yf;
    }
    const wf = maxX - minX, hf = maxY - minY, cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    const k = Math.max(wf / fillW, hf / fillH);
    D *= k;
    const kk = 2 * D * tanV;
    const cyDesired = Math.min(Math.max(centerY, topLimit + hf / 2), bottomLimit - hf / 2);
    ox += (cx - 0.5) * kk * aspect;
    oy += (cyDesired - cy) * kk;
  }
  // 最终写入相机
  _pos.copy(center).addScaledVector(dir, D).addScaledVector(right, ox).addScaledVector(up, oy);
  _tgt.copy(center).addScaledVector(right, ox).addScaledVector(up, oy);
  camera.position.copy(_pos);
  camera.up.set(0, 1, 0);
  camera.lookAt(_tgt);
  camera.updateMatrixWorld(true);
  return {
    pos: _pos.clone(), target: _tgt.clone(),
    occupancy: estimateOccupancy(camera, corners, aspect),
  };
}

function estimateOccupancy(camera, corners, aspect) {
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const c of corners) {
    _v.copy(c).project(camera);
    const xf = (_v.x + 1) / 2, yf = (1 - _v.y) / 2;
    if (xf < minX) minX = xf; if (xf > maxX) maxX = xf;
    if (yf < minY) minY = yf; if (yf > maxY) maxY = yf;
  }
  return {
    w: +(maxX - minX).toFixed(4), h: +(maxY - minY).toFixed(4),
    cx: +((minX + maxX) / 2).toFixed(4), cy: +((minY + maxY) / 2).toFixed(4),
    top: +minY.toFixed(4), bottom: +maxY.toFixed(4), aspect: +aspect.toFixed(4),
  };
}

// 横屏视角下 hero/close 的方向微调（不进入竖屏框架时的回退）
export function portraitDirVector(organId, preset) {
  const def = resolvePortraitDef(organId, preset);
  return new THREE.Vector3(def.dir[0], def.dir[1], def.dir[2]).normalize();
}

// 给定基准方向 dir 做运镜偏移：orbit 绕 Y 轴 ±amp 度；tilt 抬升/俯仰 ±amp 度
const _axis = new THREE.Vector3();
export function offsetDir(baseDir, orbitDeg = 0, tiltDeg = 0) {
  const d = baseDir.clone().normalize();
  if (orbitDeg) d.applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(orbitDeg));
  if (tiltDeg) {
    _axis.crossVectors(new THREE.Vector3(0, 1, 0), d);
    if (_axis.lengthSq() < 1e-6) _axis.set(1, 0, 0);
    _axis.normalize();
    d.applyAxisAngle(_axis, THREE.MathUtils.degToRad(-tiltDeg)); // 正 tilt = 机位抬高（俯视更陡）
  }
  return d.normalize();
}

export { _c as _tmpCenter };