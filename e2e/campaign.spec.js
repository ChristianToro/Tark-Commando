// The campaign in the browser: trading, a whole quest, and what a save survives.
import { readFile } from 'node:fs/promises';
import { Game } from '../web/game.js';
import { campaignRaid, savedRaid, expect, open, test, wasm } from './fixture.js';

const KEY = 'tark-commando.campaign';
// The bot gets out of this campaign's first raid with its first quest done.
const SEED = 4;
// The bot wins this one's finale with nothing but the starting kit.
const FINALE_SEED = 1;

async function freshSave(seed) {
  const game = await Game.load(wasm);
  expect(game.load(`new ${seed}`)).toBe(true);
  return game.save();
}

// Opens the campaign with a known save, unless the page has written its own since.
async function enter(page, seed = SEED, save = undefined) {
  await page.addInitScript(([key, text]) => { if (!localStorage.getItem(key)) localStorage.setItem(key, text); }, [KEY, save ?? await freshSave(seed)]);
  await page.goto('/');
  await expect(page.locator('#bunker')).toBeVisible();
}

const saved = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), KEY);
const press = (page, name) => page.locator('#bunker').getByRole('button', { name }).click();
const stash = (page, name) => page.locator('.stash .item', { hasText: name }).first();

// Steps the raid that is on through a recorded log, then waits for the report.
const playOut = (page, log) => page.evaluate((b64) => {
  const v = new DataView(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer);
  for (let at = 0; at < v.byteLength; at += 16) window.tc.step(v.getUint32(at, true), v.getInt32(at + 4, true), v.getInt32(at + 8, true), v.getUint32(at + 12, true));
  window.tc.paint(window.tc.game);
  for (let t = 0; t < 60; t++) window.tc.step(0, 0, 0, 0);
  return window.tc.paint(window.tc.game);
}, log.toString('base64'));

// A new campaign with the first few main quests already done.
async function advanced(seed, done) {
  const save = JSON.parse(await freshSave(seed));
  save.quests = [2, 1, 2, 1, 1, 2, 2].slice(0, done).map((goals, i) => ({ id: i + 1, done: true, have: Array(goals).fill(0) }));
  return JSON.stringify(save);
}

test('a quest: accept, raid, extract, hand in, reward, reload', async ({ page }) => {
  const raid = campaignRaid(SEED);
  expect(raid.summary).toContain('Phase.Out');
  await enter(page);
  // The recorded raid is stepped by hand, so the page's own clock must not add ticks.
  await page.evaluate(() => { window.tc.hold = true; });
  await press(page, 'Quests');
  await page.screenshot({ path: 'test-results/bunker-quests.png' });
  await press(page, 'Accept');
  await press(page, 'Go to Freight Yard');
  await expect(page.locator('#bunker')).toBeHidden();
  expect((await saved(page)).in_raid).toBe(true);

  const phase = await playOut(page, raid.log);
  expect(phase).toBe(2);
  await expect(page.locator('#message')).toContainText('back to the bunker');
  await expect(page.locator('#message')).toContainText('Quest: Kill 5 enemies');
  await page.screenshot({ path: 'test-results/campaign-report.png' });
  // The result is safe before the report is clicked away.
  const after = await saved(page);
  expect(after.in_raid).toBe(false);
  expect(after.guns.length).toBeGreaterThan(0);

  await page.evaluate(() => window.tc.step(256, 0, 0, 0));
  await expect(page.locator('#bunker')).toBeVisible();
  await expect(page.locator('#message')).toBeHidden();
  await expect(page.locator('#bunker')).toContainText('You made it out');
  await press(page, 'Quests');
  await press(page, 'Hand in');
  await expect(page.locator('.money')).toHaveText(`${after.money + 600} scrip`);
  await expect(page.locator('[data-quest="2"]')).toContainText('Cold Chain');

  const before = await saved(page);
  await page.reload();
  await expect(page.locator('.money')).toHaveText(`${after.money + 600} scrip`);
  await press(page, 'Quests');
  await expect(page.locator('[data-quest="1"]')).toContainText('done');
  expect(await saved(page)).toEqual(before);
});

test('leaving mid-raid loses what was carried, and a pistol is lent', async ({ page }) => {
  await enter(page);
  await press(page, 'Go to Freight Yard');
  await expect(page.locator('#gun')).toContainText('SMG');
  await page.reload();
  await expect(page.locator('#bunker')).toContainText('You left the last raid');
  const now = await saved(page);
  expect(now.guns).toHaveLength(0);
  expect(now.chest).toHaveLength(0);
  expect(now.stash.length).toBeGreaterThan(5);
  await press(page, 'borrow a pistol');
  await expect(page.locator('#gun')).toContainText('Pistol');
  // Practice kits don't work here.
  await page.keyboard.press('KeyX');
  await page.waitForTimeout(1200);
  await expect(page.locator('#gun')).not.toContainText('red dot');
});

test('dying: the report goes away with a click, and the bunker can be used', async ({ page }) => {
  await enter(page);
  await page.evaluate(() => { window.tc.hold = true; });
  await press(page, 'Go to Freight Yard');
  const phase = await page.evaluate(() => {
    for (let t = 0; t < 20000 && window.tc.paint(window.tc.game) === 0; t++) window.tc.step(t % 90 < 60 ? 1 : t % 180 < 90 ? 4 : 8, 240 * 256, 0, 0);
    for (let t = 0; t < 60; t++) window.tc.step(0, 0, 0, 0);
    return window.tc.paint(window.tc.game);
  });
  expect(phase).toBe(1);
  await expect(page.locator('#message')).toContainText('You died');
  await page.evaluate(() => window.tc.step(256, 0, 0, 0));
  await expect(page.locator('#message')).toBeHidden();
  await expect(page.locator('#bunker')).toContainText('You died out there');
  await press(page, 'Traders');
  await press(page, 'Osk');
  await expect(page.locator('.offers')).toContainText('Pistol');
  await page.screenshot({ path: 'test-results/bunker-after-death.png' });
});

test('a crash mid-raid gives back what was carried in', async ({ context }) => {
  // A page of its own: the crash is meant to reach the console.
  const page = await context.newPage();
  await enter(page);
  const before = await saved(page);
  await press(page, 'Go to Freight Yard');
  await expect(page.locator('#gun')).toContainText('SMG');
  await page.evaluate(() => { window.tc.game.step = () => { throw new Error('forced'); }; });
  await expect(page.locator('#crash')).toContainText('forced');
  await page.reload();
  await expect(page.locator('#bunker')).toContainText('The game crashed');
  const now = await saved(page);
  expect({ ...now, raids: 0 }).toEqual({ ...before, raids: 0 });
});

test('gear: carry, fit, wear, drag, buy, sell and repair', async ({ page }) => {
  await enter(page);
  await stash(page, 'Pistol 88%').click({ button: 'right' });
  await expect(page.locator('[data-gun="1"]')).toContainText('Pistol');
  await page.screenshot({ path: 'test-results/bunker-gear.png' });

  // A click carries something; a drag puts it back where it is dropped.
  const count = async () => (await saved(page)).stash.length;
  const n = await count();
  await stash(page, 'SMG ball').click();
  await expect.poll(count).toBe(n - 1);
  const item = await page.locator('.grid[data-bag="0"] .item', { hasText: 'SMG ball' }).first().boundingBox();
  const grid = await page.locator('.grid[data-bag="2"]').boundingBox();
  const cell = grid.width / 10;
  await page.mouse.move(item.x + item.width / 2, item.y + item.height / 2);
  await page.mouse.down();
  await page.mouse.move(grid.x + 8.5 * cell, grid.y + 6 * cell, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => (await saved(page)).stash.some((i) => i.x === 8 && i.y === 5)).toBe(true);

  await press(page, 'Traders');
  await press(page, 'Vant');
  await expect(page.locator('.offers')).toContainText('needs trust 3');
  await press(page, 'Folding stock');
  await expect(page.locator('.money')).toHaveText('740 scrip');
  await page.screenshot({ path: 'test-results/bunker-trade.png' });
  await press(page, 'Maren');
  await stash(page, 'Tourn.').click();
  await expect(page.locator('.money')).toHaveText('756 scrip');
  await stash(page, 'Folding stock').click();
  await expect(page.locator('.line')).toContainText("They don't want that");

  await press(page, 'Gear');
  const part = await stash(page, 'Folding stock').boundingBox();
  const gun = await page.locator('[data-gun="0"] .name').boundingBox();
  await page.mouse.move(part.x + part.width / 2, part.y + part.height / 2);
  await page.mouse.down();
  await page.mouse.move(gun.x + 10, gun.y + 5, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator('[data-gun="0"]').getByRole('button', { name: 'Folding stock' })).toBeEnabled();
  await page.locator('[data-gun="0"]').getByRole('button', { name: 'Repair' }).click();
  await expect(page.locator('[data-gun="0"]')).toContainText('condition 100%');
  await page.locator('[data-gun="1"]').getByRole('button', { name: 'Put away' }).click();
  await expect(page.locator('[data-gun="1"]')).toHaveCount(0);
});

test('a save goes to a file and back, and a bad file changes nothing', async ({ page }, testInfo) => {
  await enter(page);
  await press(page, 'Quests');
  await press(page, 'Accept');
  const waiting = page.waitForEvent('download');
  await press(page, 'Save to a file');
  const file = testInfo.outputPath('save.json');
  await (await waiting).saveAs(file);
  const text = await readFile(file, 'utf8');
  expect(JSON.parse(text)).toEqual(await saved(page));

  await page.locator('#picker').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from(text.replace('"money":1000', '"money":-1')) });
  await expect(page.locator('.line')).toContainText('Nothing was changed');
  expect(await saved(page)).toEqual(JSON.parse(text));

  page.once('dialog', (d) => d.accept());
  await press(page, 'New campaign');
  await expect.poll(async () => (await saved(page)).quests.length).toBe(0);
  await page.locator('#picker').setInputFiles({ name: 'good.json', mimeType: 'application/json', buffer: Buffer.from(text) });
  await expect(page.locator('.line')).toContainText('Loaded');
  expect(await saved(page)).toEqual(JSON.parse(text));
});

test('an unreadable save is kept to one side', async ({ page }) => {
  await page.addInitScript((key) => { if (!localStorage.getItem(key)) localStorage.setItem(key, 'nonsense'); }, KEY);
  await page.goto('/');
  await expect(page.locator('.line')).toContainText('could not be read');
  expect(await page.evaluate((key) => localStorage.getItem(`${key}.unreadable`), KEY)).toBe('nonsense');
  expect((await saved(page)).money).toBe(1000);
});

test('a second tab is refused', async ({ page, context }) => {
  await enter(page);
  const other = await context.newPage();
  await other.goto('/');
  await expect(other.locator('#taken')).toBeVisible();
  await expect(other.locator('#bunker')).toBeHidden();
});

test('with the bags open, the cursor does not move the view', async ({ page }) => {
  await open(page);
  // Down by the bottom wall, out of sight.
  await page.keyboard.down('KeyS');
  await page.waitForTimeout(700);
  await page.keyboard.up('KeyS');
  await page.mouse.move(500, 200);
  await page.keyboard.press('Tab');
  await expect(page.locator('#bags')).toBeVisible();
  await page.waitForTimeout(1200);
  const view = () => page.evaluate(() => Array.from(window.tc.game.frame().slice(4, 8)));
  const before = await view();
  await page.mouse.move(900, 500);
  await page.waitForTimeout(400);
  await page.mouse.move(60, 60);
  await page.waitForTimeout(400);
  expect(await view()).toEqual(before);
});

test('the bag screen has room for every quest there can be at once', async ({ page }) => {
  await enter(page, SEED, await advanced(SEED, 6));
  await press(page, 'Quests');
  const accept = page.locator('#bunker').getByRole('button', { name: 'Accept' });
  for (let left = 4; left > 0; left--) {
    await expect(accept).toHaveCount(left);
    await accept.first().click();
  }
  await press(page, 'Go to Cordon Gate');
  await page.keyboard.press('Tab');
  const box = (selector) => page.locator(selector).boundingBox();
  await expect(page.locator('#info .jobs')).toContainText('Bring 2 x');
  const [ways, jobs, detail, bags] = [await box('#info .ways'), await box('#info .jobs'), await box('#detail'), await box('#carried')];
  await page.screenshot({ path: 'test-results/bags-quests.png' });
  expect(jobs.y).toBe(ways.y);
  expect(jobs.x).toBeGreaterThanOrEqual(ways.x + ways.width);
  expect(jobs.x + jobs.width).toBeLessThanOrEqual(bags.x);
  expect(Math.max(ways.y + ways.height, jobs.y + jobs.height)).toBeLessThanOrEqual(detail.y);
});

test('maps open with the quests, and a note read in a raid is kept', async ({ page }) => {
  await enter(page, SEED, await advanced(SEED, 4));
  await page.evaluate(() => { window.tc.hold = true; });
  await expect(page.locator('#bunker .go')).toHaveText(['Go to Freight Yard', 'Go to Pump Station']);
  await press(page, 'Quests');
  await expect(page.locator('[data-quest="5"]')).toContainText('Maren, Pump Station');
  await expect(page.locator('[data-quest="10"]')).toContainText('optional');
  await expect(page.locator('[data-quest="4"]')).toContainText('I know a man with a key');
  await page.screenshot({ path: 'test-results/bunker-quests-later.png' });
  const raid = savedRaid(JSON.stringify(await saved(page)), 1);
  await press(page, 'Go to Pump Station');
  await playOut(page, raid.log);
  await expect(page.locator('#message')).toContainText('Pump Station,');
  await page.evaluate(() => window.tc.step(256, 0, 0, 0));
  const { notes } = await saved(page);
  expect(notes.length).toBeGreaterThan(0);
  await press(page, 'Story');
  await expect(page.locator('#bunker')).toContainText(`Notes: ${notes.length} of 8`);
  await page.screenshot({ path: 'test-results/bunker-story.png' });
});

test('the finale: beat the boss, walk out through the gate, and read the ending', async ({ page }) => {
  await enter(page, FINALE_SEED, await advanced(FINALE_SEED, 7));
  await page.evaluate(() => { window.tc.hold = true; });
  const raid = savedRaid(JSON.stringify(await saved(page)), 2);
  expect(raid.summary).toContain('Phase.Out');
  await press(page, 'Go to Cordon Gate: the way out');
  expect(await playOut(page, raid.log)).toBe(2);
  await expect(page.locator('#message')).toContainText('Colonel Rask');
  await page.evaluate(() => window.tc.step(256, 0, 0, 0));
  await expect(page.locator('.ending')).toContainText('The gate was never locked');
  await page.screenshot({ path: 'test-results/ending.png' });
  expect((await saved(page)).ended).toBe(true);
  await page.reload();
  await press(page, 'Story');
  await expect(page.locator('.ending')).toContainText('You keep walking.');
});
