// One Chrome shared by every worker. Starting and stopping one per worker took longer than the tests.
// Each test still gets its own fresh context.
import { chromium } from '@playwright/test';

export const CHROME = { host: '127.0.0.1', port: 8197, wsPath: '/tark-e2e' };

export default async function start() {
  const server = await chromium.launchServer({ channel: 'chrome', ...CHROME });
  return () => server.close();
}
