# AGENTS.md

## Project

PIKA is a local-first AI chat app with a Pokémon pet companion.

- Frontend: React 19, TypeScript, Vite, Tailwind CSS, assistant-ui, Zustand.
- Backend: Hono (`server/`) served by `@hono/node-server`.
- Database: SQLite via `better-sqlite3`, WAL mode, `sqlite-vec` for local RAG.
- The browser calls the llama.cpp / OpenAI-compatible model server directly.
  Hono handles thread history, knowledge, memories, and optional embeddings.
- Model server settings and API keys stay in browser localStorage; chats,
  knowledge, and memories live in SQLite.

## Commands

```bash
pnpm install
pnpm dev          # Vite :5173 + Hono API :8787
pnpm dev:web      # Vite only
pnpm dev:api      # Hono API only
pnpm build        # typecheck + build web and server bundle
pnpm start        # run dist-server/index.js
pnpm test         # Vitest
pnpm lint         # Oxlint
docker compose up --build
```

Focused test:

```bash
pnpm exec vitest run src/lib/llama/sse.test.ts -t "test name"
```

Run `pnpm build && pnpm test` before finishing. `pnpm test` covers pure frontend
modules only; there are no Hono, UI, or e2e tests, so verify API changes with
`curl http://localhost:8787/api/...` or in the app. `pnpm lint` currently emits
non-blocking React warnings; do not introduce new errors.

## Architecture / Quirks

- `pnpm dev` runs Vite and Hono together; Vite proxies `/api` to
  `PIKA_API_URL` (default `http://localhost:8787`). The API process serves
  `/api/*` only; in Docker a single container also runs nginx serving the built
  frontend on port `80` and proxying `/api/` to the local API process.
- Settings persist under localStorage key `llama-chat-settings` (version 5);
  pet state persists under `cola-pet`. Preserve these keys or add migrations.
- The local model URL defaults from `VITE_LLAMA_BASE_URL`; the checked-in
  fallback is a LAN IP. Model servers are called from the browser, so they must
  be reachable from the browser and allow CORS.
- SQLite schema is created idempotently in `server/db.ts`; there is no migration
  framework. Schema changes must also handle existing databases.
- `src/lib/chat-history.ts` bridges assistant-ui threads to the server using
  remote thread IDs directly. The thread/message API is upsert-oriented.
- Knowledge search is vector-only via `sqlite-vec`; there is no FTS fallback.
  Embedding failures return no results. Embeddings are indexed in `sqlite-vec`
  tables named `chunk_vectors_<dimensions>` (backfilled on startup for existing
  chunk embeddings); knowledge uploads are text-like files up to 4 MB (no
  PDF/DOCX parsing).
- Docker uses Node 22 and persists the database at `/data/pika.db`; the Compose
  volume is `pika-data`.

## Layout

- `src/components/chat/` — chat UI, settings, knowledge/memory panels.
- `src/components/pets/` — draggable Pokémon pet layer.
- `src/lib/llama/` — model clients, SSE parsing, prompt assembly.
- `src/lib/chat-history.ts` — assistant-ui thread/history adapter.
- `src/lib/settings-store.ts` — persisted model and feature settings.
- `src/lib/context-sources.ts` — RAG/memory prompt and search metadata.
- `server/index.ts` — Hono API app, health check.
- `server/db.ts` — SQLite schema and row types.
- `server/routes/` — threads, memories, knowledge APIs.
- `server/rag.ts` — chunking, tokenization, AI SDK embeddings, vector search.
- `server/vector-index.ts` — `sqlite-vec` vector tables and search.
- `Dockerfile`, `nginx.conf`, `docker-compose.yml`, `docker-entrypoint.sh` —
  single image running nginx (frontend) + API in one container, persistent
  volume included.

## Conventions

- Keep model/API credentials client-side; never log or persist them server-side.
- Keep the backend usable without embeddings; search returns no excerpts rather
  than falling back to keyword retrieval.
- Match existing UI patterns (shadcn/Base UI, Tabler icons, motion animations).
- Do not add comments unless they explain non-obvious behavior.
- Do not commit unless explicitly asked.

## Temporary Files

- Use `/tmp/opencode/` for temporary scripts, screenshots, test databases, and
  generated artifacts.
- Always remove temporary files after they are no longer needed.
- Do not leave test scripts, images, SQLite databases, or logs in `/tmp/opencode/`.
- Never put temporary artifacts inside the project or commit them.
