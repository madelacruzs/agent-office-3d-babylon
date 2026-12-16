import { mkdir, readFile, writeFile, unlink, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { kinds } from './hook-lib.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const projectFlag = args.indexOf('--project');
const scopeFlag = args.indexOf('--scope');
const scope = scopeFlag >= 0 ? args[scopeFlag + 1] : 'preview';
if (!['user', 'project', 'preview'].includes(scope)) throw new Error('Use --scope user, project or preview.');
if (scope === 'project' && (projectFlag < 0 || !args[projectFlag + 1])) throw new Error('Project scope requires --project <absolute path>.');
if (scope === 'project' && !path.isAbsolute(args[projectFlag + 1])) throw new Error('Project path must be absolute.');
if (scope === 'project') {
  const project = args[projectFlag + 1];
  if (!(await stat(project)).isDirectory()) throw new Error('Project path must be an existing directory.');
  await stat(path.join(project, '.git'));
}
const directory = scope === 'user' ? path.join(process.env.COPILOT_HOME || path.join(os.homedir(), '.copilot'), 'hooks')
  : scope === 'project' ? path.join(args[projectFlag + 1], '.github', 'hooks') : path.join(root, '.local');
const file = path.join(directory, scope === 'preview' ? 'copilot-office-hooks.json' : 'copilot-babylon-office.json');
const script = path.join(root, 'scripts', 'copilot-hook.mjs');
const configPath = path.join(root, '.local', 'bridge.json');
const hooks = Object.fromEntries(kinds.map(kind => [kind, [{
  type: 'command', exec: process.execPath, args: [script, kind, configPath], timeoutSec: 2,
}]]));
const content = JSON.stringify({ version: 1, hooks }, null, 2) + '\n';
let previous;
try { previous = await readFile(file, 'utf8'); }
catch (error) { if (error.code !== 'ENOENT') throw error; }
if (previous && previous !== content) throw new Error('Existing office hook file differs; left untouched. Inspect it manually.');
if (args.includes('--remove')) {
  if (previous) await unlink(file);
  console.log(previous ? `Removed only ${file}. Restart CLI sessions.` : 'No matching office hook file installed.');
} else {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  if (!previous) await writeFile(file, content, { flag: 'wx', mode: 0o600 });
  console.log(`${scope === 'preview' ? 'Generated preview (not installed)' : 'Installed'}: ${file}`);
  console.log('Start the office first, then restart Copilot CLI and submit a prompt. Existing hooks are untouched.');
}
