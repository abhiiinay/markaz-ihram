import { z } from 'zod'
import { todayInIndia } from '@/lib/dates'

export const commonLanguages = ['Malayalam', 'English', 'Hindi', 'Arabic', 'Urdu', 'Tamil', 'Kannada']

export const photoTypes = ['image/jpeg', 'image/png', 'image/webp']
export const photoMaxBytes = 2 * 1024 * 1024

const thisYear = new Date().getFullYear()
const yearMessage = 'Provide a valid year'

const isYear = (value: string) => /^\d{4}$/.test(value) && +value >= 1950 && +value <= thisYear
const year = z.string().trim().refine(isYear, yearMessage)
const text = (message: string) => z.string().trim().min(1, message).max(150, 'Use at most 150 characters')

// Years are typed as text in the form and sent to the server as numbers.
const qualification = z.object({
  degree: text('Enter the degree or course'),
  institution: text('Enter the institution'),
  year,
})

const job = z
  .object({
    organisation: text('Enter the organisation'),
    role: text('Enter the role'),
    from_year: year,
    to_year: z.string().trim().refine((v) => v === '' || isYear(v), yearMessage), // empty = till now
  })
  // A job cannot end before it started.
  .refine((j) => j.to_year === '' || !isYear(j.from_year) || !isYear(j.to_year) || +j.to_year >= +j.from_year, {
    path: ['to_year'],
    message: 'Cannot be before the start year',
  })

// The same rules as StoreStaffRequest and UpdateStaffRequest on the server.
export const staffSchema = z
  .object({
    name: z.string().trim().min(1, 'Enter a name').max(255, 'Use at most 255 characters'),
    email: z.string().trim().pipe(z.email('Enter a valid email')),
    phone: z.string().trim().regex(/^(\d{10})?$/, 'Enter 10 digits, or leave it empty'),
    address: z.string().trim().max(500, 'Use at most 500 characters'),
    gender: z.enum(['', 'male', 'female', 'other']),
    dob: z
      .string()
      .trim()
      .refine((v) => v === '' || (/^\d{4}-\d{2}-\d{2}$/.test(v) && v <= todayInIndia()), 'Enter a valid date of birth'),
    role: z.enum(['admin', 'psychologist', 'teacher'], { error: 'Choose a role' }),
    designation: z.string().trim().max(100, 'Use at most 100 characters'),
    rci_crr_no: z.string().trim().max(50, 'Use at most 50 characters'),
    qualifications: z.array(qualification).max(10, 'Add at most 10 qualifications'),
    work_history: z.array(job).max(15, 'Add at most 15 jobs'),
    languages: z.array(z.string().trim().min(1).max(50)).max(15, 'Choose at most 15 languages'),
  })
  .superRefine((values, ctx) => {
    // Psychologists and teachers need these; for the admin they are optional.
    if (values.role !== 'admin') {
      if (values.gender === '') {
        ctx.addIssue({ code: 'custom', path: ['gender'], message: 'Choose the gender' })
      }
      if (values.designation === '') {
        ctx.addIssue({ code: 'custom', path: ['designation'], message: 'Enter the designation' })
      }
      if (values.qualifications.length === 0) {
        ctx.addIssue({ code: 'custom', path: ['qualifications'], message: 'Add at least one qualification' })
      }
      if (values.languages.length === 0) {
        ctx.addIssue({ code: 'custom', path: ['languages'], message: 'Choose at least one language' })
      }
    }
  })

export type StaffFormValues = z.infer<typeof staffSchema>
