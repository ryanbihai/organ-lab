// 器官构建 Worker：在独立线程执行 meta.build() + mergeByMaterial()，把几何以 TypedArray 转移回主线程
// 预烘焙数据不可用时作为回退路径，避免切换器官时主线程卡顿。
import { ORGAN_MAP } from '../organs/index.js';
import { mergeByMaterial } from '../lib/organKit.js';
import { serializeGroup } from '../lib/geometryIO.js';

self.onmessage = (e) => {
  const { id, jobId } = e.data || {};
  try {
    const meta = ORGAN_MAP[id];
    if (!meta) throw new Error(`unknown organ: ${id}`);
    const t0 = performance.now();
    const group = meta.build();
    mergeByMaterial(group);
    const ms = performance.now() - t0;
    const payload = serializeGroup(group);
    self.postMessage({ jobId, id, ms, meshes: payload.meshes }, payload.transfer);
  } catch (err) {
    self.postMessage({ jobId, id, error: String((err && err.stack) || err) });
  }
};