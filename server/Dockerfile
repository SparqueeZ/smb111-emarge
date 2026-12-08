# syntax=docker/dockerfile:1.29.0@sha256:572cebbc2b15e6f84c077742952674889cb63cd5e9b80abdffcbe587b6f19183
# Builds reproductibles (écart E1) : frontal BuildKit et image de base épinglés par version
# et par empreinte (index multi-architecture), dépendances verrouillées par package-lock.json.
# Mise à jour : changer la version et l'empreinte ensemble, relevées sur Docker Hub.

ARG NODE_IMAGE=node:24.23.0-alpine3.25@sha256:c20202e30389495313c0525dea9595a486ff2b09dda6bdf40bf95706e2498a54

FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

# Node 24 exécute le TypeScript directement (type stripping) : pas d'étape de compilation.
FROM ${NODE_IMAGE}
ENV NODE_ENV=production \
    PORT=8000 \
    MANAGEMENT_PORT=8081
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src
# Utilisateur non root de l'image officielle (node), donné par son uid : Kubernetes ne peut
# vérifier runAsNonRoot que sur un uid numérique.
USER 1000:1000
EXPOSE 8000 8081
# Migrations (Job Kubernetes ou service « migrate » du compose) : node src/db/migrate.ts
CMD ["node", "src/index.ts"]
