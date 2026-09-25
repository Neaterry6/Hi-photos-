FROM node:20-bookworm-slim AS build

WORKDIR /app
ENV NODE_ENV=development
ENV NPM_CONFIG_PRODUCTION=false
ENV NPM_CONFIG_INCLUDE=dev
ENV NPM_CONFIG_OMIT=
ENV NPM_CONFIG_BIN_LINKS=true
ENV NPM_CONFIG_UPDATE_NOTIFIER=false
ENV NPM_CONFIG_FUND=false

COPY package.json package-lock.json ./

# Install dependencies in a way that also repairs an out-of-sync lockfile.
# npm ci intentionally fails when package.json and package-lock.json differ.
RUN npm install --include=dev --force --no-audit --no-fund

# Verify the actual package entrypoints, not node_modules/.bin.
RUN node -e "const fs=require('fs'); const files=['node_modules/vite/bin/vite.js','node_modules/esbuild/bin/esbuild']; for (const f of files) { if (!fs.existsSync(f)) throw new Error(f+' is missing after npm install'); console.log(f+' OK'); }"

COPY . ./

# The build script executes the installed CLIs by package path, so it also works
# when npm cannot create node_modules/.bin symlinks.
RUN npm run build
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
