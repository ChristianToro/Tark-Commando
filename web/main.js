import { Audio } from './audio.js';
import { Bags } from './bags.js';
import { Game } from './game.js';
import { Hud } from './hud.js';
import { BAG, Input } from './input.js';
import { H, Renderer } from './render.js';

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
  const renderer = new Renderer(canvas, game.atlas());
  const audio = new Audio(game.sounds());
  const hud = new Hud(document, game.names());
  const bags = new Bags(document, (cmd) => input.order(cmd));
  const pause = document.getElementById('pause');
  let last = performance.now();
  let owed = 0;
  let frames = 0;
  let busy = 0;
  let since = last;

  // Tests set `hold` to draw their own frames.
  const shell = { game, renderer, audio, hud, bags, paint, setPaused, paused: false, hold: false };

  // Draws the current state of a game. A panel overwrites the frame, so it is read last.
  function paint(from) {
    const words = from.frame();
    renderer.draw(words);
    hud.draw(words);
    if (!shell.hold) audio.play(words);
    const phase = words[H.PHASE];
    const open = words[H.SCREEN] === 1;
    if (phase !== 0 && !hud.report) {
      hud.report = from.panel();
      hud.draw(from.frame());
    }
    bags.draw(open ? from.panel() : null);
    return phase;
  }

  // The raid stands still. Time spent paused is never made up.
  function setPaused(on) {
    if (shell.paused === on || (on && hud.report)) return;
    shell.paused = on;
    pause.hidden = !on;
    input.forget();
  }
  addEventListener('keydown', (e) => {
    if (e.repeat || (e.code !== 'Escape' && e.code !== 'KeyP')) return;
    if (e.code === 'Escape' && bags.open && !shell.paused) input.tap(BAG);
    else setPaused(!shell.paused);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });

  function tick(now) {
    if (shell.hold) return;
    try {
      // After a long gap (a hidden tab), drop the lost time instead of replaying it.
      owed = Math.min(owed + Math.max(0, now - last), TICK_MS * MAX_CATCH_UP);
      last = now;
      const start = performance.now();
      while (owed >= TICK_MS) {
        if (!shell.paused) game.step(input.take(), input.aimX, input.aimY, input.takeOrder());
        owed -= TICK_MS;
      }
      paint(game);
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
  window.tc = shell;
}

boot().catch(crash);
