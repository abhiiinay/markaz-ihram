import { z } from 'zod'
import { todayInIndia } from '@/lib/dates'
import type { Gender } from '@/features/counseling/options'
import type { Assessment, AssessmentInput, ResultInput, Student } from './api'
import { isLanguage, subjects, type Subject } from './options'

/** What the inputs hold for one subject. Arithmetic only uses needs_remedial and current_status. */
export type ResultValues = {
  needs_remedial: boolean
  reading: string
  copy_writing: string
  writing: string
  current_status: string
}

/** Every field of the form, as text the inputs hold. Numbers are converted on save. */
export type AssessmentFormValues = {
  teacher_id: string
  assessed_on: string
  name: string
  gender: string // '', or one of male / female / other
  age: string
  dob: string
  education: string
  place: string
  guardian_name: string
  informant_name: string
  address: string
  phone: string
  whatsapp_no: string
  email: string
  developmental_history: string
  results: Record<Subject, ResultValues>
  impression: string
  language_for_remedial: string
  consent: boolean
  consent_name: string
}

const emptyResult = (): ResultValues => ({ needs_remedial: false, reading: '', copy_writing: '', writing: '', current_status: '' })

export function emptyAssessmentForm(): AssessmentFormValues {
  return {
    teacher_id: '',
    assessed_on: todayInIndia(),
    name: '',
    gender: '',
    age: '',
    dob: '',
    education: '',
    place: '',
    guardian_name: '',
    informant_name: '',
    address: '',
    phone: '',
    whatsapp_no: '',
    email: '',
    developmental_history: '',
    results: { arabic: emptyResult(), malayalam: emptyResult(), english: emptyResult(), arithmetic: emptyResult() },
    impression: '',
    language_for_remedial: '',
    consent: false,
    consent_name: '',
  }
}

/** The student's own fields, to fill the form when they are assessed again. */
export function studentToForm(base: AssessmentFormValues, student: Student): AssessmentFormValues {
  return {
    ...base,
    teacher_id: student.teacher ? String(student.teacher.id) : '',
    name: student.name,
    gender: student.gender,
    age: String(student.age),
    dob: student.dob ?? '',
    education: student.education ?? '',
    place: student.place ?? '',
    guardian_name: student.guardian_name,
    informant_name: student.informant_name ?? '',
    address: student.address ?? '',
    phone: student.phone,
    whatsapp_no: student.whatsapp_no ?? '',
    email: student.email ?? '',
  }
}

export function assessmentToForm(assessment: Assessment): AssessmentFormValues {
  const results = {} as Record<Subject, ResultValues>
  for (const subject of subjects) {
    const result = assessment.results[subject]
    results[subject] = {
      needs_remedial: result.needs_remedial,
      reading: result.reading ?? '',
      copy_writing: result.copy_writing ?? '',
      writing: result.writing ?? '',
      current_status: result.current_status ?? '',
    }
  }

  return {
    ...studentToForm(emptyAssessmentForm(), assessment.student),
    assessed_on: assessment.assessed_on,
    developmental_history: assessment.developmental_history ?? '',
    results,
    impression: assessment.impression ?? '',
    language_for_remedial: assessment.language_for_remedial ?? '',
  }
}

const blankToNull = (value: string): string | null => (value.trim() === '' ? null : value.trim())

type Mode = { isAdmin: boolean; isNew: boolean; studentId: number | null }

/** The same rules as ValidatesAssessment on the server. */
export function makeAssessmentSchema({ isAdmin, isNew, studentId }: Pick<Mode, 'isAdmin'> & { isNew: boolean; studentId: number | null }) {
  const needsConsent = isNew && studentId === null
  const result = z.object({
    needs_remedial: z.boolean(),
    reading: z.string().max(20000),
    copy_writing: z.string().max(20000),
    writing: z.string().max(20000),
    current_status: z.string().max(20000),
  })
  const optionalPhone = z.string().trim().regex(/^(\d{10})?$/, 'Enter 10 digits, or leave it empty')

  return z
    .object({
      teacher_id: isAdmin ? z.string().min(1, 'Choose a teacher') : z.string(),
      assessed_on: z.string().min(1, 'Enter the date of the interview').max(10).refine((v) => v <= todayInIndia(), 'The date cannot be in the future'),
      name: z.string().trim().min(1, 'Enter the student\'s name').max(150, 'Use at most 150 characters'),
      gender: z.string().refine((v) => ['male', 'female', 'other'].includes(v), 'Choose a gender'),
      age: z.string().trim().regex(/^\d+$/, 'Enter the age in years').refine((v) => Number(v) >= 1 && Number(v) <= 120, 'Enter an age between 1 and 120'),
      dob: z.string().refine((v) => v === '' || v <= todayInIndia(), 'The date cannot be in the future'),
      education: z.string().trim().max(150, 'Use at most 150 characters'),
      place: z.string().trim().max(150, 'Use at most 150 characters'),
      guardian_name: z.string().trim().min(1, 'Enter the father or guardian\'s name').max(150, 'Use at most 150 characters'),
      informant_name: z.string().trim().max(150, 'Use at most 150 characters'),
      address: z.string().trim().max(500, 'Use at most 500 characters'),
      phone: z.string().trim().regex(/^\d{10}$/, 'Enter 10 digits'),
      whatsapp_no: optionalPhone,
      email: z.string().trim().refine((v) => v === '' || z.email().safeParse(v).success, 'Enter a valid email'),
      developmental_history: z.string().max(20000),
      results: z.object({ arabic: result, malayalam: result, english: result, arithmetic: result }),
      impression: z.string().max(20000),
      language_for_remedial: z.string().max(20000),
      consent: z.boolean(),
      consent_name: z.string().trim().max(150),
    })
    .superRefine((values, ctx) => {
      if (needsConsent) {
        if (!values.consent) {
          ctx.addIssue({ code: 'custom', path: ['consent'], message: 'Record the parent or guardian\'s consent first' })
        }
        if (values.consent_name === '') {
          ctx.addIssue({ code: 'custom', path: ['consent_name'], message: 'Enter who gave the consent' })
        }
      }
    })
}

export function formToInput(values: AssessmentFormValues, { isAdmin, isNew, studentId }: Mode): AssessmentInput {
  const results = {} as Record<Subject, ResultInput>
  for (const subject of subjects) {
    const result = values.results[subject]
    results[subject] = isLanguage(subject)
      ? {
          needs_remedial: result.needs_remedial,
          reading: blankToNull(result.reading),
          copy_writing: blankToNull(result.copy_writing),
          writing: blankToNull(result.writing),
          current_status: blankToNull(result.current_status),
        }
      : { needs_remedial: result.needs_remedial, current_status: blankToNull(result.current_status) }
  }

  const input: AssessmentInput = {
    assessed_on: values.assessed_on,
    student: {
      name: values.name.trim(),
      gender: values.gender as Gender,
      age: Number(values.age),
      dob: blankToNull(values.dob),
      education: blankToNull(values.education),
      place: blankToNull(values.place),
      guardian_name: values.guardian_name.trim(),
      informant_name: blankToNull(values.informant_name),
      address: blankToNull(values.address),
      phone: values.phone.trim(),
      whatsapp_no: blankToNull(values.whatsapp_no),
      email: blankToNull(values.email),
    },
    developmental_history: blankToNull(values.developmental_history),
    impression: blankToNull(values.impression),
    language_for_remedial: blankToNull(values.language_for_remedial),
    results,
  }

  if (isAdmin) input.teacher_id = Number(values.teacher_id)
  if (isNew && studentId !== null) input.student_id = studentId
  if (isNew && studentId === null) {
    input.consent = values.consent
    input.consent_name = values.consent_name.trim()
  }

  return input
}

/** A server error key such as "student.phone" is the form's "phone". */
export function formFieldName(serverKey: string): string {
  return serverKey.startsWith('student.') ? serverKey.slice('student.'.length) : serverKey
}
