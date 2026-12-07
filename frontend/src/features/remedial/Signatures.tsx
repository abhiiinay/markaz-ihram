import { useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { getErrorMessage } from '@/lib/api'
import { formatDateTime } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import FormField from '@/components/FormField'
import FormSection from '@/components/FormSection'
import { ErrorNotice } from '@/components/Notice'
import { deleteSignature, saveSignature, type Training } from './api'
import SignaturePad, { type SignaturePadHandle } from './SignaturePad'
import { signatureSlots, type SignatureSlot } from './options'

type PanelProps = {
  training: Training
  slot: SignatureSlot
  label: string
  onSaved: (training: Training) => void
  onCancel: () => void
}

/** Name and drawing for one signature line. */
function SignPanel({ training, slot, label, onSaved, onCancel }: PanelProps) {
  const pad = useRef<SignaturePadHandle>(null)
  const suggested =
    training.signatures[slot]?.signer_name ??
    (slot === 'remediator' ? (training.teacher?.name ?? '') : slot === 'parent' ? training.student.guardian_name : '')
  const [name, setName] = useState(suggested)
  const [error, setError] = useState<string | null>(null)

  const save = useMutation({
    mutationFn: async () => {
      const image = await pad.current?.toBlob()
      if (!image) throw new Error('Draw the signature in the box first.')
      return saveSignature(training.id, slot, name.trim(), image)
    },
    onSuccess: onSaved,
    onError: (e) => setError(getErrorMessage(e)),
  })

  return (
    <div className="space-y-3 rounded-lg border bg-background p-3">
      {error && <ErrorNotice>{error}</ErrorNotice>}
      <FormField label={`Name of the ${label.toLowerCase()}`} htmlFor={`signer-${slot}`}>
        <Input id={`signer-${slot}`} value={name} onChange={(e) => setName(e.target.value)} />
      </FormField>
      <SignaturePad ref={pad} label={`${label} signature`} />
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          disabled={save.isPending}
          onClick={() => {
            setError(null)
            if (name.trim() === '') return setError('Enter the name of the person signing.')
            save.mutate()
          }}
        >
          {save.isPending ? 'Saving…' : 'Save signature'}
        </Button>
        <Button type="button" variant="outline" onClick={() => pad.current?.clear()}>
          Clear
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  )
}

type Props = { training: Training; isAdmin: boolean; onChange: (training: Training) => void }

/**
 * The signature lines of the paper form, signed on screen. The therapist and the parent
 * sign on the teacher's device; the three supervising authorities sign through the admin.
 */
export default function Signatures({ training, isAdmin, onChange }: Props) {
  const [signing, setSigning] = useState<SignatureSlot | null>(null)
  const [error, setError] = useState<string | null>(null)

  const remove = useMutation({
    mutationFn: (slot: SignatureSlot) => deleteSignature(training.id, slot),
    onSuccess: onChange,
    onError: (e) => setError(getErrorMessage(e)),
  })

  return (
    <FormSection title="Signatures">
      {error && <ErrorNotice>{error}</ErrorNotice>}
      <div className="grid gap-3 sm:grid-cols-2">
        {signatureSlots.map(({ slot, label, adminOnly }) => {
          const signature = training.signatures[slot]
          const canSign = !adminOnly || isAdmin

          return (
            <div key={slot} className="space-y-2 rounded-lg border p-3 sm:col-span-1">
              <p className="text-sm font-medium">{label}</p>

              {signing === slot ? (
                <SignPanel
                  training={training}
                  slot={slot}
                  label={label}
                  onCancel={() => setSigning(null)}
                  onSaved={(updated) => {
                    setSigning(null)
                    onChange(updated)
                  }}
                />
              ) : signature ? (
                <div className="space-y-1">
                  <img src={signature.image_url} alt={`${label} signature`} className="h-20 rounded border bg-white object-contain p-1" />
                  <p className="text-xs text-muted-foreground">
                    {signature.signer_name} · {formatDateTime(signature.signed_at)}
                  </p>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Not signed yet.</p>
              )}

              {signing !== slot && (
                <div className="flex flex-wrap gap-2">
                  {canSign ? (
                    <>
                      <Button type="button" variant="outline" size="sm" aria-label={`${signature ? 'Sign again as' : 'Sign as'} ${label}`} onClick={() => setSigning(slot)}>
                        {signature ? 'Sign again' : 'Sign'}
                      </Button>
                      {signature && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          aria-label={`Remove ${label} signature`}
                          disabled={remove.isPending}
                          onClick={() => {
                            setError(null)
                            remove.mutate(slot)
                          }}
                        >
                          Remove
                        </Button>
                      )}
                    </>
                  ) : (
                    <p className="text-xs text-muted-foreground">Signed through the admin.</p>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </FormSection>
  )
}
