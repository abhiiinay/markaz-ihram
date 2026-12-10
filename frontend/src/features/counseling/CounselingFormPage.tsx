import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, CheckCircle2, Circle, FileCheck2 } from 'lucide-react'
import { useCanonicalSlug, useRouteKey, withSlug } from '@/lib/slug'
import { useCanonicalPath } from '@/lib/useCanonicalPath'
import { usePageTitle } from '@/lib/pageTitle'
import { getErrorMessage, getFieldErrors } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { todayInIndia } from '@/lib/dates'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import FormField, { selectClass } from '@/components/FormField'
import { ErrorNotice } from '@/components/Notice'
import { createClient, getClient, listPsychologists, updateClient } from './api'
import {
  caseHistorySections,
  consentByLabels,
  everMarried,
  genderLabels,
  maritalStatusLabels,
  type ConsentBy,
  type Gender,
  type MaritalStatus,
} from './options'
import { clientToForm, emptyClientForm, formToInput, makeClientSchema, type ClientFormValues } from './schema'
import { FamilyTreeEditor, type FamilyTreeErrors } from './FamilyTree'

function Section({
  id,
  step,
  title,
  children,
}: {
  id: string
  step: number
  title: string
  children: ReactNode
}) {
  return (
    <section id={id} className="space-y-4 rounded-xl border bg-card p-4 shadow-xs sm:p-5">
      <h2 className="flex items-center gap-2 border-b pb-2.5 font-semibold">
        <span className="flex size-5 shrink-0 items-center justify-center rounded-md bg-muted text-xs font-semibold text-muted-foreground">
          {step}
        </span>
        <span>{title}</span>
      </h2>
      {children}
    </section>
  )
}

/** Enrol a client (/counseling/new) or edit one (/counseling/:id/edit), in the paper form's order. */
export default function CounselingFormPage() {
  const params = useParams()
  const canonicalSlugRef = useRef<string | null>(null)
  const routeKey = useRouteKey(params.id, canonicalSlugRef)
  const id = params.id ? routeKey : null
  const isNew = id === null
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const me = useMe()
  const isAdmin = me.data?.role === 'admin'
  const [error, setError] = useState<string | null>(null)

  const client = useQuery({
    queryKey: ['counseling', 'client', id],
    queryFn: () => getClient(id!),
    enabled: !isNew,
  })

  const psychologists = useQuery({
    queryKey: ['counseling', 'psychologists'],
    queryFn: listPsychologists,
    enabled: isAdmin,
  })

  const schema = useMemo(() => makeClientSchema({ isAdmin, isNew }), [isAdmin, isNew])
  const form = useForm<ClientFormValues>({ resolver: zodResolver(schema), defaultValues: emptyClientForm() })
  const errors = form.formState.errors

  useEffect(() => {
    if (client.data) form.reset(clientToForm(client.data))
  }, [client.data, form])

  // Family size follows adults plus children, as on the paper form.
  const [adults, children, age, clientName, clientGender, maritalStatus, consentBy] = useWatch({
    control: form.control,
    name: ['adults', 'children', 'age', 'name', 'gender', 'marital_status', 'consent_by'],
  })
  const prevConsentByRef = useRef<string>('')

  useEffect(() => {
    if (!isNew) return
    if (consentBy === 'self') {
      form.setValue('consent_name', clientName, { shouldValidate: form.formState.isSubmitted })
    } else if (prevConsentByRef.current === 'self' && form.getValues('consent_name') === clientName) {
      form.setValue('consent_name', '')
    }
    prevConsentByRef.current = consentBy
  }, [isNew, consentBy, clientName, form])

  // When the spouse box appears, start it with the gender opposite the client's.
  useEffect(() => {
    if (!everMarried.includes(maritalStatus as MaritalStatus)) return
    const tree = form.getValues('family_tree')
    if (tree.spouse.gender === '' && tree.spouse.name === '' && (clientGender === 'male' || clientGender === 'female')) {
      form.setValue('family_tree', { ...tree, spouse: { ...tree.spouse, gender: clientGender === 'male' ? 'female' : 'male' } })
    }
  }, [maritalStatus, clientGender, form])
  useEffect(() => {
    if (/^\d+$/.test(adults) && /^\d+$/.test(children)) {
      form.setValue('family_size', String(Number(adults) + Number(children)))
    }
  }, [adults, children, form])
  const isMinor = /^\d+$/.test(age) && Number(age) < 18

  const save = useMutation({
    mutationFn: (values: ClientFormValues) => {
      const input = formToInput(values, { isAdmin, isNew })
      return isNew ? createClient(input) : updateClient(client.data?.id ?? Number(id), input)
    },
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: ['counseling'] })
      if (isNew) {
        // Counseling starts with Day 1, straight after enrolment.
        navigate(`/counseling/${saved.id}/sessions/new`, {
          state: { notice: `${saved.name} is enrolled as ${saved.file_no}.`, enrolled: true },
        })
      } else {
        navigate(`/counseling/${saved.id}`, { state: { notice: 'Changes saved.' } })
      }
    },
    onError: (e) => {
      const fieldErrors = getFieldErrors(e)
      if (!fieldErrors) return setError(getErrorMessage(e))
      const known = Object.keys(emptyClientForm())
      let first = true
      for (const [field, messages] of Object.entries(fieldErrors)) {
        if (known.includes(field)) {
          form.setError(field as keyof ClientFormValues, { message: messages[0] }, { shouldFocus: first })
          first = false
        } else {
          setError(messages[0])
        }
      }
    },
  })

  const canonicalSlug = !isNew && client.data ? withSlug(client.data.id, client.data.file_no) : null
  useCanonicalSlug(canonicalSlugRef, canonicalSlug)
  usePageTitle(isNew ? 'New client' : client.data ? `Edit ${client.data.file_no}` : null)
  useCanonicalPath(canonicalSlug ? `/counseling/${canonicalSlug}/edit` : null)

  if (!isNew && client.isPending) return <p className="text-muted-foreground">Loading…</p>
  if (!isNew && client.isError) return <ErrorNotice>{getErrorMessage(client.error)}</ErrorNotice>

  const backTo = isNew ? '/counseling' : `/counseling/${id}`

  const tocItems = [
    { id: 'section-registration', step: 1, label: 'Registration' },
    { id: 'section-personal', step: 2, label: 'Personal details' },
    { id: 'section-family', step: 3, label: 'Family' },
    { id: 'section-account', step: 4, label: 'Family and account' },
    { id: 'section-history', step: 5, label: 'History and examination' },
    { id: 'section-diagnosis', step: 6, label: 'Diagnosis and plan' },
    ...(isNew ? [{ id: 'section-consent', step: 7, label: 'Consent', badge: 'Required' }] : []),
  ]

  const sectionIds = ['section-account', 'section-history', 'section-diagnosis']

  return (
    <div className="space-y-5">
      <div>
        <Link to={backTo} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground hover:underline">
          <ArrowLeft className="size-4" aria-hidden="true" />
          {isNew ? 'Counseling clients' : client.data?.name}
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">{isNew ? 'New counseling client' : `Edit ${client.data?.file_no}`}</h1>
        <p className="text-sm text-muted-foreground">
          {isNew
            ? 'Registration, personal details, family, history, diagnosis and consent.'
            : 'Update client details, family tree, history, or diagnosis.'}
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
        <div className="space-y-6">
          <Section id="section-registration" step={1} title="Registration">
            <div className="grid gap-4 sm:grid-cols-2">
              {!isNew && (
                <FormField label="Reg. No" htmlFor="file_no" hint="Set by the system">
                  <Input id="file_no" value={client.data?.file_no ?? ''} disabled />
                </FormField>
              )}
              <FormField label="Date" htmlFor="enrolled_on" error={errors.enrolled_on?.message}>
                <Input id="enrolled_on" type="date" max={todayInIndia()} {...form.register('enrolled_on')} />
              </FormField>
              {isAdmin ? (
                <FormField label="Psychologist" htmlFor="psychologist_id" error={errors.psychologist_id?.message}>
                  <select id="psychologist_id" className={selectClass} {...form.register('psychologist_id')}>
                    <option value="">{psychologists.isPending ? 'Loading…' : 'Select a psychologist'}</option>
                    {psychologists.data?.map((p) => (
                      <option key={p.id} value={String(p.id)}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </FormField>
              ) : (
                <FormField label="Psychologist" htmlFor="psychologist" hint="Clients you enrol are assigned to you">
                  <Input id="psychologist" value={isNew ? (me.data?.name ?? '') : (client.data?.psychologist.name ?? '')} disabled />
                </FormField>
              )}
            </div>
          </Section>

          <Section id="section-personal" step={2} title="Personal details">
            <div className="grid gap-4 sm:grid-cols-[1fr_10rem_7rem]">
              <FormField label="Name" htmlFor="name" error={errors.name?.message}>
                <Input id="name" autoComplete="off" {...form.register('name')} />
              </FormField>
              <FormField label="Gender" htmlFor="gender" error={errors.gender?.message}>
                <select id="gender" className={selectClass} {...form.register('gender')}>
                  <option value="">Select</option>
                  {(Object.keys(genderLabels) as Gender[]).map((g) => (
                    <option key={g} value={g}>
                      {genderLabels[g]}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Age" htmlFor="age" error={errors.age?.message}>
                <Input id="age" inputMode="numeric" {...form.register('age')} />
              </FormField>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Informant name" htmlFor="informant_name" error={errors.informant_name?.message}>
                <Input id="informant_name" autoComplete="off" {...form.register('informant_name')} />
              </FormField>
              <FormField label="Contact number" htmlFor="phone" error={errors.phone?.message} hint="10 digits">
                <Input id="phone" inputMode="numeric" autoComplete="off" {...form.register('phone')} />
              </FormField>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <FormField label="Marital status" htmlFor="marital_status" error={errors.marital_status?.message}>
                <select id="marital_status" className={selectClass} {...form.register('marital_status')}>
                  <option value="">Select</option>
                  {(Object.keys(maritalStatusLabels) as MaritalStatus[]).map((m) => (
                    <option key={m} value={m}>
                      {maritalStatusLabels[m]}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Religion" htmlFor="religion" error={errors.religion?.message}>
                <Input id="religion" {...form.register('religion')} />
              </FormField>
              <FormField label="Education" htmlFor="education" error={errors.education?.message}>
                <Input id="education" {...form.register('education')} />
              </FormField>
              <FormField label="Occupation" htmlFor="occupation" error={errors.occupation?.message}>
                <Input id="occupation" {...form.register('occupation')} />
              </FormField>
            </div>
            <FormField label="Residential address" htmlFor="address" error={errors.address?.message}>
              <Textarea id="address" rows={2} {...form.register('address')} />
            </FormField>
          </Section>

          <Section id="section-family" step={3} title="Family">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <FormField label="Family income / month (₹)" htmlFor="family_income" error={errors.family_income?.message}>
                <Input id="family_income" inputMode="numeric" {...form.register('family_income')} />
              </FormField>
              <FormField label="Adults" htmlFor="adults" error={errors.adults?.message}>
                <Input id="adults" inputMode="numeric" {...form.register('adults')} />
              </FormField>
              <FormField label="Children" htmlFor="children" error={errors.children?.message}>
                <Input id="children" inputMode="numeric" {...form.register('children')} />
              </FormField>
              <FormField label="Family size" htmlFor="family_size" error={errors.family_size?.message} hint="Adults + children">
                <Input id="family_size" inputMode="numeric" {...form.register('family_size')} />
              </FormField>
            </div>
          </Section>

          {caseHistorySections.map((section, idx) => {
            const hasReferredTo = section.title === 'Informant, diagnosis and plan'
            const totalItems = section.fields.length + (hasReferredTo ? 1 : 0)
            return (
              <Section key={section.title} id={sectionIds[idx] ?? `section-${idx + 4}`} step={idx + 4} title={section.title}>
                {'familyTree' in section && (
                  <Controller
                    control={form.control}
                    name="family_tree"
                    render={({ field }) => (
                      <FamilyTreeEditor
                        value={field.value}
                        onChange={field.onChange}
                        clientName={clientName}
                        clientGender={clientGender}
                        maritalStatus={maritalStatus}
                        errors={errors.family_tree as unknown as FamilyTreeErrors}
                      />
                    )}
                  />
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                  {section.fields.map((field, fIdx) => {
                    const spanFull = totalItems % 2 === 1 && fIdx === section.fields.length - 1 && !hasReferredTo
                    return (
                      <div key={field.name} className={spanFull ? 'sm:col-span-2' : ''}>
                        <FormField label={field.label} htmlFor={field.name} error={errors[field.name]?.message}>
                          <Textarea id={field.name} rows={3} {...form.register(field.name)} />
                        </FormField>
                      </div>
                    )
                  })}
                  {hasReferredTo && (
                    <FormField label="Referred to" htmlFor="referred_to" error={errors.referred_to?.message}>
                      <Input id="referred_to" {...form.register('referred_to')} />
                    </FormField>
                  )}
                </div>
              </Section>
            )
          })}

          {isNew && (
            <Section id="section-consent" step={7} title="Consent">
              <p className="text-sm text-muted-foreground">
                {isMinor
                  ? 'The client is under 18, so a parent or guardian must give consent.'
                  : 'Record that the client agreed to counseling and to these notes being kept.'}
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Consent given by" htmlFor="consent_by" error={errors.consent_by?.message}>
                  <select id="consent_by" className={selectClass} {...form.register('consent_by')}>
                    <option value="">Select</option>
                    {(Object.keys(consentByLabels) as ConsentBy[]).map((c) => (
                      <option key={c} value={c}>
                        {consentByLabels[c]}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField label="Name of the person giving consent" htmlFor="consent_name" error={errors.consent_name?.message}>
                  <Input id="consent_name" autoComplete="off" {...form.register('consent_name')} />
                </FormField>
              </div>
              <div className="space-y-1.5">
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" className="mt-0.5 size-4" {...form.register('consent')} />
                  <span>Consent was given for counseling and for these records to be kept.</span>
                </label>
                {errors.consent && <p className="text-sm text-red-600">{errors.consent.message}</p>}
              </div>
            </Section>
          )}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto">
          <div className="space-y-3 rounded-xl border bg-card p-5 shadow-xs">
            <h2 className="text-sm font-semibold">On this form</h2>
            <nav aria-label="On this form" className="space-y-1">
              {tocItems.map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs transition-colors hover:bg-muted/60"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold text-muted-foreground">
                      {item.step}
                    </span>
                    <span className="truncate font-medium text-foreground">{item.label}</span>
                  </span>
                  {'badge' in item && item.badge && (
                    <span className="shrink-0 text-[11px] text-muted-foreground">{item.badge}</span>
                  )}
                </a>
              ))}
            </nav>
          </div>

          <NeededToEnrolCard control={form.control} isAdmin={isAdmin} isNew={isNew} />

          <div className="space-y-3 rounded-xl border bg-card p-5 shadow-xs">
            {isNew && (
              <p className="text-xs leading-relaxed text-muted-foreground">
                After enrolling, the Day 1 session opens straight away.
              </p>
            )}
            <Button type="submit" size="lg" className="w-full" disabled={save.isPending}>
              <FileCheck2 aria-hidden="true" />
              {save.isPending ? 'Saving…' : isNew ? 'Enrol client' : 'Save changes'}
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

/** Live checklist in the right sidebar showing required fields to enrol/save a client. */
function NeededToEnrolCard({
  control,
  isAdmin,
  isNew,
}: {
  control: ReturnType<typeof useForm<ClientFormValues>>['control']
  isAdmin: boolean
  isNew: boolean
}) {
  const [enrolledOn, psychologistId, name, gender, age, phone, clientReport, consentBy, consentName, consent] = useWatch({
    control,
    name: [
      'enrolled_on',
      'psychologist_id',
      'name',
      'gender',
      'age',
      'phone',
      'client_report',
      'consent_by',
      'consent_name',
      'consent',
    ],
  })

  const items = [
    {
      label: 'Date and psychologist',
      done: Boolean(enrolledOn) && (!isAdmin || Boolean(psychologistId)),
    },
    {
      label: 'Name, gender and age',
      done: Boolean(name?.trim()) && Boolean(gender) && Boolean(age?.trim()),
    },
    {
      label: 'Contact number',
      done: /^\d{10}$/.test(phone?.trim() ?? ''),
    },
    {
      label: "Client's report",
      done: Boolean(clientReport?.trim()),
    },
    ...(isNew
      ? [
          {
            label: 'Consent: who gave it, their name and the tick',
            done: Boolean(consentBy) && Boolean(consentName?.trim()) && Boolean(consent),
          },
        ]
      : []),
  ]

  return (
    <div className="space-y-3 rounded-xl border bg-card p-5 shadow-xs">
      <h2 className="text-sm font-semibold">{isNew ? 'Needed to enrol' : 'Required details'}</h2>
      <ul className="space-y-2 text-xs">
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
