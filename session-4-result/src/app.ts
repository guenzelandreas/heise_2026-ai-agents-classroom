import cors from 'cors';
import express from 'express';
import { type AuthConfig, authConfigFromEnv } from './auth/config.ts';
import { protectedResourceMetadata, requireAccessToken } from './auth/middleware.ts';
import { type McpDeps, mcpRequestHandler } from './mcp/handler.ts';

export function createApp(deps: McpDeps, auth: AuthConfig = authConfigFromEnv()) {
  const app = express();
  app.disable('x-powered-by');

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Browser clients such as the MCPJam inspector call from their own origin: CORS allows that and
  // exposes WWW-Authenticate, so they can read the 401 challenge. The localhost-only Host and Origin
  // checks are gone; the bearer token protects /mcp now. Browsers never add it on their own, so a
  // foreign page gets nothing without the user's token.
  app.use(cors({ exposedHeaders: ['WWW-Authenticate'] }));
  app.use(protectedResourceMetadata(auth));
  app.all('/mcp', requireAccessToken(auth), mcpRequestHandler(deps));

  return app;
}
