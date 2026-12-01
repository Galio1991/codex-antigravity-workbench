import { preparePacket } from './workbench-core.mjs';

const options = { files: [], acceptance: [] };
const args = process.argv.slice(2);
for (let index = 0; index < args.length; index++) {
  const key = args[index];
  if (key === '--diff') { options.includeDiff = true; continue; }
  const value = args[++index];
  if (!value || !['--project', '--goal', '--file', '--accept', '--task', '--check-command', '--check-status', '--check-summary'].includes(key)) {
    throw new Error('Usage: --project ID --goal "goal" --file "relative/path" [--accept "criterion"] [--task ID] [--diff] [--check-command "command" --check-status passed|failed|not_run --check-summary "result"]');
  }
  if (key === '--project') options.id = value;
  if (key === '--goal') options.goal = value;
  if (key === '--file') options.files.push(value);
  if (key === '--accept') options.acceptance.push(value);
  if (key === '--task') options.taskId = value;
  if (key.startsWith('--check-')) {
    options.verification ??= {};
    options.verification[key.slice('--check-'.length)] = value;
  }
}
console.log(JSON.stringify(await preparePacket(options.id, options), null, 2));
