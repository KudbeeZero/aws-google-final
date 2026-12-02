FROM oven/bun:1 AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build

FROM oven/bun:1 AS prod-deps
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
# Cloud Run puts one proxy in front of the container; needed so rate limits key on the real client IP.
ENV TRUST_PROXY_HOPS=1
COPY package.json ./
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY firebase-applet-config.json ./
# Cloud Run injects PORT; server.ts reads it.
EXPOSE 3000
CMD ["node", "dist/server.cjs"]
