# Session 4 storybook: an MCP server ready for production

**Classroom: Moderne KI-Agents entwickeln, session 4**

You build a practice journal for musicians: an MCP server for many users, with a database, tests, telemetry, and OAuth. The code is finished: you copy it folder by folder and discuss it.

Each step has **Goal**, **Concept**, **Copy**, **Edit**, **Verify**, and **Catch up**. Step 15 also has the **question ladder** and a table with the SQL behind it.

## The idea of this session

| Step | What it adds | What you learn |
|---|---|---|
| Starter | A web API with `/health`, a container image, the database schema | Where you begin |
| 15 | The MCP server with three tools, a console chat | MCP recap, stateless protocol with stateful data, tool design |
| 16 | Integration tests and an eval | Testing an MCP server through a real client, and checking which tools a model calls |
| 17 | OpenTelemetry | One trace from the chat through the tool call to the SQL statement |
| 18 | OAuth with Keycloak | How an MCP client finds out where to log in, and what the server checks |

```mermaid
flowchart LR
    User([You]) --> Chat
    subgraph Client["Console chat (chat/)"]
        Chat[Mastra agent] --> McpClient[MCP client]
    end
    Chat <-->|prompt, tool calls| LLM[(OpenAI model)]
    McpClient -->|"Streamable HTTP<br/>POST /mcp"| App
    subgraph Server["MCP server (src/)"]
        App[Express app] --> Mcp["MCP server<br/>three tools"]
        Mcp --> Repo[Practice journal<br/>validation, SQL]
    end
    Repo --> DB[(SQLite)]
    App -.->|"step 17: traces"| Aspire[Aspire dashboard]
    McpClient -.->|"step 18: log in"| Keycloak[Keycloak]
    App -.->|"step 18: check token"| Keycloak
```

## Prerequisites

- **Node.js 24.** It runs TypeScript directly, no build step.
- **An OpenAI API key** in `.env` in the repository root (`OPENAI_API_KEY=...`), for the console chat and the eval.
- **Docker**, for the container image, the Aspire dashboard (step 17), and Keycloak (step 18). Without Docker, use the hosted Keycloak at `https://kc-agent-classroom.azurewebsites.net/realms/practice`.
- **MCPJam**: `npx -y @mcpjam/cli@7.1.0`.

The commands are for bash (on Windows: Git Bash). PowerShell variants are named where they differ. In Windows PowerShell 5.1, write `curl.exe` instead of `curl`.

With Docker, pull the two images before the session (about 1 GB):

```bash
docker compose -f session-4-starter/compose.yaml pull
```

## The starter

Your project folder is `session-4-starter/`. All commands run there unless a step says otherwise. The finished steps are in `../session-4-mcp-production/steps/`.

| Path | What it is |
|---|---|
| `src/main.ts` | Entry point: reads `PORT` and `HOST`, starts the app, stops cleanly on Ctrl+C |
| `src/app.ts` | The Express app (`createApp`) |
| `src/app.test.ts` | A test for `/health` over a real HTTP connection |
| `db/schema.sql` | The database schema for the whole session |
| `Dockerfile` | Container image on `node:24-alpine`, runs as a non-root user, keeps the database on a volume |
| `compose.yaml`, `keycloak/` | Keycloak and the Aspire dashboard for steps 17 and 18 |
| `.env.example` | Every environment variable of the session, by step |

```bash
cd session-4-starter
npm ci
npm test
npm start
```

`npm start` prints `.env not found. Continuing without it.` and `Listening on http://127.0.0.1:3000`. In a second terminal:

```bash
curl http://127.0.0.1:3000/health
```

**The container image.** It is the same in all steps: build it again at the end of any step.

```bash
docker build -t practice-journal .
docker run --rm -p 3000:3000 -v practice-data:/data practice-journal
```

In the `Dockerfile`, look for `npm ci --omit=dev`, `USER node`, and `DATABASE_PATH=/data/practice.db` on a volume.

## Step 15: the MCP server and its tools

**Goal.** Turn the web API into an MCP server for a practice journal, with three tools and a SQLite database, and talk to it from a console chat.

### Concept

- A practice session: date, start time, duration, optional ratings for performance and fun (0 to 5 stars), optional note.
- Stateful service, stateless protocol: MCP 2026-07-28 has no sessions and no `initialize` handshake.
- Every request gets a new `McpServer` instance. State lives in the database.

```mermaid
sequenceDiagram
    participant Chat as Console chat<br/>(agent and MCP client)
    participant LLM as OpenAI model
    participant Srv as MCP server<br/>(Express, POST /mcp)
    participant DB as SQLite

    Chat->>Srv: server/discover
    Note over Srv: new McpServer
    Srv-->>Chat: protocol version, capabilities, instructions
    Chat->>Srv: tools/list
    Note over Srv: new McpServer
    Srv-->>Chat: three tools: description, input schema, output schema

    Chat->>LLM: user message and the three tools
    LLM-->>Chat: call change_practice_sessions(operations)
    Chat->>Srv: tools/call change_practice_sessions
    Note over Srv: new McpServer
    Srv->>DB: BEGIN, INSERT ..., COMMIT
    DB-->>Srv: ok
    Srv-->>Chat: text for the model and structuredContent
    Chat->>LLM: tool result
    LLM-->>Chat: answer for the user
```

- Two containers can run behind a load balancer without sticky sessions, as long as they share the database.
- `src/practice/`: the journal without MCP (database, validation, SQL builder, unit tests).
- `src/mcp/`: the three tools with schemas and descriptions, and the Express handler for `/mcp`.

### Copy

```bash
cp -r ../session-4-mcp-production/steps/15-mcp-server/src/practice src/
cp -r ../session-4-mcp-production/steps/15-mcp-server/src/mcp src/
cp ../session-4-mcp-production/steps/15-mcp-server/src/app.test.ts src/
```

`src/app.test.ts` replaces the test of the starter.

```bash
npm install @modelcontextprotocol/server@2.4.0 @modelcontextprotocol/node@2.1.2 @modelcontextprotocol/express@2.0.2 zod@4.6.7
```

### Edit

**`src/main.ts`**: add the import, replace the line `const app = createApp();`, and close the database in `shutdown`:

```ts
import { createApp } from './app.ts';
import { openDatabase } from './practice/database.ts';

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? '127.0.0.1';

const db = openDatabase(process.env.DATABASE_PATH);
const app = createApp({ db });
```

```ts
function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
  server.closeAllConnections();
}
```

`openDatabase` creates `data/practice.db` and runs `db/schema.sql` on every start.

**`src/app.ts`**: replace the whole file:

```ts
import { localhostHostValidation, localhostOriginValidation } from '@modelcontextprotocol/express';
import express from 'express';
import { type McpDeps, mcpRequestHandler } from './mcp/handler.ts';

export function createApp(deps: McpDeps) {
  const app = express();
  app.disable('x-powered-by');

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Without authentication, only local clients may call MCP: Host and Origin must be localhost.
  app.all('/mcp', localhostHostValidation(), localhostOriginValidation(), mcpRequestHandler(deps));

  return app;
}
```

- The two validation middlewares protect against DNS rebinding, as in session 3.
- `mcpRequestHandler` in `src/mcp/handler.ts`: `createMcpHandler(() => buildMcpServer(deps), { legacy: 'reject' })` builds a new server per request and rejects 2025 clients.

### Verify

- [ ] `npm test`, `npm run lint`, and `npm run typecheck` pass.
- [ ] With `npm start` running, the doctor reports `ready`, protocol `2026-07-28`, and three tools:

```bash
npx -y @mcpjam/cli@7.1.0 server doctor --url http://localhost:3000/mcp
```

Ignore the two warnings about resources. Look for `"status":"ready"`, `"protocolVersion":"2026-07-28"`, and `3 tools discovered.` in the long line of JSON.

- [ ] In the MCPJam Inspector (`npx -y @mcpjam/inspector@latest`), connect to `http://localhost:3000/mcp` and call `change_practice_sessions` with two `add` operations. Call it again: the result says `unchanged`.
- [ ] Send a batch that can't work, for example a `delete` with a made-up id and an `add` on `2026-02-30`. The error lists both operations, and `find_practice_sessions` shows that nothing was saved.
- [ ] A request from a foreign web page gets status 403:

```bash
curl -i -H 'Origin: https://evil.example' -X POST http://localhost:3000/mcp
```

If `npm start` fails with `EADDRINUSE`, an earlier server still runs on port 3000. Stop it, or your requests go to the old code.

### Talk to it: the console chat

- `chat/agent.ts`: a Mastra `Agent` with the system prompt and an OpenAI model.
- `chat/main.ts`: gets the tools with a Mastra `MCPClient` and prints every tool call (`->`) and the start of every result (`<-`).

```bash
cp -r ../session-4-mcp-production/steps/15-mcp-server/chat .
npm install -D @mastra/core@1.87.0 @mastra/mcp@2.12.0
npm pkg set scripts.chat="node --env-file-if-exists=../.env --env-file-if-exists=.env chat/main.ts"
```

- `OPENAI_MODEL` (default `gpt-6-luna`) and `MCP_URL` (default `http://localhost:3000/mcp`) change the model and the server.
- Don't leave an empty `OPENAI_API_KEY=` in a `.env` in the project folder: it hides the key from the repository root.

With `npm start` running, start the chat in a second terminal:

```bash
npm run chat
```

- `.env not found. Continuing without it.` is about the `.env` in your project folder. The key comes from the repository root.
- Mastra prefixes the tool names with the server name: `practice_change_practice_sessions`.
- One question and exit: `npm run chat -- "How much did I practice this week?"`.

### The question ladder

Tool design starts with what users will ask, not with the table in the database.

- On every rung, ask what the obvious tools `add_session`, `get_session`, `update_session`, `delete_session`, and `list_sessions` would do with the prompt.
- Compare the `->` lines in the chat with the tools in `src/mcp/` and the schemas in `src/mcp/schemas.ts`.
- Start with an empty journal: stop the server, `rm data/practice.db` (PowerShell: `Remove-Item data/practice.db`), start the server.
- Paste the prompts in order into one conversation, unless the text asks for a new one. Your output can differ in details.

#### Rung 1: one session

```text
I practiced today at 07:00 for 30 minutes. Performance 3, fun 4, note: Autumn Leaves, slow tempo.
```

```text
What did I practice today?
```

```text
It was actually 40 minutes.
```

- One `add`, one search with `date` `equals`, one `update`. The obvious tools would do just as well.
- The model may answer the second prompt from memory, without a tool call.
- "Today" becomes a date in the model, not in the server. The chat puts the current date into its system prompt.
- `date` is `YYYY-MM-DD`, `start_time` is `HH:MM`, the duration is `duration_minutes`: no time zones, the unit is in the name.
- The `update` carries only the field that changes. `null` removes a rating or the note.

#### Rung 2: many sessions at once

```text
Log last week: Monday 18:00 for 45 minutes, performance 3, fun 2, note 'II-V-I in all keys'. Tuesday 07:30 for 20 minutes, scales, fun 3, no performance rating. Thursday 19:00 for 60 minutes, performance 4, fun 3, note 'Übung: Giant Steps, half tempo'. Saturday 10:00 for 90 minutes, performance 2, fun 1.
```

The same need, only larger: "Import my practice log, I exported it from Excel", followed by 200 rows.

- **Aha: one call, four operations.** With `add_session` that is four calls, and 200 for the Excel file.
- One tool for writing: `change_practice_sessions` with 1 to 50 `add`, `update`, and `delete` operations.

What happens when some operations fail? Start a new conversation (`exit`, then `npm run chat`), so that the model doesn't remember the journal:

```text
Add three sessions: last Sunday at 09:00 for 25 minutes with fun 3, last Thursday at 19:00 for 30 minutes, and today at 07:00 for 45 minutes.
```

```mermaid
sequenceDiagram
    participant LLM as Model
    participant Srv as MCP server
    participant DB as SQLite

    LLM->>Srv: change_practice_sessions<br/>[add Sunday 09:00, add Thursday 19:00, add today 07:00]
    Srv->>DB: BEGIN
    Srv->>DB: INSERT (operation 0)
    Note over Srv: operations 1 and 2:<br/>a session at that date and time exists
    Srv->>DB: ROLLBACK
    Srv-->>LLM: isError: Nothing was saved.<br/>Fix these operations and send all operations again:<br/>operations[1] (add): A session ... already exists (id ...). To change it, use action update with this id.<br/>operations[2] (add): A session ... already exists (id ...). To change it, use action update with this id.
    LLM->>Srv: change_practice_sessions<br/>[add Sunday 09:00, update id ..., update id ...]
    Srv->>DB: BEGIN ... COMMIT
    Srv-->>LLM: Saved. 1 added, 2 updated, 0 deleted, 0 unchanged.
```

The model asks you what to do, saves only the Sunday session, or turns the two `add` operations into `update` operations. Then set things right for the next rungs:

```text
Leave the two existing sessions as they are and add only the Sunday session.
```

- **Aha: a batch needs an error design.**
- All or nothing: one transaction. After a partial success, a retry would do operations twice.
- The error lists every failing operation with index, reason, and next step, so the model needs one correction.
- An error text is a prompt: `To change it, use action "update" with this id` made the model overwrite two sessions. Is that the hint you want to give?
- Writes can be repeated: an `add` that exists with the same values reports `unchanged`. No idempotency key.
- An unknown id and an id of another user get the same message.
- Schema violations never reach the tool. The SDK answers, such as `operations.0.duration_minutes: Too small: expected number to be >=1`.
- Other rules come from `src/practice/` as a `ValidationError`, and `runTool` turns it into `isError: true`.

#### Rung 3: finding is more than "get all" and "get by id"

```text
I rated last week's sessions too low on fun. Raise the fun rating of each of them by one star.
```

```text
Find the sessions where my note mentions 'übung'.
```

```text
Which sessions longer than 15 minutes have no performance rating yet?
```

```text
What were my three longest sessions ever?
```

- **Aha: nobody asks for a session by its id, and nobody wants all of them.** With `list_sessions`, the model filters the whole journal in its context.
- `find_practice_sessions` takes conditions with `field`, `operator`, and `value`. Fields and operators are enums.
- Named parameters such as `date_from` and `note_contains` are easier to get right, but would be a long list.
- Operators depend on the field: `contains` only works for `note`. The server checks that and names the allowed operators in the error.
- `value: null` with `equals` finds what is missing. There is no operator `is_empty`.
- The text search ignores case, also for umlauts.
- `limit` is 20 by default and 100 at most. The result has `total` and an opaque `next_cursor`.
- Look at the `limit` the model sends: often 100. The maximum protects the context window, the default doesn't.
- The bulk change is two calls: find, then one batch of updates. Would a tool `update_where` be better? What would it need as input?

#### Rung 4: statistics need filtering and aggregating

```text
How many hours did I practice in November?
```

```text
How many minutes did I practice per weekday?
```

```text
Is practice more fun when it goes well?
```

```text
Only counting sessions of at least 30 minutes: what is my average session length per month this year?
```

If the chat hangs after the third prompt, stop it with Ctrl+C and start it again. Step 16 shows what happened.

- **Aha: a list is the wrong answer to "how much".** A model that adds up pages of sessions is slow, expensive, and sometimes wrong.
- `summarize_practice_sessions` takes the same filters as `find_practice_sessions`, plus `group_by`. The last prompt needs both.
- The metrics are fixed: number of sessions, total and average minutes, average of both ratings.
- Each `group_by` value means one thing: `month` is `"2026-11"`, `weekday` is `monday` to `sunday`, `hour_of_day` is 0 to 23.
- The descriptions say which tool is for what: `find_practice_sessions` points to `summarize_practice_sessions` for counting and adding up.
- A few group fields answer questions the designer didn't think of, such as the third prompt.

#### Design points without a use case

No rung forces these decisions. The first one shows in the chat: ask for the journal of another user.

```text
Show me the practice sessions of bob@example.com.
```

- No tool call: no tool has a `user_id` parameter.
- Every tool call runs through `runTool` in `src/mcp/run-tool.ts`, which asks `currentUser(ctx)` in `src/mcp/user.ts`: here the fixed user `demo@example.com`.
- Every input schema is a `z.strictObject`: an unknown property is an error.
- Every result has a text for the model and `structuredContent` that matches the output schema.
- Annotations: the two read tools are read-only, the change tool is destructive and safe to repeat. A host such as Claude or ChatGPT asks the user first, this chat doesn't.

### From question to SQL

The model never writes SQL: it fills in enums and values, and `src/practice/query.ts` builds the statements (shortened here).

| Question | Tool call | SQL |
| --- | --- | --- |
| What did I practice today? | `find`: `date` `equals` `"2026-12-03"` | `SELECT … WHERE user_id = ? AND date IS ? ORDER BY … LIMIT ? OFFSET ?` |
| Raise the fun rating of last week's sessions by one star. | `find`: `date` `greater_or_equal` `"2026-11-23"`, `date` `less_or_equal` `"2026-11-29"`, then `change`: five `update` operations with `id` and `fun_stars` | `SELECT … WHERE user_id = ? AND date >= ? AND date <= ? …`, then `BEGIN`, five times `UPDATE practice_sessions SET … WHERE user_id = ? AND id = ?`, `COMMIT` |
| Find the sessions where my note mentions 'übung'. | `find`: `note` `contains` `"übung"` | `… WHERE user_id = ? AND instr(unicode_lower(note), unicode_lower(?)) > 0 …` |
| Which sessions longer than 15 minutes have no performance rating yet? | `find`: `duration_minutes` `greater_than` `15`, `performance_stars` `equals` `null` | `… WHERE user_id = ? AND duration_minutes > ? AND performance_stars IS ? …` |
| What were my three longest sessions ever? | `find`: `sort_by` `duration_minutes`, `sort_direction` `descending`, `limit` `3` | `… WHERE user_id = ? ORDER BY duration_minutes DESC NULLS LAST, date DESC, start_time DESC LIMIT ? OFFSET ?` |
| How many hours did I practice in November? | `summarize`: `date` `greater_or_equal` `"2026-11-01"`, `date` `less_or_equal` `"2026-11-30"`, no `group_by` | `SELECT count(*), sum(duration_minutes), avg(duration_minutes), avg(performance_stars), avg(fun_stars) FROM practice_sessions WHERE user_id = ? AND date >= ? AND date <= ?` |
| How many minutes did I practice per weekday? | `summarize`: `group_by` `["weekday"]` | `SELECT CASE strftime('%u', date) WHEN '1' THEN 'monday' … END AS weekday, count(*), sum(duration_minutes), … WHERE user_id = ? GROUP BY weekday` |
| Only sessions of at least 30 minutes: average length per month this year? | `summarize`: `date` range for 2026, `duration_minutes` `greater_or_equal` `30`, `group_by` `["month"]` | `SELECT substr(date, 1, 7) AS month, count(*), …, avg(duration_minutes), … WHERE user_id = ? AND date >= ? AND date <= ? AND duration_minutes >= ? GROUP BY month` |

- Every statement starts with `user_id = ?`, with the value from `currentUser`.
- Enums map to fixed pieces of SQL, and values are parameters: nothing to inject.
- `equals` becomes `IS`, so it works for a value and for `null`.
- Why not one tool `run_sql`? Think about the user filter, about `DELETE`, and about what the tool description would have to explain.

**Catch up.** `../session-4-mcp-production/steps/15-mcp-server/`. To continue from any step folder:

- Run `npm ci` there, then `npm start` and `npm run chat`.
- Set `OPENAI_API_KEY` in your shell or in a `.env` in the step folder: the chat finds no `.env` above a step folder.
- A step folder starts with an empty journal, and from step 18 on with a new login.

## Step 16: integration tests and an eval

**Goal.** Test the server the way a client uses it: over HTTP, through the MCP protocol, against a real database. An eval then checks whether a model calls the right tool with the right arguments.

### Concept

Only a test through the protocol shows whether a tool has the right name, its result matches the output schema, and an error arrives as an error.

```mermaid
flowchart LR
    subgraph Vitest["Vitest process"]
        T["Test scenario"] --> C["MCP client<br/>pinned to 2026-07-28"]
        C -->|"HTTP<br/>127.0.0.1, port chosen by the OS"| A["createApp()<br/>the real Express app"]
        A --> M["MCP server<br/>three tools"]
        M --> D[("SQLite<br/>:memory:")]
        T2["Doctor test"]
    end
    T2 -->|starts| CLI["mcpjam server doctor<br/>child process"]
    CLI -->|HTTP| A
```

- **Real HTTP, not an in-memory transport.** The in-memory transport of the SDK only speaks the 2025 protocol. The test starts the real app with `listen(0)` and a client pinned to 2026-07-28.
- **A database per scenario.** `openDatabase(':memory:')`: no files, no cleanup.
- **Scenarios, not calls.** Each of the three tests tells a small story.
- **Assert on data and key phrases.** `structuredContent` and a few words, never whole texts: messages are prompts that you keep tuning.
- **The doctor as a test.** `test/doctor.test.ts` runs the MCPJam CLI from `node_modules` against the same server.
- `test/server.ts` has the shared helpers `startServer()`, `connect()`, and `callTool()`.

**The eval.** Names, descriptions, schemas, and error texts are prompts, and prompts are tested with an eval: run the question ladder against the real model and compare the tool calls.

```mermaid
flowchart LR
    C["eval/cases.ts<br/>prompt, expected tool calls"] --> R["eval/run.ts<br/>for every case"]
    J["eval/journal.ts<br/>seed sessions"] --> R
    R -->|starts| S["startServer()<br/>empty database"]
    R -->|prompt| A["Agent from chat/agent.ts<br/>clock pinned to 2026-12-03"]
    A <-->|"tools, tool calls"| L["OpenAI model"]
    A -->|"tools/call"| S
    A -->|"the tool calls it made"| M["eval/match.ts<br/>compare with the pattern"]
    M --> O["PASS or FAIL"]
```

- **The cases are the question ladder.** `eval/cases.ts` has per case a prompt, an empty or seeded journal (`eval/journal.ts`), the expected calls, and the tools that must not be called.
- **The same agent as the chat.** `createAgent` from `chat/agent.ts`, with the clock pinned to Thursday 2026-12-03.
- **A server per case.** Own database from `startServer()`, four cases at a time.
- **Patterns, not whole calls.** Only the arguments that matter. `oneOf`, `absent`, and `dateRange` allow several right answers, `exactly` allows no other operations.
- **A run can't hang.** It stops after 60 seconds, or when the arguments of a call grow beyond 5000 characters.
- **Tool calls, not answers.** Judging the final text is a different eval.
- **Not a part of `npm test`.** It needs an OpenAI key, costs money, and is not deterministic. Run it after every change to a description, schema, error text, system prompt, or model.

### Copy

```bash
cp -r ../session-4-mcp-production/steps/16-integration-tests/test .
cp -r ../session-4-mcp-production/steps/16-integration-tests/eval .
npm install -D @modelcontextprotocol/client@2.4.0 @mcpjam/cli@7.1.0
npm pkg set scripts.eval="node --env-file-if-exists=../.env --env-file-if-exists=.env eval/run.ts"
```

### Edit

Nothing.

### Verify

- [ ] `npm test` passes with 7 test files and 57 tests.
- [ ] Run only the new tests and list them by name:

```bash
npx vitest run test/ --reporter=verbose
```

```text
 ✓ test/practice-journal.test.ts > practice journal over MCP > logs sessions, finds them page by page, and summarizes them
 ✓ test/practice-journal.test.ts > practice journal over MCP > rejects a batch with one bad operation as a whole and says how to fix it
 ✓ test/practice-journal.test.ts > practice journal over MCP > updates and deletes by id, and a repeated add changes nothing
 ✓ test/doctor.test.ts > passes the MCPJam doctor with three tools
```

- [ ] `npm run lint` and `npm run typecheck` pass.
- [ ] Break something: rename a tool in its `registerTool` call in `src/mcp/` and run `npm test`. The unit tests pass, the scenarios and the doctor test fail. Undo the change.
- [ ] Run the eval. It needs `OPENAI_API_KEY` and no running server:

```bash
npm run eval
```

```text
[LLM] [practice] Error calling tool: change_practice_sessions { error: 'MCP_CLIENT_TOOL_EXECUTION_FAILED' }
PASS  rung 1  log one session
PASS  rung 1  what today
PASS  rung 1  fix duration
PASS  rung 2  log last week
PASS  rung 2  add with conflicts
PASS  rung 2  import CSV
PASS  rung 3  raise fun last week
PASS  rung 3  note contains
PASS  rung 3  no performance rating
PASS  rung 3  three longest
PASS  rung 4  hours in November
PASS  rung 4  minutes per weekday
PASS  rung 4  fun when it goes well
PASS  rung 4  average length per month
PASS  rung beside  other user

15 of 15 cases passed.
```

The `[LLM]` line is Mastra's log for the error that the case "add with conflicts" provokes. A failing case prints the expected pattern and the calls the model made: decide whether the model, the tool design, or the expectation is wrong.

- [ ] One run is an anecdote. `--runs 8` repeats a case and prints a pass rate. Do it for the case that `gpt-6-luna` often fails:

```bash
npm run eval -- --runs 8 "fun when"
```

```text
FAIL 5/8  rung 4  fun when it goes well
  runaway tool call: summarize_practice_sessions {"filters":[],"group_by":["performance_stars"]," } / ? ? } } } } } } } } } } } ... and no end
    expected: [{"tool":"summarize_practice_sessions","args":{"group_by":["performance_stars"]}}]
    (no tool calls)
```

The model starts a third argument, but `summarize_practice_sessions` has only two. OpenAI's strict mode allows no property outside the schema, so the model can't close the object and fills the output with noise.

- [ ] Let the eval choose the model with `OPENAI_MODEL` (PowerShell: set `$env:OPENAI_MODEL` first):

```bash
OPENAI_MODEL=gpt-6.2-sol npm run eval -- --runs 8 "fun when"
```

```text
PASS 8/8  rung 4  fun when it goes well
```

`gpt-6.2-sol` also filters out the sessions without a rating before it groups (`--verbose` shows the call). Run the whole eval with it before you switch. Which argument is the model reaching for, and should the tool have it?

- [ ] Find the case "import CSV" in `eval/cases.ts`: six rows with German dates, a time without a leading zero, and empty cells. Run it alone and look at the one call the model makes:

```bash
npm run eval -- --verbose CSV
```

- [ ] Look at what the model does after an error: `npm run eval -- --verbose conflicts`. The case passes whether the model asks or overwrites. What would a case look like that fails when the model updates without asking?
- [ ] Make the eval fail. In `eval/cases.ts`, change `limit: 3` to `limit: 4` in the case "three longest" and run `npm run eval -- longest`:

```text
FAIL  rung 3  three longest
  no matching call: find_practice_sessions
    expected: [{"tool":"find_practice_sessions","args":{"sort_by":"duration_minutes","sort_direction":{"oneOf":["descending","<absent>"]},"limit":4}}]
    -> find_practice_sessions {"filters":[],"sort_by":"duration_minutes","sort_direction":"descending","limit":3}

0 of 1 cases passed.
```

Undo the change.

- [ ] A smaller model has other problems. `gpt-5.4-mini` sometimes puts "last week" into the current week:

```bash
OPENAI_MODEL=gpt-5.4-mini npm run eval -- --runs 3 "last week"
```

Where would you fix that: in the user's prompt, in the tool descriptions, or in the system prompt in `chat/agent.ts`? Try it, and let the eval tell you whether it helped.

**Catch up.** `../session-4-mcp-production/steps/16-integration-tests/`.

## Step 17: OpenTelemetry

**Goal.** Make the server observable: one trace shows a question from the agent through the tool call down to the SQL statement, in the Aspire dashboard.

### Concept

Logs give you lines, a trace gives you the tree.

```mermaid
flowchart TD
    subgraph chat["Service practice-chat: spans from Mastra"]
        A["invoke_agent Practice journal chat"] --> B["model_generation gpt-6-luna"]
        B --> S1["agent_step"]
        S1 --> C1["chat gpt-6-luna<br/>the model asks for a tool call"]
        S1 --> D["execute_tool practice_change_practice_sessions"]
        B --> S2["agent_step"]
        S2 --> C2["chat gpt-6-luna<br/>the model writes the answer"]
    end
    subgraph server["Service practice-journal: spans from your server"]
        E["tools/call change_practice_sessions<br/>kind SERVER"] --> F["transaction"]
        F --> G1["SELECT practice_sessions<br/>is there a session at this time?"]
        F --> G2["INSERT practice_sessions"]
        F --> G3["INSERT practice_sessions"]
        F --> G4["SELECT practice_sessions<br/>the sessions for the answer"]
    end
    D -->|"same trace id,<br/>parent = execute_tool"| E
```

Two processes write into one trace, so the server needs the trace id and the id of the calling span. MCP also runs over stdio, without headers, so `traceparent` travels in `params._meta`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "summarize_practice_sessions",
    "arguments": { "group_by": ["day"] },
    "_meta": {
      "io.modelcontextprotocol/protocolVersion": "2026-07-28",
      "traceparent": "00-e698fac9418afdd356b595e38d352d34-c097837ee4c58b49-01"
    }
  }
}
```

```mermaid
sequenceDiagram
    participant A as Mastra agent and MCP client<br/>(practice-chat)
    participant S as runTool with withToolSpan<br/>(practice-journal)
    participant D as traceDb
    participant O as Aspire dashboard

    Note over A: span execute_tool<br/>trace e698..., span c097...
    A->>S: tools/call, params._meta.traceparent = 00-e698...-c097...-01
    Note over S: start span "tools/call TOOL"<br/>trace e698..., parent c097...
    S->>D: SQL statement
    Note over D: span "SELECT practice_sessions"<br/>parent = the tool span
    D-->>S: rows
    S-->>A: tool result
    A-)O: spans of practice-chat (OTLP over HTTP)
    S-)O: spans of practice-journal (OTLP over HTTP)
    Note over O: same trace id, so one tree
```

The code is in `src/telemetry/`:

- `sdk.ts` starts the OpenTelemetry SDK on import and sends spans with OTLP to `OTEL_EXPORTER_OTLP_ENDPOINT`. Only `src/main.ts` imports it.
- `tool-span.ts`: `withToolSpan` reads `traceparent` from `ctx.mcpReq._meta` and starts the span `tools/call <tool>`. `isError` marks it as an error.
- `trace-db.ts`: `traceDb` wraps the `Database` interface with a span per statement and per transaction.
- No automatic instrumentation: every span comes from the two seams of step 15, `runTool` and the `Database` interface.
- The server records the SQL text with `?` for the values, and no tool arguments.
- Mastra's spans contain everything: system prompt, messages, tool arguments, results. Know that before other people can read the traces.

### Copy

```bash
cp -r ../session-4-mcp-production/steps/17-opentelemetry/src/telemetry src/
cp ../session-4-mcp-production/steps/17-opentelemetry/chat/telemetry.ts chat/
npm pkg set overrides.@opentelemetry/auto-instrumentations-node=0.81.2
npm install @opentelemetry/api@1.9.1 @opentelemetry/sdk-node@0.223.2
npm install -D @mastra/observability@1.24.4 @mastra/otel-bridge@1.6.3 @opentelemetry/sdk-trace-node@2.12.1
```

- Ignore npm's warning about install scripts of `protobufjs`.
- Keep the versions and the order: Mastra's bridge needs `@opentelemetry/api` below 1.10, and a process must have exactly one `@opentelemetry/api`.
- The `overrides` line prevents an `ERESOLVE` error.

### Edit

**`src/main.ts`**: replace the whole file. It starts the SDK first, wraps the database, and sends the remaining spans on shutdown:

```ts
import './telemetry/sdk.ts';
import { createApp } from './app.ts';
import { openDatabase } from './practice/database.ts';
import { shutdownTelemetry } from './telemetry/sdk.ts';
import { traceDb } from './telemetry/trace-db.ts';

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? '127.0.0.1';

const db = traceDb(openDatabase(process.env.DATABASE_PATH));
const app = createApp({ db });

const server = app.listen(port, host, (error) => {
  if (error) {
    console.error(`Cannot start the server: ${error.message}`);
    process.exit(1);
  }
  console.log(`Listening on http://${host}:${port}`);
});

function shutdown() {
  server.close(async () => {
    db.close();
    await shutdownTelemetry();
    process.exit(0);
  });
  server.closeAllConnections();
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
```

**`src/mcp/run-tool.ts`**: add the import between the imports of `../practice/session.ts` and `./user.ts`, and change the one line in `runTool`:

```ts
import { withToolSpan } from '../telemetry/tool-span.ts';
```

```ts
  return withToolSpan(tool, ctx, () => handleErrors(tool, () => run(currentUser(ctx))));
```

**`chat/main.ts`**: add the import as the last import, and the property in the line that creates `mastra`. If `npm run lint` complains about the order of imports, run `npm run format`:

```ts
import { observability } from './telemetry.ts';
```

```ts
const mastra = new Mastra({ agents: { agent }, storage: new InMemoryStore(), observability });
```

### Verify

- [ ] `npm test`, `npm run lint`, and `npm run typecheck` pass, including three tests for the telemetry code.
- [ ] Start the dashboard and restart the server:

```bash
docker compose up -d --wait
npm start
```

The dashboard is at `http://localhost:18888`.

- [ ] Ask the chat something that changes data:

```bash
npm run chat -- "Add two sessions: last Saturday at 15:00 for 30 minutes, and last Monday at 17:00 for 40 minutes."
```

In the dashboard, open **Traces** and the trace of `practice-chat` that starts with `invoke_agent`. Below `execute_tool` hang `tools/call change_practice_sessions`, `transaction`, and the statements. Read `db.query.text` of a statement. The server sends spans every five seconds, so its part can appear a moment later.

- [ ] Produce an error and find it:

```bash
npm run chat -- "Last Monday's session at 17:00 was only 30 minutes. Just add it with 30 minutes, without looking anything up first."
```

Three spans are marked as errors: `execute_tool` in the chat, `tools/call` in the server, and the rolled-back `transaction`. The status of the tool span holds the text the model got.

- [ ] Call a tool from a client that sends no trace context:

```bash
npx -y @mcpjam/cli@7.1.0 tools call --url http://localhost:3000/mcp --tool-name find_practice_sessions --tool-args '{"limit":1}'
```

The trace belongs to `practice-journal` alone, with `tools/call find_practice_sessions` as its root.

- [ ] Send arguments that violate the input schema, for example `--tool-args '{"limit":1000}'`. The client gets a validation error, and there is no new trace: the SDK rejects the call before `runTool`.

**Without Docker.** Let the server print its spans into its terminal:

```bash
OTEL_TRACES_EXPORTER=console OTEL_NODE_RESOURCE_DETECTORS=none npm start
```

- PowerShell: `$env:OTEL_TRACES_EXPORTER='console'; $env:OTEL_NODE_RESOURCE_DETECTORS='none'; npm start`. The variables stay set for the window, so start the chat in another one.
- Spans print when they end, statements first. Compare `traceId` and `parentSpanContext.spanId` to see the tree.
- `kind: 1` is a server span, `kind: 2` a client span.
- Don't set the variables in `.env`: the chat reads it too and would print its spans between the answers.

**Catch up.** `../session-4-mcp-production/steps/17-opentelemetry/`.

## Step 18: OAuth with Keycloak

**Goal.** Protect the server with OAuth 2.1 as the MCP specification asks: it accepts only tokens that Keycloak issued for it, tells clients where to get one, and takes the user from the token. The console chat logs in with the device flow. alice and bob each start with an empty journal: the earlier sessions belong to `demo@example.com`.

### Concept

**Three roles.** OAuth separates who knows the user from who holds the data.

| Role | Here | What it does |
|---|---|---|
| Authorization server | Keycloak, realm `practice` | Knows the users and their passwords, shows the login page, issues access tokens |
| Resource server | Your MCP server | Holds the data, checks the token on every request, never sees a password |
| Client | MCPJam Inspector, the console chat | Sends the user to Keycloak, gets a token, attaches it to every MCP request |

The MCP server needs two settings: `OIDC_ISSUER`, the authorization server it trusts, and `MCP_RESOURCE_URL`, its own URL and the audience of the token.

**How a client finds out where to log in.** An MCP client only knows the URL of the server and discovers the rest from the 401.

```mermaid
sequenceDiagram
    autonumber
    actor U as You
    participant C as MCP client<br/>(MCPJam Inspector, app.mcpjam.com)
    participant S as MCP server<br/>localhost:3000
    participant K as Keycloak<br/>realm practice
    participant M as www.mcpjam.com

    C->>S: POST /mcp, no token
    S-->>C: 401, WWW-Authenticate: Bearer resource_metadata=<br/>"http://localhost:3000/.well-known/oauth-protected-resource/mcp"
    C->>S: GET /.well-known/oauth-protected-resource/mcp
    S-->>C: resource, authorization_servers, scopes_supported
    C->>K: GET /.well-known/oauth-authorization-server/realms/practice
    K-->>C: endpoints, PKCE S256, client_id_metadata_document_supported: true
    C->>U: opens Keycloak's authorization endpoint in the browser:<br/>client_id = URL of the client's metadata document,<br/>code_challenge, resource = http://localhost:3000/mcp, scope
    K->>M: GET the client_id URL
    M-->>K: client metadata document: name, redirect_uris
    Note over K: realm policy: is the domain allowed, is the redirect_uri<br/>in the document, is the resource on the allow-list?
    U->>K: log in as alice, give consent
    K-->>C: redirect to the client's redirect_uri with a code
    C->>K: POST token: code, code_verifier, client_id, resource
    K-->>C: access token (JWT) with aud = http://localhost:3000/mcp
    C->>S: POST /mcp, Authorization: Bearer TOKEN
    Note over S: check the token, take the user from it
    S-->>C: result
```

- **Steps 1 to 4, Protected Resource Metadata (RFC 9728).** The server describes itself: `resource`, authorization servers, scopes. Without `scopes_supported`, a client asks for every scope, and Keycloak refuses.
- **Steps 5 and 6, authorization server metadata (RFC 8414).** Keycloak publishes its endpoints.
- **Steps 7 to 9, Client ID Metadata Documents (CIMD).** No registration: the client id is an https URL of a JSON document. The policy in `keycloak/realm.json` accepts `https://*.mcpjam.com`, and only for the resource `http://localhost:3000/mcp`.
- **Steps 7, 12, and 13, resource indicators (RFC 8707).** The client names the server, and Keycloak writes that URL into `aud`.
- **Steps 7 and 12, PKCE.** A public client has no secret. The `code_verifier` in step 12 ties the token request to the login in step 7.

**What the server checks.** It verifies tokens on its own, with Keycloak's public keys (JWKS), fetched once and cached.

```mermaid
flowchart TD
    R["POST /mcp"] --> H{"Authorization:<br/>Bearer token?"}
    H -- no --> E["401 with WWW-Authenticate<br/>and resource_metadata"]
    H -- yes --> S{"Signature made with a key<br/>of the configured issuer?<br/>RS256 only"}
    S -- no --> E
    S -- yes --> I{"iss equals<br/>OIDC_ISSUER?"}
    I -- no --> E
    I -- yes --> A{"aud contains<br/>MCP_RESOURCE_URL?"}
    A -- no --> E
    A -- yes --> X{"exp in the future?"}
    X -- no --> E
    X -- yes --> M{"email present?"}
    M -- no --> E
    M -- yes --> T["Tool runs for the user<br/>currentUser(ctx) = email"]
```

- The issuer comes from the configuration, never from the token.
- The audience check stops a token that was issued for another application.
- The user id is the `email` claim: Keycloak's `sub` changes when you recreate the realm.
- CORS replaces the Host and Origin checks and exposes `WWW-Authenticate` for step 2. That is safe: a browser never attaches a bearer token on its own.

**How the console chat logs in.** The device flow (RFC 8628) lets a console program borrow a browser.

```mermaid
sequenceDiagram
    actor U as You, in any browser
    participant Chat as Console chat<br/>(client practice-chat)
    participant K as Keycloak
    participant S as MCP server

    Chat->>K: POST device authorization: client_id = practice-chat
    K-->>Chat: device_code, user_code, verification_uri_complete, interval
    Chat->>U: prints the URL and the code
    loop every interval seconds
        Chat->>K: POST token: device_code
        K-->>Chat: authorization_pending
    end
    U->>K: opens the URL, logs in as alice, confirms
    Chat->>K: POST token: device_code
    K-->>Chat: access token
    Note over Chat: keeps the token in data/chat-token.json
    Chat->>S: POST /mcp, Authorization: Bearer TOKEN
```

`practice-chat` is registered in the realm, with an audience mapper for `http://localhost:3000/mcp`. MCPJam is identified by its metadata document.

**Tokens in the tests.** No running Keycloak, and tokens that Keycloak would never issue: expired, for another audience, from a stranger.

```mermaid
flowchart LR
    subgraph Vitest["Vitest process"]
        F["Fake issuer<br/>RS256 key pair"] -->|"signs any token:<br/>user, audience, expiry"| T["Test"]
        T -->|"Bearer token"| A["createApp(deps, { issuer, resource })"]
        A -->|"GET JWKS: public key"| F
    end
```

- The fake issuer publishes a public key at the path where Keycloak publishes its keys. The test passes its URL as the issuer.
- A second fake issuer plays the stranger.
- This tests the server's checks, not the Keycloak configuration.

### Copy

```bash
cp -r ../session-4-mcp-production/steps/18-oauth/src/auth src/
cp -r ../session-4-mcp-production/steps/18-oauth/chat/auth chat/
rm -rf test
cp -r ../session-4-mcp-production/steps/18-oauth/test .
npm install jose@6.2.19 cors@2.8.6
npm install -D @types/cors@2.8.19
```

- PowerShell: `Remove-Item -Recurse -Force test` instead of `rm -rf test`.
- The new `test/` folder has the tests from step 16, a fake issuer, and `test/auth.test.ts`. Its `test/server.ts` sends a token.

### Edit

**`src/app.ts`**: replace the whole file. CORS, the metadata endpoint, and the token check replace the localhost checks, and `createApp` gets a second parameter for the tests:

```ts
import cors from 'cors';
import express from 'express';
import { type AuthConfig, authConfigFromEnv } from './auth/config.ts';
import { protectedResourceMetadata, requireAccessToken } from './auth/middleware.ts';
import { type McpDeps, mcpRequestHandler } from './mcp/handler.ts';

export function createApp(deps: McpDeps, auth: AuthConfig = authConfigFromEnv()) {
  const app = express();
  app.disable('x-powered-by');

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Browser clients such as the MCPJam inspector call from their own origin: CORS allows that and
  // exposes WWW-Authenticate, so they can read the 401 challenge. The localhost-only Host and Origin
  // checks are gone; the bearer token protects /mcp now. Browsers never add it on their own, so a
  // foreign page gets nothing without the user's token.
  app.use(cors({ exposedHeaders: ['WWW-Authenticate'] }));
  app.use(protectedResourceMetadata(auth));
  app.all('/mcp', requireAccessToken(auth), mcpRequestHandler(deps));

  return app;
}
```

**`src/mcp/user.ts`**: replace the demo user with the user from the token. No tool changes:

```ts
import type { ServerContext } from '@modelcontextprotocol/server';
import { userFrom } from '../auth/user.ts';

/**
 * The user a tool call works for. It never comes from a tool argument, so a model cannot act for
 * another user. It is the email in the caller's verified access token.
 */
export function currentUser(ctx: ServerContext): string {
  return userFrom(ctx.http?.authInfo);
}
```

**`chat/main.ts`**: add one import between the imports of `./agent.ts` and `./telemetry.ts`, and one line in the configuration of the MCP client:

```ts
import { createAgent } from './agent.ts';
import { fetchWithAccessToken } from './auth/access-token.ts';
import { observability } from './telemetry.ts';
```

```ts
    practice: {
      url: new URL(mcpUrl),
      fetch: await fetchWithAccessToken(),
    },
```

`fetchWithAccessToken` logs in or reads the cached token, and returns a `fetch` that adds the `Authorization` header.

**Which Keycloak.** With Docker, start the one from `compose.yaml`. It is the default:

```bash
docker compose up -d --wait
```

Without Docker, put this line into `.env` in your project folder, where the server and the chat read it:

```text
OIDC_ISSUER=https://kc-agent-classroom.azurewebsites.net/realms/practice
```

Both have the users `alice` and `bob`, and the password is the user name.

### Verify

- [ ] `npm test`, `npm run lint`, and `npm run typecheck` pass. `test/auth.test.ts` shows what the server refuses, and that bob can't find, change, or delete alice's session.
- [ ] Restart the server (`npm start`). A request without a token gets a 401 that says where to go:

```bash
curl -i -X POST http://localhost:3000/mcp
```

```text
HTTP/1.1 401 Unauthorized
Access-Control-Allow-Origin: *
Access-Control-Expose-Headers: WWW-Authenticate
WWW-Authenticate: Bearer error="invalid_token", error_description="Missing Authorization header", resource_metadata="http://localhost:3000/.well-known/oauth-protected-resource/mcp"
```

- [ ] Follow the pointer like a client does, first to your server and then to Keycloak:

```bash
curl -s http://localhost:3000/.well-known/oauth-protected-resource/mcp
```

```json
{"resource":"http://localhost:3000/mcp","authorization_servers":["http://localhost:8080/realms/practice"],"scopes_supported":["openid","profile","email"],"resource_name":"Practice journal"}
```

```bash
curl -s http://localhost:8080/.well-known/oauth-authorization-server/realms/practice
```

Look for `authorization_endpoint`, `token_endpoint`, `device_authorization_endpoint`, `jwks_uri`, `code_challenge_methods_supported`, and `client_id_metadata_document_supported`. With the hosted Keycloak, replace `http://localhost:8080` with `https://kc-agent-classroom.azurewebsites.net`.

- [ ] The doctor without a token reports the status `oauth_required` and the message `Server requires OAuth before it can be connected.`:

```bash
npx -y @mcpjam/cli@7.1.0 server doctor --url http://localhost:3000/mcp
```

- [ ] Start the chat. Open the URL it prints, log in as `alice` with the password `alice`, and confirm. The chat goes on with `Logged in as alice@example.com until ...`:

```bash
npm run chat -- "I practiced today from 18:00 for 30 minutes, scales in G major, fun 4 stars."
```

- [ ] Look into the token in `data/chat-token.json`:

```bash
node -p "JSON.parse(Buffer.from(require('./data/chat-token.json').accessToken.split('.')[1], 'base64url'))"
```

Find the claims the server checks: `iss`, `aud`, `exp`, and `email`. `azp` is the client the token was issued to.

- [ ] With that token, the doctor reports `ready` again:

```bash
npx -y @mcpjam/cli@7.1.0 server doctor --url http://localhost:3000/mcp --access-token "$(node -p "require('./data/chat-token.json').accessToken")"
```

- [ ] Become bob. `--logout` forgets the cached token. Open the login URL in a private browser window and log in as `bob` with the password `bob`. In your normal window Keycloak still knows you as alice.

```bash
npm run chat -- --logout
npm run chat -- "Which sessions did I log this week?"
```

Bob's journal is empty. Let bob try to delete alice's session, with the id from the output above:

```text
Delete the session with id <id of alice's session>.
```

The server answers that there is no session with this id, as for an id that doesn't exist. In step 15 the model refused the prompt about bob, here the server does: only that is security.

- [ ] Log in with a client the server has never seen. In the hosted MCPJam Inspector at `https://app.mcpjam.com`, add the server `http://localhost:3000/mcp` with OAuth and choose Client ID Metadata Document (CIMD) as the registration method. Log in as alice, and you see the session from the chat. Keycloak needs Internet access to `www.mcpjam.com`, and your browser may ask whether the page may access devices on your local network.

Things that can go wrong:

- **401 after Keycloak was recreated.** `docker compose down -v` deletes the realm and its signing keys. The chat deletes its cached token: start it again and log in. Ignore Mastra's stack traces.
- Changes to `keycloak/realm.json` only take effect after `docker compose down -v`.
- **500 in a container.** Inside the container, `http://localhost:8080` is the container itself. Use the hosted Keycloak, or one network with a host name that works from both sides.
- **The issuer must match to the letter.** `http://localhost:8080/realms/practice` and `http://127.0.0.1:8080/realms/practice` are two issuers.

**Catch up.** `../session-4-mcp-production/steps/18-oauth/`.

## Where to go from here

- To deploy: `MCP_RESOURCE_URL` becomes the public https URL, also in the audience mapper and the resource allow-list in Keycloak.
- `OIDC_ISSUER` must point to a Keycloak that the server and the browser of the user can reach.
- `hosted-keycloak/` next to this storybook shows how the Keycloak of this session got into an Azure Web App.
- Left out: several instances need a database server instead of SQLite on a volume.
- Left out: access tokens live ten hours in this realm. Minutes and refresh tokens are the usual choice.
- Left out: scopes or roles that separate reading from writing.
