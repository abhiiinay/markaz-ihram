import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { getErrorMessage, getFieldErrors } from '@/lib/api'
import { formatDate, todayInIndia } from '@/lib/dates'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import FormField from '@/components/FormField'
import FormSection from '@/components/FormSection'
import { ErrorNotice } from '@/components/Notice'
import { addDay, updateDay, type DiaryDay, type Training } from './api'

type DayFormProps = {
  dayNo: number
  initial: { entry_date: string; note: string }
  save: (day: { entry_date: string; note: string }) => Promise<Training>
  onSaved: (training: Training) => void
  onCancel?: () => void
}

/** The date and the note of one diary day. The date is free: the teacher picks the day of the session. */
function DayForm({ dayNo, initial, save, onSaved, onCancel }: DayFormProps) {
  const [date, setDate] = useState(initial.entry_date)
  const [note, setNote] = useState(initial.note)
  const [errors, setErrors] = useState<{ entry_date?: string; note?: string; other?: string }>({})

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
    <form noValidate onSubmit={submit} className="space-y-3 rounded-lg border bg-background p-3 sm:p-4">
      <h3 className="font-semibold">Day {dayNo}</h3>
      {errors.other && <ErrorNotice>{errors.other}</ErrorNotice>}
      <FormField label={`Date of day ${dayNo}`} htmlFor={`day-${dayNo}-date`} error={errors.entry_date}>
        <Input id={`day-${dayNo}-date`} type="date" max={todayInIndia()} value={date} onChange={(e) => setDate(e.target.value)} className="max-w-48" />
      </FormField>
      <FormField label={`Diary note for day ${dayNo}`} htmlFor={`day-${dayNo}-note`} error={errors.note}>
        <Textarea id={`day-${dayNo}-note`} rows={5} value={note} onChange={(e) => setNote(e.target.value)} />
      </FormField>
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

function SavedDay({ trainingId, day, readOnly, onSaved }: { trainingId: number; day: DiaryDay; readOnly: boolean; onSaved: (t: Training) => void }) {
  const [editing, setEditing] = useState(false)

  if (editing) {
    return (
      <DayForm
        dayNo={day.day_no}
        initial={{ entry_date: day.entry_date, note: day.note ?? '' }}
        save={(next) => updateDay(trainingId, day.day_no, next)}
        onSaved={(training) => {
          setEditing(false)
          onSaved(training)
        }}
        onCancel={() => setEditing(false)}
      />
    )
  }

  return (
    <article className="space-y-2 rounded-lg border p-3 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold">
          Day {day.day_no} <span className="font-normal text-muted-foreground">· {formatDate(day.entry_date)}</span>
        </h3>
        {!readOnly && (
          <Button type="button" variant="outline" size="sm" aria-label={`Edit day ${day.day_no}`} onClick={() => setEditing(true)}>
            Edit
          </Button>
        )}
      </div>
      <p className="text-sm whitespace-pre-line">{day.note || '—'}</p>
    </article>
  )
}

type Props = { training: Training; readOnly: boolean; onChange: (training: Training) => void }

/**
 * The Therapeutic Diary. Only the first day is offered at the start; "Add day"
 * brings the next one, as many as the training needs.
 */
export default function Diary({ training, readOnly, onChange }: Props) {
  const nextNo = training.days.length + 1
  // A record with no days opens straight on Day 1.
  const [adding, setAdding] = useState(training.days.length === 0)
  const showForm = !readOnly && (adding || training.days.length === 0)

  return (
    <FormSection title="Therapeutic diary" hint={readOnly ? undefined : 'One entry for each day of training, with the date of that session.'}>
      {readOnly && training.days.length === 0 && <p className="text-sm text-muted-foreground">No diary days were added.</p>}

      <div className="space-y-3">
        {training.days.map((day) => (
          <SavedDay key={day.day_no} trainingId={training.id} day={day} readOnly={readOnly} onSaved={onChange} />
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
          />
        )}
      </div>

      {!readOnly && !showForm && (
        <Button type="button" variant="outline" size="lg" onClick={() => setAdding(true)}>
          + Add day {nextNo}
        </Button>
      )}
    </FormSection>
  )
}
