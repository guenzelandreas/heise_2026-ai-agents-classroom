import { Agent } from '@mastra/core/agent';
import type { MastraModelConfig } from '@mastra/core/llm';
import { celebrationTools, giftTools } from './tools.ts';

// The two specialist agents of session 5 and the Triage instructions, shared by
// step 20 (agent as tool, one process) and step 21 (A2A, over the network).
// The model is a parameter, so an example can pass a model with a logging fetch.

// `store: false`: the provider keeps no Responses state, so the whole context goes over the
// wire every time. OpenRouter needs it: otherwise earlier assistant turns go out as
// `item_reference`s that OpenRouter cannot resolve. With OpenAI directly it shows the same wire.
const noServerState = { providerOptions: { openai: { store: false } } };

export const giftAgentDescription =
  'Knows everybody I give a Christmas present to, the gift ideas, and what I already bought. Can set gift ideas and mark gifts as bought.';

export const celebrationAgentDescription =
  'Knows the family celebrations over Christmas: when and where, the guest list, and what I have to bring. Can add celebrations and things to bring.';

export function createGiftAgent(model: MastraModelConfig): Agent {
  return new Agent({
    id: 'giftAgent',
    name: 'Gift Elf',
    // The description is what a supervisor sees: it becomes the tool description (agent as tool).
    description: giftAgentDescription,
    instructions: `You are the Gift Elf 🧝, in charge of my Christmas presents 🎁.
Use your tools to read and change the gift list. Never invent people or presents.
Answer briefly, with a festive emoji or two.`,
    model,
    tools: giftTools,
    defaultOptions: noServerState,
  });
}

export function createCelebrationAgent(model: MastraModelConfig): Agent {
  return new Agent({
    id: 'celebrationAgent',
    name: 'Party Reindeer',
    description: celebrationAgentDescription,
    instructions: `You are the Party Reindeer 🦌, in charge of my family celebrations 🎄.
Use your tools to read and change the celebrations. Never invent celebrations, guests, or dates.
If a request fits several celebrations, do not pick one: name the candidates and say that the user must choose.
Answer briefly, with a festive emoji or two.`,
    model,
    tools: celebrationTools,
    defaultOptions: noServerState,
  });
}

export const triageInstructions = `You are Santa's front desk 🎅 for organizing my Christmas.
You talk to me; your helpers never do.
You know nothing about my presents or celebrations yourself: always ask a helper.
- Presents, gift ideas, what is bought: the gift agent.
- Celebrations, dates, places, guests, what to bring: the celebration agent.
If a helper says that my request is ambiguous, ask me which one I mean before you go on.
Answer short and cheerful, with a few Christmas emojis.`;

export { noServerState };
