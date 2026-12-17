import { defineConfig } from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export default defineConfig({
  testDir: '.',
  testMatch: 'workspace.spec.ts',
  fullyParallel: false,
  workers: 1,
  timeout: 45000,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:3000',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'node --import tsx server.ts',
    cwd: '../..',
    url: 'http://127.0.0.1:3000/api/health',
    timeout: 60000,
    env: {
      NODE_ENV: 'production',
      TIZI_DATA_DIR: mkdtempSync(join(tmpdir(), 'tizi-browser-')),
      DB_DRIVER: 'sqlite',
      SQLITE_PATH: '',
      JSON_DB_PATH: '',
      DATABASE_URL: '',
      MYSQL_URL: '',
    },
  },
});
