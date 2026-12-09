import { HttpAgent } from '@ag-ui/client';

// The AG-UI client: it holds the conversation (messages, state) and sends all of it
// with every run. `/agent` goes through Vite's proxy to the server on port 4119.
const agent = new HttpAgent({ url: '/agent' });

const chat = document.querySelector('#chat') as HTMLOListElement;
const form = document.querySelector('#form') as HTMLFormElement;
const input = document.querySelector('#input') as HTMLInputElement;
const button = form.querySelector('button') as HTMLButtonElement;

function bubble(className: string, text: string): HTMLLIElement {
  const li = document.createElement('li');
  li.className = className;
  li.textContent = text;
  chat.append(li);
  li.scrollIntoView({ behavior: 'smooth' });
  return li;
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text) return;
  input.value = '';
  button.disabled = true;

  bubble('user', text);
  agent.addMessage({ id: crypto.randomUUID(), role: 'user', content: text });
  let answer: HTMLLIElement | undefined;

  // Breakpoint 19.3: `agent.messages` is everything the next run sends to the server.
  await agent.runAgent(
    {},
    {
      // The RunAgentInput is what goes over the wire: threadId, runId, ALL messages, state, tools.
      onRunInitialized: ({ input }) => {
        console.group(`🎅 AG-UI run ${input.runId}`);
        console.log('%cRunAgentInput (POST body)', 'color: #f6c453; font-weight: bold', input);
      },
      // Every event of the stream, in order. Expand one to see its fields.
      onEvent: ({ event }) => {
        console.log(`%c${event.type}`, 'color: #2ecc71; font-weight: bold', event);
      },
      onTextMessageStartEvent: () => {
        answer = bubble('assistant', '');
      },
      // Breakpoint 19.4: a chunk of the answer arrives. `textMessageBuffer` is the text before this chunk, `event.delta` the chunk.
      onTextMessageContentEvent: ({ event, textMessageBuffer }) => {
        if (answer) answer.textContent = textMessageBuffer + event.delta;
      },
      onToolCallEndEvent: ({ toolCallName, toolCallArgs }) => {
        bubble('tool', `🔧 ${toolCallName}(${JSON.stringify(toolCallArgs)})`);
      },
      onRunFailed: ({ error }) => {
        bubble('assistant', `💥 The sleigh crashed: ${error.message}`);
      },
      onRunFinalized: ({ messages }) => {
        console.log('%cmessages after the run', 'color: #f6c453; font-weight: bold', messages);
        console.groupEnd();
        button.disabled = false;
        input.focus();
      },
    },
  );
});
