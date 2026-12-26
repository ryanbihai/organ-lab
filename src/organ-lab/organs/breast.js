// 07 乳腺 · 半球剖面教学模型（第三轮精修）：
//   皮肤圆环（顶/底双缺口、粉色斜坡切缘）+ 光滑后背穹隆 + 花椰菜状连续脂肪床
//   + 11 个浆果串腺叶（每叶 21 颗小浆果，逐颗圆润可辨）+ 每叶一圈淡紫包膜轮廓
//   + 11 条微弯细输乳管汇向中央 + 乳晕软丘（蒙氏结节）+ 乳头
// 全部几何在 dish 局部坐标 (x=盘面向右, y=盘面向上, z=沿剖切面法线向外) 内构建，
// 再把 dish 整体绕 Y 转 −17°、绕 X 转 −5.7°，使正面观呈现标准图那种「剖面朝左前、穹隆露在右侧」的 3/4 观。
import * as THREE from 'three';
import {
  TAU, smin, smax, sdEllipsoid, sdSphere, sdRoundCone, fbm, sdfMesh, addSweep, addCyl,
  paint, clayMat, sstep,
} from '../lib/organKit.js';

const COL = {
  skin: '#f8c3ab', skinLight: '#fbcbb4', skinDome: '#f9c7af', notch: '#f6c6b8',
  cutBand: '#f2b0a5',
  fat0: '#f9e5ac', fat1: '#f6dc9c', fatLight: '#fbecc0', fatDeep: '#f0d28e',
  purple: '#a99bd8', purpleLight: '#c0b3ea',
  duct: '#fbe6bf', ductOut: '#fdf0d4',
  lobule: '#f08f84', lobuleLight: '#f7a698', lobuleDeep: '#ea8479',
  areola: '#eb9a93', areolaLight: '#f1a69d',
  nipple: '#f09c94', nippleTip: '#f6aea5',
};

// ---------- 小工具 ----------
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const rnd = (k) => {
  const n = Math.sin(k * 127.1 + 31.7) * 43758.5453;
  return n - Math.floor(n);
};
// 2D 圆角盒（供绕 u 轴车削使用）
function roundBox(qx, qy, hx, hy, rad) {
  const dx = Math.abs(qx) - hx, dy = Math.abs(qy) - hy;
  const mx = Math.max(dx, 0), my = Math.max(dy, 0);
  return Math.hypot(mx, my) + Math.min(Math.max(dx, dy), 0) - rad;
}

// ---------- 缺口（顶 96°、底 266°，只切到 u > −0.10） ----------
const NOTCH = [96 * Math.PI / 180, 266 * Math.PI / 180].map((t) => [Math.sin(t), Math.cos(t)]);
function notchSdf(x, y, z) {
  let g = 1e9;
  for (const [s, c] of NOTCH) {
    const si = Math.abs(x * s - y * c);
    g = Math.min(g, smax(si - 0.030, -0.10 - z, 0.02));
  }
  return g;
}

// ---------- 皮肤圆环：车削圆角盒，r 0.836–1.00，u −0.078…+0.098 ----------
function ringSdf(x, y, z) {
  const r = Math.hypot(x, y);
  let d = roundBox(r - 0.918, z - 0.010, 0.037, 0.043, 0.045);
  d = smax(d, -notchSdf(x, y, z), 0.012);
  d += 0.012 * (fbm(x * 3.2 + 1.3, y * 3.2 - 0.7, z * 3.2 + 2.4) - 0.5);
  return d;
}

// ---------- 后背穹隆：半椭球（c z=−0.36，半轴 1.0/1.0/0.70），前面挖窗口 ----------
function domeSdf(x, y, z) {
  const r = Math.hypot(x, y);
  let d = sdEllipsoid(x, y, z, 0.0, 0.0, -0.36, 1.0, 1.0, 0.70);
  const g = smax(r - 0.848, -0.10 - z, 0.02);
  d = smax(d, -g, 0.03);
  d = smax(d, -notchSdf(x, y, z), 0.012);
  return d;
}

// ---------- 乳晕软丘（小幅隆起圆盘） ----------
function areolaSdf(x, y, z) {
  let d = sdEllipsoid(x, y, z, 0.0, 0.0, -0.052, 0.112, 0.112, 0.042);
  return d + 0.004 * (fbm(x * 9.0 + 1.0, y * 9.0 - 0.5, 2.0) - 0.5);
}

// ---------- 腺叶浆果布局（叶局部坐标：s 自内尖向外的径向距离、t 切向、z 深度） ----------
const LOBE_ROWS = [
  { s: 0.016, ts: [0.000], r: 0.023 },
  { s: 0.056, ts: [-0.022, 0.022], r: 0.025 },
  { s: 0.096, ts: [-0.042, 0.000, 0.042], r: 0.0265 },
  { s: 0.136, ts: [-0.080, -0.040, 0.000, 0.040, 0.080], r: 0.0270 },
  { s: 0.176, ts: [-0.088, -0.044, 0.000, 0.044, 0.088], r: 0.0275 },
  { s: 0.216, ts: [-0.080, -0.040, 0.000, 0.040, 0.080], r: 0.0270 },
  { s: 0.256, ts: [-0.060, -0.020, 0.020, 0.060], r: 0.0260 },
  { s: 0.294, ts: [-0.036, 0.000, 0.036], r: 0.0240 },
  { s: 0.326, ts: [0.000], r: 0.0220 },
];

// 腺叶基座（珊瑚色泪滴体）：s 沿径向（内尖→外端）、t 切向、z 深度（压扁 0.36–0.40）
function lobeBaseSdf(cs, sn, r0, sc) {
  return (x, y, z) => {
    const S = (x * cs + y * sn - r0) / sc, T = (-x * sn + y * cs) / sc, Z = (z + 0.040) / 0.38;
    let d = sdRoundCone(S, T, Z, 0.022, 0, 0, 0.185, 0, 0, 0.030, 0.098);
    d = smin(d, sdRoundCone(S, T, Z, 0.185, 0, 0, 0.318, 0, 0, 0.098, 0.034), 0.05);
    return d * 0.38 * sc;
  };
}

// 腺叶淡紫包膜衣（比基座外扩，只保留 z ≤ −0.032 的部分 → 在浆果周围露出一圈光滑淡紫轮廓）
function lobeEnvSdf(cs, sn, r0, sc) {
  return (x, y, z) => {
    const S = (x * cs + y * sn - r0) / sc, T = (-x * sn + y * cs) / sc, Z = (z + 0.045) / 0.38;
    let d = sdRoundCone(S, T, Z, 0.030, 0, 0, 0.185, 0, 0, 0.040, 0.138);
    d = smin(d, sdRoundCone(S, T, Z, 0.185, 0, 0, 0.312, 0, 0, 0.138, 0.038), 0.05);
    return smax(d * 0.38 * sc, z + 0.032, 0.012);
  };
}

// 浆果列表（叶局部：s 径向、t 切向、z 中心高度；r 半径）—— 逐颗为真实圆球，浅埋于基座表面
function lobeBerries(seed) {
  const out = [];
  for (const row of LOBE_ROWS) {
    row.ts.forEach((t, j) => {
      const s = row.s + (rnd(seed + row.s * 100) - 0.5) * 0.006;
      const tt = t + (rnd(seed + row.s * 70 + j * 13) - 0.5) * 0.006;
      const rr = row.r * (0.95 + 0.10 * rnd(seed + row.s * 37 + j * 7));
      const zc = -0.022 + 0.008 * Math.sin(Math.PI * s / 0.34) - 0.018 * Math.pow(tt / 0.09, 2)
        + (rnd(seed + j * 17 + row.s * 50) - 0.5) * 0.006;
      out.push([s, tt, zc, rr]);
    });
  }
  return out;
}

// ---------- 脂肪床：环形连续床（花椰菜状起伏表面），r 0.118–0.792 ----------
function fatSdf(x, y, z) {
  const r = Math.hypot(x, y);
  const bump = 0.052 * (fbm(x * 4.4 + 1.3, y * 4.4 - 0.7, 3.1) - 0.5) + 0.016 * (fbm(x * 6.6 + 4.0, y * 6.6 + 2.0, 0.7) - 0.5);
  const zs = -0.052 + bump;
  let d = smax(r - 0.795, 0.112 - r, 0.03);
  d = smax(d, z - zs, 0.018);
  d = smax(d, -(z + 0.136), 0.015);
  return d;
}

// ---------- 自写：圆粒（乳晕小结节 / 乳头），顶点色带底部压暗 ----------
function addBlob(parent, r, pos, color, kind, opts = {}) {
  const geo = new THREE.SphereGeometry(r, opts.seg ?? 12, opts.segH ?? 9);
  const light = opts.light ? new THREE.Color(opts.light) : null;
  paint(geo, color, {
    varAmp: opts.varAmp ?? 0.05, varFreq: opts.varFreq ?? 3.4,
    fn: opts.fn || ((c, x, y, z) => {
      if (light && z > 0) c.lerp(light, 0.45 * clamp01(z / r));
      if (z < 0) c.multiplyScalar(1 - 0.12 * clamp01(-z / r));
    }),
  });
  const m = new THREE.Mesh(geo, clayMat(kind));
  m.position.set(pos[0], pos[1], pos[2]);
  m.scale.set(opts.sx ?? 1, opts.sy ?? 1, opts.sz ?? 0.85);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}

// ---------- 自写：粉色斜坡切缘带（车削环，椭球剖面，斜率 30°） ----------
function addCutBand(parent) {
  const pts = [];
  const cx = 0.812, cu = -0.020;
  const dx = 0.868, du = -0.497;
  const px = 0.497, pu = 0.868;
  const a = 0.044, b = 0.024;
  const M = 16;
  for (let i = 0; i <= M; i++) {
    const ph = (i / M) * TAU;
    const rr = cx + Math.cos(ph) * a * dx + Math.sin(ph) * b * px;
    const uu = cu + Math.cos(ph) * a * du + Math.sin(ph) * b * pu;
    pts.push(new THREE.Vector2(rr, uu));
  }
  const D = 0.040;
  const arcs = [
    [96 * Math.PI / 180 + D + Math.PI / 2, (170 * Math.PI / 180) - 2 * D, 44],
    [266 * Math.PI / 180 + D + Math.PI / 2, (190 * Math.PI / 180) - 2 * D, 48],
  ];
  const fn = (c, x, y, z) => {
    const r = Math.hypot(x, y);
    const lam = 0.5 + 0.5 * Math.sin(r * 120.0 + 2.0 * Math.sin(Math.atan2(y, x) * 3.0));
    c.multiplyScalar(0.93 + 0.09 * lam + 0.05 * fbm(x * 2.2 + 1.0, y * 2.2 - 0.5, z * 2.2 + 1.7));
    c.multiplyScalar(1 - 0.10 * sstep(0.81, 0.76, r));
  };
  for (const [phiStart, phiLen, segs] of arcs) {
    const geo = new THREE.LatheGeometry(pts, segs, phiStart, phiLen);
    geo.rotateX(Math.PI / 2);
    paint(geo, COL.cutBand, { varAmp: 0.05, varFreq: 3.2, noOcc: true, fn });
    const m = new THREE.Mesh(geo, clayMat('tissue'));
    m.castShadow = true; m.receiveShadow = true; m.name = 'cut-band';
    parent.add(m);
  }
  const NOTCH_ANG = [96 * Math.PI / 180, 266 * Math.PI / 180];
  for (const th of NOTCH_ANG) {
    for (const sd of [-1, 1]) {
      const ang = th + sd * (D + 0.004);
      const box = new THREE.BoxGeometry(0.098, 0.012, 0.088, 2, 1, 2);
      paint(box, '#f1aea4', {
        varAmp: 0.04, noOcc: true,
        fn: (c, x, y, z) => { c.multiplyScalar(0.96 + 0.08 * fbm(x * 6.0 + 1.0, y * 6.0, z * 30.0)); },
      });
      const bm = new THREE.Mesh(box, clayMat('tissue'));
      bm.position.set(Math.cos(ang) * 0.812, Math.sin(ang) * 0.812, -0.020);
      bm.rotation.z = ang;
      bm.castShadow = true; bm.receiveShadow = true; bm.name = 'notch-face';
      parent.add(bm);
    }
  }
  return null;
}

export default {
  id: 'breast',
  name: '乳腺',
  en: 'BREAST',
  detail: '半球剖面：皮肤环与切缘 · 乳晕软丘（蒙氏结节）+ 乳头 · 11 个浆果串腺叶（每叶 21 颗小浆果，逐颗可辨）· 每叶淡紫包膜轮廓 · 11 条微弯输乳管汇向中央 · 花椰菜状连续脂肪床',
  anchors: [
    { id: 'nipple', name: '乳头', p: [-0.016, 0.005, 0.06] },
    { id: 'areola', name: '乳晕', p: [0.083, 0.06, 0.03] },
    { id: 'gland-lobe', name: '腺叶（浆果簇）', p: [0.014, 0.568, -0.045] },
    { id: 'lobe-lower', name: '腺叶（下方）', p: [0.134, -0.546, 0.109] },
    { id: 'lactiferous-duct', name: '输乳管', p: [-0.094, 0.182, -0.09] },
    { id: 'fat-bed', name: '脂肪床', p: [0.615, 0.354, 0.111] },
    { id: 'skin-cut', name: '皮肤切缘', p: [0.657, 0.668, 0.144] },
  ],
  build() {
    const g = new THREE.Group();
    const dish = new THREE.Group();
    dish.rotation.order = 'YXZ';
    dish.rotation.y = -0.30;
    dish.rotation.x = -0.10;
    g.add(dish);

    // ---- 皮肤圆环（双缺口） ----
    sdfMesh(dish, ringSdf, [-1.05, -1.05, -0.11], [1.05, 1.05, 0.13], 0.030, COL.skin, {
      varAmp: 0.045, varFreq: 3.0, occAmt: [0.30, 0.20], occDepth: [0.05, 0.14], name: 'skin-ring',
      fn: (c, x, y, z) => {
        c.lerp(new THREE.Color(COL.skinLight), 0.50 * sstep(0.02, 0.09, z));
        let sm = 1e9;
        for (const [s, cc] of NOTCH) sm = Math.min(sm, Math.abs(x * s - y * cc));
        c.lerp(new THREE.Color(COL.notch), 0.65 * (1 - sstep(0.016, 0.06, sm)));
        c.multiplyScalar(1 - 0.06 * sstep(0.72, 0.98, Math.hypot(x, y)));
      },
    });

    // ---- 后背穹隆 ----
    sdfMesh(dish, domeSdf, [-1.03, -1.03, -1.08], [1.03, 1.03, 0.05], 0.050, COL.skin, {
      varAmp: 0.05, varFreq: 3.0, occAmt: [0.26, 0.18], occDepth: [0.06, 0.16], name: 'breast-dome',
      fn: (c, x, y, z) => {
        const t = clamp01((z + 0.9) / 1.0);
        c.lerp(new THREE.Color(COL.skinDome), 0.5 * t);
      },
    });

    // ---- 粉色斜坡切缘带（车削环） ----
    addCutBand(dish);

    // ---- 脂肪床（连续环形床 + 花椰菜起伏） ----
    sdfMesh(dish, fatSdf, [-0.82, -0.82, -0.16], [0.82, 0.82, 0.02], 0.031, COL.fat0, {
      kind: 'fat', varAmp: 0.05, varFreq: 3.2, occAmt: [0.40, 0.26], occDepth: [0.04, 0.12], name: 'fat-bed',
      fn: (c, x, y, z) => {
        const r = Math.hypot(x, y);
        const b1 = fbm(x * 5.2 + 1.3, y * 5.2 - 0.7, 3.1);
        const b2 = fbm(x * 10.5 + 4.0, y * 10.5 + 2.0, 0.7);
        const hi = sstep(-0.085, -0.035, z);
        c.lerp(new THREE.Color(COL.fatLight), 0.65 * hi * clamp01(b1 + 0.25));
        c.lerp(new THREE.Color(COL.fatDeep), 0.55 * clamp01((0.46 - b1) * 1.8));
        c.multiplyScalar(0.84 + 0.22 * b1 + 0.16 * (b2 - 0.5));
        // 外缘（近皮肤缘）与内缘（乳晕周围）略深
        c.multiplyScalar(1 - 0.10 * sstep(0.72, 0.80, r) - 0.08 * (1 - sstep(0.13, 0.22, r)));
      },
    });

    // ---- 11 个腺叶：淡紫包膜衣 + 珊瑚泪滴基座 + 浆果球簇 + 输乳管 ----
    const N = 11;
    const BASE_ANG = 90 * Math.PI / 180;
    const _cLobLight = new THREE.Color(COL.lobuleLight), _cLobDeep = new THREE.Color(COL.lobuleDeep);
    for (let i = 0; i < N; i++) {
      const th = BASE_ANG + (i / N) * TAU + (rnd(i * 7 + 11) - 0.5) * 0.045;
      const cs = Math.cos(th), sn = Math.sin(th);
      const sc = 1.04 + 0.10 * rnd(i * 5 + 3);
      const r0 = 0.278 + (rnd(i * 5 + 9) - 0.5) * 0.022;
      const seed = i * 1.37 + 0.5;

      // 包膜衣（光滑泪滴轮廓，外扩于基座）
      const halfR = (0.190 * sc + 0.022), halfT = (0.142 * sc + 0.016);
      const ax = Math.abs(cs) * halfR + Math.abs(sn) * halfT;
      const ay = Math.abs(sn) * halfR + Math.abs(cs) * halfT;
      const cx = cs * (r0 + 0.178 * sc), cy = sn * (r0 + 0.178 * sc);
      sdfMesh(dish, lobeEnvSdf(cs, sn, r0, sc), [cx - ax, cy - ay, -0.10], [cx + ax, cy + ay, -0.022], 0.022, COL.purple, {
        varAmp: 0.05, varFreq: 3.4, occAmt: [0.34, 0.22], occDepth: [0.03, 0.08], name: `lobe-envelope-${i}`,
        fn: (c, x, y, z) => {
          c.lerp(new THREE.Color(COL.purpleLight), 0.45 * sstep(-0.05, -0.032, z));
        },
      });

      // 基座（珊瑚色泪滴体，填住浆果间隙）
      sdfMesh(dish, lobeBaseSdf(cs, sn, r0, sc), [cx - ax, cy - ay, -0.088], [cx + ax, cy + ay, 0.006], 0.027, COL.lobule, {
        varAmp: 0.05, varFreq: 3.4, occAmt: [0.42, 0.26], occDepth: [0.025, 0.07], name: `lobule-base-${i}`,
        fn: (c, x, y, z) => {
          const r = Math.hypot(x, y);
          c.lerp(_cLobLight, 0.50 * sstep(0.43, 0.66, r));
          c.lerp(_cLobDeep, 0.40 * (1 - sstep(0.33, 0.42, r)));
        },
      });

      // 浆果球簇：每颗为独立圆球，浅埋入基座表面 → 颗颗可辨、圆润
      for (const b of lobeBerries(seed)) {
        const [bs, bt, bz, br] = b;
        const rr = r0 + bs * sc;
        const wx = cs * rr - sn * (bt * sc), wy = sn * rr + cs * (bt * sc);
        const gg = new THREE.SphereGeometry(br * sc, 9, 6);
        const tone = rnd(seed * 3 + bs * 91 + bt * 57);
        paint(gg, COL.lobule, {
          varAmp: 0.04, varFreq: 3.6,
          fn: (c, x, y, z, vi) => {
            c.lerp(_cLobLight, 0.42 * clamp01((z / br + 0.4) / 1.2));
            c.lerp(_cLobDeep, 0.30 * clamp01(-z / br + 0.25));
            c.multiplyScalar(0.95 + 0.10 * tone);
          },
        });
        const bm = new THREE.Mesh(gg, clayMat('tissue'));
        bm.position.set(wx, wy, bz);
        bm.castShadow = true; bm.receiveShadow = true;
        bm.name = `berry-${i}`;
        dish.add(bm);
      }

      // 输乳管：自乳晕缘 r 0.10 微弯行至腺叶内尖 r 0.33（末段略膨大）
      const ductPts = [];
      const drad = [0.100, 0.145, 0.190, 0.235, 0.280, 0.320, 0.345];
      for (let k = 0; k < drad.length; k++) {
        const rr = drad[k];
        const u = (rr - 0.10) / 0.245;
        const lat = 0.022 * Math.sin(Math.PI * u * 1.45) * (i % 2 ? 1 : -1);
        ductPts.push([cs * rr - sn * lat, sn * rr + cs * lat, -0.048 + 0.008 * Math.sin(rr * 26 + i * 1.3)]);
      }
      addSweep(dish, {
        pts: ductPts, radii: [0.018, 0.016, 0.0155, 0.016, 0.018, 0.022, 0.025], color: COL.duct, kind: 'tissue',
        radial: 12, segT: 22, varAmp: 0.04, name: `lactiferous-duct-${i}`,
        fn: (c, x, y) => {
          const r = Math.hypot(x, y);
          c.lerp(new THREE.Color(COL.ductOut), 0.5 * sstep(0.26, 0.34, r));
        },
      });
    }

    // ---- 乳晕软丘 ----
    sdfMesh(dish, areolaSdf, [-0.13, -0.13, -0.10], [0.13, 0.13, 0.005], 0.013, COL.areola, {
      varAmp: 0.04, varFreq: 3.4, occAmt: [0.30, 0.22], occDepth: [0.03, 0.09], name: 'areola',
      fn: (c, x, y, z) => {
        const r = Math.hypot(x, y);
        c.lerp(new THREE.Color(COL.areolaLight), 0.55 * (1 - sstep(0.0, 0.105, r)) * sstep(-0.02, 0.0, z));
        c.multiplyScalar(0.95 + 0.08 * fbm(x * 14.0 + 1.0, y * 14.0 - 2.0, 0.5));
      },
    });

    // ---- 蒙氏结节（乳晕表面 9 颗小丘） ----
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * TAU + 0.35;
      const rr = 0.086 + 0.006 * Math.sin(k * 2.1);
      const zz = -0.018 + 0.004 * Math.cos(a * 2);
      addBlob(dish, 0.0115, [Math.cos(a) * rr, Math.sin(a) * rr, zz], COL.areolaLight, 'tissue', {
        seg: 10, segH: 7, sx: 1.05, sy: 1.0, sz: 0.72, varAmp: 0.04, light: new THREE.Color(COL.nippleTip),
      });
    }

    // ---- 乳头（中央小圆顶，顶端微凹） ----
    const nippleGeo = new THREE.SphereGeometry(0.054, 28, 20);
    {
      const pos = nippleGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const rr = Math.hypot(x, y);
        // 顶端微凹 + 根部略收
        const dimple = Math.exp(-(rr * rr) / (0.016 * 0.016)) * sstep(0.02, 0.045, z);
        pos.setZ(i, z - 0.007 * dimple);
      }
      nippleGeo.computeVertexNormals();
    }
    paint(nippleGeo, COL.nipple, {
      varAmp: 0.04,
      fn: (c, x, y, z) => {
        c.lerp(new THREE.Color(COL.nippleTip), 0.5 * clamp01(z / 0.05));
        if (z < 0) c.multiplyScalar(1 - 0.12 * clamp01(-z / 0.05));
      },
    });
    const nipple = new THREE.Mesh(nippleGeo, clayMat('tissue'));
    nipple.position.set(0, 0, 0.008);
    nipple.scale.set(1, 1, 0.86);
    nipple.castShadow = true; nipple.receiveShadow = true;
    nipple.name = 'nipple';
    dish.add(nipple);

    return g;
  },
};