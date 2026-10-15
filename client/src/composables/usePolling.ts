import { onMounted, onScopeDispose } from 'vue'

// Rafraîchissement périodique (brief 12.9 : pas de WebSocket, l'API reste sans état).
// Suspendu quand l'onglet est masqué, relancé immédiatement au retour.
export function usePolling(task: () => Promise<unknown> | unknown, intervalMs: number) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let stopped = false

  const tick = async () => {
    if (stopped) return
    try {
      await task()
    } finally {
      if (!stopped && document.visibilityState === 'visible') timer = setTimeout(tick, intervalMs)
    }
  }

  const onVisibility = () => {
    clearTimeout(timer)
    if (document.visibilityState === 'visible') void tick()
  }

  onMounted(() => {
    document.addEventListener('visibilitychange', onVisibility)
    void tick()
  })
  onScopeDispose(() => {
    stopped = true
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', onVisibility)
  })

  return { refresh: tick }
}
