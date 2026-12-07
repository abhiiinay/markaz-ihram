import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import TrainingPage from './TrainingPage'
import { addDay, completeTraining, getTraining, reopenTraining, updateDay, updateTraining } from './api'
import { renderAt, student, training } from './testing'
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

test('starts with only Day 1 on offer', async () => {
  open()

  expect(await screen.findByLabelText('Diary note for day 1')).toBeInTheDocument()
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

// --- The paper's order and headings ----------------------------------------

test('lays the record out page by page, in the order of the paper Training Record', async () => {
  open()

  await screen.findByRole('region', { name: 'Summary' })
  expect(screen.getAllByRole('region').map((r) => r.getAttribute('aria-label'))).toEqual([
    'Training Record',
    'Details',
    'Summary',
    'Assessment on the day of registration',
    'Therapeutic Diary',
    'Post Remedial Report on last Day',
    'Remarks and signatures',
    'Feedback',
  ])
  for (const heading of ['Training Record', 'SUMMARY', 'ASSESSMENT ON THE DAY OF REGISTRATION', 'Therapeutic Diary', 'Post Remedial Report on last Day', 'Demographic Data']) {
    expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument()
  }
})

test('fills the demographic data in from the assessment, with the teacher as consultant', async () => {
  open()

  const details = within(await screen.findByRole('region', { name: 'Details' }))
  expect(details.getByText('Karanthur')).toBeInTheDocument()
  expect(details.getByText('Abdul Rahman')).toBeInTheDocument()
  expect(details.getByText('Class 4')).toBeInTheDocument()
  expect(details.getByText('9876543210')).toBeInTheDocument()
  expect(details.getByText('Female')).toBeInTheDocument()
  expect(details.getByText('Ustad Anwar')).toBeInTheDocument()
  expect(details.getAllByText(student.name).length).toBeGreaterThan(0)
  // Not typed again here: they belong to the assessment.
  expect(details.queryByLabelText('Place')).not.toBeInTheDocument()
})

test('a language has reading, copying and writing; arithmetic has one box', async () => {
  const { unmount } = open()
  expect(await screen.findByLabelText('Reading on the day of registration')).toBeInTheDocument()
  expect(screen.getByLabelText('Copying on the last day')).toBeInTheDocument()
  unmount()

  open({ ...training, subject: 'arithmetic' })
  expect(await screen.findByLabelText('Arithmetic on the day of registration')).toBeInTheDocument()
  expect(screen.getByLabelText('Arithmetic on the last day')).toBeInTheDocument()
  expect(screen.queryByLabelText('Reading on the day of registration')).not.toBeInTheDocument()
})

test('each page saves on its own, and its Save stays off until something changes', async () => {
  vi.mocked(updateTraining).mockResolvedValue({ ...training, therapies_administered: 'Phonics games' })
  const user = userEvent.setup()
  open({ ...training, complaints_at_registration: 'Cannot read Arabic letters' })

  const summary = within(await screen.findByRole('form', { name: 'Summary' }))
  expect(summary.getByLabelText('Complaints presented at the time of registration')).toHaveValue('Cannot read Arabic letters')
  expect(summary.getByRole('button', { name: 'Save summary' })).toBeDisabled()

  await user.type(summary.getByLabelText('Therapies administered'), 'Phonics games')
  await user.click(summary.getByRole('button', { name: 'Save summary' }))

  expect(await summary.findByText('Saved.')).toBeInTheDocument()
  const sent = vi.mocked(updateTraining).mock.calls[0]
  expect(sent[0]).toBe(31)
  expect(sent[1]).toMatchObject({
    started_on: '2026-12-05',
    complaints_at_registration: 'Cannot read Arabic letters',
    therapies_administered: 'Phonics games',
    improvements: null,
  })
  expect(sent[1]).not.toHaveProperty('remarks')
  expect(sent[1]).not.toHaveProperty('diagnosis')
})

// --- The admin reads first, with Edit above ---------------------------------

test('the admin sees the record read-only, with Edit at the top', async () => {
  auth.role = 'admin'
  open({ ...withDays(1), diagnosis: 'Dyslexia suspected', improvements: 'Reads two-letter words' })

  expect(await screen.findByText('Dyslexia suspected')).toBeInTheDocument()
  expect(screen.getByText('Reads two-letter words')).toBeInTheDocument()
  expect(screen.getByText('Note for day 1')).toBeInTheDocument()
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Add day/ })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Sign/ })).not.toBeInTheDocument()

  const edit = screen.getByRole('button', { name: 'Edit' })
  // Above the record's first page.
  expect(edit.compareDocumentPosition(screen.getByRole('region', { name: 'Training Record' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
})

test('Edit opens the boxes for typing, and Done editing closes them again', async () => {
  auth.role = 'admin'
  const user = userEvent.setup()
  open({ ...training, diagnosis: 'Dyslexia suspected' })

  await user.click(await screen.findByRole('button', { name: 'Edit' }))
  expect(screen.getByLabelText('Diagnosis')).toHaveValue('Dyslexia suspected')
  expect(screen.getByRole('button', { name: 'Sign as Chief Remediator' })).toBeInTheDocument()

  await user.click(screen.getAllByRole('button', { name: 'Done editing' })[0])
  expect(screen.queryByLabelText('Diagnosis')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument()
})

test('Done editing warns before dropping typing that was not saved', async () => {
  auth.role = 'admin'
  const user = userEvent.setup()
  open()

  await user.click(await screen.findByRole('button', { name: 'Edit' }))
  await user.type(screen.getByRole('textbox', { name: 'Remarks' }), 'Half a sentence')
  await user.click(screen.getAllByRole('button', { name: 'Done editing' })[0])

  const dialog = await screen.findByRole('alertdialog')
  expect(dialog).toHaveTextContent('Remarks')
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  expect(screen.getByRole('textbox', { name: 'Remarks' })).toHaveValue('Half a sentence')

  await user.click(screen.getAllByRole('button', { name: 'Done editing' })[0])
  await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Discard changes' }))
  expect(screen.queryByText('Half a sentence')).not.toBeInTheDocument()
  expect(updateTraining).not.toHaveBeenCalled()
})

test('a teacher opens the record ready to fill in, and can switch to the read-only view', async () => {
  const user = userEvent.setup()
  open()

  expect(await screen.findByLabelText('Diagnosis')).toBeInTheDocument()
  await user.click(screen.getAllByRole('button', { name: 'Done editing' })[0])
  expect(screen.queryByLabelText('Diagnosis')).not.toBeInTheDocument()
})

// --- Finishing ----------------------------------------------------------------

test('completes the training after a confirmation', async () => {
  vi.mocked(completeTraining).mockResolvedValue({ ...training, status: 'completed', completed_at: '2026-12-06T10:00:00+05:30' })
  const user = userEvent.setup()
  open(withDays(1))

  await user.click(await screen.findByRole('button', { name: 'Complete training' }))
  const dialog = await screen.findByRole('alertdialog')
  expect(completeTraining).not.toHaveBeenCalled()
  await user.click(within(dialog).getByRole('button', { name: 'Complete training' }))

  expect(await screen.findByText('Training completed. The diary and reports are now locked.')).toBeInTheDocument()
  expect(completeTraining).toHaveBeenCalledWith(31)
  expect(screen.queryByRole('button', { name: 'Save day 2' })).not.toBeInTheDocument()
})

test('shows the reason when completing is refused', async () => {
  vi.mocked(completeTraining).mockRejectedValue({
    isAxiosError: true,
    response: { status: 422, data: { message: 'Add at least one diary day before completing the training.', errors: { status: ['Add at least one diary day before completing the training.'] } } },
  })
  const user = userEvent.setup()
  open()

  await user.click(await screen.findByRole('button', { name: 'Complete training' }))
  await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Complete training' }))

  expect((await screen.findAllByText(/Add at least one diary day/)).length).toBeGreaterThan(0)
})

const completed: Training = { ...withDays(2), status: 'completed', completed_at: '2026-12-06T10:00:00+05:30' }

test('a completed training is read-only, with no Edit', async () => {
  open(completed)

  expect(await screen.findByText(/This training is completed/)).toBeInTheDocument()
  expect(screen.getByText('Note for day 2')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Add day/ })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Edit/ })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /^Save/ })).not.toBeInTheDocument()
  expect(screen.queryByLabelText('Diagnosis')).not.toBeInTheDocument()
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

test('a teacher signs for themselves and the parent, but the supervisors sign through the admin', async () => {
  open()

  expect(await screen.findByRole('button', { name: 'Sign as Therapist / Remediator' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Sign as Parent' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Sign as Chief Remediator' })).not.toBeInTheDocument()
  expect(screen.getAllByText('Signed through the admin.')).toHaveLength(3)
})

test('the admin can sign every line once editing', async () => {
  auth.role = 'admin'
  const user = userEvent.setup()
  open()

  await user.click(await screen.findByRole('button', { name: 'Edit' }))
  for (const label of ['Therapist / Remediator', 'Parent', 'Chief Remediator', 'Coordinator', 'Head of the Department']) {
    expect(screen.getByRole('button', { name: `Sign as ${label}` })).toBeInTheDocument()
  }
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
