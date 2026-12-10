<script setup lang="ts">
import { useSlideContext } from '@slidev/client';
import { computed } from 'vue';

// Clicks: 0 = sign-in, 1 = token to the server agent, 2 = modular monolith,
// 3 = agents across the network, 4 = token passthrough, 5 = token exchange per hop.
const { $clicks } = useSlideContext();

const captions = [
  'The user signs in with OAuth 2.0 / OpenID Connect. The browser client knows the identity.',
  'The server agent receives an access token or a session cookie. The agent knows the identity.',
  'Modular monolith: the identity is known in the HTTP handler and in all layers. No problem.',
  'Agents across the network: every remote agent gets a new HTTP request. The identity must be passed on.',
  'Forward the original access token 1:1: simple, but not good.',
  'Token exchange per hop (RFC 8693): each hop gets its own token for its audience. Clean, but it adds complexity.',
];

const step = computed(() => Math.min($clicks.value, captions.length - 1));
const caption = computed(() => captions[step.value]);
const network = computed(() => step.value >= 3);
const pass = computed(() => step.value === 4);
const exchange = computed(() => step.value === 5);
const netClass = computed(() => ['e', { on: step.value === 3, bad: pass.value, ok: exchange.value }]);
const netMarker = computed(() =>
  exchange.value ? 'url(#if-ok)' : pass.value ? 'url(#if-bad)' : step.value === 3 ? 'url(#if-on)' : 'url(#if-arrow)',
);
</script>

<template>
  <div class="diagram">
    <svg viewBox="0 0 1024 380" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <marker id="if-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" style="fill: #9aa7b5" />
        </marker>
        <marker id="if-on" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" style="fill: var(--active)" />
        </marker>
        <marker id="if-ok" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" style="fill: var(--ok)" />
        </marker>
        <marker id="if-bad" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" style="fill: var(--stop)" />
        </marker>
      </defs>

      <!-- Edges -->
      <path d="M95,166 V80" :class="['e', { on: step === 0 }]" :marker-end="step === 0 ? 'url(#if-on)' : 'url(#if-arrow)'" :marker-start="step === 0 ? 'url(#if-on)' : 'url(#if-arrow)'" />
      <text x="105" y="128" :class="['tl', 'lbl', { on: step === 0 }]">sign-in (OIDC)</text>

      <g :class="{ off: step < 1 }">
        <path d="M180,210 H256" :class="['e', { on: step === 1 }]" :marker-end="step === 1 ? 'url(#if-on)' : 'url(#if-arrow)'" />
        <text x="218" y="236" text-anchor="middle" :class="['ts', 'lbl', { on: step === 1 }]">token</text>
        <text x="218" y="252" text-anchor="middle" :class="['ts', 'lbl', { on: step === 1 }]">or cookie</text>
      </g>

      <g :class="{ off: !network }">
        <path d="M510,170 H600 V142 H716" :class="netClass" :marker-end="netMarker" />
        <path d="M510,280 H600 V282 H716" :class="netClass" :marker-end="netMarker" />
        <text x="660" y="132" text-anchor="middle" class="ts">A2A over HTTP</text>
        <text x="660" y="272" text-anchor="middle" class="ts">A2A over HTTP</text>
      </g>

      <!-- Token exchange with the identity provider -->
      <g :class="{ hidden: !exchange }">
        <path d="M385,116 V48 H184" class="e ok" marker-end="url(#if-ok)" marker-start="url(#if-ok)" />
        <text x="200" y="38" style="fill: var(--ok); font-size: 13px; font-weight: 600">token exchange per hop (RFC 8693)</text>
      </g>

      <!-- Identity provider and browser -->
      <g :class="['n', { on: step === 0 || exchange }]">
        <rect x="10" y="20" width="170" height="58" rx="6" />
        <text x="95" y="45" text-anchor="middle" class="t">🔐 Identity provider</text>
        <text x="95" y="65" text-anchor="middle" class="ts">e.g. Keycloak</text>
      </g>
      <g :class="['n', { on: step === 0 }]">
        <rect x="10" y="168" width="170" height="64" rx="6" />
        <text x="95" y="194" text-anchor="middle" class="t">🧑 Browser client</text>
        <text x="95" y="216" text-anchor="middle" class="ts" style="fill: var(--ok); font-weight: 600">👤 identity known</text>
      </g>

      <!-- Server agent -->
      <g :class="['n', { on: step === 1 || step === 2, off: step < 1 }]">
        <rect x="260" y="120" width="250" height="210" rx="8" />
        <text x="385" y="146" text-anchor="middle" class="t">🎅 Server agent (Triage)</text>
        <text x="385" y="166" text-anchor="middle" class="ts" style="fill: var(--ok); font-weight: 600">👤 identity known</text>
      </g>
      <g :class="{ hidden: step < 2, off: network }">
        <g class="n ok">
          <rect x="278" y="186" width="104" height="58" rx="6" />
          <text x="330" y="210" text-anchor="middle" class="tl" font-weight="600">🦌 Reindeer</text>
          <text x="330" y="230" text-anchor="middle" class="ts">👤 ✓</text>
        </g>
        <g class="n ok">
          <rect x="390" y="186" width="104" height="58" rx="6" />
          <text x="442" y="210" text-anchor="middle" class="tl" font-weight="600">🧝 Gift Elf</text>
          <text x="442" y="230" text-anchor="middle" class="ts">👤 ✓</text>
        </g>
        <text x="385" y="270" text-anchor="middle" class="ts">in-process: RequestContext</text>
        <text x="385" y="288" text-anchor="middle" class="ts">carries the user</text>
      </g>

      <!-- Remote agents -->
      <g :class="{ hidden: !network }">
        <g :class="['n', { on: step === 3, ok: exchange }]">
          <rect x="720" y="110" width="290" height="64" rx="6" />
          <text x="865" y="136" text-anchor="middle" class="t">🦌 Party Reindeer</text>
          <text x="865" y="158" text-anchor="middle" class="ts">own server, behind A2A</text>
        </g>
        <g :class="['n', { on: step === 3, ok: exchange }]">
          <rect x="720" y="250" width="290" height="64" rx="6" />
          <text x="865" y="276" text-anchor="middle" class="t">🧝 Gift Elf</text>
          <text x="865" y="298" text-anchor="middle" class="ts">own server, behind A2A</text>
        </g>
        <!-- Who is the user? -->
        <g :class="{ hidden: step !== 3 }">
          <text x="865" y="96" text-anchor="middle" style="fill: var(--active); font-size: 14px; font-weight: 600">👤 who is the user?</text>
          <text x="865" y="236" text-anchor="middle" style="fill: var(--active); font-size: 14px; font-weight: 600">👤 who is the user?</text>
        </g>
      </g>

      <!-- Passthrough -->
      <g :class="{ hidden: !pass }">
        <text x="555" y="162" text-anchor="middle" style="fill: var(--stop); font-size: 12px; font-weight: 600">same token</text>
        <text x="555" y="272" text-anchor="middle" style="fill: var(--stop); font-size: 12px; font-weight: 600">same token</text>
        <g class="tag bad">
          <rect x="560" y="330" width="450" height="44" rx="5" />
          <text x="785" y="349" text-anchor="middle" class="tl">⚠ wrong audience · too many rights ·</text>
          <text x="785" y="366" text-anchor="middle" class="tl">anyone holding it can replay it everywhere</text>
        </g>
      </g>

      <!-- Exchange result -->
      <g :class="{ hidden: !exchange }">
        <text x="555" y="162" text-anchor="middle" style="fill: var(--ok); font-size: 12px; font-weight: 600">token A</text>
        <text x="555" y="272" text-anchor="middle" style="fill: var(--ok); font-size: 12px; font-weight: 600">token B</text>
        <g class="tag ok">
          <rect x="560" y="330" width="450" height="44" rx="5" />
          <text x="785" y="349" text-anchor="middle" class="tl">each token: one audience, only the rights it needs</text>
          <text x="785" y="366" text-anchor="middle" class="tl">to build, configure, and test for every hop</text>
        </g>
      </g>
    </svg>
    <div class="caption"><span class="step">{{ step + 1 }}/{{ captions.length }}</span>{{ caption }}</div>
  </div>
</template>
