import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, expect, test, vi } from 'vitest'
import StaffFormPage from './StaffFormPage'
import { createStaff } from './api'

vi.mock('./api', () => ({
  createStaff: vi.fn(),
  getStaff: vi.fn(),
  updateStaff: vi.fn(),
  setStaffActive: vi.fn(),
  sendStaffPasswordReset: vi.fn(),
}))

vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useMe: () => ({ data: { id: 1, name: 'Admin', role: 'admin' } }),
}))

function renderNewStaffForm() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/staff/new']}>
        <Routes>
          <Route path="/staff/new" element={<StaffFormPage />} />
          <Route path="/staff" element={<p>Staff list</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.mocked(createStaff).mockReset()
})

test('shows what is missing and does not call the API', async () => {
  const user = userEvent.setup()
  renderNewStaffForm()

  await user.type(screen.getByLabelText('Phone'), '12345')
  await user.click(screen.getByRole('button', { name: 'Create account' }))

  expect(await screen.findByText('Enter a name')).toBeInTheDocument()
  expect(screen.getByText('Enter a valid email')).toBeInTheDocument()
  expect(screen.getByText('Enter 10 digits, or leave it empty')).toBeInTheDocument()
  expect(screen.getByText('Choose a role')).toBeInTheDocument()
  expect(createStaff).not.toHaveBeenCalled()
})

test('creates the account and returns to the list', async () => {
  vi.mocked(createStaff).mockResolvedValue({
    id: 2,
    name: 'Fathima Rahman',
    email: 'fathima@markaz.test',
    phone: null,
    role: 'psychologist',
    is_active: true,
    last_login_at: null,
    created_at: null,
  })
  const user = userEvent.setup()
  renderNewStaffForm()

  await user.type(screen.getByLabelText('Full name'), 'Fathima Rahman')
  await user.type(screen.getByLabelText('Email'), 'fathima@markaz.test')
  await user.selectOptions(screen.getByLabelText('Role'), 'psychologist')
  await user.click(screen.getByRole('button', { name: 'Create account' }))

  expect(await screen.findByText('Staff list')).toBeInTheDocument()
  expect(createStaff).toHaveBeenCalledWith({
    name: 'Fathima Rahman',
    email: 'fathima@markaz.test',
    phone: null,
    role: 'psychologist',
  })
})
