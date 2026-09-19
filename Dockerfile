FROM node:20-bookworm-slim AS build

WORKDIR /app
ENV NODE_ENV=development
ENV NPM_CONFIG_PRODUCTION=false
ENV NPM_CONFIG_INCLUDE=dev
ENV NPM_CONFIG_OMIT=
ENV NPM_CONFIG_UPDATE_NOTIFIER=false
ENV NPM_CONFIG_FUND=false

COPY package.json package-lock.json ./
RUN npm install --include=dev --production=false
# The repository's lockfile has a stale/incomplete Vite install entry. Install the
# two build-time CLIs explicitly so the container never depends on a missing .bin link.
RUN npm install --no-save --include=dev --production=false vite@6.2.3 esbuild@0.25.0
RUN node -e "const fs=require('fs'); for (const p of ['vite','esbuild']) { const f='node_modules/.bin/'+p; if (!fs.existsSync(f)) throw new Error(p+' binary is missing after explicit install'); console.log(p+' binary OK'); }"

COPY . ./
RUN ./node_modules/.bin/vite build
RUN ./node_modules/.bin/esbuild server.ts --bundle --platform=node --format=cjs --packages=external --sourcemap --outfile=dist/server.cjs
RUN npm prune --omit=dev

FROM node:20-bookworm-slim AS runtime

WORKDIR /app
ENV NODE_ENV=production
ENV NPM_CONFIG_UPDATE_NOTIFIER=false
ENV NPM_CONFIG_FUND=false

RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg \
  && rm -rf /var/lib/apt/lists/*

COPY --from=build /app/package.json ./package.json
COPY --from=build /app/package-lock.json ./package-lock.json
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/public ./public
COPY --from=build /app/server.ts ./server.ts
COPY --from=build /app/pinterest_module.ts ./pinterest_module.ts

RUN mkdir -p /app/uploads

EXPOSE 3000

CMD ["node", "dist/server.cjs"]
