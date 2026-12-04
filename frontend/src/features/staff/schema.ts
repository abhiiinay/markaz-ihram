import { z } from 'zod'

// The same rules as StoreStaffRequest and UpdateStaffRequest on the server.
export const staffSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(255, 'Use at most 255 characters'),
  email: z.string().trim().pipe(z.email('Enter a valid email')),
  phone: z.string().trim().regex(/^(\d{10})?$/, 'Enter 10 digits, or leave it empty'),
  role: z.enum(['admin', 'psychologist', 'teacher'], { error: 'Choose a role' }),
})

export type StaffFormValues = z.infer<typeof staffSchema>
