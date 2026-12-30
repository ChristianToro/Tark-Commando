// Grids of items that can be clicked, dragged and turned. The raid's bag screen and the bunker share it.
export function element(parent, className, text = '') {
  const el = document.createElement('div');
  el.className = className;
  el.textContent = text;
  parent.append(el);
  return el;
}

const unit = (n) => `calc(${n} * var(--cell))`;

function place(el, x, y, w, h) {
  Object.assign(el.style, { left: unit(x), top: unit(y), width: unit(w), height: unit(h) });
}

export class Grids {
  // `on` is told what was done to an item: click(bag, item), use(bag, item), hover(item or null),
  // move(bag, item, to, x, y, turned) and drop(bag, item, element let go over).
  constructor(root, on) {
    this.root = root;
    this.on = on;
    this.drag = null;
    addEventListener('pointermove', (e) => this.moved(e));
    addEventListener('pointerup', (e) => this.released(e));
    addEventListener('keydown', (e) => { if (e.code === 'KeyR' && !e.repeat && this.drag) this.turn(); });
  }

  add(parent, bag) {
    const grid = element(parent, 'grid');
    grid.dataset.bag = bag.id;
    grid.dataset.columns = bag.w;
    Object.assign(grid.style, { width: unit(bag.w), height: unit(bag.h) });
    for (const item of bag.items) {
      const el = element(grid, `item ${item.kind}`, item.label);
      place(el, item.x, item.y, item.w, item.h);
      if (item.count > 1) element(el, 'count', String(item.count));
      el.addEventListener('pointerenter', () => this.on.hover(item));
      el.addEventListener('pointerleave', () => this.on.hover(null));
      el.addEventListener('pointerdown', (e) => {
        if (e.button === 2) this.on.use(bag.id, item);
        if (e.button !== 0) return;
        this.endDrag();
        this.drag = { bag: bag.id, item, el, x: e.clientX, y: e.clientY, turned: item.turned, ghost: null };
      });
    }
    return grid;
  }

  moved(e) {
    const d = this.drag;
    if (!d) return;
    d.nowX = e.clientX;
    d.nowY = e.clientY;
    if (!d.ghost) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return;
      d.ghost = element(this.root, `item ghost ${d.item.kind}`, d.item.label);
      d.el.classList.add('lifted');
    }
    this.placeGhost();
  }

  // Cells across and down as it is being held.
  size() {
    const { item, turned } = this.drag;
    return turned === item.turned ? [item.w, item.h] : [item.h, item.w];
  }

  placeGhost() {
    const d = this.drag;
    const box = this.root.getBoundingClientRect();
    const [w, h] = this.size();
    Object.assign(d.ghost.style, {
      width: unit(w), height: unit(h),
      left: `calc(${d.nowX - box.left}px - ${w / 2} * var(--cell))`, top: `calc(${d.nowY - box.top}px - ${h / 2} * var(--cell))`,
    });
  }

  turn() {
    this.drag.turned = !this.drag.turned;
    if (this.drag.ghost) this.placeGhost();
  }

  released(e) {
    const d = this.drag;
    if (!d || e.button !== 0) return;
    const { bag, item, turned } = d;
    const [w, h] = this.size();
    const dragged = d.ghost !== null;
    this.endDrag();
    if (!dragged) {
      this.on.click(bag, item);
      return;
    }
    const over = document.elementFromPoint(e.clientX, e.clientY);
    const grid = over?.closest('.grid');
    if (!grid || !this.root.contains(grid)) {
      this.on.drop(bag, item, over);
      return;
    }
    // Held by the middle, so its corner is half its size up and left.
    const box = grid.getBoundingClientRect();
    const cell = box.width / Number(grid.dataset.columns);
    const x = Math.max(0, Math.round((e.clientX - box.left) / cell - w / 2));
    const y = Math.max(0, Math.round((e.clientY - box.top) / cell - h / 2));
    this.on.move(bag, item, Number(grid.dataset.bag), x, y, turned);
  }

  endDrag() {
    this.drag?.ghost?.remove();
    this.drag?.el.classList.remove('lifted');
    this.drag = null;
  }
}
