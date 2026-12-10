import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm, useWatch, type FieldPath } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, CheckCircle2, Circle, FileCheck2 } from 'lucide-react'
import { useCanonicalSlug, useRouteKey, withSlug } from '@/lib/slug'
import { useCanonicalPath } from '@/lib/useCanonicalPath'
import { usePageTitle } from '@/lib/pageTitle'
import { getErrorMessage, getFieldErrors } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { todayInIndia } from '@/lib/dates'
import { genderLabels } from '@/features/counseling/options'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import FormField, { selectClass } from '@/components/FormField'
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
  const canonicalSlugRef = useRef<string | null>(null)
  const routeKey = useRouteKey(params.id, canonicalSlugRef)
  const id = params.id ? routeKey : null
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
      return isNew ? createAssessment(input) : updateAssessment(assessment.data?.id ?? Number(id), input)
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
        ? `Assess ${student.data.reg_no} again`
        : 'New assessment'
      : assessment.data
        ? `Edit ${assessment.data.student.reg_no}`
        : null,
  )
  const canonicalSlug = id !== null && assessment.data ? withSlug(assessment.data.id, assessment.data.student.reg_no) : null
  useCanonicalSlug(canonicalSlugRef, canonicalSlug)
  useCanonicalPath(canonicalSlug ? `/assessments/${canonicalSlug}/edit` : null)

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

  const flaggedSubjects = subjects.filter((subject) => Boolean(watchedResults?.[subject]?.needs_remedial))

  const tocItems = [
    { id: 'section-interview', step: 1, label: 'Interview' },
    { id: 'section-student', step: 2, label: 'Student details' },
    { id: 'section-history', step: 3, label: 'Developmental history' },
    ...subjects.map((subject, idx) => ({
      id: `section-${subject}`,
      step: idx + 4,
      label: subjectLabels[subject],
      badge: watchedResults?.[subject]?.needs_remedial ? 'Needs remedial' : undefined,
      badgeTone: 'amber' as const,
    })),
    { id: 'section-impression', step: 8, label: 'Impression and plan' },
    ...(needsConsent ? [{ id: 'section-consent', step: 9, label: 'Consent', badge: 'Required', badgeTone: 'muted' as const }] : []),
  ]

  return (
    <div className="space-y-5">
      <div>
        <Link to={backTo} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground hover:underline">
          <ArrowLeft className="size-4" aria-hidden="true" />
          {isNew ? 'Assessments' : assessment.data?.student.name}
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground">
          {student.data ? (
            <span className="font-mono text-xs">{student.data.reg_no}</span>
          ) : (
            'Interview, student details and the findings for each subject.'
          )}
        </p>
      </div>

      {error && <ErrorNotice>{error}</ErrorNotice>}

      <form
        noValidate
        className="grid items-start gap-6 lg:grid-cols-[1fr_290px]"
        onSubmit={form.handleSubmit((values) => {
          setError(null)
          save.mutate(values)
        })}
      >
        <div className="space-y-5">
          <Section id="section-interview" step={1} title="Interview">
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
          </Section>

          <Section id="section-student" step={2} title="Student details">
            <div className="grid gap-4 sm:grid-cols-[1fr_10rem_7rem]">
              <FormField label="Name" htmlFor="name" error={errors.name?.message}>
                <Input id="name" autoComplete="off" {...form.register('name')} />
              </FormField>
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
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <FormField label="Date of birth" htmlFor="dob" error={errors.dob?.message}>
                <Input id="dob" type="date" {...form.register('dob')} />
              </FormField>
              <FormField label="Father / Guardian" htmlFor="guardian_name" error={errors.guardian_name?.message}>
                <Input id="guardian_name" {...form.register('guardian_name')} />
              </FormField>
              <FormField label="Informant name" htmlFor="informant_name" error={errors.informant_name?.message}>
                <Input id="informant_name" {...form.register('informant_name')} />
              </FormField>
              <FormField label="Education" htmlFor="education" error={errors.education?.message}>
                <Input id="education" {...form.register('education')} />
              </FormField>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <FormField label="Place" htmlFor="place" error={errors.place?.message}>
                <Input id="place" {...form.register('place')} />
              </FormField>
              <FormField label="Contact number" htmlFor="phone" error={errors.phone?.message} hint="10 digits">
                <Input id="phone" inputMode="numeric" autoComplete="off" {...form.register('phone')} />
              </FormField>
              <FormField label="WhatsApp number" htmlFor="whatsapp_no" error={errors.whatsapp_no?.message}>
                <Input id="whatsapp_no" inputMode="numeric" autoComplete="off" {...form.register('whatsapp_no')} />
              </FormField>
              <FormField label="Email" htmlFor="email" error={errors.email?.message}>
                <Input id="email" type="email" autoComplete="off" {...form.register('email')} />
              </FormField>
            </div>
            <FormField label="Residential address" htmlFor="address" error={errors.address?.message}>
              <Textarea id="address" rows={2} {...form.register('address')} />
            </FormField>
          </Section>

          <Section id="section-history" step={3} title="Developmental history">
            <FormField label="Developmental history" htmlFor="developmental_history" error={errors.developmental_history?.message}>
              <Textarea id="developmental_history" rows={4} {...form.register('developmental_history')} />
            </FormField>
          </Section>

          {subjects.map((subject, idx) => (
            <Section
              key={subject}
              id={`section-${subject}`}
              step={idx + 4}
              title={subjectLabels[subject]}
              hint={isLanguage(subject) ? undefined : 'Write the arithmetic findings in the one box, as on the paper form.'}
              action={
                <label className="flex w-fit cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium has-[:checked]:border-amber-300 has-[:checked]:bg-amber-50 has-[:checked]:text-amber-950">
                  <input
                    type="checkbox"
                    aria-label={`${subjectLabels[subject]} needs remedial`}
                    {...form.register(`results.${subject}.needs_remedial`)}
                  />
                  Needs remedial
                </label>
              }
            >
              {isLanguage(subject) ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  {languageBoxes.map((box) => (
                    <FormField key={box.name} label={`${subjectLabels[subject]} ${box.label.toLowerCase()}`} htmlFor={`${subject}-${box.name}`}>
                      <Textarea id={`${subject}-${box.name}`} rows={2} {...form.register(`results.${subject}.${box.name}`)} />
                    </FormField>
                  ))}
                </div>
              ) : (
                <FormField label="Arithmetic findings" htmlFor="arithmetic-current_status">
                  <Textarea id="arithmetic-current_status" rows={4} {...form.register('results.arithmetic.current_status')} />
                </FormField>
              )}
            </Section>
          ))}

          <Section
            id="section-impression"
            step={8}
            title="Impression and plan"
            hint='The "Needs remedial" ticks above decide which subjects go on to training.'
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Impression" htmlFor="impression" error={errors.impression?.message}>
                <Textarea id="impression" rows={4} {...form.register('impression')} />
              </FormField>
              <FormField label="Language for remedial" htmlFor="language_for_remedial" error={errors.language_for_remedial?.message}>
                <Textarea id="language_for_remedial" rows={4} {...form.register('language_for_remedial')} />
              </FormField>
            </div>
          </Section>

          {needsConsent && (
            <Section id="section-consent" step={9} title="Consent" hint="Recorded once, when the student is registered.">
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1" {...form.register('consent')} />
                <span>The parent or guardian agrees to this child's records being kept and used for the remedial programme.</span>
              </label>
              {errors.consent && <p className="text-sm text-red-600">{errors.consent.message}</p>}
              <FormField label="Consent given by" htmlFor="consent_name" error={errors.consent_name?.message}>
                <Input id="consent_name" {...form.register('consent_name')} />
              </FormField>
            </Section>
          )}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto">
          <div className="space-y-2.5 rounded-xl border bg-card p-4 shadow-xs">
            <h2 className="text-sm font-semibold">On this form</h2>
            <nav aria-label="On this form" className="space-y-0.5">
              {tocItems.map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs transition-colors hover:bg-muted/60"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold text-muted-foreground">
                      {item.step}
                    </span>
                    <span className="truncate font-medium text-foreground">{item.label}</span>
                  </span>
                  {item.badge && (
                    <span
                      className={
                        item.badgeTone === 'amber'
                          ? 'shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-900'
                          : 'shrink-0 text-[11px] text-muted-foreground'
                      }
                    >
                      {item.badge}
                    </span>
                  )}
                </a>
              ))}
            </nav>
          </div>

          <NeededToSaveCard control={form.control} isAdmin={isAdmin} needsConsent={needsConsent} />

          <div className="space-y-2 rounded-xl border bg-card p-4 shadow-xs">
            <h2 className="text-sm font-semibold">Going to training</h2>
            {flaggedSubjects.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {flaggedSubjects.map((subject) => (
                  <span
                    key={subject}
                    className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-900"
                  >
                    {subjectLabels[subject]}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">None selected yet</p>
            )}
            <p className="text-xs leading-relaxed text-muted-foreground">
              Subjects ticked &quot;Needs remedial&quot; wait here for their teacher to start training.
            </p>
          </div>

          <div className="space-y-2.5 rounded-xl border bg-card p-4 shadow-xs">
            <p className="text-xs leading-relaxed text-muted-foreground">
              You can come back and edit the assessment after saving.
            </p>
            <Button type="submit" size="lg" className="w-full" disabled={save.isPending}>
              <FileCheck2 aria-hidden="true" />
              {save.isPending ? 'Saving…' : isNew ? 'Save assessment' : 'Save changes'}
            </Button>
            <Link to={backTo} className={buttonVariants({ variant: 'ghost', size: 'lg', className: 'w-full' })}>
              Cancel
            </Link>
          </div>
        </aside>
      </form>
    </div>
  )
}

function Section({
  id,
  step,
  title,
  hint,
  action,
  children,
}: {
  id: string
  step: number
  title: string
  hint?: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section id={id} role="group" aria-label={title} className="space-y-4 rounded-xl border bg-card p-4 shadow-xs sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2.5">
        <div>
          <h2 className="flex items-center gap-2 font-semibold">
            <span className="flex size-5 shrink-0 items-center justify-center rounded-md bg-muted text-xs font-semibold text-muted-foreground">
              {step}
            </span>
            <span>{title}</span>
          </h2>
          {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

/** Live checklist in the right sidebar showing required fields to save an assessment. */
function NeededToSaveCard({
  control,
  isAdmin,
  needsConsent,
}: {
  control: ReturnType<typeof useForm<AssessmentFormValues>>['control']
  isAdmin: boolean
  needsConsent: boolean
}) {
  const [assessedOn, teacherId, name, gender, age, guardianName, phone, consent, consentName] = useWatch({
    control,
    name: ['assessed_on', 'teacher_id', 'name', 'gender', 'age', 'guardian_name', 'phone', 'consent', 'consent_name'],
  })

  const items = [
    {
      label: 'Interview date and teacher',
      done: Boolean(assessedOn) && (!isAdmin || Boolean(teacherId)),
    },
    {
      label: 'Name, gender and age',
      done: Boolean(name?.trim()) && Boolean(gender) && Boolean(age?.trim()),
    },
    {
      label: 'Father / Guardian',
      done: Boolean(guardianName?.trim()),
    },
    {
      label: 'Contact number',
      done: /^\d{10}$/.test(phone?.trim() ?? ''),
    },
    ...(needsConsent
      ? [
          {
            label: 'Consent: the tick and who gave it',
            done: Boolean(consent) && Boolean(consentName?.trim()),
          },
        ]
      : []),
  ]

  return (
    <div className="space-y-2.5 rounded-xl border bg-card p-4 shadow-xs">
      <h2 className="text-sm font-semibold">Needed to save</h2>
      <ul className="space-y-1.5 text-xs">
        {items.map((item) => (
          <li key={item.label} className="flex items-start gap-2">
            {item.done ? (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-green-600" aria-hidden="true" />
            ) : (
              <Circle className="mt-0.5 size-4 shrink-0 text-muted-foreground/50" aria-hidden="true" />
            )}
            <span className={item.done ? 'text-foreground' : 'text-muted-foreground'}>{item.label}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
