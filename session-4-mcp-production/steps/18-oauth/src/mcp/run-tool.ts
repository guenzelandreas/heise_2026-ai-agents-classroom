import type { CallToolResult, ServerContext } from '@modelcontextprotocol/server';
import { ValidationError } from '../practice/session.ts';
import { withToolSpan } from '../telemetry/tool-span.ts';
import { currentUser } from './user.ts';

/** Every tool call runs through this function, so whatever all tools need belongs here. */
export async function runTool(
  tool: string,
  ctx: ServerContext,
  run: (userId: string) => CallToolResult,
): Promise<CallToolResult> {
  return withToolSpan(tool, ctx, () => handleErrors(tool, () => run(currentUser(ctx))));
}

/** Invalid input becomes a tool error the model can correct; anything else is logged and kept from the model. */
function handleErrors(tool: string, run: () => CallToolResult): CallToolResult {
  try {
    return run();
  } catch (error) {
    if (error instanceof ValidationError) {
      return { isError: true, content: [{ type: 'text', text: error.message }] };
    }
    console.error(`Tool ${tool} failed:`, error);
    return {
      isError: true,
      content: [{ type: 'text', text: `${tool} failed because of a server error. Try again later.` }],
    };
  }
}
