import { styleText } from 'node:util';

// Pretty-prints an OpenAI Responses API request body, one line per input item.
// Only what matters for context management: system prompts, messages, tool calls and results.
// Shortened for reading: a system prompt printed before shows only its first line,
// encrypted reasoning only its size, and tool arguments without their null fields.

type Color = 'red' | 'green' | 'yellow' | 'blue' | 'magenta' | 'cyan' | 'white' | 'gray';

const agentColors: Record<string, Color> = {
  Triage: 'yellow',
  'Gift Elf': 'magenta',
  'Party Reindeer': 'cyan',
};

type InputItem = {
  type?: string;
  role?: string;
  content?: string | { type: string; text?: string }[];
  name?: string;
  arguments?: string;
  output?: unknown;
  id?: string;
  encrypted_content?: string;
};

type ResponsesRequest = {
  model: string;
  instructions?: string;
  input: InputItem[];
  tools?: { name?: string; type: string }[];
  store?: boolean;
};

const width = Math.min(process.stdout.columns || 120, 140) - 6;
const printedSystemPrompts = new Set<string>();
const counters = new Map<string, number>();

function wrap(text: string): string[] {
  const lines: string[] = [];
  for (const line of text.split('\n')) {
    let rest = line;
    while (rest.length > width) {
      lines.push(rest.slice(0, width));
      rest = rest.slice(width);
    }
    lines.push(rest);
  }
  return lines;
}

function textOf(content: InputItem['content']): string {
  if (typeof content === 'string') return content;
  return (content ?? []).map((part) => part.text ?? `<${part.type}>`).join('\n');
}

function withoutNulls(json = '{}'): string {
  return JSON.stringify(JSON.parse(json), (_key, value) => (value === null ? undefined : value));
}

function describe(item: InputItem): { label: string; color: Color; text: string } {
  if (item.role === 'system' || item.role === 'developer') {
    const text = textOf(item.content);
    if (printedSystemPrompts.has(text)) {
      return { label: item.role, color: 'red', text: `${text.split('\n')[0]} ${styleText('dim', '[… as above]')}` };
    }
    printedSystemPrompts.add(text);
    return { label: item.role, color: 'red', text };
  }
  if (item.role) {
    return { label: item.role, color: item.role === 'user' ? 'green' : 'blue', text: textOf(item.content) };
  }
  switch (item.type) {
    case 'function_call':
      return { label: 'tool call', color: 'magenta', text: `${item.name}(${withoutNulls(item.arguments)})` };
    case 'function_call_output':
      return {
        label: 'tool result',
        color: 'magenta',
        text: typeof item.output === 'string' ? item.output : JSON.stringify(item.output),
      };
    case 'reasoning':
      return {
        label: 'reasoning',
        color: 'gray',
        text: styleText('dim', `encrypted, ${item.encrypted_content?.length ?? 0} characters`),
      };
    case 'item_reference':
      return { label: 'item_reference', color: 'red', text: `${item.id} (stored on the server!)` };
    default:
      return { label: item.type ?? 'unknown', color: 'gray', text: JSON.stringify(item) };
  }
}

export function printLlmRequest(agentLabel: string, body: ResponsesRequest): void {
  const color = agentColors[agentLabel] ?? 'white';
  const n = (counters.get(agentLabel) ?? 0) + 1;
  counters.set(agentLabel, n);
  const bar = styleText(color, '│');

  const tools = (body.tools ?? []).map((t) => t.name ?? t.type).join(', ') || '(none)';
  console.log(styleText(['bold', color], `\n╭─ ${agentLabel} → LLM, request #${n}`));
  console.log(`${bar} ${styleText('dim', `${body.model}, store: ${body.store}, tools: ${tools}`)}`);
  if (body.instructions) {
    for (const line of wrap(`[instructions] ${body.instructions}`)) console.log(`${bar} ${styleText('red', line)}`);
  }
  for (const item of body.input) {
    const { label, color: itemColor, text } = describe(item);
    const [first, ...more] = wrap(text);
    console.log(`${bar} ${styleText(['bold', itemColor], `[${label}]`)} ${first}`);
    for (const line of more) console.log(`${bar}   ${line}`);
  }
  console.log(styleText(color, '╰─'));
}
