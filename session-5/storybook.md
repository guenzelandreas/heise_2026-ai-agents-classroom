# Session 5 storybook: multi-agent systems, agent SDKs, and protocols

**Classroom: Moderne KI-Agents entwickeln, session 5**

This storybook walks you through the five code examples of session 5. The concepts are in the Slidev deck in [slides/](slides/). Each step has a **Goal**, the commands to **Run**, a **Walkthrough**, the breakpoints under **Debug**, sometimes a **Try it**, and a **Verify** checklist. Step numbers continue from session 4, and each step has its own folder next to this file.

## The idea of this session

Two agents organize a family Christmas. The 🧝 Gift Elf knows who gets a present, the gift ideas, and what is bought; the cat Lissie 🐈 is on the list. The 🦌 Party Reindeer knows the celebrations, the guests, and what to bring. 🎅 Triage is the front desk in steps 20 and 21. All read and write plain JSON files in `data/`. There are no users and no sign-in.

The tools and agents are the same tiny code in every step. What changes is what goes over the wire: one agent behind AG-UI (step 19), agents as tools in one process (step 20), the same agents over A2A (step 21), A2UI without an agent (step 22) and built by the agent (step 23). Identity across agents has slides only; steps 20 and 21 run without users on purpose.

## Prerequisites

- Node.js 24 or newer, Visual Studio Code, Chrome.
- `.env` in the repository root with `OPENAI_API_KEY`. The agents use GPT Terra (`gpt-6.1-terra`) over the OpenAI Responses API.
- With `OPENROUTER_API_KEY` in `.env`, the same requests go through OpenRouter (`openai/gpt-6.1-terra`). `MODEL_NAME` overrides the model. The switch is in `shared/src/model.ts`. Azure Foundry needs a different `url` there and is untested.

Every command runs in `session-5/`, the npm workspace for all steps. Install once, and reset the shared files in `data/` to the seed before each demo:

```bash
npm install
npm run data:reset
```

`npm run slides` starts the deck. `npm run lint` and `npm run typecheck` check all steps.

## Debugging the samples

- Open the repository root as the folder in Visual Studio Code: the launch configuration reads `.env` from there.
- Open a sample file, set the breakpoints, pick **Debug current sample file** (or **… with argument**, e.g. `demo`) in Run and Debug, and press F5.
- Markers look like `// Breakpoint 20.2: …`. Set the breakpoint on the first code line below the marker. Search for `Breakpoint 20.` to find all markers of step 20.
- Browser code (steps 19, 22, 23): Chrome DevTools, Sources, `Ctrl+P`, the file name.
- For a guided reading in the editor, install the CodeTour extension (recommended in `.vscode/extensions.json`) and pick a **Session 5** tour in the CodeTour view. There is one tour per step, and each one stops at the breakpoint markers.

## Step 19: one agent, all tools, behind AG-UI

**Goal.** One Mastra agent with all six tools of both domains, served over AG-UI, and a tiny web page that uses the AG-UI client. You watch every AG-UI event in the Chrome console. One agent with many tools is often all you need.

**Run.** Server and web page in two terminals.

```bash
npm run data:reset
npm run server -w 19-ag-ui
npm run web -w 19-ag-ui
```

Open <http://localhost:5119> and the Chrome console (F12), and ask:

```text
Which presents did I already buy?
And which of those people come to the New Year party?
```

The page shows a tool chip per call (`🔧 listGifts({})`) and the answer. The server prints one line per event:

```text
🎁 POST /agent thread 1cda858d-…, run 930a0735-…, 5 message(s) from the client
   → RUN_STARTED
   → TOOL_CALL_START listCelebrations
   → TOOL_CALL_ARGS
   → TOOL_CALL_END
   → TOOL_CALL_RESULT
   → TEXT_MESSAGE_CHUNK × n: Lissie is coming to the New Year's Eve party! 🐈🎉
   → RUN_FINISHED
```

Without a browser, one run that asks "Does Lissie already have a present?":

```bash
npm run curl -w 19-ag-ui
```

```text
data: {"type":"RUN_STARTED","threadId":"thread-1","runId":"run-1","protocolVersion":"1.0"}
data: {"type":"TOOL_CALL_START",…,"toolCallId":"call_83dd…","toolCallName":"listGifts"}
…
data: {"type":"RUN_FINISHED","threadId":"thread-1","runId":"run-1","usage":[…]}
```

**Walkthrough.**

1. `19-ag-ui/src/server.ts`: the agent, then a plain `node:http` server.
   - One `Agent` with `{ ...giftTools, ...celebrationTools }`. No subagents.
   - One POST per run. The body is a `RunAgentInput`: `threadId`, `runId`, all `messages`, `state`, client `tools`, `context`.
   - `MastraAgent` from `@ag-ui/mastra` is the bridge: AG-UI messages in, Mastra stream chunks out as AG-UI events. `EventEncoder` turns each event into one SSE `data:` line.
   - The server stores nothing. The second run gets 5 messages: user, assistant with tool call, tool result, assistant, user.
   - The four tool-call events arrive together, after the tool ran: `@ag-ui/mastra` buffers server tool calls (option `streamServerToolCalls` changes that). `RUN_FINISHED` carries the token usage.
2. `19-ag-ui/web/main.ts`: the client.
   - `HttpAgent` holds the conversation and sends all of it with every run.
   - `runAgent(…, subscriber)`: one callback per event type. `onEvent` sees every event and writes the console log; `onRunInitialized` logs the `RunAgentInput`.
   - The client expands `TEXT_MESSAGE_CHUNK` into `TEXT_MESSAGE_START`, `…_CONTENT`, and `…_END`, which is what the console shows.
3. `19-ag-ui/vite.config.ts`: the proxy sends `/agent` to port 4119, so the browser needs no CORS.

**Debug.** Stop `npm run server`, debug `src/server.ts` with **Debug current sample file**, and run `npm run web -w 19-ag-ui` in a terminal. For the client: Chrome DevTools, Sources, `Ctrl+P` `main.ts`.

- **Breakpoint 19.1, the history comes from the client.** Expand `input.messages`. On the second question it holds the whole conversation, including the tool call and its result.
- **Breakpoint 19.2, one event.** Inspect `event`. Continue a few times: `RUN_STARTED`, the tool-call events, then the text chunks.
- **Breakpoint 19.3, what the next run sends (browser).** Expand `agent.messages` before the second question.
- **Breakpoint 19.4, streaming text (browser).** `textMessageBuffer` is the text before this chunk, `event.delta` the chunk itself.

**Verify.**

- [ ] `npm run curl -w 19-ag-ui` prints `RUN_STARTED` … `RUN_FINISHED` as SSE lines.
- [ ] The Chrome console shows one group per run with the `RunAgentInput` and every event.
- [ ] The second question works: the server log says `5 message(s) from the client`.
- [ ] `npm run build -w 19-ag-ui` builds the page into `web/dist`.

## Step 20: agents as tools in one process

**Goal.** Triage with two subagents, the Gift Elf 🧝 and the Party Reindeer 🦌, in one Node process with Mastra's default context sharing. A box per LLM call shows the request that really went to the LLM. A three-turn dialog shows what a subagent sees and what gets lost.

**Run.**

```bash
npm run data:reset
npm run demo -w 20-agent-as-tool
```

`npm run start -w 20-agent-as-tool` is the same chat, typed by you. The demo plays this dialog:

```text
🧑 You: What do I have to bring to the celebration at Grandma's?
🎅 Triage: Which celebration do you mean? 🎄 …
🧑 You: Grandma Rosi
🎅 Triage: Bring vanilla crescents and sparkling wine to Grandma Rosi's. 🎄🥂
🧑 You: Do I already have a present for everybody who is there?
🎅 Triage: Not quite! 🎄 You've bought gifts for Mum and Grandma Rosi. Still to buy: Dad (headlamp, idea), …
```

Between the turns, a box per LLM request. Three of them: the Party Reindeer in turn 1, then Triage and the Gift Elf in turn 3.

```text
╭─ Party Reindeer → LLM, request #1
│ openai/gpt-6.1-terra, store: false, tools: listCelebrations, addCelebration, addBringItem
│ [system] You are the Party Reindeer 🦌, in charge of my family celebrations 🎄. …
│ [system] You are Santa's front desk 🎅 for organizing my Christmas. [… as above]
│ [user] What do I have to bring to the celebration at Grandma's?
│ [user] What does the user have to bring to the celebration at Grandma's? If there are multiple possible celebrations, indicate ambiguity.
╰─
╭─ Triage → LLM, request #6
│ …
│ [user] Do I already have a present for everybody who is there?
│ [reasoning] encrypted, 3524 characters
│ [tool call] agent-celebrationAgent({"prompt":"Who is on the guest list for Christmas Eve at Grandma Rosi's? Please provide all names."})
│ [tool result] The guests are **Mum, Dad, Grandma Rosi, Aunt Vroni, and Cousin Max**. 🎄
│   I can't check whether you have presents for them—the gift helper isn't available to me. 🎁
╰─
╭─ Gift Elf → LLM, request #1
│ [system] You are the Gift Elf 🧝, in charge of my Christmas presents 🎁. …
│ [system] You are Santa's front desk 🎅 … [… as above]
│ …
│ [assistant] Bring **vanilla crescents and sparkling wine** to Grandma Rosi's. 🎄🥂
│ [user] Do I already have a present for everybody who is there?
│ [user] For each guest at Christmas Eve at Grandma Rosi's—Mum, Dad, Grandma Rosi, Aunt Vroni, and Cousin Max—does the user already have a bought present? …
╰─
```

The model writes the delegation prompts, so they change between runs.

**Walkthrough.**

1. `shared/src/agents.ts`: the Gift Elf, the Party Reindeer, and Triage's instructions, shared by steps 20 and 21.
   - `description` is what a supervisor sees about a subagent.
   - `store: false`: the provider keeps no Responses state, so the whole context goes over the wire every time. OpenRouter needs it.
2. `20-agent-as-tool/src/main.ts`: Triage and the chat loop.
   - `agents: { giftAgent, celebrationAgent }` turns each subagent into a tool `agent-<key>` with one `prompt` argument, the delegation prompt.
   - Only Triage has a `memory`. No `delegation.messageFilter`: Mastra's default context sharing.
3. `20-agent-as-tool/src/logging-model.ts`: the same model, as an AI SDK model with a custom `fetch` that sees the JSON body after Mastra assembled the context.
4. `20-agent-as-tool/src/print-request.ts`: prints the Responses request, one line per input item. A system prompt printed before shows only its first line.

What a subagent gets on each delegation:

- Its own instructions as the first system message.
- **Triage's instructions as a second system message.** That's why the Party Reindeer says "the gift helper isn't available to me".
- Triage's conversation with you, **without tool calls, tool results, and reasoning**.
- The delegation prompt as the last user message. No history of its own: Mastra passes `lastMessages: false`.

What Triage gets back is only the subagent's final text, as the tool result:

- The subagent's own tool calls (`listCelebrations` with the guest list) never reach Triage's model.
- Turn 2: the Party Reindeer read the guest list but answered only what to bring.
- Turn 3: Triage asks again for the guests and writes them into the Gift Elf's delegation prompt. What Triage leaves out is lost.

**Debug.** Open `src/main.ts` and use **Debug current sample file with argument** with `demo`.

- **Breakpoint 20.1, a turn starts.** `line` is your message. Step over to watch the whole turn run, including all delegations.
- **Breakpoint 20.2, one LLM request.** In `logging-model.ts`. Evaluate `JSON.parse(init.body)` in the Debug Console and expand `input`. In the Call Stack, a subagent's request has Triage's tool execution (`executeToolCall`, `Tool.execute`) about 20 async frames below; no frame is named `agent-celebrationAgent`.
- **Breakpoint 20.3, what a delegation returned.** Expand `result.toolResults[0].payload.result`: `text` went to Triage's model, `subAgentToolResults` holds the subagent's tool calls with their full results. Your code sees them, Triage's model doesn't.

**Try it.** Run `npm run start -w 20-agent-as-tool` and ask:

```text
Who comes to the New Year's Eve party?
Which of them still need a present?
```

- Triage repeats the guests in its answer to you, so the Gift Elf sees them twice: what Triage says to you, every later subagent sees.
- The Gift Elf may still wonder whether the Lissie at the party is the 🐈 on the gift list: it never saw the guest list itself.

**Verify.**

- [ ] Triage asks back which grandma before it answers the first question.
- [ ] Every subagent request starts with two system messages: its own and Triage's.
- [ ] No subagent request contains a `[tool call]` or `[tool result]` of Triage.
- [ ] Triage's requests contain `agent-…` tool calls, but never `listCelebrations` or `listGifts`.
- [ ] The Gift Elf's last user message names the guests.

## Step 21: the same agents over A2A

**Goal.** The Gift Elf and the Party Reindeer move into their own Mastra server and speak A2A. Triage stays a console app and reaches them with Mastra's `A2AAgent`. Both sides print the A2A traffic: agent cards, JSON-RPC messages, `contextId`, task states. No authentication.

**Run.** Two terminals.

```bash
npm run data:reset
npm run server -w 21-a2a
npm run demo -w 21-a2a
```

`npm run triage -w 21-a2a` is the same chat, typed by you. `npm run demo:v1 -w 21-a2a` and `npm run triage:v1 -w 21-a2a` speak A2A 1.0.

Triage's side, first question, and the same exchange with `demo:v1`:

```text
🎅 → celebrationAgent 📇 GET http://localhost:4121/api/.well-known/celebrationAgent/agent-card.json
🎅 → celebrationAgent ⇢ message/send http://localhost:4121/api/a2a/celebrationAgent, A2A 0.3 (no A2A-Version header)
   user message contextId (none, server creates one)
   │ Context:
   │ system: You are Santa's front desk 🎅 for organizing my Christmas.
   │ …
   │ user: [{"type":"text","text":"What do I have to bring to the celebration at Grandma's?","providerOptions":{…}}]
   │ user: What does the user have to bring to the celebration at Grandma's? If the request is ambiguous, say so.
🎅 → celebrationAgent ⇠ task completed taskId bd33caa2-…, contextId 72999011-…
   artifact response.txt:
   │ Which celebration do you mean? 🎄 …
   metadata.execution: tool calls listCelebrations, with their full results
…
🎅 → giftAgent ⇢ SendMessage http://localhost:4121/api/a2a/giftAgent, A2A 1.0
   ROLE_USER message contextId (none, server creates one)
🎅 → giftAgent ⇠ task TASK_STATE_COMPLETED taskId e4f41161-…, contextId dc7e16fe-…
```

The server prints the same messages from its side (`🦌 celebrationAgent ⇢ message/send …`). The agent cards and one message by hand, with the server running:

```bash
npm run cards -w 21-a2a
npm run send -w 21-a2a
```

```text
📇 Gift Elf, A2A 0.3 (default)
{"name":"giftAgent","description":"You are the Gift Elf 🧝, in charge of my Christmas presents 🎁.\nUse your tools …","url":"http://localhost:4121/api/a2a/giftAgent",…,"protocolVersion":"0.3.0",…,"security":[],"securitySchemes":{},…,"skills":[{"id":"listGifts",…},{"id":"setGift",…},{"id":"markBought",…}]}
📇 Party Reindeer, A2A 1.0
{"name":"celebrationAgent",…,"supportedInterfaces":[{"url":"…","protocolBinding":"JSONRPC","protocolVersion":"0.3"},{…,"protocolVersion":"1.0"}]}
📇 The spec's root path: Mastra serves no card there
HTTP 404
```

`send` asks the Gift Elf "Who still needs a present?" with `curl`, in A2A 0.3 (`message/send`) and in 1.0 (`SendMessage`), and prints the raw JSON-RPC responses (about 3 KB each). Look for the task state, the artifact with the answer, and `metadata.execution`.

**Walkthrough.**

1. `21-a2a/src/server.ts`: a Mastra server, started from code.
   - `new Mastra({ agents })` registers the two agents from step 20, unchanged. `MastraServer` from `@mastra/hono` puts all Mastra routes on a Hono app; `serve` from `@hono/node-server` listens. No `mastra dev`, no build.
   - Each agent gets a card at `/api/.well-known/<agentId>/agent-card.json` and an endpoint at `/api/a2a/<agentId>`. Not the spec's `/.well-known/agent-card.json`: one server, several agents.
   - `taskStore: new InMemoryTaskStore()` is required. Without it, every message fails with `Cannot read properties of undefined (reading 'loadWithVersion')`.
   - The card is generated from the agent: `name` is the agent id, `skills` are its tools, and `description` is its **instructions**, so the whole system prompt is public.
2. `21-a2a/src/server-log.ts` and `src/a2a-log.ts`: a Hono middleware in front of Mastra's routes, and the printer both sides share.
3. `21-a2a/src/triage.ts`: Triage from step 20, but `agents` holds two `A2AAgent`s.
   - `url` is the agent card. The card names the endpoint for the messages. `A2AAgent` caches the card.
   - `description` is the tool description Triage's model sees. `A2AAgent` doesn't take it from the card; without it, the model reads "Remote A2A agent at <url>".
   - `protocolVersion: '1.0'` sends the header `A2A-Version: 1.0`. The same server answers both versions. The custom `fetch` prints Triage's side of the traffic.

In the output:

- **One text message per delegation.** `A2AAgent` flattens Triage's context (system prompt included) and the delegation prompt into one text part, with Mastra's message parts as raw JSON.
- **A new `contextId` per delegation.** Triage sends none, the server creates one, and the text carries the whole conversation again. Triage owns the context; the remote agent is stateless. `contextId` and `taskId` go back only to answer an `input-required` task.
- **Task states:** `completed` in 0.3, `TASK_STATE_COMPLETED` in 1.0. The answer is an artifact `response.txt`.
- **Not opaque:** `metadata.execution` of the task holds the remote agent's tool calls with their full results, plus token usage and cost.

**Debug.** Start the server in a terminal. Open `src/triage.ts` and use **Debug current sample file with argument** with `demo`. For the server side instead, stop `npm run server`, run `src/server.ts` with **Debug current sample file** (breakpoint 21.3 is in `src/server-log.ts`), and the demo in a terminal.

- **Breakpoint 21.1, the one A2A message.** Evaluate `JSON.parse(init.body)` in the Debug Console. `params.message.parts[0].text` holds Triage's whole context. No `contextId`.
- **Breakpoint 21.2, what came back.** Expand `result.toolResults`: the remote answer as the delegation's result.
- **Breakpoint 21.3, server side.** Evaluate `JSON.parse(body)`, then `c.req.header('A2A-Version')`: `undefined` for 0.3, `'1.0'` with `demo:v1`.

**Try it.** Continue a remote conversation by hand: send a second message with the `contextId` of the first answer.

```bash
curl -s http://localhost:4121/api/a2a/giftAgent -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"message/send","params":{"message":{"kind":"message","role":"user","messageId":"msg-1","parts":[{"kind":"text","text":"My favourite colour is red. Just say ok."}]}}}'
curl -s http://localhost:4121/api/a2a/giftAgent -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":2,"method":"message/send","params":{"message":{"kind":"message","role":"user","messageId":"msg-2","contextId":"<contextId from the first answer>","parts":[{"kind":"text","text":"What is my favourite colour?"}]}}}'
```

The second task keeps the `contextId`, but the answer is "I don't know your favourite colour yet! 🎄": Mastra uses the `contextId` as the memory thread, and these agents have no memory. Who owns the conversation is your design decision; A2A only carries the ids.

**Verify.**

- [ ] `npm run cards -w 21-a2a` prints both cards and a 404 for the root path.
- [ ] Both terminals show the same `taskId` and `contextId` for each delegation.
- [ ] Every delegation shows `contextId (none, server creates one)` and gets a new `contextId`.
- [ ] `npm run demo:v1 -w 21-a2a` shows `SendMessage`, `ROLE_USER`, and `TASK_STATE_COMPLETED`.
- [ ] The dialog ends with the same answer as in step 20.

## Step 22: A2UI without an agent

**Goal.** Render a gift list from A2UI 1.0 messages written in TypeScript, with no agent and no server. You see structure (components), data (data model), and a catalog with a component of your own. A timer and a button change only the data, and the UI follows.

**Run.**

```bash
npm run web -w 22-a2ui-client
```

Open <http://localhost:5122> and the browser console (F12). The page shows a card with seven gift tags, Lissie 🐈 included, and a countdown that ticks every second. Click **🛒 Send an elf shopping** twice: Dad and Cousin Max get **🎁 bought**, and the summary drops from 4 to 2 presents. A third click finds nothing to buy ("🤷 The elf came back empty-handed: 2 people have no gift idea yet."). The console shows:

```
⬇️ A2UI message {version: '1.0', createSurface: {…}}
⬆️ A2UI action {name: 'go_shopping', surfaceId: 'gift_overview', sourceComponentId: 'shop_button', timestamp: '…', context: {…}}
⬇️ A2UI message {version: '1.0', updateDataModel: {…}}
⬇️ A2UI message {version: '1.0', updateDataModel: {…}}
```

**Walkthrough.** Read the files in `22-a2ui-client/src/` in this order.

1. `surface.ts`: the UI as data.
   - One `createSurface` message carries the components and the initial `dataModel`. v0.9 needed `createSurface`, `updateComponents`, and `updateDataModel`.
   - `components` is a flat list. Children are referenced by id (`child`, `children`), and `root` is the entry point. A property is a literal or a binding `{ '@path': '/countdown' }` into the data model (v0.9: `{ path: … }`).
   - `tags` is a template: `children: { path: '/gifts', componentId: 'gift_tag' }` repeats `gift_tag` per entry of `/gifts`. Relative paths such as `'person'` resolve against the current entry.
   - The button's `action` has an event name and a `context`. The binding in the context is resolved when you click.
   - 1.0 `Text` has only the variants `body` and `caption`. The title is Markdown, which `setMarkdownRenderer` in `main.ts` turns into a heading.
2. `christmas-catalog.ts`: what the client can render.
   - The basic catalog plus `GiftTag`. An agent can only use what is in the catalog. The `catalogId` is a name both sides agree on; nobody downloads anything from that URL.
   - The last argument is an instruction for the LLM. Step 23 puts it into the prompt.
3. `gift-tag.ts`: a component of your own.
   - `GiftTagApi` is the contract: the name in the JSON and a Zod schema of the properties. `DynamicStringSchema` and `DynamicBooleanSchema` accept a literal or a binding.
   - `GiftTagElement` is a Lit element. `this.controller.props` holds the resolved values, so the element never sees a binding. The status (🎁 / 💡 / ❓) is computed in the client: the agent sends data, not looks.
4. `main.ts`: the renderer.
   - `MessageProcessor` holds the state of all surfaces; everything an agent would send goes through `processMessages`. `onSurfaceCreated` mounts an `<a2ui-surface>` per surface. That element is all `@a2ui/lit` adds; the basic components are web components in `@a2ui/web_core`.
   - The timer sends `updateDataModel` for `/countdown` every second. The structure is sent once.
   - `onAction` plays the agent: it gets the action with the resolved context and answers with `updateDataModel` for `/gifts/<index>/bought` and `/summary`.

**Debug.** Chrome DevTools: **Sources**, Ctrl+P, `main.ts`. Vite serves source maps, so you see the TypeScript.

- **Breakpoint 22.1, the structure.** Reload the page. Expand `createSurface.createSurface` in the Scope pane (Module): nine components in `components`, and the seven gifts in `dataModel.gifts`. Resume (F8), and the card appears.
- **Breakpoint 22.2, the action.** Click the button. Expand `action`: `name`, `surfaceId`, `sourceComponentId`, `timestamp`, and `context.gifts`, which is the whole array from `/gifts`, not the binding. In the Console, type `action.context.gifts.filter(g => !g.bought).length`.
- In the **Elements** tab, open `<a2ui-surface>`: seven `<christmas-gift-tag>` elements from one component definition. The surface renders into the light DOM, so the page's CSS reaches it.

**Try it.** In `surface.ts`, add `ribbon: 'gold',` to the `gift_tag` component and save. Vite reloads, the card is gone, and the console says:

```
Validation failed for component 'GiftTag' (gift_tag): root: Unrecognized key(s) in object: 'ribbon'
```

The renderer checks every component against the catalog, so agent-provided UI stays untrusted input. Remove the line again.

**Verify.**

- [ ] The card shows seven gift tags with 🎁, 💡, and ❓, Lissie included.
- [ ] The countdown changes every second, and the console logs no A2UI message for it (the "Lit is in dev mode" warning is expected).
- [ ] Two clicks on the button turn Dad and Cousin Max to 🎁 bought, and the summary says 2 more presents.
- [ ] The console shows one `createSurface` at the start and only `updateDataModel` after each click.

## Step 23: the agent builds the UI

**Goal.** A Mastra agent answers with A2UI it builds itself: a card for one person, an overview for everybody, and a form for a bulk update. The form closes the loop: its button raises an `action`, the agent gets it as a message, calls `setGift` and `markBought`, and answers with a fresh overview.

**Run.** Two terminals.

```bash
npm run data:reset
npm run server -w 23-a2ui-agent
npm run web -w 23-a2ui-agent
```

Open <http://localhost:5123> and click the three suggestions one after the other. In the form, type an idea for Grandma Hilde ("Warm slippers with snowflakes") and Aunt Vroni ("Gingerbread house kit"), check *bought* for Dad, and click the save button. The server terminal shows:

```
👤 What do I have for Mum?
🔧 listGifts({})
🤖 Mum’s gift is a recipe for Christmas cheer! 🍪
🧱 createSurface mum_1 (4 components: Card Column GiftTag Text)
…
🧱 createSurface edit_gifts_1 (10 components: Card Column Text List Row TextField CheckBox Button)
👤 A2UI action from the renderer:
{ "name": "save_gifts", "surfaceId": "edit_gifts_1", "sourceComponentId": "save", "timestamp": "…",
  "context": { "gifts": [ … all seven gifts with the values from the form … ] } }
🔧 listGifts({})
🔧 markBought({"person":"Dad"})
🔧 setGift({"person":"Grandma Hilde","idea":"Warm slippers with snowflakes"})
🔧 setGift({"person":"Aunt Vroni","idea":"Gingerbread house kit"})
🔧 listGifts({})
🤖 Dad’s gift is marked bought, and Hilde and Vroni have new ideas—ho ho hooray! 🎅
🧱 createSurface overview_2 (6 components: Card Column Text List GiftTag)
```

The texts, surface ids, and layouts change between runs. Each answer takes a few seconds. Run `npm run data:reset` again when you're done.

**Walkthrough.**

1. `23-a2ui-agent/src/agent.ts`: how the model learns A2UI.
   - The catalog is the one from step 22, imported from `@session-5/22-a2ui-client/catalog`. `ComponentPruningTransformer` keeps only the ten components a gift UI needs.
   - `A2uiGenerator` from the A2UI agent SDK (`@a2ui/agent`) turns the catalog into a prompt part: format rules plus the JSON schema of every component. `a2ui.promptSnippet` is about 34 KB and goes into every request.
   - `DirectJsonFormatFactory`: the model writes A2UI wire JSON in `<a2ui-json>` tags inside its normal answer. The SDK's default, Express, is a compact DSL that the server compiles to the same JSON, with about half the prompt.
   - The instructions name the three cases and fix the form's contract: data at `/gifts`, inputs bound to `idea` and `bought`, and an action `save_gifts` with the context `{ "gifts": { "@path": "/gifts" } }`. The layout is up to the model.
   - The rules for `save_gifts` exist because of the tools: `setGift` resets `bought`, and nothing can un-buy a present.
2. `23-a2ui-agent/src/server.ts`: transport and validation.
   - One `POST /api/chat`, JSON in and out. A request is `{ text }` or `{ a2ui }` with an A2UI `action` message. The response is `{ text, a2ui: [messages] }`. A2UI needs neither AG-UI nor A2A.
   - An action becomes an ordinary user message with the action as JSON.
   - `a2ui.parseResponse(result.text)` splits the answer into text and A2UI and checks every message against the catalog: known components, required properties, types, children that exist. On an `A2uiError` nothing reaches the browser, and the model gets the error and another try.
   - The conversation lives in `history`, in memory. Restarting the server starts a new conversation.
3. `23-a2ui-agent/web/main.ts`: the client.
   - Same renderer, catalog, and CSS as step 22. One `MessageProcessor` per answer, so surface ids only have to be unique within one answer.
   - Text fields and checkboxes write into the surface's local data model. Nothing goes to the server while you type.
   - `onAction` wraps the action into `{ version: '1.0', action }` and sends it to the same endpoint.

**Debug.** Server side in VS Code: stop `npm run server`, open `23-a2ui-agent/src/server.ts`, and start **Debug current sample file**. Client side in Chrome DevTools: **Sources**, Ctrl+P, `main.ts`.

- **Breakpoint 23.1, the request.** Click a suggestion and expand `request`: `{ text }`. After the save button, it's `{ a2ui: { version: '1.0', action } }`.
- **Breakpoint 23.2, the model's answer.** Look at `result.text`: one sentence, then `<a2ui-json>[…]</a2ui-json>`. Expand `result.toolCalls`. In the Debug Console, type `a2ui.promptSnippet.length` for the size of the catalog prompt, then `a2ui.parseResponse(result.text.replace('"Card"', '"Sleigh"'))` for a component that isn't in the catalog: `A2uiValidationError: Unknown component type 'Sleigh' not found in catalog …`.
- **Breakpoint 23.3, the messages in the browser.** Expand `messages`: one `createSurface` with `components` and `dataModel`, written by the model.
- **Breakpoint 23.4, the form's values.** Click the save button in the form and expand `action.context.gifts`: seven entries with your typed ideas and the checkbox state as booleans, resolved from `/gifts` at the moment of the click.

**Try it.** In `agent.ts`, delete `'GiftTag',` from the pruning list, restart the server, and ask "What do I have for Mum?". The model no longer knows the gift tag and builds the card from basic components, for example `createSurface mum_1 (4 components: Card Column Text)`. Put the line back.

**Verify.**

- [ ] "What do I have for Mum?" shows one card with Mum's gift tag.
- [ ] "Show me all presents" shows all seven gift tags, Lissie included.
- [ ] "I want to change several presents at once" shows a form with a text field and a checkbox per person and a save button.
- [ ] After saving, the server log shows `markBought` for Dad and `setGift` for Grandma Hilde and Aunt Vroni, and a new overview shows their new status.
- [ ] `session-5/data/gifts.json` contains the new ideas, and Dad is `"bought": true`.
- [ ] No `❌ Invalid A2UI` line in the server log. If one shows up, the next line is a second attempt.
