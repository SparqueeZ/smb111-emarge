// Configuration lue au démarrage dans /config.js (servi par nginx à partir de l'environnement
// du conteneur) : l'adresse de Keycloak n'est pas figée dans l'image (écart E5).
// En développement (vite), public/config.js fournit le mode dev.

export type AuthMode = 'dev' | 'oidc'

export interface RuntimeConfig {
  authMode: AuthMode
  oidcIssuer: string
  oidcClientId: string
}

declare global {
  interface Window {
    __EMARGE_CONFIG__?: Partial<RuntimeConfig>
  }
}

const raw = window.__EMARGE_CONFIG__ ?? {}

export const runtimeConfig: RuntimeConfig = {
  authMode: raw.authMode === 'oidc' ? 'oidc' : 'dev',
  oidcIssuer: (raw.oidcIssuer ?? '').replace(/\/+$/, ''),
  oidcClientId: raw.oidcClientId || 'emarge',
}

// Erreur de configuration affichée sur la page de connexion plutôt qu'un écran blanc.
export const configError: string | null =
  raw.authMode !== 'dev' && raw.authMode !== 'oidc'
    ? `Configuration invalide : AUTH_MODE vaut « ${raw.authMode ?? ''} » (attendu : dev ou oidc).`
    : runtimeConfig.authMode === 'oidc' && !runtimeConfig.oidcIssuer.startsWith('https://')
      ? 'Configuration invalide : OIDC_ISSUER doit être une adresse https.'
      : null
