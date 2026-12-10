import { A2uiSurface } from '@a2ui/lit'; // importing it registers the <a2ui-surface> element
import { renderMarkdown } from '@a2ui/markdown-it';
import {
  type ActionPayload,
  type AgentToRendererMessage,
  injectBasicCatalogStyles,
  MessageProcessor,
  setMarkdownRenderer,
} from '@a2ui/web_core/v1_0';
import { christmasCatalog } from './christmas-catalog.ts';
import { createSurface, type Gift, summaryOf, surfaceId } from './surface.ts';
import './style.css';

injectBasicCatalogStyles();
setMarkdownRenderer(renderMarkdown);

// The MessageProcessor is the renderer's state: surfaces, components, data models.
// Everything an agent would send goes through processMessages().
const processor = new MessageProcessor([christmasCatalog], onAction);

function send(message: AgentToRendererMessage): void {
  console.log('⬇️ A2UI message', message);
  processor.processMessages([message]);
}

// 🧝 This page plays the agent: it answers the button's action with a data update.
function onAction(action: ActionPayload): void {
  console.log('⬆️ A2UI action', action);
  // Breakpoint 22.2: inspect action.context.gifts, the resolved value of { "@path": "/gifts" }.
  const gifts = action.context.gifts as Gift[];
  const index = gifts.findIndex((g) => g.idea !== null && !g.bought);
  if (index === -1) {
    const clueless = gifts.filter((g) => g.idea === null).length;
    send(updateDataModel('/summary', `🤷 The elf came back empty-handed: ${clueless} people have no gift idea yet.`));
    return;
  }
  // Only data changes. The structure stays as it is, and the GiftTag bound to /gifts/<index> follows.
  send(updateDataModel(`/gifts/${index}/bought`, true));
  send(updateDataModel('/summary', summaryOf(gifts.map((g, i) => (i === index ? { ...g, bought: true } : g)))));
}

function updateDataModel(path: string, value: unknown): AgentToRendererMessage {
  return { version: '1.0', updateDataModel: { surfaceId, path, value } };
}

// Mount an <a2ui-surface> element for every surface the processor creates.
processor.onSurfaceCreated((surface) => {
  const element = new A2uiSurface();
  element.surface = surface;
  document.querySelector('#surfaces')?.append(element);
});

// Breakpoint 22.1: the createSurface message with the components and the initial data model.
send(createSurface);

// ⏱️ A timer that changes only the data model, once per second.
const christmasEve = new Date(2026, 11, 24, 17, 0);
setInterval(() => {
  const seconds = Math.max(0, Math.floor((christmasEve.getTime() - Date.now()) / 1000));
  const [d, h, m, s] = [
    Math.floor(seconds / 86400),
    Math.floor(seconds / 3600) % 24,
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ];
  processor.processMessages([
    updateDataModel('/countdown', `⏳ ${d} days ${h} h ${m} min ${s} s until the Christkind rings the bell`),
  ]);
}, 1000);
