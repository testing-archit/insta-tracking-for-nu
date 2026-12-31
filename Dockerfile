# What the app needs to run. On its own, so an update that changes no library doesn't send them to the server again.
FROM node:24-alpine AS libraries
WORKDIR /app
COPY package*.json ./
# Next's compiler and image tools are optional packages, only needed to build, and most of the size.
RUN npm ci --omit=dev --omit=optional --no-audit --no-fund && npm cache clean --force

FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# The pipeline checks the types in its own job, and nothing is released unless that passes.
RUN npx next build && rm -rf .next/cache

FROM node:24-alpine
# ffmpeg prepares recordings; the fonts are for subtitles burned into videos, Hindi included.
RUN apk add --no-cache ffmpeg font-noto font-noto-devanagari
WORKDIR /app
ENV NODE_ENV=production DATA_DIR=/data HOST=0.0.0.0 PORT=4170 NEXT_TELEMETRY_DISABLED=1
RUN mkdir /data && chown node:node /data
COPY --from=libraries /app/node_modules ./node_modules
COPY public ./public
COPY next.config.mjs ./
COPY --chown=node:node package.json seed*.json ./
COPY shared ./shared
COPY server ./server
COPY --from=build /app/.next ./.next
# The commit this was built from, shown by /api/health.
ARG BUILD=local
ENV BUILD=$BUILD
USER node
VOLUME /data
EXPOSE 4170
HEALTHCHECK --interval=60s --timeout=4s CMD wget -qO- http://127.0.0.1:4170/api/health || exit 1
CMD ["node", "server/index.ts"]
