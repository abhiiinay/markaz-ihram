import { api, type Paginated } from '@/lib/api'

export type ActivityKind = 'logins' | 'failed_logins' | 'staff' | 'counseling' | 'remedial'

export type ActivityLine = {
  id: number
  at: string
  log: string
  event: string
  who: { id: number; name: string } | null
  summary: string
  details: string[]
  record: { type: 'staff' | 'counseling' | 'assessment' | 'training'; id: number; label: string } | null
  ip: string | null
}

export type ActivityFilters = {
  kind: ActivityKind | ''
  user: string
  from: string
  to: string
  page: number
}

export type ActivityPage = Paginated<ActivityLine> & { people: { id: number; name: string }[] }

export async function listActivity(filters: ActivityFilters): Promise<ActivityPage> {
  const params = Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== '' && value !== 1))
  const { data } = await api.get<ActivityPage>('/api/activity', { params })
  return data
}
