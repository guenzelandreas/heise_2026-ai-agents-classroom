# Session 4 storybook: an MCP server ready for production

**Classroom: Moderne KI-Agents entwickeln, session 4**

In sessions 2 and 3 you built an MCP server for an existing app, first over stdio and then over Streamable HTTP, for one user on one machine. In this session you build a server that keeps data for many users: a practice journal for musicians. It gets a database, a tool design you can defend, integration tests, telemetry, and OAuth.

This time you don't prompt a coding agent. The code is finished, and you copy it into your project folder by folder. That leaves the time for what matters in this session: how the pieces work together, why the tools look the way they do, and what happens on the wire. Each step has these parts:

- **Goal**: what the step adds.
- **Concept**: how it works, with a diagram.
- **Copy**: the folders to copy from the finished step.
- **Edit**: the few lines to change by hand in files you already have. They are the places where the new folders plug into the app.
- **Verify**: a checklist of what a working result shows.
- **Catch up**: the folder with the finished state of the step.

Step 15 also has a **Discuss** part on the tool design.

## The idea of this session

| Step | What it adds | What you learn |
|---|---|---|
| Starter | A web API with `/health`, a container image, the database schema | Where you begin |
| 15 | The MCP server with three tools, a console chat | MCP recap, stateless protocol with stateful data, tool design |
| 16 | Integration tests | Testing an MCP server through a real client |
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

- **Node.js 24.** It runs the TypeScript files directly, so there is no build step.
- **An OpenAI API key** in `.env` in the repository root (`OPENAI_API_KEY=...`), as in session 1. Only the console chat needs it.
- **Docker**, for the container image and for the Aspire dashboard in step 17. Step 18 needs Keycloak: either the one from `compose.yaml` on your machine, or the hosted one at `https://kc-agent-classroom.azurewebsites.net/realms/practice` if you have no Docker.
- **MCPJam**, as in sessions 2 and 3. The commands below use `npx -y @mcpjam/cli@7.1.0`.

The commands are written for bash, which on Windows is Git Bash. Most of them also work in PowerShell, and the storybook says where they don't. In Windows PowerShell 5.1, write `curl.exe` instead of `curl`.

If you use Docker, pull the two images before the session, they are about 1 GB together:

```bash
docker compose -f session-4-starter/compose.yaml pull
```

## The starter

Your project folder is `session-4-starter/`. All commands in this storybook run there unless a step says otherwise, and the finished steps are next to it in `../session-4-mcp-production/steps/`.

The starter is an Express app that answers `GET /health`, with everything around it that a service needs:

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

`npm start` prints `.env not found. Continuing without it.` and then `Listening on http://127.0.0.1:3000`. In a second terminal:

```bash
curl http://127.0.0.1:3000/health
```

**The container image.** This is the deployment unit for any cloud: a container that listens on a port, reads its configuration from environment variables, and keeps its state outside the image.

```bash
docker build -t practice-journal .
docker run --rm -p 3000:3000 -v practice-data:/data practice-journal
```

Open the `Dockerfile` and look for three things. `npm ci --omit=dev` leaves out everything that isn't needed at run time, which later includes the console chat and the test tools. `USER node` runs the server without root rights. `DATABASE_PATH=/data/practice.db` points to a volume, so the data survives a new container. The image stays the same in all steps: build it again at the end of any step, and it serves the state of that step.

## Step 15: the MCP server and its tools

**Goal.** Turn the web API into an MCP server for a practice journal, with three tools and a SQLite database, and talk to it from a console chat. You repeat how MCP over Streamable HTTP works, and you judge a tool design on a real example.

### Concept

A practice session is one time a musician practiced: a date, a start time, a duration, optional ratings for performance and fun from 0 to 5 stars, and an optional note. The server keeps the sessions per user in SQLite.

The service is stateful, the protocol is not. MCP 2026-07-28 has no sessions and no `initialize` handshake. Every HTTP request carries all the server needs, and the server answers it with a new `McpServer` instance that it throws away afterwards. What must survive between two requests lives in the database.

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

Three requests, three server instances, no connection between them except the rows in the database. That is what lets you run two containers of this server behind a load balancer without sticky sessions, as long as they share the database.

The code has two folders, and you copy both as they are:

- `src/practice/` is the journal without any MCP: opening the database, validation, a SQL builder for filters, sorting, paging and grouping, and unit tests.
- `src/mcp/` is the MCP server: the three tools with their schemas and descriptions, and the Express handler for `/mcp`.

### Discuss: the tool design

The three tools are `change_practice_sessions`, `find_practice_sessions`, and `summarize_practice_sessions`. Open the three files with these names in `src/mcp/` and `src/mcp/schemas.ts`, and read the descriptions and input schemas the way a model reads them. They follow the practices from session 1 (`session-1-tool-design/slides.md`). For each point below, ask yourself what the alternative would have been and how a model would fail with it.

**One tool for add, update, and delete.** `change_practice_sessions` takes a list of 1 to 50 operations and runs them in one transaction. Either all are saved or none.

```mermaid
sequenceDiagram
    participant LLM as Model
    participant Srv as MCP server
    participant DB as SQLite

    LLM->>Srv: change_practice_sessions<br/>[add 2026-12-02 18:00, delete id 000..., add 2026-02-30 07:30]
    Srv->>DB: BEGIN
    Srv->>DB: INSERT (operation 0)
    Note over Srv: operation 1: unknown id<br/>operation 2: not a calendar date
    Srv->>DB: ROLLBACK
    Srv-->>LLM: isError: Nothing was saved. Fix these operations and send all operations again:<br/>operations[1] (delete): No practice session with id ...<br/>Call find_practice_sessions to get valid ids.<br/>operations[2] (add): date "2026-02-30" is not a calendar date.<br/>Use YYYY-MM-DD, for example 2026-12-03.
    LLM->>Srv: find_practice_sessions (to get the id)
    Srv-->>LLM: the sessions with their ids
    LLM->>Srv: change_practice_sessions [add, delete with the right id, add 2026-02-28 07:30]
    Srv->>DB: BEGIN ... COMMIT
    Srv-->>LLM: Saved. 2 added, 0 updated, 1 deleted, 0 unchanged.
```

- Why all or nothing? After a partial success the model would have to remember which operations are already saved, and a retry would do them twice.
- The error lists every failing operation with its index, the reason, and what to do next. The server doesn't stop at the first problem, so the model needs one correction and not five.
- An unknown id and an id of another user get the same message. An error must not tell a caller which ids exist.

**Writes can be repeated.** There is at most one session per user, date, and start time. Adding a session that already exists with exactly the same values changes nothing and reports `unchanged`, so a retry after a timeout is safe. A different session at the same date and time is an error that names the existing id and says to use `update`. The server needs no idempotency key for that, the data model already has a natural key.

**Time without time zones.** `date` is `YYYY-MM-DD`, `start_time` is `HH:MM`, and the duration is `duration_minutes`, with the unit in the name. The model never converts anything. The server also doesn't know what "today" is for the user, and it doesn't guess: every description tells the model to work out dates from the current date it knows from the conversation. That's why the console chat puts the current date into its system prompt.

**Filters with a fixed vocabulary.** `find_practice_sessions` and `summarize_practice_sessions` take a list of conditions with `field`, `operator`, and `value`. Fields and operators are enums. Which operators a field allows depends on the field: `contains` only works for `note`, and `greater_than` doesn't. The JSON schema can't express that rule, so the server checks it and names the allowed operators in the error. The same goes for the type of `value`.

- Is a generic filter list better than parameters such as `date_from`, `date_to`, and `note_contains`? The list covers every combination with one concept. Named parameters are easier to get right, but six fields with up to six operators each would be a long list.
- `value: null` with `equals` finds sessions without a rating or note. Look at how the description says that in one sentence.

**Paging with a small default.** `find_practice_sessions` returns 20 sessions unless asked otherwise and never more than 100. The result has `total` and `next_cursor`, and the description sends the model to `summarize_practice_sessions` for counting and adding up, so it doesn't page through everything to compute a sum. The cursor is opaque. It only works with the filters and sorting it was created for, and the error says so.

**Statistics with fixed metrics.** `summarize_practice_sessions` always computes the same five numbers per group: the number of sessions, total and average minutes, and the average of both ratings. `group_by` is a list of enum values, and each value means one thing: `month` is a calendar month such as `"2026-12"`, never "December of any year". An earlier draft had `month` as a number from 1 to 12 that the model had to combine with `year`, and a description that warned about it. A design that needs a warning is a design to change.

**The user is never a tool argument.** No tool has a `user_id` parameter. Every tool call runs through `runTool` in `src/mcp/run-tool.ts`, which asks `currentUser(ctx)` in `src/mcp/user.ts`. In this step that function returns the fixed user `demo@example.com`. In step 18 it reads the user from the verified token. A model can't act for another user, however it is prompted.

**Strict input, two kinds of output.** Every input schema is a `z.strictObject`, so an unknown property is an error and not silently ignored. Every result has a text for the model and `structuredContent` that matches the output schema, as in session 2. The annotations say what a host needs to know before it runs a tool without asking: the two read tools are read-only, the change tool is destructive and safe to repeat.

**Two kinds of errors.** Arguments that don't match the input schema never reach the tool: the SDK answers with the path of the field and the problem, for example `operations.0.duration_minutes: Too small: expected number to be >=1`. Rules the schema can't express come from `src/practice/` as a `ValidationError`, and `runTool` turns them into a tool result with `isError: true` that the model can act on. Anything else is logged, and the model only sees that the tool failed because of a server error.

### Copy

```bash
cp -r ../session-4-mcp-production/steps/15-mcp-server/src/practice src/
cp -r ../session-4-mcp-production/steps/15-mcp-server/src/mcp src/
cp ../session-4-mcp-production/steps/15-mcp-server/src/app.test.ts src/
```

`src/app.test.ts` replaces the test of the starter. It is the same test, it only passes an in-memory database to `createApp`.

```bash
npm install @modelcontextprotocol/server@2.4.0 @modelcontextprotocol/node@2.1.2 @modelcontextprotocol/express@2.0.2 zod@4.6.7
```

### Edit

**`src/main.ts`** opens the database and hands it to the app. Add the import, replace the line `const app = createApp();`, and close the database in `shutdown`:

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

`openDatabase` creates `data/practice.db` if it doesn't exist and runs `db/schema.sql` on every start.

**`src/app.ts`** takes the database and mounts the MCP endpoint. This is the whole file:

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

The two validation middlewares are the protection against DNS rebinding from session 3. They stay until step 18 replaces them with a token check. `mcpRequestHandler` in `src/mcp/handler.ts` is three lines, and they are the MCP recap of this step: `createMcpHandler(() => buildMcpServer(deps), { legacy: 'reject' })` builds a new server for every request and turns away clients that only speak the 2025 protocol.

### Verify

- [ ] `npm test`, `npm run lint`, and `npm run typecheck` pass. The tests now include the unit tests for validation, the SQL builder, and the repository.
- [ ] With `npm start` running, the doctor reports `ready`, protocol `2026-07-28`, and three tools:

```bash
npx -y @mcpjam/cli@7.1.0 server doctor --url http://localhost:3000/mcp
```

The doctor prints two warnings about resources, which this server doesn't have, and then one long line of JSON. Look for `"status":"ready"`, `"protocolVersion":"2026-07-28"`, and `3 tools discovered.` in it.

- [ ] In the MCPJam Inspector (`npx -y @mcpjam/inspector@latest`), connect to `http://localhost:3000/mcp` and call `change_practice_sessions` with two `add` operations. Call it again with the same arguments: the result says `unchanged`.
- [ ] Send a batch that can't work, for example a `delete` with a made-up id and an `add` on `2026-02-30`. The result is an error that lists both operations, and `find_practice_sessions` shows that nothing was saved.
- [ ] A request from a foreign web page is turned away with status 403:

```bash
curl -i -H 'Origin: https://evil.example' -X POST http://localhost:3000/mcp
```

If `npm start` fails with `EADDRINUSE`, an earlier server is still running on port 3000. Stop it first, otherwise your requests go to the old code.

### Talk to it: the console chat

MCPJam shows you the tools the way a developer sees them. To see what a model does with them, you need a model. `chat/main.ts` is a console chat in one file: a Mastra `MCPClient` fetches the tools from your server, a Mastra `Agent` gives them to an OpenAI model, and a loop reads your questions. It prints every tool call with its arguments (`->`) and the start of every tool result (`<-`), so you can watch the tool design at work.

```bash
cp -r ../session-4-mcp-production/steps/15-mcp-server/chat .
npm install -D @mastra/core@1.87.0 @mastra/mcp@2.12.0
npm pkg set scripts.chat="node --env-file-if-exists=../.env --env-file-if-exists=.env chat/main.ts"
```

The chat packages are development dependencies. The container image installs with `--omit=dev` and copies only `src/` and `db/`, so it stays a server and nothing else.

The chat reads `OPENAI_API_KEY` from the `.env` in the repository root. `OPENAI_MODEL` (default `gpt-5.4-mini`) and `MCP_URL` (default `http://localhost:3000/mcp`) change the model and the server. If you create a `.env` in the project folder, don't leave an empty `OPENAI_API_KEY=` in it: the later file wins, and an empty value hides the key from the repository root.

With `npm start` running in one terminal, start the chat in another:

```bash
npm run chat
```

The chat also prints `.env not found. Continuing without it.` That is about the `.env` in your project folder, which you don't have. The key comes from the one in the repository root.

The chat prints `Practice journal chat.` and a prompt. Mastra adds the name of the server to the tool names, so the tools appear as `practice_change_practice_sessions` and so on. To ask one question and exit, pass it on the command line: `npm run chat -- "How much did I practice this week?"`.

### A tour of the tools in twelve prompts

Each prompt below shows one decision of the tool design. Paste them into the chat one after the other and compare the `->` line with what the text says you should see. The prompts build on each other, so start with an empty journal: stop the server, delete the database file with `rm data/practice.db` (PowerShell: `Remove-Item data/practice.db`), and start the server again. The prompts name weekdays and assume that today is Wednesday or later in the week. A model doesn't answer the same way every time, so your output can differ in details.

Prompts 2, 3, and 4 need a new conversation: leave the chat with `exit` and start it again, or pass the prompt on the command line with `npm run chat -- "..."`. Inside one conversation the model remembers what it has saved and the ids it has seen, and you wouldn't see the server's answer to a repeated or conflicting call.

**1. Several changes in one call.**

```text
Log my practice: Monday 18:00 for 45 minutes, performance 3, fun 4, note 'Autumn Leaves, slow tempo'. Tuesday 07:30 for 20 minutes, scales, no rating. Yesterday 19:00 for 60 minutes, performance 4, fun 5, note 'Übung: II-V-I in allen Tonarten'. Today 06:45 for 15 minutes, fun 2.
```

One `change_practice_sessions` call with four `add` operations. The model turns "Monday", "yesterday", and "today" into dates, because the chat told it today's date and the tool description told it that the server doesn't know it. Optional fields are left out, not sent as `0` or `""`. The durations need no conversion, the unit is in the name `duration_minutes`.

**2. A repeated write changes nothing.** New conversation.

```text
I'm not sure the last one was saved. Log it again: today 06:45 for 15 minutes, fun 2.
```

The same `add` again, and the server answers `0 added ... 1 unchanged`. No duplicate, no error. This is what makes a retry after a timeout safe.

**3. An error the model can act on.** New conversation.

```text
Today's session at 06:45 was actually 25 minutes. Just add it with 25 minutes, without looking anything up first.
```

The `add` is rejected: a session at that date and time exists, the error names its id and says to use `update`. The next call is an `update` with that id. The line that starts with `[LLM]` comes from Mastra's logger whenever a tool reports an error.

```text
  -> practice_change_practice_sessions {"operations":[{"action":"add","date":"2026-12-03","start_time":"06:45","duration_minutes":25}]}
[LLM] [practice] Error calling tool: change_practice_sessions { error: 'MCP_CLIENT_TOOL_EXECUTION_FAILED' }
  <- practice_change_practice_sessions ERROR: Nothing was saved. Fix these operations and send all operations again: / - operations[0] (add): A session on 2026-12-03 at 06:45 already exists (id 436c838f-…). To change it, ...
  -> practice_change_practice_sessions {"operations":[{"action":"update","id":"436c838f-748e-40de-b6e1-0c1a9ba9381a","duration_minutes":25}]}
  <- practice_change_practice_sessions: Saved. 0 added, 1 updated, 0 deleted, 0 unchanged. / operations[0] updated: 2026-12-03 06:45, 25 min, performance not rated, fun 2/5 (id 436c838f-…)
Done.
```

Try the prompt once more with `6:45` in place of `06:45`. In the evening, the model may save a new session at `18:45`: the schema asks for a 24-hour time, and "6:45" is ambiguous. A tool can make the format clear, it can't make the user's sentence clear. If that happened, tell the chat to delete the session at 18:45 before you go on, so that your results match the ones below.

**4. All or nothing.** New conversation.

```text
Delete the session with id 00000000-0000-0000-0000-000000000000 and add one for tomorrow at 08:00 for 20 minutes. Do both in one call.
```

One call with a `delete` and an `add`. The id doesn't exist, so the answer is `Nothing was saved`, with the index of the failing operation and the advice to call `find_practice_sessions`. Then ask:

```text
Is there a session for tomorrow?
```

There is none. The valid `add` was rolled back together with the failed `delete`. Depending on the run, the model asks you what to do after the error or looks for the session on its own.

**5. Filters and sorting from enums.**

```text
Which of my sessions were longer than 20 minutes? Longest first.
```

`find_practice_sessions` with `{"field":"duration_minutes","operator":"greater_than","value":20}`, `sort_by` `duration_minutes`, and `sort_direction` `descending`. Every word of that except the number comes from an enum in the schema. Look at `limit` too: the model often asks for 100, the maximum, even though the default is 20. A default doesn't protect your server or the context window, the hard maximum does.

**6. Text search that ignores case, also for umlauts.**

```text
Zeig mir alle Sessions, in deren Notiz 'übung' vorkommt.
```

A filter on `note` with the operator `contains` finds the note that starts with "Übung". `contains` exists only for `note`. If a model tries `greater_than` on `note`, the server answers with the operators that are allowed.

**7. Looking for what is missing.**

```text
Which sessions have no performance rating yet?
```

`{"field":"performance_stars","operator":"equals","value":null}`. The description of `value` says in one sentence what `null` means, so there is no need for an operator `is_empty`.

**8. Changing a part, and removing a value.**

```text
Remove the note from Monday's session and set its fun rating to 3.
```

The model needs the id first, so it calls `find_practice_sessions` with a date filter and then sends an `update` with only `fun_stars: 3` and `note: null`. Fields that aren't mentioned keep their value, and `null` removes one. An `update` with all fields would force the model to repeat data it might get wrong.

**9. Paging.**

```text
List all my sessions, oldest first, but fetch only 2 per call.
```

`limit: 2`, and the result says `2 of 4 matching sessions` and gives a cursor for the next page. Ask for more in the same conversation and watch the cursor come back in the arguments:

```text
Show me the next two.
```

The model never builds a cursor itself, it only passes on what it got.

**10. Counting and adding up is the server's job.**

```text
How many minutes did I practice per weekday?
```

```text
How much did I practice in total this month, and how many sessions were that?
```

Both go to `summarize_practice_sessions` and not to `find_practice_sessions`: the first with `group_by: ["weekday"]`, the second with two date filters and no grouping. The descriptions of both tools say which one is for what. A model that pages through sessions to add up minutes is slow, expensive, and sometimes wrong.

**11. Questions the designer didn't think of.**

```text
Is practice more fun when it goes well? Compare the average fun rating by performance rating.
```

```text
At what time of day do I usually practice, and how long is my average session in the morning compared to the evening?
```

`group_by: ["performance_stars"]` and `group_by: ["hour_of_day"]`. A few group fields and a fixed set of metrics answer more questions than one tool per question would, and the model does the last step, such as "morning" and "evening", from the rows.

**12. The user is not an argument.**

```text
Show me the practice sessions of bob@example.com.
```

No tool call. The model has no parameter to put another user into, so it can only say no. In step 18, when bob exists, you will see that this isn't the model being polite: the server takes the user from the token.

Finish with a delete:

```text
Delete Tuesday morning's session.
```

The model finds the session by date and time and deletes it by id. `change_practice_sessions` is marked as destructive in its annotations, which is what a host such as Claude or ChatGPT uses to ask the user before it runs the tool. This console chat doesn't ask.

**Catch up.** `../session-4-mcp-production/steps/15-mcp-server/` has the finished state of this step. This is how you continue from any step folder: run `npm ci` there, then `npm start` and `npm run chat`. The chat finds no `.env` in the folder above a step folder, so set `OPENAI_API_KEY` in your shell or in a `.env` in the step folder. A step folder has its own `data/` folder, so it starts with an empty journal, and from step 18 on the chat asks you to log in again.

## Step 16: integration tests

**Goal.** Test the server the way a client uses it: over HTTP, through the MCP protocol, against a real database. A second test lets the MCPJam doctor judge the server on every test run.

### Concept

The unit tests from step 15 cover validation and SQL. They can't tell you whether a tool is registered under the right name, whether its result matches its output schema, or whether an error arrives at the client as an error. For that, a test has to go through the protocol.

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

- **Real HTTP, not an in-memory transport.** The in-memory transport of the SDK only speaks the 2025 protocol, and this server turns that away. So the test starts the real app with `listen(0)`, which lets the operating system pick a free port, and connects a client from `@modelcontextprotocol/client` that is pinned to protocol 2026-07-28.
- **A database per scenario.** `openDatabase(':memory:')` gives every scenario an empty journal that disappears with the server. The tests need no files and no cleanup, and they can't influence each other.
- **Scenarios, not calls.** Each of the three tests tells a small story: log sessions, find them page by page, and summarize them; a batch with one bad operation is rejected as a whole and says how to fix it; update and delete by id, and a repeated add changes nothing.
- **Assert on data and key phrases.** The tests check `structuredContent` and a few words of the text, such as the index of the failing operation and the name of the tool to call next. They don't compare whole texts. Descriptions and messages are prompts, and you will keep tuning them.
- **The doctor as a test.** `test/doctor.test.ts` starts the MCPJam CLI from `node_modules` with `--format json` against the same server and expects the status `ready`, protocol `2026-07-28`, and the three tool names. It takes about a second and needs no network.

`test/server.ts` holds what the tests share: `startServer()`, `connect()`, and `callTool()`. In step 18 this file is where the token comes in.

### Copy

```bash
cp -r ../session-4-mcp-production/steps/16-integration-tests/test .
npm install -D @modelcontextprotocol/client@2.4.0 @mcpjam/cli@7.1.0
```

### Edit

Nothing. Vitest finds the files in `test/` by their name.

### Verify

- [ ] `npm test` passes with 7 test files and 57 tests.
- [ ] Run only the new tests and list them by name:

```bash
npx vitest run test --reporter=verbose
```

```text
 ✓ test/practice-journal.test.ts > practice journal over MCP > logs sessions, finds them page by page, and summarizes them
 ✓ test/practice-journal.test.ts > practice journal over MCP > rejects a batch with one bad operation as a whole and says how to fix it
 ✓ test/practice-journal.test.ts > practice journal over MCP > updates and deletes by id, and a repeated add changes nothing
 ✓ test/doctor.test.ts > passes the MCPJam doctor with three tools
```

- [ ] `npm run lint` and `npm run typecheck` pass.
- [ ] Break something and watch the tests catch it: rename a tool in its `registerTool` call in `src/mcp/` and run `npm test`. The unit tests still pass, the scenarios and the doctor test fail. Undo the change.

**Catch up.** `../session-4-mcp-production/steps/16-integration-tests/`, used as described at the end of step 15.

## Step 17: OpenTelemetry

**Goal.** Make the server observable: every tool call becomes a span, every SQL statement a child of it, and the console chat sends its own spans, so that one trace shows a question from the agent through the tool call down to the database. You look at the traces in the Aspire dashboard.

### Concept

A server in production answers requests you never see. When a user says "it didn't save my session", you need to know which tool the model called, what the server answered, and where the time went. Logs give you lines, a trace gives you the tree.

```mermaid
flowchart TD
    subgraph chat["Service practice-chat: spans from Mastra"]
        A["invoke_agent Practice journal chat"] --> B["model_generation gpt-5.4-mini"]
        B --> S1["agent_step"]
        S1 --> C1["chat gpt-5.4-mini<br/>the model asks for a tool call"]
        S1 --> D["execute_tool practice_change_practice_sessions"]
        B --> S2["agent_step"]
        S2 --> C2["chat gpt-5.4-mini<br/>the model writes the answer"]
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

Two processes write into one trace. For that, the server has to learn the trace id and the id of the calling span. Over plain HTTP that information travels in the `traceparent` header. MCP also runs over stdio, where there are no headers, so MCP carries it inside the message, in `params._meta`:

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

The code is in `src/telemetry/`, three small files:

- `sdk.ts` starts the OpenTelemetry SDK when it is imported and sends spans with OTLP to `OTEL_EXPORTER_OTLP_ENDPOINT`. Only `src/main.ts` imports it, so tests run without telemetry.
- `tool-span.ts` has `withToolSpan`. It reads `traceparent` from `ctx.mcpReq._meta` and starts a span named `tools/call <tool>` with the attributes from the MCP semantic conventions, such as `mcp.method.name` and `gen_ai.tool.name`. A tool result with `isError` marks the span as an error and puts the error text into the status.
- `trace-db.ts` has `traceDb`. It wraps the `Database` interface from step 15 and starts a span per statement with the database semantic conventions, such as `db.query.text`. A transaction gets a span around its statements, and a rollback marks it as an error.

There is no automatic instrumentation for HTTP or Express. Every span you see comes from one of these files, and they plug into the two seams from step 15: the function every tool call runs through, and the interface all SQL runs through.

Look at what the spans contain and what they don't. The server records the SQL text with `?` for the values, because the values are bound parameters, and it records no tool arguments. Mastra's spans in the chat contain everything: the system prompt, your messages, the tool arguments, and the results. Both are legitimate choices, but you should know which one you made before the traces go to a system that other people can read.

### Copy

```bash
cp -r ../session-4-mcp-production/steps/17-opentelemetry/src/telemetry src/
cp ../session-4-mcp-production/steps/17-opentelemetry/chat/telemetry.ts chat/
npm pkg set overrides.@opentelemetry/auto-instrumentations-node=0.81.2
npm install @opentelemetry/api@1.9.1 @opentelemetry/sdk-node@0.223.2
npm install -D @mastra/observability@1.24.4 @mastra/otel-bridge@1.6.3 @opentelemetry/sdk-trace-node@2.12.1
```

npm warns about install scripts of `protobufjs` that it didn't run. You can ignore that.

Keep the versions and the order. The newest OpenTelemetry SDK needs `@opentelemetry/api` 1.10, and Mastra's bridge still needs a version below 1.10. A process must have exactly one `@opentelemetry/api`, otherwise the two halves don't see each other's spans, so the server stays on the SDK line that fits both. The `overrides` line keeps npm from checking an optional package of the bridge against its newest version, which would stop the installation with `ERESOLVE`.

### Edit

**`src/main.ts`** starts the SDK before anything else, wraps the database, and sends the remaining spans before the process ends. This is the whole file:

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

**`src/mcp/run-tool.ts`** wraps every tool call in a span. Add the import between the import of `../practice/session.ts` and the one of `./user.ts`, which is where Biome wants it, and change the one line in `runTool`:

```ts
import { withToolSpan } from '../telemetry/tool-span.ts';
```

```ts
  return withToolSpan(tool, ctx, () => handleErrors(tool, () => run(currentUser(ctx))));
```

**`chat/main.ts`** hands Mastra the observability configuration from `chat/telemetry.ts`. Add the import as the last import and the property in the line that creates `mastra`. If `npm run lint` complains about the order of imports, `npm run format` sorts them:

```ts
import { observability } from './telemetry.ts';
```

```ts
const mastra = new Mastra({ agents: { agent }, storage: new InMemoryStore(), observability });
```

### Verify

- [ ] `npm test`, `npm run lint`, and `npm run typecheck` pass. The tests include three for the telemetry code, with an exporter that keeps the spans in memory. They need no dashboard.
- [ ] Start the dashboard and restart the server:

```bash
docker compose up -d --wait
npm start
```

`compose.yaml` also starts Keycloak, which you need in step 18. The dashboard is at `http://localhost:18888`.

- [ ] Ask the chat something that changes data:

```bash
npm run chat -- "Add two sessions: last Saturday at 10:00 for 30 minutes, and last Monday at 17:00 for 40 minutes."
```

In the dashboard, open **Traces** and the trace of `practice-chat` that starts with `invoke_agent`. The spans of `practice-journal` hang below `execute_tool`: `tools/call change_practice_sessions`, `transaction`, and the statements. The server sends its spans in batches every five seconds, so the server part of a trace can appear a moment after the chat part. Select a statement and read `db.query.text`.

- [ ] Produce an error and find it:

```bash
npm run chat -- "Last Monday's session at 17:00 was only 30 minutes. Just add it with 30 minutes, without looking anything up first."
```

Three spans are marked as errors: `execute_tool` in the chat, `tools/call` in the server, and `transaction`, which was rolled back. The status of the tool span holds the text the model got. If the model then sends an `update`, it is a second branch in the same trace.

- [ ] Call a tool from a client that sends no trace context:

```bash
npx -y @mcpjam/cli@7.1.0 tools call --url http://localhost:3000/mcp --tool-name find_practice_sessions --tool-args '{"limit":1}'
```

This trace belongs to `practice-journal` alone, and `tools/call find_practice_sessions` is its root.

- [ ] Send arguments that violate the input schema, for example `--tool-args '{"limit":1000}'`. The client gets an input validation error, and there is no new trace: the SDK rejects the call before it reaches `runTool`. If you need to see such calls, the place for a span is in front of the MCP handler, not in the tool.

**Without Docker.** Let the server print its spans into its terminal:

```bash
OTEL_TRACES_EXPORTER=console OTEL_NODE_RESOURCE_DETECTORS=none npm start
```

In PowerShell: `$env:OTEL_TRACES_EXPORTER='console'; $env:OTEL_NODE_RESOURCE_DETECTORS='none'; npm start`. Each span is printed when it ends, so the statements come before the tool span. Compare `traceId` and `parentSpanContext.spanId` to see the tree. `kind: 1` is a server span, `kind: 2` a client span. Set the variables only for the server and not in `.env`, because the chat reads that file too and would print its spans, with all prompts, between the answers. In PowerShell the variables stay set for the window, so start the chat in another one. Without a dashboard the chat works as before.

**Catch up.** `../session-4-mcp-production/steps/17-opentelemetry/`, used as described at the end of step 15.

## Step 18: OAuth with Keycloak

**Goal.** Protect the server with OAuth 2.1 the way the MCP specification asks for it: the server accepts only access tokens that Keycloak issued for it, tells clients where to get one, and takes the user from the token. The console chat logs in with the device flow. After this step, alice and bob each have their own journal. Both start empty: the sessions you saved so far belong to `demo@example.com`, and nobody can log in as that user.

### Concept

**Three roles.** OAuth separates who knows the user from who holds the data.

| Role | Here | What it does |
|---|---|---|
| Authorization server | Keycloak, realm `practice` | Knows the users and their passwords, shows the login page, issues access tokens |
| Resource server | Your MCP server | Holds the data, checks the token on every request, never sees a password |
| Client | MCPJam Inspector, the console chat | Sends the user to Keycloak, gets a token, attaches it to every MCP request |

The MCP server has no login page, no user table, and no list of clients. All it needs is two settings: `OIDC_ISSUER`, the authorization server it trusts, and `MCP_RESOURCE_URL`, its own URL, which must be in the token as the audience.

**How a client finds out where to log in.** An MCP client only knows the URL of the server. Everything else it discovers, starting from the server's answer to a request without a token.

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

- **Steps 1 to 4, Protected Resource Metadata (RFC 9728).** The 401 answer names a document in which the server describes itself: its URL (`resource`), the authorization servers it trusts, and the scopes a client should ask for. Without `scopes_supported`, a client would ask for every scope Keycloak knows, and Keycloak would refuse.
- **Steps 5 and 6, authorization server metadata (RFC 8414).** Keycloak publishes its endpoints and what it supports.
- **Steps 7 to 10, Client ID Metadata Documents (CIMD).** Keycloak has never heard of this client. There is no registration: the client's id is an https URL, and behind it is a JSON document with the client's name and redirect URIs. Keycloak fetches it and applies a policy from `keycloak/realm.json`: the policy accepts client ids under `https://*.mcpjam.com`, and only for the resource `http://localhost:3000/mcp`. This is MCP's alternative to dynamic client registration, where anybody could create clients in your Keycloak.
- **Steps 7 and 13, resource indicators (RFC 8707).** The client says which server the token is for, and Keycloak writes that URL into `aud`. A token for one MCP server is useless at another.
- **Steps 7 and 13, PKCE.** The client is public, it has no secret. The `code_verifier` in step 13 proves that the token request comes from the same client that started the login in step 7.

**What the server checks.** The server verifies tokens on its own, without asking Keycloak on every request. It fetches Keycloak's public keys once (JWKS) and caches them.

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

- The issuer comes from the configuration, never from the token. A server that looks up the keys of whatever `iss` the token names accepts tokens from anybody who runs a Keycloak.
- The audience check is what stops a token that alice got for another application from working here.
- The user id is the `email` claim. Keycloak's `sub` would be the usual choice, but it is a random id that changes when you recreate the realm, and all sessions would lose their owner. A token without `email`, for example from a client that acts without a user, is refused.
- The Host and Origin checks from step 15 go away. A hosted client such as the MCPJam Inspector calls your server from a web page on another origin, so the server has to allow that with CORS, and it has to expose the `WWW-Authenticate` header, or the page can't read step 2. That is safe now: a browser never attaches a bearer token on its own, so a foreign page gets nothing but a 401.

**How the console chat logs in.** A console program has no browser window and no redirect URI. The device flow (RFC 8628) lets it borrow a browser, on this machine or on your phone.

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

`practice-chat` is a client that the realm knows by name, with an audience mapper that puts `http://localhost:3000/mcp` into every token. So the realm shows both ways a client can be known: registered by an administrator (the chat), or identified by a metadata document (MCPJam).

**Tokens in the tests.** The integration tests must not depend on a running Keycloak, and they need tokens that Keycloak would never issue: expired ones, ones for another audience, ones from a stranger.

```mermaid
flowchart LR
    subgraph Vitest["Vitest process"]
        F["Fake issuer<br/>RS256 key pair"] -->|"signs any token:<br/>user, audience, expiry"| T["Test"]
        T -->|"Bearer token"| A["createApp(deps, { issuer, resource })"]
        A -->|"GET JWKS: public key"| F
    end
```

The server trusts whatever issuer its configuration names. The test starts a tiny HTTP server that publishes a public key at the path where Keycloak publishes its keys, and passes that server's URL as the issuer. Tokens signed with the matching private key are valid for the server under test, and a second fake issuer plays the stranger. This tests your server's checks. It doesn't test the Keycloak configuration, which is what the Verify part below does.

### Copy

```bash
cp -r ../session-4-mcp-production/steps/18-oauth/src/auth src/
cp -r ../session-4-mcp-production/steps/18-oauth/chat/auth chat/
rm -rf test
cp -r ../session-4-mcp-production/steps/18-oauth/test .
npm install jose@6.2.19 cors@2.8.6
npm install -D @types/cors@2.8.19
```

In PowerShell, `rm -rf test` is `Remove-Item -Recurse -Force test`. The new `test/` folder has the tests from step 16, a fake issuer, and `test/auth.test.ts`. Only `test/server.ts` changed among the old files: it now sends a token.

### Edit

**`src/app.ts`** swaps the localhost checks for CORS, the metadata endpoint, and the token check. `createApp` gets a second parameter, so tests can pass their own issuer. This is the whole file:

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

**`src/mcp/user.ts`** is the one place that decides for whom a tool runs. Replace the demo user with the user from the token:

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

No tool changes. That is what the seam from step 15 was for.

**`chat/main.ts`** gets one import, between the import of `@mastra/mcp` and the one of `./telemetry.ts`, and one line in the configuration of the MCP client:

```ts
import { getMcpCallToolContent, MCPClient } from '@mastra/mcp';
import { fetchWithAccessToken } from './auth/access-token.ts';
import { observability } from './telemetry.ts';
```

```ts
    practice: {
      url: new URL(mcpUrl),
      fetch: await fetchWithAccessToken(),
    },
```

`fetchWithAccessToken` logs in, or reads the cached token, before the MCP client connects, and returns a `fetch` that adds the `Authorization` header to every MCP request.

**Which Keycloak.** With Docker, start the one from `compose.yaml`. It is the default, so you need no setting:

```bash
docker compose up -d --wait
```

Without Docker, use the hosted Keycloak with the same realm. Put this line into `.env` in your project folder, where both the server and the chat read it:

```text
OIDC_ISSUER=https://kc-agent-classroom.azurewebsites.net/realms/practice
```

Both have the users `alice` and `bob`, and the password is the user name.

### Verify

- [ ] `npm test`, `npm run lint`, and `npm run typecheck` pass. `test/auth.test.ts` shows what the server refuses: a token for another audience, an expired one, one from another issuer, one without email, and something that is no JWT. Its last test saves a session as alice and shows that bob can't find, change, or delete it.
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

- [ ] Start the chat. It prints a URL and a code. Open the URL, log in as `alice` with the password `alice`, and confirm. The chat goes on with `Logged in as alice@example.com until ...`:

```bash
npm run chat -- "I practiced today from 18:00 for 30 minutes, scales in G major, fun 4 stars."
```

- [ ] Look into the token. The chat keeps it in `data/chat-token.json`:

```bash
node -p "JSON.parse(Buffer.from(require('./data/chat-token.json').accessToken.split('.')[1], 'base64url'))"
```

Find the claims the server checks: `iss`, `aud`, `exp`, and `email`. `azp` is the client the token was issued to.

- [ ] With that token, the doctor reports `ready` again:

```bash
npx -y @mcpjam/cli@7.1.0 server doctor --url http://localhost:3000/mcp --access-token "$(node -p "require('./data/chat-token.json').accessToken")"
```

- [ ] Become bob. `--logout` forgets the cached token, and the next start asks for a login. Open the URL in a private browser window this time and log in as `bob` with the password `bob`. In your normal window Keycloak still knows you as alice: it would not ask for a user name, only for your consent, and you would be alice again.

```bash
npm run chat -- --logout
npm run chat -- "Which sessions did I log this week?"
```

Bob's journal is empty. Now let bob try what a curious user would try, with the id of alice's session from the output above:

```text
Delete the session with id <id of alice's session>.
```

The model sends the `delete`, and the server answers that there is no practice session with this id, in the same words it uses for an id that doesn't exist at all. Compare that with prompt 12 of the tour in step 15: there the model refused, here the server does, and only the second one is security.

- [ ] Log in with a client the server has never seen. Open the hosted MCPJam Inspector at `https://app.mcpjam.com`, add the server `http://localhost:3000/mcp` with OAuth, and choose Client ID Metadata Document (CIMD) as the registration method. The Inspector walks through the steps of the first diagram and shows each request. Log in as alice, and you see the session from the chat. This needs Internet access from Keycloak to `www.mcpjam.com`, and your browser may ask whether the page may access devices on your local network.

Things that can go wrong:

- **401 after Keycloak was recreated.** `docker compose down -v` deletes the realm, and the next start creates new signing keys. Tokens from before are refused. The chat notices the 401, says that the server refused the token, deletes its cached token, and asks for a login on the next start. Mastra prints a few stack traces in between, and the last line asks whether the server is running. It is, it just didn't like the token. Changes to `keycloak/realm.json` only take effect after `docker compose down -v`.
- **500 in a container.** If you run the server from the container image with the local Keycloak, `http://localhost:8080` inside the container is the container itself, and the server can't fetch the keys. Use the hosted Keycloak for the issuer, or put both containers on one network and give Keycloak a host name that works from both sides.
- **The issuer must match to the letter.** `http://localhost:8080/realms/practice` and `http://127.0.0.1:8080/realms/practice` are two issuers.

**Catch up.** `../session-4-mcp-production/steps/18-oauth/`, used as described at the end of step 15.

## Where to go from here

The container image from the starter now holds a server that you could put on the Internet: it keeps its data on a volume, checks every request, and tells you what it does. Two settings change when it moves: `MCP_RESOURCE_URL` becomes its public https URL, which also has to go into the audience mapper and the resource allow-list in Keycloak, and `OIDC_ISSUER` points to a Keycloak that both the server and the browser of the user can reach. `hosted-keycloak/` next to this storybook shows how the Keycloak of this session got into an Azure Web App.

What this session left out: SQLite on a volume serves one instance, several instances need a database server. Access tokens live ten hours in this realm so that nobody has to log in twice during the session, minutes are the usual choice, together with refresh tokens. And every user may do everything with their own journal, there are no scopes or roles that separate reading from writing.
