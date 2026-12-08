import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm, useWatch, type FieldPath } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft } from 'lucide-react'
import { parseId, withSlug } from '@/lib/slug'
import { useCanonicalPath } from '@/lib/useCanonicalPath'
import { usePageTitle } from '@/lib/pageTitle'
import { getErrorMessage, getFieldErrors } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { todayInIndia } from '@/lib/dates'
import { genderLabels } from '@/features/counseling/options'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import FormField, { selectClass } from '@/components/FormField'
import FormSection from '@/components/FormSection'
import { ErrorNotice } from '@/components/Notice'
import { createAssessment, getAssessment, getStudent, listTeachers, updateAssessment } from './api'
import {
  assessmentToForm,
  emptyAssessmentForm,
  formFieldName,
  formToInput,
  makeAssessmentSchema,
  studentToForm,
  type AssessmentFormValues,
} from './assessmentSchema'
import { isLanguage, subjectLabels, subjects } from './options'

const languageBoxes = [
  { name: 'reading', label: 'Reading' },
  { name: 'copy_writing', label: 'Copy writing' },
  { name: 'writing', label: 'Writing' },
  { name: 'current_status', label: 'Current status' },
] as const

/** Record an assessment (/assessments/new) or edit one (/assessments/:id/edit), in the paper form's order. */
export default function AssessmentFormPage() {
  const params = useParams()
  const [search] = useSearchParams()
  const id = params.id ? parseId(params.id) : null
  const isNew = id === null
  // "Assess again": an existing student's details come ready-filled.
  const studentId = isNew && search.get('student') ? Number(search.get('student')) : null
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const me = useMe()
  const isAdmin = me.data?.role === 'admin'
  const [error, setError] = useState<string | null>(null)

  const assessment = useQuery({
    queryKey: ['remedial', 'assessment', id],
    queryFn: () => getAssessment(id!),
    enabled: !isNew,
  })
  const student = useQuery({
    queryKey: ['remedial', 'student', studentId],
    queryFn: () => getStudent(studentId!),
    enabled: studentId !== null,
  })
  const teachers = useQuery({ queryKey: ['remedial', 'teachers'], queryFn: listTeachers, enabled: isAdmin })

  const schema = useMemo(() => makeAssessmentSchema({ isAdmin, isNew, studentId }), [isAdmin, isNew, studentId])
  const form = useForm<AssessmentFormValues>({ resolver: zodResolver(schema), defaultValues: emptyAssessmentForm() })
  const errors = form.formState.errors
  const watchedResults = useWatch({ control: form.control, name: 'results' })
  const lastAutoLanguageRef = useRef('')

  useEffect(() => {
    if (assessment.data) {
      lastAutoLanguageRef.current = assessment.data.language_for_remedial ?? ''
      form.reset(assessmentToForm(assessment.data))
    }
  }, [assessment.data, form])

  useEffect(() => {
    if (student.data) form.reset(studentToForm(emptyAssessmentForm(), student.data))
  }, [student.data, form])

  useEffect(() => {
    if (!watchedResults) return
    const nextAuto = subjects
      .filter((subject) => isLanguage(subject) && watchedResults[subject]?.needs_remedial)
      .map((subject) => subjectLabels[subject])
      .join(', ')

    const current = form.getValues('language_for_remedial')
    if (nextAuto !== lastAutoLanguageRef.current && (current === '' || current === lastAutoLanguageRef.current)) {
      form.setValue('language_for_remedial', nextAuto, { shouldDirty: true })
      lastAutoLanguageRef.current = nextAuto
    }
  }, [watchedResults, form])

  // A teacher's own id is used by the server; only the admin picks one.
  const save = useMutation({
    mutationFn: (values: AssessmentFormValues) => {
      const input = formToInput(values, { isAdmin, isNew, studentId })
      return isNew ? createAssessment(input) : updateAssessment(id, input)
    },
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: ['remedial'] })
      const notice = isNew ? `Assessment recorded for ${saved.student.name} (${saved.student.reg_no}).` : 'Changes saved.'
      navigate(`/assessments/${saved.id}`, { state: { notice } })
    },
    onError: (e) => {
      const fieldErrors = getFieldErrors(e)
      if (!fieldErrors) return setError(getErrorMessage(e))
      let first = true
      for (const [key, messages] of Object.entries(fieldErrors)) {
        form.setError(formFieldName(key) as FieldPath<AssessmentFormValues>, { message: messages[0] }, { shouldFocus: first })
        first = false
      }
    },
  })

  usePageTitle(
    isNew
      ? student.data
        ? `Assess ${student.data.name} again`
        : 'New assessment'
      : assessment.data
        ? `Edit ${assessment.data.student.name}`
        : null,
  )
  useCanonicalPath(
    id !== null && assessment.data ? `/assessments/${withSlug(id, assessment.data.student.reg_no)}/edit` : null,
  )

  if (!isNew && assessment.isPending) return <p className="text-muted-foreground">Loading…</p>
  if (!isNew && assessment.isError) return <ErrorNotice>{getErrorMessage(assessment.error)}</ErrorNotice>
  if (studentId !== null && student.isPending) return <p className="text-muted-foreground">Loading…</p>
  if (studentId !== null && student.isError) return <ErrorNotice>{getErrorMessage(student.error)}</ErrorNotice>

  const needsConsent = isNew && studentId === null
  const backTo = isNew ? '/assessments' : `/assessments/${id}`
  const title = isNew
    ? student.data
      ? `Assess ${student.data.name} again`
      : 'New assessment'
    : `Edit assessment of ${assessment.data?.student.name}`

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link to={backTo} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground hover:underline">
          <ArrowLeft className="size-4" aria-hidden="true" />
          {isNew ? 'Assessments' : assessment.data?.student.name}
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">{title}</h1>
        {student.data && <p className="font-mono text-xs text-muted-foreground">{student.data.reg_no}</p>}
      </div>

      {error && <ErrorNotice>{error}</ErrorNotice>}

      <form
        noValidate
        className="space-y-5"
        onSubmit={form.handleSubmit((values) => {
          setError(null)
          save.mutate(values)
        })}
      >
        <FormSection title="Interview">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Date of interview" htmlFor="assessed_on" error={errors.assessed_on?.message}>
              <Input id="assessed_on" type="date" max={todayInIndia()} {...form.register('assessed_on')} />
            </FormField>
            {isAdmin && (
              <FormField label="Teacher" htmlFor="teacher_id" error={errors.teacher_id?.message}>
                <select id="teacher_id" className={selectClass} {...form.register('teacher_id')}>
                  <option value="">Select a teacher</option>
                  {teachers.data?.map((t) => (
                    <option key={t.id} value={String(t.id)}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </FormField>
            )}
          </div>
        </FormSection>

        <FormSection title="Student details">
          <FormField label="Name" htmlFor="name" error={errors.name?.message}>
            <Input id="name" autoComplete="off" {...form.register('name')} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Gender" htmlFor="gender" error={errors.gender?.message}>
              <select id="gender" className={selectClass} {...form.register('gender')}>
                <option value="">Select</option>
                {Object.entries(genderLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Age" htmlFor="age" error={errors.age?.message} hint="In years">
              <Input id="age" inputMode="numeric" {...form.register('age')} />
            </FormField>
            <FormField label="Date of birth" htmlFor="dob" error={errors.dob?.message}>
              <Input id="dob" type="date" {...form.register('dob')} />
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Father / Guardian" htmlFor="guardian_name" error={errors.guardian_name?.message}>
              <Input id="guardian_name" {...form.register('guardian_name')} />
            </FormField>
            <FormField label="Informant name" htmlFor="informant_name" error={errors.informant_name?.message}>
              <Input id="informant_name" {...form.register('informant_name')} />
            </FormField>
            <FormField label="Education" htmlFor="education" error={errors.education?.message}>
              <Input id="education" {...form.register('education')} />
            </FormField>
            <FormField label="Place" htmlFor="place" error={errors.place?.message}>
              <Input id="place" {...form.register('place')} />
            </FormField>
          </div>
          <FormField label="Residential address" htmlFor="address" error={errors.address?.message}>
            <Textarea id="address" rows={3} {...form.register('address')} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Contact number" htmlFor="phone" error={errors.phone?.message}>
              <Input id="phone" inputMode="numeric" autoComplete="off" {...form.register('phone')} />
            </FormField>
            <FormField label="WhatsApp number" htmlFor="whatsapp_no" error={errors.whatsapp_no?.message}>
              <Input id="whatsapp_no" inputMode="numeric" autoComplete="off" {...form.register('whatsapp_no')} />
            </FormField>
            <FormField label="Email" htmlFor="email" error={errors.email?.message}>
              <Input id="email" type="email" autoComplete="off" {...form.register('email')} />
            </FormField>
          </div>
        </FormSection>

        <FormSection title="Developmental history">
          <FormField label="Developmental history" htmlFor="developmental_history" error={errors.developmental_history?.message}>
            <Textarea id="developmental_history" rows={6} {...form.register('developmental_history')} />
          </FormField>
        </FormSection>

        {subjects.map((subject) => (
          <FormSection
            key={subject}
            title={subjectLabels[subject]}
            hint={isLanguage(subject) ? undefined : 'Write the arithmetic findings in the one box, as on the paper form.'}
          >
            <label className="flex w-fit cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium has-[:checked]:border-primary has-[:checked]:bg-primary/10">
              <input
                type="checkbox"
                aria-label={`${subjectLabels[subject]} needs remedial`}
                {...form.register(`results.${subject}.needs_remedial`)}
              />
              Needs remedial
            </label>

            {isLanguage(subject) ? (
              languageBoxes.map((box) => (
                <FormField key={box.name} label={`${subjectLabels[subject]} ${box.label.toLowerCase()}`} htmlFor={`${subject}-${box.name}`}>
                  <Textarea id={`${subject}-${box.name}`} rows={2} {...form.register(`results.${subject}.${box.name}`)} />
                </FormField>
              ))
            ) : (
              <FormField label="Arithmetic findings" htmlFor="arithmetic-current_status">
                <Textarea id="arithmetic-current_status" rows={6} {...form.register('results.arithmetic.current_status')} />
              </FormField>
            )}
          </FormSection>
        ))}

        <FormSection title="Impression and plan">
          <FormField label="Impression" htmlFor="impression" error={errors.impression?.message}>
            <Textarea id="impression" rows={6} {...form.register('impression')} />
          </FormField>
          <FormField label="Language for remedial" htmlFor="language_for_remedial" error={errors.language_for_remedial?.message} hint="Notes. The ticks above decide which subjects go on to training.">
            <Textarea id="language_for_remedial" rows={3} {...form.register('language_for_remedial')} />
          </FormField>
        </FormSection>

        {needsConsent && (
          <FormSection title="Consent" hint="Recorded once, when the student is registered.">
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" {...form.register('consent')} />
              <span>The parent or guardian agrees to this child's records being kept and used for the remedial programme.</span>
            </label>
            {errors.consent && <p className="text-sm text-red-600">{errors.consent.message}</p>}
            <FormField label="Consent given by" htmlFor="consent_name" error={errors.consent_name?.message}>
              <Input id="consent_name" {...form.register('consent_name')} />
            </FormField>
          </FormSection>
        )}

        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="lg" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : isNew ? 'Save assessment' : 'Save changes'}
          </Button>
          <Link to={backTo} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
            Cancel
          </Link>
        </div>
      </form>
    </div>
  )
}
