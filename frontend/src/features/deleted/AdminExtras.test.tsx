import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, expect, test, vi } from 'vitest'
import CounselingClientPage from '@/features/counseling/CounselingClientPage'
import AssessmentPage from '@/features/remedial/AssessmentPage'
import TrainingPage from '@/features/remedial/TrainingPage'
import DeletedRecordsPage from './DeletedRecordsPage'
import { deleteClient, getClient, listSessions, setClientStatus, type Client } from '@/features/counseling/api'
import {
  assignStudent,
  deleteStudent,
  deleteTraining,
  discontinueTraining,
  getAssessment,
  getTraining,
  listTeachers,
} from '@/features/remedial/api'
import { assessment, training } from '@/features/remedial/testing'
import { listDeleted, restoreDeleted } from './api'

const auth = vi.hoisted(() => ({ id: 1, name: 'Admin', role: 'admin' }))
vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useMe: () => ({ data: auth }),
}))

vi.mock('@/features/counseling/api', () => ({
  getClient: vi.fn(),
  listSessions: vi.fn(),
  setClientStatus: vi.fn(),
  deleteClient: vi.fn(),
}))

vi.mock('@/features/remedial/api', () => ({
  getAssessment: vi.fn(),
  listTeachers: vi.fn(),
  assignStudent: vi.fn(),
  deleteStudent: vi.fn(),
  startTraining: vi.fn(),
  getTraining: vi.fn(),
  updateTraining: vi.fn(),
  completeTraining: vi.fn(),
  reopenTraining: vi.fn(),
  discontinueTraining: vi.fn(),
  deleteTraining: vi.fn(),
  addDay: vi.fn(),
  updateDay: vi.fn(),
  saveSignature: vi.fn(),
  deleteSignature: vi.fn(),
}))

vi.mock('./api', () => ({
  listDeleted: vi.fn(),
  restoreDeleted: vi.fn(),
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
  next_followup_on: '2026-12-10',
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

const renderAt = (path: string) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/counseling/:id" element={<CounselingClientPage />} />
          <Route path="/counseling" element={<p>Counseling list</p>} />
          <Route path="/assessments/:id" element={<AssessmentPage />} />
          <Route path="/assessments" element={<p>Assessments list</p>} />
          <Route path="/training/:id" element={<TrainingPage />} />
          <Route path="/training" element={<p>Training list</p>} />
          <Route path="/deleted" element={<DeletedRecordsPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )

beforeEach(() => {
  auth.role = 'admin'
  vi.mocked(getClient).mockReset().mockResolvedValue(client)
  vi.mocked(listSessions).mockReset().mockResolvedValue([])
  vi.mocked(setClientStatus).mockReset().mockResolvedValue({ ...client, status: 'closed', next_followup_on: null })
  vi.mocked(deleteClient).mockReset().mockResolvedValue()
  vi.mocked(getAssessment).mockReset().mockResolvedValue(assessment)
  vi.mocked(listTeachers).mockReset().mockResolvedValue([
    { id: 7, name: 'Ustad Anwar' },
    { id: 8, name: 'Ms. Fathima Nazeera' },
  ])
  vi.mocked(assignStudent).mockReset().mockResolvedValue({
    ...assessment.student,
    teacher: { id: 8, name: 'Ms. Fathima Nazeera' },
  })
  vi.mocked(deleteStudent).mockReset().mockResolvedValue()
  vi.mocked(getTraining).mockReset().mockResolvedValue(training)
  vi.mocked(discontinueTraining).mockReset().mockResolvedValue({
    ...training,
    status: 'discontinued',
    discontinued_reason: 'Left school',
    discontinued_at: '2026-12-07T15:00:00+05:30',
  })
  vi.mocked(deleteTraining).mockReset().mockResolvedValue()
  vi.mocked(listDeleted).mockReset().mockResolvedValue([
    {
      id: 5,
      type: 'counseling-clients',
      number: 'CN-2026-0005',
      name: 'Aisha',
      deleted_at: '2026-12-07T15:00:00+05:30',
      deleted_by: 'Admin',
      reason: 'Duplicate entry',
    },
  ])
  vi.mocked(restoreDeleted).mockReset().mockResolvedValue()
})

test('CounselingClientPage supports closing a case and admin delete with reason', async () => {
  const user = userEvent.setup()
  renderAt('/counseling/5')

  await user.click(await screen.findByRole('button', { name: 'Close case' }))
  const confirmButtons = screen.getAllByRole('button', { name: 'Close case' })
  await user.click(confirmButtons[confirmButtons.length - 1])
  expect(setClientStatus).toHaveBeenCalledWith(5, 'closed')

  await user.click(screen.getByRole('button', { name: 'Delete' }))
  expect(screen.getByText('Delete CN-2026-0005?')).toBeInTheDocument()
  await user.type(screen.getByLabelText('Reason'), 'Duplicate record')
  const deleteButtons = screen.getAllByRole('button', { name: 'Delete' })
  await user.click(deleteButtons[deleteButtons.length - 1])
  expect(deleteClient).toHaveBeenCalledWith(5, 'Duplicate record')
  expect(await screen.findByText('Counseling list')).toBeInTheDocument()
})

test('AssessmentPage lets admin reassign a student and delete with reason', async () => {
  const user = userEvent.setup()
  renderAt('/assessments/11')

  await user.click(await screen.findByRole('button', { name: 'Reassign' }))
  await user.selectOptions(screen.getByLabelText('New teacher'), '8')
  await user.click(screen.getByRole('button', { name: 'Save' }))

  expect(assignStudent).toHaveBeenCalledWith(assessment.student.id, 8)
  expect(await screen.findByText(/Reassigned .* to Ms\. Fathima Nazeera/)).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Delete' }))
  expect(screen.getByText(`Delete ${assessment.student.reg_no}?`)).toBeInTheDocument()
  await user.type(screen.getByLabelText('Reason'), 'Withdrawn')
  const deleteButtons = screen.getAllByRole('button', { name: 'Delete' })
  await user.click(deleteButtons[deleteButtons.length - 1])
  expect(deleteStudent).toHaveBeenCalledWith(assessment.student.id, 'Withdrawn')
})

test('TrainingPage supports discontinuing with reason and shows discontinued banner', async () => {
  const user = userEvent.setup()
  renderAt('/training/31')

  await user.click(await screen.findByRole('button', { name: 'Discontinue' }))
  await user.type(screen.getByLabelText('Reason'), 'Left school')
  const discontinueButtons = screen.getAllByRole('button', { name: 'Discontinue' })
  await user.click(discontinueButtons[discontinueButtons.length - 1])

  expect(discontinueTraining).toHaveBeenCalledWith(31, 'Left school')
  expect(await screen.findByText(/Discontinued on .* Reason: Left school/)).toBeInTheDocument()
})

test('DeletedRecordsPage switches tabs and restores a deleted record', async () => {
  const user = userEvent.setup()
  renderAt('/deleted')

  expect(await screen.findByText(/CN-2026-0005/)).toBeInTheDocument()
  expect(screen.getByText(/Reason: Duplicate entry/)).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Restore' }))
  expect(restoreDeleted).toHaveBeenCalledWith('counseling-clients', 5)
  expect(await screen.findByText('Restored Aisha.')).toBeInTheDocument()

  await user.click(screen.getByRole('tab', { name: 'Training records' }))
  expect(listDeleted).toHaveBeenCalledWith('training-records')
})

