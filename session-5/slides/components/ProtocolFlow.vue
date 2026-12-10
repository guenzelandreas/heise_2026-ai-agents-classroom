<script setup lang="ts">
import { useSlideContext } from '@slidev/client';
import { computed } from 'vue';

// Clicks: 0 = question typed, 1 = AG-UI, 2 = direct LLM, 3 = proxy chain,
// 4 = proxy adds tools, 5 = proxy rewrites prompt, 6 = answer streams back, 7 = guardrail stops.
const { $clicks } = useSlideContext();
const step = computed(() => $clicks.value);

const captions = [
  'The user types a question in the web UI: “Which presents are still missing? 🎁”',
  'AG-UI: the web UI posts the run input to the server agent. Events stream back.',
  'a) The agent calls an LLM directly, over Chat Completions, Responses, or Messages.',
  'b) Or it calls an LLM proxy. Each proxy passes the request on to the next layer: another proxy or a real LLM.',
  'A proxy can add tools to the request and run them itself. The agent never sees these tool calls.',
  'A proxy can rewrite the system or developer prompt and apply guardrails.',
  'The answer streams back through every layer. The agent turns it into AG-UI events for the web UI.',
  'On a guardrail violation, the proxy stops the conversation. The LLM never sees the request. ✋',
];

const caption = computed(() => captions[Math.min(step.value, captions.length - 1)]);
const chainOn = computed(() => step.value >= 3 && step.value <= 5);
const back = computed(() => step.value === 6);
const stopped = computed(() => step.value === 7);
const markerEnd = computed(() => (back.value ? undefined : chainOn.value ? 'url(#pf-arrow-on)' : 'url(#pf-arrow)'));
const markerStart = computed(() => (back.value ? 'url(#pf-arrow-ok)' : undefined));
</script>

<template>
  <div class="diagram">
    <svg viewBox="0 0 1024 370" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <marker id="pf-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" style="fill: #9aa7b5" />
        </marker>
        <marker id="pf-arrow-on" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" style="fill: var(--active)" />
        </marker>
        <marker id="pf-arrow-ok" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" style="fill: var(--ok)" />
        </marker>
      </defs>

      <!-- Question bubble -->
      <g :class="{ hidden: step !== 0 }">
        <rect x="10" y="62" width="230" height="44" rx="10" style="fill: var(--active-bg); stroke: var(--active)" />
        <text x="125" y="89" text-anchor="middle" class="tl">Which presents are still missing? 🎁</text>
        <path d="M60,106 L72,128 L84,106" style="fill: var(--active-bg); stroke: var(--active)" />
      </g>

      <!-- Edges: UI <-> agent -->
      <path d="M160,165 H326" :class="['e', { on: step === 1 }]" :marker-end="step === 1 ? 'url(#pf-arrow-on)' : 'url(#pf-arrow)'" />
      <path d="M330,190 H164" :class="['e', 'dash', { ok: back }]" :marker-end="back ? 'url(#pf-arrow-ok)' : 'url(#pf-arrow)'" />
      <text x="245" y="152" text-anchor="middle" :class="['tl', 'lbl', { on: step === 1 }]" font-weight="600">AG-UI</text>
      <text x="245" y="212" text-anchor="middle" class="ts">← events (SSE)</text>

      <!-- Edge a: agent -> LLM directly -->
      <g :class="{ off: step < 2 || step > 2 }">
        <path d="M490,160 H510 V52 H860" :class="['e', { on: step === 2 }]" :marker-end="step === 2 ? 'url(#pf-arrow-on)' : 'url(#pf-arrow)'" />
        <text x="525" y="42" :class="['tl', 'lbl', { on: step === 2 }]">a) direct: Chat Completions · Responses · Messages</text>
      </g>

      <!-- Edge b: agent -> proxy chain -> LLM -->
      <g :class="{ off: step < 3 }">
        <path d="M490,195 H510 V275 H531" :class="['e', { on: chainOn, ok: back }]" :marker-end="markerEnd" :marker-start="markerStart" />
        <text x="517" y="245" :class="['tl', 'lbl', { on: chainOn }]">b)</text>
        <path d="M675,275 H696" :class="['e', { on: chainOn, ok: back }]" :marker-end="markerEnd" :marker-start="markerStart" />
        <path d="M840,275 H861" :class="['e', { on: chainOn, ok: back, bad: stopped }]" :marker-end="markerEnd" :marker-start="markerStart" />
        <text x="700" y="232" text-anchor="middle" :class="['ts', { hidden: back }]">same LLM protocol on every hop</text>
      </g>

      <!-- Stop marker -->
      <g :class="{ hidden: !stopped }">
        <circle cx="852" cy="275" r="15" style="fill: #fdecea; stroke: var(--stop); stroke-width: 2" />
        <text x="852" y="281" text-anchor="middle" style="fill: var(--stop); font-size: 17px; font-weight: 700">✕</text>
        <text x="939" y="330" text-anchor="middle" style="fill: var(--stop); font-size: 13px; font-weight: 600">violation: stop</text>
      </g>

      <!-- Nodes -->
      <g :class="['n', { on: step === 0 || step === 6 || stopped }]">
        <rect x="10" y="140" width="150" height="70" rx="6" />
        <text x="85" y="170" text-anchor="middle" class="t">🖥️ Agent UI</text>
        <text x="85" y="192" text-anchor="middle" class="ts">web, AG-UI client</text>
      </g>
      <g :class="['n', { on: step === 1 || step === 2 }]">
        <rect x="330" y="140" width="160" height="70" rx="6" />
        <text x="410" y="170" text-anchor="middle" class="t">🤖 Server agent</text>
        <text x="410" y="192" text-anchor="middle" class="ts">Mastra</text>
      </g>
      <g :class="['n', { on: step === 2, off: step !== 2 }]">
        <rect x="864" y="22" width="150" height="60" rx="6" />
        <text x="939" y="48" text-anchor="middle" class="t">🧠 LLM</text>
        <text x="939" y="68" text-anchor="middle" class="ts">e.g. GPT Terra</text>
      </g>
      <g :class="['n', { on: step === 3 || step === 4, off: step < 3 }]">
        <rect x="535" y="245" width="140" height="60" rx="6" />
        <text x="605" y="271" text-anchor="middle" class="t">LLM proxy</text>
        <text x="605" y="291" text-anchor="middle" class="ts">e.g. OpenRouter</text>
      </g>
      <g :class="['n', { on: step === 3 || step === 5 || stopped, off: step < 3 }]">
        <rect x="700" y="245" width="140" height="60" rx="6" />
        <text x="770" y="271" text-anchor="middle" class="t">LLM proxy</text>
        <text x="770" y="291" text-anchor="middle" class="ts">e.g. LiteLLM, Bifrost</text>
      </g>
      <g :class="['n', { on: step === 3, off: step < 3 || stopped }]">
        <rect x="864" y="245" width="150" height="60" rx="6" />
        <text x="939" y="271" text-anchor="middle" class="t">🧠 LLM</text>
        <text x="939" y="291" text-anchor="middle" class="ts">e.g. GPT Terra</text>
      </g>

      <!-- Proxy capabilities -->
      <g :class="['tag', { on: step === 4, hidden: step < 4 }]">
        <rect x="535" y="318" width="140" height="44" rx="5" />
        <text x="605" y="336" text-anchor="middle" class="tl">+ adds tools,</text>
        <text x="605" y="354" text-anchor="middle" class="tl">runs them itself</text>
      </g>
      <g :class="['tag', { on: step === 5, bad: stopped, hidden: step < 5 }]">
        <rect x="700" y="318" width="140" height="44" rx="5" />
        <text x="770" y="336" text-anchor="middle" class="tl">rewrites prompts,</text>
        <text x="770" y="354" text-anchor="middle" class="tl">guardrails</text>
      </g>

      <!-- Streaming back -->
      <g :class="{ hidden: !back }">
        <text x="245" y="128" text-anchor="middle" style="fill: var(--ok); font-size: 12.5px; font-weight: 600">TEXT_MESSAGE_CONTENT …</text>
        <text x="700" y="232" text-anchor="middle" style="fill: var(--ok); font-size: 12.5px; font-weight: 600">← answer streams back</text>
      </g>
    </svg>
    <div class="caption"><span class="step">{{ step + 1 }}/{{ captions.length }}</span>{{ caption }}</div>
  </div>
</template>
