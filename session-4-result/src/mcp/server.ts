import { McpServer } from '@modelcontextprotocol/server';
import type { Database } from '../practice/database.ts';
import { registerChangePracticeSessions } from './change-practice-sessions.ts';
import { registerFindPracticeSessions } from './find-practice-sessions.ts';
import { registerSummarizePracticeSessions } from './summarize-practice-sessions.ts';

export interface McpDeps {
  db: Database;
}

/**
 * Builds a server with the three practice journal tools. The HTTP handler calls this for every
 * request: the protocol is stateless, and the state lives in the database.
 */
export function buildMcpServer(deps: McpDeps): McpServer {
  const server = new McpServer(
    { name: 'practice-journal', version: '0.1.0' },
    {
      instructions:
        'Keeps the practice journal of a musician: when they practiced, for how long, how well it went, how much fun it was, and notes. Each user only sees their own sessions.',
    },
  );
  registerChangePracticeSessions(server, deps.db);
  registerFindPracticeSessions(server, deps.db);
  registerSummarizePracticeSessions(server, deps.db);
  return server;
}
