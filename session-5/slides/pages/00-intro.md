# Two agents organize my Christmas

<div class="columns">
<div class="box">

### 🧝 Gift Elf: the gift agent

- The people I give presents to
- Per person: an idea, already bought, or nothing yet
- Recipients include my cat **Lissie** 🐈
- Tools: `listGifts`, `setGift(person, idea)`, `markBought(person)`

</div>
<div class="box">

### 🦌 Party Reindeer: the celebration agent

- Family celebrations: when and where
- Who is there (guest list)
- What I have to bring
- Tools: `listCelebrations`, `addCelebration`, `addBringItem`

</div>
</div>

- 🎅 Triage, Santa's front desk, joins them from part 2. Only for me: no users, no sign-in.
- Both agents read and write the same data folder: `data/gifts.json` and `data/celebrations.json`.
- The same tools appear in every part, so you can concentrate on what changes around them.

<!--
The domain is intentionally trivial. Nobody needs a multi-agent system for a gift list, and that is part of the message. Lissie is real, and she does get a present.
-->

---

# Six key messages

| # | Message |
|---|---|
| 1 | **Multi-agent systems are rarely necessary.** One agent with a good system prompt and many tools goes a long way. |
| 2 | **Multi-agent is not multi-agent.** Specialization and separate context are two different reasons. |
| 3 | **Start with a modular monolith.** Agent as a tool splits a task into specialist agents inside one process. |
| 4 | **Distributing agents over the network is like microservices.** Benefits, but big costs, above all identity. |
| 5 | **Context management is the core problem** of every multi-agent system. |
| 6 | **The base LLM protocols already allow multi-agent-like solutions** with layers of LLM proxies. |

<!--
Come back to this slide at the end. Every part of the session illustrates one or more of these messages.
-->

---

# Multi-agent is not multi-agent

<div class="columns">
<div class="box">

### Specialization

Different roles, prompts, tools, and responsibilities.

- A gift agent and a celebration agent
- Each with its own instructions and its own tools
- Maybe owned by different teams

</div>
<div class="box">

### Separate context

Essentially the same agent delegates subtasks to keep its own context clean.

- Same model, or a cheaper one
- Example: a Claude Code Explore subagent returns its result, not the files it read

</div>
</div>

<div class="box">

**Before you split:** coding agents like Claude Code are one agent with one system prompt and many tools, some of them very generic, such as "run in bash". The more capable the model, the further one agent goes.

</div>

<!--
Ask the audience which of the two reasons applies in their project. Often the honest answer is "neither, we just liked the architecture diagram".
-->

---

# Agenda

| Part | Topic | Example |
|---|---|---|
| 1 | LLM protocols, LLM proxies, AG-UI recap | 19 · one agent, all tools, AG-UI web client |
| 2 | Agent as a tool: the modular monolith | 20 · Triage and two subagents in one process |
| 3 | A2A with agent cards | 21 · the same scenario over A2A |
| 4 | Identity across agents | slides only |
| 5 | A2UI: agents describe UI | 22 · client-only rendering<br>23 · Mastra generates UI and data |

<div class="small">

Step numbers continue from session 4. Every example is finished code: run it, read it, stop it in the debugger. The storybook has the details.

</div>

<!--
Nothing is generated live today: too many topics. The examples are minimal on purpose.
-->
