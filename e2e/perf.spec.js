// Frame-time budget over real raids. Runs alone, after every other test.
import { botRaid, expect, lab, test } from './fixture.js';

const BUDGET_MS = 4;

for (const [name, seed, map] of [['Freight Yard', 1, 0], ['Pump Station', 4, 1], ['Cordon Gate', 1, 2]]) test(`step plus frame stays under budget through whole raids: ${name}`, async ({ page }) => {
  await lab(page, botRaid(seed, map).log);
  const r = await page.evaluate(async ([seed, map]) => {
    const { game, log } = window.lab;
    const { renderer } = window.tc;
    const v = new DataView(log.buffer);
    const summary = (xs) => {
      xs.sort((a, b) => a - b);
      return { n: xs.length, p50: xs[xs.length >> 1], p95: xs[Math.floor(xs.length * 0.95)], max: xs.at(-1) };
    };
    const raid = (each) => {
      game.open(BigInt(seed), 0, map);
      for (let at = 0; at < log.length; at += 16) each(() => {
        game.step(v.getUint32(at, true), v.getInt32(at + 4, true), v.getInt32(at + 8, true), v.getUint32(at + 12, true));
        return game.frame();
      }, at / 16);
    };
    const sim = [];
    let sprites = 0;
    for (let n = 0; n < 6; n++) {
      raid((tick) => {
        const start = performance.now();
        const words = tick();
        sim.push(performance.now() - start);
        sprites = Math.max(sprites, words[1]);
      });
    }
    // Drawing isn't in the budget, but it shares the same 16.7 ms, so report it. Drawn once per
    // displayed frame, from a busy moment, the way the game does it.
    game.open(BigInt(seed), 0, map);
    const draw = [];
    for (let t = 0; t < 620; t++) {
      game.step(v.getUint32(t * 16, true), v.getInt32(t * 16 + 4, true), v.getInt32(t * 16 + 8, true), v.getUint32(t * 16 + 12, true));
      if (t < 500) continue;
      await new Promise(requestAnimationFrame);
      const words = game.frame();
      const start = performance.now();
      renderer.draw(words);
      draw.push(performance.now() - start);
    }
    return { isolated: crossOriginIsolated, sprites, sim: summary(sim), draw: summary(draw) };
  }, [seed, map]);
  console.log(JSON.stringify(r));
  expect(r.isolated).toBe(true);
  expect(r.sim.p95).toBeLessThan(BUDGET_MS);
});

test('60 active enemies stay under budget', async ({ page }) => {
  await lab(page, botRaid(1).log);
  const r = await page.evaluate(() => {
    const { game } = window.lab;
    const times = [];
    let words;
    // Several short fights, because a crowd thins out as it is shot.
    for (let seed = 1; seed <= 12; seed++) {
      game.open(BigInt(seed), 60);
      for (let t = 0; t < 600; t++) {
        const start = performance.now();
        // Shoot some of the time, so enemies hear, search and take cover as well as fight.
        game.step((t % 200 < 20 ? 32 : 0) | (t % 120 < 60 ? 4 : 8), 240 * 256, 40 * 256);
        words = game.frame();
        times.push(performance.now() - start);
        if (seed === 1 && t === 150) {
          window.tc.renderer.draw(words);
          window.tc.hud.draw(words);
        }
      }
    }
    times.sort((a, b) => a - b);
    return { n: times.length, p50: times[times.length >> 1], p95: times[Math.floor(times.length * 0.95)], max: times.at(-1), phase: words[8] };
  });
  console.log(JSON.stringify(r));
  await page.screenshot({ path: 'test-results/crowd.png' });
  expect(r.phase).toBe(0);
  expect(r.p95).toBeLessThan(BUDGET_MS);
});
