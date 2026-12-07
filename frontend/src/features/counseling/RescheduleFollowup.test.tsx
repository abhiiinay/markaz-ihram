import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, expect, test, vi } from 'vitest'
import CounselingClientPage from './CounselingClientPage'
import { getClient, listSessions, rescheduleFollowup, type Client } from './api'

vi.mock('@/lib/dates', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/dates')>()),
  todayInIndia: () => '2026-12-07',
}))

vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useMe: () => ({ data: { id: 3, name: 'Dr. Fathima', role: 'psychologist' } }),
}))

vi.mock('./api', () => ({
  getClient: vi.fn(),
  listSessions: vi.fn(),
  rescheduleFollowup: vi.fn(),
  setClientStatus: vi.fn(),
  deleteClient: vi.fn(),
}))

const client: Client = {
  id: 5,
  file_no: 'CN-2026-0005',
  name: 'Aisha',
  gender: 'female',
  age: 14,
  phone: '9876543210',
  status: 'active',
  enrolled_on: '2026-12-01',
  last_activity_on: '2026-12-05',
  next_followup_on: '2026-11-30',
  sessions_count: 1,
  psychologist: { id: 3, name: 'Dr. Fathima' },
  informant_name: null,
  address: null,
  marital_status: 'unmarried',
  religion: null,
  education: null,
  occupation: null,
  family_income: null,
  family_size: null,
  adults: null,
  children: null,
  family_tree: {
    father: { name: 'Father', age: 45, deceased: false },
    mother: { name: 'Mother', age: 40, deceased: false },
    children: [{ name: 'Aisha', age: 14, deceased: false, gender: 'female', is_client: true }],
    spouse: null,
    own_children: [],
    notes: null,
  },
  family_mental_illness_history: null,
  client_report: 'Feels anxious.',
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

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/counseling/5']}>
        <Routes>
          <Route path="/counseling/:id" element={<CounselingClientPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )

beforeEach(() => {
  vi.mocked(getClient).mockReset().mockResolvedValue(client)
  vi.mocked(listSessions).mockReset().mockResolvedValue([])
  vi.mocked(rescheduleFollowup).mockReset().mockResolvedValue({
    ...client,
    next_followup_on: '2026-12-10',
  })
})

test('reschedule dialog blocks a past date, sends date and reason, and shows success notice', async () => {
  const user = userEvent.setup()
  renderPage()

  await user.click(await screen.findByRole('button', { name: 'Reschedule' }))

  const dateInput = screen.getByLabelText('Next follow-up date')
  fireEvent.change(dateInput, { target: { value: '2026-12-06' } })
  fireEvent.submit(dateInput.closest('form')!)

  expect(await screen.findByText('Choose today or a future date.')).toBeInTheDocument()
  expect(rescheduleFollowup).not.toHaveBeenCalled()

  fireEvent.change(dateInput, { target: { value: '2026-12-10' } })
  await user.type(screen.getByLabelText('Reason (optional)'), 'Client requested Thursday')
  await user.click(screen.getByRole('button', { name: 'Save' }))

  expect(rescheduleFollowup).toHaveBeenCalledWith(5, {
    next_followup_on: '2026-12-10',
    reason: 'Client requested Thursday',
  })
  expect(await screen.findByText('Next follow-up moved to 10 Dec 2026.')).toBeInTheDocument()
})

