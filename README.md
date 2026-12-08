# Émarge

Feuille d'émargement numérique du projet SMB111 : le formateur projette un QR code renouvelé toutes les 30 s, l'apprenant le scanne et signe au doigt, la feuille clôturée s'exporte en PDF avec une empreinte SHA-256.

Spécification de référence : [`../doc/emarge-brief-dev.md`](../doc/emarge-brief-dev.md).

| Dossier | Contenu |
|---|---|
| [`client/`](client/) | SPA Vue 3 + Pinia + TypeScript, CSS maison (maquettes D02) |
| [`server/`](server/) | API Express 5 + TypeScript (exécuté nativement par Node 24), PostgreSQL |
| [`docker-compose.yml`](docker-compose.yml) | Aperçu local : migrations, API, SPA (la base reste externe) |

## Démarrer en développement

Prérequis : Node 24, une base PostgreSQL vide accessible.

```bash
# API
cd server
cp .env.example .env        # renseigner PG*, DEV_JWT_SECRET, QR_HMAC_KEY
npm install
npm run db:seed             # crée le schéma et les données de démo (EFFACE les données)
npm run dev                 # http://localhost:8000 (API), http://localhost:8081 (sondes, métriques)

# SPA (autre terminal)
cd client
cp .env.example .env
npm install
npm run dev                 # http://localhost:5173, /api est relayé vers l'API
```

Comptes de démonstration (connexion simulée, `AUTH_MODE=dev`) : `alice`, `bruno` (apprenants), `chloe`, `karim` (formateurs), `damien` (gestionnaire), `jade` (inscrite, jamais connectée).

Les données de démo sont datées autour du jour courant. Pour les régénérer : bouton « Réinitialiser la démo » côté gestionnaire, ou `npm run db:seed`.

## Aperçu avec Docker

```bash
# server/.env : PGHOST=host.docker.internal si la base tourne sur la machine hôte
docker compose up --build                                   # http://localhost:8080
docker compose run --rm migrate node src/db/seed/index.ts   # données de démo
```

## Architecture du serveur

```
src/
├── index.ts            démarrage, arrêt propre sur SIGTERM
├── app.ts              API (port 8000) ; management.ts : /healthz, /readyz, /metrics (port 8081)
├── config.ts           variables d'environnement validées (zod)
├── middlewares/        auth (JWT dev ou OIDC/JWKS) et rôles, X-Served-By, journaux, métriques, erreurs
├── routes/             une route par domaine, validation des entrées
├── services/           règles métier et SQL (séances, émargements, référentiel, exports PDF/CSV, jetons HMAC)
└── db/                 pool, migrations SQL versionnées, seed de démonstration
```

Commandes : `npm test` (vitest), `npm run typecheck`, `npm run db:migrate`.

## Choix d'implémentation (décisions du brief)

| Point | Choix |
|---|---|
| 12.1 QR expirant avant la signature | `POST /api/scans` vérifie le QR et rend un ticket signé valable 2 min ; `POST /api/emargements` enregistre la signature avec ce ticket. L'heure retenue est celle du scan. |
| 12.2 Fenêtre de 30 s | Validité de 30 s à partir de l'émission du jeton ; l'écran projeté redemande un code 2 s avant expiration. |
| 12.3 Clé HMAC | Une clé maîtresse (`QR_HMAC_KEY`), dérivée par séance ; rien de secret en base. |
| 12.6 Comptes | Inscription par identifiant Keycloak, rattachement au `sub` à la première connexion. |
| 12.9 Liste en direct | Rafraîchissement toutes les 4 s, API sans état. |
| 12.13 Empreintes | Signature : SHA-256 de `séance \| utilisateur \| horodatage ISO \| SHA-256 du PNG`. Feuille : SHA-256 du contenu canonique (JSON trié). |
| D6 Routage | Hôte unique : `/api` vers l'API, `/` vers la SPA (pas de CORS). |
| D7 Signature | PNG rogné, 600 px de large au plus, 150 Ko au plus. |
| RG10 | Déclencheurs SQL interdisant `DELETE` sur `emargement` et `correction`. |
| Fuseau | `APP_TIMEZONE` écrit dans le SQL (`AT TIME ZONE`), indépendant du paramètre de session (compatible PgBouncer). |

## Reste à faire

- Brancher Keycloak : `AUTH_MODE=oidc` côté API (vérification JWKS déjà en place) et client OIDC PKCE dans la SPA (`oidc-client-ts`), URL du SSO injectée au démarrage (`config.js`).
- Contrat `server/openapi.yaml` et tests d'API en CI.
- Images épinglées par digest, système de fichiers en lecture seule (`emptyDir` pour `/tmp` et la configuration nginx), manifests Kustomize.

## Licence

Code publié sous licence MIT : voir [LICENSE](LICENSE).
