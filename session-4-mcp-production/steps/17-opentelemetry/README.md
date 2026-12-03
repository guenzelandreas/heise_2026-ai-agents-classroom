# Practice journal

A web API for a musician's practice journal. In session 4 it grows into an MCP server with a SQLite database, OpenTelemetry, and OAuth. `session-4-starter/` is where you start: an Express app that only answers `GET /health`. The folders under `session-4-mcp-production/steps/` hold the same project after each step, and `session-4-mcp-production/storybook.md` describes what each step adds.

## Prerequisites

- Node.js 24. It runs the TypeScript files directly, so there is no build step.
- Docker, for the container image and, from step 17, for `compose.yaml`.

## Commands

```bash
npm ci             # install the exact versions from package-lock.json
npm start          # serve http://127.0.0.1:3000 (PORT and HOST change it)
npm run dev        # the same, restarts when a file changes
npm test           # Vitest
npm run lint       # Biome lint and format check (npm run format fixes what it can)
npm run typecheck  # TypeScript in strict mode
```

`npm start` and `npm run dev` read `.env` if it exists. Copy `.env.example` to `.env` to see every variable the session uses.

```bash
curl http://127.0.0.1:3000/health
```

## Container

```bash
docker build -t practice-journal .
docker run --rm -p 3000:3000 -v practice-data:/data practice-journal
```

The container listens on all interfaces and keeps the database in the volume mounted at `/data`.

## What's in the starter

| Path | What it is |
|---|---|
| `src/main.ts` | Entry point: reads `PORT` and `HOST`, starts the app, stops cleanly on Ctrl+C |
| `src/app.ts` | The Express app (`createApp`) |
| `src/app.test.ts` | Test for `/health` over a real HTTP connection |
| `db/schema.sql` | The database schema for the whole session. The server runs it on every start from step 15 on. |
| `Dockerfile`, `.dockerignore` | Container image on `node:24-alpine`, runs as a non-root user |
| `compose.yaml`, `keycloak/` | Keycloak and the Aspire dashboard, used from step 17 |
| `.env.example` | Every environment variable of the session, by step |
| `biome.json`, `tsconfig.json` | Formatting, linting, and type checking |
