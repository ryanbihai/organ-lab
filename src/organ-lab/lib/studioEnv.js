// 程序化 HDR 影棚环境贴图（半浮点等距柱状 → PMREM）：
// 暖白主柔光箱 + 顶部灯带 + 右后暖桃轮廓条 + 左侧冷天青反光板，赋予器官湿润清漆冷暖对比的物理高光。
import * as THREE from 'three';

function hdrEquirectData(W, H) {
  const data = new Uint16Array(W * H * 4);
  const toHalf = THREE.DataUtils.toHalfFloat;
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const lights = [
    // cx, cy, rx, ry, intensity, r, g, b, softness
    [0.16, 0.20, 0.140, 0.120, 9.2, 1.00, 0.95, 0.87, 0.56], // 主光（左前上大柔光箱，强高光塑形）
    [0.50, 0.080, 0.28, 0.042, 6.2, 1.00, 0.98, 0.94, 0.65], // 顶部灯带
    [0.79, 0.24, 0.055, 0.165, 5.4, 1.00, 0.78, 0.62, 0.54], // 右后暖桃轮廓条（配合 SSS）
    [0.91, 0.44, 0.085, 0.14, 3.0, 0.74, 0.88, 1.00, 0.70],  // 侧后冷天青补光（冷暖层次关键）
    [0.34, 0.36, 0.12, 0.08, 1.2, 1.00, 0.88, 0.76, 0.85],   // 左前下方暖反光板
    [0.64, 0.42, 0.10, 0.08, 1.3, 0.84, 0.92, 1.00, 0.86],   // 右前淡冷反光板
  ];
  for (let y = 0; y < H; y++) {
    const v = y / (H - 1);
    let br, bg, bb;
    if (v < 0.48) {
      const t = v / 0.48;
      br = 0.64 - 0.20 * t; bg = 0.63 - 0.22 * t; bb = 0.62 - 0.24 * t;
    } else if (v < 0.60) {
      const t = (v - 0.48) / 0.12;
      br = 0.44 - 0.10 * t; bg = 0.41 - 0.11 * t; bb = 0.38 - 0.12 * t;
    } else {
      const t = Math.min(1, (v - 0.60) / 0.40);
      br = 0.34 - 0.18 * t; bg = 0.29 - 0.16 * t; bb = 0.24 - 0.14 * t;
    }
    for (let x = 0; x < W; x++) {
      const u = x / (W - 1);
      let r = br, g = bg, b = bb;
      for (let i = 0; i < lights.length; i++) {
        const L = lights[i];
        let du = u - L[0];
        if (du > 0.5) du -= 1; else if (du < -0.5) du += 1;
        const dv = v - L[1];
        const q = Math.sqrt((du / L[2]) * (du / L[2]) + (dv / L[3]) * (dv / L[3]));
        if (q >= 1) continue;
        const f = Math.pow(1 - smooth(0, 1, q), L[8]) * L[4];
        r += L[5] * f; g += L[6] * f; b += L[7] * f;
      }
      const o = (y * W + x) * 4;
      data[o] = toHalf(r); data[o + 1] = toHalf(g); data[o + 2] = toHalf(b); data[o + 3] = toHalf(1);
    }
  }
  return data;
}

export function makeStudioEnv(renderer) {
  const W = 1024, H = 512;
  let tex = null;
  try {
    const data = hdrEquirectData(W, H);
    tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.LinearSRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
  } catch (err) {
    console.warn('[organ-lab] HDR studio env fallback to LDR canvas:', err && err.message);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  let rt = null;
  try {
    if (tex) rt = pmrem.fromEquirectangular(tex);
  } catch (err) {
    console.warn('[organ-lab] HDR PMREM failed, retry LDR:', err && err.message);
    rt = null;
  }
  if (!rt) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#fff6ea');
    grad.addColorStop(0.38, '#fbe9d4');
    grad.addColorStop(0.52, '#ecd3b8');
    grad.addColorStop(0.78, '#c79b78');
    grad.addColorStop(1.0, '#a87b5e');
    g.fillStyle = grad; g.fillRect(0, 0, 512, 256);
    const ldr = new THREE.CanvasTexture(c);
    ldr.mapping = THREE.EquirectangularReflectionMapping;
    ldr.colorSpace = THREE.SRGBColorSpace;
    rt = pmrem.fromEquirectangular(ldr);
    ldr.dispose();
  }
  if (tex) tex.dispose();
  pmrem.dispose();
  return rt.texture;
}
