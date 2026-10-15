<script setup lang="ts">
import { CalendarDays, ListChecks, Table2 } from 'lucide-vue-next'

// Espace apprenant : mobile d'abord, barre d'onglets en bas (maquettes 1, 2, 7).
const tabs = [
  { to: '/apprenant', label: "Aujourd'hui", icon: CalendarDays, exact: true },
  { to: '/apprenant/emploi-du-temps', label: 'Emploi du temps', icon: Table2, exact: false },
  { to: '/apprenant/assiduite', label: 'Assiduité', icon: ListChecks, exact: false },
]
</script>

<template>
  <div class="learner">
    <main class="learner-main">
      <RouterView />
    </main>
    <nav class="tabbar" aria-label="Navigation principale">
      <RouterLink
        v-for="t in tabs"
        :key="t.to"
        :to="t.to"
        class="tab"
        :exact-active-class="t.exact ? 'active' : ''"
        :active-class="t.exact ? '' : 'active'"
      >
        <span class="tab-icon"><component :is="t.icon" aria-hidden="true" /></span>
        <span>{{ t.label }}</span>
      </RouterLink>
    </nav>
  </div>
</template>

<style scoped>
.learner {
  min-height: 100dvh;
  padding-bottom: calc(var(--tabbar-height) + env(safe-area-inset-bottom));
}

.learner-main {
  max-width: 560px;
  margin: 0 auto;
  padding: 1.5rem 1.25rem 2rem;
}

.tabbar {
  position: fixed;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 10;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  height: calc(var(--tabbar-height) + env(safe-area-inset-bottom));
  padding-bottom: env(safe-area-inset-bottom);
  border-top: 1px solid var(--c-border);
  background: var(--c-surface);
}

.tab {
  display: grid;
  place-items: center;
  align-content: center;
  gap: 0.2rem;
  color: var(--c-muted);
  font-size: 0.85rem;
  font-weight: 700;
  text-decoration: none;
}

.tab-icon {
  display: grid;
  place-items: center;
  width: 64px;
  height: 32px;
  border-radius: 16px;
}

.tab-icon svg {
  width: 1.35rem;
  height: 1.35rem;
}

.tab.active {
  color: var(--c-ink);
}

.tab.active .tab-icon {
  background: var(--c-accent);
}
</style>
