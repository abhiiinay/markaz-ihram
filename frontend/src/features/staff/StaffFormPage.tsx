import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { getErrorMessage, getFieldErrors, type Role } from '@/lib/api'
import { roleLabels, useMe } from '@/lib/auth'
import { formatDateTime } from '@/lib/format'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import FormField from '@/components/FormField'
import { ErrorNotice, SuccessNotice } from '@/components/Notice'
import {
  createStaff,
  deleteStaffPhoto,
  getStaff,
  sendStaffPasswordReset,
  setStaffActive,
  updateStaff,
  uploadStaffPhoto,
  type StaffInput,
} from './api'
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

/** Add a psychologist or a teacher (/staff/new/:type) or edit anyone (/staff/:id). */
export default function StaffFormPage() {
  const params = useParams()
  // A new key gives each type, and each person, a fresh form.
  return <StaffForm key={params.type ?? params.id} />
}

function StaffForm() {
  const params = useParams()
  const newRole = roleFromType(params.type)
  const id = params.id ? Number(params.id) : null
  const isNew = id === null
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const me = useMe()
  const isSelf = !isNew && me.data?.id === id
  const location = useLocation()
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(
    (location.state as { error?: string } | null)?.error ?? null,
  )
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [photoRemoved, setPhotoRemoved] = useState(false)

  const staff = useQuery({
    queryKey: ['staff', 'detail', id],
    queryFn: () => getStaff(id!),
    enabled: !isNew,
  })

  const form = useForm<StaffFormValues>({
    resolver: zodResolver(staffSchema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      role: newRole ?? undefined,
      designation: '',
      rci_crr_no: '',
      qualifications: [],
      work_history: [],
      languages: [],
    },
  })
  const errors = form.formState.errors
  // The role is never chosen: it comes from the type picked when adding, or from the account.
  const role: Role | undefined = isNew ? (newRole ?? undefined) : staff.data?.role
  const nameValue = useWatch({ control: form.control, name: 'name' })
  const profileRequired = role !== 'admin'

  useEffect(() => {
    if (staff.data) {
      form.reset({
        name: staff.data.name,
        email: staff.data.email,
        phone: staff.data.phone ?? '',
        role: staff.data.role,
        designation: staff.data.designation ?? '',
        rci_crr_no: staff.data.rci_crr_no ?? '',
        qualifications: staff.data.qualifications.map((q) => ({ ...q, year: String(q.year) })),
        work_history: staff.data.work_history.map((j) => ({
          ...j,
          from_year: String(j.from_year),
          to_year: j.to_year === null ? '' : String(j.to_year),
        })),
        languages: staff.data.languages,
      })
    }
  }, [staff.data, form])

  const save = useMutation({
    mutationFn: async (values: StaffFormValues) => {
      const input: StaffInput = {
        name: values.name,
        email: values.email,
        phone: values.phone === '' ? null : values.phone,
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
      const saved = isNew ? await createStaff(input) : await updateStaff(id, input)

      // The photo goes up after the account is saved. If it fails, the rest stays saved.
      let photoError: string | null = null
      try {
        if (photoFile) await uploadStaffPhoto(saved.id, photoFile)
        else if (photoRemoved && staff.data?.photo_url) await deleteStaffPhoto(saved.id)
      } catch (e) {
        photoError = getErrorMessage(e)
      }
      return { saved, photoError }
    },
    onSuccess: async ({ saved, photoError }) => {
      await queryClient.invalidateQueries({ queryKey: ['staff'] })
      if (photoError) {
        // Stay on the account so the photo can be tried again.
        navigate(`/staff/${saved.id}`, {
          replace: true,
          state: { error: `The account was saved, but the photo could not be uploaded: ${photoError}` },
        })
        setPhotoFile(null)
        setError(`The account was saved, but the photo could not be uploaded: ${photoError}`)
        return
      }
      const message = isNew
        ? `Account created for ${saved.name}. A link to choose their password was emailed to ${saved.email}.`
        : `Saved changes to ${saved.name}.`
      navigate('/staff', { state: { notice: message } })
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

  const toggleActive = useMutation({
    mutationFn: (active: boolean) => setStaffActive(id!, active),
    onSuccess: async (updated) => {
      queryClient.setQueryData(['staff', 'detail', id], updated)
      await queryClient.invalidateQueries({ queryKey: ['staff', 'list'] })
      setNotice(updated.is_active ? 'Account activated.' : 'Account deactivated. They have been signed out everywhere.')
    },
    onError: (e) => setError(getErrorMessage(e)),
  })

  const resetLink = useMutation({
    mutationFn: () => sendStaffPasswordReset(id!),
    onSuccess: (message) => setNotice(message),
    onError: (e) => setError(getErrorMessage(e)),
  })

  if (isNew && !newRole) return <Navigate to="/staff/new" replace />
  if (!isNew && staff.isPending) return <p className="text-muted-foreground">Loading…</p>
  if (!isNew && staff.isError) return <ErrorNotice>{getErrorMessage(staff.error)}</ErrorNotice>

  function changeStatus() {
    if (!staff.data) return
    setNotice(null)
    setError(null)
    if (staff.data.is_active) {
      const ok = window.confirm(
        `Deactivate ${staff.data.name}? They will be signed out and cannot log in until you activate them again.`,
      )
      if (!ok) return
    }
    toggleActive.mutate(!staff.data.is_active)
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <Link to="/staff" className="text-sm text-muted-foreground hover:underline">
          ← Staff
        </Link>
        <h1 className="mt-1 text-2xl font-semibold">
          {isNew && role ? `Add ${roleLabels[role].toLowerCase()}` : staff.data?.name}
        </h1>
        {role && <p className="text-sm text-muted-foreground">{roleLabels[role]}</p>}
      </div>

      {notice && <SuccessNotice>{notice}</SuccessNotice>}
      {error && <ErrorNotice>{error}</ErrorNotice>}

      <form
        noValidate
        className="space-y-4"
        onSubmit={form.handleSubmit((values) => {
          setNotice(null)
          setError(null)
          save.mutate(values)
        })}
      >
        <FormField label="Full name" htmlFor="name" error={errors.name?.message}>
          <Input id="name" autoComplete="name" {...form.register('name')} />
        </FormField>

        <FormField label="Email" htmlFor="email" error={errors.email?.message}>
          <Input id="email" type="email" autoComplete="email" {...form.register('email')} />
        </FormField>

        <FormField label="Phone" htmlFor="phone" error={errors.phone?.message} hint="10 digits, optional">
          <Input id="phone" inputMode="numeric" autoComplete="tel" {...form.register('phone')} />
        </FormField>

        <FormField
          label="Designation"
          htmlFor="designation"
          error={errors.designation?.message}
          hint={role ? designationExample[role] : undefined}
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

        <PhotoField
          name={nameValue}
          currentUrl={staff.data?.photo_url ?? null}
          file={photoFile}
          removed={photoRemoved}
          onFile={setPhotoFile}
          onRemove={setPhotoRemoved}
        />

        <QualificationsField form={form} required={profileRequired} />
        <WorkHistoryField form={form} />
        <LanguagesField form={form} required={profileRequired} />

        {isNew && (
          <p className="text-sm text-muted-foreground">
            You never set a staff password. When you save, they get an email with a link to choose their own.
          </p>
        )}

        <div className="flex gap-2">
          <Button type="submit" size="lg" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : isNew ? 'Create account' : 'Save changes'}
          </Button>
          <Link to="/staff" className={buttonVariants({ variant: 'outline', size: 'lg' })}>
            Cancel
          </Link>
        </div>
      </form>

      {!isNew && staff.data && (
        <section className="space-y-3 rounded-lg border p-4">
          <h2 className="font-semibold">Account</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted-foreground">Status</dt>
            <dd>{staff.data.is_active ? 'Active' : 'Inactive'}</dd>
            <dt className="text-muted-foreground">Last login</dt>
            <dd>{formatDateTime(staff.data.last_login_at) ?? 'Never'}</dd>
          </dl>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={resetLink.isPending}
              onClick={() => {
                setNotice(null)
                setError(null)
                resetLink.mutate()
              }}
            >
              Send password reset link
            </Button>
            {!isSelf && (
              <Button
                type="button"
                variant={staff.data.is_active ? 'destructive' : 'outline'}
                disabled={toggleActive.isPending}
                onClick={changeStatus}
              >
                {staff.data.is_active ? 'Deactivate' : 'Activate'}
              </Button>
            )}
          </div>
        </section>
      )}
    </div>
  )
}
