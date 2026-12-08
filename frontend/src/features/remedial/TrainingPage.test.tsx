import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import TrainingPage from './TrainingPage'
import { addDay, completeTraining, getTraining, reopenTraining, saveSignature, updateDay, updateTraining } from './api'
import { renderAt, training } from './testing'
import type { Training } from './api'

const auth = vi.hoisted(() => ({ role: 'teacher' }))

vi.mock('./api', () => ({
  getTraining: vi.fn(),
  updateTraining: vi.fn(),
  completeTraining: vi.fn(),
  reopenTraining: vi.fn(),
  addDay: vi.fn(),
  updateDay: vi.fn(),
  saveSignature: vi.fn(),
  deleteSignature: vi.fn(),
}))

vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useMe: () => ({ data: { id: 7, name: 'Ustad Anwar', role: auth.role } }),
}))

const routes = [{ path: '/training/:id', element: <TrainingPage /> }]
const open = (record: Training = training) => {
  vi.mocked(getTraining).mockResolvedValue(record)
  return renderAt('/training/31', routes)
}

beforeEach(() => {
  auth.role = 'teacher'
  for (const fn of [getTraining, updateTraining, completeTraining, reopenTraining, addDay, updateDay]) vi.mocked(fn).mockReset()
})

const withDays = (days: number): Training => ({
  ...training,
  days: Array.from({ length: days }, (_, i) => ({ day_no: i + 1, entry_date: `2026-12-0${i + 1}`, note: `Note for day ${i + 1}` })),
})

// --- The diary: only Day 1, then "+ Add day" -------------------------------

test('starts with only Day 1 on offer and links to Save as PDF', async () => {
  open()

  expect(await screen.findByLabelText('Diary note for day 1')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Save as PDF' })).toHaveAttribute('href', '/training/31/print')
  expect(screen.queryByLabelText('Diary note for day 2')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Add day/ })).not.toBeInTheDocument()
})

test('saves Day 1 with the date the teacher chose, then offers + Add day 2', async () => {
  vi.mocked(addDay).mockResolvedValue(withDays(1))
  const user = userEvent.setup()
  open()

  const date = await screen.findByLabelText('Date of day 1')
  await user.clear(date)
  await user.type(date, '2026-12-01')
  await user.type(screen.getByLabelText('Diary note for day 1'), 'Note for day 1')
  await user.click(screen.getByRole('button', { name: 'Save day 1' }))

  expect(await screen.findByText('Note for day 1')).toBeInTheDocument()
  expect(addDay).toHaveBeenCalledWith(31, { entry_date: '2026-12-01', note: 'Note for day 1' })
  expect(screen.queryByLabelText('Diary note for day 1')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: '+ Add day 2' })).toBeInTheDocument()
})

test('each + Add day opens the next day, as many as needed', async () => {
  vi.mocked(addDay).mockResolvedValue(withDays(4))
  const user = userEvent.setup()
  open(withDays(3))

  await user.click(await screen.findByRole('button', { name: '+ Add day 4' }))
  expect(screen.getByLabelText('Diary note for day 4')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Add day/ })).not.toBeInTheDocument()

  await user.type(screen.getByLabelText('Diary note for day 4'), 'Note for day 4')
  await user.click(screen.getByRole('button', { name: 'Save day 4' }))

  expect(await screen.findByRole('button', { name: '+ Add day 5' })).toBeInTheDocument()
  expect(addDay).toHaveBeenCalledWith(31, expect.objectContaining({ note: 'Note for day 4' }))
})

test('a new day needs a note, and can be cancelled', async () => {
  const user = userEvent.setup()
  open(withDays(1))

  await user.click(await screen.findByRole('button', { name: '+ Add day 2' }))
  await user.click(screen.getByRole('button', { name: 'Save day 2' }))
  expect(await screen.findByText('Write what was done on this day')).toBeInTheDocument()
  expect(addDay).not.toHaveBeenCalled()

  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(screen.getByRole('button', { name: '+ Add day 2' })).toBeInTheDocument()
})

test('a saved day can be edited', async () => {
  vi.mocked(updateDay).mockResolvedValue({ ...withDays(1), days: [{ day_no: 1, entry_date: '2026-12-01', note: 'Better note' }] })
  const user = userEvent.setup()
  open(withDays(1))

  await user.click(await screen.findByRole('button', { name: 'Edit day 1' }))
  const note = screen.getByLabelText('Diary note for day 1')
  await user.clear(note)
  await user.type(note, 'Better note')
  await user.click(screen.getByRole('button', { name: 'Save day 1' }))

  expect(await screen.findByText('Better note')).toBeInTheDocument()
  expect(updateDay).toHaveBeenCalledWith(31, 1, { entry_date: '2026-12-01', note: 'Better note' })
})

// --- The two forms around the diary ---------------------------------------

test('a language has reading, copying and writing; arithmetic has one box', async () => {
  const { unmount } = open()
  expect(await screen.findByLabelText('Reading (day of registration)')).toBeInTheDocument()
  expect(screen.getByLabelText('Copying (post-remedial report, last day)')).toBeInTheDocument()
  unmount()

  open({ ...training, subject: 'arithmetic' })
  expect(await screen.findByLabelText('Assessment on the day of registration')).toBeInTheDocument()
  expect(screen.getByLabelText('Post-remedial report on the last day')).toBeInTheDocument()
  expect(screen.queryByLabelText('Reading (day of registration)')).not.toBeInTheDocument()
})

test('saving the registration sends only that group, and stays off until something changes', async () => {
  vi.mocked(updateTraining).mockResolvedValue({ ...training, diagnosis: 'Dyslexia suspected' })
  const user = userEvent.setup()
  open({ ...training, baseline_reading: 'Reads letters only' })

  const registration = within(await screen.findByRole('group', { name: 'Registration' }))
  expect(registration.getByLabelText('Reading (day of registration)')).toHaveValue('Reads letters only')
  expect(registration.getByRole('button', { name: 'Save' })).toBeDisabled()

  await user.type(registration.getByLabelText('Diagnosis'), 'Dyslexia suspected')
  await user.click(registration.getByRole('button', { name: 'Save' }))

  expect(await registration.findByText('Saved.')).toBeInTheDocument()
  const sent = vi.mocked(updateTraining).mock.calls[0]
  expect(sent[0]).toBe(31)
  expect(sent[1]).toMatchObject({ started_on: '2026-12-05', diagnosis: 'Dyslexia suspected', baseline_reading: 'Reads letters only', complaints_at_registration: null })
  expect(sent[1]).not.toHaveProperty('remarks')
})

// --- Finishing ----------------------------------------------------------------

test('teacher submits for review after confirmation, and admin accepts with signature', async () => {
  vi.mocked(completeTraining).mockResolvedValue({ ...training, status: 'review' })
  const user = userEvent.setup()
  open(withDays(1))

  await user.click(await screen.findByRole('button', { name: 'Complete training' }))
  const dialog = await screen.findByRole('alertdialog')
  expect(completeTraining).not.toHaveBeenCalled()
  await user.click(within(dialog).getByRole('button', { name: 'Submit for review' }))

  expect(await screen.findByRole('status')).toHaveTextContent(/Submitted for admin review/)
  expect(completeTraining).toHaveBeenCalledWith(31, undefined)
  expect(screen.queryByRole('button', { name: 'Save day 2' })).not.toBeInTheDocument()

  // Admin opens a training in review and accepts it with their signature.
  auth.role = 'admin'
  vi.mocked(completeTraining).mockResolvedValue({ ...training, status: 'completed', completed_at: '2026-12-06T10:00:00+05:30' })
  open({ ...withDays(1), status: 'review' })

  await user.click(await screen.findByRole('button', { name: 'Accept & complete' }))
  const acceptDialog = await screen.findByRole('dialog', { name: 'Accept & complete training' })
  const nameInput = within(acceptDialog).getByLabelText('Admin name')
  await user.clear(nameInput)
  await user.type(nameInput, 'Admin Chief')
  await user.click(within(acceptDialog).getByRole('button', { name: 'Accept & complete' }))

  expect(completeTraining).toHaveBeenLastCalledWith(31, { signer_name: 'Admin Chief', signature: expect.any(Blob) })
})

test('shows the reason when completing is refused', async () => {
  vi.mocked(completeTraining).mockRejectedValue({
    isAxiosError: true,
    response: { status: 422, data: { message: 'Add at least one diary day before completing the training.', errors: { status: ['Add at least one diary day before completing the training.'] } } },
  })
  const user = userEvent.setup()
  open()

  await user.click(await screen.findByRole('button', { name: 'Complete training' }))
  await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Submit for review' }))

  expect((await screen.findAllByText(/Add at least one diary day/)).length).toBeGreaterThan(0)
})

const completed: Training = { ...withDays(2), status: 'completed', completed_at: '2026-12-06T10:00:00+05:30' }

test('a completed training is read-only', async () => {
  open(completed)

  expect(await screen.findByText(/This training is completed/)).toBeInTheDocument()
  expect(screen.getByText('Note for day 2')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Add day/ })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Edit day/ })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
  expect(screen.getByLabelText('Diagnosis')).toBeDisabled()
  expect(screen.queryByRole('button', { name: 'Reopen' })).not.toBeInTheDocument() // the admin only
})

test('only the admin can reopen a completed training', async () => {
  auth.role = 'admin'
  vi.mocked(reopenTraining).mockResolvedValue({ ...training })
  const user = userEvent.setup()
  open(completed)

  await user.click(await screen.findByRole('button', { name: 'Reopen' }))
  expect(await screen.findByText('Training reopened.')).toBeInTheDocument()
  expect(reopenTraining).toHaveBeenCalledWith(31)
})

// --- Signatures --------------------------------------------------------------

test('shows only remediator and parent signature slots, and lets the user sign by typing a name', async () => {
  vi.mocked(saveSignature).mockResolvedValue(training)
  const user = userEvent.setup()
  open()

  const signatures = within(await screen.findByRole('group', { name: 'Signatures' }))
  expect(signatures.getByRole('button', { name: 'Sign as Therapist / Remediator' })).toBeInTheDocument()
  expect(signatures.getByRole('button', { name: 'Sign as Parent' })).toBeInTheDocument()
  expect(signatures.queryByText('Chief Remediator')).not.toBeInTheDocument()
  expect(signatures.queryByText('Coordinator')).not.toBeInTheDocument()
  expect(signatures.queryByText('Head of the Department')).not.toBeInTheDocument()

  await user.click(signatures.getByRole('button', { name: 'Sign as Parent' }))
  const input = signatures.getByLabelText('Name of the parent')
  await user.clear(input)
  await user.type(input, 'Abdul Rahman')
  await user.click(signatures.getByRole('button', { name: 'Save signature' }))

  expect(saveSignature).toHaveBeenCalledWith(31, 'parent', 'Abdul Rahman', expect.any(Blob))
})

test('shows a signature that has been given, with who signed and a way to sign again', async () => {
  open({
    ...training,
    signatures: {
      ...training.signatures,
      parent: { signer_name: 'Abdul Rahman', signed_at: '2026-12-05T10:00:00+05:30', signed_by: 'Ustad Anwar', image_url: '/api/remedial/training/31/signatures/parent?v=1' },
    },
  })

  const image = await screen.findByRole('img', { name: 'Parent signature' })
  expect(image).toHaveAttribute('src', '/api/remedial/training/31/signatures/parent?v=1')
  expect(screen.getByText(/Abdul Rahman/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Sign again as Parent' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Remove Parent signature' })).toBeInTheDocument()
})

test('opening the signature box suggests the teacher\'s and the guardian\'s names', async () => {
  const user = userEvent.setup()
  open()

  await user.click(await screen.findByRole('button', { name: 'Sign as Parent' }))
  expect(screen.getByLabelText('Name of the parent')).toHaveValue('Abdul Rahman')
  await user.click(screen.getByRole('button', { name: 'Cancel' }))

  await user.click(screen.getByRole('button', { name: 'Sign as Therapist / Remediator' }))
  expect(screen.getByLabelText('Name of the therapist / remediator')).toHaveValue('Ustad Anwar')
})
