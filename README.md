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

Les données de démo sont datées autour du jour courant. Pour les régénérer : bouton « Réinitialiser la démo » côté gestionnaire (mode dev uniquement), ou `npm run db:seed`.

## Aperçu avec Docker

```bash
# server/.env : PGHOST=host.docker.internal si la base tourne sur la machine hôte
docker compose up --build                                   # http://localhost:8080
docker compose run --rm migrate node src/db/seed/index.ts   # données de démo
```

## Authentification

| Mode | Usage | Fonctionnement |
|---|---|---|
| `AUTH_MODE=dev` | Développement local | Connexion simulée par `/api/dev/login`, jetons signés par `DEV_JWT_SECRET` |
| `AUTH_MODE=oidc` | Cluster | Keycloak, flux Authorization Code + PKCE écrit dans `client/src/auth/oidc.ts` (jetons en mémoire, renouvelés avant chaque appel). L'API vérifie signature (JWKS), émetteur, audience et expiration, et répond 403 à un compte sans groupe `emarge-*` |

Côté SPA, la configuration est lue au démarrage dans `/config.js`, servi par nginx à partir des variables `AUTH_MODE`, `OIDC_ISSUER` et `OIDC_CLIENT_ID` : la même image sert tous les environnements.

En mode `oidc`, les profils viennent des groupes Keycloak (`emarge-apprenants`, `emarge-formateurs`, `emarge-gestionnaires`). Le seed laisse alors les `sub` vides : chaque personne est rattachée à son compte Keycloak par son identifiant à sa première connexion.

## Images et déploiement

- La CI (`.github/workflows/images.yml`) vérifie les types et lance les tests sur chaque pull request et sur `main`.
- Sur un tag `vX.Y.Z`, elle publie `ghcr.io/sparqueez/smb111-emarge/api` et `.../web`, étiquetées par version et par commit, jamais `latest`. Le tag doit correspondre à la version des deux `package.json`, sinon la publication échoue.
- Images de base épinglées par empreinte, utilisateur non root, système de fichiers en lecture seule.
- Le déploiement est décrit dans le dépôt d'infrastructure (`ansible/18_emarge.yml`, manifests `kubernetes/emarge/`) : les images y sont désignées par version et par empreinte, les migrations passent par un Job avant les Deployments.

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
| D7 Signature | PNG rogné, 600 px de large au plus, 150 Ko au plus. Le PNG est entièrement contrôlé à la réception (blocs, CRC, décompression) ; à l'export, une image illisible est remplacée par une mention au lieu de bloquer la feuille. |
| RG10 | Déclencheurs SQL interdisant `DELETE` sur `emargement` et `correction`. |
| Fuseau | `APP_TIMEZONE` écrit dans le SQL (`AT TIME ZONE`), indépendant du paramètre de session (compatible PgBouncer). |

## Reste à faire

- Contrat `server/openapi.yaml`.
- Politique de sécurité du contenu (CSP), à tester avec le flux OIDC de la SPA.
- Réinitialisation de la démo en mode `oidc` depuis l'interface : aujourd'hui, elle passe par le playbook `20_emarge_demo.yml` du dépôt d'infrastructure.

## Licence

Code publié sous licence MIT : voir [LICENSE](LICENSE).
