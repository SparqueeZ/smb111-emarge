<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { LogIn } from 'lucide-vue-next'
import { authApi } from '@/api'
import type { DevAccount, Role } from '@/api/types'
import AppLogo from '@/components/ui/AppLogo.vue'
import { errorMessage, useAsync } from '@/composables/useAsync'
import { hasSessionHint } from '@/auth/oidc'
import { configError } from '@/config'
import { useAuthStore } from '@/stores/auth'

// Mode oidc : un bouton vers Keycloak, après la mention d'information (D08).
// Mode dev (AUTH_MODE=dev côté API) : connexion simulée, qui produit un jeton au format Keycloak ;
// le reste de l'application ne fait pas la différence.
const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const redirectQuery = computed(() =>
  typeof route.query.redirect === 'string' ? route.query.redirect : undefined,
)

const accounts = useAsync(authApi.devAccounts)
onMounted(() => {
  if (configError) return
  if (auth.mode === 'dev') {
    accounts.run()
    return
  }
  // Session déjà ouverte dans cet onglet (page rechargée, jeton expiré) : la session SSO de
  // Keycloak reconnecte sans mot de passe, inutile d'attendre un clic.
  if (hasSessionHint()) void oidcLogin()
})

async function oidcLogin() {
  pending.value = 'oidc'
  loginError.value = null
  try {
    await auth.startLogin(redirectQuery.value)
  } catch (err) {
    loginError.value = errorMessage(err)
    pending.value = null
  }
}

const groups: { profil: Role; title: string }[] = [
  { profil: 'gestionnaire', title: 'Gestion' },
  { profil: 'formateur', title: 'Équipe pédagogique' },
  { profil: 'apprenant', title: 'Apprenants' },
]
const byProfil = computed(() => {
  const map: Record<Role, DevAccount[]> = { gestionnaire: [], formateur: [], apprenant: [] }
  for (const a of accounts.data.value ?? []) map[a.profil].push(a)
  return map
})

// Comptes de démonstration cités par le brief, mis en avant.
const DEMO = new Set(['alice', 'bruno', 'chloe', 'damien'])

const pending = ref<string | null>(null)
const loginError = ref<string | null>(null)

async function login(identifiant: string) {
  pending.value = identifiant
  loginError.value = null
  try {
    await auth.loginDev(identifiant)
    const redirect = redirectQuery.value
    await router.replace(
      redirect?.startsWith('/') && !redirect.startsWith('//') ? redirect : auth.home,
    )
  } catch (err) {
    loginError.value = errorMessage(err)
  } finally {
    pending.value = null
  }
}
</script>

<template>
  <div class="login">
    <header class="login-head">
      <AppLogo />
      <h1>Connexion</h1>
      <p v-if="auth.mode === 'oidc'" class="muted">
        Connectez-vous avec le compte que vous a remis le centre de formation.
      </p>
      <p v-else class="muted">
        Mode démonstration : connexion simulée, sans Keycloak. Choisissez un compte pour entrer dans
        l'espace correspondant.
      </p>
    </header>

    <p v-if="configError" class="notice notice-error">{{ configError }}</p>
    <p v-if="accounts.error.value" class="notice notice-error">{{ accounts.error.value }}</p>
    <p v-if="loginError" class="notice notice-error">{{ loginError }}</p>
    <p v-if="accounts.loading.value" class="muted">Chargement des comptes…</p>

    <div v-if="auth.mode === 'oidc' && !configError" class="oidc">
      <button type="button" class="btn btn-primary" :disabled="pending !== null" @click="oidcLogin">
        <LogIn aria-hidden="true" />
        {{ pending === 'oidc' ? 'Redirection…' : 'Se connecter' }}
      </button>
    </div>

    <section v-for="g in auth.mode === 'dev' ? groups : []" :key="g.profil" class="group">
      <h2>{{ g.title }}</h2>
      <div class="accounts">
        <button
          v-for="a in byProfil[g.profil]"
          :key="a.identifiant"
          type="button"
          class="account"
          :class="{ demo: DEMO.has(a.identifiant) }"
          :disabled="pending !== null"
          @click="login(a.identifiant)"
        >
          <span class="account-name">{{ a.prenom }} {{ a.nom }}</span>
          <span class="account-id mono">{{ a.identifiant }}</span>
          <span v-if="a.premiere_connexion" class="first">1re connexion</span>
          <LogIn v-if="pending === a.identifiant" class="spin" aria-hidden="true" />
        </button>
      </div>
    </section>

    <!-- Mention d'information (D08) affichée avant la connexion. -->
    <aside class="privacy">
      <h2>Vos données</h2>
      <p>
        Émarge enregistre votre présence aux séances (heure du serveur, statut et image de votre
        signature) pour établir la feuille d'émargement exigée par les financeurs de la formation.
        Aucune géolocalisation, aucune photo, aucune analyse de votre signature. Les feuilles sont
        conservées 3 ans après la formation. Vous pouvez consulter votre historique dans l'onglet «
        Assiduité » et exercer vos droits auprès du centre de formation.
      </p>
    </aside>
  </div>
</template>

<style scoped>
.login {
  max-width: 880px;
  margin: 0 auto;
  padding: 2.5rem 1.25rem 3rem;
}

.login-head {
  display: grid;
  gap: 1rem;
  margin-bottom: 2rem;
}

.login-head h1 {
  margin-top: 1rem;
}

.oidc {
  margin-top: 1.5rem;
}

.group {
  margin-top: 1.75rem;
}

.group h2 {
  margin-bottom: 0.75rem;
  font-size: 1.1rem;
}

.accounts {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
  gap: 0.6rem;
}

.account {
  position: relative;
  display: grid;
  gap: 0.1rem;
  padding: 0.8rem 1rem;
  border: 2px solid transparent;
  border-radius: var(--radius-md);
  background: var(--c-surface);
  box-shadow: var(--shadow-card);
  text-align: left;
}

.account:hover:not(:disabled) {
  border-color: var(--c-ink);
}

.account.demo {
  border-color: var(--c-accent);
}

.account-name {
  font-weight: 700;
}

.account-id {
  color: var(--c-muted);
  font-size: 0.9rem;
}

.first {
  color: var(--c-late);
  font-size: 0.8rem;
  font-weight: 700;
}

.spin {
  position: absolute;
  top: 0.8rem;
  right: 0.8rem;
  width: 1.1rem;
}

.privacy {
  margin-top: 2.5rem;
  padding: 1.25rem 1.5rem;
  border-left: 4px solid var(--c-accent);
  border-radius: var(--radius-md);
  background: var(--c-surface);
}

.privacy h2 {
  margin-bottom: 0.4rem;
  font-size: 1rem;
}

.privacy p {
  color: var(--c-muted);
  font-size: 0.95rem;
}
</style>
