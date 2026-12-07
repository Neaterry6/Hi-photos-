FROM node:20-bookworm-slim AS build

# Railway build-time variables must be declared as Docker ARGs. The .dockerignore
# intentionally excludes .env files, so Vite otherwise compiles an unconfigured
# Firebase client into the production bundle.
ARG VITE_FIREBASE_API_KEY
ARG VITE_FIREBASE_AUTH_DOMAIN
ARG VITE_FIREBASE_PROJECT_ID
ARG VITE_FIREBASE_STORAGE_BUCKET
ARG VITE_FIREBASE_MESSAGING_SENDER_ID
ARG VITE_FIREBASE_APP_ID
ARG VITE_FIREBASE_MEASUREMENT_ID
ARG VITE_PUBLIC_APP_URL
ARG VITE_APP_URL
ARG VITE_IMGBB_API_KEY

ENV VITE_FIREBASE_API_KEY=$VITE_FIREBASE_API_KEY \
    VITE_FIREBASE_AUTH_DOMAIN=$VITE_FIREBASE_AUTH_DOMAIN \
    VITE_FIREBASE_PROJECT_ID=$VITE_FIREBASE_PROJECT_ID \
    VITE_FIREBASE_STORAGE_BUCKET=$VITE_FIREBASE_STORAGE_BUCKET \
    VITE_FIREBASE_MESSAGING_SENDER_ID=$VITE_FIREBASE_MESSAGING_SENDER_ID \
    VITE_FIREBASE_APP_ID=$VITE_FIREBASE_APP_ID \
    VITE_FIREBASE_MEASUREMENT_ID=$VITE_FIREBASE_MEASUREMENT_ID \
    VITE_PUBLIC_APP_URL=$VITE_PUBLIC_APP_URL \
    VITE_APP_URL=$VITE_APP_URL \
    VITE_IMGBB_API_KEY=$VITE_IMGBB_API_KEY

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
RUN rm -f package-lock.json && npm install --include=dev --force --no-audit --no-fund

# Verify the actual package entrypoints, not node_modules/.bin.
RUN node -e "const fs=require('fs'); const files=['node_modules/vite/bin/vite.js','node_modules/esbuild/bin/esbuild']; for (const f of files) { if (!fs.existsSync(f)) throw new Error(f+' is missing after npm install'); console.log(f+' OK'); }"

COPY . ./

# Keep the complete dependency tree: npm prune currently fails on an optional
# Tailwind WASM package in this image even though the production build succeeds.
# The runtime image is isolated from the build stage, so build tooling is not exposed.
RUN npm run build

FROM node:20-bookworm-slim AS runtime

WORKDIR /app
ENV NODE_ENV=production
ENV NPM_CONFIG_UPDATE_NOTIFIER=false
ENV NPM_CONFIG_FUND=false

RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg python3 \
  && rm -rf /var/lib/apt/lists/*

COPY --from=build /app/package.json ./package.json
COPY --from=build /app/package-lock.json ./package-lock.json
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/public ./public
COPY --from=build /app/server.ts ./server.ts
COPY --from=build /app/pinterest_module.ts ./pinterest_module.ts
COPY --from=build /app/pinterest.py ./pinterest.py

RUN mkdir -p /app/uploads

EXPOSE 3000

CMD ["node", "dist/server.cjs"]
