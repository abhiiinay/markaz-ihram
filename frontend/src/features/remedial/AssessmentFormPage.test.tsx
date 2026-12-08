import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import AssessmentFormPage from './AssessmentFormPage'
import AssessmentPage from './AssessmentPage'
import { createAssessment, getAssessment, getStudent, listTeachers, updateAssessment } from './api'
import { assessment, renderAt, student } from './testing'

const auth = vi.hoisted(() => ({ role: 'teacher' }))

vi.mock('./api', () => ({
  createAssessment: vi.fn(),
  updateAssessment: vi.fn(),
  getAssessment: vi.fn(),
  getStudent: vi.fn(),
  listTeachers: vi.fn(),
  startTraining: vi.fn(),
}))

vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useMe: () => ({ data: { id: 1, name: 'Someone', role: auth.role } }),
}))

const routes = [
  { path: '/assessments/new', element: <AssessmentFormPage /> },
  { path: '/assessments/:id/edit', element: <AssessmentFormPage /> },
  { path: '/assessments/:id', element: <AssessmentPage /> },
]

beforeEach(() => {
  auth.role = 'teacher'
  for (const fn of [createAssessment, updateAssessment, getAssessment, getStudent, listTeachers]) vi.mocked(fn).mockReset()
  vi.mocked(listTeachers).mockResolvedValue([{ id: 7, name: 'Ustad Anwar' }])
  vi.mocked(getAssessment).mockResolvedValue(assessment)
})

async function fillStudent(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Name'), 'Aysha Fida')
  await user.selectOptions(screen.getByLabelText('Gender'), 'female')
  await user.type(screen.getByLabelText('Age'), '9')
  await user.type(screen.getByLabelText('Father / Guardian'), 'Abdul Rahman')
  await user.type(screen.getByLabelText('Contact number'), '9876543210')
}

test('follows the paper form: details, history, each subject, impression, consent', () => {
  renderAt('/assessments/new', routes)

  for (const title of ['Interview', 'Student details', 'Developmental history', 'Arabic', 'Malayalam', 'English', 'Arithmetic', 'Impression and plan', 'Consent']) {
    expect(screen.getByRole('group', { name: title })).toBeInTheDocument()
  }
})

test('every subject, arithmetic included, has its own "needs remedial" tick', () => {
  renderAt('/assessments/new', routes)

  for (const subject of ['Arabic', 'Malayalam', 'English', 'Arithmetic']) {
    expect(screen.getByRole('checkbox', { name: `${subject} needs remedial` })).not.toBeChecked()
  }
  // Languages have four boxes; arithmetic has one.
  expect(screen.getByLabelText('Arabic reading')).toBeInTheDocument()
  expect(screen.getByLabelText('Arabic copy writing')).toBeInTheDocument()
  expect(screen.getByLabelText('English current status')).toBeInTheDocument()
  expect(screen.getByLabelText('Arithmetic findings')).toBeInTheDocument()
  expect(screen.queryByLabelText('Arithmetic reading')).not.toBeInTheDocument()
})

test('shows what is missing and does not call the API', async () => {
  const user = userEvent.setup()
  renderAt('/assessments/new', routes)

  await user.type(screen.getByLabelText('Contact number'), '12345')
  await user.click(screen.getByRole('button', { name: 'Save assessment' }))

  expect(await screen.findByText("Enter the student's name")).toBeInTheDocument()
  expect(screen.getByText('Choose a gender')).toBeInTheDocument()
  expect(screen.getByText("Enter the father or guardian's name")).toBeInTheDocument()
  expect(screen.getByText('Enter 10 digits')).toBeInTheDocument()
  expect(screen.getByText("Record the parent or guardian's consent first")).toBeInTheDocument()
  expect(createAssessment).not.toHaveBeenCalled()
})

test('saves a new assessment with the ticked subjects and the consent', async () => {
  vi.mocked(createAssessment).mockResolvedValue(assessment)
  const user = userEvent.setup()
  renderAt('/assessments/new', routes)

  await fillStudent(user)
  expect(screen.queryByText('Optional')).not.toBeInTheDocument()
  await user.click(screen.getByRole('checkbox', { name: 'Arabic needs remedial' }))
  expect(screen.getByLabelText('Language for remedial')).toHaveValue('Arabic')
  await user.type(screen.getByLabelText('Arabic reading'), 'Reads letters only')
  await user.click(screen.getByRole('checkbox', { name: 'Arithmetic needs remedial' }))
  await user.type(screen.getByLabelText('Arithmetic findings'), 'Cannot carry over')
  await user.click(screen.getByRole('checkbox', { name: /agrees to this child's records/ }))
  await user.type(screen.getByLabelText('Consent given by'), 'Abdul Rahman')
  await user.click(screen.getByRole('button', { name: 'Save assessment' }))

  expect(await screen.findByRole('heading', { name: 'Aysha Fida' })).toBeInTheDocument()
  expect(createAssessment).toHaveBeenCalledTimes(1)
  const sent = vi.mocked(createAssessment).mock.calls[0][0]
  expect(sent).toMatchObject({
    student: { name: 'Aysha Fida', gender: 'female', age: 9, guardian_name: 'Abdul Rahman', phone: '9876543210', dob: null },
    consent: true,
    consent_name: 'Abdul Rahman',
    results: {
      arabic: { needs_remedial: true, reading: 'Reads letters only', writing: null },
      malayalam: { needs_remedial: false },
      english: { needs_remedial: false },
      arithmetic: { needs_remedial: true, current_status: 'Cannot carry over' },
    },
  })
  expect(sent).not.toHaveProperty('teacher_id')
  expect(sent).not.toHaveProperty('student_id')
  // Arithmetic has no reading box to send.
  expect(sent.results.arithmetic).not.toHaveProperty('reading')
})

test('makes the admin choose the teacher', async () => {
  auth.role = 'admin'
  vi.mocked(createAssessment).mockResolvedValue(assessment)
  const user = userEvent.setup()
  renderAt('/assessments/new', routes)

  await fillStudent(user)
  await user.click(screen.getByRole('checkbox', { name: /agrees to this child's records/ }))
  await user.type(screen.getByLabelText('Consent given by'), 'Abdul Rahman')
  await user.click(screen.getByRole('button', { name: 'Save assessment' }))
  expect(await screen.findByText('Choose a teacher')).toBeInTheDocument()
  expect(createAssessment).not.toHaveBeenCalled()

  await user.selectOptions(await screen.findByLabelText('Teacher'), '7')
  await user.click(screen.getByRole('button', { name: 'Save assessment' }))

  expect(await screen.findByRole('heading', { name: 'Aysha Fida' })).toBeInTheDocument()
  expect(vi.mocked(createAssessment).mock.calls[0][0].teacher_id).toBe(7)
})

test('assessing a student again fills their details and skips the consent', async () => {
  vi.mocked(getStudent).mockResolvedValue(student)
  vi.mocked(createAssessment).mockResolvedValue(assessment)
  const user = userEvent.setup()
  renderAt('/assessments/new?student=4', routes)

  expect(await screen.findByDisplayValue('Aysha Fida')).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Assess Aysha Fida again' })).toBeInTheDocument()
  expect(screen.queryByRole('group', { name: 'Consent' })).not.toBeInTheDocument()

  await user.click(screen.getByRole('checkbox', { name: 'English needs remedial' }))
  await user.click(screen.getByRole('button', { name: 'Save assessment' }))

  expect(await screen.findByRole('heading', { name: 'Aysha Fida' })).toBeInTheDocument()
  const sent = vi.mocked(createAssessment).mock.calls[0][0]
  expect(sent.student_id).toBe(4)
  expect(sent).not.toHaveProperty('consent')
  expect(sent.results.english.needs_remedial).toBe(true)
})

test('editing opens filled in and saves to the same assessment', async () => {
  vi.mocked(updateAssessment).mockResolvedValue(assessment)
  const user = userEvent.setup()
  renderAt('/assessments/11/edit', routes)

  expect(await screen.findByDisplayValue('Weak in Arabic.')).toBeInTheDocument()
  expect(screen.getByRole('checkbox', { name: 'Arabic needs remedial' })).toBeChecked()
  expect(screen.getByRole('checkbox', { name: 'Malayalam needs remedial' })).not.toBeChecked()
  expect(screen.queryByRole('group', { name: 'Consent' })).not.toBeInTheDocument()

  await user.type(screen.getByLabelText('Impression'), ' Also slow in English.')
  await user.click(screen.getByRole('button', { name: 'Save changes' }))

  expect(await screen.findByRole('heading', { name: 'Aysha Fida' })).toBeInTheDocument()
  expect(updateAssessment).toHaveBeenCalledWith(11, expect.objectContaining({ impression: 'Weak in Arabic. Also slow in English.' }))
})

test('puts a server error under the right field', async () => {
  vi.mocked(createAssessment).mockRejectedValue({
    isAxiosError: true,
    response: { status: 422, data: { message: 'invalid', errors: { 'student.phone': ['The contact number is already used.'] } } },
  })
  const user = userEvent.setup()
  renderAt('/assessments/new', routes)

  await fillStudent(user)
  await user.click(screen.getByRole('checkbox', { name: /agrees to this child's records/ }))
  await user.type(screen.getByLabelText('Consent given by'), 'Abdul Rahman')
  await user.click(screen.getByRole('button', { name: 'Save assessment' }))

  expect(await screen.findByText('The contact number is already used.')).toBeInTheDocument()
  const phone = screen.getByLabelText('Contact number')
  expect(within(phone.closest('div')!).getByText('The contact number is already used.')).toBeInTheDocument()
})
