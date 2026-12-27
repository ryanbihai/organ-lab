// 25 膝关节 · 前面观：股骨远端双髁（髁间窝、髌面沟）+ 胫骨平台与骨干（胫骨粗隆）+ 腓骨头与骨干
// + 关节软骨（双髁软骨帽 + 胫骨平台软骨层）+ 内外侧 C 形半月板 + 前后交叉韧带 + 髌骨与股四头肌腱断端
import * as THREE from 'three';
import {
  smin, smax, sdSphere, sdEllipsoid, sdRoundCone, fbm, sdfMesh, addSweep, addSphere, sstep,
} from '../lib/organKit.js';
import { enhanceOrganicMat } from '../lib/organMaterial.js';

const COL = {
  bone: '#f2e8d3', boneHi: '#f8f1e2', epi: '#eccfa2', fibula: '#f4ebd8', fibulaHi: '#fbf5e8',
  cartilage: '#e8f5ee', cartilageHi: '#f9fffb', cartilageDeep: '#cfe6dd',
  meniscus: '#9ad4c9', meniscusHi: '#c6ece4', meniscusDeep: '#7bbdb4',
  ligament: '#f3d79c', ligamentHi: '#fbe7bd',
  tendon: '#f6ead2', tendonHi: '#fdf6e6', rim: '#fdf6e6', lumen: '#d9c39a',
};

// ---------- 股骨远端 ----------
const condL = (x, y, z) => sdEllipsoid(x, y, z, -0.27, 0.06, 0.02, 0.24, 0.30, 0.28);
const condR = (x, y, z) => sdEllipsoid(x, y, z, 0.27, 0.06, 0.02, 0.24, 0.29, 0.28);
function femurDistalSdf(x, y, z) {
  let d = sdRoundCone(x, y, z, 0, 1.14, -0.02, 0, 0.42, -0.02, 0.195, 0.235); // 骨干断端
  d = smin(d, sdEllipsoid(x, y, z, 0, 0.34, -0.02, 0.34, 0.16, 0.24), 0.10);   // 干骺端裙边
  d = smin(d, smin(condL(x, y, z), condR(x, y, z), 0.06), 0.12);               // 内外侧髁
  d = smax(d, -sdEllipsoid(x, y, z, 0, -0.10, 0.0, 0.095, 0.22, 0.22), 0.07); // 髁间窝
  d = smax(d, -sdEllipsoid(x, y, z, 0, 0.24, 0.30, 0.075, 0.24, 0.055), 0.08); // 髌面沟
  d += 0.004 * (Math.sin(x * 5.2 + 0.5 + Math.sin(y * 2.1)) * Math.sin(y * 2.2 - 0.4 + z * 4.0));
  return d;
}

// ---------- 胫骨 + 腓骨 ----------
function tibiaFibulaSdf(x, y, z) {
  let d = sdEllipsoid(x, y, z, 0, -0.52, -0.02, 0.43, 0.13, 0.31);             // 胫骨平台
  d = smin(d, sdRoundCone(x, y, z, 0, -0.56, -0.02, 0, -1.18, -0.03, 0.27, 0.20), 0.10); // 胫骨干
  d = smin(d, sdEllipsoid(x, y, z, 0, -0.76, 0.19, 0.10, 0.13, 0.075), 0.08);  // 胫骨粗隆
  let f = sdSphere(x, y, z, 0.44, -0.64, -0.04, 0.105);                        // 腓骨头
  f = smin(f, sdRoundCone(x, y, z, 0.44, -0.69, -0.05, 0.47, -1.18, -0.05, 0.075, 0.058), 0.05); // 腓骨干
  d = smin(d, f, 0.045);
  d += 0.004 * (Math.sin(x * 5.0 + 0.7 + Math.sin(y * 2.0)) * Math.sin(y * 2.1 - 0.3 + z * 3.9));
  return d;
}

// ---------- 关节软骨（双髁帽 + 胫骨平台层） ----------
function cartilageSdf(x, y, z) {
  let d = sdEllipsoid(x, y, z, -0.27, -0.12, 0.04, 0.215, 0.110, 0.250);
  d = smin(d, sdEllipsoid(x, y, z, 0.27, -0.12, 0.04, 0.215, 0.105, 0.250), 0.05);
  d = smin(d, sdEllipsoid(x, y, z, 0, -0.412, -0.02, 0.400, 0.048, 0.290), 0.04);
  return d;
}

// ---------- 半月板 C 形弧点（XZ 平面） ----------
function meniscusPts(cx, cz, R, a0, a1, n = 12) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const ang = a0 + ((a1 - a0) * i) / n;
    pts.push([cx + Math.cos(ang) * R, -0.392, cz + Math.sin(ang) * R * 0.90]);
  }
  return pts;
}

const _cHi = new THREE.Color(COL.boneHi);
const _cEpi = new THREE.Color(COL.epi);
const _cFib = new THREE.Color(COL.fibula);
const _cFibHi = new THREE.Color(COL.fibulaHi);
const _cCartHi = new THREE.Color(COL.cartilageHi);
const _cCartDeep = new THREE.Color(COL.cartilageDeep);
const _cMenHi = new THREE.Color(COL.meniscusHi);
const _cMenDeep = new THREE.Color(COL.meniscusDeep);
const _cLigHi = new THREE.Color(COL.ligamentHi);

function boneFn(c, x, y, z) {
  // 关节面附近（骨骺）暖象牙色
  const wEpi = sstep(0.30, 0.12, y) * sstep(-0.20, -0.02, y);
  c.lerp(_cEpi, 0.62 * wEpi);
  c.lerp(_cHi, 0.28 * sstep(-0.10, 0.25, z));
  if (x > 0.34 && y < -0.50) c.lerp(_cFib, 0.85 * sstep(0.36, 0.42, x));
  if (x > 0.40 && y < -0.75) c.lerp(_cFibHi, 0.30 * sstep(-0.10, 0.05, z));
  const m = 0.5 + 0.25 * Math.sin(x * 4.6 + 1.2 + Math.sin(y * 2.4)) + 0.16 * Math.sin(z * 5.0 + y * 1.7 + 0.6);
  c.multiplyScalar(0.955 + 0.09 * m);
}

const _cTibEpi = new THREE.Color(COL.epi);
function tibiaFn(c, x, y, z) {
  c.lerp(_cTibEpi, 0.62 * sstep(-0.42, -0.50, y));
  c.lerp(_cHi, 0.26 * sstep(-0.10, 0.25, z));
  if (x > 0.34) c.lerp(_cFib, 0.88 * sstep(0.35, 0.41, x));
  const m = 0.5 + 0.25 * Math.sin(x * 4.6 + 1.2 + Math.sin(y * 2.4)) + 0.16 * Math.sin(z * 5.0 + y * 1.7 + 0.6);
  c.multiplyScalar(0.955 + 0.09 * m);
}

function cartFn(c, x, y, z) {
  c.lerp(_cCartHi, 0.48 * sstep(-0.05, 0.20, z));
  c.lerp(_cCartDeep, 0.40 * sstep(0.0, -0.30, y) * sstep(-0.34, -0.44, y) + 0.30 * sstep(0.0, -0.22, z));
  c.multiplyScalar(0.97 + 0.05 * fbm(x * 4.2, y * 4.2 + 0.6, z * 4.2 - 0.4));
}

function menBump(t, a) { return 1 + 0.06 * Math.sin(t * 26 + a * 2) + 0.03 * Math.sin(a * 3 + t * 14); }
function ligBump(t, a) { return 1 + 0.05 * Math.sin(a * 4 + t * 10) + 0.02 * Math.sin(a * 7 - t * 16); }

export default {
  id: 'joint',
  name: '膝关节',
  en: 'KNEE JOINT',
  detail: '膝关节前面观：股骨远端内外侧髁（髁间窝、髌面沟）· 胫骨平台与胫骨粗隆 · 腓骨头与骨干 · 珠光关节软骨（双髁软骨帽 + 胫骨平台层）· 内外侧 C 形半月板 · 前后交叉韧带 · 髌骨与股四头肌腱断端',
  anchors: [
    { id: 'femur', name: '股骨', p: [0.0, 0.80, 0.22] },
    { id: 'femoral-condyle', name: '股骨髁', p: [-0.30, 0.02, 0.30] },
    { id: 'tibia', name: '胫骨', p: [0.0, -0.80, 0.22] },
    { id: 'fibula', name: '腓骨', p: [0.47, -0.82, 0.02], n: [0.2, 0, 0.98] },
    { id: 'patella', name: '髌骨', p: [0.0, 0.26, 0.39] },
    { id: 'meniscus', name: '半月板', p: [-0.42, -0.40, 0.22] },
    { id: 'acl', name: '前交叉韧带', p: [0.05, -0.33, 0.13] },
    { id: 'cartilage', name: '关节软骨', p: [0.28, -0.14, 0.28] },
  ],
  build() {
    const g = new THREE.Group();

    // ---- 股骨远端 ----
    sdfMesh(g, femurDistalSdf, [-0.56, -0.24, -0.32], [0.56, 1.22, 0.34], 0.022, COL.bone, {
      kind: 'bone', varAmp: 0.035, varFreq: 2.6, occAmt: [0.34, 0.22], occDepth: [0.10, 0.28], name: 'femur-distal', fn: boneFn,
    });

    // ---- 胫骨 + 腓骨 ----
    sdfMesh(g, tibiaFibulaSdf, [-0.50, -1.24, -0.32], [0.56, -0.32, 0.30], 0.022, COL.bone, {
      kind: 'bone', varAmp: 0.035, varFreq: 2.6, occAmt: [0.34, 0.22], occDepth: [0.10, 0.28], name: 'tibia-fibula', fn: tibiaFn,
    });

    // ---- 关节软骨（珠光） ----
    sdfMesh(g, cartilageSdf, [-0.52, -0.52, -0.30], [0.52, -0.02, 0.32], 0.016, COL.cartilage, {
      kind: 'sclera', varAmp: 0.025, varFreq: 3.0, occAmt: [0.22, 0.14], occDepth: [0.05, 0.14], name: 'articular-cartilage', fn: cartFn,
    });

    // ---- 内外侧半月板（C 形扫掠，开口朝中线） ----
    addSweep(g, {
      pts: meniscusPts(-0.27, 0.03, 0.205, Math.PI / 3, Math.PI * 5 / 3),
      radii: [0.045, 0.060, 0.070, 0.072, 0.072, 0.072, 0.072, 0.070, 0.066, 0.058, 0.048, 0.042, 0.040],
      color: COL.meniscus, kind: 'tissue', radial: 14, segT: 60, bump: menBump, varAmp: 0.05, name: 'meniscus-medial',
      fn: (c, x, y, z) => {
        c.lerp(_cMenHi, 0.42 * sstep(-0.10, 0.15, z));
        c.lerp(_cMenDeep, 0.30 * sstep(-0.30, -0.45, x));
      },
    });
    addSweep(g, {
      pts: meniscusPts(0.27, 0.03, 0.205, -Math.PI * 2 / 3, Math.PI * 2 / 3),
      radii: [0.042, 0.048, 0.058, 0.066, 0.070, 0.072, 0.072, 0.072, 0.072, 0.070, 0.060, 0.048, 0.042],
      color: COL.meniscus, kind: 'tissue', radial: 14, segT: 60, bump: menBump, varAmp: 0.05, name: 'meniscus-lateral',
      fn: (c, x, y, z) => {
        c.lerp(_cMenHi, 0.42 * sstep(-0.10, 0.15, z));
        c.lerp(_cMenDeep, 0.30 * sstep(0.30, 0.45, x));
      },
    });

    // ---- 交叉韧带（髁间窝内交叉） ----
    addSweep(g, {
      pts: [[0.10, -0.08, 0.04], [0.02, -0.26, 0.10], [-0.10, -0.42, 0.04]],
      radii: [0.062, 0.068, 0.075], color: COL.ligament, kind: 'tissue', radial: 14, segT: 26, bump: ligBump, varAmp: 0.05, name: 'acl',
      fn: (c, x, y, z) => { c.lerp(_cLigHi, 0.35 * sstep(-0.10, 0.12, z)); },
    });
    addSweep(g, {
      pts: [[-0.10, -0.06, -0.06], [-0.02, -0.24, -0.02], [0.12, -0.42, -0.04]],
      radii: [0.066, 0.072, 0.080], color: COL.ligament, kind: 'tissue', radial: 14, segT: 26, bump: ligBump, varAmp: 0.05, name: 'pcl',
      fn: (c) => { c.multiplyScalar(0.93); },
    });

    // ---- 髌骨（股骨髌面前方偏上的籽骨） ----
    addSphere(g, 0.155, [0.0, 0.26, 0.30], COL.bone, 'bone', {
      seg: 26, segH: 18, scale: [1.0, 1.30, 0.48], varAmp: 0.035,
    }).name = 'patella';

    // ---- 股四头肌腱断端 ----
    addSweep(g, {
      pts: [[0.0, 0.40, 0.285], [0.0, 0.58, 0.255], [0.0, 0.78, 0.22]],
      radii: [0.072, 0.086, 0.088], color: COL.tendon, kind: 'tissue', radial: 16, segT: 24, bump: ligBump,
      cutEnd: true, capOpts: { rim: COL.rim, lumen: COL.lumen }, varAmp: 0.045, name: 'quadriceps-tendon',
      fn: (c, x, y) => { c.lerp(new THREE.Color(COL.tendonHi), 0.35 * sstep(0.42, 0.76, y)); },
    });

    return g;
  },
  // P1 生理叠加层：高尿酸/痛风（内外侧半月板间隙析出半透明尿酸钠针状结晶簇）
  initStateRig(group) {
    const rig = new THREE.Group();
    rig.name = 'gout-crystals';
    rig.visible = false;
    const count = 30;
    const geo = new THREE.ConeGeometry(0.020, 0.21, 6);
    geo.translate(0, 0.10, 0);
    const mat = new THREE.MeshPhysicalMaterial({
      color: '#fae4a8', roughness: 0.26, clearcoat: 0.68, clearcoatRoughness: 0.20,
      transparent: true, opacity: 0.92,
    });
    enhanceOrganicMat(mat, 'gloss');
    const crystals = new THREE.InstancedMesh(geo, mat, count);
    crystals.name = 'urate-needles';
    const specs = [];
    const centers = [[-0.31, -0.35, 0.25], [0.29, -0.35, 0.25], [-0.02, -0.36, 0.27]];
    const h = (n) => { const s = Math.sin(n * 91.7 + 13.3) * 43758.5453; return s - Math.floor(s); };
    for (let i = 0; i < count; i++) {
      const c = centers[i % centers.length];
      const f1 = h(i + 2.1), f2 = h(i * 3.1 + 7.4), f3 = h(i * 5.7 + 19.2);
      specs.push({
        x: c[0] + (f1 - 0.5) * 0.12,
        y: c[1] + (f2 - 0.5) * 0.06,
        z: c[2] + (f3 - 0.5) * 0.04,
        rx: 0.35 + (f2 - 0.5) * 1.1,
        ry: (f1 - 0.5) * 1.4,
        rz: ((i % 5) - 2) * 0.55,
        len: 0.60 + 0.72 * f3,
      });
    }
    rig.add(crystals);
    group.add(rig);
    const dummy = new THREE.Object3D();
    group.userData.stateRig = { rig, crystals, specs, dummy };
  },
  updateState(group, time, load = 0) {
    const sr = group.userData && group.userData.stateRig;
    if (!sr) return;
    const { rig, crystals, specs, dummy } = sr;
    if (load < 0.05) { rig.visible = false; return; }
    rig.visible = true;
    const active = Math.round(specs.length * load);
    for (let i = 0; i < specs.length; i++) {
      const sp = specs[i];
      if (i >= active) dummy.scale.set(0, 0, 0);
      else {
        const s = sp.len * (0.45 + 0.65 * load);
        dummy.position.set(sp.x, sp.y, sp.z);
        dummy.rotation.set(sp.rx, sp.ry, sp.rz);
        dummy.scale.set(0.85, s, 0.85);
      }
      dummy.updateMatrix();
      crystals.setMatrixAt(i, dummy.matrix);
    }
    crystals.instanceMatrix.needsUpdate = true;
  },
};