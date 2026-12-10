import { createServer } from 'node:http';
import { A2uiError, type AgentToRendererMessage, type RendererToAgentMessage } from '@a2ui/agent';
import { a2ui, giftAgent } from './agent.ts';

// The whole transport: one POST endpoint, JSON in, JSON out. A2UI does not need more.
// Request:  { "text": "Show me all presents" }  or  { "a2ui": { "version": "1.0", "action": {...} } }
// Response: { "text": "...", "a2ui": [<A2UI messages for the renderer>] }
type ChatRequest = { text?: string; a2ui?: RendererToAgentMessage };
type ChatResponse = { text: string; a2ui: AgentToRendererMessage[] };

// One conversation, kept in memory: it's only me organizing my Christmas.
const history: ({ role: 'user'; content: string } | { role: 'assistant'; content: string })[] = [];

async function chat(request: ChatRequest): Promise<ChatResponse> {
  // 🖱️ A user action becomes an ordinary user message for the agent.
  const content =
    request.a2ui && 'action' in request.a2ui
      ? `A2UI action from the renderer:\n${JSON.stringify(request.a2ui.action, null, 2)}`
      : (request.text ?? '');
  console.log(`\n👤 ${content}`);
  history.push({ role: 'user', content });

  for (let attempt = 1; ; attempt++) {
    const result = await giftAgent.generate(history);
    for (const call of result.toolCalls) {
      console.log(`🔧 ${call.payload.toolName}(${JSON.stringify(call.payload.args)})`);
    }
    history.push({ role: 'assistant', content: result.text });
    try {
      // ✅ Validate before anything reaches the browser: JSON shape, known components, required
      // properties, children that exist, a root per surface. Throws an A2uiError otherwise.
      // Breakpoint 23.2: result.text is the model's answer with the <a2ui-json> block.
      const parts = a2ui.parseResponse(result.text);
      const text = parts.flatMap((p) => (p.type === 'text' ? [p.text.trim()] : [])).join('\n');
      const messages = parts.flatMap((p) => (p.type === 'a2ui' ? p.a2ui : []));
      console.log(`🤖 ${text}`);
      console.log(`🧱 ${messages.map(describe).join(', ') || 'no A2UI'}`);
      return { text, a2ui: messages };
    } catch (error) {
      if (!(error instanceof A2uiError) || attempt === 3) throw error;
      // ❌ Invalid UI never reaches the client. The model gets the error and tries again.
      console.log(`❌ Invalid A2UI (attempt ${attempt}): ${error.message}`);
      history.push({
        role: 'user',
        content: `Your A2UI was rejected: ${error.message}\nSend the whole answer again, fixed.`,
      });
    }
  }
}

function describe(message: AgentToRendererMessage): string {
  if ('createSurface' in message) {
    const { surfaceId, components = [] } = message.createSurface;
    return `createSurface ${surfaceId} (${components.length} components: ${[...new Set(components.map((c) => c.component))].join(' ')})`;
  }
  return Object.keys(message).find((k) => k !== 'version') ?? 'unknown';
}

createServer(async (req, res) => {
  if (req.method !== 'POST' || req.url !== '/api/chat') {
    res.writeHead(404).end();
    return;
  }
  try {
    let body = '';
    for await (const chunk of req) body += chunk;
    const request = JSON.parse(body) as ChatRequest;
    // Breakpoint 23.1: the request from the browser, either { text } or { a2ui } with an action.
    const response = await chat(request);
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(response));
  } catch (error) {
    console.error('💥', error);
    res.writeHead(500, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: String(error) }));
  }
}).listen(4123, () => console.log('🎅 Gift agent with A2UI on http://localhost:4123/api/chat'));
