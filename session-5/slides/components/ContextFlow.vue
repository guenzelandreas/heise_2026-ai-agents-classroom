<script setup lang="ts">
import { useSlideContext } from '@slidev/client';
import { computed } from 'vue';

// One state per click (0..11), following the real run of example 20 (npm run demo -w 20-agent-as-tool).
// Each state names the message that travels and the context that the model of one agent sees.
// Texts are shortened; delegation prompts are written by the model and change between runs.
type Kind = 'old' | 'new' | 'removed' | 'system' | 'leak' | 'summary' | 'hot';
type Row = { role: string; text: string; kind: Kind };
type Actor = 'user' | 'triage' | 'celebration' | 'gift';
type State = {
  from: Actor;
  to: Actor;
  via?: Actor;
  label: string;
  message: string;
  viewer: string;
  rows: Row[];
  caption: string;
};

const { $clicks } = useSlideContext();

const U1 = 'What do I have to bring to the celebration at Grandma’s?';
const D1 = 'What to bring at Grandma’s? If several match, say so.';
const R1 = 'Which one? 🎄 Christmas Eve at Rosi’s, Boxing Day at Hilde’s';
const U2 = 'Grandma Rosi';
const D2 = 'The user means Christmas Eve at Rosi’s. What to bring?';
const R2 = 'Bring vanilla crescents and sparkling wine. 🎄🥂';
const U3 = 'Do I already have a present for everybody who is there?';
const D3 = 'Who is on the guest list for Christmas Eve at Rosi’s?';
const R3 = 'Mum, Dad, Grandma Rosi, Vroni, Max. 🎄 I can’t check your…';
const D4 = 'For Mum, Dad, Grandma Rosi, Aunt Vroni, Cousin Max: bought?';
const R4 = 'Bought: Mum, Grandma Rosi. Not yet: Dad, Vroni, Max. 🎁';

const row = (role: string, text: string, kind: Kind = 'old'): Row => ({ role, text, kind });
const triageSys = row('system', 'Triage: “You are Santa’s front desk 🎅 …”', 'system');
const reindeerSys = row('system', 'Party Reindeer: “You are the Party Reindeer 🦌 …”', 'system');
const elfSys = row('system', 'Gift Elf: “You are the Gift Elf 🧝 …”', 'system');
const triageSysLeak = row('system', 'Triage: “You are Santa’s front desk 🎅 …”', 'leak');
const noTriageTools = row('removed', 'Triage’s agent-* tool calls and their results', 'removed');
const call = (d: string) => `agent-celebrationAgent("${d.slice(0, 34)}…")`;
const allCelebrations = 'listCelebrations() → 3 celebrations, with guests and bring lists';

const states: State[] = [
  {
    from: 'user',
    to: 'triage',
    label: '🧑 User → 🎅 Triage',
    message: U1,
    viewer: 'Triage',
    rows: [triageSys, row('user', U1, 'new')],
    caption: 'You always talk to Triage, Santa’s front desk. Its helpers never talk to you.',
  },
  {
    from: 'triage',
    to: 'celebration',
    label: '🎅 Triage → 🦌 Party Reindeer (delegation prompt, shortened)',
    message: D1,
    viewer: 'the Party Reindeer',
    rows: [reindeerSys, triageSysLeak, row('user', U1), row('user', D1, 'new')],
    caption:
      'Triage delegates right away. The Reindeer gets two system messages, its own and Triage’s, then the conversation and the delegation prompt.',
  },
  {
    from: 'celebration',
    to: 'triage',
    label: '🦌 Party Reindeer → 🎅 Triage (final text)',
    message: R1,
    viewer: 'the Party Reindeer',
    rows: [
      reindeerSys,
      triageSysLeak,
      row('user', U1),
      row('user', D1),
      row('tool call', allCelebrations),
      row('assistant', R1, 'new'),
    ],
    caption:
      'The Reindeer reads all celebrations, finds two grandmas, and reports the ambiguity. Only its final text goes back.',
  },
  {
    from: 'triage',
    to: 'user',
    label: '🎅 Triage → 🧑 User',
    message: R1,
    viewer: 'Triage',
    rows: [triageSys, row('user', U1), row('tool call', call(D1)), row('tool result', R1), row('assistant', R1, 'new')],
    caption: 'Triage asks back. Its memory keeps its own agent-* tool call and the subagent’s final text.',
  },
  {
    from: 'user',
    to: 'triage',
    label: '🧑 User → 🎅 Triage',
    message: U2,
    viewer: 'Triage',
    rows: [
      triageSys,
      row('user', U1),
      row('tool call', call(D1)),
      row('tool result', R1),
      row('assistant', R1),
      row('user', U2, 'new'),
    ],
    caption: 'You answer the follow-up question.',
  },
  {
    from: 'triage',
    to: 'celebration',
    label: '🎅 Triage → 🦌 Party Reindeer (delegation prompt, shortened)',
    message: D2,
    viewer: 'the Party Reindeer',
    rows: [
      reindeerSys,
      triageSysLeak,
      row('user', U1),
      noTriageTools,
      row('assistant', R1),
      row('user', U2),
      row('user', D2, 'new'),
    ],
    caption:
      'The Reindeer sees Triage’s user and assistant texts, but none of Triage’s tool calls. It has no memory of its first delegation.',
  },
  {
    from: 'celebration',
    to: 'user',
    via: 'triage',
    label: '🦌 Party Reindeer → 🎅 Triage → 🧑 User',
    message: R2,
    viewer: 'the Party Reindeer',
    rows: [
      reindeerSys,
      triageSysLeak,
      row('user', U1),
      noTriageTools,
      row('assistant', R1),
      row('user', U2),
      row('user', D2),
      row('tool result', 'guests: Mum, Dad, Grandma Rosi, Aunt Vroni, Cousin Max', 'hot'),
      row('assistant', R2, 'new'),
    ],
    caption: 'The guest list is in the Reindeer’s tool result. Its answer covers only what was asked: what to bring.',
  },
  {
    from: 'user',
    to: 'triage',
    label: '🧑 User → 🎅 Triage',
    message: U3,
    viewer: 'Triage',
    rows: [
      triageSys,
      row('user', U1),
      row('tool call', call(D1)),
      row('tool result', R1),
      row('assistant', R1),
      row('user', U2),
      row('tool call', call(D2)),
      row('tool result', R2),
      row('assistant', R2),
      row('user', U3, 'new'),
    ],
    caption: 'Who is there? No model that Triage talks to has the guest list in its context any more.',
  },
  {
    from: 'triage',
    to: 'celebration',
    label: '🎅 Triage → 🦌 Party Reindeer, again (delegation prompt, shortened)',
    message: D3,
    viewer: 'the Party Reindeer',
    rows: [
      reindeerSys,
      triageSysLeak,
      row('user · assistant', 'the texts of turns 1 and 2 (4 messages)', 'summary'),
      noTriageTools,
      row('user', U3),
      row('user', D3, 'new'),
    ],
    caption: 'So Triage has to ask the Party Reindeer again. Context loss costs a round trip.',
  },
  {
    from: 'celebration',
    to: 'triage',
    label: '🦌 Party Reindeer → 🎅 Triage (final text)',
    message: R3,
    viewer: 'the Party Reindeer',
    rows: [
      reindeerSys,
      triageSysLeak,
      row('user · assistant', 'the texts of turns 1 and 2 (4 messages)', 'summary'),
      noTriageTools,
      row('user', U3),
      row('user', D3),
      row('tool call', allCelebrations),
      row('assistant', R3, 'new'),
    ],
    caption:
      '“I can’t check your gift list with the tools available to me.” Triage’s instructions make the Reindeer act a bit like the front desk.',
  },
  {
    from: 'triage',
    to: 'gift',
    label: '🎅 Triage → 🧝 Gift Elf (delegation prompt, shortened)',
    message: D4,
    viewer: 'the Gift Elf',
    rows: [
      elfSys,
      triageSysLeak,
      row('user · assistant', 'the texts of turns 1 and 2 (4 messages)', 'summary'),
      noTriageTools,
      row('user', U3),
      row('user', D4, 'new'),
    ],
    caption: 'The Gift Elf knows the guests only because Triage wrote them into the delegation prompt.',
  },
  {
    from: 'gift',
    to: 'user',
    via: 'triage',
    label: '🧝 Gift Elf → 🎅 Triage → 🧑 User',
    message: R4,
    viewer: 'the Gift Elf',
    rows: [
      elfSys,
      triageSysLeak,
      row('user · assistant', 'the texts of turns 1 and 2 (4 messages)', 'summary'),
      noTriageTools,
      row('user', U3),
      row('user', D4),
      row('tool call', 'listGifts() → 7 people, ideas, bought'),
      row('assistant', R4, 'new'),
    ],
    caption: 'What Triage doesn’t repeat in its own text is gone for every later subagent.',
  },
];

const step = computed(() => Math.min($clicks.value, states.length - 1));
const s = computed(() => states[step.value]);
const involved = (a: Actor) => s.value.from === a || s.value.to === a || s.value.via === a;
const directed = computed((): [Actor, Actor][] =>
  s.value.via
    ? [
        [s.value.from, s.value.via],
        [s.value.via, s.value.to],
      ]
    : [[s.value.from, s.value.to]],
);
const edgeOn = (a: Actor, b: Actor) => directed.value.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
// Is the message on the edge drawn from a to b travelling from a to b?
const forward = (a: Actor, b: Actor) => directed.value.some(([x, y]) => x === a && y === b);
const backward = (a: Actor, b: Actor) => directed.value.some(([x, y]) => x === b && y === a);
const marker = (on: boolean) => (on ? 'url(#cf-arrow-on)' : undefined);

const roleColor: Record<string, string> = {
  system: 'var(--muted)',
  user: 'var(--accent)',
  'user · assistant': 'var(--muted)',
  assistant: 'var(--gain)',
  'tool call': 'var(--cost)',
  'tool result': 'var(--cost)',
  removed: '#9aa7b5',
};

const rowFill: Record<Kind, string> = {
  new: 'var(--active-bg)',
  removed: '#ffffff',
  leak: '#fdecea',
  hot: '#fff8e1',
  old: 'var(--panel)',
  system: 'var(--panel)',
  summary: '#ffffff',
};
const rowStroke: Record<Kind, string> = {
  new: 'var(--active)',
  removed: 'var(--line)',
  leak: 'var(--stop)',
  hot: '#d8a400',
  old: 'var(--line)',
  system: 'var(--line)',
  summary: 'var(--line)',
};
const rowText: Record<Kind, string> = {
  new: 'var(--ink)',
  removed: '#9aa7b5',
  leak: 'var(--stop)',
  hot: 'var(--ink)',
  old: 'var(--ink)',
  system: 'var(--muted)',
  summary: 'var(--muted)',
};
</script>

<template>
  <div class="diagram">
    <svg viewBox="0 0 1024 392" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <marker id="cf-arrow-on" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" style="fill: var(--active)" />
        </marker>
      </defs>

      <!-- Process boundary -->
      <rect x="160" y="20" width="320" height="300" rx="8" style="fill: none; stroke: var(--line); stroke-width: 1.5; stroke-dasharray: 6 4" />
      <text x="320" y="312" text-anchor="middle" class="ts">one Node process</text>

      <!-- Edges -->
      <line x1="122" y1="178" x2="173" y2="178" :class="['e', { on: edgeOn('user', 'triage') }]"
        :marker-end="marker(forward('user', 'triage'))"
        :marker-start="marker(backward('user', 'triage'))" />
      <line x1="270" y1="148" x2="360" y2="98" :class="['e', { on: edgeOn('triage', 'celebration') }]"
        :marker-end="marker(forward('triage', 'celebration'))"
        :marker-start="marker(backward('triage', 'celebration'))" />
      <line x1="270" y1="208" x2="360" y2="258" :class="['e', { on: edgeOn('triage', 'gift') }]"
        :marker-end="marker(forward('triage', 'gift'))"
        :marker-start="marker(backward('triage', 'gift'))" />

      <!-- Actors -->
      <g :class="['n', { on: involved('user') }]">
        <rect x="10" y="150" width="110" height="56" rx="6" />
        <text x="65" y="183" text-anchor="middle" class="t">🧑 User</text>
      </g>
      <g :class="['n', { on: involved('triage') }]">
        <rect x="175" y="150" width="120" height="56" rx="6" />
        <text x="235" y="174" text-anchor="middle" class="t">🎅 Triage</text>
        <text x="235" y="193" text-anchor="middle" class="ts">front desk</text>
      </g>
      <g :class="['n', { on: involved('celebration') }]">
        <rect x="325" y="40" width="150" height="56" rx="6" />
        <text x="400" y="64" text-anchor="middle" class="t">🦌 Party Reindeer</text>
        <text x="400" y="83" text-anchor="middle" class="ts">celebrations</text>
      </g>
      <g :class="['n', { on: involved('gift') }]">
        <rect x="325" y="246" width="150" height="56" rx="6" />
        <text x="400" y="270" text-anchor="middle" class="t">🧝 Gift Elf</text>
        <text x="400" y="289" text-anchor="middle" class="ts">presents</text>
      </g>

      <!-- Current message -->
      <rect x="10" y="332" width="470" height="56" rx="6" style="fill: var(--active-bg); stroke: var(--active)" />
      <text x="22" y="353" class="ts" style="fill: var(--active); font-weight: 600">{{ s.label }}</text>
      <text x="22" y="376" class="tl" style="font-size: 12.5px">“{{ s.message }}”</text>

      <!-- Context panel -->
      <text x="505" y="30" class="t">What {{ s.viewer }}’s model sees</text>
      <g v-for="(r, i) in s.rows" :key="i">
        <rect x="505" :y="44 + i * 34" width="515" height="29" rx="4"
          :style="{
            fill: rowFill[r.kind],
            stroke: rowStroke[r.kind],
            strokeDasharray: r.kind === 'removed' || r.kind === 'summary' ? '4 3' : undefined,
          }" />
        <text x="514" :y="63 + i * 34" class="mono"
          :style="{ fill: r.kind === 'leak' ? 'var(--stop)' : roleColor[r.role], fontSize: r.role.length > 12 ? '10px' : '11.5px', fontWeight: 600 }">{{ r.role }}</text>
        <text x="618" :y="63 + i * 34" class="tl"
          :style="{
            fill: rowText[r.kind],
            textDecoration: r.kind === 'removed' ? 'line-through' : undefined,
            fontStyle: r.kind === 'summary' ? 'italic' : undefined,
            fontSize: '12.5px',
          }">{{ r.text }}</text>
      </g>
    </svg>
    <div class="caption"><span class="step">{{ step + 1 }}/{{ states.length }}</span>{{ s.caption }}</div>
  </div>
</template>
