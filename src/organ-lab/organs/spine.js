// 24 脊柱 · 4 节活动椎骨节段：椎体（终板略扩、腰部微收）+ 椎弓根 / 椎板 + 棘突 + 横突 + 关节突
// + 3 枚椎间盘（中间一枚前壁圆形开窗露出金黄色髓核）+ 椎管内脊髓（上下断端）+ 3 对神经根
import * as THREE from 'three';
import {
  smin, smax, sdSphere, sdEllipsoid, sdRoundCone, fbm, sdfMesh, addSweep, addSphere, sstep,
} from '../lib/organKit.js';

const COL = {
  bone: '#f2e8d3', boneHi: '#f8f1e2', boneMeta: '#ecd9b8', epi: '#eccfa2',
  disc: '#9ad4c9', discLight: '#c2e9e1', discDeep: '#7dbfb6',
  nucleus: '#f6cf7e', nucleusHi: '#fbdf9b',
  cord: '#f8e8cc', nerve: '#f2c272', nerveHi: '#f8d99c',
};
const CAP_CORD = { rim: '#fdf3e0', lumen: '#d9b98a' };
const CAP_NERVE = { rim: '#fbeecb', lumen: '#c79a52' };

// ---------- 节段参数 ----------
const YC = [-0.78, -0.26, 0.26, 0.78];   // 椎体中心 y
const YD = [-0.52, 0.0, 0.52];           // 椎间盘中心 y
// 生理曲度：中段略向前凸（z 越大越靠前）
const zcAt = (y) => 0.06 + 0.05 * Math.cos(y * 1.6);

// ---------- 椎骨 SDF：4 节椎体 + 后方附件 ----------
function spineBoneSdf(x, y, z) {
  const ax = Math.abs(x);
  let d = 1e9;
  // 只计算邻近的节段（按 y 粗筛）
  for (let i = 0; i < 4; i++) {
    const yc = YC[i];
    if (Math.abs(y - yc) > 0.52) continue;
    const zc = zcAt(yc);
    // 椎体：短圆柱 + 上下终板略外扩（形成终板唇）
    let v = sdRoundCone(x, y, z, 0, yc - 0.085, zc, 0, yc + 0.085, zc, 0.300, 0.300);
    v = smin(v, sdEllipsoid(x, y, z, 0, yc - 0.125, zc, 0.345, 0.068, 0.300), 0.045);
    v = smin(v, sdEllipsoid(x, y, z, 0, yc + 0.125, zc, 0.345, 0.068, 0.300), 0.045);
    // 椎体侧面轻度内收（束腰感）
    v = smax(v, -sdEllipsoid(ax, y, z, 0.46, yc, zc, 0.10, 0.085, 0.22), 0.06);
    // 椎体前面轻微生理凹陷
    v = smax(v, -sdEllipsoid(x, y, z, 0, yc, zc + 0.32, 0.18, 0.12, 0.05), 0.07);
    // 椎弓根（双侧，向后延伸）
    let arch = sdRoundCone(ax, y, z, 0.20, yc, zc - 0.19, 0.235, yc, zc - 0.40, 0.082, 0.072);
    // 椎板：向后内汇合
    arch = smin(arch, sdRoundCone(ax, y, z, 0.235, yc, zc - 0.40, 0.02, yc - 0.035, zc - 0.50, 0.072, 0.064), 0.05);
    // 横突：向外后方伸出
    arch = smin(arch, sdRoundCone(ax, y, z, 0.24, yc + 0.01, zc - 0.30, 0.52, yc + 0.03, zc - 0.38, 0.078, 0.048), 0.06);
    // 上 / 下关节突
    arch = smin(arch, sdSphere(ax, y, z, 0.155, yc + 0.135, zc - 0.43, 0.074), 0.045);
    arch = smin(arch, sdSphere(ax, y, z, 0.155, yc - 0.135, zc - 0.43, 0.068), 0.045);
    // 棘突：由椎板汇合处向后下方伸出，末端圆钝
    const sp = sdRoundCone(x, y, z, 0, yc - 0.035, zc - 0.50, 0, yc - 0.145, zc - 0.72, 0.076, 0.048);
    // 合并该节段
    v = smin(v, arch, 0.07);
    v = smin(v, sp, 0.055);
    d = Math.min(d, v);
  }
  // 骨质细纹（低价三角噪声）
  d += 0.004 * (Math.sin(x * 5.1 + 0.6 + Math.sin(y * 2.2)) * Math.sin(y * 2.4 - 0.4 + z * 4.0))
     + 0.0025 * (Math.sin(x * 10.5 + 1.9 + y * 1.2) * Math.sin(z * 10.8 - y * 1.5 + 0.7));
  return d;
}

// ---------- 椎间盘 SDF：3 枚椭圆盘；中间一枚前壁圆形开窗 ----------
function discSdf(x, y, z) {
  let d = 1e9;
  for (let i = 0; i < 3; i++) {
    const yd = YD[i];
    if (Math.abs(y - yd) > 0.18) continue;
    const zd = zcAt(yd);
    let disc = sdEllipsoid(x, y, z, 0, yd, zd, 0.352, 0.082, 0.315);
    // 周边纤维环轻微环纹
    disc += 0.005 * Math.sin(Math.atan2(z - zd, x) * 2 + 0.6);
    if (yd === 0) {
      // 前壁圆形开窗（展示髓核）
      disc = smax(disc, -sdSphere(x, y, z, 0.0, yd, zd + 0.262, 0.150), 0.030);
    }
    d = smin(d, disc, 0.025);
  }
  return d;
}

const _cHi = new THREE.Color(COL.boneHi);
const _cMeta = new THREE.Color(COL.boneMeta);
const _cEpi = new THREE.Color(COL.epi);

function boneFn(c, x, y, z) {
  // 终板（靠近椎体上下缘）暖象牙色
  let wEpi = 0;
  for (const yc of YC) {
    const w = sstep(-0.155, -0.115, Math.abs(y - yc)) * (1 - sstep(0.165, 0.19, Math.abs(y - yc)));
    wEpi = Math.max(wEpi, w);
  }
  c.lerp(_cEpi, 0.55 * wEpi);
  // 前面受光提亮
  c.lerp(_cHi, 0.30 * sstep(-0.15, 0.15, z));
  // 后方附件略深（干骨质）
  c.lerp(_cMeta, 0.26 * sstep(-0.20, -0.45, z));
  // 细斑驳
  const m = 0.5 + 0.25 * Math.sin(x * 4.4 + 1.1 + Math.sin(y * 2.3)) + 0.18 * Math.sin(z * 5.0 + y * 1.6 + 0.5);
  c.multiplyScalar(0.95 + 0.10 * m);
}

const _cDiscHi = new THREE.Color(COL.discLight);
const _cDiscDeep = new THREE.Color(COL.discDeep);
function discFn(c, x, y, z) {
  // 贴近上下终板处略亮
  let w = 0;
  for (const yd of YD) w = Math.max(w, 1 - sstep(0.02, 0.075, Math.abs(y - yd)));
  c.lerp(_cDiscHi, 0.35 * w);
  // 外侧缘略深
  c.lerp(_cDiscDeep, 0.35 * sstep(0.26, 0.34, Math.hypot(x, z - zcAt(y))));
  c.multiplyScalar(0.95 + 0.10 * fbm(x * 3.4 + 0.5, y * 3.4 + 1.2, z * 3.4 - 0.6));
}

const _cNucHi = new THREE.Color(COL.nucleusHi);
const _cNerveHi = new THREE.Color(COL.nerveHi);

export default {
  id: 'spine',
  name: '脊柱',
  en: 'SPINE',
  detail: '4 节活动椎骨节段：椎体（终板外扩、前面微凹）+ 椎弓根 / 椎板 + 棘突 + 横突 + 关节突 · 3 枚椎间盘（中间一枚前壁开窗露出髓核）· 椎管内脊髓 · 3 对神经根 · 断端带管壁环与管腔',
  anchors: [
    { id: 'vertebral-body', name: '椎体', p: [0.0, 0.26, 0.42] },
    { id: 'intervertebral-disc', name: '椎间盘', p: [0.22, 0.0, 0.40] },
    { id: 'annulus-fibrosus', name: '纤维环', p: [-0.21, 0.0, 0.39] },
    { id: 'nucleus-pulposus', name: '髓核', p: [0.0, 0.0, 0.42] },
    { id: 'spinal-cord', name: '脊髓', p: [0.0, 1.02, -0.24], n: [0, 0.6, 0.8] },
    { id: 'nerve-root', name: '神经根', p: [0.66, -0.60, -0.02] },
    { id: 'spinous-process', name: '棘突', p: [0.0, 0.65, -0.66], n: [0, 0, -1] },
    { id: 'transverse-process', name: '横突', p: [0.52, 0.29, -0.28], n: [0.7, 0, -0.5] },
  ],
  build() {
    const g = new THREE.Group();

    // ---- 椎骨（椎体 + 附件） ----
    sdfMesh(g, spineBoneSdf, [-0.66, -1.06, -0.72], [0.66, 1.06, 0.50], 0.024, COL.bone, {
      kind: 'bone', varAmp: 0.035, varFreq: 2.6, occAmt: [0.32, 0.22], occDepth: [0.10, 0.28], name: 'vertebrae', fn: boneFn,
    });

    // ---- 椎间盘（3 枚，中间一枚带髓核开窗） ----
    sdfMesh(g, discSdf, [-0.40, -0.64, -0.28], [0.40, 0.64, 0.46], 0.016, COL.disc, {
      kind: 'membrane', varAmp: 0.04, varFreq: 3.2, occAmt: [0.30, 0.18], occDepth: [0.05, 0.14], name: 'discs', fn: discFn,
    });

    // ---- 髓核（中间椎间盘开窗内，金黄色圆顶） ----
    const nuc = addSphere(g, 0.120, [0.0, 0.0, zcAt(0) + 0.225], COL.nucleus, 'tissue', {
      seg: 26, segH: 18, scale: [1.0, 0.86, 0.80], varAmp: 0.04,
    });
    nuc.name = 'nucleus-pulposus';

    // ---- 脊髓（椎管内纵行，上下断端） ----
    const cordPts = [];
    for (let i = 0; i <= 10; i++) {
      const y = -1.10 + (2.20 * i) / 10;
      cordPts.push([0, y, zcAt(y) - 0.335]);
    }
    addSweep(g, {
      pts: cordPts, radii: cordPts.map(() => 0.100), color: COL.cord, kind: 'tissue', radial: 18, segT: 64,
      cutStart: true, cutEnd: true, capOpts: CAP_CORD, varAmp: 0.04, name: 'spinal-cord',
      fn: (c, x, y) => {
        c.lerp(new THREE.Color('#fff5e2'), 0.30 * sstep(-1.1, 1.0, y));
        c.multiplyScalar(0.95 + 0.08 * fbm(x * 4.0, y * 4.0 + 1.0, 0.6));
      },
    });

    // ---- 神经根（3 对，自椎间孔向外下方穿出，外端切口） ----
    for (const yd of YD) {
      for (const side of [1, -1]) {
        const zc = zcAt(yd);
        addSweep(g, {
          pts: [
            [side * 0.09, yd, zc - 0.335],
            [side * 0.27, yd - 0.01, zc - 0.31],
            [side * 0.44, yd - 0.05, zc - 0.23],
            [side * 0.62, yd - 0.09, zc - 0.14],
            [side * 0.72, yd - 0.12, zc - 0.08],
          ],
          radii: [0.044, 0.043, 0.040, 0.034, 0.029],
          color: COL.nerve, kind: 'tissue', radial: 12, segT: 30,
          cutEnd: true, capOpts: CAP_NERVE, varAmp: 0.045, name: `nerve-root-${yd < 0 ? 'l' : yd > 0 ? 'u' : 'm'}-${side > 0 ? 'L' : 'R'}`,
          fn: (c, x, y) => { c.lerp(_cNerveHi, 0.35 * sstep(-0.6, 0.1, y) + 0.2 * sstep(0.3, 0.7, Math.abs(x))); },
        });
      }
    }

    return g;
  },
};