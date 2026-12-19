// 05 心脏 · 复用心脏试点模型（风格 A）
import { buildHeart } from '../heart/heartModel.js';

export default {
  id: 'heart',
  name: '心脏',
  en: 'HEART',
  detail: '左/右心室 · 左/右心房与心耳 · 主动脉弓及三支 · 肺动脉干与左/右分支 · 上/下腔静脉 · 四支肺静脉 · 心外膜脂肪与冠状血管',
  anchors: [
    { id: 'lv', name: '左心室', p: [0.72, -0.72, 0.62] },
    { id: 'rv', name: '右心室', p: [-0.44, -0.28, 0.76] },
    { id: 'apex', name: '心尖', p: [0.5, -1.62, 0.55] },
    { id: 'aorta', name: '主动脉弓', p: [0.22, 1.66, 0.26] },
    { id: 'lad', name: '冠状动脉前降支', p: [0.42, -0.45, 0.9] },
    { id: 'rca', name: '右冠状动脉', p: [-0.66, 0.42, 0.74] },
    { id: 'svc', name: '上腔静脉', p: [-1.0, 1.55, 0.1] },
    { id: 'pulmonary-trunk', name: '肺动脉干', p: [0.26, 1.05, 0.62] },
    { id: 'laa', name: '左心耳', p: [1.1, 0.72, 0.42] },
  ],
  build() {
    const { group } = buildHeart('A');
    return group;
  },
};