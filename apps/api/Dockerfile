FROM node:24-alpine AS build
WORKDIR /app
COPY . .
RUN npm ci
RUN npm run build:web
RUN npx esbuild apps/api/src/node.ts --bundle --platform=node --format=esm --target=node24 --outfile=/out/server.mjs

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production WEB_ROOT=web SQLITE_PATH=/data/dreamer.db
COPY --from=build /out .
COPY --from=build /app/apps/web/dist web
RUN mkdir /data && chown node:node /data
USER node
EXPOSE 3001
CMD ["node", "server.mjs"]
