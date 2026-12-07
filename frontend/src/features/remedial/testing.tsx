import { render } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactElement } from 'react'
import type { Assessment, Student, Training } from './api'

/** Renders a page at a path, with stub pages for where it navigates to. */
export function renderAt(path: string, routes: { path: string; element: ReactElement }[], extra: Record<string, string> = {}) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          {routes.map((route) => (
            <Route key={route.path} {...route} />
          ))}
          {Object.entries(extra).map(([stub, text]) => (
            <Route key={stub} path={stub} element={<p>{text}</p>} />
          ))}
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

export const student: Student = {
  id: 4,
  reg_no: 'RM-2026-0004',
  name: 'Aysha Fida',
  gender: 'female',
  age: 9,
  dob: null,
  education: 'Class 4',
  place: 'Karanthur',
  guardian_name: 'Abdul Rahman',
  informant_name: null,
  address: null,
  phone: '9876543210',
  whatsapp_no: null,
  email: null,
  consent_name: 'Abdul Rahman',
  consent_at: '2026-12-05T10:00:00+05:30',
  teacher: { id: 7, name: 'Ustad Anwar' },
}

const noResult = { needs_remedial: false, reading: null, copy_writing: null, writing: null, current_status: null, training_id: null, training_status: null }

export const assessment: Assessment = {
  id: 11,
  assessed_on: '2026-12-05',
  student,
  developmental_history: 'Walked at 14 months.',
  impression: 'Weak in Arabic.',
  language_for_remedial: 'Arabic first.',
  results: {
    arabic: { ...noResult, needs_remedial: true, reading: 'Reads letters only', copy_writing: 'Slow', writing: 'None', current_status: 'Beginner' },
    malayalam: { ...noResult, reading: 'Fluent' },
    english: { ...noResult, needs_remedial: true, training_id: 31, training_status: 'in_progress' },
    arithmetic: { ...noResult, current_status: 'Adds well' },
  },
  created_at: '2026-12-05T10:00:00+05:30',
  updated_at: '2026-12-05T10:00:00+05:30',
}

const narrativeNames = ['diagnosis', 'complaints_at_registration', 'baseline_reading', 'baseline_copying', 'baseline_writing', 'baseline_notes', 'therapies_administered', 'improvements', 'final_reading', 'final_copying', 'final_writing', 'final_notes', 'remarks', 'parent_feedback']

/** A training record in progress, with no diary days and nothing written yet. */
export const training = {
  ...Object.fromEntries(narrativeNames.map((name) => [name, null])),
  id: 31,
  subject: 'arabic',
  status: 'in_progress',
  started_on: '2026-12-05',
  completed_at: null,
  discontinued_reason: null,
  discontinued_at: null,
  assessment_id: 11,
  student,
  teacher: { id: 7, name: 'Ustad Anwar' },
  days: [],
  signatures: { remediator: null, parent: null, chief_remediator: null, coordinator: null, head_of_department: null },
  created_at: '2026-12-05T10:00:00+05:30',
  updated_at: '2026-12-05T10:00:00+05:30',
} as unknown as Training
