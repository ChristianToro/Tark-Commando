// Text over the canvas. The words are chosen here; the numbers all come from the game.
import { H } from './render.js';

const MAGAZINE = ['full', 'about half', 'nearly empty', 'empty', '?'];
const MODES = ['semi', 'burst', 'auto'];
const ACTIONS = ['', 'reloading', 'loading', 'clearing jam', 'checking magazine', 'drawing', 'changing attachments',
  'bandaging', 'tying a tourniquet', 'splinting', 'using a medkit', 'taking painkillers', 'searching'];
const ENDINGS = ['', 'You died', 'You made it out', 'Time ran out'];
const MEDS = ['Bandage', 'Tourniquet', 'Splint', 'Medkit', 'Painkillers'];

const time = (ticks) => {
  const s = Math.ceil(ticks / 60);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export class Hud {
  constructor(root, names) {
    this.names = names;
    this.hp = root.querySelector('#hp');
    this.gun = root.querySelector('#gun');
    this.message = root.querySelector('#message');
    this.help = root.querySelector('#help');
    this.clock = root.querySelector('#clock');
    this.prompt = root.querySelector('#prompt');
    this.report = null;
    this.shown = '';
    // Whether the raid is part of a campaign, or practice.
    this.campaign = false;
  }

  draw(words) {
    const phase = words[H.PHASE];
    const ready = words[H.PHASE_TICKS] > 40;
    const key = [phase, ready, ...words.subarray(H.HP, H.HURT), ...words.subarray(H.GUN, H.PROGRESS), ...words.subarray(H.JAMMED, H.SIGHTS), ...words.subarray(H.LIGHT, H.RELIEF), words[H.RELIEF] > 0,
      ...words.subarray(H.MEDS, H.TIME), Math.ceil(words[H.TIME] / 60), ...words.subarray(H.NEAR, H.LEAVING), words[H.MARKING] > 0, words[H.ALARM] > 0, words[H.RULE], Math.sign(words[H.BOSS]), words[H.NOTE] > 0, this.report !== null].join();
    if (key === this.shown) return;
    this.shown = key;
    this.hp.textContent = this.bodyText(words);
    this.hp.classList.toggle('low', words[H.HP] <= 35 || words[H.HEAVY] !== 0);
    this.gun.textContent = this.gunText(words);
    this.gun.classList.toggle('low', words[H.JAMMED] === 1 || words[H.MAGAZINE] === 2 || words[H.MAGAZINE] === 3);
    this.gun.hidden = words[H.SCREEN] === 1;
    this.hp.hidden = words[H.SCREEN] === 1;
    if (words[H.KILLS] > 0 || words[H.SCREEN]) this.help.hidden = true;
    this.clock.textContent = this.clockText(words);
    this.clock.classList.toggle('low', words[H.TIME] < 3600 || words[H.ALARM] > 0);
    this.prompt.textContent = phase === 0 && !words[H.SCREEN] ? this.promptText(words) : '';
    this.message.hidden = phase === 0;
    if (phase === 0) this.report = null;
    this.message.textContent = [
      ENDINGS[phase], `${words[H.KILLS]} enemies killed`, ...this.reportLines(phase), '', ready ? (this.campaign ? 'Click or press Enter to go back to the bunker' : 'Click or press Enter to go again') : ' ',
    ].join('\n');
  }

  // Nothing of the raid stays up in the bunker.
  clear() {
    this.report = null;
    this.shown = '';
    this.message.hidden = true;
    this.clock.textContent = '';
    this.prompt.textContent = '';
  }

  // For the bag screen, which lists the guns and the medicine itself.
  stateText(words) {
    const [, round, state, spare] = this.gunText(words).split('\n');
    return [round, state, spare, ...this.woundLines(words)].join('\n');
  }

  // Dying loses everything carried, so say what that was.
  reportLines(phase) {
    if (!this.report) return [];
    const { ticks, worth, brought, goods, jobs, map } = this.report;
    const out = phase === 2;
    const found = goods.map((g) => (g.count > 1 ? `${g.count} x ${g.name}` : g.name));
    const rows = [];
    for (let i = 0; i < found.length; i += 3) rows.push(found.slice(i, i + 3).join(', '));
    return [
      `${map}, ${time(ticks)}`, '',
      out ? `Carried out: worth ${worth} (${worth >= brought ? '+' : ''}${worth - brought})` : `Lost: everything carried, worth ${worth}`,
      ...rows,
      ...jobs.filter((j) => j.have >= j.count).map((j) => `Quest: ${j.text}`),
    ];
  }

  clockText(words) {
    const news = words[H.BOSS] === 0 ? 'The gate is open' : words[H.ALARM] > 0 ? 'Reinforcements!' : words[H.BOSS] > 0 ? this.names.boss : '';
    return [time(words[H.TIME]), news].filter(Boolean).join('\n');
  }

  promptText(words) {
    const way = words[H.EXIT] >= 0 && this.names.ways[words[H.MAP] * 3 + words[H.EXIT]];
    if (way && words[H.EXIT_OPEN]) return `${way}: hold on...`;
    if (words[H.MARKING] > 0) return 'Marking the spot: hold on...';
    // `Rule.id` in core/content/maps.blood.
    if (words[H.RULE] === 1) return `${way}: flooded`;
    if (words[H.RULE] === 3) return words[H.BOSS] === -1 ? `${way}: sealed` : `${way}: not while ${this.names.boss} is standing`;
    if (words[H.RULE] === 2) return `${way}: wants goods worth ${words[H.FARE]}, you have ${words[H.GOODS]}`;
    if (words[H.NEAR] >= 0 && words[H.ACTION] === 0) return `${this.names.loot[words[H.NEAR]]}   E: search   F: take all`;
    if (words[H.NOTE] > 0) return this.campaign ? 'You read a note. It will be in the bunker, under Story.' : 'You read a note.';
    return '';
  }

  bodyText(words) {
    const carried = MEDS.map((name, i) => [name, words[H.MEDS + i]]).filter(([, n]) => n > 0).map(([name, n]) => `${name} ${n}`);
    return [...this.woundLines(words), words[H.ARMOUR] > 0 && `Vest ${words[H.ARMOUR_LEFT]}%`, carried.join('  ') || 'No medicine'].filter(Boolean).join('\n');
  }

  woundLines(words) {
    const wounds = [
      words[H.HEAVY] && 'Heavy bleeding', words[H.LIGHT] && 'Bleeding', words[H.BROKEN] && 'Broken bone',
      words[H.PAIN] ? 'In pain' : words[H.RELIEF] > 0 && 'Painkillers working',
    ].filter(Boolean);
    return [
      wounds.join(', '),
      words[H.TREAT] >= 0 && `H: ${MEDS[words[H.TREAT]].toLowerCase()}`,
    ].filter(Boolean);
  }

  gunText(words) {
    const { guns, rounds, mods } = this.names;
    const fitted = mods.filter((_, i) => words[H.MODS] & 1 << i).map((m) => m.toLowerCase());
    const state = words[H.ACTION] ? ACTIONS[words[H.ACTION]]
      : words[H.JAMMED] ? 'JAMMED: press R'
        : `Magazine ${MAGAZINE[words[H.MAGAZINE]]}`;
    const spare = [words[H.SPARES] && `${words[H.SPARES]} spare`, words[H.LOOSE] && `${words[H.LOOSE]} loose`].filter(Boolean).join(', ') || 'no spares';
    return [
      [guns[words[H.GUN]], ...fitted].join(', '),
      `${rounds[words[H.ROUND]] ?? 'chamber empty'}, ${MODES[words[H.MODE]]}`,
      state,
      `${spare}   Grenades ${words[H.GRENADES]}`,
    ].join('\n');
  }
}
