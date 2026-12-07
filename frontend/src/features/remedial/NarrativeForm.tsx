import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useForm, type FieldPath, type UseFormReturn } from 'react-hook-form'
import { getErrorMessage, getFieldErrors } from '@/lib/api'
import { formatDate, todayInIndia } from '@/lib/dates'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ErrorNotice } from '@/components/Notice'
import { updateTraining, type NarrativeField, type Training } from './api'
import { BoxText } from './paper'

type Name = NarrativeField | 'started_on'
type Values = Record<string, string>

const FormContext = createContext<UseFormReturn<Values> | null>(null)

const valueOf = (training: Training, name: Name) => (name === 'started_on' ? training.started_on : training[name]) ?? ''

type Props = {
  training: Training
  /** Names the group for screen readers and tests, e.g. "Summary". */
  title: string
  names: Name[]
  editing: boolean
  onSaved: (training: Training) => void
  /** Tells the page whether this group has typing that is not saved yet. */
  onDirtyChange?: (title: string, dirty: boolean) => void
  children: ReactNode
}

/**
 * One group of the training record's written answers (one page of the paper).
 * While editing, the boxes inside become text areas and the group saves on its
 * own, so saving one page never wipes what is half-written on another. While
 * viewing, the same layout simply shows what was written.
 */
export default function NarrativeForm({ training, title, names, editing, onSaved, onDirtyChange, children }: Props) {
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const defaults = () => Object.fromEntries(names.map((n) => [n, valueOf(training, n)]))
  const form = useForm<Values>({ defaultValues: defaults() })
  const { isDirty } = form.formState

  useEffect(() => {
    onDirtyChange?.(title, editing && isDirty)
  }, [editing, isDirty, onDirtyChange, title])

  // Leaving edit mode drops what was typed but not saved, so it does not come back next time.
  useEffect(() => {
    if (!editing) form.reset(Object.fromEntries(names.map((n) => [n, valueOf(training, n)])))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing])

  const save = useMutation({
    mutationFn: (values: Values) => {
      const update: Parameters<typeof updateTraining>[1] = { started_on: values.started_on ?? training.started_on }
      for (const name of names) {
        if (name !== 'started_on') update[name] = values[name].trim() === '' ? null : values[name]
      }
      return updateTraining(training.id, update)
    },
    onSuccess: (updated) => {
      onSaved(updated)
      form.reset(Object.fromEntries(names.map((n) => [n, valueOf(updated, n)])))
      setSaved(true)
    },
    onError: (e) => {
      const fieldErrors = getFieldErrors(e)
      if (!fieldErrors) return setError(getErrorMessage(e))
      for (const [name, messages] of Object.entries(fieldErrors)) {
        if ((names as string[]).includes(name)) form.setError(name as FieldPath<Values>, { message: messages[0] })
        else setError(messages[0])
      }
    },
  })

  if (!editing) return <div className="space-y-5">{children}</div>

  return (
    <form
      noValidate
      aria-label={title}
      className="space-y-5"
      onSubmit={form.handleSubmit((values) => {
        setError(null)
        setSaved(false)
        save.mutate(values)
      })}
    >
      {error && <ErrorNotice>{error}</ErrorNotice>}
      <FormContext.Provider value={form}>{children}</FormContext.Provider>
      <div className="flex items-center gap-3 border-t pt-4">
        <Button type="submit" disabled={!isDirty || save.isPending}>
          {save.isPending ? 'Saving…' : `Save ${title.toLowerCase()}`}
        </Button>
        {saved && !isDirty && <span className="text-sm text-green-700">Saved.</span>}
        {isDirty && <span className="text-sm text-amber-700">Not saved yet</span>}
      </div>
    </form>
  )
}

/** One box of the paper: a text area while editing, the written text while viewing. */
export function Answer({
  training,
  name,
  label,
  rows = 4,
  minHeight,
  plain = false,
}: {
  training: Training
  name: NarrativeField
  label: string
  rows?: number
  minHeight?: string
  /** Inside a box of its own already (like Diagnosis): show the text without another border. */
  plain?: boolean
}) {
  const form = useContext(FormContext)
  if (!form) {
    if (!plain) return <BoxText value={training[name]} minHeight={minHeight} />
    return (
      <p dir="auto" className={`text-sm whitespace-pre-line ${minHeight ?? 'min-h-16'}`}>
        {training[name] || <span className="text-muted-foreground">—</span>}
      </p>
    )
  }

  const error = form.formState.errors[name]?.message
  return (
    <div className="space-y-1">
      <Textarea
        id={name}
        aria-label={label}
        aria-invalid={error ? true : undefined}
        dir="auto"
        rows={rows}
        className="rounded-sm border-foreground/60"
        {...form.register(name)}
      />
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  )
}

/** The Date of Admission: a date box while editing, the date while viewing. */
export function AdmissionDate({ training }: { training: Training }) {
  const form = useContext(FormContext)
  if (!form) return <>{formatDate(training.started_on)}</>

  const error = form.formState.errors.started_on?.message
  return (
    <div className="space-y-1">
      <Input
        id="started_on"
        type="date"
        aria-label="Date of admission"
        max={todayInIndia()}
        className="max-w-48"
        {...form.register('started_on', {
          required: 'Choose the date of admission',
          validate: (value) => value <= todayInIndia() || 'The date cannot be in the future',
        })}
      />
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  )
}
