// Client OIDC de la SPA (brief §3, écart E5) : Authorization Code + PKCE S256 auprès du client
// public Keycloak `emarge`. Aucune bibliothèque : le flux tient en quelques appels.
//
// - Les jetons restent en mémoire (variables du module) : ni localStorage, ni cookie applicatif.
//   Un rechargement de page les perd ; la session SSO de Keycloak reconnecte sans mot de passe.
// - sessionStorage ne garde que l'aller-retour en cours (state, nonce, code_verifier), effacé
//   au retour, et un marqueur « session ouverte dans cet onglet » qui n'est pas un jeton.
// - Le jeton d'accès (5 min) est renouvelé par refresh token juste avant chaque appel à l'API
//   qui le trouverait expiré : un écran de projection ouvert 3 h reste connecté (brief 12.8).

import { runtimeConfig } from '@/config'

interface Discovery {
  issuer: string
  authorization_endpoint: string
  token_endpoint: string
  end_session_endpoint?: string
}

interface TokenResponse {
  access_token: string
  expires_in: number
  refresh_token?: string
  id_token?: string
}

interface PendingLogin {
  state: string
  nonce: string
  verifier: string
  returnTo: string
}

export class OidcError extends Error {}

const PENDING_KEY = 'emarge.oidc.pending'
const SESSION_HINT_KEY = 'emarge.oidc.session'
// Marge avant expiration : un jeton qui expire dans moins de 30 s est renouvelé avant l'appel.
const REFRESH_MARGIN_MS = 30_000

let discovery: Promise<Discovery> | null = null
let accessToken: string | null = null
let refreshToken: string | null = null
let idToken: string | null = null
let expiresAt = 0
let refreshing: Promise<string | null> | null = null

const callbackUri = () => `${window.location.origin}/connexion/retour`
const afterLogoutUri = () => `${window.location.origin}/connexion`

function getDiscovery(): Promise<Discovery> {
  discovery ??= (async () => {
    const issuer = runtimeConfig.oidcIssuer
    let res: Response
    try {
      res = await fetch(`${issuer}/.well-known/openid-configuration`)
    } catch {
      throw new OidcError('Serveur de connexion injoignable. Réessayez dans un instant.')
    }
    if (!res.ok) throw new OidcError(`Serveur de connexion indisponible (${res.status}).`)
    const doc = (await res.json()) as Discovery
    if (doc.issuer !== issuer)
      throw new OidcError("L'émetteur annoncé par Keycloak ne correspond pas.")
    return doc
  })().catch((err) => {
    discovery = null // nouvel essai au prochain appel
    throw err
  })
  return discovery
}

function base64url(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function randomString(size = 32): string {
  return base64url(crypto.getRandomValues(new Uint8Array(size)))
}

async function pkceChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return base64url(new Uint8Array(digest))
}

// Lecture du contenu d'un JWT sans vérifier la signature : l'id_token vient directement du point
// de jeton, en TLS, et ne sert ici qu'à contrôler le nonce. L'API vérifie le jeton d'accès.
function jwtClaims(token: string): Record<string, unknown> {
  const part = token.split('.')[1] ?? ''
  const json = atob(part.replace(/-/g, '+').replace(/_/g, '/'))
  const bytes = Uint8Array.from(json, (c) => c.charCodeAt(0))
  return JSON.parse(new TextDecoder().decode(bytes))
}

// Seuls les chemins internes sont acceptés comme destination après connexion.
function safePath(path: string | null | undefined): string {
  return path && path.startsWith('/') && !path.startsWith('//') ? path : ''
}

async function tokenRequest(params: Record<string, string>): Promise<TokenResponse> {
  const { token_endpoint } = await getDiscovery()
  let res: Response
  try {
    res = await fetch(token_endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: runtimeConfig.oidcClientId, ...params }),
    })
  } catch {
    throw new OidcError('Serveur de connexion injoignable. Réessayez dans un instant.')
  }
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.access_token) {
    throw new OidcError(
      data?.error_description ?? `Connexion refusée par Keycloak (${res.status}).`,
    )
  }
  return data as TokenResponse
}

function keep(tokens: TokenResponse) {
  accessToken = tokens.access_token
  refreshToken = tokens.refresh_token ?? null
  if (tokens.id_token) idToken = tokens.id_token
  expiresAt = Date.now() + tokens.expires_in * 1000
}

export function clearTokens() {
  accessToken = null
  refreshToken = null
  idToken = null
  expiresAt = 0
}

export const hasTokens = () => accessToken !== null

// Vrai si l'utilisateur s'est connecté dans cet onglet et ne s'est pas déconnecté :
// la page de connexion relance alors le flux sans attendre de clic (SSO Keycloak).
export const hasSessionHint = () => sessionStorage.getItem(SESSION_HINT_KEY) === '1'
export const clearSessionHint = () => sessionStorage.removeItem(SESSION_HINT_KEY)

// Étape 1 : redirection vers la page de connexion Keycloak.
export async function startLogin(returnTo?: string): Promise<void> {
  const { authorization_endpoint } = await getDiscovery()
  const pending: PendingLogin = {
    state: randomString(),
    nonce: randomString(),
    verifier: randomString(48),
    returnTo: safePath(returnTo),
  }
  sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending))

  const url = new URL(authorization_endpoint)
  url.search = new URLSearchParams({
    client_id: runtimeConfig.oidcClientId,
    response_type: 'code',
    scope: 'openid profile',
    redirect_uri: callbackUri(),
    state: pending.state,
    nonce: pending.nonce,
    code_challenge: await pkceChallenge(pending.verifier),
    code_challenge_method: 'S256',
  }).toString()
  window.location.assign(url)
}

// Étape 2 : retour de Keycloak sur /connexion/retour, échange du code contre les jetons.
// Renvoie le chemin demandé avant la connexion ('' si aucun).
export async function completeLogin(search: string): Promise<string> {
  const params = new URLSearchParams(search)
  const raw = sessionStorage.getItem(PENDING_KEY)
  sessionStorage.removeItem(PENDING_KEY)

  const error = params.get('error')
  if (error) throw new OidcError(params.get('error_description') ?? `Connexion refusée (${error}).`)
  if (!raw) throw new OidcError('Connexion expirée ou commencée dans un autre onglet. Recommencez.')

  const pending = JSON.parse(raw) as PendingLogin
  const code = params.get('code')
  if (!code || params.get('state') !== pending.state) {
    throw new OidcError('Réponse de connexion invalide. Recommencez.')
  }

  const tokens = await tokenRequest({
    grant_type: 'authorization_code',
    code,
    redirect_uri: callbackUri(),
    code_verifier: pending.verifier,
  })
  if (!tokens.id_token || jwtClaims(tokens.id_token).nonce !== pending.nonce) {
    throw new OidcError('Réponse de connexion invalide (nonce). Recommencez.')
  }
  keep(tokens)
  sessionStorage.setItem(SESSION_HINT_KEY, '1')
  return pending.returnTo
}

// Jeton d'accès valide, renouvelé si besoin ; null si la session Keycloak est terminée.
export async function getAccessToken(): Promise<string | null> {
  if (!accessToken) return null
  if (Date.now() < expiresAt - REFRESH_MARGIN_MS || !refreshToken) return accessToken

  // Plusieurs appels simultanés partagent le même renouvellement.
  refreshing ??= tokenRequest({ grant_type: 'refresh_token', refresh_token: refreshToken })
    .then((tokens) => {
      keep(tokens)
      return accessToken
    })
    .catch(() => {
      clearTokens()
      return null
    })
    .finally(() => {
      refreshing = null
    })
  return refreshing
}

// Déconnexion : jetons oubliés, puis fin de la session SSO chez Keycloak, retour sur /connexion.
export async function logout(): Promise<void> {
  const hint = idToken
  clearTokens()
  clearSessionHint()
  let endSession: string | undefined
  try {
    endSession = (await getDiscovery()).end_session_endpoint
  } catch {
    endSession = undefined
  }
  if (!endSession) {
    window.location.assign(afterLogoutUri())
    return
  }
  const url = new URL(endSession)
  url.search = new URLSearchParams({
    client_id: runtimeConfig.oidcClientId,
    post_logout_redirect_uri: afterLogoutUri(),
    ...(hint ? { id_token_hint: hint } : {}),
  }).toString()
  window.location.assign(url)
}
