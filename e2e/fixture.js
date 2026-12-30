import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test as base, expect } from '@playwright/test';

export { expect };

const replayTool = fileURLToPath(new URL('../build/replay', import.meta.url));
export const wasm = readFileSync(new URL('../build/site/game.wasm', import.meta.url));

// Every browser test fails on a console error or an uncaught exception.
export const test = base.extend({
  page: async ({ page }, use) => {
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(String(e)));
    await use(page);
    expect(errors).toEqual([]);
  },
});

export async function open(page) {
  await page.goto('/?practice');
  await page.waitForFunction(() => window.tc);
}

// A whole raid played by the scripted bot, as an input log.
export const botRaid = (seed, map = 0) => recorded(['bot', seed, map]);

// The first raid of a new campaign, with the first quest taken on.
export const campaignRaid = (seed) => recorded(['campaign', seed]);

// The next raid of a saved campaign, on any map that is open to it.
export const savedRaid = (save, map) => recorded(['raid', map], save);

function recorded(args, input) {
  const { stdout, stderr, status } = spawnSync(replayTool, args.map(String), { input, maxBuffer: 1 << 26 });
  if (status !== 0) throw new Error(`replay tool failed: ${stderr}`);
  return { log: stdout, summary: stderr.toString().trim() };
}

export function nativeHashes(seed, log, map = 0) {
  return execFileSync(replayTool, ['hash', String(seed), String(map)], { input: log }).toString().trim().split('\n');
}

// Runs a log through a Game. Also sent to the page as source, so it can't use outside names.
export function replay(game, seed, log, map = 0) {
  const view = new DataView(log.buffer, log.byteOffset, log.byteLength);
  const steps = log.byteLength / 16;
  game.open(seed, 0, map);
  const lines = [`0 ${game.hash()}`];
  for (let t = 1; t <= steps; t++) {
    const at = (t - 1) * 16;
    game.step(view.getUint32(at, true), view.getInt32(at + 4, true), view.getInt32(at + 8, true), view.getUint32(at + 12, true));
    if (t % 500 === 0 || t === steps) lines.push(`${t} ${game.hash()}`);
  }
  return lines;
}

// Sets up `window.lab` in the page: a private Game, a decoded log, and the shell's loop stopped.
export async function lab(page, log) {
  await open(page);
  await page.evaluate(async ({ b64, fn }) => {
    const { Game } = await import('/game.js');
    window.tc.hold = true;
    window.lab = {
      game: await Game.load(await (await fetch('/game.wasm')).arrayBuffer()),
      log: Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)),
      replay: (0, eval)(`(${fn})`),
    };
  }, { b64: log.toString('base64'), fn: replay.toString() });
}
