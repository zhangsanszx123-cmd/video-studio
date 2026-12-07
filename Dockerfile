# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
FROM base AS deps
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci
FROM deps AS build
COPY . .
RUN npm run build
FROM base AS runtime-base
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates ffmpeg fonts-noto-cjk fonts-dejavu-core libnss3 libdbus-1-3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libasound2 libpango-1.0-0 libcairo2 && rm -rf /var/lib/apt/lists/*
FROM runtime-base AS render-deps
COPY docker/render/package.json docker/render/package-lock.json ./
COPY package.json /tmp/app-package.json
COPY scripts/check-render-deps.mjs /tmp/check-render-deps.mjs
RUN --mount=type=cache,target=/root/.npm node /tmp/check-render-deps.mjs /tmp/app-package.json /app/package.json && npm ci --omit=dev --no-audit --no-fund
RUN node --input-type=module -e "import {ensureBrowser} from '@remotion/renderer'; await ensureBrowser({chromeMode:'headless-shell',logLevel:'error'});"
# Merge traced web dependencies and the renderer before copying them into the final image.
# Shared packages then occupy one final layer instead of an overwritten installation layer.
FROM runtime-base AS assembled
COPY --from=render-deps /app/node_modules ./node_modules
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY public ./public
COPY scripts ./scripts
COPY src ./src
COPY tsconfig.json ./tsconfig.json
FROM runtime-base AS runner
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
COPY --from=assembled --chown=node:node /app ./
RUN mkdir -p /data /app/node_modules/.cache && chown node:node /data /app /app/node_modules/.cache
USER node
# Smoke-test bundles and browser profiles live only in tmpfs, never in a shipped layer.
RUN --mount=type=tmpfs,target=/tmp node --import tsx scripts/render-smoke.mts
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
 CMD ["node","-e","fetch('http://127.0.0.1:3000/login').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node","server.js"]
