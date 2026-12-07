import { api } from '@/lib/api'

export type PortalSettings = {
  session_timeout_minutes: number
  diary_gap_days: number
  skip_sundays: boolean
}

export type Holiday = {
  id: number
  date: string
  name: string
}

export async function getSettings(): Promise<PortalSettings> {
  const { data } = await api.get<{ data: PortalSettings }>('/api/settings')
  return data.data
}

export async function updateSettings(input: PortalSettings): Promise<PortalSettings> {
  const { data } = await api.put<{ data: PortalSettings }>('/api/settings', input)
  return data.data
}

export async function listHolidays(year: number): Promise<Holiday[]> {
  const { data } = await api.get<{ data: Holiday[] }>('/api/holidays', { params: { year } })
  return data.data
}

export async function createHoliday(input: { date: string; name: string }): Promise<Holiday> {
  const { data } = await api.post<{ data: Holiday }>('/api/holidays', input)
  return data.data
}

export async function deleteHoliday(id: number): Promise<void> {
  await api.delete(`/api/holidays/${id}`)
}

