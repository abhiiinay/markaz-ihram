import type { StaffInput } from './api'
import type { StaffFormValues } from './schema'

/** Form values to the shape the server stores (years as numbers, empty text as null). */
export function toStaffInput(values: StaffFormValues): StaffInput {
  return {
    name: values.name,
    email: values.email,
    phone: values.phone === '' ? null : values.phone,
    address: values.address === '' ? null : values.address,
    gender: values.gender === '' ? null : values.gender,
    dob: values.dob === '' ? null : values.dob,
    role: values.role,
    designation: values.designation === '' ? null : values.designation,
    rci_crr_no: values.role === 'psychologist' && values.rci_crr_no !== '' ? values.rci_crr_no : null,
    qualifications: values.qualifications.map((q) => ({ ...q, year: Number(q.year) })),
    work_history: values.work_history.map((j) => ({
      ...j,
      from_year: Number(j.from_year),
      to_year: j.to_year === '' ? null : Number(j.to_year),
    })),
    languages: values.languages,
  }
}

const keys: (keyof StaffInput)[] = [
  'name',
  'email',
  'phone',
  'address',
  'gender',
  'dob',
  'role',
  'designation',
  'rci_crr_no',
  'qualifications',
  'work_history',
  'languages',
]

/** What the admin sees for each field in the "Updated …" message. */
export const fieldLabels: Record<keyof StaffInput, string> = {
  name: 'name',
  email: 'email',
  phone: 'phone',
  address: 'address',
  gender: 'gender',
  dob: 'date of birth',
  role: 'role',
  designation: 'designation',
  rci_crr_no: 'RCI CRR number',
  qualifications: 'qualifications',
  work_history: 'work history',
  languages: 'languages',
}

/** Only the fields whose value differs from what was saved. Empty when nothing changed. */
export function buildChanges(current: StaffFormValues, saved: StaffFormValues): Partial<StaffInput> {
  const now = toStaffInput(current)
  const before = toStaffInput(saved)
  const changes: Partial<StaffInput> = {}
  for (const key of keys) {
    if (JSON.stringify(now[key]) !== JSON.stringify(before[key])) {
      Object.assign(changes, { [key]: now[key] })
    }
  }
  return changes
}

/** "phone, designation and languages" */
export function describeChanges(changes: Partial<StaffInput>, photoChanged: boolean): string {
  const names = (Object.keys(changes) as (keyof StaffInput)[]).map((key) => fieldLabels[key])
  if (photoChanged) names.push('photo')
  if (names.length <= 1) return names.join('')
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}
