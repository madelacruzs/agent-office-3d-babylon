import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm, access } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import { kinds } from '../scripts/hook-lib.mjs';

test('installer adds valid shell-free hooks, preserves unrelated hooks, refuses conflicts and removes only its file', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'copilot-office-installer-test-'));
  const hooksDir = path.join(directory, '.github', 'hooks');
  const file = path.join(hooksDir, 'copilot-babylon-office.json');
  const other = path.join(hooksDir, 'unrelated.json');
  const script = path.resolve('scripts', 'install-hooks.mjs');
  const run = (...args: string[]) => execFileSync(process.execPath, [script, '--scope', 'project', '--project', directory, ...args], { encoding: 'utf8', stdio: 'pipe' });
  try {
    assert.throws(() => run());
    await mkdir(path.join(directory, '.git'));
    await mkdir(hooksDir, { recursive: true });
    await writeFile(other, 'UNCHANGED');
    assert.match(run(), /Installed/);
    const content = await readFile(file, 'utf8');
    const config = JSON.parse(content);
    assert.equal(config.version, 1);
    assert.deepEqual(Object.keys(config.hooks), kinds);
    for (const kind of kinds) {
      const hook = config.hooks[kind][0];
      assert.equal(hook.exec, process.execPath);
      assert.equal(hook.args[1], kind);
      assert.ok(path.isAbsolute(hook.args[0]));
      assert.ok(path.isAbsolute(hook.args[2]));
      assert.equal(hook.timeoutSec, 2);
      assert.equal(hook.bash, undefined);
      assert.equal(hook.powershell, undefined);
    }
    assert.equal(await readFile(other, 'utf8'), 'UNCHANGED');
    run();
    assert.equal(await readFile(file, 'utf8'), content);
    await writeFile(file, 'CONFLICT');
    assert.throws(() => run(), /differs/);
    assert.throws(() => run('--remove'), /differs/);
    assert.equal(await readFile(file, 'utf8'), 'CONFLICT');
    await writeFile(file, content);
    assert.match(run('--remove'), /Removed only/);
    await assert.rejects(access(file));
    assert.equal(await readFile(other, 'utf8'), 'UNCHANGED');
  } finally { await rm(directory, { recursive: true, force: true }); }
});
