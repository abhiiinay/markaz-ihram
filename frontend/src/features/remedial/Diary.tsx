import { useCallback, useEffect, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { getErrorMessage, getFieldErrors } from '@/lib/api'
import { formatDate, todayInIndia } from '@/lib/dates'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ErrorNotice } from '@/components/Notice'
import { addDay, updateDay, type DiaryDay, type Training } from './api'
import { BoxText, DayHeading } from './paper'

type DayFormProps = {
  dayNo: number
  initial: { entry_date: string; note: string }
  save: (day: { entry_date: string; note: string }) => Promise<Training>
  onSaved: (training: Training) => void
  onCancel?: () => void
  onDirtyChange?: (dirty: boolean) => void
}

/** The date and the note of one diary day. The date is free: the teacher picks the day of the session. */
function DayForm({ dayNo, initial, save, onSaved, onCancel, onDirtyChange }: DayFormProps) {
  const [date, setDate] = useState(initial.entry_date)
  const [note, setNote] = useState(initial.note)
  const [errors, setErrors] = useState<{ entry_date?: string; note?: string; other?: string }>({})
  const dirty = note !== initial.note || date !== initial.entry_date

  useEffect(() => {
    onDirtyChange?.(dirty)
  }, [dirty, onDirtyChange])
  // A closed or saved day has nothing left unsaved.
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange])

  const mutation = useMutation({
    mutationFn: () => save({ entry_date: date, note }),
    onSuccess: onSaved,
    onError: (e) => {
      const fieldErrors = getFieldErrors(e)
      setErrors(
        fieldErrors
          ? { entry_date: fieldErrors.entry_date?.[0], note: fieldErrors.note?.[0], other: fieldErrors.status?.[0] }
          : { other: getErrorMessage(e) },
      )
    },
  })

  function submit(event: React.FormEvent) {
    event.preventDefault()
    const next: typeof errors = {}
    if (date === '') next.entry_date = 'Choose the date of this day'
    else if (date > todayInIndia()) next.entry_date = 'The date cannot be in the future'
    if (note.trim() === '') next.note = 'Write what was done on this day'
    setErrors(next)
    if (Object.keys(next).length === 0) mutation.mutate()
  }

  return (
    <form noValidate onSubmit={submit} aria-label={`Day ${dayNo}`} className="space-y-2">
      <DayHeading
        dayNo={dayNo}
        date={
          <Input
            id={`day-${dayNo}-date`}
            aria-label={`Date of day ${dayNo}`}
            type="date"
            max={todayInIndia()}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="inline-flex h-7 w-40 px-1.5 py-0"
          />
        }
      />
      {errors.other && <ErrorNotice>{errors.other}</ErrorNotice>}
      {errors.entry_date && <p className="text-right text-sm text-destructive">{errors.entry_date}</p>}
      <Textarea
        id={`day-${dayNo}-note`}
        aria-label={`Diary note for day ${dayNo}`}
        aria-invalid={errors.note ? true : undefined}
        dir="auto"
        rows={5}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        className="rounded-sm border-foreground/60"
      />
      {errors.note && <p className="text-sm text-destructive">{errors.note}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? 'Saving…' : `Save day ${dayNo}`}
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  )
}

type SavedDayProps = {
  trainingId: number
  day: DiaryDay
  editing: boolean
  onSaved: (t: Training) => void
  onDirtyChange: (dirty: boolean) => void
}

function SavedDay({ trainingId, day, editing, onSaved, onDirtyChange }: SavedDayProps) {
  const [open, setOpen] = useState(false)

  if (editing && open) {
    return (
      <DayForm
        dayNo={day.day_no}
        initial={{ entry_date: day.entry_date, note: day.note ?? '' }}
        save={(next) => updateDay(trainingId, day.day_no, next)}
        onSaved={(training) => {
          setOpen(false)
          onSaved(training)
        }}
        onCancel={() => setOpen(false)}
        onDirtyChange={onDirtyChange}
      />
    )
  }

  return (
    <article className="space-y-2">
      <DayHeading dayNo={day.day_no} date={formatDate(day.entry_date)} />
      <BoxText value={day.note} minHeight="min-h-24" />
      {editing && (
        <Button type="button" variant="outline" size="sm" aria-label={`Edit day ${day.day_no}`} onClick={() => setOpen(true)}>
          Edit
        </Button>
      )}
    </article>
  )
}

type Props = {
  training: Training
  editing: boolean
  onChange: (training: Training) => void
  onDirtyChange?: (title: string, dirty: boolean) => void
}

/**
 * The Therapeutic Diary, drawn like the paper: a black "Day" tab with its DATE
 * and the box under it. While editing, only the next day is offered at a time;
 * "+ Add day" brings it, for as many days as the training needs.
 */
export default function Diary({ training, editing, onChange, onDirtyChange }: Props) {
  const nextNo = training.days.length + 1
  // A record with no days opens straight on Day 1.
  const [adding, setAdding] = useState(training.days.length === 0)
  const showForm = editing && (adding || training.days.length === 0)
  const reportDirty = useCallback((dirty: boolean) => onDirtyChange?.('Therapeutic diary', dirty), [onDirtyChange])

  return (
    <div className="space-y-6">
      {!editing && training.days.length === 0 && (
        <p className="text-center text-sm text-muted-foreground">No diary days have been written yet.</p>
      )}

      {training.days.map((day) => (
        <SavedDay
          key={day.day_no}
          trainingId={training.id}
          day={day}
          editing={editing}
          onSaved={onChange}
          onDirtyChange={reportDirty}
        />
      ))}

      {showForm && (
        <DayForm
          key={nextNo}
          dayNo={nextNo}
          initial={{ entry_date: todayInIndia(), note: '' }}
          save={(day) => addDay(training.id, day)}
          onSaved={(updated) => {
            setAdding(false)
            onChange(updated)
          }}
          onCancel={training.days.length > 0 ? () => setAdding(false) : undefined}
          onDirtyChange={reportDirty}
        />
      )}

      {editing && !showForm && (
        <Button type="button" variant="outline" size="lg" className="w-full sm:w-auto" onClick={() => setAdding(true)}>
          + Add day {nextNo}
        </Button>
      )}
    </div>
  )
}
