import { defineConfig } from '@playwright/test';

const PORT = 8199;

export default defineConfig({
  testDir: '.',
  workers: 4,
  fullyParallel: true,
  // Timing waits for everything else to finish, so other tests can't skew it.
  projects: [
    { name: 'functional', testIgnore: 'perf.spec.js' },
    { name: 'perf', testMatch: 'perf.spec.js', dependencies: ['functional'] },
  ],
  reporter: 'list',
  use: { channel: 'chrome', baseURL: `http://localhost:${PORT}`, viewport: { width: 1000, height: 600 } },
  webServer: {
    command: 'node ../scripts/serve.mjs',
    env: { PORT: String(PORT) },
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
  },
});
