// 器官构建 Worker 池：预烘焙数据缺失时的回退（在独立线程构建器官），失败时调用方回退到主线程同步构建
import { groupFromPayload } from './geometryIO.js';

export class OrganWorkerPool {
  constructor(size) {
    this.size = Math.max(1, Math.min(6, size || (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 4));
    this.workers = [];
    this.idle = [];
    this.queue = [];
    this.jobs = new Map();
    this.nextJob = 1;
    this.broken = false;
  }

  _spawn() {
    const w = new Worker(new URL('../worker/organWorker.js', import.meta.url), { type: 'module' });
    w._busy = null;
    w.onmessage = (e) => {
      const msg = e.data || {};
      const job = this.jobs.get(msg.jobId);
      this.jobs.delete(msg.jobId);
      w._busy = null;
      if (job) {
        if (msg.error) job.reject(new Error(msg.error));
        else {
          try {
            job.resolve({ id: msg.id, group: groupFromPayload(msg), ms: msg.ms });
          } catch (err) { job.reject(err); }
        }
      }
      if (this.workers.includes(w) && !this.idle.includes(w)) this.idle.push(w); // 归还空闲 worker
      this._pump();
    };
    w.onerror = (err) => {
      // Worker 级错误（如模块加载失败）：让当前任务失败，由调用方回退同步构建
      const job = w._busy;
      w._busy = null;
      if (job) { this.jobs.delete(job.jobId); job.reject(new Error((err && err.message) || 'worker error')); }
      this.broken = true;
      try { w.terminate(); } catch (_) { /* noop */ }
      this.workers = this.workers.filter((x) => x !== w);
      this.idle = this.idle.filter((x) => x !== w);
      this._pump();
    };
    this.workers.push(w);
    this.idle.push(w);
  }

  _pump() {
    if (this.broken) {
      while (this.queue.length) this.queue.shift().reject(new Error('worker pool unavailable'));
      return;
    }
    // 按需扩容：有排队任务且没有空闲 worker 时才新建（单个器官请求只起 1 个 worker）
    while (this.queue.length && !this.idle.length && this.workers.length < this.size) this._spawn();
    while (this.queue.length && this.idle.length) {
      const w = this.idle.pop();
      if (!w || !this.workers.includes(w)) continue;
      const job = this.queue.shift();
      w._busy = job;
      this.jobs.set(job.jobId, job);
      w.postMessage({ jobId: job.jobId, id: job.id });
    }
    // 全部空闲且无队列：只保留 1 个热 worker 供图鉴惰性加载，释放其余线程内存
    if (!this.queue.length && this.jobs.size === 0 && this.workers.length > 1) {
      const keep = this.workers[0];
      for (let i = 1; i < this.workers.length; i++) { try { this.workers[i].terminate(); } catch (_) { /* noop */ } }
      this.workers = [keep];
      this.idle = [keep];
    }
  }

  build(id) {
    if (this.broken) return Promise.reject(new Error('worker pool unavailable'));
    return new Promise((resolve, reject) => {
      this.queue.push({ jobId: this.nextJob++, id, resolve, reject });
      this._pump();
    });
  }

  dispose() {
    for (const w of this.workers) { try { w.terminate(); } catch (_) { /* noop */ } }
    this.workers = []; this.idle = []; this.queue = [];
  }
}