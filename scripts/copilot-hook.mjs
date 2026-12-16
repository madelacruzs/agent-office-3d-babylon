import { sanitize } from './hook-lib.mjs';
import { sendEvent } from './bridge-client.mjs';

try {
  const [kind, configPath] = process.argv.slice(2);
  let input = '';
  for await (const chunk of process.stdin) {
    input += chunk.toString();
    if (Buffer.byteLength(input) > 10 * 1024 * 1024) throw new Error('Hook input exceeds 10 MiB.');
  }
  const event = sanitize(kind, JSON.parse(input));
  await sendEvent(event, configPath);
} catch (error) {
  // Observational hooks must not deny tool calls when the office is stopped.
  // Report only fixed diagnostics, never raw hook input or credentials.
  const message = error instanceof Error && /^(Invalid |CLI hook lacks |Hook input exceeds |Bridge rejected )/.test(error.message)
    ? error.message : 'Bridge unavailable or hook configuration unreadable.';
  process.stderr.write(`[Copilot Office] ${message}\n`);
}
process.exitCode = 0;
