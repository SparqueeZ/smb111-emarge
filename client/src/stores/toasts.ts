import { ref } from 'vue'
import { defineStore } from 'pinia'

export interface Toast {
  id: number
  kind: 'success' | 'error' | 'info'
  message: string
}

// Messages éphémères (confirmation d'action, erreur réseau…).
export const useToastStore = defineStore('toasts', () => {
  const toasts = ref<Toast[]>([])
  let seq = 0

  function push(kind: Toast['kind'], message: string, duration = 4500) {
    const id = ++seq
    toasts.value.push({ id, kind, message })
    setTimeout(() => dismiss(id), duration)
  }

  function dismiss(id: number) {
    toasts.value = toasts.value.filter((t) => t.id !== id)
  }

  return {
    toasts,
    dismiss,
    success: (m: string) => push('success', m),
    error: (m: string) => push('error', m, 7000),
    info: (m: string) => push('info', m),
  }
})
