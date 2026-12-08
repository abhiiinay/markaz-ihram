import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { getErrorMessage, getFieldErrors, login } from '@/lib/api'
import { homeFor } from '@/lib/auth'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import AuthLayout from '@/components/AuthLayout'
import FormField from '@/components/FormField'
import { ErrorNotice, SuccessNotice } from '@/components/Notice'
import { PasswordInput } from '@/components/PasswordField'

const schema = z.object({
  email: z.string().trim().pipe(z.email('Enter a valid email')),
  password: z.string().min(1, 'Enter your password'),
})
type FormValues = z.infer<typeof schema>

export default function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const notice = (location.state as { notice?: string } | null)?.notice
  const queryClient = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const form = useForm<FormValues>({ resolver: zodResolver(schema) })
  const errors = form.formState.errors

  const mutation = useMutation({
    mutationFn: (v: FormValues) => login(v.email, v.password),
    onSuccess: (user) => {
      queryClient.setQueryData(['me'], user)
      navigate(homeFor[user.role], { replace: true })
    },
    onError: (e) => setError(getFieldErrors(e)?.email?.[0] ?? getErrorMessage(e)),
  })

  return (
    <AuthLayout title="Sign in" subtitle="Welcome back. Enter your details to continue.">
      {notice && <SuccessNotice>{notice}</SuccessNotice>}
      {error && <ErrorNotice>{error}</ErrorNotice>}
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={form.handleSubmit((v) => {
          setError(null)
          mutation.mutate(v)
        })}
      >
        <FormField label="Email" htmlFor="email" error={errors.email?.message}>
          <Input id="email" type="email" autoComplete="username" {...form.register('email')} />
        </FormField>
        <FormField label="Password" htmlFor="password" error={errors.password?.message}>
          <PasswordInput id="password" autoComplete="current-password" {...form.register('password')} />
        </FormField>
        <Button type="submit" size="lg" disabled={mutation.isPending}>
          {mutation.isPending ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
      <Link to="/forgot-password" className="text-center text-sm font-medium text-primary hover:underline">
        Forgot your password?
      </Link>
    </AuthLayout>
  )
}
