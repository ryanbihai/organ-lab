// 心脏 SDF 定义与形态数据（拟真器官 Lab）
// 坐标系：1 unit ≈ 3 cm；+X = 解剖学左（正面观看者的右侧），+Y = 上，+Z = 前（胸肋面朝向观察者）
// 参考：Gray's Anatomy (1918) Plate 490–497（公版）

// ---------- 基础 SDF 工具 ----------
export function smin(a, b, k) {
  const h = Math.max(0, Math.min(1, 0.5 + 0.5 * (b - a) / k));
  return b + (a - b) * h - k * h * (1 - h);
}

export function smax(a, b, k) {
  const h = Math.max(0, Math.min(1, 0.5 + 0.5 * (a - b) / k));
  return b + (a - b) * h + k * h * (1 - h);
}

export function sdSphere(px, py, pz, cx, cy, cz, r) {
  const x = px - cx, y = py - cy, z = pz - cz;
  return Math.sqrt(x * x + y * y + z * z) - r;
}

export function sdEllipsoid(px, py, pz, cx, cy, cz, rx, ry, rz) {
  const x = (px - cx) / rx, y = (py - cy) / ry, z = (pz - cz) / rz;
  const k0 = Math.sqrt(x * x + y * y + z * z);
  const x2 = x / rx, y2 = y / ry, z2 = z / rz;
  const k1 = Math.sqrt(x2 * x2 + y2 * y2 + z2 * z2);
  return k1 < 1e-6 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
}

/** 圆头锥（两端半径不同、可任意朝向的胶囊）—— IQ round cone */
export function sdRoundCone(px, py, pz, ax, ay, az, bx, by, bz, r1, r2) {
  const bax = bx - ax, bay = by - ay, baz = bz - az;
  const l2 = bax * bax + bay * bay + baz * baz;
  const rr = r1 - r2;
  const a2 = l2 - rr * rr;
  const il2 = 1 / l2;
  const pax = px - ax, pay = py - ay, paz = pz - az;
  const y = pax * bax + pay * bay + paz * baz;
  const z = y - l2;
  const qx = pax * l2 - bax * y, qy = pay * l2 - bay * y, qz = paz * l2 - baz * y;
  const x2 = qx * qx + qy * qy + qz * qz;
  const y2 = y * y * l2, z2 = z * z * l2;
  const k = Math.sign(rr) * rr * rr * x2;
  if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
  if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
  return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}

// ---------- 程序噪声（有机表面微起伏） ----------
function hash3(x, y, z) {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function vnoise(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), uz = fz * fz * (3 - 2 * fz);
  const c000 = hash3(ix, iy, iz), c100 = hash3(ix + 1, iy, iz);
  const c010 = hash3(ix, iy + 1, iz), c110 = hash3(ix + 1, iy + 1, iz);
  const c001 = hash3(ix, iy, iz + 1), c101 = hash3(ix + 1, iy, iz + 1);
  const c011 = hash3(ix, iy + 1, iz + 1), c111 = hash3(ix + 1, iy + 1, iz + 1);
  const x00 = c000 + (c100 - c000) * ux, x10 = c010 + (c110 - c010) * ux;
  const x01 = c001 + (c101 - c001) * ux, x11 = c011 + (c111 - c011) * ux;
  const y0 = x00 + (x10 - x00) * uy, y1 = x01 + (x11 - x01) * uy;
  return y0 + (y1 - y0) * uz;
}

export function fbm(x, y, z) {
  return (vnoise(x, y, z) * 0.57 + vnoise(x * 2.03 + 11.3, y * 2.03 - 7.1, z * 2.03 + 3.7) * 0.29 +
    vnoise(x * 4.01 - 4.2, y * 4.01 + 9.4, z * 4.01 - 1.3) * 0.14);
}

// ---------- 心肌体块 ----------
/** 心室群：左心室（长轴斜向心尖）+ 左室钝缘膨隆 + 心室底部 + 右心室 + 右室前壁 + 动脉圆锥 */
export function sdfVentricles(px, py, pz) {
  let d = sdRoundCone(px, py, pz, 0.14, 0.3, -0.05, 0.5, -1.6, 0.44, 0.82, 0.2); // 左心室主轴（圆锥形收窄）
  d = smin(d, sdRoundCone(px, py, pz, 0.78, 0.08, 0.0, 0.66, -0.82, 0.16, 0.5, 0.36), 0.3); // 左室钝缘膨隆
  d = smin(d, sdEllipsoid(px, py, pz, 0.06, 0.28, -0.08, 0.86, 0.52, 0.74), 0.28); // 心室底部
  d = smin(d, sdRoundCone(px, py, pz, -0.3, 0.34, 0.28, -0.14, -0.9, 0.46, 0.58, 0.22), 0.28); // 右心室
  d = smin(d, sdEllipsoid(px, py, pz, -0.54, 0.0, 0.26, 0.5, 0.64, 0.5), 0.3); // 右室前壁
  d = smin(d, sdRoundCone(px, py, pz, -0.1, 0.3, 0.4, 0.14, 0.68, 0.4, 0.42, 0.32), 0.2); // 动脉圆锥
  return d;
}

/** 心房群：右心房 + 左心房 + 右心耳（耳状盲端包绕主动脉根部右侧）+ 左心耳（细长波浪耳） */
export function sdfAtria(px, py, pz) {
  let d = sdEllipsoid(px, py, pz, -0.9, 0.58, -0.1, 0.54, 0.68, 0.56); // 右心房
  d = smin(d, sdEllipsoid(px, py, pz, 0.42, 0.84, -0.34, 0.72, 0.52, 0.44), 0.16); // 左心房
  // 右心耳：与心房用较小的 k 连接，保留耳状轮廓与波浪切迹（位于肺动脉干左侧、主动脉根部前方）
  let a = sdRoundCone(px, py, pz, -0.82, 0.96, 0.12, -0.56, 0.88, 0.44, 0.28, 0.24);
  a = smin(a, sdRoundCone(px, py, pz, -0.56, 0.88, 0.44, -0.34, 0.78, 0.55, 0.24, 0.17), 0.07);
  a = smin(a, sdSphere(px, py, pz, -0.29, 0.72, 0.58, 0.14), 0.05);
  a = smin(a, sdSphere(px, py, pz, -0.4, 0.86, 0.57, 0.14), 0.05);
  a = smin(a, sdSphere(px, py, pz, -0.54, 0.72, 0.62, 0.125), 0.05);
  d = smin(d, a, 0.07);
  // 左心耳
  let l = sdRoundCone(px, py, pz, 0.64, 1.0, -0.06, 0.9, 0.84, 0.24, 0.23, 0.2);
  l = smin(l, sdRoundCone(px, py, pz, 0.9, 0.84, 0.24, 1.12, 0.66, 0.26, 0.2, 0.12), 0.07);
  l = smin(l, sdSphere(px, py, pz, 1.16, 0.62, 0.28, 0.12), 0.05);
  l = smin(l, sdSphere(px, py, pz, 1.06, 0.74, 0.32, 0.115), 0.05);
  l = smin(l, sdSphere(px, py, pz, 0.96, 0.66, 0.4, 0.115), 0.05);
  l = smin(l, sdSphere(px, py, pz, 1.02, 0.56, 0.34, 0.115), 0.05);
  d = smin(d, l, 0.07);
  return d;
}

/** 心肌总 SDF（心室 + 心房 平滑并集 + 低频有机起伏） */
export function heartMass(px, py, pz) {
  const v = sdfVentricles(px, py, pz);
  const a = sdfAtria(px, py, pz);
  const d = smin(v, a, 0.14);
  const n1 = fbm(px * 1.5 + 3.1, py * 1.5 - 1.7, pz * 1.5 + 0.4);
  return d + 0.04 * (n1 - 0.5);
}

/** 梯度（中心差分） */
export function sdfGrad(fn, x, y, z, eps = 0.004) {
  const gx = fn(x + eps, y, z) - fn(x - eps, y, z);
  const gy = fn(x, y + eps, z) - fn(x, y - eps, z);
  const gz = fn(x, y, z + eps) - fn(x, y, z - eps);
  const l = Math.hypot(gx, gy, gz) || 1;
  return [gx / l, gy / l, gz / l];
}

// ---------- 大血管路径（3D 控制点 + 半径；直接建模，不再投影） ----------
export const VESSELS = {
  aorta: {
    pts: [
      [0.02, 0.46, 0.02], [0.0, 0.84, 0.03], [0.0, 1.24, 0.0], [0.16, 1.68, -0.06],
      [0.52, 1.98, -0.16], [0.9, 1.9, -0.4], [1.02, 1.55, -0.62], [0.98, 1.05, -0.72],
      [0.9, 0.5, -0.74], [0.86, 0.12, -0.72],
    ],
    radii: [0.37, 0.34, 0.32, 0.31, 0.29, 0.26, 0.23, 0.22, 0.21, 0.21],
    cutStart: false, cutEnd: true,
  },
  brachiocephalic: {
    pts: [[0.2, 1.8, -0.05], [0.15, 2.18, 0.0], [0.11, 2.52, 0.02]],
    radii: [0.17, 0.14, 0.12], cutStart: false, cutEnd: true,
  },
  lcc: {
    pts: [[0.5, 2.0, -0.16], [0.5, 2.36, -0.14], [0.5, 2.66, -0.12]],
    radii: [0.13, 0.11, 0.1], cutStart: false, cutEnd: true,
  },
  lsca: {
    pts: [[0.78, 1.93, -0.3], [0.95, 2.28, -0.3], [1.02, 2.58, -0.28]],
    radii: [0.14, 0.12, 0.1], cutStart: false, cutEnd: true,
  },
  pulmonaryTrunk: {
    pts: [[0.2, 0.52, 0.42], [0.2, 0.86, 0.44], [0.28, 1.2, 0.34], [0.4, 1.46, 0.16], [0.5, 1.6, 0.0]],
    radii: [0.33, 0.31, 0.28, 0.25, 0.23],
    cutStart: false, cutEnd: false,
  },
  lpa: {
    pts: [[0.5, 1.6, 0.0], [0.74, 1.67, -0.08], [1.02, 1.62, -0.2], [1.3, 1.52, -0.34]],
    radii: [0.2, 0.185, 0.17, 0.16],
    cutStart: false, cutEnd: true,
  },
  rpa: {
    pts: [[0.5, 1.6, 0.0], [0.18, 1.66, -0.04], [-0.3, 1.6, -0.12], [-0.78, 1.5, -0.2], [-1.1, 1.42, -0.26]],
    radii: [0.2, 0.185, 0.17, 0.16, 0.15],
    cutStart: false, cutEnd: true,
  },
  svc: {
    pts: [[-1.04, 1.8, -0.16], [-1.0, 1.5, -0.13], [-0.96, 1.18, -0.1], [-0.92, 0.9, -0.08]],
    radii: [0.26, 0.245, 0.235, 0.235], cutStart: true, cutEnd: false,
  },
  ivc: {
    pts: [[-0.72, 0.34, -0.46], [-0.72, 0.0, -0.48], [-0.7, -0.34, -0.46]],
    radii: [0.26, 0.26, 0.25], cutStart: false, cutEnd: true,
  },
  lspv: {
    pts: [[1.16, 1.02, -0.92], [0.92, 0.98, -0.84], [0.66, 0.92, -0.68]],
    radii: [0.15, 0.14, 0.14], cutStart: true, cutEnd: false,
  },
  lipv: {
    pts: [[1.12, 0.5, -0.98], [0.88, 0.55, -0.9], [0.64, 0.62, -0.72]],
    radii: [0.14, 0.14, 0.13], cutStart: true, cutEnd: false,
  },
  rspv: {
    pts: [[-0.44, 1.0, -0.98], [-0.2, 0.98, -0.9], [0.02, 0.95, -0.72]],
    radii: [0.15, 0.14, 0.14], cutStart: true, cutEnd: false,
  },
  ripv: {
    pts: [[-0.4, 0.5, -1.02], [-0.14, 0.55, -0.92], [0.1, 0.62, -0.74]],
    radii: [0.14, 0.13, 0.13], cutStart: true, cutEnd: false,
  },
};

// ---------- 表面沟槽 / 冠状血管路径（控制点在表面附近，构建时用 SDF 牛顿投影贴到心肌表面） ----------
export const GROOVE_FAT = {
  ivFront: {
    pts: [[0.2, 0.62, 0.54], [0.2, 0.5, 0.64], [0.28, 0.1, 0.78], [0.42, -0.4, 0.82], [0.48, -0.9, 0.78], [0.52, -1.32, 0.66], [0.5, -1.62, 0.5]],
    radii: [0.1, 0.108, 0.098, 0.09, 0.085, 0.07, 0.042],
  },
  avRightAnt: {
    pts: [[-0.22, 0.6, 0.54], [-0.24, 0.52, 0.62], [-0.52, 0.46, 0.66], [-0.85, 0.34, 0.62], [-1.08, 0.14, 0.5], [-1.18, -0.14, 0.26], [-1.08, -0.44, 0.0], [-0.88, -0.62, -0.28]],
    radii: [0.1, 0.12, 0.115, 0.105, 0.095, 0.088, 0.075, 0.045],
  },
  avLeftAnt: {
    pts: [[0.2, 0.58, 0.56], [0.2, 0.5, 0.64], [0.46, 0.42, 0.62], [0.78, 0.32, 0.48], [1.0, 0.2, 0.18], [1.08, 0.08, -0.22]],
    radii: [0.1, 0.115, 0.105, 0.095, 0.082, 0.045],
  },
  avPost: {
    pts: [[1.02, 0.18, -0.4], [0.7, 0.12, -0.68], [0.3, 0.08, -0.82], [-0.1, 0.08, -0.86], [-0.5, 0.12, -0.78], [-0.82, 0.2, -0.58]],
    radii: [0.05, 0.085, 0.088, 0.088, 0.086, 0.06],
  },
  ivPost: {
    pts: [[0.02, 0.08, -0.84], [0.0, -0.45, -0.88], [0.08, -0.95, -0.8], [0.2, -1.35, -0.62], [0.42, -1.62, -0.22]],
    radii: [0.06, 0.082, 0.078, 0.07, 0.04],
  },
};

const IV_FRONT = GROOVE_FAT.ivFront.pts;
const AV_RIGHT = GROOVE_FAT.avRightAnt.pts;
const AV_LEFT = GROOVE_FAT.avLeftAnt.pts;
const AV_POST = GROOVE_FAT.avPost.pts;
const IV_POST = GROOVE_FAT.ivPost.pts;

// 小偏移工具：给控制点加 [dx,dy,dz]
const off = (pts, dx, dy, dz) => pts.map(([x, y, z]) => [x + dx, y + dy, z + dz]);

// 动脉（亮红 / 橙红细管）——主干骑在脂肪条上，分支贴着心肌表面蜿蜒并逐渐变细
export const ARTERIES = {
  lad: { pts: off(IV_FRONT, 0.024, 0.02, 0), push: 0.072, radii: [0.036, 0.038, 0.036, 0.034, 0.03, 0.022] },
  d1: { pts: [[0.4, -0.3, 0.8], [0.56, -0.36, 0.78], [0.74, -0.4, 0.68], [0.92, -0.48, 0.52], [1.04, -0.6, 0.32]], push: 0.008, radii: [0.024, 0.024, 0.021, 0.017, 0.009] },
  d1b: { pts: [[0.74, -0.4, 0.68], [0.82, -0.56, 0.6], [0.86, -0.74, 0.46]], push: 0.006, radii: [0.014, 0.011, 0.007] },
  d2: { pts: [[0.5, -0.9, 0.76], [0.62, -0.96, 0.7], [0.78, -1.0, 0.6], [0.92, -1.08, 0.44]], push: 0.008, radii: [0.022, 0.02, 0.016, 0.008] },
  rvBranch: { pts: [[0.26, 0.1, 0.78], [0.1, 0.02, 0.8], [-0.08, -0.04, 0.78], [-0.26, -0.12, 0.72]], push: 0.008, radii: [0.024, 0.023, 0.018, 0.008] },
  rca: { pts: off(AV_RIGHT, 0.0, 0.02, 0), push: 0.075, radii: [0.036, 0.038, 0.036, 0.034, 0.03, 0.028, 0.02] },
  acuteMarginal: { pts: [[-1.12, -0.12, 0.3], [-1.06, -0.34, 0.34], [-0.94, -0.58, 0.4], [-0.78, -0.8, 0.44], [-0.58, -0.98, 0.44]], push: 0.008, radii: [0.028, 0.025, 0.021, 0.016, 0.008] },
  rvAnt: { pts: [[-0.78, 0.4, 0.64], [-0.64, 0.22, 0.72], [-0.5, 0.04, 0.74], [-0.36, -0.16, 0.72]], push: 0.008, radii: [0.028, 0.025, 0.02, 0.009] },
  lcx: { pts: off(AV_LEFT, 0.0, -0.02, 0), push: 0.072, radii: [0.03, 0.032, 0.03, 0.026, 0.018] },
  om1: { pts: [[1.0, 0.1, 0.2], [1.08, -0.15, 0.32], [1.04, -0.45, 0.36], [0.9, -0.72, 0.36]], push: 0.008, radii: [0.026, 0.022, 0.017, 0.008] },
  pda: { pts: off(IV_POST, 0.02, 0, 0), push: 0.07, radii: [0.03, 0.032, 0.03, 0.026, 0.016] },
  plv: { pts: [[0.22, -1.0, -0.76], [0.4, -1.03, -0.68], [0.58, -1.06, -0.58], [0.76, -1.12, -0.46]], push: 0.008, radii: [0.024, 0.021, 0.016, 0.008] },
  plvArt: { pts: [[0.55, -0.1, -0.86], [0.64, -0.38, -0.78], [0.66, -0.68, -0.64], [0.58, -0.96, -0.46]], push: 0.008, radii: [0.024, 0.021, 0.016, 0.008] },
};

// 静脉（蓝 / 紫蓝细管）
export const VEINS = {
  gcv: { pts: off(IV_FRONT, -0.024, 0.02, 0), push: 0.07, radii: [0.026, 0.03, 0.034, 0.038, 0.042, 0.046] },
  midCardiac: { pts: off(IV_POST, -0.02, 0, 0), push: 0.068, radii: [0.03, 0.034, 0.036, 0.034, 0.022] },
  coronarySinus: { pts: AV_POST, push: 0.064, radii: [0.046, 0.056, 0.062, 0.066, 0.07, 0.07] },
  posteriorVeinLv: { pts: [[0.3, -0.1, -0.88], [0.42, -0.3, -0.86], [0.54, -0.55, -0.8], [0.66, -0.82, -0.68]], push: 0.01, radii: [0.028, 0.024, 0.018, 0.008] },
  posterolateralVein: { pts: [[0.78, -0.04, -0.74], [0.84, -0.3, -0.66], [0.8, -0.58, -0.54], [0.68, -0.82, -0.42]], push: 0.008, radii: [0.024, 0.02, 0.015, 0.008] },
};

export const HEART_BOUNDS = { min: [-1.62, -1.95, -1.12], max: [1.42, 1.48, 0.98] };
