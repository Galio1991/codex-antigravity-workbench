import { access, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { root, registry, runtime } from './workbench-core.mjs';
import { renderProjectIndex } from '../lib/project-index.mjs';

const codexHome = process.env.CODEX_HOME || path.join(os.homedir(), '.codex');
const geminiHome = process.env.GEMINI_HOME || path.join(os.homedir(), '.gemini');
const results = [];

try {
  const index = await readFile(path.join(root, 'projects', 'INDEX.md'), 'utf8');
  results.push({
    name: 'Project index matches registry',
    ok: index.replaceAll('\r\n', '\n') === renderProjectIndex(await registry(), root)
  });
} catch {
  results.push({ name: 'Project index matches registry', ok: false });
}

for (const project of await registry()) {
  try {
    await access(project.path);
    await access(path.join(root, project.log));
    results.push({ name: project.id, ok: true });
  } catch {
    results.push({ name: project.id, ok: false, detail: 'Missing project directory or status entry' });
  }
}

results.push({
  name: 'runtime.json generated',
  ok: existsSync(path.join(root, 'runtime.json'))
});

for (const key of ['node', 'codex', 'agy']) {
  const target = runtime[key];
  if (!target) {
    results.push({ name: key, ok: false });
    continue;
  }
  if (path.isAbsolute(target)) {
    try { await access(target); results.push({ name: key, ok: true }); }
    catch { results.push({ name: key, ok: false }); }
  } else {
    results.push({ name: key, ok: false, detail: 'Run scripts/bootstrap.ps1 to resolve binary path' });
  }
}

for (const [name, location, marker] of [
  ['Codex global entry', path.join(codexHome, 'AGENTS.md'), 'BEGIN PERSONAL_WORKBENCH'],
  ['Antigravity global entry', path.join(geminiHome, 'AGENTS.md'), 'BEGIN PERSONAL_WORKBENCH'],
  ['Codex global MCP', path.join(codexHome, 'config.toml'), '[mcp_servers.personal_workbench]']
]) {
  try {
    results.push({ name, ok: (await readFile(location, 'utf8')).includes(marker) });
  } catch {
    results.push({ name, ok: false });
  }
}

try {
  const config = JSON.parse(await readFile(path.join(geminiHome, 'config', 'mcp_config.json'), 'utf8'));
  results.push({
    name: 'Antigravity global MCP',
    ok: config.mcpServers?.personal_workbench?.env?.WORKBENCH_CALLER === 'antigravity'
  });
} catch {
  results.push({ name: 'Antigravity global MCP', ok: false });
}

console.log(JSON.stringify({ ok: results.every(result => result.ok), results }, null, 2));
if (results.some(result => !result.ok)) process.exitCode = 1;
