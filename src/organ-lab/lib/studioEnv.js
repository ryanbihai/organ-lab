// 程序化 HDR 暖色摄影棚环境贴图（半浮点等距柱状 → PMREM），供 PBR 清漆 / 湿润表面产生
// 物理精确的镜面反射：柔光箱亮度 > 1，经 PMREM 按粗糙度逐级预滤波后形成随视角滑动的真实高光。
// 不加载任何外部 HDR 文件：1024×512 浮点渐变 + 多块 HDR 柔光箱，一次 PMREM 预滤波。
import * as THREE from 'three';

function hdrEquirectData(W, H) {
  const data = new Uint16Array(W * H * 4);
  const toHalf = THREE.DataUtils.toHalfFloat;
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  // 椭圆柔光箱（越靠中心越亮，边缘余弦衰减；u/v 以整张等距柱状图归一化）
  const lights = [
    // cx, cy, rx, ry, intensity, r, g, b, softness
    [0.16, 0.21, 0.145, 0.125, 7.5, 1.00, 0.94, 0.84, 0.62], // 主光（左前上大柔光箱）
    [0.50, 0.085, 0.30, 0.045, 5.5, 1.00, 0.97, 0.92, 0.70], // 顶部灯带
    [0.785, 0.25, 0.055, 0.16, 4.2, 1.00, 0.80, 0.64, 0.58], // 轮廓光（右后暖橙条）
    [0.90, 0.48, 0.07, 0.11, 1.8, 0.82, 0.90, 1.00, 0.75],   // 右侧冷补光
    [0.34, 0.36, 0.12, 0.08, 1.1, 1.00, 0.86, 0.72, 0.85],   // 左前下方反光板
    [0.62, 0.40, 0.10, 0.07, 0.8, 1.00, 0.90, 0.80, 0.90],   // 右前补光
  ];
  for (let y = 0; y < H; y++) {
    const v = y / (H - 1);
    // 天顶暖白 → 地平线米杏 → 地面暖棕（线性 HDR 值）
    let br, bg, bb;
    if (v < 0.48) {
      const t = v / 0.48;
      br = 0.72 - 0.24 * t; bg = 0.66 - 0.24 * t; bb = 0.58 - 0.26 * t;
    } else if (v < 0.60) {
      const t = (v - 0.48) / 0.12;
      br = 0.48 - 0.10 * t; bg = 0.42 - 0.12 * t; bb = 0.32 - 0.12 * t;
    } else {
      const t = Math.min(1, (v - 0.60) / 0.40);
      br = 0.38 - 0.20 * t; bg = 0.30 - 0.18 * t; bb = 0.20 - 0.12 * t;
    }
    for (let x = 0; x < W; x++) {
      const u = x / (W - 1);
      let r = br, g = bg, b = bb;
      for (let i = 0; i < lights.length; i++) {
        const L = lights[i];
        let du = u - L[0];
        if (du > 0.5) du -= 1; else if (du < -0.5) du += 1; // 经度环绕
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
    // 兜底：与旧版相同的 LDR canvas 环境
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
    const blob = (cx, cy, rx, ry, alpha) => {
      g.save(); g.translate(cx, cy); g.scale(rx, ry);
      const rg = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      rg.addColorStop(0, `rgba(255,252,246,${alpha})`);
      rg.addColorStop(0.55, `rgba(255,246,232,${alpha * 0.62})`);
      rg.addColorStop(1, 'rgba(255,240,220,0)');
      g.fillStyle = rg; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill(); g.restore();
    };
    blob(96, 58, 92, 44, 1.0); blob(382, 74, 74, 34, 0.92); blob(462, 128, 46, 26, 0.55);
    blob(256, 22, 210, 34, 0.85); blob(250, 232, 190, 30, 0.22);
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