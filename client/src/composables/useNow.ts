import { onScopeDispose, readonly, ref } from 'vue'

// Horloge partagée : un seul intervalle pour tous les composants abonnés.
const now = ref(Date.now())
let subscribers = 0
let timer: ReturnType<typeof setInterval> | undefined

export function useNow() {
  subscribers++
  if (!timer) {
    now.value = Date.now()
    timer = setInterval(() => (now.value = Date.now()), 1000)
  }
  onScopeDispose(() => {
    subscribers--
    if (subscribers === 0 && timer) {
      clearInterval(timer)
      timer = undefined
    }
  })
  return readonly(now)
}
