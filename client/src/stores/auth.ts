import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { authApi } from '@/api'
import { configureHttp } from '@/api/http'
import type { Me, Role } from '@/api/types'

// Mode dev uniquement : le jeton simulé survit au rechargement de l'onglet (sessionStorage).
// Avec Keycloak, le jeton restera en mémoire seulement (brief §3), géré par le client OIDC.
const DEV_TOKEN_KEY = 'emarge.dev-token'

export const HOME_BY_ROLE: Record<Role, string> = {
  apprenant: '/apprenant',
  formateur: '/formateur',
  gestionnaire: '/gestion/planning',
}

export const useAuthStore = defineStore('auth', () => {
  const token = ref<string | null>(sessionStorage.getItem(DEV_TOKEN_KEY))
  const user = ref<Me | null>(null)

  const isAuthenticated = computed(() => Boolean(token.value && user.value))
  const role = computed<Role | null>(() => user.value?.role ?? null)
  const home = computed(() => (role.value ? HOME_BY_ROLE[role.value] : '/connexion'))

  function hasRole(...roles: Role[]) {
    return Boolean(user.value?.roles.some((r) => roles.includes(r)))
  }

  function setToken(value: string | null) {
    token.value = value
    if (value) sessionStorage.setItem(DEV_TOKEN_KEY, value)
    else sessionStorage.removeItem(DEV_TOKEN_KEY)
  }

  // Restaure la session au démarrage si un jeton est présent.
  async function restore(): Promise<void> {
    if (!token.value || user.value) return
    try {
      user.value = await authApi.me()
    } catch {
      setToken(null)
    }
  }

  async function loginDev(identifiant: string): Promise<void> {
    const { token: t } = await authApi.devLogin(identifiant)
    setToken(t)
    user.value = await authApi.me()
  }

  function logout() {
    setToken(null)
    user.value = null
  }

  configureHttp({
    getToken: () => token.value,
    onUnauthorized: () => {
      if (!token.value) return
      logout()
      const redirect = window.location.pathname + window.location.search
      window.location.assign(`/connexion?redirect=${encodeURIComponent(redirect)}`)
    },
  })

  return { token, user, isAuthenticated, role, home, hasRole, restore, loginDev, logout }
})
