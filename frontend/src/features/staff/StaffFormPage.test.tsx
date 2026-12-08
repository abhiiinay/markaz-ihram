import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, expect, test, vi } from 'vitest'
import StaffFormPage from './StaffFormPage'
import StaffTypePage from './StaffTypePage'
import { createStaff, uploadStaffPhoto } from './api'

vi.mock('./api', () => ({
  createStaff: vi.fn(),
  getStaff: vi.fn(),
  updateStaff: vi.fn(),
  setStaffActive: vi.fn(),
  sendStaffPasswordReset: vi.fn(),
  uploadStaffPhoto: vi.fn(),
  deleteStaffPhoto: vi.fn(),
  getStaffCounts: vi.fn().mockResolvedValue({ total: 4, active: 4, inactive: 0, roles: { admin: 0, psychologist: 2, teacher: 2 } }),
}))

vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useMe: () => ({ data: { id: 1, name: 'Admin', role: 'admin' } }),
}))

function renderAt(path: string) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/staff/new" element={<StaffTypePage />} />
          <Route path="/staff/new/:type" element={<StaffFormPage />} />
          <Route path="/staff" element={<p>Staff list</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const renderPsychologistForm = () => renderAt('/staff/new/psychologist')

beforeEach(() => {
  vi.mocked(createStaff).mockReset()
  vi.mocked(uploadStaffPhoto).mockReset()
})

const created = {
  id: 2,
  name: 'Fathima Rahman',
  email: 'fathima@markaz.test',
  phone: null,
  gender: 'female' as const,
  role: 'psychologist' as const,
  designation: 'Counseling Psychologist',
  rci_crr_no: null,
  photo_url: null,
  qualifications: [],
  work_history: [],
  languages: [],
  is_active: true,
  last_login_at: null,
  created_at: null,
}

async function fillBasics(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Full name'), 'Fathima Rahman')
  await user.type(screen.getByLabelText('Email'), 'fathima@markaz.test')
  await user.selectOptions(screen.getByLabelText('Gender'), 'female')
  await user.type(screen.getByLabelText('Designation'), 'Counseling Psychologist')
}

// --- Choosing the kind of staff --------------------------------------------

test('first asks whether to add a psychologist or a teacher', async () => {
  const user = userEvent.setup()
  renderAt('/staff/new')

  expect(screen.getByRole('link', { name: /Counseling psychologist/ })).toBeInTheDocument()
  await user.click(screen.getByRole('link', { name: /Remedial teacher/ }))

  expect(await screen.findByRole('heading', { name: 'Add remedial teacher' })).toBeInTheDocument()
})

test('has no role dropdown, because the role comes from the choice', () => {
  renderPsychologistForm()

  expect(screen.getByRole('heading', { name: 'Add counseling psychologist' })).toBeInTheDocument()
  expect(screen.queryByLabelText('Role', { selector: 'select' })).not.toBeInTheDocument()
})

test('shows the RCI CRR number for a psychologist only', () => {
  renderPsychologistForm()
  expect(screen.getByLabelText('Rehabilitation Council of India (RCI) CRR No')).toBeInTheDocument()
})

test('does not show the RCI CRR number for a teacher', () => {
  renderAt('/staff/new/teacher')
  expect(screen.queryByLabelText('Rehabilitation Council of India (RCI) CRR No')).not.toBeInTheDocument()
  expect(screen.getByLabelText('Designation')).toBeInTheDocument()
})

test('sends an unknown type back to the choice', async () => {
  renderAt('/staff/new/admin')
  expect(await screen.findByText('Who are you adding?')).toBeInTheDocument()
})

// --- Validation ------------------------------------------------------------

test('shows what is missing and does not call the API', async () => {
  const user = userEvent.setup()
  renderPsychologistForm()

  await user.type(screen.getByLabelText('Phone'), '12345')
  await user.click(screen.getByRole('button', { name: 'Create account' }))

  expect(await screen.findByText('Enter a name')).toBeInTheDocument()
  expect(screen.getByText('Enter a valid email')).toBeInTheDocument()
  expect(screen.getByText('Enter 10 digits, or leave it empty')).toBeInTheDocument()
  expect(createStaff).not.toHaveBeenCalled()
})

test('asks for a designation, a qualification and a language, but not the work history', async () => {
  const user = userEvent.setup()
  renderPsychologistForm()

  await user.type(screen.getByLabelText('Full name'), 'Fathima Rahman')
  await user.type(screen.getByLabelText('Email'), 'fathima@markaz.test')
  await user.click(screen.getByRole('button', { name: 'Create account' }))

  expect(await screen.findByText('Choose the gender')).toBeInTheDocument()
  expect(screen.getByText('Enter the designation')).toBeInTheDocument()
  expect(screen.getByText('Add at least one qualification')).toBeInTheDocument()
  expect(screen.getByText('Choose at least one language')).toBeInTheDocument()
  expect(createStaff).not.toHaveBeenCalled()
})

test('rejects a job that ends before it starts', async () => {
  const user = userEvent.setup()
  renderPsychologistForm()

  await user.click(screen.getByRole('button', { name: 'Add job' }))
  await user.type(screen.getByLabelText('Organisation'), 'Care Clinic')
  await user.type(screen.getByLabelText('Role', { selector: 'input' }), 'Counsellor')
  await user.type(screen.getByLabelText('From year'), '2020')
  await user.type(screen.getByLabelText('To year'), '2018')
  await user.click(screen.getByRole('button', { name: 'Create account' }))

  expect(await screen.findByText('Cannot be before the start year')).toBeInTheDocument()
})

// --- Saving ----------------------------------------------------------------

test('creates a psychologist with the role set automatically', async () => {
  vi.mocked(createStaff).mockResolvedValue(created)
  const user = userEvent.setup()
  renderPsychologistForm()

  await fillBasics(user)
  await user.type(screen.getByLabelText('Rehabilitation Council of India (RCI) CRR No'), 'A12345')
  await user.click(screen.getByRole('button', { name: 'Add qualification' }))
  await user.type(screen.getByLabelText('Degree or course'), 'MSc Clinical Psychology')
  await user.type(screen.getByLabelText('Institution'), 'University of Calicut')
  await user.type(screen.getByLabelText('Year completed'), '2016')
  await user.click(screen.getByRole('button', { name: 'Add job' }))
  await user.type(screen.getByLabelText('Organisation'), 'Care Clinic')
  await user.type(screen.getByLabelText('Role', { selector: 'input' }), 'Counsellor')
  await user.type(screen.getByLabelText('From year'), '2017')
  await user.click(screen.getByLabelText('Malayalam'))
  await user.type(screen.getByLabelText('Another language'), 'Arabic{Enter}')
  await user.click(screen.getByRole('button', { name: 'Create account' }))

  expect(await screen.findByText('Staff list')).toBeInTheDocument()
  expect(createStaff).toHaveBeenCalledWith({
    name: 'Fathima Rahman',
    email: 'fathima@markaz.test',
    phone: null,
    address: null,
    gender: 'female',
    dob: null,
    role: 'psychologist',
    designation: 'Counseling Psychologist',
    rci_crr_no: 'A12345',
    qualifications: [{ degree: 'MSc Clinical Psychology', institution: 'University of Calicut', year: 2016 }],
    work_history: [{ organisation: 'Care Clinic', role: 'Counsellor', from_year: 2017, to_year: null }],
    languages: ['Malayalam', 'Arabic'],
  })
  expect(uploadStaffPhoto).not.toHaveBeenCalled()
})

test('creates a teacher without an RCI number', async () => {
  vi.mocked(createStaff).mockResolvedValue({ ...created, role: 'teacher' })
  const user = userEvent.setup()
  renderAt('/staff/new/teacher')

  await user.type(screen.getByLabelText('Full name'), 'Aby')
  await user.type(screen.getByLabelText('Email'), 'aby@markaz.test')
  await user.selectOptions(screen.getByLabelText('Gender'), 'male')
  await user.type(screen.getByLabelText('Designation'), 'Remedial Teacher')
  await user.click(screen.getByRole('button', { name: 'Add qualification' }))
  await user.type(screen.getByLabelText('Degree or course'), 'B.Ed')
  await user.type(screen.getByLabelText('Institution'), 'Calicut University')
  await user.type(screen.getByLabelText('Year completed'), '2015')
  await user.click(screen.getByLabelText('English'))
  await user.click(screen.getByRole('button', { name: 'Create account' }))

  expect(await screen.findByText('Staff list')).toBeInTheDocument()
  expect(createStaff).toHaveBeenCalledWith(
    expect.objectContaining({ role: 'teacher', gender: 'male', designation: 'Remedial Teacher', rci_crr_no: null }),
  )
})

test('uploads the chosen photo after the account is created', async () => {
  vi.mocked(createStaff).mockResolvedValue(created)
  vi.mocked(uploadStaffPhoto).mockResolvedValue(created)
  const user = userEvent.setup()
  renderPsychologistForm()

  await fillBasics(user)
  await user.click(screen.getByRole('button', { name: 'Add qualification' }))
  await user.type(screen.getByLabelText('Degree or course'), 'MSc')
  await user.type(screen.getByLabelText('Institution'), 'Calicut')
  await user.type(screen.getByLabelText('Year completed'), '2016')
  await user.click(screen.getByLabelText('English'))
  const photo = new File(['x'], 'me.png', { type: 'image/png' })
  await user.upload(screen.getByLabelText('Profile photo'), photo)
  await user.click(screen.getByRole('button', { name: 'Create account' }))

  expect(await screen.findByText('Staff list')).toBeInTheDocument()
  expect(uploadStaffPhoto).toHaveBeenCalledWith(2, photo)
})

test('refuses a photo that is not an image', async () => {
  const user = userEvent.setup({ applyAccept: false })
  renderPsychologistForm()

  await user.upload(screen.getByLabelText('Profile photo'), new File(['x'], 'cv.pdf', { type: 'application/pdf' }))

  expect(await screen.findByText('Choose a JPG, PNG or WebP image.')).toBeInTheDocument()
})
