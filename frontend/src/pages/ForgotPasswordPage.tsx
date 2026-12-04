import { useState } from 'react'
import { Link } from 'react-router'
import { useMutation } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { getErrorMessage, getFieldErrors, requestPasswordReset } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import FormField from '@/components/FormField'
import { ErrorNotice, SuccessNotice } from '@/components/Notice'

const schema = z.object({
  email: z.string().trim().pipe(z.email('Enter a valid email')),
})
type FormValues = z.infer<typeof schema>

export default function ForgotPasswordPage() {
  const [error, setError] = useState<string | null>(null)
  const form = useForm<FormValues>({ resolver: zodResolver(schema) })

  const mutation = useMutation({
    mutationFn: (v: FormValues) => requestPasswordReset(v.email),
    onError: (e) => setError(getFieldErrors(e)?.email?.[0] ?? getErrorMessage(e)),
  })

  return (
    <main className="mx-auto flex min-h-svh max-w-sm flex-col justify-center gap-4 p-6">
      <h1 className="text-2xl font-semibold">Reset your password</h1>
      {mutation.isSuccess ? (
        <SuccessNotice>{mutation.data}</SuccessNotice>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">Enter your work email and we will send you a link to choose a new password.</p>
          {error && <ErrorNotice>{error}</ErrorNotice>}
          <form
            noValidate
            className="flex flex-col gap-4"
            onSubmit={form.handleSubmit((v) => {
              setError(null)
              mutation.mutate(v)
            })}
          >
            <FormField label="Email" htmlFor="email" error={form.formState.errors.email?.message}>
              <Input id="email" type="email" autoComplete="username" {...form.register('email')} />
            </FormField>
            <Button type="submit" size="lg" disabled={mutation.isPending}>
              {mutation.isPending ? 'Sending…' : 'Send reset link'}
            </Button>
          </form>
        </>
      )}
      <Link to="/login" className="text-sm text-muted-foreground hover:underline">
        Back to sign in
      </Link>
    </main>
  )
}
