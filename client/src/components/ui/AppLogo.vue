<script setup lang="ts">
defineProps<{ inverted?: boolean }>()
</script>

<template>
  <span class="logo" :class="{ inverted }">
    <span class="mark" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none">
        <path
          d="M4 14c1.2-4 2.4-4 3.6 0s2.4 4 3.6 0 2.4-6 4.2-2.4c.9 1.8 1.8 2.4 4.6 1.4"
          stroke="currentColor"
          stroke-width="2.4"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </span>
    <span class="name">Émarge</span>
  </span>
</template>

<style scoped>
.logo {
  display: inline-flex;
  align-items: center;
  gap: 0.75rem;
  color: var(--c-ink);
  font-weight: 800;
  font-size: 1.6rem;
  letter-spacing: -0.01em;
}

.logo.inverted {
  color: #fff;
}

.mark {
  display: grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: 10px;
  background: var(--c-accent);
  color: var(--c-ink);
}

.mark svg {
  width: 1.6rem;
  height: 1.6rem;
}
</style>
