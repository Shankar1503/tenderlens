# The website and the API in one image. The API serves the built website.
FROM node:24-slim AS web
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend ./
# The methodology page reads the measured results.
COPY docs/model-results.json docs/score-results.json /app/docs/
RUN npm run build

FROM node:24-slim AS api
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci
COPY backend ./
RUN npm run build && npm prune --omit=dev

FROM node:24-slim
ENV NODE_ENV=production WEB_DIR=/app/web PORT=4000
# Leaves room for the rest of the process on a host with 512 MB.
ENV NODE_OPTIONS=--max-old-space-size=256
WORKDIR /app
COPY --from=api /app/backend/package.json ./
COPY --from=api /app/backend/node_modules ./node_modules
COPY --from=api /app/backend/dist ./dist
COPY --from=web /app/frontend/dist ./web
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s CMD ["node", "-e", "fetch(`http://localhost:${process.env.PORT}/api/v1/health`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "dist/server.js"]
