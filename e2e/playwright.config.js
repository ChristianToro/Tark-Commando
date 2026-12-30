import { defineConfig } from '@playwright/test';
import { CHROME } from './chrome.js';

const PORT = 8199;

export default defineConfig({
  testDir: '.',
  globalSetup: './chrome.js',
  workers: 4,
  fullyParallel: true,
  // Timing waits for everything else to finish and runs one at a time, so nothing can skew it.
  projects: [
    { name: 'functional', testIgnore: 'perf.spec.js' },
    { name: 'perf', fullyParallel: false, testMatch: 'perf.spec.js', dependencies: ['functional'] },
  ],
  reporter: 'list',
  use: {
    connectOptions: { wsEndpoint: `ws://${CHROME.host}:${CHROME.port}${CHROME.wsPath}` },
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1000, height: 600 },
  },
  webServer: {
    command: 'node ../scripts/serve.mjs',
    env: { PORT: String(PORT) },
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
  },
});
