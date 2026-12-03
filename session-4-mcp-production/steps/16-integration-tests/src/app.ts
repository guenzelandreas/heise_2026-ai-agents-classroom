import { localhostHostValidation, localhostOriginValidation } from '@modelcontextprotocol/express';
import express from 'express';
import { type McpDeps, mcpRequestHandler } from './mcp/handler.ts';

export function createApp(deps: McpDeps) {
  const app = express();
  app.disable('x-powered-by');

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Without authentication, only local clients may call MCP: Host and Origin must be localhost.
  app.all('/mcp', localhostHostValidation(), localhostOriginValidation(), mcpRequestHandler(deps));

  return app;
}
