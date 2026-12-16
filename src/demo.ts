import type { Agent, AgentStatus, Snapshot } from '../shared/protocol';

export function demoSnapshot(tick: number): Snapshot {
  const now = Date.now();
  const statuses: AgentStatus[] = ['working', 'working', 'attention', 'idle', 'error', 'unknown'];
  const names = ['Builder', 'Explorer', 'Reviewer', 'Architect', 'Test runner', 'Researcher'];
  const tools = ['apply_patch', 'rg', 'ask_user', undefined, 'powershell', undefined];
  const agents: Agent[] = names.map((name, i) => {
    const status = i === 0 && tick % 4 === 3 ? 'idle' : statuses[i];
    return {
      id: `demo-${i}`, harness: 'demo', workspaceId: i < 3 ? 'atlas' : 'orbit',
      sessionId: `simulated-${i}`, name, project: i < 3 ? 'Atlas (simulated)' : 'Orbit (simulated)',
      status, observedStatus: status, stale: status === 'unknown',
      lastSeen: now - (i === 5 ? 6 * 60_000 : i * 2000), eventAt: now,
      tool: status === 'working' || status === 'error' ? tools[i] : undefined,
      attention: status === 'attention' ? 'Simulated input request' : status === 'error' ? 'Simulated tool failure' : undefined,
      activity: [
        { id: `demo-event-${i}-${tick}`, kind: status === 'error' ? 'postToolUseFailure' : 'preToolUse', at: now - i * 2000, summary: `SIMULATED: ${status === 'working' ? `Using ${tools[i]}` : status === 'idle' ? 'Response ended' : status === 'unknown' ? 'No recent observation' : status === 'error' ? 'Tool failure' : 'Input needed'}` },
        { id: `demo-start-${i}`, kind: 'sessionStart', at: now - 120_000, summary: 'SIMULATED: Session started' },
      ],
    };
  });
  return { type: 'snapshot', agents, now, startedAt: now - 120_000 };
}
