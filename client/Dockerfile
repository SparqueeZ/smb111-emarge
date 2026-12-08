# syntax=docker/dockerfile:1.29.0@sha256:572cebbc2b15e6f84c077742952674889cb63cd5e9b80abdffcbe587b6f19183
# Builds reproductibles (écart E1) : frontal BuildKit et images de base épinglés par version
# et par empreinte (index multi-architecture), dépendances verrouillées par package-lock.json.
# Mise à jour : changer la version et l'empreinte ensemble, relevées sur Docker Hub.

ARG NODE_IMAGE=node:24.23.0-alpine3.25@sha256:c20202e30389495313c0525dea9595a486ff2b09dda6bdf40bf95706e2498a54
# nginx 1.30 : branche stable, maintenue (la 1.29 ne reçoit plus de correctifs).
ARG NGINX_IMAGE=nginxinc/nginx-unprivileged:1.30.6-alpine3.24@sha256:f5116ed4606f3eb015dd4a8e28cb9b351476dc0ad4bc6e9f93b19cec130cdf03

FROM ${NODE_IMAGE} AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# nginx-unprivileged : tourne en non root et écoute sur 8080 (DAT §6, flux F40).
FROM ${NGINX_IMAGE}
# Le gabarit est traité par envsubst au démarrage (seules les variables définies sont remplacées).
ENV API_UPSTREAM=http://api:8000
# Configuration de la SPA servie dans /config.js. OIDC_ISSUER est fourni par le déploiement
# (ConfigMap) : vide, la page de connexion affiche une erreur de configuration.
ENV AUTH_MODE=oidc \
    OIDC_ISSUER="" \
    OIDC_CLIENT_ID=emarge
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
# Utilisateur nginx de l'image, donné par son uid : Kubernetes ne peut vérifier runAsNonRoot
# que sur un uid numérique.
USER 101:101
EXPOSE 8080
