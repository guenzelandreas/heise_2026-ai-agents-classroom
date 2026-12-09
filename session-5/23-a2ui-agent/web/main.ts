import { A2uiSurface } from '@a2ui/lit'; // importing it registers the <a2ui-surface> element
import { renderMarkdown } from '@a2ui/markdown-it';
import {
  type ActionPayload,
  type AgentToRendererMessage,
  injectBasicCatalogStyles,
  MessageProcessor,
  setMarkdownRenderer,
} from '@a2ui/web_core/v1_0';
import { christmasCatalog } from '@session-5/22-a2ui-client/catalog';
import '@session-5/22-a2ui-client/style.css';
import './style.css';

injectBasicCatalogStyles();
setMarkdownRenderer(renderMarkdown);

type ChatResponse = { text: string; a2ui: AgentToRendererMessage[] };

const chat = document.querySelector('#chat') as HTMLDivElement;
const form = document.querySelector('#ask') as HTMLFormElement;

function bubble(className: string, text: string): HTMLElement {
  const element = document.createElement('div');
  element.className = `bubble ${className}`;
  element.textContent = text;
  chat.append(element);
  element.scrollIntoView({ behavior: 'smooth' });
  return element;
}

// One endpoint for everything: a question as { text }, a click in a surface as an A2UI message.
async function send(request: { text: string } | { a2ui: { version: '1.0'; action: ActionPayload } }): Promise<void> {
  const thinking = bubble('agent thinking', '🧝 The elves are thinking…');
  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });
    if (!response.ok) throw new Error(await response.text());
    const answer = (await response.json()) as ChatResponse;
    console.log('⬇️ A2UI messages', answer.a2ui);
    thinking.remove();
    if (answer.text) bubble('agent', answer.text);
    render(answer.a2ui);
  } catch (error) {
    thinking.textContent = `💥 The sleigh crashed: ${error}`;
  }
}

// 🧩 One MessageProcessor per answer: every answer is a new piece of UI in the chat, and the
// agent's surface ids only have to be unique within one answer.
function render(messages: AgentToRendererMessage[]): void {
  // Breakpoint 23.3: the validated A2UI messages from the server.
  const processor = new MessageProcessor([christmasCatalog], onAction);
  processor.onSurfaceCreated((surface) => {
    const element = new A2uiSurface();
    element.surface = surface;
    chat.append(element);
    element.scrollIntoView({ behavior: 'smooth' });
  });
  processor.processMessages(messages);
}

// 🖱️ A button in a surface raised an action. Its context bindings are already resolved:
// for the bulk form, context.gifts holds what I typed into the fields.
function onAction(action: ActionPayload): void {
  // Breakpoint 23.4: inspect action.context.gifts with the values from the form fields.
  console.log('⬆️ A2UI action', action);
  bubble('user', `🖱️ ${action.name}`);
  void send({ a2ui: { version: '1.0', action } });
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const input = form.elements.namedItem('text') as HTMLInputElement;
  if (!input.value.trim()) return;
  bubble('user', input.value);
  void send({ text: input.value });
  input.value = '';
});

for (const button of document.querySelectorAll<HTMLButtonElement>('#suggestions button')) {
  button.addEventListener('click', () => {
    bubble('user', button.textContent ?? '');
    void send({ text: button.textContent ?? '' });
  });
}
