import type { Agent, AgentStatus, OfficeEvent, Snapshot } from '../shared/protocol.js';

export const STALE_MS = 5 * 60_000;
export const MAX_AGENTS = 128;

export class OfficeState {
  private agents = new Map<string, Agent>();
  private seen = new Set<string>();
  readonly startedAt: number;

  constructor(private clock: () => number = Date.now) {
    this.startedAt = clock();
  }

  accept(event: OfficeEvent): boolean {
    // Unnamespaced events remain compatible with older Copilot adapters.
    const harness = event.harness ?? 'copilot-cli';
    const workspaceId = event.workspaceId ?? 'legacy';
    const eventKey = JSON.stringify([harness, workspaceId, event.eventId]);
    if (this.seen.has(eventKey)) return false;
    const id = JSON.stringify([harness, workspaceId, event.sessionId, event.agentId ?? null]);
    const previous = this.agents.get(id);
    // Concurrent hooks may arrive out of order; older observations cannot undo newer ones.
    if (previous && event.timestamp < previous.eventAt) return false;
    if (!previous && this.agents.size >= MAX_AGENTS) {
      const ended = [...this.agents.values()].find(agent => agent.observedStatus === 'ended');
      if (!ended) throw new Error('Office capacity reached (128 observed agents). Restart to clear history.');
      this.agents.delete(ended.id);
    }
    this.seen.add(eventKey);
    if (this.seen.size > 4096) this.seen.delete(this.seen.values().next().value!);
    let status: AgentStatus = previous?.observedStatus ?? 'unknown';
    let attention = previous?.attention;
    let attentionTool = previous?.attentionTool;
    let tool = previous?.tool;
    let summary: string;
    const clear = () => { attention = undefined; attentionTool = undefined; tool = undefined; };

    switch (event.kind) {
      case 'sessionStart':
        status = 'idle'; clear(); summary = 'Session started or resumed'; break;
      case 'userPromptSubmitted':
      case 'workStart':
        status = 'working'; clear();
        summary = event.kind === 'workStart' ? 'Work started (content private)' : 'Prompt submitted (content private)'; break;
      case 'preToolUse':
        if (harness === 'copilot-cli' && event.toolName === 'ask_user') {
          status = 'attention'; attention = 'Question tool invoked; check source harness';
          tool = event.toolName; attentionTool = event.toolName;
        } else if (status !== 'attention') {
          status = 'working'; attention = undefined; attentionTool = undefined; tool = event.toolName;
        }
        summary = `Tool requested: ${event.toolName ?? 'name unavailable'}`; break;
      case 'postToolUse':
        // A different parallel tool completing does not answer an outstanding prompt.
        if (status !== 'attention' || (attentionTool !== undefined && attentionTool === event.toolName)) {
          status = 'working'; attention = undefined; attentionTool = undefined;
        }
        tool = status === 'attention' ? tool : event.toolName;
        summary = `Tool completed: ${event.toolName ?? 'name unavailable'}`; break;
      case 'postToolUseFailure':
        status = 'error'; attention = 'Tool failure observed; check source harness'; attentionTool = undefined;
        tool = event.toolName; summary = `Tool failed: ${tool ?? 'name unavailable'}`; break;
      case 'agentStop':
      case 'workStop':
        status = 'idle'; clear();
        summary = `${event.kind === 'workStop' ? 'Work stopped' : 'Response ended'} (not proof of task success)`; break;
      case 'attentionRequired':
        status = 'attention'; attention = 'Input or permission needed; check source harness'; attentionTool = undefined;
        summary = attention; break;
      case 'attentionCleared':
        status = 'unknown'; clear(); summary = 'Attention cleared (activity unknown)'; break;
      case 'errorOccurred':
        status = 'error'; attention = `Error observed (${event.errorContext ?? 'context unavailable'})`;
        attentionTool = undefined;
        summary = `${attention}; ${event.recoverable === true ? 'recoverable' : event.recoverable === false ? 'not recoverable' : 'recoverability unavailable'}`;
        break;
      case 'sessionEnd':
        status = 'ended'; clear(); summary = `Session ended: ${event.reason ?? 'reason unavailable'}`; break;
      case 'notification':
        if (event.notificationType === 'permission_prompt' || event.notificationType === 'elicitation_dialog') {
          status = 'attention';
          attentionTool = undefined;
          attention = event.notificationType === 'permission_prompt' ? 'Permission prompt observed; check source harness' : 'Input dialog observed; check source harness';
          summary = attention;
        } else summary = `Notification: ${event.notificationType ?? 'type unavailable'} (outcome not inferred)`;
        break;
      case 'subagentStart':
        if (event.agentId) { status = 'working'; clear(); }
        summary = event.agentId ? 'Subagent started' : 'Subagent started; identity unavailable, no separate desk created';
        break;
      case 'subagentStop':
        status = 'idle'; clear(); summary = 'Subagent response ended (not proof of task success)'; break;
      case 'preCompact':
        summary = 'Context compaction observed'; break;
    }
    this.agents.set(id, {
      id, harness, workspaceId, sessionId: event.sessionId, agentId: event.agentId,
      parentAgentId: event.parentAgentId ?? previous?.parentAgentId,
      name: event.agentType ?? previous?.name ?? (event.agentId ? 'Subagent' : harness === 'copilot-cli' ? 'Copilot CLI' : harness),
      project: event.project, status, observedStatus: status, stale: false,
      lastSeen: this.clock(), eventAt: event.timestamp, tool, attention, attentionTool,
      activity: [{ id: event.eventId, kind: event.kind, at: event.timestamp, summary }, ...(previous?.activity ?? [])].slice(0, 40),
    });
    if (event.kind === 'sessionEnd' && !event.agentId) {
      for (const child of this.agents.values()) {
        if (child.harness === harness && child.workspaceId === workspaceId
          && child.sessionId === event.sessionId && child.id !== id && child.eventAt <= event.timestamp) {
          child.observedStatus = 'ended'; child.attention = undefined; child.attentionTool = undefined; child.tool = undefined;
          child.eventAt = event.timestamp; child.lastSeen = this.clock();
        }
      }
    }
    return true;
  }

  snapshot(): Snapshot {
    const now = this.clock();
    return {
      type: 'snapshot', now, startedAt: this.startedAt,
      agents: [...this.agents.values()].map(agent => {
        const stale = agent.observedStatus !== 'ended' && now - agent.lastSeen > STALE_MS;
        return { ...agent, stale, status: stale ? 'unknown' : agent.observedStatus };
      }),
    };
  }
}
