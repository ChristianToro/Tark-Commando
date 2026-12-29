// M0 exit checks: the same inputs hash the same natively and in WebAssembly, memory
// stays flat, and the box moves from the keyboard. The frame-time check is in perf.spec.js.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { Game, INPUT_BYTES } from '../web/game.js';
import { expect, open, test } from './fixture.js';

const TICKS = 10_000;
const wasm = readFileSync(new URL('../build/site/game.wasm', import.meta.url));

// Inputs held for a few ticks at a time, with some aim values far outside the screen.
function makeLog(seed) {
  const log = Buffer.alloc(TICKS * INPUT_BYTES);
  let s = seed >>> 0;
  const next = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s; };
  let buttons = 0;
  for (let t = 0; t < TICKS; t++) {
    if (t % 7 === 0) buttons = next() >>> 27;
    log.writeUInt32LE(buttons, t * INPUT_BYTES);
    log.writeInt32LE(next() | 0, t * INPUT_BYTES + 4);
    log.writeInt32LE((next() >>> 8) % 70000, t * INPUT_BYTES + 8);
  }
  return log;
}

// Serialised into the page too, so it must not use anything outside its arguments.
function replay(game, seed, log) {
  const view = new DataView(log.buffer, log.byteOffset, log.byteLength);
  game.open(seed);
  const lines = [`0 ${game.hash()}`];
  for (let t = 1; t <= log.byteLength / 12; t++) {
    const at = (t - 1) * 12;
    game.step(view.getUint32(at, true), view.getInt32(at + 4, true), view.getInt32(at + 8, true));
    if (t % 1000 === 0) lines.push(`${t} ${game.hash()}`);
  }
  return lines;
}

const player = (page) => page.evaluate(() => {
  const words = window.tc.game.frame();
  const at = words.length - 4;
  return { x: words[at + 1], y: words[at + 2] };
});

for (const seed of [1, 42, 987654321]) {
  test(`native, Node and Chrome agree on seed ${seed}`, async ({ page }) => {
    const log = makeLog(seed);
    const native = execFileSync(new URL('../build/replay', import.meta.url).pathname, [String(seed)], { input: log })
      .toString().trim().split('\n');
    expect(native).toHaveLength(TICKS / 1000 + 1);
    expect(new Set(native.map((l) => l.split(' ')[1])).size).toBe(native.length);
    expect(replay(await Game.load(wasm), BigInt(seed), log)).toEqual(native);

    await open(page);
    const chrome = await page.evaluate(async ({ fn, seed, b64 }) => {
      const { Game } = await import('/game.js');
      const game = await Game.load(await (await fetch('/game.wasm')).arrayBuffer());
      const log = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      return (0, eval)(`(${fn})`)(game, BigInt(seed), log);
    }, { fn: replay.toString(), seed, b64: log.toString('base64') });
    expect(chrome).toEqual(native);
  });
}

test('memory is flat over a long run and many reopenings', async () => {
  const game = await Game.load(wasm);
  game.frame();
  const before = game.memoryBytes;
  for (let t = 0; t < 200_000; t++) { game.step(t & 31, t, t); game.frame(); }
  expect(game.memoryBytes).toBe(before);
  for (let n = 0; n < 2_000; n++) game.open(BigInt(n));
  expect(game.memoryBytes).toBe(before);
});

test('bad handles and short buffers are refused', async () => {
  const game = await Game.load(wasm);
  const { handle, x } = game;
  expect(x.tc_step(handle, game.inputPtr, 4)).toBe(0);
  game.close();
  expect(x.tc_step(handle, game.inputPtr, INPUT_BYTES)).toBe(0);
  expect(x.tc_frame(handle, game.outPtr, game.outSize)).toBe(0);
  expect(x.tc_close(handle)).toBe(0);
});

test('the keyboard moves the box and the box is drawn', async ({ page }) => {
  await open(page);
  const start = await player(page);
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(400);
  await page.keyboard.up('KeyD');
  const right = await player(page);
  expect(right.x).toBeGreaterThan(start.x);
  expect(right.y).toBe(start.y);
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(400);
  await page.keyboard.up('ArrowUp');
  expect((await player(page)).y).toBeLessThan(right.y);

  await page.waitForTimeout(100);
  const at = await player(page);
  const pixel = await page.evaluate(({ x, y }) =>
    [...document.getElementById('screen').getContext('2d').getImageData(Math.round(x / 256), Math.round(y / 256), 1, 1).data], at);
  expect(pixel).toEqual([0xd8, 0xc3, 0x7a, 255]);
  await expect(page.locator('#crash')).toBeHidden();
  await page.screenshot({ path: 'test-results/m0.png' });
});
