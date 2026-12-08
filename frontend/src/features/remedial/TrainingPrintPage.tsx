import { useState } from 'react'
import { useParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { paramKey } from '@/lib/slug'
import { getErrorMessage } from '@/lib/api'
import { formatDate } from '@/lib/dates'
import { genderLabels } from '@/features/counseling/options'
import PrintLayout from '@/components/PrintLayout'
import { ErrorNotice } from '@/components/Notice'
import { getTraining, logTrainingPrint, type SignatureInfo } from './api'
import { isLanguage, signatureSlots, subjectLabels } from './options'

function valueOrDash(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—'
  return String(value)
}

function PdfRow({ label, value }: { label: string; value: string | number | null | undefined }) {
  return (
    <div className="grid grid-cols-[8.5rem_1fr] gap-x-2 text-sm">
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

function PdfBox({ label, value }: { label?: string; value: string | null | undefined }) {
  return (
    <div className="keep-together space-y-1">
      {label && <p className="text-xs font-medium text-neutral-700">{label}</p>}
      <div
        dir="auto"
        className="min-h-8 rounded-sm border border-neutral-400 px-3 py-1.5 text-sm whitespace-pre-wrap"
      >
        {valueOrDash(value)}
      </div>
    </div>
  )
}

function SignatureBlock({
  info,
  onImageSettled,
  blankLabel = '________________________',
}: {
  info: SignatureInfo | null
  onImageSettled: (url: string) => void
  blankLabel?: string
}) {
  if (!info) {
    return <p className="pt-3 text-sm text-neutral-700">{blankLabel}</p>
  }

  return (
    <div className="space-y-0.5">
      <img
        src={info.image_url}
        alt={`Signature of ${info.signer_name}`}
        className="h-12 max-w-44 object-contain object-left"
        onLoad={() => onImageSettled(info.image_url)}
        onError={() => onImageSettled(info.image_url)}
      />
      <p className="text-xs text-neutral-700">{info.signer_name}</p>
    </div>
  )
}

export default function TrainingPrintPage() {
  const id = paramKey(useParams().id)
  const [settledUrls, setSettledUrls] = useState<string[]>([])

  const query = useQuery({
    queryKey: ['remedial', 'training-record', id],
    queryFn: () => getTraining(id),
  })

  if (query.isPending) return <p className="p-6 text-muted-foreground">Loading…</p>
  if (query.isError) return <ErrorNotice>{getErrorMessage(query.error)}</ErrorNotice>

  const training = query.data
  const student = training.student
  const language = isLanguage(training.subject)
  const consultant = training.teacher?.name ?? '—'

  const expectedImageUrls = signatureSlots
    .map((s) => training.signatures[s.slot]?.image_url)
    .filter((url): url is string => Boolean(url))
  const preparing = expectedImageUrls.some((url) => !settledUrls.includes(url))

  const markSettled = (url: string) => {
    setSettledUrls((current) => (current.includes(url) ? current : [...current, url]))
  }

  return (
    <PrintLayout
      backTo={`/training/${training.id}`}
      backLabel="Training record"
      title={`${student.name} · ${subjectLabels[training.subject]}`}
      fileName={`${student.name} - Remedial ${subjectLabels[training.subject]} Training (${student.reg_no})`}
      preparing={preparing}
      onBeforePrint={() => logTrainingPrint(training.id)}
    >
      <div className="space-y-5">
        {training.status !== 'completed' && (
          <p className="rounded-sm border border-neutral-300 bg-neutral-50 px-3 py-1.5 text-center text-xs text-neutral-600">
            Training in progress. This copy was printed before completion.
          </p>
        )}

        {/* Header */}
        <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-foreground pb-3">
          <div>
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Markaz IHRAM · Counselling Center
            </p>
            <h2 className="text-2xl font-bold">Training Record</h2>
          </div>
          <dl className="space-y-0.5 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Reg. No:</dt>
              <dd className="font-semibold">{student.reg_no}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Subject:</dt>
              <dd className="font-medium">{subjectLabels[training.subject]}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Consultant:</dt>
              <dd>{consultant}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Admission:</dt>
              <dd>{formatDate(training.started_on) ?? '—'}</dd>
            </div>
          </dl>
        </header>

        {/* Demographic Data & Diagnosis */}
        <section className="space-y-2.5">
          <h3 className="border-b pb-1 text-base font-semibold">Demographic Data</h3>
          <dl className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
            <PdfRow label="Name" value={student.name} />
            <PdfRow label="Gender" value={genderLabels[student.gender]} />
            <PdfRow label="Age" value={student.age} />
            <PdfRow label="Education" value={student.education} />
            <PdfRow label="Place" value={student.place} />
            <PdfRow label="Father/Guardian" value={student.guardian_name} />
            <PdfRow label="Phone" value={student.phone} />
            <PdfRow label="Whatsapp No" value={student.whatsapp_no} />
            <PdfRow label="E-mail" value={student.email} />
            <div className="sm:col-span-2">
              <PdfRow label="Address" value={student.address} />
            </div>
          </dl>
          <PdfBox label="Diagnosis" value={training.diagnosis} />
        </section>

        {/* Summary */}
        <section className="space-y-2.5">
          <h3 className="border-b pb-1 text-base font-semibold">SUMMARY</h3>
          <div className="space-y-2.5">
            <PdfBox label="Complaints presented at the time of registration" value={training.complaints_at_registration} />
            <PdfBox label="Therapies administered" value={training.therapies_administered} />
            <PdfBox label="Improvements" value={training.improvements} />
          </div>
        </section>

        {/* Assessment on the day of registration */}
        <section className="space-y-2.5">
          <h3 className="border-b pb-1 text-base font-semibold">ASSESSMENT ON THE DAY OF REGISTRATION</h3>
          {language ? (
            <div className="space-y-2">
              <PdfBox label="Reading" value={training.baseline_reading} />
              <PdfBox label="Copying" value={training.baseline_copying} />
              <PdfBox label="Writing" value={training.baseline_writing} />
            </div>
          ) : (
            <PdfBox value={training.baseline_notes} />
          )}
        </section>

        {/* Therapeutic Diary */}
        <section className="space-y-2.5">
          <h3 className="border-b pb-1 text-base font-semibold">Therapeutic Diary</h3>
          {training.days.length === 0 ? (
            <p className="text-sm text-muted-foreground">No diary days written.</p>
          ) : (
            <div className="space-y-3">
              {training.days.map((day) => (
                <div key={day.day_no} className="keep-together space-y-1.5">
                  <div className="flex items-end justify-between gap-3 border-b-2 border-foreground/80">
                    <h4 className="print-exact bg-foreground px-2.5 py-0.5 text-sm font-semibold text-background">
                      Day {day.day_no}
                    </h4>
                    <span className="pb-0.5 text-xs font-medium">DATE: {formatDate(day.entry_date) ?? '—'}</span>
                  </div>
                  <PdfBox value={day.note} />
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Post Remedial Report */}
        <section className="space-y-2.5">
          <h3 className="border-b pb-1 text-base font-semibold">Post Remedial Report on last Day</h3>
          {language ? (
            <div className="space-y-2">
              <PdfBox label="Reading" value={training.final_reading} />
              <PdfBox label="Copying" value={training.final_copying} />
              <PdfBox label="Writing" value={training.final_writing} />
            </div>
          ) : (
            <PdfBox value={training.final_notes} />
          )}
        </section>

        {/* Remarks & Signatures */}
        <section className="keep-together space-y-3">
          <h3 className="border-b pb-1 text-base font-semibold">Remarks :</h3>
          <PdfBox value={training.remarks} />

          <div className="grid gap-4 pt-1 sm:grid-cols-2">
            <p className="text-sm">
              Therapist/ Remediator: <span className="font-medium">{consultant}</span>
            </p>
            <div className="space-y-1">
              <p className="text-xs font-medium text-neutral-700">Signature</p>
              <SignatureBlock
                info={training.signatures.remediator}
                onImageSettled={markSettled}
                blankLabel="Signature: ____________"
              />
            </div>
          </div>

          <div className="space-y-2 border-t pt-3">
            <p className="text-sm font-semibold">Signature of Supervising Authority</p>
            <div className="grid gap-3 sm:grid-cols-3">
              {(
                [
                  ['chief_remediator', 'Chief Remediator'],
                  ['coordinator', 'Coordinator'],
                  ['head_of_department', 'Head of the Department'],
                ] as const
              ).map(([slot, label]) => (
                <div key={slot} className="space-y-1">
                  <p className="text-xs font-medium text-neutral-700">{label}</p>
                  <SignatureBlock info={training.signatures[slot]} onImageSettled={markSettled} />
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Feedback */}
        <section className="keep-together space-y-2.5">
          <h3 className="border-b pb-1 text-base font-semibold">Feedback :</h3>
          <PdfBox value={training.parent_feedback} />
          <div className="space-y-1 pt-1">
            <p className="text-xs font-medium text-neutral-700">Name and Signature of Parent</p>
            {training.signatures.parent ? (
              <SignatureBlock info={training.signatures.parent} onImageSettled={markSettled} />
            ) : (
              <div className="flex flex-wrap gap-6 pt-2 text-sm text-neutral-700">
                <span>Name: ________________________</span>
                <span>Signature: _____________________</span>
              </div>
            )}
          </div>
        </section>
      </div>
    </PrintLayout>
  )
}
