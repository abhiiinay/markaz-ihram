import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { getErrorMessage, getFieldErrors, type Role } from '@/lib/api'
import { roleLabels, useMe } from '@/lib/auth'
import { formatDateTime } from '@/lib/format'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import FormField, { selectClass } from '@/components/FormField'
import { ErrorNotice, SuccessNotice } from '@/components/Notice'
import { createStaff, getStaff, sendStaffPasswordReset, setStaffActive, updateStaff, type StaffInput } from './api'
import { staffSchema, type StaffFormValues } from './schema'

const fields = ['name', 'email', 'phone', 'role'] as const
const roles = Object.keys(roleLabels) as Role[]

/** Add a staff member (/staff/new) or edit one (/staff/:id). */
export default function StaffFormPage() {
  const params = useParams()
  const id = params.id ? Number(params.id) : null
  const isNew = id === null
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const me = useMe()
  const isSelf = !isNew && me.data?.id === id
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const staff = useQuery({
    queryKey: ['staff', 'detail', id],
    queryFn: () => getStaff(id!),
    enabled: !isNew,
  })

  const form = useForm<StaffFormValues>({
    resolver: zodResolver(staffSchema),
    defaultValues: { name: '', email: '', phone: '', role: undefined },
  })
  const errors = form.formState.errors

  useEffect(() => {
    if (staff.data) {
      form.reset({
        name: staff.data.name,
        email: staff.data.email,
        phone: staff.data.phone ?? '',
        role: staff.data.role,
      })
    }
  }, [staff.data, form])

  const save = useMutation({
    mutationFn: (values: StaffFormValues) => {
      const input: StaffInput = { ...values, phone: values.phone === '' ? null : values.phone }
      return isNew ? createStaff(input) : updateStaff(id, input)
    },
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: ['staff'] })
      const message = isNew
        ? `Account created for ${saved.name}. A link to choose their password was emailed to ${saved.email}.`
        : `Saved changes to ${saved.name}.`
      navigate('/staff', { state: { notice: message } })
    },
    onError: (e) => {
      const fieldErrors = getFieldErrors(e)
      if (!fieldErrors) return setError(getErrorMessage(e))
      for (const name of fields) {
        const message = fieldErrors[name]?.[0]
        if (message) form.setError(name, { message })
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
        <h1 className="mt-1 text-2xl font-semibold">{isNew ? 'Add staff' : staff.data?.name}</h1>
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
          label="Role"
          htmlFor="role"
          error={errors.role?.message}
          hint={isSelf ? 'You cannot change your own role.' : undefined}
        >
          <select id="role" className={selectClass} {...form.register('role')}>
            {!isSelf && <option value="">Select a role</option>}
            {(isSelf ? (['admin'] as Role[]) : roles).map((role) => (
              <option key={role} value={role}>
                {roleLabels[role]}
              </option>
            ))}
          </select>
        </FormField>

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
