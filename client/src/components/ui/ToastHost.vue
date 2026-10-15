<script setup lang="ts">
import { Check, Info, TriangleAlert, X } from 'lucide-vue-next'
import { useToastStore } from '@/stores/toasts'

const store = useToastStore()
const icons = { success: Check, error: TriangleAlert, info: Info }
</script>

<template>
  <div class="toasts" role="status" aria-live="polite">
    <TransitionGroup name="toast">
      <div v-for="t in store.toasts" :key="t.id" class="toast" :class="t.kind">
        <component :is="icons[t.kind]" aria-hidden="true" />
        <span>{{ t.message }}</span>
        <button type="button" aria-label="Fermer" @click="store.dismiss(t.id)"><X /></button>
      </div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.toasts {
  position: fixed;
  right: 1rem;
  bottom: calc(1rem + env(safe-area-inset-bottom));
  z-index: 100;
  display: grid;
  gap: 0.6rem;
  width: min(420px, calc(100vw - 2rem));
}

.toast {
  display: flex;
  align-items: flex-start;
  gap: 0.6rem;
  padding: 0.85rem 1rem;
  border-radius: var(--radius-md);
  background: var(--c-ink);
  color: #fff;
  box-shadow: var(--shadow-raised);
  font-weight: 600;
}

.toast svg {
  flex: none;
  width: 1.2rem;
  height: 1.2rem;
  margin-top: 0.1rem;
}

.toast.success svg {
  color: #7ee0a0;
}

.toast.error svg {
  color: #ff9b91;
}

.toast span {
  flex: 1;
}

.toast button {
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  opacity: 0.7;
}

.toast-enter-active,
.toast-leave-active {
  transition:
    opacity 0.2s,
    transform 0.2s;
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(8px);
}
</style>
