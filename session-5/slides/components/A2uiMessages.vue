<script setup lang="ts">
import { useSlideContext } from '@slidev/client';
import { computed } from 'vue';

// Clicks: 0 = createSurface, 1 = updateComponents, 2 = updateDataModel,
// 3 = action from the renderer, 4 = updateDataModel for one path only.
const { $clicks } = useSlideContext();

const messages = [
  { name: 'createSurface', dir: 'agent → client', body: 'surfaceId: "gifts", catalogId: "…/christmas"' },
  { name: 'updateComponents', dir: 'agent → client', body: 'root, title, tag, btn (flat list with ids)' },
  { name: 'updateDataModel', dir: 'agent → client', body: 'path: "/", value: { person, idea, bought }' },
  { name: 'action', dir: 'client → agent', body: 'name: "mark_bought", context: { person: "Dad" }' },
  { name: 'updateDataModel', dir: 'agent → client', body: 'path: "/bought", value: true' },
];

const captions = [
  'createSurface: a new surface and the catalog its components come from. In 1.0 it can also carry components and data model inline, as in example 22.',
  'updateComponents: a flat list with ids. children reference ids, root is the entry point. Values are bindings, not data.',
  'updateDataModel: a path and a value. The binding {"@path": "/person"} connects structure and data.',
  'The user clicks. The renderer sends an action with its name and the context, bindings resolved.',
  'The agent changes only the data. The structure is not sent again.',
];

const step = computed(() => Math.min($clicks.value, captions.length - 1));
const caption = computed(() => captions[step.value]);
const bought = computed(() => step.value >= 4);
</script>

<template>
  <div class="diagram">
    <svg viewBox="0 0 1024 370" xmlns="http://www.w3.org/2000/svg">
      <!-- Column titles -->
      <text x="0" y="18" class="t">Messages</text>
      <text x="420" y="18" class="t">Structure: components</text>
      <text x="730" y="18" class="t">Data model</text>

      <!-- Messages -->
      <g v-for="(m, i) in messages" :key="i" :class="{ hidden: i > step }">
        <g :class="['tag', { on: i === step }]">
          <rect x="0" :y="32 + i * 66" width="390" height="56" rx="5"
            :style="m.dir === 'client → agent' ? { fill: i === step ? 'var(--active-bg)' : 'var(--ok-bg)', stroke: i === step ? 'var(--active)' : 'var(--ok)' } : {}" />
          <text x="12" :y="54 + i * 66" class="mono" style="font-size: 13.5px; font-weight: 700; fill: var(--ink)">{{ m.name }}</text>
          <text x="380" :y="54 + i * 66" text-anchor="end" class="ts">{{ m.dir }}</text>
          <text x="12" :y="76 + i * 66" class="mono" style="font-size: 11.5px; fill: var(--muted)">{{ m.body }}</text>
        </g>
      </g>

      <!-- Surface frame -->
      <rect x="415" y="30" width="290" height="330" rx="8" style="fill: none; stroke: var(--line); stroke-dasharray: 6 4" />
      <text x="700" y="352" text-anchor="end" class="ts">surface "gifts"</text>

      <!-- Structure -->
      <g :class="{ hidden: step < 1, off: step >= 4 }">
        <g :class="['n', { on: step === 1 }]">
          <rect x="424" y="42" width="274" height="40" rx="5" />
          <text x="436" y="67" class="mono" style="font-size: 12px; fill: var(--ink)"><tspan font-weight="700">root</tspan> Column · [title, tag, btn]</text>
        </g>
        <g :class="['n', { on: step === 1 }]">
          <rect x="424" y="92" width="274" height="40" rx="5" />
          <text x="436" y="117" class="mono" style="font-size: 12px; fill: var(--ink)"><tspan font-weight="700">title</tspan> Text · "My presents"</text>
        </g>
        <g :class="['n', { on: step === 1 }]">
          <rect x="424" y="142" width="274" height="86" rx="5" />
          <text x="436" y="164" class="mono" style="font-size: 12px; fill: var(--ink)"><tspan font-weight="700">tag</tspan> GiftTag <tspan style="fill: var(--muted)">(custom)</tspan></text>
          <text x="446" y="184" class="mono" style="font-size: 11.5px; fill: var(--accent)">person: {"@path": "/person"}</text>
          <text x="446" y="201" class="mono" style="font-size: 11.5px; fill: var(--accent)">idea: {"@path": "/idea"}</text>
          <text x="446" y="218" class="mono" style="font-size: 11.5px; fill: var(--accent)">bought: {"@path": "/bought"}</text>
        </g>
        <g :class="['n', { on: step === 1 || step === 3 }]">
          <rect x="424" y="238" width="274" height="66" rx="5" />
          <text x="436" y="260" class="mono" style="font-size: 12px; fill: var(--ink)"><tspan font-weight="700">btn</tspan> Button · action:</text>
          <text x="446" y="278" class="mono" style="font-size: 11.5px; fill: var(--accent)">event.name: "mark_bought"</text>
          <text x="446" y="295" class="mono" style="font-size: 11px; fill: var(--accent)">context.person: {"@path": "/person"}</text>
        </g>
      </g>

      <!-- Bindings -->
      <g :class="{ hidden: step < 2 || step >= 4 }">
        <path d="M698,180 C710,180 710,62 728,62" class="e dash" style="stroke: var(--accent)" />
        <path d="M698,197 C712,197 712,82 728,82" class="e dash" style="stroke: var(--accent)" />
        <path d="M698,214 C714,214 714,102 728,102" class="e dash" style="stroke: var(--accent)" />
      </g>

      <!-- Data model -->
      <g :class="{ hidden: step < 2 }">
        <g :class="['n', { on: step === 2 || step === 4 }]">
          <rect x="730" y="32" width="290" height="96" rx="5" />
          <text x="742" y="62" class="mono" style="font-size: 12.5px; fill: var(--ink)">"person": "Dad"</text>
          <text x="742" y="82" class="mono" style="font-size: 12.5px; fill: var(--ink)">"idea": "Headlamp"</text>
          <text x="742" y="102" class="mono" style="font-size: 12.5px" :style="{ fill: bought ? 'var(--active)' : 'var(--ink)', fontWeight: bought ? 700 : 400 }">"bought": {{ bought ? 'true' : 'false' }}</text>
        </g>
      </g>

      <!-- Rendered preview -->
      <text x="730" y="160" class="t">Rendered by the client</text>
      <g :class="{ off: step < 2 }">
        <rect x="730" y="172" width="290" height="188" rx="8" style="fill: #ffffff; stroke: var(--line)" />
        <text x="746" y="198" style="font-size: 14px; font-weight: 600; fill: var(--ink)">My presents</text>
        <rect x="746" y="210" width="258" height="82" rx="8" style="fill: #fdf6ec; stroke: #d8b26e; stroke-width: 1.5" />
        <circle cx="764" cy="230" r="5" style="fill: #ffffff; stroke: #d8b26e; stroke-width: 1.5" />
        <text x="780" y="236" style="font-size: 15px; font-weight: 700; fill: var(--ink)">{{ step >= 2 ? '👨 Dad' : '…' }}</text>
        <text x="760" y="258" style="font-size: 13px; fill: var(--muted)">{{ step >= 2 ? 'Headlamp' : '…' }}</text>
        <text x="760" y="280" style="font-size: 13px; font-weight: 600" :style="{ fill: bought ? 'var(--ok)' : 'var(--cost)' }">{{ step < 2 ? '…' : bought ? '🎁 bought' : '💡 idea' }}</text>
        <g>
          <rect x="746" y="306" width="150" height="38" rx="6"
            :style="{ fill: step === 3 ? 'var(--active)' : 'var(--accent)' }" />
          <text x="821" y="330" text-anchor="middle" style="font-size: 13px; font-weight: 600; fill: #ffffff">Mark as bought</text>
          <text x="905" y="330" :class="{ hidden: step !== 3 }" style="font-size: 18px">👆 click</text>
        </g>
      </g>
      <text x="560" y="200" text-anchor="middle" :class="['ts', { hidden: step !== 0 }]">empty surface</text>
    </svg>
    <div class="caption"><span class="step">{{ step + 1 }}/{{ captions.length }}</span>{{ caption }}</div>
  </div>
</template>
