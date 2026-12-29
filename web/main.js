import { Game } from './game.js';
import { Input } from './input.js';
import { Renderer } from './render.js';

const TICK_MS = 1000 / 60;
const MAX_CATCH_UP = 5;

const canvas = document.getElementById('screen');
const stats = document.getElementById('stats');

function crash(error) {
  const el = document.getElementById('crash');
  el.textContent = `The game crashed.\n\n${error?.stack ?? error}`;
  el.hidden = false;
  console.error(error);
}

async function boot() {
  const response = await fetch('game.wasm');
  if (!response.ok) throw new Error(`game.wasm: HTTP ${response.status}`);
  const game = await Game.load(await response.arrayBuffer());
  const input = new Input(canvas);
  const renderer = new Renderer(canvas);
  let last = performance.now();
  let owed = 0;
  let frames = 0;
  let busy = 0;
  let since = last;

  function tick(now) {
    try {
      // After a long gap (a hidden tab), drop the lost time instead of replaying it.
      owed = Math.min(owed + Math.max(0, now - last), TICK_MS * MAX_CATCH_UP);
      last = now;
      const start = performance.now();
      while (owed >= TICK_MS) {
        game.step(input.buttons, input.aimX, input.aimY);
        owed -= TICK_MS;
      }
      renderer.draw(game.frame());
      busy += performance.now() - start;
      frames += 1;
      if (now - since >= 500) {
        stats.textContent = `${Math.round(frames * 1000 / (now - since))} fps  ${(busy / frames).toFixed(2)} ms`;
        frames = 0;
        busy = 0;
        since = now;
      }
      requestAnimationFrame(tick);
    } catch (error) {
      crash(error);
    }
  }
  requestAnimationFrame(tick);
  window.tc = { game, renderer };
}

boot().catch(crash);
