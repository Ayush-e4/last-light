/**
 * Fails when a tracked or new source file is longer than the line limit.
 * Run with `npm run lines` (Node runs TypeScript directly).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { MAX_LINES, findLongFiles } from './line-limit.ts';

const listed = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
  encoding: 'utf8',
});
const paths = listed.split('\n').filter((path) => path !== '' && existsSync(path));
const long = findLongFiles(paths, (path) => readFileSync(path, 'utf8'));

if (long.length > 0) {
  console.error(`These files are longer than ${MAX_LINES} lines; split them:`);
  for (const file of long) console.error(`  ${file.path}: ${file.lines}`);
  process.exit(1);
}
console.log(`No file is longer than ${MAX_LINES} lines.`);
