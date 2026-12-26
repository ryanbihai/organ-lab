// 有机形态建模工具：SDF 行进四面体（Marching Tetrahedra）+ 曲线扫掠管 + 表面投影
import * as THREE from 'three';
import { sdfGrad } from './heartSdf.js';

/**
 * SDF → 三角网格：Marching Tetrahedra（无需查表，天然共享顶点）
 * - 顶点位置：网格棱与等值面线性插值
 * - 顶点法线：SDF 梯度（比面法线平滑得多）
 * - 三角形绕序：按梯度自动校正为朝外
 */
export function marchTetrahedra(sdf, min, max, step) {
  const nx = Math.ceil((max[0] - min[0]) / step) + 1;
  const ny = Math.ceil((max[1] - min[1]) / step) + 1;
  const nz = Math.ceil((max[2] - min[2]) / step) + 1;
  const nxy = nx * ny;
  const xs = new Float32Array(nx), ys = new Float32Array(ny), zs = new Float32Array(nz);
  for (let i = 0; i < nx; i++) xs[i] = min[0] + i * step;
  for (let j = 0; j < ny; j++) ys[j] = min[1] + j * step;
  for (let k = 0; k < nz; k++) zs[k] = min[2] + k * step;

  const vals = new Float32Array(nx * ny * nz);
  let p = 0;
  for (let k = 0; k < nz; k++) {
    const z = zs[k];
    for (let j = 0; j < ny; j++) {
      const y = ys[j];
      for (let i = 0; i < nx; i++) vals[p++] = sdf(xs[i], y, z);
    }
  }

  const positions = [];
  const normals = [];
  const indices = [];
  const cache = new Map();

  // 注意：四面体剖分里既有网格棱，也有面对角线与体对角线（0–7），
  // 所以顶点必须按任意两个网格角点做线性插值，缓存键用 (lo, hi) 角点对。
  const totalPts = nx * ny * nz;
  function vertexOnEdge(a, b) {
    const lo = a < b ? a : b, hi = a < b ? b : a;
    const key = lo * totalPts + hi;
    let vi = cache.get(key);
    if (vi !== undefined) return vi;
    const va = vals[a], vb = vals[b];
    const t = va / (va - vb); // 从 a 出发的插值参数
    const ai = a % nx, aj = ((a / nx) | 0) % ny, ak = (a / nxy) | 0;
    const bi = b % nx, bj = ((b / nx) | 0) % ny, bk = (b / nxy) | 0;
    const x = xs[ai] + (xs[bi] - xs[ai]) * t;
    const y = ys[aj] + (ys[bj] - ys[aj]) * t;
    const z = zs[ak] + (zs[bk] - zs[ak]) * t;
    const g = sdfGrad(sdf, x, y, z, Math.max(step * 0.3, 0.028));
    vi = positions.length / 3;
    positions.push(x, y, z);
    normals.push(g[0], g[1], g[2]);
    cache.set(key, vi);
    return vi;
  }

  const TETS = [
    [0, 1, 3, 7], [0, 1, 5, 7], [0, 2, 3, 7],
    [0, 2, 6, 7], [0, 4, 5, 7], [0, 4, 6, 7],
  ];
  const corners = new Int32Array(8);
  const cvals = new Float32Array(8);
  const ins = [0, 0, 0, 0], outs = [0, 0, 0, 0];

  function tri(i0, i1, i2) {
    // 按顶点法线校正朝向
    const ax = positions[i0 * 3], ay = positions[i0 * 3 + 1], az = positions[i0 * 3 + 2];
    const bx = positions[i1 * 3], by = positions[i1 * 3 + 1], bz = positions[i1 * 3 + 2];
    const cx = positions[i2 * 3], cy = positions[i2 * 3 + 1], cz = positions[i2 * 3 + 2];
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    const nx0 = normals[i0 * 3] + normals[i1 * 3] + normals[i2 * 3];
    const ny0 = normals[i0 * 3 + 1] + normals[i1 * 3 + 1] + normals[i2 * 3 + 1];
    const nz0 = normals[i0 * 3 + 2] + normals[i1 * 3 + 2] + normals[i2 * 3 + 2];
    if (fx * nx0 + fy * ny0 + fz * nz0 >= 0) indices.push(i0, i1, i2);
    else indices.push(i0, i2, i1);
  }

  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const c0 = i + nx * j + nxy * k;
        corners[0] = c0; corners[1] = c0 + 1;
        corners[2] = c0 + nx; corners[3] = c0 + nx + 1;
        corners[4] = c0 + nxy; corners[5] = c0 + nxy + 1;
        corners[6] = c0 + nxy + nx; corners[7] = c0 + nxy + nx + 1;
        let neg = 0, pos = 0;
        for (let c = 0; c < 8; c++) {
          const v = vals[corners[c]];
          cvals[c] = v;
          if (v < 0) neg++; else pos++;
        }
        if (neg === 0 || pos === 0) continue;

        for (let t = 0; t < 6; t++) {
          const tet = TETS[t];
          let ni = 0, no = 0;
          for (let m = 0; m < 4; m++) {
            const c = tet[m];
            if (cvals[c] < 0) ins[ni++] = c; else outs[no++] = c;
          }
          if (ni === 0 || ni === 4) continue;
          if (ni === 1) {
            const v0 = vertexOnEdge(corners[ins[0]], corners[outs[0]]);
            const v1 = vertexOnEdge(corners[ins[0]], corners[outs[1]]);
            const v2 = vertexOnEdge(corners[ins[0]], corners[outs[2]]);
            tri(v0, v1, v2);
          } else if (ni === 3) {
            const v0 = vertexOnEdge(corners[ins[0]], corners[outs[0]]);
            const v1 = vertexOnEdge(corners[ins[1]], corners[outs[0]]);
            const v2 = vertexOnEdge(corners[ins[2]], corners[outs[0]]);
            tri(v0, v1, v2);
          } else {
            // 2 进 2 出：四边形 AC-AD-BD-BC
            const ac = vertexOnEdge(corners[ins[0]], corners[outs[0]]);
            const ad = vertexOnEdge(corners[ins[0]], corners[outs[1]]);
            const bd = vertexOnEdge(corners[ins[1]], corners[outs[1]]);
            const bc = vertexOnEdge(corners[ins[1]], corners[outs[0]]);
            tri(ac, ad, bd);
            tri(ac, bd, bc);
          }
        }
      }
    }
  }

  const nV = positions.length / 3;
  const posArr = new Float32Array(positions);
  const norArr = new Float32Array(normals);
  const uvArr = new Float32Array(nV * 2);
  for (let i = 0; i < nV; i++) {
    uvArr[i * 2] = posArr[i * 3] * 0.85;
    uvArr[i * 2 + 1] = posArr[i * 3 + 1] * 0.85 + posArr[i * 3 + 2] * 0.22;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(norArr, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  geo.setIndex(nV > 65535 ? new THREE.BufferAttribute(new Uint32Array(indices), 1) : new THREE.BufferAttribute(new Uint16Array(indices), 1));
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return geo;
}

/** 牛顿投影：把表面附近的点吸附到 SDF 等值面，再沿法线推出 push */
export function projectPoint(fn, p, push = 0, iters = 9) {
  let x = p[0], y = p[1], z = p[2];
  for (let i = 0; i < iters; i++) {
    const d = fn(x, y, z);
    if (Math.abs(d) < 1e-4) break;
    const g = sdfGrad(fn, x, y, z, 0.006);
    const s = Math.max(-0.35, Math.min(0.35, d));
    x -= g[0] * s; y -= g[1] * s; z -= g[2] * s;
  }
  if (push) {
    const g = sdfGrad(fn, x, y, z, 0.006);
    x += g[0] * push; y += g[1] * push; z += g[2] * push;
  }
  return [x, y, z];
}

function catmull1(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

export function sampleRadii(r, t) {
  if (r.length === 1) return r[0];
  const n = r.length - 1;
  const u = Math.max(0, Math.min(0.99999, t)) * n;
  const i = Math.floor(u), f = u - i;
  const v = catmull1(r[Math.max(0, i - 1)], r[i], r[Math.min(n, i + 1)], r[Math.min(n, i + 2)], f);
  return Math.max(0.002, v);
}

/**
 * 曲线扫掠管（支持变半径、表面起伏、SDF 逐环贴附、SDF 法线对齐扁带截面 aspect、首尾平滑潜入/渐细）
 * @returns {{geometry, start, end, length}}
 */
export function sweepTube(controlPts, radii, opts = {}) {
  const pts = controlPts.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const len = curve.getLength();
  const segT = opts.segT ?? Math.max(18, Math.min(150, Math.round(len * 17)));
  const radial = opts.radial ?? 12;
  const frames = curve.computeFrenetFrames(segT, false);
  const bump = opts.bump || null;
  const aspect = Math.max(0.25, opts.aspect ?? 1.0); // >1 表示沿贴面横向更宽、法线方向更扁（韧带/脂肪带）
  const sdf = opts.sdf || null;
  const projectDense = !!(sdf && opts.projectDense);
  const alignSdf = !!(sdf && (opts.alignSdf || aspect !== 1.0));
  const pushBase = opts.push ?? 0;
  const buryStart = opts.buryStart ?? 0;
  const buryEnd = opts.buryEnd ?? 0;
  const taperStart = opts.taperStart ?? 0; // 0..0.45 起端渐细区间
  const taperEnd = opts.taperEnd ?? 0;     // 0..0.45 末端渐细区间

  // 逐环采样中心点（若启用 projectDense，每环直接投影至 SDF 曲面并平滑叠加首尾潜入，彻底杜绝弦跨/悬空）
  const centers = new Array(segT + 1);
  const sNorms = alignSdf ? new Array(segT + 1) : null;
  for (let i = 0; i <= segT; i++) {
    const t = i / segT;
    const p = curve.getPointAt(t);
    let x = p.x, y = p.y, z = p.z;
    if (projectDense) {
      let dive = 0;
      if (buryStart > 0 && t < 0.22) { const u = 1 - t / 0.22; dive += buryStart * u * u; }
      if (buryEnd > 0 && t > 0.72) { const u = (t - 0.72) / 0.28; dive += buryEnd * u * u; }
      const proj = projectPoint(sdf, [x, y, z], pushBase - dive, 9);
      x = proj[0]; y = proj[1]; z = proj[2];
    }
    centers[i] = new THREE.Vector3(x, y, z);
    if (alignSdf) {
      const g = sdfGrad(sdf, x, y, z, 0.01);
      sNorms[i] = new THREE.Vector3(g[0], g[1], g[2]).normalize();
    }
  }

  const positions = new Float32Array((segT + 1) * radial * 3);
  const normals = new Float32Array((segT + 1) * radial * 3);
  const uvs = new Float32Array((segT + 1) * radial * 2);
  const indices = [];

  const T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3();
  const invAspect = 1.0 / aspect;
  let ptr = 0, uptr = 0;
  for (let i = 0; i <= segT; i++) {
    const t = i / segT;
    const c = centers[i];
    if (alignSdf) {
      // 由局部中心线切向与宿主 SDF 法线构造稳定无翻转的贴面标架（N 朝外、B 沿贴面横展）
      if (i === 0) T.subVectors(centers[1], centers[0]);
      else if (i === segT) T.subVectors(centers[segT], centers[segT - 1]);
      else T.subVectors(centers[i + 1], centers[i - 1]);
      if (T.lengthSq() < 1e-10) T.copy(frames.tangents[i]); else T.normalize();
      B.crossVectors(T, sNorms[i]);
      if (B.lengthSq() < 1e-8) B.copy(frames.binormals[i]); else B.normalize();
      N.crossVectors(B, T).normalize();
    } else {
      N.copy(frames.normals[i]);
      B.copy(frames.binormals[i]);
    }
    let r0 = sampleRadii(radii, t);
    if (taperStart > 0 && t < taperStart) {
      const u = t / taperStart;
      r0 *= 0.22 + 0.78 * (u * u * (3 - 2 * u));
    }
    if (taperEnd > 0 && t > 1 - taperEnd) {
      const u = (1 - t) / taperEnd;
      r0 *= 0.16 + 0.84 * (u * u * (3 - 2 * u));
    }
    for (let j = 0; j < radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const bm = bump ? bump(t, a) : 1;
      const rN = r0 * invAspect * bm;
      const rB = r0 * bm;
      const ox = N.x * ca * rN + B.x * sa * rB;
      const oy = N.y * ca * rN + B.y * sa * rB;
      const oz = N.z * ca * rN + B.z * sa * rB;
      positions[ptr] = c.x + ox; positions[ptr + 1] = c.y + oy; positions[ptr + 2] = c.z + oz;
      // 椭圆法线修正：沿短轴分量乘 aspect
      let nx = N.x * ca * aspect + B.x * sa;
      let ny = N.y * ca * aspect + B.y * sa;
      let nz = N.z * ca * aspect + B.z * sa;
      const nl = Math.hypot(nx, ny, nz) || 1;
      normals[ptr] = nx / nl; normals[ptr + 1] = ny / nl; normals[ptr + 2] = nz / nl;
      ptr += 3;
      uvs[uptr] = t * len * 1.15; uvs[uptr + 1] = (j / radial) * radial;
      uptr += 2;
    }
  }
  for (let i = 0; i < segT; i++) {
    for (let j = 0; j < radial; j++) {
      const j1 = (j + 1) % radial;
      const a = i * radial + j, b = i * radial + j1;
      const d = (i + 1) * radial + j, e2 = (i + 1) * radial + j1;
      indices.push(a, b, e2, a, e2, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeBoundingSphere();

  const tan0 = new THREE.Vector3().subVectors(centers[1], centers[0]).normalize();
  const tan1 = new THREE.Vector3().subVectors(centers[segT], centers[segT - 1]).normalize();
  const start = {
    pos: centers[0].clone(), tangent: tan0.lengthSq() > 0.5 ? tan0 : frames.tangents[0].clone(),
    radius: sampleRadii(radii, 0) * (bump ? bump(0, 0) : 1),
  };
  const end = {
    pos: centers[segT].clone(), tangent: tan1.lengthSq() > 0.5 ? tan1 : frames.tangents[segT].clone(),
    radius: sampleRadii(radii, 1) * (bump ? bump(1, 0) : 1),
  };
  return { geometry: geo, start, end, length: len };
}