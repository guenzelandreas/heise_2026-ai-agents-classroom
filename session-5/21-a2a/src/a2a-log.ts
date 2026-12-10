import { styleText } from 'node:util';

// Prints A2A JSON-RPC traffic readably, for both sides (Triage as client, the agents' server).
// It understands A2A 0.3 (`message/send`, `kind`, `completed`) and 1.0 (`SendMessage`,
// `ROLE_USER`, `TASK_STATE_COMPLETED`) and prints the fields of the wire format as they are.

type Color = 'yellow' | 'cyan';
type Part = { kind?: string; text?: string; data?: unknown };
type A2aMessage = { role?: string; messageId?: string; contextId?: string; taskId?: string; parts?: Part[] };
type A2aTask = {
  id: string;
  contextId?: string;
  status?: { state?: string; message?: A2aMessage };
  artifacts?: { name?: string; parts?: Part[] }[];
  metadata?: Record<string, unknown>;
  kind?: string;
};
type JsonRpc = {
  method?: string;
  params?: { message?: A2aMessage };
  result?: (A2aTask & { task?: A2aTask; message?: A2aMessage }) | A2aMessage;
  error?: { code: number; message: string };
};

function indent(text: string, prefix: string): string {
  return text
    .split('\n')
    .map((line) => `${prefix}${line}`)
    .join('\n');
}

function partsText(parts: Part[] = []): string {
  return parts.map((p) => p.text ?? JSON.stringify(p.data ?? p)).join('\n');
}

function ids(o: { contextId?: string; taskId?: string; id?: string }): string {
  return styleText(
    'dim',
    [
      o.id && `taskId ${o.id}`,
      o.taskId && `taskId ${o.taskId}`,
      `contextId ${o.contextId ?? '(none, server creates one)'}`,
    ]
      .filter(Boolean)
      .join(', '),
  );
}

export function printA2aRequest(who: string, color: Color, url: string, version: string, body: string): void {
  const rpc = JSON.parse(body) as JsonRpc;
  const message = rpc.params?.message ?? {};
  console.log(styleText(['bold', color], `\n${who} ⇢ ${rpc.method}`), styleText('dim', `${url}, A2A ${version}`));
  console.log(`   ${message.role} message ${ids(message)}`);
  console.log(indent(partsText(message.parts), styleText(color, '   │ ')));
}

export function printA2aResponse(who: string, color: Color, body: string): void {
  const rpc = JSON.parse(body) as JsonRpc;
  if (rpc.error) {
    console.log(styleText(['bold', 'red'], `${who} ⇠ error ${rpc.error.code}: ${rpc.error.message}`));
    return;
  }
  const result = rpc.result as A2aTask & { task?: A2aTask; message?: A2aMessage };
  // 0.3 marks the result with `kind`; 1.0 wraps it in `task` or `message`.
  const task = result.task ?? (result.kind === 'task' ? result : undefined);
  if (!task) {
    const message = result.message ?? (result as A2aMessage);
    console.log(styleText(['bold', color], `${who} ⇠ message`), ids(message));
    console.log(indent(partsText(message.parts), styleText(color, '   │ ')));
    return;
  }
  console.log(styleText(['bold', color], `${who} ⇠ task ${task.status?.state}`), ids(task));
  if (task.status?.message) console.log(indent(partsText(task.status.message.parts), '   status: '));
  for (const artifact of task.artifacts ?? []) {
    console.log(`   artifact ${artifact.name}:`);
    console.log(indent(partsText(artifact.parts), styleText(color, '   │ ')));
  }
  // Mastra puts the remote agent's tool calls and results into the task metadata.
  const execution = task.metadata?.execution as { toolCalls?: { payload: { toolName: string } }[] } | undefined;
  if (execution?.toolCalls?.length) {
    const tools = execution.toolCalls.map((call) => call.payload.toolName).join(', ');
    console.log(styleText('dim', `   metadata.execution: tool calls ${tools}, with their full results`));
  }
}
