import { createHash, randomUUID } from 'node:crypto';

export const kinds = [
  'sessionStart', 'sessionEnd', 'userPromptSubmitted', 'preToolUse',
  'postToolUse', 'postToolUseFailure', 'agentStop', 'errorOccurred',
  'notification', 'subagentStart', 'subagentStop', 'preCompact',
];

function label(value) {
  return typeof value === 'string'
    ? value.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 100) || undefined
    : undefined;
}
function identifier(value) {
  return typeof value === 'string' && /^[a-zA-Z0-9_.:-]{1,160}$/.test(value) ? value : undefined;
}
function oneOf(value, choices) { return choices.includes(value) ? value : undefined; }

// Never forward prompts, cwd paths, descriptions, transcripts, arguments, outputs or error text.
export function sanitize(kind, input) {
  if (!kinds.includes(kind) || !input || typeof input !== 'object') throw new Error('Invalid hook event.');
  const sessionId = identifier(input.sessionId);
  if (!sessionId || !Number.isSafeInteger(input.timestamp) || input.timestamp < 0) {
    throw new Error('CLI hook lacks a supported sessionId or epoch timestamp.');
  }
  const project = typeof input.cwd === 'string' ? label(input.cwd.replace(/[\\/]+$/, '').split(/[\\/]/).pop()) : undefined;
  return {
    version: 1, harness: 'copilot-cli',
    workspaceId: typeof input.cwd === 'string' && input.cwd
      ? createHash('sha256').update(input.cwd.replace(/\\/g, '/').replace(/\/+$/, '')).digest('hex')
      : 'unavailable',
    eventId: randomUUID(), kind, sessionId, timestamp: input.timestamp,
    project: project ?? 'Project unavailable',
    agentId: identifier(input.agentId),
    parentAgentId: identifier(input.parentAgentId),
    agentType: label(input.agentType),
    toolName: label(input.toolName),
    notificationType: oneOf(input.notification_type, [
      'shell_completed', 'shell_detached_completed', 'agent_completed',
      'agent_idle', 'permission_prompt', 'elicitation_dialog',
    ]),
    reason: oneOf(input.reason, ['complete', 'error', 'abort', 'timeout', 'user_exit']),
    errorContext: oneOf(input.errorContext, ['model_call', 'tool_execution', 'system', 'user_input']),
    recoverable: typeof input.recoverable === 'boolean' ? input.recoverable : undefined,
  };
}
