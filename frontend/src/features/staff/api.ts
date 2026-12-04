import { api, type Paginated, type Role, type User } from '@/lib/api'

export type StaffFilters = {
  q: string
  status: '' | 'active' | 'inactive'
  role: '' | Role
  page: number
}

export type StaffInput = {
  name: string
  email: string
  phone: string | null
  role: Role
}

export async function listStaff(filters: StaffFilters): Promise<Paginated<User>> {
  const params = Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== ''))
  const { data } = await api.get<Paginated<User>>('/api/users', { params: { ...params, per_page: 20 } })
  return data
}

export async function getStaff(id: number): Promise<User> {
  const { data } = await api.get<{ data: User }>(`/api/users/${id}`)
  return data.data
}

export async function createStaff(input: StaffInput): Promise<User> {
  const { data } = await api.post<{ data: User }>('/api/users', input)
  return data.data
}

export async function updateStaff(id: number, input: StaffInput): Promise<User> {
  const { data } = await api.put<{ data: User }>(`/api/users/${id}`, input)
  return data.data
}

export async function setStaffActive(id: number, isActive: boolean): Promise<User> {
  const { data } = await api.patch<{ data: User }>(`/api/users/${id}/status`, { is_active: isActive })
  return data.data
}

export async function sendStaffPasswordReset(id: number): Promise<string> {
  const { data } = await api.post<{ message: string }>(`/api/users/${id}/password-reset`)
  return data.message
}
