// Client HTTP de l'API : même origine (/api), jeton Bearer, erreurs JSON normalisées.

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: unknown

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
  }
}

// Peut être asynchrone : en mode oidc, le jeton est renouvelé avant l'appel s'il va expirer.
type TokenProvider = () => string | null | Promise<string | null>
type UnauthorizedHandler = () => void

let getToken: TokenProvider = () => null
let onUnauthorized: UnauthorizedHandler = () => {}

// Branché par le store d'authentification au démarrage.
export function configureHttp(options: {
  getToken: TokenProvider
  onUnauthorized: UnauthorizedHandler
}) {
  getToken = options.getToken
  onUnauthorized = options.onUnauthorized
}

type Query = Record<string, string | number | undefined | null>

function buildUrl(path: string, query?: Query): string {
  const params = new URLSearchParams()
  for (const [k, v] of Object.entries(query ?? {})) {
    if (v !== undefined && v !== null && v !== '') params.set(k, String(v))
  }
  const qs = params.toString()
  return `/api${path}${qs ? `?${qs}` : ''}`
}

async function request<T>(
  method: string,
  path: string,
  options: { query?: Query; body?: unknown } = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  const token = await getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'

  let res: Response
  try {
    res = await fetch(buildUrl(path, options.query), {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    })
  } catch {
    throw new ApiError(0, 'network', 'Connexion impossible. Vérifiez le réseau et réessayez.')
  }

  if (res.status === 401) onUnauthorized()
  if (res.status === 204) return undefined as T

  const data = res.headers.get('content-type')?.includes('json') ? await res.json() : null
  if (!res.ok) {
    throw new ApiError(
      res.status,
      data?.error ?? 'error',
      data?.message ?? `Erreur ${res.status}`,
      data?.details,
    )
  }
  return data as T
}

// Téléchargement d'un fichier protégé (PDF, CSV) : le jeton ne peut pas passer par un simple lien.
export async function download(path: string, query?: Query): Promise<void> {
  const token = await getToken()
  const res = await fetch(buildUrl(path, query), {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!res.ok) {
    const data = res.headers.get('content-type')?.includes('json') ? await res.json() : null
    throw new ApiError(res.status, data?.error ?? 'error', data?.message ?? `Erreur ${res.status}`)
  }
  const disposition = res.headers.get('content-disposition') ?? ''
  const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? 'export'
  const url = URL.createObjectURL(await res.blob())
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const http = {
  get: <T>(path: string, query?: Query) => request<T>('GET', path, { query }),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, { body: body ?? {} }),
  put: <T>(path: string, body: unknown) => request<T>('PUT', path, { body }),
  delete: <T>(path: string, query?: Query) => request<T>('DELETE', path, { query }),
}
