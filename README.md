# PIKA

PIKA is a local-first AI chat UI with a Pokémon companion. It talks to a local
llama.cpp server or any OpenAI-compatible API, and now ships with a Hono + SQLite
backend for chat history, local RAG, and long-term memory.

## Features

- Chat with local llama.cpp models or hosted OpenAI-compatible APIs.
- Streaming responses, reasoning traces, syntax-highlighted code, token stats,
  and context usage.
- Server-side chat history stored in SQLite.
- Local knowledge base: upload text/Markdown/code/CSV/JSON/HTML or paste notes.
- Local RAG with SQLite FTS5, plus optional semantic retrieval when an
  OpenAI-compatible embedding server is configured.
- Long-term memory with pinning and per-message retrieval.
- Web search with DuckDuckGo/Brave via Jina Reader, including the active query
  and live source citations.
- Pokémon companions with drag, reactions, and app-state animations.
- Responsive UI, dark/light themes, chat export.

## Stack

- React 19 + TypeScript + Vite + Tailwind CSS
- Hono + `@hono/node-server`
- SQLite via `better-sqlite3` (WAL mode, foreign keys, FTS5)
- Docker multi-stage image

## Quick start

```bash
pnpm install
pnpm dev
```

- Web UI: http://localhost:5173
- API: http://localhost:8787

`pnpm dev` starts Vite and the Hono API together. Vite proxies `/api` to the
backend. Point the app at your llama.cpp server in **Settings → Local**, or use
an external provider in **Settings → External**.

The API can also be run separately:

```bash
pnpm dev:api
pnpm dev:web
```

## Docker

Build and run with Compose (persistent SQLite volume included):

```bash
docker compose up --build
```

Open http://localhost:8787. The database lives in the `pika-data` volume at
`/data/pika.db`.

Plain Docker:

```bash
docker build -t pika .
docker run -d --name pika \
  -p 8787:8787 \
  -v pika-data:/data \
  -e PIKA_DB_PATH=/data/pika.db \
  pika
```

Production notes:

- PIKA serves the built frontend and API from one container on port `8787`.
- There is no authentication yet. Run it on a trusted network or put it behind a
  reverse proxy with auth.
- The browser talks directly to your llama.cpp/API server, so that server must be
  reachable from the browser.

## Embeddings (optional)

By default RAG uses SQLite FTS5 keyword retrieval. For semantic retrieval, point
PIKA at an OpenAI-compatible embeddings endpoint:

```bash
PIKA_EMBEDDING_BASE_URL=http://localhost:8080/v1 \
PIKA_EMBEDDING_MODEL=nomic-embed-text \
PIKA_EMBEDDING_API_KEY= \
pnpm dev:api
```

With Docker, uncomment the embedding variables in `docker-compose.yml`. To reach
an embedding server on the host, use `http://host.docker.internal:<port>/v1`
(the Compose file already adds the host gateway mapping).

Existing documents only get embeddings when they are added or re-uploaded.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `PIKA_PORT` | `8787` | API / production server port |
| `PIKA_HOST` | `0.0.0.0` | Bind address |
| `PIKA_DB_PATH` | `./data/pika.db` | SQLite database file |
| `PIKA_CORS_ORIGIN` | unset | Optional CORS origin; cross-origin API access is disabled by default |
| `PIKA_EMBEDDING_BASE_URL` | unset | OpenAI-compatible embeddings base URL |
| `PIKA_EMBEDDING_MODEL` | unset | Embedding model ID |
| `PIKA_EMBEDDING_API_KEY` | unset | Embedding API key |
| `PIKA_EMBEDDINGS` | `on` | Set to `off` to force FTS-only retrieval |
| `PIKA_API_URL` | `http://localhost:8787` | Vite dev proxy target |
| `VITE_API_BASE_URL` | same origin | Override frontend API base URL |

Model server URLs and API keys are still configured in the browser and stored in
local storage. They are sent only to the selected model server.

## Data and API

SQLite stores:

- `threads` and `messages` — chat history
- `documents`, `chunks`, `chunks_fts` — local knowledge and retrieval index
- `memories` — long-term facts/preferences

Main API routes:

- `GET /api/health`
- `GET/PUT/PATCH/DELETE /api/threads`, `/api/threads/:id`
- `GET/PUT/DELETE /api/threads/:id/messages`
- `GET/POST/PATCH/DELETE /api/memories`
- `GET /api/memories/context?q=...`
- `GET/POST/DELETE /api/knowledge/documents`
- `POST /api/knowledge/search`

## Scripts

```bash
pnpm dev         # Vite + Hono API
pnpm build       # Typecheck, build web + server bundle
pnpm start       # Run the production server (requires pnpm build)
pnpm test        # Vitest
pnpm lint        # Oxlint
```

## Security

- Local and external API keys are encrypted at rest with AES-GCM. The
  non-extractable encryption key lives in IndexedDB. Encryption requires a
  secure browser context (`localhost` or HTTPS); in insecure contexts keys are
  kept for the session only and not persisted.
- Keys are decrypted in memory only while making model requests. Client-side
  encryption does not protect against XSS or a compromised browser profile.
- The API has no authentication. Keep PIKA on a trusted network or behind an
  authenticating reverse proxy. CORS is disabled unless `PIKA_CORS_ORIGIN` is
  set.
- The Docker image drops from root to the unprivileged `node` user at startup.

## Limitations

- Chat history from older browser-only builds is not automatically migrated.
- Knowledge uploads support text-like files only (no PDF/DOCX parsing yet).
- Single-user/local deployment model; no accounts, auth, or multi-tenancy.
- RAG retrieval is keyword-based unless embeddings are configured.
