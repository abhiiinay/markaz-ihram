import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useMutation } from '@tanstack/react-query'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { getErrorMessage, getFieldErrors, resetPassword } from '@/lib/api'
import { Button } from '@/components/ui/button'
import AuthLayout from '@/components/AuthLayout'
import FormField from '@/components/FormField'
import { ErrorNotice } from '@/components/Notice'
import { PasswordInput, PasswordMatch, PasswordStrength } from '@/components/PasswordField'

// The same rule as the server: at least 10 characters, typed twice.
const schema = z
  .object({
    password: z.string().min(10, 'Use at least 10 characters'),
    password_confirmation: z.string(),
  })
  .refine((v) => v.password === v.password_confirmation, {
    path: ['password_confirmation'],
    message: 'The two passwords do not match',
  })
type FormValues = z.infer<typeof schema>

/** Opened from the emailed link: /reset-password?token=...&email=... */
export default function ResetPasswordPage() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const email = params.get('email') ?? ''
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const form = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { password: '', password_confirmation: '' } })
  const errors = form.formState.errors
  const passwordValue = useWatch({ control: form.control, name: 'password' }) ?? ''
  const confirmValue = useWatch({ control: form.control, name: 'password_confirmation' }) ?? ''

  const mutation = useMutation({
    mutationFn: (v: FormValues) => resetPassword({ token, email, ...v }),
    onSuccess: () =>
      navigate('/login', { replace: true, state: { notice: 'Password saved. Sign in with your new password.' } }),
    onError: (e) => {
      const fieldErrors = getFieldErrors(e)
      if (fieldErrors?.password) return form.setError('password', { message: fieldErrors.password[0] })
      setError(fieldErrors?.email?.[0] ?? getErrorMessage(e))
    },
  })

  return (
    <AuthLayout title="Choose your password">
      {!token || !email ? (
        <ErrorNotice>This link is incomplete. Ask the admin to send you a new one.</ErrorNotice>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">For {email}</p>
          {error && <ErrorNotice>{error}</ErrorNotice>}
          <form
            noValidate
            className="flex flex-col gap-4"
            onSubmit={form.handleSubmit((v) => {
              setError(null)
              mutation.mutate(v)
            })}
          >
            <FormField label="New password" htmlFor="password" error={errors.password?.message}>
              <PasswordInput id="password" autoComplete="new-password" {...form.register('password')} />
            </FormField>
            <PasswordStrength password={passwordValue} />
            <FormField label="Type it again" htmlFor="password_confirmation" error={errors.password_confirmation?.message}>
              <PasswordInput
                id="password_confirmation"
                autoComplete="new-password"
                {...form.register('password_confirmation')}
              />
              <PasswordMatch password={passwordValue} confirmation={confirmValue} />
            </FormField>
            <Button type="submit" size="lg" disabled={mutation.isPending}>
              {mutation.isPending ? 'Saving…' : 'Save password'}
            </Button>
          </form>
        </>
      )}
      <Link to="/forgot-password" className="text-center text-sm font-medium text-primary hover:underline">
        Link expired? Get a new one
      </Link>
    </AuthLayout>
  )
}
