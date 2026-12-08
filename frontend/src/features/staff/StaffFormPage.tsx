import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft } from 'lucide-react'
import { parseId, withSlug } from '@/lib/slug'
import { useCanonicalPath } from '@/lib/useCanonicalPath'
import { usePageTitle } from '@/lib/pageTitle'
import { getErrorMessage, getFieldErrors, type Role, type User } from '@/lib/api'
import { roleLabels, staffGenderLabels } from '@/lib/auth'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import FormField, { selectClass } from '@/components/FormField'
import FormSection from '@/components/FormSection'
import { ErrorNotice } from '@/components/Notice'
import { createStaff, deleteStaffPhoto, getStaff, updateStaff, uploadStaffPhoto } from './api'
import { buildChanges, describeChanges, toStaffInput } from './changes'
import { LanguagesField, PhotoField, QualificationsField, WorkHistoryField } from './StaffProfileFields'
import { staffSchema, type StaffFormValues } from './schema'

/** The two kinds of staff the admin adds: the address says which form to show. */
function roleFromType(type: string | undefined): Role | null {
  return type === 'psychologist' || type === 'teacher' ? type : null
}

const designationExample: Record<Role, string> = {
  admin: 'Optional',
  psychologist: 'For example: Senior Counseling Psychologist',
  teacher: 'For example: Remedial Teacher',
}

const emptyValues = (role: Role | undefined): StaffFormValues => ({
  name: '',
  email: '',
  phone: '',
  gender: '',
  role: role as Role,
  designation: '',
  rci_crr_no: '',
  qualifications: [],
  work_history: [],
  languages: [],
})

/** What the form shows for a saved account. Also what edits are compared against. */
function valuesFromStaff(staff: User): StaffFormValues {
  return {
    name: staff.name,
    email: staff.email,
    phone: staff.phone ?? '',
    gender: staff.gender ?? '',
    role: staff.role,
    designation: staff.designation ?? '',
    rci_crr_no: staff.rci_crr_no ?? '',
    qualifications: staff.qualifications.map((q) => ({ ...q, year: String(q.year) })),
    work_history: staff.work_history.map((j) => ({
      ...j,
      from_year: String(j.from_year),
      to_year: j.to_year === null ? '' : String(j.to_year),
    })),
    languages: staff.languages,
  }
}

/** Add a psychologist or a teacher (/staff/new/:type) or edit anyone (/staff/:id/edit). */
export default function StaffFormPage() {
  const params = useParams()
  // A new key gives each type, and each person, a fresh form.
  // Keyed by the id alone: the name part of the address is filled in after loading and must not reset the form.
  return <StaffFormLoader key={params.type ?? String(parseId(params.id))} />
}

function StaffFormLoader() {
  const params = useParams()
  const newRole = roleFromType(params.type)
  const id = params.id ? parseId(params.id) : null

  const staff = useQuery({
    queryKey: ['staff', 'detail', id],
    queryFn: () => getStaff(id!),
    enabled: id !== null,
    // The form is filled once from the saved account; it must not change under the admin's hands.
    refetchOnWindowFocus: false,
  })

  if (id === null) {
    return newRole ? <StaffForm saved={null} role={newRole} /> : <Navigate to="/staff/new" replace />
  }
  if (staff.isPending) return <p className="text-muted-foreground">Loading…</p>
  if (staff.isError) return <ErrorNotice>{getErrorMessage(staff.error)}</ErrorNotice>
  return <StaffForm saved={staff.data} role={staff.data.role} />
}

function StaffForm({ saved, role }: { saved: User | null; role: Role }) {
  const isNew = saved === null
  usePageTitle(isNew ? `Add ${roleLabels[role].toLowerCase()}` : `Edit ${saved.name}`)
  useCanonicalPath(saved ? `/staff/${withSlug(saved.id, saved.name)}/edit` : null)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const location = useLocation()
  const [error, setError] = useState<string | null>(
    (location.state as { error?: string } | null)?.error ?? null,
  )
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [photoRemoved, setPhotoRemoved] = useState(false)

  // What the form started with: empty for a new account, the saved values for an edit.
  const [original] = useState<StaffFormValues>(() => (saved ? valuesFromStaff(saved) : emptyValues(role)))

  const form = useForm<StaffFormValues>({
    resolver: zodResolver(staffSchema),
    defaultValues: original,
  })
  const errors = form.formState.errors
  const nameValue = useWatch({ control: form.control, name: 'name' })
  const current = useWatch({ control: form.control }) as StaffFormValues
  const profileRequired = role !== 'admin'

  // Editing: work out exactly what the admin changed.
  const changes = isNew ? {} : buildChanges(current, original)
  const photoChanged = !isNew && (photoFile !== null || (photoRemoved && !!saved.photo_url))
  const hasChanges = Object.keys(changes).length > 0 || photoChanged

  const save = useMutation({
    mutationFn: async (values: StaffFormValues) => {
      let account: User
      if (isNew) {
        account = await createStaff(toStaffInput(values))
      } else {
        // Only the changed fields go to the server; if only the photo changed, the account is left alone.
        const sent = buildChanges(values, original)
        account = Object.keys(sent).length > 0 ? await updateStaff(saved.id, sent) : saved
      }

      // The photo goes up after the account is saved. If it fails, the rest stays saved.
      let photoError: string | null = null
      try {
        if (photoFile) await uploadStaffPhoto(account.id, photoFile)
        else if (photoRemoved && saved?.photo_url) await deleteStaffPhoto(account.id)
      } catch (e) {
        photoError = getErrorMessage(e)
      }
      return { account, photoError }
    },
    onSuccess: async ({ account, photoError }, values) => {
      await queryClient.invalidateQueries({ queryKey: ['staff'] })
      if (photoError) {
        // Show the account, where the photo can be tried again from Edit.
        navigate(`/staff/${account.id}`, {
          replace: true,
          state: { error: `The account was saved, but the photo could not be uploaded: ${photoError}` },
        })
        return
      }
      if (isNew) {
        navigate('/staff', {
          state: {
            notice: `Account created for ${account.name}. A link to choose their password was emailed to ${account.email}.`,
          },
        })
        return
      }
      const what = describeChanges(buildChanges(values, original), photoChanged)
      navigate(`/staff/${account.id}`, { state: { notice: `Updated ${what} for ${account.name}.` } })
    },
    onError: (e) => {
      const fieldErrors = getFieldErrors(e)
      if (!fieldErrors) return setError(getErrorMessage(e))
      // Keys such as "email" or "qualifications.0.year" match the form's field names.
      for (const [name, messages] of Object.entries(fieldErrors)) {
        if (messages[0]) form.setError(name as keyof StaffFormValues, { message: messages[0] })
      }
    },
  })

  const backTo = isNew ? '/staff' : `/staff/${saved.id}`

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <Link to={backTo} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline">
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          {isNew ? 'Staff' : saved.name}
        </Link>
        <h1 className="mt-1 text-2xl font-semibold">
          {isNew ? `Add ${roleLabels[role].toLowerCase()}` : `Edit ${saved.name}`}
        </h1>
        <p className="text-sm text-muted-foreground">
          {isNew ? roleLabels[role] : `${roleLabels[role]} · only the fields you change are saved`}
        </p>
      </div>

      {error && <ErrorNotice>{error}</ErrorNotice>}

      <form
        noValidate
        className="space-y-5"
        onSubmit={form.handleSubmit((values) => {
          setError(null)
          if (!isNew && !hasChanges) return setError('You have not changed anything.')
          save.mutate(values)
        })}
      >
        {/* 1. Photo first, then the details in the order people expect to fill them. */}
        <PhotoField
          name={nameValue}
          currentUrl={saved?.photo_url ?? null}
          file={photoFile}
          removed={photoRemoved}
          onFile={setPhotoFile}
          onRemove={setPhotoRemoved}
        />

        <FormSection title="Basic details">
          <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
            <FormField label="Full name" htmlFor="name" error={errors.name?.message}>
              <Input id="name" autoComplete="name" {...form.register('name')} />
            </FormField>
            <FormField
              label="Gender"
              htmlFor="gender"
              error={errors.gender?.message}
              hint={profileRequired ? undefined : 'Optional'}
            >
              <select id="gender" className={selectClass} {...form.register('gender')}>
                <option value="">Choose…</option>
                {(Object.keys(staffGenderLabels) as (keyof typeof staffGenderLabels)[]).map((g) => (
                  <option key={g} value={g}>
                    {staffGenderLabels[g]}
                  </option>
                ))}
              </select>
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Email" htmlFor="email" error={errors.email?.message}>
              <Input id="email" type="email" autoComplete="email" {...form.register('email')} />
            </FormField>
            <FormField label="Phone" htmlFor="phone" error={errors.phone?.message} hint="10 digits">
              <Input id="phone" inputMode="numeric" autoComplete="tel" {...form.register('phone')} />
            </FormField>
          </div>
        </FormSection>

        <FormSection title="Professional details">
          <FormField
            label="Designation"
            htmlFor="designation"
            error={errors.designation?.message}
            hint={designationExample[role]}
          >
            <Input id="designation" {...form.register('designation')} />
          </FormField>
          {role === 'psychologist' && (
            <FormField
              label="Rehabilitation Council of India (RCI) CRR No"
              htmlFor="rci_crr_no"
              error={errors.rci_crr_no?.message}
              hint="Optional"
            >
              <Input id="rci_crr_no" autoComplete="off" {...form.register('rci_crr_no')} />
            </FormField>
          )}
        </FormSection>

        <QualificationsField form={form} required={profileRequired} />
        <WorkHistoryField form={form} />
        <LanguagesField form={form} required={profileRequired} />

        {isNew && (
          <p className="text-sm text-muted-foreground">
            You never set a staff password. When you save, they get an email with a link to choose their own.
          </p>
        )}

        <div className="sticky bottom-16 z-10 -mx-1 flex flex-wrap items-center gap-2 rounded-xl border bg-background/95 p-3 backdrop-blur md:bottom-0">
          <Button type="submit" size="lg" disabled={save.isPending || (!isNew && !hasChanges)}>
            {save.isPending ? 'Saving…' : isNew ? 'Create account' : 'Save changes'}
          </Button>
          <Link to={backTo} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
            Cancel
          </Link>
          {!isNew && (
            <span className="ml-auto text-xs text-muted-foreground" aria-live="polite">
              {hasChanges ? `Changed: ${describeChanges(changes, photoChanged)}` : 'No changes yet'}
            </span>
          )}
        </div>
      </form>
    </div>
  )
}
