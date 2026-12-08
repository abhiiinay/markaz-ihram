import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, expect, test, vi } from 'vitest'
import type { User } from '@/lib/api'
import StaffFormPage from './StaffFormPage'
import StaffListPage from './StaffListPage'
import StaffDetailPage from './StaffDetailPage'
import { deleteStaff, getStaff, getStaffCounts, listStaff, setStaffActive, updateStaff, uploadStaffPhoto } from './api'

vi.mock('./api', () => ({
  createStaff: vi.fn(),
  getStaff: vi.fn(),
  getStaffCounts: vi.fn(),
  listStaff: vi.fn(),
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

const aby: User = {
  id: 5,
  name: 'Aby Thomas',
  email: 'aby@markaz.test',
  phone: '9876543210',
  gender: 'male',
  role: 'teacher',
  designation: 'Remedial Teacher',
  rci_crr_no: null,
  photo_url: null,
  qualifications: [{ degree: 'B.Ed', institution: 'Calicut University', year: 2015 }],
  work_history: [{ organisation: 'Care Clinic', role: 'Teacher', from_year: 2017, to_year: null }],
  languages: ['Malayalam', 'English'],
  is_active: true,
  last_login_at: null,
  created_at: null,
}
const fathima: User = {
  ...aby,
  id: 6,
  name: 'Fathima Rahman',
  email: 'fathima@markaz.test',
  role: 'psychologist',
  designation: 'Counseling Psychologist',
  is_active: false,
}

function renderAt(path: string) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/staff" element={<StaffListPage />} />
          <Route path="/staff/:id" element={<StaffDetailPage />} />
          <Route path="/staff/:id/edit" element={<StaffFormPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.mocked(getStaff).mockReset().mockResolvedValue(aby)
  vi.mocked(updateStaff).mockReset().mockResolvedValue({ ...aby, phone: '9123456780' })
  vi.mocked(uploadStaffPhoto).mockReset()
  vi.mocked(setStaffActive).mockReset().mockResolvedValue({ ...aby, is_active: false })
  vi.mocked(listStaff).mockReset().mockResolvedValue({
    data: [aby, fathima],
    meta: { current_page: 1, last_page: 1, per_page: 20, total: 2, from: 1, to: 2 },
  })
  vi.mocked(getStaffCounts)
    .mockReset()
    .mockResolvedValue({ total: 9, active: 7, inactive: 2, roles: { admin: 1, psychologist: 3, teacher: 5 } })
})

// --- Cards and count pills ---------------------------------------------------

test('shows each staff member as a card that opens their details', async () => {
  const user = userEvent.setup()
  renderAt('/staff')

  const card = (await screen.findByRole('heading', { name: 'Aby Thomas' })).closest('article')!
  expect(within(card).getByText('aby@markaz.test')).toBeInTheDocument()
  expect(within(card).getByText('Male')).toBeInTheDocument()
  expect(within(card).getByText('Active')).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Fathima Rahman' }).closest('article')).toHaveTextContent('Inactive')
  expect(screen.queryByRole('table')).not.toBeInTheDocument()

  await user.click(screen.getByRole('link', { name: 'Aby Thomas' }))
  expect(await screen.findByText('B.Ed')).toBeInTheDocument()
})

test('shows the headcounts as summary cards and status options', async () => {
  renderAt('/staff')

  const cards = await screen.findByRole('group', { name: 'Staff counts' })
  expect(await within(cards).findByRole('button', { name: /9\s*All staff/ })).toBeInTheDocument()
  expect(within(cards).getByRole('button', { name: /3\s*Counseling psychologists/ })).toBeInTheDocument()
  expect(within(cards).getByRole('button', { name: /5\s*Remedial teachers/ })).toBeInTheDocument()
  expect(within(cards).getByRole('button', { name: /2\s*Inactive/ })).toBeInTheDocument()
  const statusSelect = screen.getByLabelText('Status')
  expect(within(statusSelect).getByRole('option', { name: 'Active (7)' })).toBeInTheDocument()
  expect(within(statusSelect).getByRole('option', { name: 'Inactive (2)' })).toBeInTheDocument()
})

test('filters the list when a summary card or status is selected', async () => {
  const user = userEvent.setup()
  renderAt('/staff')
  await screen.findByRole('heading', { name: 'Aby Thomas' })

  await user.click(screen.getByRole('button', { name: /Counseling psychologists/ }))
  expect(listStaff).toHaveBeenLastCalledWith(expect.objectContaining({ role: 'psychologist' }))
  expect(screen.getByRole('button', { name: /Counseling psychologists/ })).toHaveAttribute('aria-pressed', 'true')

  await user.click(screen.getByRole('button', { name: /Counseling psychologists/ }))
  expect(listStaff).toHaveBeenLastCalledWith(expect.objectContaining({ role: '' }))

  await user.selectOptions(screen.getByLabelText('Status'), 'inactive')
  expect(listStaff).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'inactive' }))
})

// --- Details -----------------------------------------------------------------

test('shows the full details of a staff member with an Edit button', async () => {
  renderAt('/staff/5')

  expect(await screen.findByRole('heading', { name: 'Aby Thomas' })).toBeInTheDocument()
  expect(screen.getByText('Calicut University · 2015')).toBeInTheDocument()
  expect(screen.getByText(/Care Clinic · 2017 – Present/)).toBeInTheDocument()
  expect(screen.getByText('English')).toBeInTheDocument()
  expect(screen.getByText('Male')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Edit/ })).toHaveAttribute('href', '/staff/aby-thomas/edit')
})

// --- Editing saves only the changes -----------------------------------------------

test('starts an edit with nothing to save', async () => {
  renderAt('/staff/5/edit')

  expect(await screen.findByDisplayValue('Aby Thomas')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled()
  expect(screen.getByText('No changes yet')).toBeInTheDocument()
})

test('sends only the field that was changed', async () => {
  const user = userEvent.setup()
  renderAt('/staff/5/edit')

  const phone = await screen.findByLabelText('Phone')
  await user.clear(phone)
  await user.type(phone, '9123456780')
  expect(screen.getByText('Changed: phone')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Save changes' }))

  expect(await screen.findByText('Updated phone for Aby Thomas.')).toBeInTheDocument()
  expect(updateStaff).toHaveBeenCalledTimes(1)
  expect(updateStaff).toHaveBeenCalledWith(5, { phone: '9123456780' })
})

test('asks for the gender when editing an older account that has none', async () => {
  vi.mocked(getStaff).mockResolvedValue({ ...aby, gender: null })
  const user = userEvent.setup()
  renderAt('/staff/5/edit')

  const phone = await screen.findByLabelText('Phone')
  await user.clear(phone)
  await user.type(phone, '9123456780')
  await user.click(screen.getByRole('button', { name: 'Save changes' }))
  expect(await screen.findByText('Choose the gender')).toBeInTheDocument()
  expect(updateStaff).not.toHaveBeenCalled()

  await user.selectOptions(screen.getByLabelText('Gender'), 'male')
  await user.click(screen.getByRole('button', { name: 'Save changes' }))
  expect(await screen.findByText('Updated phone and gender for Aby Thomas.')).toBeInTheDocument()
  expect(updateStaff).toHaveBeenCalledWith(5, { phone: '9123456780', gender: 'male' })
})

test('does not call the account update when only the photo changed', async () => {
  vi.mocked(uploadStaffPhoto).mockResolvedValue(aby)
  const user = userEvent.setup()
  renderAt('/staff/5/edit')

  const photo = new File(['x'], 'me.png', { type: 'image/png' })
  await user.upload(await screen.findByLabelText('Profile photo'), photo)
  await user.click(screen.getByRole('button', { name: 'Save changes' }))

  expect(await screen.findByText('Updated photo for Aby Thomas.')).toBeInTheDocument()
  expect(updateStaff).not.toHaveBeenCalled()
  expect(uploadStaffPhoto).toHaveBeenCalledWith(5, photo)
})

test('goes back to having nothing to save when a change is undone', async () => {
  const user = userEvent.setup()
  renderAt('/staff/5/edit')

  const designation = await screen.findByLabelText('Designation')
  await user.type(designation, 'X')
  expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled()
  await user.type(designation, '{Backspace}')
  expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled()
})

// --- Deactivating asks first, in a modal -----------------------------------------

test('asks in a modal before deactivating, and does nothing on Cancel', async () => {
  const confirm = vi.spyOn(window, 'confirm')
  const user = userEvent.setup()
  renderAt('/staff')

  await user.click(await screen.findByRole('button', { name: 'Deactivate Aby Thomas' }))

  const dialog = await screen.findByRole('alertdialog')
  expect(within(dialog).getByText('Deactivate Aby Thomas?')).toBeInTheDocument()
  expect(setStaffActive).not.toHaveBeenCalled()

  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  expect(setStaffActive).not.toHaveBeenCalled()
  expect(confirm).not.toHaveBeenCalled() // no browser popup
})

test('deactivates once the modal is confirmed', async () => {
  const user = userEvent.setup()
  renderAt('/staff')

  await user.click(await screen.findByRole('button', { name: 'Deactivate Aby Thomas' }))
  await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Deactivate' }))

  expect(setStaffActive).toHaveBeenCalledWith(5, false)
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
})

test('activates an inactive person straight away, without a modal', async () => {
  const user = userEvent.setup()
  renderAt('/staff')

  await user.click(await screen.findByRole('button', { name: 'Activate Fathima Rahman' }))

  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  expect(setStaffActive).toHaveBeenCalledWith(6, true)
})

test('uses the same modal on the details page', async () => {
  const user = userEvent.setup()
  renderAt('/staff/5')

  await user.click(await screen.findByRole('button', { name: 'Deactivate' }))
  expect(await screen.findByRole('alertdialog')).toBeInTheDocument()
  await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Deactivate' }))

  expect(setStaffActive).toHaveBeenCalledWith(5, false)
})

test('deletes a staff member from the list after confirmation', async () => {
  vi.mocked(deleteStaff).mockResolvedValue()
  const user = userEvent.setup()
  renderAt('/staff')

  await user.click(await screen.findByRole('button', { name: 'Delete Aby Thomas' }))
  expect(await screen.findByRole('alertdialog')).toBeInTheDocument()
  await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }))

  expect(deleteStaff).toHaveBeenCalledWith(5)
})

// --- The browser tab shows the name, not the number in the address -----------------

test('shows the person\'s name in the tab on their details page', async () => {
  renderAt('/staff/5')

  await screen.findByRole('heading', { name: 'Aby Thomas' })
  expect(document.title).toBe('Aby Thomas | Markaz IHRAM')
})

test('shows "Edit name" in the tab on the edit page', async () => {
  renderAt('/staff/5/edit')

  await screen.findByDisplayValue('Aby Thomas')
  expect(document.title).toBe('Edit Aby Thomas | Markaz IHRAM')
})

test('names the staff list in the tab', async () => {
  renderAt('/staff')

  await screen.findByRole('heading', { name: 'Aby Thomas' })
  expect(document.title).toBe('Staff | Markaz IHRAM')
})
