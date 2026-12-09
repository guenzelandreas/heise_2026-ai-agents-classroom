<script setup lang="ts">
import { useSlideContext } from '@slidev/client';
import { computed } from 'vue';

// Clicks: 0 = UI from the app, 1 = UI and data from the LLM,
// 2 = UI from a remote agent behind A2A, 3 = routing a user action back.
const { $clicks } = useSlideContext();

const captions = [
  'The client always renders, from its own catalog. Here the app defines the layout and the LLM fills in only the data, like the checklist in the reference repo.',
  'Here the LLM sends structure and data. The client still renders only components from its own catalog.',
  'A remote agent behind A2A creates the UI. The orchestrator forwards it and must avoid surfaceId collisions.',
  'A user action must go back to the agent that owns the surface. The spec doesn’t define that routing; the official orchestrator sample even routes actions with an LLM call.',
];

const step = computed(() => Math.min($clicks.value, captions.length - 1));
const caption = computed(() => captions[step.value]);
const panelClass = (i: number) => ({ off: step.value < i });
const frame = (i: number) => ({
  fill: 'none',
  stroke: step.value === i || (i === 2 && step.value === 3) ? 'var(--active)' : 'var(--line)',
  strokeWidth: 1.5,
});
</script>

<template>
  <div class="diagram">
    <svg viewBox="0 0 1024 380" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <marker id="av-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" style="fill: var(--muted)" />
        </marker>
        <marker id="av-on" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" style="fill: var(--active)" />
        </marker>
      </defs>

      <!-- Panel 1: UI from the app, data from the LLM -->
      <g :class="panelClass(0)">
        <rect x="0" y="0" width="330" height="340" rx="8" :style="frame(0)" />
        <text x="165" y="26" text-anchor="middle" class="t">UI from the app, data from the LLM</text>
        <g class="n"><rect x="15" y="50" width="140" height="54" rx="6" />
          <text x="85" y="75" text-anchor="middle" class="tl" font-weight="600">📦 App code</text>
          <text x="85" y="94" text-anchor="middle" class="ts">fixed layout</text></g>
        <g class="n"><rect x="175" y="50" width="140" height="54" rx="6" />
          <text x="245" y="75" text-anchor="middle" class="tl" font-weight="600">🤖 Agent + LLM</text>
          <text x="245" y="94" text-anchor="middle" class="ts">data only</text></g>
        <path d="M85,104 V246" :class="['e', { on: step === 0 }]" :marker-end="step === 0 ? 'url(#av-on)' : 'url(#av-arrow)'" />
        <path d="M245,104 V246" :class="['e', { on: step === 0 }]" :marker-end="step === 0 ? 'url(#av-on)' : 'url(#av-arrow)'" />
        <text x="93" y="160" class="ts">createSurface,</text>
        <text x="93" y="176" class="ts">updateComponents</text>
        <text x="253" y="160" class="ts">update-</text>
        <text x="253" y="176" class="ts">DataModel</text>
        <g class="n ok"><rect x="15" y="250" width="300" height="60" rx="6" />
          <text x="165" y="276" text-anchor="middle" class="tl" font-weight="600">🖥️ Client renderer</text>
          <text x="165" y="296" text-anchor="middle" class="ts">renders from its own catalog</text></g>
      </g>

      <!-- Panel 2: UI and data from the LLM -->
      <g :class="panelClass(1)">
        <rect x="347" y="0" width="330" height="340" rx="8" :style="frame(1)" />
        <text x="512" y="26" text-anchor="middle" class="t">UI and data from the LLM</text>
        <g class="n"><rect x="412" y="50" width="200" height="54" rx="6" />
          <text x="512" y="75" text-anchor="middle" class="tl" font-weight="600">🤖 Agent + LLM</text>
          <text x="512" y="94" text-anchor="middle" class="ts">structure and data</text></g>
        <path d="M480,104 V246" :class="['e', { on: step === 1 }]" :marker-end="step === 1 ? 'url(#av-on)' : 'url(#av-arrow)'" />
        <path d="M545,246 V108" class="e dash" marker-end="url(#av-arrow)" />
        <text x="472" y="150" text-anchor="end" class="ts">createSurface</text>
        <text x="472" y="166" text-anchor="end" class="ts">updateComponents</text>
        <text x="472" y="182" text-anchor="end" class="ts">updateDataModel</text>
        <text x="553" y="182" class="ts">action</text>
        <g class="n ok"><rect x="362" y="250" width="300" height="60" rx="6" />
          <text x="512" y="276" text-anchor="middle" class="tl" font-weight="600">🖥️ Client renderer</text>
          <text x="512" y="296" text-anchor="middle" class="ts">renders from its own catalog</text></g>
      </g>

      <!-- Panel 3: UI from a remote agent behind A2A -->
      <g :class="panelClass(2)">
        <rect x="694" y="0" width="330" height="340" rx="8" :style="frame(2)" />
        <text x="859" y="26" text-anchor="middle" class="t">UI from a remote agent</text>
        <g class="n"><rect x="709" y="44" width="200" height="46" rx="6" />
          <text x="809" y="66" text-anchor="middle" class="tl" font-weight="600">🧝 Remote Gift Elf</text>
          <text x="809" y="83" text-anchor="middle" class="ts">owns surface "gifts"</text></g>
        <g :class="['n', { on: step === 3 }]"><rect x="709" y="146" width="200" height="46" rx="6" />
          <text x="809" y="168" text-anchor="middle" class="tl" font-weight="600">🎅 Orchestrator</text>
          <text x="809" y="185" text-anchor="middle" class="ts">forwards A2UI</text></g>
        <path d="M770,90 V142" :class="['e', { on: step === 2 }]" :marker-end="step === 2 ? 'url(#av-on)' : 'url(#av-arrow)'" />
        <path d="M770,192 V246" :class="['e', { on: step === 2 }]" :marker-end="step === 2 ? 'url(#av-on)' : 'url(#av-arrow)'" />
        <text x="762" y="121" text-anchor="end" class="ts">A2A</text>
        <text x="762" y="223" text-anchor="end" class="ts">AG-UI</text>
        <path d="M850,246 V196" :class="['e', 'dash', { on: step === 3 }]" :marker-end="step === 3 ? 'url(#av-on)' : 'url(#av-arrow)'" />
        <path d="M850,142 V94" :class="['e', 'dash', { on: step === 3 }]" :marker-end="step === 3 ? 'url(#av-on)' : 'url(#av-arrow)'" />
        <text x="858" y="223" :class="['ts', 'lbl', { on: step === 3 }]">action</text>
        <text x="858" y="121" :class="['ts', 'lbl', { on: step === 3 }]">to whom?</text>
        <g class="n ok"><rect x="709" y="250" width="300" height="60" rx="6" />
          <text x="859" y="276" text-anchor="middle" class="tl" font-weight="600">🖥️ Client renderer</text>
          <text x="859" y="296" text-anchor="middle" class="ts">renders from its own catalog</text></g>
      </g>

      <!-- Orchestrator duties -->
      <g :class="['tag', { on: step === 2, bad: step === 3, hidden: step < 2 }]">
        <rect x="560" y="348" width="464" height="30" rx="5" />
        <text x="792" y="368" text-anchor="middle" class="tl">{{ step === 3 ? 'action routing: not defined by the spec' : 'forward · no surfaceId collisions · route actions back' }}</text>
      </g>
    </svg>
    <div class="caption"><span class="step">{{ step + 1 }}/{{ captions.length }}</span>{{ caption }}</div>
  </div>
</template>
