---
layout: default
class: title-slide
---

# Part 2: Agent as a tool

The modular monolith: several agents, one process

<div class="small">Example 20</div>

---

# Agent as a tool

```mermaid {scale: 0.8}
flowchart LR
  U["🧑 User"] <--> T
  subgraph P["one Node process"]
    T["🎅 Triage<br/>(front desk)"] -->|agent-celebrationAgent| C["🦌 Party Reindeer"]
    T -->|agent-giftAgent| G["🧝 Gift Elf"]
    C --> CT["listCelebrations, addCelebration, addBringItem"]
    G --> GT["listGifts, setGift, markBought"]
  end
```

<div class="columns">
<div>

- Triage has the two specialist agents as tools, nothing else.
- In Mastra: a supervisor agent with `agents: { giftAgent, celebrationAgent }`. Each becomes a tool `agent-<key>` with one argument, `prompt`: the delegation prompt.
- `.network()` is deprecated in favor of supervisor agents.
- No network between the agents: one process, one deployment, one log.

</div>
<div>

<div class="box">

Key message 3: **start with a modular monolith.** Split the task into specialist agents, but keep them in one process.

</div>
</div>
</div>

---
clicks: 11
---

# How context is shared

<ContextFlow />

<!--
This is the real run of example 20 (npm run demo -w 20-agent-as-tool), texts shortened. Mastra 1.88 (listAgentTools, stripParentToolParts). Before the second Reindeer delegation of turn 3, ask: who knows the guests now? Answer: nobody's model. They were only in a tool result. The delegation prompts are written by the model and change between runs.
-->

---

# What each model sees

<div class="columns">
<div class="box">

### A subagent, on every delegation

- **Two system messages:** its own instructions, then Triage's
- Triage's user and assistant texts, **without any tool calls, tool results, or reasoning**
- The delegation prompt, as the last user message
- **No memory of its own**: Mastra passes `lastMessages: false`

</div>
<div class="box">

### Triage's model

- Its conversation with you, kept in its memory
- Its own `agent-*` tool calls with the subagents' **final texts**
- Never the subagents' tool calls, e.g. `listCelebrations` with the guest list
- Unless you set `includeSubAgentToolResultsInModelContext`

</div>
</div>

<div class="cost" style="margin-top: 0.7rem">

**Triage's instructions leak into the subagent.** The Party Reindeer answered: "I can't check your gift list with the tools available to me." It partly acts as the front desk.

</div>

<div class="box">

**Consequence:** whatever Triage doesn't repeat in its own text is gone for later subagents. Here it cost a second delegation to get the guest list.

</div>

<!--
Verified in Mastra 1.88 with the printed requests of example 20. Your code still sees the subagent's tool calls: result.toolResults[0].payload.result.subAgentToolResults (breakpoint 20.3).
-->

---

# An isolated context window in Mastra

| Option | What the subagent gets | What you have to do |
|---|---|---|
| `delegation.messageFilter` returns `[]` | Its instructions and the delegation prompt, nothing else | Set it per subagent, keyed by `primitiveId` |
| Wrap the agent in `createTool` and call `generate(prompt)` | No automatic context | Forward `requestContext` and the abort signal yourself. For multi-turn, give the subagent its own thread. |
| Give the subagent its own `memory` | **Not isolated**: the supervisor's conversation is still passed as `context` | – |

<div class="box">

With isolation, the delegation prompt must contain everything the subagent needs. You trade context noise for the risk of a prompt that forgets something.

</div>

<!--
This is key message 2 again: separate context is a reason for subagents of its own. In Mastra you have to ask for it explicitly.
-->

---

# Comparison: subagents in Claude Code

<div class="columns">
<div class="box">

### Subagent

- Starts with an empty context and gets only its task
- Returns only a summary
- Can't ask the user: `AskUserQuestion` is removed for subagents
- Example: Explore reads many files and returns only what it found

</div>
<div class="box">

### Fork

- Inherits the whole conversation
- Useful when the subtask needs everything said so far

</div>
</div>

- Subagents can nest, three levels by default.
- Code review is a command (`/code-review`) that orchestrates several review agents, not a built-in subagent.

<div class="box">

Claude Code isolates by default. Mastra shares by default. Neither is wrong, but you have to know which one you have.

</div>

<!--
Most participants use Claude Code daily. Use it as the mental model for "separate context".
-->

---

# Identity in one process: no problem

<div class="columns">
<div>

- The HTTP handler knows the user.
- Mastra copies the `RequestContext` (user, token) to subagents automatically.
- Thread and resource ids are deliberately **not** inherited: the subagent doesn't write into the user's thread.

</div>
<div>

```mermaid {scale: 0.72}
flowchart TB
  H["HTTP handler<br/>👤 user known"] --> T["🎅 Triage<br/>RequestContext"]
  T --> C["🦌 Party Reindeer<br/>same RequestContext"]
  T --> G["🧝 Gift Elf<br/>same RequestContext"]
```

</div>
</div>

<div class="box">

Keep this picture in mind for part 4: across the network, this is exactly what you have to rebuild.

</div>

---

# Example 20: Triage and two subagents in one process

<div class="columns">
<div>

### Run, in `session-5/`

```bash
npm run data:reset
npm run demo -w 20-agent-as-tool
```

`npm run start -w 20-agent-as-tool` is the same chat, typed by you.

### What it is

- Triage, Gift Elf, and Party Reindeer in one Node process, Mastra defaults, **no `messageFilter`**
- A custom `fetch` on the model prints **every request that goes to the LLM, per agent**

</div>
<div>

### The dialog

1. "What do I have to bring to the celebration at Grandma's?"
2. "Grandma Rosi"
3. "Do I already have a present for everybody who is there?"

### What to watch

- Two system messages in every subagent request
- No `[tool call]` of Triage in a subagent request
- The second delegation to the Party Reindeer in turn 3
- The guests in the Gift Elf's delegation prompt

</div>
</div>
