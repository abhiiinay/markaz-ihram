import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { paramKey } from '@/lib/slug'
import { getErrorMessage } from '@/lib/api'
import { formatDate } from '@/lib/dates'
import { formatDateTime } from '@/lib/format'
import PrintLayout from '@/components/PrintLayout'
import { ErrorNotice } from '@/components/Notice'
import { getClient, listSessions, logClientPrint } from './api'
import { FamilyTreeView } from './FamilyTree'
import { caseHistorySections, caseStatusLabels, consentByLabels, genderLabels, maritalStatusLabels } from './options'

function valueOrDash(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—'
  return String(value)
}

function PrintRow({ label, value }: { label: string; value: string | number | null | undefined }) {
  return (
    <div className="grid grid-cols-[9rem_1fr] gap-x-2 text-sm">
      <dt className="flex justify-between font-medium text-neutral-700">
        <span>{label}</span>
        <span aria-hidden="true">:</span>
      </dt>
      <dd dir="auto" className="min-w-0 break-words whitespace-pre-wrap">
        {valueOrDash(value)}
      </dd>
    </div>
  )
}

function ScaledPrintTree({ children }: { children: ReactNode }) {
  const outerRef = useRef<HTMLDivElement>(null)
  const innerRef = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState<{ scale: number; height: number | null }>({ scale: 1, height: null })

  useEffect(() => {
    const update = () => {
      const outer = outerRef.current
      const inner = innerRef.current
      if (!outer || !inner) return
      const available = outer.clientWidth
      const naturalW = inner.scrollWidth
      const naturalH = inner.scrollHeight
      if (available > 0 && naturalW > available) {
        const scale = available / naturalW
        setFit({ scale, height: naturalH * scale })
      } else {
        setFit({ scale: 1, height: null })
      }
    }

    update()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null
    if (outerRef.current) observer?.observe(outerRef.current)
    if (innerRef.current) observer?.observe(innerRef.current)
    window.addEventListener('beforeprint', update)
    window.addEventListener('afterprint', update)
    return () => {
      observer?.disconnect()
      window.removeEventListener('beforeprint', update)
      window.removeEventListener('afterprint', update)
    }
  }, [])

  return (
    <div
      ref={outerRef}
      className="keep-together w-[186mm] max-w-full overflow-hidden print:w-[186mm]"
      style={fit.height !== null ? { height: `${fit.height}px` } : undefined}
    >
      <div
        ref={innerRef}
        className="w-max min-w-full"
        style={fit.scale < 1 ? { transform: `scale(${fit.scale})`, transformOrigin: 'top left' } : undefined}
      >
        {children}
      </div>
    </div>
  )
}

export default function CounselingPrintPage() {
  const id = paramKey(useParams().id)

  const clientQuery = useQuery({
    queryKey: ['counseling', 'client', id],
    queryFn: () => getClient(id),
  })

  const sessionsQuery = useQuery({
    queryKey: ['counseling', 'sessions', id],
    queryFn: () => listSessions(id),
  })

  if (clientQuery.isPending || sessionsQuery.isPending) {
    return <p className="p-6 text-muted-foreground">Loading…</p>
  }
  if (clientQuery.isError) return <ErrorNotice>{getErrorMessage(clientQuery.error)}</ErrorNotice>
  if (sessionsQuery.isError) return <ErrorNotice>{getErrorMessage(sessionsQuery.error)}</ErrorNotice>

  const c = clientQuery.data
  const sessions = [...sessionsQuery.data].sort((a, b) => a.day_no - b.day_no)

  return (
    <PrintLayout
      backTo={`/counseling/${c.id}`}
      backLabel="Client file"
      title={`${c.name} · ${c.file_no}`}
      fileName={`${c.name} - Counseling Case History (${c.file_no})`}
      onBeforePrint={() => logClientPrint(c.id)}
    >
      <div className="print-page space-y-6">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-foreground pb-4">
          <div>
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Markaz IHRAM · Counselling Center
            </p>
            <h2 className="text-2xl font-bold">Case History</h2>
          </div>
          <dl className="space-y-1 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Reg. No:</dt>
              <dd className="font-semibold">{c.file_no}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Date:</dt>
              <dd>{formatDate(c.enrolled_on) ?? '—'}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Psychologist:</dt>
              <dd>{c.psychologist.name}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Status:</dt>
              <dd>{caseStatusLabels[c.status]}</dd>
            </div>
          </dl>
        </header>

        <section className="space-y-3">
          <h3 className="border-b pb-1 text-base font-semibold">Personal details</h3>
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
            <PrintRow label="Name" value={c.name} />
            <PrintRow label="Gender" value={genderLabels[c.gender]} />
            <PrintRow label="Age" value={c.age} />
            <PrintRow label="Informant name" value={c.informant_name} />
            <PrintRow label="Contact number" value={c.phone} />
            <PrintRow label="Marital status" value={c.marital_status ? maritalStatusLabels[c.marital_status] : null} />
            <PrintRow label="Religion" value={c.religion} />
            <PrintRow label="Education" value={c.education} />
            <PrintRow label="Occupation" value={c.occupation} />
            <div className="sm:col-span-2">
              <PrintRow label="Address" value={c.address} />
            </div>
          </dl>
        </section>

        <section className="space-y-3">
          <h3 className="border-b pb-1 text-base font-semibold">Family</h3>
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
            <PrintRow
              label="Income / month"
              value={c.family_income === null ? null : `₹${c.family_income.toLocaleString('en-IN')}`}
            />
            <PrintRow label="Family size" value={c.family_size} />
            <PrintRow label="Adults" value={c.adults} />
            <PrintRow label="Children" value={c.children} />
          </dl>
        </section>

        {caseHistorySections.map((section) => (
          <section key={section.title} className="space-y-3">
            <h3 className="border-b pb-1 text-base font-semibold">{section.title}</h3>
            {'familyTree' in section && (
              <ScaledPrintTree>
                <FamilyTreeView
                  tree={c.family_tree}
                  clientName={c.name}
                  clientGender={c.gender}
                  maritalStatus={c.marital_status}
                />
              </ScaledPrintTree>
            )}
            <div className="space-y-3">
              {section.fields.map((field) => (
                <div key={field.name} className="keep-together space-y-1">
                  <p className="text-xs font-medium text-neutral-700">{field.label}</p>
                  <div
                    dir="auto"
                    className="min-h-10 rounded-sm border border-neutral-400 px-3 py-2 text-sm whitespace-pre-wrap"
                  >
                    {valueOrDash(c[field.name])}
                  </div>
                </div>
              ))}
              {section.title === 'Informant, diagnosis and plan' && (
                <div className="keep-together space-y-1">
                  <p className="text-xs font-medium text-neutral-700">Referred to</p>
                  <div
                    dir="auto"
                    className="min-h-10 rounded-sm border border-neutral-400 px-3 py-2 text-sm whitespace-pre-wrap"
                  >
                    {valueOrDash(c.referred_to)}
                  </div>
                </div>
              )}
            </div>
          </section>
        ))}

        <section className="keep-together space-y-1 border-t pt-3">
          <h3 className="text-sm font-semibold">Consent</h3>
          <p className="text-sm">
            Given by {consentByLabels[c.consent_by].toLowerCase()}, {c.consent_name}, on{' '}
            {formatDateTime(c.consent_at) ?? '—'}.
          </p>
        </section>
      </div>

      <div className="print-page mt-8 space-y-4 border-t-2 border-foreground pt-6 print:mt-0 print:border-t-0 print:pt-0">
        <h2 className="text-xl font-bold">Counseling Sessions</h2>
        {sessions.length === 0 ? (
          <p className="text-sm text-muted-foreground">No sessions recorded.</p>
        ) : (
          <div className="space-y-5">
            {sessions.map((s) => (
              <article key={s.id} className="keep-together space-y-2">
                <div className="flex items-end justify-between gap-3 border-b-2 border-foreground/80">
                  <h3 className="print-exact bg-foreground px-3 py-0.5 text-base font-semibold text-background">
                    Day {s.day_no}
                  </h3>
                  <div className="pb-0.5 text-sm font-medium">DATE: {formatDate(s.held_on) ?? '—'}</div>
                </div>
                <div
                  dir="auto"
                  className="min-h-16 rounded-sm border border-foreground/60 px-3 py-2 text-sm whitespace-pre-wrap"
                >
                  {valueOrDash(s.notes)}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-700">
                  <span>
                    {s.closes_case
                      ? 'Case closed after this session'
                      : `Next follow-up: ${formatDate(s.next_followup_on) ?? '—'}`}
                  </span>
                  <span>Written by {s.written_by?.name ?? '—'}</span>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </PrintLayout>
  )
}

