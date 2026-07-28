FROM node:24-alpine AS build
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY client/package.json client/package.json
COPY server/package.json server/package.json
COPY shared/package.json shared/package.json
RUN npm ci --ignore-scripts

COPY shared shared
COPY server server
RUN npm run build -w shared && npm run build -w server

FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
COPY client/package.json client/package.json
COPY server/package.json server/package.json
COPY shared/package.json shared/package.json
RUN npm ci --omit=dev --ignore-scripts \
  --workspace @pixel-voice-chess/server \
  --workspace @pixel-voice-chess/shared

COPY --from=build /app/server/dist server/dist
COPY --from=build /app/shared/dist shared/dist
USER node
EXPOSE 3001
HEALTHCHECK --interval=15s --timeout=3s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:3001/health || exit 1
CMD ["node", "server/dist/index.js"]
