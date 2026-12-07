import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, expect, test, vi } from 'vitest'
import CounselingClientPage from './CounselingClientPage'
import CounselingPrintPage from './CounselingPrintPage'
import { getClient, listSessions, logClientPrint, type Client, type CounselingSession } from './api'

vi.mock('./api', () => ({
  getClient: vi.fn(),
  listSessions: vi.fn(),
  logClientPrint: vi.fn(),
}))

vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useMe: () => ({ data: { id: 3, name: 'Dr. Fathima', role: 'psychologist' } }),
}))

const baseClient: Client = {
  id: 5,
  file_no: 'CN-2026-0005',
  name: 'Aisha',
  gender: 'female',
  age: 14,
  phone: '9876543210',
  status: 'active',
  enrolled_on: '2026-12-01',
  last_activity_on: '2026-12-05',
  next_followup_on: null,
  sessions_count: 2,
  psychologist: { id: 3, name: 'Dr. Fathima' },
  informant_name: 'Mother',
  address: null,
  marital_status: 'unmarried',
  religion: null,
  education: '8th Std',
  occupation: null,
  family_income: null,
  family_size: 4,
  adults: 2,
  children: 2,
  family_tree: {
    father: { name: 'Father', age: 45, deceased: false },
    mother: { name: 'Mother', age: 40, deceased: false },
    children: [{ name: 'Aisha', age: 14, deceased: false, gender: 'female', is_client: true }],
    spouse: null,
    own_children: [],
    notes: null,
  },
  family_mental_illness_history: null,
  client_report: 'Feels anxious before exams.',
  past_illness: null,
  substance_abuse_history: null,
  premorbid_personality: null,
  mental_status_examination: null,
  insight: null,
  informant_report: null,
  diagnostic_formulation: null,
  therapeutic_plan: null,
  referred_to: null,
  consent_by: 'guardian',
  consent_name: 'Zainab',
  consent_at: '2026-12-01T10:00:00+05:30',
  created_at: '2026-12-01T10:00:00+05:30',
  updated_at: '2026-12-01T10:00:00+05:30',
}

const sessions: CounselingSession[] = [
  {
    id: 2,
    day_no: 2,
    held_on: '2026-12-05',
    notes: 'Second session notes',
    next_followup_on: null,
    closes_case: true,
    written_by: { id: 3, name: 'Dr. Fathima' },
    can_edit: true,
    created_at: '2026-12-05T11:00:00+05:30',
    updated_at: '2026-12-05T11:00:00+05:30',
  },
  {
    id: 1,
    day_no: 1,
    held_on: '2026-12-01',
    notes: 'First session notes',
    next_followup_on: '2026-12-05',
    closes_case: false,
    written_by: { id: 3, name: 'Dr. Fathima' },
    can_edit: true,
    created_at: '2026-12-01T11:00:00+05:30',
    updated_at: '2026-12-01T11:00:00+05:30',
  },
]

const renderAt = (path: string) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/counseling/:id" element={<CounselingClientPage />} />
          <Route path="/counseling/:id/print" element={<CounselingPrintPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )

beforeEach(() => {
  vi.mocked(getClient).mockReset()
  vi.mocked(listSessions).mockReset()
  vi.mocked(logClientPrint).mockReset()
  vi.mocked(getClient).mockResolvedValue(baseClient)
  vi.mocked(listSessions).mockResolvedValue(sessions)
  vi.mocked(logClientPrint).mockResolvedValue()
  vi.spyOn(window, 'print').mockImplementation(() => {})
})

test('CounselingClientPage includes a Save as PDF link to /counseling/:id/print', async () => {
  renderAt('/counseling/5')
  expect(await screen.findByRole('link', { name: 'Save as PDF' })).toHaveAttribute('href', '/counseling/5/print')
})

test('renders client sections in order, Day 1 to Day N sessions, dashes for empty values, footer and logs print', async () => {
  const user = userEvent.setup()
  renderAt('/counseling/5/print')

  expect(await screen.findByRole('heading', { name: 'Case History' })).toBeInTheDocument()

  const personal = screen.getByRole('heading', { name: 'Personal details' })
  const family = screen.getByRole('heading', { name: 'Family' })
  const consent = screen.getByRole('heading', { name: 'Consent' })
  const sessionsHeading = screen.getByRole('heading', { name: 'Counseling Sessions' })

  expect(personal.compareDocumentPosition(family) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(family.compareDocumentPosition(consent) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(consent.compareDocumentPosition(sessionsHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

  // Sessions ordered Day 1 -> Day 2
  const day1 = screen.getByRole('heading', { name: 'Day 1' })
  const day2 = screen.getByRole('heading', { name: 'Day 2' })
  expect(day1.compareDocumentPosition(day2) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(screen.getByText('Case closed after this session')).toBeInTheDocument()

  // Empty fields show "—", never "null"
  expect(screen.queryByText('null')).not.toBeInTheDocument()
  expect(screen.getAllByText('—').length).toBeGreaterThan(0)

  // Confidentiality footer
  expect(screen.getByText(/Confidential · Printed by Dr\. Fathima/)).toBeInTheDocument()

  // Sets document title for PDF filename, logs print, and calls window.print
  expect(document.title).toBe('Aisha - Counseling Case History (CN-2026-0005)')
  await user.click(screen.getByRole('button', { name: 'Save as PDF' }))
  expect(logClientPrint).toHaveBeenCalledWith(5)
  expect(window.print).toHaveBeenCalledTimes(1)
})
