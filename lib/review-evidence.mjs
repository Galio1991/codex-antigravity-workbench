import { createHash } from 'node:crypto';
import { readFile, realpath, lstat } from 'node:fs/promises';
import path from 'node:path';
export const sha256 = value => createHash('sha256').update(value).digest('hex');

// No filesystem or external tool is needed by the reviewer: all evidence is in the packet.
export const reviewSettings = {
  allowNonWorkspaceAccess: false,
  permissions: {
    allow: [],
    ask: [],
    deny: ['read_file(*)', 'write_file(*)', 'command(*)', 'unsandboxed(*)',
      'read_url(*)', 'execute_url(*)', 'download_url(*)', 'mcp(*)']
  }
};

const sensitiveName = /^(?:\.env(?:\..*)?|.*\.env|auth\.json|credentials\.json|\.credentials\.json|token\.json|config\.toml|.*\.config\.toml|.*\.(?:pem|key|p12|pfx)|id_(?:rsa|ed25519).*)$/i;

export async function sourceFile(root, relative) {
  if (typeof relative !== 'string' || !relative || path.isAbsolute(relative) || relative.includes('\\')) {
    throw new Error('Source path must be a relative path using /');
  }
  const segments = relative.split('/');
  if (segments.some(segment => !segment || segment === '.' || segment === '..' ||
    segment.includes(':') || /[. ]$/.test(segment) || sensitiveName.test(segment) ||
    ['.git', '.codex', '.agents', '.gemini', '.collaboration', '.local', '.sandbox-secrets', 'node_modules'].includes(segment.toLowerCase()))) {
    throw new Error(`Excluded source path: ${relative}`);
  }
  const canonicalRoot = await realpath(root);
  let current = canonicalRoot;
  for (const segment of segments) {
    current = path.join(current, segment);
    if ((await lstat(current)).isSymbolicLink()) throw new Error('Symbolic links are excluded');
  }
  const resolved = await realpath(current);
  if (!resolved.toLowerCase().startsWith(`${canonicalRoot}${path.sep}`.toLowerCase())) {
    throw new Error('Source path escaped project root');
  }
  const info = await lstat(resolved);
  if (!info.isFile() || info.size > 100_000) throw new Error('Source must be a file under 100 KB');
  const bytes = await readFile(resolved);
  if (bytes.includes(0)) throw new Error('Binary files are excluded');
  const content = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  return { path: relative, sha256: sha256(bytes), content };
}
