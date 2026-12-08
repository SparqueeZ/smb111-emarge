// Configuration du serveur de développement (vite) : connexion simulée.
// Dans l'image, nginx sert /config.js à partir de AUTH_MODE, OIDC_ISSUER et OIDC_CLIENT_ID
// (nginx/default.conf.template) : ce fichier n'y est jamais lu.
window.__EMARGE_CONFIG__ = { authMode: 'dev' }
