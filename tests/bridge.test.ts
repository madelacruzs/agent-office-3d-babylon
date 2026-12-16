import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { request } from 'node:http';
import { WebSocket } from 'ws';
import { createBridge } from '../server/bridge.js';
import type { Snapshot } from '../shared/protocol.js';

async function fixture(extra: Partial<Parameters<typeof createBridge>[0]> = {}) {
  const options = { ...extra, token: randomBytes(32).toString('hex'), port: 0 };
  const bridge = createBridge(options);
  bridge.server.listen(0, '127.0.0.1');
  await once(bridge.server, 'listening');
  const address = bridge.server.address();
  assert.ok(address && typeof address === 'object');
  options.port = address.port;
  return { ...bridge, ...options, url: `http://127.0.0.1:${options.port}`, close: async () => {
    for (const socket of bridge.sockets.clients) socket.terminate();
    bridge.server.closeAllConnections();
    await new Promise<void>(resolve => bridge.server.close(() => resolve()));
  } };
}
test('private configuration is blocked before development middleware, including encoded and Windows paths', async () => {
  let middlewareCalls = 0;
  const bridge = await fixture({ middleware: (_request, response) => {
    middlewareCalls++;
    response.end('development source');
  } });
  try {
    for (const url of ['/.local/bridge.json', '/.%6cocal/bridge.json', '/@fs/C:/app/.local/bridge.json', '/@fs/C:%5Capp%5C.LoCaL%5Cbridge.json', '/.env', '/.git/config']) {
      assert.equal((await fetch(bridge.url + url)).status, 403, url);
    }
    assert.equal(middlewareCalls, 0);
    assert.equal((await fetch(bridge.url + '/src/main.tsx')).status, 200);
    assert.equal(middlewareCalls, 1);
  } finally { await bridge.close(); }
});
test('authenticated event ingestion updates the real WebSocket; privacy, origin, size and method boundaries hold', async () => {
  const bridge = await fixture();
  try {
    const ws = new WebSocket(`ws://127.0.0.1:${bridge.port}/ws`, { origin: bridge.url });
    const initial = await once(ws, 'message');
    assert.equal(JSON.parse(String(initial[0])).agents.length, 0);
    const body = { eventId: randomUUID(), kind: 'preToolUse', sessionId: 'test-session', timestamp: Date.now(), project: 'test-project', toolName: 'rg' };
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${bridge.token}` };
    assert.equal((await fetch(`${bridge.url}/api/events`, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } })).status, 401);
    assert.equal((await fetch(`${bridge.url}/api/events`, { method: 'POST', body: JSON.stringify(body), headers: { ...headers, Origin: 'https://evil.invalid' } })).status, 403);
    assert.equal((await fetch(`${bridge.url}/api/events`, { method: 'POST', body: JSON.stringify(body), headers: { ...headers, Origin: bridge.url } })).status, 403);
    assert.equal((await fetch(`${bridge.url}/api/snapshot`, { headers: { Origin: 'https://evil.invalid' } })).status, 403);
    const reboundStatus = await new Promise<number | undefined>((resolve, reject) => {
      const req = request(`${bridge.url}/api/health`, { headers: { Host: `evil.invalid:${bridge.port}` } }, response => {
        response.resume(); resolve(response.statusCode);
      });
      req.on('error', reject); req.end();
    });
    assert.equal(reboundStatus, 403);
    assert.equal((await fetch(`${bridge.url}/api/events`, { method: 'POST', body: JSON.stringify({ ...body, prompt: 'PRIVATE' }), headers })).status, 400);
    assert.equal((await fetch(`${bridge.url}/api/events`, { method: 'POST', body: '{', headers })).status, 400);
    assert.equal((await fetch(`${bridge.url}/api/events`, { method: 'POST', body: 'x'.repeat(9000), headers })).status, 413);
    assert.equal((await fetch(`${bridge.url}/api/events`, { method: 'POST', body: JSON.stringify({ ...body, timestamp: Date.now() + 120000 }), headers })).status, 400);
    const nextMessage = once(ws, 'message');
    assert.equal((await fetch(`${bridge.url}/api/events`, { method: 'POST', body: JSON.stringify(body), headers })).status, 200);
    const next: Snapshot = JSON.parse(String((await nextMessage)[0]));
    assert.equal(next.agents[0].status, 'working');
    assert.equal(next.agents[0].tool, 'rg');
    const repeat = await fetch(`${bridge.url}/api/events`, { method: 'POST', body: JSON.stringify(body), headers });
    assert.deepEqual(await repeat.json(), { accepted: false });
    assert.equal((await fetch(`${bridge.url}/api/control`, { method: 'POST' })).status, 405);
    const closed = once(ws, 'close');
    ws.send('control');
    assert.equal((await closed)[0], 1008);
    const denied = new WebSocket(`ws://127.0.0.1:${bridge.port}/ws`, { origin: 'https://evil.invalid' });
    const error = await once(denied, 'error');
    assert.match(String(error[0]), /403/);
  } finally { await bridge.close(); }
});
test('actual hook executable forwards only sanitized documented fields, emits no decision and fails open offline', async () => {
  const bridge = await fixture();
  const directory = await mkdtemp(path.join(os.tmpdir(), 'copilot-office-test-'));
  const config = path.join(directory, 'bridge.json');
  await writeFile(config, JSON.stringify({ token: bridge.token, port: bridge.port }));
  const script = path.resolve('scripts', 'copilot-hook.mjs');
  async function run(kind: string, input: object) {
    const child = spawn(process.execPath, [script, kind, config], { stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = ''; let stderr = '';
    child.stdout.on('data', data => { stdout += data; });
    child.stderr.on('data', data => { stderr += data; });
    child.stdin.end(JSON.stringify(input));
    const [code] = await once(child, 'close');
    return { code, stdout, stderr };
  }
  let closed = false;
  try {
    const result = await run('userPromptSubmitted', {
      sessionId: 'fixture-session', timestamp: Date.now(), cwd: 'C:\\private\\fixture-project',
      prompt: 'PRIVATE PROMPT', toolArgs: 'PRIVATE SOURCE', transcriptPath: 'PRIVATE TRANSCRIPT',
    });
    assert.deepEqual(result, { code: 0, stdout: '', stderr: '' });
    const snapshot = bridge.state.snapshot();
    assert.equal(snapshot.agents[0].project, 'fixture-project');
    assert.equal(snapshot.agents[0].harness, 'copilot-cli');
    assert.match(snapshot.agents[0].workspaceId, /^[a-f0-9]{64}$/);
    assert.equal(snapshot.agents[0].status, 'working');
    assert.ok(!JSON.stringify(snapshot).includes('PRIVATE'));
    await bridge.close(); closed = true;
    const offline = await run('preToolUse', { sessionId: 'fixture-session', timestamp: Date.now(), toolName: 'rg' });
    assert.equal(offline.code, 0);
    assert.equal(offline.stdout, '');
    assert.match(offline.stderr, /Bridge unavailable/);
    const invalid = await run('preToolUse', { prompt: 'PRIVATE PROMPT' });
    assert.equal(invalid.code, 0);
    assert.equal(invalid.stdout, '');
    assert.ok(!invalid.stderr.includes('PRIVATE'));
  } finally {
    if (!closed) await bridge.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test('generic sender reaches real HTTP and WebSocket transport with isolated non-code sessions and explicit failures', async () => {
  const bridge = await fixture();
  const directory = await mkdtemp(path.join(os.tmpdir(), 'agent-office-generic-test-'));
  const config = path.join(directory, 'bridge.json');
  await writeFile(config, JSON.stringify({ token: bridge.token, port: bridge.port }));
  const script = path.resolve('scripts', 'send-event.mjs');
  async function run(input: object | string) {
    const child = spawn(process.execPath, [script, '--config', config], { stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = ''; let stderr = '';
    child.stdout.on('data', data => { stdout += data; });
    child.stderr.on('data', data => { stderr += data; });
    child.stdin.end(typeof input === 'string' ? input : JSON.stringify(input));
    const [code] = await once(child, 'close');
    return { code, stdout, stderr };
  }
  let closed = false;
  try {
    const ws = new WebSocket(`ws://127.0.0.1:${bridge.port}/ws`, { origin: bridge.url });
    await once(ws, 'message');
    const event = {
      version: 1, harness: 'research-runner', workspaceId: 'no-git-required',
      sessionId: 'run-1', eventId: randomUUID(), timestamp: Date.now(),
      kind: 'workStart', project: 'Research', agentType: 'Analyst',
    };
    const nextMessage = once(ws, 'message');
    const result = await run(event);
    assert.equal(result.code, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), { accepted: true });
    assert.equal(result.stderr, '');
    const next: Snapshot = JSON.parse(String((await nextMessage)[0]));
    assert.equal(next.agents[0].harness, 'research-runner');
    assert.equal(next.agents[0].name, 'Analyst');
    assert.equal(next.agents[0].status, 'working');
    assert.deepEqual(JSON.parse((await run(event)).stdout), { accepted: false });
    assert.equal((await run({ ...event, harness: 'another-runner' })).code, 0);
    assert.equal(bridge.state.snapshot().agents.length, 2);
    for (const input of [{ ...event, prompt: 'PRIVATE' }, { ...event, version: 2 }, { ...event, harness: undefined }, 'not json', 'x'.repeat(9000)]) {
      const invalid = await run(input);
      assert.equal(invalid.code, 1);
      assert.equal(invalid.stdout, '');
      assert.ok(!invalid.stderr.includes('PRIVATE'));
    }
    await bridge.close(); closed = true;
    const offline = await run({ ...event, eventId: randomUUID() });
    assert.equal(offline.code, 1);
    assert.equal(offline.stdout, '');
    assert.match(offline.stderr, /Bridge unavailable/);
  } finally {
    if (!closed) await bridge.close();
    await rm(directory, { recursive: true, force: true });
  }
});
