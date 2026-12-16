import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export interface LocalConfig { token: string; port: number }
export async function loadConfig(root: string): Promise<LocalConfig> {
  const directory = path.join(root, '.local');
  const file = path.join(directory, 'bridge.json');
  await mkdir(directory, { recursive: true, mode: 0o700 });
  try {
    const config: unknown = JSON.parse(await readFile(file, 'utf8'));
    if (!config || typeof config !== 'object' || !('token' in config) || !('port' in config)
      || typeof config.token !== 'string' || !/^[a-f0-9]{64}$/.test(config.token)
      || !Number.isInteger(config.port) || Number(config.port) < 1024 || Number(config.port) > 65535) {
      throw new Error('Invalid .local/bridge.json; fix it or remove that specific file to regenerate credentials.');
    }
    return { token: config.token, port: Number(config.port) };
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error;
    const config = { token: randomBytes(32).toString('hex'), port: 4318 };
    await writeFile(file, JSON.stringify(config, null, 2), { mode: 0o600, flag: 'wx' });
    return config;
  }
}
