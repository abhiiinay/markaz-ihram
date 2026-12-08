import { api, type Paginated, type User } from '@/lib/api'
import type { Gender } from '@/features/counseling/options'
import type { SignatureSlot, Subject, TrainingStatus } from './options'

export type PersonRef = { id: number; name: string }

/** A student as a row or a link. */
export type StudentRef = { id: number; reg_no: string; name: string; gender: Gender; age: number }

export type Student = StudentRef & {
  dob: string | null
  education: string | null
  place: string | null
  guardian_name: string
  informant_name: string | null
  address: string | null
  phone: string
  whatsapp_no: string | null
  email: string | null
  consent_name: string
  consent_at: string
  teacher: PersonRef | null
}

export type SubjectResult = {
  needs_remedial: boolean
  reading: string | null
  copy_writing: string | null
  writing: string | null
  current_status: string | null
  training_id: number | null
  training_status: TrainingStatus | null
}

export type Assessment = {
  id: number
  assessed_on: string
  student: Student
  developmental_history: string | null
  impression: string | null
  language_for_remedial: string | null
  results: Record<Subject, SubjectResult>
  created_at: string
  updated_at: string
}

/** One row of the assessments list. */
export type AssessmentSummary = {
  id: number
  assessed_on: string
  student: StudentRef
  teacher: PersonRef | null
  remedial: { subject: Subject; training_id: number | null }[]
}

export type StudentInput = {
  name: string
  gender: Gender
  age: number
  dob: string | null
  education: string | null
  place: string | null
  guardian_name: string
  informant_name: string | null
  address: string | null
  phone: string
  whatsapp_no: string | null
  email: string | null
}

export type ResultInput = {
  needs_remedial: boolean
  reading?: string | null
  copy_writing?: string | null
  writing?: string | null
  current_status: string | null
}

export type AssessmentInput = {
  teacher_id?: number
  student_id?: number
  assessed_on: string
  student: StudentInput
  developmental_history: string | null
  impression: string | null
  language_for_remedial: string | null
  results: Record<Subject, ResultInput>
  // Only for a new student
  consent?: boolean
  consent_name?: string
}

export type QueueItem = {
  assessment_id: number
  assessed_on: string
  subject: Subject
  student: StudentRef
  teacher: PersonRef | null
}

export type TrainingSummary = {
  id: number
  subject: Subject
  status: TrainingStatus
  started_on: string
  completed_at: string | null
  days_count: number
  last_entry_on: string | null
  student: StudentRef
  teacher: PersonRef | null
}

export type DiaryDay = { day_no: number; entry_date: string; note: string | null }

export type SignatureInfo = {
  signer_name: string
  signed_at: string
  signed_by: string | null
  image_url: string
}

export const narrativeFields = [
  'diagnosis',
  'complaints_at_registration',
  'baseline_reading',
  'baseline_copying',
  'baseline_writing',
  'baseline_notes',
  'therapies_administered',
  'improvements',
  'final_reading',
  'final_copying',
  'final_writing',
  'final_notes',
  'remarks',
  'parent_feedback',
] as const

export type NarrativeField = (typeof narrativeFields)[number]

export type Training = Record<NarrativeField, string | null> & {
  id: number
  subject: Subject
  status: TrainingStatus
  started_on: string
  completed_at: string | null
  discontinued_reason: string | null
  discontinued_at: string | null
  assessment_id: number
  student: Student
  teacher: PersonRef | null
  days: DiaryDay[]
  signatures: Record<SignatureSlot, SignatureInfo | null>
  created_at: string
  updated_at: string
}

export type TrainingUpdate = Partial<Record<NarrativeField, string | null>> & { started_on: string }

export type AssessmentFilters = { q: string; teacher_id: string; page: number }
export type TrainingFilters = {
  q: string
  status: TrainingStatus | 'all'
  subject: Subject | ''
  teacher_id: string
  page: number
}

const clean = (filters: object) => Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== ''))

// --- Assessments ------------------------------------------------------------

export async function listAssessments(filters: AssessmentFilters): Promise<Paginated<AssessmentSummary>> {
  const { data } = await api.get<Paginated<AssessmentSummary>>('/api/remedial/assessments', {
    params: { ...clean(filters), per_page: 20 },
  })
  return data
}

export async function getAssessment(id: number | string): Promise<Assessment> {
  const { data } = await api.get<{ data: Assessment }>(`/api/remedial/assessments/${id}`)
  return data.data
}

export async function getStudent(id: number): Promise<Student> {
  const { data } = await api.get<{ data: Student }>(`/api/remedial/students/${id}`)
  return data.data
}

export async function createAssessment(input: AssessmentInput): Promise<Assessment> {
  const { data } = await api.post<{ data: Assessment }>('/api/remedial/assessments', input)
  return data.data
}

export async function updateAssessment(id: number, input: AssessmentInput): Promise<Assessment> {
  const { data } = await api.put<{ data: Assessment }>(`/api/remedial/assessments/${id}`, input)
  return data.data
}

/** Active teachers, for the admin's choice on the assessment form and the list filters. */
export async function listTeachers(): Promise<PersonRef[]> {
  const { data } = await api.get<Paginated<User>>('/api/users', {
    params: { role: 'teacher', status: 'active', sort: 'name', per_page: 100 },
  })
  return data.data.map((user) => ({ id: user.id, name: user.name }))
}

// --- Training ---------------------------------------------------------------

export async function getQueue(): Promise<QueueItem[]> {
  const { data } = await api.get<{ data: QueueItem[] }>('/api/remedial/training/queue')
  return data.data
}

export async function listTraining(filters: TrainingFilters): Promise<Paginated<TrainingSummary>> {
  const { data } = await api.get<Paginated<TrainingSummary>>('/api/remedial/training', {
    params: { ...clean(filters), per_page: 20 },
  })
  return data
}

export async function getTraining(id: number | string): Promise<Training> {
  const { data } = await api.get<{ data: Training }>(`/api/remedial/training/${id}`)
  return data.data
}

export async function startTraining(assessmentId: number, subject: Subject): Promise<Training> {
  const { data } = await api.post<{ data: Training }>('/api/remedial/training', {
    assessment_id: assessmentId,
    subject,
  })
  return data.data
}

export async function updateTraining(id: number, input: TrainingUpdate): Promise<Training> {
  const { data } = await api.put<{ data: Training }>(`/api/remedial/training/${id}`, input)
  return data.data
}

export async function completeTraining(id: number, payload?: { signer_name: string; signature: Blob }): Promise<Training> {
  if (payload) {
    const body = new FormData()
    body.append('signer_name', payload.signer_name)
    body.append('signature', payload.signature, 'signature.png')
    const { data } = await api.post<{ data: Training }>(`/api/remedial/training/${id}/complete`, body)
    return data.data
  }
  const { data } = await api.post<{ data: Training }>(`/api/remedial/training/${id}/complete`)
  return data.data
}

export async function reopenTraining(id: number): Promise<Training> {
  const { data } = await api.post<{ data: Training }>(`/api/remedial/training/${id}/reopen`)
  return data.data
}

export async function addDay(id: number, day: { entry_date: string; note: string }): Promise<Training> {
  const { data } = await api.post<{ data: Training }>(`/api/remedial/training/${id}/days`, day)
  return data.data
}

export async function updateDay(
  id: number,
  dayNo: number,
  day: { entry_date: string; note: string },
): Promise<Training> {
  const { data } = await api.put<{ data: Training }>(`/api/remedial/training/${id}/days/${dayNo}`, day)
  return data.data
}

export async function saveSignature(
  id: number,
  slot: SignatureSlot,
  signerName: string,
  image: Blob,
): Promise<Training> {
  const body = new FormData()
  body.append('signer_name', signerName)
  body.append('signature', new File([image], 'signature.png', { type: 'image/png' }))
  const { data } = await api.post<{ data: Training }>(`/api/remedial/training/${id}/signatures/${slot}`, body)
  return data.data
}

export async function deleteSignature(id: number, slot: SignatureSlot): Promise<Training> {
  const { data } = await api.delete<{ data: Training }>(`/api/remedial/training/${id}/signatures/${slot}`)
  return data.data
}

export async function logTrainingPrint(id: number): Promise<void> {
  await api.post(`/api/remedial/training/${id}/printed`)
}

export async function assignStudent(studentId: number, teacherId: number): Promise<Student> {
  const { data } = await api.patch<{ data: Student }>(`/api/remedial/students/${studentId}/assign`, {
    teacher_id: teacherId,
  })
  return data.data
}

export async function deleteStudent(studentId: number, reason: string): Promise<void> {
  await api.delete(`/api/remedial/students/${studentId}`, { data: { reason } })
}

export async function discontinueTraining(id: number, reason: string): Promise<Training> {
  const { data } = await api.patch<{ data: Training }>(`/api/remedial/training/${id}/status`, {
    status: 'discontinued',
    reason,
  })
  return data.data
}

export async function deleteTraining(id: number, reason: string): Promise<void> {
  await api.delete(`/api/remedial/training/${id}`, { data: { reason } })
}
