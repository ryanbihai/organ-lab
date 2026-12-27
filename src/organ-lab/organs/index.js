// 拟真器官 Lab · 26 个器官注册表（按人体从头到脚排序）
import brain from './brain.js';
import eye from './eye.js';
import ear from './ear.js';
import nasopharynx from './nasopharynx.js';
import oral from './oral.js';
import thyroid from './thyroid.js';
import carotid from './carotid.js';
import heart from './heart.js';
import lungs from './lungs.js';
import breast from './breast.js';
import esophagus from './esophagus.js';
import stomach from './stomach.js';
import liver from './liver.js';
import gallbladder from './gallbladder.js';
import pancreas from './pancreas.js';
import spleen from './spleen.js';
import lymph from './lymph.js';
import intestine from './intestine.js';
import kidney from './kidney.js';
import uterus from './uterus.js';
import cervix from './cervix.js';
import bladder from './bladder.js';
import prostate from './prostate.js';
import spine from './spine.js';
import joint from './joint.js';
import bone from './bone.js';
import artery_cutaway from './artery_cutaway.js';
import blood_vessel from './blood_vessel.js';
import skin_block from './skin_block.js';
import alveolus from './alveolus.js';

export const ORGANS = [
  brain, eye, ear, nasopharynx, oral, thyroid, carotid, heart, lungs, breast, esophagus,
  stomach, liver, gallbladder, pancreas, spleen, lymph, intestine, kidney, uterus, cervix,
  bladder, prostate, spine, joint, bone,
  artery_cutaway, blood_vessel, skin_block, alveolus,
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