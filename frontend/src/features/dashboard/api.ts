import { api } from '@/lib/api'
import type { ActivityLine } from '@/features/activity/api'
import type { Subject } from '@/features/remedial/options'

export type FollowupItem = {
  client_id: number
  file_no: string
  name: string
  next_followup_on: string
  sessions_count: number
  psychologist?: { id: number; name: string }
}

export type DashboardTrainingItem = {
  id: number
  subject: Subject
  started_on: string
  days_count: number
  last_entry_on: string | null
  days_since_entry: number
  needs_attention: boolean
  student: { id: number; reg_no: string; name: string }
  teacher?: { id: number; name: string } | null
}

export type WaitingItem = {
  assessment_id: number
  assessed_on: string
  days_waiting: number
  subject: Subject
  student: { id: number; reg_no: string; name: string }
  teacher?: { id: number; name: string } | null
}

export type MonthDelta = { this_month: number; last_month: number; diff: number }

export type AdminDashboardData = {
  role: 'admin'
  counts: {
    counseling: { active: number; closed: number; no_day_1: number }
    remedial: {
      students: number
      waiting_for_training: number
      training_in_progress: number
      training_completed: number
    }
    staff: { active: number; inactive: number; psychologists: number; teachers: number }
  }
  followups: {
    overdue_count: number
    today_count: number
    week_count: number
    items: FollowupItem[]
  }
  lost_to_followup: {
    count: number
    items: {
      client_id: number
      file_no: string
      name: string
      next_followup_on: string
      days_overdue: number
      psychologist: { id: number; name: string }
    }[]
  }
  training: {
    in_progress_count: number
    needs_attention_count: number
    /** In-progress training with no diary entry dated today (0 when today is not a working day). */
    not_written_today_count: number
    is_working_day: boolean
    items: DashboardTrainingItem[]
  }
  waiting_for_training: WaitingItem[]
  staff_workload: {
    psychologists: {
      id: number
      name: string
      active_clients: number
      overdue_followups: number
      sessions_this_month: number
      last_login_at: string | null
    }[]
    teachers: {
      id: number
      name: string
      in_progress: number
      needs_attention: number
      completed_this_month: number
      last_diary_entry_on: string | null
    }[]
  }
  month_comparison: {
    new_clients: MonthDelta
    sessions_held: MonthDelta
    new_students_assessed: MonthDelta
    training_completed: MonthDelta
    cases_closed: MonthDelta
  }
  trend_6_months: { month: string; new_clients: number; new_students: number }[]
  system: {
    failed_logins_24h: number
    staff_not_logged_in_14_days: number
    deleted_records: number
    next_holiday: { date: string; name: string } | null
  }
  recent_activity: ActivityLine[]
}

export type PsychologistDashboardData = {
  role: 'psychologist'
  counts: { active_clients: number; sessions_this_week: number; no_day_1: number }
  followups: {
    overdue: FollowupItem[]
    today: FollowupItem[]
    next_7_days: FollowupItem[]
  }
  week: { date: string; followups_count: number }[]
  not_seen_30_days: { client_id: number; file_no: string; name: string; last_activity_on: string }[]
  no_day_1: { client_id: number; file_no: string; name: string; enrolled_on: string }[]
}

export type TeacherDashboardData = {
  role: 'teacher'
  counts: {
    students: number
    training_in_progress: number
    needs_attention: number
    completed_this_month: number
    waiting_for_training: number
  }
  today_checklist: { written: number; total: number; is_working_day: boolean }
  needs_attention: DashboardTrainingItem[]
  in_progress: DashboardTrainingItem[]
  completed_this_month: {
    id: number
    subject: Subject
    completed_at: string | null
    student: { id: number; reg_no: string; name: string }
  }[]
  waiting_for_training: WaitingItem[]
}

export type DashboardData = AdminDashboardData | PsychologistDashboardData | TeacherDashboardData

export async function getDashboard(): Promise<DashboardData> {
  const { data } = await api.get<{ data: DashboardData }>('/api/dashboard')
  return data.data
}
