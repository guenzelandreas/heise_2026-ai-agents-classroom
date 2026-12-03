import { toNodeHandler } from '@modelcontextprotocol/node';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { buildMcpServer, type McpDeps } from './server.ts';

export type { McpDeps } from './server.ts';

/**
 * Express handler for the MCP endpoint (Streamable HTTP, protocol 2026-07-28 only). Every request
 * gets a fresh server; legacy: 'reject' turns away clients that only speak the 2025 protocol.
 */
export function mcpRequestHandler(deps: McpDeps) {
  return toNodeHandler(createMcpHandler(() => buildMcpServer(deps), { legacy: 'reject' }));
}
