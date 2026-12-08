import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, expect, test, vi } from 'vitest'
import type { User } from '@/lib/api'
import StaffDetailPage from './StaffDetailPage'
import StaffFormPage from './StaffFormPage'
import { getStaff } from './api'

vi.mock('./api', () => ({
  getStaff: vi.fn(),
  createStaff: vi.fn(),
  updateStaff: vi.fn(),
  setStaffActive: vi.fn(),
  deleteStaff: vi.fn(),
  sendStaffPasswordReset: vi.fn(),
  uploadStaffPhoto: vi.fn(),
  deleteStaffPhoto: vi.fn(),
}))

vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useMe: () => ({ data: { id: 1, name: 'Admin', role: 'admin' } }),
}))

const fathima: User = {
  id: 6,
  name: 'Fathima Rahman',
  email: 'fathima@markaz.test',
  phone: null,
  gender: 'female',
  role: 'psychologist',
  designation: null,
  rci_crr_no: null,
  photo_url: null,
  qualifications: [],
  work_history: [],
  languages: [],
  is_active: true,
  last_login_at: null,
  created_at: null,
}

/** Shows the address, so a test can read what the browser would show. */
function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>
}

function renderAt(path: string) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Where />
        <Routes>
          <Route path="/staff/:id" element={<StaffDetailPage />} />
          <Route path="/staff/:id/edit" element={<StaffFormPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.mocked(getStaff).mockReset().mockResolvedValue(fathima)
})

test('swaps the number for the name in the address', async () => {
  renderAt('/staff/6')

  await screen.findByRole('heading', { name: 'Fathima Rahman' })
  await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/staff/6-fathima-rahman'))
})

test('opens a record from the address that already has the name', async () => {
  renderAt('/staff/6-fathima-rahman')

  await screen.findByRole('heading', { name: 'Fathima Rahman' })
  expect(getStaff).toHaveBeenCalledWith(6)
  await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/staff/6-fathima-rahman'))
})

test('the id decides the record, not the words after it', async () => {
  renderAt('/staff/6-somebody-else')

  await screen.findByRole('heading', { name: 'Fathima Rahman' })
  expect(getStaff).toHaveBeenCalledWith(6)
  await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/staff/6-fathima-rahman'))
})

test('does the same on the edit page', async () => {
  renderAt('/staff/6/edit')

  await screen.findByDisplayValue('Fathima Rahman')
  await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/staff/6-fathima-rahman/edit'))
})
