import { api } from '@/lib/api'

export type PasswordChange = {
  current_password: string
  password: string
  password_confirmation: string
}

export async function changePassword(input: PasswordChange): Promise<string> {
  const { data } = await api.put<{ message: string }>('/api/me/password', input)
  return data.message
}

/** How many idle minutes the server allows before the session ends. */
export async function fetchSessionTimeout(): Promise<number> {
  const { data } = await api.get<{ timeout_minutes: number }>('/api/me/session')
  return data.timeout_minutes
}

/** Any request keeps the server session alive; this is the cheapest one. */
export async function keepSessionAlive(): Promise<void> {
  await api.get('/api/me/session')
}

/** Logs out and tells the activity log it was the idle timeout. */
export async function logoutForIdle(): Promise<void> {
  await api.post('/api/logout', { reason: 'idle' })
}
