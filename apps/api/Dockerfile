# The API of loyaltyTracker. Built from the repo root (it needs packages/shared):
#   docker compose -f apps/api/docker-compose.yml up --build
FROM node:22-alpine

WORKDIR /repo
# the manifests of all the workspaces: npm ci checks them against the lockfile
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/mobile/package.json apps/mobile/
COPY apps/panel/package.json apps/panel/
COPY packages/shared/package.json packages/shared/
RUN npm ci --workspace @loyalty/api --omit=dev --ignore-scripts && npm cache clean --force

COPY packages/shared/src packages/shared/src
COPY apps/api/migrations apps/api/migrations
COPY apps/api/src apps/api/src

WORKDIR /repo/apps/api
ENV NODE_ENV=production PORT=3000
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s \
  CMD node -e "fetch('http://127.0.0.1:3000/health').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
CMD ["node", "--import", "tsx", "src/server.ts"]
