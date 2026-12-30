// The bag screen. It shows what the game says is there and sends commands back; every rule about what
// fits where is in core/meta/bag.blood. The raid goes on behind it.
import { element, Grids } from './items.js';

const OPS = { move: 1, send: 2, drop: 3, use: 4, takeAll: 5 };
const LOOT = 2;
const HINT = 'Click: send across   Drag: move   R while dragging: turn\nRight click: use, wear or take in hand   Drag off the bags: drop\nF: take all   E or Tab: close';

// The layout matches `command_word` in core/sim/loot.blood.
export function word(op, from = 0, x = 0, y = 0, to = 0, tx = 0, ty = 0, turned = false) {
  return op | from << 3 | x << 5 | y << 8 | to << 11 | tx << 13 | ty << 16 | (turned ? 1 << 19 : 0);
}

export class Bags {
  // `order` takes one command word.
  constructor(root, order) {
    this.root = root.querySelector('#bags');
    this.left = root.querySelector('#loot');
    this.right = root.querySelector('#carried');
    this.detail = root.querySelector('#detail');
    this.shown = '';
    this.open = false;
    this.grids = new Grids(this.root, {
      click: (bag, item) => order(word(OPS.send, bag, item.x, item.y)),
      use: (bag, item) => order(word(OPS.use, bag, item.x, item.y)),
      drop: (bag, item) => order(word(OPS.drop, bag, item.x, item.y)),
      move: (bag, item, to, x, y, turned) => order(word(OPS.move, bag, item.x, item.y, to, x, y, turned)),
      hover: (item) => { this.detail.textContent = item ? `${[item.name, item.note, `worth ${item.worth}`].filter(Boolean).join(', ')}\n${HINT}` : HINT; },
    });
    addEventListener('keydown', (e) => { if (this.open && !e.repeat && e.code === 'KeyF') order(word(OPS.takeAll)); });
  }

  // `panel` is null while the screen is closed.
  draw(panel) {
    const was = this.open;
    this.open = panel !== null;
    this.root.hidden = !this.open;
    if (was !== this.open) this.root.parentElement.classList.toggle('pointing', this.open);
    if (!this.open) {
      if (was) this.grids.endDrag();
      this.shown = '';
      return;
    }
    const key = JSON.stringify([panel.bags, panel.exits, panel.jobs, panel.worth]);
    if (key === this.shown) return;
    this.shown = key;
    this.left.replaceChildren();
    this.right.replaceChildren();
    this.detail.textContent = HINT;
    for (const bag of panel.bags) {
      const side = bag.id === LOOT ? this.left : this.right;
      element(side, 'title', bag.hidden ? `${bag.name}: searching...` : bag.name);
      this.grids.add(side, bag);
    }
    const exits = panel.exits.map((e) => `${e.open ? '+' : '-'} ${e.name}: ${e.note}\n    ${e.place}`).join('\n');
    const jobs = panel.jobs.map((j) => `${j.have >= j.count ? '+' : '-'} ${j.text}${j.count > 1 ? ` (${j.have})` : ''}${j.place && `\n    ${j.place}`}`).join('\n');
    element(this.left, 'exits', `Ways out\n${exits}${jobs && `\n\nQuests\n${jobs}`}\n\nCarrying ${panel.worth} (brought ${panel.brought})`);
  }
}
