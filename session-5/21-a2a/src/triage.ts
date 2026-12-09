import { createInterface } from 'node:readline/promises';
import { styleText } from 'node:util';
import { A2AAgent } from '@mastra/core/a2a';
import { Agent } from '@mastra/core/agent';
import { InMemoryStore } from '@mastra/core/storage';
import { Memory } from '@mastra/memory';
import {
  celebrationAgentDescription,
  giftAgentDescription,
  noServerState,
  triageInstructions,
} from '@session-5/shared/agents';
import { model } from '@session-5/shared/model';
import { printA2aRequest, printA2aResponse } from './a2a-log.ts';

// A2A 0.3 is the default of Mastra. `node src/triage.ts v1` speaks A2A 1.0:
// the client then sends the header `A2A-Version: 1.0`, the same server answers in 1.0.
const protocolVersion = process.argv.includes('v1') ? '1.0' : '0.3';
const server = 'http://localhost:4121';

// A fetch that prints every A2A request and response on the client side.
function loggingFetch(who: string): typeof fetch {
  return async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    if (typeof init?.body !== 'string') {
      console.log(styleText('dim', `\n${who} 📇 GET ${url}`));
      return fetch(input, init);
    }
    const version = new Headers(init.headers).get('A2A-Version') ?? '0.3 (no A2A-Version header)';
    // Breakpoint 21.1: the one A2A message Triage sends. Inspect `JSON.parse(init.body)`.
    printA2aRequest(who, 'yellow', url, version, init.body);
    const response = await fetch(input, init);
    if (response.headers.get('Content-Type')?.includes('application/json')) {
      printA2aResponse(who, 'yellow', await response.clone().text());
    }
    return response;
  };
}

// The remote agents. `url` is the agent card; the card names the endpoint for the messages.
// Mastra serves one card per agent under /api/.well-known/<agentId>/, not at the root.
// `description` becomes the tool description for Triage's model. A2AAgent does not take it
// from the card; without it, the model reads "Remote A2A agent at <url>".
const giftAgent = new A2AAgent({
  url: `${server}/api/.well-known/giftAgent/agent-card.json`,
  description: giftAgentDescription,
  protocolVersion,
  fetch: loggingFetch('🎅 → giftAgent'),
});
const celebrationAgent = new A2AAgent({
  url: `${server}/api/.well-known/celebrationAgent/agent-card.json`,
  description: celebrationAgentDescription,
  protocolVersion,
  fetch: loggingFetch('🎅 → celebrationAgent'),
});

// The same Triage as in step 20. Only the entries in `agents` are remote now.
const triage = new Agent({
  id: 'triage',
  name: 'Triage',
  instructions: triageInstructions,
  model,
  agents: { giftAgent, celebrationAgent },
  memory: new Memory({ storage: new InMemoryStore() }),
  defaultOptions: noServerState,
});

const demo = [
  "What do I have to bring to the celebration at Grandma's?",
  'Grandma Rosi',
  'Do I already have a present for everybody who is there?',
];

const rl = createInterface({ input: process.stdin, output: process.stdout });
const playDemo = process.argv.includes('demo');
console.log(styleText('bold', `🎄 Christmas front desk, helpers over A2A ${protocolVersion}. Empty line ends.`));

while (true) {
  const line = playDemo ? demo.shift() : await rl.question(styleText('green', '\n🧑 You: ')).catch(() => '');
  if (!line) break;
  if (playDemo) console.log(styleText('green', `\n🧑 You: ${line}`));

  const result = await triage.generate(line, { memory: { thread: 'my-christmas', resource: 'me' } });

  // Breakpoint 21.2: `result.toolResults` holds what came back over A2A.
  console.log(styleText(['bold', 'yellow'], `\n🎅 Triage: ${result.text}`));
}

rl.close();
console.log('🦌 The sleigh is parked. Merry Christmas!');
