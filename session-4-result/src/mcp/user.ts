import type { ServerContext } from '@modelcontextprotocol/server';
import { userFrom } from '../auth/user.ts';

/**
 * The user a tool call works for. It never comes from a tool argument, so a model cannot act for
 * another user. It is the email in the caller's verified access token.
 */
export function currentUser(ctx: ServerContext): string {
  return userFrom(ctx.http?.authInfo);
}
