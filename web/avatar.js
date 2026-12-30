// The player as they are now: what is worn and in hand, and which parts are hurt. Shown with the bags.
import { element } from './items.js';

const W = 48;
const H = 72;
// Head, thorax, stomach, arms, legs, in the order the game lists them: x, y, width, height of each part.
const ZONES = [[[19, 4, 10, 11]], [[15, 17, 18, 16]], [[15, 33, 18, 9]], [[9, 18, 5, 22], [34, 18, 5, 22]], [[15, 42, 8, 22], [25, 42, 8, 22]]];
const CLOTH = ['#b98f6c', '#59604a', '#535945', '#4f5642', '#45493c'];
const VEST = { 2: '#38443a', 3: '#46505a', 4: '#2c3238' };
// Barrel, body and stock lengths, by the number of the gun.
const GUNS = [[4, 6, 0], [6, 10, 5], [15, 8, 8], [11, 11, 7], [14, 12, 8], [18, 12, 8]];

function paint(ctx, look) {
  const box = (colour, x, y, w, h) => { ctx.fillStyle = colour; ctx.fillRect(x, y, w, h); };
  ctx.clearRect(0, 0, W, H);
  ZONES.forEach((parts, zone) => {
    const bit = 1 << zone;
    for (const [x, y, w, h] of parts) {
      box('#10100c', x - 1, y - 1, w + 2, h + 2);
      box(CLOTH[zone], x, y, w, h);
      box('#ffffff18', x, y, w, 1);
    }
    for (const [x, y, w, h] of parts) {
      box(`rgba(190, 30, 18, ${(100 - look.zones[zone]) / 130})`, x, y, w, h);
      if ((look.light | look.heavy) & bit) box(look.heavy & bit ? '#ff2a1a' : '#b8452c', x + (w >> 1), y + (h >> 1), look.heavy & bit ? 3 : 1, h >> 1);
    }
  });
  // Hair or helmet, eyes, belt, boots and gloves.
  const helmet = look.armour >= 4;
  box(helmet ? VEST[4] : '#3a2f25', helmet ? 17 : 19, 3, helmet ? 14 : 10, helmet ? 6 : 4);
  box('#10100c', 21, 10, 2, 1);
  box('#10100c', 25, 10, 2, 1);
  box('#2a2820', 15, 40, 18, 2);
  box('#24211b', 14, 62, 9, 5);
  box('#24211b', 25, 62, 9, 5);
  if (look.armour) {
    const colour = VEST[look.armour];
    box(colour, 16, 17, 4, 4);
    box(colour, 28, 17, 4, 4);
    box(colour, 15, 20, 18, look.armour >= 4 ? 19 : 16);
    if (look.armour >= 3) box('#ffffff22', 18, 21, 12, 8);
    for (const x of [16, 22, 28]) box('#00000055', x, 31, 4, 5);
  }
  // Broken bones, over everything worn.
  ZONES.forEach((parts, zone) => {
    if (look.broken & 1 << zone) for (const [x, y, w, h] of parts) box('#f4f0e0', x, y + (h >> 1), w, 2);
  });
  // The gun is held across the body, pointing left.
  const [barrel, body, stock] = GUNS[look.gun];
  const x = 24 - (barrel + body + stock >> 1);
  box('#0c0c0a', x - 1, 35, barrel + body + stock + 2, 5);
  box('#6a6c68', x, 37, barrel, 1);
  box('#3a3c3a', x + barrel, 36, body, 3);
  box('#5a4632', x + barrel + body, 36, stock, 3);
  box('#0c0c0a', x + barrel + (body >> 1), 39, 3, 5);
  box(CLOTH[0], x + barrel - 1, 38, 3, 3);
  box(CLOTH[0], x + barrel + body - 2, 38, 3, 3);
}

export class Avatar {
  // `pick` is given the place of a gun that was clicked.
  constructor(parent, pick) {
    this.root = parent;
    this.pick = pick;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'avatar';
    this.canvas.width = W;
    this.canvas.height = H;
    this.root.append(this.canvas);
    this.worn = element(this.root, 'worn');
    this.shown = '';
  }

  // `look` is the state of the body, `lines` what the hands are doing and which wounds there are.
  draw(gear, look, lines, hover) {
    const key = JSON.stringify([gear, look, lines]);
    if (key === this.shown) return;
    this.shown = key;
    paint(this.canvas.getContext('2d'), look);
    this.worn.replaceChildren();
    gear.guns.forEach((item, i) => {
      const held = i === gear.held;
      const el = element(this.worn, `slot${held ? ' held' : ''}`, `${i + 1}  ${item.label}${held ? '  in hand' : ''}`);
      el.dataset.slot = i;
      el.addEventListener('pointerdown', (e) => { if (e.button === 0) this.pick(i); });
      el.addEventListener('pointerenter', () => hover(item));
      el.addEventListener('pointerleave', () => hover(null));
    });
    const vest = element(this.worn, 'slot vest', gear.armour ? gear.armour.label : 'No armour');
    if (gear.armour) {
      vest.addEventListener('pointerenter', () => hover(gear.armour));
      vest.addEventListener('pointerleave', () => hover(null));
    }
    element(this.worn, 'state', lines);
  }
}
