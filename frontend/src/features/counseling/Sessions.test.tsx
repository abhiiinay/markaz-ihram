import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, expect, test, vi } from 'vitest'
import { FollowupsPanel, SessionsSection } from './Sessions'
import { listSessions, listUpcomingFollowups, type Client, type ClientSummary, type CounselingSession } from './api'

vi.mock('./api', () => ({ listSessions: vi.fn(), listUpcomingFollowups: vi.fn() }))

vi.mock('@/lib/dates', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/dates')>()),
  todayInIndia: () => '2026-12-07',
}))

const auth = vi.hoisted(() => ({ role: 'psychologist' }))
vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useMe: () => ({ data: { id: 3, name: 'Fathima', role: auth.role } }),
}))

const wrap = (ui: React.ReactElement) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  )

const client = { id: 5, file_no: 'CN-2026-0007', name: 'Muhammed Shafi' } as Client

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

beforeEach(() => {
  auth.role = 'psychologist'
  vi.mocked(listSessions).mockReset()
  vi.mocked(listUpcomingFollowups).mockReset()
})

test('a client with no sessions is asked for Day 1', async () => {
  vi.mocked(listSessions).mockResolvedValue([])
  wrap(<SessionsSection client={client} />)

  expect(await screen.findByRole('link', { name: 'Write Day 1' })).toHaveAttribute('href', '/counseling/5/sessions/new')
  expect(screen.getByText(/No sessions yet/)).toBeInTheDocument()
})

test('lists the sessions newest first, each with its next follow-up and who wrote it', async () => {
  vi.mocked(listSessions).mockResolvedValue([session(3, { closes_case: true, next_followup_on: null, can_edit: false }), session(2), session(1)])
  wrap(<SessionsSection client={client} />)

  const items = await screen.findAllByRole('listitem')
  expect(items.map((i) => within(i).getByRole('heading').textContent)).toEqual(['Day 3', 'Day 2', 'Day 1'])
  expect(within(items[0]).getByText('Case closed after this session')).toBeInTheDocument()
  expect(within(items[1]).getByText('12 Dec 2026')).toBeInTheDocument()
  expect(within(items[1]).getByText(/Written by Fathima/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Add Day 4' })).toBeInTheDocument()
  // Edit only where it is still allowed.
  expect(screen.queryByRole('link', { name: 'Edit Day 3' })).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Edit Day 2' })).toHaveAttribute('href', '/counseling/5/sessions/102/edit')
})

const due = (id: number, next: string, extra: Partial<ClientSummary> = {}) =>
  ({ id, name: `Client ${id}`, file_no: `CN-2026-000${id}`, status: 'active', next_followup_on: next, psychologist: { id: 3, name: 'Fathima' }, ...extra }) as ClientSummary

test('shows overdue follow-ups first, then today and the coming week', async () => {
  vi.mocked(listUpcomingFollowups).mockResolvedValue([due(1, '2026-12-05'), due(2, '2026-12-07'), due(3, '2026-12-10')])
  wrap(<FollowupsPanel />)

  expect(await screen.findByText('1 overdue')).toBeInTheDocument()
  const rows = screen.getAllByRole('listitem')
  expect(rows[0]).toHaveTextContent('Client 1')
  expect(rows[0]).toHaveTextContent('Overdue by 2 days · 5 Dec 2026')
  expect(rows[1]).toHaveTextContent('Today · 7 Dec 2026')
  expect(rows[2]).toHaveTextContent('In 3 days · 10 Dec 2026')
  expect(within(rows[0]).getByRole('link', { name: 'Client 1' })).toHaveAttribute('href', '/counseling/1')
  // A psychologist's own list does not repeat their name.
  expect(rows[0]).not.toHaveTextContent('Fathima')
})

test('the admin sees whose client each follow-up is', async () => {
  auth.role = 'admin'
  vi.mocked(listUpcomingFollowups).mockResolvedValue([due(1, '2026-12-08', { psychologist: { id: 4, name: 'Shabna' } })])
  wrap(<FollowupsPanel />)

  expect(await screen.findByText(/Shabna/)).toBeInTheDocument()
})

test('says when nothing is due', async () => {
  vi.mocked(listUpcomingFollowups).mockResolvedValue([])
  wrap(<FollowupsPanel />)

  expect(await screen.findByText('No follow-ups are due in the next 7 days.')).toBeInTheDocument()
})
