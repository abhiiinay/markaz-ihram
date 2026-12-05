import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { getErrorMessage, getFieldErrors } from '@/lib/api'
import { roleLabels, useMe } from '@/lib/auth'
import { formatDateTime } from '@/lib/format'
import Avatar from '@/components/Avatar'
import FormField from '@/components/FormField'
import { ErrorNotice, SuccessNotice } from '@/components/Notice'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { changePassword } from './api'

const schema = z
  .object({
    current_password: z.string().min(1, 'Enter your current password'),
    password: z.string().min(10, 'Use at least 10 characters'),
    password_confirmation: z.string().min(1, 'Type the new password again'),
  })
  .refine((v) => v.password === v.password_confirmation, {
    path: ['password_confirmation'],
    message: 'The two new passwords do not match',
  })
  .refine((v) => v.password !== v.current_password, {
    path: ['password'],
    message: 'Choose a password different from your current one',
  })
type FormValues = z.infer<typeof schema>

const emptyForm: FormValues = { current_password: '', password: '', password_confirmation: '' }

/** The logged-in user's own account: details (changed by the admin) and their password. */
export default function ProfilePage() {
  const me = useMe()
  const [saved, setSaved] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const form = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: emptyForm })
  const errors = form.formState.errors

  const mutation = useMutation({
    mutationFn: (values: FormValues) => changePassword(values),
    onSuccess: (message) => {
      setSaved(message)
      form.reset(emptyForm)
    },
    onError: (e) => {
      const fields = getFieldErrors(e)
      if (!fields) return setError(getErrorMessage(e))
      for (const name of ['current_password', 'password', 'password_confirmation'] as const) {
        if (fields[name]?.[0]) form.setError(name, { message: fields[name][0] })
      }
    },
  })

  const user = me.data
  if (!user) return null

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <h1 className="text-2xl font-semibold">My profile</h1>

      <section className="space-y-4 rounded-xl border p-4">
        <div className="flex items-center gap-3">
          <Avatar name={user.name} photoUrl={user.photo_url} className="size-14" />
          <div className="min-w-0">
            <p className="truncate text-lg font-semibold">{user.name}</p>
            <p className="text-sm text-muted-foreground">{user.designation || roleLabels[user.role]}</p>
          </div>
        </div>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">Email</dt>
            <dd className="break-all">{user.email}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Phone</dt>
            <dd>{user.phone || '—'}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Role</dt>
            <dd>{roleLabels[user.role]}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Last login</dt>
            <dd>{formatDateTime(user.last_login_at) ?? '—'}</dd>
          </div>
        </dl>
        {user.role !== 'admin' && (
          <p className="text-xs text-muted-foreground">To change these details, ask the admin.</p>
        )}
      </section>

      <section className="space-y-4 rounded-xl border p-4">
        <div>
          <h2 className="font-semibold">Change password</h2>
          <p className="text-sm text-muted-foreground">
            At least 10 characters. Changing it signs you out on your other devices.
          </p>
        </div>
        {saved && <SuccessNotice>{saved}</SuccessNotice>}
        {error && <ErrorNotice>{error}</ErrorNotice>}
        <form
          noValidate
          className="space-y-4"
          onSubmit={form.handleSubmit((values) => {
            setSaved(null)
            setError(null)
            mutation.mutate(values)
          })}
        >
          <FormField label="Current password" htmlFor="current_password" error={errors.current_password?.message}>
            <Input id="current_password" type="password" autoComplete="current-password" {...form.register('current_password')} />
          </FormField>
          <FormField label="New password" htmlFor="password" error={errors.password?.message}>
            <Input id="password" type="password" autoComplete="new-password" {...form.register('password')} />
          </FormField>
          <FormField label="New password again" htmlFor="password_confirmation" error={errors.password_confirmation?.message}>
            <Input
              id="password_confirmation"
              type="password"
              autoComplete="new-password"
              {...form.register('password_confirmation')}
            />
          </FormField>
          <Button type="submit" size="lg" disabled={mutation.isPending}>
            {mutation.isPending ? 'Saving…' : 'Change password'}
          </Button>
        </form>
      </section>
    </div>
  )
}
