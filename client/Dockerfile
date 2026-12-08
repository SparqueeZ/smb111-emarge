# syntax=docker/dockerfile:1
# TODO: épingler les images par digest avant la CI.

FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# nginx-unprivileged : tourne en non root et écoute sur 8080 (DAT §6, flux F40).
FROM nginxinc/nginx-unprivileged:1.29-alpine
# Le gabarit est traité par envsubst au démarrage (seules les variables définies sont remplacées).
ENV API_UPSTREAM=http://api:8000
# Configuration de la SPA servie dans /config.js. OIDC_ISSUER est fourni par le déploiement
# (ConfigMap) : vide, la page de connexion affiche une erreur de configuration.
ENV AUTH_MODE=oidc \
    OIDC_ISSUER="" \
    OIDC_CLIENT_ID=emarge
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
