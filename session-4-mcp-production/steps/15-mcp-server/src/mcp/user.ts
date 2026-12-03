import type { ServerContext } from '@modelcontextprotocol/server';

/**
 * The user a tool call works for. It never comes from a tool argument, so a model cannot act for
 * another user. Without authentication, every caller is the same demo user.
 */
export function currentUser(_ctx: ServerContext): string {
  return 'demo@example.com';
}
