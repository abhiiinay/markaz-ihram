export type Subject = 'arabic' | 'malayalam' | 'english' | 'arithmetic'
export type TrainingStatus = 'in_progress' | 'review' | 'completed' | 'discontinued'
export type SignatureSlot = 'remediator' | 'parent' | 'chief_remediator' | 'coordinator' | 'head_of_department'

/** In the order of the paper Assessment Form. */
export const subjects: Subject[] = ['arabic', 'malayalam', 'english', 'arithmetic']

export const subjectLabels: Record<Subject, string> = {
  arabic: 'Arabic',
  malayalam: 'Malayalam',
  english: 'English',
  arithmetic: 'Arithmetic',
}

/** Languages have reading, copy writing and writing; arithmetic has one box. */
export const isLanguage = (subject: Subject): boolean => subject !== 'arithmetic'

export const trainingStatusLabels: Record<TrainingStatus, string> = {
  in_progress: 'In progress',
  review: 'In review',
  completed: 'Completed',
  discontinued: 'Discontinued',
}

/** The signature lines of the paper training record. adminOnly ones are signed through the admin. */
export const signatureSlots: { slot: SignatureSlot; label: string; adminOnly: boolean }[] = [
  { slot: 'remediator', label: 'Therapist / Remediator', adminOnly: false },
  { slot: 'parent', label: 'Parent', adminOnly: false },
  { slot: 'chief_remediator', label: 'Chief Remediator', adminOnly: true },
  { slot: 'coordinator', label: 'Coordinator', adminOnly: true },
  { slot: 'head_of_department', label: 'Head of the Department', adminOnly: true },
]
