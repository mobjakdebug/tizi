import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';

function walk(directory) {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = join(directory, entry.name);
    return entry.isDirectory() ? walk(file) : [file];
  });
}
// Test accounts only. This keeps visual evidence available without artifact quota.
for (const file of walk('test-results')) {
  if (
    ['sign-up.png', 'desktop-night.png', 'mobile-chat.png', 'test-failed-1.png'].includes(
      basename(file)
    )
  ) {
    console.log(`TIZI_SCREENSHOT ${basename(file)} ${readFileSync(file).toString('base64')}`);
  }
}
