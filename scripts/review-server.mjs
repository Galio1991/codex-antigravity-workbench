import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import * as z from 'zod/v4';
import path from 'node:path';
import { root, caller, defaultReviewer, health, reviewPacket } from './workbench-core.mjs';

const server = new McpServer({ name: 'personal-workbench', version: '1.0.0' }, {
  instructions: `Personal workbench shared rules are at ${path.join(root, 'WORKBENCH.md').replaceAll('\\', '/')}. Caller=${caller}; reviewer=${defaultReviewer}. Use review_packet only for an explicitly requested or justified independent review, after preparing a packet for a registered project. Never call recursively.`
});
const handle = action => async input => {
  try { const result = await action(input); return { content: [{ type: 'text', text: JSON.stringify(result) }],
    structuredContent: result, isError: result.ok === false }; }
  catch (error) { const result = { ok: false, error: error.message }; return { content: [{ type: 'text', text: JSON.stringify(result) }],
    structuredContent: result, isError: true }; }
};
server.registerTool('review_health', { description: 'Check both CLIs and registered project IDs without calling a model.',
  annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false } }, handle(health));
server.registerTool('review_packet', {
  description: 'Ask the other tool for one independent review of a prepared registered-project packet; save a local receipt.',
  inputSchema: z.object({ project_id: z.string().regex(/^[a-z][a-z0-9-]{0,40}$/),
    focus: z.string().max(2000).default(''), timeout_seconds: z.number().int().min(10).max(180).default(120) }),
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true }
}, handle(({ project_id, focus, timeout_seconds }) => reviewPacket({ projectId: project_id, focus, timeoutSeconds: timeout_seconds })));
serveStdio(() => server);
