# Multi-architecture Dockerfile compatible with linux/arm64 (Oracle Cloud Ampere A1) and linux/amd64
FROM node:22-bookworm-slim AS base

WORKDIR /app/nexus-core

RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl \
  && rm -rf /var/lib/apt/lists/*

COPY package.json ./
RUN npm install --omit=dev && npm cache clean --force

COPY tsconfig.json ./
COPY src ./src

RUN chown -R node:node /app/nexus-core
USER node

ENV NODE_ENV=production
ENV PORT=4000
ENV HOST=0.0.0.0

EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -fsS http://127.0.0.1:4000/api/v1/health || exit 1

CMD ["node", "--import", "tsx", "src/server.ts"]
