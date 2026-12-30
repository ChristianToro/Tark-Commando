import { Audio } from './audio.js';
import { Bags } from './bags.js';
import { Game } from './game.js';
import { Hud } from './hud.js';
import { Bunker, OP } from './bunker.js';
import { BAG, Input } from './input.js';
import { H, HEADER, Renderer } from './render.js';
import * as saves from './save.js';

const TICK_MS = 1000 / 60;
const MAX_CATCH_UP = 5;

const canvas = document.getElementById('screen');
const stats = document.getElementById('stats');
// `?practice` is a raid with every gun and nothing at stake. It never touches the campaign.
// `?practice&map=2` does the same on the second map, and 3 on the third, boss included.
const params = new URLSearchParams(location.search);
const practice = params.has('practice');
const practiceMap = Math.min(Math.max(Number(params.get('map')) || 1, 1), 3) - 1;

function crash(error) {
  if (!practice) saves.markCrashed();
  const el = document.getElementById('crash');
  el.textContent = `The game crashed.\n\n${error?.stack ?? error}`;
  el.hidden = false;
  console.error(error);
}

const newSeed = () => `new ${crypto.getRandomValues(new BigUint64Array(1))[0]}`;

async function boot() {
  if (!practice && !await saves.claim()) {
    document.getElementById('taken').hidden = false;
    return;
  }
  const response = await fetch('game.wasm');
  if (!response.ok) throw new Error(`game.wasm: HTTP ${response.status}`);
  const game = await Game.load(await response.arrayBuffer());
  if (practice) game.open(1n, 0, practiceMap);
  const input = new Input(canvas);
  const renderer = new Renderer(canvas, game.atlas());
  const audio = new Audio(game.sounds());
  const hud = new Hud(document, game.names());
  const bags = new Bags(document, (cmd) => input.order(cmd), (gun) => input.tap(gun + 1 << 14));
  input.claimed = (code) => code === 'KeyR' && bags.grids.drag !== null;
  const pause = document.getElementById('pause');
  const names = game.names();
  let inBunker = false;

  const keep = () => { if (!practice) saves.write(game.save()); };

  function enterBunker() {
    inBunker = true;
    input.on = false;
    input.forget();
    hud.clear();
    bags.draw(null);
    bunker.show(game.panel());
  }

  function enterRaid() {
    inBunker = false;
    input.on = true;
    input.forget();
    bunker.show(null);
  }

  function open(text) {
    if (!game.load(text)) return false;
    keep();
    enterBunker();
    return true;
  }

  const picker = document.getElementById('picker');
  picker.addEventListener('change', async () => {
    const text = await picker.files[0]?.text();
    picker.value = '';
    if (text === undefined) return;
    bunker.say = open(text) ? 'Loaded.' : 'That file is not a save this version can read. Nothing was changed.';
    bunker.draw();
  });

  // Everything done in the bunker is saved at once. Setting off is saved too, so that leaving mid-raid
  // counts.
  const bunker = new Bunker(document, (op, at) => {
    const verdict = game.order(op, at);
    if (verdict !== 1) return names.verdicts[verdict];
    keep();
    if (op === OP.deploy) enterRaid(); else bunker.view = game.panel();
    return '';
  }, {
    save: () => saves.download(game.save()),
    load: () => picker.click(),
    restart: () => { if (confirm('Start a new campaign? This one will be gone unless you save it to a file first.')) open(newSeed()); },
  });
  hud.campaign = !practice;

  let last = performance.now();
  let owed = 0;
  let frames = 0;
  let busy = 0;
  let since = last;

  // Tests set `hold` to draw their own frames.
  const shell = { game, renderer, audio, hud, bags, bunker, paint, setPaused, step, paused: false, hold: false };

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
      // The campaign has taken in the result already.
      if (from === game) keep();
      hud.draw(from.frame());
    }
    // Copied, because the panel is written over the frame.
    const kept = open ? Array.from(words.subarray(0, HEADER)) : null;
    bags.draw(open ? from.panel() : null, kept, open ? hud.stateText(kept) : '');
    return phase;
  }

  // One tick. Once the player has seen the report, there is no raid left and the bunker comes up.
  function step(buttons, aimX, aimY, cmd) {
    if (!inBunker && !game.step(buttons, aimX, aimY, cmd)) enterBunker();
  }

  // The raid stands still. Time spent paused is never made up.
  function setPaused(on) {
    if (shell.paused === on || (on && (hud.report || inBunker))) return;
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
        if (!shell.paused) step(input.take(), input.aimX, input.aimY, input.takeOrder());
        owed -= TICK_MS;
      }
      if (!inBunker) paint(game);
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
  if (!practice) {
    const saved = saves.read();
    if (!saved || !open(saved)) {
      // Something unreadable is kept to one side rather than written over.
      if (saved) saves.setAside(saved);
      open(newSeed());
      if (saved) {
        bunker.say = 'The saved campaign could not be read, so this is a new one. The old one was kept: see the README.';
        bunker.draw();
      }
    }
  }
  requestAnimationFrame(tick);
  window.tc = shell;
}

boot().catch(crash);
