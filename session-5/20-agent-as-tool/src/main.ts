import { createInterface } from 'node:readline/promises';
import { styleText } from 'node:util';
import { Agent } from '@mastra/core/agent';
import { InMemoryStore } from '@mastra/core/storage';
import { Memory } from '@mastra/memory';
import { createCelebrationAgent, createGiftAgent, noServerState, triageInstructions } from '@session-5/shared/agents';
import { createLoggingModel } from './logging-model.ts';

// Agent as a tool: three agents, one Node process, no network between them.
// Every agent gets its own logging model, so you see each agent's LLM requests.
const giftAgent = createGiftAgent(createLoggingModel('Gift Elf'));
const celebrationAgent = createCelebrationAgent(createLoggingModel('Party Reindeer'));

const triage = new Agent({
  id: 'triage',
  name: 'Triage',
  instructions: triageInstructions,
  model: createLoggingModel('Triage'),
  // Each entry becomes a tool `agent-<key>` for Triage's model. The tool takes a
  // `prompt` that Triage's model writes: the delegation prompt.
  // Mastra's default context sharing, no `delegation.messageFilter`.
  agents: { giftAgent, celebrationAgent },
  // Only Triage has a memory: it keeps the conversation with you across turns.
  // The subagents get no history of their own (Mastra passes `lastMessages: false`).
  memory: new Memory({ storage: new InMemoryStore() }),
  defaultOptions: noServerState,
});

// The scripted dialog of the walkthrough: `node src/main.ts demo` plays it.
const demo = [
  "What do I have to bring to the celebration at Grandma's?",
  'Grandma Rosi',
  'Do I already have a present for everybody who is there?',
];

const rl = createInterface({ input: process.stdin, output: process.stdout });
const playDemo = process.argv.includes('demo');
console.log(styleText('bold', '🎄 Christmas front desk. Ask me about presents and celebrations. Empty line ends.'));

while (true) {
  const line = playDemo ? demo.shift() : await rl.question(styleText('green', '\n🧑 You: ')).catch(() => '');
  if (!line) break;
  if (playDemo) console.log(styleText('green', `\n🧑 You: ${line}`));

  // Breakpoint 20.1: one turn of you → Triage. Inspect `line`.
  const result = await triage.generate(line, { memory: { thread: 'my-christmas', resource: 'me' } });

  // Breakpoint 20.3: `result.toolResults[0].payload.result` is a delegation: `text` reached Triage's model, `subAgentToolResults` did not.
  console.log(styleText(['bold', 'yellow'], `\n🎅 Triage: ${result.text}`));
}

rl.close();
console.log('🦌 The sleigh is parked. Merry Christmas!');
