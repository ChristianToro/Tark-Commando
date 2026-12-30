// Whole raids: every build agrees on them, memory stays flat, and a person can play one.
import { Game, INPUT_BYTES } from '../web/game.js';
import { botRaid, expect, lab, nativeHashes, open, replay, test, wasm } from './fixture.js';

// Buttons mashed at random with wild aim, long enough to die and restart many times.
function mashed(seed, ticks) {
  const log = Buffer.alloc(ticks * INPUT_BYTES);
  let s = seed >>> 0;
  const next = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s; };
  let buttons = 0;
  for (let t = 0; t < ticks; t++) {
    if (t % 11 === 0) buttons = next() >>> 14;
    log.writeUInt32LE(buttons, t * INPUT_BYTES);
    log.writeInt32LE(next() | 0, t * INPUT_BYTES + 4);
    log.writeInt32LE((next() >>> 8) % 70000, t * INPUT_BYTES + 8);
  }
  return log;
}

const cases = [
  ['bot raid', 1], ['bot raid', 2], ['bot raid', 3], ['mashed buttons', 7],
];
for (const [kind, seed] of cases) {
  test(`native, Node and Chrome agree: ${kind}, seed ${seed}`, async ({ page }) => {
    let log;
    if (kind === 'bot raid') {
      const raid = botRaid(seed);
      expect(raid.summary).toMatch(/^Phase\.(Out|Dead) /);
      if (seed === 1) expect(raid.summary).toContain('Phase.Out');
      log = raid.log;
    } else {
      log = mashed(seed, 12_000);
    }
    const native = nativeHashes(seed, log);
    expect(native.length).toBeGreaterThan(3);
    expect(new Set(native.map((l) => l.split(' ')[1])).size).toBe(native.length);
    expect(replay(await Game.load(wasm), BigInt(seed), log)).toEqual(native);
    await lab(page, log);
    expect(await page.evaluate((s) => window.lab.replay(window.lab.game, BigInt(s), window.lab.log), seed)).toEqual(native);
  });
}

test('memory is flat over many raids', async () => {
  const game = await Game.load(wasm);
  const { log } = botRaid(1);
  const raid = () => {
    game.open(1n);
    for (let at = 0; at < log.length; at += INPUT_BYTES) {
      game.step(log.readUInt32LE(at), log.readInt32LE(at + 4), log.readInt32LE(at + 8));
      game.frame();
    }
  };
  raid();
  raid();
  const before = game.memoryBytes;
  for (let n = 0; n < 40; n++) raid();
  expect(game.memoryBytes).toBe(before);
});

test('bad handles, short buffers and unknown sounds are refused', async () => {
  const game = await Game.load(wasm);
  const { handle, x } = game;
  expect(x.tc_step(handle, game.inputPtr, 4)).toBe(0);
  expect(x.tc_sfx(99, game.outPtr, game.outSize)).toBe(0);
  game.close();
  expect(x.tc_step(handle, game.inputPtr, INPUT_BYTES)).toBe(0);
  expect(x.tc_frame(handle, game.outPtr, game.outSize)).toBe(0);
  expect(x.tc_close(handle)).toBe(0);
});

test('keyboard and mouse move, shoot, throw and reload', async ({ page }) => {
  await open(page);
  // Header words: 5 camera y, 11 magazine, 12 grenades. Cue 0 is a shot.
  const word = (i) => page.evaluate((n) => window.tc.game.frame()[n], i);
  const box = await page.locator('#screen').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + 10);
  await page.waitForTimeout(500);
  const camera = await word(5);
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(500);
  await page.keyboard.up('KeyW');
  expect(await word(5)).toBeLessThan(camera);

  await page.mouse.down();
  await page.waitForTimeout(1500);
  await page.mouse.up();
  expect(await page.evaluate(() => window.tc.audio.played)).toBeGreaterThan(5);
  await page.keyboard.press('KeyR');
  await expect(page.locator('#gun')).toContainText('reloading');
  await expect(page.locator('#gun')).toContainText('Magazine full');

  const grenades = await word(12);
  await page.keyboard.press('KeyG');
  await expect.poll(() => word(12)).toBe(grenades - 1);
  await expect(page.locator('#crash')).toBeHidden();
});

test('guns: aim, switch, fire modes, magazine check, attachments and ammo', async ({ page }) => {
  await open(page);
  // Back off to the bottom wall first: standing still in sight of strays is fatal.
  await page.keyboard.down('KeyS');
  await page.waitForTimeout(700);
  await page.keyboard.up('KeyS');
  // Header word 28 is how far the sights are up.
  await page.mouse.down({ button: 'right' });
  await expect.poll(() => page.evaluate(() => window.tc.game.frame()[28])).toBe(1024);
  await page.mouse.up({ button: 'right' });
  const gun = page.locator('#gun');
  await page.keyboard.press('Digit4');
  await expect(gun).toContainText('Carbine');
  await expect(gun).toContainText('auto');
  await expect(gun).toContainText('Magazine ?');
  await page.keyboard.press('KeyB');
  await expect(gun).toContainText('burst');
  await page.keyboard.press('KeyT');
  await expect(gun).toContainText('Magazine full');
  await page.keyboard.press('KeyX');
  await expect(gun).toContainText('assault kit');
  await page.keyboard.press('KeyV');
  await expect(gun).toContainText('reloading');
  await expect(page.locator('#crash')).toBeHidden();
});

test('health: wounds show, and H treats them', async ({ page }) => {
  await lab(page, botRaid(1).log);
  // Play the bot's raid until it is about to treat something, then hand over to the heal key.
  const seen = await page.evaluate(() => {
    const { game, log } = window.lab;
    const v = new DataView(log.buffer);
    game.open(1n);
    for (let t = 0; t < log.length / 12; t++) {
      const buttons = v.getUint32(t * 12, true);
      if (buttons & 131072) break;
      game.step(buttons, v.getInt32(t * 12 + 4, true), v.getInt32(t * 12 + 8, true));
    }
    const draw = () => {
      const words = game.frame();
      window.tc.renderer.draw(words);
      window.tc.hud.draw(words);
      return Array.from(words.subarray(0, 48));
    };
    const before = draw();
    const hurt = document.querySelector('#hp').textContent;
    game.step(131072, 0, 0);
    game.step(0, 0, 0);
    draw();
    return { treat: before[44], zones: before.slice(30, 35), hurt, busy: document.querySelector('#gun').textContent };
  });
  expect(seen.treat).toBeGreaterThanOrEqual(0);
  expect(Math.min(...seen.zones)).toBeLessThan(100);
  expect(seen.hurt).toContain('H: ');
  expect(seen.busy).toMatch(/bandaging|tourniquet|splinting|medkit|painkillers/);
  await page.screenshot({ path: 'test-results/healing.png' });
});

test('screens: start, firefights, death and escape', async ({ page }) => {
  await lab(page, botRaid(3).log);
  const shot = async (name) => page.screenshot({ path: `test-results/${name}.png` });
  const runTo = (from, to) => page.evaluate(({ from, to }) => {
    const { game, log } = window.lab;
    const v = new DataView(log.buffer);
    const end = Math.min(to, log.length / 12);
    for (let t = from; t < end; t++) game.step(v.getUint32(t * 12, true), v.getInt32(t * 12 + 4, true), v.getInt32(t * 12 + 8, true));
    const words = game.frame();
    window.tc.renderer.draw(words);
    window.tc.hud.draw(words);
    return words[8];
  }, { from, to });
  await page.evaluate(() => window.lab.game.open(3n));
  let at = 0;
  for (const to of [5, 330, 520, 760, 1000, 1300, 1600]) {
    expect(await runTo(at, to)).toBe(0);
    await shot(`raid-${String(to).padStart(4, '0')}`);
    at = to;
  }
  expect(await runTo(at, 1e9)).toBe(2);
  await expect(page.locator('#message')).toContainText('You made it out');
  await shot('escaped');

  // Run up the middle without shooting until it goes wrong.
  const phase = await page.evaluate(() => {
    const { game } = window.lab;
    game.open(3n);
    let words;
    for (let t = 0; t < 6000; t++) {
      game.step(t % 90 < 60 ? 1 : t % 180 < 90 ? 4 : 8, 240 * 256, 0);
      words = game.frame();
      if (words[8] !== 0 && words[9] > 45) break;
    }
    window.tc.renderer.draw(words);
    window.tc.hud.draw(words);
    return words[8];
  });
  expect(phase).toBe(1);
  await expect(page.locator('#message')).toContainText('You died');
  await shot('died');
});
