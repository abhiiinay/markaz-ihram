import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useForm, type FieldPath } from 'react-hook-form'
import { getErrorMessage, getFieldErrors } from '@/lib/api'
import { todayInIndia } from '@/lib/dates'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import FormField from '@/components/FormField'
import FormSection from '@/components/FormSection'
import { ErrorNotice } from '@/components/Notice'
import { updateTraining, type NarrativeField, type Training } from './api'

export type FieldDef = { name: NarrativeField | 'started_on'; label: string; rows?: number; date?: boolean }

type Values = Record<string, string>

const valuesOf = (training: Training, fields: FieldDef[]): Values =>
  Object.fromEntries(fields.map((f) => [f.name, (f.name === 'started_on' ? training.started_on : training[f.name]) ?? '']))

type Props = {
  training: Training
  title: string
  hint?: string
  fields: FieldDef[]
  readOnly: boolean
  onSaved: (training: Training) => void
}

/**
 * A group of the training record's long answers, saved together. Each group keeps its own
 * unsaved typing, so saving one never wipes what is half-written in another.
 */
export default function NarrativeForm({ training, title, hint, fields, readOnly, onSaved }: Props) {
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const form = useForm<Values>({ defaultValues: valuesOf(training, fields) })
  const { isDirty, errors } = form.formState

  const save = useMutation({
    mutationFn: (values: Values) => {
      const update: Parameters<typeof updateTraining>[1] = { started_on: values.started_on ?? training.started_on }
      for (const field of fields) {
        if (field.name !== 'started_on') update[field.name] = values[field.name].trim() === '' ? null : values[field.name]
      }
      return updateTraining(training.id, update)
    },
    onSuccess: (updated) => {
      onSaved(updated)
      form.reset(valuesOf(updated, fields))
      setSaved(true)
    },
    onError: (e) => {
      const fieldErrors = getFieldErrors(e)
      if (!fieldErrors) return setError(getErrorMessage(e))
      for (const [name, messages] of Object.entries(fieldErrors)) {
        if (fields.some((f) => f.name === name)) form.setError(name as FieldPath<Values>, { message: messages[0] })
        else setError(messages[0])
      }
    },
  })

  return (
    <FormSection title={title} hint={hint}>
      {error && <ErrorNotice>{error}</ErrorNotice>}
      <form
        noValidate
        className="space-y-4"
        onSubmit={form.handleSubmit((values) => {
          setError(null)
          setSaved(false)
          save.mutate(values)
        })}
      >
        {fields.map((field) => (
          <FormField key={field.name} label={field.label} htmlFor={field.name} error={errors[field.name]?.message}>
            {field.date ? (
              <Input id={field.name} type="date" max={todayInIndia()} disabled={readOnly} className="max-w-48" {...form.register(field.name)} />
            ) : (
              <Textarea id={field.name} rows={field.rows ?? 3} disabled={readOnly} {...form.register(field.name)} />
            )}
          </FormField>
        ))}
        {!readOnly && (
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={!isDirty || save.isPending}>
              {save.isPending ? 'Saving…' : 'Save'}
            </Button>
            {saved && !isDirty && <span className="text-sm text-green-700">Saved.</span>}
          </div>
        )}
      </form>
    </FormSection>
  )
}
