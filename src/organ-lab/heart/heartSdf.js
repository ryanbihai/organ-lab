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
/** 心室群：左心室（饱满圆锥斜向左前下约 42° 钝圆心尖）+ 左室钝缘 + 心室底部 + 右心室 + 动脉圆锥 */
export function sdfVentricles(px, py, pz) {
  let d = sdRoundCone(px, py, pz, 0.14, 0.30, -0.05, 0.42, -1.44, 0.38, 0.84, 0.34); // 左心室主轴（钝圆心尖，无胡萝卜尖刺）
  d = smin(d, sdRoundCone(px, py, pz, 0.76, 0.08, 0.00, 0.62, -0.86, 0.20, 0.52, 0.38), 0.30); // 左室钝缘膨隆
  d = smin(d, sdEllipsoid(px, py, pz, 0.06, 0.28, -0.08, 0.86, 0.52, 0.74), 0.28); // 心室底部
  d = smin(d, sdRoundCone(px, py, pz, -0.28, 0.34, 0.26, -0.06, -0.96, 0.42, 0.58, 0.28), 0.30); // 右心室
  d = smin(d, sdEllipsoid(px, py, pz, -0.48, -0.02, 0.24, 0.50, 0.62, 0.48), 0.30); // 右室前壁
  d = smin(d, sdRoundCone(px, py, pz, -0.08, 0.30, 0.38, 0.16, 0.72, 0.40, 0.44, 0.35), 0.22); // 动脉圆锥（平滑托起肺动脉干根部）
  return d;
}

/** 心房群：右心房（收紧避免气球鼓出）+ 左心房 + 贴合柔和的左右心耳 */
export function sdfAtria(px, py, pz) {
  let d = sdEllipsoid(px, py, pz, -0.78, 0.56, -0.10, 0.44, 0.62, 0.50); // 右心房（收窄 18%）
  d = smin(d, sdEllipsoid(px, py, pz, 0.40, 0.82, -0.34, 0.70, 0.50, 0.44), 0.18); // 左心房
  // 右心耳：自然贴合包绕主动脉根部右侧
  let a = sdRoundCone(px, py, pz, -0.74, 0.90, 0.08, -0.48, 0.84, 0.38, 0.25, 0.20);
  a = smin(a, sdRoundCone(px, py, pz, -0.48, 0.84, 0.38, -0.30, 0.76, 0.48, 0.20, 0.14), 0.10);
  a = smin(a, sdSphere(px, py, pz, -0.36, 0.80, 0.50, 0.12), 0.09);
  d = smin(d, a, 0.13);
  // 左心耳：扁平柔和贴合肺动脉干左侧基底，消除拳击手套块感与台阶缝
  let l = sdRoundCone(px, py, pz, 0.58, 0.94, -0.08, 0.80, 0.78, 0.18, 0.21, 0.17);
  l = smin(l, sdRoundCone(px, py, pz, 0.80, 0.78, 0.18, 0.96, 0.62, 0.24, 0.17, 0.10), 0.11);
  l = smin(l, sdEllipsoid(px, py, pz, 0.86, 0.68, 0.24, 0.16, 0.13, 0.14), 0.10);
  d = smin(d, l, 0.14);
  return d;
}

/** 点到折线的最小平方距离（用于在心肌 SDF 上雕出真实房室沟与室间沟） */
function distSqPolyline(px, py, pz, pts) {
  let best = 1e9;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
    const l2 = abx * abx + aby * aby + abz * abz;
    let t = l2 > 1e-8 ? ((px - a[0]) * abx + (py - a[1]) * aby + (pz - a[2]) * abz) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = px - (a[0] + abx * t), dy = py - (a[1] + aby * t), dz = pz - (a[2] + abz * t);
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < best) best = d2;
  }
  return best;
}

const SULCUS_PATHS = [
  // 带包围盒加速的房室/室间浅沟，耗时直降 ~40% 且让脂肪垫完全平齐嵌合
  { pts: [[0.2, 0.62, 0.54], [0.2, 0.5, 0.64], [0.28, 0.1, 0.78], [0.40, -0.4, 0.80], [0.44, -0.9, 0.74], [0.44, -1.30, 0.58], [0.42, -1.48, 0.42]], w: 0.125, depth: 0.056, bb: [-0.05, 0.72, -1.72, 0.88, 0.18, 1.05] },
  { pts: [[-0.22, 0.6, 0.54], [-0.24, 0.52, 0.62], [-0.50, 0.46, 0.64], [-0.80, 0.34, 0.58], [-1.00, 0.14, 0.46], [-1.08, -0.14, 0.24], [-1.00, -0.44, 0.0], [-0.84, -0.60, -0.26]], w: 0.132, depth: 0.056, bb: [-1.35, 0.05, -0.88, 0.88, -0.52, 0.92] },
  { pts: [[0.2, 0.58, 0.56], [0.2, 0.5, 0.64], [0.46, 0.42, 0.60], [0.76, 0.32, 0.46], [0.96, 0.20, 0.18], [1.04, 0.08, -0.22]], w: 0.125, depth: 0.058, bb: [-0.05, 1.32, -0.18, 0.85, -0.48, 0.90] },
  { pts: [[1.00, 0.18, -0.4], [0.7, 0.12, -0.68], [0.3, 0.08, -0.82], [-0.1, 0.08, -0.86], [-0.5, 0.12, -0.78], [-0.82, 0.2, -0.58]], w: 0.115, depth: 0.044, bb: [-1.08, 1.25, -0.18, 0.46, -1.12, -0.15] },
  { pts: [[0.02, 0.08, -0.84], [0.0, -0.45, -0.88], [0.08, -0.95, -0.78], [0.20, -1.30, -0.56], [0.36, -1.48, -0.18]], w: 0.110, depth: 0.042, bb: [-0.25, 0.62, -1.72, 0.34, -1.12, 0.08] },
];

/** 心肌总 SDF（心室 + 心房 平滑并集 + 真实房室/室间浅沟 + 低频有机起伏） */
export function heartMass(px, py, pz) {
  const v = sdfVentricles(px, py, pz);
  const a = sdfAtria(px, py, pz);
  let d = smin(v, a, 0.14);
  // 动脉圆锥向肺动脉干根部平滑渐缩托起，消除肺动脉套筒硬折痕
  d = smin(d, sdRoundCone(px, py, pz, 0.12, 0.34, 0.40, 0.20, 0.80, 0.42, 0.42, 0.32), 0.16);
  // 仅在靠近表面且命中局部包围盒时雕刻浅沟
  if (Math.abs(d) < 0.25) {
    let groove = 0;
    for (let i = 0; i < SULCUS_PATHS.length; i++) {
      const sp = SULCUS_PATHS[i];
      const b = sp.bb;
      if (px < b[0] || px > b[1] || py < b[2] || py > b[3] || pz < b[4] || pz > b[5]) continue;
      const d2 = distSqPolyline(px, py, pz, sp.pts);
      const w2 = sp.w * sp.w;
      if (d2 < w2 * 3.2) {
        const g = Math.exp(-d2 / w2) * sp.depth;
        if (g > groove) groove = g;
      }
    }
    d += groove;
  }
  const n1 = fbm(px * 1.5 + 3.1, py * 1.5 - 1.7, pz * 1.5 + 0.4);
  return d + 0.030 * (n1 - 0.5);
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
    pts: [[0.20, 1.62, -0.07], [0.18, 1.82, -0.05], [0.16, 2.04, -0.02], [0.13, 2.28, 0.01], [0.10, 2.50, 0.03]],
    radii: [0.29, 0.205, 0.150, 0.128, 0.114], cutStart: false, cutEnd: true,
  },
  lcc: {
    pts: [[0.49, 1.78, -0.16], [0.495, 1.98, -0.16], [0.498, 2.20, -0.14], [0.50, 2.42, -0.13], [0.50, 2.64, -0.11]],
    radii: [0.24, 0.165, 0.118, 0.102, 0.094], cutStart: false, cutEnd: true,
  },
  lsca: {
    pts: [[0.73, 1.74, -0.29], [0.80, 1.94, -0.30], [0.88, 2.16, -0.30], [0.96, 2.38, -0.29], [1.01, 2.56, -0.27]],
    radii: [0.25, 0.172, 0.124, 0.108, 0.096], cutStart: false, cutEnd: true,
  },
  pulmonaryTrunk: {
    pts: [[0.14, 0.34, 0.42], [0.18, 0.66, 0.43], [0.24, 0.98, 0.39], [0.34, 1.32, 0.24], [0.48, 1.58, 0.02]],
    radii: [0.42, 0.345, 0.295, 0.255, 0.23],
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
    pts: [[1.04, 1.00, -0.84], [0.88, 0.97, -0.76], [0.72, 0.93, -0.64], [0.52, 0.88, -0.48]],
    radii: [0.128, 0.138, 0.175, 0.265], cutStart: true, cutEnd: false,
  },
  lipv: {
    pts: [[1.00, 0.56, -0.86], [0.84, 0.59, -0.78], [0.68, 0.62, -0.66], [0.50, 0.66, -0.48]],
    radii: [0.120, 0.132, 0.168, 0.250], cutStart: true, cutEnd: false,
  },
  rspv: {
    pts: [[-0.34, 0.98, -0.86], [-0.18, 0.96, -0.78], [0.00, 0.93, -0.66], [0.18, 0.89, -0.48]],
    radii: [0.128, 0.138, 0.175, 0.265], cutStart: true, cutEnd: false,
  },
  ripv: {
    pts: [[-0.30, 0.56, -0.88], [-0.12, 0.59, -0.80], [0.04, 0.62, -0.68], [0.22, 0.66, -0.48]],
    radii: [0.120, 0.132, 0.168, 0.250], cutStart: true, cutEnd: false,
  },
};

// ---------- 表面沟槽 / 冠状血管路径 ----------
export const GROOVE_FAT = {
  ivFront: {
    pts: [[0.2, 0.62, 0.54], [0.2, 0.5, 0.64], [0.28, 0.1, 0.78], [0.40, -0.4, 0.80], [0.44, -0.9, 0.74], [0.44, -1.30, 0.58], [0.42, -1.48, 0.42]],
    radii: [0.085, 0.092, 0.084, 0.078, 0.072, 0.058, 0.036],
  },
  avRightAnt: {
    pts: [[-0.22, 0.6, 0.54], [-0.24, 0.52, 0.62], [-0.50, 0.46, 0.64], [-0.80, 0.34, 0.58], [-1.00, 0.14, 0.46], [-1.08, -0.14, 0.24], [-1.00, -0.44, 0.0], [-0.84, -0.60, -0.26]],
    radii: [0.085, 0.098, 0.095, 0.088, 0.080, 0.074, 0.064, 0.038],
  },
  avLeftAnt: {
    pts: [[0.2, 0.58, 0.56], [0.2, 0.5, 0.64], [0.46, 0.42, 0.60], [0.76, 0.32, 0.46], [0.96, 0.20, 0.18], [1.04, 0.08, -0.22]],
    radii: [0.085, 0.096, 0.088, 0.080, 0.068, 0.038],
  },
  avPost: {
    pts: [[1.00, 0.18, -0.4], [0.7, 0.12, -0.68], [0.3, 0.08, -0.82], [-0.1, 0.08, -0.86], [-0.5, 0.12, -0.78], [-0.82, 0.2, -0.58]],
    radii: [0.045, 0.072, 0.076, 0.076, 0.072, 0.050],
  },
  ivPost: {
    pts: [[0.02, 0.08, -0.84], [0.0, -0.45, -0.88], [0.08, -0.95, -0.78], [0.20, -1.30, -0.56], [0.36, -1.48, -0.18]],
    radii: [0.052, 0.070, 0.066, 0.058, 0.034],
  },
};

const IV_FRONT = GROOVE_FAT.ivFront.pts;
const AV_RIGHT = GROOVE_FAT.avRightAnt.pts;
const AV_LEFT = GROOVE_FAT.avLeftAnt.pts;
const AV_POST = GROOVE_FAT.avPost.pts;
const IV_POST = GROOVE_FAT.ivPost.pts;

// 小偏移工具：给控制点加 [dx,dy,dz]
const off = (pts, dx, dy, dz) => pts.map(([x, y, z]) => [x + dx, y + dy, z + dz]);

// 动脉（亮红 / 橙红细管）——主干半嵌于沟内平齐脂肪垫，分支逐环贴壁并自然渐细潜入心肌
export const ARTERIES = {
  lad: { pts: off(IV_FRONT, 0.018, 0.012, 0), trunk: true, push: 0.018, radii: [0.032, 0.034, 0.032, 0.030, 0.025, 0.018] },
  d1: { pts: [[0.34, -0.26, 0.78], [0.52, -0.32, 0.75], [0.70, -0.44, 0.65], [0.86, -0.58, 0.48], [0.96, -0.68, 0.30]], push: -0.004, radii: [0.022, 0.020, 0.015, 0.010, 0.004] },
  d1b: { pts: [[0.66, -0.42, 0.67], [0.76, -0.56, 0.56], [0.82, -0.74, 0.42]], push: -0.004, radii: [0.013, 0.009, 0.004] },
  d2: { pts: [[0.43, -0.84, 0.74], [0.56, -0.90, 0.67], [0.72, -1.00, 0.55], [0.84, -1.10, 0.38]], push: -0.004, radii: [0.018, 0.015, 0.011, 0.004] },
  rvBranch: { pts: [[0.26, 0.10, 0.76], [0.08, 0.03, 0.78], [-0.10, -0.07, 0.75], [-0.26, -0.18, 0.68]], push: -0.004, radii: [0.019, 0.017, 0.012, 0.004] },
  rca: { pts: off(AV_RIGHT, 0.0, 0.014, 0), trunk: true, push: 0.020, radii: [0.032, 0.034, 0.032, 0.030, 0.026, 0.022, 0.016] },
  acuteMarginal: { pts: [[-1.02, -0.12, 0.28], [-0.96, -0.34, 0.34], [-0.84, -0.58, 0.40], [-0.68, -0.80, 0.44], [-0.48, -0.96, 0.44]], push: -0.002, radii: [0.024, 0.021, 0.016, 0.011, 0.005] },
  rvAnt: { pts: [[-0.72, 0.36, 0.60], [-0.58, 0.20, 0.68], [-0.44, 0.02, 0.72], [-0.30, -0.16, 0.70]], push: -0.002, radii: [0.022, 0.019, 0.014, 0.005] },
  lcx: { pts: off(AV_LEFT, 0.0, -0.014, 0), trunk: true, push: 0.018, radii: [0.027, 0.028, 0.026, 0.022, 0.015] },
  om1: { pts: [[0.96, 0.10, 0.20], [1.02, -0.16, 0.32], [0.98, -0.44, 0.36], [0.86, -0.70, 0.36]], push: -0.002, radii: [0.022, 0.018, 0.013, 0.005] },
  pda: { pts: off(IV_POST, 0.016, 0, 0), trunk: true, push: 0.016, radii: [0.026, 0.028, 0.026, 0.022, 0.014] },
  plv: { pts: [[0.22, -0.98, -0.74], [0.40, -1.02, -0.66], [0.58, -1.06, -0.56], [0.74, -1.10, -0.44]], push: -0.002, radii: [0.020, 0.017, 0.012, 0.005] },
  plvArt: { pts: [[0.55, -0.10, -0.84], [0.64, -0.38, -0.76], [0.66, -0.68, -0.62], [0.58, -0.94, -0.44]], push: -0.002, radii: [0.020, 0.017, 0.012, 0.005] },
};

// 静脉（蓝 / 紫蓝细管）
export const VEINS = {
  gcv: { pts: off(IV_FRONT, -0.018, 0.012, 0), trunk: true, push: 0.016, radii: [0.022, 0.026, 0.030, 0.033, 0.036, 0.038] },
  midCardiac: { pts: off(IV_POST, -0.016, 0, 0), trunk: true, push: 0.015, radii: [0.026, 0.030, 0.032, 0.028, 0.018] },
  coronarySinus: { pts: AV_POST, trunk: true, push: 0.014, radii: [0.038, 0.048, 0.054, 0.058, 0.060, 0.056] },
  posteriorVeinLv: { pts: [[0.30, -0.10, -0.86], [0.42, -0.30, -0.84], [0.54, -0.55, -0.78], [0.66, -0.80, -0.66]], push: -0.001, radii: [0.023, 0.019, 0.014, 0.005] },
  posterolateralVein: { pts: [[0.78, -0.04, -0.72], [0.84, -0.30, -0.64], [0.80, -0.58, -0.52], [0.68, -0.80, -0.40]], push: -0.002, radii: [0.020, 0.016, 0.011, 0.005] },
};

export const HEART_BOUNDS = { min: [-1.62, -1.95, -1.12], max: [1.42, 1.48, 0.98] };
