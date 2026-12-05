import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, expect, test, vi } from 'vitest'
import ActivityPage from './ActivityPage'
import { listActivity, type ActivityPage as Page } from './api'

vi.mock('./api', () => ({ listActivity: vi.fn() }))

const page: Page = {
  data: [
    {
      id: 3,
      at: '2026-12-05T10:15:00+05:30',
      log: 'staff',
      event: 'updated',
      who: { id: 1, name: 'Admin' },
      summary: 'Edited the staff account Fathima Rahman',
      details: ['Phone: 9876543210 → 9123456780', 'Changed: Languages'],
      record: { type: 'staff', id: 7, label: 'Fathima Rahman' },
      ip: '192.168.1.20',
    },
    {
      id: 2,
      at: '2026-12-05T10:01:00+05:30',
      log: 'auth',
      event: 'login_failed',
      who: null,
      summary: 'Failed login as anwar@markaz.test (wrong password)',
      details: [],
      record: { type: 'staff', id: 9, label: 'Anwar' },
      ip: '192.168.1.31',
    },
  ],
  meta: { current_page: 1, last_page: 1, per_page: 50, total: 2, from: 1, to: 2 },
  people: [
    { id: 1, name: 'Admin' },
    { id: 9, name: 'Anwar' },
  ],
}

function renderPage() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <ActivityPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(listActivity).mockResolvedValue(page)
})

test('lists who did what, when, with the details of a change', async () => {
  renderPage()

  const lines = await screen.findAllByRole('listitem')
  expect(lines).toHaveLength(2)
  expect(within(lines[0]).getByText('Edited the staff account Fathima Rahman')).toBeInTheDocument()
  expect(within(lines[0]).getByText('Phone: 9876543210 → 9123456780')).toBeInTheDocument()
  expect(within(lines[0]).getByRole('link', { name: 'Open Fathima Rahman' })).toHaveAttribute('href', '/staff/7')
  expect(within(lines[1]).getByText('Not logged in')).toBeInTheDocument()
  expect(within(lines[1]).getByText('IP 192.168.1.31')).toBeInTheDocument()
})

test('filters by what and who', async () => {
  const user = userEvent.setup()
  renderPage()
  await screen.findAllByRole('listitem')

  await user.selectOptions(screen.getByLabelText('What'), 'failed_logins')
  await user.selectOptions(screen.getByLabelText('Who'), '9')

  expect(listActivity).toHaveBeenLastCalledWith({ kind: 'failed_logins', user: '9', from: '', to: '', page: 1 })
})
