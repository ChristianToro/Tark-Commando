// Text over the canvas. The words are chosen here; the numbers all come from the game.
import { H } from './render.js';

const MAGAZINE = ['full', 'about half', 'nearly empty', 'empty', '?'];
const MODES = ['semi', 'burst', 'auto'];
const ACTIONS = ['', 'reloading', 'loading', 'clearing jam', 'checking magazine', 'drawing', 'changing attachments',
  'bandaging', 'tying a tourniquet', 'splinting', 'using a medkit', 'taking painkillers'];
const MEDS = ['Bandage', 'Tourniquet', 'Splint', 'Medkit', 'Painkillers'];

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
    const key = [phase, ready, ...words.subarray(H.HP, H.HURT), ...words.subarray(H.GUN, H.PROGRESS), ...words.subarray(H.JAMMED, H.SIGHTS), ...words.subarray(H.LIGHT, H.RELIEF), words[H.RELIEF] > 0,
      ...words.subarray(H.MEDS, H.PAIN + 1)].join();
    if (key === this.shown) return;
    this.shown = key;
    this.hp.textContent = this.bodyText(words);
    this.hp.classList.toggle('low', words[H.HP] <= 35 || words[H.HEAVY] !== 0);
    this.gun.textContent = this.gunText(words);
    this.gun.classList.toggle('low', words[H.JAMMED] === 1 || words[H.MAGAZINE] === 2 || words[H.MAGAZINE] === 3);
    if (words[H.KILLS] > 0) this.help.hidden = true;
    this.message.hidden = phase === 0;
    const title = phase === 1 ? 'You died' : 'You made it out';
    this.message.textContent = `${title}\n${words[H.KILLS]} enemies killed\n${ready ? 'Click or press Enter to go again' : ' '}`;
  }

  bodyText(words) {
    const carried = MEDS.map((name, i) => [name, words[H.MEDS + i]]).filter(([, n]) => n > 0).map(([name, n]) => `${name} ${n}`);
    const wounds = [
      words[H.HEAVY] && 'Heavy bleeding', words[H.LIGHT] && 'Bleeding', words[H.BROKEN] && 'Broken bone',
      words[H.PAIN] ? 'In pain' : words[H.RELIEF] > 0 && 'Painkillers working',
    ].filter(Boolean);
    return [
      wounds.join(', '),
      words[H.TREAT] >= 0 && `H: ${MEDS[words[H.TREAT]].toLowerCase()}`,
      words[H.ARMOUR] > 0 && `Vest ${words[H.ARMOUR_LEFT]}%`,
      carried.join('  ') || 'No medicine',
    ].filter(Boolean).join('\n');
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
