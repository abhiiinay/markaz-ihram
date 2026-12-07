import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { Plus, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  everMarried,
  maritalStatusLabels,
  type FamilyMember,
  type FamilyTree,
  type Gender,
  type MaritalStatus,
  type TreeGender,
  type TreePerson,
} from './options'
import {
  newTreeChild,
  newTreePerson,
  type FamilyMemberForm,
  type FamilyTreeForm,
  type TreePersonForm,
} from './schema'

/* ------------------------------------------------------------------------ */
/* Layout: boxes in rows, with the connecting lines measured from the boxes */
/* ------------------------------------------------------------------------ */

type Slot = { id: string; node: ReactNode }
type Segment = [number, number, number, number]
type Drawing = { segments: Segment[]; label: { x: number; y: number; text: string } | null; width: number; height: number }

const emptyDrawing: Drawing = { segments: [], label: null, width: 0, height: 0 }

/** How the marriage line is drawn: separated has one slash, divorced two. */
const marriageSlashes: Partial<Record<MaritalStatus, number>> = { separated: 1, divorced: 2 }

/**
 * Father and mother joined by a line; a line down to their children (the client and
 * their brothers and sisters, oldest on the left); for a client who is or was married,
 * the spouse beside the client and their own children below. Lines are drawn from the
 * boxes' measured positions, so they stay joined however many boxes there are.
 */
function GenogramLayout({
  father,
  mother,
  siblings,
  clientId,
  spouse,
  ownChildren,
  maritalStatus,
  addOlder,
  addYounger,
  addChild,
}: {
  father: ReactNode
  mother: ReactNode
  siblings: Slot[]
  clientId: string
  spouse: ReactNode | null
  ownChildren: Slot[]
  maritalStatus: MaritalStatus | null
  addOlder?: ReactNode
  addYounger?: ReactNode
  addChild?: ReactNode
}) {
  const scroller = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const nodes = useRef(new Map<string, HTMLElement>())
  const [drawing, setDrawing] = useState<Drawing>(emptyDrawing)

  // Remembers each box's element by id, for measuring.
  const box = (id: string) => (el: HTMLElement | null) => {
    if (el) nodes.current.set(id, el)
    else nodes.current.delete(id)
  }

  const siblingIds = siblings.map((s) => s.id).join(',')
  const childIds = ownChildren.map((c) => c.id).join(',')
  const hasSpouse = spouse !== null

  const measure = useCallback(() => {
    const container = content.current
    if (!container) return
    const base = container.getBoundingClientRect()
    const scaleX = container.offsetWidth > 0 ? base.width / container.offsetWidth : 1
    const scaleY = container.offsetHeight > 0 ? base.height / container.offsetHeight : 1
    const rect = (id: string) => {
      const el = nodes.current.get(id)
      if (!el) return null
      const b = el.getBoundingClientRect()
      return {
        left: (b.left - base.left) / scaleX,
        right: (b.right - base.left) / scaleX,
        top: (b.top - base.top) / scaleY,
        cx: ((b.left + b.right) / 2 - base.left) / scaleX,
        cy: ((b.top + b.bottom) / 2 - base.top) / scaleY,
      }
    }
    type R = NonNullable<ReturnType<typeof rect>>
    const segments: Segment[] = []

    // A drop from (x, fromY) to a bracket just above the boxes, then a stub down to each.
    const hang = (x: number, fromY: number, boxes: R[]) => {
      if (boxes.length === 0) return
      const y = Math.min(...boxes.map((b) => b.top)) - 20
      segments.push([x, fromY, x, y])
      const xs = boxes.map((b) => b.cx)
      const left = Math.min(x, ...xs)
      const right = Math.max(x, ...xs)
      if (right > left) segments.push([left, y, right, y])
      for (const b of boxes) segments.push([b.cx, y, b.cx, b.top])
    }

    const f = rect('father')
    const m = rect('mother')
    const kids = siblingIds.split(',').map(rect).filter((r): r is R => r !== null)
    if (f && m) {
      segments.push([f.right, f.cy, m.left, m.cy])
      hang((f.right + m.left) / 2, f.cy, kids)
    }

    let label: Drawing['label'] = null
    const client = rect(clientId)
    const partner = hasSpouse ? rect('spouse') : null
    if (client && partner) {
      const cy = (client.cy + partner.cy) / 2
      segments.push([client.right, cy, partner.left, cy])
      const mid = (client.right + partner.left) / 2
      const slashes = maritalStatus ? (marriageSlashes[maritalStatus] ?? 0) : 0
      for (let i = 0; i < slashes; i++) {
        const offset = (i - (slashes - 1) / 2) * 7
        segments.push([mid + offset - 4, cy + 7, mid + offset + 4, cy - 7])
      }
      if (maritalStatus && maritalStatus !== 'married') {
        label = { x: mid, y: cy - 12, text: maritalStatusLabels[maritalStatus] }
      }
      const own = childIds ? childIds.split(',').map(rect).filter((r): r is R => r !== null) : []
      hang(mid, cy, own)
    }

    const next: Drawing = {
      segments: segments.map((s) => s.map((n) => Math.round(n * 2) / 2) as Segment),
      label,
      width: container.scrollWidth,
      height: container.scrollHeight,
    }
    setDrawing((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next))
  }, [siblingIds, childIds, clientId, hasSpouse, maritalStatus])

  // Re-measure after every render (cheap: a few boxes) and whenever the tree resizes.
  useLayoutEffect(() => {
    measure()
  })
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined' || !content.current) return
    const observer = new ResizeObserver(() => measure())
    observer.observe(content.current)
    return () => observer.disconnect()
  }, [measure])

  useEffect(() => {
    const onPrint = () => {
      flushSync(() => {
        measure()
      })
    }
    window.addEventListener('beforeprint', onPrint)
    window.addEventListener('afterprint', onPrint)
    const media = typeof window.matchMedia === 'function' ? window.matchMedia('print') : null
    media?.addEventListener?.('change', onPrint)
    return () => {
      window.removeEventListener('beforeprint', onPrint)
      window.removeEventListener('afterprint', onPrint)
      media?.removeEventListener?.('change', onPrint)
    }
  }, [measure])

  // On a phone a wide tree scrolls sideways: the first time it is wider than the
  // screen (on opening, or once a saved tree has loaded), show its middle.
  const centred = useRef(false)
  useEffect(() => {
    const el = scroller.current
    if (el && !centred.current && el.scrollWidth > el.clientWidth) {
      el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2
      centred.current = true
    }
  }, [siblings.length, ownChildren.length, hasSpouse])

  return (
    <div ref={scroller} className="overflow-x-auto pb-2">
      <div ref={content} className="relative mx-auto flex w-max min-w-full flex-col items-center gap-10 px-4 py-3">
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 text-foreground/45"
          width={drawing.width}
          height={drawing.height}
        >
          {drawing.segments.map(([x1, y1, x2, y2], i) => (
            <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" strokeWidth={1.25} />
          ))}
          {drawing.label && (
            <text x={drawing.label.x} y={drawing.label.y} textAnchor="middle" className="fill-muted-foreground text-[10px]">
              {drawing.label.text}
            </text>
          )}
        </svg>

        <div className="flex items-center gap-12">
          <div ref={box('father')} className="relative">
            {father}
          </div>
          <div ref={box('mother')} className="relative">
            {mother}
          </div>
        </div>

        <div className="flex items-start gap-3">
          {addOlder && <div className="relative mt-10">{addOlder}</div>}
          {siblings.map((slot) =>
            slot.id === clientId ? (
              <div key={slot.id} className="flex flex-col items-center gap-10">
                <div className="flex items-center gap-12">
                  <div ref={box(slot.id)} className="relative">
                    {slot.node}
                  </div>
                  {spouse && (
                    <div ref={box('spouse')} className="relative">
                      {spouse}
                    </div>
                  )}
                </div>
                {spouse && (ownChildren.length > 0 || addChild) && (
                  <div className="flex items-start gap-3">
                    {ownChildren.map((child) => (
                      <div key={child.id} ref={box(child.id)} className="relative">
                        {child.node}
                      </div>
                    ))}
                    {addChild && <div className="relative mt-10">{addChild}</div>}
                  </div>
                )}
              </div>
            ) : (
              <div key={slot.id} ref={box(slot.id)} className="relative">
                {slot.node}
              </div>
            ),
          )}
          {addYounger && <div className="relative mt-10">{addYounger}</div>}
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------------ */
/* Boxes                                                                    */
/* ------------------------------------------------------------------------ */

type Shape = TreeGender | 'unknown'

function shapeFor(gender: Gender | TreeGender | '' | null | undefined): Shape {
  return gender === 'male' || gender === 'female' ? gender : 'unknown'
}

/** The genogram symbol: a square for a male, a circle for a female, a diamond when not given; X when died. */
function Symbol({ shape, deceased }: { shape: Shape; deceased?: boolean }) {
  return (
    <svg viewBox="0 0 16 16" className="size-3.5 shrink-0" aria-hidden="true">
      {shape === 'male' && <rect x="2" y="2" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.6" />}
      {shape === 'female' && <circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" strokeWidth="1.6" />}
      {shape === 'unknown' && <path d="M8 1.5 14.5 8 8 14.5 1.5 8Z" fill="none" stroke="currentColor" strokeWidth="1.4" />}
      {deceased && <path d="M3 3 13 13 M13 3 3 13" stroke="currentColor" strokeWidth="1.6" />}
    </svg>
  )
}

const shapeClass: Record<Shape, string> = {
  male: 'rounded-none',
  female: 'rounded-[1.6rem]',
  unknown: 'rounded-lg',
}

function Box({
  label,
  shape,
  deceased,
  isClient,
  onRemove,
  children,
}: {
  label: string
  shape: Shape
  deceased?: boolean
  isClient?: boolean
  onRemove?: () => void
  children: ReactNode
}) {
  return (
    <div
      data-shape={shape}
      className={cn(
        'flex w-36 flex-col gap-1 border bg-background px-2.5 py-2',
        shapeClass[shape],
        isClient && 'border-2 border-foreground ring-1 ring-foreground ring-offset-2',
        deceased && 'bg-muted',
      )}
    >
      <div className="flex items-center justify-between gap-1 text-xs font-medium text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <Symbol shape={shape} deceased={deceased} />
          {label}
          {deceased && <span className="font-normal">· died</span>}
        </span>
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

function AddButton({ label, caption, disabled, onClick }: { label: string; caption: string; disabled: boolean; onClick: () => void }) {
  return (
    <div className="flex w-16 flex-col items-center gap-1">
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={label}
        title={label}
        className="flex size-9 items-center justify-center rounded-full border-2 border-foreground/70 bg-background text-foreground hover:bg-muted disabled:opacity-40"
      >
        <Plus className="size-5" strokeWidth={2.5} />
      </button>
      <span className="text-xs text-muted-foreground">{caption}</span>
    </div>
  )
}

/* ------------------------------------------------------------------------ */
/* Editor                                                                   */
/* ------------------------------------------------------------------------ */

type Msg = { message?: string } | undefined
type MemberErrors = { name?: Msg; age?: Msg } | undefined
export type FamilyTreeErrors =
  | {
      father?: MemberErrors
      mother?: MemberErrors
      children?: { [index: number]: MemberErrors; message?: string }
      spouse?: MemberErrors
      own_children?: { [index: number]: MemberErrors; message?: string }
      notes?: Msg
    }
  | undefined

/** Gender as the genogram draws it: tap the square for male or the circle for female (tap again to clear). */
function GenderToggle({ label, value, onChange }: { label: string; value: TreeGender | ''; onChange: (value: TreeGender | '') => void }) {
  const options: { value: TreeGender; name: string }[] = [
    { value: 'male', name: 'Male' },
    { value: 'female', name: 'Female' },
  ]
  return (
    <div role="radiogroup" aria-label={`${label} gender`} className="flex gap-1">
      {options.map((option) => {
        const checked = value === option.value
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={option.name}
            title={option.name}
            onClick={() => onChange(checked ? '' : option.value)}
            className={cn(
              'flex h-7 w-8 items-center justify-center rounded-md border text-muted-foreground hover:bg-muted',
              checked && 'border-foreground bg-foreground text-background hover:bg-foreground',
            )}
          >
            <Symbol shape={option.value} />
          </button>
        )
      })}
    </div>
  )
}

/** Name, age, and (for siblings, spouse and children) gender, plus "died". */
function PersonInputs<T extends FamilyMemberForm & { gender?: TreeGender | '' }>({
  label,
  value,
  onChange,
  errors,
  withGender,
  deceasedLocked,
  autoFocus,
}: {
  label: string
  value: T
  onChange: (value: T) => void
  errors?: MemberErrors
  withGender?: boolean
  deceasedLocked?: boolean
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
      <div className="flex gap-1">
        <Input
          aria-label={`${label} age`}
          placeholder="Age"
          inputMode="numeric"
          className="h-7 w-12 px-2"
          value={value.age}
          onChange={(e) => onChange({ ...value, age: e.target.value })}
        />
        {withGender && (
          <GenderToggle label={label} value={value.gender ?? ''} onChange={(gender) => onChange({ ...value, gender })} />
        )}
      </div>
      <label className="flex items-center gap-1.5 text-xs text-muted-foreground" title={deceasedLocked ? 'A widowed client\'s spouse has died' : undefined}>
        <input
          type="checkbox"
          aria-label={`${label} has died`}
          className="size-3.5"
          checked={deceasedLocked || value.deceased}
          disabled={deceasedLocked}
          onChange={(e) => onChange({ ...value, deceased: e.target.checked })}
        />
        Died
      </label>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </>
  )
}

const MAX_BOXES = 15

/** Numbers boxes left to right, skipping the client: 1, 2, null (client), 3. */
function numberSiblings(children: { is_client: boolean }[]): (number | null)[] {
  return children.map((child, i) => (child.is_client ? null : children.slice(0, i + 1).filter((c) => !c.is_client).length))
}

/**
 * The family tree on the enrolment form. + adds brothers and sisters (older on the
 * left, younger on the right); for a client who is or was married, a spouse box and
 * the client's own children appear too.
 */
export function FamilyTreeEditor({
  value,
  onChange,
  clientName,
  clientGender,
  maritalStatus,
  errors,
}: {
  value: FamilyTreeForm
  onChange: (value: FamilyTreeForm) => void
  clientName: string
  clientGender: Gender | ''
  maritalStatus: MaritalStatus | ''
  errors?: FamilyTreeErrors
}) {
  const [addedKey, setAddedKey] = useState<string | null>(null)
  const married = maritalStatus !== '' && everMarried.includes(maritalStatus)
  const widowed = maritalStatus === 'widowed'
  const numbers = numberSiblings(value.children)

  function addSibling(where: 'start' | 'end') {
    const child = newTreeChild()
    setAddedKey(child.key)
    onChange({ ...value, children: where === 'start' ? [child, ...value.children] : [...value.children, child] })
  }

  function addOwnChild() {
    const child = newTreePerson()
    setAddedKey(child.key)
    onChange({ ...value, own_children: [...value.own_children, child] })
  }

  const siblings: Slot[] = value.children.map((child, i) => {
    if (child.is_client) {
      return {
        id: child.key,
        node: (
          <Box label="Client" shape={shapeFor(clientGender)} isClient>
            <p className="min-h-7 py-1 text-sm font-semibold break-words">{clientName.trim() || 'This client'}</p>
            <p className="text-xs text-muted-foreground">Name and gender from the form</p>
          </Box>
        ),
      }
    }
    const label = `Sibling ${numbers[i]}`
    return {
      id: child.key,
      node: (
        <Box
          label={label}
          shape={shapeFor(child.gender)}
          deceased={child.deceased}
          onRemove={() => onChange({ ...value, children: value.children.filter((_, j) => j !== i) })}
        >
          <PersonInputs
            label={label}
            value={child}
            withGender
            autoFocus={child.key === addedKey}
            errors={errors?.children?.[i]}
            onChange={(next) => onChange({ ...value, children: value.children.map((c, j) => (j === i ? next : c)) })}
          />
        </Box>
      ),
    }
  })

  const ownChildren: Slot[] = married
    ? value.own_children.map((child, i) => {
        const label = `Child ${i + 1}`
        return {
          id: child.key,
          node: (
            <Box
              label={label}
              shape={shapeFor(child.gender)}
              deceased={child.deceased}
              onRemove={() => onChange({ ...value, own_children: value.own_children.filter((_, j) => j !== i) })}
            >
              <PersonInputs<TreePersonForm>
                label={label}
                value={child}
                withGender
                autoFocus={child.key === addedKey}
                errors={errors?.own_children?.[i]}
                onChange={(next) => onChange({ ...value, own_children: value.own_children.map((c, j) => (j === i ? next : c)) })}
              />
            </Box>
          ),
        }
      })
    : []

  const spouse = married ? (
    <Box label="Spouse" shape={shapeFor(value.spouse.gender)} deceased={widowed || value.spouse.deceased}>
      <PersonInputs<TreePersonForm>
        label="Spouse"
        value={value.spouse}
        withGender
        deceasedLocked={widowed}
        errors={errors?.spouse}
        onChange={(next) => onChange({ ...value, spouse: next })}
      />
    </Box>
  ) : null

  const full = value.children.length >= MAX_BOXES

  return (
    <div className="space-y-3">
      <Label>Family tree</Label>
      <div className="rounded-lg border border-dashed p-2">
        <GenogramLayout
          father={
            <Box label="Father" shape="male" deceased={value.father.deceased}>
              <PersonInputs label="Father" value={value.father} errors={errors?.father} onChange={(father) => onChange({ ...value, father })} />
            </Box>
          }
          mother={
            <Box label="Mother" shape="female" deceased={value.mother.deceased}>
              <PersonInputs label="Mother" value={value.mother} errors={errors?.mother} onChange={(mother) => onChange({ ...value, mother })} />
            </Box>
          }
          siblings={siblings}
          clientId={value.children.find((c) => c.is_client)?.key ?? ''}
          spouse={spouse}
          ownChildren={ownChildren}
          maritalStatus={married ? (maritalStatus as MaritalStatus) : null}
          addOlder={<AddButton label="Add an older sibling" caption="Older" disabled={full} onClick={() => addSibling('start')} />}
          addYounger={<AddButton label="Add a younger sibling" caption="Younger" disabled={full} onClick={() => addSibling('end')} />}
          addChild={
            married ? (
              <AddButton label="Add a child of the client" caption="Child" disabled={value.own_children.length >= MAX_BOXES} onClick={addOwnChild} />
            ) : undefined
          }
        />
      </div>
      <p className="text-xs text-muted-foreground">
        Squares are male, circles female (tap □ or ○ in a box to set it); a crossed symbol means the person has died. Brothers and sisters go oldest on
        the left. {married ? 'The spouse and the client\'s own children show because of the marital status. ' : ''}
        Empty boxes are not saved.<span className="sm:hidden"> Swipe sideways to see the whole tree.</span>
      </p>
      {errors?.children?.message && <p className="text-sm text-red-600">{errors.children.message}</p>}
      <div className="space-y-1.5">
        <Label htmlFor="family_tree_notes">Other family members or notes</Label>
        <Textarea
          id="family_tree_notes"
          rows={2}
          placeholder="For example grandparents at home, a second marriage, step-children"
          value={value.notes}
          onChange={(e) => onChange({ ...value, notes: e.target.value })}
        />
        {errors?.notes?.message && <p className="text-sm text-red-600">{errors.notes.message}</p>}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------------ */
/* Read-only view                                                           */
/* ------------------------------------------------------------------------ */

function PersonText({ person }: { person: FamilyMember | null }) {
  if (!person) return <p className="text-sm text-muted-foreground">—</p>
  return (
    <>
      <p className="text-sm font-medium break-words">{person.name ?? '—'}</p>
      {person.age !== null && <p className="text-xs text-muted-foreground">{person.age} years</p>}
    </>
  )
}

/** The family tree on the client's file, drawn the same way, read only. */
export function FamilyTreeView({
  tree,
  clientName,
  clientGender,
  maritalStatus,
}: {
  tree: FamilyTree | null
  clientName: string
  clientGender: Gender
  maritalStatus: MaritalStatus | null
}) {
  if (!tree) {
    return (
      <div>
        <p className="text-xs text-muted-foreground">Family tree</p>
        <p className="text-sm">—</p>
      </div>
    )
  }

  const numbers = numberSiblings(tree.children)
  const clientIndex = tree.children.findIndex((c) => c.is_client)
  const siblings: Slot[] = tree.children.map((child, i) => ({
    id: `sibling-${i}`,
    node: child.is_client ? (
      <Box label="Client" shape={shapeFor(clientGender)} isClient>
        <p className="text-sm font-semibold break-words">{clientName}</p>
      </Box>
    ) : (
      <Box label={`Sibling ${numbers[i]}`} shape={shapeFor(child.gender)} deceased={child.deceased}>
        <PersonText person={child} />
      </Box>
    ),
  }))
  const ownChildren: Slot[] = tree.own_children.map((child: TreePerson, i) => ({
    id: `own-${i}`,
    node: (
      <Box label={`Child ${i + 1}`} shape={shapeFor(child.gender)} deceased={child.deceased}>
        <PersonText person={child} />
      </Box>
    ),
  }))

  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">Family tree</p>
      <GenogramLayout
        father={
          <Box label="Father" shape="male" deceased={tree.father?.deceased}>
            <PersonText person={tree.father} />
          </Box>
        }
        mother={
          <Box label="Mother" shape="female" deceased={tree.mother?.deceased}>
            <PersonText person={tree.mother} />
          </Box>
        }
        siblings={siblings}
        clientId={`sibling-${clientIndex}`}
        spouse={
          tree.spouse || tree.own_children.length > 0 ? (
            <Box label="Spouse" shape={shapeFor(tree.spouse?.gender)} deceased={tree.spouse?.deceased}>
              <PersonText person={tree.spouse} />
            </Box>
          ) : null
        }
        ownChildren={ownChildren}
        maritalStatus={maritalStatus}
      />
      {tree.notes && <p className="text-sm whitespace-pre-wrap">{tree.notes}</p>}
    </div>
  )
}
