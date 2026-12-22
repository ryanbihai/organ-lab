// 03 耳 · 听觉器官展开图：耳廓（耳轮 / 对耳轮 / 耳甲腔 / 耳屏 / 耳垂）+ 外耳道 + 斜置鼓膜
// + 听小骨链（锤骨 / 砧骨 / 镫骨与足板）+ 前庭 + 三个半规管 + 耳蜗螺旋 + 听神经断端 + 咽鼓管
import * as THREE from 'three';
import {
  addSweep, addSphere, addTorus, TAU, sstep,
} from '../lib/organKit.js';

const COL = {
  skin: '#f2a58e', skinLight: '#f4b39c', skinMid: '#ec9480', concha: '#dd8470', tragus: '#f0a08c',
  membrane: '#f8cdb8', membraneRim: '#eaa38d',
  ossicle: '#f6e2bd', ossicleHi: '#fbf0d6',
  vestibule: '#f3d3a0', canal: '#f1c88b', cochlea: '#f4cf96', core: '#e9bb7c',
  nerve: '#f7e2a6', tube: '#ef9b88',
};
const CAP_NERVE = { rim: '#fdf3d8', lumen: '#c9a45f' };
const CAP_TUBE = { rim: '#fbe4d6', lumen: '#8c3a32' };

// 平滑扫掠管轻微手捏起伏
const softBump = (t, a) => 1 + 0.020 * Math.sin(2 * a + 5 * t + 0.3) + 0.014 * Math.sin(3 * a - 8 * t);
const fineBump = (t, a) => 1 + 0.014 * Math.sin(2 * a + 4 * t) + 0.010 * Math.sin(3 * a - 7 * t);

// 环形半规管控制点：在指定平面内生成一圈（首尾略微搭接，圆管两端不出头）
function loopPts(center, plane, R, n = 14, arc = TAU * 0.94, yScale = 1) {
  const [cx, cy, cz] = center;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const ang = -Math.PI * 0.55 + (arc * i) / n;
    const c = Math.cos(ang) * R, s = Math.sin(ang) * R;
    if (plane === 'xy') pts.push([cx + c, cy + s, cz]);
    else if (plane === 'zy') pts.push([cx, cy + c, cz + s * yScale]);
    else pts.push([cx + c, cy, cz + s * yScale]);
  }
  return pts;
}

const _cMembraneRim = new THREE.Color(COL.membraneRim);
const _cOssHi = new THREE.Color(COL.ossicleHi);
const _cConcha = new THREE.Color(COL.concha);

export default {
  id: 'ear',
  name: '耳',
  en: 'EAR',
  detail: '听觉器官展开图：耳廓（耳轮 / 对耳轮 / 耳甲腔 / 耳屏 / 耳垂）· 外耳道 · 斜置鼓膜 · 听小骨链（锤骨 / 砧骨 / 镫骨）· 前庭与三个半规管 · 耳蜗螺旋 · 听神经与咽鼓管断端',
  anchors: [
    { id: 'auricle', name: '耳廓', p: [-1.10, 0.05, 0.06] },
    { id: 'external-canal', name: '外耳道', p: [-0.32, -0.06, 0.07] },
    { id: 'tympanic-membrane', name: '鼓膜', p: [0.085, -0.05, 0.15] },
    { id: 'ossicles', name: '听小骨', p: [0.24, 0.16, 0.07] },
    { id: 'cochlea', name: '耳蜗', p: [0.70, -0.22, 0.16] },
    { id: 'semicircular-canals', name: '半规管', p: [0.55, 0.43, 0.05] },
    { id: 'vestibular-nerve', name: '听神经', p: [1.00, 0.22, 0.02] },
    { id: 'eustachian-tube', name: '咽鼓管', p: [-0.02, -0.62, 0.09] },
  ],
  build() {
    const g = new THREE.Group();

    // ================= 外耳：耳廓 =================
    // 耳轮（外缘 C 形卷曲）
    addSweep(g, {
      pts: [[-0.66, 0.62, 0.02], [-0.96, 0.52, 0.0], [-1.12, 0.22, 0.0], [-1.06, -0.18, 0.0], [-0.88, -0.48, 0.02], [-0.66, -0.68, 0.04]],
      radii: [0.078, 0.098, 0.104, 0.100, 0.092, 0.096],
      color: COL.skin, kind: 'tissue', radial: 18, segT: 64, bump: softBump, varAmp: 0.05, name: 'helix',
      fn: (c, x, y) => {
        c.lerp(new THREE.Color(COL.skinLight), 0.40 * sstep(0.1, 0.55, y) + 0.25 * sstep(-0.45, -0.68, y));
      },
    });
    // 对耳轮（内 C 形隆起）
    addSweep(g, {
      pts: [[-0.70, 0.44, 0.07], [-0.90, 0.30, 0.08], [-0.96, 0.02, 0.09], [-0.88, -0.26, 0.08], [-0.72, -0.42, 0.06]],
      radii: [0.052, 0.060, 0.066, 0.062, 0.052],
      color: COL.skinMid, kind: 'tissue', radial: 16, segT: 44, bump: softBump, varAmp: 0.05, name: 'antihelix',
    });
    // 耳轮 / 对耳轮末端圆头（避免扫掠管断口外露）
    addSphere(g, 0.082, [-0.66, 0.62, 0.02], COL.skin, 'tissue', { seg: 18, segH: 12, varAmp: 0.05 }).name = 'helix-end-top';
    addSphere(g, 0.054, [-0.70, 0.44, 0.07], COL.skinMid, 'tissue', { seg: 16, segH: 10, varAmp: 0.05 }).name = 'antihelix-end-top';
    addSphere(g, 0.054, [-0.72, -0.42, 0.06], COL.skinMid, 'tissue', { seg: 16, segH: 10, varAmp: 0.05 }).name = 'antihelix-end-bottom';
    // 耳廓底板（把耳轮 / 对耳轮 / 耳甲腔 / 耳垂连成一整片耳廓）
    addSphere(g, 1.0, [-0.84, -0.02, -0.014], COL.skinMid, 'tissue', {
      seg: 32, segH: 20, scale: [0.285, 0.52, 0.078], rot: [0, 0, -0.10], varAmp: 0.04,
    }).name = 'pinna-plate';
    // 耳甲腔（中央深凹碗）
    addSphere(g, 0.19, [-0.80, -0.04, 0.02], COL.concha, 'tissue', {
      seg: 26, segH: 18, scale: [0.72, 1.05, 0.50], varAmp: 0.04,
    }).name = 'concha';
    // 耳屏（耳甲腔前方小突起）
    addSphere(g, 0.075, [-0.56, -0.10, 0.10], COL.tragus, 'tissue', {
      seg: 20, segH: 14, scale: [0.82, 1.10, 0.72], rot: [0, 0, 0.2], varAmp: 0.04,
    }).name = 'tragus';
    // 耳垂（下方圆润垂叶）
    addSphere(g, 0.135, [-0.66, -0.72, 0.04], COL.skinLight, 'tissue', {
      seg: 24, segH: 16, scale: [1.0, 1.15, 0.70], varAmp: 0.05,
    }).name = 'lobule';
    // 耳甲腔内的深色阴影
    addSphere(g, 0.105, [-0.80, -0.04, 0.075], COL.concha, 'tissue', {
      seg: 20, segH: 14, scale: [0.78, 1.05, 0.36], varAmp: 0.03,
    }).name = 'concha-shadow';

    // ================= 外耳道 =================
    addSweep(g, {
      pts: [[-0.66, -0.04, 0.0], [-0.44, -0.06, -0.03], [-0.20, -0.08, -0.04], [0.02, -0.08, -0.03]],
      radii: [0.105, 0.115, 0.106, 0.098],
      color: COL.skin, kind: 'tissue', radial: 20, segT: 40, bump: softBump, varAmp: 0.045, name: 'external-canal',
      fn: (c, x) => {
        // 外口略亮，向鼓膜端逐渐压深（管腔纵深感）
        c.lerp(new THREE.Color(COL.concha), 0.55 * sstep(-0.30, 0.04, x));
      },
    });

    // ================= 鼓膜（斜置薄盘） =================
    const memb = addSphere(g, 0.135, [0.085, -0.06, 0.0], COL.membrane, 'tissue', {
      seg: 30, segH: 20, scale: [0.24, 1.15, 0.95], rot: [0, 0.12, -0.08], varAmp: 0.03,
    });
    memb.name = 'tympanic-membrane';
    // 鼓膜周缘纤维环
    addTorus(g, 0.128, 0.020, [0.078, -0.06, 0.0], COL.membraneRim, 'tissue', {
      rot: [0, Math.PI / 2 + 0.12, -0.08], scale: [1.0, 1.0, 0.95], varAmp: 0.04,
    }).name = 'tympanic-ring';

    // ================= 鼓室（中耳腔，承托听小骨并连接鼓膜与咽鼓管） =================
    addSphere(g, 0.165, [0.24, -0.06, -0.075], '#f6cdb6', 'tissue', {
      seg: 26, segH: 18, scale: [1.0, 1.25, 0.55], varAmp: 0.04,
    }).name = 'tympanic-cavity';

    // ================= 听小骨链 =================
    // 锤骨：柄（附着鼓膜）+ 头
    addSweep(g, {
      pts: [[0.10, -0.10, 0.0], [0.15, -0.02, 0.0], [0.19, 0.07, 0.01], [0.22, 0.13, 0.01]],
      radii: [0.030, 0.034, 0.040, 0.046], color: COL.ossicle, kind: 'bone', radial: 12, segT: 20, bump: fineBump, varAmp: 0.04, name: 'malleus-handle',
    });
    addSphere(g, 0.070, [0.23, 0.165, 0.01], COL.ossicle, 'bone', {
      seg: 20, segH: 14, scale: [1.0, 1.05, 0.86], varAmp: 0.04,
    }).name = 'malleus-head';
    // 砧骨：体 + 短脚 + 长脚
    addSphere(g, 0.062, [0.30, 0.17, 0.0], COL.ossicleHi, 'bone', {
      seg: 20, segH: 14, scale: [1.05, 1.0, 0.86], varAmp: 0.04,
    }).name = 'incus-body';
    addSweep(g, {
      pts: [[0.33, 0.19, -0.01], [0.37, 0.21, -0.03], [0.40, 0.22, -0.05]],
      radii: [0.030, 0.024, 0.019], color: COL.ossicle, kind: 'bone', radial: 10, segT: 14, varAmp: 0.04, name: 'incus-short',
    });
    addSweep(g, {
      pts: [[0.31, 0.14, 0.0], [0.315, 0.06, 0.0], [0.305, -0.02, 0.0], [0.295, -0.06, 0.0]],
      radii: [0.030, 0.026, 0.022, 0.020], color: COL.ossicle, kind: 'bone', radial: 10, segT: 20, varAmp: 0.04, name: 'incus-long',
    });
    // 镫骨：头 + 前 / 后脚 + 足板
    addSphere(g, 0.034, [0.30, -0.085, 0.0], COL.ossicle, 'bone', { seg: 16, segH: 12, varAmp: 0.04 }).name = 'stapes-head';
    addSweep(g, {
      pts: [[0.30, -0.09, 0.0], [0.35, -0.10, 0.022], [0.40, -0.095, 0.028]],
      radii: [0.017, 0.014, 0.013], color: COL.ossicle, kind: 'bone', radial: 8, segT: 12, varAmp: 0.04, name: 'stapes-crus-ant',
    });
    addSweep(g, {
      pts: [[0.30, -0.09, 0.0], [0.35, -0.115, -0.022], [0.40, -0.125, -0.028]],
      radii: [0.017, 0.014, 0.013], color: COL.ossicle, kind: 'bone', radial: 8, segT: 12, varAmp: 0.04, name: 'stapes-crus-post',
    });
    addSphere(g, 0.075, [0.415, -0.11, 0.0], COL.ossicleHi, 'bone', {
      seg: 20, segH: 14, scale: [0.18, 1.02, 0.82], varAmp: 0.03,
    }).name = 'stapes-footplate';

    // ================= 内耳：前庭 + 半规管 + 耳蜗 =================
    addSphere(g, 0.120, [0.52, 0.06, 0.0], COL.vestibule, 'bone', {
      seg: 24, segH: 16, scale: [1.0, 1.12, 0.88], varAmp: 0.04,
    }).name = 'vestibule';
    // 三个半规管：前（XY 面）/ 后（ZY 面）/ 外（XZ 面）
    const canals = [
      { name: 'canal-anterior', plane: 'xy', center: [0.56, 0.27, 0.0], R: 0.165, ys: 1.0 },
      { name: 'canal-posterior', plane: 'zy', center: [0.53, 0.24, 0.03], R: 0.138, ys: 0.55 },
      { name: 'canal-lateral', plane: 'xz', center: [0.56, 0.20, 0.0], R: 0.138, ys: 0.62 },
    ];
    for (const c of canals) {
      addSweep(g, {
        pts: loopPts(c.center, c.plane, c.R, 16, TAU * 0.96, c.ys),
        radii: new Array(17).fill(0.034), color: COL.canal, kind: 'bone', radial: 12, segT: 44,
        bump: fineBump, varAmp: 0.04, name: c.name,
      });
    }
    // 耳蜗：2.25 圈对数螺旋扫掠（外圈宽、向蜗顶渐细）
    {
      const cx = 0.66, cy = -0.20, R0 = 0.25, turns = 2.25, n = 72;
      const pts = [], radii = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const ang = 0.6 + t * turns * TAU;
        const r = R0 * (1 - 0.80 * t);
        pts.push([cx + Math.cos(ang) * r, cy + Math.sin(ang) * r, 0.035 * Math.sin(t * 5.2)]);
        radii.push(0.092 * (1 - 0.55 * t) + 0.028);
      }
      addSweep(g, {
        pts, radii, color: COL.cochlea, kind: 'bone', radial: 14, segT: 150, bump: fineBump, varAmp: 0.04, name: 'cochlea',
        fn: (c, x, y) => {
          c.lerp(new THREE.Color('#fbe2b0'), 0.30 * sstep(-0.40, -0.05, y));
          c.multiplyScalar(0.94 + 0.10 * sstep(0.18, 0.55, Math.hypot(x - cx, y - cy)));
        },
      });
      addSphere(g, 0.055, [cx, cy, 0.015], COL.core, 'bone', { seg: 18, segH: 12, varAmp: 0.04 }).name = 'cochlea-core';
    }

    // ================= 听神经（前庭蜗神经断端） =================
    addSweep(g, {
      pts: [[0.72, -0.05, 0.0], [0.86, 0.08, -0.01], [1.00, 0.22, -0.02], [1.12, 0.34, -0.03]],
      radii: [0.070, 0.066, 0.060, 0.055], color: COL.nerve, kind: 'tissue', radial: 16, segT: 28,
      bump: fineBump, cutEnd: true, capOpts: CAP_NERVE, varAmp: 0.045, name: 'vestibular-nerve',
    });

    // ================= 咽鼓管（鼓室前下壁 → 鼻咽方向断端） =================
    addSweep(g, {
      pts: [[0.20, -0.28, 0.0], [0.12, -0.44, 0.02], [0.0, -0.60, 0.04], [-0.14, -0.76, 0.05]],
      radii: [0.076, 0.070, 0.062, 0.055], color: COL.tube, kind: 'tissue', radial: 16, segT: 30,
      bump: fineBump, cutEnd: true, capOpts: CAP_TUBE, varAmp: 0.05, name: 'eustachian-tube',
      fn: (c, x, y) => { c.lerp(new THREE.Color('#f6b3a0'), 0.35 * sstep(-0.28, -0.70, y)); },
    });

    return g;
  },
};