FROM node:22-bookworm-slim AS build

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
RUN corepack enable

WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm build \
  && pnpm prune --prod --config.confirmModulesPurge=false

FROM node:22-bookworm-slim AS runtime

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates gosu nginx \
  && rm -rf /var/lib/apt/lists/* \
  && rm -f /etc/nginx/sites-enabled/default

ENV NODE_ENV=production \
    PIKA_PORT=8787 \
    PIKA_DB_PATH=/data/pika.db

WORKDIR /app
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist /usr/share/nginx/html
COPY --from=build /app/dist-server ./dist-server
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY docker-entrypoint.sh /usr/local/bin/pika-entrypoint
RUN chmod +x /usr/local/bin/pika-entrypoint \
  && mkdir -p /data \
  && chown node:node /data

EXPOSE 80 8787
VOLUME ["/data"]

ENTRYPOINT ["/usr/local/bin/pika-entrypoint"]

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "Promise.all([fetch('http://127.0.0.1:8787/api/health'), fetch('http://127.0.0.1/')]).then((r)=>process.exit(r.every((x)=>x.ok)?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist-server/index.js"]
