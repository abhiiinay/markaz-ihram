import { useState } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { useMutation } from '@tanstack/react-query'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { getErrorMessage, getFieldErrors } from '@/lib/api'
import FormField from '@/components/FormField'
import { ErrorNotice } from '@/components/Notice'
import { PasswordInput, PasswordMatch, PasswordStrength } from '@/components/PasswordField'
import { Button } from '@/components/ui/button'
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

type Props = {
  open: boolean
  onClose: () => void
  /** Called with the server's message once the password has changed. */
  onChanged: (message: string) => void
}

/** The three password boxes, in a modal opened from My profile. */
export default function ChangePasswordDialog({ open, onClose, onChanged }: Props) {
  const [error, setError] = useState<string | null>(null)
  const form = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: emptyForm })
  const errors = form.formState.errors
  const newPassword = useWatch({ control: form.control, name: 'password' }) ?? ''
  const confirmPassword = useWatch({ control: form.control, name: 'password_confirmation' }) ?? ''

  const close = () => {
    form.reset(emptyForm)
    setError(null)
    onClose()
  }

  const mutation = useMutation({
    mutationFn: (values: FormValues) => changePassword(values),
    onSuccess: (message) => {
      form.reset(emptyForm)
      onChanged(message)
    },
    onError: (e) => {
      const fields = getFieldErrors(e)
      if (!fields) return setError(getErrorMessage(e))
      for (const name of ['current_password', 'password', 'password_confirmation'] as const) {
        if (fields[name]?.[0]) form.setError(name, { message: fields[name][0] })
      }
    },
  })

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && !mutation.isPending && close()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] animate-in fade-in-0" />
        <Dialog.Viewport className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
          <Dialog.Popup className="w-full max-w-md space-y-4 rounded-xl border bg-background p-5 shadow-xl outline-none animate-in fade-in-0 zoom-in-95">
            <div className="space-y-1">
              <Dialog.Title className="text-lg font-semibold">Change password</Dialog.Title>
              <Dialog.Description className="text-sm text-muted-foreground">
                At least 10 characters. You will stay signed in here; your other devices will be signed out.
              </Dialog.Description>
            </div>

            {error && <ErrorNotice>{error}</ErrorNotice>}

            <form
              noValidate
              className="space-y-4"
              onSubmit={form.handleSubmit((values) => {
                setError(null)
                mutation.mutate(values)
              })}
            >
              <FormField label="Current password" htmlFor="current_password" error={errors.current_password?.message}>
                <PasswordInput
                  id="current_password"
                  autoComplete="current-password"
                  autoFocus
                  {...form.register('current_password')}
                />
              </FormField>
              <FormField label="New password" htmlFor="password" error={errors.password?.message}>
                <PasswordInput id="password" autoComplete="new-password" {...form.register('password')} />
              </FormField>
              <PasswordStrength password={newPassword} />
              <FormField label="New password again" htmlFor="password_confirmation" error={errors.password_confirmation?.message}>
                <PasswordInput
                  id="password_confirmation"
                  autoComplete="new-password"
                  {...form.register('password_confirmation')}
                />
                <PasswordMatch password={newPassword} confirmation={confirmPassword} />
              </FormField>

              <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
                <Button type="button" variant="outline" size="lg" onClick={close} disabled={mutation.isPending}>
                  Cancel
                </Button>
                <Button type="submit" size="lg" disabled={mutation.isPending}>
                  {mutation.isPending ? 'Saving…' : 'Change password'}
                </Button>
              </div>
            </form>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
