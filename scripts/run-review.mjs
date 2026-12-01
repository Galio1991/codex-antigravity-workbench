import { reviewPacket, defaultReviewer } from './workbench-core.mjs';

const projectId = process.argv[2];
if (!projectId) throw new Error('Pass a registered project ID');
try {
  const result = await reviewPacket({ projectId });
  console.log(JSON.stringify({ ok: result.ok, reviewer: result.reviewer, projectId,
    response: result.response, usage: result.usage, receiptFile: result.receiptFile,
    selectedSourcesUnchanged: result.selectedSourcesUnchanged, error: result.error }, null, 2));
  if (!result.ok) process.exitCode = 1;
} catch (error) {
  console.log(JSON.stringify({ ok: false, reviewer: defaultReviewer, error: error.message }));
  process.exitCode = 1;
}
