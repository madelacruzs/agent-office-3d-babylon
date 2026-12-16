import { sendEvent } from './bridge-client.mjs';

try {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 2 || args[0] !== '--config')) {
    throw new Error('Use events:send [--config <local bridge.json path>].');
  }
  let bytes = 0;
  const chunks = [];
  for await (const chunk of process.stdin) {
    bytes += Buffer.byteLength(chunk);
    if (bytes > 8192) throw new Error('Event exceeds 8 KiB.');
    chunks.push(Buffer.from(chunk));
  }
  const { eventSchema } = await import('../dist-server/shared/protocol.js').catch(() => {
    throw new Error('Build the app with npm run build before sending events.');
  });
  let input;
  try { input = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new Error('Invalid JSON event.'); }
  const parsed = eventSchema.safeParse(input);
  if (!parsed.success || parsed.data.version !== 1 || !parsed.data.harness || !parsed.data.workspaceId) {
    throw new Error('Invalid normalized event. Version 1, harness and workspaceId are required; see README.md.');
  }
  process.stdout.write(JSON.stringify(await sendEvent(parsed.data, args[1])) + '\n');
} catch (error) {
  const message = error instanceof Error && /^(Use events:send |Event exceeds |Build the app |Invalid |Bridge rejected )/.test(error.message)
    ? error.message : 'Bridge unavailable or local configuration unreadable.';
  process.stderr.write(`[Agent Office] ${message}\n`);
  process.exitCode = 1;
}
