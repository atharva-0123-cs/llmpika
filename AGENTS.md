# AGENTS.md

## Project

- pnpm workspace: `frontend/` (React 19, Vite, Tailwind, assistant-ui, Zustand) and `backend/` (Hono + native MongoDB driver).
- The browser calls llama.cpp / OpenAI-compatible model servers directly. The backend stores accounts, sessions, threads, memories, and knowledge; never move model credentials server-side.
- MongoDB is required. Indexes are created idempotently in `backend/src/db.ts`; there is no migration framework, so schema changes must work with existing data.

## Commands

- Setup: `pnpm install`; MongoDB must be reachable at `PIKA_MONGO_URI` (default `mongodb://localhost:27017`). `docker compose up -d mongo` starts one.
- Dev with hot reload: `pnpm dev` starts Vite :5173 and Hono :8788. Use `pnpm dev:web` / `pnpm dev:api` for one side.
- Dev in Docker with hot reload: `docker compose -f docker-compose.dev.yml up --build`. Stop it with the same `-f docker-compose.dev.yml down`. Do not run it alongside `docker compose up` (same ports).
- Production-style Docker: `docker compose up --build` runs nginx frontend :5173, backend :8788, and MongoDB :27017. The images are static builds, so there is no hot reload.
- Verify before finishing: `pnpm build && pnpm test`. Also run `pnpm lint`, but it already emits non-blocking React warnings; do not add new errors.
- There are no backend, UI, or e2e tests. Verify API changes with `curl http://localhost:8788/api/...` or in the app.
- Focused test: `pnpm --filter @pika/frontend exec vitest run src/lib/llama/sse.test.ts -t "test name"`.
- `pnpm start` runs only the built backend; the frontend is served separately (nginx in Docker).

## Architecture notes

- Vite proxies `/api` to `PIKA_API_URL` (default `http://localhost:8788`). Docker nginx proxies `/api` to the `backend` service.
- Auth is JWT plus a MongoDB `sessions` record; `requireAuth` verifies the live session on every authenticated request. Always derive the user id from `c.get('user').id` and never from the client. Scope every data query by that id.
- Non-auth routers call `requireAuth` at router level; keep that when adding routes.
- Preserve localStorage keys: `llama-chat-settings` (version 5), `cola-pet`, and `pika-auth-token`. `frontend/src/lib/api.ts` attaches the JWT and emits `pika:unauthorized` on 401; `AuthGate` clears the local session in response.
- `frontend/src/lib/chat-history.ts` maps assistant-ui thread ids directly to server `remoteId`; the thread/message API is upsert-oriented.
- RAG must work without embeddings: lexical MongoDB token search is the required fallback, and embedding failures fall back silently. Knowledge uploads are text-like files up to 4 MB.
- The local model URL defaults from `VITE_LLAMA_BASE_URL`; the checked-in fallback is a LAN IP. Model servers are called from the browser, so they must allow CORS.
- Backend Docker externalizes `mongodb`, so the runtime image keeps pnpm's root and `backend/node_modules` layout. Do not flatten it to a single `node_modules`.
- The root `.env` is read by Docker Compose only. `pnpm dev`/tsx does not auto-load it; export variables in the shell for local overrides.

## Key files

- `backend/src/index.ts` (routes, CORS, startup), `db.ts` (collections/indexes), `auth.ts` (scrypt, JWT, sessions), `rag.ts`.
- `frontend/src/lib/auth.ts` / `auth-token.ts`, `api.ts`, `chat-history.ts`, `settings-store.ts`.
- `frontend/nginx.conf`, `docker-compose.yml`, `docker-compose.dev.yml`, `backend/Dockerfile`.

## Conventions

- Keep model/API credentials client-side; never log or persist them server-side.
- Keep the backend usable without embeddings.
- Match existing UI patterns (shadcn/Base UI, Tabler icons, motion).
- Do not add comments unless they explain non-obvious behavior.
- Do not commit unless explicitly asked.

## Temporary files

- Use `/tmp/opencode/` and clean up. Never leave test artifacts in the repo.
