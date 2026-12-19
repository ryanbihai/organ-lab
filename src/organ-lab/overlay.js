// 解剖锚点叠加层：内置小圆点（showAnchors）+ 中文引线标签（showLabels）
// 奶油底圆角 chip + 细引线；左右两列自动避让（不互相遮挡、不进字幕安全区 y≥0.775H）。
const NS = 'http://www.w3.org/2000/svg';

export class AnchorLayer {
  constructor(appEl) {
    this.root = document.createElement('div');
    this.root.className = 'anchor-layer';
    this.svg = document.createElementNS(NS, 'svg');
    this.svg.setAttribute('preserveAspectRatio', 'none');
    this.dots = document.createElement('div');
    this.dots.className = 'anchor-dots';
    this.labels = document.createElement('div');
    this.labels.className = 'anchor-labels';
    this.root.append(this.svg, this.dots, this.labels);
    appEl.appendChild(this.root);
    this.showDots = false;
    this.labelMode = null; // null | true | string[]
    this.items = [];
  }

  setOrgan(entry) {
    this.svg.innerHTML = '';
    this.dots.innerHTML = '';
    this.labels.innerHTML = '';
    this.items = [];
    if (!entry || !entry.anchors) return;
    for (const a of entry.anchors) {
      const dotEl = document.createElement('div');
      dotEl.className = 'anchor-dot';
      dotEl.dataset.id = a.id;
      const chipEl = document.createElement('div');
      chipEl.className = 'anchor-chip';
      chipEl.textContent = a.name;
      const lineEl = document.createElementNS(NS, 'polyline');
      this.dots.appendChild(dotEl);
      this.labels.appendChild(chipEl);
      this.svg.appendChild(lineEl);
      this.items.push({ id: a.id, name: a.name, side: a.side, dotEl, chipEl, lineEl, a: null });
    }
  }

  setShowDots(v) {
    this.showDots = !!v;
    this.root.classList.toggle('show-dots', this.showDots);
    if (!this.showDots) for (const it of this.items) it.dotEl.style.display = 'none';
  }

  setLabels(mode) {
    if (!mode) this.labelMode = null;
    else if (Array.isArray(mode)) this.labelMode = mode.length ? mode : null;
    else this.labelMode = true;
    this.root.classList.toggle('show-labels', !!this.labelMode);
    if (!this.labelMode) {
      for (const it of this.items) { it.chipEl.style.display = 'none'; it.lineEl.style.display = 'none'; }
    }
  }

  get active() { return this.showDots || !!this.labelMode; }

  /** anchors: [{ id, name, x, y, nx, ny, visible, inFrame }]（x/y 为舞台像素）；stage: { w, h } */
  update(anchors, stage) {
    if (!this.active) return;
    const W = stage.w, H = stage.h;
    const em = (H / 1920) * 20; // 基准字号：1080×1920 下 20px
    this.root.style.fontSize = em + 'px';
    const map = new Map();
    for (const a of anchors) map.set(a.id, a);
    for (const it of this.items) it.a = map.get(it.id) || null;

    // 圆点
    for (const it of this.items) {
      const a = it.a;
      const ok = this.showDots && a && a.inFrame;
      it.dotEl.style.display = ok ? 'block' : 'none';
      if (ok) it.dotEl.style.transform = `translate(${a.x.toFixed(1)}px, ${a.y.toFixed(1)}px)`;
    }

    // 标签
    const mode = this.labelMode;
    const shown = [];
    for (const it of this.items) {
      const a = it.a;
      const on = !!(mode && a && a.inFrame && a.visible && (mode === true || mode.includes(it.id)));
      if (on) shown.push(it);
      it.chipEl.style.display = on ? 'block' : 'none';
      it.lineEl.style.display = on ? '' : 'none';
    }
    if (!shown.length) return;

    const cols = { left: [], right: [] };
    for (const it of shown) {
      const side = it.side || (it.a.nx < 0.5 ? 'left' : 'right');
      cols[side].push(it);
    }
    const padX = 0.026 * W;
    const topPad = 0.055 * H;
    const bottomPad = 0.775 * H; // 字幕安全区（1920 高时 y=1488）
    const chipH = em * 1.95;
    const gap = em * 0.34;
    const over = em * 0.28;
    const stroke = Math.max(1.2, (H / 1920) * 2.4);

    for (const side of ['left', 'right']) {
      const list = cols[side].sort((p, q) => p.a.y - q.a.y);
      if (!list.length) continue;
      const ys = list.map((it) => Math.min(Math.max(it.a.y, topPad + chipH / 2), bottomPad - chipH / 2));
      for (let i = 1; i < ys.length; i++) ys[i] = Math.max(ys[i], ys[i - 1] + chipH + gap);
      if (ys[ys.length - 1] > bottomPad - chipH / 2) {
        ys[ys.length - 1] = bottomPad - chipH / 2;
        for (let i = ys.length - 2; i >= 0; i--) ys[i] = Math.min(ys[i], ys[i + 1] - chipH - gap);
        if (ys[0] < topPad + chipH / 2) {
          const shift = topPad + chipH / 2 - ys[0];
          for (let i = 0; i < ys.length; i++) ys[i] += shift;
        }
      }
      list.forEach((it, i) => {
        const a = it.a;
        const cy = ys[i];
        const chip = it.chipEl;
        chip.classList.toggle('left', side === 'left');
        chip.classList.toggle('right', side === 'right');
        chip.style.top = cy.toFixed(1) + 'px';
        if (side === 'left') { chip.style.left = padX.toFixed(1) + 'px'; chip.style.right = 'auto'; }
        else { chip.style.right = padX.toFixed(1) + 'px'; chip.style.left = 'auto'; }
        const cw = chip.offsetWidth || em * 4;
        const lx = side === 'left' ? padX + cw : W - padX - cw;
        const ex = a.x + (lx - a.x) * 0.42;
        const pts = `${a.x.toFixed(1)},${a.y.toFixed(1)} ${ex.toFixed(1)},${cy.toFixed(1)} ${(lx + (side === 'left' ? over : -over)).toFixed(1)},${cy.toFixed(1)}`;
        it.lineEl.setAttribute('points', pts);
        it.lineEl.setAttribute('stroke-width', stroke.toFixed(2));
      });
    }
  }
}