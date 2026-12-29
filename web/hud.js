// Text over the canvas. The words are chosen here; the numbers all come from the game.
import { H } from './render.js';

const MAGAZINE = ['full', 'about half', 'nearly empty', 'empty', 'reloading'];

export class Hud {
  constructor(root) {
    this.hp = root.querySelector('#hp');
    this.gun = root.querySelector('#gun');
    this.message = root.querySelector('#message');
    this.help = root.querySelector('#help');
    this.shown = '';
  }

  draw(words) {
    const phase = words[H.PHASE];
    const ready = words[H.PHASE_TICKS] > 40;
    const key = [phase, ready, words[H.HP], words[H.MAGAZINE], words[H.GRENADES], words[H.KILLS]].join();
    if (key === this.shown) return;
    this.shown = key;
    this.hp.textContent = `Health ${words[H.HP]}`;
    this.hp.classList.toggle('low', words[H.HP] <= 35);
    this.gun.textContent = `Magazine ${MAGAZINE[words[H.MAGAZINE]]}\nGrenades ${words[H.GRENADES]}`;
    this.gun.classList.toggle('low', words[H.MAGAZINE] >= 2);
    if (words[H.KILLS] > 0) this.help.hidden = true;
    this.message.hidden = phase === 0;
    const title = phase === 1 ? 'You died' : 'You made it out';
    this.message.textContent = `${title}\n${words[H.KILLS]} strays killed\n${ready ? 'Click or press Enter to go again' : ' '}`;
  }
}
