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

/** One person in the family tree. */
export type FamilyMember = { name: string | null; age: number | null }

/**
 * The family tree from page 2 of the paper form. children are oldest first and
 * include the client once (is_client), whose box shows the client's own name.
 */
export type FamilyTree = {
  father: FamilyMember | null
  mother: FamilyMember | null
  children: (FamilyMember & { is_client: boolean })[]
  notes: string | null
}
