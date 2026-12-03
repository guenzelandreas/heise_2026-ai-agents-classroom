// Sends each prompt of the question ladder to the chat agent against a fresh server and checks the
// tool calls. npm run eval -- [--runs N] [--verbose] [text in case names]
import { parseArgs } from 'node:util';
import { getMcpCallToolContent, MCPClient } from '@mastra/mcp';
import { createAgent } from '../chat/agent.ts';
import { callTool, connect, startServer } from '../test/server.ts';
import { type Case, cases } from './cases.ts';
import { journal } from './journal.ts';
import { type Call, check } from './match.ts';

if (!process.env.OPENAI_API_KEY) {
  console.error('OPENAI_API_KEY is missing: put it into the .env file of the repository or of this folder.');
  process.exit(1);
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { runs: { type: 'string', default: '1' }, verbose: { type: 'boolean', default: false } },
});
const runs = Number(values.runs);
const selected = cases.filter((testCase) => testCase.name.includes(positionals.join(' ')));
const CONCURRENCY = 4;
// A model can lose itself in a tool call that never ends. A run fails when it takes longer than this
// or when the arguments of one step grow beyond MAX_ARGUMENT_CHARS.
const TIMEOUT_SECONDS = 60;
const MAX_ARGUMENT_CHARS = 5000;
// Thursday 2026-12-03 10:00 local time, so that "today" and "last week" mean the same in every run.
const now = () => new Date(2026, 11, 3, 10, 0);

interface Outcome {
  calls: Call[];
  answer: string;
  /** Why the case failed; undefined if it passed. */
  problem?: string;
}

/** One run of one case against its own server with a fresh database. */
async function runCase(testCase: Case, id: number): Promise<Outcome> {
  const server = await startServer();
  const mcp = new MCPClient({ id: `eval-${id}`, servers: { practice: { url: server.url, fetch: server.fetch } } });
  const calls: Call[] = [];
  const abort = new AbortController();
  let stopped: string | undefined;
  const stop = (reason: string) => {
    stopped ??= reason;
    abort.abort();
  };
  const timer = setTimeout(() => stop(`no answer after ${TIMEOUT_SECONDS} seconds`), TIMEOUT_SECONDS * 1000);
  let argumentText = '';
  try {
    if (testCase.seed) {
      const client = await connect(server);
      const seeded = await callTool(client, 'change_practice_sessions', { operations: journal });
      await client.close();
      if (seeded.isError) throw new Error(`Seeding failed: ${seeded.text}`);
    }
    const { tools, errors } = await mcp.listToolsWithErrors();
    if (Object.keys(errors).length > 0) throw new Error(Object.values(errors).join('\n'));

    const output = await createAgent(tools, now).stream(testCase.prompt, { maxSteps: 10, abortSignal: abort.signal });
    const byId = new Map<string, Call>();
    for await (const chunk of output.fullStream) {
      if (chunk.type === 'tool-call-delta') {
        argumentText += chunk.payload.argsTextDelta;
        if (argumentText.length > MAX_ARGUMENT_CHARS) {
          const tool = chunk.payload.toolName?.replace(/^practice_/, '');
          stop(`runaway tool call: ${tool} ${argumentText.slice(0, 120).trimEnd()} ... and no end`);
        }
      } else if (chunk.type === 'tool-call') {
        argumentText = '';
        const call = { tool: chunk.payload.toolName.replace(/^practice_/, ''), args: chunk.payload.args };
        calls.push(call);
        byId.set(chunk.payload.toolCallId, call);
      } else if (chunk.type === 'tool-result') {
        const call = byId.get(chunk.payload.toolCallId);
        if (call) call.result = modelText(chunk.payload.result);
      } else if (chunk.type === 'tool-error') {
        const call = byId.get(chunk.payload.toolCallId);
        const { error } = chunk.payload;
        if (call) call.result = `ERROR: ${error instanceof Error ? error.message : String(error)}`;
      }
    }
    if (stopped) return { calls, answer: '', problem: stopped };
    const answer = await output.text;
    return { calls, answer, problem: check(testCase, calls) };
  } catch (error) {
    if (stopped) return { calls, answer: '', problem: stopped };
    return { calls, answer: '', problem: `exception: ${error instanceof Error ? error.message : String(error)}` };
  } finally {
    clearTimeout(timer);
    await mcp.disconnect();
    await server.close();
  }
}

/** The text the model gets from the MCP server, or the raw result if there is none. */
function modelText(result: unknown): string {
  const content = getMcpCallToolContent(result) as { type: string; text?: string }[] | undefined;
  return content?.map((part) => part.text ?? '').join('\n') ?? JSON.stringify(result);
}

// Every case runs `runs` times, CONCURRENCY at a time.
const jobs = selected.flatMap((testCase) => Array.from({ length: runs }, () => testCase));
const outcomes = new Map<Case, Outcome[]>(selected.map((testCase) => [testCase, []]));
const queue = jobs.entries();
await Promise.all(
  Array.from({ length: CONCURRENCY }, async () => {
    for (const [id, testCase] of queue) outcomes.get(testCase)?.push(await runCase(testCase, id));
  }),
);

const indent = (text: string) => text.replaceAll('\n', '\n      ');
function printCalls(outcome: Outcome): void {
  for (const call of outcome.calls) {
    console.log(`    -> ${call.tool} ${JSON.stringify(call.args)}`);
    if (values.verbose && call.result !== undefined) console.log(`    <- ${indent(call.result)}`);
  }
  if (outcome.calls.length === 0) console.log('    (no tool calls)');
  if (values.verbose) console.log(`    answer: ${indent(outcome.answer)}`);
}

let passedCases = 0;
for (const [testCase, results] of outcomes) {
  const passed = results.filter((outcome) => outcome.problem === undefined).length;
  if (passed === runs) passedCases++;
  const rate = runs > 1 ? ` ${passed}/${runs}` : '';
  console.log(`${passed === runs ? 'PASS' : 'FAIL'}${rate}  rung ${testCase.rung}  ${testCase.name}`);
  for (const outcome of results) {
    if (outcome.problem !== undefined) {
      console.log(`  ${outcome.problem}`);
      console.log(`    expected: ${JSON.stringify(testCase.expect)}`);
      if (testCase.forbid) console.log(`    forbidden: ${JSON.stringify(testCase.forbid)}`);
      printCalls(outcome);
    } else if (values.verbose) {
      printCalls(outcome);
    }
  }
}
console.log(`\n${passedCases} of ${selected.length} cases passed${runs > 1 ? ` in all ${runs} runs` : ''}.`);
process.exitCode = passedCases === selected.length ? 0 : 1;
