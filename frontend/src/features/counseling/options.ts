export type Gender = 'male' | 'female' | 'other'
export type MaritalStatus = 'unmarried' | 'married' | 'separated' | 'divorced' | 'widowed'
export type CaseStatus = 'active' | 'closed'
export type ConsentBy = 'self' | 'guardian'

export const genderLabels: Record<Gender, string> = {
  male: 'Male',
  female: 'Female',
  other: 'Other',
}

export const maritalStatusLabels: Record<MaritalStatus, string> = {
  unmarried: 'Unmarried',
  married: 'Married',
  separated: 'Separated',
  divorced: 'Divorced',
  widowed: 'Widowed',
}

export const caseStatusLabels: Record<CaseStatus, string> = {
  active: 'Active',
  closed: 'Closed',
}

export const consentByLabels: Record<ConsentBy, string> = {
  self: 'The client',
  guardian: 'A parent or guardian',
}

/**
 * The long answers of the paper case-history form, page by page, in its order.
 * They are stored encrypted on the server.
 */
export const caseHistorySections = [
  {
    title: 'Family and the client\'s account',
    familyTree: true, // the drawn family tree comes first in this section
    fields: [
      { name: 'family_mental_illness_history', label: 'Family history of mental illness' },
      { name: 'client_report', label: 'Client\'s report', required: true },
    ],
  },
  {
    title: 'History and examination',
    fields: [
      { name: 'past_illness', label: 'Past illness' },
      { name: 'substance_abuse_history', label: 'History of substance abuse' },
      { name: 'premorbid_personality', label: 'Premorbid personality' },
      { name: 'mental_status_examination', label: 'Mental status examination' },
      { name: 'insight', label: 'Insight' },
    ],
  },
  {
    title: 'Informant, diagnosis and plan',
    fields: [
      { name: 'informant_report', label: 'Informant\'s report' },
      { name: 'diagnostic_formulation', label: 'Diagnostic formulation' },
      { name: 'therapeutic_plan', label: 'Therapeutic plan' },
    ],
  },
] as const

export type CaseHistoryField = (typeof caseHistorySections)[number]['fields'][number]['name']

/** Statuses that show a spouse and the client's own children in the family tree. */
export const everMarried: MaritalStatus[] = ['married', 'separated', 'divorced', 'widowed']

export type TreeGender = 'male' | 'female'

/** One person in the family tree. Father and mother have no gender field: it is fixed. */
export type FamilyMember = { name: string | null; age: number | null; deceased: boolean }

/** A sibling, spouse or child: they also record a gender (square or circle). */
export type TreePerson = FamilyMember & { gender: TreeGender | null }

/**
 * The family tree (genogram) from page 2 of the paper form. children are the client
 * and their brothers and sisters, oldest first, with the client once (is_client).
 * spouse and own_children are only kept for a client who is or was married.
 */
export type FamilyTree = {
  father: FamilyMember | null
  mother: FamilyMember | null
  children: (TreePerson & { is_client: boolean })[]
  spouse: TreePerson | null
  own_children: TreePerson[]
  notes: string | null
}
