import { ApiUnreachableError } from '../profile/ApiProfileRepository'

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>

/** The API base URL from the build environment, or '' when no server is configured. */
export const getApiUrl = (): string => (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '')

export interface ApiCall {
  baseUrl: string
  method: string
  path: string
  body?: unknown
  /** Session token, sent as a Bearer header. */
  token?: string | null
  fetchFn?: FetchLike
  timeoutMs?: number
}

/**
 * One request with a timeout. Network failures and 5xx answers throw ApiUnreachableError so callers can
 * fall back to this device. Every other status is returned for the caller to read.
 */
export async function apiFetch({ baseUrl, method, path, body, token, fetchFn = (i, init) => fetch(i, init), timeoutMs = 5000 }: ApiCall): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const headers: Record<string, string> = {}
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    if (token) headers.Authorization = `Bearer ${token}`
    const res = await fetchFn(`${baseUrl}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    })
    if (res.status >= 500) throw new ApiUnreachableError(`Server responded ${res.status}`)
    return res
  } catch (err) {
    if (err instanceof ApiUnreachableError) throw err
    throw new ApiUnreachableError()
  } finally {
    clearTimeout(timer)
  }
}

/** The server's own message from its error body, or a fallback. */
export async function readErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: { message?: unknown } }
    return typeof data.error?.message === 'string' ? data.error.message : fallback
  } catch {
    return fallback
  }
}
