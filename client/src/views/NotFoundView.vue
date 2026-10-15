<script setup lang="ts">
import AppLogo from '@/components/ui/AppLogo.vue'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
</script>

<template>
  <div class="not-found">
    <AppLogo />
    <h1>Page introuvable</h1>
    <p class="muted">Cette adresse ne correspond à aucune page d'Émarge.</p>
    <RouterLink :to="auth.isAuthenticated ? auth.home : '/connexion'" class="btn btn-primary">
      Revenir à l'accueil
    </RouterLink>
  </div>
</template>

<style scoped>
.not-found {
  display: grid;
  justify-items: start;
  gap: 1.25rem;
  max-width: 560px;
  margin: 0 auto;
  padding: 3rem 1.25rem;
}
</style>
