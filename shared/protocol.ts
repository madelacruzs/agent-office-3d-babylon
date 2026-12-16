import { z } from 'zod';

export const eventKinds = [
  'sessionStart', 'sessionEnd', 'userPromptSubmitted', 'preToolUse',
  'postToolUse', 'postToolUseFailure', 'agentStop', 'errorOccurred',
  'notification', 'subagentStart', 'subagentStop', 'preCompact',
  'workStart', 'workStop', 'attentionRequired', 'attentionCleared',
] as const;

const identifier = z.string().min(1).max(160).regex(/^[a-zA-Z0-9_.:-]+$/);
const label = z.string().min(1).max(100).regex(/^[^\u0000-\u001f\u007f]+$/);
export const eventSchema = z.object({
  eventId: z.string().uuid(),
  version: z.literal(1).optional(),
  harness: identifier.optional(),
  workspaceId: identifier.optional(),
  kind: z.enum(eventKinds),
  sessionId: identifier,
  timestamp: z.number().int().nonnegative().max(8640000000000000),
  project: label,
  agentId: identifier.optional(),
  agentType: label.optional(),
  parentAgentId: identifier.optional(),
  toolName: label.optional(),
  notificationType: z.enum([
    'shell_completed', 'shell_detached_completed', 'agent_completed',
    'agent_idle', 'permission_prompt', 'elicitation_dialog',
  ]).optional(),
  reason: z.enum(['complete', 'error', 'abort', 'timeout', 'user_exit']).optional(),
  errorContext: z.enum(['model_call', 'tool_execution', 'system', 'user_input']).optional(),
  recoverable: z.boolean().optional(),
}).strict().superRefine((event, context) => {
  const namespaced = event.version !== undefined || event.harness !== undefined || event.workspaceId !== undefined;
  if (namespaced && (event.version !== 1 || !event.harness || !event.workspaceId)) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'Version 1 events require harness and workspaceId.' });
  }
});

export type OfficeEvent = z.infer<typeof eventSchema>;
export type AgentStatus = 'idle' | 'working' | 'attention' | 'error' | 'ended' | 'unknown';
export interface Activity {
  id: string;
  kind: OfficeEvent['kind'];
  at: number;
  summary: string;
}
export interface Agent {
  id: string;
  harness: string;
  workspaceId: string;
  sessionId: string;
  agentId?: string;
  parentAgentId?: string;
  name: string;
  project: string;
  status: AgentStatus;
  observedStatus: AgentStatus;
  stale: boolean;
  lastSeen: number;
  eventAt: number;
  tool?: string;
  attention?: string;
  attentionTool?: string;
  activity: Activity[];
}
export interface Snapshot {
  type: 'snapshot';
  agents: Agent[];
  now: number;
  startedAt: number;
}

export const statusColors: Record<AgentStatus, string> = {
  idle: '#78cdb3',
  working: '#6caef8',
  attention: '#ffce70',
  error: '#ff8585',
  ended: '#8993a4',
  unknown: '#b8a4e4',
};
