import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, expect, test, vi } from 'vitest'
import DashboardPage from './DashboardPage'
import {
  getDashboard,
  type AdminDashboardData,
  type PsychologistDashboardData,
  type TeacherDashboardData,
} from './api'

vi.mock('./api', () => ({ getDashboard: vi.fn() }))

vi.mock('@/lib/dates', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/dates')>()),
  todayInIndia: () => '2026-12-07',
}))

const auth = vi.hoisted(() => ({ id: 1, name: 'Fathima Rahman', role: 'admin' }))
vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useMe: () => ({ data: auth }),
}))

const wrap = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )

beforeEach(() => {
  auth.id = 1
  auth.name = 'Fathima Rahman'
  auth.role = 'admin'
  vi.mocked(getDashboard).mockReset()
})

test('shows loading placeholders then error notice when request fails', async () => {
  vi.mocked(getDashboard).mockRejectedValue(new Error('Network down'))
  wrap()

  expect(screen.getByLabelText('Loading dashboard')).toBeInTheDocument()
  expect(await screen.findByText('Something went wrong.')).toBeInTheDocument()
})

function adminPayload(): AdminDashboardData {
  return {
    role: 'admin',
    counts: {
      counseling: { active: 12, closed: 4, no_day_1: 2 },
      remedial: { students: 9, waiting_for_training: 3, training_in_progress: 5, training_completed: 6 },
      staff: { active: 8, inactive: 1, psychologists: 4, teachers: 3 },
    },
    followups: {
      overdue_count: 1,
      today_count: 1,
      week_count: 1,
      items: [
        {
          client_id: 10,
          file_no: 'CN-2026-0010',
          name: 'Overdue Client',
          next_followup_on: '2026-12-05',
          sessions_count: 2,
          psychologist: { id: 2, name: 'Dr. Amina' },
        },
        {
          client_id: 11,
          file_no: 'CN-2026-0011',
          name: 'Today Client',
          next_followup_on: '2026-12-07',
          sessions_count: 1,
          psychologist: { id: 3, name: 'Dr. Bilal' },
        },
        {
          client_id: 12,
          file_no: 'CN-2026-0012',
          name: 'Week Client',
          next_followup_on: '2026-12-10',
          sessions_count: 3,
          psychologist: { id: 2, name: 'Dr. Amina' },
        },
      ],
    },
    training: {
      in_progress_count: 2,
      needs_attention_count: 1,
      not_written_today_count: 2,
      is_working_day: true,
      items: [
        {
          id: 21,
          subject: 'arabic',
          started_on: '2026-12-01',
          days_count: 2,
          last_entry_on: '2026-12-03',
          days_since_entry: 4,
          needs_attention: true,
          student: { id: 5, reg_no: 'RM-2026-0005', name: 'Zaid' },
          teacher: { id: 4, name: 'Salma' },
        },
        {
          id: 22,
          subject: 'english',
          started_on: '2026-12-05',
          days_count: 1,
          last_entry_on: '2026-12-06',
          days_since_entry: 1,
          needs_attention: false,
          student: { id: 6, reg_no: 'RM-2026-0006', name: 'Hana' },
          teacher: { id: 4, name: 'Salma' },
        },
      ],
    },
    recent_activity: [
      {
        id: 99,
        at: '2026-12-07T09:15:00+05:30',
        log: 'auth',
        event: 'login',
        who: { id: 1, name: 'Fathima Rahman' },
        summary: 'Logged in',
        details: [],
        record: null,
        ip: '127.0.0.1',
      },
    ],
    lost_to_followup: {
      count: 1,
      items: [
        {
          client_id: 19,
          file_no: 'CN-2026-0019',
          name: 'Lost Client',
          next_followup_on: '2026-11-20',
          days_overdue: 17,
          psychologist: { id: 2, name: 'Dr. Amina' },
        },
      ],
    },
    waiting_for_training: [
      {
        assessment_id: 71,
        assessed_on: '2026-12-01',
        days_waiting: 6,
        subject: 'arabic',
        student: { id: 15, reg_no: 'RM-2026-0015', name: 'Noor' },
        teacher: { id: 4, name: 'Salma' },
      },
    ],
    staff_workload: {
      psychologists: [
        {
          id: 2,
          name: 'Dr. Amina',
          active_clients: 6,
          overdue_followups: 2,
          sessions_this_month: 5,
          last_login_at: '2026-12-07T09:00:00+05:30',
        },
      ],
      teachers: [
        {
          id: 4,
          name: 'Salma',
          in_progress: 3,
          needs_attention: 1,
          completed_this_month: 2,
          last_diary_entry_on: '2026-12-06',
        },
      ],
    },
    month_comparison: {
      new_clients: { this_month: 4, last_month: 2, diff: 2 },
      sessions_held: { this_month: 10, last_month: 12, diff: -2 },
      new_students_assessed: { this_month: 3, last_month: 3, diff: 0 },
      training_completed: { this_month: 2, last_month: 1, diff: 1 },
      cases_closed: { this_month: 1, last_month: 0, diff: 1 },
    },
    trend_6_months: [
      { month: '2026-07', new_clients: 2, new_students: 1 },
      { month: '2026-08', new_clients: 3, new_students: 2 },
      { month: '2026-09', new_clients: 1, new_students: 3 },
      { month: '2026-10', new_clients: 4, new_students: 2 },
      { month: '2026-11', new_clients: 2, new_students: 3 },
      { month: '2026-12', new_clients: 4, new_students: 3 },
    ],
    system: {
      failed_logins_24h: 2,
      staff_not_logged_in_14_days: 1,
      deleted_records: 3,
      next_holiday: { date: '2026-12-25', name: 'Christmas' },
    },
  }
}

test('admin sees the needs-action tiles, counseling and remedial panels, month card, staff workload, activity and system strip', async () => {
  vi.mocked(getDashboard).mockResolvedValue(adminPayload())
  wrap()

  // Header
  expect(await screen.findByRole('heading', { level: 1, name: /Fathima Rahman$/ })).toBeInTheDocument()
  expect(screen.getByText('Monday, 7 December 2026')).toBeInTheDocument()
  // 1 lost + 1 overdue + 1 due today + 2 diaries + 3 waiting
  expect(screen.getByText('8 things need attention today.')).toBeInTheDocument()

  // Quick actions
  expect(screen.getByRole('link', { name: 'New client' })).toHaveAttribute('href', '/counseling/new')
  expect(screen.getByRole('link', { name: 'New assessment' })).toHaveAttribute('href', '/assessments/new')
  expect(screen.getByRole('link', { name: 'Add staff' })).toHaveAttribute('href', '/staff/new')

  // Needs action today
  const needs = screen.getByRole('heading', { name: 'Needs action today' }).closest('section')!
  expect(within(needs).getByRole('link', { name: /Follow-up overdue/ })).toHaveAttribute('href', '/counseling')
  expect(within(needs).getByText('Overdue Client · since 5 Dec')).toBeInTheDocument()
  expect(within(needs).getByRole('link', { name: /Follow-ups due today/ })).toHaveAttribute('href', '/counseling')
  expect(within(needs).getByText('Today Client')).toBeInTheDocument()
  expect(within(needs).getByRole('link', { name: /Diaries not written today/ })).toHaveAttribute('href', '/training')
  expect(within(needs).getByText('Zaid · Arabic and 1 more')).toBeInTheDocument()
  expect(within(needs).getByRole('link', { name: /Waiting to start training/ })).toHaveAttribute('href', '/training')
  expect(within(needs).getByText('Noor · Arabic and 2 more')).toBeInTheDocument()

  // Counseling panel
  const counseling = screen.getByRole('heading', { name: 'Counseling' }).closest('section')!
  expect(within(counseling).getByRole('link', { name: /Active clients/ })).toHaveAttribute('href', '/counseling')
  expect(within(counseling).getByRole('link', { name: /Day 1 not written/ })).toHaveAttribute('href', '/counseling')
  expect(within(counseling).getByRole('link', { name: 'All clients' })).toHaveAttribute('href', '/counseling')
  const overdueLink = within(counseling).getByRole('link', { name: 'Overdue Client' })
  const todayLink = within(counseling).getByRole('link', { name: 'Today Client' })
  const weekLink = within(counseling).getByRole('link', { name: 'Week Client' })
  expect(overdueLink).toHaveAttribute('href', '/counseling/10')
  expect(overdueLink.compareDocumentPosition(todayLink) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(todayLink.compareDocumentPosition(weekLink) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(within(counseling).getByText('Overdue 2 days')).toBeInTheDocument()
  expect(within(counseling).getByText('Today')).toBeInTheDocument()
  expect(within(counseling).getByText('In 3 days')).toBeInTheDocument()

  // Lost to follow-up box inside the counseling panel
  const lost = screen.getByRole('heading', { name: /Lost to follow-up/ }).closest('section')!
  expect(within(lost).getByRole('link', { name: 'Lost Client' })).toHaveAttribute('href', '/counseling/19')
  expect(within(lost).getByText('17 days overdue')).toBeInTheDocument()

  // Remedial panel
  const remedial = screen.getByRole('heading', { name: 'Remedial' }).closest('section')!
  expect(within(remedial).getByRole('link', { name: /Students/ })).toHaveAttribute('href', '/assessments')
  expect(within(remedial).getByRole('link', { name: /In training/ })).toHaveAttribute('href', '/training')
  expect(within(remedial).getByRole('link', { name: 'Zaid' })).toHaveAttribute('href', '/training/21')
  expect(within(remedial).getByText(/2 diary days/)).toBeInTheDocument()
  expect(within(remedial).getByText('No diary for 4 working days')).toBeInTheDocument()
  expect(within(remedial).getByRole('link', { name: 'Hana' })).toHaveAttribute('href', '/training/22')
  expect(within(remedial).getByText(/1 diary day · last entry yesterday/)).toBeInTheDocument()
  expect(within(remedial).getByText('No diary today')).toBeInTheDocument()
  expect(within(remedial).getByRole('link', { name: 'Noor' })).toHaveAttribute('href', '/assessments/71')
  expect(within(remedial).getByText(/waiting 6 days/)).toBeInTheDocument()
  expect(within(remedial).getByRole('link', { name: 'Open assessment' })).toHaveAttribute('href', '/assessments/71')

  // Month card and chart
  const month = screen.getByRole('heading', { name: 'December so far' }).closest('section')!
  expect(within(month).getByText('Compared with November')).toBeInTheDocument()
  expect(within(month).getByText('+2')).toBeInTheDocument()
  expect(within(month).getByText('-2')).toBeInTheDocument()
  expect(within(month).getByText('same')).toBeInTheDocument()
  expect(within(month).getByRole('img', { name: /Dec 4 and 3/ })).toBeInTheDocument()

  // Staff workload with /staff/:id links and red/amber highlights
  const workload = screen.getByRole('heading', { name: 'Staff workload' }).closest('section')!
  expect(within(workload).getByRole('link', { name: 'Dr. Amina' })).toHaveAttribute('href', '/staff/2')
  expect(within(workload).getByRole('link', { name: 'Salma' })).toHaveAttribute('href', '/staff/4')
  expect(within(workload).getAllByText('2').find((el) => el.className.includes('text-red-700'))).toBeDefined()
  expect(within(workload).getAllByText('1').find((el) => el.className.includes('text-amber-800'))).toBeDefined()

  // Recent activity
  const activity = screen.getByRole('heading', { name: 'Recent activity' }).closest('section')!
  expect(within(activity).getByRole('link', { name: 'Activity log' })).toHaveAttribute('href', '/activity')
  expect(within(activity).getByText('logged in')).toBeInTheDocument()

  // System strip
  const system = screen.getByRole('heading', { name: 'System' }).closest('section')!
  expect(within(system).getByRole('link', { name: /failed logins in 24 h/ })).toHaveAttribute('href', '/activity?kind=failed_logins')
  expect(within(system).getByRole('link', { name: /deleted records/ })).toHaveAttribute('href', '/deleted')
  expect(within(system).getByText(/Christmas/)).toBeInTheDocument()
})

test('admin diaries tile says when today is not a working day, and the header says when nothing needs attention', async () => {
  const payload = adminPayload()
  payload.training.is_working_day = false
  payload.training.not_written_today_count = 0
  payload.lost_to_followup = { count: 0, items: [] }
  payload.followups = { overdue_count: 0, today_count: 0, week_count: 0, items: [] }
  payload.counts.remedial.waiting_for_training = 0
  payload.waiting_for_training = []
  vi.mocked(getDashboard).mockResolvedValue(payload)
  wrap()

  expect(await screen.findByText('Nothing needs attention today.')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Diaries not written today/ })).toHaveTextContent('Not a working day')
  expect(screen.getByText('None overdue')).toBeInTheDocument()
  expect(screen.getByText('No follow-ups due in the next 7 days.')).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: /Lost to follow-up/ })).not.toBeInTheDocument()
  // Not a working day: no "No diary today" chip
  expect(screen.queryByText('No diary today')).not.toBeInTheDocument()
})

test('psychologist sees overdue, today, next 7 days with Add Day N and Write Day 1, and no staff or activity', async () => {
  auth.role = 'psychologist'
  auth.name = 'Amina K'

  const payload: PsychologistDashboardData = {
    role: 'psychologist',
    counts: { active_clients: 5, sessions_this_week: 3, no_day_1: 1 },
    followups: {
      overdue: [
        { client_id: 31, file_no: 'CN-2026-0031', name: 'Client A', next_followup_on: '2026-12-06', sessions_count: 2 },
      ],
      today: [
        { client_id: 32, file_no: 'CN-2026-0032', name: 'Client B', next_followup_on: '2026-12-07', sessions_count: 1 },
      ],
      next_7_days: [
        { client_id: 33, file_no: 'CN-2026-0033', name: 'Client C', next_followup_on: '2026-12-09', sessions_count: 4 },
      ],
    },
    no_day_1: [{ client_id: 34, file_no: 'CN-2026-0034', name: 'New Client', enrolled_on: '2026-12-07' }],
    week: [
      { date: '2026-12-07', followups_count: 1 },
      { date: '2026-12-08', followups_count: 0 },
      { date: '2026-12-09', followups_count: 1 },
      { date: '2026-12-10', followups_count: 0 },
      { date: '2026-12-11', followups_count: 0 },
      { date: '2026-12-12', followups_count: 0 },
      { date: '2026-12-13', followups_count: 0 },
    ],
    not_seen_30_days: [
      { client_id: 35, file_no: 'CN-2026-0035', name: 'Quiet Client', last_activity_on: '2026-10-20' },
    ],
  }

  vi.mocked(getDashboard).mockResolvedValue(payload)
  wrap()

  expect(await screen.findByText(/Amina K$/)).toBeInTheDocument()
  // 1 overdue + 1 due today + 1 Day 1 not written
  expect(screen.getByText('3 things need attention today.')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Follow-up overdue/ })).toHaveTextContent('Client A · since 6 Dec')
  expect(screen.getAllByRole('link', { name: /Day 1 not written/ })[0]).toHaveTextContent('New Client · enrolled 7 Dec')
  expect(screen.getByRole('link', { name: 'Reschedule' })).toHaveAttribute('href', '/counseling/31?reschedule=1')
  expect(screen.getByText('Overdue 1 day')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'New client' })).toHaveAttribute('href', '/counseling/new')
  expect(screen.getByRole('link', { name: 'Add Day 3' })).toHaveAttribute('href', '/counseling/31/sessions/new')
  expect(screen.getByRole('link', { name: 'Add Day 2' })).toHaveAttribute('href', '/counseling/32/sessions/new')
  expect(screen.getByRole('link', { name: 'Add Day 5' })).toHaveAttribute('href', '/counseling/33/sessions/new')
  expect(screen.getByRole('link', { name: 'Write Day 1' })).toHaveAttribute('href', '/counseling/34/sessions/new')
  expect(screen.getByRole('heading', { name: 'This week' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Quiet Client' })).toHaveAttribute('href', '/counseling/35')
  expect(screen.queryByText('Recent activity')).not.toBeInTheDocument()
  expect(screen.queryByText('Active staff')).not.toBeInTheDocument()

  // Tapping a day filters follow-ups to that day
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: /Wed/ }))
  expect(screen.getByRole('link', { name: 'Client C' })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Client A' })).not.toBeInTheDocument()
})

test('psychologist sees empty state when nothing is due', async () => {
  auth.role = 'psychologist'
  const payload: PsychologistDashboardData = {
    role: 'psychologist',
    counts: { active_clients: 0, sessions_this_week: 0, no_day_1: 0 },
    followups: { overdue: [], today: [], next_7_days: [] },
    no_day_1: [],
    week: [
      { date: '2026-12-07', followups_count: 0 },
      { date: '2026-12-08', followups_count: 0 },
      { date: '2026-12-09', followups_count: 0 },
      { date: '2026-12-10', followups_count: 0 },
      { date: '2026-12-11', followups_count: 0 },
      { date: '2026-12-12', followups_count: 0 },
      { date: '2026-12-13', followups_count: 0 },
    ],
    not_seen_30_days: [],
  }

  vi.mocked(getDashboard).mockResolvedValue(payload)
  wrap()

  expect(await screen.findByText('Nothing due today. Next follow-ups will appear here.')).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Not seen in 30+ days' })).not.toBeInTheDocument()
})

test('teacher sees needs-attention training, Write today diary link, waiting to start, and no counseling', async () => {
  auth.role = 'teacher'
  auth.name = 'Salma P'

  const payload: TeacherDashboardData = {
    role: 'teacher',
    counts: {
      students: 4,
      training_in_progress: 1,
      needs_attention: 1,
      completed_this_month: 2,
      waiting_for_training: 1,
    },
    needs_attention: [
      {
        id: 41,
        subject: 'malayalam',
        started_on: '2026-12-01',
        days_count: 3,
        last_entry_on: '2026-12-03',
        days_since_entry: 4,
        needs_attention: true,
        student: { id: 8, reg_no: 'RM-2026-0008', name: 'Nadia' },
      },
      {
        id: 42,
        subject: 'arabic',
        started_on: '2026-12-03',
        days_count: 0,
        last_entry_on: null,
        days_since_entry: 4,
        needs_attention: true,
        student: { id: 10, reg_no: 'RM-2026-0010', name: 'Tariq' },
      },
    ],
    in_progress: [
      {
        id: 43,
        subject: 'english',
        started_on: '2026-12-05',
        days_count: 2,
        last_entry_on: '2026-12-07',
        days_since_entry: 0,
        needs_attention: false,
        student: { id: 11, reg_no: 'RM-2026-0011', name: 'Sana' },
      },
      {
        id: 44,
        subject: 'arithmetic',
        started_on: '2026-12-05',
        days_count: 1,
        last_entry_on: '2026-12-06',
        days_since_entry: 1,
        needs_attention: false,
        student: { id: 12, reg_no: 'RM-2026-0012', name: 'Bilal' },
      },
    ],
    waiting_for_training: [
      {
        assessment_id: 55,
        assessed_on: '2026-12-06',
        days_waiting: 1,
        subject: 'english',
        student: { id: 9, reg_no: 'RM-2026-0009', name: 'Riyan' },
      },
    ],
    today_checklist: { written: 1, total: 2, is_working_day: true },
    completed_this_month: [
      {
        id: 60,
        subject: 'arabic',
        completed_at: '2026-12-04T10:00:00+05:30',
        student: { id: 13, reg_no: 'RM-2026-0013', name: 'Ayaan' },
      },
    ],
  }

  vi.mocked(getDashboard).mockResolvedValue(payload)
  wrap()

  expect(await screen.findByRole('heading', { level: 1, name: /Salma P$/ })).toBeInTheDocument()
  // 1 diary left to write today + 1 subject waiting
  expect(screen.getByText('2 things need attention today.')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Diaries to write today/ })).toHaveAttribute('href', '/training')
  expect(screen.getByRole('link', { name: /Behind on the diary/ })).toHaveTextContent('Nadia · Malayalam')
  expect(screen.getAllByText('No diary for 4 working days')).toHaveLength(2)
  expect(screen.getByRole('link', { name: 'New assessment' })).toHaveAttribute('href', '/assessments/new')
  expect(screen.getByText('Diary written today: 1 of 2')).toBeInTheDocument()
  expect(screen.getByText(/Last entry 4 days ago/)).toBeInTheDocument()
  expect(screen.getByText(/No diary entry yet/)).toBeInTheDocument()
  expect(screen.getByText(/Last entry today/)).toBeInTheDocument()
  expect(screen.getByText(/Last entry yesterday/)).toBeInTheDocument()
  expect(screen.getByText('Diary written today ✓')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Open' })).toHaveAttribute('href', '/training/43')
  expect(screen.getAllByRole('link', { name: "Write today's diary" })[0]).toHaveAttribute('href', '/training/41')
  expect(screen.getByRole('link', { name: 'Open assessment' })).toHaveAttribute('href', '/assessments/55')
  expect(screen.getByRole('link', { name: 'Riyan' })).toHaveAttribute('href', '/assessments/55')
  expect(screen.getByText(/1 day waiting/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Ayaan' })).toHaveAttribute('href', '/training/60')
  expect(screen.queryByText('Follow-ups due')).not.toBeInTheDocument()
  expect(screen.queryByText('Active clients')).not.toBeInTheDocument()
})

test('teacher dashboard says when today is not a working day', async () => {
  auth.role = 'teacher'
  const payload: TeacherDashboardData = {
    role: 'teacher',
    counts: { students: 1, training_in_progress: 1, needs_attention: 0, completed_this_month: 0, waiting_for_training: 0 },
    needs_attention: [],
    in_progress: [
      {
        id: 70,
        subject: 'english',
        started_on: '2026-12-01',
        days_count: 2,
        last_entry_on: '2026-12-05',
        days_since_entry: 1,
        needs_attention: false,
        student: { id: 14, reg_no: 'RM-2026-0014', name: 'Hiba' },
      },
    ],
    waiting_for_training: [],
    today_checklist: { written: 0, total: 1, is_working_day: false },
    completed_this_month: [],
  }

  vi.mocked(getDashboard).mockResolvedValue(payload)
  wrap()

  expect(await screen.findByText('Nothing needs attention today.')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Diaries to write today/ })).toHaveTextContent('Not a working day')
  expect(screen.getByText('Today is not a working day.')).toBeInTheDocument()
  expect(screen.queryByText('No diary today')).not.toBeInTheDocument()
  expect(screen.getByText('No training completed yet this month.')).toBeInTheDocument()
})
