import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Plus, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { FamilyMember, FamilyTree } from './options'
import { newTreeChild, type FamilyMemberForm, type FamilyTreeForm } from './schema'

const line = 'bg-foreground/30'

/**
 * Father and mother joined by a line, one line down to their children, and the
 * children side by side on a bracket, oldest on the left. Shared by the editor
 * and the read-only view, so both draw the same tree.
 */
function TreeLayout({
  father,
  mother,
  childBoxes,
  before,
  after,
}: {
  father: ReactNode
  mother: ReactNode
  childBoxes: { key: string; box: ReactNode }[]
  before?: ReactNode
  after?: ReactNode
}) {
  // On a phone a wide tree scrolls sideways: the first time it is wider than
  // the screen (on opening, or once a saved tree has loaded), show its middle.
  const scroller = useRef<HTMLDivElement>(null)
  const centred = useRef(false)
  useEffect(() => {
    const el = scroller.current
    if (el && !centred.current && el.scrollWidth > el.clientWidth) {
      el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2
      centred.current = true
    }
  }, [childBoxes.length])

  return (
    <div ref={scroller} className="overflow-x-auto pb-2">
      <div className="mx-auto flex w-max min-w-full flex-col items-center py-2">
        <div className="flex items-center">
          {father}
          <div className={cn('h-px w-10 sm:w-16', line)} />
          {mother}
        </div>
        <div className={cn('h-8 w-px', line)} />
        <div className="flex">
          {before && <div className="flex flex-col pt-8">{before}</div>}
          <div className="flex">
            {childBoxes.map(({ key, box }, i) => (
              <div key={key} className="relative flex flex-col items-center px-2 pt-8">
                {i > 0 && <div className={cn('absolute top-0 left-0 h-px w-1/2', line)} />}
                {i < childBoxes.length - 1 && <div className={cn('absolute top-0 right-0 h-px w-1/2', line)} />}
                <div className={cn('absolute top-0 left-1/2 h-8 w-px', line)} />
                {box}
              </div>
            ))}
          </div>
          {after && <div className="flex flex-col pt-8">{after}</div>}
        </div>
      </div>
    </div>
  )
}

function Box({ label, highlight, onRemove, children }: { label: string; highlight?: boolean; onRemove?: () => void; children: ReactNode }) {
  return (
    <div
      className={cn(
        'flex w-32 flex-col gap-1 rounded-lg border bg-background p-2 sm:w-40',
        highlight && 'border-primary bg-primary/5 ring-1 ring-primary',
      )}
    >
      <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
        <span>{label}</span>
        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Remove ${label}`}
            title={`Remove ${label}`}
            className="rounded p-0.5 hover:bg-muted hover:text-foreground"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>
      {children}
    </div>
  )
}

type Msg = { message?: string } | undefined
type MemberErrors = { name?: Msg; age?: Msg } | undefined
export type FamilyTreeErrors =
  | {
      father?: MemberErrors
      mother?: MemberErrors
      children?: { [index: number]: MemberErrors; message?: string; root?: Msg }
      notes?: Msg
      message?: string
    }
  | undefined

function MemberInputs({
  label,
  value,
  onChange,
  errors,
  autoFocus,
}: {
  label: string
  value: FamilyMemberForm
  onChange: (value: FamilyMemberForm) => void
  errors?: MemberErrors
  autoFocus?: boolean
}) {
  const error = errors?.name?.message ?? errors?.age?.message
  return (
    <>
      <Input
        aria-label={`${label} name`}
        placeholder="Name"
        className="h-7"
        autoFocus={autoFocus}
        value={value.name}
        onChange={(e) => onChange({ ...value, name: e.target.value })}
      />
      <Input
        aria-label={`${label} age`}
        placeholder="Age"
        inputMode="numeric"
        className="h-7 w-20"
        value={value.age}
        onChange={(e) => onChange({ ...value, age: e.target.value })}
      />
      {error && <p className="text-xs text-red-600">{error}</p>}
    </>
  )
}

function AddSibling({ label, caption, disabled, onClick }: { label: string; caption: string; disabled: boolean; onClick: () => void }) {
  return (
    <div className="flex w-16 flex-1 flex-col items-center justify-center gap-1 sm:w-20">
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={label}
        title={label}
        className="flex size-9 items-center justify-center rounded-full border-2 border-foreground/70 text-foreground hover:bg-muted disabled:opacity-40"
      >
        <Plus className="size-5" strokeWidth={2.5} />
      </button>
      <span className="text-xs text-muted-foreground">{caption}</span>
    </div>
  )
}

const MAX_CHILDREN = 15

/** Siblings are numbered left to right, skipping the client: 1, 2, null (client), 3. */
function siblingNumbers(children: { is_client: boolean }[]): (number | null)[] {
  return children.map((child, i) =>
    child.is_client ? null : children.slice(0, i + 1).filter((c) => !c.is_client).length,
  )
}

/** The family tree on the enrolment form: type into the boxes, + adds a brother or sister. */
export function FamilyTreeEditor({
  value,
  onChange,
  clientName,
  errors,
}: {
  value: FamilyTreeForm
  onChange: (value: FamilyTreeForm) => void
  clientName: string
  errors?: FamilyTreeErrors
}) {
  const full = value.children.length >= MAX_CHILDREN
  const numbers = siblingNumbers(value.children)
  const [addedKey, setAddedKey] = useState<string | null>(null)

  function addSibling(where: 'start' | 'end') {
    const child = newTreeChild()
    setAddedKey(child.key)
    onChange({ ...value, children: where === 'start' ? [child, ...value.children] : [...value.children, child] })
  }

  const childBoxes = value.children.map((child, i) => {
    if (child.is_client) {
      return {
        key: child.key,
        box: (
          <Box label="Client" highlight>
            <p className="min-h-7 py-1 text-sm font-semibold break-words">{clientName.trim() || 'This client'}</p>
            <p className="text-xs text-muted-foreground">Name from the form above</p>
          </Box>
        ),
      }
    }
    const label = `Sibling ${numbers[i]}`
    return {
      key: child.key,
      box: (
        <Box label={label} onRemove={() => onChange({ ...value, children: value.children.filter((_, j) => j !== i) })}>
          <MemberInputs
            label={label}
            value={child}
            autoFocus={child.key === addedKey}
            errors={errors?.children?.[i]}
            onChange={(member) =>
              onChange({ ...value, children: value.children.map((c, j) => (j === i ? { ...c, ...member } : c)) })
            }
          />
        </Box>
      ),
    }
  })

  return (
    <div className="space-y-3">
      <Label>Family tree</Label>
      <div className="rounded-lg border border-dashed p-2">
        <TreeLayout
          father={
            <Box label="Father">
              <MemberInputs label="Father" value={value.father} errors={errors?.father} onChange={(father) => onChange({ ...value, father })} />
            </Box>
          }
          mother={
            <Box label="Mother">
              <MemberInputs label="Mother" value={value.mother} errors={errors?.mother} onChange={(mother) => onChange({ ...value, mother })} />
            </Box>
          }
          childBoxes={childBoxes}
          before={
            <AddSibling
              label="Add an older sibling"
              caption="Older"
              disabled={full}
              onClick={() => addSibling('start')}
            />
          }
          after={
            <AddSibling
              label="Add a younger sibling"
              caption="Younger"
              disabled={full}
              onClick={() => addSibling('end')}
            />
          }
        />
      </div>
      <p className="text-xs text-muted-foreground">
        Brothers and sisters go oldest on the left. Use + to add one; empty boxes are not saved.
        <span className="sm:hidden"> Swipe sideways to see the whole tree.</span>
      </p>
      {errors?.children?.message && <p className="text-sm text-red-600">{errors.children.message}</p>}
      <div className="space-y-1.5">
        <Label htmlFor="family_tree_notes">Other family members or notes</Label>
        <Textarea
          id="family_tree_notes"
          rows={2}
          value={value.notes}
          onChange={(e) => onChange({ ...value, notes: e.target.value })}
        />
        {errors?.notes?.message && <p className="text-sm text-red-600">{errors.notes.message}</p>}
      </div>
    </div>
  )
}

function MemberText({ member }: { member: FamilyMember | null }) {
  if (!member) return <p className="text-sm text-muted-foreground">—</p>
  return (
    <>
      <p className="text-sm font-medium break-words">{member.name ?? '—'}</p>
      {member.age !== null && <p className="text-xs text-muted-foreground">{member.age} years</p>}
    </>
  )
}

/** The family tree on the client's file, drawn the same way, read only. */
export function FamilyTreeView({ tree, clientName }: { tree: FamilyTree | null; clientName: string }) {
  if (!tree) {
    return (
      <div>
        <p className="text-xs text-muted-foreground">Family tree</p>
        <p className="text-sm">—</p>
      </div>
    )
  }

  const numbers = siblingNumbers(tree.children)
  const childBoxes = tree.children.map((child, i) => {
    if (child.is_client) {
      return {
        key: `c${i}`,
        box: (
          <Box label="Client" highlight>
            <p className="text-sm font-semibold break-words">{clientName}</p>
          </Box>
        ),
      }
    }
    return {
      key: `c${i}`,
      box: (
        <Box label={`Sibling ${numbers[i]}`}>
          <MemberText member={child} />
        </Box>
      ),
    }
  })

  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">Family tree</p>
      <TreeLayout
        father={
          <Box label="Father">
            <MemberText member={tree.father} />
          </Box>
        }
        mother={
          <Box label="Mother">
            <MemberText member={tree.mother} />
          </Box>
        }
        childBoxes={childBoxes}
      />
      {tree.notes && <p className="text-sm whitespace-pre-wrap">{tree.notes}</p>}
    </div>
  )
}
