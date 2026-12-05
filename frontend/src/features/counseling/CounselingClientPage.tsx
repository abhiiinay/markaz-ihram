import type { ReactNode } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { getErrorMessage } from '@/lib/api'
import { formatDate } from '@/lib/dates'
import { formatDateTime } from '@/lib/format'
import { buttonVariants } from '@/components/ui/button'
import { ErrorNotice, SuccessNotice } from '@/components/Notice'
import { getClient } from './api'
import { FamilyTreeView } from './FamilyTree'
import { caseHistorySections, caseStatusLabels, consentByLabels, genderLabels, maritalStatusLabels } from './options'

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm whitespace-pre-wrap">{children === null || children === '' ? '—' : children}</dd>
    </div>
  )
}

/** A client's file: the enrolment form's answers in the paper's order. */
export default function CounselingClientPage() {
  const params = useParams()
  const id = Number(params.id)
  const location = useLocation()
  const notice = (location.state as { notice?: string } | null)?.notice

  const client = useQuery({
    queryKey: ['counseling', 'client', id],
    queryFn: () => getClient(id),
  })

  if (client.isPending) return <p className="text-muted-foreground">Loading…</p>
  if (client.isError) return <ErrorNotice>{getErrorMessage(client.error)}</ErrorNotice>

  const c = client.data

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link to="/counseling" className="text-sm text-muted-foreground hover:underline">
          ← Counseling clients
        </Link>
        <div className="mt-1 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">{c.name}</h1>
            <p className="text-sm text-muted-foreground">
              {c.file_no} · {caseStatusLabels[c.status]} · Psychologist: {c.psychologist.name}
            </p>
          </div>
          <Link to={`/counseling/${c.id}/edit`} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
            Edit
          </Link>
        </div>
      </div>

      {notice && <SuccessNotice>{notice}</SuccessNotice>}

      <section className="space-y-3 rounded-lg border p-4">
        <h2 className="font-semibold">Personal details</h2>
        <dl className="grid gap-3 sm:grid-cols-3">
          <Detail label="Date">{formatDate(c.enrolled_on)}</Detail>
          <Detail label="Gender">{genderLabels[c.gender]}</Detail>
          <Detail label="Age">{c.age}</Detail>
          <Detail label="Informant name">{c.informant_name}</Detail>
          <Detail label="Contact number">{c.phone}</Detail>
          <Detail label="Marital status">{c.marital_status ? maritalStatusLabels[c.marital_status] : null}</Detail>
          <div className="sm:col-span-3">
            <Detail label="Residential address">{c.address}</Detail>
          </div>
          <Detail label="Religion">{c.religion}</Detail>
          <Detail label="Education">{c.education}</Detail>
          <Detail label="Occupation">{c.occupation}</Detail>
        </dl>
      </section>

      <section className="space-y-3 rounded-lg border p-4">
        <h2 className="font-semibold">Family</h2>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Detail label="Income / month">{c.family_income === null ? null : `₹${c.family_income.toLocaleString('en-IN')}`}</Detail>
          <Detail label="Family size">{c.family_size}</Detail>
          <Detail label="Adults">{c.adults}</Detail>
          <Detail label="Children">{c.children}</Detail>
        </dl>
      </section>

      {caseHistorySections.map((section) => (
        <section key={section.title} className="space-y-3 rounded-lg border p-4">
          <h2 className="font-semibold">{section.title}</h2>
          {'familyTree' in section && (
            <FamilyTreeView tree={c.family_tree} clientName={c.name} clientGender={c.gender} maritalStatus={c.marital_status} />
          )}
          <dl className="space-y-3">
            {section.fields.map((field) => (
              <Detail key={field.name} label={field.label}>
                {c[field.name]}
              </Detail>
            ))}
            {section.title === 'Informant, diagnosis and plan' && <Detail label="Referred to">{c.referred_to}</Detail>}
          </dl>
        </section>
      ))}

      <section className="space-y-2 rounded-lg border p-4">
        <h2 className="font-semibold">Consent</h2>
        <p className="text-sm">
          Given by {consentByLabels[c.consent_by].toLowerCase()}, {c.consent_name}, on {formatDateTime(c.consent_at)}.
        </p>
      </section>

      <section className="space-y-2 rounded-lg border border-dashed p-4">
        <h2 className="font-semibold">Follow-up sessions</h2>
        <p className="text-sm text-muted-foreground">Follow-up sessions will be recorded here once that part is built.</p>
      </section>
    </div>
  )
}
