---
layout: default
class: title-slide
---

# Part 1: LLM protocols

Three industry standards, LLM proxies, and an AG-UI recap

<div class="small">Example 19</div>

---

# Three industry standards for LLM APIs

| Protocol | Endpoint | In one sentence |
|---|---|---|
| **OpenAI Chat Completions** | `POST /v1/chat/completions` | The de facto standard. Almost every provider and proxy speaks it. |
| **OpenAI Responses** | `POST /v1/responses` | OpenAI's newer API with optional server-side state and hosted tools. |
| **Anthropic Messages** | `POST /v1/messages` | Anthropic's API with typed content blocks. |

- The OpenAI Assistants API was shut down on 2026-08-26.
- Chat Completions remains supported. OpenAI recommends Responses for new projects.
- Agent SDKs such as Mastra hide the differences, until you look at the wire.

<!--
Participants know these from sessions 1 to 4. This is a recap to set up the proxy discussion.
-->

---

# Open Responses: a standard that hasn't caught on

<div class="columns">
<div>

### What it is

- An open, provider-neutral spec derived from the Responses API
- Published by OpenAI in early 2026, under the Linux Foundation
- Supporters include Vercel, OpenRouter, Hugging Face, Ollama, and vLLM

</div>
<div>

### Why it matters little so far

- Anthropic and Google are not among the supporters.
- So there are still three wire formats, and your agent SDK still translates.

</div>
</div>

<div class="box">

In this session, the server agent uses the OpenAI Responses API through OpenRouter to **GPT Terra**.

</div>

---

# How the three protocols differ

| | Chat Completions | Responses | Anthropic Messages |
|---|---|---|---|
| **State** | Stateless. The caller sends the full history. | Optionally stateful: `store`, `previous_response_id`, Conversations | Stateless. The caller sends the full history. |
| **Tools** | Function tools, run by the caller | Function tools plus hosted tools that run inside OpenAI | Client tools plus server tools that run at Anthropic |
| **Messages** | `messages[]` with roles; `tool_calls` on the assistant message, results as `role: "tool"` | `input` and `output` are lists of typed items: `message`, `function_call`, `function_call_output`, `reasoning` | `messages[]` of content blocks: `text`, `tool_use`, `tool_result` |
| **Instructions** | `system` or `developer` message | `instructions` or a `developer` message | Top-level `system` parameter |
| **Streaming** | SSE chunks with `choices[].delta` | Typed events, e.g. `response.output_text.delta` | Typed events, e.g. `content_block_delta` |

<!--
The row that matters most for this session is state. Stateless means whoever is in the middle sees everything. Stateful means part of the conversation lives at the provider.
-->

---
clicks: 7
---

# From the web UI to the LLM

<ProtocolFlow />

<!--
Click through slowly. [click] AG-UI between browser and agent. [click] Option a, direct. [click] Option b, a chain of proxies. [click] [click] What a proxy can do. [click] The answer streams back. [click] The guardrail stops the conversation.
-->

---

# LLM proxies: multi-agent-like, without a new protocol

Each proxy layer receives a normal LLM request, can change it, and passes it on to the next layer: another proxy or a real LLM.

<div class="tradeoff">
<div class="gain">

### What you gain

- Add tools and run them in the proxy, invisible to the agent
- Rewrite the system or developer prompt centrally
- Apply guardrails and stop the conversation on a violation
- No new protocol: the agent only sees an LLM endpoint
- Examples: OpenRouter, Bifrost, LiteLLM

</div>
<div class="cost">

### Watch out

- Transparent proxying works for Chat Completions. With Responses, stored state, hosted tools, and background mode get past the proxy or force it to keep its own state.
- Guardrails while streaming: buffer the answer (and lose the latency benefit) or cut the stream mid-answer.
- Parallel guardrails can trip after tokens were spent or tools already ran.

</div>
</div>

<!--
Key message 6. Before you introduce A2A, check whether a layer of LLM proxies gives you what you need.
-->

---

# Seen in this session: Responses through OpenRouter

The agents call `openai/gpt-6.1-terra` with the Responses API through OpenRouter.

<div class="tradeoff">
<div class="cost">

### Default: `store: true`

- Earlier assistant turns go out as item references (`item_reference`): ids of items stored at the provider.
- OpenRouter can't resolve them.

</div>
<div class="gain">

### With `store: false`

- No state at the provider: the whole context goes over the wire every time.
- Reasoning comes back encrypted and travels along with each request, about 3 KB per item.

</div>
</div>

<div class="box">

The proxy point from the previous slide in practice: stored state gets past the proxy, so the proxy forces you back to stateless use.

</div>

<!--
The code is in shared/src/agents.ts (noServerState). In example 20 you see "[reasoning] encrypted, 2992 characters" in the printed requests.
-->

---

# AG-UI recap

<div class="columns">
<div>

- Event-based protocol between a frontend and an agent backend
- AG-UI 1.0 is stable since September 2026
- Mastra speaks AG-UI through `@ag-ui/mastra`

### As seen in example 19

- **The server is stateless.** The client sends the whole history with every run.
- `@ag-ui/mastra` **buffers server tool calls**: the `TOOL_CALL_*` events arrive together, after the tool ran.
- The server sends `TEXT_MESSAGE_CHUNK`. The client expands it into `START`, `CONTENT`, and `END`.

</div>
<div>

```mermaid {scale: 0.8}
sequenceDiagram
  participant B as Web UI
  participant A as Server agent
  B->>A: POST run input, all messages
  A-->>B: RUN_STARTED
  Note over A: the tool runs
  A-->>B: TOOL_CALL_START / ARGS / END
  A-->>B: TOOL_CALL_RESULT
  A-->>B: TEXT_MESSAGE_CHUNK (many)
  A-->>B: RUN_FINISHED (usage)
```

</div>
</div>

<!--
AG-UI was explained in an earlier session. Only recap it. The option streamServerToolCalls of @ag-ui/mastra changes the buffering.
-->

---

# Example 19: one agent, all tools

<div class="columns">
<div>

### Run, in `session-5/`

```bash
npm run data:reset
npm run server -w 19-ag-ui
npm run web -w 19-ag-ui
```

Open <http://localhost:5119> and the Chrome console. Without a browser: `npm run curl -w 19-ag-ui`.

### Ask

- "Which presents did I already buy?"
- "And which of those people come to the New Year party?"

</div>
<div>

### What it is

- **One Mastra agent with all six tools** of gifts and celebrations
- A minimal web page with the AG-UI client

### What to watch

- Every AG-UI event in the console
- The server log: the second run gets 5 messages from the client
- Key message 1: one agent with many tools is often enough

</div>
</div>
