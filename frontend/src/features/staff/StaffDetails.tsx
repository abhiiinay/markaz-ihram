import type { ReactNode } from 'react'
import { Mail, MapPin, Phone } from 'lucide-react'
import type { User } from '@/lib/api'
import { roleLabels, staffGenderLabels } from '@/lib/auth'
import { calculateAge, formatDate } from '@/lib/dates'

export function Section({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5 sm:grid-cols-[10rem_1fr] sm:gap-4">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  )
}

const empty = <span className="text-muted-foreground">Not added</span>

/**
 * A staff member's details, as the admin sees them on the staff page and as
 * the person sees their own on My profile.
 */
export default function StaffDetails({ user }: { user: User }) {
  // The admin's own account has no professional profile to show.
  const showProfile = user.role !== 'admin' || user.qualifications.length + user.work_history.length + user.languages.length > 0

  return (
    <>
      <Section title="Personal and contact">
        <dl className="space-y-2">
          <Row label="Gender">{user.gender ? staffGenderLabels[user.gender] : empty}</Row>
          <Row label="Date of birth">
            {user.dob
              ? `${formatDate(user.dob)}${calculateAge(user.dob) !== null ? ` (${calculateAge(user.dob)} yrs)` : ''}`
              : empty}
          </Row>
          <Row label="Email">
            <span className="inline-flex items-center gap-2 break-all">
              <Mail className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              {user.email}
            </span>
          </Row>
          <Row label="Phone">
            {user.phone ? (
              <span className="inline-flex items-center gap-2">
                <Phone className="size-3.5 text-muted-foreground" aria-hidden="true" />
                {user.phone}
              </span>
            ) : (
              empty
            )}
          </Row>
          <Row label="Address">
            {user.address ? (
              <span className="inline-flex items-start gap-2 whitespace-pre-line">
                <MapPin className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                {user.address}
              </span>
            ) : (
              empty
            )}
          </Row>
        </dl>
      </Section>

      <Section title="Professional details">
        <dl className="space-y-2">
          <Row label="Role">{roleLabels[user.role]}</Row>
          <Row label="Designation">{user.designation ?? empty}</Row>
          {user.role === 'psychologist' && <Row label="RCI CRR No">{user.rci_crr_no ?? empty}</Row>}
        </dl>
      </Section>

      {showProfile && (
        <>
          <Section title="Qualifications">
            {user.qualifications.length === 0 ? (
              <p className="text-sm text-muted-foreground">None added.</p>
            ) : (
              <ul className="space-y-2">
                {user.qualifications.map((q, i) => (
                  <li key={i} className="rounded-lg bg-muted/40 px-3 py-2 text-sm">
                    <div className="font-medium">{q.degree}</div>
                    <div className="text-muted-foreground">
                      {q.institution} · {q.year}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Work history">
            {user.work_history.length === 0 ? (
              <p className="text-sm text-muted-foreground">None added.</p>
            ) : (
              <ul className="space-y-2">
                {user.work_history.map((job, i) => (
                  <li key={i} className="rounded-lg bg-muted/40 px-3 py-2 text-sm">
                    <div className="font-medium">{job.role}</div>
                    <div className="text-muted-foreground">
                      {job.organisation} · {job.from_year} – {job.to_year ?? 'Present'}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Languages">
            {user.languages.length === 0 ? (
              <p className="text-sm text-muted-foreground">None added.</p>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {user.languages.map((language) => (
                  <li key={language} className="rounded-full border px-3 py-1 text-sm">
                    {language}
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </>
      )}
    </>
  )
}
