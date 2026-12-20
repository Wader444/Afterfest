const base = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')
const TOKEN_KEY = 'afterfest-jwt'
const USER_KEY = 'afterfest-user'

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

export function getStoredToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) || ''
  } catch {
    return ''
  }
}

export function setStoredSession(token: string, user: unknown) {
  try {
    localStorage.setItem(TOKEN_KEY, token)
    localStorage.setItem(USER_KEY, JSON.stringify(user))
  } catch {
    /* ignore storage errors */
  }
}

export function clearStoredSession() {
  try {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
  } catch {
    /* ignore storage errors */
  }
}

export function getStoredUser<T>(): T | null {
  try {
    const raw = localStorage.getItem(USER_KEY)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

export async function api<T>(
  path: string,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE' = 'GET',
  data?: unknown,
  token?: string
): Promise<T> {
  const authToken = token ?? getStoredToken()
  const res = await fetch(base + path, {
    method,
    cache: 'no-store',
    signal: AbortSignal.timeout(9000),
    headers: {
      ...(data !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(authToken ? { authorization: 'Bearer ' + authToken } : {})
    },
    ...(data !== undefined ? { body: JSON.stringify(data) } : {})
  })
  const body = await res.json().catch(() => null)
  if (!res.ok) {
    throw new ApiError(body?.error || 'Request could not be completed.', res.status)
  }
  if (!body) {
    throw new Error('The server returned an empty response.')
  }
  return body as T
}

export function formatIST(value?: string): string {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(+d)) return ''
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
    hour12: false
  })
}

export function titleCase(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : ''
}

export const isBookable = (t: { status: string; seats: number }) =>
  ['scheduled', 'boarding', 'delayed'].includes(t.status) && t.seats > 0
