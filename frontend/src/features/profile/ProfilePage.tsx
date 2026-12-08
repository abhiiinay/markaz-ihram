import { useState } from 'react'
import { KeyRound } from 'lucide-react'
import { usePageTitle } from '@/lib/pageTitle'
import { roleLabels, useMe } from '@/lib/auth'
import { formatDateTime } from '@/lib/format'
import Avatar from '@/components/Avatar'
import { SuccessNotice } from '@/components/Notice'
import { Button } from '@/components/ui/button'
import StaffDetails, { Row, Section } from '@/features/staff/StaffDetails'
import ChangePasswordDialog from './ChangePasswordDialog'

/** The logged-in user's own account: all their details, and a button to change the password. */
export default function ProfilePage() {
  usePageTitle('Profile')
  const me = useMe()
  const [passwordOpen, setPasswordOpen] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const user = me.data
  if (!user) return null

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <ChangePasswordDialog
        open={passwordOpen}
        onClose={() => setPasswordOpen(false)}
        onChanged={(message) => {
          setPasswordOpen(false)
          setNotice(message)
        }}
      />

      <h1 className="sr-only">My profile</h1>

      {notice && <SuccessNotice>{notice}</SuccessNotice>}

      <div className="flex flex-col items-center gap-4 rounded-xl border bg-card p-6 text-center sm:flex-row sm:text-left">
        <Avatar name={user.name} photoUrl={user.photo_url} className="size-24" textClass="text-3xl" />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">My profile</p>
          <p className="text-2xl font-semibold">{user.name}</p>
          <p className="text-sm text-muted-foreground">{user.designation || roleLabels[user.role]}</p>
        </div>
        <Button
          size="lg"
          variant="outline"
          onClick={() => {
            setNotice(null)
            setPasswordOpen(true)
          }}
        >
          <KeyRound aria-hidden="true" />
          Change password
        </Button>
      </div>

      {user.role !== 'admin' && (
        <p className="text-sm text-muted-foreground">
          These details are kept by the admin. If something is wrong or out of date, ask the admin to change it.
        </p>
      )}

      <StaffDetails user={user} />

      <Section title="Account">
        <dl className="space-y-2">
          <Row label="Last login">{formatDateTime(user.last_login_at) ?? '—'}</Row>
          <Row label="Account created">{formatDateTime(user.created_at) ?? '—'}</Row>
        </dl>
      </Section>
    </div>
  )
}
