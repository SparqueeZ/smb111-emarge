<script setup lang="ts">
import { ref, watch, onMounted } from 'vue'
import { X } from 'lucide-vue-next'

// Boîte de dialogue modale native (<dialog>) : focus piégé et Échap gérés par le navigateur.
const props = defineProps<{ open: boolean; title: string; wide?: boolean }>()
const emit = defineEmits<{ close: [] }>()

const dialog = ref<HTMLDialogElement>()

function sync() {
  if (!dialog.value) return
  if (props.open && !dialog.value.open) dialog.value.showModal()
  if (!props.open && dialog.value.open) dialog.value.close()
}

watch(() => props.open, sync)
onMounted(sync)

function onBackdrop(event: MouseEvent) {
  if (event.target === dialog.value) emit('close')
}
</script>

<template>
  <dialog ref="dialog" class="dialog" :class="{ wide }" @close="emit('close')" @click="onBackdrop">
    <div class="dialog-body">
      <header class="dialog-header">
        <h2>{{ title }}</h2>
        <button class="btn btn-icon close" type="button" aria-label="Fermer" @click="emit('close')">
          <X />
        </button>
      </header>
      <slot />
    </div>
  </dialog>
</template>

<style scoped>
.dialog {
  width: min(520px, calc(100vw - 2rem));
  padding: 0;
  border: 0;
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-raised);
}

.dialog.wide {
  width: min(720px, calc(100vw - 2rem));
}

.dialog::backdrop {
  background: rgb(22 24 29 / 45%);
}

.dialog-body {
  padding: 1.5rem;
}

.dialog-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1.25rem;
}

.close {
  min-height: 40px;
  min-width: 40px;
}
</style>
