FROM node:20-bookworm-slim AS build

WORKDIR /app
ENV NODE_ENV=development
ENV NPM_CONFIG_PRODUCTION=false
ENV NPM_CONFIG_INCLUDE=dev
ENV NPM_CONFIG_OMIT=
ENV NPM_CONFIG_BIN_LINKS=false
ENV NPM_CONFIG_UPDATE_NOTIFIER=false
ENV NPM_CONFIG_FUND=false

COPY package.json package-lock.json ./

# Install dependencies without relying on npm's .bin symlinks. Railway's
# builder can install packages successfully while .bin links are unavailable.
RUN npm install --include=dev --production=false --force
RUN npm install --no-save --include=dev --production=false --force --no-package-lock vite@6.2.3 esbuild@0.25.0

# Verify the actual package entrypoints, not node_modules/.bin.
RUN node -e "const fs=require('fs'); const files=['node_modules/vite/bin/vite.js','node_modules/esbuild/bin/esbuild']; for (const f of files) { if (!fs.existsSync(f)) throw new Error(f+' is missing after npm install'); console.log(f+' OK'); }"

COPY . ./

# Execute the installed CLIs directly so the build does not depend on .bin links.
RUN node node_modules/vite/bin/vite.js build
RUN node node_modules/esbuild/bin/esbuild server.ts --bundle --platform=node --format=cjs --packages=external --sourcemap --outfile=dist/server.cjs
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
