import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { registry, root } from './workbench-core.mjs';
import { renderProjectIndex } from '../lib/project-index.mjs';

if (process.argv.slice(2).some(arg => arg !== '--check')) throw new Error('Usage: project-index.mjs [--check]');
const expected = renderProjectIndex(await registry(), root);
const file = path.join(root, 'projects', 'INDEX.md');
if (process.argv.includes('--check')) {
  const actual = await readFile(file, 'utf8').catch(() => '');
  if (actual.replaceAll('\r\n', '\n') !== expected) {
    console.error('Project index is stale; run npm run index.');
    process.exitCode = 1;
  } else console.log('Project index matches registry.json.');
} else {
  await writeFile(file, expected, 'utf8');
  console.log('Generated projects/INDEX.md from registry.json.');
}
