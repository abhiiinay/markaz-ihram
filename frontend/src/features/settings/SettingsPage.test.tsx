import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, expect, test, vi } from 'vitest'
import AppShell from '@/layouts/AppShell'
import SettingsPage from './SettingsPage'
import { createHoliday, deleteHoliday, getSettings, listHolidays, updateSettings } from './api'

const auth = vi.hoisted(() => ({ id: 1, name: 'Admin', role: 'admin' as 'admin' | 'psychologist' | 'teacher' }))
vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useMe: () => ({ data: auth }),
}))

vi.mock('@/lib/dates', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/dates')>()),
  todayInIndia: () => '2026-12-07',
}))

vi.mock('./api', () => ({
  getSettings: vi.fn(),
  updateSettings: vi.fn(),
  listHolidays: vi.fn(),
  createHoliday: vi.fn(),
  deleteHoliday: vi.fn(),
}))

const renderSettings = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/settings']}>
        <Routes>
          <Route path="/settings" element={<SettingsPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )

beforeEach(() => {
  auth.role = 'admin'
  vi.mocked(getSettings).mockReset().mockResolvedValue({
    session_timeout_minutes: 30,
    diary_gap_days: 3,
    skip_sundays: true,
  })
  vi.mocked(updateSettings).mockReset().mockResolvedValue({
    session_timeout_minutes: 45,
    diary_gap_days: 5,
    skip_sundays: false,
  })
  vi.mocked(listHolidays).mockReset().mockResolvedValue([
    { id: 1, date: '2026-12-25', name: 'Christmas' },
  ])
  vi.mocked(createHoliday).mockReset().mockResolvedValue({ id: 2, date: '2026-12-31', name: 'New Year Eve' })
  vi.mocked(deleteHoliday).mockReset().mockResolvedValue()
})

test('settings form loads and saves updated values', async () => {
  const user = userEvent.setup()
  renderSettings()

  const timeout = await screen.findByLabelText('Session timeout (minutes)')
  const diaryGap = screen.getByLabelText('Diary gap (working days)')
  const skipSundays = screen.getByLabelText('Skip Sundays')

  await user.clear(timeout)
  await user.type(timeout, '45')
  await user.clear(diaryGap)
  await user.type(diaryGap, '5')
  await user.click(skipSundays)
  await user.click(screen.getByRole('button', { name: 'Save' }))

  expect(updateSettings).toHaveBeenCalledWith({
    session_timeout_minutes: 45,
    diary_gap_days: 5,
    skip_sundays: false,
  })
  expect(await screen.findByText('Settings saved.')).toBeInTheDocument()
})

test('adds a holiday and deletes a holiday with confirmation', async () => {
  const user = userEvent.setup()
  renderSettings()

  expect(await screen.findByText('Christmas')).toBeInTheDocument()

  await user.type(screen.getByLabelText('Holiday date'), '2026-12-31')
  await user.type(screen.getByLabelText('Holiday name'), 'New Year Eve')
  await user.click(screen.getByRole('button', { name: 'Add holiday' }))

  expect(createHoliday).toHaveBeenCalledWith({ date: '2026-12-31', name: 'New Year Eve' })
  expect(await screen.findByText(/Added holiday .* New Year Eve/)).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Delete' }))
  expect(screen.getByText('Remove holiday?')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Remove' }))

  expect(deleteHoliday).toHaveBeenCalledWith(1)
  expect(await screen.findByText('Holiday removed.')).toBeInTheDocument()
})

test('non-admins never see the Settings menu item', () => {
  auth.role = 'psychologist'
  const { rerender } = render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <AppShell />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  expect(screen.queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument()

  auth.role = 'teacher'
  rerender(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <AppShell />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  expect(screen.queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument()
})

