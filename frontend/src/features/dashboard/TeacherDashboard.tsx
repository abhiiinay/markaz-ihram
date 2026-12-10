import { Link } from 'react-router'
import { BookOpen } from 'lucide-react'
import { cn } from '@/lib/utils'
import { todayInIndia } from '@/lib/dates'
import { buttonVariants } from '@/components/ui/button-variants'
import { SubjectPill } from '@/features/remedial/components'
import { subjectLabels } from '@/features/remedial/options'
import type { DashboardTrainingItem, TeacherDashboardData } from './api'
import { andMore, formatDayMonth, lastEntryText, plural, rowClass, smallLabel } from './helpers'
import { ActionTile, Card, CardTitle, Chip, NeedsActionCard, PanelHeader, PanelStat, PanelStats, ProgressRing, SeeAll } from './ui'

const smallButton = 'min-h-11 rounded-lg sm:min-h-9'

function TrainingRow({ item, today, isWorkingDay }: { item: DashboardTrainingItem; today: string; isWorkingDay: boolean }) {
  const writtenToday = item.last_entry_on === today
  return (
    <li className={rowClass}>
      <div className="min-w-0 flex-1 basis-60">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Link to={`/training/${item.id}`} className="font-semibold hover:underline">
            {item.student.name}
          </Link>
          <SubjectPill subject={item.subject} tone="brand" />
          {item.needs_attention ? (
            <Chip tone="amber">{`No diary for ${item.days_since_entry} working ${plural(item.days_since_entry, 'day')}`}</Chip>
          ) : (
            !writtenToday && isWorkingDay && item.started_on <= today && <Chip tone="amberSoft">No diary today</Chip>
          )}
        </div>
        <p className="text-[13px] text-muted-foreground">
          {item.student.reg_no} · {item.days_count} {plural(item.days_count, 'diary day')} · {lastEntryText(item)}
        </p>
      </div>
      {writtenToday ? (
        <div className="flex flex-wrap items-center gap-2">
          <Chip tone="blue">Diary written today ✓</Chip>
          <Link to={`/training/${item.id}`} className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), smallButton)}>
            Open
          </Link>
        </div>
      ) : (
        <Link
          to={`/training/${item.id}`}
          className={cn(buttonVariants({ variant: item.needs_attention ? 'default' : 'outline', size: 'sm' }), smallButton)}
        >
          Write today&apos;s diary
        </Link>
      )}
    </li>
  )
}

function TrainingPanel({ data, today }: { data: TeacherDashboardData; today: string }) {
  const { written, total, is_working_day } = data.today_checklist
  const left = Math.max(total - written, 0)
  const pct = total > 0 ? Math.round((written / total) * 100) : 0
  const rows = [...data.needs_attention, ...data.in_progress]

  return (
    <section aria-labelledby="dash-training" className="overflow-hidden rounded-2xl border bg-card pb-3">
      <PanelHeader
        id="dash-training"
        title="My training"
        icon={BookOpen}
        iconClass="bg-amber-50 text-amber-700"
        link={<SeeAll to="/training">All training</SeeAll>}
      />
      <PanelStats>
        <PanelStat value={data.counts.students} label="Students" to="/assessments" />
        <PanelStat value={data.counts.training_in_progress} label="In training" to="/training" />
        <PanelStat value={data.counts.completed_this_month} label="Completed this month" to="/training/completed" />
      </PanelStats>

      <div className="mx-5 mt-4 flex items-center gap-4 rounded-xl bg-muted/60 p-3.5">
        <ProgressRing pct={pct} size={56} />
        <div className="min-w-0">
          <p className="font-semibold">
            Diary written today: {written} of {total}
          </p>
          <p className="text-[13px] text-muted-foreground">
            {!is_working_day
              ? 'Today is not a working day.'
              : total === 0
                ? 'No training in progress.'
                : left === 0
                  ? 'All diaries are written for today.'
                  : `${left} left to write today`}
          </p>
        </div>
      </div>

      <h3 className={cn(smallLabel, 'px-5 pt-4 pb-1')}>Training in progress</h3>
      {rows.length === 0 ? (
        <p className="px-5 pt-1 pb-2 text-sm text-muted-foreground">No training in progress.</p>
      ) : (
        <ul>
          {rows.map((item) => (
            <TrainingRow key={item.id} item={item} today={today} isWorkingDay={is_working_day} />
          ))}
        </ul>
      )}
    </section>
  )
}

function WaitingCard({ items }: { items: TeacherDashboardData['waiting_for_training'] }) {
  return (
    <Card aria-labelledby="dash-waiting" className="p-5">
      <CardTitle id="dash-waiting">Waiting to start</CardTitle>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No subjects waiting to start.</p>
      ) : (
        <ul className="-mx-5">
          {items.map((item) => (
            <li key={`${item.assessment_id}-${item.subject}`} className={cn(rowClass, 'border-t first:border-t-0')}>
              <div className="min-w-0 flex-1 basis-44">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <Link to={`/assessments/${item.assessment_id}`} className="font-semibold hover:underline">
                    {item.student.name}
                  </Link>
                  <SubjectPill subject={item.subject} tone="brand" />
                </div>
                <p className="text-[13px] text-muted-foreground">
                  {item.student.reg_no} ·{' '}
                  {item.days_waiting === 0
                    ? 'assessed today'
                    : `assessed ${formatDayMonth(item.assessed_on)} · ${item.days_waiting} ${plural(item.days_waiting, 'day')} waiting`}
                </p>
              </div>
              <Link
                to={`/assessments/${item.assessment_id}`}
                className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), smallButton)}
              >
                Open assessment
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function CompletedCard({ items }: { items: TeacherDashboardData['completed_this_month'] }) {
  return (
    <Card aria-labelledby="dash-completed" className="p-5">
      <CardTitle id="dash-completed">Completed this month</CardTitle>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No training completed yet this month.</p>
      ) : (
        <ul className="-mx-5">
          {items.map((item) => (
            <li key={item.id} className={cn(rowClass, 'border-t first:border-t-0')}>
              <div className="min-w-0 flex-1 basis-44">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <Link to={`/training/${item.id}`} className="font-semibold hover:underline">
                    {item.student.name}
                  </Link>
                  <SubjectPill subject={item.subject} tone="brand" />
                </div>
                <p className="text-[13px] text-muted-foreground">{item.student.reg_no}</p>
              </div>
              {item.completed_at && <Chip tone="blue">Completed {formatDayMonth(item.completed_at.slice(0, 10))}</Chip>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

export default function TeacherDashboard({ data }: { data: TeacherDashboardData }) {
  const today = todayInIndia()
  const { written, total, is_working_day } = data.today_checklist
  const left = is_working_day ? Math.max(total - written, 0) : 0
  const firstLeft = [...data.needs_attention, ...data.in_progress].find((i) => i.last_entry_on !== today)
  const firstAttention = data.needs_attention[0]
  const firstWaiting = data.waiting_for_training[0]
  const firstCompleted = data.completed_this_month[0]

  return (
    <div className="space-y-6">
      <NeedsActionCard>
        <ActionTile
          count={left}
          label="Diaries to write today"
          line={
            !is_working_day
              ? 'Not a working day'
              : left === 0
                ? total === 0
                  ? 'No training in progress'
                  : 'All written for today'
                : firstLeft
                  ? `${firstLeft.student.name} · ${subjectLabels[firstLeft.subject]}${andMore(left - 1)}`
                  : `${written} of ${total} written`
          }
          to="/training"
          tone="amber"
        >
          {is_working_day && total > 0 && (
            <span className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/70" aria-hidden="true">
              <span className="block h-full rounded-full bg-amber-500" style={{ width: `${Math.round((written / total) * 100)}%` }} />
            </span>
          )}
        </ActionTile>
        <ActionTile
          count={data.counts.needs_attention}
          label="Behind on the diary"
          line={
            firstAttention
              ? `${firstAttention.student.name} · ${subjectLabels[firstAttention.subject]}${andMore(data.counts.needs_attention - 1)}`
              : 'No one behind'
          }
          to="/training"
          tone="red"
        />
        <ActionTile
          count={data.counts.waiting_for_training}
          label="Waiting to start training"
          line={
            firstWaiting
              ? `${firstWaiting.student.name} · ${subjectLabels[firstWaiting.subject]}${andMore(data.counts.waiting_for_training - 1)}`
              : 'No one waiting'
          }
          to="/training"
          tone="blue"
        />
        <ActionTile
          count={data.counts.completed_this_month}
          label="Completed this month"
          line={
            firstCompleted
              ? `${firstCompleted.student.name} · ${subjectLabels[firstCompleted.subject]}${andMore(data.counts.completed_this_month - 1)}`
              : 'None yet this month'
          }
          to="/training/completed"
          tone="blue"
        />
      </NeedsActionCard>

      <div className="grid items-start gap-6 @4xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <TrainingPanel data={data} today={today} />
        <div className="space-y-6">
          <WaitingCard items={data.waiting_for_training} />
          <CompletedCard items={data.completed_this_month} />
        </div>
      </div>
    </div>
  )
}
