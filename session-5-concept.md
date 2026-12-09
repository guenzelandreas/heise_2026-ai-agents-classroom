# Session 5 concept: multi-agent systems, agent SDKs, and protocols

This concept is the basis for building the session 5 material. It records what the trainer and Claude agreed on, plus the fact-check of the technical claims (status 2026-12-09).

## Frame

- Session 5 (2026-12-10), 4 hours. Announced topics: multi-agent foundations and architecture, the Mastra SDK, the AG-UI, A2UI, and A2A protocols.
- Format: **slides with Slidev**, built like the session 1 slides in `session-1-tool-design/` (`slides.md`, `style.css`, `setup/mermaid.ts`): same theme settings, fonts (Inter, JetBrains Mono), colors, layout classes (`columns`, `box`, `tradeoff`/`gain`/`cost`, `small`, `title-slide`), and presenter notes in `<!-- -->` comments. Start by copying `style.css` and `setup/mermaid.ts`.
- Diagrams: Mermaid where a static picture is enough, as in session 1. Animated architecture and data-flow diagrams (a message travelling through AG-UI, proxies, and agents; context growing per agent) as small Vue components with inline SVG that advance with Slidev clicks (`v-click`, `$clicks`), styled with the same CSS variables. Text slides for comparisons and gotchas.
- Code: **finished, deliberately minimal examples, presented as walkthroughs.** Nothing is generated live, because the session has too many topics. Hello-world logic and hello-world tools. The focus is on protocols, on understanding the problems, and on how the parts connect, not on business logic.
- Storybook: a walkthrough storybook like session 1 (Goal, Run, Walkthrough, Debug with breakpoint markers in the code, Try it where it teaches something, Verify). Step numbers continue from session 4, so the examples are steps 19 to 23.
- Theme: **Christmas**. The slides keep the session 1 look; the theme shows in the content (emojis, funny texts in instructions and outputs, e.g. "🎅 3 more presents, then the sleigh can take off!") and in festive CSS for the example web pages.
- Reference: the two-day workshop sample [`rstropek/2026-multi-agent`](https://github.com/rstropek/2026-multi-agent), local copy at `/home/rainer/github/2026-multi-agents`. Too large to reuse as is (five services, Next.js, CopilotKit, evals). Its `AGENTS.md` documents solved traps (A2A client, token forwarding, A2UI over AG-UI, subagent context) and is worth reading before building. It uses A2UI v0.9 and A2A 0.3 (ADK); this session targets current versions.

## Key messages

1. **Multi-agent systems are rarely necessary.** One agent with a good system prompt and many tools (including very generic ones such as "run in bash") goes a long way, and the more capable the model, the further. Best example: coding agents like Claude Code, one agent with one system prompt and many tools.
2. **Multi-agent is not multi-agent.** Two different reasons to use several agents:
   - **Specialization:** different roles, prompts, tools, responsibilities.
   - **Separate context:** essentially the same agent (same or cheaper model) delegates subtasks to keep its own context clean. Example: Claude Code subagents (e.g. an Explore search returns only its result, not the files it read).
3. **Start with a modular monolith.** Agent as a tool splits a big task into specialist agents inside one process. No network.
4. **Distributing agents over the network is like microservices.** It has benefits, but also big costs: the network as an additional failure source, latency, distributed tracing, versioned contracts, and above all **identity**. In one process the user's identity is known in every layer; across the network it must be passed on.
5. **Context management is the core problem of every multi-agent system.** Show the problem, not all solutions.
6. **The base LLM protocols already allow multi-agent-like solutions** (layers of LLM proxies), without the complexity of a new protocol like A2A.

## Domain: organizing my Christmas

Two agents help me organize my Christmas. Only for me: **no users, no authentication**. All agents read and write the **same data folder** with plain JSON files (synchronous `fs`, nothing more).

- 🎁 **Gift agent:** the people I give presents to, whether I have an idea or already bought something, who still needs a present. Tools, e.g. `listGifts`, `setGift(person, idea)`, `markBought(person)`. **My cat is one of the recipients** (name: **Lissie**).
- 🎄 **Celebration agent:** family celebrations, when and where, who is there (guest list), and what I must bring. Tools, e.g. `listCelebrations`, `addCelebration`, `addBringItem`.
- Data: `data/gifts.json` and `data/celebrations.json`, with a small festive seed.

The same tools appear in every part of the session, so the participants recognize them and can concentrate on what changes.

## Part 1: LLM protocols, LLM proxies, AG-UI recap

### Slides

- Recap of the three industry standards: **OpenAI Chat Completions**, **OpenAI Responses**, **Anthropic Messages**.
- **Open Responses** as an attempted standard that has not caught on: an open, provider-neutral spec derived from the Responses API, published by OpenAI in early 2026 under the Linux Foundation. Supporters include Vercel, OpenRouter, Hugging Face, Ollama, vLLM; Anthropic and Google are not among them.
- Text slide: **differences between the three protocols** (state: stateless Chat Completions where the caller sends the full history vs. stateful Responses with `previous_response_id`/Conversations; hosted tools; message and tool-call shapes; system vs. developer prompt; streaming events).
- Animated diagram: **agent UI (web) ⇄ AG-UI ⇄ agent on the server**. The server agent talks to
  - a) an LLM directly over one of the three protocols, or
  - b) an **LLM proxy** (OpenRouter, Bifrost, LiteLLM). Each proxy layer can edit the request (add tools and run them itself, rewrite the system/developer prompt, apply guardrails and stop the conversation on a violation) and passes it on to the next layer: another proxy or a real LLM.
- Short AG-UI recap only (it was explained in an earlier session): event-based protocol between frontend and agent backend, AG-UI 1.0 stable since September 2026.

### Example 1: AG-UI client

- Super simple web UI in TypeScript with the AG-UI client. The trainer shows the AG-UI messages in the Chrome console.
- Server: **one Mastra agent with all tools of both domains** (gifts and celebrations). This already shows key message 1: one agent with many tools is often enough.
- Model: OpenAI Responses API through OpenRouter to **GPT Terra**.

## Part 2: agent as a tool (modular monolith)

### Slides

- Several agents in one process: a **Triage agent** with two subagents as tools (gift agent, celebration agent).
- Animation of **how context is shared** (Mastra 1.88, checked in the source, `listAgentTools`/`stripParentToolParts`):
  - The user always talks to Triage only. A subagent never talks to the user.
  - On every delegation the subagent gets: Triage's conversation **with all tool calls, tool results, and reasoning parts removed**, plus the delegation prompt Triage's model wrote, plus its own instructions.
  - The subagent has **no memory of its own across delegations** (Mastra sets `lastMessages: false`). Multi-turn works because Triage's conversation carries the earlier question and answer.
  - Triage's model sees only the subagent's **final text**, not its tool calls (unless `includeSubAgentToolResultsInModelContext`).
  - Consequence: subagent 2 sees from subagent 1 **only what Triage repeated in its own text**. What Triage left out is lost.
  - Animated flow: user → Triage, Triage asks back, user answers → Triage → subagent 1 (sees the whole context) → Triage → user; user asks a follow-up → Triage → subagent 2 (sees the whole context, including what Triage relayed from subagent 1).
- How to get an **isolated context window** in Mastra:
  - `delegation.messageFilter` returning `[]` (per subagent via `primitiveId`): the subagent sees only its instructions and the delegation prompt.
  - Wrap the agent in `createTool` and call `generate(prompt)` yourself: no automatic context, but forward `requestContext` and the abort signal yourself; for multi-turn give the subagent its own thread.
  - Not isolating: giving the subagent its own `memory`. The supervisor's conversation is still passed as `context`.
  - With isolation, the delegation prompt must contain everything the subagent needs.
- Comparison with Claude Code: a **subagent** starts empty and gets only its task, returns only a summary, and cannot ask the user (`AskUserQuestion` is removed for subagents); a **fork** inherits the whole conversation. Code review is a command (`/code-review`) that orchestrates several review agents, not a built-in subagent. Subagents can nest (three levels by default).
- In one process **identity is no problem**: Mastra copies the `RequestContext` (user, token) to subagents automatically. Thread and resource ids are deliberately not inherited.
- Earlier Mastra versions (1.86, see the reference repo) also passed Triage's instructions as a second system message, and a subagent then sometimes acted as the front desk. Check in 1.88 what the wire shows.

### Example 2: console app

- Triage + gift agent + celebration agent in one Node process, Mastra default behavior, **no `messageFilter`**.
- After every interaction, print **the request that actually goes to the LLM, per agent** (custom `fetch` on the model), so the full context of each agent is clearly visible: system prompts, delegation prompt, which messages are there, and that tool results are missing.
- Dialog that makes the context loss visible, e.g.:
  1. "What do I have to bring to the celebration at Grandma's?" Triage asks back which celebration, then delegates to the celebration agent (bring list, guests).
  2. "Do I already have a present for everybody there?" Triage delegates to the gift agent, which knows the guests only from what Triage relayed.

## Part 3: A2A with agent cards

### Slides

- **Agent Card**: `/.well-known/agent-card.json`, name, description, skills, interfaces, capabilities, `securitySchemes`/`security`, optional signatures, authenticated extended card.
- **Message, task, task lifecycle, artifacts, `contextId`**. Task states in A2A 1.0: `TASK_STATE_SUBMITTED`, `..._WORKING`, `..._COMPLETED`, `..._FAILED`, `..._CANCELED`, `..._REJECTED`, `..._INPUT_REQUIRED`, `..._AUTH_REQUIRED` (lowercase `input-required` is the 0.3 form).
- A2A status: v1.0.1 (2026-05-28), since August 2026 part of the Agentic AI Foundation (AAIF, Linux Foundation), like MCP.
- A2A is for crossing boundaries (other organizations, other tech stacks, independent lifecycles). Interoperability across frameworks: point to the Google ADK agents in the reference repo (no ADK code in this session).
- **Context management questions** (the problem, not all answers):
  - Who manages the context? One shared context window for all agents, or one closed window per agent? Who decides what a remote agent gets to see?
  - What gets lost when the main agent summarizes tasks before handing them on?
  - Is the remote agent a single-turn tool or a participant in a multi-turn conversation?
  - Who may talk to the user? A remote agent has a follow-up question (`INPUT_REQUIRED`): does it get its own channel to the user, or does the main agent relay it, collect the answer, and return it, and how does the remote agent's state survive in the meantime?
  - What A2A offers: `INPUT_REQUIRED` plus `contextId`/`taskId` to continue. The spec does not say how the question reaches a human; the client decides (relay it, answer it itself, ask someone else).
- Two client approaches as a comparison:
  - **A: Mastra `A2AAgent` in `agents`** (used in the example). Checked in the 1.88 source (`messagesToPrompt`): it flattens instructions, Triage's whole context (`Context:\nuser: …\nassistant: …`), and the task into **one A2A text message**, and every delegation opens a **new A2A context**. `contextId` and `taskId` are sent only when resuming after `INPUT_REQUIRED` (mapped to Mastra suspend/resume). Triage owns the context; the remote agent stays stateless.
  - **B: own A2A tool with one `contextId` per chat thread** (slide only, pattern from the reference repo): Triage sends only the new message, the remote agent owns its conversation.
- Distinction from the LLM protocols (part 1): with an LLM API the caller chooses tools and prompt and sees every tool call; with A2A the remote agent is opaque and owns its state, tools, and context. "The caller owns the context" is strictly true only for Chat Completions.

### Example 3: same scenario over A2A

- Same Triage, gift agent, and celebration agent as in example 2, but the two specialist agents run in their **own Mastra server** and Triage reaches them with `A2AAgent`. **No authentication.** Mastra on both sides keeps the code simple.
- `curl` commands for the agent cards.
- Good output on STDOUT that shows the message flow (A2A requests and responses, `contextId`, task states).
- Mastra specifics to show openly: the agent card lives at `/api/.well-known/<agentId>/agent-card.json`, not at the spec's root path; Mastra speaks A2A 0.3 by default and 1.0 with the header `A2A-Version: 1.0`; tasks are kept in memory only.

## Part 4: identity (slides only, no code)

### Slides

- Schematic, animated:
  - Browser client, user signs in with OAuth/OpenID Connect; the client knows the identity.
  - Server agent receives an access token or session cookie; the agent knows the identity.
  - **Modular monolith (agent as a tool):** identity is known in the HTTP handler and in all layers. No problem.
  - **Agents across the network:** the identity must be passed on.
    - Forward the original access token 1:1: simple, but not good (wrong audience, too many rights, anyone holding it can replay it everywhere).
    - **Token exchange per hop (RFC 8693)**: clean, but adds complexity.
- Layer picture: TLS for encryption and OAuth for authentication and trust delegation live **below** AG-UI and A2A.
- Text slide with the gotchas:
  - A2A carries **no identity in its messages**: "Identity information is handled at the protocol layer, not within A2A semantics." Credentials travel in HTTP headers. A2A does have security-related features (auth schemes declared in the agent card incl. OIDC and mTLS, signed cards, authenticated extended card, `AUTH_REQUIRED` for a further credential in the middle of a task), but **passing the user across several hops is not standardized** (only experimental extensions).
  - "On-behalf-of" is Microsoft's term (Entra OBO uses the JWT bearer grant, RFC 7523). The neutral standard is **token exchange, RFC 8693**, with the choice between impersonation and delegation (`act` claim). Keycloak supports standard token exchange since 26.2, internal to internal only.
  - The MCP spec explicitly forbids token passthrough.
  - Mastra: with `server.auth` the agent card is behind authentication too; the generated card declares `securitySchemes: {}` and `security: []` although the server requires a token; `A2AAgent` has only static `headers` per instance, so a per-user token needs an instance per request (e.g. `agents` as a function of `requestContext`); nothing for token exchange is built in.
  - Every piece of this must be built and tested, and every piece can fail. Agents distributed over the network are anything but simple.
- Optional bridge: the reference repo forwards the user's token to an ADK agent behind A2A and documents the gap to RFC 8693.

## Part 5: A2UI

### Slides

- Recap MCP Apps (from an earlier session) and the difference:
  - MCP Apps: the UI is HTML/JS in a sandboxed iframe (an HTML webview, not necessarily a browser). The **MCP client must be the host or UI layer**, because it loads the `ui://` resource and proxies the view's tool calls. With AG-UI that is a middleware in front of the agent (e.g. in the CopilotKit runtime), not the agent itself. An MCP server connected deep inside a backend agent or behind A2A gives the UI no standard signal.
  - A2UI: a **declarative JSON format**, no code travels. The client renders only components from **its own catalog**, with whatever technology suits it (web, mobile, desktop). Still treat agent-provided UI as untrusted input (phishing, XSS through property values, huge layouts).
- **Schematic of the A2UI messages, structure vs. data** (A2UI 1.0, stable since 2026-11-11):
  - `createSurface` (surface and catalog), `updateComponents` (flat component list with ids, `children` by id, entry point `root`), `updateDataModel` (path and value), `deleteSurface`.
  - A binding `{ path: "/x" }` connects structure and data. An agent can update data without resending the structure.
  - Back from the renderer: `action` (user action with context). 1.0 also adds named functions callable in both directions.
- **How A2UI can be used** (second diagram):
  - The client always renders.
  - UI from the app, data from the LLM (fixed layout, as in the reference repo's checklist).
  - UI and data both from the LLM.
  - UI from a remote agent behind A2A, passed through by the orchestrator. The orchestrator must forward it, avoid `surfaceId` collisions, and route user actions back to the owning agent. The spec does not define that routing (the official orchestrator sample even routes actions with an LLM call). Same problem as follow-up questions, in graphical form.
- Transport: A2UI is transport independent. Bindings exist for **AG-UI** (the spec's standard binding), **A2A** (extension `https://a2ui.org/a2a-extension/a2ui/v1.0`, `DataPart` with `application/a2ui+json`), and MCP. So "A2UI sits on top of AG-UI and A2A" is true as a layer picture, but A2UI does not depend on either.

### Example 4: client-only rendering

- A pure client web page that renders a UI defined in TypeScript with an A2UI renderer.
- Content: **overview of the people I give presents to and the presents I have**, my cat included.
- A **custom component** from a custom catalog, e.g. a gift tag with name, emoji, and status (🎁 bought, 💡 idea, ❓ nothing yet).
- Shows structure vs. data: a change is only an `updateDataModel`.

### Example 5: Mastra generates UI and data

- Web client with Mastra on the server. The LLM builds a fitting UI depending on how I ask:
  - About one person ("What do I have for Mum?"): a nice card.
  - For an overview ("Show me all presents"): a nice overview.
  - For a bulk update ("I want to change several presents at once"): an input form with fields per person and a save button.
- The form needs the **round trip**: input fields bound to data model paths, the button raises an `action` with the entered values, the client sends it to the server, the server hands it to the agent as a message, the agent calls `setGift`/`markBought` and answers, e.g. with a fresh overview. Without the round trip it would only be "nice rendering".
- Same renderer as example 4.

## Tech stack

- **TypeScript everywhere, `strict`.** Node 24 runs `.ts` files directly (type stripping, `erasableSyntaxOnly`), as in the earlier sessions; `tsc --noEmit` for type checks.
- **Biome** for linting and formatting, configured like `session-4-starter/biome.json` (2 spaces, line width 120, single quotes, recommended rules, organize imports), once at the workspace root.
- **One npm workspace with a subproject per part** (see layout below). Shared versions and tooling at the root, each subproject with its own `package.json` and scripts.
- Mastra (`@mastra/core` 1.88.0 is current on 2026-12-09). `RuntimeContext` is called `RequestContext` since v1; `.network()` is deprecated in favor of supervisor agents (`agents`).
- LLM: OpenAI Responses API through OpenRouter, model **GPT Terra** (`openai/gpt-6.1-terra`, override with `MODEL_NAME`). Key from the repository's root `.env`, as in the earlier sessions.
- AG-UI client for examples 1 and possibly 5; Mastra's AG-UI support comes through `@ag-ui/mastra`.
- Web pages with Vite, no framework unless the A2UI renderer needs one. No CopilotKit, no Next.js.

## Repository layout

```text
session-5/
  package.json          workspaces, root scripts (lint, typecheck, slides)
  biome.json
  tsconfig.base.json    strict settings, extended by every subproject
  storybook.md
  data/                 gifts.json, celebrations.json (seed, reset script)
  slides/               Slidev: slides.md, style.css, setup/, components/
  shared/               the two agents' tools and the JSON data access
  19-ag-ui/             example 1: Mastra agent + AG-UI web client
  20-agent-as-tool/     example 2: console app, Triage + two subagents
  21-a2a/               example 3: two A2A servers + Triage client, curl scripts
  22-a2ui-client/       example 4: client-only A2UI page, custom component
  23-a2ui-agent/        example 5: Mastra server generates A2UI + web client
```

Part 4 (identity) has slides only, so it has no subproject.

## Fact-check notes for the wording

Results of the research on 2026-12-09. Use them to keep the slides precise.

- Responses API layering: transparent proxying works for Chat Completions. With Responses, stored state (`store: true`, `previous_response_id`, Conversations), hosted tools (run inside OpenAI, the proxy never sees them), and background mode get past the proxy or force it to keep its own state.
- Guardrails while streaming: a proxy either buffers (losing the latency benefit) or cuts the stream mid-answer. Parallel guardrails (OpenAI Agents SDK default) can trip after tokens were spent or tools already ran.
- The OpenAI Assistants API was shut down on 2026-08-26. Chat Completions remains supported; Responses is recommended for new projects.
- MCP Apps: stable extension `io.modelcontextprotocol/ui`, spec revision 2026-01-26, core MCP 2026-07-28. OpenAI recommends MCP Apps for ChatGPT apps.
- A2UI and MCP Apps can be combined (Google post 2026-06-17): A2UI over MCP, MCP Apps inside A2UI components, an A2UI renderer inside an MCP App.

## Open points

Verify while building:

- Starting a minimal Mastra server for the A2A agents (`mastra dev` or programmatic).
- `A2AAgent` against a Mastra A2A server: works with 0.3 default, and with 1.0 via header?
- Whether Mastra 1.88 still passes Triage's instructions as a system message to subagents.
- Which A2UI renderer supports A2UI 1.0 and custom catalogs (`@a2ui/lit` vs. `@a2ui/react`, both 0.17.0 on npm).
- A2UI lists with a template over a data path, with input fields per row, in the chosen renderer.
- How an action's `context` resolves bound values at send time in A2UI 1.0.
- How the LLM produces valid A2UI (catalog in the prompt or as output schema, via a tool or structured output) and server-side validation before sending. Whether GPT Terra builds the bulk-update form reliably.
- Transport for example 5: plain HTTP with A2UI messages, or the AG-UI client from example 1 with `@ag-ui/a2ui-middleware`.

Decide with the trainer:

- Whether the layout and step numbers above fit.

## Build status (2026-12-09)

Built in `session-5/` by subagents, reviewed by Claude. Not committed.

- Workspace: root `package.json` (workspaces `shared`, `slides`, `[0-9][0-9]-*`), `biome.json`, `tsconfig.base.json`, `.gitignore` (`data/*.json`). `npm run data:reset` copies `data/seed/` to `data/`. Cat: **Lissie**.
- `shared/`: tools (keys = tool names the model sees), data access, `agents.ts` (Gift Elf 🧝, Party Reindeer 🦌, Triage instructions, `store: false`), `model.ts` (OpenRouter with `OPENROUTER_API_KEY`, else OpenAI directly with `OPENAI_API_KEY`, both tested).
- 19 AG-UI (`node:http` + `@ag-ui/mastra`, Vite page with console log), 20 agent as tool (per-agent logging fetch via `@ai-sdk/openai`), 21 A2A (one Mastra server on 4121 via `@mastra/hono`, `A2AAgent` client, 0.3 and 1.0), 22 A2UI client (`@a2ui/lit` 0.17, GiftTag), 23 A2UI agent (plain HTTP, `@a2ui/agent` 0.3 for prompt + validation).
- Verified findings (now in slides and storybook): subagents get Triage's instructions as a second system message (1.88); in the demo Triage re-delegates for the guest list because it was only in a tool result; Mastra A2A needs a `taskStore`, publishes instructions as card `description`, leaks tool calls in `metadata.execution`; `A2AAgent` ignores the card description; A2UI 1.0 bindings are `{"@path"}`; zod 3 vs 4 clash in A2UI packages.
- `storybook.md` (434 lines): assembled from per-step drafts, tested by a fresh subagent as a participant (no blockers; findings fixed, incl. the step 19 text-buffer bug), shortened by a Fable pass. Drafts removed; screenshots live in `slides/public/`.
- Slides: 50 slides, 5 animated Vue components, aligned with the real runs; PDF export `slides/multi-agent.pdf` (gitignored).
- README links `session-5/`. Not committed.
