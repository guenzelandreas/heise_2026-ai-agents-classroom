import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline/promises';
import type { MessageInput } from '@mastra/core/agent/message-list';
import { Mastra } from '@mastra/core/mastra';
import { InMemoryStore } from '@mastra/core/storage';
import { getMcpCallToolContent, MCPClient } from '@mastra/mcp';
import { createAgent } from './agent.ts';
import { fetchWithAccessToken } from './auth/access-token.ts';
import { observability } from './telemetry.ts';

if (!process.env.OPENAI_API_KEY) {
  console.error('OPENAI_API_KEY is missing: put it into the .env file of the repository or of this folder.');
  process.exit(1);
}

const mcpUrl = process.env.MCP_URL ?? 'http://localhost:3000/mcp';
const mcp = new MCPClient({
  id: 'practice',
  servers: {
    practice: {
      url: new URL(mcpUrl),
      fetch: await fetchWithAccessToken(),
    },
  },
});

const { tools, errors } = await mcp.listToolsWithErrors();
const [connectError] = Object.values(errors);
if (connectError) {
  console.error(`Cannot get the tools from ${mcpUrl}. Is the server running? ${connectError.split('\n')[0]}`);
  process.exit(1);
}

const agent = createAgent(tools);
const mastra = new Mastra({ agents: { agent }, storage: new InMemoryStore(), observability });

const history: MessageInput[] = [];

/** Sends one user message, prints the answer and every tool call, and keeps both in the history. */
async function ask(question: string): Promise<void> {
  history.push({ role: 'user', content: question });
  const output = await mastra.getAgent('agent').stream(history, { maxSteps: 10 });
  let midLine = false;
  const line = (text: string) => {
    console.log(midLine ? `\n${text}` : text);
    midLine = false;
  };
  for await (const chunk of output.fullStream) {
    if (chunk.type === 'text-delta') {
      stdout.write(chunk.payload.text);
      midLine = true;
    } else if (chunk.type === 'tool-call') {
      line(`  -> ${chunk.payload.toolName} ${JSON.stringify(chunk.payload.args)}`);
    } else if (chunk.type === 'tool-result') {
      line(`  <- ${chunk.payload.toolName}: ${preview(modelText(chunk.payload.result))}`);
    } else if (chunk.type === 'tool-error') {
      const { error } = chunk.payload;
      line(`  <- ${chunk.payload.toolName} ERROR: ${preview(error instanceof Error ? error.message : String(error))}`);
    }
  }
  if (midLine) stdout.write('\n');
  history.push(...((await output.response).messages ?? []));
}

/** The text the model gets from the MCP server, or the raw result if there is none. */
function modelText(result: unknown): string {
  const content = getMcpCallToolContent(result) as { type: string; text?: string }[] | undefined;
  return content?.map((part) => part.text ?? '').join('\n') ?? JSON.stringify(result);
}

/** The first 200 characters, on one line. */
function preview(text: string): string {
  const flat = text.replaceAll('\n', ' / ');
  return flat.length > 200 ? `${flat.slice(0, 200)} ...` : flat;
}

const question = process.argv.slice(2).join(' ');
if (question) {
  await ask(question);
} else {
  const rl = createInterface({ input: stdin, output: stdout });
  rl.on('SIGINT', () => rl.close());
  console.log('Practice journal chat. Type exit or press Ctrl+D to quit.');
  rl.setPrompt('> ');
  rl.prompt();
  for await (const input of rl) {
    if (input.trim() === 'exit') break;
    if (input.trim()) await ask(input);
    rl.prompt();
  }
  rl.close();
}
await mcp.disconnect();
