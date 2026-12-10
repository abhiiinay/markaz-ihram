import { useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { ArrowLeft } from 'lucide-react'
import { useCanonicalSlug, useRouteKey, withSlug } from '@/lib/slug'
import { useCanonicalPath } from '@/lib/useCanonicalPath'
import { usePageTitle } from '@/lib/pageTitle'
import { getErrorMessage, getFieldErrors } from '@/lib/api'
import { formatDate, todayInIndia } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import FormField from '@/components/FormField'
import FormSection from '@/components/FormSection'
import { ErrorNotice, SuccessNotice } from '@/components/Notice'
import { createSession, getClient, listSessions, updateSession, type CounselingSession, type SessionInput } from './api'
import { addDays } from './followups'

type Values = { held_on: string; notes: string; after: 'followup' | 'close'; next_followup_on: string }

const quickPicks = [
  { label: 'In 1 week', days: 7 },
  { label: 'In 2 weeks', days: 14 },
  { label: 'In 1 month', days: 30 },
]

/**
 * A counseling session (/counseling/:id/sessions/new and .../:sessionId/edit).
 * Day 1 is the first session, straight after the client is enrolled; each
 * follow-up is the next day. Every session ends with the next follow-up date,
 * or with closing the case.
 */
export default function SessionFormPage() {
  const params = useParams()
  const canonicalSlugRef = useRef<string | null>(null)
  const clientId = useRouteKey(params.id, canonicalSlugRef)
  const sessionId = params.sessionId ? Number(params.sessionId) : null
  const location = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const notice = (location.state as { notice?: string } | null)?.notice
  const justEnrolled = Boolean((location.state as { enrolled?: boolean } | null)?.enrolled)
  const [error, setError] = useState<string | null>(null)

  const client = useQuery({ queryKey: ['counseling', 'client', clientId], queryFn: () => getClient(clientId) })
  const sessions = useQuery({ queryKey: ['counseling', 'sessions', clientId], queryFn: () => listSessions(clientId) })

  const canonicalSlug = client.data ? withSlug(client.data.id, client.data.file_no) : null
  useCanonicalSlug(canonicalSlugRef, canonicalSlug)
  usePageTitle(client.data ? `${client.data.file_no} · ${sessionId ? 'Edit session' : 'New session'}` : null)
  useCanonicalPath(
    canonicalSlug
      ? `/counseling/${canonicalSlug}/sessions/${sessionId ? `${sessionId}/edit` : 'new'}`
      : null,
  )

  if (client.isPending || sessions.isPending) return <p className="text-muted-foreground">Loading…</p>
  if (client.isError) return <ErrorNotice>{getErrorMessage(client.error)}</ErrorNotice>
  if (sessions.isError) return <ErrorNotice>{getErrorMessage(sessions.error)}</ErrorNotice>

  const all = sessions.data // newest first
  const editing = sessionId ? all.find((s) => s.id === sessionId) : undefined
  if (sessionId && !editing) return <ErrorNotice>This session was not found.</ErrorNotice>
  if (editing && !editing.can_edit) {
    return (
      <ErrorNotice>
        Day {editing.day_no} can no longer be changed here: a session can be changed by its author for 7 days. Ask the admin if it needs changing.
      </ErrorNotice>
    )
  }

  const dayNo = editing ? editing.day_no : (all[0]?.day_no ?? 0) + 1
  const before = all.find((s) => s.day_no === dayNo - 1)
  const after = all.find((s) => s.day_no === dayNo + 1)
  const earliest = before?.held_on ?? client.data.enrolled_on
  const latest = after?.held_on ?? todayInIndia()
  const isLatest = !after

  return (
    <SessionForm
      key={editing?.id ?? 'new'}
      clientId={client.data.id}
      clientName={client.data.name}
      fileNo={client.data.file_no}
      psychologist={client.data.psychologist.name}
      caseClosed={client.data.status === 'closed'}
      dayNo={dayNo}
      editing={editing}
      earliest={earliest}
      earliestName={before ? `Day ${before.day_no}` : 'the enrolment'}
      latest={latest}
      canClose={isLatest || Boolean(editing?.closes_case)}
      notice={notice}
      justEnrolled={justEnrolled}
      error={error}
      setError={setError}
      onSaved={async (saved) => {
        await queryClient.invalidateQueries({ queryKey: ['counseling'] })
        const next = saved.closes_case
          ? 'The case is now closed.'
          : `Next follow-up on ${formatDate(saved.next_followup_on)}.`
        navigate(`/counseling/${clientId}`, { state: { notice: `Day ${saved.day_no} saved. ${next}` } })
      }}
      onCancel={() => navigate(`/counseling/${clientId}`)}
    />
  )
}

type FormProps = {
  clientId: number
  clientName: string
  fileNo: string
  psychologist: string
  caseClosed: boolean
  dayNo: number
  editing?: CounselingSession
  earliest: string
  earliestName: string
  latest: string
  canClose: boolean
  notice?: string
  justEnrolled: boolean
  error: string | null
  setError: (error: string | null) => void
  onSaved: (session: CounselingSession) => void | Promise<void>
  onCancel: () => void
}

function SessionForm(props: FormProps) {
  const { clientId, dayNo, editing, earliest, earliestName, latest, canClose, error, setError } = props
  const today = todayInIndia()
  // Day 1 is usually held the day the client is enrolled.
  const defaultDate = dayNo === 1 && earliest <= today ? earliest : today

  const form = useForm<Values>({
    defaultValues: editing
      ? {
          held_on: editing.held_on,
          notes: editing.notes,
          after: editing.closes_case ? 'close' : 'followup',
          next_followup_on: editing.next_followup_on ?? '',
        }
      : { held_on: defaultDate, notes: '', after: 'followup', next_followup_on: '' },
  })
  const { errors } = form.formState
  const heldOn = useWatch({ control: form.control, name: 'held_on' })
  const afterChoice = useWatch({ control: form.control, name: 'after' })

  const save = useMutation({
    mutationFn: (values: Values) => {
      const input: SessionInput = {
        held_on: values.held_on,
        notes: values.notes,
        closes_case: values.after === 'close',
        next_followup_on: values.after === 'close' ? null : values.next_followup_on,
      }
      return editing ? updateSession(editing.id, input) : createSession(clientId, input)
    },
    onSuccess: props.onSaved,
    onError: (e) => {
      const fieldErrors = getFieldErrors(e)
      if (!fieldErrors) return setError(getErrorMessage(e))
      for (const [field, messages] of Object.entries(fieldErrors)) {
        if (field === 'held_on' || field === 'notes' || field === 'next_followup_on') form.setError(field, { message: messages[0] })
        else if (field === 'closes_case') form.setError('after', { message: messages[0] })
        else setError(messages[0])
      }
    },
  })

  const validate = (values: Values): boolean => {
    let ok = true
    const fail = (field: keyof Values, message: string) => {
      form.setError(field, { message })
      ok = false
    }
    if (!values.held_on) fail('held_on', 'Choose the date of the session.')
    else if (values.held_on > today) fail('held_on', 'The session date cannot be in the future.')
    else if (values.held_on < earliest) fail('held_on', `The session date cannot be before ${earliestName} (${formatDate(earliest)}).`)
    else if (values.held_on > latest) fail('held_on', `The session date cannot be after Day ${dayNo + 1} (${formatDate(latest)}).`)
    if (values.notes.trim() === '') fail('notes', 'Write the session notes.')
    if (values.after === 'followup') {
      if (!values.next_followup_on) fail('next_followup_on', 'Choose the next follow-up date, or close the case.')
      else if (values.held_on && values.next_followup_on <= values.held_on)
        fail('next_followup_on', 'The next follow-up must be after the session date.')
    }
    return ok
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <Link to={`/counseling/${clientId}`} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground hover:underline">
          <ArrowLeft className="size-4" aria-hidden="true" />
          {props.clientName}
        </Link>
        <div className="mt-2 flex items-center gap-3">
          <span className="rounded-lg bg-primary px-3 py-1 text-base font-semibold text-primary-foreground">Day {dayNo}</span>
          <h1 className="text-2xl font-semibold tracking-tight">{editing ? 'Edit counseling session' : 'Counseling session'}</h1>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          <span className="font-mono text-xs">{props.fileNo}</span> · {props.clientName} · Psychologist: {props.psychologist}
        </p>
      </div>

      {props.notice && <SuccessNotice>{props.notice}</SuccessNotice>}
      {props.justEnrolled && (
        <p className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">
          Day 1 is the first counseling session. Write it now, or come back to it from the client's file.
        </p>
      )}
      {!editing && props.caseClosed && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          This case is closed. Saving a new session reopens it.
        </p>
      )}
      {error && <ErrorNotice>{error}</ErrorNotice>}

      <form
        noValidate
        className="space-y-4"
        onSubmit={form.handleSubmit((values) => {
          setError(null)
          if (validate(values)) save.mutate(values)
        })}
      >
        <FormSection title="Session">
          <FormField label="Date of the session" htmlFor="held_on" error={errors.held_on?.message}>
            <Input id="held_on" type="date" min={earliest} max={latest} className="max-w-48" {...form.register('held_on')} />
          </FormField>
          <FormField
            label="Session notes"
            htmlFor="notes"
            error={errors.notes?.message}
            hint="What was discussed, what you observed, and what was agreed. Kept encrypted."
          >
            <Textarea id="notes" rows={10} dir="auto" className="min-h-48" {...form.register('notes')} />
          </FormField>
        </FormSection>

        <FormSection title="After this session">
          <Controller
            control={form.control}
            name="after"
            render={({ field }) => (
              <div role="radiogroup" aria-label="After this session" className="grid gap-2 sm:grid-cols-2">
                {(
                  [
                    ['followup', 'Next follow-up', 'Choose the date of the next session.'],
                    ['close', 'Close the case', 'No more sessions are planned.'],
                  ] as const
                )
                  .filter(([value]) => value === 'followup' || canClose)
                  .map(([value, label, hint]) => (
                    <label
                      key={value}
                      className={cn(
                        'flex cursor-pointer items-start gap-3 rounded-lg border p-3',
                        field.value === value && 'border-foreground ring-1 ring-foreground',
                      )}
                    >
                      <input
                        type="radio"
                        name={field.name}
                        value={value}
                        checked={field.value === value}
                        onChange={() => field.onChange(value)}
                        className="mt-1 size-4"
                      />
                      <span>
                        <span className="block font-medium">{label}</span>
                        <span className="block text-sm text-muted-foreground">{hint}</span>
                      </span>
                    </label>
                  ))}
              </div>
            )}
          />
          {errors.after?.message && <p className="text-sm text-destructive">{errors.after.message}</p>}

          {afterChoice === 'followup' ? (
            <FormField label="Next follow-up date" htmlFor="next_followup_on" error={errors.next_followup_on?.message}>
              <div className="space-y-2">
                <Input
                  id="next_followup_on"
                  type="date"
                  min={heldOn ? addDays(heldOn, 1) : undefined}
                  className="max-w-48"
                  {...form.register('next_followup_on')}
                />
                {heldOn && (
                  <div className="flex flex-wrap gap-2">
                    {quickPicks.map((pick) => (
                      <Button
                        key={pick.days}
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => form.setValue('next_followup_on', addDays(heldOn, pick.days), { shouldDirty: true })}
                      >
                        {pick.label}
                      </Button>
                    ))}
                  </div>
                )}
              </div>
            </FormField>
          ) : (
            <p className="text-sm text-muted-foreground">
              The case will be marked <strong>Closed</strong>. If the client comes back, adding a new session reopens it.
            </p>
          )}
        </FormSection>

        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          {props.justEnrolled ? (
            <Link to={`/counseling/${clientId}`} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
              Skip for now
            </Link>
          ) : (
            <Button type="button" variant="outline" size="lg" onClick={props.onCancel}>
              Cancel
            </Button>
          )}
          <Button type="submit" size="lg" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : `Save Day ${dayNo}`}
          </Button>
        </div>
      </form>
    </div>
  )
}
