// Text over the canvas. The words are chosen here; the numbers all come from the game.
import { H } from './render.js';

const MAGAZINE = ['full', 'about half', 'nearly empty', 'empty', '?'];
const MODES = ['semi', 'burst', 'auto'];
const ACTIONS = ['', 'reloading', 'loading', 'clearing jam', 'checking magazine', 'drawing', 'changing attachments'];

export class Hud {
  constructor(root, names) {
    this.names = names;
    this.hp = root.querySelector('#hp');
    this.gun = root.querySelector('#gun');
    this.message = root.querySelector('#message');
    this.help = root.querySelector('#help');
    this.shown = '';
  }

  draw(words) {
    const phase = words[H.PHASE];
    const ready = words[H.PHASE_TICKS] > 40;
    const key = [phase, ready, ...words.subarray(H.HP, H.HURT), ...words.subarray(H.GUN, H.PROGRESS), ...words.subarray(H.JAMMED, H.SIGHTS)].join();
    if (key === this.shown) return;
    this.shown = key;
    const armour = words[H.ARMOUR] > 0 ? `Vest ${words[H.ARMOUR_LEFT]}%\n` : '';
    this.hp.textContent = `${armour}Health ${words[H.HP]}`;
    this.hp.classList.toggle('low', words[H.HP] <= 35);
    this.gun.textContent = this.gunText(words);
    this.gun.classList.toggle('low', words[H.JAMMED] === 1 || words[H.MAGAZINE] === 2 || words[H.MAGAZINE] === 3);
    if (words[H.KILLS] > 0) this.help.hidden = true;
    this.message.hidden = phase === 0;
    const title = phase === 1 ? 'You died' : 'You made it out';
    this.message.textContent = `${title}\n${words[H.KILLS]} strays killed\n${ready ? 'Click or press Enter to go again' : ' '}`;
  }

  gunText(words) {
    const { guns, rounds, kits } = this.names;
    const kit = words[H.KIT] ? `, ${kits[words[H.KIT]]}` : '';
    const state = words[H.ACTION] ? ACTIONS[words[H.ACTION]]
      : words[H.JAMMED] ? 'JAMMED: press R'
        : `Magazine ${MAGAZINE[words[H.MAGAZINE]]}`;
    const spare = [words[H.SPARES] && `${words[H.SPARES]} spare`, words[H.LOOSE] && `${words[H.LOOSE]} loose`].filter(Boolean).join(', ') || 'no spares';
    return [
      `${guns[words[H.GUN]]}${kit}`,
      `${rounds[words[H.ROUND]] ?? 'chamber empty'}, ${MODES[words[H.MODE]]}`,
      state,
      `${spare}   Grenades ${words[H.GRENADES]}`,
    ].join('\n');
  }
}
