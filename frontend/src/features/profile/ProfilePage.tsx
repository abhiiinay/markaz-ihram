import { useState } from 'react'
import { Calendar, KeyRound, Mail, MapPin, Phone, User as UserIcon } from 'lucide-react'
import { usePageTitle } from '@/lib/pageTitle'
import { roleLabels, staffGenderLabels, useMe } from '@/lib/auth'
import { calculateAge, formatDate } from '@/lib/dates'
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

  const dobText = user.dob
    ? `${formatDate(user.dob)}${calculateAge(user.dob) !== null ? ` (${calculateAge(user.dob)} yrs)` : ''}`
    : '—'

  if (user.role === 'admin') {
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

  return (
    <div className="space-y-5">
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

      <div className="grid items-start gap-6 lg:grid-cols-[290px_1fr]">
        <aside className="space-y-5">
          <div className="space-y-4 rounded-xl border bg-card p-5 shadow-xs">
            <div className="flex flex-col items-center text-center">
              <Avatar name={user.name} photoUrl={user.photo_url} className="size-20" textClass="text-2xl" />
              <p className="mt-3 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">My profile</p>
              <p className="mt-0.5 text-lg font-semibold leading-tight">{user.name}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{user.designation || roleLabels[user.role]}</p>
            </div>

            <Button
              size="default"
              variant="outline"
              className="w-full"
              onClick={() => {
                setNotice(null)
                setPasswordOpen(true)
              }}
            >
              <KeyRound aria-hidden="true" />
              Change password
            </Button>

            <dl className="space-y-3 border-t pt-4 text-sm">
              <div className="flex items-start gap-2.5">
                <Mail className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <div className="min-w-0">
                  <dt className="text-xs text-muted-foreground">Email</dt>
                  <dd className="break-all font-medium">{user.email}</dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Phone className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <div className="min-w-0">
                  <dt className="text-xs text-muted-foreground">Phone</dt>
                  <dd className="font-medium tabular-nums">{user.phone ?? '—'}</dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <UserIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <div className="min-w-0">
                  <dt className="text-xs text-muted-foreground">Gender</dt>
                  <dd className="font-medium">{user.gender ? staffGenderLabels[user.gender] : '—'}</dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Calendar className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <div className="min-w-0">
                  <dt className="text-xs text-muted-foreground">Date of birth</dt>
                  <dd className="font-medium">{dobText}</dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <div className="min-w-0">
                  <dt className="text-xs text-muted-foreground">Address</dt>
                  <dd className="whitespace-pre-line font-medium">{user.address ?? '—'}</dd>
                </div>
              </div>
            </dl>
          </div>
        </aside>

        <div className="space-y-5">
          <p className="rounded-xl border bg-card px-4 py-3 text-sm text-muted-foreground shadow-xs">
            These details are kept by the admin. If something is wrong or out of date, ask the admin to change it.
          </p>

          <div className="grid gap-5 md:grid-cols-2">
            <section className="space-y-3 rounded-xl border bg-card p-5 shadow-xs">
              <h2 className="font-semibold">Professional details</h2>
              <dl className="space-y-2">
                <Row label="Role">{roleLabels[user.role]}</Row>
                <Row label="Designation">{user.designation ?? '—'}</Row>
                {user.role === 'psychologist' && <Row label="RCI CRR No">{user.rci_crr_no ?? '—'}</Row>}
              </dl>
            </section>

            <section className="space-y-3 rounded-xl border bg-card p-5 shadow-xs">
              <h2 className="font-semibold">Account</h2>
              <dl className="space-y-2">
                <Row label="Last login">{formatDateTime(user.last_login_at) ?? '—'}</Row>
                <Row label="Account created">{formatDateTime(user.created_at) ?? '—'}</Row>
              </dl>
            </section>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <section className="space-y-3 rounded-xl border bg-card p-5 shadow-xs">
              <h2 className="font-semibold">Qualifications</h2>
              {user.qualifications.length === 0 ? (
                <p className="text-sm text-muted-foreground">—</p>
              ) : (
                <ul className="space-y-2">
                  {user.qualifications.map((q, idx) => (
                    <li key={`${q.degree}-${q.institution}-${q.year}-${idx}`} className="rounded-lg bg-muted/45 px-3.5 py-2.5">
                      <p className="text-sm font-medium">{q.degree}</p>
                      <p className="text-xs text-muted-foreground">
                        {q.institution} · {q.year}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="space-y-3 rounded-xl border bg-card p-5 shadow-xs">
              <h2 className="font-semibold">Work history</h2>
              {user.work_history.length === 0 ? (
                <p className="text-sm text-muted-foreground">—</p>
              ) : (
                <ul className="space-y-2">
                  {user.work_history.map((j, idx) => (
                    <li key={`${j.organisation}-${j.role}-${j.from_year}-${idx}`} className="rounded-lg bg-muted/45 px-3.5 py-2.5">
                      <p className="text-sm font-medium">{j.role}</p>
                      <p className="text-xs text-muted-foreground">
                        {j.organisation} · {j.from_year} – {j.to_year ?? 'Present'}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section className="space-y-3 rounded-xl border bg-card p-5 shadow-xs">
            <h2 className="font-semibold">Languages</h2>
            {user.languages.length === 0 ? (
              <p className="text-sm text-muted-foreground">—</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {user.languages.map((lang) => (
                  <span key={lang} className="rounded-full border bg-background px-3 py-1 text-xs font-medium">
                    {lang}
                  </span>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
