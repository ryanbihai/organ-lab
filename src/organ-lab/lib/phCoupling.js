// P1 生理联动共享常量：右心（心脏）↔ 肺动脉高压（双肺）同频同相耦合
// 确保心脏肺动脉干压力波与双肺肺门动脉波共享完全一致的心率曲线与传导延迟
import * as THREE from 'three';
import { beatWave, frac } from '../effects.js';

const _cMid = new THREE.Color(0xffc05e);
const _cHigh = new THREE.Color(0xff9352);

/** 肺循环负荷下心率（BPM）：与 main.js 心肌搏动完全同步 */
export const phBpm = (load = 0) => 62 + 52 * load;

/** 右室流出道（动脉圆锥）→ 肺动脉分叉 → 双侧肺门的传导延迟（秒） */
export const PH_DELAY = {
  trunk: 0.04,
  bifurcation: 0.10,
  hilum: 0.15,
  distal: 0.24,
};

/** 沿动脉路径传播的确定性压力波（0..1，含 S1 主峰与 S2 回弹波） */
export function phPulse(time, load = 0, delay = 0) {
  const bpm = phBpm(load);
  return beatWave(time - delay, bpm);
}

/** 连续前传波包位置（0..1） */
export function phTravel(time, load = 0, offset = 0) {
  const freq = phBpm(load) / 60;
  return frac(time * freq * 0.85 + offset);
}

/** 非恐吓教育级肺动脉压力渐变色：淡天蓝（正常）→ 暖琥珀（中度）→ 柔珊瑚橙（重度），零每帧分配 */
export function phTint(load = 0, target) {
  if (load < 0.5) {
    target.setHex(0x7fb4ea).lerp(_cMid, load * 2);
  } else {
    target.copy(_cMid).lerp(_cHigh, (load - 0.5) * 2);
  }
  return target;
}
