# AGENTS.md

## Project

PIKA is a local-first AI chat web app with a Pokémon pet companion.

- Frontend: React 19, TypeScript, Vite, Tailwind CSS, assistant-ui, Zustand.
- Backend: Hono (`server/`) served by `@hono/node-server`.
- Database: SQLite via `better-sqlite3`, WAL mode, FTS5 for local RAG.
- Persistence: chats, messages, knowledge documents/chunks, and memories live in
  SQLite. Model server settings and API keys stay in browser localStorage.
- Features: local llama.cpp / OpenAI-compatible chat, web search, local RAG,
  long-term memory, context usage, chat export, and draggable pets.

## Commands

```bash
pnpm dev          # Vite + Hono API (web :5173, API :8787)
pnpm dev:web      # Vite only
pnpm dev:api      # Hono API only
pnpm build        # typecheck + build web and server bundle
pnpm start        # run dist-server/index.js
pnpm test         # Vitest
pnpm lint         # Oxlint
docker compose up --build
```

Run `pnpm build && pnpm test` before finishing changes when possible.

## Layout

- `src/components/chat/` — chat UI, settings, knowledge/memory panels.
- `src/components/pets/` — draggable Pokémon pet layer.
- `src/lib/llama/` — model clients, SSE parsing, system prompts.
- `src/lib/chat-history.ts` — assistant-ui thread/history adapter backed by the API.
- `src/lib/settings-store.ts` — persisted model and feature settings.
- `server/index.ts` — Hono app, static hosting, health check.
- `server/db.ts` — SQLite schema and row types.
- `server/routes/` — threads, memories, knowledge APIs.
- `server/rag.ts` — chunking, FTS5 retrieval, optional embeddings.
- `Dockerfile`, `docker-compose.yml` — production image and persistent volume.

## Conventions

- Keep model/API credentials client-side; do not log or persist secrets server-side.
- Keep the backend usable without embeddings; FTS5 is the fallback.
- Match existing UI patterns (shadcn/Base UI, Tabler icons, motion animations).
- Do not add comments unless they are necessary to explain non-obvious behavior.
- Do not commit unless explicitly asked.

## Temporary Files

- Use `/tmp/opencode/` for temporary scripts, screenshots, test databases, and
  generated artifacts.
- Always remove temporary files after they are no longer needed.
- Do not leave test scripts, images, SQLite databases, or logs in `/tmp/opencode/`.
- Never put temporary artifacts inside the project or commit them.
