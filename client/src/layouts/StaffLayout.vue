<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { CalendarDays, FileText, Pencil, RotateCcw, Table2, Users } from 'lucide-vue-next'
import { authApi } from '@/api'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppLogo from '@/components/ui/AppLogo.vue'
import { errorMessage } from '@/composables/useAsync'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toasts'
import { fullName, ROLE_LABEL } from '@/utils/labels'

// Espace équipe pédagogique et gestion : poste fixe ou portable, menu latéral (maquettes 8 à 14).
const auth = useAuthStore()
const toasts = useToastStore()
const router = useRouter()

const nav = computed(() =>
  auth.role === 'gestionnaire'
    ? [
        { to: '/gestion/planning', label: 'Planning', icon: Table2 },
        { to: '/gestion/seances', label: 'Séances et feuilles', icon: FileText },
        { to: '/gestion/groupes', label: 'Groupes', icon: Users },
        { to: '/gestion/corrections', label: 'Corrections', icon: Pencil },
      ]
    : [
        { to: '/formateur', label: 'Ma journée', icon: CalendarDays, exact: true },
        { to: '/formateur/emploi-du-temps', label: 'Emploi du temps', icon: Table2 },
        { to: '/formateur/groupes', label: 'Mes groupes', icon: Users },
        { to: '/formateur/corrections', label: 'Corrections', icon: Pencil },
      ],
)

function logout() {
  auth.logout()
  router.push('/connexion')
}

// US20 : remise à zéro de la démonstration (mode dev, gestion uniquement).
const resetOpen = ref(false)
const resetting = ref(false)
async function resetDemo() {
  resetting.value = true
  try {
    await authApi.devReset()
    toasts.success('Données de démonstration réinitialisées. Reconnectez-vous.')
    resetOpen.value = false
    logout()
  } catch (err) {
    toasts.error(errorMessage(err))
  } finally {
    resetting.value = false
  }
}
</script>

<template>
  <div class="staff">
    <aside class="sidebar">
      <RouterLink :to="auth.home" class="brand"><AppLogo inverted /></RouterLink>
      <nav class="nav" aria-label="Navigation principale">
        <RouterLink
          v-for="item in nav"
          :key="item.to"
          :to="item.to"
          class="nav-item"
          :exact-active-class="item.exact ? 'active' : ''"
          :active-class="item.exact ? '' : 'active'"
        >
          <component :is="item.icon" aria-hidden="true" />
          {{ item.label }}
        </RouterLink>
      </nav>
      <div v-if="auth.user" class="who">
        <strong>{{ fullName(auth.user) }}</strong>
        <span>{{ ROLE_LABEL[auth.user.role] }}</span>
        <button type="button" class="link logout" @click="logout">Se déconnecter</button>
        <button
          v-if="auth.user.authMode === 'dev' && auth.role === 'gestionnaire'"
          type="button"
          class="reset"
          @click="resetOpen = true"
        >
          <RotateCcw aria-hidden="true" /> Réinitialiser la démo
        </button>
      </div>
    </aside>

    <main class="staff-main">
      <RouterView />
    </main>

    <AppDialog
      :open="resetOpen"
      title="Réinitialiser la démonstration ?"
      @close="resetOpen = false"
    >
      <p class="muted">
        Toutes les données (séances, signatures, corrections, groupes) sont effacées puis recréées
        autour de la date du jour. Chaque personne connectée devra se reconnecter.
      </p>
      <div class="dialog-actions">
        <button type="button" class="btn btn-ghost" @click="resetOpen = false">Annuler</button>
        <button type="button" class="btn btn-primary" :disabled="resetting" @click="resetDemo">
          Réinitialiser
        </button>
      </div>
    </AppDialog>
  </div>
</template>

<style scoped>
.staff {
  display: grid;
  grid-template-columns: var(--sidebar-width) 1fr;
  min-height: 100dvh;
}

.sidebar {
  position: sticky;
  top: 0;
  display: flex;
  flex-direction: column;
  height: 100dvh;
  padding: 2rem 1.25rem 1.75rem;
  background: var(--c-sidebar);
  color: var(--c-sidebar-ink);
}

.brand {
  padding-left: 0.5rem;
  text-decoration: none;
}

.nav {
  display: grid;
  gap: 0.35rem;
  margin-top: 2.25rem;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 0.85rem;
  padding: 0.8rem 1rem;
  border-radius: var(--radius-md);
  color: var(--c-sidebar-ink);
  font-weight: 600;
  font-size: 1.05rem;
  text-decoration: none;
}

.nav-item svg {
  width: 1.3rem;
  height: 1.3rem;
}

.nav-item:hover {
  background: rgb(255 255 255 / 7%);
}

.nav-item.active {
  background: var(--c-accent);
  color: var(--c-ink);
  font-weight: 700;
}

.who {
  display: grid;
  gap: 0.2rem;
  margin-top: auto;
  padding: 1.25rem 0.75rem 0;
  border-top: 1px solid rgb(255 255 255 / 15%);
}

.who strong {
  color: #fff;
  font-size: 1.05rem;
}

.who span {
  color: #9da2ad;
}

.logout {
  justify-self: start;
  margin-top: 0.75rem;
  color: #fff;
}

.reset {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  justify-self: start;
  margin-top: 0.75rem;
  padding: 0;
  border: 0;
  background: none;
  color: #9da2ad;
  font-size: 0.9rem;
}

.reset svg {
  width: 1rem;
  height: 1rem;
}

.staff-main {
  min-width: 0;
  padding: 2.5rem clamp(1.25rem, 3vw, 3.5rem) 3rem;
}

.dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  margin-top: 1.5rem;
}

@media (max-width: 900px) {
  .staff {
    grid-template-columns: 1fr;
  }

  .sidebar {
    position: static;
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem 1.5rem;
    height: auto;
    padding: 1rem 1.25rem;
  }

  .nav {
    display: flex;
    flex-wrap: wrap;
    margin-top: 0;
  }

  .who {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.5rem 1rem;
    margin: 0;
    padding: 0;
    border: 0;
  }

  .logout,
  .reset {
    margin-top: 0;
  }
}
</style>
