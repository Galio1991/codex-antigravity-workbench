import { execFileSync } from 'node:child_process';
import { readFile, lstat } from 'node:fs/promises';
import path from 'node:path';

const files = [...new Set(execFileSync('git', ['-c', `safe.directory=${path.resolve('.').replaceAll('\\', '/')}`, 'ls-files', '--cached', '--others', '--exclude-standard', '-z'],
  { encoding: 'utf8', windowsHide: true }).split('\0').filter(Boolean))];
const problems = [];
const excluded = /(^|\/)(?:\.local|node_modules|\.git|\.gemini|sessions|archived_sessions)(?:\/|$)|(^|\/)(?:\.env(?:\..*)?|auth\.json|credentials\.json|token\.json|.*\.(?:pem|key|p12|pfx))$/i;
const patterns = [
  ['private-key', /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----/],
  ['github-token', /\b(?:gh[pousr]_[A-Za-z0-9]{25,}|github_pat_[A-Za-z0-9_]{30,})\b/],
  ['api-key', /\bsk-[A-Za-z0-9_-]{24,}\b/],
  ['credential-in-url', /https?:\/\/[^\s/]+:[^\s/@]+@/]
];
for (const file of files) {
  if (excluded.test(file)) { problems.push({ file, reason: 'excluded-name' }); continue; }
  const info = await lstat(file);
  if (!info.isFile() || info.isSymbolicLink() || info.size > 1000000) {
    problems.push({ file, reason: 'unexpected-file-type-or-size' }); continue;
  }
  const bytes = await readFile(file);
  if (bytes.includes(0)) { problems.push({ file, reason: 'binary-file' }); continue; }
  const lines = bytes.toString('utf8').split(/\r?\n/);
  for (let line = 0; line < lines.length; line++) {
    for (const [reason, pattern] of patterns) {
      if (pattern.test(lines[line])) problems.push({ file, line: line + 1, reason });
    }
  }
}
console.log(JSON.stringify({ ok: !problems.length, files: files.length, problems,
  limitation: 'Filename and selected token-pattern checks; not a guarantee that all sensitive content is detected.' }, null, 2));
if (problems.length) process.exitCode = 1;
