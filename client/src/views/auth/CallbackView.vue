<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppLogo from '@/components/ui/AppLogo.vue'
import { errorMessage } from '@/composables/useAsync'
import { useAuthStore } from '@/stores/auth'

// Retour de Keycloak (mode oidc) : échange du code, lecture du profil, puis espace du rôle.
const auth = useAuthStore()
const router = useRouter()
const error = ref<string | null>(null)

onMounted(async () => {
  try {
    const returnTo = await auth.completeLogin(window.location.search)
    await router.replace(returnTo || auth.home)
  } catch (err) {
    error.value = errorMessage(err)
  }
})
</script>

<template>
  <div class="callback">
    <AppLogo />
    <template v-if="error">
      <h1>Connexion impossible</h1>
      <p class="notice notice-error">{{ error }}</p>
      <RouterLink to="/connexion" class="btn btn-primary">Revenir à la connexion</RouterLink>
    </template>
    <p v-else class="muted">Connexion en cours…</p>
  </div>
</template>

<style scoped>
.callback {
  display: grid;
  gap: 1rem;
  justify-items: start;
  max-width: 560px;
  margin: 0 auto;
  padding: 2.5rem 1.25rem 3rem;
}
</style>
