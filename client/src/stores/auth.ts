import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { authApi } from '@/api'
import { configureHttp } from '@/api/http'
import type { Me, Role } from '@/api/types'
import * as oidc from '@/auth/oidc'
import { runtimeConfig } from '@/config'

// Deux modes, choisis par /config.js (AUTH_MODE) :
// - dev : connexion simulée par l'API ; le jeton survit au rechargement de l'onglet (sessionStorage).
// - oidc : Keycloak ; les jetons restent en mémoire, dans le module auth/oidc (brief §3).
const DEV_TOKEN_KEY = 'emarge.dev-token'

export const HOME_BY_ROLE: Record<Role, string> = {
  apprenant: '/apprenant',
  formateur: '/formateur',
  gestionnaire: '/gestion/planning',
}

export const useAuthStore = defineStore('auth', () => {
  const mode = runtimeConfig.authMode
  const devToken = ref<string | null>(mode === 'dev' ? sessionStorage.getItem(DEV_TOKEN_KEY) : null)
  const user = ref<Me | null>(null)

  const isAuthenticated = computed(() => Boolean(user.value))
  const role = computed<Role | null>(() => user.value?.role ?? null)
  const home = computed(() => (role.value ? HOME_BY_ROLE[role.value] : '/connexion'))

  function hasRole(...roles: Role[]) {
    return Boolean(user.value?.roles.some((r) => roles.includes(r)))
  }

  function setDevToken(value: string | null) {
    devToken.value = value
    if (value) sessionStorage.setItem(DEV_TOKEN_KEY, value)
    else sessionStorage.removeItem(DEV_TOKEN_KEY)
  }

  function hasToken() {
    return mode === 'dev' ? Boolean(devToken.value) : oidc.hasTokens()
  }

  // Restaure la session au démarrage si un jeton est présent.
  async function restore(): Promise<void> {
    if (user.value || !hasToken()) return
    try {
      user.value = await authApi.me()
    } catch {
      if (mode === 'dev') setDevToken(null)
      else oidc.clearTokens()
    }
  }

  async function loginDev(identifiant: string): Promise<void> {
    const { token } = await authApi.devLogin(identifiant)
    setDevToken(token)
    user.value = await authApi.me()
  }

  // Mode oidc : départ vers Keycloak, puis retour sur /connexion/retour.
  function startLogin(returnTo?: string): Promise<void> {
    return oidc.startLogin(returnTo)
  }

  async function completeLogin(search: string): Promise<string> {
    try {
      const returnTo = await oidc.completeLogin(search)
      user.value = await authApi.me()
      return returnTo
    } catch (err) {
      // Pas de relance automatique depuis /connexion : l'erreur reste affichée.
      oidc.clearTokens()
      oidc.clearSessionHint()
      throw err
    }
  }

  function logout() {
    user.value = null
    if (mode === 'dev') setDevToken(null)
    else void oidc.logout()
  }

  configureHttp({
    getToken: () => (mode === 'dev' ? devToken.value : oidc.getAccessToken()),
    onUnauthorized: () => {
      // Avant d'avoir un utilisateur (connexion en cours), l'erreur est traitée par l'appelant.
      if (!user.value) return
      user.value = null
      if (mode === 'dev') setDevToken(null)
      else oidc.clearTokens()
      const redirect = window.location.pathname + window.location.search
      window.location.assign(`/connexion?redirect=${encodeURIComponent(redirect)}`)
    },
  })

  return {
    mode,
    user,
    isAuthenticated,
    role,
    home,
    hasRole,
    restore,
    loginDev,
    startLogin,
    completeLogin,
    logout,
  }
})
