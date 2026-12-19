// 拟真器官 Lab · 18 个器官注册表（按人体从头到脚排序）
import brain from './brain.js';
import eye from './eye.js';
import thyroid from './thyroid.js';
import carotid from './carotid.js';
import heart from './heart.js';
import lungs from './lungs.js';
import breast from './breast.js';
import esophagus from './esophagus.js';
import stomach from './stomach.js';
import liver from './liver.js';
import gallbladder from './gallbladder.js';
import intestine from './intestine.js';
import kidney from './kidney.js';
import uterus from './uterus.js';
import cervix from './cervix.js';
import bladder from './bladder.js';
import prostate from './prostate.js';
import bone from './bone.js';

export const ORGANS = [
  brain, eye, thyroid, carotid, heart, lungs, breast, esophagus, stomach, liver, gallbladder,
  intestine, kidney, uterus, cervix, bladder, prostate, bone,
];
export const ORGAN_MAP = Object.fromEntries(ORGANS.map((o) => [o.id, o]));

// 图鉴性别显隐：女性专属 / 男性专属器官（setGender 在图鉴模式也隐藏异性器官）
export const FEMALE_ONLY = ['breast', 'uterus', 'cervix'];
export const MALE_ONLY = ['prostate'];
export function organHiddenByGender(id, gender) {
  if (gender === 'male') return FEMALE_ONLY.includes(id);
  if (gender === 'female') return MALE_ONLY.includes(id);
  return false;
}