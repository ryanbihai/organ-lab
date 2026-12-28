// 器官摆位：Organ Lab 器官（局部单位，x=解剖左+，y=上，z=前）→ Anatomy Studio 人体坐标（米）
// pos 由 "AS 目标包围盒中心 − scale × OL 包围盒中心" 自动求得，再加 offset 微调；rot 单位为度。
// 男性 ORGANS：18 器官（不含乳腺/子宫/宫颈）；女性 ORGANS_FEMALE：20 器官（不含前列腺）。
// 眼为运行时建模（未预烘焙），耳/鼻咽/口腔/淋巴结及 4 个微观载体暂仅在 organ-lab / 07 包中提供。
export const ORGANS = [
  {
    id: 'brain', zh: '脑', en: 'Brain', organ: 'brain',
    pos: [-0.001, 1.634, -0.018], scale: 0.079, rot: [0, 0, 0],
  },
  {
    id: 'thyroid', zh: '甲状腺', en: 'Thyroid', organ: 'thyroid',
    pos: [0, 1.467, 0.004], scale: 0.035, rot: [0, 0, 0],
  },
  {
    id: 'carotids', zh: '颈动脉', en: 'Carotid', organ: 'carotid',
    parts: [
      { pos: [0.0209, 1.475, -0.006], scale: 0.062, rot: [0, 0, 0] },
      { pos: [-0.0199, 1.484, -0.006], scale: 0.062, rot: [0, 0, 0], mirror: true },
    ],
  },
  {
    id: 'lungs', zh: '肺', en: 'Lungs', organ: 'lungs',
    pos: [0.0062, 1.284, -0.0072], scale: 0.096, rot: [0, 0, 0],
  },
  {
    id: 'heart', zh: '心脏', en: 'Heart', organ: 'heart',
    pos: [0.0088, 1.2614, 0.0154], scale: 0.051, rot: [0, 0, 0],
  },
  {
    id: 'esophagus', zh: '食管', en: 'Esophagus', organ: 'esophagus',
    pos: [-0.014, 1.3345, -0.0075], scale: 0.0947, rot: [0, 0, 0],
  },
  {
    id: 'liver', zh: '肝', en: 'Liver', organ: 'liver',
    pos: [-0.007, 1.1746, 0.0215], scale: 0.082, rot: [0, 0, 0],
  },
  {
    id: 'gallbladder', zh: '胆囊', en: 'Gallbladder', organ: 'gallbladder',
    pos: [-0.0459, 1.1492, 0.054], scale: 0.02, rot: [0, 0, 0],
  },
  {
    id: 'stomach', zh: '胃', en: 'Stomach', organ: 'stomach',
    pos: [0.0353, 1.1711, 0.0368], scale: 0.052, rot: [0, 0, 0],
  },
  {
    id: 'spleen', zh: '脾', en: 'Spleen', organ: 'spleen',
    pos: [0.0937, 1.1636, -0.0148], scale: 0.048, rot: [0, 40, 0],
  },
  {
    id: 'pancreas', zh: '胰', en: 'Pancreas', organ: 'pancreas',
    pos: [0.019, 1.125, 0.019], scale: 0.044, rot: [0, 0, 0],
  },
  {
    id: 'kidneys', zh: '双肾', en: 'Kidneys', organ: 'kidney',
    parts: [
      { pos: [0.068, 1.115, -0.020], scale: 0.041, rot: [0, 0, 0] },
      { pos: [-0.053, 1.096, -0.012], scale: 0.041, rot: [0, 0, 0], mirror: true },
    ],
  },
  {
    id: 'intestine', zh: '肠', en: 'Intestines', organ: 'intestine',
    pos: [-0.002, 1.010, -0.005], scale: 0.105, rot: [0, 0, 0],
  },
  {
    id: 'bladder', zh: '膀胱', en: 'Bladder', organ: 'bladder',
    pos: [-0.001, 0.8871, -0.0075], scale: 0.03, rot: [0, 0, 0],
  },
  {
    id: 'spine', zh: '脊柱（腰段）', en: 'Lumbar spine', organ: 'spine',
    pos: [-0.001, 1.0835, -0.024], scale: 0.06, rot: [0, 0, 0],
  },
  {
    id: 'prostate', zh: '前列腺', en: 'Prostate', organ: 'prostate',
    pos: [-0.001, 0.860, -0.020], scale: 0.02, rot: [0, 0, 0],
  },
  {
    id: 'joint', zh: '膝关节', en: 'Left knee joint', organ: 'joint',
    pos: [0.085, 0.4856, -0.022], scale: 0.0814, rot: [0, 0, 0],
  },
  {
    id: 'bone', zh: '股骨', en: 'Left femur', organ: 'bone',
    pos: [0.0973, 0.6944, -0.0195], scale: [0.113, 0.181, 0.10], rot: [0, 0, 0],
  },
];

// ===== 女性身体层（Anatomy Studio 女性参考：HRAF0003 皮肤 + 173 件骨骼；米制同坐标）=====
// 注意：女性参考的坐标原点与男性不同（身体中心 z ≈ -0.06，身高 1.66m），所有摆位均按女性 atlas 对应器官包围盒重新计算
export const ORGANS_FEMALE = [
  {
    id: 'brain', zh: '脑', en: 'Brain', organ: 'brain',
    pos: [0, 1.580, -0.060], scale: 0.073, rot: [0, 0, 0],
  },
  {
    id: 'thyroid', zh: '甲状腺', en: 'Thyroid', organ: 'thyroid',
    pos: [-0.005, 1.398, -0.042], scale: 0.030, rot: [0, 0, 0],
  },
  {
    id: 'carotids', zh: '颈动脉', en: 'Carotid', organ: 'carotid',
    parts: [
      { pos: [0.012, 1.391, -0.064], scale: 0.05, rot: [0, 0, 0] },
      { pos: [-0.012, 1.391, -0.064], scale: 0.05, rot: [0, 0, 0], mirror: true },
    ],
  },
  {
    id: 'breasts', zh: '乳腺', en: 'Breasts', organ: 'breast',
    parts: [
      { pos: [0.0779, 1.2300, 0.0447], scale: 0.052, rot: [0, 0, 0] },
      { pos: [-0.0769, 1.2320, 0.0437], scale: 0.052, rot: [0, 0, 0], mirror: true },
    ],
  },
  {
    id: 'lungs', zh: '肺', en: 'Lungs', organ: 'lungs',
    pos: [0.0031, 1.2485, -0.0882], scale: 0.09, rot: [0, 0, 0],
  },
  {
    id: 'heart', zh: '心脏', en: 'Heart', organ: 'heart',
    pos: [0.029, 1.192, -0.071], scale: 0.054, rot: [0, 0, 0],
  },
  {
    id: 'esophagus', zh: '食管', en: 'Esophagus', organ: 'esophagus',
    pos: [-0.0047, 1.273, -0.088], scale: 0.09, rot: [0, 0, 0],
  },
  {
    id: 'liver', zh: '肝', en: 'Liver', organ: 'liver',
    pos: [-0.0017, 1.1294, -0.0753], scale: 0.092, rot: [0, 0, 0],
  },
  {
    id: 'gallbladder', zh: '胆囊', en: 'Gallbladder', organ: 'gallbladder',
    pos: [-0.064, 1.0682, -0.052], scale: 0.022, rot: [0, 0, 0],
  },
  {
    id: 'stomach', zh: '胃', en: 'Stomach', organ: 'stomach',
    pos: [0.0472, 1.1049, -0.0613], scale: 0.054, rot: [0, 0, 0],
  },
  {
    id: 'spleen', zh: '脾', en: 'Spleen', organ: 'spleen',
    pos: [0.0985, 1.127, -0.1346], scale: 0.054, rot: [0, 40, 0],
  },
  {
    id: 'pancreas', zh: '胰', en: 'Pancreas', organ: 'pancreas',
    pos: [0.0435, 1.0687, -0.0784], scale: 0.042, rot: [0, 0, 0],
  },
  {
    id: 'kidneys', zh: '双肾', en: 'Kidneys', organ: 'kidney',
    parts: [
      { pos: [0.0905, 1.0305, -0.107], scale: 0.05, rot: [0, 0, 0] },
      { pos: [-0.0723, 1.0396, -0.106], scale: 0.042, rot: [0, 0, 0], mirror: true },
    ],
  },
  {
    id: 'intestine', zh: '肠', en: 'Intestines', organ: 'intestine',
    pos: [0.003, 0.957, -0.066], scale: 0.105, rot: [0, 0, 0],
  },
  {
    id: 'uterus', zh: '子宫', en: 'Uterus & adnexa', organ: 'uterus',
    pos: [-0.012, 0.846, -0.06], scale: 0.047, rot: [0, 0, 0],
  },
  {
    id: 'cervix', zh: '宫颈', en: 'Cervix', organ: 'cervix',
    pos: [-0.005, 0.813, -0.081], scale: 0.015, rot: [0, 0, 0],
  },
  {
    id: 'bladder', zh: '膀胱', en: 'Bladder', organ: 'bladder',
    pos: [-0.008, 0.7962, -0.0345], scale: 0.027, rot: [0, 0, 0],
  },
  {
    id: 'spine', zh: '脊柱（腰段）', en: 'Lumbar spine', organ: 'spine',
    pos: [-0.002, 1.045, -0.121], scale: 0.0667, rot: [0, 0, 0],
  },
  {
    id: 'joint', zh: '膝关节', en: 'Left knee joint', organ: 'joint',
    pos: [0.133, 0.4456, -0.0748], scale: 0.0725, rot: [0, 0, 0],
  },
  {
    id: 'bone', zh: '股骨', en: 'Left femur', organ: 'bone',
    pos: [0.1386, 0.6354, -0.0725], scale: [0.101, 0.169, 0.095], rot: [0, 0, 0],
  },
];

// 单复数 / 英文同义词 / 中文常见词 → anatomy-hybrid 内部显示 id（容错用）
export const ORGAN_ALIASES = {
  all: 'all', 全身: 'all',
  brains: 'brain', 脑: 'brain', 大脑: 'brain', 颅脑: 'brain',
  thyroids: 'thyroid', 甲状腺: 'thyroid',
  carotid: 'carotids', 颈动脉: 'carotids', 颈部血管: 'carotids',
  lung: 'lungs', 肺: 'lungs', 双肺: 'lungs', 肺部: 'lungs',
  hearts: 'heart', 心: 'heart', 心脏: 'heart', 心血管: 'heart', cardio: 'heart',
  esophagi: 'esophagus', 食管: 'esophagus', 食道: 'esophagus',
  livers: 'liver', 肝: 'liver', 肝脏: 'liver', hepatic: 'liver',
  gallbladders: 'gallbladder', 胆: 'gallbladder', 胆囊: 'gallbladder',
  gastric: 'stomach', 胃: 'stomach', 胃部: 'stomach',
  spleens: 'spleen', 脾: 'spleen', 脾脏: 'spleen',
  pancreases: 'pancreas', 胰: 'pancreas', 胰腺: 'pancreas',
  kidney: 'kidneys', 肾: 'kidneys', 双肾: 'kidneys', 肾脏: 'kidneys', renal: 'kidneys',
  intestines: 'intestine', 肠: 'intestine', 肠道: 'intestine', colon: 'intestine', 结肠: 'intestine',
  bladders: 'bladder', 膀胱: 'bladder',
  prostates: 'prostate', 前列腺: 'prostate',
  breast: 'breasts', 乳腺: 'breasts', 乳房: 'breasts', 双乳: 'breasts',
  uteruses: 'uterus', 子宫: 'uterus',
  cervical: 'cervix', 宫颈: 'cervix', 子宫颈: 'cervix',
  spines: 'spine', 脊柱: 'spine', 脊椎: 'spine', 腰椎: 'spine', lumbar: 'spine',
  joints: 'joint', 关节: 'joint', 膝关节: 'joint', knee: 'joint',
  bones: 'bone', femur: 'bone', 股骨: 'bone', 股骨颈: 'bone', 骨密度: 'bone',
};

export function resolveOrganId(raw, activeList = ORGANS) {
  if (!raw) return '';
  const key = String(raw).trim();
  const lower = key.toLowerCase();
  if (lower === 'all' || key === '全身') return 'all';
  const valid = new Set(activeList.map((o) => o.id));
  if (valid.has(lower)) return lower;
  const mapped = ORGAN_ALIASES[lower] || ORGAN_ALIASES[key];
  if (mapped && valid.has(mapped)) return mapped;
  return '';
}
