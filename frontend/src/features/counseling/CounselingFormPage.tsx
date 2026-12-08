import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft } from 'lucide-react'
import { parseId, withSlug } from '@/lib/slug'
import { useCanonicalPath } from '@/lib/useCanonicalPath'
import { usePageTitle } from '@/lib/pageTitle'
import { getErrorMessage, getFieldErrors } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { todayInIndia } from '@/lib/dates'
import { Button, buttonVariants } from '@/components/ui/button'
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

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4 rounded-xl border bg-card p-4 shadow-xs sm:p-5">
      <h2 className="border-b pb-2 font-semibold">{title}</h2>
      {children}
    </section>
  )
}

/** Enrol a client (/counseling/new) or edit one (/counseling/:id/edit), in the paper form's order. */
export default function CounselingFormPage() {
  const params = useParams()
  const id = params.id ? parseId(params.id) : null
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
      return isNew ? createClient(input) : updateClient(id, input)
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

  usePageTitle(isNew ? 'New client' : client.data ? `Edit ${client.data.name}` : null)
  useCanonicalPath(!isNew && client.data ? `/counseling/${withSlug(id, client.data.file_no)}/edit` : null)

  if (!isNew && client.isPending) return <p className="text-muted-foreground">Loading…</p>
  if (!isNew && client.isError) return <ErrorNotice>{getErrorMessage(client.error)}</ErrorNotice>

  const backTo = isNew ? '/counseling' : `/counseling/${id}`

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link to={backTo} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground hover:underline">
          <ArrowLeft className="size-4" aria-hidden="true" />
          {isNew ? 'Counseling clients' : client.data?.name}
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">{isNew ? 'New counseling client' : `Edit ${client.data?.file_no}`}</h1>
      </div>

      {error && <ErrorNotice>{error}</ErrorNotice>}

      <form
        noValidate
        className="space-y-6"
        onSubmit={form.handleSubmit((values) => {
          setError(null)
          save.mutate(values)
        })}
      >
        <Section title="Registration">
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

        <Section title="Personal details">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Name" htmlFor="name" error={errors.name?.message}>
              <Input id="name" autoComplete="off" {...form.register('name')} />
            </FormField>
            <div className="grid grid-cols-2 gap-4">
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
            <FormField label="Informant name" htmlFor="informant_name" error={errors.informant_name?.message}>
              <Input id="informant_name" autoComplete="off" {...form.register('informant_name')} />
            </FormField>
            <FormField label="Contact number" htmlFor="phone" error={errors.phone?.message}>
              <Input id="phone" inputMode="numeric" autoComplete="off" {...form.register('phone')} />
            </FormField>
            <div className="sm:col-span-2">
              <FormField label="Residential address" htmlFor="address" error={errors.address?.message}>
                <Textarea id="address" rows={3} {...form.register('address')} />
              </FormField>
            </div>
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
        </Section>

        <Section title="Family">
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

        {caseHistorySections.map((section) => (
          <Section key={section.title} title={section.title}>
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
            {section.fields.map((field) => (
              <FormField key={field.name} label={field.label} htmlFor={field.name} error={errors[field.name]?.message}>
                <Textarea id={field.name} rows={4} {...form.register(field.name)} />
              </FormField>
            ))}
            {section.title === 'Informant, diagnosis and plan' && (
              <FormField label="Referred to" htmlFor="referred_to" error={errors.referred_to?.message}>
                <Input id="referred_to" {...form.register('referred_to')} />
              </FormField>
            )}
          </Section>
        ))}

        {isNew && (
          <Section title="Consent">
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

        <div className="flex gap-2">
          <Button type="submit" size="lg" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : isNew ? 'Enrol client' : 'Save changes'}
          </Button>
          <Link to={backTo} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
            Cancel
          </Link>
        </div>
      </form>
    </div>
  )
}
