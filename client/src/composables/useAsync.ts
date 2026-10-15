import { ref, shallowRef, type Ref } from 'vue'
import { ApiError } from '@/api'

// Chargement d'une ressource avec état (données, chargement, erreur).
export function useAsync<T, A extends unknown[] = []>(loader: (...args: A) => Promise<T>) {
  const data = shallowRef<T>() as Ref<T | undefined>
  const loading = ref(false)
  const error = ref<string | null>(null)

  async function run(...args: A): Promise<T | undefined> {
    loading.value = true
    error.value = null
    try {
      data.value = await loader(...args)
      return data.value
    } catch (err) {
      error.value = errorMessage(err)
      return undefined
    } finally {
      loading.value = false
    }
  }

  return { data, loading, error, run }
}

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message
  return 'Une erreur inattendue est survenue.'
}
