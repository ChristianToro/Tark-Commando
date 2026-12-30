// The bag screen. It shows what the game says is there and sends commands back; every rule about what
// fits where is in core/meta/bag.blood. The raid goes on behind it.
import { Avatar } from './avatar.js';
import { element, Grids } from './items.js';
import { H } from './render.js';

const OPS = { move: 1, send: 2, drop: 3, use: 4, takeAll: 5 };
const LOOT = 2;
const KEYS = 'WASD move   1-3 change gun   R reload   H heal   B fire mode   V ammo type   T check magazine';
const HINT = 'Click: send across   Drag: move   R while dragging: turn\nRight click: use, wear or take in hand   Drag off the bags: drop\nF: take all   E, Tab or Esc: close';

// The layout matches `command_word` in core/sim/loot.blood.
export function word(op, from = 0, x = 0, y = 0, to = 0, tx = 0, ty = 0, turned = false) {
  return op | from << 3 | x << 5 | y << 8 | to << 11 | tx << 13 | ty << 16 | (turned ? 1 << 19 : 0);
}

export class Bags {
  // `order` takes one command word, `pick` the place of the gun to take in hand.
  constructor(root, order, pick) {
    this.root = root.querySelector('#bags');
    this.left = root.querySelector('#loot');
    this.right = root.querySelector('#carried');
    this.detail = root.querySelector('#detail');
    this.info = root.querySelector('#info');
    this.shown = '';
    this.open = false;
    this.hover = (item) => { this.detail.textContent = `${item ? [item.name, item.note, `worth ${item.worth}`].filter(Boolean).join(', ') : KEYS}\n${HINT}`; };
    this.avatar = new Avatar(root.querySelector('#gear'), pick);
    this.grids = new Grids(this.root, {
      click: (bag, item) => order(word(OPS.send, bag, item.x, item.y)),
      use: (bag, item) => order(word(OPS.use, bag, item.x, item.y)),
      // Onto the figure puts it on or takes it in hand; anywhere else lets it fall.
      drop: (bag, item, over) => order(word(over?.closest('#gear') ? OPS.use : OPS.drop, bag, item.x, item.y)),
      move: (bag, item, to, x, y, turned) => order(word(OPS.move, bag, item.x, item.y, to, x, y, turned)),
      hover: this.hover,
    });
    addEventListener('keydown', (e) => { if (this.open && !e.repeat && e.code === 'KeyF') order(word(OPS.takeAll)); });
  }

  // `panel` is null while the screen is closed. `words` is the frame it goes with, and `state` a few
  // lines about the gun in hand and any wounds.
  draw(panel, words, state) {
    const was = this.open;
    this.open = panel !== null;
    this.root.hidden = !this.open;
    if (was !== this.open) this.root.parentElement.classList.toggle('pointing', this.open);
    if (!this.open) {
      if (was) this.grids.endDrag();
      this.shown = '';
      return;
    }
    this.avatar.draw({ guns: panel.guns, held: panel.held, armour: panel.armour }, {
      zones: words.slice(H.ZONES, H.ZONES + 5), light: words[H.LIGHT], heavy: words[H.HEAVY], broken: words[H.BROKEN],
      armour: words[H.ARMOUR_LEFT] > 0 ? words[H.ARMOUR] : 0, gun: words[H.GUN],
    }, state, this.hover);
    const key = JSON.stringify([panel.bags, panel.exits, panel.jobs, panel.worth]);
    if (key === this.shown) return;
    this.shown = key;
    this.left.replaceChildren();
    this.right.replaceChildren();
    this.hover(null);
    for (const bag of panel.bags) {
      const side = bag.id === LOOT ? this.left : this.right;
      element(side, 'title', bag.hidden ? `${bag.name}: searching...` : bag.name);
      this.grids.add(side, bag);
    }
    const exits = panel.exits.map((e) => `${e.open ? '+' : '-'} ${e.name}: ${e.note}\n    ${e.place}`).join('\n');
    const jobs = panel.jobs.map((j) => `${j.have >= j.count ? '+' : '-'} ${j.text}${j.count > 1 ? ` (${j.have})` : ''}${j.place && `\n    ${j.place}`}`).join('\n');
    this.info.replaceChildren();
    element(this.info, 'ways', `Ways out\n${exits}\n\nCarrying ${panel.worth} (brought ${panel.brought})`);
    if (jobs) element(this.info, 'jobs', `Quests\n${jobs}`);
  }
}
