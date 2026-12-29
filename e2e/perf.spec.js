// Frame-time budget. Runs alone, after every other test.
import { expect, open, test } from './fixture.js';

const TICKS = 10_000;
const BUDGET_MS = 4;

test('step plus frame stays under budget and memory stays flat', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(async (ticks) => {
    const { Game } = await import('/game.js');
    const game = await Game.load(await (await fetch('/game.wasm')).arrayBuffer());
    const { renderer } = window.tc;
    const summary = (xs) => {
      xs.sort((a, b) => a - b);
      return { p50: xs[xs.length >> 1], p95: xs[Math.floor(xs.length * 0.95)], max: xs.at(-1) };
    };
    game.step(0, 0, 0);
    game.frame();
    const before = game.memoryBytes;
    const sim = [];
    for (let t = 0; t < ticks; t++) {
      const start = performance.now();
      game.step(t & 31, t, t);
      game.frame();
      sim.push(performance.now() - start);
    }
    const after = game.memoryBytes;
    // Drawing isn't in the budget, but it shares the same 16.7 ms, so report it.
    const draw = [];
    for (let t = 0; t < 120; t++) {
      await new Promise(requestAnimationFrame);
      const start = performance.now();
      renderer.draw(game.frame());
      draw.push(performance.now() - start);
    }
    return { isolated: crossOriginIsolated, before, after, sim: summary(sim), draw: summary(draw) };
  }, TICKS);
  console.log(JSON.stringify(r));
  expect(r.isolated).toBe(true);
  expect(r.sim.p95).toBeLessThan(BUDGET_MS);
  expect(r.after).toBe(r.before);
});
