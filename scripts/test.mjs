import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

function testsIn(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = join(directory, entry.name);
    return entry.isDirectory() ? testsIn(file) : file.endsWith('.test.ts') ? [file] : [];
  });
}
const result = spawnSync(process.execPath, ['--import', 'tsx', '--test', ...testsIn('src')], {
  stdio: 'inherit',
});
process.exit(result.status ?? 1);
