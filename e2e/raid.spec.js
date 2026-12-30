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
    if (t % 11 === 0) buttons = next() >>> 11;
    log.writeUInt32LE(buttons, t * INPUT_BYTES);
    log.writeInt32LE(next() | 0, t * INPUT_BYTES + 4);
    log.writeInt32LE((next() >>> 8) % 70000, t * INPUT_BYTES + 8);
    log.writeUInt32LE(next() >>> 12, t * INPUT_BYTES + 12);
  }
  return log;
}

const cases = [
  ['bot raid', 1], ['bot raid', 2], ['bot raid', 3], ['mashed buttons', 7], ['bot raid', 4, 1], ['bot raid', 1, 2], ['mashed buttons', 5, 2],
];
for (const [kind, seed, map = 0] of cases) {
  test(`native, Node and Chrome agree: ${kind}, seed ${seed}, map ${map}`, async ({ page }) => {
    let log;
    if (kind === 'bot raid') {
      const raid = botRaid(seed, map);
      expect(raid.summary).toMatch(/^Phase\.(Out|Dead) /);
      if (seed === 1 || map > 0) expect(raid.summary).toContain('Phase.Out');
      log = raid.log;
    } else {
      log = mashed(seed, 12_000);
    }
    const native = nativeHashes(seed, log, map);
    expect(native.length).toBeGreaterThan(3);
    expect(new Set(native.map((l) => l.split(' ')[1])).size).toBe(native.length);
    expect(replay(await Game.load(wasm), BigInt(seed), log, map)).toEqual(native);
    await lab(page, log);
    expect(await page.evaluate(([s, m]) => window.lab.replay(window.lab.game, BigInt(s), window.lab.log, m), [seed, map])).toEqual(native);
  });
}

const PAGE = 65536;
// Two halves, so they can run side by side. Each is over 100,000 steps.
for (const seed of [1, 3]) test(`memory settles and stays put over many raids, seed ${seed}`, async () => {
  const game = await Game.load(wasm);
  const { log } = botRaid(seed);
  const raid = () => {
    game.open(BigInt(seed));
    for (let at = 0; at < log.length; at += INPUT_BYTES) {
      game.step(log.readUInt32LE(at), log.readInt32LE(at + 4), log.readInt32LE(at + 8), log.readUInt32LE(at + 12));
      game.frame();
      if (at % (INPUT_BYTES * 50) === 0) game.panel();
    }
  };
  // The allocator takes a while to settle, and may claim a page or two more on the way. A leak of even a
  // few bytes a step would go past both limits.
  for (let n = 0; n < 1000; n++) game.open(BigInt(seed));
  raid();
  raid();
  const before = game.memoryBytes;
  for (let n = 0; n < 18; n++) raid();
  expect(game.memoryBytes - before).toBeLessThanOrEqual(3 * PAGE);
  expect(game.memoryBytes).toBeLessThanOrEqual(32 * PAGE);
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
  await expect(gun).toContainText('red dot');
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
    for (let t = 0; t < log.length / 16; t++) {
      const buttons = v.getUint32(t * 16, true);
      if (buttons & 131072 && game.frame()[19] === 0) break;
      game.step(buttons, v.getInt32(t * 16 + 4, true), v.getInt32(t * 16 + 8, true), v.getUint32(t * 16 + 12, true));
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
    const end = Math.min(to, log.length / 16);
    for (let t = from; t < end; t++) game.step(v.getUint32(t * 16, true), v.getInt32(t * 16 + 4, true), v.getInt32(t * 16 + 8, true), v.getUint32(t * 16 + 12, true));
    return window.tc.paint(game);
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
  await expect(page.locator('#message')).toContainText('Carried out: worth');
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
    return window.tc.paint(game);
  });
  expect(phase).toBe(1);
  await expect(page.locator('#message')).toContainText('You died');
  await expect(page.locator('#message')).toContainText('Lost: everything carried');
  await shot('died');
});

// Where the middle of a cell is on the page.
const cell = (page, bag, x, y) => page.locator(`.grid[data-bag="${bag}"]`).evaluate((el, at) => {
  const box = el.getBoundingClientRect();
  const size = box.width / Number(el.dataset.columns);
  return { x: box.left + (at.x + 0.5) * size, y: box.top + (at.y + 0.5) * size };
}, { x, y });

const contents = (page, bag) => page.evaluate((n) => window.tc.game.panel().bags[n].items.map((i) => `${i.name}@${i.x},${i.y}`), bag);

test('bags: open, drag, send across, drop, and the raid goes on', async ({ page }) => {
  await open(page);
  // Down by the bottom wall, out of sight.
  await page.keyboard.down('KeyS');
  await page.waitForTimeout(700);
  await page.keyboard.up('KeyS');
  await page.keyboard.press('Tab');
  await expect(page.locator('#bags')).toBeVisible();
  const before = await contents(page, 0);
  const clock = await page.locator('#clock').textContent();
  expect(before[0]).toBe('SMG magazine@0,0');

  // Drag the first magazine to the bottom of the backpack.
  const from = await cell(page, 0, 0, 0);
  const to = await cell(page, 1, 5, 5);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await expect(page.locator('.ghost')).toBeVisible();
  await page.screenshot({ path: 'test-results/bags.png' });
  await page.mouse.up();
  await expect.poll(() => contents(page, 0)).toHaveLength(before.length - 1);
  expect((await contents(page, 1)).some((i) => /^SMG magazine@5,[45]$/.test(i))).toBe(true);

  // A click sends it back; dragging it off the bags drops it.
  await page.mouse.click(to.x, to.y);
  await expect.poll(() => contents(page, 0)).toHaveLength(before.length);
  const all = (await contents(page, 0)).length + (await contents(page, 1)).length;
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(60, from.y, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => (await contents(page, 0)).length + (await contents(page, 1)).length).toBe(all - 1);

  await expect(page.locator('#clock')).not.toHaveText(clock);
  await page.keyboard.press('Escape');
  await expect(page.locator('#bags')).toBeHidden();
  await expect(page.locator('#pause')).toBeHidden();
  // What was dropped is on the ground, and can be picked up again.
  await expect(page.locator('#prompt')).toContainText('On the ground');
  await page.keyboard.press('KeyF');
  await expect.poll(async () => (await contents(page, 0)).length + (await contents(page, 1)).length).toBe(all);
});

test('bags: the figure shows what is worn and in hand, and the gun keys still work', async ({ page }) => {
  await open(page);
  // Down by the bottom wall, out of sight.
  await page.keyboard.down('KeyS');
  await page.waitForTimeout(700);
  await page.keyboard.up('KeyS');
  await page.keyboard.press('Tab');
  await expect(page.locator('#gear .avatar')).toBeVisible();
  await expect(page.locator('#middle .title')).toHaveText('Loadout');
  await expect(page.locator('.slot.held')).toContainText('SMG');
  await expect(page.locator('.slot.vest')).toHaveText('No armour');
  await expect(page.locator('#detail')).toContainText('1-3 change gun');
  // By key, then by clicking on it.
  await page.keyboard.press('Digit4');
  await expect(page.locator('.slot.held')).toContainText('Carbine');
  await page.locator('[data-slot="0"]').click();
  await expect(page.locator('.slot.held')).toContainText('Pistol');
  await expect(page.locator('#gear .state')).toContainText('Magazine ?');
  await page.keyboard.press('KeyT');
  await expect(page.locator('#gear .state')).toContainText('Magazine full');
  // R turns an item while one is being dragged, and only then reloads.
  const at = await cell(page, 0, 0, 0);
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + 20, at.y + 20, { steps: 3 });
  await page.keyboard.press('KeyR');
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => window.tc.game.frame()[19])).toBe(0);
  await page.mouse.move(at.x, at.y);
  await page.keyboard.press('KeyR');
  await page.mouse.up();
  await expect(page.locator('#bags')).toBeVisible();
  await page.screenshot({ path: 'test-results/figure.png' });
});

test('pause stops the raid, and nothing pressed meanwhile counts', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Escape');
  await expect(page.locator('#pause')).toBeVisible();
  const hash = () => page.evaluate(() => String(window.tc.game.hash()));
  const before = await hash();
  await page.keyboard.press('KeyG');
  await page.mouse.click(400, 200);
  await page.waitForTimeout(300);
  expect(await hash()).toBe(before);
  const grenades = await page.evaluate(() => window.tc.game.frame()[12]);
  await page.keyboard.press('KeyP');
  await expect(page.locator('#pause')).toBeHidden();
  await expect.poll(hash).not.toBe(before);
  expect(await page.evaluate(() => window.tc.game.frame()[12])).toBe(grenades);
});

test('searching a container shows what is inside once it is done', async ({ page }) => {
  const { log } = botRaid(1);
  await lab(page, log);
  // Follow the bot to the first thing it grabs, and open it on the screen instead.
  const seen = await page.evaluate(() => {
    const { game, log } = window.lab;
    const v = new DataView(log.buffer);
    game.open(1n);
    for (let t = 0; t < log.length / 16; t++) {
      const buttons = v.getUint32(t * 16, true);
      if (buttons & 524288) break;
      game.step(buttons, v.getInt32(t * 16 + 4, true), v.getInt32(t * 16 + 8, true), v.getUint32(t * 16 + 12, true));
    }
    const near = game.frame()[49];
    game.step(262144, 0, 0);
    window.tc.paint(game);
    const during = document.querySelector('#loot').textContent;
    for (let t = 0; t < 90 && game.panel().bags[2]?.hidden; t++) game.step(0, 0, 0);
    window.tc.paint(game);
    return { near, during, items: document.querySelectorAll('#loot .item').length, listed: game.panel().bags[2].items.length };
  });
  expect(seen.near).toBeGreaterThanOrEqual(0);
  expect(seen.during).toContain('searching...');
  expect(seen.items).toBeGreaterThan(0);
  expect(seen.items).toBe(seen.listed);
  await expect(page.locator('#gear .avatar')).toBeVisible();
  await page.screenshot({ path: 'test-results/searching.png' });
});
