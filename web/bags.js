// The bag screen. It shows what the game says is there and sends commands back; every rule about what
// fits where is in core/meta/bag.blood. The raid goes on behind it.
const OPS = { move: 1, send: 2, drop: 3, use: 4, takeAll: 5 };
const LOOT = 2;
const HINT = 'Click: send across   Drag: move   R while dragging: turn\nRight click: use or wear   Drag off the bags: drop\nF: take all   E or Tab: close';

// The layout matches `command_word` in core/sim/loot.blood.
export function word(op, from = 0, x = 0, y = 0, to = 0, tx = 0, ty = 0, turned = false) {
  return op | from << 3 | x << 5 | y << 8 | to << 11 | tx << 13 | ty << 16 | (turned ? 1 << 19 : 0);
}

function element(parent, className, text = '') {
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

export class Bags {
  // `order` takes one command word.
  constructor(root, order) {
    this.root = root.querySelector('#bags');
    this.left = root.querySelector('#loot');
    this.right = root.querySelector('#carried');
    this.detail = root.querySelector('#detail');
    this.order = order;
    this.shown = '';
    this.drag = null;
    this.open = false;
    addEventListener('pointermove', (e) => this.moved(e));
    addEventListener('pointerup', (e) => this.released(e));
    addEventListener('keydown', (e) => {
      if (!this.open || e.repeat) return;
      if (e.code === 'KeyF') this.order(word(OPS.takeAll));
      if (e.code === 'KeyR' && this.drag) this.turn();
    });
  }

  // `panel` is null while the screen is closed.
  draw(panel) {
    this.open = panel !== null;
    this.root.hidden = !this.open;
    this.root.parentElement.classList.toggle('pointing', this.open);
    if (!this.open) {
      this.endDrag();
      this.shown = '';
      return;
    }
    const key = JSON.stringify([panel.bags, panel.exits, panel.worth]);
    if (key === this.shown) return;
    this.shown = key;
    this.left.replaceChildren();
    this.right.replaceChildren();
    this.detail.textContent = HINT;
    for (const bag of panel.bags) this.bag(bag.id === LOOT ? this.left : this.right, bag);
    const exits = panel.exits.map((e) => `${e.open ? '+' : '-'} ${e.name}: ${e.note}\n    ${e.place}`).join('\n');
    element(this.left, 'exits', `Ways out\n${exits}\n\nCarrying ${panel.worth} (brought ${panel.brought})`);
  }

  bag(parent, bag) {
    element(parent, 'title', bag.hidden ? `${bag.name}: searching...` : bag.name);
    const grid = element(parent, 'grid');
    grid.dataset.bag = bag.id;
    grid.dataset.columns = bag.w;
    Object.assign(grid.style, { width: unit(bag.w), height: unit(bag.h) });
    for (const item of bag.items) {
      const el = element(grid, `item ${item.kind}`, item.label);
      place(el, item.x, item.y, item.w, item.h);
      if (item.count > 1) element(el, 'count', String(item.count));
      const about = [item.name, item.note, `worth ${item.worth}`].filter(Boolean).join(', ');
      el.addEventListener('pointerenter', () => { this.detail.textContent = `${about}\n${HINT}`; });
      el.addEventListener('pointerleave', () => { this.detail.textContent = HINT; });
      el.addEventListener('pointerdown', (e) => {
        if (e.button === 2) this.order(word(OPS.use, bag.id, item.x, item.y));
        if (e.button !== 0) return;
        this.endDrag();
        this.drag = { bag: bag.id, item, el, x: e.clientX, y: e.clientY, turned: item.turned, ghost: null };
      });
    }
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
      this.order(word(OPS.send, bag, item.x, item.y));
      return;
    }
    for (const grid of this.root.querySelectorAll('.grid')) {
      const box = grid.getBoundingClientRect();
      if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) continue;
      // Held by the middle, so its corner is half its size up and left.
      const cell = box.width / Number(grid.dataset.columns);
      const x = Math.max(0, Math.round((e.clientX - box.left) / cell - w / 2));
      const y = Math.max(0, Math.round((e.clientY - box.top) / cell - h / 2));
      this.order(word(OPS.move, bag, item.x, item.y, Number(grid.dataset.bag), x, y, turned));
      return;
    }
    this.order(word(OPS.drop, bag, item.x, item.y));
  }

  endDrag() {
    this.drag?.ghost?.remove();
    this.drag?.el.classList.remove('lifted');
    this.drag = null;
  }
}
