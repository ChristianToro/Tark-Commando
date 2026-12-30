// The bunker between raids. It shows what core/view/bunker.blood says and sends orders back; prices,
// room and every other rule are the game's.
import { element, Grids } from './items.js';

// `OP_*` in core/meta/campaign.blood.
export const OP = { move: 1, send: 2, equip: 3, strip: 4, buy: 5, sell: 6, repair: 7, fit: 8, unfit: 9, accept: 10, handIn: 11, deploy: 12, unload: 13, refill: 14 };
const STASH = 2;
const GEAR = 3;
const WORN = 9;
const NEWS = ['', 'You made it out. What you carried is yours.', 'You died out there. Everything you carried is gone.', 'Time ran out. Everything you carried is gone.',
  'You left the last raid before it was over. Everything you carried is gone.', 'The game crashed during the last raid. You have what you went in with.',
  'You walked out through the cordon gate.'];
const FREE = 6;
const HINTS = {
  gear: 'Click: between stash and bags   Right click: carry, wear or fit   Drag rounds onto a magazine to load it   R while dragging: turn   Shift-click: unload',
  trade: 'Click what is for sale to buy it   Click your own things to sell them   Right click: repair',
  quests: '',
  story: '',
};

function button(parent, text, action, enabled = true) {
  const el = document.createElement('button');
  el.textContent = text;
  el.disabled = !enabled;
  el.addEventListener('click', action);
  parent.append(el);
  return el;
}

export class Bunker {
  // `order` carries out one order and returns what to say about it. `files` has save, load and restart.
  constructor(root, order, files) {
    this.root = root.querySelector('#bunker');
    this.order = order;
    this.files = files;
    this.tab = 'gear';
    this.trader = 0;
    this.scroll = 0;
    this.say = '';
    this.view = null;
    this.shift = false;
    addEventListener('pointerdown', (e) => { this.shift = e.shiftKey; }, true);
    this.grids = new Grids(this.root, {
      click: (bag, item) => this.clicked(bag, item),
      use: (bag, item) => this.send(this.tab === 'trade' ? OP.repair : OP.equip, { from: bag, x: item.x, y: item.y }),
      move: (bag, item, to, tx, ty, turned) => this.send(OP.move, { from: bag, x: item.x, y: item.y, to, tx, ty, turned: turned ? 1 : 0 }),
      drop: (bag, item, over) => this.dropped(bag, item, over),
      hover: (item) => this.hover(item),
    });
  }

  clicked(bag, item) {
    const at = { from: bag, x: item.x, y: item.y };
    if (this.tab === 'trade') this.send(OP.sell, { ...at, to: this.trader });
    else this.send(this.shift ? OP.unload : OP.send, at);
  }

  // Onto a gun fits a part there; anywhere else among the gear carries or wears it.
  dropped(bag, item, over) {
    const at = { from: bag, x: item.x, y: item.y };
    const gun = over?.closest('[data-gun]');
    if (gun && item.kind === 'part') this.send(OP.fit, { ...at, to: Number(gun.dataset.gun) });
    else if (over?.closest('.gear')) this.send(OP.equip, at);
  }

  send(op, at = {}) {
    this.say = this.order(op, at);
    this.draw();
  }

  hover(item) {
    if (!item) {
      this.detail.textContent = this.idle();
      return;
    }
    const pays = item.offers[this.trader];
    // A refusal stays up, because the item it is about is usually still under the cursor.
    this.detail.textContent = [
      this.say,
      [item.name, item.note].filter(Boolean).join(', '),
      this.tab === 'trade' && item.offers.length && (pays ? `${this.view.traders[this.trader].name} pays ${pays}` : `${this.view.traders[this.trader].name} doesn't want it`),
      item.repair > 0 && `repair ${item.repair}`,
    ].filter(Boolean).join('   ');
  }

  idle() { return this.say || NEWS[this.view.news] || HINTS[this.tab]; }

  // `view` is null during a raid.
  show(view) {
    this.view = view;
    this.root.hidden = view === null;
    this.root.parentElement.classList.toggle('pointing', view !== null);
    if (view?.news === FREE) this.tab = 'story';
    if (view) this.draw();
  }

  draw() {
    if (!this.view) return;
    this.grids.endDrag();
    this.scroll = this.root.querySelector('.stash')?.scrollTop ?? this.scroll;
    this.root.replaceChildren();
    const bar = element(this.root, 'bar');
    for (const [tab, name] of [['gear', 'Gear'], ['trade', 'Traders'], ['quests', 'Quests'], ['story', 'Story']]) {
      const ready = tab === 'quests' && this.view.quests.some((q) => q.state === 'ready' || q.state === 'offered');
      button(bar, ready ? `${name} !` : name, () => { this.tab = tab; this.say = ''; this.draw(); }).classList.toggle('on', this.tab === tab);
    }
    element(bar, 'money', `${this.view.money} scrip`);
    const { maps, guns } = this.view;
    for (const m of maps) {
      const lent = guns.length || maps.length > 1 ? '' : ' (borrow a pistol)';
      button(bar, `Go to ${m.name}${m.finale ? ': the way out' : ''}${lent}`, () => this.send(OP.deploy, { to: m.id })).classList.add('go');
    }
    const page = element(this.root, `page ${this.tab}`);
    this[this.tab](page);
    this.detail = element(this.root, 'line', this.idle());
    const foot = element(this.root, 'foot');
    button(foot, 'Save to a file', this.files.save);
    button(foot, 'Load from a file', this.files.load);
    button(foot, 'New campaign', this.files.restart);
  }

  bag(parent, id) {
    const bag = this.view.bags[id];
    element(parent, 'title', bag.name);
    this.grids.add(parent, bag);
  }

  stash(page) {
    const left = element(page, 'column');
    element(left, 'title', 'Stash');
    const box = element(left, 'stash');
    this.grids.add(box, this.view.bags[STASH]);
    box.scrollTop = this.scroll;
  }

  bags(page) {
    const middle = element(page, 'column');
    this.bag(middle, 0);
    this.bag(middle, 1);
  }

  gear(page) {
    this.stash(page);
    this.bags(page);
    const gear = element(page, 'column gear');
    element(gear, 'title', 'Carried');
    const card = (item, name, at) => {
      const el = element(gear, 'card');
      element(el, 'name', name);
      element(el, 'note', item.note);
      const row = element(el, 'row');
      button(row, 'Put away', () => this.send(OP.strip, { x: at }));
      if (item.repair > 0) button(row, `Repair (${item.repair})`, () => this.send(OP.repair, { from: GEAR, x: at }), item.repair <= this.view.money);
      return el;
    };
    this.view.guns.forEach(({ item, slots }, i) => {
      const el = card(item, `${i + 1}  ${item.name}`, i);
      el.dataset.gun = i;
      const row = element(el, 'row');
      slots.forEach((s, slot) => {
        const b = button(row, s.name || s.slot, () => this.send(OP.unfit, { to: i, x: slot }), s.name !== '');
        b.title = s.name ? `Take off the ${s.name.toLowerCase()}` : `${s.slot}: empty`;
      });
    });
    if (this.view.armour) card(this.view.armour, this.view.armour.name, WORN);
    if (!this.view.guns.length) element(gear, 'note', 'No gun. Right click one in the stash to carry it, or go in with a borrowed pistol.');
    button(gear, 'Fill all magazines', () => this.send(OP.refill));
  }

  trade(page) {
    const left = element(page, 'column shop');
    const tabs = element(left, 'row');
    this.view.traders.forEach((t, i) => {
      button(tabs, t.name, () => { this.trader = i; this.say = ''; this.draw(); }).classList.toggle('on', i === this.trader);
    });
    const trader = this.view.traders[this.trader];
    element(left, 'title', `${trader.role}, trust ${trader.level} of 3`);
    element(left, 'note', `"${trader.line}"`);
    const list = element(left, 'offers');
    for (const o of trader.offers) {
      const locked = o.level > trader.level;
      const name = o.item.count > 1 ? `${o.item.count} x ${o.item.name}` : o.item.name;
      const note = o.item.kind === 'mag' ? ` (${o.item.note.split(',')[0]})` : '';
      const b = button(list, `${name}${note}`, () => this.send(OP.buy, { to: o.id }), !locked && o.price <= this.view.money);
      element(b, 'price', locked ? `needs trust ${o.level}` : String(o.price));
      b.addEventListener('pointerenter', () => this.hover(o.item));
      b.addEventListener('pointerleave', () => this.hover(null));
    }
    this.stash(page);
    this.bags(page);
  }

  quests(page) {
    const list = element(page, 'column list');
    if (this.view.maps.some((m) => m.finale)) {
      const el = element(list, 'card ready');
      element(el, 'name', this.view.ending ? 'The way out  done' : 'The way out  (Cordon Gate)');
      element(el, 'note', 'Everything is arranged. Kill the man at the gate and walk through it. Go in with the best you have.');
    }
    const rank = { ready: 0, active: 1, offered: 2, done: 3 };
    for (const q of [...this.view.quests].sort((a, b) => rank[a.state] - rank[b.state])) {
      const el = element(list, `card quest ${q.state}`);
      el.dataset.quest = q.id;
      const where = q.place && `, ${q.place}`;
      element(el, 'name', `${q.title}  (${q.trader}${where}${q.main ? '' : ', optional'})${q.state === 'done' ? '  done' : ''}`);
      if (q.state === 'done') {
        element(el, 'note', `"${q.thanks}"`);
        continue;
      }
      element(el, 'note', q.brief);
      element(el, 'goals', q.goals.map((g) => `${g.have >= g.count ? '+' : '-'} ${g.text}${g.count > 1 ? ` (${g.have} of ${g.count})` : ''}`).join('\n'));
      element(el, 'note', `Reward: ${q.reward}`);
      if (q.state === 'offered') button(el, 'Accept', () => this.send(OP.accept, { to: q.id }));
      if (q.state === 'ready') button(el, 'Hand in', () => this.send(OP.handIn, { to: q.id }));
    }
  }

  // The ending, once there has been one, then the notes read so far.
  story(page) {
    const { ending, notes, note_total: total } = this.view;
    const list = element(page, 'column list');
    if (ending) {
      const el = element(list, 'card ending');
      element(el, 'name', 'The way out');
      element(el, 'goals', ending);
      element(el, 'note', 'The end. Thank you for playing. The Strip is still here if you want to go back in.');
    }
    element(list, 'title', `Notes: ${notes.length} of ${total}`);
    if (!notes.length) element(list, 'note', 'People left notes behind. Walk up to one in a raid to read it, and it is kept here.');
    for (const n of notes) {
      const el = element(list, 'card');
      element(el, 'name', `${n.title}  (${n.place})`);
      element(el, 'note', n.text);
    }
  }
}
