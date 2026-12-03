import { Agent, type ToolsInput } from '@mastra/core/agent';

/**
 * The chat agent with the given tools. `now` is the clock the system prompt reads the current date
 * from; the eval pins it, the chat uses the real time.
 */
export function createAgent(tools: ToolsInput, now: () => Date = () => new Date()): Agent {
  return new Agent({
    id: 'practice-chat',
    name: 'Practice journal chat',
    instructions: () => systemPrompt(now()),
    model: `openai/${process.env.OPENAI_MODEL ?? 'gpt-6-luna'}`,
    tools,
  });
}

// The server does not know "today", so the model learns the local date and time here.
function systemPrompt(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const weekday = now.toLocaleDateString('en-US', { weekday: 'long' });
  const time = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  return (
    'You keep the practice journal of a musician, the user, with the practice journal tools. ' +
    `Today is ${weekday}, ${date}, and the local time is ${time}. ` +
    'Keep your answers short.'
  );
}
