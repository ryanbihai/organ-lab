// 程序化暖色摄影棚环境贴图（等距柱状 → PMREM），供清漆/湿润表面产生随视角滑动的柔和高光。
// 不加载任何外部 HDR 文件：512×256 canvas 画暖色渐变 + 3 块柔光箱，一次 PMREM 预滤波。
import * as THREE from 'three';

export function makeStudioEnv(renderer) {
  const W = 512, H = 256;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  // 天顶暖白 → 地平线米杏 → 地面暖棕（与奶油背景 #fef7e4 同色系，避免环境色偏冷）
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0.0, '#fff6ea');
  grad.addColorStop(0.38, '#fbe9d4');
  grad.addColorStop(0.52, '#ecd3b8');
  grad.addColorStop(0.78, '#c79b78');
  grad.addColorStop(1.0, '#a87b5e');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);

  // 柔光箱（椭圆径向渐变），经 PMREM 模糊后成为柔和长条高光
  const blob = (cx, cy, rx, ry, alpha) => {
    g.save();
    g.translate(cx, cy);
    g.scale(rx, ry);
    const rg = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    rg.addColorStop(0, `rgba(255,252,246,${alpha})`);
    rg.addColorStop(0.55, `rgba(255,246,232,${alpha * 0.62})`);
    rg.addColorStop(1, 'rgba(255,240,220,0)');
    g.fillStyle = rg;
    g.beginPath();
    g.arc(0, 0, 1, 0, Math.PI * 2);
    g.fill();
    g.restore();
  };
  blob(96, 58, 92, 44, 1.0);     // 主光（左前上）
  blob(382, 74, 74, 34, 0.92);   // 轮廓光（右后）
  blob(462, 128, 46, 26, 0.55);  // 右侧补光
  blob(256, 22, 210, 34, 0.85);  // 顶部灯带
  blob(250, 232, 190, 30, 0.22); // 地面反弹

  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromEquirectangular(tex);
  tex.dispose();
  pmrem.dispose();
  return rt.texture;
}