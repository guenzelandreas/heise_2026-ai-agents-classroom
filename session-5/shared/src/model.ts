import type { MastraModelConfig } from '@mastra/core/llm';

// One model for all agents of session 5: GPT Terra over the OpenAI Responses API.
// `api: 'responses'` makes Mastra use POST {url}/responses instead of Chat Completions.
// With OPENROUTER_API_KEY the requests go through OpenRouter, which implements the same API,
// so no OpenRouter SDK is needed. Without it, they go to OpenAI directly with OPENAI_API_KEY.
const viaOpenRouter = Boolean(process.env.OPENROUTER_API_KEY);

export const model = {
  providerId: viaOpenRouter ? 'openrouter' : 'openai',
  modelId: process.env.MODEL_NAME ?? (viaOpenRouter ? 'openai/gpt-6.1-terra' : 'gpt-6.1-terra'),
  url: viaOpenRouter ? 'https://openrouter.ai/api/v1' : 'https://api.openai.com/v1',
  apiKey: viaOpenRouter ? process.env.OPENROUTER_API_KEY : process.env.OPENAI_API_KEY,
  api: 'responses',
} satisfies MastraModelConfig;
