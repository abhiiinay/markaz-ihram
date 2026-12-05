import { z } from 'zod'
import { todayInIndia } from '@/lib/dates'
import type { ClientInput, Client } from './api'
import {
  caseHistorySections,
  everMarried,
  type CaseHistoryField,
  type ConsentBy,
  type FamilyMember,
  type FamilyTree,
  type Gender,
  type MaritalStatus,
  type TreeGender,
  type TreePerson,
} from './options'

const caseHistoryNames = caseHistorySections.flatMap((section) => section.fields.map((field) => field.name))

/** A person in the family tree, as the inputs hold them. */
export type FamilyMemberForm = { name: string; age: string; deceased: boolean }

/** A sibling, spouse or child box; key only tells React the boxes apart. */
export type TreePersonForm = FamilyMemberForm & { key: string; gender: TreeGender | '' }

/** The family tree as the form holds it. */
export type FamilyTreeForm = {
  father: FamilyMemberForm
  mother: FamilyMemberForm
  children: (TreePersonForm & { is_client: boolean })[]
  spouse: TreePersonForm
  own_children: TreePersonForm[]
  notes: string
}

let nextKey = 0
/** An empty box for a sibling, spouse or child. */
export function newTreePerson(): TreePersonForm {
  nextKey += 1
  return { key: `person-${nextKey}`, name: '', age: '', gender: '', deceased: false }
}

/** A box in the brothers-and-sisters row: the client's own, or an empty sibling. */
export function newTreeChild(isClient = false): FamilyTreeForm['children'][number] {
  return { ...newTreePerson(), is_client: isClient }
}

/** Every field of the form, as text the inputs hold. Numbers are converted on save. */
export type ClientFormValues = Record<CaseHistoryField, string> & {
  psychologist_id: string
  enrolled_on: string
  name: string
  gender: Gender | ''
  age: string
  informant_name: string
  address: string
  phone: string
  marital_status: MaritalStatus | ''
  religion: string
  education: string
  occupation: string
  family_income: string
  family_size: string
  adults: string
  children: string
  family_tree: FamilyTreeForm
  referred_to: string
  consent: boolean
  consent_by: ConsentBy | ''
  consent_name: string
}

const optionalNumber = (maxDigits: number) =>
  z.string().trim().regex(new RegExp(`^\\d{0,${maxDigits}}$`), 'Numbers only')

const longText = z.string().max(20000, 'Keep this under 20,000 characters')

const familyMember = z.object({
  name: z.string().max(150, 'Use at most 150 characters'),
  age: z
    .string()
    .trim()
    .regex(/^\d{0,3}$/, 'Age in years')
    .refine((value) => value === '' || Number(value) <= 120, 'Age up to 120'),
  deceased: z.boolean(),
})

const treePerson = familyMember.extend({ key: z.string(), gender: z.string() })

const familyTree = z.object({
  father: familyMember,
  mother: familyMember,
  children: z.array(treePerson.extend({ is_client: z.boolean() })).max(15, 'Up to 15 brothers and sisters'),
  spouse: treePerson,
  own_children: z.array(treePerson).max(15, 'Up to 15 children'),
  notes: z.string().max(5000, 'Keep the notes under 5,000 characters'),
})

/**
 * The same rules as the server. The admin must choose a psychologist;
 * consent is asked for only when enrolling.
 */
export function makeClientSchema({ isAdmin, isNew }: { isAdmin: boolean; isNew: boolean }) {
  const schema = z
    .object({
      psychologist_id: isAdmin ? z.string().min(1, 'Choose a psychologist') : z.string(),
      enrolled_on: z
        .string()
        .min(1, 'Enter the date')
        .refine((value) => value <= todayInIndia(), 'The date cannot be in the future'),
      name: z.string().trim().min(1, 'Enter the name').max(150, 'Use at most 150 characters'),
      gender: z.enum(['male', 'female', 'other'], { error: 'Choose a gender' }),
      age: z
        .string()
        .trim()
        .regex(/^\d{1,3}$/, 'Enter the age in years')
        .refine((value) => Number(value) >= 1 && Number(value) <= 120, 'Enter an age between 1 and 120'),
      informant_name: z.string().trim().max(150, 'Use at most 150 characters'),
      address: z.string().trim().max(500, 'Use at most 500 characters'),
      phone: z.string().trim().regex(/^\d{10}$/, 'Enter a 10-digit number'),
      marital_status: z.string(),
      religion: z.string().trim().max(50, 'Use at most 50 characters'),
      education: z.string().trim().max(150, 'Use at most 150 characters'),
      occupation: z.string().trim().max(150, 'Use at most 150 characters'),
      family_income: optionalNumber(8),
      family_size: optionalNumber(2),
      adults: optionalNumber(2),
      children: optionalNumber(2),
      family_tree: familyTree,
      ...Object.fromEntries(caseHistoryNames.map((name) => [name, longText])),
      client_report: longText.trim().min(1, 'Enter the client\'s report'),
      referred_to: z.string().trim().max(255, 'Use at most 255 characters'),
      consent: isNew ? z.boolean().refine((value) => value, 'Tick to record that consent was given') : z.boolean(),
      consent_by: isNew ? z.enum(['self', 'guardian'], { error: 'Choose who gave consent' }) : z.string(),
      consent_name: isNew
        ? z.string().trim().min(1, 'Enter the name of the person who gave consent').max(150)
        : z.string(),
    })
    .superRefine((values, ctx) => {
      const { family_size, adults, children } = values
      if (family_size && adults && children && Number(family_size) !== Number(adults) + Number(children)) {
        ctx.addIssue({ code: 'custom', path: ['family_size'], message: 'Family size should be adults plus children' })
      }
      if (isNew && Number(values.age) < 18 && values.consent_by === 'self') {
        ctx.addIssue({ code: 'custom', path: ['consent_by'], message: 'A client under 18 needs a guardian\'s consent' })
      }
    })

  return schema as unknown as z.ZodType<ClientFormValues, ClientFormValues>
}

export function emptyFamilyTree(): FamilyTreeForm {
  return {
    father: { name: '', age: '', deceased: false },
    mother: { name: '', age: '', deceased: false },
    children: [newTreeChild(true)],
    spouse: newTreePerson(),
    own_children: [],
    notes: '',
  }
}

function familyTreeToForm(tree: FamilyTree | null): FamilyTreeForm {
  if (!tree) return emptyFamilyTree()
  const member = (m: FamilyMember | null | undefined): FamilyMemberForm => ({
    name: m?.name ?? '',
    age: m?.age === null || m?.age === undefined ? '' : String(m.age),
    deceased: m?.deceased ?? false,
  })
  const person = (p: TreePerson | null | undefined): TreePersonForm => ({
    ...newTreePerson(),
    ...member(p),
    gender: p?.gender ?? '',
  })
  const children = (tree.children ?? []).map((child) => ({ ...person(child), is_client: child.is_client }))
  return {
    father: member(tree.father),
    mother: member(tree.mother),
    children: children.some((child) => child.is_client) ? children : [newTreeChild(true), ...children],
    spouse: person(tree.spouse),
    own_children: (tree.own_children ?? []).map(person),
    notes: tree.notes ?? '',
  }
}

export function emptyClientForm(): ClientFormValues {
  return {
    psychologist_id: '',
    enrolled_on: todayInIndia(),
    name: '',
    gender: '',
    age: '',
    informant_name: '',
    address: '',
    phone: '',
    marital_status: '',
    religion: '',
    education: '',
    occupation: '',
    family_income: '',
    family_size: '',
    adults: '',
    children: '',
    family_tree: emptyFamilyTree(),
    ...(Object.fromEntries(caseHistoryNames.map((name) => [name, ''])) as Record<CaseHistoryField, string>),
    referred_to: '',
    consent: false,
    consent_by: '',
    consent_name: '',
  }
}

export function clientToForm(client: Client): ClientFormValues {
  const text = (value: string | number | null) => (value === null ? '' : String(value))
  return {
    ...emptyClientForm(),
    psychologist_id: String(client.psychologist.id),
    enrolled_on: client.enrolled_on,
    name: client.name,
    gender: client.gender,
    age: String(client.age),
    informant_name: text(client.informant_name),
    address: text(client.address),
    phone: client.phone,
    marital_status: client.marital_status ?? '',
    religion: text(client.religion),
    education: text(client.education),
    occupation: text(client.occupation),
    family_income: text(client.family_income),
    family_size: text(client.family_size),
    adults: text(client.adults),
    children: text(client.children),
    family_tree: familyTreeToForm(client.family_tree),
    ...(Object.fromEntries(caseHistoryNames.map((name) => [name, text(client[name])])) as Record<CaseHistoryField, string>),
    referred_to: text(client.referred_to),
  }
}

/** What the API expects: numbers as numbers, blanks as null. */
export function formToInput(values: ClientFormValues, { isAdmin, isNew }: { isAdmin: boolean; isNew: boolean }): ClientInput {
  const text = (value: string) => (value.trim() === '' ? null : value.trim())
  const number = (value: string) => (value.trim() === '' ? null : Number(value))
  const member = (m: FamilyMemberForm): FamilyMember | null =>
    text(m.name) === null && number(m.age) === null && !m.deceased
      ? null
      : { name: text(m.name), age: number(m.age), deceased: m.deceased }
  const person = (p: TreePersonForm): TreePerson | null =>
    text(p.name) === null && number(p.age) === null && !p.deceased && p.gender === ''
      ? null
      : { name: text(p.name), age: number(p.age), gender: p.gender || null, deceased: p.deceased }
  const tree = values.family_tree
  const married = everMarried.includes(values.marital_status as MaritalStatus)
  const spouse = married ? person(tree.spouse) : null

  return {
    ...(isAdmin ? { psychologist_id: Number(values.psychologist_id) } : {}),
    enrolled_on: values.enrolled_on,
    name: values.name.trim(),
    gender: values.gender as Gender,
    age: Number(values.age),
    informant_name: text(values.informant_name),
    address: text(values.address),
    phone: values.phone.trim(),
    marital_status: (values.marital_status || null) as MaritalStatus | null,
    religion: text(values.religion),
    education: text(values.education),
    occupation: text(values.occupation),
    family_income: number(values.family_income),
    family_size: number(values.family_size),
    adults: number(values.adults),
    children: number(values.children),
    family_tree: {
      father: member(tree.father),
      mother: member(tree.mother),
      children: tree.children.map((child) =>
        child.is_client
          ? { name: null, age: null, gender: null, deceased: false, is_client: true }
          : { name: text(child.name), age: number(child.age), gender: child.gender || null, deceased: child.deceased, is_client: false },
      ),
      // A widowed client's spouse has died, whatever the box says.
      spouse: spouse && values.marital_status === 'widowed' ? { ...spouse, deceased: true } : spouse,
      own_children: married ? tree.own_children.map(person).filter((p): p is TreePerson => p !== null) : [],
      notes: text(tree.notes),
    },
    ...(Object.fromEntries(caseHistoryNames.map((name) => [name, text(values[name])])) as Record<CaseHistoryField, string | null>),
    referred_to: text(values.referred_to),
    ...(isNew
      ? { consent: values.consent, consent_by: values.consent_by as ConsentBy, consent_name: values.consent_name.trim() }
      : {}),
  }
}
