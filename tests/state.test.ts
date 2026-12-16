import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { OfficeState, STALE_MS, MAX_AGENTS } from '../server/state.js';
import { eventSchema, type OfficeEvent } from '../shared/protocol.js';
import { sanitize } from '../scripts/hook-lib.mjs';

function event(kind: OfficeEvent['kind'], timestamp: number, extra: Partial<OfficeEvent> = {}): OfficeEvent {
  return { eventId: randomUUID(), sessionId: 'session-a', project: 'office', kind, timestamp, ...extra };
}
test('hooks are privacy-whitelisted before transport; raw data is rejected by bridge schema', () => {
  const clean = sanitize('preToolUse', {
    sessionId: 'session-a', timestamp: 1000, cwd: 'C:\\secret\\my-project',
    toolName: 'powershell', toolArgs: { command: 'SECRET' }, prompt: 'SECRET',
    toolResult: 'SECRET', error: { message: 'SECRET' }, transcriptPath: 'SECRET',
    agentDescription: 'SECRET',
  });
  assert.ok(eventSchema.safeParse(JSON.parse(JSON.stringify(clean))).success);
  assert.equal(clean.project, 'my-project');
  assert.equal(clean.version, 1);
  assert.equal(clean.harness, 'copilot-cli');
  assert.match(clean.workspaceId, /^[a-f0-9]{64}$/);
  assert.equal(sanitize('sessionStart', { sessionId: 'other', timestamp: 1000, cwd: 'C:\\other\\my-project' }).project, clean.project);
  assert.notEqual(sanitize('sessionStart', { sessionId: 'other', timestamp: 1000, cwd: 'C:\\other\\my-project' }).workspaceId, clean.workspaceId);
  assert.ok(!JSON.stringify(clean).includes('SECRET'));
  assert.ok(!JSON.stringify(clean).includes('secret'));
  assert.equal(eventSchema.safeParse({ ...clean, prompt: 'SECRET' }).success, false);
  assert.throws(() => sanitize('preToolUse', { timestamp: 1000, cwd: '/tmp' }), /sessionId/);
  assert.throws(() => sanitize('preToolUse', { sessionId: 'session-a', timestamp: 'ISO' }), /timestamp/);
});
test('only observations change state; stale work becomes unknown, stop does not imply success', () => {
  let now = 1000;
  const state = new OfficeState(() => now);
  state.accept(event('sessionStart', now));
  state.accept(event('userPromptSubmitted', ++now));
  assert.equal(state.snapshot().agents[0].status, 'working');
  now += STALE_MS + 1;
  assert.equal(state.snapshot().agents[0].status, 'unknown');
  assert.equal(state.snapshot().agents[0].observedStatus, 'working');
  state.accept(event('agentStop', ++now));
  assert.equal(state.snapshot().agents[0].status, 'idle');
  assert.match(state.snapshot().agents[0].activity[0].summary, /not proof of task success/);
  state.accept(event('sessionEnd', ++now, { reason: 'complete' }));
  now += STALE_MS + 1;
  assert.equal(state.snapshot().agents[0].status, 'ended');
});
test('notifications do not fabricate outcomes and unrelated parallel tools do not clear attention', () => {
  const state = new OfficeState(() => 1000);
  state.accept(event('preToolUse', 1, { toolName: 'ask_user' }));
  state.accept(event('preToolUse', 2, { toolName: 'rg' }));
  state.accept(event('postToolUse', 3, { toolName: 'rg' }));
  state.accept(event('notification', 4, { notificationType: 'agent_completed' }));
  assert.equal(state.snapshot().agents[0].status, 'attention');
  state.accept(event('postToolUse', 5, { toolName: 'ask_user' }));
  assert.equal(state.snapshot().agents[0].status, 'working');
  state.accept(event('notification', 6, { notificationType: 'permission_prompt' }));
  assert.equal(state.snapshot().agents[0].status, 'attention');
  state.accept(event('userPromptSubmitted', 7));
  assert.equal(state.snapshot().agents[0].attention, undefined);
  state.accept(event('postToolUseFailure', 8, { toolName: 'powershell' }));
  assert.equal(state.snapshot().agents[0].status, 'error');
});
test('deduplication and event ordering prevent late observations from reverting state', () => {
  const state = new OfficeState(() => 1000);
  const stop = event('agentStop', 50);
  assert.equal(state.accept(stop), true);
  assert.equal(state.accept(stop), false);
  assert.equal(state.accept(event('preToolUse', 49)), false);
  assert.equal(state.snapshot().agents[0].status, 'idle');
  assert.equal(state.snapshot().agents[0].activity.length, 1);
});
test('subagents require real identity; root identity cannot collide and ending closes children', () => {
  const state = new OfficeState(() => 1000);
  state.accept(event('subagentStart', 1));
  assert.equal(state.snapshot().agents.length, 1);
  assert.equal(state.snapshot().agents[0].status, 'unknown');
  state.accept(event('preToolUse', 2, { agentId: 'root', agentType: 'explore', toolName: 'rg' }));
  assert.equal(state.snapshot().agents.length, 2);
  state.accept(event('preToolUse', 3, { sessionId: 'session-a:b', agentId: 'c' }));
  state.accept(event('preToolUse', 4, { sessionId: 'session-a', agentId: 'b:c' }));
  assert.equal(state.snapshot().agents.length, 4);
  state.accept(event('sessionEnd', 5));
  assert.equal(state.snapshot().agents.filter(agent => agent.sessionId === 'session-a' && agent.status === 'ended').length, 3);
});
test('agent and history retention are bounded and capacity errors are explicit', () => {
  const state = new OfficeState(() => 1000);
  for (let i = 0; i < MAX_AGENTS; i++) state.accept(event('sessionStart', i, { sessionId: `session-${i}` }));
  assert.throws(() => state.accept(event('sessionStart', 1000, { sessionId: 'overflow' })), /capacity/);
  state.accept(event('sessionEnd', 1000, { sessionId: 'session-0' }));
  state.accept(event('sessionStart', 1001, { sessionId: 'replacement' }));
  assert.equal(state.snapshot().agents.length, MAX_AGENTS);
  for (let i = 1002; i < 1050; i++) state.accept(event('preToolUse', i, { sessionId: 'replacement' }));
  assert.equal(state.snapshot().agents.find(agent => agent.sessionId === 'replacement')?.activity.length, 40);
});

test('harness, workspace and session namespaces isolate identities, deduplication and child shutdown', () => {
  const state = new OfficeState(() => 1000);
  const sharedId = randomUUID();
  for (const [harness, workspaceId] of [['custom-runner', 'research'], ['custom-runner', 'research-copy'], ['other-runner', 'research']]) {
    const namespace = { version: 1 as const, harness, workspaceId };
    assert.equal(state.accept(event('sessionStart', 1, { ...namespace, eventId: sharedId })), true);
    state.accept(event('subagentStart', 2, { ...namespace, agentId: 'worker-1', agentType: 'Analyst' }));
  }
  assert.equal(state.snapshot().agents.length, 6);
  assert.equal(new Set(state.snapshot().agents.map(agent => agent.id)).size, 6);
  state.accept(event('sessionEnd', 3, { version: 1, harness: 'custom-runner', workspaceId: 'research' }));
  const agents = state.snapshot().agents;
  assert.equal(agents.filter(agent => agent.status === 'ended').length, 2);
  assert.equal(agents.find(agent => agent.harness === 'other-runner' && agent.agentId)?.status, 'working');
  assert.equal(agents.find(agent => agent.workspaceId === 'research-copy' && agent.agentId)?.status, 'working');
});

test('generic lifecycle and attention events do not guess task success or clear requests on parallel tool completion', () => {
  const state = new OfficeState(() => 1000);
  const namespace = { version: 1 as const, harness: 'workflow', workspaceId: 'non-code-project', agentType: 'Research worker' };
  const accept = (kind: OfficeEvent['kind'], at: number, extra: Partial<OfficeEvent> = {}) => state.accept(event(kind, at, { ...namespace, ...extra }));
  accept('workStart', 1);
  assert.equal(state.snapshot().agents[0].name, 'Research worker');
  assert.equal(state.snapshot().agents[0].status, 'working');
  accept('preToolUse', 2, { toolName: 'ask_user' });
  assert.equal(state.snapshot().agents[0].status, 'working');
  accept('attentionRequired', 3);
  accept('postToolUse', 4, { toolName: 'ask_user' });
  accept('postToolUse', 5);
  assert.equal(state.snapshot().agents[0].status, 'attention');
  accept('attentionCleared', 6);
  assert.equal(state.snapshot().agents[0].status, 'unknown');
  assert.equal(state.snapshot().agents[0].attention, undefined);
  accept('workStart', 7);
  accept('workStop', 8);
  assert.equal(state.snapshot().agents[0].status, 'idle');
  assert.match(state.snapshot().agents[0].activity[0].summary, /not proof of task success/);
});

test('versioned events require complete explicit namespaces and reject unsupported versions and content', () => {
  const base = event('sessionStart', 1);
  assert.equal(eventSchema.safeParse(base).success, true);
  const versioned = { ...base, version: 1, harness: 'custom', workspaceId: 'project' };
  assert.equal(eventSchema.safeParse(versioned).success, true);
  for (const invalid of [
    { ...base, version: 1 }, { ...base, harness: 'custom' }, { ...base, workspaceId: 'project' },
    { ...versioned, version: 2 }, { ...versioned, harness: '../private' },
    { ...versioned, taskTitle: 'PRIVATE' }, { ...versioned, prompt: 'PRIVATE' },
  ]) assert.equal(eventSchema.safeParse(invalid).success, false);
});
