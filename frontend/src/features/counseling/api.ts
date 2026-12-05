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

export async function getClient(id: number): Promise<Client> {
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
