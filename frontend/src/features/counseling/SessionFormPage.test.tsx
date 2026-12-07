import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, expect, test, vi } from 'vitest'
import SessionFormPage from './SessionFormPage'
import { createSession, getClient, listSessions, updateSession, type Client, type CounselingSession } from './api'

vi.mock('./api', () => ({
  getClient: vi.fn(),
  listSessions: vi.fn(),
  createSession: vi.fn(),
  updateSession: vi.fn(),
}))

vi.mock('@/lib/dates', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/dates')>()),
  todayInIndia: () => '2026-12-07',
}))

const client = {
  id: 5,
  file_no: 'CN-2026-0007',
  name: 'Muhammed Shafi',
  status: 'active',
  enrolled_on: '2026-12-07',
  psychologist: { id: 3, name: 'Fathima' },
} as unknown as Client

const session = (day: number, extra: Partial<CounselingSession> = {}): CounselingSession => ({
  id: 100 + day,
  day_no: day,
  held_on: `2026-12-0${day}`,
  notes: `Notes of day ${day}`,
  next_followup_on: `2026-12-1${day}`,
  closes_case: false,
  written_by: { id: 3, name: 'Fathima' },
  can_edit: true,
  created_at: '2026-12-07T10:00:00+05:30',
  updated_at: '2026-12-07T10:00:00+05:30',
  ...extra,
})

function ClientFile() {
  const notice = (useLocation().state as { notice?: string } | null)?.notice
  return <p>Client file: {notice}</p>
}

function renderAt(path: string, state?: object) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[{ pathname: path, state }]}>
        <Routes>
          <Route path="/counseling/:id/sessions/new" element={<SessionFormPage />} />
          <Route path="/counseling/:id/sessions/:sessionId/edit" element={<SessionFormPage />} />
          <Route path="/counseling/:id" element={<ClientFile />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.mocked(getClient).mockReset().mockResolvedValue(client)
  vi.mocked(listSessions).mockReset().mockResolvedValue([])
  vi.mocked(createSession).mockReset()
  vi.mocked(updateSession).mockReset()
})

test('right after enrolment it opens Day 1, dated the day of enrolment, with a way to skip', async () => {
  renderAt('/counseling/5/sessions/new', { notice: 'Muhammed Shafi is enrolled as CN-2026-0007.', enrolled: true })

  expect(await screen.findByText('Day 1')).toBeInTheDocument()
  expect(screen.getByText('Muhammed Shafi is enrolled as CN-2026-0007.')).toBeInTheDocument()
  expect(screen.getByLabelText('Date of the session')).toHaveValue('2026-12-07')
  expect(screen.getByRole('link', { name: 'Skip for now' })).toHaveAttribute('href', '/counseling/5')
  expect(screen.getByRole('button', { name: 'Save Day 1' })).toBeInTheDocument()
})

test('saves Day 1 with its next follow-up, picked with a quick button', async () => {
  vi.mocked(createSession).mockResolvedValue(session(1, { held_on: '2026-12-07', next_followup_on: '2026-12-14' }))
  const user = userEvent.setup()
  renderAt('/counseling/5/sessions/new')

  await user.type(await screen.findByLabelText('Session notes'), 'Built rapport; exam worry.')
  await user.click(screen.getByRole('button', { name: 'In 1 week' }))
  expect(screen.getByLabelText('Next follow-up date')).toHaveValue('2026-12-14')
  await user.click(screen.getByRole('button', { name: 'Save Day 1' }))

  expect(createSession).toHaveBeenCalledWith(5, {
    held_on: '2026-12-07',
    notes: 'Built rapport; exam worry.',
    closes_case: false,
    next_followup_on: '2026-12-14',
  })
  expect(await screen.findByText('Client file: Day 1 saved. Next follow-up on 14 Dec 2026.')).toBeInTheDocument()
})

test('asks for the notes and the next follow-up before saving', async () => {
  const user = userEvent.setup()
  renderAt('/counseling/5/sessions/new')

  await user.click(await screen.findByRole('button', { name: 'Save Day 1' }))

  expect(screen.getByText('Write the session notes.')).toBeInTheDocument()
  expect(screen.getByText('Choose the next follow-up date, or close the case.')).toBeInTheDocument()
  expect(createSession).not.toHaveBeenCalled()
})

test('the follow-up must come after the session', async () => {
  const user = userEvent.setup()
  renderAt('/counseling/5/sessions/new')

  await user.type(await screen.findByLabelText('Session notes'), 'Notes')
  await user.type(screen.getByLabelText('Next follow-up date'), '2026-12-07')
  await user.click(screen.getByRole('button', { name: 'Save Day 1' }))

  expect(screen.getByText('The next follow-up must be after the session date.')).toBeInTheDocument()
})

test('the next session is the next day, and cannot be dated before the last one', async () => {
  vi.mocked(listSessions).mockResolvedValue([session(2), session(1)])
  const user = userEvent.setup()
  renderAt('/counseling/5/sessions/new')

  expect(await screen.findByRole('button', { name: 'Save Day 3' })).toBeInTheDocument()
  const date = screen.getByLabelText('Date of the session')
  expect(date).toHaveValue('2026-12-07')
  await user.clear(date)
  await user.type(date, '2026-12-01')
  await user.type(screen.getByLabelText('Session notes'), 'Notes')
  await user.click(screen.getByRole('button', { name: 'In 2 weeks' }))
  await user.click(screen.getByRole('button', { name: 'Save Day 3' }))

  expect(screen.getByText('The session date cannot be before Day 2 (2 Dec 2026).')).toBeInTheDocument()
  expect(createSession).not.toHaveBeenCalled()
})

test('closing the case needs no follow-up date', async () => {
  vi.mocked(listSessions).mockResolvedValue([session(1)])
  vi.mocked(createSession).mockResolvedValue(session(2, { closes_case: true, next_followup_on: null }))
  const user = userEvent.setup()
  renderAt('/counseling/5/sessions/new')

  await user.type(await screen.findByLabelText('Session notes'), 'Goals met.')
  await user.click(screen.getByRole('radio', { name: /Close the case/ }))
  expect(screen.queryByLabelText('Next follow-up date')).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Save Day 2' }))

  expect(createSession).toHaveBeenCalledWith(5, expect.objectContaining({ closes_case: true, next_followup_on: null }))
  expect(await screen.findByText('Client file: Day 2 saved. The case is now closed.')).toBeInTheDocument()
})

test('says that a new session reopens a closed case', async () => {
  vi.mocked(getClient).mockResolvedValue({ ...client, status: 'closed' } as Client)
  vi.mocked(listSessions).mockResolvedValue([session(1, { closes_case: true, next_followup_on: null })])
  renderAt('/counseling/5/sessions/new')

  expect(await screen.findByText('This case is closed. Saving a new session reopens it.')).toBeInTheDocument()
})

test('edits a saved day, and an older day cannot close the case', async () => {
  vi.mocked(getClient).mockResolvedValue({ ...client, enrolled_on: '2026-11-30' } as Client)
  vi.mocked(listSessions).mockResolvedValue([session(2), session(1)])
  vi.mocked(updateSession).mockResolvedValue(session(1, { notes: 'Better notes' }))
  const user = userEvent.setup()
  renderAt('/counseling/5/sessions/101/edit')

  const notes = await screen.findByLabelText('Session notes')
  expect(notes).toHaveValue('Notes of day 1')
  expect(screen.queryByRole('radio', { name: /Close the case/ })).not.toBeInTheDocument()

  await user.clear(notes)
  await user.type(notes, 'Better notes')
  await user.click(screen.getByRole('button', { name: 'Save Day 1' }))

  expect(updateSession).toHaveBeenCalledWith(101, {
    held_on: '2026-12-01',
    notes: 'Better notes',
    closes_case: false,
    next_followup_on: '2026-12-11',
  })
})

test('a session past its 7 days cannot be opened for editing', async () => {
  vi.mocked(listSessions).mockResolvedValue([session(1, { can_edit: false })])
  renderAt('/counseling/5/sessions/101/edit')

  expect(await screen.findByText(/can no longer be changed here/)).toBeInTheDocument()
  expect(screen.queryByLabelText('Session notes')).not.toBeInTheDocument()
})

test('shows the server\'s reason next to the date', async () => {
  vi.mocked(createSession).mockRejectedValue({
    isAxiosError: true,
    response: { status: 422, data: { message: 'x', errors: { held_on: ['The session date cannot be before the enrolment (7 Dec 2026).'] } } },
  })
  const user = userEvent.setup()
  renderAt('/counseling/5/sessions/new')

  await user.type(await screen.findByLabelText('Session notes'), 'Notes')
  await user.click(screen.getByRole('button', { name: 'In 1 month' }))
  await user.click(screen.getByRole('button', { name: 'Save Day 1' }))

  expect(await screen.findByText('The session date cannot be before the enrolment (7 Dec 2026).')).toBeInTheDocument()
})
