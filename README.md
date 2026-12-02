# PIKA

**A local-first AI chat workspace with JWT accounts, persistent knowledge, and a
Pokémon companion.**

PIKA is a full-stack AI chat application for running conversations against local
llama.cpp models or any OpenAI-compatible API. It pairs a responsive React
interface with a Hono + MongoDB backend that handles authentication, chat
history, retrieval-augmented knowledge, and long-term memory. Model traffic goes
straight from the browser to the model server, keeping inference local while the
backend focuses on durable, per-user state.

## Overview

Most chat UIs are either a thin browser wrapper with no persistence or a hosted
service that takes ownership of your data. PIKA sits in between: it is a
self-hosted workspace where local inference stays local, credentials stay in the
browser, and user data is persisted behind authenticated, per-user APIs.

The project demonstrates a complete production-style split:

- A modular React frontend with streaming chat, model configuration, and RAG UI.
- A stateless HTTP API with JWT access tokens and revocable MongoDB sessions.
- Multi-tenant data isolation for threads, memories, and knowledge.
- Retrieval that works without embeddings and upgrades to semantic search when
  an embedding server is available.
- A three-service Docker Compose stack for frontend, backend, and MongoDB.

## Highlights

- **Local-first inference.** The browser calls llama.cpp or an external
  OpenAI-compatible endpoint directly; the backend never sees model API keys.
- **Real authentication.** Email/password accounts, scrypt password hashing,
  signed JWTs, and server-side session records that can be revoked immediately.
- **Per-user data isolation.** Every thread, message, memory, document, and
  chunk query is scoped by the authenticated user derived from the JWT session.
- **Retrieval that degrades gracefully.** MongoDB lexical search is the required
  fallback; optional embeddings add semantic ranking without becoming a
  dependency.
- **Extensible model configuration.** Local and external providers, per-model
  context windows, vision support, and encrypted browser-side credentials.
- **Deployable as separate services.** Dedicated frontend and backend
  containers, with nginx proxying API traffic and MongoDB persisting data.

## Architecture

```text
Browser (React + TypeScript)
  |
  |-- model requests -----------------------------------> llama.cpp / OpenAI API
  |
  |-- /api (Authorization: Bearer <JWT>) --> nginx/Vite proxy
                                                |
                                                v
                                          Hono API (@hono/node-server)
                                                |
                                                v
                                            MongoDB
```

In development, Vite proxies `/api` to the Hono server. In Docker, nginx serves
the built frontend and proxies `/api` to the backend container. MongoDB runs in
its own container with a persistent volume.

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS, assistant-ui, Zustand |
| Backend | Hono, `@hono/node-server`, TypeScript |
| Database | MongoDB 7 with the native `mongodb` driver |
| Auth | JWT via `hono/jwt`, scrypt password hashing, MongoDB sessions |
| Retrieval | MongoDB lexical search, optional OpenAI-compatible embeddings |
| Deployment | Docker, Docker Compose, nginx |

## Features

- Chat with local llama.cpp models or hosted OpenAI-compatible APIs.
- Streaming responses, reasoning traces, syntax-highlighted code, token stats,
  and live context-window usage.
- Account registration and JWT login with revocable server-side sessions.
- Per-user chat history, knowledge base, and long-term memory in MongoDB.
- Knowledge uploads for text, Markdown, code, CSV, JSON, and HTML, or pasted
  notes.
- Local RAG with lexical search in MongoDB, plus optional semantic retrieval.
- Long-term memory with pinning and per-message retrieval.
- Web search with DuckDuckGo/Brave via Jina Reader, including active query and
  live source citations.
- Pokémon companions with drag, reactions, and app-state animations.
- Responsive UI, dark/light themes, and chat export.

## Repository layout

```text
.
├── frontend/                 # React app, Vite config, nginx image
│   ├── src/components/       # chat UI, auth gate, pet layer, UI primitives
│   ├── src/lib/              # model clients, API wrappers, auth, stores, RAG
│   ├── Dockerfile
│   └── nginx.conf
├── backend/                  # Hono API
│   ├── src/routes/           # auth, threads, memories, knowledge
│   ├── src/auth.ts           # hashing, JWT, session middleware
│   ├── src/db.ts             # MongoDB client, types, indexes
│   ├── src/rag.ts            # chunking, lexical/vector retrieval
│   └── Dockerfile
├── docker-compose.yml        # frontend + backend + MongoDB
├── pnpm-workspace.yaml
└── package.json              # workspace scripts
```

## Quick start

Requirements: Node.js 22+, pnpm, and a running MongoDB instance.

```bash
pnpm install
cp .env.example .env
# MongoDB must be reachable at PIKA_MONGO_URI (default mongodb://localhost:27017)
docker compose up -d mongo   # optional: run MongoDB only
pnpm dev
```

- Web UI: <http://localhost:5173>
- API: <http://localhost:8788>

`pnpm dev` starts the Vite frontend and the Hono API in parallel. Vite proxies
`/api` to the backend. Open the app, create an account, then point it at your
llama.cpp server in **Settings -> Local**, or use an external provider in
**Settings -> External**.

The apps can also be run separately:

```bash
pnpm dev:api   # Hono API only
pnpm dev:web   # Vite only
```

## Development workflow

### First-time setup

```bash
cd /home/atharva/code/aitool
pnpm install
cp .env.example .env
docker compose up -d mongo    # start MongoDB only
```

### Run the app in development

```bash
pnpm dev
```

This starts both apps with hot reload:

- Frontend (Vite): http://localhost:5173
- Backend (Hono): http://localhost:8788
- Health check: http://localhost:8788/api/health

On first load, create an account on the login screen. Then configure your model
under **Settings -> Local** (or **External**).

### See your changes

- Edit files in `frontend/src/` -> the browser updates instantly (Vite HMR).
- Edit files in `backend/src/` -> `tsx watch` restarts the API automatically.
- Watch the terminal for frontend/backend errors.
- If HMR gets stuck, refresh the browser. If the API fails, confirm MongoDB is
  running:

```bash
docker compose ps
```

### Verify before finishing

```bash
pnpm build     # typecheck + build frontend and backend
pnpm test      # frontend unit tests
pnpm lint
```

### Full Docker (production-like, no hot reload)

```bash
docker compose up --build
```

Open http://localhost:5173. Re-run with `--build` after code changes. Stop
everything with:

```bash
docker compose down
```

To inspect MongoDB data directly:

```bash
docker compose exec mongo mongosh pika
```

## Docker

The Compose stack runs three services: `frontend` (nginx on port 5173),
`backend` (Hono on port 8788), and `mongo` (MongoDB on port 27017).

```bash
docker compose up --build
```

Open <http://localhost:5173>. The frontend nginx container proxies `/api` to the
backend, and MongoDB persists data in the `mongo-data` volume.

Set a real JWT secret before exposing the stack:

```bash
PIKA_JWT_SECRET="$(openssl rand -hex 32)" docker compose up --build
```

Plain Docker builds (from the repository root):

```bash
docker build -f backend/Dockerfile -t pika-backend .
docker build -f frontend/Dockerfile -t pika-frontend .

docker network create pika
docker run -d --name pika-mongo --network pika mongo:7
docker run -d --name pika-backend --network pika \
  -p 8788:8788 \
  -e PIKA_MONGO_URI=mongodb://pika-mongo:27017 \
  -e PIKA_MONGO_DB=pika \
  -e PIKA_JWT_SECRET=change-me \
  pika-backend
docker run -d --name pika-frontend --network pika \
  -p 5173:80 \
  pika-frontend
```

The bundled nginx config proxies `/api` to the Compose service name `backend`,
so for a manual Docker run either keep that service name, use the Compose stack,
or mount a custom `nginx.conf`.

## Authentication

- `POST /api/auth/register` creates an account and returns a JWT.
- `POST /api/auth/login` verifies the password and returns a JWT.
- `GET /api/auth/me` returns the current user.
- `POST /api/auth/logout` revokes the current session.
- `GET /api/auth/sessions` and `DELETE /api/auth/sessions/:id` list and revoke
  active sessions.

Send the token as `Authorization: Bearer <token>`. All thread, memory, and
knowledge routes require authentication and are scoped to the authenticated
user. Sessions are stored in MongoDB with a TTL index, so a token only works
while its server-side session is live.

## Embeddings (optional)

By default RAG uses lexical token matching in MongoDB. For semantic retrieval,
point PIKA at an OpenAI-compatible embeddings endpoint:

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
Embedding failures fall back silently to lexical search.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `PIKA_PORT` | `8788` | Backend API port |
| `PIKA_HOST` | `0.0.0.0` | Backend bind address |
| `PIKA_MONGO_URI` | `mongodb://localhost:27017` | MongoDB connection string |
| `PIKA_MONGO_DB` | `pika` | MongoDB database name |
| `PIKA_JWT_SECRET` | dev fallback | JWT signing secret (required in production) |
| `PIKA_JWT_EXPIRES_SECONDS` | `604800` | Token/session lifetime (7 days) |
| `PIKA_CORS_ORIGIN` | `http://localhost:5173` | Allowed browser origins (comma-separated) |
| `PIKA_EMBEDDING_BASE_URL` | unset | OpenAI-compatible embeddings base URL |
| `PIKA_EMBEDDING_MODEL` | unset | Embedding model ID |
| `PIKA_EMBEDDING_API_KEY` | unset | Embedding API key |
| `PIKA_EMBEDDINGS` | `on` | Set to `off` to force lexical retrieval |
| `PIKA_API_URL` | `http://localhost:8788` | Vite dev proxy target |
| `VITE_API_BASE_URL` | same origin | Override frontend API base URL |

Model server URLs and API keys are configured in the browser and stored in local
storage. They are sent only to the selected model server.

## Data and API

MongoDB collections:

- `users` - email and scrypt password hash
- `sessions` - issued JWT sessions with TTL expiry and revocation
- `threads`, `messages` - per-user chat history
- `documents`, `chunks` - per-user knowledge and retrieval data
- `memories` - per-user long-term facts and preferences

Main API routes:

- `GET /api/health`
- `POST /api/auth/register`, `/api/auth/login`, `/api/auth/logout`
- `GET /api/auth/me`, `/api/auth/sessions`
- `GET /api/threads`
- `PUT/PATCH/DELETE /api/threads/:id`
- `GET/PUT/DELETE /api/threads/:id/messages`
- `GET/POST/PATCH/DELETE /api/memories`
- `GET /api/memories/context?q=...`
- `GET/POST/DELETE /api/knowledge/documents`
- `POST /api/knowledge/search`
- `GET /api/knowledge/chunks/:id`

## Design notes

- **Why DB-backed JWT sessions?** Stateless JWTs are simple, but revocation
  matters. Each token references a session document, so logout and account
  session management take effect on the next request.
- **Why per-user compound indexes?** Threads, messages, and documents are
  queried by owner first. Compound indexes keep ownership checks and lookups in
  the same index without exposing cross-user data.
- **Why keep inference in the browser?** Local model servers are often reachable
  only from the user's machine or LAN. Keeping model calls client-side avoids
  routing prompts and credentials through the API.
- **Why lexical-first RAG?** Embeddings are optional infrastructure. Lexical
  token search keeps knowledge usable on a plain MongoDB deployment, while
  vector search is an enhancement rather than a requirement.

## Scripts

```bash
pnpm dev         # Vite frontend + Hono API
pnpm dev:web     # Vite only
pnpm dev:api     # Hono API only
pnpm build       # Typecheck and build both packages
pnpm start       # Run the built backend (requires pnpm build)
pnpm test        # Vitest (frontend pure modules)
pnpm lint        # Oxlint
```

Docker Compose runs the frontend and backend from separate images on separate
ports, with MongoDB in its own container.

## Security

- Passwords are hashed with scrypt and a per-user random salt.
- JWTs are signed with `PIKA_JWT_SECRET`; every request checks a live session
  record in MongoDB so logout and session revocation take effect immediately.
- All user data queries are filtered by the authenticated user id.
- Local and external model API keys are encrypted at rest with AES-GCM. The
  non-extractable encryption key lives in IndexedDB. Encryption requires a
  secure browser context (`localhost` or HTTPS); in insecure contexts keys are
  kept for the session only and not persisted.
- Keys are decrypted in memory only while making model requests. Client-side
  encryption does not protect against XSS or a compromised browser profile.
- The browser talks directly to your llama.cpp/API server, so that server must be
  reachable from the browser and allow CORS.
- The backend container runs as the unprivileged `node` user.

## Limitations

- Chat history from older SQLite/browser-only builds is not automatically
  migrated to MongoDB.
- Knowledge uploads support text-like files only (no PDF/DOCX parsing yet).
- RAG retrieval is lexical unless embeddings are configured.
