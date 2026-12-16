import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export const defaultConfigPath = fileURLToPath(new URL('../.local/bridge.json', import.meta.url));

export async function sendEvent(event, configPath = defaultConfigPath) {
  const config = JSON.parse(await readFile(configPath, 'utf8'));
  if (!/^[a-f0-9]{64}$/.test(config.token) || !Number.isInteger(config.port) || config.port < 1024 || config.port > 65535) {
    throw new Error('Invalid local bridge configuration.');
  }
  const body = JSON.stringify(event);
  if (Buffer.byteLength(body) > 8192) throw new Error('Event exceeds 8 KiB.');
  const response = await fetch(`http://127.0.0.1:${config.port}/api/events`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.token}` },
    body,
    signal: AbortSignal.timeout(800),
    redirect: 'error',
  });
  if (!response.ok) throw new Error(`Bridge rejected event (HTTP ${response.status}).`);
  const result = await response.json();
  if (typeof result.accepted !== 'boolean') throw new Error('Invalid bridge response.');
  return result;
}
