// 17 淋巴结 · 豆形剖面浮雕：被膜（外侧）→ 皮质（浅层）→ 髓质（深层）+ 6 枚珊瑚色淋巴滤泡 + 放射状小梁
// + 右侧淋巴门（输出淋巴管）+ 凸侧 4 条输入淋巴管（断端带管壁环与管腔）
import * as THREE from 'three';
import {
  smin, smax, sdEllipsoid, sdRoundCone, fbm, sdfMesh, addSweep, addSphere, sstep,
} from '../lib/organKit.js';

const COL = {
  capsule: '#efc4b0', capsuleHi: '#f9dccd', capsuleDeep: '#e2b09a',
  cortex: '#f8dcc6', cortexHi: '#fdeae0', cortexDeep: '#f0c9b4',
  medulla: '#fdecd9', medullaHi: '#fff6ea', medullaDeep: '#f4d9bf',
  follicle: '#f29e88', follicleHi: '#f9c7b6',
  trabecula: '#f5cdb8',
  vessel: '#8fd3b6', vesselHi: '#b5e6d2', vesselDeep: '#6fb99c',
  rim: '#dff3e8', lumen: '#4f8f78',
};

// ---------- 被膜（含右侧淋巴门凹湾） ----------
function capsuleSdf(x, y, z) {
  let d = sdEllipsoid(x, y, z, 0, 0, 0, 0.62, 0.46, 0.34);
  d = smax(d, -sdEllipsoid(x, y, z, 0.66, 0, 0.02, 0.26, 0.24, 0.34), 0.08);
  return d;
}
// ---------- 皮质 ----------
function cortexSdf(x, y, z) {
  let d = sdEllipsoid(x, y, z, 0, 0, 0, 0.52, 0.37, 0.28);
  d = smax(d, -sdEllipsoid(x, y, z, 0.60, 0, 0.02, 0.22, 0.22, 0.30), 0.08);
  return d;
}
// ---------- 髓质（延伸至淋巴门的髓索汇合部） ----------
function medullaSdf(x, y, z) {
  let d = sdEllipsoid(x, y, z, -0.06, 0, 0, 0.34, 0.24, 0.18);
  d = smin(d, sdRoundCone(x, y, z, -0.05, 0, 0, 0.44, 0, 0, 0.16, 0.12), 0.06);
  return d;
}

const _cCapHi = new THREE.Color(COL.capsuleHi);
const _cCapDeep = new THREE.Color(COL.capsuleDeep);
const _cCorHi = new THREE.Color(COL.cortexHi);
const _cCorDeep = new THREE.Color(COL.cortexDeep);
const _cMedHi = new THREE.Color(COL.medullaHi);
const _cMedDeep = new THREE.Color(COL.medullaDeep);

function capsuleFn(c, x, y, z) {
  c.lerp(_cCapHi, 0.50 * sstep(0.0, -0.08, z));
  c.lerp(_cCapDeep, 0.40 * sstep(0.0, 0.10, z) + 0.25 * sstep(0.0, 0.30, Math.abs(y) - 0.30));
  c.multiplyScalar(0.95 + 0.09 * fbm(x * 3.8 + 0.4, y * 3.8 - 0.7, z * 3.8 + 1.1));
}
function cortexFn(c, x, y, z) {
  c.lerp(_cCorHi, 0.55 * sstep(0.012, 0.02, z));
  c.lerp(_cCorDeep, 0.45 * sstep(0.02, -0.05, z));
  c.multiplyScalar(0.96 + 0.08 * fbm(x * 4.4 + 1.0, y * 4.4 + 0.4, z * 4.4 - 0.9));
}
function medullaFn(c, x, y, z) {
  c.lerp(_cMedHi, 0.55 * sstep(0.02, 0.03, z) * (1 - 0.5 * sstep(0.0, 0.35, x)));
  c.lerp(_cMedDeep, 0.35 * sstep(0.028, -0.04, z) + 0.20 * sstep(0.05, 0.20, Math.hypot(x + 0.06, y)));
  c.multiplyScalar(0.96 + 0.08 * fbm(x * 4.8 - 0.3, y * 4.8 + 0.9, z * 4.8 + 0.5));
}

const vesBump = (t, a) => 1 + 0.030 * Math.sin(2 * a + 6 * t + 0.4) + 0.020 * Math.sin(3 * a - 9 * t) + 0.012 * Math.sin(20 * t + 0.6);

export default {
  id: 'lymph',
  name: '淋巴结',
  en: 'LYMPH NODE',
  detail: '豆形淋巴结剖面：被膜 → 皮质 → 髓质三层同心阶梯切面 · 6 枚珊瑚色淋巴滤泡 · 放射状小梁 · 右侧淋巴门与输出淋巴管 · 凸侧 4 条输入淋巴管（断端带管壁环与管腔）',
  anchors: [
    { id: 'capsule', name: '被膜', p: [-0.44, 0.33, 0.03] },
    { id: 'cortex', name: '皮质', p: [-0.34, 0.10, 0.06] },
    { id: 'medulla', name: '髓质', p: [-0.06, 0.02, 0.10] },
    { id: 'lymphoid-follicle', name: '淋巴滤泡', p: [-0.39, 0.27, 0.09] },
    { id: 'hilum', name: '淋巴门', p: [0.50, 0.16, 0.04] },
    { id: 'afferent-vessel', name: '输入淋巴管', p: [-0.74, 0.38, 0.06] },
    { id: 'efferent-vessel', name: '输出淋巴管', p: [0.92, 0.16, 0.08] },
  ],
  build() {
    const g = new THREE.Group();

    // ---- 被膜（切面 z ≤ 0） ----
    sdfMesh(g, (x, y, z) => smax(capsuleSdf(x, y, z), z - 0.0, 0.014), [-0.66, -0.50, -0.36], [0.66, 0.50, 0.07], 0.018, COL.capsule, {
      kind: 'membrane', varAmp: 0.04, varFreq: 3.0, occAmt: [0.30, 0.20], occDepth: [0.06, 0.18], name: 'capsule', fn: capsuleFn,
    });

    // ---- 皮质（切面 z ≤ 0.014） ----
    sdfMesh(g, (x, y, z) => smax(cortexSdf(x, y, z), z - 0.014, 0.010), [-0.56, -0.40, -0.30], [0.56, 0.40, 0.06], 0.016, COL.cortex, {
      kind: 'parenchyma', varAmp: 0.04, varFreq: 3.2, occAmt: [0.28, 0.18], occDepth: [0.05, 0.15], name: 'cortex', fn: cortexFn,
    });

    // ---- 髓质（切面 z ≤ 0.028） ----
    sdfMesh(g, (x, y, z) => smax(medullaSdf(x, y, z), z - 0.028, 0.008), [-0.44, -0.28, -0.24], [0.58, 0.28, 0.06], 0.014, COL.medulla, {
      kind: 'parenchyma', varAmp: 0.04, varFreq: 3.2, occAmt: [0.26, 0.16], occDepth: [0.04, 0.12], name: 'medulla', fn: medullaFn,
    });

    // ---- 淋巴滤泡 ×6（浅层皮质球形滤泡，凸出于皮质切面） ----
    const cx = -0.04, cy = 0.0, rx = 0.38, ry = 0.27;
    for (const deg of [35, 80, 125, 235, 280, 325]) {
      const a = (deg * Math.PI) / 180;
      const fx = cx + Math.cos(a) * rx, fy = cy + Math.sin(a) * ry;
      addSphere(g, 0.062, [fx, fy, 0.032], COL.follicle, 'tissue', {
        seg: 20, segH: 14, scale: [1.0, 1.0, 0.58], varAmp: 0.045,
      }).name = `follicle-${deg}`;
      // 滤泡中心（生发中心）浅色小帽
      const ctr = addSphere(g, 0.030, [fx, fy, 0.068], COL.follicleHi, 'tissue', {
        seg: 16, segH: 10, scale: [1.0, 1.0, 0.45], varAmp: 0.03,
      });
      ctr.name = `follicle-center-${deg}`;
    }

    // ---- 放射状小梁 ×3（自被膜内缘伸入皮质） ----
    for (const deg of [160, 200, 250]) {
      const a = (deg * Math.PI) / 180;
      const p0 = [Math.cos(a) * 0.50, Math.sin(a) * 0.36, 0.016];
      const p1 = [Math.cos(a) * 0.37, Math.sin(a) * 0.26, 0.018];
      addSweep(g, {
        pts: [p0, [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2 + 0.01, 0.018], p1],
        radii: [0.022, 0.020, 0.016], color: COL.trabecula, kind: 'tissue', radial: 8, segT: 12, varAmp: 0.04,
        name: `trabecula-${deg}`,
      });
    }

    // ---- 输入淋巴管 ×4（凸侧，外端切口） ----
    const afferents = [
      { name: 'afferent-top', pts: [[-0.14, 0.78, 0.02], [-0.13, 0.62, 0.03], [-0.10, 0.44, 0.03]] },
      { name: 'afferent-upper-left', pts: [[-0.86, 0.44, 0.02], [-0.70, 0.33, 0.03], [-0.46, 0.22, 0.03]] },
      { name: 'afferent-lower-left', pts: [[-0.88, -0.34, 0.02], [-0.70, -0.27, 0.03], [-0.46, -0.18, 0.03]] },
      { name: 'afferent-bottom', pts: [[-0.10, -0.80, 0.02], [-0.11, -0.62, 0.03], [-0.12, -0.42, 0.03]] },
    ];
    for (const a of afferents) {
      addSweep(g, {
        pts: a.pts, radii: [0.055, 0.064, 0.076], color: COL.vessel, kind: 'tissue', radial: 14, segT: 24, bump: vesBump,
        cutStart: true, capOpts: { rim: COL.rim, lumen: COL.lumen }, varAmp: 0.045, name: a.name,
        fn: (c, x, y, z) => { c.lerp(new THREE.Color(COL.vesselHi), 0.28 * sstep(0.0, 0.10, z)); },
      });
    }

    // ---- 输出淋巴管（自淋巴门向右伸出，末端切口） ----
    addSweep(g, {
      pts: [[0.40, 0.0, 0.02], [0.66, 0.06, 0.04], [0.90, 0.14, 0.04], [1.14, 0.22, 0.04]],
      radii: [0.085, 0.078, 0.070, 0.062], color: COL.vessel, kind: 'tissue', radial: 16, segT: 32, bump: vesBump,
      cutEnd: true, capOpts: { rim: COL.rim, lumen: COL.lumen }, varAmp: 0.045, name: 'efferent-vessel',
      fn: (c, x, y, z) => { c.lerp(new THREE.Color(COL.vesselHi), 0.28 * sstep(0.0, 0.10, z)); },
    });

    return g;
  },
};