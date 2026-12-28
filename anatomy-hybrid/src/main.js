import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { makeStudioEnv } from './lib/studioEnv.js';
import { PrebakedStore } from './lib/prebaked.js';
import { ORGANS, ORGANS_FEMALE, resolveOrganId } from './placements.js';
import { initLoadRig, updateLoadRig, beatWave } from './lib/loadRig.js';

const Q = new URLSearchParams(location.search);
const SEX = Q.get('sex') === 'female' ? 'female' : 'male';
const ACTIVE = SEX === 'female' ? ORGANS_FEMALE : ORGANS;
const creditInlineText = document.getElementById('creditInlineText');
if (creditInlineText) {
  creditInlineText.textContent = SEX === 'female'
    ? '人体：HuBMAP HRA + BoneHub/VHF（CC BY 4.0），经 Anatomy Studio（MIT）处理 · 器官：Haola Organ Lab'
    : '人体：BodyParts3D © DBCLS（CC BY 4.0），经 Anatomy Studio（MIT）处理 · 器官：Haola Organ Lab';
}
const canvas = document.getElementById('c');
const clamp01 = (v) => Math.max(0, Math.min(1, +v || 0));
const easeInOutCubic = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.setClearColor(0x000000, 0);

const scene = new THREE.Scene();
const CENTER = new THREE.Vector3(0, 0.95, 0);
const FULL_POS = new THREE.Vector3(0.85, 1.32, 3.72);
const camera = new THREE.PerspectiveCamera(28, window.innerWidth / window.innerHeight, 0.03, 60);
camera.position.copy(FULL_POS);

let studioEnv = null;
try {
  studioEnv = makeStudioEnv(renderer);
  scene.environment = studioEnv;
  scene.environmentIntensity = 0.45;
} catch (err) {
  console.warn('studio env unavailable', err);
}

// 与 Organ Lab 画廊同款四点影棚布光（方向相对人体中心）
const LIGHTS = [
  ['#fff6ea', 2.55, [-3.8, 4.75, 6.8]],   // key
  ['#ffe4d2', 1.05, [5.2, 2.55, -5.0]],   // rim
  ['#d4e6ff', 0.65, [5.0, -2.05, 4.6]],   // fill
  ['#eaf2ff', 1.72, [-3.2, 3.15, -6.6]],  // backFill
];
for (const [c, i, p] of LIGHTS) {
  const l = new THREE.DirectionalLight(c, i);
  l.position.set(CENTER.x + p[0] * 0.35, CENTER.y + p[1] * 0.35, CENTER.z + p[2] * 0.35);
  l.target.position.copy(CENTER);
  scene.add(l, l.target);
}
scene.add(new THREE.HemisphereLight('#f4f8ff', '#dccbc0', 0.80));

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.target.copy(CENTER);
controls.minDistance = 0.25;
controls.maxDistance = 9;
controls.autoRotateSpeed = 0.55;
controls.autoRotate = Q.get('rot') === '1';

// ---------- 人体层（Anatomy Studio）----------
const bodyMat = {
  skeleton: new THREE.MeshPhysicalMaterial({
    color: '#efe3cc', roughness: 0.6, metalness: 0, clearcoat: 0.12, clearcoatRoughness: 0.6,
    transparent: true, opacity: 0.2, depthWrite: true,
  }),
  ribs: new THREE.MeshPhysicalMaterial({
    color: '#efe3cc', roughness: 0.6, metalness: 0, clearcoat: 0.12, clearcoatRoughness: 0.6,
    transparent: true, opacity: 0.2, depthWrite: true,
  }),
  glass: new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, side: THREE.FrontSide,
    uniforms: {
      uColor: { value: new THREE.Color('#9fd0ff') },
      uBase: { value: 0.028 }, uStrength: { value: 0.62 }, uPower: { value: 2.1 },
    },
    vertexShader: /* glsl */`
      varying vec3 vN; varying vec3 vV;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; uniform float uBase; uniform float uStrength; uniform float uPower;
      varying vec3 vN; varying vec3 vV;
      void main() {
        float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), uPower);
        float a = clamp(uBase + f * uStrength, 0.0, 1.0);
        gl_FragColor = vec4(uColor, a);
        #include <colorspace_fragment>
      }`,
  }),
};
let skinMesh = null;
let skeletonMesh = null;
let ribsMesh = null;
let bodyMode = Q.get('body') || 'both';
let skeletonBase = 0.2;
let ribsFactor = 1;      // 前侧骨骼（肋骨/胸骨/肋软骨）淡出系数 0..1
let ribsTarget = 1;
let skeletonFactor = 1;  // 整体背景骨架淡出系数（聚焦脊柱/关节/股骨时降低）
let skeletonTarget = 1;
const ribsOverride = Q.has('frontRibs') ? clamp01(Q.get('frontRibs')) : null;
// 聚焦以下器官时，前侧骨头自动淡出，避免肋骨条纹挡住器官
const RIB_FADE_ORGANS = new Set(['heart', 'lungs', 'esophagus', 'liver', 'gallbladder', 'stomach', 'spleen', 'pancreas', 'kidneys', 'breasts']);
// 聚焦 Organ Lab 骨骼类模型时淡化背景骨架，避免双骨叠加
const BONE_FOCUS = new Set(['spine', 'joint', 'bone']);

function applyBodyMaterials() {
  const showGlass = bodyMode === 'both' || bodyMode === 'glass';
  const showSk = bodyMode === 'both' || bodyMode === 'skeleton';
  if (skinMesh) skinMesh.visible = showGlass;
  if (skeletonMesh) { skeletonMesh.visible = showSk; skeletonMesh.material.opacity = skeletonBase * skeletonFactor; }
  if (ribsMesh) {
    const f = ribsOverride !== null ? ribsOverride : ribsFactor;
    const op = skeletonBase * skeletonFactor * f;
    ribsMesh.material.opacity = op;
    ribsMesh.visible = showSk && op > 0.002;
  }
}

async function loadBody() {
  const suffix = SEX === 'female' ? '-female' : '';
  const meta = await (await fetch(`/body/body${suffix}.json`)).json();
  const bin = await (await fetch(`/body/body${suffix}.bin`)).arrayBuffer();
  const makeGeo = (g) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bin, g.pos, g.vcount * 3), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Int16Array(bin, g.nor, g.vcount * 3), 3, true));
    geo.setIndex(new THREE.BufferAttribute(new Uint32Array(bin, g.idx, g.icount), 1));
    geo.computeBoundingSphere();
    return geo;
  };
  skinMesh = new THREE.Mesh(makeGeo(meta.groups.skin), bodyMat.glass);
  skinMesh.renderOrder = 10;
  scene.add(skinMesh);
  skeletonMesh = new THREE.Mesh(makeGeo(meta.groups.skeleton), bodyMat.skeleton);
  skeletonMesh.renderOrder = 1;
  scene.add(skeletonMesh);
  if (meta.groups.ribsFront) {
    ribsMesh = new THREE.Mesh(makeGeo(meta.groups.ribsFront), bodyMat.ribs);
    ribsMesh.renderOrder = 1;
    scene.add(ribsMesh);
  }
}

// ---------- 器官层（Organ Lab 预烘焙）----------
const store = new PrebakedStore('/prebaked/');
const organGroups = new Map(); // display id -> [wrapper, ...]
const organRoots = new Map();  // display id -> organ-lab root group（用于 load 动效）
const organBoxes = new Map();  // display id -> Box3

async function loadOrgans() {
  const tasks = [];
  for (const o of ACTIVE) {
    const parts = o.parts || [o];
    const wrappers = [];
    for (const p of parts) {
      tasks.push(store.get(o.organ).then((res) => {
        const root = res.group;
        const wrap = new THREE.Group();
        wrap.add(root);
        const r = (p.rot || [0, 0, 0]).map((d) => (d * Math.PI) / 180);
        wrap.rotation.set(r[0], r[1], r[2]);
        const sc = Array.isArray(p.scale) ? p.scale : [p.scale, p.scale, p.scale];
        wrap.scale.set((p.mirror ? -1 : 1) * sc[0], sc[1], sc[2]);
        wrap.position.set(...p.pos);
        root.userData.baseScale = root.scale.clone();
        root.traverse((m) => {
          if (!m.isMesh) return;
          m.material = m.material.clone();
          if (p.mirror) m.material.side = THREE.DoubleSide;
          m.userData.orig = {
            transparent: m.material.transparent, opacity: m.material.opacity, depthWrite: m.material.depthWrite,
            color: m.material.color ? m.material.color.getHex() : 0xffffff,
            emissive: m.material.emissive ? m.material.emissive.getHex() : 0,
            emissiveIntensity: m.material.emissiveIntensity ?? 1,
          };
          m.frustumCulled = false;
        });
        // P1 生理/负荷叠加层（脂肪肝 / 肺动脉高压联动）
        if (['liver', 'heart', 'lungs'].includes(o.organ) && !root.userData.loadRigInit) {
          initLoadRig(o.organ, root);
          root.userData.loadRigInit = true;
          organRoots.set(o.id, root);
        }
        scene.add(wrap);
        wrappers.push(wrap);
      }));
    }
    organGroups.set(o.id, wrappers);
  }
  await Promise.all(tasks);
  for (const o of ACTIVE) {
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3();
    for (const w of organGroups.get(o.id)) box.expandByObject(w);
    organBoxes.set(o.id, box);
  }
}

// ---------- 多器官状态（健康地图）----------
// ?states=liver:warn,lungs:warn,heart:ok&dimOthers=0.12
// state 取值：ok（青绿微光）| warn（暖琥珀，提示关注）| alert（珊瑚橙，重点提示）——不表现病灶，不用异常红
const STATE_DEF = {
  ok: { color: 0x2fe0a0, tint: '#6bffc2', aura: 0.1, intensity: 0.03 },
  warn: { color: 0xff9d2e, tint: '#ffb347', aura: 0.18, intensity: 0.05 },
  alert: { color: 0xff6a35, tint: '#ff7a50', aura: 0.25, intensity: 0.08 },
};
let _auraTex = null;
function auraTexture() {
  if (_auraTex) return _auraTex;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0.0, 'rgba(255,255,255,0.5)');
  grad.addColorStop(0.3, 'rgba(255,255,255,0.26)');
  grad.addColorStop(0.62, 'rgba(255,255,255,0.08)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  _auraTex = new THREE.CanvasTexture(c);
  _auraTex.colorSpace = THREE.SRGBColorSpace;
  return _auraTex;
}
const organAuras = new Map();
function getAura(id) {
  if (organAuras.has(id)) return organAuras.get(id);
  const box = organBoxes.get(id);
  if (!box) return null;
  const c = box.getCenter(new THREE.Vector3());
  const sz = box.getSize(new THREE.Vector3());
  const maxD = Math.max(sz.x, sz.y, sz.z);
  const mat = new THREE.SpriteMaterial({ map: auraTexture(), transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, opacity: 0.5 });
  const sp = new THREE.Sprite(mat);
  sp.position.copy(c);
  sp.scale.set(maxD * 1.75, maxD * 1.75, 1);
  sp.renderOrder = 3;
  sp.visible = false;
  scene.add(sp);
  organAuras.set(id, sp);
  return sp;
}
let organStates = {};
let dimOthers = 0;

function normalizeOrWarn(raw, ctx = 'organ') {
  const id = resolveOrganId(raw, ACTIVE);
  if (!id && raw) {
    console.warn(`[hybrid] 未知或当前性别不支持的器官 ${ctx}="${raw}" (sex=${SEX})。可用 ID: ${ACTIVE.map((o) => o.id).join(', ')}`);
  }
  return id;
}

function parseStates(input) {
  const out = {};
  if (!input) return out;
  if (typeof input === 'string') {
    for (const seg of input.split(',')) {
      const [rawK, v] = seg.split(':').map((x) => (x || '').trim());
      const k = normalizeOrWarn(rawK, 'states');
      const st = (v || '').toLowerCase();
      if (k && k !== 'all' && STATE_DEF[st]) out[k] = st;
    }
  } else if (typeof input === 'object') {
    for (const [rawK, v] of Object.entries(input)) {
      const k = normalizeOrWarn(rawK, 'states');
      const st = String(v).toLowerCase();
      if (k && k !== 'all' && STATE_DEF[st]) out[k] = st;
    }
  }
  return out;
}

function applyStates() {
  const any = Object.keys(organStates).length > 0;
  for (const o of ACTIVE) {
    const st = organStates[o.id];
    const aura = getAura(o.id);
    if (aura) {
      if (st) { aura.visible = true; aura.material.color.setHex(STATE_DEF[st].color); aura.material.opacity = STATE_DEF[st].aura; }
      else aura.visible = false;
    }
    for (const wrap of organGroups.get(o.id) || []) {
      wrap.traverse((m) => {
        if (!m.isMesh || !m.userData.orig) return;
        const mat = m.material;
        const orig = m.userData.orig;
        if (mat.color) mat.color.setHex(orig.color);
        if (st) {
          mat.transparent = orig.transparent; mat.opacity = orig.opacity; mat.depthWrite = orig.depthWrite;
          if (mat.color) mat.color.lerp(new THREE.Color(STATE_DEF[st].tint), 0.7);
          mat.emissive.setHex(STATE_DEF[st].color); mat.emissiveIntensity = STATE_DEF[st].intensity;
        } else if (any && dimOthers < 1) {
          mat.transparent = true; mat.opacity = dimOthers; mat.depthWrite = false;
          mat.emissive.setHex(orig.emissive); mat.emissiveIntensity = orig.emissiveIntensity;
        } else {
          mat.transparent = orig.transparent; mat.opacity = orig.opacity; mat.depthWrite = orig.depthWrite;
          mat.emissive.setHex(orig.emissive); mat.emissiveIntensity = orig.emissiveIntensity;
        }
        mat.needsUpdate = true;
      });
    }
  }
}

function setStates(states, dim) {
  organStates = parseStates(states);
  if (dim !== undefined) dimOthers = clamp01(dim);
  applyStates();
}

// ---------- 负荷（P1：脂肪肝 / 心跳 / 肺循环联动）----------
let load = clamp01(Q.get('load') || 0);
const frozenTime = Q.has('time');
let simT = frozenTime ? +Q.get('time') || 0 : 0;

function setLoad(v) {
  load = clamp01(v);
  const r = document.getElementById('loadRange');
  if (r) r.value = String(Math.round(load * 100));
  const vv = document.getElementById('loadVal');
  if (vv) vv.textContent = Math.round(load * 100) + '%';
}

function updateAnimated(t) {
  for (const o of ACTIVE) {
    const root = organRoots.get(o.id);
    if (!root) continue;
    updateLoadRig(o.id, root, t, load);
    const b = root.userData.baseScale || { x: 1, y: 1, z: 1 };
    if (o.id === 'heart') {
      const beat = beatWave(t, 62 + 52 * load);
      const amp = 1 + 0.55 * load;
      const sx = 1 + 0.011 * amp * beat;
      const sy = 1 + 0.024 * amp * beat;
      root.scale.set(b.x * sx, b.y * sy, b.z * sx);
    } else if (o.id === 'lungs') {
      const sp = 1.55 + 0.9 * load;
      const br = Math.sin(t * sp);
      const br2 = Math.sin(t * sp + 0.8);
      const a = 0.011 + 0.003 * load;
      root.scale.set(b.x * (1 + a * br), b.y * (1 + a * 0.85 * br2), b.z * (1 + a * br));
    }
  }
}

// ---------- 相机聚焦 & flyFullToOrgan ----------
const camAnim = { active: false, t0: 0, dur: 700, fromPos: new THREE.Vector3(), toPos: new THREE.Vector3(), fromTgt: new THREE.Vector3(), toTgt: new THREE.Vector3() };
const VIEW_DIR = new THREE.Vector3(0.42, 0.2, 1).normalize();

function moveCamera(toPos, toTgt) {
  camAnim.fromPos.copy(camera.position);
  camAnim.toPos.copy(toPos);
  camAnim.fromTgt.copy(controls.target);
  camAnim.toTgt.copy(toTgt);
  camAnim.t0 = performance.now();
  camAnim.active = true;
}

function organPose(rawId) {
  const id = normalizeOrWarn(rawId, 'pose');
  const box = organBoxes.get(id);
  if (!box) return null;
  const c = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z);
  const dist = (maxDim / (2 * Math.tan((camera.fov * Math.PI) / 360))) * 1.85 + 0.08;
  return { pos: c.clone().add(VIEW_DIR.clone().multiplyScalar(dist)), tgt: c };
}

// 确定性机位曲线：全身机位 → 器官特写；t ∈ [0,1]，easeInOutCubic + 向外弧形控制点
function flyPose(id, tt) {
  const e = easeInOutCubic(clamp01(tt));
  const target = organPose(id);
  const p0 = FULL_POS, t0 = CENTER;
  const p1 = target ? target.pos : FULL_POS;
  const t1 = target ? target.tgt : CENTER;
  const ctrl = p0.clone().lerp(p1, 0.5).add(new THREE.Vector3(0, 0.10, 0.42));
  const pos = new THREE.Vector3()
    .addScaledVector(p0, (1 - e) * (1 - e))
    .addScaledVector(ctrl, 2 * (1 - e) * e)
    .addScaledVector(p1, e * e);
  const tgt = t0.clone().lerp(t1, e);
  return { pos, tgt };
}

function renderNow() {
  controls.update();
  renderer.render(scene, camera);
}

function setFly(rawId, tt) {
  const id = normalizeOrWarn(rawId, 'fly');
  if (!id || !organBoxes.has(id)) return;
  camAnim.active = false;
  const { pos, tgt } = flyPose(id, tt);
  camera.position.copy(pos);
  controls.target.copy(tgt);
  renderNow();
}

function focus(rawId) {
  const id = normalizeOrWarn(rawId, 'focus') || 'all';
  document.querySelectorAll('#chips button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.organ === id)));
  for (const o of ACTIVE) for (const w of organGroups.get(o.id)) w.visible = id === 'all' || o.id === id;
  ribsTarget = RIB_FADE_ORGANS.has(id) ? 0 : 1;
  skeletonTarget = BONE_FOCUS.has(id) ? 0.16 : 1;
  if (id === 'all') {
    moveCamera(FULL_POS.clone(), CENTER.clone());
    return;
  }
  const target = organPose(id);
  if (target) moveCamera(target.pos, target.tgt);
}

// ---------- UI ----------
const chips = document.getElementById('chips');
const chipList = [{ id: 'all', zh: '全身' }, ...ACTIVE.map((o) => ({ id: o.id, zh: o.zh }))];
chips.innerHTML = chipList.map((c) => `<button data-organ="${c.id}" aria-pressed="${c.id === 'all'}">${c.zh}</button>`).join('');
chips.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => focus(b.dataset.organ)));

function setBody(mode) {
  bodyMode = mode;
  document.querySelectorAll('#bodySeg button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.body === mode)));
  applyBodyMaterials();
}
document.querySelectorAll('#bodySeg button').forEach((b) => b.addEventListener('click', () => setBody(b.dataset.body)));

function setBg(bg) {
  document.body.dataset.bg = bg;
  document.querySelectorAll('#bgSeg button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.bg === bg)));
  const dark = bg === 'dark' || bg === 'transparent';
  bodyMat.glass.uniforms.uColor.value.set(dark ? '#9fd0ff' : '#5f7b93');
  bodyMat.glass.uniforms.uBase.value = dark ? 0.028 : 0.022;
  bodyMat.glass.uniforms.uStrength.value = dark ? 0.62 : 0.5;
  skeletonBase = dark ? 0.2 : 0.18;
  applyBodyMaterials();
}
document.querySelectorAll('#bgSeg button').forEach((b) => b.addEventListener('click', () => setBg(b.dataset.bg)));

const rotBtn = document.getElementById('rotBtn');
function setRot(on) {
  controls.autoRotate = on;
  rotBtn.setAttribute('aria-pressed', String(on));
}
rotBtn.addEventListener('click', () => setRot(!controls.autoRotate));

const loadRange = document.getElementById('loadRange');
if (loadRange) loadRange.addEventListener('input', (e) => setLoad((+e.target.value) / 100));

// 性别切换：?sex=male|female（重新加载身体层与器官集）
document.querySelectorAll('#sexSeg button').forEach((b) => {
  b.setAttribute('aria-pressed', String(b.dataset.sex === SEX));
  b.addEventListener('click', () => {
    if (b.dataset.sex === SEX) return;
    const q = new URLSearchParams(location.search);
    if (b.dataset.sex === 'female') q.set('sex', 'female'); else q.delete('sex');
    for (const k of ['organ', 'fly', 'solo', 't', 'states', 'dimOthers']) q.delete(k);
    location.search = q.toString();
  });
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- 启动 ----------
if (Q.get('ui') === '0') document.body.dataset.ui = '0';
setBg(Q.get('bg') || 'dark');
setRot(Q.get('rot') === '1');
setLoad(load);
if (Q.get('states')) {
  organStates = parseStates(Q.get('states'));
  dimOthers = Q.has('dimOthers') ? clamp01(Q.get('dimOthers')) : 0.12;
} else if (Q.has('dimOthers')) {
  dimOthers = clamp01(Q.get('dimOthers'));
}

let lastFrameT = 0;
function animate(now) {
  requestAnimationFrame(animate);
  const dt = lastFrameT ? Math.min(0.1, (now - lastFrameT) / 1000) : 0.016;
  lastFrameT = now;
  if (camAnim.active) {
    const k = Math.min(1, (now - camAnim.t0) / camAnim.dur);
    const e = easeInOutCubic(k);
    camera.position.lerpVectors(camAnim.fromPos, camAnim.toPos, e);
    controls.target.lerpVectors(camAnim.fromTgt, camAnim.toTgt, e);
    if (k >= 1) camAnim.active = false;
  }
  if ((ribsOverride === null && Math.abs(ribsFactor - ribsTarget) > 0.001) || Math.abs(skeletonFactor - skeletonTarget) > 0.001) {
    if (ribsOverride === null && Math.abs(ribsFactor - ribsTarget) > 0.001) {
      ribsFactor += (ribsTarget - ribsFactor) * Math.min(1, dt * 9);
      if (Math.abs(ribsFactor - ribsTarget) <= 0.001) ribsFactor = ribsTarget;
    }
    if (Math.abs(skeletonFactor - skeletonTarget) > 0.001) {
      skeletonFactor += (skeletonTarget - skeletonFactor) * Math.min(1, dt * 9);
      if (Math.abs(skeletonFactor - skeletonTarget) <= 0.001) skeletonFactor = skeletonTarget;
    }
    applyBodyMaterials();
  }
  controls.update(dt);
  const t = frozenTime ? simT : (simT += dt);
  updateAnimated(t);
  renderer.render(scene, camera);
}

(async () => {
  try {
    await Promise.all([loadBody(), loadOrgans()]);
    setBody(bodyMode);
    applyStates();
    const solo = normalizeOrWarn(Q.get('solo'), 'solo');
    if (solo && solo !== 'all') {
      for (const o of ACTIVE) for (const w of organGroups.get(o.id)) w.visible = o.id === solo;
      document.querySelectorAll('#chips button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.organ === solo)));
    }
    const flyId = normalizeOrWarn(Q.get('fly'), 'fly');
    const organId = normalizeOrWarn(Q.get('organ'), 'organ');
    if (flyId && flyId !== 'all') {
      setFly(flyId, Q.has('t') ? +Q.get('t') : 0);
    } else if (organId) {
      focus(organId);
      if (ribsOverride === null && RIB_FADE_ORGANS.has(organId)) { ribsFactor = 0; ribsTarget = 0; }
      if (BONE_FOCUS.has(organId)) { skeletonFactor = 0.16; skeletonTarget = 0.16; }
      applyBodyMaterials();
    }
    updateAnimated(simT);
    document.getElementById('loading').classList.add('done');
    requestAnimationFrame(animate);
    // 给自动化截图/导出一个稳定挂钩
    window.__hybrid = {
      focus, setBg, setBody, setRot, setLoad, setStates, setFly, renderNow,
      setFrontRibs: (v) => { ribsFactor = clamp01(v); ribsTarget = ribsFactor; applyBodyMaterials(); },
      renderer, scene, camera, controls, organBoxes, organIds: ACTIVE.map((o) => o.id), sex: SEX,
    };
    requestAnimationFrame(() => { window.__ready = true; });
  } catch (err) {
    console.error(err);
    document.getElementById('loading').textContent = '加载失败：' + (err && err.message ? err.message : err);
  }
})();
