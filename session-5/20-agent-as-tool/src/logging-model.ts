import { createOpenAI } from '@ai-sdk/openai';
import { model } from '@session-5/shared/model';
import { printLlmRequest } from './print-request.ts';

// The same model as everywhere in session 5 (Responses API, OpenRouter, GPT Terra),
// but as an AI SDK model with a custom `fetch`. Every agent gets its own instance,
// so the log knows which agent sent a request. The fetch sees the exact JSON that
// goes over the wire to the LLM, after Mastra assembled the context.
export function createLoggingModel(agentLabel: string) {
  const provider = createOpenAI({
    baseURL: model.url,
    apiKey: model.apiKey,
    fetch: async (url, init) => {
      if (typeof init?.body === 'string') {
        // Breakpoint 20.2: `JSON.parse(init.body)` is the request this agent sends to the LLM.
        printLlmRequest(agentLabel, JSON.parse(init.body));
      }
      return fetch(url, init);
    },
  });
  return provider.responses(model.modelId);
}
