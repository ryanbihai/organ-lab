// 拟真器官 Lab · 18 个器官图鉴（风格 A · 半写实玩具解剖）
// 视频能力：竖屏 hero/close 机位 · 无 UI 直达 · 解剖锚点与中文标注 · 负荷表达层（load/trigger）· 确定性命中 seek(t) · 运镜预设
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createPost } from '../post/composer.js';
import { ORGANS, ORGAN_MAP, organHiddenByGender } from './organs/index.js';
import { mergeByMaterial } from './lib/organKit.js';
import { OrganWorkerPool } from './lib/organWorkerPool.js';
import { PrebakedStore } from './lib/prebaked.js';
import { LoadFX, beatWave, frac } from './effects.js';
import { PORTRAIT_VIEWS, resolvePortraitDef, fitPortraitPose, offsetDir } from './portrait.js';
import { AnchorLayer } from './overlay.js';
import { makeStudioEnv } from './lib/studioEnv.js';
import {
  ensureGroupUVs, setOrganicStyle, getOrganicStyle, setOrganicDebugMode, getOrganicDebugMode, setOrganicLightDirs,
} from './lib/organMaterial.js';

const Q = new URLSearchParams(location.search);
const TAU = Math.PI * 2;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

const app = document.getElementById('app');
const canvas = document.getElementById('gl');

// ---------- 背景模式（?bg=transparent | ?bg=fef7e4 | 默认奶油渐变） ----------
let bgMode = 'default';
let bgColor = null;
{
  const b = (Q.get('bg') || 'default').toLowerCase();
  if (b === 'transparent') bgMode = 'transparent';
  else if (/^#?[0-9a-f]{6}$/.test(b)) { bgMode = '#' + b.replace('#', ''); bgColor = new THREE.Color(bgMode); }
}

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, alpha: true, premultipliedAlpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMappingExposure = Q.has('exposure') ? Math.max(0.05, parseFloat(Q.get('exposure')) || 1) : 0.78;
renderer.info.autoReset = false;
renderer.setClearAlpha(0);

// ---------- 背景 ----------
function makeBackdrop() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(256, 220, 30, 256, 256, 430);
  grad.addColorStop(0, '#fffdf8');
  grad.addColorStop(0.45, '#fbf2e2');
  grad.addColorStop(1, '#f1dfc6');
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const backdropTex = makeBackdrop();
const scene = new THREE.Scene();
// 背景改为 CSS 画布底层（透明 WebGL 合成）：不受 ACES 色调映射 / Bloom 影响，奶油底色与源素材精确一致
scene.background = null;

// ---------- 环境反射：程序化暖色摄影棚（湿润/清漆高光随视角滑动）；?env=0 可关闭 ----------
let studioEnv = null;
if (Q.get('env') !== '0') {
  try {
    studioEnv = makeStudioEnv(renderer);
    scene.environment = studioEnv;
    scene.environmentIntensity = Q.has('envi') ? Math.max(0, parseFloat(Q.get('envi')) || 0) : 0.45;
  } catch (err) {
    console.warn('[organ-lab] studio env unavailable:', err && err.message);
  }
}

const camera = new THREE.PerspectiveCamera(27, window.innerWidth / window.innerHeight, 0.1, 220);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.enablePan = false;
controls.minDistance = 1.6;
controls.maxDistance = 40;
controls.minPolarAngle = Math.PI * 0.04;
controls.maxPolarAngle = Math.PI * 0.9;
controls.autoRotateSpeed = 0.45;

// ---------- 灯光 ----------
const key = new THREE.DirectionalLight('#fff1dd', 2.75);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -6.2; key.shadow.camera.right = 6.2;
key.shadow.camera.top = 6.2; key.shadow.camera.bottom = -6.2;
key.shadow.camera.near = 0.5; key.shadow.camera.far = 32;
key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; key.shadow.radius = 5;
scene.add(key, key.target);
const hemi = new THREE.HemisphereLight('#fff8ee', '#f0c9a8', 0.82);
scene.add(hemi);
const rim = new THREE.DirectionalLight('#ffd4bc', 1.55);
scene.add(rim);
const fill = new THREE.DirectionalLight('#d4e6ff', 0.62);
scene.add(fill);
const backFill = new THREE.DirectionalLight('#eaf2ff', 1.72);
scene.add(backFill);

const LIGHT_GALLERY = {
  // 冷暖均衡四点影棚布光：暖白主光 + 淡冷天青侧补 + 柔和暖桃轮廓 + 均衡冷白背侧光（确保背面清晰立体不发焦红）
  key: { c: '#fff6ea', i: 2.55, p: [-3.8, 6.0, 6.8] },
  hemi: { sky: '#f4f8ff', ground: '#dccbc0', i: 0.80 },
  rim: { c: '#ffe4d2', i: 1.05, p: [5.2, 3.8, -5.0] },
  fill: { c: '#d4e6ff', i: 0.65, p: [5.0, -0.8, 4.6] },
  backFill: { c: '#eaf2ff', i: 1.72, p: [-3.2, 4.4, -6.6] },
  ao: 1.55, bloom: 0.38, shadowSpan: 6.2, shadowFar: 32,
};

// ---------- 画廊地面柔和投影 ----------
const shadowPlane = new THREE.Mesh(
  new THREE.PlaneGeometry(24, 16),
  new THREE.ShadowMaterial({ opacity: 0.075, color: 0x5c382e }),
);
shadowPlane.rotation.x = -Math.PI / 2;
shadowPlane.position.y = -2.07;
shadowPlane.receiveShadow = true;
scene.add(shadowPlane);

function makeBlobTex() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 8, 128, 128, 126);
  grad.addColorStop(0, 'rgba(74,48,34,0.55)');
  grad.addColorStop(0.55, 'rgba(74,48,34,0.22)');
  grad.addColorStop(1, 'rgba(74,48,34,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const blob = new THREE.Mesh(
  new THREE.PlaneGeometry(5.6, 3.8),
  new THREE.MeshBasicMaterial({ map: makeBlobTex(), transparent: true, depthWrite: false, opacity: 0.22 }),
);
blob.rotation.x = -Math.PI / 2;
blob.position.set(0.05, -2.06, -0.1);
scene.add(blob);

// ---------- 后处理 ----------
const post = createPost(renderer, scene, camera, window.innerWidth, window.innerHeight);
post.ao.configuration.aoRadius = 0.34;
post.ao.configuration.distanceFalloff = 0.8;
post.setKeyLight(key);
post.setContactShadow({ radius: 1.05, bias: 0.035, thickness: 0.85 });


// ---------- 视角 ----------
const VIEW_DEFS = {
  front: { dir: [0, 0.42, 1], margin: 1.0 },
  back: { dir: [0, 0.38, -1], margin: 1.0 },
  left34: { dir: [0.68, 0.42, 0.72], margin: 1.06 },
  right34: { dir: [-0.68, 0.42, 0.72], margin: 1.06 },
  top: { dir: [0.06, 1, 0.5], margin: 1.04 },
  close: { dir: [0.36, 0.26, 0.92], margin: 0.72 },
};
const VIEW_LABELS_I18N = {
  zh: { front: '前面观', back: '后面观', left34: '左前 45°', right34: '右前 45°', top: '顶部观', close: '特写', hero: '竖屏 hero', 'close-portrait': '竖屏特写', adnexa: '附件特写' },
  en: { front: 'Front', back: 'Back', left34: '3/4 Left', right34: '3/4 Right', top: 'Top', close: 'Close-up', hero: 'Portrait hero', 'close-portrait': 'Portrait close', adnexa: 'Adnexa close-up' },
};
const ORGAN_NAME_EN = {
  brain: 'Brain', eye: 'Eye', ear: 'Ear', nasopharynx: 'Nasopharynx', oral: 'Tooth', thyroid: 'Thyroid',
  carotid: 'Carotid', heart: 'Heart', lungs: 'Lungs', breast: 'Breast', esophagus: 'Esophagus', stomach: 'Stomach',
  liver: 'Liver', gallbladder: 'Gallbladder', pancreas: 'Pancreas', spleen: 'Spleen', lymph: 'Lymph Node',
  intestine: 'Intestines', kidney: 'Kidney', uterus: 'Uterus', cervix: 'Cervix', bladder: 'Bladder',
  prostate: 'Prostate', spine: 'Spine', joint: 'Knee Joint', bone: 'Femur',
  artery_cutaway: 'Artery Wall', blood_vessel: 'Capillary & Cells', skin_block: 'Skin Block', alveolus: 'Alveoli & Capillary',
};
const ORGAN_DETAIL_EN = {
  brain: 'Cerebrum with longitudinal fissure, gyri/sulci, lateral sulcus, cerebellum, brainstem, Circle of Willis vessels at the base, and pituitary gland',
  eye: 'Cornea, iris/pupil, sclera, extraocular rectus muscles, optic nerve, and posterior fundus window showing retina, optic disc, macula and retinal vessels',
  ear: 'Auricle, external acoustic meatus, tympanic membrane, ossicular chain, vestibule, semicircular canals, cochlea, vestibular nerve, and Eustachian tube',
  nasopharynx: 'Sagittal upper-airway section: nasal cavity with conchae, nasopharynx with Eustachian opening, soft palate, oral cavity, tonsil, epiglottis, larynx with vocal folds, and trachea',
  oral: 'Molar cross-section relief: enamel crown, stepped dentin layer, pulp chamber and root canals, twin roots, gingival collar, and alveolar bone',
  pancreas: 'Head with uncinate process, neck, body, tapering tail, lobulated surface, main pancreatic duct, bile duct stub, duodenal C-loop embracing the head, portal/splenic/SMV confluence behind the neck, and tail reaching the splenic hilum',
  spleen: 'Bean-shaped spleen with convex diaphragmatic surface, two notches on the superior border, medial hilum, and splenic artery and vein branches',
  lymph: 'Bean-shaped lymph node section: capsule, cortex, medulla, lymphoid follicles with trabeculae, hilum, afferent lymphatics, and efferent lymphatic',
  spine: 'Four-vertebra motion segment with vertebral bodies, pedicles, laminae, spinous and transverse processes, three intervertebral discs with a nucleus window, spinal cord, and nerve roots',
  joint: 'Anterior knee joint: femoral condyles, tibia and fibula, patella, articular cartilage, medial and lateral menisci, and cruciate ligaments',
  thyroid: 'Bilobed gland with isthmus, hyoid bone, thyroid & cricoid cartilages, and tracheal rings',
  carotid: 'Common, internal & external carotid bifurcation, internal jugular vein, and branch stubs',
  heart: 'Ventricles, atria & auricles, aortic arch, pulmonary trunk, venae cavae, and coronary vessels',
  lungs: 'Trachea, main bronchi, three right lobes, two left lobes with cardiac notch, and alveoli cutout',
  breast: 'Sagittal half-section: skin contour, nipple-areola, 11 glandular lobes, lactiferous ducts, and fat',
  esophagus: 'Pharyngoesophageal junction, cervical/thoracic/abdominal segments, three physiological constrictions, aortic arch / left main bronchus / left atrium impressions, lower esophageal sphincter pinch, and the zig-zag Z-line at the GE junction',
  stomach: 'Cardia, fundus, greater & lesser curvatures with incisura angularis, gastric rugae with a body-to-antrum peristaltic wave, pyloric sphincter ring, antrum, and duodenal bulb',
  liver: 'Right & left lobes, falciform ligament, quadrate & caudate lobes, and portal triad vessels',
  gallbladder: 'Pear-shaped fundus/body/neck, spiral cystic duct, common hepatic duct, and common bile duct',
  intestine: 'Colon frame (ascending → hepatic flexure → transverse → splenic flexure → descending → sigmoid → rectum) with haustra, three taeniae coli, omental appendices, mobile transverse colon, cecum with ileocecal valve and appendiceal orifice window, appendix, smoother-walled 6-tier small bowel, and rectum',
  kidney: 'Bean-shaped cortex, adrenal gland, renal artery & vein branches, renal pelvis, and ureter',
  uterus: 'Piriform uterine body & fundus, cervix, opened vaginal cuff, fallopian tubes & fimbriae, and ovaries',
  cervix: 'Vaginal ectocervix dome, external os & endocervical canal, and vaginal fornix rugae',
  bladder: 'Piriform bladder, urachus, anterior cutaway window showing trigone & ureteral orifices',
  prostate: 'Chestnut-shaped gland, median sulcus, bilateral seminal vesicles, vas deferens, and urethra',
  bone: 'Femoral head & neck, greater/lesser trochanters, diaphysis shaft, medial/lateral condyles, and trochlea',
  artery_cutaway: 'Tiered muscular artery cutaway: adventitia with vasa vasorum, smooth muscle media, elastic laminae, intima, RBC stream & warm lipid cushion',
  blood_vessel: 'Capillary cutaway window: squamous endothelium with nuclei, basement membrane, wrapping pericytes, biconcave RBCs, O2 spheres, WBC & platelets',
  skin_block: 'Isometric 3-layer skin block: epidermis with dermal papillae, dermis collagen network, hair follicle, sebaceous & sweat glands, Pacinian corpuscle & fat',
  alveolus: 'Terminal bronchiole with smooth muscle rings, intact alveolar sac wrapped in arteriovenous capillary basket & cutaway honeycomb sac with gas exchange',
};
const UI_COPY = {
  zh: {
    brand: '好啦 · 拟真器官 Lab',
    toggle: 'EN',
    metaStyle: '风格 A · 半写实玩具解剖 · 哑光软胶 / 珊瑚色系',
    metaTech: '形态：SDF + Marching Tetrahedra · 扫掠管 · 顶点着色',
    hint: '<b>↑</b> <b>↓</b> 切换器官 · <b>←</b> <b>→</b> 切换视角 · <b>H</b> 隐藏界面 · 拖拽旋转 / 滚轮缩放 / 双击复位',
    railAria: '器官列表',
    navAria: '视角',
    loadingDefault: '正在生成模型…',
    loadingOrgan: (meta) => `正在生成：${meta.name}…`,
    loadFail: (msg) => `模型生成失败：${msg}`,
    stats: (fpsVal, calls, tris, ms) => `${fpsVal} fps · ${calls} draw calls · 模型 ${(tris / 1000).toFixed(1)}k 三角面 · 生成 ${ms} ms`,
  },
  en: {
    brand: 'Haola · Organ Lab',
    toggle: '中文',
    metaStyle: 'Style A · Soft-vinyl toy anatomy · Matte coral palette',
    metaTech: 'SDF + Marching Tetrahedra · Swept tubes · Vertex color',
    hint: '<b>↑</b> <b>↓</b> Organ · <b>←</b> <b>→</b> View · <b>H</b> Hide UI · Drag orbit / Scroll zoom / Double-click reset',
    railAria: 'Organs',
    navAria: 'Camera views',
    loadingDefault: 'Generating 3D geometry…',
    loadingOrgan: (meta) => `Generating ${ORGAN_NAME_EN[meta.id] || meta.en}…`,
    loadFail: (msg) => `Build failed: ${msg}`,
    stats: (fpsVal, calls, tris, ms) => `${fpsVal} fps · ${calls} draw calls · ${(tris / 1000).toFixed(1)}k tris · ${ms} ms`,
  },
};
const qLang = (Q.get('lang') || '').toLowerCase();
let lang = qLang === 'zh' ? 'zh' : qLang === 'en' ? 'en' : ((typeof navigator !== 'undefined' && /^zh\b/i.test(navigator.language || '')) ? 'zh' : 'en');
const VIEW_LABELS = VIEW_LABELS_I18N.zh;

// ---------- 状态 ----------
let curOrganId = 'heart';
let gender = 'female';
let portrait = Q.get('portrait') === '1';
let quality = 'balanced'; // 'high' | 'balanced' | 'low'（init 中按 GPU 自动判定，可 ?quality= 指定）
let dprCap = Q.has('dpr') ? Math.max(0.5, parseFloat(Q.get('dpr')) || 2) : 2;
let galleryView = 'front';
const cache = new Map();
const pending = new Map();
let readyPending = false, readyFrames = 0;
let t = 0, lastInteract = 0;
let seekMode = false;
let fps = 0, frames = 0, fpsT = 0;
let lastNow = performance.now();
let load = 0;
// 自适应分辨率（仅 balanced 档且未显式指定 ?dpr= 时）：持续掉帧就按 0.85 步进降像素比，最低 0.5×
const RENDER_SCALE_MIN = 0.5;
let renderScale = 1;
let perfWinT = 0, perfWinN = 0, perfSlow = 0, perfHoldUntil = 0;
const ADAPTIVE_DPR = !Q.has('dpr');
let fx = null;
let shot = null;
let visDirty = true;
let lastVisAt = -1e9;
let lastCamKey = NaN;
let visEntry = null;
let lastFit = null;
const stage = { w: window.innerWidth, h: window.innerHeight };
const frameCbs = [];

const pool = (typeof Worker !== 'undefined') ? new OrganWorkerPool() : null;
const prebaked = new PrebakedStore().prefetch();
const overlay = new AnchorLayer(app);

const ui = {
  brandTitle: document.getElementById('brandTitle'),
  langToggle: document.getElementById('langToggle'),
  styleToggle: document.getElementById('styleToggle'),
  metaStyle: document.getElementById('metaStyle'),
  metaTech: document.getElementById('metaTech'),
  organNo: document.getElementById('organNo'),
  organName: document.getElementById('organName'),
  organEn: document.getElementById('organEn'),
  organDetail: document.getElementById('organDetail'),
  rail: document.getElementById('rail'),
  nav: document.getElementById('viewNav'),
  hint: document.getElementById('hint'),
  stateBar: document.getElementById('stateBar'),
  stateLabel: document.getElementById('stateLabel'),
  stateRange: document.getElementById('stateRange'),
  stateVal: document.getElementById('stateVal'),
  stateLink: document.getElementById('stateLink'),
  stats: document.getElementById('stats'),
  loader: document.getElementById('loader'),
  loaderText: document.getElementById('loaderText'),
};

const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 20)));
function showLoader(text) {
  ui.loaderText.textContent = text || UI_COPY[lang].loadingDefault;
  ui.loader.classList.remove('done');
}
function hideLoader() { ui.loader.classList.add('done'); }

// ---------- 画幅 / 竖屏舞台 ----------
function layoutStage() {
  const W = window.innerWidth, H = window.innerHeight;
  if (portrait) {
    let w = W, h = Math.round(W * 16 / 9);
    if (h > H) { h = H; w = Math.round(H * 9 / 16); }
    app.style.position = 'fixed';
    app.style.left = Math.round((W - w) / 2) + 'px';
    app.style.top = Math.round((H - h) / 2) + 'px';
    app.style.width = w + 'px';
    app.style.height = h + 'px';
    app.style.right = 'auto';
    app.style.bottom = 'auto';
    document.documentElement.classList.add('portrait-mode');
    stage.w = w; stage.h = h;
  } else {
    app.style.cssText = '';
    document.documentElement.classList.remove('portrait-mode');
    stage.w = W; stage.h = H;
  }
  // 像素比上限随画质档收紧：high≤2 · balanced≤1.5（可再自适应降到 0.7×）· low=1
  const tierCap = quality === 'low' ? 1 : quality === 'balanced' ? Math.min(dprCap, 1.5) : dprCap;
  const cap = tierCap * (quality === 'balanced' ? renderScale : 1);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Math.max(0.5, cap)));
  camera.aspect = stage.w / stage.h;
  camera.updateProjectionMatrix();
  renderer.setSize(stage.w, stage.h);
  post.setSize(stage.w, stage.h);
}

// ---------- 相机求解 ----------
function fitView(box, dirArr, margin) {
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const dir = new THREE.Vector3(dirArr[0], dirArr[1], dirArr[2]).normalize();
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir);
  if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
  right.normalize();
  const up = new THREE.Vector3().crossVectors(dir, right).normalize();
  const hx = size.x / 2, hy = size.y / 2, hz = size.z / 2;
  const halfW = Math.abs(right.x) * hx + Math.abs(right.y) * hy + Math.abs(right.z) * hz;
  const halfH = Math.abs(up.x) * hx + Math.abs(up.y) * hy + Math.abs(up.z) * hz;
  const halfD = Math.abs(dir.x) * hx + Math.abs(dir.y) * hy + Math.abs(dir.z) * hz;
  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const tanH = tanV * camera.aspect;
  const dist = Math.max(halfH / tanV, halfW / tanH) * margin + halfD;
  return { pos: center.clone().addScaledVector(dir, dist), target: center };
}

// 运镜进度：loop → 周期往复；非 loop → 0..1 后保持
function shotProgress(s, time) {
  const raw = (time - s.t0) / s.dur;
  return s.loop ? frac(raw) : clamp01(raw);
}

function cameraPoseAt(time) {
  const e = cache.get(curOrganId);
  if (!e) return null;
  const v = galleryView;
  // hero 始终为竖屏机位；其余竖屏预设（close / adnexa 等）仅在竖屏舞台（portrait=1）下生效，
  // 否则保留原横屏 6 视角之一（如 VIEW_DEFS.close）不变。
  const presetName = v === 'hero' ? 'hero' : (portrait && PORTRAIT_VIEWS.includes(v) ? v : null);
  let baseDef, pdef = null;
  if (presetName) {
    pdef = resolvePortraitDef(curOrganId, presetName);
    baseDef = { dir: pdef.dir, margin: pdef.landscapeMargin };
  } else baseDef = VIEW_DEFS[v] || VIEW_DEFS.front;
  const baseDir = new THREE.Vector3(baseDef.dir[0], baseDef.dir[1], baseDef.dir[2]).normalize();
  let orbit = 0, tilt = 0, zoom = 1;
  if (shot) {
    const ph = shotProgress(shot, time);
    const ease = ph * ph * (3 - 2 * ph);
    if (shot.type === 'pushIn') zoom = 1 + shot.amount * (shot.loop ? (0.5 - 0.5 * Math.cos(TAU * ph)) : ease);
    else if (shot.type === 'orbit') orbit = shot.loop ? shot.amplitude * Math.sin(TAU * ph) : shot.amplitude * (2 * ease - 1);
    else if (shot.type === 'tiltUp') tilt = shot.loop ? shot.amplitude * Math.sin(TAU * ph) : shot.amplitude * (2 * ease - 1);
  }
  const dir = (orbit || tilt) ? offsetDir(baseDir, orbit, tilt) : baseDir;
  if (pdef) {
    // 可选局部取景盒 focus = [cx, cy, cz, sx, sy, sz]（如子宫附件特写）
    let fitBox = e.box;
    if (Array.isArray(pdef.focus) && pdef.focus.length === 6) {
      const f = pdef.focus;
      fitBox = new THREE.Box3(
        new THREE.Vector3(f[0] - f[3] / 2, f[1] - f[4] / 2, f[2] - f[5] / 2),
        new THREE.Vector3(f[0] + f[3] / 2, f[1] + f[4] / 2, f[2] + f[5] / 2),
      );
    }
    const fitP = fitPortraitPose(camera, fitBox, { ...pdef, dir: dir.toArray(), zoom });
    lastFit = fitP.occupancy;
    return fitP;
  }
  lastFit = null;
  const fit = fitView(e.box, dir.toArray(), baseDef.margin);
  if (zoom !== 1) {
    const center = e.box.getCenter(new THREE.Vector3());
    const eff = Math.min(zoom, baseDef.margin / 0.96);
    fit.pos = center.clone().addScaledVector(dir, fit.pos.distanceTo(center) / eff);
  }
  return fit;
}

function applyCameraAt(time) {
  const pose = cameraPoseAt(time);
  if (!pose) return;
  camera.position.copy(pose.pos);
  controls.target.copy(pose.target);
  camera.up.set(0, 1, 0);
  camera.lookAt(pose.target);
  camera.updateMatrixWorld(true);
  if (!shot && !seekMode) controls.update();
  visDirty = true;
}

function applyView() {
  post.resetTAA();
  applyCameraAt(t);
  lastInteract = t;
  controls.autoRotate = false;
  ui.nav.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.view === galleryView));
  updateOverlay();
  if (seekMode) renderOnce(0, true); // 暂停/导出模式：显式重绘确定性帧（与 TAA 多子像素累积一致）
}

function applyBackdrop() {
  // WebGL 画布始终透明输出（premultiplied alpha）：背景由 CSS 画布底层提供，
  // 因此 ACES 色调映射 / Bloom 只作用于 3D 内容，奶油底色、透明底 PNG 导出与自定义底色完全一致。
  scene.background = null;
  renderer.setClearAlpha(0);
  if (bgMode === 'transparent') {
    document.documentElement.classList.add('bg-transparent');
    app.style.background = '';
    blob.visible = false;
    shadowPlane.visible = false;
  } else if (bgMode !== 'default') {
    document.documentElement.classList.remove('bg-transparent');
    app.style.background = '#' + bgColor.getHexString();
    blob.visible = false;
    shadowPlane.visible = true;
  } else {
    document.documentElement.classList.remove('bg-transparent');
    app.style.background = 'radial-gradient(circle at 50% 42%, #fffdf8 0%, #fbf2e2 48%, #f1dfc6 100%)';
    blob.visible = true;
    shadowPlane.visible = true;
  }
  post.resetTAA();
}

function applyGalleryScene() {
  applyBackdrop();
  const L = LIGHT_GALLERY;
  key.color.set(L.key.c); key.intensity = L.key.i; key.position.set(...L.key.p);
  hemi.color.set(L.hemi.sky); hemi.groundColor.set(L.hemi.ground); hemi.intensity = L.hemi.i;
  rim.color.set(L.rim.c); rim.intensity = L.rim.i; rim.position.set(...L.rim.p);
  fill.color.set(L.fill.c); fill.intensity = L.fill.i; fill.position.set(...L.fill.p);
  backFill.color.set(L.backFill.c); backFill.intensity = L.backFill.i; backFill.position.set(...L.backFill.p);
  setOrganicLightDirs(key.position, rim.position);
  post.ao.configuration.intensity = L.ao;
  post.setBloom(L.bloom);
  const s = L.shadowSpan;
  key.shadow.camera.left = -s; key.shadow.camera.right = s; key.shadow.camera.top = s; key.shadow.camera.bottom = -s;
  key.shadow.camera.far = L.shadowFar;
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  ui.hint.innerHTML = UI_COPY[lang].hint;
}

const STATE_META = {
  bone: { zh: '骨质疏松', en: 'Osteoporosis' },
  liver: { zh: '脂肪肝', en: 'Fatty Liver' },
  joint: { zh: '痛风针晶', en: 'Gout Crystals' },
  heart: { zh: '肺动脉高压', en: 'Pulmonary HTN', link: 'lungs', linkZh: '⇄ 双肺', linkEn: '⇄ Lungs' },
  lungs: { zh: '肺动脉高压', en: 'Pulmonary HTN', link: 'heart', linkZh: '⇄ 右心', linkEn: '⇄ Heart' },
  artery_cutaway: { zh: '血压/血脂', en: 'BP / Lipids' },
  blood_vessel: { zh: '贫血/氧合', en: 'Anemia' },
  skin_block: { zh: '屏障刺激', en: 'Barrier Stress' },
  alveolus: { zh: '肺动脉高压', en: 'Pulmonary HTN' },
};

function syncStateBar() {
  if (!ui.stateBar) return;
  const info = STATE_META[curOrganId];
  if (!info) { ui.stateBar.hidden = true; return; }
  ui.stateBar.hidden = false;
  ui.stateLabel.textContent = lang === 'en' ? info.en : info.zh;
  ui.stateRange.value = String(load);
  ui.stateVal.textContent = `${Math.round(load * 100)}%`;
  if (info.link) {
    ui.stateLink.hidden = false;
    ui.stateLink.textContent = lang === 'en' ? info.linkEn : info.linkZh;
    ui.stateLink.dataset.target = info.link;
  } else {
    ui.stateLink.hidden = true;
    ui.stateLink.dataset.target = '';
  }
}

function updateHeader(meta, id) {
  const idx = ORGANS.findIndex((o) => o.id === id);
  ui.organNo.textContent = `${String(idx + 1).padStart(2, '0')} / ${ORGANS.length}`;
  if (lang === 'en') {
    ui.organName.textContent = ORGAN_NAME_EN[id] || meta.en;
    ui.organEn.textContent = meta.name;
    ui.organDetail.textContent = ORGAN_DETAIL_EN[id] || meta.detail;
  } else {
    ui.organName.textContent = meta.name;
    ui.organEn.textContent = meta.en;
    ui.organDetail.textContent = meta.detail;
  }
  ui.rail.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.id === id));
  syncStateBar();
}

function applyLang(nextLang) {
  lang = nextLang === 'zh' ? 'zh' : 'en';
  const c = UI_COPY[lang];
  const vMap = VIEW_LABELS_I18N[lang];
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  if (ui.brandTitle) ui.brandTitle.textContent = c.brand;
  if (ui.langToggle) ui.langToggle.textContent = c.toggle;
  if (ui.metaStyle) ui.metaStyle.textContent = c.metaStyle;
  if (ui.metaTech) ui.metaTech.textContent = c.metaTech;
  ui.rail.setAttribute('aria-label', c.railAria);
  ui.nav.setAttribute('aria-label', c.navAria);
  ui.hint.innerHTML = c.hint;
  ui.rail.querySelectorAll('.rail-group').forEach((h) => {
    const cat = h.dataset.cat;
    h.textContent = cat === 'micro' ? (lang === 'en' ? 'MICRO · MECHANISM' : '微解剖与机制') : (lang === 'en' ? 'ORGANS · 26' : '宏观器官 · 26');
  });
  ui.rail.querySelectorAll('button').forEach((b) => {
    const meta = ORGAN_MAP[b.dataset.id];
    const span = b.querySelector('span');
    if (meta && span) span.textContent = lang === 'en' ? (ORGAN_NAME_EN[meta.id] || meta.en) : meta.name;
  });
  ui.nav.querySelectorAll('button').forEach((b) => {
    const lbl = vMap[b.dataset.view];
    if (lbl) b.textContent = lbl;
  });
  if (ORGAN_MAP[curOrganId]) updateHeader(ORGAN_MAP[curOrganId], curOrganId);
  updateStatsText();
  return lang;
}

function countTris(group) {
  let tris = 0;
  group.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    const mult = o.isInstancedMesh ? o.count : 1;
    if (o.geometry.index) tris += (o.geometry.index.count / 3) * mult;
    else if (o.geometry.attributes.position) tris += (o.geometry.attributes.position.count / 3) * mult;
  });
  return Math.round(tris);
}

function organPhase(id) {
  let s = 0;
  for (let i = 0; i < id.length; i++) s += id.charCodeAt(i) * (i + 3);
  return (s % 628) / 100;
}

function buildEntry(id, group, buildMs) {
  const meta = ORGAN_MAP[id];
  if (meta && typeof meta.initStateRig === 'function' && !group.userData.stateRig) {
    try { meta.initStateRig(group); } catch (err) { console.warn('[organ-lab] state rig failed:', id, err && err.message); }
  }
  ensureGroupUVs(group); // 统一补齐 UV：法线 / 粗糙度贴图对每个器官、每个网格一致生效
  group.visible = false;
  group.updateMatrixWorld(true);
  scene.add(group);
  const box = new THREE.Box3().setFromObject(group);
  return {
    id, meta, group, box, tris: countTris(group), buildMs,
    radius: box.getSize(new THREE.Vector3()).length() * 0.5,
    phase: organPhase(id), anchors: null,
  };
}

// 同步兜底（预烘焙与 Worker 均不可用时）
function ensureOrgan(id) {
  if (cache.has(id)) return cache.get(id);
  const meta = ORGAN_MAP[id];
  const t0 = performance.now();
  const group = meta.build();
  mergeByMaterial(group);
  const entry = buildEntry(id, group, performance.now() - t0);
  cache.set(id, entry);
  return entry;
}

// 异步：优先预烘焙静态几何 → Worker 线程构建 → 主线程同步兜底
async function ensureOrganAsync(id) {
  if (cache.has(id)) return cache.get(id);
  if (pending.has(id)) return pending.get(id);
  const meta = ORGAN_MAP[id];
  const job = (async () => {
    const l0 = performance.now();
    let group = null, buildMs = 0;
    const dynamicOnly = id === 'eye' || !!meta.dynamic;
    // 1) 预烘焙静态几何（最快；仅 fetch + 解析）
    if (!dynamicOnly) {
      try {
        const res = await prebaked.get(id);
        if (res) { group = res.group; buildMs = res.buildMs; }
      } catch (err) {
        console.warn('[organ-lab] prebaked unavailable, fallback:', id, err && err.message);
      }
    }
    // 2) Worker 线程构建（预烘焙缺失时的回退）
    if (!group && pool && !dynamicOnly) { // 眼含虹膜 Canvas 贴图 / 微解剖含动态实例，留在主线程构建
      try {
        const res = await pool.build(id);
        group = res.group; buildMs = res.ms;
      } catch (err) {
        console.warn('[organ-lab] worker build failed, fallback to main thread:', id, err && err.message);
      }
    }
    // 3) 主线程同步兜底
    if (!group) {
      const s0 = performance.now();
      group = meta.build();
      if (!meta.dynamic) mergeByMaterial(group);
      buildMs = performance.now() - s0;
    }
    const entry = buildEntry(id, group, buildMs);
    entry.loadMs = performance.now() - l0;
    cache.set(id, entry);
    pending.delete(id);
    return entry;
  })();
  pending.set(id, job);
  job.catch(() => pending.delete(id));
  return job;
}

// ---------- 解剖锚点：吸附到最近表面顶点（可按法线方向过滤，默认朝向 +Z 正面） ----------
function snapAnchors(entry) {
  const defs = entry.meta.anchors || [];
  const g = entry.group;
  g.updateMatrixWorld(true);
  const meshes = [];
  g.traverse((o) => { if (o.isMesh && o.geometry && o.geometry.attributes.position) meshes.push(o); });
  const out = [];
  for (const def of defs) {
    const nd = def.n || [0, 0, 1];
    const nl = Math.hypot(nd[0], nd[1], nd[2]) || 1;
    const nx = nd[0] / nl, ny = nd[1] / nl, nz = nd[2] / nl;
    const px = def.p[0], py = def.p[1], pz = def.p[2];
    let best = Infinity, bx = px, by = py, bz = pz;
    for (let pass = 0; pass < 2 && best === Infinity; pass++) {
      const useN = pass === 0;
      for (const m of meshes) {
        const pos = m.geometry.attributes.position, nor = m.geometry.attributes.normal;
        const arr = pos.array, pe = pos.itemSize || 3;
        const narr = nor ? nor.array : null, ne = nor ? (nor.itemSize || 3) : 3;
        const cnt = pos.count;
        if (useN && narr) {
          for (let i = 0, a = 0, b = 0; i < cnt; i++, a += pe, b += ne) {
            if (narr[b] * nx + narr[b + 1] * ny + narr[b + 2] * nz < 0.35) continue;
            const dx = arr[a] - px, dy = arr[a + 1] - py, dz = arr[a + 2] - pz;
            const d = dx * dx + dy * dy + dz * dz;
            if (d < best) { best = d; bx = arr[a]; by = arr[a + 1]; bz = arr[a + 2]; }
          }
        } else {
          for (let i = 0, a = 0; i < cnt; i++, a += pe) {
            const dx = arr[a] - px, dy = arr[a + 1] - py, dz = arr[a + 2] - pz;
            const d = dx * dx + dy * dy + dz * dz;
            if (d < best) { best = d; bx = arr[a]; by = arr[a + 1]; bz = arr[a + 2]; }
          }
        }
      }
    }
    out.push({
      id: def.id, name: def.name, side: def.side || null,
      local: new THREE.Vector3(bx, by, bz), world: new THREE.Vector3(),
      x: 0, y: 0, nx: 0, ny: 0, visible: false, inFrame: false,
    });
  }
  return out;
}

const _ray = new THREE.Raycaster();
const _tmpV = new THREE.Vector3();
function camKey() {
  const m = camera.matrixWorld.elements;
  return m[0] * 3.1 + m[1] * 5.3 + m[2] * 7.7 + m[4] * 9.1 + m[5] * 11.3 + m[6] * 13.7 + m[8] * 15.1 + m[9] * 17.3 + m[10] * 19.7 + m[12] * 21.1 + m[13] * 23.3 + m[14] * 25.7;
}
function computeAnchorVisibility(entry, force) {
  const k = camKey();
  if (!force) {
    if (entry === visEntry && !visDirty && Math.abs(k - lastCamKey) < 1e-4) return;
    if (performance.now() - lastVisAt < 120) return;
  }
  const meshes = [];
  for (const c of entry.group.children) {
    if (c.isMesh) meshes.push(c);
    else if (c.isGroup && c.name !== 'fx-root') c.traverse((o) => { if (o.isMesh) meshes.push(o); });
  }
  for (const a of entry.anchors) {
    a.world.copy(a.local).applyMatrix4(entry.group.matrixWorld);
    _tmpV.copy(a.world).sub(camera.position);
    const dist = _tmpV.length();
    _tmpV.multiplyScalar(1 / (dist || 1));
    _ray.set(camera.position, _tmpV);
    _ray.near = 0;
    _ray.far = Math.max(0.01, dist - 0.045);
    a.visible = _ray.intersectObjects(meshes, false).length === 0;
  }
  visDirty = false;
  lastCamKey = k;
  lastVisAt = performance.now();
  visEntry = entry;
}
function projectAnchors(entry) {
  for (const a of entry.anchors) {
    a.world.copy(a.local).applyMatrix4(entry.group.matrixWorld);
    _tmpV.copy(a.world).project(camera);
    a.nx = (_tmpV.x + 1) / 2;
    a.ny = (1 - _tmpV.y) / 2;
    a.x = a.nx * stage.w;
    a.y = a.ny * stage.h;
    a.inFrame = a.nx >= 0 && a.nx <= 1 && a.ny >= 0 && a.ny <= 1 && _tmpV.z > -1 && _tmpV.z < 1;
  }
}
function anchorsForCurrent(forceVis = false) {
  const e = cache.get(curOrganId);
  if (!e || !e.anchors) return [];
  e.group.updateMatrixWorld(true);
  computeAnchorVisibility(e, forceVis);
  projectAnchors(e);
  return e.anchors;
}
function updateOverlay(forceVis = false) {
  if (!overlay.active) return;
  overlay.update(anchorsForCurrent(forceVis), stage);
}

// ---------- 负荷表达层（HRA） ----------
function clearFx() {
  if (fx) { fx.dispose(); fx = null; }
  overlay.setOrgan(null);
}
function onOrganShown(entry) {
  clearFx();
  if (!entry.anchors) entry.anchors = snapAnchors(entry);
  fx = new LoadFX({
    organId: entry.id,
    group: entry.group,
    box: entry.box,
    hasStateRig: !!(entry.meta && typeof entry.meta.initStateRig === 'function'),
    getViewScale: () => stage.h / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) * (renderer.getPixelRatio() || 1),
  });
  fx.setLoad(load);
  fx.update(t);
  overlay.setOrgan(entry);
  updateOverlay(true);
}
function setLoad(v) {
  load = clamp01(+v || 0);
  const e = cache.get(curOrganId);
  if (e && e.meta && typeof e.meta.updateState === 'function') e.meta.updateState(e.group, t, load);
  if (e && e.meta && typeof e.meta.update === 'function') e.meta.update(e.group, t, load);
  if (fx) { fx.setLoad(load); fx.update(t); }
  syncStateBar();
  if (seekMode) renderOnce(0, true);
  return load;
}
function trigger(name, opts = {}) {
  if (!fx) return false;
  const ok = fx.trigger(name, opts);
  if (ok) fx.update(t);
  if (ok && seekMode) { /* 立即重绘一帧以反映新触发 */ applyTime(t); renderOnce(0, true); }
  return ok;
}
function reset() {
  load = 0;
  const e = cache.get(curOrganId);
  if (e && e.meta && typeof e.meta.updateState === 'function') e.meta.updateState(e.group, t, 0);
  if (e && e.meta && typeof e.meta.update === 'function') e.meta.update(e.group, t, 0);
  if (fx) { fx.reset(); fx.setLoad(0); }
  syncStateBar();
  shot = null;
  applyCameraAt(t);
  if (seekMode) { applyTime(t); renderOnce(0, true); }
  return state();
}
function setShot(o) {
  if (!o) { shot = null; applyCameraAt(t); return null; }
  const type = o.type || 'orbit';
  if (!['pushIn', 'orbit', 'tiltUp'].includes(type)) return null;
  shot = {
    type,
    dur: Math.max(0.1, o.dur ?? (type === 'pushIn' ? 4.5 : type === 'orbit' ? 6 : 5)),
    loop: o.loop ?? (type !== 'pushIn'),
    amount: o.amount ?? 0.055,
    amplitude: o.amplitude ?? (type === 'orbit' ? 14 : 9),
    t0: o.t0 ?? t,
  };
  post.resetTAA();
  applyCameraAt(t);
  if (seekMode) { applyTime(t); renderOnce(0, true); }
  return { ...shot };
}

// ---------- 性别 / 器官切换 ----------
function visibleOrgans() { return ORGANS.filter((o) => !organHiddenByGender(o.id, gender)); }

function setGender(g) {
  gender = g === 'male' ? 'male' : 'female';
  // 图鉴左栏隐藏异性专属器官（乳腺/子宫/宫颈 ↔ 前列腺）
  ui.rail.querySelectorAll('.rail-group').forEach((h) => {
    const cat = h.dataset.cat;
    h.textContent = cat === 'micro' ? (lang === 'en' ? 'MICRO · MECHANISM' : '微解剖与机制') : (lang === 'en' ? 'ORGANS · 26' : '宏观器官 · 26');
  });
  ui.rail.querySelectorAll('button').forEach((b) => { b.style.display = organHiddenByGender(b.dataset.id, gender) ? 'none' : ''; });
  if (organHiddenByGender(curOrganId, gender)) {
    const idx = ORGANS.findIndex((o) => o.id === curOrganId);
    for (let d = 1; d <= ORGANS.length; d++) {
      const cand = ORGANS[(idx + d) % ORGANS.length];
      if (!organHiddenByGender(cand.id, gender)) { setOrganAsync(cand.id); break; }
    }
  }
}

async function setOrganAsync(id, view) {
  const meta = ORGAN_MAP[id];
  if (!meta) return;
  if (!cache.has(id)) {
    showLoader(UI_COPY[lang].loadingOrgan(meta));
    await nextFrame();
  }
  let entry;
  try {
    entry = await ensureOrganAsync(id);
  } catch (err) {
    console.error(err);
    ui.loader.classList.remove('done');
    ui.loaderText.textContent = UI_COPY[lang].loadFail(err && err.message ? err.message : err);
    return;
  }
  curOrganId = id;
  post.resetTAA();
  for (const c of cache.values()) c.group.visible = c.id === id;
  updateHeader(meta, id);
  if (view && (VIEW_DEFS[view] || PORTRAIT_VIEWS.includes(view))) galleryView = view;
  onOrganShown(entry);
  applyView();
  hideLoader();
  perfWinT = 0; perfWinN = 0; perfSlow = 0; // 切器官的编译卡顿不计入自适应判据
  window.__ready = true;
}

// ---------- 动效（idle 呼吸 / 心跳；全部为 t 的纯函数） ----------
function animateModels(time) {
  const e = cache.get(curOrganId);
  if (!e || !e.group.visible) return;
  const ph = e.phase;
  if (e.meta && typeof e.meta.updateState === 'function') {
    e.meta.updateState(e.group, time, load);
  }
  if (e.meta && typeof e.meta.update === 'function') {
    e.meta.update(e.group, time, load);
    e.group.rotation.y = Math.sin(time * 0.28 + ph * 0.3) * 0.028;
    e.group.rotation.z = 0;
    e.group.position.y = Math.sin(time * 0.65 + ph) * 0.008 * e.radius;
  } else if (e.id === 'heart') {
    const bpm = 62 + 52 * load;
    const beat = beatWave(time, bpm);
    const strength = (fx && fx.mech.beat) ? fx.mech.beat.strength : 1;
    const amp = (0.9 + 0.35 * (strength - 1)) * (1 + 0.55 * load);
    const sx = 1 + 0.011 * amp * beat;
    const sy = 1 + 0.024 * amp * beat;
    e.group.scale.set(sx, sy, sx);
    e.group.rotation.y = Math.sin(time * 0.34) * 0.035;
    e.group.rotation.z = 0;
    e.group.position.y = Math.sin(time * 0.62) * 0.012 * e.radius;
  } else {
    const sp = 1.55 + 0.9 * load;
    const br = Math.sin(time * sp + ph);
    const br2 = Math.sin(time * sp + ph + 0.8);
    const amp = 0.011 + 0.003 * load;
    const s = 1 + amp * br;
    e.group.scale.set(s, 1 + amp * 0.85 * br2, s);
    e.group.rotation.y = Math.sin(time * 0.36 + ph * 0.3) * 0.035;
    e.group.rotation.z = Math.sin(time * 0.27 + 1.0 + ph) * 0.008;
    e.group.position.y = br2 * 0.010 * e.radius;
  }
  e.group.updateMatrixWorld(true);
}

function applyTime(time) {
  animateModels(time);
  if (fx) fx.update(time);
  if (shot) applyCameraAt(time);
}

function updateStatsText() {
  const e = cache.get(curOrganId);
  const tris = e ? e.tris : 0, ms = e ? e.buildMs : 0;
  ui.stats.textContent = UI_COPY[lang].stats(fps.toFixed(0), renderer.info.render.calls, tris, ms.toFixed(0));
}

// ---------- 渲染 / 确定性时间轴 ----------
function emitFrame(time) {
  if (!frameCbs.length) return;
  const st = state();
  for (const cb of frameCbs) {
    try { cb(time, st); } catch (err) { console.error(err); }
  }
}
function renderOnce(dt = 0, deterministic = false) {
  renderer.info.reset();
  renderer.shadowMap.needsUpdate = true; // 每帧只更新一次阴影贴图（TAA 场景渲染与 N8AO 深度渲染共享）
  post.render(dt, deterministic || dt === 0);
  emitFrame(t);
}
function onFrame(cb) {
  if (typeof cb !== 'function') return () => {};
  frameCbs.push(cb);
  return () => { const i = frameCbs.indexOf(cb); if (i >= 0) frameCbs.splice(i, 1); };
}
function seek(time) {
  t = +time || 0;
  seekMode = true;
  controls.enabled = false;
  controls.autoRotate = false;
  applyTime(t);
  renderOnce(0, true);
  updateOverlay(true);
  return state();
}
function play() {
  if (!seekMode) return state();
  seekMode = false;
  controls.enabled = true;
  lastNow = performance.now();
  lastInteract = t;
  return state();
}
function pause() {
  seekMode = true;
  controls.enabled = false;
  controls.autoRotate = false;
  return state();
}

function setStyle(s) {
  const next = s === 'clinical' ? 'clinical' : 'vinyl';
  setOrganicStyle(next);
  if (ui.styleToggle) {
    ui.styleToggle.textContent = next === 'clinical' ? (lang === 'zh' ? '临床 PBR' : 'Clinical') : (lang === 'zh' ? '软胶风' : 'Vinyl');
    ui.styleToggle.classList.toggle('on', next === 'clinical');
  }
  if (ui.metaStyle) {
    ui.metaStyle.textContent = next === 'clinical'
      ? (lang === 'zh' ? '风格 B · 医学影棚湿润 PBR · 物理光感次表面散射' : 'Style B · Clinical Studio Wet PBR · Light-aware SSS')
      : UI_COPY[lang].metaStyle;
  }
  post.resetTAA();
  if (seekMode) renderOnce(0, true);
  return next;
}

function setDebugMode(mode) {
  const next = mode === 'clay' ? 'clay' : 'off';
  setOrganicDebugMode(next);
  const isClay = next === 'clay';
  post.setClayMode(isClay);
  if (isClay) {
    // 纯中性影棚雕塑光，杜绝暖黄/暖红染色污染 Clay 素模
    key.color.set('#ffffff');
    hemi.color.set('#f6f8fa'); hemi.groundColor.set('#c8c8c8');
    rim.color.set('#f2f4f8');
    fill.color.set('#e8edf5');
    backFill.color.set('#f0f3f7');
  } else {
    const L = LIGHT_GALLERY;
    key.color.set(L.key.c);
    hemi.color.set(L.hemi.sky); hemi.groundColor.set(L.hemi.ground);
    rim.color.set(L.rim.c);
    fill.color.set(L.fill.c);
    backFill.color.set(L.backFill.c);
  }
  post.resetTAA();
  if (seekMode) renderOnce(0, true);
  return next;
}

function state() {
  return {
    organ: curOrganId,
    view: galleryView, portrait, bg: bgMode, quality, gender, lang,
    style: getOrganicStyle(), debug: getOrganicDebugMode(),
    load: +load.toFixed(3),
    activeEffects: fx ? fx.activeNames() : [],
    anchors: cache.get(curOrganId)?.anchors ? cache.get(curOrganId).anchors.length : 0,
    shot: shot ? { ...shot } : null,
    t: +t.toFixed(3),
    playing: !seekMode,
    ready: !!window.__ready,
    stage: { w: stage.w, h: stage.h, dpr: renderer.getPixelRatio(), scale: +renderScale.toFixed(3) },
    fit: lastFit,
  };
}

// ---------- 初始化 ----------
function buildUI() {
  let prevCat = null;
  ORGANS.forEach((meta, i) => {
    const cat = meta.category === 'micro' ? 'micro' : 'organ';
    if (cat !== prevCat) {
      const h = document.createElement('div');
      h.className = 'rail-group';
      h.dataset.cat = cat;
      h.textContent = cat === 'micro' ? (lang === 'en' ? 'MICRO · MECHANISM' : '微解剖与机制') : (lang === 'en' ? 'ORGANS · 26' : '宏观器官 · 26');
      ui.rail.appendChild(h);
      prevCat = cat;
    }
    const b = document.createElement('button');
    b.dataset.id = meta.id;
    b.innerHTML = `<i>${String(i + 1).padStart(2, '0')}</i><span>${meta.name}</span>`;
    b.addEventListener('click', () => setOrganAsync(meta.id));
    ui.rail.appendChild(b);
  });
  ui.nav.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
    galleryView = b.dataset.view;
    applyView();
  }));
  if (ui.langToggle) ui.langToggle.addEventListener('click', () => { applyLang(lang === 'en' ? 'zh' : 'en'); setStyle(getOrganicStyle()); });
  if (ui.styleToggle) ui.styleToggle.addEventListener('click', () => setStyle(getOrganicStyle() === 'clinical' ? 'vinyl' : 'clinical'));
  if (ui.stateRange) ui.stateRange.addEventListener('input', (ev) => setLoad(ev.target.value));
  if (ui.stateLink) ui.stateLink.addEventListener('click', () => { const target = ui.stateLink.dataset.target; if (target) setOrganAsync(target); });
  controls.addEventListener('start', () => { lastInteract = t; controls.autoRotate = false; });
  canvas.addEventListener('dblclick', () => { galleryView = 'front'; applyView(); });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'h' || e.key === 'H') app.classList.toggle('ui-hidden');
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const keys = Object.keys(VIEW_DEFS);
      const i = keys.indexOf(galleryView);
      galleryView = keys[(i + (e.key === 'ArrowRight' ? 1 : -1) + keys.length) % keys.length];
      applyView();
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      const list = visibleOrgans();
      const i = list.findIndex((o) => o.id === curOrganId);
      const ni = (i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length;
      setOrganAsync(list[ni].id);
    }
  });
  window.addEventListener('resize', () => {
    layoutStage();
    applyView();
  });
}

const SHADOW_SIZE = { high: 2048, balanced: 1024, low: 512 };
function setQuality(q) {
  quality = q === 'low' ? 'low' : q === 'high' ? 'high' : 'balanced';
  const ss = SHADOW_SIZE[quality];
  key.shadow.mapSize.set(ss, ss);
  if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; }
  post.setAOQuality(quality);
  post.resetTAA();
  layoutStage();
  if (seekMode) renderOnce(0, true);
  return quality;
}

// 按 GPU 自动选档：软件光栅 → low；Intel/移动端集成 GPU → balanced；独显 / Apple Silicon → high
function detectQualityTier() {
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') : String(gl.getParameter(gl.RENDERER) || '');
    if (/swiftshader|llvmpipe|softpipe|basic render/i.test(name)) return 'low';
    if (/intel|uhd graphics|hd graphics|iris|mali|adreno|powervr/i.test(name)) return 'balanced';
  } catch (_) { /* 取不到 GPU 信息时按 high 处理 */ }
  return 'high';
}

function setPortrait(on) {
  portrait = !!on;
  layoutStage();
  applyView();
  return portrait;
}

async function setPortraitPreset(organId, preset = 'hero') {
  // 支持 setPortraitPreset('hero') 单参形式
  if (!ORGAN_MAP[organId] && PORTRAIT_VIEWS.includes(organId)) { preset = organId; organId = curOrganId; }
  if (!PORTRAIT_VIEWS.includes(preset)) return false;
  const targetId = organId && ORGAN_MAP[organId] ? organId : curOrganId;
  if (!portrait) setPortrait(true);
  if (targetId !== curOrganId) await setOrganAsync(targetId, preset);
  else { galleryView = preset; applyView(); }
  return true;
}

const api = {
  organs: ORGANS.map((o) => o.id),
  organNames: Object.fromEntries(ORGANS.map((o) => [o.id, o.name])),
  views: Object.keys(VIEW_DEFS),
  portraitViews: PORTRAIT_VIEWS,
  viewLabels: VIEW_LABELS,
  camera, scene, renderer,
  setOrganAsync,
  setOrgan(id, view) { return setOrganAsync(id, view); },
  setView(v) {
    if (VIEW_DEFS[v] || PORTRAIT_VIEWS.includes(v)) { galleryView = v; applyView(); }
  },
  setPortrait,
  setPortraitPreset,
  setGender,
  setLang: applyLang,
  lang: () => lang,
  hideUI() { app.classList.add('ui-hidden'); },
  showUI() { app.classList.remove('ui-hidden'); },
  setAutoRotate(v) { controls.autoRotate = !!v; },
  // 相机
  setCameraPose({ pos, target, fov } = {}) {
    if (pos) camera.position.set(pos[0], pos[1], pos[2]);
    if (target) controls.target.set(target[0], target[1], target[2]);
    if (fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
    camera.up.set(0, 1, 0);
    camera.lookAt(controls.target);
    camera.updateMatrixWorld(true);
    lastInteract = t;
    controls.autoRotate = false;
    visDirty = true;
    post.resetTAA();
    if (seekMode) { renderOnce(0, true); updateOverlay(true); }
    return api.getCameraPose();
  },
  getCameraPose() {
    return { pos: camera.position.toArray(), target: controls.target.toArray(), fov: camera.fov };
  },
  // 锚点 / 标注
  getAnchors() {
    return anchorsForCurrent(true).map((a) => ({
      id: a.id, name: a.name,
      x: +a.x.toFixed(2), y: +a.y.toFixed(2),
      nx: +a.nx.toFixed(5), ny: +a.ny.toFixed(5),
      world: [+a.world.x.toFixed(4), +a.world.y.toFixed(4), +a.world.z.toFixed(4)],
      visible: !!(a.visible && a.inFrame), inFrame: !!a.inFrame, occluded: !a.visible,
    }));
  },
  showAnchors(v) { overlay.setShowDots(!!v); updateOverlay(true); return overlay.showDots; },
  showLabels(mode) { overlay.setLabels(mode || false); updateOverlay(true); return overlay.labelMode; },
  // 负荷表达层
  setLoad,
  trigger,
  reset,
  // 时间轴
  seek,
  setTime: seek,
  play,
  pause,
  onFrame,
  // 运镜
  setShot,
  // 质量 / 风格 / 背景
  setQuality,
  setStyle,
  setDebugMode,
  setBackground(mode2) {
    const b = String(mode2 || 'default').toLowerCase();
    if (b === 'transparent') return false; // 透明底需在加载时以 ?bg=transparent 开启（renderer alpha）
    if (b === 'default') { bgMode = 'default'; bgColor = null; }
    else if (/^#?[0-9a-f]{6}$/.test(b)) { bgMode = '#' + b.replace('#', ''); bgColor = new THREE.Color(bgMode); }
    else return false;
    applyBackdrop();
    return bgMode;
  },
  state,
  stage() { return { w: stage.w, h: stage.h, dpr: renderer.getPixelRatio(), portrait }; },
  stats() {
    return {
      organ: curOrganId, view: galleryView, gender,
      portrait, bg: bgMode, quality,
      fps: +fps.toFixed(1), calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
      built: [...cache.keys()],
      organTris: cache.get(curOrganId)?.tris,
      organBuildMs: Math.round(cache.get(curOrganId)?.buildMs ?? 0),
      stage: { w: stage.w, h: stage.h, dpr: renderer.getPixelRatio(), scale: +renderScale.toFixed(3) },
      worker: pool ? !pool.broken : false,
    };
  },
  details() {
    return Object.fromEntries([...cache].map(([id, e]) => [id, { name: e.meta.name, tris: e.tris, buildMs: +e.buildMs.toFixed(0) }]));
  },
};

async function init() {
  buildUI();
  applyLang(lang);
  window.__organLab = api;
  applyGalleryScene();
  if (Q.get('ui') === '0') app.classList.add('ui-hidden');
  if (bgMode === 'transparent') document.documentElement.classList.add('bg-transparent');
  const qg = Q.get('gender');
  if (qg === 'male' || qg === 'female') setGender(qg);
  setQuality(Q.get('quality') || detectQualityTier());
  if (Q.get('anchors') === '1') overlay.setShowDots(true);
  if (Q.get('style') === 'clinical') setStyle('clinical'); else setStyle('vinyl');
  if (Q.get('debug') === 'clay') setDebugMode('clay');
  const ql = Q.get('labels');
  if (ql === '1') overlay.setLabels(true);
  else if (ql) overlay.setLabels(ql.split(',').map((s) => s.trim()).filter(Boolean));
  if (Q.has('load')) setLoad(parseFloat(Q.get('load')));
  const qo = Q.get('organ') || 'heart';
  const qv = Q.get('view');
  showLoader(UI_COPY[lang].loadingDefault);
  await nextFrame();
  await setOrganAsync(ORGAN_MAP[qo] ? qo : 'heart', qv || galleryView);
  const qs = Q.get('shot');
  if (qs) {
    const so = { type: qs, t0: Q.has('t0') ? parseFloat(Q.get('t0')) : 0 };
    if (Q.has('dur')) so.dur = parseFloat(Q.get('dur'));
    if (Q.has('amp')) so.amplitude = parseFloat(Q.get('amp'));
    if (Q.has('amount')) so.amount = parseFloat(Q.get('amount'));
    if (Q.has('loop')) so.loop = Q.get('loop') !== '0';
    setShot(so);
  }
  if (Q.has('t')) seek(parseFloat(Q.get('t')) || 0);
  readyPending = true;
}

function frame() {
  requestAnimationFrame(frame);
  const now = performance.now();
  const rawDt = (now - lastNow) / 1000;
  const dt = Math.min(0.05, rawDt);
  lastNow = now;
  // 自适应分辨率：balanced 档连续两个 36 帧窗口平均帧间隔 > 18.5 ms（明显掉帧）才降像素比
  if (ADAPTIVE_DPR && quality === 'balanced' && !seekMode && rawDt > 0 && rawDt < 0.25) {
    perfWinT += rawDt; perfWinN++;
    if (perfWinN >= 36) {
      const avg = perfWinT / perfWinN;
      perfWinT = 0; perfWinN = 0;
      if (avg > 0.0185) perfSlow++; else perfSlow = 0;
      if (perfSlow >= 2 && renderScale > RENDER_SCALE_MIN + 1e-3 && now >= perfHoldUntil) {
        // 步进 0.85；若设备像素比低于档位上限导致这一步没有真正改变像素比，就继续再降，避免空转
        const tierCapNow = Math.min(dprCap, 1.5);
        const curDpr = renderer.getPixelRatio();
        let next = renderScale;
        for (let i = 0; i < 3; i++) {
          next = Math.max(RENDER_SCALE_MIN, next * 0.85);
          const eff = Math.min(window.devicePixelRatio || 1, tierCapNow * next);
          if (eff < curDpr - 1e-3) break;
        }
        renderScale = next;
        perfSlow = 0;
        perfHoldUntil = now + 900;
        layoutStage();
      }
    }
  }
  // 暂停 / 确定性出图（seekMode）时不在 RAF 里重绘：画面由 seek / trigger / setCameraPose / applyView 等显式触发，
  // 否则实时 TAA 会覆盖刚累积好的确定性帧，导致同一 t 的导出结果随等待帧数漂移。
  if (!seekMode) {
    t += dt;
    if (shot) applyCameraAt(t);
    animateModels(t);
    if (fx) fx.update(t);
    if (!controls.autoRotate && t - lastInteract > 7 && !shot) controls.autoRotate = true;
    if (!shot) controls.update();
    renderOnce(dt);
    updateOverlay();
    frames++; fpsT += dt;
    if (fpsT >= 0.5) { fps = frames / fpsT; frames = 0; fpsT = 0; updateStatsText(); }
    if (readyPending && ui.loader.classList.contains('done')) {
      readyFrames++;
      if (readyFrames === 3) { window.__ready = true; readyPending = false; }
    }
  } else if (readyPending && ui.loader.classList.contains('done')) {
    // 初始即 ?t= 直达静态帧时也要正常就绪
    window.__ready = true; readyPending = false;
  }
}

frame();
init().catch((err) => {
  console.error(err);
  ui.loader.classList.remove('done');
  ui.loaderText.textContent = UI_COPY[lang].loadFail(err && err.message ? err.message : err);
});