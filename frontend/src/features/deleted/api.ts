import { api } from '@/lib/api'

export type DeletedType = 'counseling-clients' | 'remedial-students' | 'training-records' | 'staff-accounts'

export type DeletedItem = {
  id: number
  type: DeletedType
  number: string
  name: string
  deleted_at: string | null
  deleted_by: string | null
  reason: string | null
}

export async function listDeleted(type: DeletedType): Promise<DeletedItem[]> {
  const { data } = await api.get<{ data: DeletedItem[] }>('/api/deleted', { params: { type } })
  return data.data
}

export async function restoreDeleted(type: DeletedType, id: number): Promise<void> {
  await api.post(`/api/deleted/${type}/${id}/restore`)
}

