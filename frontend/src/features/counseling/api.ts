import { api, type Paginated, type User } from '@/lib/api'
import type { CaseHistoryField, CaseStatus, ConsentBy, FamilyTree, Gender, MaritalStatus } from './options'

export type PsychologistRef = { id: number; name: string }

/** One row of the client table. */
export type ClientSummary = {
  id: number
  file_no: string
  name: string
  gender: Gender
  age: number
  phone: string
  status: CaseStatus
  enrolled_on: string
  last_activity_on: string
  next_followup_on: string | null
  sessions_count: number
  psychologist: PsychologistRef
}

/** A client's full file. */
export type Client = ClientSummary &
  Record<CaseHistoryField, string | null> & {
    informant_name: string | null
    address: string | null
    marital_status: MaritalStatus | null
    religion: string | null
    education: string | null
    occupation: string | null
    family_income: number | null
    family_size: number | null
    adults: number | null
    children: number | null
    family_tree: FamilyTree | null
    referred_to: string | null
    consent_by: ConsentBy
    consent_name: string
    consent_at: string
    created_at: string
    updated_at: string
  }

export type ClientInput = Record<CaseHistoryField, string | null> & {
  psychologist_id?: number
  enrolled_on: string
  name: string
  gender: Gender
  age: number
  informant_name: string | null
  address: string | null
  phone: string
  marital_status: MaritalStatus | null
  religion: string | null
  education: string | null
  occupation: string | null
  family_income: number | null
  family_size: number | null
  adults: number | null
  children: number | null
  family_tree: FamilyTree | null
  referred_to: string | null
  // Only when enrolling
  consent?: boolean
  consent_by?: ConsentBy
  consent_name?: string
}

export type ClientFilters = {
  q: string
  status: CaseStatus | 'all'
  psychologist_id: string
  page: number
}

export async function listClients(filters: ClientFilters): Promise<Paginated<ClientSummary>> {
  const params = Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== ''))
  const { data } = await api.get<Paginated<ClientSummary>>('/api/counseling/clients', {
    params: { ...params, per_page: 20 },
  })
  return data
}

export async function getClient(id: number | string): Promise<Client> {
  const { data } = await api.get<{ data: Client }>(`/api/counseling/clients/${id}`)
  return data.data
}

export async function createClient(input: ClientInput): Promise<Client> {
  const { data } = await api.post<{ data: Client }>('/api/counseling/clients', input)
  return data.data
}

export async function updateClient(id: number, input: ClientInput): Promise<Client> {
  const { data } = await api.put<{ data: Client }>(`/api/counseling/clients/${id}`, input)
  return data.data
}

/** Active psychologists, for the admin's choice on the form and the list filter. */
export async function listPsychologists(): Promise<PsychologistRef[]> {
  const { data } = await api.get<Paginated<User>>('/api/users', {
    params: { role: 'psychologist', status: 'active', sort: 'name', per_page: 100 },
  })
  return data.data.map((user) => ({ id: user.id, name: user.name }))
}

// --- Sessions: Day 1 after enrolment, then each follow-up ---------------------

export type CounselingSession = {
  id: number
  day_no: number
  held_on: string
  notes: string
  next_followup_on: string | null
  closes_case: boolean
  written_by: PsychologistRef | null
  /** Whether the logged-in user may still change it (the author for 7 days, the admin always). */
  can_edit: boolean
  created_at: string
  updated_at: string
}

export type SessionInput = {
  held_on: string
  notes: string
  next_followup_on: string | null
  closes_case: boolean
}

/** Newest first. */
export async function listSessions(clientId: number | string): Promise<CounselingSession[]> {
  const { data } = await api.get<{ data: CounselingSession[] }>(`/api/counseling/clients/${clientId}/sessions`)
  return data.data
}

export async function createSession(clientId: number, input: SessionInput): Promise<CounselingSession> {
  const { data } = await api.post<{ data: CounselingSession }>(`/api/counseling/clients/${clientId}/sessions`, input)
  return data.data
}

export async function updateSession(id: number, input: SessionInput): Promise<CounselingSession> {
  const { data } = await api.put<{ data: CounselingSession }>(`/api/counseling/sessions/${id}`, input)
  return data.data
}

/** Active clients whose follow-up is overdue or within the next 7 days, soonest first. */
export async function listUpcomingFollowups(): Promise<ClientSummary[]> {
  const { data } = await api.get<{ data: ClientSummary[] }>('/api/counseling/followups/upcoming')
  return data.data
}

export async function logClientPrint(id: number): Promise<void> {
  await api.post(`/api/counseling/clients/${id}/printed`)
}

export async function setClientStatus(id: number, status: 'active' | 'closed', note?: string): Promise<Client> {
  const { data } = await api.patch<{ data: Client }>(`/api/counseling/clients/${id}/status`, { status, note })
  return data.data
}

export async function deleteClient(id: number, reason: string): Promise<void> {
  await api.delete(`/api/counseling/clients/${id}`, { data: { reason } })
}

export async function rescheduleFollowup(
  id: number,
  input: { next_followup_on: string; reason?: string },
): Promise<Client> {
  const { data } = await api.patch<{ data: Client }>(`/api/counseling/clients/${id}/followup`, input)
  return data.data
}
