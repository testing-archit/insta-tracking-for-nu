FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:24-alpine
# ffmpeg prepares recordings; the fonts are for subtitles burned into videos, Hindi included.
RUN apk add --no-cache ffmpeg font-noto font-noto-devanagari
WORKDIR /app
ENV NODE_ENV=production DATA_DIR=/data HOST=0.0.0.0 PORT=4170
COPY --from=build /app/dist ./dist
COPY --from=build /app/node_modules ./node_modules
COPY server ./server
COPY shared ./shared
COPY --chown=node:node package.json seed*.json ./
RUN mkdir /data && chown node:node /data
# The commit this was built from, shown by /api/health.
ARG BUILD=local
ENV BUILD=$BUILD
USER node
VOLUME /data
EXPOSE 4170
HEALTHCHECK --interval=60s --timeout=4s CMD wget -qO- http://127.0.0.1:4170/api/health || exit 1
CMD ["node", "server/index.ts"]
