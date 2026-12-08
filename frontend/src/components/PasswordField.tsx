import { useState, type ComponentProps } from 'react'
import { Check, Circle, Eye, EyeOff } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'

/** Password input with an inline show/hide eye toggle. */
export function PasswordInput({ className, ...props }: Omit<ComponentProps<typeof Input>, 'type'>) {
  const [visible, setVisible] = useState(false)

  return (
    <div className="relative">
      <Input
        type={visible ? 'text' : 'password'}
        className={cn('pr-10', className)}
        {...props}
      />
      <button
        type="button"
        aria-label={visible ? 'Hide password' : 'Show password'}
        onClick={() => setVisible((prev) => !prev)}
        className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        {visible ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
      </button>
    </div>
  )
}

const checks = [
  { key: 'length', label: 'At least 10 characters', test: (v: string) => v.length >= 10 },
  { key: 'upper', label: 'Uppercase letter (A–Z)', test: (v: string) => /[A-Z]/.test(v) },
  { key: 'lower', label: 'Lowercase letter (a–z)', test: (v: string) => /[a-z]/.test(v) },
  { key: 'number', label: 'Number (0–9)', test: (v: string) => /\d/.test(v) },
  { key: 'special', label: 'Special character (!@#$…)', test: (v: string) => /[^A-Za-z0-9]/.test(v) },
] as const

/** Visual strength meter showing only missing requirements for new passwords. */
export function PasswordStrength({ password }: { password: string }) {
  const results = checks.map((c) => ({ ...c, ok: c.test(password) }))
  const score = results.filter((r) => r.ok).length
  const missing = results.filter((r) => !r.ok)

  const level =
    score <= 1
      ? { label: 'Weak', bar: 'bg-red-500', text: 'text-red-700', segments: 1 }
      : score <= 3
        ? { label: 'Fair', bar: 'bg-amber-500', text: 'text-amber-800', segments: 2 }
        : score === 4
          ? { label: 'Good', bar: 'bg-primary', text: 'text-primary', segments: 3 }
          : { label: 'Strong', bar: 'bg-green-600', text: 'text-green-700', segments: 4 }

  return (
    <div className="space-y-2 rounded-lg border bg-muted/30 p-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="text-muted-foreground">Password strength</span>
        <span className={cn('font-semibold', password ? level.text : 'text-muted-foreground')}>
          {password ? level.label : 'Enter a password'}
        </span>
      </div>
      <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
        {[1, 2, 3, 4].map((step) => (
          <div
            key={step}
            className={cn(
              'h-1.5 rounded-full transition-colors',
              password && step <= level.segments ? level.bar : 'bg-border',
            )}
          />
        ))}
      </div>
      {missing.length > 0 && (
        <ul className="space-y-1 pt-0.5">
          {missing.map((item) => (
            <li key={item.key} className="flex items-center gap-1.5 text-muted-foreground">
              <Circle className="size-3 shrink-0 opacity-60" aria-hidden="true" />
              <span>Add {item.label.toLowerCase()}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Live indicator showing whether both password inputs match. */
export function PasswordMatch({ password, confirmation }: { password: string; confirmation: string }) {
  if (!confirmation) return null
  const matched = password === confirmation && password.length > 0

  return (
    <p className={cn('flex items-center gap-1.5 text-xs font-medium', matched ? 'text-green-700' : 'text-red-600')}>
      {matched ? (
        <>
          <Check className="size-3.5 shrink-0" aria-hidden="true" />
          Passwords match
        </>
      ) : (
        'Passwords do not match'
      )}
    </p>
  )
}

