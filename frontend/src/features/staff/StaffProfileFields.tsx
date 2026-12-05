import { useEffect, useMemo, useState } from 'react'
import { useFieldArray, useWatch, type FieldError, type UseFormReturn } from 'react-hook-form'
import Avatar from '@/components/Avatar'
import FormField from '@/components/FormField'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { commonLanguages, photoMaxBytes, photoTypes, type StaffFormValues } from './schema'

type Form = UseFormReturn<StaffFormValues>

/** The message for a whole-list error such as "Add at least one qualification". */
function listError(error: unknown): string | undefined {
  const e = error as (FieldError & { root?: FieldError }) | undefined
  return e?.message ?? e?.root?.message
}

// --- Photo --------------------------------------------------------------

type PhotoProps = {
  name: string
  currentUrl: string | null
  file: File | null
  removed: boolean
  onFile: (file: File | null) => void
  onRemove: (removed: boolean) => void
}

export function PhotoField({ name, currentUrl, file, removed, onFile, onRemove }: PhotoProps) {
  const [error, setError] = useState<string | null>(null)
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview])

  const shown = preview ?? (removed ? null : currentUrl)

  function choose(picked: File | undefined) {
    if (!picked) return
    if (!photoTypes.includes(picked.type)) return setError('Choose a JPG, PNG or WebP image.')
    if (picked.size > photoMaxBytes) return setError('The photo must be 2 MB or smaller.')
    setError(null)
    onRemove(false)
    onFile(picked)
  }

  return (
    <FormField label="Profile photo" htmlFor="photo" error={error ?? undefined} hint="Optional. JPG, PNG or WebP, up to 2 MB.">
      <div className="flex items-center gap-4">
        <Avatar key={shown ?? 'none'} name={name || '?'} photoUrl={shown} className="size-16" />
        <div className="flex flex-wrap gap-2">
          <Input
            id="photo"
            type="file"
            accept={photoTypes.join(',')}
            className="max-w-64"
            onChange={(e) => choose(e.target.files?.[0])}
          />
          {shown && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setError(null)
                onFile(null)
                onRemove(true)
              }}
            >
              Remove photo
            </Button>
          )}
        </div>
      </div>
    </FormField>
  )
}

// --- Qualifications -----------------------------------------------------

export function QualificationsField({ form, required }: { form: Form; required: boolean }) {
  const { fields, append, remove } = useFieldArray({ control: form.control, name: 'qualifications' })
  const errors = form.formState.errors
  const listMessage = listError(errors.qualifications)

  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium">
        Qualifications {required && <span className="text-red-600">*</span>}
      </legend>
      {fields.map((field, i) => (
        <div key={field.id} className="space-y-3 rounded-lg border p-3">
          <FormField label="Degree or course" htmlFor={`qualifications.${i}.degree`} error={errors.qualifications?.[i]?.degree?.message}>
            <Input id={`qualifications.${i}.degree`} {...form.register(`qualifications.${i}.degree`)} />
          </FormField>
          <FormField label="Institution" htmlFor={`qualifications.${i}.institution`} error={errors.qualifications?.[i]?.institution?.message}>
            <Input id={`qualifications.${i}.institution`} {...form.register(`qualifications.${i}.institution`)} />
          </FormField>
          <FormField label="Year completed" htmlFor={`qualifications.${i}.year`} error={errors.qualifications?.[i]?.year?.message}>
            <Input id={`qualifications.${i}.year`} inputMode="numeric" maxLength={4} className="max-w-32" {...form.register(`qualifications.${i}.year`)} />
          </FormField>
          <Button type="button" variant="outline" size="sm" onClick={() => remove(i)}>
            Remove
          </Button>
        </div>
      ))}
      {listMessage && <p className="text-sm text-red-600">{listMessage}</p>}
      <Button type="button" variant="outline" onClick={() => append({ degree: '', institution: '', year: '' })}>
        Add qualification
      </Button>
    </fieldset>
  )
}

// --- Work history -------------------------------------------------------

export function WorkHistoryField({ form }: { form: Form }) {
  const { fields, append, remove } = useFieldArray({ control: form.control, name: 'work_history' })
  const errors = form.formState.errors

  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium">Work history</legend>
      <p className="text-xs text-muted-foreground">Optional. Leave "To year" empty for a current job.</p>
      {fields.map((field, i) => (
        <div key={field.id} className="space-y-3 rounded-lg border p-3">
          <FormField label="Organisation" htmlFor={`work_history.${i}.organisation`} error={errors.work_history?.[i]?.organisation?.message}>
            <Input id={`work_history.${i}.organisation`} {...form.register(`work_history.${i}.organisation`)} />
          </FormField>
          <FormField label="Role" htmlFor={`work_history.${i}.role`} error={errors.work_history?.[i]?.role?.message}>
            <Input id={`work_history.${i}.role`} {...form.register(`work_history.${i}.role`)} />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="From year" htmlFor={`work_history.${i}.from_year`} error={errors.work_history?.[i]?.from_year?.message}>
              <Input id={`work_history.${i}.from_year`} inputMode="numeric" maxLength={4} {...form.register(`work_history.${i}.from_year`)} />
            </FormField>
            <FormField label="To year" htmlFor={`work_history.${i}.to_year`} error={errors.work_history?.[i]?.to_year?.message}>
              <Input id={`work_history.${i}.to_year`} inputMode="numeric" maxLength={4} {...form.register(`work_history.${i}.to_year`)} />
            </FormField>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => remove(i)}>
            Remove
          </Button>
        </div>
      ))}
      {listError(errors.work_history) && <p className="text-sm text-red-600">{listError(errors.work_history)}</p>}
      <Button type="button" variant="outline" onClick={() => append({ organisation: '', role: '', from_year: '', to_year: '' })}>
        Add job
      </Button>
    </fieldset>
  )
}

// --- Languages ----------------------------------------------------------

export function LanguagesField({ form, required }: { form: Form; required: boolean }) {
  const selected = useWatch({ control: form.control, name: 'languages' })
  const [other, setOther] = useState('')
  const message = listError(form.formState.errors.languages) ?? form.formState.errors.languages?.find?.((e) => e?.message)?.message
  const custom = selected.filter((l) => !commonLanguages.includes(l))

  function set(next: string[]) {
    form.setValue('languages', next, { shouldDirty: true, shouldValidate: form.formState.isSubmitted })
  }

  function toggle(language: string) {
    set(selected.includes(language) ? selected.filter((l) => l !== language) : [...selected, language])
  }

  function addOther() {
    const value = other.trim()
    if (!value) return
    if (!selected.some((l) => l.toLowerCase() === value.toLowerCase())) set([...selected, value])
    setOther('')
  }

  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium">
        Languages spoken {required && <span className="text-red-600">*</span>}
      </legend>
      <div className="flex flex-wrap gap-2">
        {[...commonLanguages, ...custom].map((language) => (
          <label
            key={language}
            className="flex min-h-9 cursor-pointer items-center gap-2 rounded-full border px-3 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/10"
          >
            <input type="checkbox" checked={selected.includes(language)} onChange={() => toggle(language)} />
            {language}
          </label>
        ))}
      </div>
      <div className="flex gap-2">
        <Input
          aria-label="Another language"
          placeholder="Another language"
          value={other}
          maxLength={50}
          className="max-w-64"
          onChange={(e) => setOther(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              addOther()
            }
          }}
        />
        <Button type="button" variant="outline" onClick={addOther}>
          Add
        </Button>
      </div>
      {message && <p className="text-sm text-red-600">{message}</p>}
    </fieldset>
  )
}
