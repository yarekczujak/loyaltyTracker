# Caddy with the panel built in: the panel at /, the API (/panel/*, /app/*, /health) behind it.
# Built from the repo root - see apps/api/docker-compose.yml.
FROM node:22-alpine AS build
WORKDIR /repo
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/mobile/package.json apps/mobile/
COPY apps/panel/package.json apps/panel/
COPY packages/shared/package.json packages/shared/
RUN npm ci --workspace @loyalty/panel --ignore-scripts
COPY apps/panel apps/panel
RUN cd apps/panel && npx vite build

FROM caddy:2-alpine
COPY --from=build /repo/apps/panel/dist /srv/panel
