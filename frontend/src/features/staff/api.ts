import { api, type Job, type Paginated, type Qualification, type Role, type StaffGender, type User } from '@/lib/api'
import type { ActivityLine } from '@/features/activity/api'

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
  address: string | null
  gender: StaffGender | null
  dob: string | null
  role: Role
  designation: string | null
  rci_crr_no: string | null
  qualifications: Qualification[]
  work_history: Job[]
  languages: string[]
}

export type StaffCounts = {
  total: number
  active: number
  inactive: number
  roles: Record<Role, number>
}

/** Headcounts for the pills. They cover all staff, whatever the list is filtered by. */
export async function getStaffCounts(): Promise<StaffCounts> {
  const { data } = await api.get<{ data: StaffCounts }>('/api/users/counts')
  return data.data
}

export async function listStaff(filters: StaffFilters): Promise<Paginated<User>> {
  const params = Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== ''))
  const { data } = await api.get<Paginated<User>>('/api/users', { params: { ...params, per_page: 20 } })
  return data
}

export type StaffWorkload =
  | {
      role: 'teacher'
      students: number
      in_training: number
      waiting_to_start: number
      completed_this_month: number
      last_diary_entry_on: string | null
    }
  | {
      role: 'psychologist'
      active_clients: number
      overdue_followups: number
      sessions_this_month: number
      closed_cases: number
      last_session_on: string | null
    }

export type StaffProfile = User & {
  workload?: StaffWorkload | null
  recent_activity?: ActivityLine[]
}

export async function getStaff(id: number | string): Promise<StaffProfile> {
  const { data } = await api.get<{
    data: User
    workload?: StaffWorkload | null
    recent_activity?: ActivityLine[]
  }>(`/api/users/${id}`)
  return {
    ...data.data,
    workload: data.workload ?? null,
    recent_activity: data.recent_activity ?? [],
  }
}

export async function createStaff(input: StaffInput): Promise<User> {
  const { data } = await api.post<{ data: User }>('/api/users', input)
  return data.data
}

/** Send only the fields that changed; the server leaves everything else as it is. */
export async function updateStaff(id: number, changes: Partial<StaffInput>): Promise<User> {
  const { data } = await api.patch<{ data: User }>(`/api/users/${id}`, changes)
  return data.data
}

export async function setStaffActive(id: number, isActive: boolean): Promise<User> {
  const { data } = await api.patch<{ data: User }>(`/api/users/${id}/status`, { is_active: isActive })
  return data.data
}

export async function deleteStaff(id: number): Promise<void> {
  await api.delete(`/api/users/${id}`)
}

export async function sendStaffPasswordReset(id: number): Promise<string> {
  const { data } = await api.post<{ message: string }>(`/api/users/${id}/password-reset`)
  return data.message
}

export async function uploadStaffPhoto(id: number, photo: File): Promise<User> {
  const body = new FormData()
  body.append('photo', photo)
  const { data } = await api.post<{ data: User }>(`/api/users/${id}/photo`, body)
  return data.data
}

export async function deleteStaffPhoto(id: number): Promise<User> {
  const { data } = await api.delete<{ data: User }>(`/api/users/${id}/photo`)
  return data.data
}
