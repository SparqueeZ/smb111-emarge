# syntax=docker/dockerfile:1
# TODO: épingler les images par digest (node:24-alpine@sha256:...) avant la CI.

FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Node 24 exécute le TypeScript directement (type stripping) : pas d'étape de compilation.
FROM node:24-alpine
ENV NODE_ENV=production \
    PORT=8000 \
    MANAGEMENT_PORT=8081
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src
# Utilisateur non root fourni par l'image officielle (uid 1000).
USER node
EXPOSE 8000 8081
# Migrations (Job Kubernetes ou service « migrate » du compose) : node src/db/migrate.ts
CMD ["node", "src/index.ts"]
