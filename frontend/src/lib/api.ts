import axios, { isAxiosError } from 'axios'

// Same origin as the page: Vite proxies /api and /sanctum to Laravel in
// development, and Laravel serves the built app in production.
export const api = axios.create({
  withCredentials: true,
  withXSRFToken: true,
  headers: {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  },
})

// An ended session (401) or a stale CSRF token (419) sends the user back to login.
const publicPaths = ['/login', '/forgot-password', '/reset-password']
api.interceptors.response.use(undefined, (error) => {
  const status = isAxiosError(error) ? error.response?.status : undefined
  if ((status === 401 || status === 419) && !publicPaths.includes(window.location.pathname)) {
    window.location.assign('/login')
  }
  return Promise.reject(error)
})

export type Role = 'admin' | 'psychologist' | 'teacher'

export type StaffGender = 'male' | 'female' | 'other'

export type Qualification = { degree: string; institution: string; year: number }

export type Job = { organisation: string; role: string; from_year: number; to_year: number | null }

export type User = {
  id: number
  slug?: string
  name: string
  email: string
  phone: string | null
  address?: string | null
  gender: StaffGender | null
  dob?: string | null
  role: Role
  designation: string | null
  rci_crr_no: string | null
  photo_url: string | null
  qualifications: Qualification[]
  work_history: Job[]
  languages: string[]
  is_active: boolean
  last_login_at: string | null
  created_at: string | null
}

export type PageMeta = {
  current_page: number
  last_page: number
  per_page: number
  total: number
  from: number | null
  to: number | null
}

export type Paginated<T> = { data: T[]; meta: PageMeta }

export type FieldErrors = Record<string, string[]>

/** Laravel's 422 validation errors, by field, or null for any other error. */
export function getFieldErrors(error: unknown): FieldErrors | null {
  if (isAxiosError(error) && error.response?.status === 422) {
    return (error.response.data as { errors?: FieldErrors } | undefined)?.errors ?? {}
  }
  return null
}

/** A message to show the user for a failed request. */
export function getErrorMessage(error: unknown): string {
  if (isAxiosError(error)) {
    const message = (error.response?.data as { message?: string } | undefined)?.message
    return message || 'Could not reach the server. Check your connection and try again.'
  }
  return 'Something went wrong.'
}

export async function ensureCsrfCookie(): Promise<void> {
  await api.get('/sanctum/csrf-cookie')
}

export async function login(email: string, password: string): Promise<User> {
  await ensureCsrfCookie()
  const { data } = await api.post<{ data: User }>('/api/login', { email, password })
  return data.data
}

export async function logout(): Promise<void> {
  await api.post('/api/logout')
}

export async function fetchMe(): Promise<User> {
  const { data } = await api.get<{ data: User }>('/api/me')
  return data.data
}

export async function requestPasswordReset(email: string): Promise<string> {
  await ensureCsrfCookie()
  const { data } = await api.post<{ message: string }>('/api/forgot-password', { email })
  return data.message
}

export async function resetPassword(input: {
  token: string
  email: string
  password: string
  password_confirmation: string
}): Promise<string> {
  await ensureCsrfCookie()
  const { data } = await api.post<{ message: string }>('/api/reset-password', input)
  return data.message
}
